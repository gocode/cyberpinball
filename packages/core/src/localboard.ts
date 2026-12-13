// Jouer à plusieurs, pendant la partie : ce que montrent le fronton et le DMD (app/src/local-board.ts),
// d'après le relevé en direct (solo-score-watch.ts) et les places choisies avant la partie.
//
// Pendant la bille, une bande : qui joue, sa bille, son score, l'écart à rattraper. Au changement de
// joueur, le grand tableau, jusqu'aux premiers points de la bille. En dernière bille du dernier joueur,
// ce qu'il lui faut pour gagner. La partie finie, le face-à-face et la revanche (le perdant commence).
// Avant les premiers points, l'appel « Appuie sur Start » tant qu'un joueur choisi n'est pas entré.
//
// Rien n'est supposé : sans joueur en cours dans le relevé, rien n'est montré ; sans nombre de billes,
// ni « sur 3 » ni « Dernière bille ».

import type { AvatarView } from './avatar';
import { DMD_FONT_LARGE, DMD_FONT_SMALL, dmdText, textWidth, type DmdFont } from './dmdfont';
import type { GameSample, TrackedGame } from './gametracker';
import type { PlayedScore } from './scoreboard';
import { formatNumber, t } from './i18n';
import { DMD_LEVEL, DMD_MARGIN, DMD_WIDTH, blankDots, drawCentered, drawText, scoreText, type DmdDots } from './livedmd';

export interface LocalBoardPlayer {
  name: string;
  /** Sa pastille ; absente : un invité. */
  avatar?: AvatarView;
  /** Ses scores d'avant sur la table. */
  bests: readonly number[];
}

export interface LocalBoardSetup {
  /** Places choisies avant la partie ; absent : les joueurs sont entrés par Start, sans choix. */
  chosen?: number;
  /** L'inscription se fait toute seule : ne rien demander au joueur, les places choisies font foi. */
  auto?(): boolean;
  /** Qui joue à la place `index` (0 pour le joueur 1). */
  player(index: number): LocalBoardPlayer;
  /** Billes par partie, quand on les connaît. */
  balls?: number;
  /** Face-à-face d'avant cette partie sur la table : victoires de la place 1 et de la place 2. */
  duel?: readonly [number, number];
  /** Noms des boutons de l'interface réglés par le joueur : Valider lance la revanche, Retour sort. */
  buttons?: { confirm: string; back: string };
  /** La revanche peut se lancer depuis la table (inscription automatique, Start condamné) : sans elle, pas de choix. */
  rematchable?(): boolean;
}

export interface LocalBoardFace {
  name: string;
  avatar?: AvatarView;
}

export interface LocalBoardRow {
  num: number;
  who: LocalBoardFace;
  /** « 24 310 500 » ; absent : pas de score à montrer. */
  score?: string;
  points?: number;
  /** « Bille 2 jouée », « Dans la partie »… */
  note?: string;
  /** La place qui doit jouer (ou appuyer sur Start) : sa phrase. */
  turn?: string;
  lead?: boolean;
}

export interface LocalBandView {
  mode: 'band';
  /** Le joueur vient de passer en tête. */
  overtake: boolean;
  /** Nombre de joueurs. */
  n: number;
  me: { who: LocalBoardFace; ball: string; score: string; points: number; gap?: string; leads: boolean };
  others: { who: LocalBoardFace; score: string; points: number; lead: boolean }[];
}

export interface LocalPanelView {
  mode: 'panel';
  state: 'start' | 'turn' | 'last' | 'end';
  hero: { who: LocalBoardFace; kicker: string; sub: string };
  rows: LocalBoardRow[];
  /** Deux joueurs : lignes plus hautes. */
  two: boolean;
  /** Pied « À rattraper » : un écart par joueur devant celui qui joue. */
  gaps?: { label: string; items: { value: string; by: string }[] };
  /** Dernière bille : le score à dépasser. */
  need?: { before: string; value: string; after: string; points: number };
  /** Fin de partie : face-à-face sur la table. */
  duel?: { label: string; who: [LocalBoardFace, LocalBoardFace]; wins: [number, number] };
  rematch?: { text: string; hint: string; /** Les deux choix sont offerts, avec leurs boutons. */ choices?: boolean };
}

