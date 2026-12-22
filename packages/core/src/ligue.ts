// La ligue (14/12/2026), côté borne. Le service (packages/service-telephone/ligue.mjs) arbitre : il
// tire les tables de la semaine, compte les points et signe les résultats clos. La borne garde dans
// <données>\ligue.json le dernier état reçu et les scores qui restent à envoyer : sans réseau, ils
// partent plus tard (le service les prend jusqu'à 24 h après la fin de la semaine).
//
// Rien ne part avant l'inscription, que le joueur demande lui-même : ensuite seuls partent ses scores
// sur les tables de la semaine, signés comme pour les classements (rankings.ts).

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import type { BallCount } from './ballcount';
import { FEEDBACK_PREFIX } from './feedback';
import { rankedId, signScore, type RankedScore } from './rankings';
import { RELAY_ORIGIN } from './remote-relay';
import { signText, verifyText, type PlayerKey } from './sharing';
import { readKeptJson } from './store';

/**
 * Le score tel qu'il part à la ligue (16/12/2026). Les classements tiennent pour « billes inconnues » le 3 lu sur une ROM
 * dont la carte ne détaille pas le réglage (rankingBalls) : leurs scores restent donc tels quels. La ligue, elle, lit ce 3 :
 * le score est re-signé avec ses billes, pour elle seule. Tout autre cas part sans changement ; jamais un nombre deviné.
 */
export function leagueScore(sent: RankedScore, count: BallCount | undefined, key: PlayerKey): RankedScore {
  if (sent.balls !== undefined || !count?.deduced || count.balls !== 3) return sent;
  const { key: _key, sig: _sig, ...fields } = sent;
  return signScore(key, { ...fields, balls: 3 });
}

export const LEAGUE_FILE = 'ligue.json';
export const LEAGUE_PREFIX = 'cyberpinball:ligue:v1\n';
/**
 * Clé publique Ed25519 (hexadécimal) des résultats signés par le service ; sa moitié privée est le secret
 * LIGUE_SIGNING_KEY du Worker. Vide, aucun résultat clos ne serait montré.
 */
export const LEAGUE_PUBLIC_KEY = 'e698822c5b568a81fef09d5ad450ca423eae97ffc8d82d83f0a32ddcf701a320';
export const LEAGUE_GRACE_MS = 86_400_000;
export const LEAGUE_WEEK_MS = 7 * 86_400_000;
const SEND_MAX = 20;
const PENDING_MAX = 200;
/** Une lecture plus récente suffit : l'écran se redessine sans redemander. */
const FRESH_MS = 60_000;

export interface LeagueTable {
  /** Version exacte (boardKey). */
  board: string;
  title: string;
  vpsId: string;
  balls: number;
  kind: 'connue' | 'decouverte';
  voted?: true;
  manufacturer?: string;
  year?: number;
  /** Version de la table telle que VPS la nomme. */
  version?: string;
  /**
   * Fichier VPS de cette version (la plus installée sur les bornes) : une table reconnue par VPS sous ce fichier est
   * « la même version » que celle de la ligue, même si l'empreinte de son .vpx ou de son script diffère (17/12/2026).
   * C'est aussi ce que « Installer » récupère.
   */
  file?: string;
}

/** Ce score, de ma borne, est-il sur la même version que cette table de la ligue (même fichier VPS) quand sa version exacte diffère ? */
export type LeagueSameFile = (score: Pick<RankedScore, 'board' | 'table'>, table: LeagueTable) => boolean;

export interface LeagueTablePoints {
  board: string;
  score: number;
  points: number;
}

export interface LeagueLine {
  rank: number;
  id: string;
  name: string;
  country?: string;
  points: number;
  /** Classement d'une semaine : mes points table par table. */
  tables?: LeagueTablePoints[];
}

export interface LeagueWeek {
  n: number;
  tables: LeagueTable[];
  fin: number;
  cloture: number;
  classement: LeagueLine[];
}

export interface LeagueState {
  saison?: { id: string; debut: number; semaines: number };
  now?: number;
  /** La semaine en cours ; absente avant le début et après la fin. */
  semaine?: number;
  joueurs?: string[];
  ouvertes?: LeagueWeek[];
  vote?: (LeagueTable & { voix: number })[];
  resultats?: { n: number; body: string; sig: string }[];
  classement?: LeagueLine[];
}

