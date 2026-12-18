// Catalogue des créateurs, phase 0 : l'avant-première sur invitation.
//
// Borne (POST signé par la clé du joueur, comme les retours) :
//   /api/catalogue/invitation     op « cat-activer » : l'empreinte d'une clé d'invitation, pour ouvrir ce PC
//   /api/catalogue/avant-premiere op « cat-etat »    : où en est l'invitation, et l'index s'il est plus récent
//   /api/catalogue/compte/defi    op « cat-defi »    : le défi WebAuthn à signer, cinq minutes
//   /api/catalogue/compte         op « cat-compte »  : le compte de créateur et sa clé d'accès
//   /api/catalogue/compte/telephone          op « cat-tel-ouvrir »  : créer le compte avec un téléphone
//   /api/catalogue/compte/telephone/etat     op « cat-tel-etat »    : où en est le téléphone
//   /api/catalogue/compte/telephone/valider  op « cat-tel-valider » : le nombre comparé, le compte créé
//   /api/catalogue/compte/telephone/annuler  op « cat-tel-annuler »
//   /api/catalogue/compte/creations            op « cat-creations » : les créations du compte
//   /api/catalogue/compte/creations/deposer    op « cat-depot »     : une création à contrôler (sa fiche, aucun fichier)
//   /api/catalogue/compte/creations/retirer    op « cat-retirer »
//   /api/catalogue/compte/creations/lire       op « cat-creation »  : la fiche en cours d'une de ses créations (catalogue-modifs.mjs)
//   /api/catalogue/compte/creations/modifier   op « cat-modifier »  : la remplacer, même pendant le contrôle ou une fois publiée
//   /api/catalogue/compte/soutien              op « cat-soutien »       : le lien de soutien du créateur (https), ou rien pour l'ôter
//   /api/catalogue/compte/images/envoyer       op « cat-image-envoi »   : une image de la galerie et sa miniature (R2, catalogue-images.mjs)
//   /api/catalogue/compte/images/retirer       op « cat-image-retirer » : une image pas encore dans une création
//   /api/catalogue/images                      op « cat-image »         : les octets d'une image, pour un PC invité
//   /api/catalogue/compte/packs/envoyer        op « cat-pack-depot »    : le détail d'un pack (catalogue-packs.mjs), avant la fiche qui le porte
//   /api/catalogue/pack                        op « cat-pack »          : le détail du pack d'une création, pour un PC invité
//   /api/catalogue/recherche                   op « cat-recherche »     : les packs publiés dont les noms de fichiers répondent
//   /api/catalogue/compte/recuperer            op « cat-recup »      : un code de récupération, ou la clé rendue
//   /api/catalogue/compte/recuperer/defi       op « cat-recup-defi » puis
//   /api/catalogue/compte/recuperer/cle        op « cat-recup-cle »  : la clé d'accès neuve faite sur ce PC
//   /api/catalogue/compte/recuperer/telephone  op « cat-recup-tel »  : la clé d'accès neuve faite au téléphone,
//                                              suivie ensuite par les routes …/compte/telephone/…
// Téléphone (public/createur.js, POST sans signature : le jeton du QR code et le secret de cette page) :
//   /api/catalogue/telephone/{ouvrir,cle,gardes,etat,refuser}
// Administration (signée, voir verifyAdmin dans worker.mjs) :
//   GET  /api/admin/catalogue/invitations        les invités et leur état
//   POST /api/admin/catalogue/invitations        une invitation, signée par la clé d'administration
//   POST /api/admin/catalogue/invitations/<id>   { revoquer: true, motif }
//   POST /api/admin/catalogue/comptes/<id>       { rendre: document signé } ou { effacer: true, motif }
//   GET  /api/admin/catalogue/creations          les créations déposées
//   GET  /api/admin/catalogue/images/<id>[.m]    les octets d'une image de galerie, quel que soit l'état de la création
//   GET  /api/admin/catalogue/packs/<création>   le détail du pack d'une création, quel que soit son état
//   POST /api/admin/catalogue/creations/<id>     { refuser: true, motif } ; publier = un index qui la contient ;
//                                                { retirer: true } : retrait muet d'une création publiée (aucun motif)
//                                                { modifier: <fiche> }, { vu: true }, { adopter: true } : voir catalogue-modifs.mjs
//   POST /api/admin/catalogue/index              l'index d'avant-première, signé, de numéro croissant ; `ouvert: true`
//                                                dans le document signé ouvre la lecture à tout le monde (voir isOpen)
//
// Ouverture : tant que l'index signé ne dit pas `ouvert`, seules les bornes invitées lisent. Une fois ouvert, toute borne
// (sans clé d'invitation) lit l'index, ses images et les avis ; l'invitation ne sert plus qu'à créer un compte. L'état est
// celui du dernier index, signé par la console : le service ne peut ni l'ouvrir ni le refermer seul.
//
// Le service ne reçoit jamais une clé d'invitation ni un code de récupération : seulement leurs
// empreintes. Il ne peut fabriquer ni invitation ni index : la borne vérifie la signature des deux.

import { catalogueImages } from './catalogue-images.mjs';
import { cataloguePacks } from './catalogue-packs.mjs';
import { catalogueReviews } from './catalogue-avis.mjs';
import { catalogueModifs } from './catalogue-modifs.mjs';

/** Documents signés par l'administration : ce préfixe, puis le texte du document. Les mêmes que creator-catalog.ts. */
export const CAT_INVITATION_PREFIX = 'cyberpinball:catalogue-invitation:v1\n';
export const CAT_INDEX_PREFIX = 'cyberpinball:catalogue-index:v1\n';
export const CAT_RETURN_PREFIX = 'cyberpinball:catalogue-rendre:v1\n';
export const CAT_CHANNEL = 'avant-premiere';
/** La clé que l'équipe rend vaut quelques jours au plus. */
export const CAT_RETURN_MAX_MS = 7 * 86_400_000;
/** La preuve donnée (code ou clé rendue), le temps de créer la clé d'accès neuve. */
export const CAT_RECOVERY_MS = 30 * 60_000;
/** Essais manqués d'un code ou d'une clé rendue, par borne et par adresse, sur une heure. */
export const CAT_TRIES = 10;
export const CAT_TRIES_MS = 60 * 60_000;
const TRY_PREFIX = 'cyberpinball:catalogue-essai:v1\n';
/** Domaine des clés d'accès : le domaine du projet, pour que la clé serve aussi au futur portail, où qu'il soit. */
export const CAT_RP_ID = 'cyberpinball.com';
/** Page de la cérémonie, livrée avec Cyber Pinball (app/src/creator-passkey.ts). */
export const CAT_ORIGINS = ['https://t.cyberpinball.com'];
export const CAT_PC_MAX = 10;
export const CAT_RECOVERY_CODES = 10;
export const CAT_CHALLENGE_MS = 5 * 60_000;
/** Le QR code attend un téléphone, puis le téléphone a le temps de créer sa clé et de garder ses codes. */
export const CAT_PHONE_WAIT_MS = 5 * 60_000;
export const CAT_PHONE_OPEN_MS = 10 * 60_000;
/** Empreintes du jeton et du secret, gardées à leur place. Le premier : le même que creator-catalog.ts. */
export const CAT_PHONE_TOKEN_PREFIX = 'cyberpinball:catalogue-telephone:v1\n';
const PHONE_SECRET_PREFIX = 'cyberpinball:catalogue-telephone-secret:v1\n';
const PHONE_TOKEN = /^[A-Za-z0-9_-]{22}$/;
/** Index gardés : le dernier est servi, les précédents servent de trace. */
const INDEX_KEPT = 10;
const ACCOUNT_BODY_MAX = 16_384;
/** Algorithmes des clés d'accès (COSE) : ES256, Ed25519, et RS256 (Windows Hello sur certaines puces TPM). */
const ALGORITHMS = [-7, -8, -257];

