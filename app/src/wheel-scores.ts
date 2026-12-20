// Les scores de la table centrée sur la roue (14/12/2026) : ton record, le record de la borne (tous
// les profils), le record du monde, ta place dans le monde, le pays et les amis, et la ligne « À battre ».
// Le mode complet remplace les pastilles et « À battre » par trois buts : qui passer pour gagner une
// place dans le monde, dans ton pays et sur la borne.
// Quatre présentations (Tables > Roue > « Scores de la table ») : fenêtre en tuiles (défaut), complet
// (les tuiles et les buts), bande d'une ligne au-dessus de la roue, ou rien.
//
// Ce module calcule seulement la vue (textes déjà écrits, avatars, drapeaux) ; le dessin est dans
// app/renderer/scores-roue.js et scores-roue.css, qui gardent l'attente (600 ms après l'arrêt de la
// roue) et ne lisent jamais les boutons : aucune capture des flippers.
//
// Le classement est PAR JEU (rankings.ts, gameBoard), comme celui de l'Arène : toutes les versions
// réunies, le même nombre de billes que la version de la table. Rien n'est calculé pendant un
// défilement rapide de la roue : la vue arrive quand la table est restée un instant.

import {
  countryName,
  gameBalls,
  gameBoard,
  locale,
  playerFlag,
  presenceTable,
  rankingAvatars,
  rankingGames,
  vpsGameKey,
  rankingLevels,
  t,
  tn,
  type AvatarView,
  type FlagView,
  type GameBoard,
  type GameLine,
  type RankedScore,
  type RankingStore,
  type SocialState,
  type TableEntry,
  type WheelScores,
} from '@cyberpinball/core';
import type { DailyTablesService } from './daily-tables';
import type { TableRankings } from './table-rankings';

/** Le meilleur score d'un profil de la borne sur une table. */
export interface CabinetScore {
  score: number;
  name: string;
  face?: AvatarView;
  /** Le profil qui joue. */
  me?: true;
}

export interface WheelScoresHost {
  /** Le réglage choisi (Tables > Roue). */
  mode(): WheelScores;
  net: { state(): SocialState; rankings(): RankingStore; country(): string | undefined };
  /** Le partage est ouvert, le réseau joignable : sans lui, le monde est « Hors ligne ». */
  online(): boolean;
  rankings: Pick<TableRankings, 'version' | 'dress'>;
  daily: Pick<DailyTablesService, 'goalOf' | 'face'>;
  /** Mon meilleur score sur cette table (relevé sur la borne ou par le niveau) ; undefined : jamais joué. */
  myBest(table: TableEntry): number | undefined;
  /** Les scores de la borne sur cette table, un par profil, du meilleur au moins bon ; vide : personne ici. */
  cabinet(table: TableEntry): CabinetScore[];
  /** La vue a changé de contenu sans que la roue bouge (fin du délai de défilement) : tout se redessine. */
  changed(): void;
  now?(): number;
}

/** Une des trois tuiles (ou lignes du tableau complet, ou segments de la bande). */
export interface ScoreTile {
  kind: 'me' | 'cab' | 'world';
  label: string;
  /** Libellé court, pour la bande (« Borne », « Monde »). */
  short: string;
  /** Ce que la tuile peut dire : un score, rien encore, ou le monde hors ligne. */
  state: 'ok' | 'empty' | 'offline';
  name?: string;
  flag?: FlagView;
  face?: AvatarView;
  score?: string;
  /** Sa place dans le monde (« 412e mondial », « 57e » ; « — » quand elle est inconnue). */
  rank?: string;
  note?: string;
}

/** Ma place dans le monde, mon pays ou chez mes amis. */
export interface ScoreChip {
  label: string;
  /** « 37e » ou « — ». */
  rank: string;
  /** Joueurs de ce classement, « — » quand on ne le connaît pas. */
  of: string;
  on?: true;
}

/** La ligne « À battre » : le joueur juste au-dessus de toi, et l'écart. */
export interface ScoreTarget {
  /** « À battre ». */
  label: string;
  name?: string;
  flag?: FlagView;
  face?: AvatarView;
  score?: string;
  /** « +37 780 » ; absent quand tu es premier. */
  gap?: string;
  /** « Tu es premier » : personne à battre. */
  note?: string;
}

