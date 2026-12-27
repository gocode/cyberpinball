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
  'tables', 'medias-roms', 'migration', 'borne', 'emulateurs', 'unspike', 'vpmu', 'vpx', 'dmd', 'realite-virtuelle', 'demarrage', 'sante',
  'amis', 'arene', 'progression', 'mon-profil', 'switch-profile', 'profils-borne', 'modifier-profil', 'confidentialite', 'compte',
  'groupes-salons', 'reglages-communaute', 'aide', 'quitter', 'all-tables', 'collections', 'wheel',
  'add-table', 'table-updates', 'downloads', 'roms', 'missing-media', 'menu-media', 'jukebox', 'account',
  'player-name', 'profil-pin', 'profil-en-ligne', 'country', 'account-privacy', 'account-delete', 'my-level', 'online-players', 'instant',
  'groups', 'rooms', 'rankings', 'community-settings', 'moderation', 'messages', 'public-profile', 'avatar',
  'game-history', 'badges', 'sharing', 'live-scores', 'activity', 'quiet-in-game', 'local-play', 'health',
  'tech-sheet', 'debug-mode', 'usage-stats', 'cabinet', 'parental', 'vpx-presets', 'vpx-framing',
  'vpx-settings', 'other-vpx', 'vpx-trial', 'vision3d', 'anaglyph', 'vr', 'vr-calibrate', 'vr-controllers',
  'vr-mirror', 'vr-audio', 'controls', 'phone-remote', 'dmd-screen', 'menu-dmd', 'dmd-color',
  'fulldmd-backdrop', 'front-grille', 'hardware-dmd', 'dof', 'switch-player', 'desktop', 'explorer', 'dedicated', 'startup',
  'start-relaunch', 'guest-mode', 'search', 'updates', 'news', 'apprendre', 'tutorials', 'feedback', 'follow', 'terms', 'community',
  'backups', 'media-import', 'rom-migration', 'quit', 'relaunch', 'sleep', 'restart', 'shutdown',
  'systeme-racine',
];
export const STATS_LIMITS = { tables: 25, tableName: 60, minutes: 1440, games: 2000, sessions: 500, counter: 100_000, updates: 20, players: 50, gpu: 60, vpxVersions: 12 };
/** Types de jeux comptés (12/12/2026, les mêmes que USAGE_GAME_TYPES du cœur) : liste fermée. */
export const STATS_GAME_TYPES = ['vpx', 'futurepinball', 'pinballfx', 'pinballfx3', 'pinballfxmidnight', 'feraswheel', 'arcade', 'catalogue', 'integre', 'programme', 'autre'];
/** Version de VPX lancée : trois nombres, ou « inconnue ». */
export const STATS_VPX_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
export const STATS_VPX_UNKNOWN = 'inconnue';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z]{1,12}\.\d{1,4})?$/;
/**
 * Première version qui contient chaque envoi : une version plus ancienne ne peut pas l'avoir envoyé ni l'avoir mesuré, c'est
 * une valeur forgée ou fausse, refusée. Les lots par jour existent depuis la 0.2.7-essai.35, le direct (battements) depuis la
 * 0.2.7-essai.39. À mettre à jour si un nouvel envoi est ajouté.
 */
export const STATS_FIRST_LOT_VERSION = '0.2.7-essai.35';
export const STATS_FIRST_LIVE_VERSION = '0.2.7-essai.39';
/** La liste des tables installées (ev.it) existe depuis la 0.2.7-essai.135. */
export const STATS_FIRST_INSTALLED_VERSION = '0.2.7-essai.135';
/** Les tables hors catalogue VPS dans cette liste (entrées [empreinte, titre]) existent depuis la 0.2.7-essai.137. */
export const STATS_FIRST_PRINTS_VERSION = '0.2.7-essai.137';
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
/**
 * Matériel complété : des listes fermées et des nombres bornés, les mêmes que dans packages/core/src/statistiques.ts et statistiques-ecran.ts.
 * Format 2 : cartes, LED, boutons, lanceur, son, nudge, tilt. Format 3 : l'écran du plateau (hw.pf). STATS_HW_FORMAT est le dernier connu : il est
 * dit au client dans l'en-tête de chaque réponse (STATS_HW_HEADER), qui n'envoie le format 3 qu'après l'avoir lu ; un lot au format 2 reste accepté.
 */
export const STATS_HW_FORMAT = 3;
export const STATS_HW_FORMAT_BASE = 2;
export const STATS_HW_FORMAT_PLAYFIELD = 3;
export const STATS_HW_HEADER = 'x-stats-hw';
/** L'écran du plateau : tranches de fréquence, classes de définition, connexions et code fabricant PNP (trois lettres), jamais un modèle ni un numéro de série. */
export const STATS_HZ_BANDS = ['<=60', '75-118', '120-143', '144-239', '>=240'];
export const STATS_RESOLUTIONS = ['1080', '1440', '2160', 'autre'];
export const STATS_CONNECTIONS = ['hdmi', 'dp', 'autre'];
export const STATS_PLAYFIELD_KEYS = ['hz', 'mw', 'me', 'res', 'con', 'mfr'];
const MAKER = /^[A-Z]{3}$/;
export const STATS_CARDS = ['pinscape', 'ledwiz', 'dudescab', 'umx', 'pac', 'pinone', 'teensy', 'wemos', 'pincontrol', 'ft245', 'autre'];
export const STATS_LED_CONTROLLERS = ['TeensyStripController', 'WemosD1MPStripController', 'ArtNet', 'DudesCab', 'PinscapePico', 'none'];
export const STATS_AUDIO_MODES = ['stereo', 'surround', 'ssf', 'frontrear'];
export const STATS_TILT_MODES = ['bob', 'simulated', 'none'];
export const STATS_HW_LIMITS = { cards: 8, strips: 10, leds: 4000, buttons: 40, outputs: 8 };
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

/**
 * Un nom que ce Worker ne connaît pas encore (rubrique, menu, fonction, champ ou valeur du matériel ajoutés par une version plus récente de
 * l'application) n'est jamais une raison de refuser tout l'envoi : s'il est bien formé (court, minuscules, chiffres, tirets), il est ignoré,
 * jamais rangé, et le reste est compté. Un nom mal formé, lui, fait refuser l'envoi. Compteurs, versions, dates et structure restent stricts.
 */
const UNKNOWN_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
const UNKNOWN_MAX = 20;
function dropUnknownKeys(obj, list, ignored) {
  if (!isObj(obj)) return;
  for (const k of Object.keys(obj)) {
    if (list.includes(k) || !UNKNOWN_NAME.test(k) || ignored.length >= UNKNOWN_MAX) continue;
    ignored.push(k);
    delete obj[k];
  }
}
function dropUnknownNames(arr, list, ignored) {
  if (!Array.isArray(arr)) return arr;
  return arr.filter((f) => {
    if (typeof f !== 'string' || list.includes(f) || !UNKNOWN_NAME.test(f) || ignored.length >= UNKNOWN_MAX) return true;
    ignored.push(f);
    return false;
  });
}
const HARDWARE_KEYS = ['scr', 'mode', 'vr', 'gpu', 'win', 'lang', 'ext', 'plus', 'prev', 'pf', 'brd', 'led', 'btn', 'plg', 'snd', 'nud', 'tilt'];

