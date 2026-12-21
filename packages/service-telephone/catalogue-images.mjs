// La galerie d'une création du Catalogue des créateurs : des images hébergées par Cyber Pinball dans un seau R2 à
// part (IMAGES, « cp-catalogue-images »), jamais celui des sauvegardes. Les fichiers des créations, eux, restent
// chez leur créateur : ici, seulement de petites images de présentation.
//
// Borne du créateur (POST signé par la clé du profil en ligne, comme tout le Catalogue) :
//   /api/catalogue/compte/images/envoyer  op « cat-image-envoi »   { b, s, d, m } : l'image (d) et sa miniature (m) en
//                                         base64 ; leurs empreintes sont dans le corps signé. Rend { id }.
//   /api/catalogue/compte/images/retirer  op « cat-image-retirer » { id } : une image pas encore dans une création
//   /api/catalogue/images                 op « cat-image »         { id, vue: 'g' | 'm' } : les octets, pour tout PC invité
//                                         tant que la création est publiée, pour son créateur dans tous les cas
// Administration (signée) : GET /api/admin/catalogue/images/<id>[.m] (octets, quel que soit l'état de la création).
//
// Le service lit lui-même chaque image : type réel (JPEG ou PNG, jamais ce que dit le client), dimensions, poids, et
// aucune métadonnée (EXIF, XMP, IPTC, commentaires) ; la borne a déjà réencodé l'image, ce contrôle protège des autres.
// Une image n'est montrée qu'avec une création publiée ; refusée, retirée ou son compte effacé, elle est effacée
// (sweep), et le ménage horaire (tidy) retire aussi les images jamais rattachées et les objets sans ligne en base.

export const IMG_IMAGE_MAX = 450 * 1024;
export const IMG_MINI_MAX = 60 * 1024;
export const IMG_SIDE_MAX = 4096;
export const IMG_SIDE_MIN = 16;
export const IMG_ACCOUNT_IMAGES_MAX = 60;
/** Une image animée (GIF, WebP animé) : 1 Mo au plus, pour que l'envoi tienne dans le corps de 2 Mo de Caddy. */
export const IMG_ANIM_MAX = 1024 * 1024;
export const IMG_ANIM_SIDE_MAX = 1280;
export const IMG_ANIM_FRAMES_MAX = 150;
export const IMG_ANIM_SECONDS_MAX = 15;
export const IMG_ACCOUNT_BYTES_MAX = 40 * 1024 ** 2;
const base64Size = (bytes) => Math.ceil(bytes / 3) * 4 + 4;
/** Le corps d'un envoi : deux images en base64 et le corps signé. */
const SEND_BODY_MAX = base64Size(IMG_ANIM_MAX) + base64Size(IMG_MINI_MAX) + 8_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
/** Une image envoyée mais jamais rattachée à une création (un brouillon de longue durée) est gardée aussi longtemps. */
const UNLINKED_MS = 14 * DAY_MS;
const IMAGE_ID = /^g_[A-Za-z0-9_-]{10,22}$/;
const SWEPT_MAX = 100;
const LISTED_MAX = 500;

const IMAGE_HEADERS = {
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'private, max-age=3600',
};

// ─── Lecture d'une image ────────────────────────────────────────────────────────────────────────────

const be16 = (b, p) => (b[p] << 8) | b[p + 1];
const be32 = (b, p) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;

/** JPEG : segments jusqu'au début du balayage ; aucun segment de métadonnées, et rien après la fin d'image. */
function readJpeg(b) {
  if (b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return { refus: 'format' };
  let p = 2;
  let size;
  while (p + 4 <= b.length) {
    if (b[p] !== 0xff) return { refus: 'format' };
    const m = b[p + 1];
    if (m === 0xff) {
      p++;
      continue;
    }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      p += 2;
      continue;
    }
    if (m === 0xd9) break;
    const length = be16(b, p + 2);
    if (length < 2 || p + 2 + length > b.length) return { refus: 'format' };
    // APP1 (Exif, XMP), APP3 (Meta), APP12, APP13 (IPTC, Photoshop), commentaire.
    if (m === 0xe1 || m === 0xe3 || m === 0xec || m === 0xed || m === 0xfe) return { refus: 'metadonnees' };
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (length < 8) return { refus: 'format' };
      size = { height: be16(b, p + 5), width: be16(b, p + 7) };
    }
    if (m === 0xda) break;
    p += 2 + length;
  }
  return size ? { type: 'image/jpeg', ...size } : { refus: 'format' };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_METADATA = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt']);