/** Mode complet : qui passer pour gagner une place à un niveau (monde, pays, borne). */
export interface ScoreGoal {
  kind: 'world' | 'country' | 'cab';
  label: string;
  /** « first » : personne au-dessus ; « empty » : aucun score à ce niveau. */
  state: 'ok' | 'first' | 'empty' | 'offline';
  /** « Tu es 412e » ; absent quand ta place n'est pas connue. */
  now?: string;
  name?: string;
  flag?: FlagView;
  face?: AvatarView;
  score?: string;
  /** Ce qui te manque, « +37 780 » ; absent quand tu n'as pas encore de score. */
  gap?: string;
  /** La place que tu prends en le passant, « 411e ». */
  next?: string;
  note?: string;
}

export interface WheelScoresView {
  mode: Exclude<WheelScores, 'off'>;
  /** Identité de ce que montre la vue : la table et son nombre de billes (le dessin repart de zéro quand elle change). */
  key: string;
  /** « Scores » (le titre de la fenêtre, que le dessin met en capitales). */
  kicker: string;
  title: string;
  /** « 3 billes » ; absent quand le jeu ne le dit pas. */
  scope?: string;
  /** Tu as déjà joué cette table ici. */
  played: boolean;
  online: boolean;
  tiles: [ScoreTile, ScoreTile, ScoreTile];
  chips: ScoreChip[];
  target?: ScoreTarget;
  /** Le titre des buts, « Pour monter » (mode complet seulement). */
  goalsTitle?: string;
  goals?: ScoreGoal[];
  /** Pied de la fenêtre quand les tuiles ne disent pas tout (jamais joué, hors ligne). */
  foot?: string;
}

/** Vue en attente : la table vient de changer, rien n'est dit tant que la roue défile. */
export interface WheelScoresPending {
  key: string;
  pending: true;
}

export interface WheelScoresInput {
  table: TableEntry | undefined;
  /** `state.phase` du front-end : seule la roue (« menu ») porte les scores. */
  phase: string;
  /** Un écran de plus couvre la roue (médaillon, choix du profil, attente, carte de retour de partie). */
  covered: boolean;
}

export interface WheelScoresService {
  view(input: WheelScoresInput): WheelScoresView | WheelScoresPending | undefined;
}

/** Une table qui vient de recevoir la roue : sa vue attend ce temps (le dessin ajoute le sien). */
export const SETTLE_MS = 450;
/** La vue d'une table se relit au plus toutes les 3 secondes. */
const TTL_MS = 3000;
const MISSING = '—';

