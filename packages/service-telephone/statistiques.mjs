// Statistiques d'usage anonymes (10/12/2026), côté service : réception des lots des bornes
// (POST /api/statistiques, jamais signé : aucune clé, AUCUN identifiant d'installation) et tableau de bord
// de l'administrateur (GET /api/admin/statistiques, signé comme le reste de /api/admin/).
//
// Ce que la borne envoie est défini par packages/core/src/statistiques.ts : un socle obligatoire (jour,
// lancements, parties, profils actifs, rubriques et menus, semaine d'installation d'une installation
// neuve) et des options coupables (tables, technique, matériel, fonctions). Le service revérifie tout :
// forme exacte (un champ inconnu refuse le lot), noms sur listes fermées, nombres bornés, jours dans une
// fenêtre de dates. Le pays vient de la requête (request.cf.country) ; l'adresse IP ne sert qu'à la limite
// d'envois et n'est jamais rangée. Un essai (statistiques-service.test.ts) compare les listes au cœur.
//
// Sans identifiant, le service ne suit aucune borne : un lot est une ligne (un jour d'une installation),
// les installations du jour sont les lots du jour, les actifs de la semaine les lots « wk », la rétention
// les actifs d'une cohorte rapportés à ses installations neuves. Lignes de plus de 13 mois purgées (cron).

export const STATS_FORMAT = 2;
export const STATS_BODY_MAX = 32_768;
export const STATS_BATCH_DAYS = 14;
/** Un jour d'un lot est refusé s'il est plus ancien que cela, ou dans le futur de plus de deux jours. */
export const STATS_PAST_DAYS = 60;
export const STATS_FUTURE_DAYS = 2;
/** Lignes gardées : 13 mois. */
export const STATS_KEPT_DAYS = 400;
const DAY_MS = 86_400_000;

export const STATS_SCREENS = ['roue', 'jukebox', 'menu-systeme', 'fiche', 'scores', 'pages', 'gestion', 'ajout', 'roms', 'modes-pinballfx'];
export const STATS_FUNCTIONS = [
  'jukebox', 'amis', 'groupes', 'arene', 'vr', 'vision3d', 'puppack', 'telephone', 'dof', 'dmd-reel',
  'invite', 'controle-parental', 'sauvegardes', 'mises-a-jour-tables', 'medias', 'nouveautes', 'retours', 'recherche',
];
export const STATS_MENUS = [
  'tables', 'medias-roms', 'migration', 'borne', 'vpx', 'dmd', 'realite-virtuelle', 'demarrage', 'sante',
  'amis', 'arene', 'progression', 'mon-profil', 'modifier-profil', 'confidentialite', 'compte',
  'groupes-salons', 'reglages-communaute', 'aide', 'quitter', 'all-tables', 'collections', 'wheel',
  'add-table', 'table-updates', 'downloads', 'roms', 'missing-media', 'menu-media', 'jukebox', 'account',
  'player-name', 'country', 'account-privacy', 'account-delete', 'my-level', 'online-players', 'instant',
  'groups', 'rooms', 'rankings', 'community-settings', 'moderation', 'messages', 'public-profile', 'avatar',
  'game-history', 'badges', 'sharing', 'live-scores', 'activity', 'quiet-in-game', 'local-play', 'health',
  'tech-sheet', 'debug-mode', 'usage-stats', 'cabinet', 'parental', 'vpx-presets', 'vpx-framing',
  'vpx-settings', 'other-vpx', 'vpx-trial', 'vision3d', 'anaglyph', 'vr', 'vr-calibrate', 'vr-controllers',
  'vr-mirror', 'vr-audio', 'controls', 'phone-remote', 'dmd-screen', 'menu-dmd', 'dmd-color',
  'fulldmd-backdrop', 'hardware-dmd', 'dof', 'switch-player', 'desktop', 'explorer', 'dedicated', 'startup',
  'start-relaunch', 'guest-mode', 'search', 'updates', 'news', 'feedback', 'follow', 'terms', 'community',
  'backups', 'media-import', 'rom-migration', 'quit', 'relaunch', 'sleep', 'restart', 'shutdown',
  'systeme-racine',
];
export const STATS_LIMITS = { tables: 25, tableName: 60, minutes: 1440, games: 2000, sessions: 500, counter: 100_000, updates: 20, players: 50, gpu: 60 };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z]{1,12}\.\d{1,4})?$/;
const WINDOWS = /^\d{1,2}\.\d{1,2}\.\d{4,6}$/;
const GPU = /^[\p{L}\p{N} ._()+-]*$/u;

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
const int = (v, max) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const dayMs = (day) => Date.parse(day + 'T00:00:00Z');
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const plusDays = (day, n) => dayOf(dayMs(day) + n * DAY_MS);
/** Lundi de la semaine d'un jour. */
const weekOf = (day) => {
  const d = new Date(dayMs(day));
  return dayOf(dayMs(day) - ((d.getUTCDay() + 6) % 7) * DAY_MS);
};

