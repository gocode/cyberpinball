// L'observateur du réseau des bornes (démon du serveur) : un rôle qui n'a droit qu'à POSTER des relevés.
//
// La mesure du réseau (reseau_releves) vient d'un seul émetteur à la fois :
// - l'observateur du serveur (POST /api/observateur/reseau), signé par SA clé, qui ne sert à rien d'autre : ce n'est pas la clé
//   d'administration, elle ne lit rien, ne modifie rien, et un autre préfixe de signature l'empêche d'être rejouée ailleurs ;
// - la console d'administration (POST /api/admin/reseau), seulement tant que l'observateur se tait.
// Tant que l'observateur a posté un relevé il y a moins de OBSERVATEUR_SILENCE_MIN minutes, le service ignore ceux de la console
// (réponse 200 { ok: true, ignore: 'observateur' }, rien n'est écrit). Dès qu'il se tait, la console reprend la main.
// Aucune table de plus : la dernière date de l'observateur est lue dans `signatures` (rejeu), où ses envois sont notés sous
// la clé « observateur » (la purge à 20 minutes du rejeu est plus longue que le silence toléré).
//
// OBSERVATEUR_PUBLIC_KEY (variable du Worker, hexadécimal de la clé publique Ed25519) : sans elle, la route refuse tout (403).
// Retour arrière : supprimer la variable (la console reprend seule au bout du silence toléré).

export const OBSERVATEUR_PREFIX = 'cyberpinball:observateur-reseau:v1\n';
export const OBSERVATEUR_ROUTE = '/api/observateur/reseau';
/** Clé sous laquelle les envois de l'observateur sont notés dans `signatures`. */
export const OBSERVATEUR_PK = 'observateur';
/** Au-delà de ce silence, l'observateur est dit absent : son battement est de 10 minutes (RELEVE_BATTEMENT_CRENEAUX), plus un retard et de la marge. */
export const OBSERVATEUR_SILENCE_MIN = 12;

export function observateurReseau({ reply, fromB64, fromHex, ed25519, sha256hex, HEX64, CLOCK_SKEW_MS, seen, markSeen, writeOnce, checkReleve, releveStatements, RESEAU_BODY_MAX }) {
  /** Vérifie la signature (en-têtes X-Retours-Date et X-Retours-Signature, comme l'administration, autre préfixe) ; rend la raison d'un refus. */
  async function verify(request, env, raw, now) {
    const date = request.headers.get('X-Retours-Date') ?? '';
    const sig = fromB64(request.headers.get('X-Retours-Signature') ?? '', 64);
    const keyHex = typeof env.OBSERVATEUR_PUBLIC_KEY === 'string' ? env.OBSERVATEUR_PUBLIC_KEY.toLowerCase() : '';
    if (!/^\d{1,16}$/.test(date) || !sig || !HEX64.test(keyHex)) return 'signature';
    const url = new URL(request.url);
    const head = `${OBSERVATEUR_PREFIX}${request.method}\n${url.pathname}${url.search}\n${date}\n`;
    if (!(await ed25519(fromHex(keyHex), sig, head + (await sha256hex(raw))))) return 'signature';
    if (Math.abs(Number(date) - now) > CLOCK_SKEW_MS) return 'date';
    return undefined;
  }

  /** L'observateur a-t-il posté un relevé il y a moins de OBSERVATEUR_SILENCE_MIN minutes ? */
  async function actif(db, now) {
    const t = await db.prepare('SELECT MAX(t) AS t FROM signatures WHERE pk = ?1').bind(OBSERVATEUR_PK).first('t');
    return t != null && now - Number(t) < OBSERVATEUR_SILENCE_MIN * 60_000;
  }

  /** POST /api/observateur/reseau : un relevé { v: 1, pays: [{ c, o, p }] }, seul rôle de cette clé. */
  async function post(request, env, now) {
    if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
    if (Number(request.headers.get('Content-Length') ?? 0) > RESEAU_BODY_MAX) return reply(413, { erreur: 'taille' });
    const raw = await request.arrayBuffer();
    if (raw.byteLength > RESEAU_BODY_MAX) return reply(413, { erreur: 'taille' });
    const refused = await verify(request, env, raw, now);
    if (refused) return reply(403, { erreur: refused });
    const date = Number(request.headers.get('X-Retours-Date'));
    const db = env.RETOURS;
    if (await seen(db, OBSERVATEUR_PK, date)) return reply(409, { erreur: 'rejeu' });
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    const checked = checkReleve(body);
    if (!checked.ok) return reply(400, { erreur: checked.why });
    const refusedWrite = await writeOnce(db, OBSERVATEUR_PK, date, [...markSeen(db, OBSERVATEUR_PK, date, now), ...releveStatements(db, checked.releve, now)]);
    return refusedWrite ?? reply(200, { ok: true });
  }

  return { verify, actif, post };
}
