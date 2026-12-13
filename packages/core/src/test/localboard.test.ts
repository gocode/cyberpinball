import test from 'node:test';
import assert from 'node:assert/strict';
import { GameTracker, type GameSample } from '../gametracker';
import { LOCAL_END_MS, LOCAL_OVERTAKE_MS, LOCAL_TURN_MIN_MS, LocalBoard, duelWins, localBoardDmd, rematchOrder, scoresByChoice, type LocalBandView, type LocalBoardSetup, type LocalPanelView } from '../localboard';

const NAMES = ['Tom', 'Max', 'Léa', 'Zoé'];
const BESTS: number[][] = [[20_000_000], [60_000_000], [], []];
/** Les chiffres sans les espaces de formatage (insécables selon la langue). */
const plain = (s: string | undefined) => (s ?? '').replace(/\s/g, ' ');

function play(setup: Partial<LocalBoardSetup> = {}) {
  const board = new LocalBoard({ chosen: 2, balls: 3, player: (i) => ({ name: NAMES[i]!, bests: BESTS[i]! }), ...setup });
  const tracker = new GameTracker();
  let now = 0;
  const feed = (sample: Omit<GameSample, 'at'>, after = 1000) => {
    now += after;
    const ended = tracker.feed({ ...sample, at: now });
    board.feed({ ...sample, at: now }, tracker.currentGame(), now);
    if (ended?.finished) board.end(ended, now);
  };
  /** Deux relevés : un nouveau tour se confirme au second. */
  const turn = (player: number, ball: number, scores: number[], players = 2) => {
    feed({ inGame: true, ball, scores, player, players });
    feed({ inGame: true, ball, scores, player, players });
  };
  return { board, feed, turn, view: (after = 0) => board.view(now + after) };
}

test('appel Start : tant qu’un joueur choisi n’est pas entré', () => {
  const g = play();
  g.turn(1, 1, [0], 1);
  const view = g.view() as LocalPanelView;
  assert.equal(view.state, 'start');
  assert.equal(view.hero.who.name, 'Max');
  assert.equal(view.hero.sub, 'Joueur 2');
  assert.deepEqual(view.rows.map((r) => r.note ?? r.turn), ['Dans la partie', 'Appuie sur Start pour entrer']);
  g.turn(1, 1, [0, 0]);
  assert.equal((g.view() as LocalPanelView).state, 'turn');
});

test('pas d’appel Start quand l’inscription est automatique ; il revient si elle échoue', () => {
  let auto = true;
  const g = play({ auto: () => auto });
  g.turn(1, 1, [0], 1);
  const view = g.view() as LocalPanelView;
  assert.equal(view.state, 'turn');
  assert.equal(view.rows.length, 2);
  auto = false;
  assert.equal((g.view() as LocalPanelView).state, 'start');
});

test('grand tableau au changement de joueur, puis la bande aux premiers points', () => {
  const g = play();
  g.turn(1, 1, [0, 0]);
  g.turn(1, 1, [5_000_000, 0]);
  g.turn(2, 1, [5_000_000, 0]);
  const panel = g.view() as LocalPanelView;
  assert.equal(panel.state, 'turn');
  assert.equal(panel.hero.who.name, 'Max');
  assert.equal(panel.hero.sub, 'Bille 1 sur 3');
  assert.equal(plain(panel.gaps?.items[0]?.value), '5 000 000');
  assert.equal(panel.gaps?.items[0]?.by, 'sur Tom');
  // Aucun point : le tableau reste.
  assert.equal(g.view(LOCAL_TURN_MIN_MS + 1000)?.mode, 'panel');
  g.turn(2, 1, [5_000_000, 100_000]);
  const band = g.view(LOCAL_TURN_MIN_MS) as LocalBandView;
  assert.equal(band.mode, 'band');
  assert.equal(band.me.who.name, 'Max');
  assert.equal(plain(band.me.gap), 'À rattraper : 4 900 000');
});

test('dépassement : la bande le dit, quelques secondes', () => {
  const g = play();
  g.turn(1, 1, [0, 0]);
  g.turn(2, 1, [5_000_000, 0]);
  g.turn(2, 1, [5_000_000, 1_000_000]);
  g.view(LOCAL_TURN_MIN_MS);
  g.turn(2, 1, [5_000_000, 6_000_000]);
  const view = g.view() as LocalBandView;
  assert.equal(view.overtake, true);
  assert.equal(view.me.gap, 'Tu passes en tête !');
  const later = g.view(LOCAL_OVERTAKE_MS) as LocalBandView;
  assert.equal(later.overtake, false);
  assert.equal(plain(later.me.gap), 'Tu mènes de 1 000 000');
});

