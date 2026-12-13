// Tour par tour automatique (autojoin.ts, app/src/auto-join.ts) : jamais plus de joueurs que choisi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AutoJoin, IniDocument, StartGate, STARTGATE_LOAD_MS, STARTGATE_STALE_MS, type AutoJoinSample, type AutoJoinTick } from '../index';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const app = require(path.join(REPO_ROOT, 'app', 'dist', 'auto-join.js')) as {
  autoJoinKeys(ini: string, log: (line: string) => void, o: { dataDir: string; block?: boolean; buttons?: unknown }): { coin: number; start: number; blocked?: { keys: number[] }; restore(): void } | undefined;
  restoreAutoJoinKeys(dataDir: string, log: (line: string) => void): void;
  startAutoJoin(options: object): { sample(sample: AutoJoinSample): void; stop(): void; settle(): void; again(): void; canAgain(): boolean };
};

/** Une partie jouée dix fois par seconde : la table inscrit un joueur à chaque Start. */
function play(join: AutoJoin, o: { seconds?: number; table?: (starts: number, now: number) => Partial<AutoJoinTick>; price?: number } = {}) {
  const presses: string[] = [];
  let coins = 0;
  let players = 0;
  let humanStarts = 0;
  for (let now = 0; now <= (o.seconds ?? 120) * 1000; now += 100) {
    const extra = o.table?.(join.starts, now) ?? {};
    if (extra.playerStarts !== undefined && extra.playerStarts > humanStarts) {
      players += extra.playerStarts - humanStarts;
      humanStarts = extra.playerStarts;
    }
    const sample: AutoJoinSample = { inGame: players > 0, ball: 1, ...(players ? { players } : {}) };
    const result = join.tick({ now, foreground: true, sample: join.counts ? sample : undefined, playerStarts: 0, ...extra });
    if (result.press === 'coin') coins++;
    if (result.press === 'start' && coins >= (o.price ?? 1)) {
      coins -= o.price ?? 1;
      players = Math.min(4, players + 1);
    }
    if (result.press) presses.push(result.press);
  }
  return { players, presses };
}

test('avec relevé : un crédit et un Start par joueur, puis plus rien', () => {
  const join = new AutoJoin(3, true);
  const r = play(join);
  assert.equal(r.players, 3);
  assert.equal(join.outcome, 'complete');
  assert.deepEqual(r.presses, ['coin', 'start', 'coin', 'start', 'coin', 'start']);
});

test('avec relevé : un joueur manquant est recommencé (crédit à deux pièces)', () => {
  const join = new AutoJoin(2, true);
  assert.equal(play(join, { price: 2 }).players, 2);
  assert.equal(join.outcome, 'complete');
});

test('avec relevé : un Start du joueur entre-temps compte, jamais plus que choisi', () => {
  const join = new AutoJoin(2, true);
  const r = play(join, { table: (starts) => ({ playerStarts: starts >= 1 ? 1 : 0 }) });
  assert.equal(r.players, 2);
  assert.equal(join.starts, 1);
});

test('aucun appui après la bille 1, ni après la fin de la partie', () => {
  for (const sample of [{ inGame: true, ball: 2, players: 1 }, undefined]) {
    const join = new AutoJoin(4, true);
    const r = play(join, { table: (starts, now) => (now < 6000 ? {} : { sample: sample ?? { inGame: false, ball: 1 } }) });
    assert.equal(join.outcome, 'incomplete');
    assert.ok(r.presses.length <= 3 * 2, r.presses.join(' '));
  }
});

test('table muette : abandon après quelques essais', () => {
  const join = new AutoJoin(2, true);
  play(join, { price: 99, seconds: 600 });
  assert.equal(join.outcome, 'incomplete');
  assert.equal(join.starts, 8);
});

test('VPX pas au premier plan : rien n’est envoyé', () => {
  const join = new AutoJoin(2, true);
  assert.deepEqual(play(join, { table: () => ({ foreground: false }) }).presses, []);
});

test('sans relevé : rien avant le Start du joueur, puis les autres seulement', () => {
  const idle = new AutoJoin(3, false);
  assert.deepEqual(play(idle).presses, []);
  const join = new AutoJoin(3, false);
  const r = play(join, { table: (_s, now) => ({ playerStarts: now >= 20_000 ? 1 : 0 }) });
  assert.equal(r.players, 3);
  assert.equal(join.starts, 2);
  assert.equal(join.outcome, 'sent');
});

