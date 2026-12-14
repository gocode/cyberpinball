// Score des tables sans ROM lu dans les variables du script (demande du 13/12/2026) : recette choisie
// d'après les déclarations du script, valeurs écrites par VPX corrigé (série 27) traduites en
// échantillons pour le suivi des parties. Scripts d'essai inventés, sur le modèle des familles relevées.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GameTracker,
  SOCLE_RECIPE,
  ScriptScoreDecoder,
  parseScriptVars,
  scriptGlobals,
  scriptScoreNames,
  scriptScoreRecipe,
  scriptVarsRequest,
  type ScriptScoreRecipe,
} from '../index';

const lines = (...l: string[]) => l.join('\r\n');

const SOCLE = lines(
  'Option Explicit',
  "' Score(4) : un score par joueur",
  'Const BallsPerGame = 3',
  'Dim Score(4), CurrentPlayer, PlayersPlayingGame',
  'Dim BallsRemaining(4)',
  'Dim bGameInPlay',
  'Sub AddScore(points)',
  '  Dim Total',
  '  Score(CurrentPlayer) = Score(CurrentPlayer) + points',
  'End Sub',
);

test('socle : Score(4), CurrentPlayer, PlayersPlayingGame, BallsRemaining(4), bGameInPlay', () => {
  const r = scriptScoreRecipe(SOCLE);
  assert.ok(r);
  assert.deepEqual(r.score, { kind: 'value', name: 'Score', zeroBased: false });
  assert.deepEqual(r.player, { name: 'CurrentPlayer', zeroBased: false });
  assert.equal(r.players, 'PlayersPlayingGame');
  assert.equal(r.inGame, 'bGameInPlay');
  assert.deepEqual(r.ball, { name: 'BallsRemaining', countdown: true });
  assert.equal(r.ballsPerGame, 'BallsPerGame');
  assert.equal(r.guessed, false);
  assert.equal(scriptVarsRequest(r), 'Score\nCurrentPlayer\nPlayersPlayingGame\nbGameInPlay\nBallsRemaining\nBallsPerGame\n');
});

test('seules les déclarations du niveau du fichier comptent : locales, paramètres, Private, membres de classe', () => {
  const g = scriptGlobals(lines(
    'Dim Gi : Gi = 1',
    'Private Secret',
    'Sub ShowScores(P1Score, P2Score)',
    '  Dim LocalScore',
    'End Sub',
    'Public Function Bonus() : Dim Inner : End Function',
    'Class PlayerState',
    '  Public Score, BallsRemaining',
    '  Private Hidden',
    '  Public Property Get Extra : Extra = 1 : End Property',
    'End Class',
    'Dim Players : Players = 1',
    'Undeclared = 5',
    'Dim A, _',
    '  B(3)',
    "Dim Quote ' Dim NotThis",
  ));
  assert.deepEqual([...g.vars.keys()].sort(), ['a', 'b', 'gi', 'players', 'quote', 'undeclared']);
  assert.equal(g.vars.get('b')?.array, true);
  assert.deepEqual([...g.classMembers].sort(), ['ballsremaining', 'extra', 'score']);
});