/**
 * L'ordre de la partie suivante : le perdant commence, les autres gardent leur ordre. `order` : pour
 * chaque place de la partie qui finit, le joueur du choix de départ (0 : le premier choisi) ; `scores` :
 * les scores par place ; `n` : les joueurs de la partie. Égalité : même ordre.
 */
export function rematchOrder(order: readonly number[], scores: readonly number[], n: number): number[] {
  const place = (i: number) => order[i] ?? i;
  const all = Array.from({ length: Math.max(n, order.length) }, (_, i) => place(i));
  const ranked = Array.from({ length: n }, (_, i) => ({ i, points: scores[i] ?? 0 })).sort((a, b) => b.points - a.points || a.i - b.i);
  if (n < 2 || ranked[n - 1]!.points === ranked[n - 2]!.points) return all;
  const loser = ranked[n - 1]!.i;
  return [place(loser), ...all.slice(0, n).filter((_, i) => i !== loser), ...all.slice(n)];
}

/** Les scores d'une partie rangés par joueur du choix de départ, de quoi les donner au bon profil quelle que soit la place. */
export function scoresByChoice(scores: readonly number[], order: readonly number[]): number[] {
  const out: number[] = [];
  scores.forEach((v, i) => {
    out[order[i] ?? i] = v;
  });
  return Array.from(out, (v) => v ?? 0);
}

export type LocalBoardView = LocalBandView | LocalPanelView;

/** Le grand tableau reste au moins le temps d'être lu, et s'efface au plus tard après ce délai. */
export const LOCAL_TURN_MIN_MS = 4000;
export const LOCAL_TURN_MAX_MS = 45_000;
/** « Tu passes en tête ! » reste ce temps. */
export const LOCAL_OVERTAKE_MS = 5000;
/** Le face-à-face de fin de partie s'efface après ce délai : le fronton revient à la table. */
export const LOCAL_END_MS = 60_000;
/** Table revenue à l'attente sans que la partie soit comptée finie : plus rien au-delà de ce temps. */
export const LOCAL_IDLE_MS = 10_000;

export class LocalBoard {
  private game?: number;
  private scores: number[] = [];
  private players?: number;
  private seen = 0;
  private ball = 1;
  private turn?: { key: string; player: number; since: number; score: number; done: boolean };
  private pending?: string;
  private ahead = false;
  private overtakeUntil = 0;
  private live = false;
  private idleSince?: number;
  private ended?: LocalPanelView;
  private endedAt = 0;
  /** Ce que cette séance a ajouté : pas encore au journal, écrit à la fermeture de la table. */
  private readonly added: number[][] = [[], [], [], []];
  private readonly wins?: [number, number];
  private readonly raw: LocalBoardSetup;
  private readonly setup: LocalBoardSetup;
  /** Pour chaque place de la partie en cours, le joueur du choix de départ (revanches : le perdant commence). */
  private order: number[] = [0, 1, 2, 3];
  private next?: number[];
  private offer?: { rematch: NonNullable<LocalPanelView['rematch']>; next: number[] };
  /** L'ordre de chaque partie vue, par son début : de quoi ranger ses scores chez le bon joueur. */
  private readonly orders = new Map<number, number[]>();

  constructor(setup: LocalBoardSetup) {
    this.raw = setup;
    // Toutes les vues parlent des places de la partie en cours : le joueur de la place i est celui du choix `order[i]`.
    this.setup = {
      get chosen() { return setup.chosen; },
      get balls() { return setup.balls; },
      ...(setup.auto ? { auto: () => setup.auto!() } : {}),
      player: (i) => setup.player(this.order[i] ?? i),
    } as LocalBoardSetup;
    if (setup.duel) this.wins = [...setup.duel];
  }

  /** L'ordre de la partie commencée à `startedAt` (relevé du suivi) ; undefined : jamais vue. */
  orderOf(startedAt: number): readonly number[] | undefined {
    return this.orders.get(startedAt);
  }

  /** Un tableau de fin attend que les initiales soient validées pour offrir la revanche. */
  hasOffer(): boolean {
    return this.offer !== undefined && this.ended !== undefined;
  }

