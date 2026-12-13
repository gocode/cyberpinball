// Tour par tour automatique (autojoin.ts, app/src/auto-join.ts) : jamais plus de joueurs que choisi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AutoJoin, IniDocument, type AutoJoinSample, type AutoJoinTick } from '../index';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const app = require(path.join(REPO_ROOT, 'app', 'dist', 'auto-join.js')) as {
  autoJoinKeys(ini: string, log: (line: string) => void): { coin: number; start: number; restore(): void } | undefined;
  startAutoJoin(options: object): { sample(sample: AutoJoinSample): void; stop(): void };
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
  const keys = app.autoJoinKeys(ini, () => undefined)!;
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