/** Un nom de table envoyable : une ligne, sans chemin ni adresse, borné. */
export function tableNameOk(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= STATS_LIMITS.tableName && name === name.normalize('NFC').trim() && !/[\u0000-\u001f\u007f\\/:@<>|"]/.test(name) && !/https?|www\./i.test(name) && !/\s{2,}/.test(name);
}

/** Vérifie un envoi ; rend { ok: true, batch } ou { ok: false, why }. Aucun champ hors liste n'est toléré. */
export function checkBatch(raw, now) {
  const bad = (why) => ({ ok: false, why });
  if (!isObj(raw) || !only(raw, ['v', 'lots']) || raw.v !== STATS_FORMAT) return bad('forme');
  if (!Array.isArray(raw.lots) || !raw.lots.length || raw.lots.length > STATS_BATCH_DAYS) return bad('lots');
  const seen = new Set();
  const oldest = dayOf(now - STATS_PAST_DAYS * DAY_MS);
  const newest = dayOf(now + STATS_FUTURE_DAYS * DAY_MS);
  for (const lot of raw.lots) {
    if (!isObj(lot) || !only(lot, ['d', 'nw', 'co', 'wk', 's', 'g', 'pl', 'sc', 'mn', 'v', 'op'])) return bad('lot');
    if (lot.v !== undefined && (typeof lot.v !== 'string' || !VERSION.test(lot.v))) return bad('version');
    if (typeof lot.d !== 'string' || !DAY.test(lot.d) || Number.isNaN(dayMs(lot.d)) || seen.has(lot.d) || lot.d < oldest || lot.d > newest) return bad('lot');
    seen.add(lot.d);
    if (typeof lot.nw !== 'boolean' || typeof lot.wk !== 'boolean') return bad('lot');
    if (lot.co !== undefined && (typeof lot.co !== 'string' || !DAY.test(lot.co) || Number.isNaN(dayMs(lot.co)) || weekOf(lot.co) !== lot.co || lot.co > lot.d)) return bad('cohorte');
    if (lot.nw && lot.co === undefined) return bad('cohorte');
    if (!int(lot.s, STATS_LIMITS.sessions) || !int(lot.g, STATS_LIMITS.games) || !int(lot.pl, STATS_LIMITS.players)) return bad('compteur');
    for (const [field, list] of [['sc', STATS_SCREENS], ['mn', STATS_MENUS]]) {
      if (!isObj(lot[field])) return bad(field);
      for (const [k, n] of Object.entries(lot[field])) if (!list.includes(k) || !int(n, STATS_LIMITS.counter)) return bad(field);
    }
    if (lot.op === undefined) continue;
    const op = lot.op;
    if (!isObj(op) || !only(op, ['tb', 'tech', 'hw', 'fn'])) return bad('options');
    if (op.tb !== undefined) {
      if (!isObj(op.tb) || Object.keys(op.tb).length > STATS_LIMITS.tables) return bad('tables');
      for (const [name, row] of Object.entries(op.tb)) {
        if (!tableNameOk(name) || !Array.isArray(row) || row.length !== 2 || !int(row[0], STATS_LIMITS.games) || !int(row[1], STATS_LIMITS.minutes)) return bad('tables');
      }
    }
    if (op.tech !== undefined) {
      const t = op.tech;
      if (!isObj(t) || !only(t, ['u', 'c']) || !int(t.u, STATS_LIMITS.updates) || !int(t.c, STATS_LIMITS.games)) return bad('technique');
    }
    if (op.hw !== undefined) {
      const hw = op.hw;
      if (!isObj(hw) || !only(hw, ['scr', 'mode', 'vr', 'gpu', 'win', 'lang'])) return bad('matériel');
      if (!int(hw.scr, 8) || (hw.mode !== 'borne' && hw.mode !== 'bureau') || typeof hw.vr !== 'boolean' || (hw.lang !== 'fr' && hw.lang !== 'en')) return bad('matériel');
      if (hw.gpu !== undefined && (typeof hw.gpu !== 'string' || hw.gpu.length > STATS_LIMITS.gpu || !GPU.test(hw.gpu))) return bad('matériel');
      if (hw.win !== undefined && (typeof hw.win !== 'string' || !WINDOWS.test(hw.win))) return bad('matériel');
    }
    if (op.fn !== undefined && (!Array.isArray(op.fn) || op.fn.length > STATS_FUNCTIONS.length || new Set(op.fn).size !== op.fn.length || op.fn.some((f) => !STATS_FUNCTIONS.includes(f)))) return bad('fonctions');
  }
  return { ok: true, batch: raw };
}

/** Pays de la requête (deux lettres ; « XX » et « T1 » ne disent rien). Jamais l'adresse. */
export function countryOf(request) {
  const c = request.cf?.country;
  return typeof c === 'string' && /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : null;
}

/** Range les lots : une ligne chacun, sans rien qui relie deux lignes à une même borne. */
export async function recordBatch(db, batch, country) {
  const insert = db.prepare(
    'INSERT INTO stats_lots (day, country, nw, co, wk, s, g, pl, sc, mn, ver, u, c, tb, hw, fn) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)',
  );
  const json = (v) => (v === undefined ? null : JSON.stringify(v));
  await db.batch(
    batch.lots.map((l) =>
      insert.bind(l.d, country, l.nw ? 1 : 0, l.co ?? null, l.wk ? 1 : 0, l.s, l.g, l.pl, JSON.stringify(l.sc), JSON.stringify(l.mn), l.v ?? null, l.op?.tech?.u ?? null, l.op?.tech?.c ?? null, json(l.op?.tb), json(l.op?.hw), json(l.op?.fn)),
    ),
  );
}

/** Efface ce qui a plus de 13 mois. */
export async function purgeStats(db, now) {
  await db.prepare('DELETE FROM stats_lots WHERE day < ?1').bind(dayOf(now - STATS_KEPT_DAYS * DAY_MS)).run();
}

// ─── Tableau de bord ────────────────────────────────────────────────────────────────────────────

const addTo = (map, key, n = 1) => {
  map[key] = (map[key] ?? 0) + n;
};
const top = (map, limit = 15) => Object.entries(map).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, limit);
const parse = (text, fallback) => {
  try {
    return text == null ? fallback : JSON.parse(text);
  } catch {
    return fallback;
  }
};
/** Semaines de rétention affichées par cohorte (S0 à S12). */
export const RETENTION_WEEKS = 13;

