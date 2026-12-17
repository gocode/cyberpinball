// Le détail d'un pack du Catalogue des créateurs : un pack réunit beaucoup de fichiers du même genre (300 roues, un
// fichier par table). Sa fiche signée ne porte que le résumé (nombre, octets, jeux, empreinte) ; la liste des fichiers
// (nom, taille, SHA-256, lien, jeux), jusqu'à un demi-mégaoctet, est gardée ici, une ligne de base de données par pack,
// et se charge à la demande. La borne vérifie ce qu'elle reçoit contre l'empreinte de la fiche signée.
//
// Borne du créateur (POST signé par la clé du profil en ligne, comme tout le Catalogue) :
//   /api/catalogue/compte/packs/envoyer  op « cat-pack-depot » { empreinte, nombre } : le détail (texte, `detail`) est
//                                        un champ frère du corps signé, que l'empreinte lie. Rend { empreinte }.
//   /api/catalogue/pack                  op « cat-pack »       { id } : le détail du pack d'une création, pour tout PC
//                                        invité tant qu'elle est publiée, pour son créateur dans tous les cas. Rend { detail }.
//   /api/catalogue/recherche             op « cat-recherche »  { mots } : les packs publiés dont les noms de fichiers
//                                        répondent (un PC invité). Rend { packs: [{ id, trouves, noms, nombre }] }.
// Administration (signée) : GET /api/admin/catalogue/packs/<création> (le détail, quel que soit l'état de la création).
//
// Le service lit lui-même le détail : forme, noms, tailles, empreintes, jeux. Le détail est le texte exact que la borne a
// signé par son empreinte : jamais réécrit. Une création publiée montre son pack ; refusée, retirée ou son compte effacé,
// il est effacé (sweep), et le ménage horaire retire aussi les détails jamais rattachés.

/** Mille fichiers par pack, comme PACK_FILES_MAX (creator-work.ts) ; un demi-mégaoctet de détail, comme PACK_DETAIL_MAX. */
export const PACK_FILES_MAX = 1000;
export const PACK_DETAIL_MAX = 500_000;
export const PACK_NAME_MAX = 200;
export const PACK_FILE_GAMES_MAX = 12;
export const PACK_ACCOUNT_PACKS_MAX = 30;
export const PACK_ACCOUNT_BYTES_MAX = 8 * 1024 ** 2;
/** Packs rendus au plus par une recherche, et mots d'une recherche (SEARCH_WORDS_MAX de creator-search.ts). */
export const PACK_SEARCH_MAX = 40;
export const PACK_SEARCH_WORDS_MAX = 6;
/** Noms montrés sous un résultat (SEARCH_NAMES_SHOWN). */
export const PACK_NAMES_SHOWN = 3;
/** Le détail est un texte JSON dans un corps JSON : les guillemets s'y doublent, le corps a de la marge. */
const SEND_BODY_MAX = PACK_DETAIL_MAX * 2 + 8_000;
const DAY_MS = 86_400_000;
/** Un détail envoyé mais jamais rattaché à une création (un brouillon de longue durée) est gardé aussi longtemps. */
const UNLINKED_MS = 14 * DAY_MS;
const WORK_ID = /^o_[A-Za-z0-9_-]{4,37}$/;
const VPS_ID = /^[A-Za-z0-9_-]{1,40}$/;
const CONTROL = /[\p{Cc}]/u;
const BAD_NAME = /[\\/:*?"<>|]/;

/** Un texte rendu comparable, comme catalogSearchKey (creator-search.ts) : minuscules, sans accents, tout le reste en espaces. */
export const searchKey = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const nameKey = (nom) => nom.normalize('NFC').toLowerCase();

/**
 * Le détail reçu : { fichiers, octets, recherche } s'il est bien formé, sinon undefined. Mêmes règles que readPackDetail
 * (creator-pack.ts), que la borne et la console refont : ici, ce qu'il faut pour ne rien garder de mal formé.
 */
export function readDetail(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.fichiers) || !raw.fichiers.length || raw.fichiers.length > PACK_FILES_MAX) return undefined;
  const names = new Set();
  let octets = 0;
  const keys = [];
  for (const f of raw.fichiers) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return undefined;
    const { nom, taille, sha256, jeux, url } = f;
    if (typeof nom !== 'string' || !nom || nom.length > PACK_NAME_MAX || BAD_NAME.test(nom) || CONTROL.test(nom)) return undefined;
    if (names.has(nameKey(nom))) return undefined;
    names.add(nameKey(nom));
    if (!Number.isSafeInteger(taille) || taille < 0 || typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) return undefined;
    if (!Array.isArray(jeux) || jeux.length > PACK_FILE_GAMES_MAX || jeux.some((id) => typeof id !== 'string' || !VPS_ID.test(id))) return undefined;
    if (url !== undefined && (typeof url !== 'string' || url.length > 500 || !url.startsWith('https://'))) return undefined;
    octets += taille;
    keys.push(searchKey(nom));
  }
  return { nombre: raw.fichiers.length, octets, recherche: keys.join('\n') };
}

