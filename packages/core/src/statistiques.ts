// Statistiques d'usage anonymes (10/12/2026) : ce que Cyber Pinball compte sur la borne et envoie au
// service du projet (t.cyberpinball.com, packages/service-telephone/statistiques.mjs).
//
// Deux étages (décision du 10/12/2026) :
// - le SOCLE, toujours envoyé, annoncé mais pas désactivable : la date, un compteur de lancements, de
//   parties et de profils actifs, les rubriques et menus ouverts (listes fermées), la semaine
//   d'installation d'une installation neuve. Aucune donnée personnelle, même pseudonyme : aucun
//   identifiant d'installation ne part, nulle part. Un lot par jour et par installation, jamais deux,
//   dédoublonné ici ; le service ne peut donc suivre aucune borne : les installations par jour sont le
//   nombre de lots du jour, les actifs de la semaine ceux qui portent l'indicateur `wk` (le premier lot
//   de leur semaine), la rétention les actifs d'une cohorte rapportés à ses installations neuves ;
// - les OPTIONS, actives par défaut, coupables une à une : les tables jouées et leur durée ; la partie
//   technique (version, mises à jour, plantages) ; le matériel ; les fonctions utilisées. Même règle :
//   aucun identifiant, et ce qui se compte « une fois par semaine » (matériel, fonctions) est
//   dédoublonné ici, pas chez le service.
// Types de jeux et versions de VPX (12/12/2026) : option « tables », par jour, dans la ligne du lot : parties et
// minutes par type de jeu (liste fermée), parties par version de l'exécutable de VPX réellement lancé (« 10.8.1 »,
// ou « inconnue »). Jamais de chemin, de nom de fichier ni de nom d'exécutable.
// Seul le nom des tables jouées est libre (nettoyé, borné). Jamais de nom de profil, de chemin, de
// nom de PC, d'adresse IP : le pays est déduit par le service de la requête, qui ne garde pas l'adresse.
//
// Un jour n'est envoyé qu'une fois fini (jamais le jour même) : il part au lancement suivant. Hors
// ligne, les jours restent dans le fichier local, plafonnés.

import * as crypto from 'node:crypto';
import { SYSTEM_GROUP_IDS, SYSTEM_ITEM_IDS } from './systemmenu';
import { cleanUsagePlayfield, validUsagePlayfield, type UsagePlayfield } from './statistiques-ecran';
import { newUsageInstalledKey, readUsageInstalledSent, usageInstalledHash, usageInstalledOk, type UsageInstalled, type UsageInstalledSent, type UsageInstalledTable } from './statistiques-tables';

/** Version du format du lot. */
export const USAGE_FORMAT = 2;
/** Route du service qui reçoit les lots (POST). */
export const USAGE_ROUTE = '/api/statistiques';
/** Jours non envoyés gardés au plus dans le fichier local : au-delà, les plus anciens sont oubliés. */
export const USAGE_DAYS_KEPT = 45;
/** Lots (jours) d'un même envoi, au plus. */
export const USAGE_BATCH_DAYS = 14;
/** Au plus une réponse du service attendue ce temps (borne sans Internet : jamais bloquant). */
export const USAGE_TIMEOUT_MS = 10_000;
/** Un envoi au démarrage (après ce délai), puis à cet intervalle tant que la borne reste allumée. */
export const USAGE_FIRST_SEND_MS = 90_000;
export const USAGE_SEND_EVERY_MS = 6 * 3_600_000;
/** Après un refus ou un échec : nouvel essai de plus en plus espacé. */
/** Le direct (une écriture D1 par battement : cadence à baisser si le quota gratuit approche) : un petit envoi au lancement puis un battement régulier, qui porte aussi ce qui s'est passé depuis le précédent. Les bornes installées avant la version à 15 minutes battent encore toutes les 3 minutes (le service accepte les deux). */
export const USAGE_LIVE_ROUTE = '/api/presence';
export const USAGE_LIVE_FIRST_MS = 15_000;
export const USAGE_LIVE_EVERY_MS = 15 * 60_000;
/** Cadence annoncée dans le battement (ev.p, en minutes) : le service compte alors la borne « en ligne » 15 minutes au lieu de 3. */
export const USAGE_LIVE_PERIOD_MIN = USAGE_LIVE_EVERY_MS / 60_000;
/**
 * Le VPS reçoit le battement EN PREMIER (service cp-presence, hors du quota gratuit du Worker) ; le Worker (RELAY_ORIGIN) reste le SECOURS : une erreur
 * réseau, un délai (USAGE_PRESENCE_TIMEOUT_MS) ou une réponse 5xx renvoie le MÊME battement au Worker dans le même envoi ; un 4xx ne se rejoue pas.
 * Les bornes déjà installées gardent le Worker (adresse codée en dur) : seules les nouvelles versions visent le VPS. CYBERPINBALL_PRESENCE le remplace
 * pendant un essai (`off` : Worker seul).
 */
export const PRESENCE_ORIGIN = 'https://presence.cyberpinball.com';
export const USAGE_PRESENCE_TIMEOUT_MS = 5_000;
export const USAGE_RETRY_MS = [10 * 60_000, 60 * 60_000, 6 * 3_600_000];

/** Rubriques du front-end comptées (ouvertures d'écrans). */
export const USAGE_SCREENS = ['roue', 'jukebox', 'menu-systeme', 'fiche', 'scores', 'pages', 'gestion', 'ajout', 'roms', 'modes-pinballfx'] as const;
export type UsageScreen = (typeof USAGE_SCREENS)[number];

/** Menus nommés comptés : les rubriques et entrées du Menu système (systemmenu.ts). */
export const USAGE_MENUS: readonly string[] = [...SYSTEM_GROUP_IDS, ...SYSTEM_ITEM_IDS, 'systeme-racine'];

/** Fonctions dont on compte l'usage (au moins une fois par semaine). */
export const USAGE_FUNCTIONS = [
  'jukebox', 'amis', 'groupes', 'arene', 'vr', 'vision3d', 'puppack', 'telephone', 'dof', 'dmd-reel',
  'invite', 'controle-parental', 'sauvegardes', 'mises-a-jour-tables', 'medias', 'nouveautes', 'retours', 'recherche',
] as const;
export type UsageFunction = (typeof USAGE_FUNCTIONS)[number];

/** Les entrées du Menu système qui montrent qu'une fonction sert. */
export const USAGE_FUNCTION_OF_MENU: Readonly<Record<string, UsageFunction>> = {
  'online-players': 'amis', messages: 'amis', amis: 'amis',
  'groupes-salons': 'groupes', groups: 'groupes', arene: 'arene',
  vr: 'vr', 'vr-calibrate': 'vr', 'vr-controllers': 'vr', 'vr-mirror': 'vr', 'vr-audio': 'vr',
  vision3d: 'vision3d', anaglyph: 'vision3d',
  'phone-remote': 'telephone', dof: 'dof', 'hardware-dmd': 'dmd-reel',
  'guest-mode': 'invite', parental: 'controle-parental',
  backups: 'sauvegardes', 'table-updates': 'mises-a-jour-tables', 'missing-media': 'medias', news: 'nouveautes', feedback: 'retours', search: 'recherche',
};

