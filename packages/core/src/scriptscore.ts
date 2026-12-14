// Score des tables sans ROM (tables originales, tables refaites en script), lu dans les variables du
// script pendant la partie. Sans ROM, rien ne dit le score à Cyber Pinball : seul un score entré au
// tableau d'honneur de la table (VPReg) était gardé, à la fermeture. VPX corrigé (série 27) lit des
// variables globales du script toutes les 250 ms et les écrit dans un fichier JSON ; ce module choisit
// lesquelles d'après le script, et les traduit en échantillons pour le suivi des parties (GameTracker).
//
// Reconnaissance générique : des familles de noms, vérifiées dans les déclarations du script, jamais une
// liste de tables. Relevé du 13/12/2026 sur 25 scripts sans ROM : la plupart suivent le même socle
// (Score(4), CurrentPlayer, PlayersPlayingGame, BallsRemaining(4), bGameInPlay) ; les autres en sont des
// variantes (nvScore, anScore et nPlayer comptés depuis 0, PlayerScore, Player(i).Score dans une classe,
// P1Score à P4Score, un Score unique). Un script illisible (protégé) reçoit le socle : demander un nom
// que le script ne déclare pas est sans effet (VPX répond null). Exclu : le score tenu par VPinSPA.
//
// Pur : aucune dépendance, le temps vient de l'appelant (tests du cœur).

import type { GameSample } from './gametracker';
import { statements, stripComment } from './vbscript';

/** Une variable globale déclarée par le script (Dim, Public, ReDim, Const, ou affectée hors procédure). */
export interface ScriptGlobal {
  name: string;
  /** Déclarée avec des dimensions (Dim Score(4)). */
  array: boolean;
}

export interface ScriptGlobals {
  /** Par nom en minuscules (VBScript ne distingue pas la casse). */
  vars: Map<string, ScriptGlobal>;
  /** Membres publics des classes du script (Public Score, Property Get Score), en minuscules. */
  classMembers: Set<string>;
}

/** Instructions d'une ligne, lignes continuées par « _ » réunies, commentaires retirés. */
function scriptStatements(vbs: string): string[] {
  const out: string[] = [];
  let pending = '';
  for (const raw of vbs.split(/\r?\n/)) {
    const code = stripComment(raw);
    if (/\s_\s*$/.test(code)) {
      pending += code.replace(/_\s*$/, ' ');
      continue;
    }
    out.push(...statements(pending + code));
    pending = '';
  }
  if (pending) out.push(...statements(pending));
  return out;
}

/** Découpe une liste de déclarations aux virgules hors parenthèses. */
function splitList(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of text) {
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0) {
      out.push(current);
      current = '';
    } else current += c;
  }
  out.push(current);
  return out.map((s) => s.trim()).filter(Boolean);
}

/**
 * Variables globales du script, lues au niveau du fichier seulement : une déclaration dans une Sub, une
 * Function ou une Property est locale (une table n'a P1Score qu'en paramètre de procédure), une
 * déclaration de classe est un membre. Les Private du niveau du fichier ne se lisent pas de l'extérieur.
 */