test('Start et monnayeur sans touche de clavier : une touche ajoutée dans VPX, puis retirée', () => {
  const ini = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'autojoin-')), 'VPinballX.ini');
  fs.writeFileSync(ini, '[Input]\nMapping.Start = SDLJoy_0300;7\nMapping.Credit1 = Key;34\n');
  const keys = app.autoJoinKeys(ini, () => undefined, { dataDir: path.dirname(ini) })!;
  const value = () => IniDocument.parse(fs.readFileSync(ini, 'utf8')).get('Input', 'Mapping.Start');
  assert.equal(value(), 'SDLJoy_0300;7 | Key;114');
  assert.deepEqual([keys.coin, keys.start], [0x35, 0x86]);
  keys.restore();
  assert.equal(value(), 'SDLJoy_0300;7');
});

test('session : les touches partent seulement quand VPX a le premier plan, le joueur est prévenu', () => {
  let now = 0;
  let tick = () => undefined as void;
  let front = 1;
  const keys: [number, boolean][] = [];
  const said: (string | undefined)[] = [];
  const log: string[] = [];
  const session = app.startAutoJoin({
    table: 't', wanted: 2, counts: true, keys: { coin: 1, start: 2, restore: () => undefined }, buttons: undefined,
    gamePid: () => 7, say: (m?: string) => said.push(m), log: (l: string) => log.push(l),
    system: { foregroundPid: () => front, key: (vk: number, down: boolean) => void keys.push([vk, down]), watchStart: () => () => undefined, every: (_ms: number, f: () => void) => ((tick = f), () => undefined), later: (_ms: number, run: () => void) => run(), now: () => now },
  });
  session.sample({ inGame: false, ball: 1 });
  for (; now < 5000; now += 100) tick();
  assert.equal(keys.length, 0);
  front = 7;
  for (; now < 8000; now += 100) tick();
  session.sample({ inGame: true, ball: 1, players: 2 });
  tick();
  assert.deepEqual(keys.filter(([, down]) => down).map(([vk]) => vk), [1, 2]);
  assert.ok(said.includes('2 joueurs inscrits.'));
  assert.ok(log.some((l) => l.includes('2 choisis, 2 inscrits')));
  session.stop();
});

const startIni = (start: string) => {
  const ini = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'autojoin-')), 'VPinballX.ini');
  fs.writeFileSync(ini, `[Input]\nMapping.Start = ${start}\nMapping.Credit1 = Key;34\n`);
  return { ini, dataDir: path.dirname(ini), value: () => IniDocument.parse(fs.readFileSync(ini, 'utf8')).get('Input', 'Mapping.Start') };
};

test('Start condamné : VPX ne le lit plus que sur notre touche, remis même après un arrêt brutal', () => {
  const f = startIni('Key;30');
  const keys = app.autoJoinKeys(f.ini, () => undefined, { dataDir: f.dataDir, block: true })!;
  assert.equal(f.value(), 'Key;114');
  assert.deepEqual([keys.start, keys.blocked?.keys], [0x86, [0x31]]);
  // Arrêt brutal : restore() jamais appelé, le démarrage suivant répare.
  app.restoreAutoJoinKeys(f.dataDir, () => undefined);
  assert.equal(f.value(), 'Key;30');
  assert.equal(fs.existsSync(path.join(f.dataDir, 'tour-par-tour.json')), false);
});

test('Start sans équivalent à relayer (manette que la borne ne connaît pas) : rien n’est condamné', () => {
  const f = startIni('SDLJoy_0300;7 | Key;30');
  const keys = app.autoJoinKeys(f.ini, () => undefined, { dataDir: f.dataDir, block: true })!;
  assert.equal(keys.blocked, undefined);
  assert.equal(f.value(), 'SDLJoy_0300;7 | Key;30');
});