  /** Les initiales sont validées : le tableau de fin offre Revanche et Sortir. */
  arm(): boolean {
    if (!this.offer || !this.ended) return false;
    this.ended = { ...this.ended, rematch: this.offer.rematch };
    this.next = this.offer.next;
    this.offer = undefined;
    return true;
  }

  /** Les deux choix sont offerts et lisibles. */
  offered(now: number): boolean {
    return Boolean(this.ended?.rematch?.choices) && now - this.endedAt < LOCAL_END_MS;
  }

  /** « Revanche » : l'ordre de la partie suivante prend effet, le tableau de fin s'efface. */
  rematch(): readonly number[] | undefined {
    if (!this.next) return undefined;
    this.order = this.next;
    this.next = undefined;
    this.offer = undefined;
    this.ended = undefined;
    return this.order;
  }

  /** Un relevé ; `current` : la partie que le suivi tient en cours (scores sans ceux de la partie d'avant). */
  feed(sample: GameSample, current: TrackedGame | undefined, now: number): void {
    if (!sample.inGame) {
      this.idleSince ??= now;
      if (now - this.idleSince >= LOCAL_IDLE_MS) this.live = false;
      return;
    }
    this.idleSince = undefined;
    this.ended = undefined;
    this.offer = undefined;
    this.next = undefined;
    if (current?.startedAt !== this.game) {
      this.reset(current?.startedAt);
      if (current) this.orders.set(current.startedAt, [...this.order]);
    }
    this.scores = [...(current?.scores ?? [])];
    this.players = sample.players ?? current?.players;
    this.ball = sample.ball;
    const player = sample.player;
    this.live = player !== undefined;
    if (player === undefined) return;
    this.seen = Math.max(this.seen, player);
    const key = `${player}/${sample.ball}`;
    // La bille et le joueur ne changent pas au même relevé : un nouveau tour se confirme au suivant.
    if (this.turn?.key !== key && (!this.turn || this.pending === key)) {
      this.turn = { key, player, since: now, score: this.score(player - 1), done: false };
      this.ahead = this.score(player - 1) > this.bestOther(player - 1);
      this.overtakeUntil = 0;
    }
    this.pending = this.turn?.key === key ? undefined : key;
    if (this.turn?.key !== key) return;
    const mine = this.score(player - 1);
    const other = this.bestOther(player - 1);
    if (mine > other && !this.ahead && other > 0) this.overtakeUntil = now + LOCAL_OVERTAKE_MS;
    this.ahead = mine > other;
  }

  /** La partie est allée à son terme : le face-à-face, jusqu'à la partie suivante. */
  end(game: TrackedGame, now: number): void {
    this.live = false;
    const n = Math.max(game.players ?? 0, this.players ?? 0, this.seen);
    if (n < 2) return;
    this.scores = [...game.scores];
    const ranked = Array.from({ length: n }, (_, i) => ({ i, points: this.score(i) })).sort((a, b) => b.points - a.points || a.i - b.i);
    const [first, second] = [ranked[0]!, ranked[1]!];
    if (first.points <= 0) return;
    const tie = first.points === second.points;
    const rows: LocalBoardRow[] = ranked.map(({ i, points }, rank) => {
      const p = this.setup.player(i);
      const note = personalNote(p.name, [...p.bests, ...this.added[this.order[i] ?? i]!], points);
      return { num: rank + 1, who: face(p), score: formatNumber(points), points, lead: points === first.points, ...(note ? { note } : {}) };
    });
    const view: LocalPanelView = {
      mode: 'panel',
      state: 'end',
      hero: { who: face(this.setup.player(first.i)), kicker: tie ? t('Égalité !') : t('Victoire'), sub: tie ? '' : t('{gap} d’avance', { gap: formatNumber(first.points - second.points) }) },
      rows,
      two: n === 2,
    };
    if (this.wins && n === 2) {
      if (!tie) this.wins[(this.order[first.i] ?? first.i) === 0 ? 0 : 1]++;
      view.duel = { label: t('Face-à-face sur cette table'), who: [face(this.raw.player(0)), face(this.raw.player(1))], wins: [...this.wins] };
    }
    for (const { i, points } of ranked) if (points > 0) this.added[this.order[i] ?? i]!.push(points);
    // La revanche se lance depuis le bilan (local-players-menu.ts), où le perdant commence : les scores vont alors aux bons joueurs.
    if (this.setup.chosen) {
      const text = tie ? t('Revanche : même ordre') : t('Revanche : {name} commence', { name: this.setup.player(ranked[n - 1]!.i).name });
      const { buttons } = this.raw;
      this.next = undefined;
      this.offer = undefined;
      // Depuis la table : Valider lance la revanche, Retour sort ; offert quand les initiales sont validées (arm). Sinon, le bilan.
      if (buttons && this.raw.rematchable?.()) {
        this.offer = { rematch: { text, hint: t('{confirm} : revanche · {back} : sortir', buttons), choices: true }, next: rematchOrder(this.order, this.scores, n) };
      } else if (!tie) view.rematch = { text, hint: t('Quitte la table pour la lancer') };
    }
    this.ended = view;
    this.endedAt = now;
  }

