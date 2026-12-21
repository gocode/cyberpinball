// 20/12/2026, Guardians en VPX d'essai 10.9 : l'écran de chargement et les fenêtres de VPX se disputent le premier
// plan, Exit sans effet, journal arrêté. Garde-fous : reprises bornées, Exit pendant le chargement, blocage écrit
// par un fil à part, avertissement avant le choix du VPX d'essai pour une table UnSpike.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const guard = require(path.join(REPO_ROOT, 'app', 'dist', 'focus-guard.js')) as {
  createRetakeGuard(o: { max: number; windowMs: number; pauseMs: number }): { allow(now: number): boolean; justTripped(): boolean };
};
const freeze = require(path.join(REPO_ROOT, 'app', 'dist', 'freeze-watch.js')) as {
  startFreezeWatch(o: { file: string; staleMs?: number; beatMs?: number; pollMs?: number }): { setActive(a: boolean): void; stop(): void };
};
const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');

test('reprises du premier plan : bornées, une pause, un diagnostic, puis elles reprennent', () => {
  const g = guard.createRetakeGuard({ max: 3, windowMs: 1000, pauseMs: 2000 });
  assert.deepEqual([0, 100, 200].map((t) => g.allow(t)), [true, true, true]);
  assert.equal(g.allow(300), false, 'la quatrième dans la fenêtre : refusée');
  assert.equal(g.justTripped(), true);
  assert.equal(g.justTripped(), false, 'le diagnostic ne part qu’une fois');
  assert.equal(g.allow(1500), false, 'en pause');
  assert.equal(g.allow(2400), true, 'la pause finie, elle reprend');
  const slow = guard.createRetakeGuard({ max: 3, windowMs: 1000, pauseMs: 2000 });
  assert.ok([0, 600, 1200, 1800, 2400, 3000].every((t) => slow.allow(t)), 'un rythme normal n’est jamais freiné');
});

test('le lanceur, l’écran de chargement et la remise derrière le jeu Stern passent par le garde-fou', () => {
  assert.match(read('app/src/launcher.ts'), /focusGuard\.allow\(Date\.now\(\)\)[\s\S]{0,80}bringToFront\(player\)/);
  assert.match(read('app/src/game-screens.ts'), /guard\.allow\(Date\.now\(\)\)[\s\S]{0,400}se disputent le premier plan/);
  assert.match(read('app/src/game-screens.ts'), /spikeTopGuard\.allow\(Date\.now\(\)\)/);
});

test('Exit de la borne ferme la partie UnSpike pendant le chargement et après le plafond', () => {
  const main = read('app/src/frontend.ts');
  assert.match(main, /const stopSternExit = sternGame && simulated === undefined[\s\S]{0,120}watchExitWhileWaiting\(\(\) => sternBoot !== undefined \|\| sternStuck, \(\) => \{[\s\S]{0,260}game\.stop\(\);/);
  assert.match(main, /stopSternExit\?\.\(\)/, 'arrêté en fin de partie');
  assert.match(main, /onTimeout: \(\) => \{ sternStuck = true; broadcast\(\); \}/);
});

test('processus principal figé : un fil à part écrit le blocage au journal, puis la reprise', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gel-')), 'logs', 'journal.txt');
  const watch = freeze.startFreezeWatch({ file, staleMs: 400, beatMs: 50, pollMs: 100 });
  watch.setActive(true);
  await new Promise((r) => setTimeout(r, 300)); // le fil démarre, le compteur avance
  const end = Date.now() + 1500;
  while (Date.now() < end); // le processus principal ne rend plus la main
  await new Promise((r) => setTimeout(r, 400));
  watch.stop();
  const text = fs.readFileSync(file, 'utf8');
  assert.match(text, /\[avertissement\] Processus principal figé depuis \d+ s pendant la partie/);
  assert.match(text, /Processus principal repris après \d+ s sans réponse/);
});

test('hors partie, un processus principal occupé n’est pas signalé comme figé', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gel-')), 'journal.txt');
  const watch = freeze.startFreezeWatch({ file, staleMs: 300, beatMs: 50, pollMs: 100 });
  await new Promise((r) => setTimeout(r, 200));
  const end = Date.now() + 1000;
  while (Date.now() < end);
  await new Promise((r) => setTimeout(r, 300));
  watch.stop();
  assert.equal(fs.existsSync(file) ? /figé/.test(fs.readFileSync(file, 'utf8')) : false, false);
});

test('VPX d’essai pour une table UnSpike : jamais choisi, l’écran dit pourquoi et propose le VPX de Cyber Pinball', () => {
  const menu = require(path.join(REPO_ROOT, 'app', 'dist', 'autres-vpx-menu.js')) as {
    buildTrialUnspikeWarning(o: { subheading: string; ownVersion: string; trialVersion: string; choose(id: string | undefined): void; back(): void }): { lead: string; actions: { label: string; run(): void }[] };
    buildVpxChoice(o: Record<string, unknown>): { actions: { label: string; detail?: string; run(): void }[] };
  };
  const chosen: (string | undefined)[] = [];
  const warning = menu.buildTrialUnspikeWarning({ subheading: 'Guardians', ownVersion: '10.8.1-5436', trialVersion: '10.9.0-7328', choose: (id) => void chosen.push(id), back: () => undefined });
  assert.match(warning.lead, /machine Stern .* ne démarre pas/);
  assert.match(warning.lead, /10\.9/, 'la version en cause est nommée');
  assert.match(warning.actions[0]!.label, /10\.8\.1/, 'le VPX de Cyber Pinball d’abord');
  for (const a of warning.actions) a.run();
  assert.equal(JSON.stringify(chosen), '["cyberpinball"]', 'plus de « choisir quand même » : rien n’écrit le choix de l’essai');
  // L'écran du choix : l'essai ne se choisit jamais quand la table est UnSpike, même déjà choisi avant cette règle.
  for (const current of [undefined, 'essai']) {
    let confirmed = 0;
    const built = menu.buildVpxChoice({ subheading: 'Guardians', planned: false, others: [], current, ownVersion: '10.8.1-5436', trial: { version: '10.9.0-7328', global: true }, confirmTrial: () => void confirmed++, choose: (id: string | undefined) => void chosen.push(id), back: () => undefined });
    built.actions[1]!.run();
    assert.equal(confirmed, 1, `choix actuel ${current ?? 'aucun'} : l’explication`);
    assert.match(built.actions[1]!.detail ?? '', /Cyber Pinball/, 'la ligne dit avec quel VPX la table se joue');
    assert.doesNotMatch(built.actions[2]!.detail ?? '', /mode d’essai de la borne s’applique/, '« Comme la borne » ne promet pas l’essai');
  }
  assert.equal(chosen.length, 1, 'rien choisi sur l’écran du choix');
  const plain = menu.buildVpxChoice({ subheading: 'x', planned: false, others: [], current: undefined, ownVersion: '10.8.1-5436', trial: { version: '10.9.0-7328', global: true }, choose: (id: string | undefined) => void chosen.push(id), back: () => undefined });
  plain.actions[1]!.run();
  assert.equal(chosen.at(-1), 'essai', 'une autre table : choix direct');
});
