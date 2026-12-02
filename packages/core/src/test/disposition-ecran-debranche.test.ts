// Disposition des écrans quand un écran configuré n'est pas branché (décembre 2026) : borne à un
// seul écran, celui du playfield absent, une flèche dans la disposition plantait
// (« Cannot read properties of undefined (reading 'bounds') », arrange.ts). Invariant : un rôle
// sans écran présent (débranché, jamais attribué, indice hors liste) ne fait planter aucune
// touche, aucun geste ni aucun affichage, et le joueur lit pourquoi rien ne bouge.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { ObservedDisplay, RoleId, ScreenZone } from '../model';
import { loadCabinet, saveCabinet } from '../store';
import { cabinetIn, keyboard, REPO, runWizard, skip } from './clavier-reel-outils';
import { devPcDisplays } from './fixtures';
import { removeTempDir } from './temp-dir';

const KEYS = { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Enter'], exit: ['Escape'], back: ['Backspace'] };
const ROLE_IDS: RoleId[] = ['playfield', 'backglass', 'dmd', 'topper'];
/** Lignes de l'éditeur, dans l'ordre de arrange.ts. */
const LINE = { role: 0, screen: 1, moveX: 4, width: 6, exact: 8, done: 14, count: 15 };
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

interface Host {
  displays: ObservedDisplay[];
  assignments: Partial<Record<RoleId, number>>;
  zones: Partial<Record<RoleId, ScreenZone>>;
  keys: typeof KEYS;
  unplugged?: Partial<Record<RoleId, string>>;
}
interface State {
  role: RoleId;
  item: number;
  mode?: string;
  notice?: string;
}
interface Panel {
  detail: string;
  notice?: string;
  items: { value: string; disabled: boolean }[];
}
interface Arrange {
  startArrange(host: Host, doneLabel?: string, start?: { role?: RoleId; item?: 'role' | 'done' }): State;
  arrangeKey(host: Host, s: State, input: { code: string; isAutoRepeat?: boolean }): string;
  arrangeAction(host: Host, s: State, action: object): string;
  arrangePanel(host: Host, s: State, keyLabel: (codes: string[]) => string): Panel;
  arrangeZones(host: Host, s: State, index: number): { role: RoleId }[];
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const arrange = require(path.join(REPO, 'app', 'dist', 'arrange.js')) as Arrange;

const host = (over: Partial<Host> = {}): Host => ({ displays: devPcDisplays().slice(0, 2), assignments: {}, zones: {}, keys: KEYS, ...over });
const key = (h: Host, s: State, code: string) => arrange.arrangeKey(h, s, { code });
const panel = (h: Host, s: State) => arrange.arrangePanel(h, s, (codes) => codes[0]!);
const draw = (h: Host, s: State) => {
  panel(h, s);
  // Un écran de plus que la liste : une fenêtre peut survivre à son écran.
  for (let i = 0; i <= h.displays.length; i++) arrange.arrangeZones(h, s, i);
};

/** Toutes les lignes de tous les rôles, avec toutes les touches et tous les gestes de la souris. */
function sweep(make: () => Host): void {
  for (const role of ROLE_IDS) {
    for (let line = 0; line < LINE.count; line++) {
      const h = make();
      const s = arrange.startArrange(h, 'Enregistrer', { role, item: 'role' });
      const at = () => {
        s.role = role;
        s.item = line;
        s.mode = undefined;
      };
      for (const code of [...ARROWS, 'ShiftLeft', 'ShiftRight']) {
        at();
        key(h, s, code);
        draw(h, s);
      }
      at();
      for (const code of ['Enter', ...ARROWS, 'ShiftRight', 'ShiftLeft', 'Digit5', 'Digit0', 'Enter', 'Digit5', 'Enter', 'Escape']) {
        key(h, s, code);
        draw(h, s);
      }
      at();
      for (const action of [
        { op: 'item', index: line },
        { op: 'step', delta: 1 },
        { op: 'confirm' },
        { op: 'cancel' },
        { op: 'select', role },
        { op: 'drag', role, handle: 'move', rect: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 }, end: true },
      ]) {
        arrange.arrangeAction(h, s, { type: 'arrange', ...action });
        draw(h, s);
      }
    }
  }
}

test('playfield débranché, seul rôle configuré : les flèches disent pourquoi rien ne bouge', () => {
  const h = host({ unplugged: { playfield: 'Écran témoin' } });
  const s = arrange.startArrange(h, 'Enregistrer');
  assert.match(panel(h, s).notice ?? '', /Écran témoin.*n'est pas branché.*Écrans et rôles/);
  assert.match(panel(h, s).detail, /Écran témoin/);
  for (const code of ARROWS) {
    assert.equal(key(h, s, code), 'handled');
    assert.match(s.notice ?? '', /n'est pas branché/, code);
  }
  s.item = LINE.screen;
  key(h, s, 'Enter');
  assert.equal(s.mode, undefined);
  assert.match(s.notice ?? '', /Écrans et rôles/);
  assert.deepEqual(h.assignments, {});
  sweep(() => host({ unplugged: { playfield: 'Écran témoin' } }));
});

test('rôle annexe débranché : message, et sa zone gardée quand on revient à « Aucun écran »', () => {
  const saved: ScreenZone = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
  const h = host({ assignments: { playfield: 0 }, zones: { topper: { ...saved } }, unplugged: { topper: 'Fronton témoin' } });
  const s = arrange.startArrange(h, 'Enregistrer', { role: 'topper', item: 'role' });
  key(h, s, 'ArrowRight');
  assert.match(s.notice ?? '', /Fronton témoin.*n'est pas branché.*« Écran »/);
  assert.deepEqual(h.zones.topper, saved);
  s.item = LINE.screen;
  key(h, s, 'Enter');
  key(h, s, 'ShiftRight');
  assert.equal(h.assignments.topper, 0);
  key(h, s, 'ShiftLeft');
  assert.equal(h.assignments.topper, undefined);
  assert.deepEqual(h.zones.topper, saved);
  sweep(() => host({ assignments: { playfield: 0 }, zones: { topper: { ...saved } }, unplugged: { topper: 'Fronton témoin' } }));
});

test('rôle sans écran ou indice hors de la liste : ni plantage ni action muette', () => {
  const make = () => host({ assignments: { playfield: 0, dmd: 7 } });
  for (const role of ['dmd', 'topper'] as const) {
    const h = make();
    const s = arrange.startArrange(h, 'Enregistrer', { role, item: 'role' });
    key(h, s, 'ArrowDown');
    assert.match(s.notice ?? '', /n'a pas d'écran/, role);
    for (const op of ['select', 'drag']) {
      s.notice = undefined;
      arrange.arrangeAction(h, s, { type: 'arrange', op, role, handle: 'move', rect: { x: 0, y: 0, width: 1, height: 1 } });
      assert.match(s.notice ?? '', /n'a pas d'écran/, `${role} ${op}`);
    }
    assert.ok(!arrange.arrangeZones(h, s, 0).some((z) => z.role === role));
  }
  sweep(make);
  sweep(() => host({ displays: [] }));
});

test('écran retiré pendant qu’une ligne est ouverte : réglage, saisie et choix sans plantage', () => {
  for (const line of [LINE.moveX, LINE.width, LINE.exact, LINE.screen]) {
    const h = host({ assignments: { playfield: 0, backglass: 1 } });
    const s = arrange.startArrange(h, 'Enregistrer', { role: 'backglass', item: 'role' });
    s.item = line;
    key(h, s, 'Enter');
    assert.ok(s.mode, String(line));
    h.displays.splice(1);
    for (const code of ['Digit5', 'Enter', 'ArrowLeft', 'ShiftRight', 'Escape']) {
      key(h, s, code);
      draw(h, s);
    }
  }
});

// De bout en bout, assistant hors écran : la borne enregistrée n'a qu'un playfield, sur un écran absent.
for (const [step, codes, phase] of [
  ['--disposition', ['ArrowLeft', 'ArrowDown'], 'arrange'],
  ['--playfield', ['ArrowLeft', 'Enter'], 'orient'],
] as const) {
  test(`assistant ${step}, écran du playfield débranché : les touches ne plantent pas`, { skip, timeout: 290_000 }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-ecran-debranche-'));
    try {
      const home = path.join(dir, 'home');
      cabinetIn(home);
      const cabinet = loadCabinet(home)!;
      const absent = { ...cabinet.screens[3]!, fingerprint: 'ecran-temoin-absent', label: 'Ecran temoin' };
      delete absent.lastSeen;
      cabinet.screens = [absent];
      cabinet.roles = { playfield: absent.fingerprint };
      saveCabinet(home, cabinet);
      const output = runWizard(home, [...keyboard(...codes), 'CtrlQ'], [step]);
      assert.doesNotMatch(output, /TypeError|Cannot read properties/, output);
      assert.match(output, /écran du rôle playfield non branché \(Ecran temoin\)/, output);
      assert.ok(output.includes(`Assistant : « Quitter sans enregistrer ? » (${phase})`), output);
      assert.deepEqual(loadCabinet(home)!.roles, { playfield: absent.fingerprint });
    } finally {
      removeTempDir(dir);
    }
  });
}
