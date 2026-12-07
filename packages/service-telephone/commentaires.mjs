// Fil de réponses sous une proposition (07/12/2026) : l'équipe et les joueurs y écrivent à la suite.
// Public : GET /api/commentaires?id=… le rend, POST /api/commentaires y ajoute le message signé d'une
// borne (op « comment »), publié tout de suite. L'administrateur lit tout (masqués compris), répond,
// masque, retire, et corrige ses propres messages. Jamais de clé dans une réponse.
// La liste des propositions rend encore le dernier message visible de l'équipe dans `reply` : c'est ce
// que lisent les bornes d'avant le fil.

/** Messages rendus au plus pour une proposition : les plus récents. */
export const COMMENTS_LIST_MAX = 200;
/** Messages d'une borne par 24 heures, toutes propositions confondues. */
export const COMMENTS_PER_DAY = 30;
/** Auteur d'un message de l'équipe (la clé d'une borne fait 64 caractères hexadécimaux). */
export const TEAM = 'admin';
/** Messages examinés au plus par un passage de traduction. */
const TRANSLATE_SCAN_MAX = 2000;

const LAST = 'FROM commentaires c WHERE c.proposition = p.id AND c.hidden = 0';
const ORDER = 'ORDER BY c.at DESC, c.rowid DESC LIMIT 1';
const lastOfTeam = (column) => `(SELECT c.${column} ${LAST} AND c.author = '${TEAM}' ${ORDER})`;

/** Colonnes ajoutées à la lecture d'une proposition (`p`). */
export const COMMENT_COLUMNS = `${lastOfTeam('id')} AS reply_id,
  ${lastOfTeam('text')} AS reply,
  ${lastOfTeam('lang')} AS reply_hint,
  (SELECT COUNT(*) ${LAST}) AS n_comments,
  (SELECT c.author != '${TEAM}' ${LAST} ${ORDER}) AS is_waiting`;

const marks = (list) => list.map((_, i) => `?${i + 1}`).join(', ');