export function createWheelScores(host: WheelScoresHost): WheelScoresService {
  const clock = () => host.now?.() ?? Date.now();
  // Espace fine insécable des milliers (français) remplacée par l'insécable ordinaire, que toutes les polices dessinent.
  const fmt = (n: number) => n.toLocaleString(locale()).split(String.fromCharCode(0x202f)).join(String.fromCharCode(0xa0));
  const place = (n: number) => (n === 1 ? t('1er') : t('{n}e', { n }));

  let games: { scores: readonly RankedScore[]; map: Map<string, RankedScore[]>; faces: Parameters<typeof gameBoard>[4] } | undefined;
  function gamesOf() {
    const store = host.net.rankings();
    if (!games || games.scores !== store.scores) games = { scores: store.scores, map: rankingGames(store), faces: { avatars: rankingAvatars(store), levels: rankingLevels(store) } };
    return games;
  }

  /** Le jeu de la table : son identifiant VPS, sinon celui où un score porte sa version exacte. */
  function gameOf(table: TableEntry, board: string | undefined): string | undefined {
    const { map } = gamesOf();
    const id = presenceTable(table).vpsId;
    // Une table Future Pinball n'a que le jeu Future Pinball : jamais le classement VPX du même jeu.
    const key = id ? vpsGameKey(id, table.emulator === 'futurepinball' ? 'futurepinball' : undefined) : undefined;
    if (key && map.has(key)) return key;
    if (board) for (const [key, scores] of map) if (scores.some((s) => s.board === board)) return key;
    return undefined;
  }

  function boardOf(game: string | undefined, balls: number | undefined, scope: 'world' | 'country' | 'friends'): GameBoard | undefined {
    if (!game) return undefined;
    const state = host.net.state();
    const country = host.net.country();
    const { map, faces } = gamesOf();
    return gameBoard(
      host.net.rankings(),
      map.get(game) ?? [],
      { blocked: new Set(state.blocked), ...(balls ? { balls } : {}), period: 'all', scope, ...(country ? { country } : {}), friends: new Set(state.friends.map((f) => f.key)), me: state.key.publicKey },
      new Date(clock()),
      faces,
    );
  }

  /** Ma ligne dans un classement : sa place et le nombre de joueurs. */
  function standing(board: GameBoard | undefined, label: string, on?: true): ScoreChip {
    const line = board?.mine !== undefined ? board.lines[board.mine] : undefined;
    return { label, rank: line && !line.unsure ? place(line.rank) : MISSING, of: board?.lines.length ? fmt(board.lines.length) : MISSING, ...(on ? { on } : {}) };
  }

  /** La place d'un score connu du classement ; « — » quand personne ne l'a publié ou que la place n'est pas sûre. */
  function rankOf(board: GameBoard | undefined, score: number): string {
    const line = board?.lines.find((l) => l.score === score);
    return line && !line.unsure ? place(line.rank) : MISSING;
  }

  const holder = (line: GameLine, dressed: AvatarView) => ({ name: line.name, flag: playerFlag(line.country, locale()), face: dressed });

  /** Le but dans le monde ou le pays : le joueur le moins haut parmi ceux qui sont devant toi. */
  function goalIn(kind: 'world' | 'country', label: string, board: GameBoard | undefined, best: number | undefined, online: boolean): ScoreGoal {
    if (!online) return { kind, label, state: 'offline', note: t('Hors ligne') };
    const lines = board?.lines ?? [];
    if (!lines.length) return { kind, label, state: 'empty', note: t('Aucun score publié') };
    const mine = board?.mine !== undefined ? lines[board.mine] : undefined;
    const score = best === undefined ? mine?.score : Math.max(best, mine?.score ?? 0);
    const above = lines.filter((l) => !l.mine && (score === undefined || l.score > score));
    // Ta place ne se dit que pour un score publié, et sûre.
    const now = mine && mine.score === score && !mine.unsure ? t('Tu es {rank}', { rank: place(mine.rank) }) : undefined;
    const who = above[above.length - 1];
    if (!who) return { kind, label, state: 'first', note: t('Tu es premier') };
    return {
      kind,
      label,
      state: 'ok',
      ...(now ? { now } : {}),
      ...holder(who, host.rankings.dress(who).face),
      score: fmt(who.score),
      ...(score === undefined ? {} : { gap: '+' + fmt(who.score - score) }),
      ...(who.unsure ? {} : { next: place(who.rank) }),
    };
  }

  /** Le même but parmi les profils de la borne : tout se lit ici, sans réseau. */
  function goalHere(ladder: readonly CabinetScore[], best: number | undefined): ScoreGoal {
    const base = { kind: 'cab' as const, label: t('Borne') };
    const score = best ?? ladder.find((l) => l.me)?.score;
    const above = ladder.filter((l) => !l.me && (score === undefined || l.score > score));
    const rankOfScore = (value: number) => 1 + ladder.filter((l) => !l.me && l.score > value).length;
    const now = score === undefined ? undefined : t('Tu es {rank}', { rank: place(rankOfScore(score)) });
    const who = above[above.length - 1];
    if (!who) return score === undefined ? { ...base, state: 'empty', note: t('Pas encore joué') } : { ...base, state: 'first', note: t('Tu es premier') };
    return {
      ...base,
      state: 'ok',
      ...(now ? { now } : {}),
      name: who.name,
      ...(who.face ? { face: who.face } : {}),
      score: fmt(who.score),
      ...(score === undefined ? {} : { gap: '+' + fmt(who.score - score) }),
      next: place(rankOfScore(who.score)),
    };
  }

  function build(table: TableEntry, mode: WheelScoresView['mode']): WheelScoresView {
    const online = host.online();
    const version = host.rankings.version(table);
    const board = version.state === 'ok' ? version.board : undefined;
    const game = gameOf(table, board);
    const scores = game ? gamesOf().map.get(game) ?? [] : [];
    const balls = (version.state === 'ok' ? version.balls : undefined) ?? gameBalls(scores);
    const state = host.net.state();

    const world = online ? boardOf(game, balls, 'world') : undefined;
    const country = host.net.country();
    const home = online && country ? boardOf(game, balls, 'country') : undefined;
    const friends = online && state.friends.length ? boardOf(game, balls, 'friends') : undefined;

    // Ton record : le meilleur relevé sur la borne ; sa place seulement s'il est publié (ton nom au classement).
    const best = host.myBest(table);
    const me: ScoreTile = best
      ? {
          kind: 'me',
          label: t('Ton record'),
          short: t('Toi'),
          state: 'ok',
          ...(state.name ? { name: state.name } : {}),
          face: host.daily.face({ key: state.key.publicKey, name: state.name }),
          score: fmt(best),
          rank: online && world?.mine !== undefined && world.lines[world.mine]!.score === best && !world.lines[world.mine]!.unsure ? t('{rank} mondial', { rank: place(world.lines[world.mine]!.rank) }) : MISSING,
        }
      : { kind: 'me', label: t('Ton record'), short: t('Toi'), state: 'empty', note: t('Pas encore joué') };

    // Le record de la borne : tous les profils ; sa place dans le monde quand il y est publié.
    const ladder = host.cabinet(table);
    const cab = ladder[0];
    const cabinet: ScoreTile = cab
      ? { kind: 'cab', label: t('Record de la borne'), short: t('Borne'), state: 'ok', name: cab.name, ...(cab.face ? { face: cab.face } : {}), score: fmt(cab.score), rank: online ? rankOf(world, cab.score) : MISSING }
      : { kind: 'cab', label: t('Record de la borne'), short: t('Borne'), state: 'empty', note: t('Pas encore joué') };

    // Le record du monde : la première ligne ; hors ligne, grisé.
    const top = world?.lines[0];
    const worldLabel = { kind: 'world' as const, label: t('Record du monde'), short: t('Monde') };
    const record: ScoreTile = !online
      ? { ...worldLabel, state: 'offline', note: t('Hors ligne') }
      : top
        ? { ...worldLabel, state: 'ok', ...holder(top, host.rankings.dress(top).face), score: fmt(top.score) }
        : { ...worldLabel, state: 'empty', note: t('Aucun score publié') };

    // À battre : le joueur juste au-dessus de toi (objectif du jour, sinon de tout temps), comme la carte du chargement.
    let target: ScoreTarget | undefined;
    if (online) {
      const goal = host.daily.goalOf(table);
      const objective = goal.state === 'ok' ? goal.objective : undefined;
      if (objective?.target) {
        const who = objective.target;
        target = { label: t('À battre'), name: who.name, flag: playerFlag(who.country, locale()), face: host.daily.face(who), score: fmt(who.score), ...(objective.gap ? { gap: '+' + fmt(objective.gap) } : {}) };
      } else if (objective?.leader) target = { label: t('À battre'), note: t('Tu es premier : personne à battre') };
    }

    const chips: ScoreChip[] = [standing(world, t('Monde'), true)];
    if (country) chips.push(standing(home, countryName(country, locale())));
    if (state.friends.length) chips.push(standing(friends, t('Amis')));

    // Un joueur qui n'a jamais joué : ce qu'il faut pour entrer au classement.
    let foot: string | undefined;
    if (!online) foot = t('Classements du monde indisponibles : borne hors ligne');
    else if (!best) {
      const entry = world && world.lines.length >= 100 ? world.lines[world.lines.length - 1]!.score : undefined;
      foot = entry ? t('Une partie et tu entres au classement · score d’entrée : {score}', { score: fmt(entry) }) : t('Une partie et tu entres au classement');
    }

    const goals =
      mode === 'full'
        ? [goalIn('world', t('Monde'), world, best, online), ...(country ? [goalIn('country', countryName(country, locale()), home, best, online)] : []), goalHere(ladder, best)]
        : undefined;

    return {
      mode,
      key: `${table.file}|${balls ?? ''}|${mode}`,
      kicker: t('Scores'),
      title: table.title,
      ...(balls ? { scope: tn(balls, '{n} bille', '{n} billes') } : {}),
      played: Boolean(best),
      online,
      tiles: [me, cabinet, record],
      chips: online ? chips : chips.map((c) => ({ ...c, rank: MISSING, of: MISSING })),
      ...(target ? { target } : {}),
      ...(goals ? { goalsTitle: t('Pour monter'), goals } : {}),
      ...(foot ? { foot } : {}),
    };
  }

  let seen: string | undefined;
  let since = 0;
  let timer: NodeJS.Timeout | undefined;
  let cached: { key: string; at: number; scores: readonly RankedScore[]; online: boolean; view: WheelScoresView } | undefined;

  return {
    view({ table, phase, covered }) {
      const mode = host.mode();
      if (mode === 'off' || !table || phase !== 'menu' || covered) {
        seen = undefined;
        return undefined;
      }
      const id = table.file;
      const now = clock();
      if (id !== seen) {
        seen = id;
        since = now;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => host.changed(), SETTLE_MS + 20);
        timer.unref?.();
      }
      if (now - since < SETTLE_MS) return { key: id, pending: true };
      const online = host.online();
      const scores = host.net.rankings().scores;
      const key = `${id}|${mode}`;
      if (cached && cached.key === key && cached.scores === scores && cached.online === online && now - cached.at >= 0 && now - cached.at < TTL_MS) return cached.view;
      const view = build(table, mode);
      cached = { key, at: now, scores, online, view };
      return view;
    },
  };
}