test('dernière bille : ce qu’il faut au dernier joueur pour gagner', () => {
  const g = play();
  g.turn(1, 3, [31_000_000, 8_000_000]);
  g.turn(2, 3, [31_000_000, 8_000_000]);
  const view = g.view() as LocalPanelView;
  assert.equal(view.state, 'last');
  assert.equal(view.need?.points, 23_000_000);
  assert.deepEqual(view.rows.map((r) => r.who.name), ['Tom', 'Max']);
});

test('fin : face-à-face et revanche, le perdant commence', () => {
  const g = play({ duel: [3, 3] });
  g.turn(1, 1, [0, 0]);
  g.turn(2, 3, [31_000_000, 8_000_000]);
  g.feed({ inGame: false, ball: 3, scores: [31_000_000, 30_000_000] });
  g.feed({ inGame: false, ball: 3, scores: [31_000_000, 30_000_000] }, 4000);
  const view = g.view() as LocalPanelView;
  assert.equal(view.state, 'end');
  assert.equal(view.hero.who.name, 'Tom');
  assert.equal(plain(view.hero.sub), '1 000 000 d’avance');
  assert.deepEqual(view.duel?.wins, [4, 3]);
  assert.equal(view.rematch?.text, 'Revanche : Max commence');
  assert.equal(view.rows[0]?.note, 'Record perso');
  assert.equal(view.rows[1]?.note, '2e meilleur score de Max');
  assert.equal(g.view(LOCAL_END_MS), undefined);
});

test('sans joueur en cours dans le relevé, ou seul : rien', () => {
  const unknown = play();
  unknown.feed({ inGame: true, ball: 1, scores: [1000, 0] });
  unknown.feed({ inGame: true, ball: 1, scores: [1000, 0] });
  assert.equal(unknown.view(), undefined);
  const alone = play({ chosen: undefined });
  alone.turn(1, 1, [1000], 1);
  assert.equal(alone.view(), undefined);
});

test('sans nombre de billes : ni « sur 3 » ni dernière bille', () => {
  const g = play({ balls: undefined });
  g.turn(2, 3, [31_000_000, 8_000_000]);
  const view = g.view() as LocalPanelView;
  assert.equal(view.state, 'turn');
  assert.equal(view.hero.sub, 'Bille 3');
});

test('face-à-face : les parties à la même heure, sans les scores d’invités', () => {
  const at = (day: number) => `2026-01-0${day}T10:00:00.000Z`;
  const mine = [{ at: at(1), score: 10, how: 'rom' as const }, { at: at(2), score: 5, how: 'rom' as const }, { at: at(3), score: 9, how: 'rom' as const }];
  const theirs = [{ at: at(1), score: 8, player: 2, given: true, how: 'rom' as const }, { at: at(2), score: 7, player: 2, given: true, how: 'rom' as const }, { at: at(3), score: 1, player: 2, given: false, how: 'rom' as const }];
  assert.deepEqual(duelWins(mine, theirs), [1, 1]);
});

test('DMD : des pages pour chaque vue', () => {
  const g = play();
  g.turn(1, 1, [0, 0]);
  const panel = localBoardDmd(g.view()!);
  assert.equal(panel.pages.length, 2);
  g.turn(1, 1, [5_000_000, 0]);
  const band = localBoardDmd(g.view(LOCAL_TURN_MIN_MS)!);
  assert.equal(band.pages.length, 1);
  assert.notEqual(band.key, panel.key);
  assert.ok(band.pages[0]!.some((v) => v > 0));
});

const REMATCH = { buttons: { confirm: 'Valider', back: 'Retour' }, rematchable: () => true };
/** Finit la partie en cours : table revenue à l'attente, assez longtemps pour que le suivi la compte finie. */
const finish = (g: ReturnType<typeof play>, scores: number[]) => {
  g.feed({ inGame: false, ball: 3, scores });
  g.feed({ inGame: false, ball: 3, scores }, 4000);
};