/** L'identifiant d'un joueur dans la ligue : l'empreinte de sa clé publique (idOf, worker.mjs). */
export const leagueId = (publicKey: string): string => createHash('sha256').update(Buffer.from(publicKey, 'hex')).digest('base64url').slice(0, 22);

export interface LeagueResult {
  saison: string;
  n: number;
  tables: LeagueTable[];
  classement: LeagueLine[];
  closedAt: number;
}

/** Un résultat clos, s'il porte bien la signature du service. */
export function verifyLeagueResult(raw: { body: string; sig: string }, publicKey = LEAGUE_PUBLIC_KEY): LeagueResult | undefined {
  if (!publicKey || typeof raw?.body !== 'string' || !verifyText(LEAGUE_PREFIX + raw.body, raw.sig, publicKey)) return undefined;
  try {
    const body = JSON.parse(raw.body) as LeagueResult & { kind?: string };
    return body.kind === 'ligue-semaine' && Array.isArray(body.classement) ? body : undefined;
  } catch {
    return undefined;
  }
}

/** La forme d'un état reçu ; undefined : illisible, l'ancien reste. */
export function parseLeagueState(raw: unknown): LeagueState | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const s = raw as LeagueState;
  if (s.saison === undefined) return {};
  if (typeof s.saison.id !== 'string' || !Number.isSafeInteger(s.saison.debut) || !Number.isInteger(s.saison.semaines)) return undefined;
  const lines = (v: unknown) => Array.isArray(v) && v.every((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && typeof l.points === 'number');
  const tables = (v: unknown) => Array.isArray(v) && v.every((t) => t && typeof t.board === 'string' && typeof t.title === 'string' && typeof t.vpsId === 'string');
  if (!Array.isArray(s.joueurs) || !lines(s.classement) || !Array.isArray(s.resultats) || !Array.isArray(s.ouvertes)) return undefined;
  if (!s.ouvertes.every((w) => w && Number.isInteger(w.n) && tables(w.tables) && lines(w.classement))) return undefined;
  if (s.vote !== undefined && !tables(s.vote)) return undefined;
  return s;
}

/** La semaine (1, 2…) d'un instant ; 0 avant le début. */
export const leagueWeekOf = (season: NonNullable<LeagueState['saison']>, time: number): number => (time < season.debut ? 0 : Math.floor((time - season.debut) / LEAGUE_WEEK_MS) + 1);

/**
 * Ce score peut-il encore compter ? Dans la saison, la semaine pas encore close, et sur une de ses
 * tables avec le bon nombre de billes. Une semaine que la borne ne connaît pas encore (hors ligne
 * depuis son tirage) passe : le service tranchera.
 */
export function leagueScoreFits(state: LeagueState, score: Pick<RankedScore, 'at' | 'board' | 'balls' | 'table'>, now: number, sameFile?: LeagueSameFile): boolean {
  return leagueScoreGap(state, score, now, sameFile) === undefined;
}

/**
 * Pourquoi ce score ne peut pas compter en ligue, dit pour le journal (« hors saison », « 5 billes, la ligue en
 * demande 3 ») ; undefined : il peut compter. Même règle que leagueScoreFits.
 */
export function leagueScoreGap(state: LeagueState, score: Pick<RankedScore, 'at' | 'board' | 'balls' | 'table'>, now: number, sameFile?: LeagueSameFile): string | undefined {
  const season = state.saison;
  if (!season) return 'aucune saison connue'; // i18n-ignore : journal
  const n = leagueWeekOf(season, Date.parse(score.at));
  if (n < 1) return `joué avant le début de la saison ${season.id}`; // i18n-ignore : journal
  if (n > season.semaines) return `joué après la fin de la saison ${season.id}`; // i18n-ignore : journal
  if (now >= season.debut + n * LEAGUE_WEEK_MS + LEAGUE_GRACE_MS) return `semaine ${n} déjà close`; // i18n-ignore : journal
  const week = state.ouvertes?.find((w) => w.n === n);
  if (!week) return undefined;
  const same = week.tables.filter((t) => t.board === score.board || sameFile?.(score, t) === true);
  if (!same.length) return `pas une table de la semaine ${n} (version ${score.board.slice(0, 12)} : version différente ou autre table)`; // i18n-ignore : journal
  if (!same.some((t) => t.balls === score.balls)) return `${score.balls ? `${score.balls} billes` : 'billes inconnues'}, la ligue en demande ${same.map((t) => t.balls).join(' ou ')}`; // i18n-ignore : journal
  return undefined;
}

