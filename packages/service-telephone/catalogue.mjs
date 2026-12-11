// Catalogue des créateurs, phase 0 : l'avant-première sur invitation.
//
// Borne (POST signé par la clé du joueur, comme les retours) :
//   /api/catalogue/invitation     op « cat-activer » : l'empreinte d'une clé d'invitation, pour ouvrir ce PC
//   /api/catalogue/avant-premiere op « cat-etat »    : où en est l'invitation, et l'index s'il est plus récent
//   /api/catalogue/compte/defi    op « cat-defi »    : le défi WebAuthn à signer, cinq minutes
//   /api/catalogue/compte         op « cat-compte »  : le compte de créateur et sa clé d'accès
// Administration (signée, voir verifyAdmin dans worker.mjs) :
//   GET  /api/admin/catalogue/invitations        les invités et leur état
//   POST /api/admin/catalogue/invitations        une invitation, signée par la clé d'administration
//   POST /api/admin/catalogue/invitations/<id>   { revoquer: true, motif }
//   POST /api/admin/catalogue/index              l'index d'avant-première, signé, de numéro croissant
//
// Le service ne reçoit jamais une clé d'invitation ni un code de récupération : seulement leurs
// empreintes. Il ne peut fabriquer ni invitation ni index : la borne vérifie la signature des deux.

/** Documents signés par l'administration : ce préfixe, puis le texte du document. Les mêmes que creator-catalog.ts. */
export const CAT_INVITATION_PREFIX = 'cyberpinball:catalogue-invitation:v1\n';
export const CAT_INDEX_PREFIX = 'cyberpinball:catalogue-index:v1\n';
export const CAT_CHANNEL = 'avant-premiere';
/** Domaine des clés d'accès : le domaine du projet, pour que la clé serve aussi au futur portail, où qu'il soit. */
export const CAT_RP_ID = 'cyberpinball.com';
/** Page de la cérémonie, livrée avec Cyber Pinball (app/src/creator-passkey.ts). */
export const CAT_ORIGINS = ['https://t.cyberpinball.com'];
export const CAT_PC_MAX = 10;
export const CAT_RECOVERY_CODES = 10;
export const CAT_CHALLENGE_MS = 5 * 60_000;
/** Index gardés : le dernier est servi, les précédents servent de trace. */
const INDEX_KEPT = 10;
const ACCOUNT_BODY_MAX = 16_384;
/** Algorithmes des clés d'accès (COSE) : ES256, Ed25519, et RS256 (Windows Hello sur certaines puces TPM). */
const ALGORITHMS = [-7, -8, -257];

const INVITATION_ID = /^i_[A-Za-z0-9_-]{10}$/;
const CONTROL = /\p{Cc}/u;

/** Nom public d'un créateur : celui de ses crédits. */
export function cleanCreatorName(value) {
  if (typeof value !== 'string') return undefined;
  const s = value.normalize('NFC').replace(/\s+/g, ' ').trim();
  return s.length < 2 || s.length > 40 || CONTROL.test(s) || !/[\p{L}\p{N}]/u.test(s) ? undefined : s;
}

// ─── WebAuthn ───────────────────────────────────────────────────────────────────────────────────

/** Lit une valeur CBOR (longueurs définies seulement, ce qu'exige CTAP2) ; rend [valeur, position suivante]. */
export function readCbor(bytes, at = 0, depth = 0) {
  if (at >= bytes.length || depth > 8) throw new Error('cbor');
  const major = bytes[at] >> 5;
  const info = bytes[at] & 31;
  let n = info;
  let p = at + 1;
  if (info >= 24) {
    const size = { 24: 1, 25: 2, 26: 4 }[info];
    if (!size || p + size > bytes.length) throw new Error('cbor');
    n = 0;
    for (let i = 0; i < size; i++) n = n * 256 + bytes[p++];
  }
  if (major === 0) return [n, p];
  if (major === 1) return [-1 - n, p];
  if (major === 2 || major === 3) {
    if (p + n > bytes.length) throw new Error('cbor');
    const part = bytes.slice(p, p + n);
    return [major === 2 ? part : new TextDecoder().decode(part), p + n];
  }
  if (major === 4) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const [value, next] = readCbor(bytes, p, depth + 1);
      list.push(value);
      p = next;
    }
    return [list, p];
  }
  if (major === 5) {
    const map = new Map();
    for (let i = 0; i < n; i++) {
      const [key, afterKey] = readCbor(bytes, p, depth + 1);
      const [value, next] = readCbor(bytes, afterKey, depth + 1);
      map.set(key, value);
      p = next;
    }
    return [map, p];
  }
  if (major === 7 && info >= 20 && info <= 22) return [{ 20: false, 21: true, 22: null }[info], p];
  throw new Error('cbor');
}