/** Les routes et les traductions du fil, avec les outils du service (`core`, voir worker.mjs). */
export function commentThread(core) {
  const { reply, limited, signedRequest, seen, markSeen, writeOnce, cleanText, cleanWho, noteWho, newId, resolveVisible, inBackground } = core;
  const { guessLang, translateLines, fitText, hashOf, LANGS, REPLY_MAX, TRANSLATE_RETRY_MS, PID, HEX64, DAY_MS } = core;

  /** Langue d'un message : devinée, sinon celle notée à l'envoi. */
  const langOf = (c) => guessLang(c.text) ?? c.lang;

  /** Traductions à jour de messages { id, text, lang } : Map id → { langue → texte }, et les manquantes. */
  async function translationsOf(db, comments, now) {
    const stored = new Map();
    // Par paquets : une requête D1 admet un nombre borné de paramètres.
    for (let i = 0; i < comments.length; i += 90) {
      const part = comments.slice(i, i + 90).map((c) => c.id);
      const { results } = await db.prepare(`SELECT commentaire, lang, source, text, ok, at FROM traductions_commentaires WHERE commentaire IN (${marks(part)})`).bind(...part).all();
      for (const t of results) stored.set(`${t.commentaire}\n${t.lang}`, t);
    }
    const ready = new Map();
    const missing = [];
    for (const comment of comments) {
      const from = langOf(comment);
      const source = await hashOf(comment.text);
      for (const lang of LANGS) {
        if (lang === from) continue;
        const t = stored.get(`${comment.id}\n${lang}`);
        if (t && t.source === source && t.ok) (ready.get(comment.id) ?? ready.set(comment.id, {}).get(comment.id))[lang] = t.text;
        else if (!t || t.source !== source || now - t.at >= TRANSLATE_RETRY_MS) missing.push({ comment, from, lang, source });
      }
    }
    return { ready, missing };
  }

  /** Comble les traductions des messages visibles, au plus `budget` appels au modèle (voir fillTranslations). */
  async function fill(env, now, { ids, budget }) {
    const db = env.RETOURS;
    const where = ids?.length ? `c.proposition IN (${marks(ids)})` : 'p.hidden = 0 AND p.merged_into IS NULL';
    const { results } = await db
      .prepare(`SELECT c.id, c.text, c.lang FROM commentaires c JOIN propositions p ON p.id = c.proposition WHERE c.hidden = 0 AND ${where} ORDER BY c.at DESC LIMIT ${TRANSLATE_SCAN_MAX}`)
      .bind(...(ids ?? []))
      .all();
    const { missing } = await translationsOf(db, results, now);
    let done = 0;
    for (const job of missing) {
      if (job.comment.text.split('\n').filter((l) => l.trim()).length > budget) break;
      const claim = 'INSERT INTO traductions_commentaires (commentaire, lang, source, ok, at) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT (commentaire, lang) DO UPDATE SET source = excluded.source, text = NULL, ok = 0, at = excluded.at';
      await db.prepare(claim).bind(job.comment.id, job.lang, job.source, now).run();
      try {
        const text = fitText(await translateLines(env, job.comment.text, job.from, job.lang, (n) => (budget -= n)), REPLY_MAX);
        if (!text) throw new Error('traduction vide');
        await db.prepare('UPDATE traductions_commentaires SET text = ?4, ok = 1, at = ?5 WHERE commentaire = ?1 AND lang = ?2 AND source = ?3').bind(job.comment.id, job.lang, job.source, text, now).run();
        done++;
      } catch {
        // Rien n'est journalisé : la réservation datée vaut échec.
        return { done, failed: 1 };
      }
    }
    return { done, failed: 0 };
  }

  /** Le fil d'une proposition, du plus ancien au plus récent. */
  async function read(db, id, now, { admin = false, pk } = {}) {
    const { results } = await db
      .prepare(`SELECT c.id, c.author, c.text, c.lang, c.at, c.hidden, n.name, n.country FROM commentaires c LEFT JOIN noms_retours n ON n.pk = c.author WHERE c.proposition = ?1${admin ? '' : ' AND c.hidden = 0'} ORDER BY c.at DESC, c.rowid DESC LIMIT ?2`)
      .bind(id, COMMENTS_LIST_MAX)
      .all();
    results.reverse();
    const { ready, missing } = await translationsOf(db, results, now);
    const commentaires = results.map((r) => {
      const out = { id: r.id, at: r.at };
      if (r.author === TEAM) out.team = true;
      else if (r.name) out.author = r.country ? { name: r.name, country: r.country } : { name: r.name };
      out.text = r.text;
      out.lang = langOf(r);
      if (ready.has(r.id)) out.translations = ready.get(r.id);
      if (pk && r.author === pk) out.mine = true;
      if (admin) out.hidden = !!r.hidden;
      return out;
    });
    return { commentaires, missing };
  }

  const translateLater = (env, ctx, now, id) => (env.AI ? inBackground(ctx, core.fillTranslations(env, now, { ids: [id] })) : undefined);

  /** GET /api/commentaires?id=…[&pk=…] : seulement le fil d'une proposition visible. */
  async function list(env, url, now, ctx) {
    const id = url.searchParams.get('id') ?? '';
    if (!PID.test(id)) return reply(400, { erreur: 'forme' });
    const row = await env.RETOURS.prepare('SELECT hidden, merged_into FROM propositions WHERE id = ?1').bind(id).first();
    if (!row || row.hidden || row.merged_into) return reply(404, { erreur: 'inconnue' });
    const asked = url.searchParams.get('pk');
    const { commentaires, missing } = await read(env.RETOURS, id, now, { pk: asked && HEX64.test(asked) ? asked : undefined });
    const answer = reply(200, { id, commentaires });
    if (missing.length) await translateLater(env, ctx, now, id);
    return answer;
  }

  const insert = (db, cid, proposition, author, text, lang, now) =>
    db.prepare('INSERT INTO commentaires (id, proposition, author, text, lang, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(cid, proposition, author, text, lang, now);
  const touch = (db, id, now) => db.prepare('UPDATE propositions SET updated = ?1 WHERE id = ?2').bind(now, id);

  /** POST /api/commentaires : le message signé d'une borne, publié tout de suite. */
  async function post(request, env, now, ctx) {
    if (await limited(request, env)) return reply(429, { erreur: 'trop' });
    const checked = await signedRequest(request, 'comment', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, id } = checked.body;
    const lang = LANGS.includes(checked.body.lang) ? checked.body.lang : undefined;
    const text = cleanText(checked.body.text, REPLY_MAX);
    if (typeof id !== 'string' || !PID.test(id) || !lang || !text) return reply(400, { erreur: 'forme' });
    const who = cleanWho(checked.body.who);
    const db = env.RETOURS;
    const target = await resolveVisible(db, id);
    if (!target) return reply(404, { erreur: 'inconnue' });
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const count = await db.prepare('SELECT COUNT(*) AS n FROM commentaires WHERE author = ?1 AND at > ?2').bind(pk, now - DAY_MS).first('n');
    if (count >= COMMENTS_PER_DAY) return reply(429, { erreur: 'quota' });
    const cid = newId();
    const refused = await writeOnce(db, pk, t, [...markSeen(db, pk, t, now), insert(db, cid, target, pk, text, lang, now), touch(db, target, now), ...(who ? [noteWho(db, pk, who, t)] : [])]);
    if (refused) return refused;
    await translateLater(env, ctx, now, target);
    return reply(201, { id: cid, proposition: target });
  }

  const parse = (raw) => {
    try {
      const body = JSON.parse(new TextDecoder().decode(raw));
      return body && typeof body === 'object' && !Array.isArray(body) ? body : undefined;
    } catch {
      return undefined;
    }
  };

  const adminThread = async (db, id, now) => reply(200, { id, commentaires: (await read(db, id, now, { admin: true })).commentaires });

  /**
   * Routes d'administration du fil (la signature est déjà vérifiée) ; undefined pour une autre route.
   * propositions/<id>/commentaires : GET le lit, POST { text } répond. commentaires/<cid> : POST
   * { hidden } ou { text } (un message de l'équipe), DELETE le retire.
   */
  async function admin(env, method, route, raw, date, now, ctx) {
    const db = env.RETOURS;
    const all = /^propositions\/([A-Za-z0-9_-]{10})\/commentaires$/.exec(route);
    const one = /^commentaires\/([A-Za-z0-9_-]{10})$/.exec(route);
    if (!all && !one) return undefined;
    if (method !== 'POST' && method !== (all ? 'GET' : 'DELETE')) return reply(405, { erreur: 'méthode' });

    if (all) {
      const row = await db.prepare('SELECT id, lang FROM propositions WHERE id = ?1').bind(all[1]).first();
      if (!row) return reply(404, { erreur: 'inconnue' });
      if (method === 'GET') return adminThread(db, row.id, now);
      const text = cleanText(parse(raw)?.text, REPLY_MAX);
      if (!text) return reply(400, { erreur: 'forme' });
      const refused = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), insert(db, newId(), row.id, TEAM, text, row.lang, now), touch(db, row.id, now)]);
      if (refused) return refused;
      await translateLater(env, ctx, now, row.id);
      return adminThread(db, row.id, now);
    }

    const row = await db.prepare('SELECT id, proposition, author FROM commentaires WHERE id = ?1').bind(one[1]).first();
    if (!row) return reply(404, { erreur: 'inconnue' });
    const statements = [];
    const forgetTranslations = () => db.prepare('DELETE FROM traductions_commentaires WHERE commentaire = ?1').bind(row.id);
    let retranslate = false;
    if (method === 'DELETE') {
      statements.push(forgetTranslations(), db.prepare('DELETE FROM commentaires WHERE id = ?1').bind(row.id));
    } else {
      const body = parse(raw);
      if (body?.hidden !== undefined) {
        if (typeof body.hidden !== 'boolean') return reply(400, { erreur: 'forme' });
        statements.push(db.prepare('UPDATE commentaires SET hidden = ?1 WHERE id = ?2').bind(body.hidden ? 1 : 0, row.id));
        retranslate = !body.hidden;
      }
      if (body?.text !== undefined) {
        // Les mots d'un joueur ne se réécrivent pas : ils se masquent ou se retirent.
        const text = cleanText(body.text, REPLY_MAX);
        if (!text || row.author !== TEAM) return reply(400, { erreur: 'forme' });
        statements.push(db.prepare('UPDATE commentaires SET text = ?1 WHERE id = ?2').bind(text, row.id), forgetTranslations());
        retranslate = true;
      }
      if (!statements.length) return reply(400, { erreur: 'forme' });
    }
    const refused = await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), ...statements, touch(db, row.proposition, now)]);
    if (refused) return refused;
    if (retranslate) await translateLater(env, ctx, now, row.proposition);
    return adminThread(db, row.proposition, now);
  }

  /** Fusion d'un doublon : sa conversation suit la proposition qui l'absorbe. */
  const merged = (db, source, target) => [db.prepare('UPDATE commentaires SET proposition = ?1 WHERE proposition = ?2').bind(target, source)];

  /** Compte supprimé : ses messages et ceux écrits sous ses propositions partent. À jouer avant de les effacer. */
  const forgotten = (db, pk) => {
    const theirs = 'author = ?1 OR proposition IN (SELECT id FROM propositions WHERE author = ?1)';
    return [
      db.prepare(`DELETE FROM traductions_commentaires WHERE commentaire IN (SELECT id FROM commentaires WHERE ${theirs})`).bind(pk),
      db.prepare(`DELETE FROM commentaires WHERE ${theirs}`).bind(pk),
    ];
  };

  return { langOf, translationsOf, fill, list, post, admin, merged, forgotten };
}
