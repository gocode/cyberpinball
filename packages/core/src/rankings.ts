// Classements national et mondial (décisions du 09/11/2026) : les scores de toutes les bornes, sur
// la même version d'une table, sans serveur. Chaque score part signé par la clé du joueur (Ed25519,
// sharing.ts) et passe de borne en borne comme les profils de l'annuaire (social.ts) : au bonjour,
// une part de ce que la borne connaît ; à chaque partie, le nouveau score à toutes les bornes reliées,
// qui le relaient à leur tour s'il leur était inconnu.
//
// Ce qui se compare : la même version exacte de la table (boardKey, groupboard.ts : même .vpx, même
// script joué) et le même nombre de billes par partie ; sinon, deux classements à part. Ce qui part :
// seulement un score relevé par Cyber Pinball (mémoire de la ROM, tableau de la table, partie en
// direct : `how`), jamais un score saisi ; jamais une partie du mode invité. Une signature prouve
// qui annonce le score, pas qu'il est honnête : un score aberrant se masque sur la borne (`hidden`),
// celui d'un joueur ou tous les siens.
//
// Chaque borne ne garde que de quoi montrer les classements : pour chaque joueur et chaque version,
// son meilleur score de toujours, de l'année, de la semaine et du jour ; puis, par période, les
// meilleurs joueurs du monde et de chaque pays. Tenu dans <données>\classements.json.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { isAvatarHash } from './avatar';
import { isBallCount } from './ballcount';
import { isScore } from './score';
import { isRevokedScore } from './segscore-purge';
import { inPeriod, SCORE_PERIODS, type PlayedSource, type ScorePeriod } from './scoreboard';
import { isPlayerPublicKey, signText, verifyText, type PlayerKey } from './sharing';
import { normalizeName, type PresenceTable } from './social';
import { t } from './i18n';
import { vpsKey } from './vps';
import { readKeptJson } from './store';

export const RANKINGS_FILE = 'classements.json';
export const RANKINGS_VERSION = 1;
/** Scores envoyés au plus dans un message (au bonjour, ou relayés). */
export const RANKINGS_BATCH = 200;
/** Joueurs gardés par version et par période, dans le monde ; et dans chaque pays. */
const KEEP_WORLD = 100;
const KEEP_COUNTRY = 25;
/** Scores gardés au plus, toutes versions confondues. */
const KEEP_MAX = 20_000;
/**
 * Lignes d'un classement, la mienne comprise quand je suis plus loin : avec les onglets, ma place et
 * la note sous le tableau, tout tient sur un écran 16:9 sans défiler.
 */
export const RANKING_LINES = 9;

/** Portées d'un classement : cette borne (scoreboard.ts), les amis, le pays, le monde. */
export const RANKING_SCOPES = ['cabinet', 'friends', 'country', 'world'] as const;
export type RankingScope = (typeof RANKING_SCOPES)[number];

export interface RankedScore {
  /** Clé publique du joueur : il signe. */
  key: string;
  /** Son nom le jour du score. */
  name: string;
  /** Pays déclaré (ISO 3166-1 alpha-2, « FR ») ; absent : classement mondial seulement. */
  country?: string;
  /** Version exacte de la table (boardKey). */
  board: string;
  /** Billes par partie, quand la borne le sait. */
  balls?: number;
  /** La table, telle qu'on la montre (titre, fabricant, année, VPS). */
  table: PresenceTable;
  score: number;
  /** Fin de la partie (ISO). */
  at: string;
  how: PlayedSource;
  /**
   * Empreinte de l'avatar du joueur ce jour-là (avatar.ts) ; absente : ses initiales. L'image se
   * demande à sa borne, ou à une borne qui l'a déjà : l'empreinte la contrôle (décidé le 10/11/2026).
   */
  avatar?: string;
  /** XP du joueur ce jour-là (levels.ts) : son niveau dans les tableaux ; absents d'un score d'avant les niveaux. */
  xp?: number;
  sig: string;
}

