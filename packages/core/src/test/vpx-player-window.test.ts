// Invariant : un VPX dont la fenêtre de jeu existe ne reste jamais derrière l'écran de chargement
// (app/src/vpx-player-window.ts). Cas réel : PinCab du 10/12/2026, Stranger Things SE 2.0, VPX 10.7.4.
import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface Win { pid: number; title: string; visible: boolean }
const mod = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-player-window.js')) as {
  findPlayerWindow: (windows: Win[], opts: { childPid: number; relatedPids: ReadonlySet<number>; titles: readonly string[] }) => { window: Win; adopted: boolean } | undefined;
  newRelatedPids: (current: readonly number[], before: ReadonlySet<number>, childPid: number) => Set<number>;
  playerWindowTimeoutHints: (input: { foreign: readonly { pid: number; title: string }[]; pinupBefore: readonly number[] }) => string[];
};
const TITLES = ['Visual Pinball Player', 'Visual Pinball VR Preview'];
const win = (pid: number, title: string, visible = true) => ({ pid, title, visible });

test('fenêtre de jeu du processus lancé : trouvée, pas adoptée', () => {
  const r = mod.findPlayerWindow([win(1, 'Autre'), win(100, 'Visual Pinball Player')], { childPid: 100, relatedPids: new Set(), titles: TITLES });
  assert.deepEqual(r && { pid: r.window.pid, adopted: r.adopted }, { pid: 100, adopted: false });
});

test('fenêtre de jeu chez un processus VPX apparu depuis le lancement : adoptée', () => {
  const r = mod.findPlayerWindow([win(15204, 'Visual Pinball Player')], { childPid: 100, relatedPids: new Set([15204]), titles: TITLES });
  assert.deepEqual(r && { pid: r.window.pid, adopted: r.adopted }, { pid: 15204, adopted: true });
});

test('fenêtre d’un processus d’avant le lancement ou étranger : jamais prise', () => {
  const windows = [win(15204, 'Visual Pinball Player')];
  assert.equal(mod.findPlayerWindow(windows, { childPid: 100, relatedPids: new Set(), titles: TITLES }), undefined);
  const before = new Set([15204]);
  const related = mod.newRelatedPids([15204, 100, 200], before, 100);
  assert.deepEqual([...related], [200]);
  assert.equal(mod.findPlayerWindow(windows, { childPid: 100, relatedPids: related, titles: TITLES }), undefined);
});

test('fenêtre invisible ou d’un autre titre : ignorée, celle du processus lancé passe d’abord', () => {
  assert.equal(mod.findPlayerWindow([win(100, 'Visual Pinball Player', false)], { childPid: 100, relatedPids: new Set(), titles: TITLES }), undefined);
  assert.equal(mod.findPlayerWindow([win(100, 'Visual Pinball')], { childPid: 100, relatedPids: new Set(), titles: TITLES }), undefined);
  const r = mod.findPlayerWindow([win(200, 'Visual Pinball Player'), win(100, 'Visual Pinball Player')], { childPid: 100, relatedPids: new Set([200]), titles: TITLES });
  assert.equal(r?.window.pid, 100);
});

test('échec sur délai : dit la fenêtre vue ailleurs et le PinUP Player d’avant la partie', () => {
  assert.deepEqual(mod.playerWindowTimeoutHints({ foreign: [], pinupBefore: [] }), []);
  const hints = mod.playerWindowTimeoutHints({ foreign: [{ pid: 15204, title: 'Visual Pinball Player' }], pinupBefore: [4564] });
  assert.equal(hints.length, 2);
  assert.match(hints[0]!, /15204/);
  assert.match(hints[1]!, /4564/);
});