/**
 * Calcule le tableau de bord de la période [from, to] (AAAA-MM-JJ) d'après les lots (une ligne chacun).
 * lots : lignes de stats_lots de from à to ; cohorts : lots des cohortes dont la semaine est dans la période
 * (de la semaine de from jusqu'à aujourd'hui), pour la rétention.
 */
export function computeDashboard({ lots, cohorts, from, to, today }) {
  const series = {};
  const days = [];
  for (let d = from; d <= to; d = plusDays(d, 1)) {
    days.push(d);
    series[d] = { d, installations: 0, nouvelles: 0, joueurs: 0, connexions: 0, parties: 0, minutes: null, plantages: null, miseAJour: null };
  }
  const weeks = {};
  const countries = {};
  const screens = {};
  const menus = {};
  const tables = {};
  const fns = {};
  const versions = {};
  const dayVersions = {};
  const hardware = { ecrans: {}, mode: {}, vr: {}, gpu: {}, windows: {}, langue: {} };
  const coverage = { lots: 0, tables: 0, technique: 0, materiel: 0, fonctions: 0 };
  const total = { minutes: null, plantages: null, miseAJour: null };
  const add = (key, n) => (total[key] = (total[key] ?? 0) + n);
  for (const r of lots) {
    const row = series[r.day];
    if (!row) continue;
    coverage.lots += 1;
    row.installations += 1;
    if (r.nw) row.nouvelles += 1;
    row.joueurs += r.pl;
    row.connexions += r.s;
    row.parties += r.g;
    if (r.wk) addTo(weeks, weekOf(r.day));
    const country = (countries[r.country ?? '??'] ??= { pays: r.country ?? '??', installations: 0, parties: 0 });
    country.installations += 1;
    country.parties += r.g;
    for (const [k, n] of Object.entries(parse(r.sc, {}))) addTo(screens, k, n);
    for (const [k, n] of Object.entries(parse(r.mn, {}))) addTo(menus, k, n);
    if (r.tb != null) {
      coverage.tables += 1;
      let minutes = 0;
      for (const [name, [g, m]] of Object.entries(parse(r.tb, {}))) {
        const t = (tables[name] ??= { nom: name, parties: 0, minutes: 0 });
        t.parties += g;
        t.minutes += m;
        minutes += m;
      }
      row.minutes = (row.minutes ?? 0) + minutes;
      add('minutes', minutes);
    }
    if (r.ver != null) {
      addTo((dayVersions[r.day] ??= {}), r.ver);
      const v = (versions[r.ver] ??= { version: r.ver, installations: 0, parties: 0, plantages: null });
      v.installations += 1;
      v.parties += r.g;
    }
    if (r.u != null) {
      coverage.technique += 1;
      row.plantages = (row.plantages ?? 0) + r.c;
      row.miseAJour = (row.miseAJour ?? 0) + r.u;
      add('plantages', r.c);
      add('miseAJour', r.u);
      if (r.ver != null) versions[r.ver].plantages = (versions[r.ver].plantages ?? 0) + r.c;
    }
    if (r.hw != null) {
      coverage.materiel += 1;
      const hw = parse(r.hw, {});
      addTo(hardware.ecrans, String(hw.scr));
      addTo(hardware.mode, hw.mode);
      addTo(hardware.vr, hw.vr ? 'oui' : 'non');
      addTo(hardware.gpu, hw.gpu || 'inconnue');
      addTo(hardware.windows, hw.win || 'inconnue');
      addTo(hardware.langue, hw.lang);
    }
    if (r.fn != null) {
      coverage.fonctions += 1;
      for (const f of parse(r.fn, [])) addTo(fns, f);
    }
  }
  // Rétention : par semaine d'installation, les actifs de la semaine c + k rapportés aux installations neuves de c.
  const byCohort = {};
  for (const r of cohorts) {
    const c = (byCohort[r.co] ??= { nouvelles: 0, actifs: {} });
    if (r.nw) c.nouvelles += 1;
    if (r.wk) addTo(c.actifs, weekOf(r.day));
  }
  const retention = Object.keys(byCohort)
    .sort()
    .map((cohorte) => {
      const c = byCohort[cohorte];
      const semaines = [];
      for (let k = 0; k < RETENTION_WEEKS; k += 1) {
        const start = plusDays(cohorte, 7 * k);
        semaines.push(plusDays(start, 6) > today || !c.nouvelles ? null : Math.round((1000 * (c.actifs[start] ?? 0)) / c.nouvelles) / 1000);
      }
      return { cohorte, nouvelles: c.nouvelles, semaines };
    });
  const sum = (key) => Object.values(series).reduce((n, d) => n + d[key], 0);
  const games = sum('parties');
  const players = sum('joueurs');
  return {
    periode: { from, to },
    jours: days.map((d) => series[d]),
    semaines: Object.keys(weeks).sort().map((w) => ({ w, actifs: weeks[w] })),
    pays: Object.values(countries).sort((a, b) => b.installations - a.installations || b.parties - a.parties).slice(0, 40),
    retention,
    rubriques: top(screens).map(([nom, ouvertures]) => ({ nom, ouvertures })),
    menus: top(menus, 25).map(([nom, ouvertures]) => ({ nom, ouvertures })),
    tables: Object.values(tables).sort((a, b) => b.parties - a.parties || b.minutes - a.minutes).slice(0, 25),
    fonctions: top(fns, 30).map(([nom, installations]) => ({ nom, installations })),
    versions: Object.values(versions).sort((a, b) => b.installations - a.installations),
    versionsJours: days.map((d) => ({ d, n: dayVersions[d] ?? {} })),
    materiel: Object.fromEntries(Object.entries(hardware).map(([k, m]) => [k, top(m, 12).map(([valeur, installations]) => ({ valeur, installations }))])),
    couverture: coverage,
    totaux: {
      installationsParJour: days.length ? Math.round((10 * sum('installations')) / days.length) / 10 : 0,
      nouvelles: sum('nouvelles'),
      connexions: sum('connexions'),
      parties: games,
      joueurs: players,
      minutes: total.minutes,
      plantages: total.plantages,
      miseAJour: total.miseAJour,
      partiesParJoueurEtParJour: players ? Math.round((10 * games) / players) / 10 : 0,
    },
  };
}

export const DASHBOARD_MAX_DAYS = 400;
const LOT_COLUMNS = 'day, country, nw, co, wk, s, g, pl, sc, mn, ver, u, c, tb, hw, fn';

/** GET /api/admin/statistiques?from=…&to=… : le tableau de bord (par défaut les 30 derniers jours). */
export async function dashboard(db, url, now) {
  const today = dayOf(now);
  const to = url.searchParams.get('to') ?? today;
  const from = url.searchParams.get('from') ?? plusDays(to, -29);
  if (!DAY.test(from) || !DAY.test(to) || Number.isNaN(dayMs(from)) || Number.isNaN(dayMs(to)) || from > to || (dayMs(to) - dayMs(from)) / DAY_MS >= DASHBOARD_MAX_DAYS) return null;
  const lots = (await db.prepare(`SELECT ${LOT_COLUMNS} FROM stats_lots WHERE day >= ?1 AND day <= ?2`).bind(from, to).all()).results;
  const cohorts = (await db.prepare('SELECT day, co, nw, wk FROM stats_lots WHERE co IS NOT NULL AND co >= ?1 AND co <= ?2 AND wk = 1').bind(weekOf(from), to).all()).results;
  return computeDashboard({ lots, cohorts, from, to, today });
}