export interface RankingStore {
  v: number;
  scores: RankedScore[];
  /** Masqués sur cette borne : un score (`s:<id>`) ou tous ceux d'un joueur (`k:<clé>`). */
  hidden: string[];
}

export const emptyRankings = (): RankingStore => ({ v: RANKINGS_VERSION, scores: [], hidden: [] });
export const rankingsFile = (dataDir: string) => path.join(dataDir, RANKINGS_FILE);

// ---------------------------------------------------------------------------
// Signer, vérifier

const isIso = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
const isBoard = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}:([0-9a-f]{64})?$/.test(v);
export const isCountry = (v: unknown): v is string => typeof v === 'string' && /^[A-Z]{2}$/.test(v);
const SOURCES: readonly PlayedSource[] = ['rom', 'record', 'live'];

/** Ce que couvre la signature : tout le score, dans un ordre fixe. */
function signedText(s: Omit<RankedScore, 'sig'>): string {
  // L'avatar n'entre au texte que s'il y en a un : les scores d'avant les avatars se vérifient toujours.
  return JSON.stringify({ app: 'cyberpinball', kind: 'score', key: s.key, name: s.name, country: s.country ?? null, board: s.board, balls: s.balls ?? null, title: s.table.title, score: s.score, at: s.at, how: s.how, ...(s.avatar ? { avatar: s.avatar } : {}), ...(s.xp !== undefined ? { xp: s.xp } : {}) });
}

/** Identité d'un score : un même score relayé dix fois n'entre qu'une fois. */
export const rankedId = (s: Pick<RankedScore, 'key' | 'board' | 'at' | 'score'>) => `${s.key.slice(0, 16)}:${s.board.slice(0, 16)}:${s.at}:${s.score}`;

export function signScore(key: PlayerKey, fields: Omit<RankedScore, 'key' | 'sig'>): RankedScore {
  const s = { ...fields, key: key.publicKey };
  return { ...s, sig: signText(signedText(s), key) };
}

function parseTable(raw: unknown): PresenceTable | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.title !== 'string' || !r.title || r.title.length > 120 || /[\x00-\x1f]/.test(r.title)) return undefined;
  const manufacturer = typeof r.manufacturer === 'string' && r.manufacturer.length <= 60 && !/[\x00-\x1f]/.test(r.manufacturer) ? r.manufacturer : undefined;
  const year = typeof r.year === 'number' && Number.isInteger(r.year) && r.year >= 1900 && r.year <= 2200 ? r.year : undefined;
  const vpsId = typeof r.vpsId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.vpsId) ? r.vpsId : undefined;
  // Non signé (signedText ne le couvre pas) : il ne sert qu'à ranger le score dans le bon jeu.
  const engine = r.engine === 'futurepinball' ? ('futurepinball' as const) : undefined;
  return { title: r.title, ...(manufacturer ? { manufacturer } : {}), ...(year ? { year } : {}), ...(vpsId ? { vpsId } : {}), ...(engine ? { engine } : {}) };
}

/** Un score reçu, vérifié champ par champ puis par sa signature ; undefined : laissé de côté. */
export function verifyScore(raw: unknown, now = new Date()): RankedScore | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const name = normalizeName(r.name);
  const table = parseTable(r.table);
  if (!isPlayerPublicKey(r.key) || !name || name !== r.name || !table || !isBoard(r.board) || !isIso(r.at) || typeof r.sig !== 'string') return undefined;
  if (!isScore(r.score) || !SOURCES.includes(r.how as PlayedSource)) return undefined;
  if (r.country !== undefined && !isCountry(r.country)) return undefined;
  if (r.balls !== undefined && !isBallCount(r.balls)) return undefined;
  if (r.avatar !== undefined && !isAvatarHash(r.avatar)) return undefined;
  if (r.xp !== undefined && (typeof r.xp !== 'number' || !Number.isInteger(r.xp) || r.xp < 0 || r.xp > 100_000_000)) return undefined;
  // Pas de score venu du futur (horloge d'une borne déréglée) ; dix minutes de tolérance.
  if (Date.parse(r.at) > now.getTime() + 10 * 60_000) return undefined;
  const s: Omit<RankedScore, 'sig'> = {
    key: r.key,
    name,
    ...(r.country ? { country: r.country as string } : {}),
    board: r.board,
    ...(r.balls ? { balls: r.balls as number } : {}),
    table,
    score: r.score,
    at: r.at,
    how: r.how as PlayedSource,
    ...(r.avatar ? { avatar: r.avatar as string } : {}),
    ...(r.xp !== undefined ? { xp: r.xp as number } : {}),
  };
  return verifyText(signedText(s), r.sig, r.key) ? { ...s, sig: r.sig } : undefined;
}

