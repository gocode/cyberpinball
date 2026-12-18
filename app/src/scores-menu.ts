// L'onglet « Scores » de l'Arène (13/12/2026) : panorama, puis échelle.
//
// Panorama : mes tables en colonnes, la hauteur de chacune selon la part des joueurs battus, la place la
// plus facile à prendre d'abord ; sous la colonne visée, mes voisins et l'écart. Valider ouvre l'échelle,
// le classement entier centré sur moi : flippers rang par rang (le maintien accélère), Valider pour
// jouer ou changer de vue, sur un autre joueur pour le passer, le défier, voir son profil.
//
// Le classement est PAR JEU (rankings.ts, gameBoard) : toutes les versions réunies, la version des
// autres signalée, « Ma version » au choix. Rien d'autre que cet affichage ne le lit. Le dessin :
// app/renderer/scores.js et scores.css.

import {
  avatarView,
  countryName,
  gameBalls,
  gameBoard,
  isHidden,
  ladderReach,
  locale,
  playerFlag,
  presenceTableLabel,
  rankingAvatars,
  rankingGames,
  rankingLevels,
  t,
  tn,
  XP,
  type AvatarView,
  type FlagView,
  type GameBoard,
  type GameLine,
  type PlayedScore,
  type PresenceTable,
  type RankedScore,
  type RankingStore,
  type ScorePeriod,
  type SocialState,
  type TableEntry,
} from '@cyberpinball/core';
import type { ChallengesMenu } from './challenges-menu';
import type { HubSectionSpec } from './hub-screen';
import type { Built } from './library-types';
import type { Input } from 'electron';
import type { TableRankings } from './table-rankings';
import { WheelRepeat } from './wheel-repeat';

export interface ScoresMenuHost {
  library: { openCustom(build: () => Built, at?: number): void };
  net: { state(): SocialState; rankings(): RankingStore; country(): string | undefined; status(): { running: boolean } };
  rankings: Pick<TableRankings, 'version' | 'dress'>;
  /** La table de la borne qui correspond à une table classée ; absente : on ne peut pas la jouer ici. */
  table(table: PresenceTable): TableEntry | undefined;
  play(table: TableEntry): void;
  /** Mes parties gardées sur cette table (scores.json). */
  played(table: TableEntry): readonly PlayedScore[];
  challenges?: Pick<ChallengesMenu, 'button'>;
  openProfile(key: string, back: () => void): void;
  /** « Toutes les tables » : la recherche et les tables sans classement (rankings-menu.ts). */
  openTables(back: () => void, backLabel: string): void;
  openSharing?(back: () => void): void;
  navKeys(): { previous: string[]; next: string[]; confirm: string[] };
  now?(): Date;
}

/** Une ligne de joueur, au panorama comme à l'échelle. */
export interface ScoreRow {
  /** Sa place ; « · » quand elle n'est pas sûre. */
  rank: string;
  name: string;
  flag: FlagView;
  face: AvatarView;
  score: string;
  /** L'écart avec moi (« +1 200 » devant, « −800 » derrière). */
  diff?: string;
  tone: 'ahead' | 'next' | 'me' | 'behind';
  /** Sa version de la table n'est pas la mienne. */
  version?: string;
  unsure?: true;
  /** À l'échelle : un clic l'amène sous le curseur. */
  action?: number;
}

export interface PanoramaColumn {
  name: string;
  rank: string;
  /** Part des autres joueurs battus (0 à 1) ; absente : seul, ou place incertaine. */
  fill?: number;
  state: 'ranked' | 'first' | 'alone' | 'unsure';
  /** Le panneau de la colonne visée. */
  title: string;
  line: string;
  rows: ScoreRow[];
  cta?: { label: string; value: string };
}

export interface LadderCard {
  title: string;
  value?: string;
  tone: 'ahead' | 'behind' | 'me';
  line: string;
  /** Mes parties gardées sur la table, les plus anciennes d'abord : la hauteur de chacune, et le score à passer. */
  games?: { title: string; bars: { height: number; best?: true }[]; target?: number; note: string };
}

