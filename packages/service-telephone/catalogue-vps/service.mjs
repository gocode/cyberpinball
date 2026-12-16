// Le registre du Catalogue des créateurs sur le VPS : les routes de catalogue.mjs (les mêmes que celles du Worker) sur une
// base SQLite. Une fonction `(Request) => Response`, que serveur.mjs met derrière HTTP et que les essais appellent telle quelle.
//
// Ce que ce service ne fait PAS : accepter un fichier (décision du 09/12/2026 : aucun fichier de création chez nous),
// suivre une adresse d'auteur (aucun `fetch` sortant), ou garder autre chose que des fiches et des documents signés.
// Chaque corps est un JSON borné (lu avec une limite dure) ; la seule écriture est dans la base SQLite.

import { creatorCatalogue } from '../catalogue.mjs';
import { ADMIN_BODY_MAX, CAT_INDEX_BODY_MAX, HEX64, LANGS, adminKey, boundedText, cleanText, cleanWho, creerLimite, ed25519, fromB64, fromB64u, fromHex, markSeen, newId, reply, seen, sha256hex, signedRequest, toB64u, verifyAdmin, verifySigned, writeOnce } from './outils.mjs';

/** Les pages qui appellent ce service d'un autre domaine : la page du téléphone, servie par le Worker. */
export const ORIGINES_PAGES = ['https://t.cyberpinball.com'];

export function creerServiceCatalogue({ db, env = {}, images, maintenant = Date.now, limite = creerLimite({ maintenant }), origines = ORIGINES_PAGES } = {}) {
  /** L'adresse du joueur : celle que le serveur a lue chez Caddy (serveur.mjs), jamais un en-tête du client. */
  const limited = (request, _env, sorte = 'retours') => limite(`${sorte}:${request.headers.get('CF-Connecting-IP') ?? 'inconnue'}`);
  const catalogue = creatorCatalogue({ cleanText, cleanWho, reply, limited, boundedText, verifySigned, sha256hex, signedRequest, seen, markSeen, writeOnce, fromB64, fromB64u, toB64u, fromHex, ed25519, newId, adminKey, HEX64, LANGS });
  // Les images de la galerie restent sur R2 (seau cp-catalogue-images) : `images` est ce seau (r2-s3.mjs). Sans lui, les routes d'images répondent 503.
  const portee = { ...env, RETOURS: db, ...(images ? { IMAGES: images } : {}) };

  /** Les en-têtes CORS : seulement pour une page connue, et seulement pour les routes du téléphone. */
  const cors = (request, url) => {
    const origine = request.headers.get('Origin');
    if (!origine || !origines.includes(origine) || !url.pathname.startsWith('/api/catalogue/telephone/')) return {};
    return { 'Access-Control-Allow-Origin': origine, Vary: 'Origin' };
  };
  const avec = (response, extra) => {
    for (const [k, v] of Object.entries(extra)) response.headers.set(k, v);
    return response;
  };

  /**
   * « Oubli » d'un joueur (op « forget », la requête que sa borne a signée pour le Worker) : ce que le registre garde de sa borne
   * s'efface. Sans rejeu : effacer deux fois est sans effet, et le Worker peut la renvoyer jusqu'à ce qu'elle passe.
   */
  async function forget(request, now) {
    if (limited(request, portee, 'oubli')) return reply(429, { erreur: 'rythme' });
    const checked = await signedRequest(request, 'forget', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const statements = await catalogue.forgotten(db, checked.body.pk, checked.body.createur, now);
    await db.batch(statements);
    return reply(200, { ok: true });
  }

  async function admin(request, url, now) {
    const max = url.pathname === '/api/admin/catalogue/index' ? CAT_INDEX_BODY_MAX : ADMIN_BODY_MAX;
    if (Number(request.headers.get('Content-Length') ?? 0) > max) return reply(413, { erreur: 'taille' });
    const raw = await request.arrayBuffer();
    if (raw.byteLength > max) return reply(413, { erreur: 'taille' });
    const refused = await verifyAdmin(request, portee, raw, now);
    if (refused) return reply(403, { erreur: refused });
    const date = Number(request.headers.get('X-Retours-Date'));
    if (request.method !== 'GET' && (await seen(db, 'admin', date))) return reply(409, { erreur: 'rejeu' });
    const answered = await catalogue.admin(portee, request.method, url.pathname.slice('/api/admin/'.length), raw, date, now);
    return answered ?? reply(404, { erreur: 'inconnue' });
  }

  /** Chaque heure (serveur.mjs) : les images mortes et les objets sans ligne, comme le cron du Worker. */
  let curseur = '';
  const memoire = { get: async () => curseur, put: async (_nom, valeur) => { curseur = valeur; } };
  const entretien = (now = maintenant()) => catalogue.tidy({ ...portee, ADRESSES: memoire }, now);

  async function service(request) {
    const now = maintenant();
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path === '/sante') return reply(200, { ok: true, invitations: (await db.prepare('SELECT COUNT(*) AS n FROM cat_invitations').first('n')) ?? 0 });
      if (request.method === 'OPTIONS' && path.startsWith('/api/catalogue/telephone/')) {
        const extra = cors(request, url);
        return Object.keys(extra).length
          ? new Response(null, { status: 204, headers: { ...extra, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } })
          : reply(403, { erreur: 'origine' });
      }
      if (path === '/api/catalogue/oubli') return request.method === 'POST' ? await forget(request, now) : reply(405, { erreur: 'méthode' });
      if (path.startsWith('/api/catalogue/')) {
        return avec(await catalogue.routes(request, portee, url, now), cors(request, url));
      }
      if (path.startsWith('/api/admin/catalogue/')) return await admin(request, url, now);
      return reply(404, { erreur: 'inconnue' });
    } catch (e) {
      // Jamais le détail à l'appelant, ni l'adresse ni le contenu dans le journal : seulement la nature de l'erreur.
      console.error('catalogue', path, e instanceof Error ? e.message : String(e));
      return reply(500, { erreur: 'interne' });
    }
  }
  service.entretien = entretien;
  return service;
}
