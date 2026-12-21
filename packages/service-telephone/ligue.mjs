// La ligue (14/12/2026) : saison d'essai d'une seule division, arbitrée par ce service.
//
// Une saison a un réservoir de tables (chacune à version exacte : même .vpx, même script, même nombre
// de billes), réglé par l'administrateur. Chaque semaine, trois tables en sortent : une connue, une
// découverte, une choisie au vote de la semaine précédente. Les joueurs inscrits envoient les scores
// que leur borne signe déjà pour les classements ; le service les vérifie, garde le meilleur, met de
// côté les scores invraisemblables, et clôt la semaine 24 h après sa fin (une borne hors ligne a ce
// délai pour envoyer les siens). Un résultat clos est signé et ne change plus jamais.
//
// Points d'une table : 1 par joueur battu, plus 1 pour avoir joué. Semaine : les 2 meilleures tables.
// Saison : la somme des semaines, la moins bonne retirée une fois toutes closes.

export const LEAGUE_PREFIX = 'cyberpinball:ligue:v1\n';
export const WEEK_MS = 7 * 86_400_000;
export const GRACE_MS = 86_400_000;
export const BEST_COUNTED = 2;
export const TABLES_PER_WEEK = 3;
export const BALLOT_SIZE = 3;
export const PLAYERS_MAX = 2000;
export const SCORES_PER_CALL = 20;
const SCORES_BODY_MAX = 32_000;
const SEASON = /^[a-z0-9-]{2,32}$/;
const BOARD = /^[0-9a-f]{64}:([0-9a-f]{64})?$/;
const HEX64 = /^[0-9a-f]{64}$/;
const HOW = ['rom', 'record', 'live'];
const FUTURE_MS = 10 * 60_000;

// ─── Le calcul, sans base ────────────────────────────────────────────────────────────────────────

/** Points de chaque joueur sur une table : joueurs au score strictement plus bas, plus 1. */
export function tablePoints(scores) {
  const best = new Map();
  for (const s of scores) if (!best.has(s.pk) || s.score > best.get(s.pk)) best.set(s.pk, s.score);
  const values = [...best.values()];
  return new Map([...best].map(([pk, score]) => [pk, { score, points: values.filter((v) => v < score).length + 1 }]));
}

/** Du plus de points au moins ; à égalité de points, même place, rangés par nom. */
export function ranked(lines) {
  const out = [...lines].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
  let rank = 0;
  return out.map((line, i) => {
    if (!i || line.points < out[i - 1].points) rank = i + 1;
    return { ...line, rank };
  });
}

/**
 * Classement d'une semaine. `players` : { pk, id, name, country } ; `scores` : { pk, board, score },
 * les scores mis de côté déjà ôtés. Chaque inscrit a sa ligne, à 0 s'il n'a pas joué.
 */
export function weekStandings(tables, players, scores) {
  const perTable = tables.map((t) => tablePoints(scores.filter((s) => s.board === t.board)));
  return ranked(
    players.map((p) => {
      const played = tables.map((t, i) => ({ board: t.board, ...perTable[i].get(p.pk) })).filter((x) => x.points !== undefined);
      const counted = [...played].sort((a, b) => b.points - a.points).slice(0, BEST_COUNTED);
      return { id: p.id, name: p.name, ...(p.country ? { country: p.country } : {}), points: counted.reduce((n, x) => n + x.points, 0), tables: played };
    }),
  );
}

/** Classement de la saison d'après les semaines closes ; toutes closes, la moins bonne est retirée. */
export function seasonStandings(weeks, players, total) {
  return ranked(
    players.map((p) => {
      const points = weeks.map((w) => w.find((l) => l.id === p.id)?.points ?? 0);
      const dropped = weeks.length >= total && total > 1 ? Math.min(...points) : 0;
      return { id: p.id, name: p.name, ...(p.country ? { country: p.country } : {}), points: points.reduce((a, b) => a + b, 0) - dropped, weeks: points };
    }),
  );
}

// ─── Le tirage ───────────────────────────────────────────────────────────────────────────────────

