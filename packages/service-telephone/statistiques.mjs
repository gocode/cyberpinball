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
/** Détail horaire du direct, relevés du réseau et pics par heure : 90 jours. */
export const STATS_DETAIL_DAYS = 90;
/** Historique par jour (tables, rubriques, menus, fonctions, pics) : 25 mois. */
export const STATS_HISTORY_DAYS = 760;
const DAY_MS = 86_400_000;

export const STATS_SCREENS = ['roue', 'jukebox', 'menu-systeme', 'fiche', 'scores', 'pages', 'gestion', 'ajout', 'roms', 'modes-pinballfx'];
export const STATS_FUNCTIONS = [
  'jukebox', 'amis', 'groupes', 'arene', 'vr', 'vision3d', 'puppack', 'telephone', 'dof', 'dmd-reel',
  'invite', 'controle-parental', 'sauvegardes', 'mises-a-jour-tables', 'medias', 'nouveautes', 'retours', 'recherche',
];
export const STATS_MENUS = [
  'tables', 'medias-roms', 'migration', 'borne', 'vpx', 'dmd', 'realite-virtuelle', 'demarrage', 'sante',
  'amis', 'arene', 'progression', 'mon-profil', 'switch-profile', 'profils-borne', 'modifier-profil', 'confidentialite', 'compte',
  'groupes-salons', 'reglages-communaute', 'aide', 'quitter', 'all-tables', 'collections', 'wheel',
  'add-table', 'table-updates', 'downloads', 'roms', 'missing-media', 'menu-media', 'jukebox', 'account',
  'player-name', 'profil-pin', 'profil-en-ligne', 'country', 'account-privacy', 'account-delete', 'my-level', 'online-players', 'instant',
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
/**
 * Première version qui contient chaque envoi : une version plus ancienne ne peut pas l'avoir envoyé ni l'avoir mesuré, c'est
 * une valeur forgée ou fausse, refusée. Les lots par jour existent depuis la 0.2.7-essai.35, le direct (battements) depuis la
 * 0.2.7-essai.39. À mettre à jour si un nouvel envoi est ajouté.
 */
export const STATS_FIRST_LOT_VERSION = '0.2.7-essai.35';
export const STATS_FIRST_LIVE_VERSION = '0.2.7-essai.39';
/** Une version à comparer : [majeure, mineure, correctif, essai] ; une finale passe après toutes ses préversions. */
const versionKey = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-[a-z]+\.(\d+))?$/.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? Infinity : Number(m[4])] : null;
};
/** Vrai si la version est plus ancienne que la première qui contient l'envoi. */
export function versionBefore(v, first) {
  const a = versionKey(v);
  const b = versionKey(first);
  if (!a || !b) return true;
  for (let i = 0; i < 4; i += 1) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}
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
    // lot.v : la version du JOUR MESURÉ (la dernière lancée ce jour-là), pas forcément celle qui envoie : un jour fini part le lendemain ou plus tard, après une mise à jour.
    if (lot.v !== undefined && (typeof lot.v !== 'string' || !VERSION.test(lot.v) || versionBefore(lot.v, STATS_FIRST_LOT_VERSION))) return bad('version');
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