/** Fiche d'une création (WORK_JSON_MAX de creator-work.ts), et ce qu'un compte peut en garder. */
export const CAT_SHEET_MAX = 16_000;
/** Fiche d'un pack (PACK_SHEET_MAX de creator-work.ts) : plus large, à cause de la liste de ses jeux. */
export const CAT_PACK_SHEET_MAX = 26_000;
export const CAT_PACK_FILES_MAX = 1000;
export const CAT_PACK_GAMES_MAX = 1500;
export const CAT_AWAITING_MAX = 10;
export const CAT_WORKS_MAX = 100;
/** Créations publiées qu'il faut avoir pour ouvrir le Catalogue à tous (décision du 16/12/2026). */
export const CAT_OPEN_MIN = 5;
const DEPOT_BODY_MAX = CAT_PACK_SHEET_MAX + 10_000;
const WORK_ID = /^o_[A-Za-z0-9_-]{4,37}$/;
const INVITATION_ID = /^i_[A-Za-z0-9_-]{10}$/;
const ACCOUNT_ID = /^c_[A-Za-z0-9_-]{4,40}$/;
const IMAGE_ID = /^g_[A-Za-z0-9_-]{10,22}$/;
/** Une vidéo d'aperçu reste chez son créateur : seul son poids annoncé est borné ici (la borne le vérifie au téléchargement). */
const CAT_VIDEO_BYTES_MAX = 12 * 1024 * 1024;
const CONTROL = /\p{Cc}/u;