// ---------------------------------------------------------------------------
// Garder

const group = (s: Pick<RankedScore, 'board' | 'balls'>) => `${s.board}|${s.balls ?? ''}`;
const better = (a: RankedScore, b: RankedScore) => b.score - a.score || Date.parse(a.at) - Date.parse(b.at);

/** Meilleur score de chaque joueur pendant la période, du meilleur au moins bon. */
function bestPerPlayer(scores: readonly RankedScore[], period: ScorePeriod, now: Date): RankedScore[] {
  const best = new Map<string, RankedScore>();
  for (const s of scores) {
    if (!inPeriod(s.at, period, now)) continue;
    const known = best.get(s.key);
    if (!known || better(s, known) < 0) best.set(s.key, s);
  }
  return [...best.values()].sort(better);
}

/**
 * Ce que la borne garde : pour chaque version et chaque période, le meilleur score de chaque joueur
 * parmi les KEEP_WORLD premiers du monde et les KEEP_COUNTRY premiers de chaque pays ; tous ceux de
 * `me` (les siens). Le reste sort.
 */
export function pruneRankings(scores: readonly RankedScore[], me: string | undefined, now = new Date()): RankedScore[] {
  const groups = new Map<string, RankedScore[]>();
  for (const s of scores) {
    const list = groups.get(group(s));
    if (list) list.push(s);
    else groups.set(group(s), [s]);
  }
  const keep = new Set<RankedScore>();
  for (const list of groups.values()) {
    for (const period of SCORE_PERIODS) {
      const best = bestPerPlayer(list, period, now);
      best.slice(0, KEEP_WORLD).forEach((s) => keep.add(s));
      const countries = new Map<string, number>();
      for (const s of best) {
        if (!s.country) continue;
        const n = countries.get(s.country) ?? 0;
        if (n < KEEP_COUNTRY) keep.add(s);
        countries.set(s.country, n + 1);
      }
    }
    for (const s of list) if (s.key === me && inPeriod(s.at, 'year', now)) keep.add(s);
  }
  return [...keep].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, KEEP_MAX);
}

/**
 * Scores reçus (déjà vérifiés) ajoutés au classement, une seule fois chacun ; rend ceux qui sont
 * nouveaux et gardés : ce que la borne relaie à son tour.
 */
export function mergeRankings(store: RankingStore, incoming: readonly RankedScore[], me: string | undefined, now = new Date()): RankedScore[] {
  if (store.v !== RANKINGS_VERSION) return [];
  const known = new Set(store.scores.map(rankedId));
  // Les faux scores prouvés des afficheurs sont refusés : une borne pas à jour les relaie encore.
  const fresh = incoming.filter((s) => !isRevokedScore(s) && !known.has(rankedId(s)) && known.add(rankedId(s)));
  if (!fresh.length) return [];
  store.scores = pruneRankings([...store.scores, ...fresh], me, now);
  const kept = new Set(store.scores);
  return fresh.filter((s) => kept.has(s));
}

/** Une part de ce que connaît la borne, pour le bonjour : les siens d'abord, puis les plus récents. */
export function rankingsSample(store: RankingStore, me: string | undefined): RankedScore[] {
  const own = store.scores.filter((s) => s.key === me);
  return [...own, ...store.scores.filter((s) => s.key !== me)].slice(0, RANKINGS_BATCH);
}