  /** Ce que le fronton montre à `now` ; undefined : rien. */
  view(now: number): LocalBoardView | undefined {
    if (this.ended) return now - this.endedAt < LOCAL_END_MS ? this.ended : undefined;
    const turn = this.turn;
    if (!this.live || !turn) return undefined;
    const { chosen } = this.setup;
    const auto = chosen !== undefined && (this.setup.auto?.() ?? false);
    const waiting = !auto && chosen !== undefined && this.players !== undefined && this.players < chosen && this.ball === 1 && this.scores.every((s) => !s);
    if (waiting) return this.startView(this.players!, chosen);
    const n = Math.max((auto ? chosen : this.players) ?? chosen ?? this.seen, turn.player);
    if (n < 2) return undefined;
    const me = turn.player - 1;
    const age = now - turn.since;
    if (!turn.done && (age >= LOCAL_TURN_MAX_MS || (age >= LOCAL_TURN_MIN_MS && this.score(me) !== turn.score))) turn.done = true;
    return turn.done ? this.bandView(me, n, now) : this.turnView(me, n);
  }

  private reset(game: number | undefined): void {
    this.game = game;
    this.scores = [];
    this.turn = undefined;
    this.pending = undefined;
    this.seen = 0;
    this.ahead = false;
    this.overtakeUntil = 0;
  }

  private score(i: number): number {
    return this.scores[i] ?? 0;
  }

  private bestOther(me: number): number {
    return Math.max(0, ...this.scores.filter((_, i) => i !== me));
  }

  private ballText(ball: number): string {
    const { balls } = this.setup;
    return balls && ball <= balls ? t('Bille {ball} sur {balls}', { ball, balls }) : t('Bille {ball}', { ball });
  }

  private startView(players: number, chosen: number): LocalPanelView {
    const next = this.setup.player(players);
    return {
      mode: 'panel',
      state: 'start',
      hero: { who: face(next), kicker: t('Appuie sur Start'), sub: t('Joueur {n}', { n: players + 1 }) },
      two: chosen === 2,
      rows: Array.from({ length: chosen }, (_, i) => ({
        num: i + 1,
        who: face(this.setup.player(i)),
        ...(i < players ? { note: t('Dans la partie') } : i === players ? { turn: t('Appuie sur Start pour entrer') } : {}),
      })),
    };
  }