const encoder = new TextEncoder();
async function hashOf(text) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Les candidats dans un ordre propre à la saison, à la semaine et à l'usage : le tirage se refait à l'identique. */
async function shuffled(entries, seed) {
  const keyed = await Promise.all(entries.map(async (e) => ({ e, k: await hashOf(`${seed}|${e.board}`) })));
  return keyed.sort((a, b) => a.k.localeCompare(b.k)).map((x) => x.e);
}

/** Les trois tables de la semaine ; aucun jeu (vpsId) ne revient dans la saison. `voted` : l'élue au vote. */
export async function drawWeek(season, n, reservoir, used, voted) {
  const taken = new Set(used);
  const picks = [];
  const take = (entry) => {
    if (!entry || taken.has(entry.vpsId) || picks.length >= TABLES_PER_WEEK) return false;
    taken.add(entry.vpsId);
    picks.push(entry);
    return true;
  };
  if (voted) take({ ...voted, voted: true });
  const order = await shuffled(reservoir, `${season}|${n}`);
  for (const kind of ['connue', 'decouverte']) order.filter((e) => e.kind === kind).some(take);
  order.forEach(take);
  const rank = (e) => (e.voted ? 2 : e.kind === 'connue' ? 0 : 1);
  return picks.sort((a, b) => rank(a) - rank(b));
}

/** Les trois candidats au vote pour la semaine suivante, parmi les jeux pas encore sortis. */
export async function drawBallot(season, n, reservoir, used) {
  const taken = new Set(used);
  const out = [];
  for (const e of await shuffled(reservoir, `${season}|${n}|vote`)) {
    if (out.length >= BALLOT_SIZE || taken.has(e.vpsId)) continue;
    taken.add(e.vpsId);
    out.push(e);
  }
  return out;
}

/** Une entrée du réservoir, champ par champ ; undefined : refusée. */
export function cleanEntry(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const { board, title, vpsId, balls, kind, plafond, manufacturer, year, version, file } = raw;
  const text = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && !/\p{Cc}/u.test(v);
  if (!BOARD.test(board) || !text(title, 120) || typeof vpsId !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(vpsId)) return undefined;
  if (!Number.isInteger(balls) || balls < 1 || balls > 10 || (kind !== 'connue' && kind !== 'decouverte')) return undefined;
  if (!Number.isSafeInteger(plafond) || plafond <= 0) return undefined;
  return {
    board,
    title,
    vpsId,
    balls,
    kind,
    plafond,
    ...(text(manufacturer, 60) ? { manufacturer } : {}),
    ...(Number.isInteger(year) && year >= 1900 && year <= 2200 ? { year } : {}),
    ...(text(version, 40) ? { version } : {}),
    ...(typeof file === 'string' && /^[A-Za-z0-9_-]{6,14}$/.test(file) ? { file } : {}),
  };
}

/** Ce qu'une borne sait d'une table : tout, sauf le plafond (un tricheur viserait juste dessous). */
const shown = ({ plafond: _plafond, ...entry }) => entry;

/** Ce que couvre la signature d'un score (le même texte que rankings.ts, packages/core). */
export function scoreText(s) {
  return JSON.stringify({ app: 'cyberpinball', kind: 'score', key: s.key, name: s.name, country: s.country ?? null, board: s.board, balls: s.balls ?? null, title: s.table.title, score: s.score, at: s.at, how: s.how, ...(s.avatar ? { avatar: s.avatar } : {}), ...(s.xp !== undefined ? { xp: s.xp } : {}) });
}

// ─── Le service ──────────────────────────────────────────────────────────────────────────────────