/** Nom d'une rubrique d'après l'écran de la médiathèque ouvert (`Screen.kind`, library-types.ts) ; undefined : pas comptée. */
export function usageScreenOfKind(kind: string): UsageScreen | undefined {
  switch (kind) {
    case 'system':
    case 'custom':
      return 'menu-systeme';
    case 'sheet':
    case 'pupOptions':
      return 'fiche';
    case 'scores':
      return 'scores';
    case 'pages':
      return 'pages';
    case 'edit':
    case 'remove':
    case 'doctor':
      return 'gestion';
    case 'addSource':
    case 'addChoice':
    case 'addPlan':
    case 'addPupChoice':
    case 'addVersionChoice':
      return 'ajout';
    case 'roms':
    case 'romMigrate':
      return 'roms';
    case 'pinballFxModes':
      return 'modes-pinballfx';
    default:
      return undefined;
  }
}

/** Plafonds du lot (le service les applique aussi). */
export const USAGE_LIMITS = {
  tables: 25,
  tableName: 60,
  minutes: 1440,
  games: 2000,
  sessions: 500,
  counter: 100_000,
  updates: 20,
  players: 50,
  gpu: 60,
  vpxVersions: 12,
} as const;

/** Types de jeux comptés (liste fermée, noms sans espace ni accent) : flippers, puis les jeux de la rubrique Jeux. */
export const USAGE_GAME_TYPES = ['vpx', 'futurepinball', 'pinballfx', 'pinballfx3', 'pinballfxmidnight', 'feraswheel', 'arcade', 'catalogue', 'integre', 'programme', 'autre'] as const;
export type UsageGameType = (typeof USAGE_GAME_TYPES)[number];
/** Version de VPX envoyée : trois nombres, ou « inconnue ». */
export const USAGE_VPX_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
export const USAGE_VPX_UNKNOWN = 'inconnue';
/** Version envoyable d'après celle d'un exécutable (« 10.8.1-5436 », « 10.8.0.2051 », « 10.8.1.6012 ») : ses trois premiers nombres, sinon « inconnue ». */
export function usageVpxVersion(version: unknown): string {
  if (typeof version !== 'string') return USAGE_VPX_UNKNOWN;
  const short = version.trim().replace(/-/g, '.').split('.').slice(0, 3).join('.');
  return USAGE_VPX_VERSION.test(short) ? short : USAGE_VPX_UNKNOWN;
}
/** Type d'une table d'après son émulateur (`TableEntry.emulator`) ; un émulateur nouveau, pas encore dans la liste : « autre ». */
export function usageTypeOfTable(emulator: unknown): UsageGameType {
  return emulator === 'vpx' || emulator === 'futurepinball' || emulator === 'pinballfx' || emulator === 'pinballfx3' || emulator === 'pinballfxmidnight' ? emulator : 'autre';
}
/** Type d'un jeu de la rubrique Jeux (GameEntry.kind) ; `feraswheel` : jeu du catalogue qui vient de Feraswheel. */
export function usageTypeOfGameEntry(kind: unknown, feraswheel = false): UsageGameType {
  if (kind === 'emulateur') return 'arcade';
  if (kind === 'catalogue') return feraswheel ? 'feraswheel' : 'catalogue';
  if (kind === 'integre') return 'integre';
  if (kind === 'ajoute') return 'programme';
  return 'autre';
}

/** Les options : chacune coupe un groupe de données un peu plus personnelles. Le socle n'en a pas. */
export const USAGE_OPTION_NAMES = ['tables', 'technique', 'materiel', 'fonctions'] as const;
export type UsageOptionName = (typeof USAGE_OPTION_NAMES)[number];
export type UsageOptions = Record<UsageOptionName, boolean>;
export const allUsageOptions = (): UsageOptions => ({ tables: true, technique: true, materiel: true, fonctions: true });

export interface UsageTable {
  /** Parties lancées. */
  g: number;
  /** Minutes jouées. */
  m: number;
}

/** Ce que la borne a compté un jour (hors fichier local : `players` n'en sort jamais, seul son nombre part). */
export interface UsageDay {
  /** Socle : connexions, lancements de l'OS. */
  s: number;
  /** Socle : parties lancées. */
  g: number;
  /** Socle : profils ayant joué (distincts), reconnus par une empreinte locale ; seul leur nombre est envoyé. */
  players: string[];
  /** Socle : ouvertures de rubriques. */
  sc: Record<string, number>;
  /** Socle : ouvertures de menus nommés. */
  mn: Record<string, number>;
  /** Option « tables » : tables jouées. */
  tb: Record<string, UsageTable>;
  /** Option « tables » : parties et minutes par type de jeu (USAGE_GAME_TYPES). */
  gt: Record<string, UsageTable>;
  /** Option « tables » : parties par version de VPX réellement lancée (« 10.8.1 » ou « inconnue »). */
  vx: Record<string, number>;
  /** Socle : la version du jour (sans identifiant, elle ne dit rien d'une personne). */
  ver: string;
  /** Option « technique » : mises à jour faites, parties terminées par un plantage de VPX. */
  u: number;
  c: number;
  /** Option « fonctions » : fonctions utilisées. */
  fn: string[];
}

/**
 * Ce que le direct a déjà envoyé pour le jour local en cours (les envois ne portent que la différence).
 * `n` ne se remet jamais à zéro : une installation neuve n'est annoncée qu'une fois.
 */
export interface UsageLiveSent {
  day: string;
  /** Jour UTC du dernier premier envoi parti : l'installation est comptée active ce jour UTC (celui où le service range l'envoi), une seule fois. */
  jd: string;
  n: boolean;
  s: number;
  g: number;
  pl: number;
  tb: Record<string, [number, number]>;
  /** Rubriques et menus ouverts, et fonctions déjà déclarées aujourd'hui. */
  sc: Record<string, number>;
  mn: Record<string, number>;
  fn: string[];
}

export interface UsageLog {
  v: number;
  /** Sel local des empreintes de profils : ne quitte jamais la borne, n'est dans aucun lot. */
  salt: string;
  /** Premier jour compté (AAAA-MM-JJ). */
  since: string;
  /** Installation neuve : le fichier est né pendant l'assistant du premier lancement, pas sur une borne qui existait déjà. */
  fresh: boolean;
  options: UsageOptions;
  days: Record<string, UsageDay>;
  /** Jours déjà envoyés (dédoublonnage local : un jour ne part qu'une fois). */
  sent: string[];
  /** Par semaine (lundi) : un lot est déjà parti, et les fonctions déjà déclarées. */
  weeks: Record<string, { fn: string[] }>;
  /** Format du matériel déjà envoyé (USAGE_HW_FORMAT) ; absent : l'ancien, à compléter une fois. */
  hwv?: number;
  live: UsageLiveSent;
  /** Option « tables » : la liste des tables installées déjà envoyée ce jour UTC (statistiques-tables.ts). */
  it?: UsageInstalledSent;
}

/** Configuration de la borne : option « matériel », envoyée au plus une fois par semaine. */
export interface UsageHardware {
  /** Écrans branchés. */
  scr: number;
  mode: 'borne' | 'bureau';
  vr: boolean;
  /** Nom de la carte graphique (modèle). */
  gpu?: string;
  /** Version de Windows : 10.0.<build>. */
  win?: string;
  lang: 'fr' | 'en';
  /** Version du format complété du matériel (USAGE_HW_FORMAT) : absent pour une borne qui n'envoie que l'ancien. */
  ext?: number;
  /** Envoi de complément : les champs de base de la semaine sont déjà partis, le service ne les recompte pas. */
  plus?: true;
  /** Cartes de la borne : une entrée par carte, d'une liste fermée (USAGE_CARDS). Absent : inconnu ; vide : aucune. */
  brd?: string[];
  /** LED adressables : contrôleur (liste fermée ou "none"), nombre de bandes et de LED au total. Absent : inconnu. */
  led?: { c: string; st: number; n: number };
  /** Boutons affectés. Absent : inconnu. */
  btn?: number;
  /** Tire-bille analogique. Absent : inconnu. */
  plg?: boolean;
  /** Son : mode du plateau (liste fermée) et nombre de sorties enregistrées. Absent : inconnu. */
  snd?: { m: string; o: number };
  /** Secousses mesurées par un accéléromètre analogique. Absent : inconnu. */
  nud?: boolean;
  /** Tilt : pendule, simulé ou aucun. Absent : inconnu. */
  tilt?: string;
  /** Complément seulement : format du complété que cette borne avait déjà envoyé (le service ne recompte pas ses champs). */
  prev?: number;
  /** Écran du plateau (format 3) : tranches et classes de listes fermées (statistiques-ecran.ts). Absent : inconnu. */
  pf?: UsagePlayfield;
}