test('revanche : l’ordre du perdant, les autres gardent le leur', () => {
  assert.deepEqual(rematchOrder([0, 1, 2, 3], [31, 30], 2), [1, 0, 2, 3]);
  assert.deepEqual(rematchOrder([1, 0, 2, 3], [31, 30], 2), [0, 1, 2, 3]);
  assert.deepEqual(rematchOrder([0, 1, 2, 3], [50, 10, 30], 3), [1, 0, 2, 3]);
  assert.deepEqual(rematchOrder([2, 0, 1, 3], [50, 10, 30], 3), [0, 2, 1, 3]);
  // Égalité : même ordre.
  assert.deepEqual(rematchOrder([1, 0, 2, 3], [30, 30], 2), [1, 0, 2, 3]);
  // Les scores, rangés chez le joueur du choix de départ.
  assert.deepEqual(scoresByChoice([9, 5], [1, 0, 2, 3]), [5, 9]);
  assert.deepEqual(scoresByChoice([10, 20, 30], [2, 0, 1, 3]), [20, 30, 10]);
});

test('revanche depuis la table : offerte après les initiales, deux revanches de suite à l’ordre inversé', () => {
  const g = play({ duel: [3, 3], ...REMATCH });
  g.turn(1, 1, [0, 0]);
  g.turn(2, 3, [31_000_000, 8_000_000]);
  finish(g, [31_000_000, 30_000_000]);
  // Les initiales ne sont pas validées : le tableau de fin n'offre rien.
  assert.equal((g.view() as LocalPanelView).rematch, undefined);
  assert.equal(g.board.hasOffer(), true);
  assert.equal(g.board.rematch(), undefined, 'rien ne se lance avant d’être offert');
  assert.equal(g.board.arm(), true);
  const offered = g.view() as LocalPanelView;
  assert.equal(offered.rematch?.text, 'Revanche : Max commence');
  assert.equal(offered.rematch?.hint, 'Valider : revanche · Retour : sortir');
  assert.equal(offered.rematch?.choices, true);
  assert.equal(g.board.offered(0), true);
  assert.deepEqual(g.board.rematch(), [1, 0, 2, 3]);
  assert.equal(g.view(), undefined, 'le tableau de fin s’efface');
  assert.equal(g.board.offered(0), false);
  // Revanche : Max est à la place 1, Tom à la place 2.
  g.turn(1, 1, [0, 0]);
  const live = g.view() as LocalBandView | LocalPanelView;
  assert.equal(live.mode === 'panel' ? live.hero.who.name : live.me.who.name, 'Max');
  g.turn(2, 3, [9_000_000, 5_000_000]);
  finish(g, [9_000_000, 5_000_000]);
  const end = g.view() as LocalPanelView;
  assert.equal(end.state, 'end');
  assert.equal(end.hero.who.name, 'Max', 'Max, place 1, gagne');
  // Le face-à-face reste par joueur : Tom 4, Max 3, puis Max 4.
  assert.deepEqual(end.duel?.wins, [4, 4]);
  assert.deepEqual(end.duel?.who.map((w) => w.name), ['Tom', 'Max']);
  assert.equal(end.rematch, undefined);
  assert.equal(g.board.arm(), true);
  assert.equal((g.view() as LocalPanelView).rematch?.text, 'Revanche : Tom commence');
  assert.deepEqual(g.board.rematch(), [0, 1, 2, 3], 'Tom, le perdant, recommence : ordre de départ');
});

test('revanche : pas de choix sans inscription automatique, comme avant', () => {
  const gone = play({ ...REMATCH, rematchable: () => false });
  gone.turn(1, 1, [0, 0]);
  gone.turn(2, 3, [31_000_000, 8_000_000]);
  finish(gone, [31_000_000, 30_000_000]);
  assert.equal(gone.board.hasOffer(), false);
  assert.equal((gone.view() as LocalPanelView).rematch?.hint, 'Quitte la table pour la lancer');
  assert.equal(gone.board.rematch(), undefined);
  const tie = play({ ...REMATCH, rematchable: () => false });
  tie.turn(1, 1, [0, 0]);
  tie.turn(2, 3, [30_000_000, 30_000_000]);
  finish(tie, [30_000_000, 30_000_000]);
  assert.equal((tie.view() as LocalPanelView).rematch, undefined);
});