export function scriptGlobals(vbs: string): ScriptGlobals {
  const vars = new Map<string, ScriptGlobal>();
  const classMembers = new Set<string>();
  let inClass = false;
  let inProc = false;
  const add = (name: string, array: boolean) => {
    const key = name.toLowerCase();
    const known = vars.get(key);
    vars.set(key, { name: known?.name ?? name, array: array || Boolean(known?.array) });
  };
  for (const s of scriptStatements(vbs)) {
    if (/^end\s+(sub|function|property)\b/i.test(s)) {
      inProc = false;
      continue;
    }
    if (/^end\s+class\b/i.test(s)) {
      inClass = false;
      inProc = false;
      continue;
    }
    const proc = /^(?:(public|private)\s+)?(?:default\s+)?(sub|function|property\s+(get|let|set))\s+([a-z_]\w*)/i.exec(s);
    if (proc) {
      if (inClass && proc[1]?.toLowerCase() !== 'private' && proc[3]?.toLowerCase() === 'get') classMembers.add(proc[4]!.toLowerCase());
      inProc = true;
      continue;
    }
    if (/^class\s+[a-z_]\w*/i.test(s)) {
      inClass = true;
      continue;
    }
    if (inProc) continue;
    const decl = /^(dim|public|private|redim(?:\s+preserve)?|const)\s+(.*)$/i.exec(s);
    if (decl) {
      const keyword = decl[1]!.toLowerCase();
      for (const item of splitList(decl[2]!)) {
        const m = /^([a-z_]\w*)\s*(\()?/i.exec(item);
        if (!m) continue;
        if (inClass) {
          if (keyword !== 'private') classMembers.add(m[1]!.toLowerCase());
        } else if (keyword !== 'private') add(m[1]!, Boolean(m[2]));
      }
      continue;
    }
    // Variable globale non déclarée : créée par sa première affectation au niveau du fichier.
    if (!inClass) {
      const assigned = /^(?:set\s+)?([a-z_]\w*)\s*=/i.exec(s);
      if (assigned && !vars.has(assigned[1]!.toLowerCase())) add(assigned[1]!, false);
    }
  }
  return { vars, classMembers };
}

/** D'où vient le score de chaque joueur. */
export type ScriptScoreSource =
  /** Un tableau indexé par joueur (Score(4)), ou un seul nombre si le script y met un score unique. */
  | { kind: 'value'; name: string; zeroBased: boolean }
  /** La propriété de chaque objet d'un tableau (Player(i).Score). */
  | { kind: 'property'; name: string; property: string; zeroBased: boolean }
  /** Une variable par joueur (P1Score à P4Score). */
  | { kind: 'slots'; names: string[] };

export interface ScriptScoreRecipe {
  score: ScriptScoreSource;
  /** Joueur en cours, et s'il est compté depuis 0. */
  player?: { name: string; zeroBased: boolean };
  /** Nombre de joueurs de la partie. */
  players?: string;
  /** Partie en cours (vrai, ou nombre non nul). */
  inGame?: string;
  /** Bille : compte à rebours par joueur (BallsRemaining) ou bille en cours. */
  ball?: { name: string; countdown: boolean };
  /** Billes par partie, pour le compte à rebours. */
  ballsPerGame?: string;
  /** Le script était illisible : noms du socle, sans vérification. */
  guessed: boolean;
}

/** Familles de noms, du plus sûr au moins sûr. */
const SCORE_ARRAYS: readonly { name: string; zeroBased: boolean }[] = [
  { name: 'Score', zeroBased: false },
  { name: 'PlayerScore', zeroBased: false },
  { name: 'nvScore', zeroBased: false },
  { name: 'anScore', zeroBased: true },
  { name: 'Scores', zeroBased: false },
];
const PLAYERS: readonly { name: string; zeroBased: boolean }[] = [
  { name: 'CurrentPlayer', zeroBased: false },
  { name: 'nPlayer', zeroBased: true },
];
const PLAYER_COUNTS = ['PlayersPlayingGame', 'nPlayersInGame', 'Players', 'NumberOfPlayers'];
const IN_GAME = ['bGameInPlay', 'VpGameInPlay', 'GameInPlay', 'GameOn', 'InProgress', 'bGameInProgress'];
const BALL_COUNTDOWN = ['BallsRemaining'];
const BALL_COUNT_UP = ['BallInPlay', 'CurrentBall', 'nBall', 'BallNum', 'Ball'];
const BALLS_PER_GAME = ['BallsPerGame', 'BallsPerGames', 'nBallsPerGame'];

/** Socle des scripts illisibles : la famille la plus courante. */
export const SOCLE_RECIPE: ScriptScoreRecipe = {
  score: { kind: 'value', name: 'Score', zeroBased: false },
  player: { name: 'CurrentPlayer', zeroBased: false },
  players: 'PlayersPlayingGame',
  inGame: 'bGameInPlay',
  ball: { name: 'BallsRemaining', countdown: true },
  ballsPerGame: 'BallsPerGame',
  guessed: true,
};

/** Le score tenu par VPinSPA (moteur de certaines tables originales) ne passe pas par les variables du script. */
function usesVpinSpa(vbs: string): boolean {
  return vbs.split(/\r?\n/).some((line) => /vpinspa/i.test(stripComment(line)));
}

/**
 * Recette de lecture du score pour un script de table sans ROM ; undefined quand le script ne déclare
 * aucun score reconnu. script undefined (protégé, illisible) : le socle.
 */
export function scriptScoreRecipe(vbs: string | undefined): ScriptScoreRecipe | undefined {
  if (vbs === undefined) return SOCLE_RECIPE;
  if (usesVpinSpa(vbs)) return undefined;
  const { vars, classMembers } = scriptGlobals(vbs);
  const declared = (name: string) => vars.get(name.toLowerCase());
  const first = (names: readonly string[]) => names.map(declared).find(Boolean)?.name;

  let score: ScriptScoreSource | undefined;
  const array = SCORE_ARRAYS.map((c) => ({ c, v: declared(c.name) })).find(({ v }) => v?.array);
  if (array?.v) score = { kind: 'value', name: array.v.name, zeroBased: array.c.zeroBased };
  if (!score) {
    const slots = [1, 2, 3, 4].map((n) => declared(`P${n}Score`)?.name ?? declared(`Player${n}Score`)?.name);
    if (slots[0]) score = { kind: 'slots', names: slots.filter((s): s is string => Boolean(s)) };
  }
  const playerObjects = declared('Player');
  if (!score && playerObjects && classMembers.has('score')) score = { kind: 'property', name: playerObjects.name, property: 'Score', zeroBased: false };
  if (!score) {
    // Score unique (ou tableau rempli par Array(...) sans dimensions déclarées : le décodage suit la valeur).
    const single = SCORE_ARRAYS.map((c) => ({ c, v: declared(c.name) })).find(({ v }) => v);
    if (single?.v) score = { kind: 'value', name: single.v.name, zeroBased: single.c.zeroBased };
  }
  if (!score) return undefined;

  const playerFamily = PLAYERS.map((c) => ({ c, v: declared(c.name) })).find(({ v }) => v);
  const countdown = BALL_COUNTDOWN.map(declared).find(Boolean);
  const countUp = first(BALL_COUNT_UP);
  return {
    score,
    player: playerFamily?.v ? { name: playerFamily.v.name, zeroBased: playerFamily.c.zeroBased } : undefined,
    players: first(PLAYER_COUNTS),
    inGame: first(IN_GAME),
    ball: countdown ? { name: countdown.name, countdown: true } : countUp ? { name: countUp, countdown: false } : undefined,
    ballsPerGame: countdown ? first(BALLS_PER_GAME) : undefined,
    guessed: false,
  };
}

/** Noms demandés à VPX (une expression par entrée : Nom, ou Nom.Propriété). */
export function scriptScoreNames(recipe: ScriptScoreRecipe): string[] {
  const names: string[] = [];
  const s = recipe.score;
  if (s.kind === 'value') names.push(s.name);
  else if (s.kind === 'property') names.push(`${s.name}.${s.property}`);
  else names.push(...s.names);
  for (const n of [recipe.player?.name, recipe.players, recipe.inGame, recipe.ball?.name, recipe.ballsPerGame]) if (n) names.push(n);
  return [...new Set(names)];
}

/** Contenu du fichier de demande (CYBERPINBALL_SCRIPT_VARS) : un nom par ligne. */
export function scriptVarsRequest(recipe: ScriptScoreRecipe): string {
  return scriptScoreNames(recipe).join('\n') + '\n';
}

/** Ce qu'écrit VPX (CYBERPINBALL_SCRIPT_VARS_OUT) : temps de jeu et valeur de chaque nom demandé. */
export interface ScriptVarsOutput {
  /** Temps de jeu de VPX, en millisecondes (arrêté pendant la pause). */
  t: number;
  v: Record<string, unknown>;
}

/** Lit le fichier écrit par VPX ; undefined s'il n'est pas complet ou pas de la bonne forme. */
export function parseScriptVars(text: string): ScriptVarsOutput | undefined {
  try {
    const data = JSON.parse(text) as unknown;
    if (!data || typeof data !== 'object') return undefined;
    const { t, v } = data as { t?: unknown; v?: unknown };
    if (typeof t !== 'number' || !v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    return { t, v: v as Record<string, unknown> };
  } catch {
    return undefined;
  }
}

/** Nombre d'une valeur du script : Empty (null) et faux valent 0 ; un texte de chiffres est lu. */
function num(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'boolean') return value ? -1 : 0;
  if (value === null || value === undefined) return 0;
  if (typeof value === 'string') {
    const t = value.replace(/[\s,.']/g, '');
    if (t === '') return 0;
    return /^-?\d+$/.test(t) ? Number(t) : undefined;
  }
  return undefined;
}

const MAX_PLAYERS = 4;

/**
 * Traduit les valeurs lues en échantillons pour GameTracker. Garde ce qu'il faut d'une lecture à l'autre :
 * la bille ne recule pas dans une partie (une bille gagnée remonte le compte à rebours de BallsRemaining,
 * et le suivi y verrait une nouvelle partie).
 */
export class ScriptScoreDecoder {
  private gameBall = 0;
  private maxRemaining = 0;

  constructor(private readonly recipe: ScriptScoreRecipe) {}

  /** Échantillon à l'instant at (horloge de l'appelant) ; undefined si le score n'est pas lisible. */
  decode(output: ScriptVarsOutput, at: number): GameSample | undefined {
    const r = this.recipe;
    const v = output.v;
    const raw = this.rawScores(v);
    if (!raw) return undefined;

    const playersValue = r.players ? num(v[r.players]) : undefined;
    const players = playersValue !== undefined && playersValue >= 1 && playersValue <= MAX_PLAYERS ? Math.trunc(playersValue) : undefined;
    const playerValue = r.player && v[r.player.name] !== null && v[r.player.name] !== undefined ? num(v[r.player.name]) : undefined;
    const playerNumber = playerValue === undefined ? undefined : Math.trunc(playerValue) + (r.player?.zeroBased ? 1 : 0);
    const player = playerNumber !== undefined && playerNumber >= 1 && playerNumber <= MAX_PLAYERS ? playerNumber : undefined;

    let scores = raw.map((s) => Math.max(0, Math.round(s)));
    if (players !== undefined && players <= scores.length) scores = scores.slice(0, players);
    else {
      let last = scores.length;
      while (last > 1 && scores[last - 1] === 0) last--;
      scores = scores.slice(0, Math.max(1, last));
    }

    let inGame: boolean;
    if (r.inGame && v[r.inGame] !== null && v[r.inGame] !== undefined) {
      const g = num(v[r.inGame]);
      inGame = g !== undefined && g !== 0;
    } else inGame = scores.some((s) => s > 0);

    if (!inGame || scores.every((s) => s === 0)) {
      this.gameBall = 0;
      this.maxRemaining = 0;
    }
    if (inGame) this.gameBall = Math.max(this.gameBall, this.ball(v, player), 1);

    const sample: GameSample = { at, inGame, ball: this.gameBall, scores };
    if (players !== undefined) sample.players = players;
    if (player !== undefined) sample.player = player;
    return sample;
  }

  /** Scores bruts de chaque joueur ; undefined si la variable du score n'est pas lisible. */
  private rawScores(v: Record<string, unknown>): number[] | undefined {
    const s = this.recipe.score;
    if (s.kind === 'slots') {
      const values = s.names.map((n) => v[n]);
      if (values.every((x) => x === undefined || x === null)) return undefined;
      const scores = values.map(num);
      return scores.every((x) => x !== undefined) ? (scores as number[]) : undefined;
    }
    const value = v[s.kind === 'value' ? s.name : `${s.name}.${s.property}`];
    if (value === undefined || value === null) return undefined;
    if (!Array.isArray(value)) {
      const one = num(value);
      return one === undefined ? undefined : [one];
    }
    // Dim Score(4) : cinq cases ; la case 0 ne sert pas quand les joueurs sont comptés depuis 1.
    const start = !s.zeroBased && value.length > MAX_PLAYERS ? 1 : 0;
    const scores = value.slice(start, start + MAX_PLAYERS).map(num);
    if (scores.length === 0 || scores.some((x) => x === undefined)) return undefined;
    return scores as number[];
  }

  /** Bille en cours lue dans le script (0 : inconnue). */
  private ball(v: Record<string, unknown>, player: number | undefined): number {
    const b = this.recipe.ball;
    if (!b) return 1;
    const value = v[b.name];
    let n: number | undefined;
    if (Array.isArray(value)) {
      // Indexé par joueur, comme le score : BallsRemaining(CurrentPlayer).
      const index = player === undefined ? undefined : this.recipe.player?.zeroBased ? player - 1 : player;
      n = index !== undefined && index < value.length ? num(value[index]) : undefined;
    } else n = value === null || value === undefined ? undefined : num(value);
    if (n === undefined) return 0;
    if (!b.countdown) return Math.max(0, Math.trunc(n));
    const perGame = this.recipe.ballsPerGame ? num(v[this.recipe.ballsPerGame]) : undefined;
    this.maxRemaining = Math.max(this.maxRemaining, n);
    const total = perGame !== undefined && perGame > 0 ? Math.max(perGame, this.maxRemaining) : this.maxRemaining;
    return Math.max(1, Math.trunc(total - n + 1));
  }
}