/**
 * Vérifie l'inscription d'une clé d'accès : le défi, l'origine, le domaine, la présence et la
 * vérification du joueur (empreinte, visage ou code PIN), et une clé publique que WebCrypto sait lire.
 * L'attestation n'est pas demandée (« none ») : peu importe la marque de l'appareil.
 * Rend { credId, publicKey, alg, counter }, undefined si quoi que ce soit ne convient pas.
 */
export async function verifyRegistration(cred, challenge, { fromB64u, toB64u }) {
  try {
    const client = JSON.parse(new TextDecoder().decode(fromB64u(cred.client)));
    if (client.type !== 'webauthn.create' || client.challenge !== challenge || client.crossOrigin === true || !CAT_ORIGINS.includes(client.origin)) return undefined;
    const [attestation] = readCbor(fromB64u(cred.attestation));
    const auth = attestation.get('authData');
    if (!(auth instanceof Uint8Array) || auth.length < 55) return undefined;
    const rp = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(CAT_RP_ID)));
    if (!rp.every((b, i) => auth[i] === b)) return undefined;
    // Présence (1), vérification du joueur (4), clé publique jointe (64).
    if ((auth[32] & 0x45) !== 0x45) return undefined;
    const counter = new DataView(auth.buffer, auth.byteOffset + 33, 4).getUint32(0);
    const idLength = auth[53] * 256 + auth[54];
    if (idLength < 16 || idLength > 1023 || 55 + idLength >= auth.length) return undefined;
    const credId = toB64u(auth.slice(55, 55 + idLength));
    if (credId !== cred.id) return undefined;
    const keyStart = 55 + idLength;
    const [cose, keyEnd] = readCbor(auth, keyStart);
    const alg = cose.get(3);
    if (!ALGORITHMS.includes(alg)) return undefined;
    const b64u = (label) => toB64u(cose.get(label));
    if (alg === -7) {
      if (cose.get(1) !== 2 || cose.get(-1) !== 1) return undefined;
      await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(-2), y: b64u(-3) }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    } else if (alg === -8) {
      if (cose.get(1) !== 1 || cose.get(-1) !== 6) return undefined;
      await crypto.subtle.importKey('raw', cose.get(-2), { name: 'Ed25519' }, false, ['verify']);
    } else {
      if (cose.get(1) !== 3 || cose.get(-1).length < 256) return undefined;
      await crypto.subtle.importKey('jwk', { kty: 'RSA', n: b64u(-1), e: b64u(-2) }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    }
    return { credId, publicKey: auth.slice(keyStart, keyEnd), alg, counter };
  } catch {
    return undefined;
  }
}

// ─── Les routes ─────────────────────────────────────────────────────────────────────────────────