/**
 * Avatar de chaque joueur classé : celui de son score le plus récent (un avatar retiré ne revient
 * pas d'un vieux score). Clé -> empreinte, ou undefined : ses initiales.
 */
export function rankingAvatars(store: Pick<RankingStore, 'scores'>): Map<string, string | undefined> {
  return derived(store.scores).avatars;
}

/**
 * Ce qu'on tire de tous les scores et que chaque classement relit : l'avatar et l'XP de chaque joueur, les
 * scores de chaque version. Gardé tant que le tableau de scores est le même et garde sa taille (13/12/2026 :
 * l'écran des tables calculait le classement de chacune de ses 1 400 tables, et chaque calcul reparcourait
 * les 3 500 scores de la borne pour ces deux cartes : 20 s de processus principal bloqué). Un tableau
 * remplacé (mergeRankings, forget) ou allongé repart de zéro. Les cartes rendues ne se modifient pas.
 */
interface Derived {
  count: number;
  avatars: Map<string, string | undefined>;
  levels: Map<string, { xp?: number; since: string }>;
  groups: Map<string, RankedScore[]>;
}
const derivedOf = new WeakMap<readonly RankedScore[], Derived>();

function derived(scores: readonly RankedScore[]): Derived {
  const known = derivedOf.get(scores);
  if (known && known.count === scores.length) return known;
  const latest = new Map<string, { s: RankedScore; at: number }>();
  const levels = new Map<string, { xp?: number; since: string; sinceAt: number }>();
  const groups = new Map<string, RankedScore[]>();
  for (const s of scores) {
    const at = Date.parse(s.at);
    const last = latest.get(s.key);
    if (!last || at > last.at) latest.set(s.key, { s, at });
    const lv = levels.get(s.key);
    const xp = Math.max(lv?.xp ?? -1, s.xp ?? -1);
    const older = lv && lv.sinceAt <= at;
    levels.set(s.key, { ...(xp >= 0 ? { xp } : {}), since: older ? lv.since : s.at, sinceAt: older ? lv.sinceAt : at });
    const g = group(s);
    const list = groups.get(g);
    if (list) list.push(s);
    else groups.set(g, [s]);
  }
  const out: Derived = {
    count: scores.length,
    avatars: new Map([...latest].map(([key, { s }]) => [key, s.avatar])),
    levels: new Map([...levels].map(([key, { xp, since }]) => [key, { ...(xp !== undefined ? { xp } : {}), since }])),
    groups,
  };
  derivedOf.set(scores, out);
  return out;
}

/**
 * XP de chaque joueur classé (le plus grand vu : un niveau ne baisse jamais) et la date de son plus
 * ancien score gardé, pour juger sa vraisemblance (levels.ts, shownLevel).
 */
export function rankingLevels(store: Pick<RankingStore, 'scores'>): Map<string, { xp?: number; since: string }> {
  return derived(store.scores).levels;
}

export const isHidden = (store: Pick<RankingStore, 'hidden'>, s: RankedScore) => store.hidden.includes(`s:${rankedId(s)}`) || store.hidden.includes(`k:${s.key}`);

// ---------------------------------------------------------------------------
// Lire un classement

export interface RankingLine {
  rank: number;
  key: string;
  name: string;
  country?: string;
  score: number;
  at: string;
  how: PlayedSource;
  id: string;
  /** Le joueur de cette borne. */
  mine?: true;
  /** Ses XP (rankingLevels) et la date de son plus ancien score gardé. */
  xp?: number;
  since?: string;
  /** Sa place exacte n'est pas connue : au-delà de cette place (la borne ne garde que le haut du classement). */
  beyond?: number;
  /** Empreinte de son avatar (rankingAvatars) ; absente : ses initiales. */
  avatar?: string;
}

/** Où se trouve le joueur de la borne dans un classement. */
export interface RankingPosition {
  /** Sa place parmi les scores connus ; exacte seulement si `beyond` est absent. */
  rank: number;
  /** Au-delà de cette place : la borne ne garde pas assez de scores pour la dire exactement. */
  beyond?: number;
}