export interface LadderView {
  title: string;
  facts: string[];
  chips: string[];
  note?: string;
  /** Les lignes autour du curseur (WINDOW de part et d'autre), et leur rang dans la liste entière. */
  rows: (ScoreRow & { at: number })[];
  total: number;
  focus: number;
  /** Ma ligne et son rang dans la liste : gardée au bord quand elle sort de la fenêtre. */
  me?: ScoreRow & { at: number };
  card?: LadderCard;
  menu?: { title: string; items: { label: string; detail?: string; off?: string; action?: number }[] };
  empty?: string;
  hint: string;
}

export interface ScoresMenu {
  /** Les blocs de l'onglet « Scores » ; `here` : y revenir. */
  sections(here: () => void): HubSectionSpec[];
  facts(): string[];
}

/** Lignes envoyées de part et d'autre du curseur (la borne en montre 15, le bureau 11). */
const WINDOW = 16;
/** Colonnes au plus (les places les plus faciles à prendre, puis les autres). */
const COLUMNS = 60;
const PERIODS: ScorePeriod[] = ['all', 'year', 'week', 'today'];
type Scope = 'world' | 'country' | 'friends';

export function createScoresMenu(host: ScoresMenuHost): ScoresMenu {
  const now = () => host.now?.() ?? new Date();
  const fmt = (n: number) => n.toLocaleString(locale()).replace(/ /g, ' ');
  const place = (n: number) => (n === 1 ? t('1er') : t('{n}e', { n }));

  /** Les jeux du classement, relus quand les scores changent (le tableau est remplacé à chaque ajout). */
  let cache: { scores: readonly RankedScore[]; games: Map<string, RankedScore[]>; faces: Parameters<typeof gameBoard>[4] } | undefined;
  function games() {
    const store = host.net.rankings();
    if (!cache || cache.scores !== store.scores) cache = { scores: store.scores, games: rankingGames(store), faces: { avatars: rankingAvatars(store), levels: rankingLevels(store) } };
    return cache;
  }

  /** Les scores d'un jeu, joueurs bloqués exclus. */
  const scoresOf = (game: string) => {
    const blocked = new Set(host.net.state().blocked);
    return (games().games.get(game) ?? []).filter((s) => !blocked.has(s.key));
  };

  function boardOf(game: string, balls: number | undefined, scope: Scope, period: ScorePeriod, version?: string, versionOnly?: boolean): GameBoard {
    const state = host.net.state();
    const country = host.net.country();
    return gameBoard(
      host.net.rankings(),
      games().games.get(game) ?? [],
      { blocked: new Set(state.blocked), ...(balls ? { balls } : {}), period, scope, ...(country ? { country } : {}), friends: new Set(state.friends.map((f) => f.key)), me: state.key.publicKey, ...(version ? { version } : {}), ...(versionOnly ? { versionOnly } : {}) },
      now(),
      games().faces,
    );
  }

  /** Mes tables classées : un jeu et un nombre de billes où j'ai un score, et mon meilleur. */
  function myGames(): { game: string; balls?: number; best: RankedScore; board: GameBoard }[] {
    const me = host.net.state().key.publicKey;
    const out: { game: string; balls?: number; best: RankedScore; board: GameBoard }[] = [];
    for (const game of games().games.keys()) {
      const scores = scoresOf(game);
      const mine = scores.filter((s) => s.key === me && !isHidden(host.net.rankings(), s));
      if (!mine.length) continue;
      const fallback = gameBalls(scores);
      for (const balls of new Set(mine.map((s) => s.balls ?? fallback))) {
        const best = mine.filter((s) => (s.balls ?? fallback) === balls).sort((a, b) => b.score - a.score)[0]!;
        out.push({ game, ...(balls ? { balls } : {}), best, board: boardOf(game, balls, 'world', 'all', best.board) });
      }
    }
    return out.sort((a, b) => ladderReach(a.board) - ladderReach(b.board) || last(a.board) - last(b.board) || b.board.lines.length - a.board.lines.length || Date.parse(b.best.at) - Date.parse(a.best.at));
  }
  /** Après les places à prendre : d'abord là où je suis premier devant d'autres, seul en dernier. */
  const last = (b: GameBoard) => (b.lines.length < 2 ? 2 : 1);

  function row(line: GameLine, mine: GameLine | undefined): ScoreRow {
    const dressed = host.rankings.dress(line);
    const diff = mine && !line.mine ? line.score - mine.score : undefined;
    const above = mine && line.score > mine.score;
    return {
      rank: line.unsure ? '·' : place(line.rank),
      name: line.name,
      flag: playerFlag(line.country, locale()),
      face: dressed.face ?? avatarView(line.key, line.name),
      score: fmt(line.score),
      ...(diff !== undefined && diff !== 0 ? { diff: `${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))}` } : {}),
      tone: line.mine ? 'me' : above ? 'ahead' : 'behind',
      ...(line.otherVersion ? { version: t('autre version') } : {}),
      ...(line.unsure ? { unsure: true as const } : {}),
    };
  }

  /** La ligne juste au-dessus de la mienne (score strictement meilleur). */
  function aboveMine(board: GameBoard): number | undefined {
    if (board.mine === undefined) return undefined;
    const me = board.lines[board.mine]!;
    for (let i = board.mine - 1; i >= 0; i--) if (board.lines[i]!.score > me.score) return i;
    return undefined;
  }

  /** Part des autres joueurs battus, en pour cent. */
  function beaten(board: GameBoard, line: GameLine): number | undefined {
    const n = board.lines.length;
    if (n < 2 || line.unsure) return undefined;
    return Math.round((board.lines.filter((l) => l.score < line.score).length / (n - 1)) * 100);
  }

  /** « 3e sur 41 joueurs, mieux que 95 % » ; une place incertaine ne se chiffre pas au-delà de ce qu'on sait. */
  function standing(board: GameBoard, line: GameLine): string {
    const n = board.lines.length;
    if (line.unsure) return t('{rank} ou plus loin : la borne ne garde pas tous les joueurs', { rank: place(board.lines.filter((l) => !l.unsure).length + 1) });
    if (n < 2) return t('Seul au classement pour l’instant');
    const share = beaten(board, line)!;
    return t('{rank} sur {players}, mieux que {share} % des autres', { rank: place(line.rank), players: tn(n, '{n} joueur', '{n} joueurs'), share });
  }

  function column(entry: ReturnType<typeof myGames>[number]): PanoramaColumn {
    const { board } = entry;
    const at = board.mine!;
    const me = board.lines[at]!;
    const up = aboveMine(board);
    const from = Math.max(0, Math.min(at - 2, board.lines.length - 5));
    const rows = board.lines.slice(from, from + 5).map((l, i) => {
      const r = row(l, me);
      return from + i === up ? { ...r, tone: 'next' as const } : r;
    });
    const share = beaten(board, me);
    const state = me.unsure ? 'unsure' : board.lines.length < 2 ? 'alone' : me.rank === 1 ? 'first' : 'ranked';
    const above = up === undefined ? undefined : board.lines[up]!;
    const cta = above
      ? { label: me.unsure || above.unsure ? t('Prochain score connu') : t('Pour la {rank} place', { rank: place(above.rank) }), value: `+${fmt(above.score - me.score)}` }
      : undefined;
    const name = presenceTableLabel(entry.best.table);
    return {
      name: entry.best.table.title,
      rank: me.unsure ? `${place(board.lines.filter((l) => !l.unsure).length + 1)}+` : place(me.rank),
      ...(share !== undefined ? { fill: share / 100 } : {}),
      state,
      title: name,
      line: [standing(board, me), entry.balls && entry.balls !== 3 ? tn(entry.balls, '{n} bille', '{n} billes') : undefined].filter(Boolean).join(' · '),
      rows,
      ...(cta ? { cta } : {}),
    };
  }

  function facts(): string[] {
    const list = myGames();
    if (!list.length) return [];
    const first = list.filter((g) => g.board.lines.length > 1 && !g.board.lines[g.board.mine!]!.unsure && g.board.lines[g.board.mine!]!.rank === 1).length;
    return [tn(list.length, '{n} table classée', '{n} tables classées'), ...(first ? [tn(first, '{n} fois 1er', '{n} fois 1er')] : [])];
  }

  // ---------- L'échelle ----------

  interface Ladder {
    game: string;
    balls?: number;
    /** La table telle que mon meilleur score la montre. */
    table: PresenceTable;
    /** La version de ce score : la référence tant que celle de ma table n'est pas connue. */
    board: string;
    scope: Scope;
    period: ScorePeriod;
    versionOnly: boolean;
    /** Joueur sous le curseur ; absent : moi. */
    focus?: string;
    menu: boolean;
    back: () => void;
  }

  const held = new WheelRepeat();
  let repeats = 0;

  function openLadder(l: Ladder): void {
    host.library.openCustom(() => ladder(l), 0);
  }

  function ladder(l: Ladder): Built {
    const entry = host.table(l.table);
    const local = entry ? host.rankings.version(entry) : undefined;
    const version = local?.state === 'ok' ? local.board : l.board;
    const board = boardOf(l.game, l.balls, l.scope, l.period, version, l.versionOnly);
    const lines = board.lines;
    const found = lines.findIndex((x) => x.key === l.focus);
    const focus = found >= 0 ? found : (board.mine ?? 0);
    const me = board.mine === undefined ? undefined : lines[board.mine]!;
    const up = aboveMine(board);
    const rowAt = (i: number) => {
      const r = row(lines[i]!, me);
      return { ...r, ...(i === up ? { tone: 'next' as const } : {}), at: i };
    };

    const actions: Built['actions'] = [];
    const add = (label: string, run: () => void) => actions.push({ label, run }) - 1;
    const redraw = () => openLadder(l);
    const here = () => {
      l.menu = false;
      openLadder(l);
    };

    const from = Math.max(0, focus - WINDOW);
    const rows = lines.slice(from, focus + WINDOW + 1).map((_, i) => {
      const at = from + i;
      return {
        ...rowAt(at),
        ...(l.menu
          ? {}
          : {
              action: add(lines[at]!.name, () => {
                l.focus = lines[at]!.key;
                redraw();
              }),
            }),
      };
    });

    const scopes: Record<Scope, string> = { world: t('Monde'), country: host.net.country() ? countryName(host.net.country()!, locale()) : t('Mon pays'), friends: t('Amis') };
    const periods: Record<ScorePeriod, string> = { all: t('Tout temps'), year: t('Cette année'), week: t('Cette semaine'), today: t('Aujourd’hui') };
    const chips = [scopes[l.scope], periods[l.period], l.versionOnly ? t('Ma version') : t('Toutes les versions')];

    const at = lines[focus];
    let menu: LadderView['menu'];
    if (l.menu) {
      const items: NonNullable<LadderView['menu']>['items'] = [];
      const item = (label: string, run: () => void, detail?: string, off?: string) => items.push({ label, ...(detail ? { detail } : {}), ...(off ? { off } : {}), action: add(label, off ? () => undefined : run) });
      const playIt = (label: string) => item(label, () => host.play(entry!), l.table.title, entry ? undefined : t('Table absente de cette borne'));
      const filters = () => {
        const order: Scope[] = ['world', ...(host.net.country() ? (['country'] as const) : []), ...(host.net.state().friends.length ? (['friends'] as const) : [])];
        item(t('Joueurs : {value}', { value: scopes[l.scope] }), () => {
          l.scope = order[(order.indexOf(l.scope) + 1) % order.length]!;
          redraw();
        }, undefined, order.length > 1 ? undefined : t('Ni pays choisi, ni ami'));
        item(t('Période : {value}', { value: periods[l.period] }), () => {
          l.period = PERIODS[(PERIODS.indexOf(l.period) + 1) % PERIODS.length]!;
          redraw();
        });
        item(
          t('Versions : {value}', { value: l.versionOnly ? t('la mienne') : t('toutes') }),
          () => {
            l.versionOnly = !l.versionOnly;
            redraw();
          },
          undefined,
          local?.state === 'pending' ? t('Version de la table en calcul') : undefined,
        );
        item(t('Aller au premier'), () => {
          if (lines[0]) l.focus = lines[0].key;
          here();
        }, undefined, lines.length ? undefined : t('Personne au classement'));
      };
      if (at && !at.mine) {
        playIt(me && at.score > me.score ? t('Jouer pour le passer') : t('Jouer'));
        if (host.challenges) {
          const b = host.challenges.button({ key: at.key, name: at.name, ...(at.country ? { country: at.country } : {}) }, { board: at.board, ...(l.balls ? { balls: l.balls } : {}), title: l.table.title }, undefined, 'best', `ladder:${at.key}`, here);
          item(t('Le défier'), b.run, t('Pendant 48 heures, +{xp} XP au vainqueur', { xp: XP.challengeWin }), b.off);
        }
        item(t('Voir son profil'), () => host.openProfile(at.key, here), at.name);
        if (me)
          item(t('Revenir à moi'), () => {
            delete l.focus;
            here();
          });
        else filters();
      } else {
        playIt(t('Jouer'));
        filters();
      }
      menu = { title: at && !at.mine ? (at.unsure ? at.name : `${at.name} · ${place(at.rank)}`) : l.table.title, items };
    }

    const close = () => {
      l.menu = false;
      redraw();
    };
    const openMenu = () => {
      l.menu = true;
      redraw();
    };
    const state = host.net.state();
    const note = [
      l.balls && l.balls !== 3 ? tn(l.balls, '{n} bille par partie', '{n} billes par partie') : undefined,
      state.shareScores === false ? t('tes scores ne sont pas publiés') : undefined,
      host.net.status().running ? undefined : t('hors ligne : d’après les scores déjà reçus'),
      local?.state === 'pending' ? t('Version de la table en calcul') : undefined,
    ]
      .filter(Boolean)
      .join(' · ');
    const view: LadderView = {
      title: presenceTableLabel(l.table),
      facts: [tn(lines.length, '{n} joueur', '{n} joueurs'), ...(me ? [me.unsure ? t('ta place : au-delà du haut du classement') : t('tu es {rank}', { rank: place(me.rank) })] : [])],
      chips,
      ...(note ? { note } : {}),
      rows,
      total: lines.length,
      focus,
      ...(board.mine !== undefined ? { me: rowAt(board.mine) } : {}),
      ...(at ? { card: card(board, at, entry) } : {}),
      ...(menu ? { menu } : {}),
      ...(lines.length ? {} : { empty: l.period === 'all' ? t('Personne au classement') : t('Aucun score sur cette période') }),
      hint: menu ? t('Flippers : choisir · Valider : confirmer · Retour : fermer') : at && !at.mine ? t('Flippers : monter, descendre · Valider : le passer, le défier · Retour : toutes les tables') : t('Flippers : monter, descendre · Valider : jouer, changer de vue · Retour : toutes les tables'),
    };

    const keys = (input: Input) => {
      if (l.menu || input.type !== 'keyDown') return false;
      const nav = host.navKeys();
      if (nav.confirm.includes(input.code)) {
        if (!input.isAutoRepeat) openMenu();
        return true;
      }
      const dir = nav.previous.includes(input.code) ? -1 : nav.next.includes(input.code) ? 1 : 0;
      if (!dir) return false;
      if (!held.take(input.isAutoRepeat) || !lines.length) return true;
      // Bouton tenu : un rang, puis trois, puis dix.
      repeats = input.isAutoRepeat ? repeats + 1 : 0;
      const step = repeats > 24 ? 10 : repeats > 10 ? 3 : 1;
      l.focus = lines[Math.max(0, Math.min(lines.length - 1, focus + dir * step))]!.key;
      return true;
    };

    return { heading: view.title, icon: 'trophy', sections: [], actions, back: l.menu ? close : l.back, scores: view, keys };
  }

  /** La fiche du joueur sous le curseur, ou la mienne : l'écart, et mes parties sur la table. */
  function card(board: GameBoard, at: GameLine, entry: TableEntry | undefined): LadderCard {
    const me = board.mine === undefined ? undefined : board.lines[board.mine]!;
    const up = aboveMine(board);
    const target = at.mine || (me && at.score <= me.score) ? (up === undefined ? undefined : board.lines[up]!) : at;
    const head: Pick<LadderCard, 'title' | 'value' | 'tone' | 'line'> =
      at.mine || !me
        ? {
            title: at.mine ? (at.unsure ? t('Toi') : t('Toi, {rank}', { rank: place(at.rank) })) : at.name,
            value: fmt(at.score),
            tone: 'me',
            line: standing(board, at),
          }
        : {
            title: at.unsure ? at.name : `${at.name}, ${place(at.rank)}`,
            value: `${at.score > me.score ? '+' : '−'}${fmt(Math.abs(at.score - me.score))}`,
            tone: at.score > me.score ? 'ahead' : 'behind',
            line:
              at.score > me.score && !at.unsure && !me.unsure
                ? t('{places} à gagner : tu serais mieux que {share} % des autres', { places: tn(me.rank - at.rank, '{n} place', '{n} places'), share: beaten(board, at)! })
                : at.score > me.score
                  ? t('Devant toi')
                  : t('Derrière toi'),
          };
    // Mes parties en solo, les 20 dernières : un fait, pas une estimation.
    const played = entry ? [...host.played(entry)].filter((p) => !p.of && p.score > 0).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) : [];
    const lastGames = played.slice(-20);
    if (!lastGames.length) return head;
    const best = Math.max(...lastGames.map((p) => p.score));
    const scale = Math.max(best, target?.score ?? 0);
    const reached = target ? lastGames.filter((p) => p.score >= target.score).length : 0;
    return {
      ...head,
      games: {
        title: tn(lastGames.length, 'Ta dernière partie', 'Tes {n} dernières parties'),
        bars: lastGames.map((p) => ({ height: p.score / scale, ...(p.score === best ? { best: true as const } : {}) })),
        ...(target ? { target: target.score / scale } : {}),
        note: target
          ? reached
            ? tn(reached, 'Une de ces parties atteignait le score de {name}', '{n} de ces parties atteignaient le score de {name}', { name: target.name })
            : t('Aucune n’atteint encore les {score} de {name}', { score: fmt(target.score), name: target.name })
          : t('Ton meilleur : {score}', { score: fmt(best) }),
      },
    };
  }

  return {
    facts,
    sections(here) {
      const state = host.net.state();
      const list = myGames().slice(0, COLUMNS);
      const out: HubSectionSpec[] = [];
      out.push({
        ...(list.length ? {} : { title: state.enabled ? t('Aucun score publié pour l’instant : joue une partie, ta table apparaîtra ici') : t('Partage désactivé : tes places ne se comparent pas aux autres') }),
        layout: 'list',
        cards: [],
        choices: [
          { key: 'tables', icon: 'trophy' as const, title: t('Toutes les tables'), detail: t('Chercher une table et voir son premier'), opens: false, run: () => host.openTables(here, t('Retour à l’Arène')) },
          ...(!state.enabled && host.openSharing ? [{ key: 'sharing', icon: 'globe' as const, title: t('Partage et réseau'), detail: t('Comparer mes scores aux autres joueurs'), run: () => host.openSharing!(here) }] : []),
        ],
      });
      if (list.length) {
        out.push({
          title: t('Tes tables'),
          note: [t('la place la plus facile à prendre d’abord'), host.net.status().running ? undefined : t('hors ligne')].filter(Boolean).join(' · '),
          layout: 'panorama',
          cards: list.map((g) => {
            const col = column(g);
            return {
              key: `pano:${g.game}:${g.balls ?? ''}`,
              title: col.title,
              pano: col,
              run: () => openLadder({ game: g.game, ...(g.balls ? { balls: g.balls } : {}), table: g.best.table, board: g.best.board, scope: 'world', period: 'all', versionOnly: false, menu: false, back: here }),
            };
          }),
        });
      }
      return out;
    },
  };
}