/** Les routes du Catalogue, avec les outils du service (`core`, voir worker.mjs). */
export function creatorCatalogue(core) {
  const { reply, limited, signedRequest, seen, markSeen, writeOnce, fromB64, fromB64u, toB64u, fromHex, ed25519, newId, adminKey, HEX64, LANGS } = core;

  const journal = (db, now, action, cible, motif = null, signature = null) =>
    db.prepare('INSERT INTO cat_journal (at, action, cible, motif, signature) VALUES (?1, ?2, ?3, ?4, ?5)').bind(now, action, cible, motif, signature);

  /** Un document { b, s } de l'administration : son contenu si la signature est bonne. */
  async function signedDocument(env, prefix, value) {
    const sig = fromB64(value?.s, 64);
    if (typeof value?.b !== 'string' || !sig) return undefined;
    if (!(await ed25519(fromHex(adminKey(env)), sig, prefix + value.b))) return undefined;
    try {
      const doc = JSON.parse(value.b);
      return doc && typeof doc === 'object' && !Array.isArray(doc) && doc.v === 1 ? doc : undefined;
    } catch {
      return undefined;
    }
  }

  const SELECT = `SELECT i.*, (SELECT COUNT(*) FROM cat_invitations_pc p WHERE p.invitation = i.id) AS pc,
    c.nom AS compte_nom, c.etat AS compte_etat, c.cree AS compte_cree
    FROM cat_invitations i LEFT JOIN cat_comptes c ON c.id = i.compte`;

  /** L'invitation qui ouvre cette borne ; une invitation valable passe avant une révoquée. */
  const invitationOf = (db, pk) =>
    db.prepare(`${SELECT} WHERE i.id IN (SELECT invitation FROM cat_invitations_pc WHERE borne = ?1) ORDER BY i.revoquee IS NOT NULL, i.cree DESC LIMIT 1`).bind(pk).first();

  /** Ce qu'une borne invitée sait de son invitation. `doc` : le document signé, qu'elle vérifie. */
  const shown = (row) => ({
    invitation: { id: row.id, nom: row.nom, expire: row.expire, pc: row.pc, pcMax: row.pc_max, doc: { b: row.document, s: row.signature } },
    ...(row.compte ? { compte: { id: row.compte, nom: row.compte_nom, etat: row.compte_etat } } : {}),
  });

  async function activate(request, env, now) {
    const checked = await signedRequest(request, 'cat-activer', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, cle } = checked.body;
    if (typeof cle !== 'string' || !HEX64.test(cle)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const find = () => db.prepare(`${SELECT} WHERE i.cle_empreinte = ?1`).bind(cle).first();
    const row = await find();
    if (!row) return reply(404, { erreur: 'cle' });
    if (row.revoquee) return reply(410, { erreur: 'revoquee' });
    const known = (await db.prepare('SELECT 1 AS x FROM cat_invitations_pc WHERE invitation = ?1 AND borne = ?2').bind(row.id, pk).first()) !== null;
    // Un PC déjà ouvert le reste après la date : elle ne vaut que pour se servir de la clé.
    if (!known && row.expire <= now) return reply(410, { erreur: 'expiree' });
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      // Le compte des PC est refait dans l'écriture : deux PC en même temps ne dépassent pas la limite.
      db
        .prepare('INSERT OR IGNORE INTO cat_invitations_pc (invitation, borne, at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM cat_invitations_pc WHERE invitation = ?1) < (SELECT pc_max FROM cat_invitations WHERE id = ?1 AND revoquee IS NULL)')
        .bind(row.id, pk, now),
    ]);
    if (refused) return refused;
    const open = await db.prepare('SELECT 1 AS x FROM cat_invitations_pc WHERE invitation = ?1 AND borne = ?2').bind(row.id, pk).first();
    return open ? reply(200, shown(await find())) : reply(409, { erreur: 'pc', pcMax: row.pc_max });
  }

  async function preview(request, env, now) {
    const checked = await signedRequest(request, 'cat-etat', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const row = await invitationOf(env.RETOURS, checked.body.pk);
    if (!row) return reply(403, { erreur: 'invitation' });
    if (row.revoquee) return reply(410, { erreur: 'revoquee' });
    const have = Number.isSafeInteger(checked.body.n) ? checked.body.n : 0;
    const index = await env.RETOURS.prepare('SELECT numero, document, signature FROM cat_index WHERE canal = ?1 AND numero > ?2 ORDER BY numero DESC LIMIT 1').bind(CAT_CHANNEL, have).first();
    return reply(200, { ...shown(row), ...(index ? { index: { b: index.document, s: index.signature } } : {}) });
  }

  /** L'invitation d'une borne qui peut créer son compte, ou la réponse qui l'en empêche. */
  async function creatorOf(db, pk, now) {
    const row = await invitationOf(db, pk);
    if (!row) return { refusal: reply(403, { erreur: 'invitation' }) };
    if (row.revoquee) return { refusal: reply(410, { erreur: 'revoquee' }) };
    if (row.compte) return { refusal: reply(409, { erreur: 'compte' }) };
    if (row.expire <= now) return { refusal: reply(410, { erreur: 'expiree' }) };
    return { row };
  }

  async function challenge(request, env, now) {
    const checked = await signedRequest(request, 'cat-defi', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t } = checked.body;
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { row, refusal } = await creatorOf(db, pk, now);
    if (refusal) return refusal;
    const defi = toB64u(crypto.getRandomValues(new Uint8Array(32)));
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare('DELETE FROM cat_defis WHERE expire < ?1').bind(now),
      db.prepare('INSERT INTO cat_defis (borne, defi, expire) VALUES (?1, ?2, ?3) ON CONFLICT (borne) DO UPDATE SET defi = excluded.defi, expire = excluded.expire').bind(pk, defi, now + CAT_CHALLENGE_MS),
    ]);
    return refused ?? reply(200, { defi, domaine: CAT_RP_ID, nom: row.nom });
  }

  async function createAccount(request, env, now) {
    const checked = await signedRequest(request, 'cat-compte', now, ACCOUNT_BODY_MAX);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, nom: rawName, lang, cred, codes, conditions } = checked.body;
    const nom = cleanCreatorName(rawName);
    const goodCodes = Array.isArray(codes) && codes.length === CAT_RECOVERY_CODES && new Set(codes).size === codes.length && codes.every((c) => typeof c === 'string' && HEX64.test(c));
    const goodCred = cred && ['id', 'client', 'attestation'].every((k) => typeof cred[k] === 'string');
    if (!nom || !LANGS.includes(lang) || !goodCodes || !goodCred || !Number.isSafeInteger(conditions) || conditions < 1) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    // La même demande renvoyée (réponse perdue en route) : même clé d'accès et mêmes codes, donc le compte déjà créé.
    const mine = await invitationOf(db, pk);
    if (mine?.compte && !mine.revoquee) {
      const same = await db.prepare('SELECT COUNT(*) AS n FROM cat_recup WHERE compte = ?1 AND empreinte IN (SELECT value FROM json_each(?2)) AND EXISTS (SELECT 1 FROM cat_cles WHERE compte = ?1 AND cred_id = ?3)').bind(mine.compte, JSON.stringify(codes), cred.id).first('n');
      if (same === codes.length) return reply(201, shown(mine));
    }
    const { row, refusal } = await creatorOf(db, pk, now);
    if (refusal) return refusal;
    // Un défi ne sert qu'une fois : il est retiré avant même d'être comparé.
    const defi = await db.prepare('DELETE FROM cat_defis WHERE borne = ?1 AND expire >= ?2 RETURNING defi').bind(pk, now).first('defi');
    const key = defi ? await verifyRegistration(cred, defi, { fromB64u, toB64u }) : undefined;
    if (!key) return reply(403, { erreur: 'cle-acces' });
    const taken = () => db.prepare('SELECT 1 AS x FROM cat_comptes WHERE nom = ?1').bind(nom).first();
    if (await taken()) return reply(409, { erreur: 'nom' });
    const id = `c_${newId()}`;
    try {
      const refused = await writeOnce(db, pk, t, [
        ...markSeen(db, pk, t, now),
        // `invitation` est unique : une clé ne crée qu'un compte, même demandé de deux PC à la fois. Révoquée
        // ou périmée entre-temps, elle donne un nom nul, refusé par la table : tout le lot est annulé.
        db.prepare("INSERT INTO cat_comptes (id, sorte, nom, langue, etat, conditions, invitation, cree) VALUES (?1, 'createur', (SELECT ?2 FROM cat_invitations WHERE id = ?5 AND revoquee IS NULL AND compte IS NULL AND expire > ?6), ?3, 'preuve', ?4, ?5, ?6)").bind(id, nom, lang, conditions, row.id, now),
        db.prepare('INSERT INTO cat_cles (compte, cred_id, cle_publique, alg, compteur, cree) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, key.credId, key.publicKey, key.alg, key.counter, now),
        ...codes.map((c) => db.prepare('INSERT INTO cat_recup (compte, empreinte) VALUES (?1, ?2)').bind(id, c)),
        db.prepare('UPDATE cat_invitations SET compte = ?1 WHERE id = ?2').bind(id, row.id),
        journal(db, now, 'compte-cree', id),
      ]);
      if (refused) return refused;
    } catch (e) {
      if (await taken()) return reply(409, { erreur: 'nom' });
      const { refusal: since } = await creatorOf(db, pk, now);
      if (since) return since;
      throw e;
    }
    return reply(201, shown(await invitationOf(db, pk)));
  }

  /** Les routes des bornes (/api/catalogue/…). */
  async function routes(request, env, url, now) {
    const run = { invitation: activate, 'avant-premiere': preview, 'compte/defi': challenge, compte: createAccount }[url.pathname.slice('/api/catalogue/'.length)];
    if (!run) return reply(404, { erreur: 'inconnue' });
    if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
    if (await limited(request, env)) return reply(429, { erreur: 'rythme' });
    return run(request, env, now);
  }

  // ─── Administration ───────────────────────────────────────────────────────────────────────────

  async function listInvitations(db) {
    const { results } = await db.prepare(`${SELECT} ORDER BY i.cree DESC, i.id`).all();
    const index = await db.prepare('SELECT numero, document, signature, at FROM cat_index WHERE canal = ?1 ORDER BY numero DESC LIMIT 1').bind(CAT_CHANNEL).first();
    return reply(200, {
      invitations: results.map((r) => ({
        id: r.id,
        nom: r.nom,
        profil: r.profil ?? '',
        expire: r.expire,
        pc: r.pc,
        pcMax: r.pc_max,
        cree: r.cree,
        revoquee: r.revoquee ?? null,
        ...(r.compte ? { compte: { id: r.compte, nom: r.compte_nom, etat: r.compte_etat, cree: r.compte_cree } } : {}),
      })),
      index: index ? { numero: index.numero, at: index.at, document: index.document, signature: index.signature } : null,
    });
  }

  async function addInvitation(env, body, date, now) {
    const doc = await signedDocument(env, CAT_INVITATION_PREFIX, body);
    if (!doc) return reply(403, { erreur: 'signature' });
    const nom = cleanCreatorName(doc.nom);
    const profil = body.profil === undefined ? '' : body.profil;
    const good =
      typeof doc.id === 'string' && INVITATION_ID.test(doc.id) && typeof doc.cle === 'string' && HEX64.test(doc.cle) && nom === doc.nom && Number.isSafeInteger(doc.expire) && doc.expire > now && Number.isInteger(doc.pc) && doc.pc >= 1 && doc.pc <= CAT_PC_MAX && typeof profil === 'string' && profil.length <= 300 && !CONTROL.test(profil);
    if (!good) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await db.prepare('SELECT 1 AS x FROM cat_invitations WHERE id = ?1 OR cle_empreinte = ?2').bind(doc.id, doc.cle).first()) return reply(409, { erreur: 'existe' });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare('INSERT INTO cat_invitations (id, cle_empreinte, nom, profil, expire, pc_max, document, signature, cree) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)').bind(doc.id, doc.cle, nom, profil, doc.expire, doc.pc, body.b, body.s, now),
      journal(db, now, 'invitation', doc.id, null, body.s),
    ]);
    return refused ?? reply(201, { id: doc.id });
  }

  async function revoke(env, id, body, date, now) {
    if (body.revoquer !== true || (body.motif !== undefined && (typeof body.motif !== 'string' || body.motif.length > 500))) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const row = await db.prepare('SELECT revoquee FROM cat_invitations WHERE id = ?1').bind(id).first();
    if (!row) return reply(404, { erreur: 'inconnue' });
    if (row.revoquee) return reply(200, { id, revoquee: row.revoquee });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare('UPDATE cat_invitations SET revoquee = ?1 WHERE id = ?2').bind(now, id),
      journal(db, now, 'revocation', id, body.motif ?? null),
    ]);
    return refused ?? reply(200, { id, revoquee: now });
  }

  async function publishIndex(env, body, date, now) {
    const doc = await signedDocument(env, CAT_INDEX_PREFIX, body);
    if (!doc) return reply(403, { erreur: 'signature' });
    if (doc.canal !== CAT_CHANNEL || !Number.isSafeInteger(doc.numero) || doc.numero < 1 || !Array.isArray(doc.createurs) || !Array.isArray(doc.oeuvres)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const last = (await db.prepare('SELECT MAX(numero) AS n FROM cat_index WHERE canal = ?1').bind(CAT_CHANNEL).first('n')) ?? 0;
    if (doc.numero <= last) return reply(409, { erreur: 'numero', numero: last });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare('INSERT INTO cat_index (canal, numero, document, signature, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(CAT_CHANNEL, doc.numero, body.b, body.s, now),
      db.prepare('DELETE FROM cat_index WHERE canal = ?1 AND numero <= ?2').bind(CAT_CHANNEL, doc.numero - INDEX_KEPT),
      journal(db, now, 'index', `${CAT_CHANNEL}/${doc.numero}`, null, body.s),
    ]);
    return refused ?? reply(201, { numero: doc.numero });
  }

  /** Les routes de l'administration (signature déjà vérifiée) ; undefined pour les autres. */
  async function admin(env, method, route, raw, date, now) {
    if (!route.startsWith('catalogue/')) return undefined;
    const rest = route.slice('catalogue/'.length);
    if (rest === 'invitations' && method === 'GET') return listInvitations(env.RETOURS);
    const one = /^invitations\/(i_[A-Za-z0-9_-]{10})$/.exec(rest);
    if (rest !== 'invitations' && rest !== 'index' && !one) return reply(404, { erreur: 'inconnue' });
    if (method !== 'POST') return reply(405, { erreur: 'méthode' });
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { erreur: 'forme' });
    if (one) return revoke(env, one[1], body, date, now);
    return rest === 'index' ? publishIndex(env, body, date, now) : addInvitation(env, body, date, now);
  }

  /** Compte du joueur supprimé (op « forget ») : ce PC n'est plus lié à une invitation. */
  const forgotten = (db, pk) => [db.prepare('DELETE FROM cat_invitations_pc WHERE borne = ?1').bind(pk), db.prepare('DELETE FROM cat_defis WHERE borne = ?1').bind(pk)];

  return { routes, admin, forgotten };
}