/** Adresse du lien de soutien : https seulement, sans identifiant ni signe de contrôle, 200 signes au plus (cleanSupportLink, creator-catalog.ts). */
export function cleanSupportLink(value) {
  if (typeof value !== 'string' || value.length > 200 || CONTROL.test(value)) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.') ? url.href : undefined;
  } catch {
    return undefined;
  }
}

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
  const { cleanText, cleanWho, reply, limited, boundedText, verifySigned, sha256hex, signedRequest, seen, markSeen, writeOnce, fromB64, fromB64u, toB64u, fromHex, ed25519, newId, adminKey, HEX64, LANGS } = core;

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
    (SELECT COUNT(*) FROM cat_depots_pc d WHERE d.compte = i.compte) AS depots,
    (SELECT s.lien FROM cat_soutiens s WHERE s.compte = i.compte) AS soutien,
    c.nom AS compte_nom, c.etat AS compte_etat, c.cree AS compte_cree, r.expire AS rendu_expire, r.utilise AS rendu_utilise
    FROM cat_invitations i LEFT JOIN cat_comptes c ON c.id = i.compte LEFT JOIN cat_rendus r ON r.compte = i.compte`;

  /** L'invitation qui ouvre cette borne ; une invitation valable passe avant une révoquée. */
  const invitationOf = (db, pk) =>
    db.prepare(`${SELECT} WHERE i.id IN (SELECT invitation FROM cat_invitations_pc WHERE borne = ?1) ORDER BY i.revoquee IS NOT NULL, i.cree DESC LIMIT 1`).bind(pk).first();

  /** Le dernier index publié, tel que la console l'a signé. */
  const latestIndex = (db, above = 0) => db.prepare('SELECT numero, document, signature FROM cat_index WHERE canal = ?1 AND numero > ?2 ORDER BY numero DESC LIMIT 1').bind(CAT_CHANNEL, above).first();

  /** Le Catalogue est-il ouvert à tous ? Oui si le dernier index signé le dit. */
  async function isOpen(db) {
    const last = await latestIndex(db);
    try {
      return last ? JSON.parse(last.document).ouvert === true : false;
    } catch {
      return false;
    }
  }

  /**
   * Ce qu'une borne a le droit de lire : son invitation si elle est valable, sinon, une fois le Catalogue ouvert, un droit
   * sans invitation (`compte: null`) ; rien (ou l'invitation révoquée) tant qu'il est fermé. Créer un compte et déposer
   * n'utilisent jamais ce droit : ils restent à l'invitation (invitationOf, authorOf).
   */
  async function readerOf(db, pk) {
    const row = await invitationOf(db, pk);
    if (row && !row.revoquee) return row;
    return (await isOpen(db)) ? { compte: null, revoquee: null, ouvert: true } : row;
  }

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
    const row = await readerOf(env.RETOURS, checked.body.pk);
    if (!row) return reply(403, { erreur: 'invitation' });
    if (row.revoquee) return reply(410, { erreur: 'revoquee' });
    const have = Number.isSafeInteger(checked.body.n) ? checked.body.n : 0;
    const index = await latestIndex(env.RETOURS, have);
    // Retirées depuis leur publication (ou d'un invité révoqué) : masquées sans attendre un index neuf.
    const { results } = await env.RETOURS.prepare("SELECT o.id FROM cat_oeuvres o LEFT JOIN cat_invitations i ON i.compte = o.compte WHERE o.publiee IS NOT NULL AND (o.etat IN ('retiree', 'refusee') OR i.id IS NULL OR i.revoquee IS NOT NULL)").all();
    // Ce PC peut-il déposer pour ce compte ? Le service seul le sait : la borne en garde une copie (`where`) qu'elle refait d'ici.
    const depot = row.compte && !row.ouvert ? Boolean(await env.RETOURS.prepare('SELECT 1 AS x FROM cat_depots_pc WHERE compte = ?1 AND borne = ?2').bind(row.compte, checked.body.pk).first()) : undefined;
    // Ouvert à tous, sans invitation : seulement l'index (la borne en vérifie la signature, `ouvert` compris) et les retraits.
    return reply(200, { ...(row.ouvert ? { ouvert: true } : shown(row)), ...(depot === undefined ? {} : { depot }), retirees: results.map((r) => r.id), ...(index ? { index: { b: index.document, s: index.signature } } : {}) });
  }

  // ─── Les créations ────────────────────────────────────────────────────────────────────────────────

  /** Le compte de créateur de cette borne, si c'est le PC qui l'a créé ou retrouvé, ou la réponse qui l'arrête. */
  async function authorOf(db, pk) {
    const row = await invitationOf(db, pk);
    if (!row) return { refusal: reply(403, { erreur: 'invitation' }) };
    if (row.revoquee) return { refusal: reply(410, { erreur: 'revoquee' }) };
    if (!row.compte || !(await db.prepare('SELECT 1 AS x FROM cat_depots_pc WHERE compte = ?1 AND borne = ?2').bind(row.compte, pk).first())) return { refusal: reply(403, { erreur: 'pc-depot' }) };
    return { compte: row.compte };
  }

  const ownWorks = async (db, compte) => {
    const { results } = await db.prepare('SELECT o.id, o.etat, o.fiche, o.motif, o.depose, m.equipe, m.motif_modif, (r.oeuvre IS NOT NULL) AS modification FROM cat_oeuvres o LEFT JOIN cat_modifs m ON m.oeuvre = o.id LEFT JOIN cat_revisions r ON r.oeuvre = o.id WHERE o.compte = ?1 ORDER BY o.depose DESC, o.id LIMIT ?2').bind(compte, CAT_WORKS_MAX).all();
    return results.map((r) => {
      const fiche = JSON.parse(r.fiche);
      // Champs ajoutés pour la modification : une borne qui ne les connaît pas les ignore.
      return { id: r.id, titre: fiche.titre, version: fiche.version, etat: r.etat, ...(r.motif ? { motif: r.motif } : {}), depose: r.depose, ...(r.modification ? { modification: true } : {}), ...(r.motif_modif ? { motifModification: r.motif_modif } : {}), ...(r.equipe ? { equipe: r.equipe } : {}) };
    });
  };

  async function works(request, env, now) {
    const checked = await signedRequest(request, 'cat-creations', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { compte, refusal } = await authorOf(env.RETOURS, checked.body.pk);
    return refusal ?? reply(200, { creations: await ownWorks(env.RETOURS, compte), soutien: (await env.RETOURS.prepare('SELECT lien FROM cat_soutiens WHERE compte = ?1').bind(compte).first('lien')) ?? null });
  }

  /** Le lien de soutien du créateur (§ 14, point 9) : https de son choix, ou `null` pour l'ôter. Il rejoint l'index à la prochaine publication. */
  async function support(request, env, now) {
    const checked = await signedRequest(request, 'cat-soutien', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, lien } = checked.body;
    const clean = lien === null ? null : cleanSupportLink(lien);
    if (clean === undefined) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      clean === null ? db.prepare('DELETE FROM cat_soutiens WHERE compte = ?1').bind(compte) : db.prepare('INSERT INTO cat_soutiens (compte, lien, at) VALUES (?1, ?2, ?3) ON CONFLICT (compte) DO UPDATE SET lien = excluded.lien, at = excluded.at').bind(compte, clean, now),
    ]);
    return refused ?? reply(200, { soutien: clean });
  }

  /** Les catégories d'une partie, les anciennes (table, topper, media) comprises : un test les compare à WORK_KINDS (creator-kinds.ts). */
  const CAT_KINDS = new Set([
    'table-vpx', 'table-fpt', 'b2s', 'fronton-image', 'media-wheel', 'media-playfield', 'media-backglass', 'media-dmd', 'media-fulldmd', 'media-topper', 'media-loading',
    'media-audio', 'media-audiolaunch', 'media-gameinfo', 'media-gamehelp', 'media-realdmd', 'media-realcolordmd', 'media-other', 'pup', 'altsound', 'altcolor', 'pov', 'dof', 'music',
    'table', 'topper', 'media',
  ]);
  const plain = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

  /** Le résumé d'un pack : l'empreinte de son détail (gardé à part), le nombre de fichiers et d'octets, les jeux ; la console et les bornes revérifient (readWorkPack). */
  const goodPack = (p) =>
    plain(p) &&
    CAT_KINDS.has(p.sorte) &&
    !p.sorte.startsWith('table') &&
    Number.isSafeInteger(p.nombre) &&
    p.nombre >= 1 &&
    p.nombre <= CAT_PACK_FILES_MAX &&
    Number.isSafeInteger(p.octets) &&
    p.octets >= 0 &&
    typeof p.empreinte === 'string' &&
    HEX64.test(p.empreinte) &&
    Array.isArray(p.jeux) &&
    p.jeux.length <= CAT_PACK_GAMES_MAX &&
    p.jeux.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(id)) &&
    (p.base === undefined || (typeof p.base === 'string' && p.base.length <= 500));

  /** Images animées (hébergées, comme la galerie) et vidéos (chez leur créateur) : forme seulement, la borne et la console relisent tout. Elles exigent une image fixe, l'affiche. */
  const goodMotion = (f) => {
    if (f.animes === undefined && f.videos === undefined) return true;
    if (!Array.isArray(f.galerie) || !f.galerie.length) return false;
    const animes = f.animes === undefined || (Array.isArray(f.animes) && f.animes.length <= 3 && f.animes.every((g) => plain(g) && IMAGE_ID.test(g.id) && HEX64.test(g.sha256) && HEX64.test(g.mini)));
    const videos =
      f.videos === undefined ||
      (Array.isArray(f.videos) &&
        f.videos.length <= 3 &&
        f.videos.every(
          (v) =>
            plain(v) &&
            typeof v.url === 'string' &&
            v.url.length <= 500 &&
            v.url.startsWith('https://') &&
            Number.isSafeInteger(v.taille) &&
            v.taille >= 1 &&
            v.taille <= CAT_VIDEO_BYTES_MAX &&
            typeof v.sha256 === 'string' &&
            HEX64.test(v.sha256) &&
            typeof v.duree === 'number' &&
            v.duree > 0 &&
            v.duree <= 20.5 &&
            f.galerie.some((g) => g.id === v.affiche),
        ));
    return animes && videos;
  };

  /**
   * Un fichier : taille et empreinte du fichier toujours, une adresse https, et son mode. `telechargement` : l'adresse est
   * celle du fichier, la borne le télécharge ; `reference` (« par ma page ») : c'est celle de la page de son créateur, le
   * joueur y prend le fichier. Une borne d'avant ce contrôle lit les deux de la même façon (readWorkSheet).
   */
  const goodPart = (p) =>
    plain(p) &&
    CAT_KINDS.has(p.sorte) &&
    typeof p.nom === 'string' &&
    p.nom.length >= 1 &&
    p.nom.length <= 180 &&
    Number.isSafeInteger(p.taille) &&
    p.taille >= 1 &&
    typeof p.sha256 === 'string' &&
    HEX64.test(p.sha256) &&
    typeof p.url === 'string' &&
    p.url.length <= 500 &&
    p.url.startsWith('https://') &&
    (p.permission === 'telechargement' || p.permission === 'reference');

  /** La forme d'une fiche ; la console et les bornes revérifient chaque champ (readWorkSheet). */
  const goodSheet = (f) =>
    plain(f) &&
    [f.titre, f.version].every((s) => typeof s === 'string' && s.trim() && s.length <= 120 && !CONTROL.test(s)) &&
    Array.isArray(f.parties) &&
    (f.parties.length >= 1 || goodPack(f.pack)) &&
    f.parties.length <= 12 &&
    f.parties.every(goodPart) &&
    (f.pack === undefined || goodPack(f.pack)) &&
    (f.tables === undefined || (Array.isArray(f.tables) && f.tables.length <= 8 && f.tables.every((x) => plain(x) && typeof x.titre === 'string'))) &&
    (f.proprietes === undefined || plain(f.proprietes)) &&
    (f.galerie === undefined || (Array.isArray(f.galerie) && f.galerie.length <= 10 && f.galerie.every((g) => plain(g) && IMAGE_ID.test(g.id) && HEX64.test(g.sha256) && HEX64.test(g.mini)))) &&
    goodMotion(f) &&
    new TextEncoder().encode(JSON.stringify(f)).length <= (f.pack === undefined ? CAT_SHEET_MAX : CAT_PACK_SHEET_MAX);

  async function submit(request, env, now) {
    const checked = await signedRequest(request, 'cat-depot', now, DEPOT_BODY_MAX);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, fiche } = checked.body;
    if (!goodSheet(fiche)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    // Les images de la galerie sont celles de ce compte, avec les empreintes que la fiche annonce.
    if (!(await images.ownsAll(db, compte, fiche.galerie)) || !(await images.ownsAll(db, compte, fiche.animes, true))) return reply(409, { erreur: 'image' });
    // Le pack de la fiche : son détail a été envoyé avant, par ce compte, avec ce nombre de fichiers et d'octets.
    if (!(await packs.owns(db, compte, fiche.pack))) return reply(409, { erreur: 'pack' });
    const text = JSON.stringify(fiche);
    // La même fiche renvoyée, sa réponse perdue en route : la création déjà déposée.
    const same = await db.prepare("SELECT id FROM cat_oeuvres WHERE compte = ?1 AND fiche = ?2 AND etat IN ('a_controler', 'publiee')").bind(compte, text).first('id');
    if (same) return reply(201, { id: same, creations: await ownWorks(db, compte) });
    const counts = await db.prepare("SELECT COUNT(*) AS n, SUM(etat = 'a_controler') AS attente FROM cat_oeuvres WHERE compte = ?1").bind(compte).first();
    if (counts.n >= CAT_WORKS_MAX || counts.attente >= CAT_AWAITING_MAX) return reply(409, { erreur: 'trop' });
    const id = `o_${newId()}`;
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare("INSERT INTO cat_oeuvres (id, compte, etat, fiche, depose) VALUES (?1, ?2, 'a_controler', ?3, ?4)").bind(id, compte, text, now),
      ...images.linking(db, id, fiche.galerie),
      ...images.linking(db, id, fiche.animes),
      ...packs.linking(db, id, fiche.pack),
      journal(db, now, 'depot', id),
    ]);
    return refused ?? reply(201, { id, creations: await ownWorks(db, compte) });
  }

  async function withdraw(request, env, now) {
    const checked = await signedRequest(request, 'cat-retirer', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, id } = checked.body;
    if (typeof id !== 'string' || !WORK_ID.test(id)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    // La création d'un autre : comme si elle n'existait pas.
    if (!(await db.prepare('SELECT 1 AS x FROM cat_oeuvres WHERE id = ?1 AND compte = ?2').bind(id, compte).first())) return reply(404, { erreur: 'creation' });
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare("UPDATE cat_oeuvres SET etat = 'retiree', motif = NULL WHERE id = ?1 AND compte = ?2").bind(id, compte),
      journal(db, now, 'retrait', id),
    ]);
    if (!refused) await sweeping(env, now);
    return refused ?? reply(200, { creations: await ownWorks(db, compte) });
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

  const goodCodes = (codes) => Array.isArray(codes) && codes.length === CAT_RECOVERY_CODES && new Set(codes).size === codes.length && codes.every((c) => typeof c === 'string' && HEX64.test(c));
  const goodCred = (cred) => Boolean(cred) && ['id', 'client', 'attestation'].every((k) => typeof cred[k] === 'string');

  async function createAccount(request, env, now) {
    const checked = await signedRequest(request, 'cat-compte', now, ACCOUNT_BODY_MAX);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, nom: rawName, lang, cred, codes, conditions } = checked.body;
    const nom = cleanCreatorName(rawName);
    if (!nom || !LANGS.includes(lang) || !goodCodes(codes) || !goodCred(cred) || !Number.isSafeInteger(conditions) || conditions < 1) return reply(400, { erreur: 'forme' });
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
    return writeAccount(db, pk, t, now, row, { nom, lang, conditions, key, codes });
  }

  const nameTaken = async (db, nom) => (await db.prepare('SELECT 1 AS x FROM cat_comptes WHERE nom = ?1').bind(nom).first()) !== null;

  /** Écrit le compte, sa clé d'accès et ses codes d'un seul lot, avec `also` ; rend la réponse à la borne. */
  async function writeAccount(db, pk, t, now, row, { nom, lang, conditions, key, codes }, also = []) {
    const taken = () => nameTaken(db, nom);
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
        db.prepare('INSERT INTO cat_depots_pc (compte, borne, at) VALUES (?1, ?2, ?3)').bind(id, pk, now),
        journal(db, now, 'compte-cree', id),
        ...also,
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

  // ─── Retrouver un compte : un code de récupération, ou la clé que l'équipe rend ──────────────────
  //
  // La borne donne la preuve (son empreinte), puis une clé d'accès neuve est créée, ici ou au téléphone.
  // Rien n'est consommé avant que cette clé remplace l'ancienne.

  /** Le compte que cette preuve rend, ou la réponse qui la refuse. */
  async function recoverable(db, moyen, empreinte, now) {
    const [table, column] = moyen === 'code' ? ['cat_recup', 'empreinte'] : ['cat_rendus', 'cle_empreinte'];
    const row = await db
      .prepare(`SELECT p.*, c.nom, c.langue, c.conditions, i.revoquee FROM ${table} p JOIN cat_comptes c ON c.id = p.compte LEFT JOIN cat_invitations i ON i.compte = c.id WHERE p.${column} = ?1`)
      .bind(empreinte)
      .first();
    if (!row) return { refusal: reply(404, { erreur: 'code' }) };
    if (row.utilise) return { refusal: reply(410, { erreur: 'utilise' }) };
    if (moyen === 'cle' && row.expire <= now) return { refusal: reply(410, { erreur: 'expiree' }) };
    if (row.revoquee) return { refusal: reply(410, { erreur: 'revoquee' }) };
    return { row };
  }

  async function recover(request, env, now) {
    const checked = await signedRequest(request, 'cat-recup', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, code, cle } = checked.body;
    if (![code, cle].every((h) => typeof h === 'string' && HEX64.test(h))) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    // Les essais manqués sont comptés par borne et par adresse (son empreinte, gardée une heure).
    const address = await sha256hex(new TextEncoder().encode(TRY_PREFIX + (request.headers.get('CF-Connecting-IP') ?? '')));
    const who = [`borne:${pk}`, `ip:${address}`];
    const tries = await db.prepare('SELECT MAX(n) AS n FROM (SELECT COUNT(*) AS n FROM cat_essais WHERE qui IN (?1, ?2) AND at > ?3 GROUP BY qui)').bind(...who, now - CAT_TRIES_MS).first('n');
    if (tries >= CAT_TRIES) return reply(429, { erreur: 'essais' });
    // La saisie est la même pour les deux : la borne envoie l'empreinte de chacune des lectures.
    let moyen = 'code';
    let found = await recoverable(db, moyen, code, now);
    if (found.refusal?.status === 404) {
      moyen = 'cle';
      found = await recoverable(db, moyen, cle, now);
    }
    if (found.refusal) {
      await db.batch([db.prepare('DELETE FROM cat_essais WHERE at <= ?1').bind(now - CAT_TRIES_MS), ...who.map((q) => db.prepare('INSERT INTO cat_essais (qui, at) VALUES (?1, ?2)').bind(q, now))]);
      return found.refusal;
    }
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare('DELETE FROM cat_reprises WHERE borne = ?1 OR expire < ?2').bind(pk, now),
      db.prepare('INSERT INTO cat_reprises (borne, compte, moyen, empreinte, expire) VALUES (?1, ?2, ?3, ?4, ?5)').bind(pk, found.row.compte, moyen, moyen === 'code' ? code : cle, now + CAT_RECOVERY_MS),
    ]);
    return refused ?? reply(200, { nom: found.row.nom, moyen });
  }

  /** La récupération en cours de cette borne, sa preuve revérifiée, ou la réponse qui l'arrête. */
  async function recovering(db, pk, now) {
    const reprise = await db.prepare('SELECT * FROM cat_reprises WHERE borne = ?1 AND expire >= ?2').bind(pk, now).first();
    if (!reprise) return { refusal: reply(404, { erreur: 'perime' }) };
    const { row, refusal } = await recoverable(db, reprise.moyen, reprise.empreinte, now);
    return refusal ? { refusal } : { reprise, row };
  }

  async function recoverChallenge(request, env, now) {
    const checked = await signedRequest(request, 'cat-recup-defi', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t } = checked.body;
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { row, refusal } = await recovering(db, pk, now);
    if (refusal) return refusal;
    const defi = toB64u(crypto.getRandomValues(new Uint8Array(32)));
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare('DELETE FROM cat_defis WHERE expire < ?1').bind(now),
      db.prepare('INSERT INTO cat_defis (borne, defi, expire) VALUES (?1, ?2, ?3) ON CONFLICT (borne) DO UPDATE SET defi = excluded.defi, expire = excluded.expire').bind(pk, defi, now + CAT_CHALLENGE_MS),
    ]);
    return refused ?? reply(200, { defi, domaine: CAT_RP_ID, nom: row.nom });
  }

  async function recoverKey(request, env, now) {
    const checked = await signedRequest(request, 'cat-recup-cle', now, ACCOUNT_BODY_MAX);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, cred, codes } = checked.body;
    if (!goodCred(cred) || (codes !== undefined && !goodCodes(codes))) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    // La même demande renvoyée, sa réponse perdue en route : cette clé d'accès est déjà celle du compte.
    const mine = await invitationOf(db, pk);
    if (mine?.compte && !mine.revoquee && (await db.prepare('SELECT 1 AS x FROM cat_cles WHERE compte = ?1 AND cred_id = ?2').bind(mine.compte, cred.id).first())) return reply(201, shown(mine));
    const { reprise, refusal } = await recovering(db, pk, now);
    if (refusal) return refusal;
    const defi = await db.prepare('DELETE FROM cat_defis WHERE borne = ?1 AND expire >= ?2 RETURNING defi').bind(pk, now).first('defi');
    const key = defi ? await verifyRegistration(cred, defi, { fromB64u, toB64u }) : undefined;
    if (!key) return reply(403, { erreur: 'cle-acces' });
    return restore(db, pk, t, now, reprise, key, codes);
  }

  async function recoverPhone(request, env, now) {
    const checked = await signedRequest(request, 'cat-recup-tel', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, jeton, lang } = checked.body;
    if (!LANGS.includes(lang) || typeof jeton !== 'string' || !HEX64.test(jeton)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { row, refusal } = await recovering(db, pk, now);
    if (refusal) return refusal;
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare('DELETE FROM cat_telephones WHERE borne = ?1 OR expire < ?2').bind(pk, now),
      db.prepare("INSERT INTO cat_telephones (borne, jeton, nom, langue, conditions, etat, expire) VALUES (?1, ?2, ?3, ?4, ?5, 'attente', ?6)").bind(pk, jeton, row.nom, lang, row.conditions, now + CAT_PHONE_WAIT_MS),
      db.prepare('UPDATE cat_reprises SET jeton = ?1, expire = ?2 WHERE borne = ?3').bind(jeton, now + CAT_RECOVERY_MS, pk),
    ]);
    return refused ?? reply(201, { etat: 'attente', reste: CAT_PHONE_WAIT_MS });
  }

  /**
   * La clé d'accès neuve remplace les anciennes, et ce PC est lié au compte, même au-delà du nombre de PC de
   * l'invitation. Avec un code, il est consommé ; avec la clé rendue, les anciens codes laissent place à dix neufs.
   */
  async function restore(db, pk, t, now, reprise, key, codes, also = []) {
    const { refusal } = await recoverable(db, reprise.moyen, reprise.empreinte, now);
    if (refusal) return refusal;
    const { compte, moyen, empreinte } = reprise;
    if (moyen === 'cle' && !goodCodes(codes)) return reply(400, { erreur: 'forme' });
    // La preuve doit tenir au moment d'écrire : sinon le compte est nul, refusé par la table, et tout le lot
    // est annulé. Un code ne sert donc qu'une fois, même demandé de deux PC à la fois.
    const proof =
      moyen === 'code'
        ? 'SELECT r.compte FROM cat_recup r JOIN cat_invitations i ON i.compte = r.compte WHERE r.compte = ?1 AND r.empreinte = ?2 AND r.utilise IS NULL AND i.revoquee IS NULL AND ?7 > 0'
        : 'SELECT r.compte FROM cat_rendus r JOIN cat_invitations i ON i.compte = r.compte WHERE r.compte = ?1 AND r.cle_empreinte = ?2 AND r.utilise IS NULL AND i.revoquee IS NULL AND r.expire > ?7';
    try {
      const refused = await writeOnce(db, pk, t, [
        ...markSeen(db, pk, t, now),
        db.prepare('DELETE FROM cat_cles WHERE compte = ?1').bind(compte),
        db.prepare(`INSERT INTO cat_cles (compte, cred_id, cle_publique, alg, compteur, cree) VALUES ((${proof}), ?3, ?4, ?5, ?6, ?7)`).bind(compte, empreinte, key.credId, key.publicKey, key.alg, key.counter, now),
        ...(moyen === 'code'
          ? [db.prepare('UPDATE cat_recup SET utilise = ?1 WHERE compte = ?2 AND empreinte = ?3').bind(now, compte, empreinte)]
          : [
              db.prepare('UPDATE cat_rendus SET utilise = ?1 WHERE compte = ?2').bind(now, compte),
              db.prepare('DELETE FROM cat_recup WHERE compte = ?1').bind(compte),
              ...codes.map((c) => db.prepare('INSERT INTO cat_recup (compte, empreinte) VALUES (?1, ?2)').bind(compte, c)),
            ]),
        db.prepare('DELETE FROM cat_invitations_pc WHERE borne = ?1').bind(pk),
        db.prepare('INSERT INTO cat_invitations_pc (invitation, borne, at) SELECT id, ?1, ?2 FROM cat_invitations WHERE compte = ?3').bind(pk, now, compte),
        db.prepare('DELETE FROM cat_reprises WHERE borne = ?1').bind(pk),
        // Retrouvé : ce PC seul dépose désormais, les précédents (perdus) ne le peuvent plus.
        db.prepare('DELETE FROM cat_depots_pc WHERE compte = ?1').bind(compte),
        db.prepare('INSERT INTO cat_depots_pc (compte, borne, at) VALUES (?1, ?2, ?3)').bind(compte, pk, now),
        journal(db, now, 'compte-recupere', compte, moyen),
        ...also,
      ]);
      if (refused) return refused;
    } catch (e) {
      const { refusal: since } = await recoverable(db, moyen, empreinte, now);
      if (since) return since;
      throw e;
    }
    return reply(201, shown(await invitationOf(db, pk)));
  }

  // ─── Le compte créé avec un téléphone ─────────────────────────────────────────────────────────────
  //
  // La borne montre un QR code (un jeton au hasard) ; le premier téléphone qui l'ouvre s'y lie par son
  // secret, crée la clé d'accès et garde les codes. Rien n'est créé avant que le joueur ait vu le même
  // nombre sur les deux écrans et validé sur la borne : un QR code vu par un autre ne lui donne rien.

  const remaining = (row, now) => Math.max(0, row.expire - now);

  async function openPhone(request, env, now) {
    const checked = await signedRequest(request, 'cat-tel-ouvrir', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, jeton, nom: rawName, lang, conditions } = checked.body;
    const nom = cleanCreatorName(rawName);
    if (!nom || !LANGS.includes(lang) || typeof jeton !== 'string' || !HEX64.test(jeton) || !Number.isSafeInteger(conditions) || conditions < 1) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { refusal } = await creatorOf(db, pk, now);
    if (refusal) return refusal;
    if (await nameTaken(db, nom)) return reply(409, { erreur: 'nom' });
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare('DELETE FROM cat_telephones WHERE borne = ?1 OR expire < ?2').bind(pk, now),
      db.prepare("INSERT INTO cat_telephones (borne, jeton, nom, langue, conditions, etat, expire) VALUES (?1, ?2, ?3, ?4, ?5, 'attente', ?6)").bind(pk, jeton, nom, lang, conditions, now + CAT_PHONE_WAIT_MS),
    ]);
    return refused ?? reply(201, { etat: 'attente', reste: CAT_PHONE_WAIT_MS });
  }

  /** L'inscription en cours de cette borne, pour ce QR code ; undefined si elle est finie ou remplacée. */
  const phoneOf = (db, pk, jeton, now) => db.prepare('SELECT * FROM cat_telephones WHERE borne = ?1 AND jeton = ?2 AND expire >= ?3').bind(pk, String(jeton), now).first();

  async function phoneState(request, env, now) {
    const checked = await signedRequest(request, 'cat-tel-etat', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const row = await phoneOf(env.RETOURS, checked.body.pk, checked.body.jeton, now);
    if (!row) return reply(404, { erreur: 'perime' });
    return reply(200, { etat: row.etat, reste: remaining(row, now), ...(row.nombre ? { nombre: row.nombre } : {}) });
  }

  async function confirmPhone(request, env, now) {
    const checked = await signedRequest(request, 'cat-tel-valider', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, jeton, nombre } = checked.body;
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const phone = await phoneOf(db, pk, jeton, now);
    if (!phone || !['gardes', 'fini'].includes(phone.etat)) return reply(404, { erreur: 'perime' });
    if (phone.nombre !== nombre) return reply(403, { erreur: 'nombre' });
    if (phone.etat === 'fini') {
      // Déjà fait, réponse perdue en route.
      const mine = await invitationOf(db, pk);
      return mine?.compte && !mine.revoquee ? reply(201, shown(mine)) : reply(404, { erreur: 'perime' });
    }
    const reprise = await db.prepare('SELECT * FROM cat_reprises WHERE borne = ?1 AND jeton = ?2 AND expire >= ?3').bind(pk, phone.jeton, now).first();
    if (reprise) {
      const key = { credId: phone.cred_id, publicKey: new Uint8Array(phone.cle_publique), alg: phone.alg, counter: phone.compteur };
      return restore(db, pk, t, now, reprise, key, phone.codes ? JSON.parse(phone.codes) : undefined, [phoneDone(db, pk, now)]);
    }
    const { row, refusal } = await creatorOf(db, pk, now);
    if (refusal) return refusal;
    const key = { credId: phone.cred_id, publicKey: new Uint8Array(phone.cle_publique), alg: phone.alg, counter: phone.compteur };
    // Un jeton de récupération dont la preuve a expiré : jamais un compte neuf à la place.
    if (!phone.codes) return reply(404, { erreur: 'perime' });
    return writeAccount(db, pk, t, now, row, { nom: phone.nom, lang: phone.langue, conditions: phone.conditions, key, codes: JSON.parse(phone.codes) }, [phoneDone(db, pk, now)]);
  }

  /** La ligne reste un moment, vidée de sa clé : le téléphone y lit que c'est fini. */
  const phoneDone = (db, pk, now) => db.prepare("UPDATE cat_telephones SET etat = 'fini', cle_publique = NULL, codes = NULL, defi = NULL, expire = ?1 WHERE borne = ?2").bind(now + CAT_PHONE_OPEN_MS, pk);

  async function cancelPhone(request, env, now) {
    const checked = await signedRequest(request, 'cat-tel-annuler', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, jeton } = checked.body;
    await env.RETOURS.prepare("DELETE FROM cat_telephones WHERE borne = ?1 AND jeton = ?2 AND etat <> 'fini'").bind(pk, String(jeton)).run();
    return reply(200, {});
  }

  /** Une demande du téléphone : son corps, et les empreintes de son jeton et de son secret. */
  async function fromPhone(request, run, env, now) {
    let body;
    try {
      body = JSON.parse((await boundedText(request, ACCOUNT_BODY_MAX)) ?? '');
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    if (!body || [body.jeton, body.secret].some((s) => typeof s !== 'string' || !PHONE_TOKEN.test(s))) return reply(400, { erreur: 'forme' });
    const hash = (prefix, text) => sha256hex(new TextEncoder().encode(prefix + text));
    const jeton = await hash(CAT_PHONE_TOKEN_PREFIX, body.jeton);
    const secret = await hash(PHONE_SECRET_PREFIX, body.secret);
    const db = env.RETOURS;
    // `reprise` : « code » ou « cle » quand ce QR code retrouve un compte au lieu d'en créer un.
    const find = () => db.prepare('SELECT t.*, r.moyen AS reprise FROM cat_telephones t LEFT JOIN cat_reprises r ON r.borne = t.borne AND r.jeton = t.jeton WHERE t.jeton = ?1 AND t.expire >= ?2').bind(jeton, now).first();
    const row = await find();
    if (!row) {
      // Page restée en veille après la fin : sa clé est celle d'un compte, elle ne doit pas la croire perdue.
      const made = typeof body.cle === 'string' && (await db.prepare('SELECT 1 AS x FROM cat_cles WHERE cred_id = ?1').bind(body.cle).first());
      return made ? reply(200, { etat: 'fini' }) : reply(404, { erreur: 'perime' });
    }
    if (row.secret && row.secret !== secret) return reply(409, { erreur: 'pris' });
    return run({ db, body, row, jeton, secret, now, find });
  }

  const phoneView = (row, now) => reply(200, { etat: row.etat, nom: row.nom, domaine: CAT_RP_ID, reste: remaining(row, now), ...(row.etat === 'ouvert' ? { defi: row.defi } : {}), ...(row.reprise ? { reprise: row.reprise } : {}), ...(row.nombre ? { nombre: row.nombre } : {}) });

  /** La page s'ouvre, ou se recharge : le premier téléphone se lie au QR code, et reçoit un défi neuf. */
  async function phoneOpens({ db, secret, jeton, now, find }) {
    const defi = toB64u(crypto.getRandomValues(new Uint8Array(32)));
    await db
      .prepare("UPDATE cat_telephones SET secret = ?1, defi = ?2, expire = CASE etat WHEN 'attente' THEN ?3 ELSE expire END, etat = 'ouvert' WHERE jeton = ?4 AND (secret IS NULL OR secret = ?1) AND etat IN ('attente', 'ouvert')")
      .bind(secret, defi, now + CAT_PHONE_OPEN_MS, jeton)
      .run();
    const row = await find();
    if (!row) return reply(404, { erreur: 'perime' });
    // Deux téléphones en même temps : un seul s'est lié.
    return row.secret === secret ? phoneView(row, now) : reply(409, { erreur: 'pris' });
  }

  async function phoneKey({ db, body, row, secret, jeton, now, find }) {
    if (row.secret !== secret) return reply(409, { erreur: 'pris' });
    const { cred, codes } = body;
    // Retrouvé avec un code : les codes restants restent bons, la page n'en fabrique pas.
    const keeps = row.reprise === 'code';
    if ((!keeps && !goodCodes(codes)) || !goodCred(cred)) return reply(400, { erreur: 'forme' });
    // La même demande renvoyée, sa réponse perdue en route.
    if (row.etat !== 'ouvert') return row.cred_id === cred.id ? phoneView(row, now) : reply(404, { erreur: 'perime' });
    const key = row.defi ? await verifyRegistration(cred, row.defi, { fromB64u, toB64u }) : undefined;
    if (!key) {
      await db.prepare('UPDATE cat_telephones SET defi = NULL WHERE jeton = ?1 AND defi = ?2').bind(jeton, row.defi).run();
      return reply(403, { erreur: 'cle-acces' });
    }
    await db
      .prepare("UPDATE cat_telephones SET etat = ?8, defi = NULL, cred_id = ?1, cle_publique = ?2, alg = ?3, compteur = ?4, codes = ?5, nombre = ?9 WHERE jeton = ?6 AND etat = 'ouvert' AND defi = ?7")
      .bind(key.credId, key.publicKey, key.alg, key.counter, keeps ? null : JSON.stringify(codes), jeton, row.defi, keeps ? 'gardes' : 'cle', keeps ? compared() : null)
      .run();
    const after = await find();
    return after?.cred_id === key.credId ? phoneView(after, now) : reply(404, { erreur: 'perime' });
  }

  /** Le nombre que les deux écrans doivent montrer. */
  const compared = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10_000).padStart(4, '0');

  /** Codes gardés : le nombre à comparer. */
  async function phoneKept({ db, row, secret, jeton, now, find }) {
    if (row.secret !== secret) return reply(409, { erreur: 'pris' });
    if (row.etat === 'cle') {
      await db.prepare("UPDATE cat_telephones SET etat = 'gardes', nombre = ?1 WHERE jeton = ?2 AND etat = 'cle'").bind(compared(), jeton).run();
    }
    const after = await find();
    return after?.nombre ? phoneView(after, now) : reply(404, { erreur: 'perime' });
  }

  async function phoneAsks({ row, secret, now }) {
    return row.secret === secret ? phoneView(row, now) : reply(409, { erreur: 'pris' });
  }

  /** « Ce n'est pas moi » : la borne l'apprend, rien n'est créé. */
  async function phoneRefuses({ db, row, secret, jeton }) {
    if (row.secret !== secret) return reply(409, { erreur: 'pris' });
    await db.prepare("UPDATE cat_telephones SET etat = 'refus', defi = NULL WHERE jeton = ?1 AND etat = 'ouvert'").bind(jeton).run();
    return reply(200, {});
  }

  const PHONE_ROUTES = { ouvrir: phoneOpens, cle: phoneKey, gardes: phoneKept, etat: phoneAsks, refuser: phoneRefuses };
  const images = catalogueImages({ reply, boundedText, verifySigned, signedRequest, seen, markSeen, writeOnce, fromB64, sha256hex, newId, readerOf, authorOf, HEX64 });
  const packs = cataloguePacks({ reply, boundedText, verifySigned, signedRequest, seen, markSeen, writeOnce, sha256hex, readerOf, authorOf, HEX64 });
  /** Les images et les packs d'une création refusée, retirée ou d'un compte effacé : effacés sans attendre le ménage horaire (qui reprend un échec). */
  const sweeping = (env, now) => Promise.all([images.sweep(env, now).catch((e) => console.error('images', e)), packs.sweep(env, now).catch((e) => console.error('packs', e))]);
  const mods = catalogueModifs({ reply, signedRequest, seen, markSeen, writeOnce, journal, goodSheet, authorOf, images, packs, ownWorks, sweeping, depotMax: DEPOT_BODY_MAX, awaitingMax: CAT_AWAITING_MAX });
  const reviews = catalogueReviews({ reply, signedRequest, seen, markSeen, writeOnce, cleanText, cleanWho, newId, invitationOf: readerOf, journal, LANGS });
  const CABINET_ROUTES = { ...reviews.routes, ...mods.routes, ...images.routes, ...packs.routes, invitation: activate, 'avant-premiere': preview, 'compte/defi': challenge, compte: createAccount, 'compte/creations': works, 'compte/creations/deposer': submit, 'compte/creations/retirer': withdraw, 'compte/soutien': support, 'compte/recuperer': recover, 'compte/recuperer/defi': recoverChallenge, 'compte/recuperer/cle': recoverKey, 'compte/recuperer/telephone': recoverPhone, 'compte/telephone': openPhone, 'compte/telephone/etat': phoneState, 'compte/telephone/valider': confirmPhone, 'compte/telephone/annuler': cancelPhone };

  /** Les routes des bornes et des téléphones (/api/catalogue/…). */
  async function routes(request, env, url, now) {
    const route = url.pathname.slice('/api/catalogue/'.length);
    const phone = route.startsWith('telephone/');
    const table = phone ? PHONE_ROUTES : CABINET_ROUTES;
    const name = phone ? route.slice('telephone/'.length) : route;
    if (!Object.hasOwn(table, name)) return reply(404, { erreur: 'inconnue' });
    if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
    // Borne et téléphone sont souvent derrière la même adresse, et se suivent toutes les quelques secondes :
    // ce suivi a son propre compte, un par côté, sans manger celui des autres demandes.
    const sorte = route === 'telephone/etat' ? 'suivi-telephone' : route === 'compte/telephone/etat' ? 'suivi-borne' : route.startsWith('compte/images/') ? 'images-depot' : route.startsWith('compte/packs/') ? 'packs-depot' : undefined;
    // La lecture des images a son propre compte, plus large (catalogue-images.mjs).
    if (route !== 'images' && (await limited(request, env, sorte))) return reply(429, { erreur: 'rythme' });
    return phone ? fromPhone(request, table[name], env, now) : table[name](request, env, now);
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
        ...(r.compte ? { compte: { id: r.compte, nom: r.compte_nom, etat: r.compte_etat, cree: r.compte_cree, ...(r.soutien ? { soutien: r.soutien } : {}), ...(r.depots === 0 ? { sansDepot: true } : {}), ...(r.rendu_expire && !r.rendu_utilise ? { rendu: r.rendu_expire } : {}) } } : {}),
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

  /** Tout ce qui fait ce compte : le nom est libéré, l'invitation reste et peut en créer un autre. */
  const erasing = (db, compte) => [
    // Leurs images n'ont plus de propriétaire : le prochain sweep les efface.
    ...images.releasing(db, compte),
    // Leurs packs sont effacés avec eux.
    ...packs.releasing(db, compte),
    // Leurs modifications en attente et ce que la console en a vu : avant que les créations ne soient vidées.
    ...mods.releasing(db, compte),
    db.prepare('DELETE FROM cat_telephones WHERE borne IN (SELECT p.borne FROM cat_invitations_pc p JOIN cat_invitations i ON i.id = p.invitation WHERE i.compte = ?1)').bind(compte),
    // Les créations restent, vidées, le temps que les bornes les masquent.
    db.prepare("UPDATE cat_oeuvres SET etat = 'retiree', fiche = '{}', motif = NULL, compte = NULL WHERE compte = ?1").bind(compte),
    ...['cat_cles', 'cat_recup', 'cat_rendus', 'cat_reprises', 'cat_depots_pc', 'cat_soutiens'].map((table) => db.prepare(`DELETE FROM ${table} WHERE compte = ?1`).bind(compte)),
    db.prepare('DELETE FROM cat_comptes WHERE id = ?1').bind(compte),
    db.prepare('UPDATE cat_invitations SET compte = NULL WHERE compte = ?1').bind(compte),
  ];

  /** « Rendre le compte » (une clé signée, courte, qui remplace la précédente) ou « Effacer le compte ». */
  async function manageAccount(env, id, body, date, now) {
    const db = env.RETOURS;
    if (!(await db.prepare('SELECT 1 AS x FROM cat_comptes WHERE id = ?1').bind(id).first())) return reply(404, { erreur: 'inconnue' });
    let statements;
    let answer;
    if (body.rendre !== undefined) {
      const doc = await signedDocument(env, CAT_RETURN_PREFIX, body.rendre);
      if (!doc) return reply(403, { erreur: 'signature' });
      if (doc.compte !== id || typeof doc.cle !== 'string' || !HEX64.test(doc.cle) || !Number.isSafeInteger(doc.expire) || doc.expire <= now || doc.expire > now + CAT_RETURN_MAX_MS) return reply(400, { erreur: 'forme' });
      statements = [
        db.prepare('INSERT INTO cat_rendus (compte, cle_empreinte, expire, document, signature, cree) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (compte) DO UPDATE SET cle_empreinte = excluded.cle_empreinte, expire = excluded.expire, utilise = NULL, document = excluded.document, signature = excluded.signature, cree = excluded.cree').bind(id, doc.cle, doc.expire, body.rendre.b, body.rendre.s, now),
        journal(db, now, 'rendre-compte', id, null, body.rendre.s),
      ];
      answer = { id, expire: doc.expire };
    } else {
      if (body.effacer !== true || (body.motif !== undefined && (typeof body.motif !== 'string' || body.motif.length > 500))) return reply(400, { erreur: 'forme' });
      statements = [...erasing(db, id), journal(db, now, 'compte-efface', id, body.motif ?? null)];
      answer = { id, efface: now };
    }
    const refused = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), ...statements]);
    if (!refused && body.effacer === true) await sweeping(env, now);
    return refused ?? reply(200, answer);
  }

  async function publishIndex(env, body, date, now) {
    const doc = await signedDocument(env, CAT_INDEX_PREFIX, body);
    if (!doc) return reply(403, { erreur: 'signature' });
    if (doc.canal !== CAT_CHANNEL || !Number.isSafeInteger(doc.numero) || doc.numero < 1 || !Array.isArray(doc.createurs) || !Array.isArray(doc.oeuvres) || (doc.ouvert !== undefined && typeof doc.ouvert !== 'boolean')) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    // Ouvrir à tous : au moins CAT_OPEN_MIN créations publiées, vérifié ici et dans la console. Le contrôle ne porte que sur le
    // passage de fermé à ouvert : un retrait qui ramène sous le minimum ne referme pas le Catalogue.
    const wasOpen = await isOpen(db);
    if (doc.ouvert === true && !wasOpen && doc.oeuvres.length < CAT_OPEN_MIN) return reply(409, { erreur: 'ouverture', minimum: CAT_OPEN_MIN, creations: doc.oeuvres.length });
    const last = (await db.prepare('SELECT MAX(numero) AS n FROM cat_index WHERE canal = ?1').bind(CAT_CHANNEL).first('n')) ?? 0;
    if (doc.numero <= last) return reply(409, { erreur: 'numero', numero: last });
    const ids = JSON.stringify(doc.oeuvres.map((o) => String(o?.id)));
    // Retirée ou refusée entre la lecture par la console et la signature : l'index est à refaire.
    const gone = (await db.prepare("SELECT id FROM cat_oeuvres WHERE etat IN ('retiree', 'refusee') AND id IN (SELECT value FROM json_each(?1))").bind(ids).all()).results.map((r) => r.id);
    if (gone.length) return reply(409, { erreur: 'creation', creations: gone });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare("UPDATE cat_oeuvres SET etat = 'publiee', publiee = COALESCE(publiee, ?1) WHERE etat = 'a_controler' AND id IN (SELECT value FROM json_each(?2))").bind(now, ids),
      db.prepare('INSERT INTO cat_index (canal, numero, document, signature, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(CAT_CHANNEL, doc.numero, body.b, body.s, now),
      db.prepare('DELETE FROM cat_index WHERE canal = ?1 AND numero <= ?2').bind(CAT_CHANNEL, doc.numero - INDEX_KEPT),
      journal(db, now, 'index', `${CAT_CHANNEL}/${doc.numero}`, null, body.s),
      ...((doc.ouvert === true) === wasOpen ? [] : [journal(db, now, wasOpen ? 'fermeture' : 'ouverture', CAT_CHANNEL, null, body.s)]),
    ]);
    return refused ?? reply(201, { numero: doc.numero, ouvert: doc.ouvert === true });
  }

  async function listWorks(db) {
    const { results } = await db.prepare("SELECT o.*, c.nom AS createur, i.nom AS invite, i.profil, i.revoquee FROM cat_oeuvres o JOIN cat_comptes c ON c.id = o.compte LEFT JOIN cat_invitations i ON i.compte = o.compte WHERE o.etat <> 'retiree' ORDER BY o.depose DESC, o.id").all();
    const extras = await mods.extras(db);
    return reply(200, {
      creations: results
        .filter((r) => r.invite !== null && !r.revoquee)
        .map((r) => ({ ...extras.get(r.id), id: r.id, etat: r.etat, compte: r.compte, createur: r.createur, invite: r.invite, profil: r.profil ?? '', ...(r.motif ? { motif: r.motif } : {}), depose: r.depose, fiche: JSON.parse(r.fiche) })),
    });
  }

  /** Refuser, avec le motif que le créateur lira. Une création déjà publiée sort aussi des bornes. */
  async function refuseWork(env, id, body, date, now) {
    const motif = typeof body.motif === 'string' ? body.motif.trim() : '';
    if (body.refuser !== true || !motif || motif.length > 500) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const row = await db.prepare('SELECT etat FROM cat_oeuvres WHERE id = ?1').bind(id).first();
    if (!row || row.etat === 'retiree') return reply(404, { erreur: 'creation' });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare("UPDATE cat_oeuvres SET etat = 'refusee', motif = ?1 WHERE id = ?2").bind(motif, id),
      journal(db, now, 'refus', id, motif),
    ]);
    if (!refused) await sweeping(env, now);
    return refused ?? reply(200, { id });
  }

  /**
   * Retrait muet d'une création publiée : elle disparaît du Catalogue, sans motif, sans message au créateur ni trace publique
   * (son compte la voit « retirée », comme s'il l'avait retirée lui-même). La console republie le sommaire ensuite ; d'ici là
   * les bornes la masquent par la liste des retraits. Seul le journal de l'administration s'en souvient.
   */
  async function silentRemoval(env, id, body, date, now) {
    if (body.retirer !== true || Object.keys(body).length !== 1) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const row = await db.prepare('SELECT etat FROM cat_oeuvres WHERE id = ?1').bind(id).first();
    if (!row || row.etat !== 'publiee') return reply(404, { erreur: 'creation' });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare("UPDATE cat_oeuvres SET etat = 'retiree', motif = NULL WHERE id = ?1").bind(id),
      journal(db, now, 'retrait-equipe', id),
    ]);
    if (!refused) await sweeping(env, now);
    return refused ?? reply(200, { id });
  }

  /** Les routes de l'administration (signature déjà vérifiée) ; undefined pour les autres. */
  async function admin(env, method, route, raw, date, now) {
    if (!route.startsWith('catalogue/')) return undefined;
    const rest = route.slice('catalogue/'.length);
    if (rest === 'invitations' && method === 'GET') return listInvitations(env.RETOURS);
    if (rest === 'creations' && method === 'GET') return listWorks(env.RETOURS);
    if (rest === 'signalements' && method === 'GET') return reviews.reported(env.RETOURS);
    const picture = await images.admin(env, method, rest);
    if (picture) return picture;
    const pack = await packs.admin(env, method, rest);
    if (pack) return pack;
    const comment = /^commentaires\/(k_[A-Za-z0-9_-]{6,16})$/.exec(rest);
    const work = /^creations\/(o_[A-Za-z0-9_-]{4,37})$/.exec(rest);
    const one = /^invitations\/(i_[A-Za-z0-9_-]{10})$/.exec(rest);
    const account = /^comptes\/(c_[A-Za-z0-9_-]+)$/.exec(rest);
    if (rest !== 'invitations' && rest !== 'index' && !work && !comment && !one && !(account && ACCOUNT_ID.test(account[1]))) return reply(404, { erreur: 'inconnue' });
    if (method !== 'POST') return reply(405, { erreur: 'méthode' });
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { erreur: 'forme' });
    if (comment) return reviews.decide(env, comment[1], body, date, now);
    if (work) {
      const edited = await mods.admin(env, work[1], body, date, now);
      if (edited) return edited;
      return body.retirer === undefined ? refuseWork(env, work[1], body, date, now) : silentRemoval(env, work[1], body, date, now);
    }
    if (one) return revoke(env, one[1], body, date, now);
    if (account) return manageAccount(env, account[1], body, date, now);
    return rest === 'index' ? publishIndex(env, body, date, now) : addInvitation(env, body, date, now);
  }

  /**
   * Compte du joueur supprimé (op « forget ») : ce PC n'est plus lié à une invitation. `createur` : le compte de
   * créateur que le joueur efface avec, accepté seulement si ce PC y est lié.
   */
  async function forgotten(db, pk, createur, now) {
    const links = ['cat_invitations_pc', 'cat_defis', 'cat_telephones', 'cat_reprises', 'cat_depots_pc'].map((table) => db.prepare(`DELETE FROM ${table} WHERE borne = ?1`).bind(pk));
    const mine = typeof createur === 'string' && (await db.prepare('SELECT 1 AS x FROM cat_invitations_pc p JOIN cat_invitations i ON i.id = p.invitation WHERE p.borne = ?1 AND i.compte = ?2').bind(pk, createur).first());
    const own = [...links, ...reviews.forgotten(db, pk)];
    return mine ? [...erasing(db, createur), journal(db, now, 'compte-efface', createur, 'joueur'), ...own] : own;
  }

  /** Le ménage horaire (cron) : les images mortes et les objets du seau sans ligne en base, les détails de pack morts. */
  const tidy = async (env, now) => {
    await packs.sweep(env, now);
    await images.tidy(env, now);
  };

  return { routes, admin, forgotten, tidy };
}