export interface RankingQuery {
  board: string;
  balls?: number;
  period: ScorePeriod;
  scope: Exclude<RankingScope, 'cabinet'>;
  /** Pays du classement national. */
  country?: string;
  /** Amis (clés), pour la portée « Amis ». */
  friends?: ReadonlySet<string>;
  me?: string;
  limit?: number;
}

/** Le classement d'une version de table : le meilleur score de chaque joueur pendant la période, masqués exclus. */
export function rankingBoard(store: RankingStore, q: RankingQuery, now = new Date()): { lines: RankingLine[]; players: number; me?: RankingPosition; complete: boolean } {
  const hidden = store.hidden.length ? new Set(store.hidden) : undefined;
  const list = (derived(store.scores).groups.get(group({ board: q.board, balls: q.balls })) ?? []).filter((s) => !hidden || !(hidden.has(`s:${rankedId(s)}`) || hidden.has(`k:${s.key}`)));
  const scoped = list.filter((s) => (q.scope === 'country' ? !!q.country && s.country === q.country : q.scope === 'friends' ? s.key === q.me || !!q.friends?.has(s.key) : true));
  const best = bestPerPlayer(scoped, q.period, now);
  const { avatars, levels } = derived(store.scores);
  // `best` est trié du meilleur score au moins bon : la place est celle du premier score égal.
  const placeOf = (i: number) => {
    let first = i;
    while (first > 0 && best[first - 1]!.score === best[i]!.score) first--;
    return first + 1;
  };
  const avatarOf = (key: string) => {
    const hash = avatars.get(key);
    const level = levels.get(key);
    return { ...(hash ? { avatar: hash } : {}), ...(level?.xp !== undefined ? { xp: level.xp, since: level.since } : {}) };
  };
  const limit = q.limit ?? RANKING_LINES;
  // Plus loin que les premières lignes : la dernière laisse la place à la mienne.
  const far = q.me ? best.findIndex((s) => s.key === q.me) >= limit : false;
  const lines = best.slice(0, far ? Math.max(0, limit - 1) : limit).map((s, i) => ({
    rank: placeOf(i),
    key: s.key,
    name: s.name,
    ...(s.country ? { country: s.country } : {}),
    score: s.score,
    at: s.at,
    how: s.how,
    id: rankedId(s),
    ...(s.key === q.me ? { mine: true as const } : {}),
    ...avatarOf(s.key),
  }));
  // La borne garde les KEEP_WORLD premiers du monde et les KEEP_COUNTRY premiers de chaque pays :
  // au-delà, des joueurs mieux placés peuvent lui manquer, une place plus loin n'est pas sûre.
  const depth = q.scope === 'world' ? KEEP_WORLD : q.scope === 'country' ? KEEP_COUNTRY : undefined;
  const mine = q.me ? best.findIndex((s) => s.key === q.me) : -1;
  let me: RankingPosition | undefined;
  if (mine >= 0) {
    const s = best[mine]!;
    const rank = placeOf(mine);
    me = depth !== undefined && rank > depth ? { rank, beyond: depth } : { rank };
    // Hors des premières lignes : sa ligne quand même, en fin de tableau.
    if (mine >= lines.length) lines.push({ rank, key: s.key, name: s.name, ...(s.country ? { country: s.country } : {}), score: s.score, at: s.at, how: s.how, id: rankedId(s), mine: true, ...(me.beyond ? { beyond: me.beyond } : {}), ...avatarOf(s.key) });
  }
  return { lines, players: best.length, ...(me ? { me } : {}), complete: depth === undefined || best.length < depth };
}

/** Joueurs classés pendant une période (pour l'onglet). */
export function rankingPlayers(store: RankingStore, q: Omit<RankingQuery, 'limit'>, now = new Date()): number {
  return rankingBoard(store, { ...q, limit: 0 }, now).players;
}