interface Kept {
  v: 1;
  state?: LeagueState;
  /** Saison à laquelle chaque joueur de la borne s'est inscrit (identifiant → saison). */
  joined: Record<string, string>;
  pending: RankedScore[];
}

export interface LeagueClientOptions {
  dataDir: string;
  key(): PlayerKey;
  fetch?: typeof fetch;
  origin?: string;
  now?(): Date;
  log?(text: string): void;
  /** Mon fichier VPS pour la table de ce score est celui de la ligue : le score compte, sous la version de la ligue. */
  sameFile?: LeagueSameFile;
}

export type LeagueAnswer = 'ok' | 'offline' | 'refused';

export function createLeagueClient(opts: LeagueClientOptions) {
  const file = path.join(opts.dataDir, LEAGUE_FILE);
  const now = () => (opts.now?.() ?? new Date()).getTime();
  const call = opts.fetch ?? fetch;
  const origin = opts.origin ?? RELAY_ORIGIN;
  let kept: Kept | undefined;
  let fetchedAt = 0;
  let sending: Promise<void> | undefined;

  const load = (): Kept => {
    if (kept) return kept;
    const value = readKeptJson(file, opts.now?.() ?? new Date()).value as Partial<Kept> | undefined;
    const state = parseLeagueState(value?.state);
    return (kept = { v: 1, joined: value?.joined && typeof value.joined === 'object' ? value.joined : {}, pending: Array.isArray(value?.pending) ? value.pending : [], ...(state?.saison ? { state } : {}) });
  };
  const save = () => {
    fs.mkdirSync(opts.dataDir, { recursive: true });
    writeFileAtomic(file, JSON.stringify(load()) + '\n');
  };

  /** Un score sur le même fichier VPS que la table de la ligue, mais pas sur sa version exacte : signé de nouveau sous la version de la ligue. */
  function underLeagueBoard(state: LeagueState, score: RankedScore): RankedScore {
    const n = leagueWeekOf(state.saison!, Date.parse(score.at));
    const tables = state.ouvertes?.find((w) => w.n === n)?.tables ?? [];
    if (tables.some((t) => t.board === score.board)) return score;
    const league = tables.find((t) => t.balls === score.balls && opts.sameFile?.(score, t) === true);
    if (!league) return score;
    const { key: _key, sig: _sig, ...fields } = score;
    return signScore(opts.key(), { ...fields, board: league.board });
  }

  const me = () => leagueId(opts.key().publicKey);
  const joined = (): boolean => {
    const { state, joined } = load();
    const id = me();
    return !!state?.saison && (joined[id] === state.saison.id || !!state.joueurs?.includes(id));
  };

  async function send(route: string, body?: string): Promise<{ status: number; json?: unknown } | undefined> {
    try {
      const r = await call(`${origin}${route}`, body === undefined ? { signal: AbortSignal.timeout(10_000) } : { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000) });
      return { status: r.status, json: await r.json().catch(() => undefined) };
    } catch {
      return undefined;
    }
  }

  const signed = (op: Record<string, unknown>): string => {
    const key = opts.key();
    const b = JSON.stringify({ v: 1, ...op, pk: key.publicKey, t: now() });
    return JSON.stringify({ b, s: signText(FEEDBACK_PREFIX + b, key) });
  };

  /** Lit l'état au service ; `force` : même s'il vient d'être lu. */
  async function refresh(force = false): Promise<boolean> {
    if (!force && now() - fetchedAt < FRESH_MS) return false;
    fetchedAt = now();
    const r = await send('/api/ligue');
    const state = r?.status === 200 ? parseLeagueState(r.json) : undefined;
    if (!state) return false;
    const data = load();
    const before = JSON.stringify({ ...data.state, now: 0 });
    if (state.saison) data.state = state;
    else delete data.state;
    const changed = before !== JSON.stringify({ ...data.state, now: 0 });
    // Aucune saison, rien à garder : pas de fichier pour une borne qui n'a jamais vu la ligue.
    if (changed) save();
    return changed;
  }

  async function sendPending(): Promise<void> {
    const data = load();
    const state = data.state;
    if (!state?.saison) return;
    // Trop tard pour eux : ils sortent de la file.
    const fitting = data.pending.filter((s) => leagueScoreFits(state, s, now(), opts.sameFile));
    if (fitting.length !== data.pending.length) {
      data.pending = fitting;
      save();
    }
    while (data.pending.length) {
      const batch = data.pending.slice(0, SEND_MAX);
      const r = await send('/api/ligue/scores', JSON.stringify({ scores: batch }));
      // Réseau coupé, service occupé ou en panne : on réessaiera. Un refus définitif vide le lot.
      if (!r || r.status === 429 || r.status >= 500) return;
      opts.log?.(`Ligue : ${batch.length} score(s) envoyé(s), réponse ${r.status} ${JSON.stringify((r.json as { scores?: unknown })?.scores ?? '')}.`); // i18n-ignore : journal
      const sent = new Set(batch.map(rankedId));
      data.pending = data.pending.filter((s) => !sent.has(rankedId(s)));
      save();
    }
  }

  const flush = (): Promise<void> => (sending ??= sendPending().finally(() => (sending = undefined)));

  /** `say` : chaque score écarté laisse sa raison au journal (une partie qui vient de finir ; pas les scores repris à l'inscription). */
  function enqueue(scores: readonly RankedScore[], say = false): number {
    const data = load();
    const state = data.state;
    const left = (s: RankedScore, why: string) => say && opts.log?.(`Ligue (${s.table.title}) : score ${s.score} écarté, ${why}.`); // i18n-ignore : journal
    if (!state?.saison || !joined()) {
      for (const s of scores) left(s, !state?.saison ? 'aucune saison connue' : `pas inscrit à la saison ${state.saison.id}`); // i18n-ignore : journal
      return 0;
    }
    const own = opts.key().publicKey;
    const known = new Set(data.pending.map(rankedId));
    const fresh = scores
      .filter((s) => {
        const why = s.key !== own ? "score d'un autre joueur" : leagueScoreGap(state, s, now(), opts.sameFile); // i18n-ignore : journal
        if (why) left(s, why);
        return !why;
      })
      .map((s) => underLeagueBoard(state, s))
      .filter((s) => !known.has(rankedId(s)));
    if (say) for (const s of fresh) opts.log?.(`Ligue (${s.table.title}) : score ${s.score} mis en file pour le serveur de la ligue.`); // i18n-ignore : journal
    if (!fresh.length) return 0;
    data.pending = [...data.pending, ...fresh].slice(-PENDING_MAX);
    save();
    return fresh.length;
  }

  return {
    state: (): LeagueState => load().state ?? {},
    me,
    joined,
    pending: (): number => load().pending.length,
    refresh,
    flush,
    /** Un score que la borne vient de signer : mis en file s'il compte, puis envoyé. */
    record(score: RankedScore): void {
      if (enqueue([score], true)) void flush();
    },
    /** Inscription ; `mine` : mes scores déjà gardés, ceux de la semaine en cours partent avec. */
    async join(who: { name: string; country?: string }, mine: readonly RankedScore[] = []): Promise<LeagueAnswer> {
      const r = await send('/api/ligue/inscription', signed({ op: 'ligue-inscription', who }));
      if (!r) return 'offline';
      if (r.status !== 200) return 'refused';
      await refresh(true);
      const data = load();
      if (data.state?.saison) {
        data.joined[me()] = data.state.saison.id;
        save();
      }
      if (enqueue(mine)) await flush();
      await refresh(true);
      return 'ok';
    },
    async vote(board: string): Promise<LeagueAnswer> {
      const r = await send('/api/ligue/vote', signed({ op: 'ligue-vote', board }));
      if (!r) return 'offline';
      if (r.status !== 200) return 'refused';
      await refresh(true);
      return 'ok';
    },
  };
}

export type LeagueClient = ReturnType<typeof createLeagueClient>;