/** PNG : chaque bloc du début à IEND, sans bloc de métadonnées, et rien après IEND. */
function readPng(b) {
  let p = 8;
  let size;
  let data = false;
  for (;;) {
    if (p + 12 > b.length) return { refus: 'format' };
    const length = be32(b, p);
    const name = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    if (p + 12 + length > b.length) return { refus: 'format' };
    if (PNG_METADATA.has(name)) return { refus: 'metadonnees' };
    if (name === 'IHDR') {
      if (p !== 8 || length !== 13) return { refus: 'format' };
      size = { width: be32(b, p + 8), height: be32(b, p + 12) };
    } else if (!size) return { refus: 'format' };
    if (name === 'IDAT') data = true;
    p += 12 + length;
    if (name === 'IEND') return p === b.length && data ? { type: 'image/png', ...size } : { refus: 'format' };
  }
}

/**
 * Ce que l'on sait d'une image reçue : { type, width, height }, ou { refus } (« format » : ni JPEG ni PNG propre, ou
 * dimensions hors limites ; « metadonnees » : un bloc EXIF, XMP, IPTC ou un commentaire). Aucune image n'est décodée.
 */
export function inspectImage(bytes) {
  const b = bytes;
  let read;
  if (b.length > 24 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) read = readJpeg(b);
  else if (b.length > 40 && PNG_SIGNATURE.every((v, i) => b[i] === v)) read = readPng(b);
  else return { refus: 'format' };
  if (read.refus) return read;
  const ok = (n) => Number.isInteger(n) && n >= IMG_SIDE_MIN && n <= IMG_SIDE_MAX;
  return ok(read.width) && ok(read.height) ? read : { refus: 'format' };
}

// ─── Une image animée ──────────────────────────────────────────────────────────────────────────────

/** GIF : blocs du début au terminateur ; ni commentaire, ni extension d'application autre que la boucle. */
function readGif(b) {
  if (b.length < 14) return { refus: 'format' };
  const width = b[6] | (b[7] << 8);
  const height = b[8] | (b[9] << 8);
  let p = 13 + ((b[10] & 0x80) !== 0 ? 3 * 2 ** ((b[10] & 7) + 1) : 0);
  let frames = 0;
  let centis = 0;
  let delay = 0;
  const skipBlocks = () => {
    for (;;) {
      if (p >= b.length) return false;
      const n = b[p++];
      if (n === 0) return true;
      p += n;
    }
  };
  while (p < b.length) {
    const tag = b[p++];
    if (tag === 0x3b) return p === b.length && frames ? animation(width, height, frames, centis, 'image/gif') : { refus: 'format' };
    if (tag === 0x21) {
      const label = b[p++];
      if (label === 0xf9) {
        if (b[p] !== 4 || p + 6 > b.length) return { refus: 'format' };
        delay = b[p + 2] | (b[p + 3] << 8);
      } else if (label === 0xff) {
        const name = String.fromCharCode(...b.subarray(p + 1, p + 12));
        if (b[p] !== 11 || (name !== 'NETSCAPE2.0' && name !== 'ANIMEXTS1.0')) return { refus: 'metadonnees' };
      } else return { refus: label === 0xfe ? 'metadonnees' : 'format' };
      if (!skipBlocks()) return { refus: 'format' };
    } else if (tag === 0x2c) {
      if (p + 9 > b.length) return { refus: 'format' };
      const flags = b[p + 8];
      p += 9 + ((flags & 0x80) !== 0 ? 3 * 2 ** ((flags & 7) + 1) : 0) + 1;
      if (!skipBlocks()) return { refus: 'format' };
      frames++;
      centis += delay < 2 ? 10 : delay;
      delay = 0;
    } else return { refus: 'format' };
  }
  return { refus: 'format' };
}