// ---------------------------------------------------------------------------
// Classement par jeu (13/12/2026) : l'affichage des scores de l'Arène
//
// La version exacte éparpille les joueurs (deux tiers des classements n'en avaient qu'un). L'Arène
// montre donc par défaut un classement par JEU et par nombre de billes, toutes versions réunies, la
// version de chacun signalée quand elle n'est pas la mienne ; « Ma version » revient au strict.
// Affichage seulement : XP, badges, défis, dépassements, fin de partie et tables du jour lisent
// toujours rankingBoard, sur la version exacte.

const titleKey = (table: PresenceTable) => `${table.engine === 'futurepinball' ? 'fp|' : ''}${vpsKey(table.title) || table.title.toLowerCase()}|${table.year ?? ''}`;

/**
 * La clé du jeu d'un identifiant VPS (« v:<id> »). Future Pinball a son propre jeu, à part de celui de
 * VPX : une même table ne classe pas ses joueurs FP et VPX ensemble (physiques et fins de partie différentes).
 */
export const vpsGameKey = (vpsId: string, engine?: PresenceTable['engine']) => `${engine === 'futurepinball' ? 'f' : ''}v:${vpsId}`;

/**
 * Les scores réunis par jeu : l'identifiant VPS ; sans lui, le titre et l'année. Un score sans
 * identifiant ne rejoint un jeu identifié que si l'année est connue et qu'un seul identifiant porte
 * ce titre cette année-là : au moindre doute, il reste à part.
 */
export function rankingGames(store: Pick<RankingStore, 'scores'>): Map<string, RankedScore[]> {
  const ids = new Map<string, Set<string>>();
  for (const s of store.scores) {
    if (!s.table.vpsId || !s.table.year) continue;
    const key = titleKey(s.table);
    ids.set(key, (ids.get(key) ?? new Set()).add(s.table.vpsId));
  }
  const games = new Map<string, RankedScore[]>();
  for (const s of store.scores) {
    const title = titleKey(s.table);
    const claimed = ids.get(title);
    const id = s.table.vpsId ?? (claimed?.size === 1 ? [...claimed][0] : undefined);
    const key = id ? vpsGameKey(id, s.table.engine) : `t:${title}`;
    const list = games.get(key);
    if (list) list.push(s);
    else games.set(key, [s]);
  }
  return games;
}

/**
 * Billes d'un jeu quand un score ne les dit pas : celles que déclarent le plus de joueurs de ce jeu
 * (3 à égalité). Personne n'en déclare : undefined, tous ensemble.
 */
export function gameBalls(scores: readonly RankedScore[]): number | undefined {
  const players = new Map<number, Set<string>>();
  for (const s of scores) if (s.balls !== undefined) players.set(s.balls, (players.get(s.balls) ?? new Set()).add(s.key));
  return [...players].sort((a, b) => b[1].size - a[1].size || Math.abs(a[0] - 3) - Math.abs(b[0] - 3))[0]?.[0];
}

export interface GameLine extends RankingLine {
  board: string;
  /** Sa version n'est pas la mienne. */
  otherVersion?: true;
  /** Sa place n'est pas sûre : sous ce score, la borne ne garde pas tous les joueurs d'une des versions. */
  unsure?: true;
}

export interface GameQuery {
  /** Billes par partie du classement. */
  balls?: number;
  period: ScorePeriod;
  scope: Exclude<RankingScope, 'cabinet'>;
  country?: string;
  friends?: ReadonlySet<string>;
  me?: string;
  /** Ma version de la table : les autres sont signalées. */
  version?: string;
  /** « Ma version » : elle seule. */
  versionOnly?: boolean;
  /** Joueurs bloqués : hors des lignes, mais leurs scores gardés comptent pour savoir où la liste est coupée. */
  blocked?: ReadonlySet<string>;
}

export interface GameBoard {
  /** Tous les joueurs connus, du meilleur au moins bon. */
  lines: GameLine[];
  /** Ma ligne dans `lines`. */
  mine?: number;
}

