// Le service de présence du VPS : reçoit le battement des bornes (POST /api/presence, comme le Worker) et se laisse lire par la console.
// Fonction Request -> Response. Tout le calcul est celui du Worker (statistiques.mjs : checkLive, recordLive, liveBoard, dashboard) sur SQLite.
//
//   POST /api/presence                 le battement d'une borne : mêmes règles, mêmes réponses (204, 400, 413, 405) que receiveLive du Worker ;
//                                      429 au-delà de 20 par minute et par adresse. Le pays vient de l'en-tête cf-ipcountry (posé par Cloudflare
//                                      puis par Caddy, serveur.mjs), jamais d'une base d'adresses.
//   GET  /presence/v1/maintenant       liveBoard du Worker, sur les seuls battements reçus ICI (signé, console)
//   GET  /presence/v1/periode?from&to  dashboard du Worker, idem (signé) : jours, pays, versions, tables, rubriques… du direct reçu ici
//   GET  /presence/v1/etat             { v, premier, dernier, maintenant } (signé)
//   GET  /sante                        { ok: true } sans signature
// La console fusionne ces réponses avec celles du Worker (le module de fusion de la console d'administration).

import { aggregateStats, countryOf, dashboard, liveBoard, readLiveBody, recordLive, STATS_INSTALLED_RAW_DAYS } from '../statistiques.mjs';
import { ADMIN_PUBLIC_KEY, CLOCK_SKEW_MS, creerLimite, verifierSignature } from '../vps-stats/lecture-stats.mjs';

export const LIMITE_PAR_MINUTE = 20;
/** Un battement à la minute ne sert plus une fois ses heures agrégées (stats_pic_heure) : le Worker les efface au bout d'un jour, ici huit. */
export const BATTEMENTS_JOURS = 8;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const ENTETES = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const repondre = (statut, corps) => new Response(corps === undefined ? null : JSON.stringify(corps), { status: statut, headers: ENTETES });

/** L'adresse et le pays tels que le serveur les a posés (un client ne peut pas les forcer : voir serveur.mjs). */
const pays = (request) => countryOf({ cf: { country: request.headers.get('cf-ipcountry') ?? undefined } });

/**
 * Ce que le service fait chaque heure (le cron du Worker) : agréger les heures puis les jours (pics, tables, rubriques par jour), les listes de
 * tables installées (puis les effacer : jamais de liste de borne qui traîne), et vider les battements à la minute après BATTEMENTS_JOURS.
 * RIEN d'autre n'est effacé : le service garde tout le reste sans limite (c'est aussi l'archive de ce qu'il reçoit ; la copie nocturne va vers R2).
 */
export async function entretien(db, now) {
  const agrege = await aggregateStats(db, now);
  const minute = Math.floor(now / MINUTE_MS);
  const coupe = minute - BATTEMENTS_JOURS * 1440;
  await db.prepare('DELETE FROM stats_presence WHERE m < ?1').bind(coupe).run();
  await db.prepare('DELETE FROM stats_presence_lente WHERE m < ?1').bind(coupe).run();
  await db.prepare('DELETE FROM stats_parc_envois WHERE d < ?1').bind(new Date(now - STATS_INSTALLED_RAW_DAYS * DAY_MS).toISOString().slice(0, 10)).run();
  return agrege;
}

export function creerServicePresence({ db, env = {}, maintenant = Date.now, limite = creerLimite({ max: LIMITE_PAR_MINUTE, maintenant }) }) {
  const cleHex = (typeof env.ADMIN_PUBLIC_KEY === 'string' && env.ADMIN_PUBLIC_KEY ? env.ADMIN_PUBLIC_KEY : ADMIN_PUBLIC_KEY).toLowerCase();
  const vus = new Map();
  return async (request) => {
    const url = new URL(request.url);
    const quand = maintenant();
    if (url.pathname === '/sante') return request.method === 'GET' ? repondre(200, { ok: true }) : repondre(405, { erreur: 'methode' });
    if (url.pathname === '/api/presence') {
      if (request.method !== 'POST') return repondre(405, { erreur: 'méthode' });
      if (limite(request.headers.get('cf-connecting-ip') ?? 'inconnue')) return repondre(429, { erreur: 'trop' });
      const texte = await request.text();
      const lu = readLiveBody(Number(request.headers.get('content-length') ?? 0), texte);
      if (!lu.ok) return repondre(lu.status, lu.body);
      try {
        await recordLive(db, lu.live, pays(request), quand);
      } catch {
        return repondre(500, { erreur: 'ecriture' }); // la borne bascule alors sur le Worker (5xx)
      }
      return repondre(204);
    }
    if (!url.pathname.startsWith('/presence/v1/')) return repondre(404, { erreur: 'introuvable' });
    if (request.method !== 'GET') return repondre(405, { erreur: 'methode' });
    if (limite(`console:${request.headers.get('cf-connecting-ip') ?? 'inconnue'}`)) return repondre(429, { erreur: 'debit' });
    const refus = verifierSignature(request, cleHex, quand);
    if (refus) return repondre(403, { erreur: refus });
    // Rejeu : une même date signée ne sert qu'une fois (la console en prend une neuve à chaque appel).
    const date = request.headers.get('x-retours-date');
    for (const [d, t] of vus) if (t < quand) vus.delete(d);
    if (vus.has(date)) return repondre(409, { erreur: 'rejeu' });
    vus.set(date, quand + 2 * CLOCK_SKEW_MS);
    try {
      if (url.pathname === '/presence/v1/maintenant') return repondre(200, await liveBoard(db, url, quand));
      if (url.pathname === '/presence/v1/periode') {
        const tableau = await dashboard(db, url, quand);
        return tableau ? repondre(200, tableau) : repondre(400, { erreur: 'periode' });
      }
      if (url.pathname === '/presence/v1/etat') {
        const premier = await db.prepare('SELECT MIN(d) AS d FROM stats_jour').first('d');
        const dernier = await db.prepare('SELECT MAX(d) AS d FROM stats_jour').first('d');
        return repondre(200, { v: 1, premier, dernier, maintenant: quand });
      }
      return repondre(404, { erreur: 'introuvable' });
    } catch {
      return repondre(500, { erreur: 'lecture' });
    }
  };
}