  private turnView(me: number, n: number): LocalPanelView {
    const { balls } = this.setup;
    const mine = this.score(me);
    const best = this.bestOther(me);
    const last = balls !== undefined && this.ball === balls;
    const hero = { who: face(this.setup.player(me)), kicker: t('À toi de jouer'), sub: last ? t('Dernière bille') : this.ballText(this.ball) };
    const row = (i: number): LocalBoardRow => {
      const played = i < me ? this.ball : this.ball - 1;
      return {
        num: i + 1,
        who: face(this.setup.player(i)),
        score: formatNumber(this.score(i)),
        points: this.score(i),
        lead: this.score(i) > 0 && this.score(i) === Math.max(...this.scores),
        ...(i === me ? { turn: t('À toi de jouer') } : { note: played > 0 ? t('Bille {ball} jouée', { ball: played }) : t('Pas encore joué') }),
      };
    };
    const rows = Array.from({ length: n }, (_, i) => row(i));
    // Le dernier à jouer de la dernière bille sait ce qu'il lui faut ; avant lui, les autres peuvent encore marquer.
    if (last && me === n - 1 && best > mine) {
      const rival = rows.findIndex((r, i) => i !== me && r.points === best);
      return { mode: 'panel', state: 'last', hero, two: n === 2, rows: [rows[rival]!, rows[me]!], need: { before: t('Il te faut plus de'), value: formatNumber(best - mine), after: t('pour gagner'), points: best - mine } };
    }
    const ahead = rows.filter((r, i) => i !== me && r.points! > mine);
    return {
      mode: 'panel',
      state: 'turn',
      hero,
      two: n === 2,
      rows,
      ...(ahead.length ? { gaps: { label: t('À rattraper'), items: ahead.map((r) => ({ value: formatNumber(r.points! - mine), by: t('sur {name}', { name: r.who.name }) })) } } : {}),
    };
  }

  private bandView(me: number, n: number, now: number): LocalBandView {
    const mine = this.score(me);
    const best = this.bestOther(me);
    const overtake = now < this.overtakeUntil && mine > best;
    const leader = Array.from({ length: n }, (_, i) => i).find((i) => i !== me && this.score(i) === best)!;
    let gap: string | undefined;
    if (overtake) gap = t('Tu passes en tête !');
    else if (best > mine) gap = n > 2 ? t('À rattraper : {gap} ({name})', { gap: formatNumber(best - mine), name: this.setup.player(leader).name }) : t('À rattraper : {gap}', { gap: formatNumber(best - mine) });
    else if (mine > best && best > 0) gap = t('Tu mènes de {gap}', { gap: formatNumber(mine - best) });
    return {
      mode: 'band',
      overtake,
      n,
      me: { who: face(this.setup.player(me)), ball: this.ballText(this.ball), score: formatNumber(mine), points: mine, leads: mine > best, ...(gap ? { gap } : {}) },
      others: Array.from({ length: n }, (_, i) => i)
        .filter((i) => i !== me)
        .map((i) => ({ who: face(this.setup.player(i)), score: formatNumber(this.score(i)), points: this.score(i), lead: this.score(i) > mine && this.score(i) === best })),
    };
  }
}

const face = (p: LocalBoardPlayer): LocalBoardFace => ({ name: p.name, ...(p.avatar ? { avatar: p.avatar } : {}) });

/** Ce qu'un score vaut parmi ceux du joueur sur la table ; rien tant qu'il n'en a pas d'autre. */
function personalNote(name: string, bests: readonly number[], points: number): string | undefined {
  if (!bests.length || points <= 0) return undefined;
  const rank = 1 + bests.filter((s) => s > points).length;
  if (rank === 1) return points > Math.max(...bests) ? t('Record perso') : undefined;
  if (rank === 2) return t('2e meilleur score de {name}', { name });
  return rank === 3 ? t('3e meilleur score de {name}', { name }) : undefined;
}

/** Les scores d'un profil sur une table qui sont bien à lui : ni ceux d'un invité, ni ceux d'un joueur 2 jamais attribués. */
export function ownScores(played: readonly PlayedScore[]): PlayedScore[] {
  return played.filter((p) => p.given !== false && (p.given || (p.player ?? 1) === 1));
}

/** Parties jouées l'un contre l'autre (même heure de fin) : victoires de chacun. */
export function duelWins(a: readonly PlayedScore[], b: readonly PlayedScore[]): [number, number] {
  const theirs = new Map(ownScores(b).map((p) => [p.at, p.score]));
  const wins: [number, number] = [0, 0];
  for (const p of ownScores(a)) {
    const other = theirs.get(p.at);
    if (other !== undefined && other !== p.score) wins[p.score > other ? 0 : 1]++;
  }
  return wins;
}

// ---------------------------------------------------------------------------
// Le DMD : quelques secondes par-dessus l'écran de score de la table.

/** Le texte, raccourci jusqu'à tenir dans `max` points. */
function fit(font: DmdFont, text: string, max = DMD_WIDTH - 2 * DMD_MARGIN): string {
  let out = dmdText(text);
  while (out.length > 1 && textWidth(font, out) > max) out = out.slice(0, -1);
  return out;
}