/** Le classement d'un jeu (`scores` : une entrée de rankingGames). */
export function gameBoard(store: RankingStore, scores: readonly RankedScore[], q: GameQuery, now = new Date(), faces = { avatars: rankingAvatars(store), levels: rankingLevels(store) }): GameBoard {
  const fallback = gameBalls(scores);
  const list = scores.filter((s) => (s.balls ?? fallback) === q.balls && (!q.versionOnly || s.board === q.version));
  const inScope = (s: RankedScore) => (q.scope === 'country' ? !!q.country && s.country === q.country : q.scope === 'friends' ? s.key === q.me || !!q.friends?.has(s.key) : true);
  // Sous le dernier score gardé d'une version pleine (KEEP_WORLD, ou KEEP_COUNTRY pour un pays), des
  // joueurs mieux placés peuvent manquer : la place n'est plus sûre.
  const depth = q.scope === 'country' ? KEEP_COUNTRY : KEEP_WORLD;
  const groups = new Map<string, RankedScore[]>();
  for (const s of list) if (q.scope !== 'country' || s.country === q.country) groups.set(group(s), [...(groups.get(group(s)) ?? []), s]);
  let cut = 0;
  for (const g of groups.values()) {
    const last = bestPerPlayer(g, q.period, now)[depth - 1];
    if (last) cut = Math.max(cut, last.score);
  }
  const best = bestPerPlayer(list.filter((s) => inScope(s) && !isHidden(store, s) && !q.blocked?.has(s.key)), q.period, now);
  let rank = 0;
  const lines = best.map((s, i): GameLine => {
    if (!i || s.score < best[i - 1]!.score) rank = i + 1;
    const hash = faces.avatars.get(s.key);
    const level = faces.levels.get(s.key);
    return {
      rank,
      key: s.key,
      name: s.name,
      ...(s.country ? { country: s.country } : {}),
      score: s.score,
      at: s.at,
      how: s.how,
      id: rankedId(s),
      board: s.board,
      ...(s.key === q.me ? { mine: true as const } : {}),
      ...(q.version && s.board !== q.version ? { otherVersion: true as const } : {}),
      ...(s.score < cut ? { unsure: true as const } : {}),
      ...(hash ? { avatar: hash } : {}),
      ...(level?.xp !== undefined ? { xp: level.xp, since: level.since } : {}),
    };
  });
  const mine = lines.findIndex((l) => l.mine);
  return { lines, ...(mine >= 0 ? { mine } : {}) };
}

/**
 * La place la plus facile à prendre : la part de score qui manque pour rejoindre celui juste
 * au-dessus. Premier, seul ou place incertaine : rien à prendre (Infinity).
 */
export function ladderReach(board: GameBoard): number {
  if (board.mine === undefined) return Infinity;
  const me = board.lines[board.mine]!;
  if (me.rank === 1 || me.unsure) return Infinity;
  const above = [...board.lines.slice(0, board.mine)].reverse().find((l) => l.score > me.score);
  return above ? (above.score - me.score) / above.score : Infinity;
}

// ---------------------------------------------------------------------------
// Pays

/**
 * Les pays et territoires d'aujourd'hui (ISO 3166-1, plus le Kosovo et les régions qu'ICU nomme à
 * part : Ascension, Tristan da Cunha, Ceuta et Melilla, Canaries, Diego Garcia, Clipperton). Chacun
 * a son drapeau dans app/renderer/drapeaux (`<code>.svg`, de flag-icons, licence MIT). Les codes
 * disparus qu'ICU sait encore nommer (URSS, RDA, Zaïre…) n'y sont pas : on ne les propose plus.
 */
export const COUNTRY_CODES: readonly string[] = (
  'AC AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' + // i18n-ignore : codes de pays
  'CA CC CD CF CG CH CI CK CL CM CN CO CP CR CU CV CW CX CY CZ DE DG DJ DK DM DO DZ EA EC EE EG EH ER ES ET FI FJ FK FM FO FR ' + // i18n-ignore : codes de pays
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU IC ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' + // i18n-ignore : codes de pays
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' + // i18n-ignore : codes de pays
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' + // i18n-ignore : codes de pays
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TA TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' + // i18n-ignore : codes de pays
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW' // i18n-ignore : codes de pays
).split(' ');
const KNOWN_COUNTRIES = new Set(COUNTRY_CODES);