/** Le matériel : champs inconnus et valeurs de liste inconnues (carte, contrôleur de LED, mode du son, tilt) sont ignorés. */
function pruneHardware(hw, ignored) {
  if (!isObj(hw)) return;
  const known = HARDWARE_KEYS;
  for (const k of Object.keys(hw)) {
    if (known.includes(k) || !/^[a-z]{1,8}$/.test(k) || ignored.length >= UNKNOWN_MAX) continue;
    ignored.push(`hw.${k}`);
    delete hw[k];
  }
  if (Array.isArray(hw.brd)) hw.brd = hw.brd.filter((c) => {
    if (typeof c !== 'string' || STATS_CARDS.includes(c) || !UNKNOWN_NAME.test(c) || ignored.length >= UNKNOWN_MAX) return true;
    ignored.push(`hw.brd:${c}`);
    return false;
  });
  const drop = (field, ok) => {
    if (hw[field] !== undefined && ok(hw[field]) === 'unknown' && ignored.length < UNKNOWN_MAX) {
      ignored.push(`hw.${field}`);
      delete hw[field];
    }
  };
  const nameOf = (v) => (typeof v === 'string' && UNKNOWN_NAME.test(v) ? v : undefined);
  drop('tilt', (v) => (nameOf(v) && !STATS_TILT_MODES.includes(v) ? 'unknown' : 'known'));
  drop('led', (v) => (isObj(v) && nameOf(v.c) && !STATS_LED_CONTROLLERS.includes(v.c) ? 'unknown' : 'known'));
  drop('snd', (v) => (isObj(v) && nameOf(v.m) && !STATS_AUDIO_MODES.includes(v.m) ? 'unknown' : 'known'));
}

/** L'écran du plateau : aucune clé hors liste, chaque valeur d'une liste fermée, le code fabricant exactement trois lettres majuscules. */
function playfieldOk(pf) {
  if (!isObj(pf)) return false;
  const keys = Object.keys(pf);
  if (!keys.length || !only(pf, STATS_PLAYFIELD_KEYS)) return false;
  for (const k of ['hz', 'mw', 'me']) if (pf[k] !== undefined && !STATS_HZ_BANDS.includes(pf[k])) return false;
  if (pf.res !== undefined && !STATS_RESOLUTIONS.includes(pf.res)) return false;
  if (pf.con !== undefined && !STATS_CONNECTIONS.includes(pf.con)) return false;
  if (pf.mfr !== undefined && (typeof pf.mfr !== 'string' || !MAKER.test(pf.mfr))) return false;
  return true;
}

/** Le complément du matériel : sans lui (ancienne borne), les champs de base seuls restent acceptés. */
function hardwareExtraOk(hw) {
  if (hw.ext !== undefined && (!Number.isInteger(hw.ext) || hw.ext < STATS_HW_FORMAT_BASE || hw.ext > STATS_HW_FORMAT)) return false;
  if (['plus', 'prev', 'pf', 'brd', 'led', 'btn', 'plg', 'snd', 'nud', 'tilt'].some((k) => hw[k] !== undefined) && hw.ext === undefined) return false;
  if (hw.plus !== undefined && hw.plus !== true) return false;
  // Un complément d'une borne qui avait déjà envoyé un format plus ancien (prev) : seul ce que le format courant ajoute est compté.
  if (hw.prev !== undefined && (hw.plus !== true || !Number.isInteger(hw.prev) || hw.prev < STATS_HW_FORMAT_BASE || hw.prev >= hw.ext)) return false;
  if (hw.pf !== undefined && (hw.ext < STATS_HW_FORMAT_PLAYFIELD || !playfieldOk(hw.pf))) return false;
  if (hw.brd !== undefined && (!Array.isArray(hw.brd) || hw.brd.length > STATS_HW_LIMITS.cards || hw.brd.some((c) => !STATS_CARDS.includes(c)))) return false;
  if (hw.led !== undefined) {
    const led = hw.led;
    if (!isObj(led) || !only(led, ['c', 'st', 'n']) || !STATS_LED_CONTROLLERS.includes(led.c) || !int(led.st, STATS_HW_LIMITS.strips) || !int(led.n, STATS_HW_LIMITS.leds)) return false;
  }
  if (hw.btn !== undefined && !int(hw.btn, STATS_HW_LIMITS.buttons)) return false;
  if ((hw.plg !== undefined && typeof hw.plg !== 'boolean') || (hw.nud !== undefined && typeof hw.nud !== 'boolean')) return false;
  if (hw.snd !== undefined) {
    const snd = hw.snd;
    if (!isObj(snd) || !only(snd, ['m', 'o']) || !STATS_AUDIO_MODES.includes(snd.m) || !int(snd.o, STATS_HW_LIMITS.outputs) || snd.o === 0) return false;
  }
  if (hw.tilt !== undefined && !STATS_TILT_MODES.includes(hw.tilt)) return false;
  return true;
}

/**
 * Le plateau peut-il monter à 120 Hz ou plus ? « oui » si Windows ou l'écran (EDID) annoncent une tranche de 120 Hz ou plus, « non » si l'un des deux
 * est connu et n'y atteint pas, « inconnu » si aucun n'est connu. La fréquence en cours est un minimum : un écran déjà à 120 Hz peut monter à 120 Hz.
 */
function reaches120(pf) {
  const rank = (band) => (band === undefined ? -1 : STATS_HZ_BANDS.indexOf(band));
  const known = rank(pf.mw) >= 0 || rank(pf.me) >= 0;
  if (Math.max(rank(pf.hz), rank(pf.mw), rank(pf.me)) >= STATS_HZ_BANDS.indexOf('120-143')) return 'oui';
  return known ? 'non' : 'inconnu';
}

/** Tranche du nombre de LED : une valeur exacte n'a pas de sens, et la liste resterait trop longue. */
const ledBucket = (n) => (n === 0 ? '0' : n <= 100 ? '1 à 100' : n <= 300 ? '101 à 300' : n <= 600 ? '301 à 600' : n <= 1000 ? '601 à 1000' : 'plus de 1000');

/** Les noms ignorés, à plat (« sc:nom », « mn:nom », « fn:nom », « gt:type », « hw.champ ») : pour le journal du Worker, jamais pour la base. */
function namesIgnored(ignored) {
  return [...ignored.sc.map((k) => `sc:${k}`), ...ignored.mn.map((k) => `mn:${k}`), ...ignored.fn.map((k) => `fn:${k}`), ...ignored.gt.map((k) => `gt:${k}`), ...ignored.hw];
}