/** `h` : les outils du worker (réponses, requêtes signées, rejeu, clés), comme catalogue.mjs. */
export function createLigue(h) {
  const { reply, signedRequest, seen, markSeen, writeOnce, limited, cleanWho, idOf, fromHex, fromB64, ed25519 } = h;

  const seasonAt = async (db) => {
    const row = await db.prepare('SELECT id, debut, semaines, reservoir FROM ligue_saisons ORDER BY debut DESC LIMIT 1').first();
    return row ? { id: row.id, debut: row.debut, semaines: row.semaines, reservoir: JSON.parse(row.reservoir) } : undefined;
  };
  const weekOf = (season, time) => (time < season.debut ? 0 : Math.floor((time - season.debut) / WEEK_MS) + 1);
  const weekEnd = (season, n) => season.debut + n * WEEK_MS;

  const storedWeek = async (db, season, n) => {
    const row = await db.prepare('SELECT tables, vote FROM ligue_semaines WHERE saison = ?1 AND n = ?2').bind(season.id, n).first();
    return row ? { n, tables: JSON.parse(row.tables), ballot: JSON.parse(row.vote) } : undefined;
  };

  /** L'élue du vote tenu pendant la semaine `n` : le plus de voix, à égalité la première proposée. */
  const votedEntry = async (db, season, week) => {
    if (!week?.ballot.length) return undefined;
    const { results } = await db.prepare('SELECT board, COUNT(*) AS n FROM ligue_votes WHERE saison = ?1 AND n = ?2 GROUP BY board').bind(season.id, week.n).all();
    const votes = new Map(results.map((r) => [r.board, r.n]));
    return week.ballot.reduce((a, b) => ((votes.get(b.board) ?? 0) > (votes.get(a.board) ?? 0) ? b : a));
  };

  /** La semaine `n` tirée (et celles d'avant, dans l'ordre) ; une fois écrite, elle ne change plus. */
  const drawn = async (db, season, n) => {
    let previous;
    const used = [];
    for (let i = 1; i <= n; i++) {
      let week = await storedWeek(db, season, i);
      if (!week) {
        const tables = await drawWeek(season.id, i, season.reservoir, used, await votedEntry(db, season, previous));
        const ballot = i < season.semaines ? await drawBallot(season.id, i, season.reservoir, [...used, ...tables.map((t) => t.vpsId)]) : [];
        await db.prepare('INSERT OR IGNORE INTO ligue_semaines (saison, n, tables, vote) VALUES (?1, ?2, ?3, ?4)').bind(season.id, i, JSON.stringify(tables), JSON.stringify(ballot)).run();
        week = await storedWeek(db, season, i);
      }
      used.push(...week.tables.map((t) => t.vpsId));
      previous = week;
    }
    return previous;
  };

  const playersOf = async (db, season) => (await db.prepare('SELECT pk, id, name, country FROM ligue_joueurs WHERE saison = ?1').bind(season.id).all()).results;
  const countedScores = async (db, season, n) => (await db.prepare('SELECT pk, board, score FROM ligue_scores WHERE saison = ?1 AND n = ?2 AND held = 0').bind(season.id, n).all()).results;

  const sign = async (env, text) => {
    if (!env.LIGUE_SIGNING_KEY) return undefined;
    const der = Uint8Array.from(atob(env.LIGUE_SIGNING_KEY), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey('pkcs8', der, { name: 'Ed25519' }, false, ['sign']);
    return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, encoder.encode(text)))));
  };

  const resultsOf = async (db, season) => (await db.prepare('SELECT n, body, sig FROM ligue_resultats WHERE saison = ?1 ORDER BY n').bind(season.id).all()).results;

  /**
   * Tire la semaine en cours et clôt celles dont le délai est passé. Appelé chaque heure et à chaque
   * lecture. Sans clé de signature, rien ne se clôt : un résultat non signé ne sortirait jamais.
   */
  async function tick(env, now) {
    const db = env.RETOURS;
    if (!db) return;
    const season = await seasonAt(db);
    if (!season) return;
    const current = Math.min(weekOf(season, now), season.semaines);
    if (current < 1) return;
    await drawn(db, season, current);
    const closed = new Set((await resultsOf(db, season)).map((r) => r.n));
    for (let n = 1; n <= current; n++) {
      if (closed.has(n) || now < weekEnd(season, n) + GRACE_MS) continue;
      const week = await storedWeek(db, season, n);
      const classement = weekStandings(week.tables, await playersOf(db, season), await countedScores(db, season, n));
      const body = JSON.stringify({ app: 'cyberpinball', kind: 'ligue-semaine', saison: season.id, n, tables: week.tables.map(shown), classement, closedAt: now });
      const sig = await sign(env, LEAGUE_PREFIX + body);
      if (!sig) return;
      await db.prepare('INSERT OR IGNORE INTO ligue_resultats (saison, n, body, sig) VALUES (?1, ?2, ?3, ?4)').bind(season.id, n, body, sig).run();
    }
  }

  async function read(env, now) {
    await tick(env, now);
    const db = env.RETOURS;
    const season = await seasonAt(db);
    if (!season) return reply(200, {});
    const n = weekOf(season, now);
    const current = n >= 1 && n <= season.semaines ? n : 0;
    const players = await playersOf(db, season);
    const results = await resultsOf(db, season);
    const closed = results.map((r) => JSON.parse(r.body).classement);
    const out = {
      saison: { id: season.id, debut: season.debut, semaines: season.semaines },
      now,
      joueurs: players.map((p) => p.id),
      resultats: results.map((r) => ({ n: r.n, body: r.body, sig: r.sig })),
      classement: seasonStandings(closed, players, season.semaines),
    };
    // Les semaines finies mais pas encore closes restent ouvertes aux bornes en retard.
    const open = [];
    for (let i = 1; i <= Math.min(n, season.semaines); i++) {
      if (results.some((r) => r.n === i)) continue;
      const week = await storedWeek(db, season, i);
      if (week) open.push({ n: i, tables: week.tables.map(shown), fin: weekEnd(season, i), cloture: weekEnd(season, i) + GRACE_MS, classement: weekStandings(week.tables, players, await countedScores(db, season, i)) });
    }
    out.ouvertes = open;
    if (current) {
      const week = await storedWeek(db, season, current);
      const { results: votes } = await db.prepare('SELECT board, COUNT(*) AS n FROM ligue_votes WHERE saison = ?1 AND n = ?2 GROUP BY board').bind(season.id, current).all();
      out.semaine = current;
      out.vote = week.ballot.map((e) => ({ ...shown(e), voix: votes.find((v) => v.board === e.board)?.n ?? 0 }));
    }
    return reply(200, out);
  }

  async function join(request, env, now) {
    if (await limited(request, env, 'ligue')) return reply(429, { erreur: 'trop' });
    const checked = await signedRequest(request, 'ligue-inscription', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const who = cleanWho(checked.body.who);
    if (!who) return reply(400, { erreur: 'pseudo' });
    const db = env.RETOURS;
    const season = await seasonAt(db);
    if (!season || now >= weekEnd(season, season.semaines)) return reply(404, { erreur: 'saison' });
    const { pk } = checked.body;
    const known = await db.prepare('SELECT 1 AS x FROM ligue_joueurs WHERE saison = ?1 AND pk = ?2').bind(season.id, pk).first();
    if (!known && (await db.prepare('SELECT COUNT(*) AS n FROM ligue_joueurs WHERE saison = ?1').bind(season.id).first('n')) >= PLAYERS_MAX) return reply(409, { erreur: 'complet' });
    const id = await idOf(fromHex(pk));
    await db.prepare('INSERT INTO ligue_joueurs (saison, pk, id, name, country, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (saison, pk) DO UPDATE SET name = excluded.name, country = excluded.country').bind(season.id, pk, id, who.name, who.country, now).run();
    return reply(200, { id });
  }

  /** Un score signé par une borne : 'compte', 'suspect' (mis de côté), ou la raison du refus. */
  async function accept(db, season, raw, now, closed) {
    if (!raw || typeof raw !== 'object' || !HEX64.test(raw.key) || !BOARD.test(raw.board) || !raw.table || typeof raw.table.title !== 'string') return 'forme';
    if (!Number.isSafeInteger(raw.score) || raw.score <= 0 || !HOW.includes(raw.how) || typeof raw.at !== 'string') return 'forme';
    const at = Date.parse(raw.at);
    const sig = fromB64(typeof raw.sig === 'string' ? raw.sig : '', 64);
    if (Number.isNaN(at) || !sig || !(await ed25519(fromHex(raw.key), sig, scoreText(raw)))) return 'signature';
    if (at > now + FUTURE_MS) return 'date';
    const n = weekOf(season, at);
    if (n < 1 || n > season.semaines) return 'hors-saison';
    if (closed.has(n) || now >= weekEnd(season, n) + GRACE_MS) return 'trop-tard';
    if (!(await db.prepare('SELECT 1 AS x FROM ligue_joueurs WHERE saison = ?1 AND pk = ?2').bind(season.id, raw.key).first())) return 'non-inscrit';
    const table = (await drawn(db, season, n)).tables.find((t) => t.board === raw.board);
    if (!table) return 'table';
    // Strict (décision du 16/12/2026) : un nombre de billes non relevé par la borne ne compte pas, jamais deviné.
    if (raw.balls !== table.balls) return 'billes';
    const held = raw.score > table.plafond ? 1 : 0;
    await db
      .prepare('INSERT INTO ligue_scores (saison, n, pk, board, held, score, at, recu) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (saison, n, pk, board, held) DO UPDATE SET score = excluded.score, at = excluded.at, recu = excluded.recu WHERE excluded.score > ligue_scores.score')
      .bind(season.id, n, raw.key, raw.board, held, raw.score, raw.at, now)
      .run();
    return held ? 'suspect' : 'compte';
  }

  async function receive(request, env, now) {
    if (await limited(request, env, 'ligue')) return reply(429, { erreur: 'trop' });
    const text = await request.text();
    if (text.length > SCORES_BODY_MAX) return reply(413, { erreur: 'taille' });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400, { erreur: 'forme' });
    }
    if (!Array.isArray(body?.scores) || !body.scores.length || body.scores.length > SCORES_PER_CALL) return reply(400, { erreur: 'forme' });
    await tick(env, now);
    const db = env.RETOURS;
    const season = await seasonAt(db);
    if (!season) return reply(404, { erreur: 'saison' });
    const closed = new Set((await resultsOf(db, season)).map((r) => r.n));
    const out = [];
    for (const s of body.scores) out.push(await accept(db, season, s, now, closed));
    return reply(200, { scores: out });
  }

  async function vote(request, env, now) {
    if (await limited(request, env, 'ligue')) return reply(429, { erreur: 'trop' });
    const checked = await signedRequest(request, 'ligue-vote', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, board } = checked.body;
    await tick(env, now);
    const db = env.RETOURS;
    const season = await seasonAt(db);
    const n = season ? weekOf(season, now) : 0;
    if (!season || n < 1 || n >= season.semaines) return reply(404, { erreur: 'saison' });
    if (!(await db.prepare('SELECT 1 AS x FROM ligue_joueurs WHERE saison = ?1 AND pk = ?2').bind(season.id, pk).first())) return reply(403, { erreur: 'non-inscrit' });
    const week = await storedWeek(db, season, n);
    if (!week.ballot.some((e) => e.board === board)) return reply(400, { erreur: 'table' });
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const refused = await writeOnce(db, pk, t, [...markSeen(db, pk, t, now), db.prepare('INSERT INTO ligue_votes (saison, n, pk, board) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (saison, n, pk) DO UPDATE SET board = excluded.board').bind(season.id, n, pk, board)]);
    return refused ?? reply(200, { ok: true });
  }

  return {
    tick,

    async routes(request, env, url, now) {
      const path = url.pathname;
      if (path === '/api/ligue') return request.method === 'GET' ? read(env, now) : reply(405, { erreur: 'méthode' });
      if (request.method !== 'POST') return reply(405, { erreur: 'méthode' });
      if (path === '/api/ligue/inscription') return join(request, env, now);
      if (path === '/api/ligue/scores') return receive(request, env, now);
      if (path === '/api/ligue/vote') return vote(request, env, now);
      return reply(404, { erreur: 'inconnue' });
    },

    /** Requêtes /api/admin/ligue…, signature déjà vérifiée ; undefined : pas pour ici. */
    async admin(env, method, route, raw, date, now) {
      if (route !== 'ligue' && route !== 'ligue/scores' && route !== 'ligue/versions') return undefined;
      const db = env.RETOURS;
      const season = await seasonAt(db);
      if (method === 'GET') {
        if (!season) return reply(200, { suspects: [] });
        const { results } = await db.prepare('SELECT s.n, s.pk, j.name, s.board, s.score, s.at FROM ligue_scores s JOIN ligue_joueurs j ON j.saison = s.saison AND j.pk = s.pk WHERE s.saison = ?1 AND s.held = 1 ORDER BY s.n, s.score DESC').bind(season.id).all();
        return reply(200, { saison: season.id, suspects: results });
      }
      if (method !== 'POST') return reply(405, { erreur: 'méthode' });
      let body;
      try {
        body = JSON.parse(new TextDecoder().decode(raw));
      } catch {
        return reply(400, { erreur: 'forme' });
      }
      const write = async (statements, answer) => (await writeOnce(db, 'admin', date, [...markSeen(db, 'admin', date, now), ...statements])) ?? reply(200, answer);
      if (route === 'ligue/scores') {
        // Un score mis de côté, rendu au classement : il remplace le score compté s'il est meilleur.
        const { n, pk, board } = body ?? {};
        const held = season && (await db.prepare('SELECT score, at FROM ligue_scores WHERE saison = ?1 AND n = ?2 AND pk = ?3 AND board = ?4 AND held = 1').bind(season.id, n, pk, board).first());
        if (!held) return reply(404, { erreur: 'inconnu' });
        if ((await resultsOf(db, season)).some((r) => r.n === n)) return reply(409, { erreur: 'close' });
        return write(
          [
            db.prepare('INSERT INTO ligue_scores (saison, n, pk, board, held, score, at, recu) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7) ON CONFLICT (saison, n, pk, board, held) DO UPDATE SET score = excluded.score, at = excluded.at WHERE excluded.score > ligue_scores.score').bind(season.id, n, pk, board, held.score, held.at, now),
            db.prepare('DELETE FROM ligue_scores WHERE saison = ?1 AND n = ?2 AND pk = ?3 AND board = ?4 AND held = 1').bind(season.id, n, pk, board),
          ],
          { ok: true },
        );
      }
      if (route === 'ligue/versions') {
        // Pose le fichier VPS de la ligue sur les tables DÉJÀ tirées de la saison en cours (réservoir, semaines et votes) : ni tirage, ni inscription, ni score ne change.
        const files = body?.files;
        if (!season || !files || typeof files !== 'object' || Array.isArray(files)) return reply(400, { erreur: 'forme' });
        const entries = Object.entries(files);
        if (!entries.length || entries.some(([board, f]) => !BOARD.test(board) || typeof f !== 'string' || !/^[A-Za-z0-9_-]{6,14}$/.test(f))) return reply(400, { erreur: 'forme' });
        const put = (list) => (Array.isArray(list) ? list.map((e) => (typeof files[e?.board] === 'string' ? { ...e, file: files[e.board] } : e)) : list);
        const { results } = await db.prepare('SELECT n, tables, vote FROM ligue_semaines WHERE saison = ?1').bind(season.id).all();
        return write(
          [
            db.prepare('UPDATE ligue_saisons SET reservoir = ?2 WHERE id = ?1').bind(season.id, JSON.stringify(put(season.reservoir))),
            ...results.map((w) => db.prepare('UPDATE ligue_semaines SET tables = ?3, vote = ?4 WHERE saison = ?1 AND n = ?2').bind(season.id, w.n, JSON.stringify(put(JSON.parse(w.tables))), JSON.stringify(put(JSON.parse(w.vote))))),
          ],
          { ok: true, tables: entries.length },
        );
      }
      const { id, debut, semaines, reservoir } = body ?? {};
      const entries = Array.isArray(reservoir) ? reservoir.map(cleanEntry) : [];
      const games = new Set(entries.map((e) => e?.vpsId));
      if (typeof id !== 'string' || !SEASON.test(id) || !Number.isSafeInteger(debut) || !Number.isInteger(semaines) || semaines < 1 || semaines > 12 || entries.some((e) => !e) || games.size < semaines * TABLES_PER_WEEK) return reply(400, { erreur: 'forme' });
      if (await db.prepare('SELECT 1 AS x FROM ligue_saisons WHERE id = ?1').bind(id).first()) return reply(409, { erreur: 'existe' });
      return write([db.prepare('INSERT INTO ligue_saisons (id, debut, semaines, reservoir) VALUES (?1, ?2, ?3, ?4)').bind(id, debut, semaines, JSON.stringify(entries))], { ok: true, jeux: games.size });
    },

    /** « Oublie-moi » : l'inscription, les scores et les votes partent ; les semaines closes restent. */
    forgotten: (db, pk) => ['ligue_joueurs', 'ligue_scores', 'ligue_votes'].map((table) => db.prepare(`DELETE FROM ${table} WHERE pk = ?1`).bind(pk)),
  };
}
