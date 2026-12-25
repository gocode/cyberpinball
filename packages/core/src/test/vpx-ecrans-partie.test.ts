// Écrans des fenêtres de VPX quand le VPX de la partie n'est pas celui de la borne (vpx.ts, vpxwindows.ts,
// app/src/vpx-ecrans-partie.ts). Le 22/12/2026 sur la borne en 10.8.1, une table réglée sur la 10.9 a ouvert
// fronton et DMD sur l'écran du playfield : ses .ini portaient les noms d'écran de la 10.8.1 (« TYPEC » au lieu de
// « TYPEC [3840, 0] »), dont l'ini de la table (.vpx109.ini, copié du .ini commun). Le profil relu à chaque partie
// (currentVpxProfile, issue 29) est gardé par vpx-essai.test.ts.
// Invariants : un nom écrit au format de l'autre version est repris avant la partie, dans l'ini de la configuration et
// dans celui de la table ; une fenêtre ouverte hors de son écran est signalée.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { checkVpxDisplayIds, type VpxDisplayIdFormat } from '../vpx';
import { vpxWindowsOffScreen, type PlacedVpxWindow } from '../vpxwindows';
import type { ObservedDisplay, Rect, RoleId } from '../model';

const partie = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-ecrans-partie.js')) as {
  repairVpxDisplayIds(files: readonly string[], observed: readonly ObservedDisplay[], format: VpxDisplayIdFormat): string[];
  createOffScreenWatch(opts: { label: (role: RoleId) => string; log: (line: string) => void }): {
    reset(): void;
    check(windows: readonly PlacedVpxWindow[], screens: Partial<Record<RoleId, Rect>>, displays: readonly Rect[]): void;
  };
};

const tmp = (prefix: string) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

const screen = (friendlyName: string, x: number, width: number, height: number, primary = false): ObservedDisplay => ({
  gdiName: `\\\\.\\DISPLAY${x}`,
  friendlyName,
  devicePath: `\\\\?\\DISPLAY#${friendlyName}#${x}`,
  bounds: { x, y: 0, width, height },
  rotation: 0,
  primary,
});
// Les écrans de la borne du 22/12/2026.
const PLAYFIELD = screen('PL4380UH', 0, 3840, 2160, true);
const DMD = screen('TYPEC', 3840, 1920, 515);
const BACKGLASS = screen('SKP_E20-32', 5760, 1920, 1080);
const OBSERVED = [PLAYFIELD, DMD, BACKGLASS];

const ini = (backglass: string, dmd: string, playfield = 'PL4380UH [0, 0]') =>
  ['[Player]', `PlayfieldDisplay = ${playfield}`, '', '[Backglass]', 'BackglassOutput = 1', `BackglassDisplay = ${backglass}`, '', '[ScoreView]', 'ScoreViewOutput = 1', `ScoreViewDisplay = ${dmd}`, ''].join('\r\n');

test('noms d’écran : ceux de la 10.8.1 sont repris au format de la 10.9, et l’inverse', () => {
  const to109 = checkVpxDisplayIds(ini('SKP_E20-32', 'TYPEC'), OBSERVED, 'name-position');
  assert.deepEqual(
    to109.fixed.map((f) => [f.key, f.from, f.to]),
    [
      ['BackglassDisplay', 'SKP_E20-32', 'SKP_E20-32 [5760, 0]'],
      ['ScoreViewDisplay', 'TYPEC', 'TYPEC [3840, 0]'],
    ],
  );
  assert.match(to109.content ?? '', /ScoreViewDisplay = TYPEC \[3840, 0\]/);
  assert.match(to109.content ?? '', /PlayfieldDisplay = PL4380UH \[0, 0\]/, 'une valeur déjà juste ne change pas');
  const to108 = checkVpxDisplayIds(ini('SKP_E20-32 [5760, 0]', 'TYPEC [3840, 0]', 'PL4380UH [0, 0]'), OBSERVED, 'name');
  assert.deepEqual(to108.fixed.map((f) => f.to), ['PL4380UH', 'SKP_E20-32', 'TYPEC']);
});

test('noms d’écran : un .ini juste n’est pas réécrit ; un nom inconnu est signalé, pas inventé', () => {
  const ok = checkVpxDisplayIds(ini('SKP_E20-32 [5760, 0]', 'TYPEC [3840, 0]'), OBSERVED, 'name-position');
  assert.equal(ok.content, undefined);
  assert.deepEqual(ok.fixed, []);
  assert.deepEqual(ok.unknown, []);
  const gone = checkVpxDisplayIds(ini('SKP_E20-32 [5760, 0]', 'ANCIEN [9999, 0]'), OBSERVED, 'name-position');
  assert.equal(gone.content, undefined);
  assert.deepEqual(gone.unknown.map((u) => u.value), ['ANCIEN [9999, 0]']);
  // Deux écrans du même nom : « TYPEC » seul ne dit pas lequel, il n’est pas repris au hasard.
  const twins = checkVpxDisplayIds(ini('SKP_E20-32 [5760, 0]', 'TYPEC'), [...OBSERVED, screen('TYPEC', 7680, 1920, 515)], 'name-position');
  assert.deepEqual(twins.fixed, []);
});