/** Vérifie un envoi ; rend { ok: true, batch } ou { ok: false, why }. Aucun champ hors liste n'est toléré. */
export function checkBatch(raw, now) {
  const bad = (why) => ({ ok: false, why });
  if (!isObj(raw) || !only(raw, ['v', 'lots']) || raw.v !== STATS_FORMAT) return bad('forme');
  if (!Array.isArray(raw.lots) || !raw.lots.length || raw.lots.length > STATS_BATCH_DAYS) return bad('lots');
  const seen = new Set();
  const ignored = { sc: [], mn: [], fn: [], gt: [], hw: [] };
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
      dropUnknownKeys(lot[field], list, ignored[field]);
      for (const [k, n] of Object.entries(lot[field])) if (!list.includes(k) || !int(n, STATS_LIMITS.counter)) return bad(field);
    }
    if (lot.op === undefined) continue;
    const op = lot.op;
    if (!isObj(op) || !only(op, ['tb', 'gt', 'vx', 'tech', 'hw', 'fn'])) return bad('options');
    if (op.tb !== undefined) {
      if (!isObj(op.tb) || Object.keys(op.tb).length > STATS_LIMITS.tables) return bad('tables');
      for (const [name, row] of Object.entries(op.tb)) {
        if (!tableNameOk(name) || !Array.isArray(row) || row.length !== 2 || !int(row[0], STATS_LIMITS.games) || !int(row[1], STATS_LIMITS.minutes)) return bad('tables');
      }
    }
    // Types de jeux : un type que ce Worker ne connaît pas (ajouté par une version plus récente), bien formé, est ignoré et le reste compté ; mal formé, il fait refuser le lot.
    if (op.gt !== undefined) {
      if (!isObj(op.gt)) return bad('types');
      dropUnknownKeys(op.gt, STATS_GAME_TYPES, ignored.gt);
      if (Object.keys(op.gt).length > STATS_GAME_TYPES.length) return bad('types');
      for (const [type, row] of Object.entries(op.gt)) {
        if (!STATS_GAME_TYPES.includes(type) || !Array.isArray(row) || row.length !== 2 || !int(row[0], STATS_LIMITS.games) || !int(row[1], STATS_LIMITS.minutes)) return bad('types');
      }
    }
    if (op.vx !== undefined) {
      if (!isObj(op.vx) || Object.keys(op.vx).length > STATS_LIMITS.vpxVersions) return bad('versions VPX');
      for (const [version, n] of Object.entries(op.vx)) if (!(STATS_VPX_VERSION.test(version) || version === STATS_VPX_UNKNOWN) || !int(n, STATS_LIMITS.games)) return bad('versions VPX');
    }
    if (op.tech !== undefined) {
      const t = op.tech;
      if (!isObj(t) || !only(t, ['u', 'c']) || !int(t.u, STATS_LIMITS.updates) || !int(t.c, STATS_LIMITS.games)) return bad('technique');
    }
    if (op.fn !== undefined) op.fn = dropUnknownNames(op.fn, STATS_FUNCTIONS, ignored.fn);
    if (op.hw !== undefined) {
      pruneHardware(op.hw, ignored.hw);
      const hw = op.hw;
      if (!isObj(hw) || !only(hw, HARDWARE_KEYS)) return bad('matériel');
      if (!hardwareExtraOk(hw)) return bad('matériel');
      if (!int(hw.scr, 8) || (hw.mode !== 'borne' && hw.mode !== 'bureau') || typeof hw.vr !== 'boolean' || (hw.lang !== 'fr' && hw.lang !== 'en')) return bad('matériel');
      if (hw.gpu !== undefined && (typeof hw.gpu !== 'string' || hw.gpu.length > STATS_LIMITS.gpu || !GPU.test(hw.gpu))) return bad('matériel');
      if (hw.win !== undefined && (typeof hw.win !== 'string' || !WINDOWS.test(hw.win))) return bad('matériel');
    }
    if (op.fn !== undefined && (!Array.isArray(op.fn) || op.fn.length > STATS_FUNCTIONS.length || new Set(op.fn).size !== op.fn.length || op.fn.some((f) => !STATS_FUNCTIONS.includes(f)))) return bad('fonctions');
  }
  return { ok: true, batch: raw, ignored: namesIgnored(ignored) };
}

/** Pays de la requête (deux lettres ; « XX » et « T1 » ne disent rien). Jamais l'adresse. */
export function countryOf(request) {
  const c = request.cf?.country;
  return typeof c === 'string' && /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : null;
}

/** Range les lots : une ligne chacun, sans rien qui relie deux lignes à une même borne. */
export async function recordBatch(db, batch, country) {
  const insert = db.prepare(
    'INSERT INTO stats_lots (day, country, nw, co, wk, s, g, pl, sc, mn, ver, u, c, tb, hw, fn, gt, vx) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)',
  );
  const json = (v) => (v === undefined ? null : JSON.stringify(v));
  await db.batch(
    batch.lots.map((l) =>
      insert.bind(l.d, country, l.nw ? 1 : 0, l.co ?? null, l.wk ? 1 : 0, l.s, l.g, l.pl, JSON.stringify(l.sc), JSON.stringify(l.mn), l.v ?? null, l.op?.tech?.u ?? null, l.op?.tech?.c ?? null, json(l.op?.tb), json(l.op?.hw), json(l.op?.fn), json(l.op?.gt), json(l.op?.vx)),
    ),
  );
}

/** Plafond : le détail à la minute / à l'heure non archivé est effacé quand même au bout de 7 jours de plus que sa durée normale. */
export const STATS_ARCHIVE_CAP_DAYS = 7;
const ARCHIVE_KEY = 'stats';

/** Jusqu'où le VPS a archivé le détail (minute epoch, fin exclue) ; 0 : jamais d'accusé (ou table pas encore créée). */
export async function readArchiveAck(db) {
  try {
    const row = await db.prepare('SELECT jusqua, at FROM stats_archive_accuse WHERE cle = ?1').bind(ARCHIVE_KEY).first();
    return row ? { jusqua: Number(row.jusqua), at: Number(row.at) } : { jusqua: 0, at: 0 };
  } catch {
    return { jusqua: 0, at: 0 };
  }
}

/** Enregistre l'accusé du VPS. Ne recule jamais, n'avance jamais au-delà de maintenant. Rend { ok, jusqua } ou { ok: false, why }. */
export async function recordArchiveAck(db, jusqua, now) {
  if (!Number.isSafeInteger(jusqua) || jusqua < 0) return { ok: false, why: 'forme' };
  if (jusqua > Math.floor(now / 60_000)) return { ok: false, why: 'futur' };
  await db
    .prepare('INSERT INTO stats_archive_accuse (cle, jusqua, at) VALUES (?1, ?2, ?3) ON CONFLICT (cle) DO UPDATE SET jusqua = MAX(jusqua, ?2), at = ?3')
    .bind(ARCHIVE_KEY, jusqua, now)
    .run();
  return { ok: true, jusqua: (await readArchiveAck(db)).jusqua };
}

/** Limite d'effacement : la durée normale, mais seulement jusqu'à l'accusé ; et jamais plus de plafond après la durée normale. Mêmes unités que `normal`. */
export function archivedCutoff(normal, acked, cap) {
  return Math.max(Math.min(normal, acked), cap);
}

/**
 * Efface ce qui a plus de 13 mois (lots et compteurs par jour), l'historique par jour au-delà de 25 mois, et le DÉTAIL (battements à la
 * minute : 1 jour ; détail horaire, pics et relevés du réseau : 90 jours) seulement une fois ARCHIVÉ par le VPS (accusé), avec le
 * plafond de 7 jours de plus quoi qu'il arrive : un VPS en panne laisse au plus un retard d'archive, jamais une base qui grossit.
 * Les listes de tables installées reçues (stats_parc_envois) ne passent jamais 2 jours, agrégées ou non.
 */