test('familles voisines : nvScore, anScore compté depuis 0, PlayerScore, Player(i).Score, P1Score à P4Score, Score unique', () => {
  const nv = scriptScoreRecipe(lines('Dim nvScore(4), CurrentPlayer, PlayersPlayingGame, BallsRemaining(4)', 'Dim VpGameInPlay'));
  assert.deepEqual(nv?.score, { kind: 'value', name: 'nvScore', zeroBased: false });
  assert.equal(nv?.inGame, 'VpGameInPlay');

  const an = scriptScoreRecipe(lines('Dim anScore(4)', 'Dim nPlayer, nPlayersInGame, bGameInPlay, nBall'));
  assert.deepEqual(an?.score, { kind: 'value', name: 'anScore', zeroBased: true });
  assert.deepEqual(an?.player, { name: 'nPlayer', zeroBased: true });
  assert.equal(an?.players, 'nPlayersInGame');
  assert.deepEqual(an?.ball, { name: 'nBall', countdown: false });

  const ps = scriptScoreRecipe(lines('Dim PlayerScore(4), CurrentPlayer, GameOn, Players, BallNum'));
  assert.deepEqual(ps?.score, { kind: 'value', name: 'PlayerScore', zeroBased: false });
  assert.equal(ps?.inGame, 'GameOn');
  assert.equal(ps?.players, 'Players');
  assert.deepEqual(ps?.ball, { name: 'BallNum', countdown: false });

  const objects = scriptScoreRecipe(lines(
    'Dim Player0, Player1, Player2, Player3, Player4, Player',
    'Dim CurrentPlayer, PlayersPlayingGame, bGameInPlay, BallInPlay',
    'Class PlayerState',
    '  Public Score',
    'End Class',
    'Player = Array(Player0, Player1, Player2, Player3, Player4)',
  ));
  assert.deepEqual(objects?.score, { kind: 'property', name: 'Player', property: 'Score', zeroBased: false });
  assert.ok(objects && scriptScoreNames(objects).includes('Player.Score'));

  // « score » y est le nombre de points à ajouter : les variables par joueur passent devant.
  const slots = scriptScoreRecipe(lines('Dim P1Score, P2Score, P3Score, P4Score', 'Public score, gameon', 'Dim players, BallNum'));
  assert.deepEqual(slots?.score, { kind: 'slots', names: ['P1Score', 'P2Score', 'P3Score', 'P4Score'] });
  assert.equal(slots?.inGame, 'gameon');

  const single = scriptScoreRecipe(lines('Dim Ball, Balls, Score, InProgress'));
  assert.deepEqual(single?.score, { kind: 'value', name: 'Score', zeroBased: false });
  assert.equal(single?.inGame, 'InProgress');
  assert.deepEqual(single?.ball, { name: 'Ball', countdown: false });
});

test('aucune recette sans score déclaré, ni pour VPinSPA ; le socle pour un script illisible', () => {
  assert.equal(scriptScoreRecipe(lines('Dim Lights(10)', 'Sub Score_Hit : End Sub')), undefined);
  assert.equal(scriptScoreRecipe(lines('Dim Score(4)', 'Set SPA = CreateObject("VPinSPA.Server")')), undefined);
  assert.ok(scriptScoreRecipe(lines('Dim Score(4)', "' VPinSPA n'est pas utilisé")));
  assert.equal(scriptScoreRecipe(undefined), SOCLE_RECIPE);
  assert.equal(SOCLE_RECIPE.guessed, true);
});

test('fichier écrit par VPX : lu seulement complet et bien formé', () => {
  assert.deepEqual(parseScriptVars('{"t":1250,"v":{"Score":[null,1200,0,0,0],"bGameInPlay":true}}'), { t: 1250, v: { Score: [null, 1200, 0, 0, 0], bGameInPlay: true } });
  assert.equal(parseScriptVars('{"t":1250,"v":{"Score":[nu'), undefined);
  assert.equal(parseScriptVars('{"v":{}}'), undefined);
  assert.equal(parseScriptVars('[]'), undefined);
});

const at = (t: number, v: Record<string, unknown>) => ({ t, v });

test('décodage du socle : case 0 ignorée, joueurs de la partie, bille comptée à rebours', () => {
  const d = new ScriptScoreDecoder(scriptScoreRecipe(SOCLE)!);
  // Avant la partie : Empty partout.
  assert.deepEqual(d.decode(at(0, { Score: [null, null, null, null, null], CurrentPlayer: null, PlayersPlayingGame: null, bGameInPlay: null, BallsRemaining: [null, null, null, null, null], BallsPerGame: 3 }), 0),
    { at: 0, inGame: false, ball: 0, scores: [0] });
  const s = d.decode(at(1000, { Score: [0, 1200, 300, 0, 0], CurrentPlayer: 2, PlayersPlayingGame: 2, bGameInPlay: true, BallsRemaining: [0, 2, 3, 0, 0], BallsPerGame: 3 }), 1000);
  assert.deepEqual(s, { at: 1000, inGame: true, ball: 1, scores: [1200, 300], players: 2, player: 2 });
  const later = d.decode(at(2000, { Score: [0, 1200, 900, 0, 0], CurrentPlayer: 2, PlayersPlayingGame: 2, bGameInPlay: true, BallsRemaining: [0, 2, 2, 0, 0], BallsPerGame: 3 }), 2000);
  assert.equal(later?.ball, 2);
  // Bille gagnée : le compte à rebours remonte, la bille ne recule pas.
  const extra = d.decode(at(3000, { Score: [0, 1200, 950, 0, 0], CurrentPlayer: 2, PlayersPlayingGame: 2, bGameInPlay: true, BallsRemaining: [0, 2, 3, 0, 0], BallsPerGame: 3 }), 3000);
  assert.equal(extra?.ball, 2);
});