test('avant la partie : les .ini lus par VPX sont réparés sur disque, une fois chacun, et le journal le dit', () => {
  const dir = tmp('cp-ecrans-');
  const table = path.join(dir, 'AC-DC.vpx109.ini');
  fs.writeFileSync(table, ini('SKP_E20-32 [5760, 0]', 'TYPEC'));
  const lines = partie.repairVpxDisplayIds([table, table, path.join(dir, 'absent.ini')], OBSERVED, 'name-position');
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0]!, /ScoreViewDisplay « TYPEC » → « TYPEC \[3840, 0\] »/);
  assert.match(fs.readFileSync(table, 'utf8'), /ScoreViewDisplay = TYPEC \[3840, 0\]/);
  assert.deepEqual(partie.repairVpxDisplayIds([table], OBSERVED, 'name-position'), [], 'déjà réparé : rien');
});

const SCREENS: Partial<Record<RoleId, Rect>> = { playfield: PLAYFIELD.bounds, dmd: DMD.bounds, backglass: BACKGLASS.bounds };
const DISPLAYS = OBSERVED.map((d) => d.bounds);
const win = (title: string, x: number, y: number, width: number, height: number, minimized = false): PlacedVpxWindow => ({ title, rect: { x, y, width, height }, minimized });

test('pendant la partie : le DMD de VPX sur l’écran du playfield est repéré ; rangé, réduit ou à sa place, il ne l’est pas', () => {
  const dmdOnPlayfield = win('Visual Pinball Score View', 61, 318, 1795, 448);
  const off = vpxWindowsOffScreen([dmdOnPlayfield, win('Visual Pinball Backglass', 5760, 0, 1920, 1080), win('Visual Pinball Player', 0, 0, 3840, 2160)], SCREENS, DISPLAYS);
  assert.deepEqual(off.map((o) => [o.window.title, o.role, o.on]), [['Visual Pinball Score View', 'dmd', 'playfield']]);
  assert.deepEqual(vpxWindowsOffScreen([win('Visual Pinball Score View', 3900, 30, 1795, 448)], SCREENS, DISPLAYS), [], 'à sa place');
  // 10.9.0-7468 : annexes titrées « <fichier>.vpx - Visual Pinball … » (vpxgamewindow.ts) : même rôle.
  const prefixed = vpxWindowsOffScreen([win('AC-DC LUCI Premium (Stern 2013) v1.3.vpx - Visual Pinball Score View', 61, 318, 1795, 448)], SCREENS, DISPLAYS);
  assert.deepEqual(prefixed.map((o) => [o.role, o.on]), [['dmd', 'playfield']], 'titre préfixé du fichier (7468)');
  assert.deepEqual(vpxWindowsOffScreen([win('Visual Pinball Score View', -32000, -32000, 160, 28)], SCREENS, DISPLAYS), [], 'rangée hors des écrans');
  assert.deepEqual(vpxWindowsOffScreen([win('Visual Pinball Backglass', 0, 0, 3840, 2160, true)], SCREENS, DISPLAYS), [], 'réduite : minimizedVpxWindows la signale déjà');
  assert.deepEqual(vpxWindowsOffScreen([dmdOnPlayfield], { playfield: PLAYFIELD.bounds }, DISPLAYS), [], 'pas d’écran DMD à la borne : rien à signaler');
});

test('pendant la partie : signalée au deuxième relevé, une seule fois par partie', () => {
  const lines: string[] = [];
  const watch = partie.createOffScreenWatch({ label: (role) => role.toUpperCase(), log: (line) => lines.push(line) });
  const stack = [win('Visual Pinball Score View', 61, 318, 1795, 448)];
  watch.check(stack, SCREENS, DISPLAYS);
  assert.deepEqual(lines, [], 'un relevé : VPX place peut-être encore sa fenêtre');
  watch.check(stack, SCREENS, DISPLAYS);
  watch.check(stack, SCREENS, DISPLAYS);
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0]!, /^\[avertissement\] Partie : « Visual Pinball Score View » \(DMD\) est sur l'écran du rôle PLAYFIELD/);
  assert.match(lines[0]!, /rabattu sur l'écran principal/);
  watch.reset();
  watch.check(stack, SCREENS, DISPLAYS);
  watch.check(stack, SCREENS, DISPLAYS);
  assert.equal(lines.length, 2, 'nouvelle partie : signalée de nouveau');
  // Vue une fois puis remise à sa place : rien.
  const once: string[] = [];
  const w2 = partie.createOffScreenWatch({ label: String, log: (line) => once.push(line) });
  w2.check(stack, SCREENS, DISPLAYS);
  w2.check([win('Visual Pinball Score View', 3900, 30, 1795, 448)], SCREENS, DISPLAYS);
  w2.check(stack, SCREENS, DISPLAYS);
  assert.deepEqual(once, []);
});

test('frontend.ts reprend avant la partie les noms d’écran de l’ini de la configuration et de celui de la table', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(src, /repairVpxDisplayIds\(\[activeVpxIni\(loc\), findTableIni\(table\.file\)\.path\], context\.displays, context\.format\)/);
  assert.match(src, /offScreenWatch\.check\(stack, roleScreens\(\)/, 'le guet des fenêtres hors écran tourne pendant la partie');
});