/**
 * Version du format complété du matériel : une borne qui n'a pas encore envoyé la dernière le renvoie une fois, sans se recompter.
 * 3 : l'écran du plateau (hw.pf). Le client ne l'envoie qu'une fois que le service a dit le connaître (USAGE_HW_HEADER) : un service
 * qui ne connaît que USAGE_HW_FORMAT_BASE refuserait tout le lot.
 */
export const USAGE_HW_FORMAT = 3;
/** Le format que tout service déjà en ligne accepte : celui d'un client qui ne sait pas encore ce que le service connaît. */
export const USAGE_HW_FORMAT_BASE = 2;
/** En-tête des réponses du service d'envoi : le dernier format du matériel qu'il accepte. */
export const USAGE_HW_HEADER = 'x-stats-hw';
/** Plus petit format qui porte l'écran du plateau. */
export const USAGE_HW_FORMAT_PLAYFIELD = 3;
/** Cartes reconnues (listes fermées : jamais un nom de périphérique libre). */
export const USAGE_CARDS = ['pinscape', 'ledwiz', 'dudescab', 'umx', 'pac', 'pinone', 'teensy', 'wemos', 'pincontrol', 'ft245', 'autre'] as const;
export const USAGE_LED_CONTROLLERS = ['TeensyStripController', 'WemosD1MPStripController', 'ArtNet', 'DudesCab', 'PinscapePico', 'none'] as const;
export const USAGE_AUDIO_MODES = ['stereo', 'surround', 'ssf', 'frontrear'] as const;
export const USAGE_TILT_MODES = ['bob', 'simulated', 'none'] as const;
export const USAGE_HW_LIMITS = { cards: 8, strips: 10, leds: 4000, buttons: 40, outputs: 8 } as const;

/** Range le nom d'une carte (étiquette de la fiche technique, qui peut citer un port COM) dans la liste fermée. */
export function usageCardOf(label: string): (typeof USAGE_CARDS)[number] {
  const l = label.toLowerCase();
  if (/pinscape/.test(l)) return 'pinscape';
  if (/led-?wiz/.test(l)) return 'ledwiz';
  if (/dudes?-?cab/.test(l)) return 'dudescab';
  if (/umx/.test(l)) return 'umx';
  if (/pac-?(led|drive|uio)/.test(l)) return 'pac';
  if (/pin-?one/.test(l)) return 'pinone';
  if (/teensy/.test(l)) return 'teensy';
  if (/wemos/.test(l)) return 'wemos';
  if (/pin-?control/.test(l)) return 'pincontrol';
  if (/ft245/.test(l)) return 'ft245';
  return 'autre';
}

/** Les options d'un lot : seulement celles que la borne a activées. */
export interface UsageLotOptions {
  tb?: Record<string, [number, number]>;
  /** Parties et minutes par type de jeu ; absent : version de l'application qui ne le compte pas, jamais « zéro ». */
  gt?: Record<string, [number, number]>;
  /** Parties par version de VPX lancée. */
  vx?: Record<string, number>;
  tech?: { u: number; c: number };
  hw?: UsageHardware;
  fn?: string[];
}

/** Un lot : un jour d'une installation, sans rien qui l'identifie. */
export interface UsageLot {
  d: string;
  /** Première apparition d'une installation neuve. */
  nw: boolean;
  /** Semaine (lundi) d'installation d'une installation neuve. */
  co?: string;
  /** Premier lot de cette semaine pour cette installation (les actifs de la semaine). */
  wk: boolean;
  s: number;
  g: number;
  pl: number;
  sc: Record<string, number>;
  mn: Record<string, number>;
  /** Socle : la version de Cyber Pinball ce jour-là. */
  v?: string;
  op?: UsageLotOptions;
}

/** Ce que le service reçoit, et rien d'autre. */
export interface UsageBatch {
  v: number;
  lots: UsageLot[];
}

export const USAGE_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const USAGE_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(-[a-z]{1,12}\.\d{1,4})?$/;
const WINDOWS_VERSION = /^\d{1,2}\.\d{1,2}\.\d{4,6}$/;

export function emptyUsageDay(): UsageDay {
  return { s: 0, g: 0, players: [], sc: {}, mn: {}, tb: {}, gt: {}, vx: {}, ver: '', u: 0, c: 0, fn: [] };
}

/** Lundi de la semaine d'un jour (AAAA-MM-JJ). */
export function usageWeekOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 86_400_000).toISOString().slice(0, 10);
}

export function emptyUsageLive(day: string, n = false, jd = ''): UsageLiveSent {
  return { day, jd, n, s: 0, g: 0, pl: 0, tb: {}, sc: {}, mn: {}, fn: [] };
}

export function newUsageLog(day: string, fresh = false): UsageLog {
  return { v: USAGE_FORMAT, salt: crypto.randomBytes(16).toString('hex'), since: day, fresh, options: allUsageOptions(), days: {}, sent: [], weeks: {}, live: emptyUsageLive(day) };
}

/** Jour local de la borne, AAAA-MM-JJ. */
export function usageDayOf(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const count = (n: unknown, max: number): number => (typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(0, Math.trunc(n))) : 0);