export function cataloguePacks({ reply, boundedText, verifySigned, signedRequest, seen, markSeen, writeOnce, sha256hex, readerOf, authorOf, HEX64 }) {
  /** Un détail vivant : lié à une création en contrôle ou publiée. */
  const LIVE = "SELECT 1 FROM cat_packs_oeuvres l JOIN cat_oeuvres o ON o.id = l.oeuvre WHERE l.empreinte = p.empreinte AND o.compte = p.compte AND o.etat IN ('a_controler', 'publiee')";

  async function send(request, env, now) {
    const text = await boundedText(request, SEND_BODY_MAX);
    if (text === undefined) return reply(413, { erreur: 'taille' });
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    const checked = await verifySigned(payload, 'cat-pack-depot', now, 2_000);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, empreinte, nombre } = checked.body;
    const detail = payload.detail;
    if (typeof detail !== 'string') return reply(400, { erreur: 'forme' });
    const bytes = new TextEncoder().encode(detail);
    if (bytes.length > PACK_DETAIL_MAX) return reply(400, { erreur: 'poids' });
    if (typeof empreinte !== 'string' || !HEX64.test(empreinte) || (await sha256hex(bytes)) !== empreinte) return reply(400, { erreur: 'empreinte' });
    const read = readDetail(detail);
    if (!read || read.nombre !== nombre) return reply(400, { erreur: 'pack' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    // Le même détail renvoyé (sa réponse perdue en route, ou la même liste republiée) : celui qui existe.
    const known = await db.prepare('SELECT 1 AS x FROM cat_packs WHERE compte = ?1 AND empreinte = ?2').bind(compte, empreinte).first();
    if (known) return reply(200, { empreinte });
    const used = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(taille), 0) AS octets FROM cat_packs WHERE compte = ?1').bind(compte).first();
    if (used.n >= PACK_ACCOUNT_PACKS_MAX || used.octets + bytes.length > PACK_ACCOUNT_BYTES_MAX) return reply(409, { erreur: 'quota-packs' });
    const failed = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      db
        .prepare('INSERT INTO cat_packs (empreinte, compte, nombre, octets, taille, detail, recherche, cree) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)')
        .bind(empreinte, compte, read.nombre, read.octets, bytes.length, detail, read.recherche, now),
    ]);
    return failed ?? reply(201, { empreinte });
  }

  /** Le détail du pack d'une création : { detail } ou la réponse qui le refuse. `own` : le compte qui la demande est son créateur. */
  async function detailOf(db, id, own) {
    const row = await db
      .prepare('SELECT o.compte, o.etat, o.publiee, o.fiche, n.id AS invite FROM cat_oeuvres o LEFT JOIN cat_invitations n ON n.compte = o.compte AND n.revoquee IS NULL WHERE o.id = ?1')
      .bind(id)
      .first();
    if (!row) return { refusal: reply(404, { erreur: 'creation' }) };
    const shown = row.etat === 'publiee' && row.publiee !== null && row.invite !== null;
    if (!shown && !(own && own === row.compte)) return { refusal: reply(404, { erreur: 'creation' }) };
    let empreinte;
    try {
      empreinte = JSON.parse(row.fiche)?.pack?.empreinte;
    } catch {
      empreinte = undefined;
    }
    if (typeof empreinte !== 'string') return { refusal: reply(404, { erreur: 'pack' }) };
    const pack = await db.prepare('SELECT detail FROM cat_packs WHERE compte = ?1 AND empreinte = ?2').bind(row.compte, empreinte).first();
    return pack ? { detail: pack.detail } : { refusal: reply(404, { erreur: 'pack' }) };
  }

  async function read(request, env, now) {
    const checked = await signedRequest(request, 'cat-pack', now, 1_000);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, id } = checked.body;
    if (typeof id !== 'string' || !WORK_ID.test(id)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const invited = await readerOf(db, pk);
    if (!invited) return reply(403, { erreur: 'invitation' });
    if (invited.revoquee) return reply(410, { erreur: 'revoquee' });
    const found = await detailOf(db, id, invited.compte);
    return found.refusal ?? reply(200, { detail: found.detail });
  }

  /** Les mots d'une recherche, déjà rendus comparables : des lettres et des chiffres seulement. */
  const goodWords = (mots) => Array.isArray(mots) && mots.length >= 1 && mots.length <= PACK_SEARCH_WORDS_MAX && mots.every((m) => typeof m === 'string' && /^[a-z0-9]{1,40}$/.test(m));

  async function search(request, env, now) {
    const checked = await signedRequest(request, 'cat-recherche', now, 2_000);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk } = checked.body;
    const words = Array.isArray(checked.body.mots) ? [...new Set(checked.body.mots.map((m) => (typeof m === 'string' ? searchKey(m) : '')))] : [];
    if (!goodWords(words)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const invited = await readerOf(db, pk);
    if (!invited) return reply(403, { erreur: 'invitation' });
    if (invited.revoquee) return reply(410, { erreur: 'revoquee' });
    // Le préfiltre : au moins un mot dans les noms (des lettres et des chiffres seulement, rien à échapper). Le reste, ici.
    const like = words.map((_, i) => `p.recherche LIKE ?${i + 1}`).join(' OR ');
    const { results } = await db
      .prepare(
        `SELECT l.oeuvre AS id, p.nombre AS nombre, p.recherche AS recherche FROM cat_packs p JOIN cat_packs_oeuvres l ON l.empreinte = p.empreinte JOIN cat_oeuvres o ON o.id = l.oeuvre AND o.compte = p.compte JOIN cat_invitations n ON n.compte = o.compte AND n.revoquee IS NULL WHERE o.etat = 'publiee' AND o.publiee IS NOT NULL AND (${like}) ORDER BY o.publiee DESC, l.oeuvre LIMIT ${PACK_SEARCH_MAX}`,
      )
      .bind(...words.map((w) => `%${w}%`))
      .all();
    const hits = [];
    for (const r of results) {
      const lines = r.recherche.split('\n');
      const found = words.filter((w) => lines.some((line) => line.includes(w)));
      if (!found.length) continue;
      // Les noms qui répondent le mieux : le plus de mots dans un même nom.
      const best = lines
        .map((line, index) => ({ index, n: words.filter((w) => line.includes(w)).length }))
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n || a.index - b.index)
        .slice(0, PACK_NAMES_SHOWN);
      hits.push({ id: r.id, trouves: found, indices: best.map((x) => x.index), nombre: r.nombre });
    }
    // Les noms d'origine (avec leur accent et leur casse) viennent du détail, pour ces seuls packs.
    const out = [];
    for (const h of hits) {
      const got = await detailOf(db, h.id, undefined);
      let noms = [];
      if (got.detail) {
        try {
          const files = JSON.parse(got.detail).fichiers;
          // Le détail est trié comme les lignes de recherche : même rang.
          noms = h.indices.map((i) => files[i]?.nom).filter((x) => typeof x === 'string');
        } catch {
          noms = [];
        }
      }
      out.push({ id: h.id, trouves: h.trouves, noms, nombre: h.nombre });
    }
    return reply(200, { packs: out });
  }

  const routes = { 'compte/packs/envoyer': send, pack: read, recherche: search };

  /** La console : le détail du pack d'une création, dans tous les états (GET packs/<création>) ; undefined pour une autre route. */
  async function admin(env, method, rest) {
    const m = /^packs\/(o_[A-Za-z0-9_-]{4,37})$/.exec(rest);
    if (!m) return undefined;
    if (method !== 'GET') return reply(405, { erreur: 'méthode' });
    const row = await env.RETOURS.prepare('SELECT compte, fiche FROM cat_oeuvres WHERE id = ?1').bind(m[1]).first();
    if (!row) return reply(404, { erreur: 'creation' });
    const found = await detailOf(env.RETOURS, m[1], row.compte);
    return found.refusal ?? reply(200, { detail: found.detail });
  }

  // ─── Rattachement à une fiche ───────────────────────────────────────────────────────────────────

  /** Le pack d'une fiche est à ce compte, avec ce nombre et ce total d'octets ; false sinon. Une fiche sans pack : vrai. */
  async function owns(db, compte, pack) {
    if (!pack) return true;
    const row = await db.prepare('SELECT nombre, octets FROM cat_packs WHERE compte = ?1 AND empreinte = ?2').bind(compte, pack.empreinte).first();
    return Boolean(row) && row.nombre === pack.nombre && row.octets === pack.octets;
  }

  /** Le lien d'une création avec son pack, écrit avec la création. */
  const linking = (db, oeuvre, pack) => (pack ? [db.prepare('INSERT OR IGNORE INTO cat_packs_oeuvres (empreinte, oeuvre) VALUES (?1, ?2)').bind(pack.empreinte, oeuvre)] : []);

  /** Un compte effacé : ses détails sont effacés avec lui. */
  const releasing = (db, compte) => [
    db.prepare('DELETE FROM cat_packs_oeuvres WHERE oeuvre IN (SELECT id FROM cat_oeuvres WHERE compte = ?1)').bind(compte),
    db.prepare('DELETE FROM cat_packs WHERE compte = ?1').bind(compte),
  ];

  // ─── Ménage ─────────────────────────────────────────────────────────────────────────────────────

  /**
   * Efface les détails morts : ceux que plus aucune création en contrôle ou publiée ne montre, s'ils ont servi à une
   * création refusée ou retirée, ou s'ils n'ont jamais été rattachés depuis plus de quatorze jours.
   */
  async function sweep(env, now) {
    if (!env.RETOURS) return 0;
    const db = env.RETOURS;
    const dead = `NOT EXISTS (${LIVE}) AND (EXISTS (SELECT 1 FROM cat_packs_oeuvres l WHERE l.empreinte = p.empreinte) OR p.cree < ?1)`;
    const { results } = await db.prepare(`SELECT p.empreinte, p.compte FROM cat_packs p WHERE ${dead} LIMIT 100`).bind(now - UNLINKED_MS).all();
    if (!results.length) return 0;
    await db.batch([
      ...results.flatMap((r) => [
        db.prepare('DELETE FROM cat_packs_oeuvres WHERE empreinte = ?1 AND oeuvre IN (SELECT id FROM cat_oeuvres WHERE compte = ?2 OR compte IS NULL)').bind(r.empreinte, r.compte),
        db.prepare('DELETE FROM cat_packs WHERE empreinte = ?1 AND compte = ?2').bind(r.empreinte, r.compte),
      ]),
    ]);
    return results.length;
  }

  return { routes, admin, owns, linking, releasing, sweep };
}