/** Efface ce qui a plus de 13 mois (lots et compteurs par jour), les battements au-delà d'un jour, le détail horaire (direct, pics, relevés du réseau) au-delà de 90 jours et l'historique par jour au-delà de 25 mois. */
export async function purgeStats(db, now) {
  await db.prepare('DELETE FROM stats_lots WHERE day < ?1').bind(dayOf(now - STATS_KEPT_DAYS * DAY_MS)).run();
  await db.prepare('DELETE FROM stats_presence WHERE m < ?1').bind(Math.floor((now - DAY_MS) / 60_000)).run();
  await db.prepare('DELETE FROM stats_jour WHERE d < ?1').bind(dayOf(now - STATS_KEPT_DAYS * DAY_MS)).run();
  const detailHour = Math.floor((now - STATS_DETAIL_DAYS * DAY_MS) / 3_600_000);
  for (const table of ['stats_direct_tables', 'stats_direct_noms', 'stats_pic_heure']) await db.prepare(`DELETE FROM ${table} WHERE h < ?1`).bind(detailHour).run();
  await db.prepare('DELETE FROM reseau_releves WHERE m < ?1').bind(Math.floor((now - STATS_DETAIL_DAYS * DAY_MS) / 60_000)).run();
  const oldest = dayOf(now - STATS_HISTORY_DAYS * DAY_MS);
  for (const table of ['stats_tables_jour', 'stats_noms_jour', 'stats_pic_jour']) await db.prepare(`DELETE FROM ${table} WHERE d < ?1`).bind(oldest).run();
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
 * jours : lignes de stats_jour (le direct, par jour UTC, pays et version) : la SEULE source des connexions, installations
 * actives, nouvelles, parties, joueurs, pays et versions par jour. lots : lignes de stats_lots de from à to, qui ne servent
 * qu'au détail (minutes, plantages, rubriques, tables, matériel, fonctions, rétention). cohorts : lots des cohortes dont la semaine est dans la période
 * (de la semaine de from jusqu'à aujourd'hui), pour la rétention.
 * agg : le détail du direct agrégé par jour fini (stats_tables_jour, stats_noms_jour). Pour un jour qui a ses lignes agrégées,
 * les tables (resp. rubriques, menus, fonctions) des lots de ce jour sont ignorées : le même détail n'est jamais compté deux fois ;
 * sans lignes agrégées (jour d'avant l'agrégation), les lots servent.
 */
export function computeDashboard({ lots, cohorts, jours = [], live = { tables: [], noms: [] }, agg = { tablesJours: [], tables: [], nomsJours: [], noms: [] }, from, to, today }) {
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
  const dayGames = {};
  const hardware = { ecrans: {}, mode: {}, vr: {}, gpu: {}, windows: {}, langue: {} };
  const coverage = { lots: 0, tables: 0, technique: 0, materiel: 0, fonctions: 0 };
  const total = { minutes: null, plantages: null, miseAJour: null };
  for (const r of jours) {
    const row = series[r.d];
    if (!row) continue;
    row.installations += r.j;
    row.nouvelles += r.n;
    row.connexions += r.s;
    row.parties += r.g;
    row.joueurs += r.pl;
    const country = (countries[r.country] ??= { pays: r.country, installations: 0, parties: 0 });
    country.installations += r.j;
    country.parties += r.g;
    if (r.ver) {
      addTo((dayVersions[r.d] ??= {}), r.ver, r.j);
      addTo((dayGames[r.d] ??= {}), r.ver, r.g);
      const v = (versions[r.ver] ??= { version: r.ver, installations: 0, parties: 0, plantages: null });
      v.installations += r.j;
      v.parties += r.g;
    }
  }
  const add = (key, n) => (total[key] = (total[key] ?? 0) + n);
  const aggTableDays = new Set(agg.tablesJours.map((r) => r.d));
  const aggNameDays = new Set(agg.nomsJours.map((r) => r.d));
  // Le jour UTC en cours vient du direct (live), les jours finis des lots : un détail n'est jamais compté deux fois.
  for (const r of lots) {
    const row = series[r.day];
    if (!row || r.day === today) continue;
    coverage.lots += 1;
    if (r.wk) addTo(weeks, weekOf(r.day));
    if (!aggNameDays.has(r.day)) {
      for (const [k, n] of Object.entries(parse(r.sc, {}))) addTo(screens, k, n);
      for (const [k, n] of Object.entries(parse(r.mn, {}))) addTo(menus, k, n);
    }
    if (r.tb != null) {
      coverage.tables += 1;
      if (!aggTableDays.has(r.day)) {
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
    }
    if (r.u != null) {
      coverage.technique += 1;
      row.plantages = (row.plantages ?? 0) + r.c;
      row.miseAJour = (row.miseAJour ?? 0) + r.u;
      add('plantages', r.c);
      add('miseAJour', r.u);
      if (r.ver != null && versions[r.ver]) versions[r.ver].plantages = (versions[r.ver].plantages ?? 0) + r.c;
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
      if (!aggNameDays.has(r.day)) for (const f of parse(r.fn, [])) addTo(fns, f);
    }
  }
  // Les jours finis agrégés : le détail du direct rangé par jour.
  for (const t of agg.tables) {
    const row = (tables[t.nom] ??= { nom: t.nom, parties: 0, minutes: 0 });
    row.parties += t.g;
    row.minutes += t.m;
  }
  for (const r of agg.tablesJours) {
    if (!series[r.d]) continue;
    series[r.d].minutes = (series[r.d].minutes ?? 0) + r.m;
    add('minutes', r.m);
  }
  for (const r of agg.noms) addTo(r.kind === 'sc' ? screens : r.kind === 'mn' ? menus : fns, r.nom, r.n);
  if (series[today]) {
    let minutes = 0;
    for (const t of live.tables) {
      const row = (tables[t.nom] ??= { nom: t.nom, parties: 0, minutes: 0 });
      row.parties += t.g;
      row.minutes += t.m;
      minutes += t.m;
    }
    if (live.tables.length) {
      series[today].minutes = (series[today].minutes ?? 0) + minutes;
      add('minutes', minutes);
    }
    for (const r of live.noms) addTo(r.kind === 'sc' ? screens : r.kind === 'mn' ? menus : fns, r.nom, r.n);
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
    coherence: coherence({ days: days.map((d) => series[d]), countries: Object.values(countries), versions: dayVersions, games: dayGames }),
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
  // Les jours finis pas encore agrégés (le cron passe chaque heure) le sont avant la lecture ; un échec ne bloque pas le tableau.
  try {
    await aggregateStats(db, now);
  } catch {
    /* le tableau se lit quand même : les lots servent */
  }
  const lots = (await db.prepare(`SELECT ${LOT_COLUMNS} FROM stats_lots WHERE day >= ?1 AND day <= ?2`).bind(from, to).all()).results;
  const jours = (await db.prepare('SELECT d, country, ver, j, n, s, g, pl FROM stats_jour WHERE d >= ?1 AND d <= ?2').bind(from, to).all()).results;
  const cohorts = (await db.prepare('SELECT day, co, nw, wk FROM stats_lots WHERE co IS NOT NULL AND co >= ?1 AND co <= ?2 AND wk = 1').bind(weekOf(from), to).all()).results;
  const dayHour = Math.floor(dayMs(today) / 3_600_000);
  const live = to >= today
    ? {
        tables: (await db.prepare('SELECT nom, SUM(g) AS g, SUM(m) AS m FROM stats_direct_tables WHERE h >= ?1 GROUP BY nom').bind(dayHour).all()).results,
        noms: (await db.prepare('SELECT kind, nom, SUM(n) AS n FROM stats_direct_noms WHERE h >= ?1 GROUP BY kind, nom').bind(dayHour).all()).results,
      }
    : { tables: [], noms: [] };
  const last = to < today ? to : plusDays(today, -1);
  const agg = last >= from
    ? {
        tablesJours: (await db.prepare('SELECT d, SUM(m) AS m FROM stats_tables_jour WHERE d >= ?1 AND d <= ?2 GROUP BY d').bind(from, last).all()).results,
        tables: (await db.prepare('SELECT nom, SUM(g) AS g, SUM(m) AS m FROM stats_tables_jour WHERE d >= ?1 AND d <= ?2 GROUP BY nom ORDER BY SUM(g) DESC, SUM(m) DESC, nom LIMIT 200').bind(from, last).all()).results,
        nomsJours: (await db.prepare('SELECT d FROM stats_noms_jour WHERE d >= ?1 AND d <= ?2 GROUP BY d').bind(from, last).all()).results,
        noms: (await db.prepare('SELECT kind, nom, SUM(n) AS n FROM stats_noms_jour WHERE d >= ?1 AND d <= ?2 GROUP BY kind, nom').bind(from, last).all()).results,
      }
    : undefined;
  const board = computeDashboard({ lots, cohorts, jours, live, agg, from, to, today });
  return { ...board, ...(await networkSection(db, { from, to, today, now })) };
}

// ─── Le direct : connectés maintenant, et ce qui s'est passé depuis minuit ─────────────────────────
//
// Sans identifiant. Un battement (une borne tourne) n'est jamais rangé : il ajoute 1 au compte de sa minute, par
// pays et par version (une ligne par minute, pays et version, pas une par battement). Les différences que porte
// l'envoi (parties, tables…) s'additionnent par heure et par pays. Chaque borne bat toutes les 3 minutes : en
// ligne = battements des 3 dernières minutes. Tout cela est purgé en quelques jours (purgeStats).

export const STATS_LIVE_BODY_MAX = 4096;
/** Cadence des battements des bornes (3 min : USAGE_LIVE_EVERY_MS) = fenêtre du « en ligne » : une borne y compte une fois. */
export const STATS_LIVE_WINDOW_MIN = 3;
/** Quota gratuit de D1 : écritures de lignes par jour (remis à zéro à minuit UTC). */
export const STATS_D1_WRITES_PER_DAY = 100_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** Vérifie un envoi du direct ; rend { ok: true, live } ou { ok: false, why }. */
export function checkLive(raw) {
  const bad = (why) => ({ ok: false, why });
  if (!isObj(raw) || !only(raw, ['v', 'ev']) || raw.v !== STATS_FORMAT || !isObj(raw.ev)) return bad('forme');
  const ev = raw.ev;
  if (!only(ev, ['v', 'j', 'n', 's', 'g', 'pl', 'tb', 'sc', 'mn', 'fn'])) return bad('forme');
  if (ev.v !== undefined && (typeof ev.v !== 'string' || !VERSION.test(ev.v) || versionBefore(ev.v, STATS_FIRST_LIVE_VERSION))) return bad('version');
  if ((ev.j !== undefined && ev.j !== 1) || (ev.n !== undefined && ev.n !== 1)) return bad('drapeau');
  if (ev.n && !ev.j) return bad('drapeau'); // une installation neuve est d'abord une installation active : jamais plus de nouvelles que d'actives
  if ((ev.s !== undefined && !int(ev.s, STATS_LIMITS.sessions)) || (ev.g !== undefined && !int(ev.g, STATS_LIMITS.games)) || (ev.pl !== undefined && !int(ev.pl, STATS_LIMITS.players))) return bad('compteur');
  if (ev.tb !== undefined) {
    if (!isObj(ev.tb) || Object.keys(ev.tb).length > STATS_LIMITS.tables) return bad('tables');
    for (const [name, row] of Object.entries(ev.tb)) {
      if (!tableNameOk(name) || !Array.isArray(row) || row.length !== 2 || !int(row[0], STATS_LIMITS.games) || !int(row[1], STATS_LIMITS.minutes)) return bad('tables');
    }
  }
  for (const [field, list] of [['sc', STATS_SCREENS], ['mn', STATS_MENUS]]) {
    if (ev[field] === undefined) continue;
    if (!isObj(ev[field])) return bad(field);
    for (const [k, n] of Object.entries(ev[field])) if (!list.includes(k) || !int(n, STATS_LIMITS.counter)) return bad(field);
  }
  if (ev.fn !== undefined && (!Array.isArray(ev.fn) || ev.fn.length > STATS_FUNCTIONS.length || new Set(ev.fn).size !== ev.fn.length || ev.fn.some((f) => !STATS_FUNCTIONS.includes(f)))) return bad('fonctions');
  return { ok: true, live: raw };
}

/** Range un envoi du direct : un battement dans sa minute, les différences dans leur jour UTC (par pays et version) et leurs tables dans leur heure. */
export async function recordLive(db, live, country, now) {
  const ev = live.ev;
  const c = country ?? 'XX';
  const h = Math.floor(now / HOUR_MS);
  const day = dayOf(now);
  const statements = [
    db.prepare('INSERT INTO stats_presence (m, country, ver, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (m, country, ver) DO UPDATE SET n = n + 1').bind(Math.floor(now / MINUTE_MS), c, ev.v ?? ''),
  ];
  if (ev.j || ev.n || ev.s || ev.g || ev.pl) {
    statements.push(
      db
        .prepare('INSERT INTO stats_jour (d, country, ver, j, n, s, g, pl) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (d, country, ver) DO UPDATE SET j = j + ?4, n = n + ?5, s = s + ?6, g = g + ?7, pl = pl + ?8')
        .bind(day, c, ev.v ?? '', ev.j ? 1 : 0, ev.n ? 1 : 0, ev.s ?? 0, ev.g ?? 0, ev.pl ?? 0),
    );
  }
  for (const [name, [g, m]] of Object.entries(ev.tb ?? {})) {
    statements.push(db.prepare('INSERT INTO stats_direct_tables (h, nom, g, m) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (h, nom) DO UPDATE SET g = g + ?3, m = m + ?4').bind(h, name, g, m));
  }
  for (const [kind, map] of [['sc', ev.sc], ['mn', ev.mn]]) {
    for (const [nom, n] of Object.entries(map ?? {})) statements.push(db.prepare('INSERT INTO stats_direct_noms (h, kind, nom, n) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (h, kind, nom) DO UPDATE SET n = n + ?4').bind(h, kind, nom, n));
  }
  for (const nom of ev.fn ?? []) statements.push(db.prepare("INSERT INTO stats_direct_noms (h, kind, nom, n) VALUES (?1, 'fn', ?2, 1) ON CONFLICT (h, kind, nom) DO UPDATE SET n = n + 1").bind(h, nom));
  await db.batch(statements);
}

/** GET /api/admin/statistiques/maintenant : en ligne, et ce qui s'est passé aujourd'hui (jour UTC, comme les courbes). */
export async function liveBoard(db, url, now) {
  const today = dayOf(now);
  const h = Math.floor(dayMs(today) / HOUR_MS);
  const minute = Math.floor(now / MINUTE_MS);
  const presence = (await db.prepare('SELECT country, ver, n FROM stats_presence WHERE m > ?1 AND m <= ?2').bind(minute - STATS_LIVE_WINDOW_MIN, minute).all()).results;
  const direct = (await db.prepare('SELECT country, ver, j, n, s, g, pl FROM stats_jour WHERE d = ?1').bind(today).all()).results;
  const tables = (await db.prepare('SELECT nom, SUM(g) AS g, SUM(m) AS m FROM stats_direct_tables WHERE h >= ?1 GROUP BY nom ORDER BY SUM(g) DESC, SUM(m) DESC, nom LIMIT 10').bind(h).all()).results;
  // Écritures D1 du jour (UTC) : un battement en écrit au plus deux (ligne et index) : estimation par le haut.
  const beatsToday = (await db.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM stats_presence WHERE m >= ?1').bind(Math.floor(now / DAY_MS) * 1440).first('n')) ?? 0;
  const releveRows = (await db.prepare('SELECT COUNT(*) AS n FROM reseau_releves WHERE m >= ?1').bind(Math.floor(dayMs(today) / MINUTE_MS)).first('n')) ?? 0;
  // Les relevés du réseau : une ligne chacun, après l'effacement du créneau (2 écritures). L'agrégation du cron (une poignée de lignes par jour) n'est pas comptée.
  const writes = beatsToday * 2 + releveRows * 2;
  const online = {};
  const versions = {};
  let connected = 0;
  for (const r of presence) {
    connected += r.n;
    addTo(online, r.country, r.n);
    if (r.ver) addTo(versions, r.ver, r.n);
  }
  const day = { lancements: 0, installations: 0, nouvelles: 0, parties: 0, joueurs: 0 };
  const byCountry = {};
  const activeVer = {};
  const gamesVer = {};
  for (const r of direct) {
    if (r.ver) {
      addTo(activeVer, r.ver, r.j);
      addTo(gamesVer, r.ver, r.g);
    }
    day.lancements += r.s;
    day.installations += r.j;
    day.nouvelles += r.n;
    day.parties += r.g;
    day.joueurs += r.pl;
    if (r.j) addTo(byCountry, r.country, r.j);
  }
  // Pic de connectés de la journée : la plus forte somme de battements sur une fenêtre glissante (celle de « connectés maintenant »).
  const dayStartMinute = Math.floor(dayMs(today) / MINUTE_MS);
  const perMinute = (await db.prepare('SELECT m, SUM(n) AS n FROM stats_presence WHERE m >= ?1 GROUP BY m ORDER BY m').bind(dayStartMinute).all()).results;
  const peak = slidingPeak(perMinute);
  const net = await networkNow(db, now, dayStartMinute);
  const anomalies = [];
  if (peak > day.installations) anomalies.push(`Pic de ${peak} connectés dans la journée, pour ${day.installations} installation${day.installations > 1 ? 's' : ''} active${day.installations > 1 ? 's' : ''} comptée${day.installations > 1 ? 's' : ''} : une borne bat sans avoir été comptée (version sans le premier envoi du jour, ou envoi perdu).`);
  for (const [ver, g] of Object.entries(gamesVer)) if (g > 0 && !(activeVer[ver] > 0)) anomalies.push(`${g} partie${g > 1 ? 's' : ''} en ${ver} mais aucune installation active comptée pour cette version.`);
  return {
    maintenant: now,
    pic: peak,
    pics: { bornes: peak, reseau: net.picReseau, partie: net.picPartie },
    reseau: net.reseau,
    courbeJour: { bornes: hourlyPeaks(perMinute, Math.floor(dayMs(today) / HOUR_MS), Math.floor(now / HOUR_MS) + 1), reseau: net.points },
    incoherences: anomalies,
    fenetre: STATS_LIVE_WINDOW_MIN,
    jourUtc: today,
    quota: { ecritures: writes, limite: STATS_D1_WRITES_PER_DAY, part: writes / STATS_D1_WRITES_PER_DAY },
    connectes: connected,
    pays: top(online, 30).map(([pays, n]) => ({ pays, n })),
    versions: top(versions, 10).map(([version, n]) => ({ version, n })),
    jour: {
      ...day,
      revenantes: Math.max(0, day.installations - day.nouvelles),
      pays: top(byCountry, 30).map(([pays, n]) => ({ pays, n })),
      tables: tables.map((t) => ({ nom: t.nom, parties: t.g, minutes: t.m })),
    },
  };
}

/**
 * Cohérence entre les cartes du tableau de bord : une liste de phrases, vide quand tout concorde. Les chiffres ont
 * une seule source (stats_jour), donc une violation veut dire une donnée fausse ou un défaut du Worker, à regarder.
 * days : une ligne par jour ; countries : le total par pays ; versions : jour -> version -> installations actives.
 */
export function coherence({ days, countries, versions, games: gamesByVersion = {} }) {
  const out = [];
  for (const d of days) {
    const jl = jourLong(d.d);
    if (d.nouvelles > d.installations) out.push(`${jl} : ${d.nouvelles} nouvelles installations pour ${d.installations} actives.`);
    if (d.parties > 0 && d.joueurs === 0) out.push(`${jl} : ${d.parties} parties mais aucun joueur.`);
    if (d.joueurs > 0 && d.parties === 0) out.push(`${jl} : ${d.joueurs} joueurs mais aucune partie.`);
    if (d.parties > 0 && d.installations === 0) out.push(`${jl} : ${d.parties} parties mais aucune installation active.`);
    if (d.connexions > 0 && d.installations === 0) out.push(`${jl} : ${d.connexions} lancements mais aucune installation active.`);
    for (const [ver, g] of Object.entries(gamesByVersion[d.d] ?? {})) if (g > 0 && !(versions[d.d]?.[ver] > 0)) out.push(`${jl} : ${g} parties en ${ver} mais aucune installation active comptée pour cette version.`);
    const parVersion = Object.values(versions[d.d] ?? {}).reduce((a, b) => a + b, 0);
    if (parVersion !== d.installations) out.push(`${jl} : ${parVersion} installations actives par version, ${d.installations} au total.`);
  }
  const installations = days.reduce((n, d) => n + d.installations, 0);
  const games = days.reduce((n, d) => n + d.parties, 0);
  const parPays = countries.reduce((n, c) => n + c.installations, 0);
  const partiesPays = countries.reduce((n, c) => n + c.parties, 0);
  if (parPays !== installations) out.push(`Pays : ${parPays} installations actives en tout, ${installations} au total.`);
  if (partiesPays !== games) out.push(`Pays : ${partiesPays} parties en tout, ${games} au total.`);
  return out;
}

// ─── Le réseau des bornes vu par la console, et l'historique par jour ──────────────────────────────
//
// La console d'administration, ouverte, écoute les balises de présence signées que les bornes s'envoient (Hyperswarm) et
// envoie TOUTES LES 5 MINUTES un relevé de COMPTES : par pays, combien de joueurs en ligne et combien en partie. Ni pseudo
// ni clé ne quittent la console, et le service refuse tout champ hors liste (checkReleve). Un créneau de 5 minutes sans ligne
// est un trou (console fermée), jamais un zéro ; « personne en ligne » s'écrit par une ligne au pays vide.

export const RESEAU_BODY_MAX = 4096;
export const RESEAU_STEP_MIN = 5;
/** La console est dite ouverte si son dernier relevé a moins de 12 minutes (un relevé toutes les 5, avec de la marge). */
export const RESEAU_OPEN_MIN = 12;
const RESEAU_MAX_COUNT = 100_000;
const COUNTRY = /^[A-Z]{2}$/;

/** Vérifie un relevé ; rend { ok: true, releve } ou { ok: false, why }. Forme exacte : {"v":1,"pays":[{"c":"FR","o":3,"p":1}]}. */
export function checkReleve(raw) {
  const bad = (why) => ({ ok: false, why });
  if (!isObj(raw) || !only(raw, ['v', 'pays']) || raw.v !== 1 || !Array.isArray(raw.pays) || raw.pays.length > 80) return bad('forme');
  const seenCountries = new Set();
  for (const p of raw.pays) {
    if (!isObj(p) || !only(p, ['c', 'o', 'p']) || typeof p.c !== 'string' || !COUNTRY.test(p.c) || seenCountries.has(p.c)) return bad('pays');
    seenCountries.add(p.c);
    if (!int(p.o, RESEAU_MAX_COUNT) || !int(p.p, RESEAU_MAX_COUNT) || p.p > p.o) return bad('compteur');
  }
  return { ok: true, releve: raw };
}

/** Les ordres d'un relevé : le créneau de 5 minutes est remplacé (un renvoi ne double rien) ; sans personne en ligne, une ligne au pays vide. */
export function releveStatements(db, releve, now) {
  const m = Math.floor(now / (RESEAU_STEP_MIN * MINUTE_MS)) * RESEAU_STEP_MIN;
  const rows = releve.pays.filter((p) => p.o > 0);
  const insert = db.prepare('INSERT INTO reseau_releves (m, country, online, playing) VALUES (?1, ?2, ?3, ?4)');
  return [
    db.prepare('DELETE FROM reseau_releves WHERE m = ?1').bind(m),
    ...(rows.length ? rows.map((p) => insert.bind(m, p.c, p.o, p.p)) : [insert.bind(m, '', 0, 0)]),
  ];
}

/**
 * Somme glissante des battements sur la fenêtre « en ligne » (3 minutes), à chaque minute qui a des battements : le maximum d'une
 * fenêtre est toujours atteint à une minute qui en a. perMinute : [{ m, n }] trié par minute. visit(m, somme) à chaque pas.
 */
function slide(perMinute, visit, win = STATS_LIVE_WINDOW_MIN) {
  let sum = 0;
  let lo = 0;
  for (let i = 0; i < perMinute.length; i += 1) {
    sum += perMinute[i].n;
    while (perMinute[lo].m <= perMinute[i].m - win) {
      sum -= perMinute[lo].n;
      lo += 1;
    }
    visit(perMinute[i].m, sum);
  }
}

/** Pic de connectés : la plus forte somme glissante. */
export function slidingPeak(perMinute) {
  let peak = 0;
  slide(perMinute, (_m, sum) => {
    peak = Math.max(peak, sum);
  });
  return peak;
}

/** Pic de chaque heure [h0, h1) (heures epoch), zéro quand aucune borne n'a battu. perMinute doit commencer deux minutes avant h0 pour la première fenêtre. */
export function hourlyPeaks(perMinute, h0, h1) {
  const peaks = new Map();
  slide(perMinute, (m, sum) => {
    const h = Math.floor(m / 60);
    if (sum > (peaks.get(h) ?? 0)) peaks.set(h, sum);
  });
  const out = [];
  for (let h = h0; h < h1; h += 1) out.push({ h, pic: peaks.get(h) ?? 0 });
  return out;
}

/** Écrit le pic de chaque heure complète depuis la dernière écrite (au plus 24 heures en arrière : les battements ne vivent qu'un jour). Rend le nombre d'heures écrites. */
export async function aggregateHours(db, now) {
  const current = Math.floor(now / HOUR_MS);
  const first = await db.prepare('SELECT MIN(m) AS m FROM stats_presence').first('m');
  if (first == null) return 0;
  const last = await db.prepare('SELECT MAX(h) AS h FROM stats_pic_heure').first('h');
  const from = Math.max(last == null ? 0 : last + 1, current - 24, Math.floor(first / 60));
  if (from >= current) return 0;
  const perMinute = (
    await db
      .prepare('SELECT m, SUM(n) AS n FROM stats_presence WHERE m >= ?1 AND m < ?2 GROUP BY m ORDER BY m')
      .bind(from * 60 - (STATS_LIVE_WINDOW_MIN - 1), current * 60)
      .all()
  ).results;
  const peaks = hourlyPeaks(perMinute, from, current);
  await db.batch(peaks.map((p) => db.prepare('INSERT OR REPLACE INTO stats_pic_heure (h, pic) VALUES (?1, ?2)').bind(p.h, p.pic)));
  return peaks.length;
}

/**
 * Agrège PAR JOUR (UTC) chaque jour fini qui ne l'est pas encore (au plus maxDays par passage, du plus ancien) : tables, rubriques,
 * menus et fonctions du direct, et les pics de connectés (bornes, réseau, en partie ; NULL = pas de mesure, jamais zéro). Sans
 * identifiant. Doit passer AVANT purgeStats, qui efface le détail horaire au bout de 90 jours. Rend le nombre de jours agrégés.
 */
export async function aggregateDays(db, now, maxDays = 40) {
  const today = dayOf(now);
  const firsts = [
    await db.prepare('SELECT MIN(h) AS v FROM stats_direct_tables').first('v'),
    await db.prepare('SELECT MIN(h) AS v FROM stats_direct_noms').first('v'),
    await db.prepare('SELECT MIN(h) AS v FROM stats_pic_heure').first('v'),
  ].filter((v) => v != null);
  const firstRelease = await db.prepare('SELECT MIN(m) AS v FROM reseau_releves').first('v');
  if (firstRelease != null) firsts.push(Math.floor(firstRelease / 60));
  if (!firsts.length) return 0;
  const floor = plusDays(today, -(STATS_DETAIL_DAYS + 5));
  const earliest = dayOf(Math.min(...firsts) * HOUR_MS);
  const start = earliest < floor ? floor : earliest;
  const done = new Set((await db.prepare('SELECT d FROM stats_pic_jour WHERE d >= ?1 AND d < ?2').bind(start, today).all()).results.map((r) => r.d));
  const todo = [];
  for (let d = start; d < today && todo.length < maxDays; d = plusDays(d, 1)) if (!done.has(d)) todo.push(d);
  for (const d of todo) {
    const h0 = Math.floor(dayMs(d) / HOUR_MS);
    const m0 = h0 * 60;
    await db.batch([
      db.prepare('INSERT OR REPLACE INTO stats_tables_jour (d, nom, g, m) SELECT ?1, nom, SUM(g), SUM(m) FROM stats_direct_tables WHERE h >= ?2 AND h < ?3 GROUP BY nom').bind(d, h0, h0 + 24),
      db.prepare('INSERT OR REPLACE INTO stats_noms_jour (d, kind, nom, n) SELECT ?1, kind, nom, SUM(n) FROM stats_direct_noms WHERE h >= ?2 AND h < ?3 GROUP BY kind, nom').bind(d, h0, h0 + 24),
      db
        .prepare(
          'INSERT OR REPLACE INTO stats_pic_jour (d, bornes, reseau, partie) VALUES (?1, (SELECT MAX(pic) FROM stats_pic_heure WHERE h >= ?2 AND h < ?3), (SELECT MAX(o) FROM (SELECT SUM(online) AS o FROM reseau_releves WHERE m >= ?4 AND m < ?5 GROUP BY m)), (SELECT MAX(p) FROM (SELECT SUM(playing) AS p FROM reseau_releves WHERE m >= ?4 AND m < ?5 GROUP BY m)))',
        )
        .bind(d, h0, h0 + 24, m0, m0 + 1440),
    ]);
  }
  return todo.length;
}

/** Les heures puis les jours : le cron les appelle chaque heure avant purgeStats, le tableau de bord avant de lire. */
export async function aggregateStats(db, now) {
  const hours = await aggregateHours(db, now);
  const days = await aggregateDays(db, now);
  return { hours, days };
}

const round1 = (x) => Math.round(10 * x) / 10;

/** Le réseau maintenant : dernier relevé (console ouverte ?), pays, et les relevés du jour pour la courbe et les pics. */
async function networkNow(db, now, dayStartMinute) {
  const minute = Math.floor(now / MINUTE_MS);
  const points = (await db.prepare('SELECT m, SUM(online) AS o, SUM(playing) AS p FROM reseau_releves WHERE m >= ?1 GROUP BY m ORDER BY m').bind(dayStartMinute).all()).results;
  const last = await db.prepare('SELECT MAX(m) AS m FROM reseau_releves').first('m');
  const open = last != null && minute - last < RESEAU_OPEN_MIN;
  let countries = [];
  if (open) countries = (await db.prepare("SELECT country, online, playing FROM reseau_releves WHERE m = ?1 AND country != '' ORDER BY online DESC, country").bind(last).all()).results;
  return {
    points,
    picReseau: points.length ? Math.max(...points.map((p) => p.o)) : null,
    picPartie: points.length ? Math.max(...points.map((p) => p.p)) : null,
    reseau: {
      ouvert: open,
      releve: last == null ? null : last * MINUTE_MS,
      enLigne: open ? countries.reduce((n, c) => n + c.online, 0) : null,
      enPartie: open ? countries.reduce((n, c) => n + c.playing, 0) : null,
      pays: countries.map((c) => ({ pays: c.country, enLigne: c.online, enPartie: c.playing })),
    },
  };
}

/**
 * Ce que le tableau de bord ajoute pour la période [from, to] : evolution.pics (un pic de connectés par jour : bornes qui
 * envoient des statistiques, réseau vu par la console, en partie ; null = pas de mesure), courbe (période de 7 jours ou moins :
 * pic par heure des bornes, relevés du réseau) et reseau (résumé des relevés, 90 jours gardés). Les trous restent des null / des absences.
 */
async function networkSection(db, { from, to, today, now }) {
  const rows = (await db.prepare('SELECT d, bornes, reseau, partie FROM stats_pic_jour WHERE d >= ?1 AND d <= ?2').bind(from, to).all()).results;
  const byDay = new Map(rows.map((r) => [r.d, r]));
  const todayStart = Math.floor(dayMs(today) / MINUTE_MS);
  let todayPerMinute = [];
  if (to >= today) {
    todayPerMinute = (await db.prepare('SELECT m, SUM(n) AS n FROM stats_presence WHERE m >= ?1 GROUP BY m ORDER BY m').bind(todayStart).all()).results;
    const net = await db.prepare('SELECT COUNT(*) AS nb, MAX(o) AS o, MAX(p) AS p FROM (SELECT SUM(online) AS o, SUM(playing) AS p FROM reseau_releves WHERE m >= ?1 GROUP BY m)').bind(todayStart).first();
    byDay.set(today, { d: today, bornes: slidingPeak(todayPerMinute), reseau: net?.nb ? net.o : null, partie: net?.nb ? net.p : null });
  }
  const pics = [];
  for (let d = from; d <= to; d = plusDays(d, 1)) {
    const r = byDay.get(d);
    pics.push({ d, bornes: r?.bornes ?? null, reseau: r?.reseau ?? null, partie: r?.partie ?? null });
  }
  const days = (dayMs(to) - dayMs(from)) / DAY_MS + 1;
  let courbe = null;
  const lo = Math.floor(dayMs(from) / MINUTE_MS);
  const hi = Math.floor(dayMs(plusDays(to, 1)) / MINUTE_MS);
  if (days <= 7) {
    const hFrom = Math.floor(dayMs(from) / HOUR_MS);
    const hTo = Math.floor(dayMs(plusDays(to, 1)) / HOUR_MS);
    const todayHour = Math.floor(dayMs(today) / HOUR_MS);
    const stored = (await db.prepare('SELECT h, pic FROM stats_pic_heure WHERE h >= ?1 AND h < ?2 ORDER BY h').bind(hFrom, Math.min(hTo, todayHour)).all()).results;
    const live = to >= today ? hourlyPeaks(todayPerMinute, todayHour, Math.floor(now / HOUR_MS) + 1) : [];
    const raw = (await db.prepare('SELECT m, SUM(online) AS o, SUM(playing) AS p FROM reseau_releves WHERE m >= ?1 AND m < ?2 GROUP BY m ORDER BY m').bind(lo, hi).all()).results;
    let network = raw;
    let step = RESEAU_STEP_MIN;
    if (days > 2) {
      // Au-delà de deux jours, le plus fort relevé de chaque heure : 168 points au plus.
      const byHour = new Map();
      for (const r of raw) {
        const h = Math.floor(r.m / 60);
        const cur = byHour.get(h) ?? { m: h * 60, o: 0, p: 0 };
        byHour.set(h, { m: cur.m, o: Math.max(cur.o, r.o), p: Math.max(cur.p, r.p) });
      }
      network = [...byHour.values()];
      step = 60;
    }
    courbe = { bornes: [...stored, ...live], reseau: { pas: step, points: network } };
  }
  const tot = await db.prepare('SELECT COUNT(*) AS nb, MAX(o) AS o, MAX(p) AS p, AVG(o) AS ao, AVG(p) AS ap FROM (SELECT SUM(online) AS o, SUM(playing) AS p FROM reseau_releves WHERE m >= ?1 AND m < ?2 GROUP BY m)').bind(lo, hi).first();
  const nb = tot?.nb ?? 0;
  const perCountry = nb
    ? (await db.prepare("SELECT country, SUM(online) AS so, MAX(online) AS mo, SUM(playing) AS sp FROM reseau_releves WHERE m >= ?1 AND m < ?2 AND country != '' GROUP BY country ORDER BY SUM(online) DESC, country LIMIT 30").bind(lo, hi).all()).results
    : [];
  const covered = nb ? ((await db.prepare('SELECT COUNT(DISTINCT m / 1440) AS j FROM reseau_releves WHERE m >= ?1 AND m < ?2').bind(lo, hi).first('j')) ?? 0) : 0;
  const maxOf = (key) => pics.reduce((n, p) => (p[key] != null && p[key] > n ? p[key] : n), 0);
  return {
    evolution: { pics },
    courbe,
    reseau: {
      releves: nb,
      jours: covered,
      gardeJours: STATS_DETAIL_DAYS,
      pic: pics.some((p) => p.reseau != null) ? maxOf('reseau') : null,
      picPartie: pics.some((p) => p.partie != null) ? maxOf('partie') : null,
      moyenne: nb ? round1(tot.ao) : null,
      moyennePartie: nb ? round1(tot.ap) : null,
      pays: perCountry.map((c) => ({ pays: c.country, moyenne: round1(c.so / nb), pic: c.mo, partie: round1(c.sp / nb) })),
    },
  };
}

const jourLong = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