/** Un pays d'aujourd'hui, qui a son drapeau. */
export const knownCountry = (code: unknown): code is string => typeof code === 'string' && KNOWN_COUNTRIES.has(code);

/**
 * Drapeau d'un pays, relatif aux pages de app/renderer ; undefined pour un code inconnu (une borne
 * plus ancienne a pu publier un pays disparu) : l'écran montre alors le code dans le même cadre.
 */
export const flagSrc = (code: string | undefined): string | undefined => (knownCountry(code) ? `drapeaux/${code.toLowerCase()}.svg` : undefined);

/** Pays tiré d'une langue du système (« fr-FR » → « FR ») ; undefined sans région, ou si elle n'est pas un pays. */
export function countryOfLocale(locale: string | undefined): string | undefined {
  const region = locale ? /[-_]([A-Za-z]{2})(?:[-_.@]|$)/.exec(locale)?.[1]?.toUpperCase() : undefined;
  return knownCountry(region) ? region : undefined;
}

/** Nom du pays dans la langue de l'interface ; le code lui-même si la langue ne le connaît pas. */
export function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Ce que l'écran montre d'un pays : son code, son nom dans la langue de l'interface et son drapeau. */
export interface FlagView {
  code: string;
  name: string;
  src?: string;
}
export function flagView(code: string, locale: string): FlagView {
  const src = flagSrc(code);
  return { code, name: countryName(code, locale), ...(src ? { src } : {}) };
}

/**
 * Drapeau Cyber Pinball (app/renderer/drapeaux/cyberpinball.svg, la bille comète de l'icône) : celui
 * d'un joueur qui n'a pas dit son pays, à la même place qu'un drapeau (13/11/2026). Ainsi chaque
 * joueur a le sien, et les prénoms partent tous du même bord.
 */
export const NO_COUNTRY_FLAG = 'drapeaux/cyberpinball.svg';

/** Le drapeau d'un joueur : celui de son pays, sinon le drapeau Cyber Pinball. */
export function playerFlag(code: string | undefined, locale: string): FlagView {
  return code ? flagView(code, locale) : { code: '', name: t('Pays non indiqué'), src: NO_COUNTRY_FLAG };
}

/** Les pays proposés au choix, par ordre alphabétique de leur nom dans la langue de l'interface. */
export function countryCodes(locale: string): string[] {
  return [...COUNTRY_CODES].sort((x, y) => countryName(x, locale).localeCompare(countryName(y, locale), locale));
}

// ---------------------------------------------------------------------------
// Le fichier

export function loadRankings(file: string, now = new Date()): { store: RankingStore; setAside?: string; newer?: boolean } {
  const { value, setAside } = readKeptJson(file, now);
  if (!value || typeof value !== 'object') return { store: emptyRankings(), ...(setAside ? { setAside } : {}) };
  const raw = value as Record<string, unknown>;
  const v = typeof raw.v === 'number' ? raw.v : RANKINGS_VERSION;
  // Relus sans revérifier chaque signature (ils l'ont été à l'arrivée) : seulement leur forme.
  const scores = (Array.isArray(raw.scores) ? raw.scores : []).filter((s): s is RankedScore => {
    const r = s as RankedScore;
    return !!r && typeof r === 'object' && isPlayerPublicKey(r.key) && isBoard(r.board) && isIso(r.at) && isScore(r.score) && typeof r.sig === 'string' && !!r.table?.title && typeof r.name === 'string' && (r.avatar === undefined || isAvatarHash(r.avatar)) && !isRevokedScore(r);
  });
  const hidden = (Array.isArray(raw.hidden) ? raw.hidden : []).filter((h): h is string => typeof h === 'string' && /^[sk]:.{1,200}$/.test(h));
  return { store: { v, scores, hidden }, ...(v > RANKINGS_VERSION ? { newer: true } : {}) };
}

export function saveRankings(file: string, store: RankingStore): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomic(file, JSON.stringify(store) + '\n');
}