const le32 = (b, p) => (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0;

/** WebP animé : conteneur RIFF avec le bit d'animation, aucun bloc EXIF ni XMP. */
function readWebp(b) {
  const word = (p, n) => String.fromCharCode(...b.subarray(p, p + n));
  if (b.length < 30 || word(0, 4) !== 'RIFF' || word(8, 4) !== 'WEBP') return { refus: 'format' };
  const riff = le32(b, 4) + 8;
  if (riff > b.length || b.length - riff > 1) return { refus: 'format' };
  let p = 12;
  let width = 0;
  let height = 0;
  let animated = false;
  let frames = 0;
  let ms = 0;
  while (p + 8 <= riff) {
    const name = word(p, 4);
    const size = le32(b, p + 4);
    if (p + 8 + size > riff) return { refus: 'format' };
    const body = p + 8;
    if (name === 'EXIF' || name === 'XMP ') return { refus: 'metadonnees' };
    if (name === 'VP8X') {
      if (size < 10) return { refus: 'format' };
      if ((b[body] & 0x0c) !== 0) return { refus: 'metadonnees' };
      animated = (b[body] & 0x02) !== 0;
      width = 1 + (b[body + 4] | (b[body + 5] << 8) | (b[body + 6] << 16));
      height = 1 + (b[body + 7] | (b[body + 8] << 8) | (b[body + 9] << 16));
    } else if (name === 'ANMF') {
      if (size < 16) return { refus: 'format' };
      frames++;
      const d = b[body + 12] | (b[body + 13] << 8) | (b[body + 14] << 16);
      ms += d < 20 ? 100 : d;
    }
    p = body + size + (size & 1);
  }
  return animated ? animation(width, height, frames, ms / 10, 'image/webp') : { refus: 'format' };
}

function animation(width, height, frames, centis, type) {
  const ok = (n) => Number.isInteger(n) && n >= IMG_SIDE_MIN && n <= IMG_ANIM_SIDE_MAX;
  if (frames < 2 || !ok(width) || !ok(height) || frames > IMG_ANIM_FRAMES_MAX || centis / 100 > IMG_ANIM_SECONDS_MAX) return { refus: 'format' };
  return { type, width, height };
}

/** Une image animée : { type, width, height } ou { refus } (mêmes mots qu'inspectImage). Aucune image n'est décodée. */
export function inspectAnimation(bytes) {
  const b = bytes;
  if (b.length > IMG_ANIM_MAX) return { refus: 'format' };
  const head = String.fromCharCode(...b.subarray(0, 6));
  if (head === 'GIF87a' || head === 'GIF89a') return readGif(b);
  if (head.startsWith('RIFF')) return readWebp(b);
  return { refus: 'format' };
}

/** Le contenu d'un envoi : une image fixe (JPEG, PNG) ou une image animée ; la miniature est toujours fixe. */
function inspectUpload(bytes) {
  const still = inspectImage(bytes);
  if (!still.refus) return bytes.length > IMG_IMAGE_MAX ? { refus: 'poids' } : still;
  return still.refus === 'format' ? inspectAnimation(bytes) : still;
}

// ─── Le service ─────────────────────────────────────────────────────────────────────────────────────

export function catalogueImages({ reply, boundedText, verifySigned, signedRequest, seen, markSeen, writeOnce, fromB64, sha256hex, newId, readerOf, authorOf, HEX64 }) {
  const keys = (id) => [`g/${id}`, `g/${id}.m`];

  /** Une image vivante : liée à une création en contrôle ou publiée. */
  const LIVE = "SELECT 1 FROM cat_images_oeuvres l JOIN cat_oeuvres o ON o.id = l.oeuvre WHERE l.image = i.id AND o.etat IN ('a_controler', 'publiee')";

  /** Les demandes d'images ont leur propre compte (LIMITE_IMAGES), plus large : une fiche en montre dix d'un coup. */
  async function throttled(request, env) {
    const limiter = env.LIMITE_IMAGES ?? env.LIMITE;
    if (!limiter) return false;
    const { success } = await limiter.limit({ key: `images:${request.headers.get('CF-Connecting-IP') ?? 'inconnue'}` });
    return !success;
  }

  const decode = (text, max) => (typeof text === 'string' && text.length <= base64Size(max) ? fromB64(text) : undefined);

  async function send(request, env, now) {
    if (!env.IMAGES || !verifySigned) return reply(503, { erreur: 'images' });
    const text = await boundedText(request, SEND_BODY_MAX);
    if (text === undefined) return reply(413, { erreur: 'taille' });
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    const checked = await verifySigned(payload, 'cat-image-envoi', now, 2_000);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, sha256, mini } = checked.body;
    // Trop lourde avant même d'être lue : le dire, plutôt qu'une forme invalide.
    if ((typeof payload.d === 'string' && payload.d.length > base64Size(IMG_ANIM_MAX)) || (typeof payload.m === 'string' && payload.m.length > base64Size(IMG_MINI_MAX))) return reply(400, { erreur: 'poids' });
    const image = decode(payload.d, IMG_ANIM_MAX);
    const small = decode(payload.m, IMG_MINI_MAX);
    if (!image || !small || !image.length || !small.length) return reply(400, { erreur: 'forme' });
    if (image.length > IMG_ANIM_MAX || small.length > IMG_MINI_MAX) return reply(400, { erreur: 'poids' });
    if (typeof sha256 !== 'string' || typeof mini !== 'string' || !HEX64.test(sha256) || !HEX64.test(mini) || (await sha256hex(image)) !== sha256 || (await sha256hex(small)) !== mini) return reply(400, { erreur: 'empreinte' });
    const big = inspectUpload(image);
    const little = inspectImage(small);
    // Les métadonnées d'abord : c'est ce que le créateur peut corriger (une image non réencodée).
    const refused = big.refus ?? little.refus;
    if (refused === 'poids') return reply(400, { erreur: 'poids' });
    if (refused) return reply(400, { erreur: refused === 'metadonnees' ? 'metadonnees' : 'image' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    // La même image renvoyée (sa réponse perdue en route, ou la même choisie deux fois) : celle qui existe.
    const known = await db.prepare('SELECT id FROM cat_images WHERE compte = ?1 AND sha256 = ?2 AND mini_sha256 = ?3').bind(compte, sha256, mini).first('id');
    if (known) return reply(200, { id: known });
    const used = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(taille + mini_taille), 0) AS octets FROM cat_images WHERE compte = ?1').bind(compte).first();
    if (used.n >= IMG_ACCOUNT_IMAGES_MAX || used.octets + image.length + small.length > IMG_ACCOUNT_BYTES_MAX) return reply(409, { erreur: 'quota-images' });
    const id = `g_${newId()}`;
    const [bigKey, smallKey] = keys(id);
    // Le seau d'abord : une ligne sans objet serait pire qu'un objet sans ligne, que le ménage retire.
    await env.IMAGES.put(bigKey, image, { httpMetadata: { contentType: big.type } });
    await env.IMAGES.put(smallKey, small, { httpMetadata: { contentType: little.type } });
    const failed = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db
        .prepare('INSERT INTO cat_images (id, compte, type, taille, largeur, hauteur, sha256, mini_taille, mini_sha256, mini_type, cree) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)')
        .bind(id, compte, big.type, image.length, big.width, big.height, sha256, small.length, mini, little.type, now),
    ]);
    if (failed) await env.IMAGES.delete(keys(id)).catch(() => undefined);
    return failed ?? reply(201, { id });
  }

  async function remove(request, env, now) {
    if (!env.IMAGES) return reply(503, { erreur: 'images' });
    const checked = await signedRequest(request, 'cat-image-retirer', now, 1_000);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, id } = checked.body;
    if (typeof id !== 'string' || !IMAGE_ID.test(id)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    const row = await db.prepare(`SELECT id FROM cat_images i WHERE id = ?1 AND compte = ?2`).bind(id, compte).first();
    if (!row) return reply(404, { erreur: 'image' });
    if (await db.prepare(`SELECT 1 AS x FROM cat_images i WHERE id = ?1 AND EXISTS (${LIVE})`).bind(id).first()) return reply(409, { erreur: 'utilisee' });
    const failed = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db.prepare('DELETE FROM cat_images_oeuvres WHERE image = ?1').bind(id),
      db.prepare('DELETE FROM cat_images WHERE id = ?1 AND compte = ?2').bind(id, compte),
    ]);
    if (!failed) await env.IMAGES.delete(keys(id)).catch(() => undefined);
    return failed ?? reply(200, {});
  }

  /** Les octets d'une image, ou la réponse qui les refuse. */
  async function bytesOf(env, id, mini) {
    const row = await env.RETOURS.prepare('SELECT type, mini_type FROM cat_images WHERE id = ?1').bind(id).first();
    const object = row ? await env.IMAGES.get(keys(id)[mini ? 1 : 0]) : null;
    if (!row || !object) return reply(404, { erreur: 'image' });
    return new Response(object.body, { status: 200, headers: { ...IMAGE_HEADERS, 'Content-Type': (mini ? row.mini_type : row.type) ?? 'application/octet-stream' } });
  }

  async function read(request, env, now) {
    if (!env.IMAGES) return reply(503, { erreur: 'images' });
    if (await throttled(request, env)) return reply(429, { erreur: 'rythme' });
    const checked = await signedRequest(request, 'cat-image', now, 1_000);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, id, vue } = checked.body;
    if (typeof id !== 'string' || !IMAGE_ID.test(id) || (vue !== 'g' && vue !== 'm')) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const invited = await readerOf(db, pk);
    if (!invited) return reply(403, { erreur: 'invitation' });
    if (invited.revoquee) return reply(410, { erreur: 'revoquee' });
    // Son créateur la voit dans tous les cas ; les autres PC invités, seulement avec une création publiée dont le créateur est toujours invité.
    const own = invited.compte ? await db.prepare('SELECT 1 AS x FROM cat_images WHERE id = ?1 AND compte = ?2').bind(id, invited.compte).first() : null;
    const shown = own
      ? true
      : await db
          .prepare(
            "SELECT 1 AS x FROM cat_images_oeuvres l JOIN cat_oeuvres o ON o.id = l.oeuvre JOIN cat_invitations n ON n.compte = o.compte AND n.revoquee IS NULL WHERE l.image = ?1 AND o.etat = 'publiee' AND o.publiee IS NOT NULL LIMIT 1",
          )
          .bind(id)
          .first();
    return shown ? bytesOf(env, id, vue === 'm') : reply(404, { erreur: 'image' });
  }

  const routes = { 'compte/images/envoyer': send, 'compte/images/retirer': remove, images: read };

  /** La console : les octets d'une image, dans tous les états (GET images/<id>[.m]) ; undefined pour une autre route. */
  async function admin(env, method, rest) {
    const m = /^images\/(g_[A-Za-z0-9_-]{10,22})(\.m)?$/.exec(rest);
    if (!m) return undefined;
    if (method !== 'GET') return reply(405, { erreur: 'méthode' });
    if (!env.IMAGES) return reply(503, { erreur: 'images' });
    const answer = await bytesOf(env, m[1], Boolean(m[2]));
    if (!answer.ok) return answer;
    // Octets bruts : la console les reconnaît à leur type, jamais à ce que dit la réponse.
    return new Response(answer.body, { status: 200, headers: { ...IMAGE_HEADERS, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
  }

  // ─── Rattachement à une fiche ───────────────────────────────────────────────────────────────────

  /**
   * Les images d'une fiche sont toutes à ce compte, avec les empreintes données ; false sinon. `animated` : la liste des
   * images animées (GIF, WebP), qui ne se mélangent pas à la galerie : les bornes d'avant ne lisent que du JPEG et du PNG.
   */
  async function ownsAll(db, compte, galerie, animated = false) {
    if (!galerie?.length) return true;
    const { results } = await db.prepare('SELECT id, sha256, mini_sha256, type FROM cat_images WHERE compte = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(compte, JSON.stringify(galerie.map((i) => i.id))).all();
    return galerie.every((i) => results.some((r) => r.id === i.id && r.sha256 === i.sha256 && r.mini_sha256 === i.mini && /^image\/(gif|webp)$/.test(r.type) === animated));
  }

  /** Les liens d'une création avec ses images, écrits avec la création. */
  const linking = (db, oeuvre, galerie) => (galerie ?? []).map((i) => db.prepare('INSERT OR IGNORE INTO cat_images_oeuvres (image, oeuvre) VALUES (?1, ?2)').bind(i.id, oeuvre));

  /** Un compte effacé : ses images n'ont plus de propriétaire, le prochain sweep les efface. */
  const releasing = (db, compte) => [
    db.prepare('DELETE FROM cat_images_oeuvres WHERE oeuvre IN (SELECT id FROM cat_oeuvres WHERE compte = ?1)').bind(compte),
    db.prepare('UPDATE cat_images SET compte = NULL WHERE compte = ?1').bind(compte),
  ];

  // ─── Ménage ─────────────────────────────────────────────────────────────────────────────────────

  /**
   * Efface les images mortes : sans propriétaire, ou ne servant plus qu'à des créations refusées ou retirées, ou jamais
   * rattachées depuis plus de quatorze jours. Le seau d'abord, puis la base : un objet resté après un échec sera repris.
   */
  async function sweep(env, now) {
    if (!env.IMAGES || !env.RETOURS) return 0;
    const db = env.RETOURS;
    const { results } = await db
      .prepare(
        `SELECT id FROM cat_images i WHERE i.compte IS NULL OR (NOT EXISTS (${LIVE}) AND (EXISTS (SELECT 1 FROM cat_images_oeuvres l WHERE l.image = i.id) OR i.cree < ?1)) LIMIT ${SWEPT_MAX}`,
      )
      .bind(now - UNLINKED_MS)
      .all();
    if (!results.length) return 0;
    const ids = results.map((r) => r.id);
    await env.IMAGES.delete(ids.flatMap(keys));
    const list = JSON.stringify(ids);
    await db.batch([
      db.prepare('DELETE FROM cat_images_oeuvres WHERE image IN (SELECT value FROM json_each(?1))').bind(list),
      db.prepare('DELETE FROM cat_images WHERE id IN (SELECT value FROM json_each(?1))').bind(list),
    ]);
    return ids.length;
  }

  /** Chaque heure : les images mortes, puis une page du seau (objets sans ligne en base, vieux d'une heure au moins). */
  async function tidy(env, now) {
    if (!env.IMAGES || !env.RETOURS) return;
    await sweep(env, now);
    const cursor = (await env.RETOURS.prepare('SELECT valeur FROM cles_service WHERE nom = ?1').bind('cat-images-curseur').first('valeur')) || undefined;
    const page = await env.IMAGES.list({ prefix: 'g/', limit: LISTED_MAX, cursor });
    const old = page.objects.filter((o) => now - new Date(o.uploaded).getTime() > HOUR_MS);
    if (old.length) {
      const idOf = (key) => key.slice('g/'.length).replace(/\.m$/, '');
      const { results } = await env.RETOURS.prepare('SELECT id FROM cat_images WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...new Set(old.map((o) => idOf(o.key)))])).all();
      const known = new Set(results.map((r) => r.id));
      const lost = old.filter((o) => !known.has(idOf(o.key))).map((o) => o.key);
      if (lost.length) await env.IMAGES.delete(lost);
    }
    // Seulement quand le curseur change (24 écritures D1 par jour au plus).
    const next = page.truncated ? page.cursor : '';
    if (next !== (cursor ?? '')) {
      await env.RETOURS.prepare('INSERT INTO cles_service (nom, valeur) VALUES (?1, ?2) ON CONFLICT(nom) DO UPDATE SET valeur = excluded.valeur').bind('cat-images-curseur', next).run();
    }
  }

  return { routes, admin, ownsAll, linking, releasing, sweep, tidy };
}