export async function purgeStats(db, now) {
  const { jusqua } = await readArchiveAck(db);
  const capMin = STATS_ARCHIVE_CAP_DAYS * 1440;
  const minute = Math.floor(now / 60_000);
  const presenceCut = archivedCutoff(minute - 1440, jusqua, minute - 1440 - capMin);
  const detailMin = archivedCutoff(minute - STATS_DETAIL_DAYS * 1440, jusqua, minute - STATS_DETAIL_DAYS * 1440 - capMin);
  const detailHour = Math.floor(detailMin / 60);
  await db.prepare('DELETE FROM stats_lots WHERE day < ?1').bind(dayOf(now - STATS_KEPT_DAYS * DAY_MS)).run();
  await db.prepare('DELETE FROM stats_presence WHERE m < ?1').bind(presenceCut).run();
  await db.prepare('DELETE FROM stats_presence_lente WHERE m < ?1').bind(presenceCut).run();
  await db.prepare('DELETE FROM stats_jour WHERE d < ?1').bind(dayOf(now - STATS_KEPT_DAYS * DAY_MS)).run();
  for (const table of ['stats_direct_tables', 'stats_direct_noms', 'stats_pic_heure']) await db.prepare(`DELETE FROM ${table} WHERE h < ?1`).bind(detailHour).run();
  await db.prepare('DELETE FROM reseau_releves WHERE m < ?1').bind(detailMin).run();
  const oldest = dayOf(now - STATS_HISTORY_DAYS * DAY_MS);
  for (const table of ['stats_tables_jour', 'stats_noms_jour', 'stats_pic_jour', 'stats_parc_bornes', 'stats_parc_jeux', 'stats_parc_versions', 'stats_parc_fichiers']) await db.prepare(`DELETE FROM ${table} WHERE d < ?1`).bind(oldest).run();
  await db.prepare('DELETE FROM stats_parc_envois WHERE d < ?1').bind(plusDays(dayOf(now), -STATS_INSTALLED_RAW_DAYS)).run();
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
  const hardware = { ecrans: {}, mode: {}, vr: {}, gpu: {}, windows: {}, langue: {}, cartes: {}, nbCartes: {}, led: {}, nbLed: {}, boutons: {}, tirebille: {}, sonMode: {}, sonSorties: {}, nudge: {}, tilt: {}, plateauHz: {}, plateauMaxWindows: {}, plateauMaxEdid: {}, plateau120: {}, plateauDefinition: {}, plateauConnexion: {}, plateauFabricant: {} };
  const coverage = { lots: 0, tables: 0, types: 0, technique: 0, materiel: 0, materielPlus: 0, materielEcran: 0, fonctions: 0 };
  // Types de jeux et versions de VPX : par jour fini seulement (les lots), jamais par le direct. « installationsJours » : un lot est un jour d'une installation, jamais une borne distincte.
  const gameTypes = {};
  const vpxVersions = {};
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
    if (r.gt != null) {
      const types = Object.entries(parse(r.gt, {}));
      // Des parties sans aucun type : jour joué avec une version qui ne les comptait pas, envoyé après la mise à jour. Pas mesuré, donc pas couvert.
      if (types.length || !r.g) coverage.types += 1;
      for (const [type, [g, m]] of types) {
        const row = (gameTypes[type] ??= { type, parties: 0, minutes: 0, installationsJours: 0 });
        row.parties += g;
        row.minutes += m;
        if (g > 0) row.installationsJours += 1;
      }
      for (const [version, n] of Object.entries(parse(r.vx, {}))) {
        const row = (vpxVersions[version] ??= { version, parties: 0, installationsJours: 0 });
        row.parties += n;
        if (n > 0) row.installationsJours += 1;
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
      const hw = parse(r.hw, {});
      // Un complément (hw.plus) ne recompte pas les champs de base de la semaine, déjà comptés par le premier lot.
      if (!hw.plus) {
        coverage.materiel += 1;
        addTo(hardware.ecrans, String(hw.scr));
        addTo(hardware.mode, hw.mode);
        addTo(hardware.vr, hw.vr ? 'oui' : 'non');
        addTo(hardware.gpu, hw.gpu || 'inconnue');
        addTo(hardware.windows, hw.win || 'inconnue');
        addTo(hardware.langue, hw.lang);
      }
      // Le complété (format 2) : « inconnu » (champ absent) reste distinct de « non » et de zéro. Un complément qui dit déjà l'avoir envoyé
      // (prev) ne le recompte pas : il n'apporte que l'écran du plateau.
      if (hw.ext && !(hw.prev >= STATS_HW_FORMAT_BASE)) {
        coverage.materielPlus += 1;
        const yn = (v) => (v === undefined ? 'inconnu' : v ? 'oui' : 'non');
        if (hw.brd === undefined) addTo(hardware.cartes, 'inconnu');
        else for (const c of hw.brd) addTo(hardware.cartes, c);
        addTo(hardware.nbCartes, hw.brd === undefined ? 'inconnu' : String(hw.brd.length));
        addTo(hardware.led, hw.led === undefined ? 'inconnu' : hw.led.c);
        addTo(hardware.nbLed, hw.led === undefined ? 'inconnu' : ledBucket(hw.led.n));
        addTo(hardware.boutons, hw.btn === undefined ? 'inconnu' : String(hw.btn));
        addTo(hardware.tirebille, yn(hw.plg));
        addTo(hardware.sonMode, hw.snd === undefined ? 'inconnu' : hw.snd.m);
        addTo(hardware.sonSorties, hw.snd === undefined ? 'inconnu' : String(hw.snd.o));
        addTo(hardware.nudge, yn(hw.nud));
        addTo(hardware.tilt, hw.tilt === undefined ? 'inconnu' : hw.tilt);
      }
      // L'écran du plateau (format 3) : seulement les lots qui le portent ; « inconnu » : l'écran n'a pas pu être lu (fiche technique pas relevée).
      if (hw.ext >= STATS_HW_FORMAT_PLAYFIELD) {
        coverage.materielEcran += 1;
        const pf = isObj(hw.pf) ? hw.pf : {};
        addTo(hardware.plateauHz, pf.hz ?? 'inconnu');
        addTo(hardware.plateauMaxWindows, pf.mw ?? 'inconnu');
        addTo(hardware.plateauMaxEdid, pf.me ?? 'inconnu');
        addTo(hardware.plateau120, reaches120(pf));
        addTo(hardware.plateauDefinition, pf.res ?? 'inconnu');
        addTo(hardware.plateauConnexion, pf.con ?? 'inconnu');
        addTo(hardware.plateauFabricant, pf.mfr ?? 'inconnu');
      }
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
    typesJeux: Object.values(gameTypes).sort((a, b) => b.parties - a.parties || b.minutes - a.minutes || (a.type < b.type ? -1 : 1)),
    versionsVpx: Object.values(vpxVersions).sort((a, b) => b.parties - a.parties || (a.version < b.version ? -1 : 1)),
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
const LOT_COLUMNS = 'day, country, nw, co, wk, s, g, pl, sc, mn, ver, u, c, tb, hw, fn, gt, vx';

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

// Tables installées (16/12/2026, packages/core/src/statistiques-tables.ts) : un envoi du direct peut porter la liste des tables
// de la borne (ev.it : { k, l }, option « tables »), une fois par jour UTC et de nouveau si elle change. Chaque table y a une
// identité : [jeu VPS, fichier VPS, version] si le catalogue VPS la reconnaît, sinon [empreinte SHA-256 du fichier, titre
// nettoyé] (depuis STATS_FIRST_PRINTS_VERSION). Les deux comptent de la même façon, une fois par borne et par jour. k est
// une clé tirée au hasard CHAQUE jour par la borne, qui ne dérive de rien : elle ne sert qu'à ce qu'un renvoi le même jour
// remplace la liste au lieu de compter une borne de plus. Une ligne brute par clé et par jour (stats_parc_envois), agrégée
// par table quand le jour est fini (aggregateParc) puis EFFACÉE : le service ne garde aucune liste de borne, seulement
// combien de bornes avaient chaque jeu, chaque version, chaque fichier hors VPS (son titre seulement s'il est envoyé par
// au moins STATS_INSTALLED_TITLE_MIN bornes ce jour-là), et combien de bornes ont envoyé leur liste.
/** Un envoi qui porte la liste peut aller jusque-là (5 000 entrées [empreinte, titre de 40 caractères] : 560 000 octets) ; sans liste, STATS_LIVE_BODY_MAX. */
export const STATS_LIVE_LIST_BODY_MAX = 655_360;
export const STATS_INSTALLED_MAX = 5000;
const VPS_ID = /^(?=.*[A-Za-z])[A-Za-z0-9_-]{6,14}$/;
const INSTALLED_VERSION = /^\d{1,5}(\.\d{1,5}){0,3}[a-z]?$/;
const INSTALLED_KEY = /^[0-9a-f]{16}$/;
const INSTALLED_PRINT = /^[0-9a-f]{64}$/;
const INSTALLED_TITLE = /^(?=.{1,40}$)[A-Z0-9][A-Za-z0-9]*(?: [A-Z0-9][A-Za-z0-9]*)*$/;
/** Le titre d'un fichier hors VPS n'est gardé que si au moins ce nombre de bornes l'ont envoyé le même jour. */
export const STATS_INSTALLED_TITLE_MIN = 3;
/** Les listes brutes d'un jour fini non agrégé sont effacées quand même au bout de ce nombre de jours : jamais de liste qui traîne. */
export const STATS_INSTALLED_RAW_DAYS = 2;

/**
 * Vérifie la liste des tables installées : clé du jour, entrées [jeu VPS, fichier VPS ou '', version ou ''] ou [empreinte,
 * titre ou ''], sans doublon (une empreinte une seule fois). `prints` faux : seules les entrées VPS sont permises.
 */
export function checkInstalled(it, prints = true) {
  if (!isObj(it) || !only(it, ['k', 'l']) || typeof it.k !== 'string' || !INSTALLED_KEY.test(it.k)) return false;
  if (!Array.isArray(it.l) || it.l.length > STATS_INSTALLED_MAX) return false;
  const seen = new Set();
  for (const e of it.l) {
    if (!Array.isArray(e) || (e.length !== 3 && !(prints && e.length === 2)) || !e.every((x) => typeof x === 'string')) return false;
    if (e.length === 2) {
      const [print, title] = e;
      if (!INSTALLED_PRINT.test(print) || (title !== '' && !INSTALLED_TITLE.test(title))) return false;
    } else {
      const [game, file, version] = e;
      if (!VPS_ID.test(game) || (file !== '' && !VPS_ID.test(file)) || (version !== '' && !INSTALLED_VERSION.test(version))) return false;
    }
    const key = e.length === 2 ? `#${e[0]}` : e.join('\n');
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
/** Cadence des battements des bornes (3 min : USAGE_LIVE_EVERY_MS) = fenêtre du « en ligne » : une borne y compte une fois. */
export const STATS_LIVE_WINDOW_MIN = 3;
/**
 * Les bornes récentes battent toutes les 15 minutes (ev.p = 15, USAGE_LIVE_EVERY_MS) : leur battement compte 15 minutes d'« en ligne »
 * et s'écrit dans stats_presence_lente (une seule écriture : la table est sans rowid). Les bornes déjà installées gardent leurs 3 minutes
 * (stats_presence) : le service accepte les deux, et une borne n'est jamais comptée deux fois, car elle n'a qu'une cadence.
 */
export const STATS_LIVE_SLOW_MIN = 15;
/** Quotas gratuits de Cloudflare par jour UTC : lignes lues de D1, requêtes du Worker. */
export const STATS_D1_READS_PER_DAY = 5_000_000;
export const STATS_WORKER_REQUESTS_PER_DAY = 100_000;
/** Part du quota à partir de laquelle la console alerte. */
export const STATS_QUOTA_ALERT = 0.6;
/** Quota gratuit de D1 : écritures de lignes par jour (remis à zéro à minuit UTC). */
export const STATS_D1_WRITES_PER_DAY = 100_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** Vérifie un envoi du direct ; rend { ok: true, live } ou { ok: false, why }. */
export function checkLive(raw) {
  const bad = (why) => ({ ok: false, why });
  if (!isObj(raw) || !only(raw, ['v', 'ev']) || raw.v !== STATS_FORMAT || !isObj(raw.ev)) return bad('forme');
  const ev = raw.ev;
  if (!only(ev, ['v', 'p', 'j', 'n', 's', 'g', 'pl', 'tb', 'sc', 'mn', 'fn', 'it'])) return bad('forme');
  if (ev.it !== undefined) {
    const known = typeof ev.v === 'string' && VERSION.test(ev.v);
    if ((known && versionBefore(ev.v, STATS_FIRST_INSTALLED_VERSION)) || !checkInstalled(ev.it, !(known && versionBefore(ev.v, STATS_FIRST_PRINTS_VERSION)))) return bad('installees');
  }
  if (ev.p !== undefined && ev.p !== STATS_LIVE_SLOW_MIN) return bad('cadence');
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
  const ignored = { sc: [], mn: [], fn: [], gt: [], hw: [] };
  for (const [field, list] of [['sc', STATS_SCREENS], ['mn', STATS_MENUS]]) {
    if (ev[field] === undefined) continue;
    if (!isObj(ev[field])) return bad(field);
    dropUnknownKeys(ev[field], list, ignored[field]);
    for (const [k, n] of Object.entries(ev[field])) if (!list.includes(k) || !int(n, STATS_LIMITS.counter)) return bad(field);
  }
  if (ev.fn !== undefined) ev.fn = dropUnknownNames(ev.fn, STATS_FUNCTIONS, ignored.fn);
  if (ev.fn !== undefined && (!Array.isArray(ev.fn) || ev.fn.length > STATS_FUNCTIONS.length || new Set(ev.fn).size !== ev.fn.length || ev.fn.some((f) => !STATS_FUNCTIONS.includes(f)))) return bad('fonctions');
  return { ok: true, live: raw, ignored: namesIgnored(ignored) };
}

/**
 * Le corps d'un POST /api/presence : tailles, JSON, forme. Rend { ok: true, live, ignored } ou { ok: false, status, body } (la réponse à renvoyer).
 * Une seule définition pour le service du VPS (vps-presence) ; le Worker (worker.mjs, receiveLive) applique les mêmes règles en ligne, et un
 * essai (statistiques-presence-vps.test.ts) fait répondre les deux de la même façon.
 */
export function readLiveBody(contentLength, text) {
  const refuse = (status, body) => ({ ok: false, status, body });
  // Seul un battement qui porte la liste des tables installées (ev.it) a droit à la grande taille.
  if (contentLength > STATS_LIVE_LIST_BODY_MAX || text.length > STATS_LIVE_LIST_BODY_MAX) return refuse(413, { erreur: 'taille' });
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return text.length > STATS_LIVE_BODY_MAX ? refuse(413, { erreur: 'taille' }) : refuse(400, { erreur: 'forme' });
  }
  if (text.length > STATS_LIVE_BODY_MAX && raw?.ev?.it === undefined) return refuse(413, { erreur: 'taille' });
  const checked = checkLive(raw);
  if (!checked.ok) return refuse(400, { erreur: 'forme', raison: checked.why });
  return { ok: true, live: checked.live, ignored: checked.ignored };
}

/** Range un envoi du direct : un battement dans sa minute, les différences dans leur jour UTC (par pays et version) et leurs tables dans leur heure. */
export async function recordLive(db, live, country, now) {
  const ev = live.ev;
  const c = country ?? 'XX';
  const h = Math.floor(now / HOUR_MS);
  const day = dayOf(now);
  const presenceTable = ev.p === STATS_LIVE_SLOW_MIN ? 'stats_presence_lente' : 'stats_presence';
  const statements = [
    db.prepare(`INSERT INTO ${presenceTable} (m, country, ver, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (m, country, ver) DO UPDATE SET n = n + 1`).bind(Math.floor(now / MINUTE_MS), c, ev.v ?? ''),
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
  // La liste du jour de cette borne : un renvoi (même clé, même jour) la remplace, il ne compte jamais une borne de plus.
  if (ev.it) statements.push(db.prepare('INSERT INTO stats_parc_envois (d, k, l) VALUES (?1, ?2, ?3) ON CONFLICT (d, k) DO UPDATE SET l = ?3').bind(day, ev.it.k, JSON.stringify(ev.it.l)));
  await db.batch(statements);
}

/** Lit des lignes en comptant les lignes lues par D1 (meta.rows_read) : la console en déduit ce que coûte une actualisation. */
async function readRows(db, meter, sql, ...args) {
  const r = await db.prepare(sql).bind(...args).all();
  meter.reads += r.meta?.rows_read ?? 0;
  return r.results;
}

/** Les battements du jour UTC, par minute : ceux des bornes à 3 minutes et ceux des bornes à 15 minutes, avec le recul de leur fenêtre pour les premières minutes du jour. */
async function presenceOfDay(db, meter, dayStartMinute) {
  return {
    fast: await readRows(db, meter, 'SELECT m, SUM(n) AS n FROM stats_presence WHERE m >= ?1 GROUP BY m ORDER BY m', dayStartMinute - (STATS_LIVE_WINDOW_MIN - 1)),
    slow: await readRows(db, meter, 'SELECT m, SUM(n) AS n FROM stats_presence_lente WHERE m >= ?1 GROUP BY m ORDER BY m', dayStartMinute - (STATS_LIVE_SLOW_MIN - 1)),
  };
}

/**
 * GET /api/admin/statistiques/parc?from=…&to=… : les fichiers VPS installés sur les bornes, par jeu (7 derniers jours finis par défaut).
 * Pour chaque fichier, le plus grand nombre de bornes qui l'avaient un même jour. Sert à choisir la version d'une table de la ligue
 * (choix de la version d'une table de la ligue : « la plus installée »). Rien d'individuel : les comptes seuls, comme le reste du tableau de bord.
 */
export async function parcBoard(db, url, now) {
  const today = dayOf(now);
  const to = url.searchParams.get('to') ?? plusDays(today, -1);
  const from = url.searchParams.get('from') ?? plusDays(to, -6);
  if (!DAY.test(from) || !DAY.test(to) || Number.isNaN(dayMs(from)) || Number.isNaN(dayMs(to)) || from > to || (dayMs(to) - dayMs(from)) / DAY_MS >= DASHBOARD_MAX_DAYS) return null;
  const fichiers = (await db.prepare("SELECT jeu, fichier, ver, MAX(n) AS n FROM stats_parc_versions WHERE d >= ?1 AND d <= ?2 AND fichier <> '' GROUP BY jeu, fichier, ver ORDER BY jeu, MAX(n) DESC, fichier").bind(from, to).all()).results;
  const jeux = (await db.prepare('SELECT jeu, MAX(n) AS n FROM stats_parc_jeux WHERE d >= ?1 AND d <= ?2 GROUP BY jeu').bind(from, to).all()).results;
  const bornes = await db.prepare('SELECT MAX(n) AS n FROM stats_parc_bornes WHERE d >= ?1 AND d <= ?2').bind(from, to).first('n');
  const byGame = new Map(jeux.map((j) => [j.jeu, { jeu: j.jeu, bornes: j.n, fichiers: [] }]));
  for (const f of fichiers) {
    const g = byGame.get(f.jeu) ?? { jeu: f.jeu, bornes: 0, fichiers: [] };
    byGame.set(f.jeu, g);
    g.fichiers.push({ fichier: f.fichier, version: f.ver, bornes: f.n });
  }
  return { from, to, bornes: bornes ?? 0, jeux: [...byGame.values()].filter((g) => g.fichiers.length).sort((a, b) => b.bornes - a.bornes || (a.jeu < b.jeu ? -1 : 1)) };
}

/** GET /api/admin/statistiques/maintenant : en ligne, et ce qui s'est passé aujourd'hui (jour UTC, comme les courbes). */
export async function liveBoard(db, url, now) {
  const meter = { reads: 0 };
  const today = dayOf(now);
  const h = Math.floor(dayMs(today) / HOUR_MS);
  const minute = Math.floor(now / MINUTE_MS);
  const dayStartMinute = Math.floor(dayMs(today) / MINUTE_MS);
  const presence = [
    ...(await readRows(db, meter, 'SELECT country, ver, n FROM stats_presence WHERE m > ?1 AND m <= ?2', minute - STATS_LIVE_WINDOW_MIN, minute)),
    ...(await readRows(db, meter, 'SELECT country, ver, n FROM stats_presence_lente WHERE m > ?1 AND m <= ?2', minute - STATS_LIVE_SLOW_MIN, minute)),
  ];
  const direct = await readRows(db, meter, 'SELECT country, ver, j, n, s, g, pl FROM stats_jour WHERE d = ?1', today);
  const tables = await readRows(db, meter, 'SELECT nom, SUM(g) AS g, SUM(m) AS m FROM stats_direct_tables WHERE h >= ?1 GROUP BY nom ORDER BY SUM(g) DESC, SUM(m) DESC, nom LIMIT 10', h);
  // Les battements du jour se lisent UNE fois : le pic, les courbes et le compte d'écritures en viennent (plus de deuxième parcours).
  const beats = await presenceOfDay(db, meter, dayStartMinute);
  const sumToday = (list) => list.reduce((n, r) => (r.m >= dayStartMinute ? n + r.n : n), 0);
  const fastBeats = sumToday(beats.fast);
  const slowBeats = sumToday(beats.slow);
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
  // Pic de connectés de la journée : la plus forte somme glissante des battements (celle de « connectés maintenant »).
  const peak = slidingPeak(beats.fast, beats.slow, dayStartMinute);
  const net = await networkNow(db, meter, now, dayStartMinute);
  // Écritures D1 du jour (UTC), estimées : un battement à 3 minutes en écrit deux (ligne et index), un à 15 minutes une (table sans rowid), un relevé une par ligne.
  // Ne sont pas comptés : les lots du jour fini, les compteurs du jour, les tables et noms du direct, le nettoyage du cron.
  const writes = fastBeats * 2 + slowBeats + net.lignesEcrites;
  // Requêtes au Worker du jour, au moins : un battement et un relevé en font chacun une (les lots, la console et le site en ajoutent).
  const requests = fastBeats + slowBeats + net.releves;
  const anomalies = [];
  if (peak > day.installations) anomalies.push(`Pic de ${peak} connectés dans la journée, pour ${day.installations} installation${day.installations > 1 ? 's' : ''} active${day.installations > 1 ? 's' : ''} comptée${day.installations > 1 ? 's' : ''} : une borne bat sans avoir été comptée (version sans le premier envoi du jour, ou envoi perdu).`);
  for (const [ver, g] of Object.entries(gamesVer)) if (g > 0 && !(activeVer[ver] > 0)) anomalies.push(`${g} partie${g > 1 ? 's' : ''} en ${ver} mais aucune installation active comptée pour cette version.`);
  return {
    maintenant: now,
    pic: peak,
    pics: { bornes: peak, reseau: net.picReseau, partie: net.picPartie },
    reseau: net.reseau,
    courbeJour: { bornes: hourlyPeaks(beats.fast, Math.floor(dayMs(today) / HOUR_MS), Math.floor(now / HOUR_MS) + 1, beats.slow), reseau: net.points },
    incoherences: anomalies,
    fenetre: STATS_LIVE_WINDOW_MIN,
    fenetreLente: STATS_LIVE_SLOW_MIN,
    jourUtc: today,
    // Estimation du jour UTC en cours (elle repart de zéro à minuit UTC : 1 h du matin en France l'hiver, 2 h l'été), d'après ce que le service a rangé.
    quota: {
      jourUtc: today,
      ecritures: writes,
      limite: STATS_D1_WRITES_PER_DAY,
      part: writes / STATS_D1_WRITES_PER_DAY,
      requetes: requests,
      limiteRequetes: STATS_WORKER_REQUESTS_PER_DAY,
      partRequetes: requests / STATS_WORKER_REQUESTS_PER_DAY,
      // Lecture : lignes lues par D1 pour CETTE actualisation du direct (mesure) ; le quota se compte en lignes lues par jour.
      lecturesParActualisation: meter.reads,
      limiteLectures: STATS_D1_READS_PER_DAY,
      alerte: STATS_QUOTA_ALERT,
      nonComptees: ['lots', 'compteurs', 'tables'],
    },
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
/**
 * La console envoie un relevé quand le réseau change, et au moins toutes les 10 minutes (RELEVE_BATTEMENT_CRENEAUX de la console) : elle est dite
 * ouverte si son dernier relevé a moins de 25 minutes (le battement, son retard possible et de la marge).
 */
export const RESEAU_OPEN_MIN = 25;
/**
 * Entre deux relevés écrits, le créneau de 5 minutes sans ligne reprend le relevé précédent (« inchangé ») : un seul créneau au plus.
 * Au-delà, ou sans relevé suivant pour le confirmer, c'est un trou (console fermée), jamais un état inventé.
 */
export const RESEAU_FILL_SLOTS = 1;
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
 * Somme glissante des battements sur la fenêtre « en ligne » (3 minutes pour les bornes qui battent à 3 minutes, 15 pour celles qui
 * battent à 15), à chaque minute qui a des battements : le maximum d'une fenêtre est toujours atteint à une minute qui en a.
 * perMinute et lente : [{ m, n }] triés par minute (la lente est la cadence de 15 minutes). visit(m, somme) à chaque pas.
 */
function slide(perMinute, visit, lente = [], extra = []) {
  // `extra` : minutes à visiter même sans battement (début d'une heure ou d'un jour : la fenêtre y porte encore des battements d'avant).
  const minutes = [...new Set([...perMinute.map((r) => r.m), ...lente.map((r) => r.m), ...extra])].sort((a, b) => a - b);
  const series = [
    { rows: perMinute, win: STATS_LIVE_WINDOW_MIN, add: 0, drop: 0, sum: 0 },
    { rows: lente, win: STATS_LIVE_SLOW_MIN, add: 0, drop: 0, sum: 0 },
  ];
  for (const m of minutes) {
    let total = 0;
    for (const x of series) {
      while (x.add < x.rows.length && x.rows[x.add].m <= m) {
        x.sum += x.rows[x.add].n;
        x.add += 1;
      }
      while (x.drop < x.add && x.rows[x.drop].m <= m - x.win) {
        x.sum -= x.rows[x.drop].n;
        x.drop += 1;
      }
      total += x.sum;
    }
    visit(m, total);
  }
}

/** Pic de connectés : la plus forte somme glissante (à partir de la minute `from`, pour ne pas compter la veille). */
export function slidingPeak(perMinute, lente = [], from = -Infinity) {
  let peak = 0;
  slide(
    perMinute,
    (m, sum) => {
      if (m >= from) peak = Math.max(peak, sum);
    },
    lente,
    Number.isFinite(from) ? [from] : [],
  );
  return peak;
}

/** Pic de chaque heure [h0, h1) (heures epoch), zéro quand aucune borne n'a battu. perMinute (et lente) doivent commencer assez avant h0 pour la première fenêtre. */
export function hourlyPeaks(perMinute, h0, h1, lente = []) {
  const peaks = new Map();
  const starts = [];
  for (let h = h0; h < h1; h += 1) starts.push(h * 60);
  slide(
    perMinute,
    (m, sum) => {
      const h = Math.floor(m / 60);
      if (sum > (peaks.get(h) ?? 0)) peaks.set(h, sum);
    },
    lente,
    starts,
  );
  const out = [];
  for (let h = h0; h < h1; h += 1) out.push({ h, pic: peaks.get(h) ?? 0 });
  return out;
}

/** Écrit le pic de chaque heure complète depuis la dernière écrite (au plus 24 heures en arrière : les battements ne vivent qu'un jour). Rend le nombre d'heures écrites. */
export async function aggregateHours(db, now) {
  const current = Math.floor(now / HOUR_MS);
  const firstFast = await db.prepare('SELECT MIN(m) AS m FROM stats_presence').first('m');
  const firstSlow = await db.prepare('SELECT MIN(m) AS m FROM stats_presence_lente').first('m');
  const first = [firstFast, firstSlow].filter((v) => v != null).reduce((a, b) => Math.min(a, b), Infinity);
  if (first === Infinity) return 0;
  const last = await db.prepare('SELECT MAX(h) AS h FROM stats_pic_heure').first('h');
  const from = Math.max(last == null ? 0 : last + 1, current - 24, Math.floor(first / 60));
  if (from >= current) return 0;
  const perMinute = (
    await db
      .prepare('SELECT m, SUM(n) AS n FROM stats_presence WHERE m >= ?1 AND m < ?2 GROUP BY m ORDER BY m')
      .bind(from * 60 - (STATS_LIVE_WINDOW_MIN - 1), current * 60)
      .all()
  ).results;
  const lente = (
    await db
      .prepare('SELECT m, SUM(n) AS n FROM stats_presence_lente WHERE m >= ?1 AND m < ?2 GROUP BY m ORDER BY m')
      .bind(from * 60 - (STATS_LIVE_SLOW_MIN - 1), current * 60)
      .all()
  ).results;
  const peaks = hourlyPeaks(perMinute, from, current, lente);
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

/**
 * Tables installées : chaque jour UTC fini qui a des listes est agrégé (bornes qui ont envoyé leur liste ; bornes par jeu VPS ;
 * bornes par jeu, fichier VPS et version ; bornes par fichier hors VPS, avec le titre que STATS_INSTALLED_TITLE_MIN bornes au
 * moins ont envoyé, sinon sans titre), puis ses listes brutes sont effacées, dans la même transaction. Une borne compte une
 * fois par jour (une ligne par clé). Rend le nombre de jours agrégés.
 */
export async function aggregateParc(db, now) {
  const today = dayOf(now);
  const days = (await db.prepare('SELECT DISTINCT d FROM stats_parc_envois WHERE d < ?1 ORDER BY d').bind(today).all()).results.map((r) => r.d);
  // Entrées VPS (3 champs) d'un côté, empreintes (2 champs) de l'autre.
  const entries = "FROM stats_parc_envois p, json_each(p.l) e WHERE p.d = ?1 AND json_array_length(e.value) = 3";
  const prints = `WITH e AS (SELECT DISTINCT p.k AS k, json_extract(x.value, '$[0]') AS h, json_extract(x.value, '$[1]') AS t FROM stats_parc_envois p, json_each(p.l) x WHERE p.d = ?1 AND json_array_length(x.value) = 2),
    c AS (SELECT h, COUNT(DISTINCT k) AS n FROM e GROUP BY h),
    tt AS (SELECT h, t, COUNT(DISTINCT k) AS m FROM e WHERE t <> '' GROUP BY h, t HAVING COUNT(DISTINCT k) >= ?2),
    best AS (SELECT h, t FROM (SELECT h, t, ROW_NUMBER() OVER (PARTITION BY h ORDER BY m DESC, t) AS r FROM tt) WHERE r = 1)
    SELECT ?1, c.h, COALESCE(best.t, ''), c.n FROM c LEFT JOIN best ON best.h = c.h`;
  for (const d of days) {
    await db.batch([
      db.prepare('INSERT OR REPLACE INTO stats_parc_bornes (d, n) SELECT ?1, COUNT(*) FROM stats_parc_envois WHERE d = ?1').bind(d),
      db.prepare(`INSERT OR REPLACE INTO stats_parc_jeux (d, jeu, n) SELECT ?1, json_extract(e.value, '$[0]') AS jeu, COUNT(DISTINCT p.k) ${entries} GROUP BY jeu`).bind(d),
      db
        .prepare(`INSERT OR REPLACE INTO stats_parc_versions (d, jeu, fichier, ver, n) SELECT ?1, json_extract(e.value, '$[0]') AS jeu, json_extract(e.value, '$[1]') AS fichier, json_extract(e.value, '$[2]') AS ver, COUNT(DISTINCT p.k) ${entries} GROUP BY jeu, fichier, ver`)
        .bind(d),
      db.prepare(`INSERT OR REPLACE INTO stats_parc_fichiers (d, empreinte, titre, n) ${prints}`).bind(d, STATS_INSTALLED_TITLE_MIN),
      db.prepare('DELETE FROM stats_parc_envois WHERE d = ?1').bind(d),
    ]);
  }
  return days.length;
}

/** Les heures puis les jours : le cron les appelle chaque heure avant purgeStats, le tableau de bord avant de lire. */
export async function aggregateStats(db, now) {
  const hours = await aggregateHours(db, now);
  const days = await aggregateDays(db, now);
  const parc = await aggregateParc(db, now);
  return { hours, days, parc };
}

const round1 = (x) => Math.round(10 * x) / 10;

/**
 * Les créneaux de 5 minutes d'une suite de relevés écrits (lignes { m, country, online, playing } triées par m) : chaque relevé, et le
 * créneau qui le suit s'il n'a pas de ligne et que la console a aussi relevé après lui (ou que ce créneau a commencé, pour le dernier :
 * relevé inchangé). Un créneau comblé reprend les lignes du relevé précédent. Rend [{ m, rows, comble }] ; `hi` : fin exclusive
 * (minute epoch), `nowMinute` : minute courante.
 */
export function expandReleves(rows, hi, nowMinute) {
  const bySlot = new Map();
  for (const r of rows) {
    const list = bySlot.get(r.m);
    if (list) list.push(r);
    else bySlot.set(r.m, [r]);
  }
  const ms = [...bySlot.keys()].sort((a, b) => a - b);
  const slots = [];
  ms.forEach((m, i) => {
    const list = bySlot.get(m);
    slots.push({ m, rows: list, comble: false });
    const next = ms[i + 1];
    for (let k = 1; k <= RESEAU_FILL_SLOTS; k += 1) {
      const slot = m + k * RESEAU_STEP_MIN;
      if (slot >= hi) break;
      if (next === undefined ? slot > nowMinute : slot >= next) break;
      slots.push({ m: slot, rows: list, comble: true });
    }
  });
  return slots;
}

const sumOf = (slot, key) => slot.rows.reduce((n, r) => n + r[key], 0);

/** Le réseau maintenant : dernier relevé (console ouverte ?), pays, et les relevés du jour pour la courbe et les pics. Une seule lecture des relevés du jour. */
async function networkNow(db, meter, now, dayStartMinute) {
  const minute = Math.floor(now / MINUTE_MS);
  const stored = await readRows(db, meter, 'SELECT m, country, online, playing FROM reseau_releves WHERE m >= ?1 ORDER BY m, country', dayStartMinute);
  const slots = expandReleves(stored, dayStartMinute + 1440, minute);
  const points = slots.map((sl) => ({ m: sl.m, o: sumOf(sl, 'online'), p: sumOf(sl, 'playing') }));
  const lastToday = stored.length ? stored[stored.length - 1].m : null;
  const last = lastToday ?? (await readRows(db, meter, 'SELECT MAX(m) AS m FROM reseau_releves'))[0]?.m ?? null;
  const open = last != null && minute - last < RESEAU_OPEN_MIN;
  let countries = [];
  if (open) countries = lastToday != null ? stored.filter((r) => r.m === lastToday && r.country !== '') : await readRows(db, meter, "SELECT country, online, playing FROM reseau_releves WHERE m = ?1 AND country != ''", last);
  return {
    points,
    lignesEcrites: stored.length,
    releves: new Set(stored.map((r) => r.m)).size,
    picReseau: points.length ? Math.max(...points.map((p) => p.o)) : null,
    picPartie: points.length ? Math.max(...points.map((p) => p.p)) : null,
    reseau: {
      ouvert: open,
      releve: last == null ? null : last * MINUTE_MS,
      enLigne: open ? countries.reduce((n, c) => n + c.online, 0) : null,
      enPartie: open ? countries.reduce((n, c) => n + c.playing, 0) : null,
      pays: countries.sort((a, b) => b.online - a.online || (a.country < b.country ? -1 : 1)).map((c) => ({ pays: c.country, enLigne: c.online, enPartie: c.playing })),
    },
  };
}

/**
 * Ce que le tableau de bord ajoute pour la période [from, to] : evolution.pics (un pic de connectés par jour : bornes qui
 * envoient des statistiques, réseau vu par la console, en partie ; null = pas de mesure), courbe (période de 7 jours ou moins :
 * pic par heure des bornes, relevés du réseau) et reseau (résumé des relevés, 90 jours gardés). Les trous restent des null / des absences.
 * Les relevés de la période se lisent UNE fois, puis tout se calcule ici (les créneaux d'un relevé inchangé sont comblés par expandReleves).
 */
async function networkSection(db, { from, to, today, now }) {
  const meter = { reads: 0 };
  const rows = (await db.prepare('SELECT d, bornes, reseau, partie FROM stats_pic_jour WHERE d >= ?1 AND d <= ?2').bind(from, to).all()).results;
  const byDay = new Map(rows.map((r) => [r.d, r]));
  const todayStart = Math.floor(dayMs(today) / MINUTE_MS);
  const minute = Math.floor(now / MINUTE_MS);
  const lo = Math.floor(dayMs(from) / MINUTE_MS);
  const hi = Math.floor(dayMs(plusDays(to, 1)) / MINUTE_MS);
  const slots = expandReleves(await readRows(db, meter, 'SELECT m, country, online, playing FROM reseau_releves WHERE m >= ?1 AND m < ?2 ORDER BY m, country', lo, hi), hi, minute);
  let beats = { fast: [], slow: [] };
  if (to >= today) {
    beats = await presenceOfDay(db, meter, todayStart);
    const todaySlots = slots.filter((sl) => sl.m >= todayStart);
    byDay.set(today, {
      d: today,
      bornes: slidingPeak(beats.fast, beats.slow, todayStart),
      reseau: todaySlots.length ? Math.max(...todaySlots.map((sl) => sumOf(sl, 'online'))) : null,
      partie: todaySlots.length ? Math.max(...todaySlots.map((sl) => sumOf(sl, 'playing'))) : null,
    });
  }
  const pics = [];
  for (let d = from; d <= to; d = plusDays(d, 1)) {
    const r = byDay.get(d);
    pics.push({ d, bornes: r?.bornes ?? null, reseau: r?.reseau ?? null, partie: r?.partie ?? null });
  }
  const days = (dayMs(to) - dayMs(from)) / DAY_MS + 1;
  let courbe = null;
  if (days <= 7) {
    const hFrom = Math.floor(dayMs(from) / HOUR_MS);
    const hTo = Math.floor(dayMs(plusDays(to, 1)) / HOUR_MS);
    const todayHour = Math.floor(dayMs(today) / HOUR_MS);
    const stored = (await db.prepare('SELECT h, pic FROM stats_pic_heure WHERE h >= ?1 AND h < ?2 ORDER BY h').bind(hFrom, Math.min(hTo, todayHour)).all()).results;
    const live = to >= today ? hourlyPeaks(beats.fast, todayHour, Math.floor(now / HOUR_MS) + 1, beats.slow) : [];
    let network = slots.map((sl) => ({ m: sl.m, o: sumOf(sl, 'online'), p: sumOf(sl, 'playing') }));
    let step = RESEAU_STEP_MIN;
    if (days > 2) {
      // Au-delà de deux jours, le plus fort relevé de chaque heure : 168 points au plus.
      const byHour = new Map();
      for (const r of network) {
        const h = Math.floor(r.m / 60);
        const cur = byHour.get(h) ?? { m: h * 60, o: 0, p: 0 };
        byHour.set(h, { m: cur.m, o: Math.max(cur.o, r.o), p: Math.max(cur.p, r.p) });
      }
      network = [...byHour.values()];
      step = 60;
    }
    courbe = { bornes: [...stored, ...live], reseau: { pas: step, points: network } };
  }
  const nb = slots.length;
  const totals = slots.map((sl) => ({ o: sumOf(sl, 'online'), p: sumOf(sl, 'playing') }));
  const perCountryMap = new Map();
  for (const sl of slots) {
    for (const r of sl.rows) {
      if (r.country === '') continue;
      const c = perCountryMap.get(r.country) ?? { country: r.country, so: 0, mo: 0, sp: 0 };
      c.so += r.online;
      c.mo = Math.max(c.mo, r.online);
      c.sp += r.playing;
      perCountryMap.set(r.country, c);
    }
  }
  const perCountry = [...perCountryMap.values()].sort((a, b) => b.so - a.so || (a.country < b.country ? -1 : 1)).slice(0, 30);
  const covered = new Set(slots.map((sl) => Math.floor(sl.m / 1440))).size;
  const maxOf = (key) => pics.reduce((n, p) => (p[key] != null && p[key] > n ? p[key] : n), 0);
  const mean = (key) => (nb ? round1(totals.reduce((n, t) => n + t[key], 0) / nb) : null);
  return {
    evolution: { pics },
    courbe,
    reseau: {
      releves: nb,
      jours: covered,
      gardeJours: STATS_DETAIL_DAYS,
      pic: pics.some((p) => p.reseau != null) ? maxOf('reseau') : null,
      picPartie: pics.some((p) => p.partie != null) ? maxOf('partie') : null,
      moyenne: mean('o'),
      moyennePartie: mean('p'),
      pays: perCountry.map((c) => ({ pays: c.country, moyenne: round1(c.so / nb), pic: c.mo, partie: round1(c.sp / nb) })),
    },
  };
}

const jourLong = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