test('Start condamné : les appuis du joueur ne passent que pour les initiales, ou si l’inscription abandonne', () => {
  let now = 0;
  let press = (_down: boolean) => undefined as void;
  const keys: [number, boolean][] = [];
  const said: (string | undefined)[] = [];
  let tick = () => undefined as void;
  const session = app.startAutoJoin({
    table: 't', wanted: 2, counts: true, keys: { coin: 1, start: 2, blocked: { keys: [9] }, restore: () => undefined }, buttons: undefined,
    gamePid: () => 7, say: (m?: string) => said.push(m), log: () => undefined,
    system: { foregroundPid: () => 7, key: (vk: number, down: boolean) => void keys.push([vk, down]), watchStart: (_b: unknown, _v: number[], _o: () => boolean, on: (down: boolean) => void) => ((press = on), () => undefined), every: (_ms: number, f: () => void) => ((tick = f), () => undefined), later: (_ms: number, run: () => void) => run(), now: () => now },
  });
  const tap = () => {
    now += 1000;
    const before = keys.length;
    press(true);
    press(false);
    return keys.length > before;
  };
  assert.equal(tap(), false, 'table qui charge');
  session.sample({ inGame: false, ball: 1 });
  assert.equal(tap(), false, 'avant la partie');
  session.sample({ inGame: true, ball: 1, players: 2 });
  tick();
  assert.equal(tap(), false, 'un joueur de trop');
  session.sample({ inGame: true, ball: 3, players: 2 });
  assert.equal(tap(), false, 'dernière bille');
  session.sample({ inGame: false, ball: 3 });
  assert.equal(tap(), true, 'initiales');
  assert.deepEqual(keys.slice(-2), [[2, true], [2, false]]);
  session.stop();
});

test('Start condamné : relevé muet ou jamais lu, inscription abandonnée ou sans nombre de joueurs', () => {
  const gate = new StartGate(2, true, 0);
  assert.equal(gate.allows(1000, false), false);
  assert.equal(gate.allows(STARTGATE_LOAD_MS + 1, false), true);
  gate.feed({ inGame: true, ball: 1, players: 1 }, 1000);
  assert.equal(gate.allows(2000, false), false);
  assert.equal(gate.allows(2000, true), true);
  assert.equal(gate.allows(1000 + STARTGATE_STALE_MS + 1, false), true);
  const blind = new StartGate(2, false, 0);
  blind.feed({ inGame: false, ball: 1 }, 100);
  assert.equal(blind.allows(200, false), true, 'le premier Start lance la partie');
  assert.equal(blind.allows(900, false), false);
  blind.feed({ inGame: true, ball: 1 }, 1000);
  assert.equal(blind.allows(9000, false), false);
});

test('revanche : mêmes joueurs réinscrits, Start de nouveau condamné, plus rien pour le joueur après les initiales', () => {
  let now = 0;
  let press = (_down: boolean) => undefined as void;
  const keys: [number, boolean][] = [];
  let tick = () => undefined as void;
  const log: string[] = [];
  const session = app.startAutoJoin({
    table: 't', wanted: 2, counts: true, keys: { coin: 1, start: 2, blocked: { keys: [9] }, restore: () => undefined }, buttons: undefined,
    gamePid: () => 7, say: () => undefined, log: (l: string) => log.push(l),
    system: { now: () => now, foregroundPid: () => 7, key: (vk: number, down: boolean) => void keys.push([vk, down]), watchStart: (_b: unknown, _v: number[], _o: () => boolean, on: (down: boolean) => void) => ((press = on), () => undefined), every: (_ms: number, f: () => void) => ((tick = f), () => undefined), later: () => undefined },
  });
  const tap = () => {
    now += 1000;
    const before = keys.length;
    press(true);
    press(false);
    return keys.length > before;
  };
  const run = (ms: number) => {
    for (const end = now + ms; now < end; now += 100) tick();
  };
  assert.equal(session.canAgain(), true);
  session.sample({ inGame: false, ball: 1 });
  run(3000);
  session.sample({ inGame: true, ball: 1, players: 2 });
  run(200);
  session.sample({ inGame: true, ball: 3, players: 2 });
  session.sample({ inGame: false, ball: 3 });
  assert.equal(tap(), true, 'initiales');
  // Les initiales sont validées : Start ne passe plus du tout.
  session.settle();
  assert.equal(tap(), false);
  keys.length = 0;
  // Revanche : la table est à l'attente, on réinscrit deux joueurs.
  session.again();
  session.sample({ inGame: false, ball: 1 });
  assert.equal(tap(), false, 'Start du joueur retenu pendant la réinscription');
  run(6000);
  assert.deepEqual(keys.filter(([, down]) => down).map(([vk]) => vk).slice(0, 4), [1, 2, 1, 2].slice(0, keys.filter(([, down]) => down).length > 3 ? 4 : keys.filter(([, down]) => down).length));
  assert.ok(keys.filter(([vk, down]) => down && vk === 2).length >= 1, 'notre Start est reparti');
  session.sample({ inGame: true, ball: 1, players: 2 });
  run(200);
  assert.ok(log.some((l) => l.includes('revanche, 2 joueurs réinscrits')));
  assert.equal(session.canAgain(), true);
  session.stop();
});