/** Nom de table envoyable : une ligne, sans chemin ni adresse, borné ; undefined si rien n'en reste. */
export function usageTableName(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const clean = name.normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > USAGE_LIMITS.tableName || /[\\/:@<>|"]/.test(clean) || /https?|www\./i.test(clean)) return undefined;
  return clean;
}

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Relit un fichier local : ce qui n'est pas du bon format est écarté, jamais cru. */
export function readUsageLog(raw: unknown, day: string): UsageLog {
  const o = record(raw);
  const log = newUsageLog(typeof o.since === 'string' && USAGE_DAY.test(o.since) ? o.since : day, o.fresh === true);
  if (typeof o.salt === 'string' && /^[0-9a-f]{32}$/.test(o.salt)) log.salt = o.salt;
  const opts = record(o.options);
  for (const name of USAGE_OPTION_NAMES) log.options[name] = opts[name] !== false;
  for (const [d, v] of Object.entries(record(o.days))) {
    if (!USAGE_DAY.test(d) || !v || typeof v !== 'object') continue;
    const r = record(v);
    const out = emptyUsageDay();
    out.s = count(r.s, USAGE_LIMITS.sessions);
    out.g = count(r.g, USAGE_LIMITS.games);
    out.c = count(r.c, USAGE_LIMITS.games);
    out.u = count(r.u, USAGE_LIMITS.updates);
    out.ver = typeof r.ver === 'string' && USAGE_VERSION.test(r.ver) ? r.ver : '';
    out.players = Array.isArray(r.players) ? r.players.filter((p): p is string => typeof p === 'string' && /^[0-9a-f]{8}$/.test(p)).slice(0, USAGE_LIMITS.players) : [];
    for (const [k, n] of Object.entries(record(r.sc))) if ((USAGE_SCREENS as readonly string[]).includes(k)) out.sc[k] = count(n, USAGE_LIMITS.counter);
    for (const [k, n] of Object.entries(record(r.mn))) if (USAGE_MENUS.includes(k)) out.mn[k] = count(n, USAGE_LIMITS.counter);
    for (const [k, n] of Object.entries(record(r.tb))) {
      const name = usageTableName(k);
      const e = record(n);
      if (name) out.tb[name] = { g: count(e.g, USAGE_LIMITS.games), m: count(e.m, USAGE_LIMITS.minutes) };
    }
    for (const [k, n] of Object.entries(record(r.gt))) {
      const e = record(n);
      if ((USAGE_GAME_TYPES as readonly string[]).includes(k)) out.gt[k] = { g: count(e.g, USAGE_LIMITS.games), m: count(e.m, USAGE_LIMITS.minutes) };
    }
    for (const [k, n] of Object.entries(record(r.vx))) {
      if ((USAGE_VPX_VERSION.test(k) || k === USAGE_VPX_UNKNOWN) && Object.keys(out.vx).length < USAGE_LIMITS.vpxVersions) out.vx[k] = count(n, USAGE_LIMITS.games);
    }
    out.fn = Array.isArray(r.fn) ? r.fn.filter((f): f is string => typeof f === 'string' && (USAGE_FUNCTIONS as readonly string[]).includes(f)) : [];
    log.days[d] = out;
  }
  if (Array.isArray(o.sent)) log.sent = o.sent.filter((d): d is string => typeof d === 'string' && USAGE_DAY.test(d)).slice(-400);
  for (const [w, v] of Object.entries(record(o.weeks))) {
    if (!USAGE_DAY.test(w)) continue;
    const fn = record(v).fn;
    log.weeks[w] = { fn: Array.isArray(fn) ? fn.filter((f): f is string => typeof f === 'string' && (USAGE_FUNCTIONS as readonly string[]).includes(f)) : [] };
  }
  if (typeof o.hwv === 'number' && Number.isInteger(o.hwv) && o.hwv >= USAGE_HW_FORMAT_BASE && o.hwv <= USAGE_HW_FORMAT) log.hwv = o.hwv;
  const it = readUsageInstalledSent(o.it);
  if (it) log.it = it;
  const lv = record(o.live);
  log.live = emptyUsageLive(typeof lv.day === 'string' && USAGE_DAY.test(lv.day) ? lv.day : day, lv.n === true, typeof lv.jd === 'string' && USAGE_DAY.test(lv.jd) ? lv.jd : '');
  if (log.live.day === (typeof lv.day === 'string' ? lv.day : '')) {
    log.live.s = count(lv.s, USAGE_LIMITS.sessions);
    log.live.g = count(lv.g, USAGE_LIMITS.games);
    log.live.pl = count(lv.pl, USAGE_LIMITS.players);
    for (const [k, v] of Object.entries(record(lv.tb))) {
      const name = usageTableName(k);
      if (name && Array.isArray(v)) log.live.tb[name] = [count(v[0], USAGE_LIMITS.games), count(v[1], USAGE_LIMITS.minutes)];
    }
    for (const [k, n] of Object.entries(record(lv.sc))) if ((USAGE_SCREENS as readonly string[]).includes(k)) log.live.sc[k] = count(n, USAGE_LIMITS.counter);
    for (const [k, n] of Object.entries(record(lv.mn))) if (USAGE_MENUS.includes(k)) log.live.mn[k] = count(n, USAGE_LIMITS.counter);
    if (Array.isArray(lv.fn)) log.live.fn = lv.fn.filter((f): f is string => typeof f === 'string' && (USAGE_FUNCTIONS as readonly string[]).includes(f));
  }
  return log;
}

function dayOf(log: UsageLog, day: string): UsageDay {
  return (log.days[day] ??= emptyUsageDay());
}

const bump = (map: Record<string, number>, key: string, by = 1) => {
  map[key] = Math.min(USAGE_LIMITS.counter, (map[key] ?? 0) + by);
};

/** Une connexion : l'OS vient de se lancer (la version du jour est celle-ci : socle). */
export function noteUsageLaunch(log: UsageLog, day: string, version = ''): void {
  const d = dayOf(log, day);
  d.s = Math.min(USAGE_LIMITS.sessions, d.s + 1);
  if (USAGE_VERSION.test(version)) d.ver = version;
}

/** Mise à jour de Cyber Pinball faite (la version change d'un lancement au suivant). Option « technique ». */
export function noteUsageUpdate(log: UsageLog, day: string): void {
  if (!log.options.technique) return;
  const d = dayOf(log, day);
  d.u = Math.min(USAGE_LIMITS.updates, d.u + 1);
}

export function noteUsageScreen(log: UsageLog, day: string, screen: UsageScreen): void {
  bump(dayOf(log, day).sc, screen);
}

/** Entrée du Menu système ouverte ; la fonction qu'elle prouve est notée avec. Rend faux si le nom n'est pas dans la liste. */
export function noteUsageMenu(log: UsageLog, day: string, menu: string): boolean {
  if (!USAGE_MENUS.includes(menu)) return false;
  bump(dayOf(log, day).mn, menu);
  const fn = USAGE_FUNCTION_OF_MENU[menu];
  if (fn) noteUsageFunction(log, day, fn);
  return true;
}

/** Une fonction utilisée. Option « fonctions ». */
export function noteUsageFunction(log: UsageLog, day: string, fn: UsageFunction): void {
  if (!log.options.fonctions) return;
  const d = dayOf(log, day);
  if ((USAGE_FUNCTIONS as readonly string[]).includes(fn) && !d.fn.includes(fn)) d.fn.push(fn);
}

export interface UsageGame {
  /** Nom de la table, tel que la roue l'affiche. */
  table: string;
  /** Durée de la partie en secondes. */
  seconds: number;
  /** VPX s'est arrêté sur un plantage. */
  crashed: boolean;
  /** Empreinte du profil qui joue, pour compter les profils actifs (jamais envoyée). */
  player?: string;
  vr?: boolean;
  puppack?: boolean;
  /** Type du jeu (USAGE_GAME_TYPES) ; absent : « autre ». */
  type?: UsageGameType;
  /** Version de l'exécutable de VPX lancé (usageVpxVersion) : seulement pour une partie de VPX. */
  vpx?: string;
}

/** Une partie de moins de 30 s n'est pas une partie jouée (lancement raté, essai, démonstration) : ni partie, ni joueur, ni table. */
export const USAGE_MIN_GAME_SECONDS = 30;

/** Une partie finie. Le nom de la table est nettoyé ; au-delà de 25 tables par jour, les moins jouées sont écartées. */
export function noteUsageGame(log: UsageLog, day: string, game: UsageGame): void {
  const d = dayOf(log, day);
  // Le compteur est celui des plantages de VPX, annoncé ainsi au joueur : un autre jeu (Pinball FX, Future Pinball…) qui plante n'y entre pas.
  const vpxCrashed = game.crashed && (game.type ?? 'vpx') === 'vpx';
  if (game.seconds < USAGE_MIN_GAME_SECONDS) {
    // Un plantage au lancement reste un plantage : seul lui est compté.
    if (log.options.technique && vpxCrashed) d.c = Math.min(USAGE_LIMITS.games, d.c + 1);
    return;
  }
  const minutes = Math.min(USAGE_LIMITS.minutes, Math.round(Math.max(0, game.seconds) / 60));
  d.g = Math.min(USAGE_LIMITS.games, d.g + 1);
  if (game.player && !d.players.includes(game.player) && d.players.length < USAGE_LIMITS.players) d.players.push(game.player);
  if (log.options.technique && vpxCrashed) d.c = Math.min(USAGE_LIMITS.games, d.c + 1);
  const name = log.options.tables ? usageTableName(game.table) : undefined;
  if (name) {
    const row = (d.tb[name] ??= { g: 0, m: 0 });
    row.g = Math.min(USAGE_LIMITS.games, row.g + 1);
    row.m = Math.min(USAGE_LIMITS.minutes, row.m + minutes);
    const names = Object.keys(d.tb);
    if (names.length > USAGE_LIMITS.tables) {
      const worst = names.sort((a, b) => d.tb[a]!.g - d.tb[b]!.g || d.tb[a]!.m - d.tb[b]!.m)[0]!;
      delete d.tb[worst];
    }
  }
  if (log.options.tables) {
    const type: UsageGameType = game.type && (USAGE_GAME_TYPES as readonly string[]).includes(game.type) ? game.type : 'autre';
    const row = (d.gt[type] ??= { g: 0, m: 0 });
    row.g = Math.min(USAGE_LIMITS.games, row.g + 1);
    row.m = Math.min(USAGE_LIMITS.minutes, row.m + minutes);
    if (type === 'vpx') {
      const raw = game.vpx !== undefined && USAGE_VPX_VERSION.test(game.vpx) ? game.vpx : USAGE_VPX_UNKNOWN;
      // Une place reste toujours libre pour « inconnue » : les versions en trop s'y rangent sans dépasser la limite.
      const key = raw in d.vx || Object.keys(d.vx).length < USAGE_LIMITS.vpxVersions - 1 ? raw : USAGE_VPX_UNKNOWN;
      d.vx[key] = Math.min(USAGE_LIMITS.games, (d.vx[key] ?? 0) + 1);
    }
  }
  if (game.vr) noteUsageFunction(log, day, 'vr');
  if (game.puppack) noteUsageFunction(log, day, 'puppack');
}

/** Empreinte d'un profil pour compter les profils actifs du jour : salée localement, courte, jamais envoyée. */
export function usagePlayerMark(log: UsageLog, profileId: string): string {
  return crypto.createHash('sha256').update(`${log.salt}\n${profileId}`).digest('hex').slice(0, 8);
}

/** Coupe ou rétablit une option : ce qu'elle avait déjà compté localement est effacé quand on la coupe. */
export function setUsageOption(log: UsageLog, name: UsageOptionName, on: boolean): void {
  log.options[name] = on;
  if (on) return;
  if (name === 'tables') delete log.it;
  for (const d of Object.values(log.days)) {
    if (name === 'tables') {
      d.tb = {};
      d.gt = {};
      d.vx = {};
      log.live.tb = {};
    }
    if (name === 'technique') {
      d.u = 0;
      d.c = 0;
    }
    if (name === 'fonctions') d.fn = [];
  }
  if (name === 'fonctions') for (const w of Object.values(log.weeks)) w.fn = [];
}

/** Jours à envoyer : ceux qui sont finis (avant `today`), pas déjà partis, où la borne a servi. */
export function pendingUsageDays(log: UsageLog, today: string): string[] {
  return Object.keys(log.days)
    .sort()
    .filter((d) => d < today && !log.sent.includes(d) && (log.days[d]!.s > 0 || log.days[d]!.g > 0));
}

/** Le format du matériel que le service accepte : entre celui que tout service connaît et le plus récent. */
function hwFormatOf(format: number | undefined): number {
  return typeof format === 'number' && Number.isInteger(format) ? Math.min(USAGE_HW_FORMAT, Math.max(USAGE_HW_FORMAT_BASE, format)) : USAGE_HW_FORMAT_BASE;
}

function cleanHardware(hw: UsageHardware, format: number): UsageHardware {
  return {
    scr: Math.min(8, Math.max(1, Math.trunc(hw.scr) || 1)),
    mode: hw.mode === 'borne' ? 'borne' : 'bureau',
    vr: Boolean(hw.vr),
    ...(hw.gpu && hw.gpu.trim() ? { gpu: hw.gpu.replace(/[^\p{L}\p{N} ._()+-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, USAGE_LIMITS.gpu) } : {}),
    ...(hw.win && WINDOWS_VERSION.test(hw.win) ? { win: hw.win } : {}),
    lang: hw.lang === 'en' ? 'en' : 'fr',
    ...cleanHardwareExtra(hw, format),
  };
}

const clampInt = (v: unknown, max: number, min = 0) => Math.min(max, Math.max(min, Math.trunc(Number(v)) || 0));

/** Le complément du matériel : seulement des éléments de listes fermées et des nombres bornés ; ce qui n'est pas reconnu est omis (inconnu). */
function cleanHardwareExtra(hw: UsageHardware, format: number): Partial<UsageHardware> {
  const out: Partial<UsageHardware> = { ext: format };
  if (hw.plus) out.plus = true;
  // Une borne qui avait déjà envoyé le format 2 ne le renvoie pas : seul ce que le format courant ajoute part (écran du plateau).
  const prev = hw.plus && typeof hw.prev === 'number' && Number.isInteger(hw.prev) && hw.prev >= USAGE_HW_FORMAT_BASE && hw.prev < format ? hw.prev : undefined;
  if (prev !== undefined) out.prev = prev;
  if (format >= USAGE_HW_FORMAT_PLAYFIELD) {
    const pf = cleanUsagePlayfield(hw.pf);
    if (pf) out.pf = pf;
  }
  if (prev !== undefined) return out;
  if (Array.isArray(hw.brd)) out.brd = hw.brd.filter((c) => (USAGE_CARDS as readonly string[]).includes(c)).slice(0, USAGE_HW_LIMITS.cards).sort();
  if (hw.led && (USAGE_LED_CONTROLLERS as readonly string[]).includes(hw.led.c)) {
    out.led = hw.led.c === 'none' ? { c: 'none', st: 0, n: 0 } : { c: hw.led.c, st: clampInt(hw.led.st, USAGE_HW_LIMITS.strips), n: clampInt(hw.led.n, USAGE_HW_LIMITS.leds) };
  }
  if (typeof hw.btn === 'number' && Number.isFinite(hw.btn)) out.btn = clampInt(hw.btn, USAGE_HW_LIMITS.buttons);
  if (typeof hw.plg === 'boolean') out.plg = hw.plg;
  if (hw.snd && (USAGE_AUDIO_MODES as readonly string[]).includes(hw.snd.m)) out.snd = { m: hw.snd.m, o: clampInt(hw.snd.o, USAGE_HW_LIMITS.outputs, 1) };
  if (typeof hw.nud === 'boolean') out.nud = hw.nud;
  if (hw.tilt && (USAGE_TILT_MODES as readonly string[]).includes(hw.tilt)) out.tilt = hw.tilt;
  return out;
}

/** Le lot d'un jour (le dédoublonnage hebdomadaire se fait ici, d'après ce qui est déjà parti). */
function lotOf(log: UsageLog, date: string, d: UsageDay, weeksSeen: Map<string, Set<string>>, hardware: () => UsageHardware, hwDone: { sent: boolean }, hwFormat: number): UsageLot {
  const week = usageWeekOf(date);
  const first = !log.weeks[week] && !weeksSeen.has(week);
  const sentFns = new Set([...(log.weeks[week]?.fn ?? []), ...(weeksSeen.get(week) ?? [])]);
  const lot: UsageLot = {
    d: date,
    nw: log.fresh && date === log.since,
    ...(log.fresh ? { co: usageWeekOf(log.since) } : {}),
    wk: first,
    s: d.s,
    g: d.g,
    pl: d.players.length,
    sc: { ...d.sc },
    mn: { ...d.mn },
    ...(USAGE_VERSION.test(d.ver) ? { v: d.ver } : {}),
  };
  const op: UsageLotOptions = {};
  if (log.options.tables) {
    const tb: Record<string, [number, number]> = {};
    for (const [name, row] of Object.entries(d.tb)) tb[name] = [row.g, row.m];
    op.tb = tb;
    const gt: Record<string, [number, number]> = {};
    for (const [type, row] of Object.entries(d.gt)) gt[type] = [row.g, row.m];
    op.gt = gt;
    op.vx = { ...d.vx };
  }
  if (log.options.technique) op.tech = { u: d.u, c: d.c };
  // Le matériel part dans le premier lot de la semaine ; une borne qui n'a pas encore envoyé le format complété le renvoie une fois,
  // marqué « complément » pour que le service ne recompte pas la semaine (aucun lot de plus, aucune installation de plus).
  // Le format du matériel est celui que le service a dit accepter (hwFormat) : tant qu'il ne connaît que le précédent, rien de neuf ne part.
  // Une borne qui avait déjà envoyé le précédent n'en renvoie pas les champs (prev) : seul ce que le format courant ajoute part.
  if (log.options.materiel && first) {
    op.hw = cleanHardware(hardware(), hwFormat);
    hwDone.sent = true;
  } else if (log.options.materiel && !hwDone.sent && (log.hwv ?? 0) < hwFormat) {
    const prev = log.hwv ?? 0;
    op.hw = cleanHardware({ ...hardware(), plus: true, ...(prev >= USAGE_HW_FORMAT_BASE ? { prev } : {}) }, hwFormat);
    hwDone.sent = true;
  }
  if (log.options.fonctions) op.fn = d.fn.filter((f) => !sentFns.has(f)).sort();
  if (Object.keys(op).length) lot.op = op;
  weeksSeen.set(week, new Set([...sentFns, ...(op.fn ?? [])]));
  return lot;
}

/** L'envoi : un lot par jour fini non encore parti, ou undefined s'il n'y a rien de neuf. */
export function buildUsageBatch(log: UsageLog, ctx: { today: string; hardware: () => UsageHardware; hwFormat?: number }): UsageBatch | undefined {
  const pending = pendingUsageDays(log, ctx.today).slice(0, USAGE_BATCH_DAYS);
  if (!pending.length) return undefined;
  const weeksSeen = new Map<string, Set<string>>();
  const hwDone = { sent: false };
  // Sans format annoncé par le service : celui que tout service connaît (USAGE_HW_FORMAT_BASE), pour qu'aucun lot ne soit refusé.
  const hwFormat = hwFormatOf(ctx.hwFormat);
  return { v: USAGE_FORMAT, lots: pending.map((date) => lotOf(log, date, log.days[date]!, weeksSeen, ctx.hardware, hwDone, hwFormat)) };
}

/** Le service a rangé ces lots : leurs jours ne repartent plus, et la semaine garde ce qui a été déclaré. */
export function markUsageSent(log: UsageLog, batch: UsageBatch): void {
  for (const lot of batch.lots) {
    if (!log.sent.includes(lot.d)) log.sent.push(lot.d);
    const week = (log.weeks[usageWeekOf(lot.d)] ??= { fn: [] });
    for (const f of lot.op?.fn ?? []) if (!week.fn.includes(f)) week.fn.push(f);
    if (lot.op?.hw?.ext) log.hwv = Math.max(log.hwv ?? 0, lot.op.hw.ext);
  }
  log.sent.sort();
}

/** Retire ce qui est trop vieux : jours envoyés, semaines anciennes, et plafond des jours non envoyés. */
export function pruneUsageLog(log: UsageLog, today: string): void {
  for (const d of Object.keys(log.days)) if (log.sent.includes(d) && d < today) delete log.days[d];
  const all = Object.keys(log.days).sort();
  for (const d of all.slice(0, Math.max(0, all.length - USAGE_DAYS_KEPT))) delete log.days[d];
  const oldest = usageDayOf(new Date(`${today}T12:00:00`).getTime() - 120 * 86_400_000);
  log.sent = log.sent.filter((d) => d >= oldest);
  for (const w of Object.keys(log.weeks)) if (w < oldest) delete log.weeks[w];
}

// ─── Le direct ──────────────────────────────────────────────────────────────────────────────────

/**
 * Un envoi du direct. Aucun identifiant : seulement des différences depuis l'envoi précédent et des drapeaux
 * de première fois (jour, installation neuve). Même un envoi sans rien de neuf part : c'est le battement qui
 * dit « une borne tourne » (le service ne garde que son compte par minute et par pays).
 */
export interface UsageLiveEvent {
  v?: string;
  /** Cadence de battement de la borne, en minutes (15) : absent = l'ancienne cadence de 3 minutes. */
  p?: number;
  /** Premier envoi du jour local : l'installation est active aujourd'hui. */
  j?: 1;
  /** Installation neuve, annoncée une seule fois. */
  n?: 1;
  /** Lancements de l'OS, parties finies, profils distincts nouveaux. */
  s?: number;
  g?: number;
  pl?: number;
  /** Option « tables » : parties et minutes par table, en différence. */
  tb?: Record<string, [number, number]>;
  /** Socle : rubriques et menus ouverts (différence) ; option « fonctions » : fonctions utilisées pour la première fois aujourd'hui. */
  sc?: Record<string, number>;
  mn?: Record<string, number>;
  fn?: string[];
  /** Option « tables » : les tables installées (statistiques-tables.ts), au plus une fois par jour UTC, et de nouveau si la liste change. */
  it?: UsageInstalled;
}
export interface UsageLive {
  v: number;
  ev: UsageLiveEvent;
}

/** Ce que le direct a déjà envoyé aujourd'hui (à zéro si le jour a changé). */
function liveSentOf(log: UsageLog, today: string): UsageLiveSent {
  return log.live.day === today ? log.live : emptyUsageLive(today, log.live.n, log.live.jd);
}

/** L'envoi du direct : la différence entre ce que la borne a compté aujourd'hui et ce qui est déjà parti. */
/**
 * `today` est le jour local de la borne (les compteurs du jour) ; `utc` le jour UTC, celui où le service range l'envoi : le premier
 * envoi du jour (j) suit le jour UTC, sans quoi une installation pourrait compter deux fois dans un même jour UTC.
 */
export function buildUsageLive(log: UsageLog, ctx: { today: string; utc?: string; version: string; installed?: UsageInstalledTable[] }): UsageLive {
  const sent = liveSentOf(log, ctx.today);
  const d = log.days[ctx.today] ?? emptyUsageDay();
  const ev: UsageLiveEvent = { p: USAGE_LIVE_PERIOD_MIN };
  if (USAGE_VERSION.test(ctx.version)) ev.v = ctx.version;
  if (sent.jd !== (ctx.utc ?? ctx.today)) ev.j = 1;
  // Installation neuve : annoncée une fois, avec son premier envoi (jamais plus de nouvelles que d'actives), le jour de sa naissance ou le suivant.
  if (ev.j && log.fresh && !sent.n && Math.abs(Date.parse(`${log.since}T00:00:00Z`) - Date.parse(`${ctx.today}T00:00:00Z`)) <= 86_400_000) ev.n = 1;
  const s = Math.max(0, d.s - sent.s);
  const g = Math.max(0, d.g - sent.g);
  const pl = Math.max(0, d.players.length - sent.pl);
  if (s) ev.s = s;
  if (g) ev.g = g;
  if (pl) ev.pl = pl;
  if (log.options.tables) {
    const tb: Record<string, [number, number]> = {};
    for (const [name, row] of Object.entries(d.tb)) {
      const dg = Math.max(0, row.g - (sent.tb[name]?.[0] ?? 0));
      const dm = Math.max(0, row.m - (sent.tb[name]?.[1] ?? 0));
      if (dg || dm) tb[name] = [dg, dm];
    }
    if (Object.keys(tb).length) ev.tb = tb;
    // Les tables installées (undefined : pas encore connues). La clé du jour est gardée AVANT l'envoi : un renvoi (réponse perdue)
    // porte la même, et le service ne compte la borne qu'une fois ce jour-là.
    if (ctx.installed) {
      const utc = ctx.utc ?? ctx.today;
      if (log.it?.d !== utc) log.it = { d: utc, k: newUsageInstalledKey() };
      if (!log.it.no && log.it.h !== usageInstalledHash(ctx.installed)) ev.it = { k: log.it.k, l: ctx.installed };
    }
  }
  for (const field of ['sc', 'mn'] as const) {
    const diff: Record<string, number> = {};
    for (const [name, n] of Object.entries(d[field])) if (n > (sent[field][name] ?? 0)) diff[name] = n - (sent[field][name] ?? 0);
    if (Object.keys(diff).length) ev[field] = diff;
  }
  if (log.options.fonctions) {
    const fn = d.fn.filter((f) => !sent.fn.includes(f)).sort();
    if (fn.length) ev.fn = fn;
  }
  return { v: USAGE_FORMAT, ev };
}

/** Le service a reçu cet envoi : ce qu'il portait ne repart plus. */
export function markUsageLiveSent(log: UsageLog, live: UsageLive, today: string, utc = today): void {
  const before = liveSentOf(log, today);
  const sent: UsageLiveSent = { ...before, tb: { ...before.tb }, sc: { ...before.sc }, mn: { ...before.mn }, fn: [...before.fn] };
  if (live.ev.j) sent.jd = utc;
  if (live.ev.n) sent.n = true;
  sent.s += live.ev.s ?? 0;
  sent.g += live.ev.g ?? 0;
  sent.pl += live.ev.pl ?? 0;
  for (const [name, [g, m]] of Object.entries(live.ev.tb ?? {})) sent.tb[name] = [(sent.tb[name]?.[0] ?? 0) + g, (sent.tb[name]?.[1] ?? 0) + m];
  for (const [name, n] of Object.entries(live.ev.sc ?? {})) sent.sc[name] = (sent.sc[name] ?? 0) + n;
  for (const [name, n] of Object.entries(live.ev.mn ?? {})) sent.mn[name] = (sent.mn[name] ?? 0) + n;
  for (const f of live.ev.fn ?? []) if (!sent.fn.includes(f)) sent.fn.push(f);
  log.live = sent;
  if (live.ev.it && log.it?.k === live.ev.it.k) log.it.h = usageInstalledHash(live.ev.it.l);
}

/** Le service a refusé un envoi qui portait la liste des tables (service pas encore à jour) : elle ne repart plus ce jour UTC. */
export function refuseUsageInstalled(log: UsageLog, live: UsageLive): boolean {
  if (!live.ev.it || log.it?.k !== live.ev.it.k) return false;
  log.it.no = true;
  return true;
}

/** Vérifie qu'un envoi du direct ne contient que ce qui est permis : le service fait la même vérification. */
export function checkUsageLive(raw: unknown): { ok: true; live: UsageLive } | { ok: false; why: string } {
  const bad = (why: string) => ({ ok: false as const, why });
  const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const only = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
  const int = (v: unknown, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
  if (!isObj(raw) || !only(raw, ['v', 'ev']) || raw.v !== USAGE_FORMAT || !isObj(raw.ev)) return bad('forme');
  const ev = raw.ev;
  if (!only(ev, ['v', 'p', 'j', 'n', 's', 'g', 'pl', 'tb', 'sc', 'mn', 'fn', 'it'])) return bad('forme');
  if (ev.p !== undefined && ev.p !== USAGE_LIVE_PERIOD_MIN) return bad('cadence');
  if (ev.it !== undefined && !usageInstalledOk(ev.it)) return bad('installees');
  if (ev.v !== undefined && (typeof ev.v !== 'string' || !USAGE_VERSION.test(ev.v))) return bad('version');
  if ((ev.j !== undefined && ev.j !== 1) || (ev.n !== undefined && ev.n !== 1) || (ev.n && !ev.j)) return bad('drapeau');
  if ((ev.s !== undefined && !int(ev.s, USAGE_LIMITS.sessions)) || (ev.g !== undefined && !int(ev.g, USAGE_LIMITS.games)) || (ev.pl !== undefined && !int(ev.pl, USAGE_LIMITS.players))) return bad('compteur');
  if (ev.tb !== undefined) {
    if (!isObj(ev.tb) || Object.keys(ev.tb).length > USAGE_LIMITS.tables) return bad('tables');
    for (const [name, row] of Object.entries(ev.tb)) {
      if (usageTableName(name) !== name || !Array.isArray(row) || row.length !== 2 || !int(row[0], USAGE_LIMITS.games) || !int(row[1], USAGE_LIMITS.minutes)) return bad('tables');
    }
  }
  for (const [field, list] of [['sc', USAGE_SCREENS as readonly string[]], ['mn', USAGE_MENUS]] as const) {
    if (ev[field] === undefined) continue;
    if (!isObj(ev[field])) return bad(field);
    for (const [k, n] of Object.entries(ev[field] as Record<string, unknown>)) if (!list.includes(k) || !int(n, USAGE_LIMITS.counter)) return bad(field);
  }
  if (ev.fn !== undefined && (!Array.isArray(ev.fn) || ev.fn.length > USAGE_FUNCTIONS.length || new Set(ev.fn).size !== ev.fn.length || ev.fn.some((f) => typeof f !== 'string' || !(USAGE_FUNCTIONS as readonly string[]).includes(f)))) return bad('fonctions');
  return { ok: true, live: raw as unknown as UsageLive };
}

/** Le complément du matériel : les mêmes contrôles côté service (statistiques.mjs). */
function validHardwareExtra(
  hw: Record<string, unknown>,
  int: (v: unknown, max: number) => boolean,
  isObj: (v: unknown) => v is Record<string, unknown>,
  only: (o: Record<string, unknown>, keys: string[]) => boolean,
): boolean {
  if (hw.ext !== undefined && (typeof hw.ext !== 'number' || !Number.isInteger(hw.ext) || hw.ext < USAGE_HW_FORMAT_BASE || hw.ext > USAGE_HW_FORMAT)) return false;
  const extra = ['plus', 'prev', 'pf', 'brd', 'led', 'btn', 'plg', 'snd', 'nud', 'tilt'].some((k) => hw[k] !== undefined);
  if (extra && hw.ext === undefined) return false;
  if (hw.plus !== undefined && hw.plus !== true) return false;
  // Un complément d'une borne qui avait déjà envoyé un format plus ancien : seul ce que le format courant ajoute part.
  if (hw.prev !== undefined && (hw.plus !== true || typeof hw.prev !== 'number' || !Number.isInteger(hw.prev) || hw.prev < USAGE_HW_FORMAT_BASE || hw.prev >= (hw.ext as number))) return false;
  if (hw.pf !== undefined && ((hw.ext as number) < USAGE_HW_FORMAT_PLAYFIELD || !validUsagePlayfield(hw.pf))) return false;
  if (hw.brd !== undefined && (!Array.isArray(hw.brd) || hw.brd.length > USAGE_HW_LIMITS.cards || hw.brd.some((c) => !(USAGE_CARDS as readonly string[]).includes(c as string)))) return false;
  if (hw.led !== undefined) {
    const led = hw.led;
    if (!isObj(led) || !only(led, ['c', 'st', 'n']) || !(USAGE_LED_CONTROLLERS as readonly string[]).includes(led.c as string)) return false;
    if (!int(led.st, USAGE_HW_LIMITS.strips) || !int(led.n, USAGE_HW_LIMITS.leds)) return false;
  }
  if (hw.btn !== undefined && !int(hw.btn, USAGE_HW_LIMITS.buttons)) return false;
  if ((hw.plg !== undefined && typeof hw.plg !== 'boolean') || (hw.nud !== undefined && typeof hw.nud !== 'boolean')) return false;
  if (hw.snd !== undefined) {
    const snd = hw.snd;
    if (!isObj(snd) || !only(snd, ['m', 'o']) || !(USAGE_AUDIO_MODES as readonly string[]).includes(snd.m as string) || !int(snd.o, USAGE_HW_LIMITS.outputs) || snd.o === 0) return false;
  }
  if (hw.tilt !== undefined && !(USAGE_TILT_MODES as readonly string[]).includes(hw.tilt as string)) return false;
  return true;
}

/** Vérifie qu'un lot ne contient que ce qui est permis : le service fait la même vérification. */
export function checkUsageBatch(raw: unknown): { ok: true; batch: UsageBatch } | { ok: false; why: string } {
  const bad = (why: string) => ({ ok: false as const, why });
  const only = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
  const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const int = (v: unknown, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
  if (!isObj(raw) || !only(raw, ['v', 'lots']) || raw.v !== USAGE_FORMAT) return bad('forme');
  if (!Array.isArray(raw.lots) || !raw.lots.length || raw.lots.length > USAGE_BATCH_DAYS) return bad('lots');
  const seen = new Set<string>();
  for (const lot of raw.lots) {
    if (!isObj(lot) || !only(lot, ['d', 'nw', 'co', 'wk', 's', 'g', 'pl', 'sc', 'mn', 'v', 'op'])) return bad('lot');
    if (lot.v !== undefined && (typeof lot.v !== 'string' || !USAGE_VERSION.test(lot.v))) return bad('version');
    if (typeof lot.d !== 'string' || !USAGE_DAY.test(lot.d) || seen.has(lot.d)) return bad('lot');
    seen.add(lot.d);
    if (typeof lot.nw !== 'boolean' || typeof lot.wk !== 'boolean') return bad('lot');
    if (lot.co !== undefined && (typeof lot.co !== 'string' || !USAGE_DAY.test(lot.co) || usageWeekOf(lot.co) !== lot.co)) return bad('cohorte');
    if (lot.nw && lot.co === undefined) return bad('cohorte');
    if (!int(lot.s, USAGE_LIMITS.sessions) || !int(lot.g, USAGE_LIMITS.games) || !int(lot.pl, USAGE_LIMITS.players)) return bad('compteur');
    for (const [field, list] of [['sc', USAGE_SCREENS as readonly string[]], ['mn', USAGE_MENUS]] as const) {
      const map = lot[field];
      if (!isObj(map)) return bad(field);
      for (const [k, n] of Object.entries(map)) if (!list.includes(k) || !int(n, USAGE_LIMITS.counter)) return bad(field);
    }
    if (lot.op === undefined) continue;
    const op = lot.op;
    if (!isObj(op) || !only(op, ['tb', 'gt', 'vx', 'tech', 'hw', 'fn'])) return bad('options');
    if (op.tb !== undefined) {
      if (!isObj(op.tb) || Object.keys(op.tb).length > USAGE_LIMITS.tables) return bad('tables');
      for (const [name, row] of Object.entries(op.tb)) {
        if (usageTableName(name) !== name || !Array.isArray(row) || row.length !== 2 || !int(row[0], USAGE_LIMITS.games) || !int(row[1], USAGE_LIMITS.minutes)) return bad('tables');
      }
    }
    if (op.gt !== undefined) {
      if (!isObj(op.gt) || Object.keys(op.gt).length > USAGE_GAME_TYPES.length) return bad('types');
      for (const [type, row] of Object.entries(op.gt)) {
        if (!(USAGE_GAME_TYPES as readonly string[]).includes(type) || !Array.isArray(row) || row.length !== 2 || !int(row[0], USAGE_LIMITS.games) || !int(row[1], USAGE_LIMITS.minutes)) return bad('types');
      }
    }
    if (op.vx !== undefined) {
      if (!isObj(op.vx) || Object.keys(op.vx).length > USAGE_LIMITS.vpxVersions) return bad('versions VPX');
      for (const [version, n] of Object.entries(op.vx)) if (!(USAGE_VPX_VERSION.test(version) || version === USAGE_VPX_UNKNOWN) || !int(n, USAGE_LIMITS.games)) return bad('versions VPX');
    }
    if (op.tech !== undefined) {
      const t = op.tech;
      if (!isObj(t) || !only(t, ['u', 'c']) || !int(t.u, USAGE_LIMITS.updates) || !int(t.c, USAGE_LIMITS.games)) return bad('technique');
    }
    if (op.hw !== undefined) {
      const hw = op.hw;
      if (!isObj(hw) || !only(hw, ['scr', 'mode', 'vr', 'gpu', 'win', 'lang', 'ext', 'plus', 'prev', 'pf', 'brd', 'led', 'btn', 'plg', 'snd', 'nud', 'tilt'])) return bad('matériel'); // i18n-ignore : motif de refus interne
      if (!validHardwareExtra(hw, int, isObj, only)) return bad('matériel'); // i18n-ignore : motif de refus interne
      if (!int(hw.scr, 8) || (hw.mode !== 'borne' && hw.mode !== 'bureau') || typeof hw.vr !== 'boolean' || (hw.lang !== 'fr' && hw.lang !== 'en')) return bad('matériel'); // i18n-ignore : motif de refus interne
      if (hw.gpu !== undefined && (typeof hw.gpu !== 'string' || hw.gpu.length > USAGE_LIMITS.gpu || !/^[\p{L}\p{N} ._()+-]*$/u.test(hw.gpu))) return bad('matériel'); // i18n-ignore : motif de refus interne
      if (hw.win !== undefined && (typeof hw.win !== 'string' || !WINDOWS_VERSION.test(hw.win))) return bad('matériel'); // i18n-ignore : motif de refus interne
    }
    if (op.fn !== undefined && (!Array.isArray(op.fn) || op.fn.length > USAGE_FUNCTIONS.length || new Set(op.fn).size !== op.fn.length || op.fn.some((f) => typeof f !== 'string' || !(USAGE_FUNCTIONS as readonly string[]).includes(f)))) return bad('fonctions');
  }
  return { ok: true, batch: raw as unknown as UsageBatch };
}