test('décodage : compté depuis 0, objets, variables par joueur, score unique, au-delà de 2^31', () => {
  const an = new ScriptScoreDecoder(scriptScoreRecipe(lines('Dim anScore(4)', 'Dim nPlayer, nPlayersInGame, bGameInPlay, nBall'))!);
  assert.deepEqual(an.decode(at(0, { anScore: [500, 0, 0, 0, 0], nPlayer: 0, nPlayersInGame: 1, bGameInPlay: -1, nBall: 2 }), 5),
    { at: 5, inGame: true, ball: 2, scores: [500], players: 1, player: 1 });

  const objects = new ScriptScoreDecoder({ score: { kind: 'property', name: 'Player', property: 'Score', zeroBased: false }, guessed: false });
  assert.deepEqual(objects.decode(at(0, { 'Player.Score': [null, 3000000000, 10, 0, 0] }), 0)?.scores, [3000000000, 10]);

  const slots = new ScriptScoreDecoder(scriptScoreRecipe(lines('Dim P1Score, P2Score, P3Score, P4Score', 'Public score, gameon', 'Dim players, BallNum'))!);
  assert.deepEqual(slots.decode(at(0, { P1Score: 4200, P2Score: null, P3Score: null, P4Score: null, gameon: 1, players: 1, BallNum: 1 }), 0),
    { at: 0, inGame: true, ball: 1, scores: [4200], players: 1 });
  assert.deepEqual(slots.decode(at(0, { P1Score: null, P2Score: null, P3Score: null, P4Score: null, gameon: 0 }), 0), undefined);

  const single = new ScriptScoreDecoder(scriptScoreRecipe(lines('Dim Ball, Balls, Score, InProgress'))!);
  assert.deepEqual(single.decode(at(0, { Score: 12345, InProgress: true, Ball: 3, Balls: 3 }), 0), { at: 0, inGame: true, ball: 3, scores: [12345] });

  // Nom absent du script (socle sur un script protégé qui ne le suit pas) : rien à relever.
  assert.equal(new ScriptScoreDecoder(SOCLE_RECIPE).decode(at(0, { Score: null, CurrentPlayer: null }), 0), undefined);
});

test('sans variable de partie en cours : en partie dès qu’un score est marqué', () => {
  const r: ScriptScoreRecipe = { score: { kind: 'value', name: 'Score', zeroBased: false }, guessed: false };
  const d = new ScriptScoreDecoder(r);
  assert.equal(d.decode(at(0, { Score: [0, 0, 0, 0, 0] }), 0)?.inGame, false);
  assert.equal(d.decode(at(0, { Score: [0, 10, 0, 0, 0] }), 0)?.inGame, true);
});

test('suivi des parties : deux parties d’une session, chacune avec son score', () => {
  const d = new ScriptScoreDecoder(scriptScoreRecipe(SOCLE)!);
  const tracker = new GameTracker();
  const feed = (ms: number, score: number, inGame: boolean, remaining: number) => {
    const s = d.decode(at(ms, { Score: [0, score, 0, 0, 0], CurrentPlayer: 1, PlayersPlayingGame: 1, bGameInPlay: inGame, BallsRemaining: [0, remaining, 0, 0, 0], BallsPerGame: 3 }), ms);
    assert.ok(s);
    tracker.feed(s);
  };
  feed(0, 0, false, 0);
  feed(1000, 0, true, 3);
  feed(2000, 5000, true, 3);
  feed(3000, 9000, true, 2);
  feed(4000, 12000, true, 3); // bille gagnée
  feed(5000, 15000, true, 1);
  feed(6000, 15000, false, 0);
  feed(10000, 15000, false, 0);
  feed(11000, 0, true, 3);
  feed(12000, 700, true, 3);
  const games = tracker.games();
  assert.equal(games.length, 2);
  assert.deepEqual(games[0]!.scores, [15000]);
  assert.equal(games[0]!.finished, true);
  assert.equal(games[0]!.ball, 3);
  assert.deepEqual(games[1]!.scores, [700]);
  assert.equal(games[1]!.finished, false);
});