function headline(name: string, foot: string, side?: string): DmdDots {
  const dots = blankDots();
  const tag = side ? fit(DMD_FONT_SMALL, side) : '';
  const room = DMD_WIDTH - 2 * DMD_MARGIN - (tag ? textWidth(DMD_FONT_SMALL, tag) + 4 : 0);
  drawText(dots, DMD_FONT_LARGE, fit(DMD_FONT_LARGE, name, room), DMD_MARGIN, 3, DMD_LEVEL.accent);
  if (tag) drawText(dots, DMD_FONT_SMALL, tag, DMD_WIDTH - DMD_MARGIN - textWidth(DMD_FONT_SMALL, tag), 7, DMD_LEVEL.secondary);
  drawText(dots, DMD_FONT_SMALL, fit(DMD_FONT_SMALL, foot), DMD_MARGIN, 22, DMD_LEVEL.accent);
  return dots;
}

function figure(title: string, points: number): DmdDots {
  const dots = blankDots();
  drawCentered(dots, DMD_FONT_SMALL, fit(DMD_FONT_SMALL, title), 3, DMD_LEVEL.secondary);
  drawCentered(dots, DMD_FONT_LARGE, scoreText(points), 14, DMD_LEVEL.accent);
  return dots;
}

function scoresPage(rows: { name: string; points: number; mark: boolean }[], title?: string): DmdDots {
  const dots = blankDots();
  const two = rows.length === 2;
  if (two && title) drawCentered(dots, DMD_FONT_SMALL, fit(DMD_FONT_SMALL, title), 1, DMD_LEVEL.secondary);
  const top = two ? 12 : 1;
  const step = two ? 11 : 8;
  rows.slice(0, 4).forEach((row, i) => {
    const y = top + i * step;
    const level = row.mark ? DMD_LEVEL.accent : DMD_LEVEL.secondary;
    const score = scoreText(row.points);
    const at = DMD_WIDTH - DMD_MARGIN - textWidth(DMD_FONT_SMALL, score);
    if (row.mark) drawText(dots, DMD_FONT_SMALL, '>', DMD_MARGIN, y, level);
    drawText(dots, DMD_FONT_SMALL, fit(DMD_FONT_SMALL, row.name, at - DMD_MARGIN - 7 - 4), DMD_MARGIN + 7, y, level);
    drawText(dots, DMD_FONT_SMALL, score, at, y, level);
  });
  return dots;
}

/** Les pages que le DMD montre tour à tour pour cette vue, et ce qui les fait revenir sans attendre. */
export function localBoardDmd(view: LocalBoardView): { key: string; pages: DmdDots[] } {
  if (view.mode === 'band') {
    const key = `band|${view.me.who.name}|${view.me.ball}|${view.overtake}`;
    if (view.overtake) return { key, pages: [headline(view.me.who.name, t('Passe en tête !'))] };
    const leader = view.others.find((o) => o.lead);
    if (leader) return { key, pages: [figure(t('Pour rejoindre {name}', { name: leader.who.name }), leader.points - view.me.points)] };
    const rows = [{ name: view.me.who.name, points: view.me.points, mark: true }, ...view.others.map((o) => ({ name: o.who.name, points: o.points, mark: false }))];
    return { key, pages: [scoresPage(rows, view.me.ball)] };
  }
  const { hero, state, rows } = view;
  const key = `${state}|${hero.who.name}|${hero.sub}`;
  const table = () => scoresPage(rows.map((r) => ({ name: r.who.name, points: r.points ?? 0, mark: Boolean(r.turn) || (state === 'end' && Boolean(r.lead)) })), state === 'turn' ? hero.sub : undefined);
  if (state === 'start') return { key, pages: [headline(hero.who.name, hero.kicker, hero.sub)] };
  if (state === 'last') return { key, pages: [figure(t('{name}, pour gagner', { name: hero.who.name }), view.need!.points)] };
  if (state === 'end') return { key, pages: [headline(hero.who.name, hero.kicker), table()] };
  return { key, pages: [headline(hero.who.name, hero.kicker, hero.sub), table()] };
}
