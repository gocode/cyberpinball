import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { POINTER_REST_MS, needsDrawnPointer, pointerFollowStart, pointerFollowStep, type CursorStatus } from '../pointervisible';

// Un pointeur déplacé par Cyber Pinball (téléphone, boutons) reste visible. Aucun essai ne déplace
// le pointeur du poste : les appels de Windows sont imités.
const REPO = path.join(__dirname, '..', '..', '..', '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(REPO, ...parts), 'utf8');

interface WinDisplays {
  movePointerWith(calls: { metric(i: number): number; sendInput(n: number, b: Buffer, size: number): number; setCursorPos(x: number, y: number): boolean }, x: number, y: number): boolean;
  readCursorInfo(buf: Buffer): { state: string; x: number; y: number };
}
const windows = (): WinDisplays => require(path.join(REPO, 'packages', 'win-displays', 'dist', 'windows.js')) as WinDisplays;

test('pointeur visible : un déplacement est une vraie entrée souris absolue, sur tout le bureau', () => {
  // Deux écrans, le second à gauche de l'écran principal : origine négative.
  const metrics: Record<number, number> = { 76: -1920, 77: 0, 78: 3840, 79: 1080 };
  const done: string[] = [];
  let input: Buffer | undefined;
  const moved = windows().movePointerWith(
    {
      metric: (i) => metrics[i]!,
      sendInput: (n, b, size) => {
        done.push(`entrée ${n} ${size}`);
        input = b;
        return n;
      },
      setCursorPos: (x, y) => {
        done.push(`place ${x} ${y}`);
        return true;
      },
    },
    0.2,
    1079,
  );
  assert.equal(moved, true);
  assert.deepEqual(done, ['entrée 1 40', 'place 0 1079']);
  assert.equal(input!.readUInt32LE(0), 0, 'INPUT_MOUSE');
  assert.equal(input!.readUInt32LE(20), 0x0001 | 0x4000 | 0x8000, 'déplacement absolu sur le bureau virtuel');
  assert.deepEqual([input!.readInt32LE(8), input!.readInt32LE(12)], [Math.round((1920 * 65535) / 3839), 65535]);
});

test('pointeur visible : CURSORINFO relu (affiché, masqué, supprimé)', () => {
  const info = (flags: number) => {
    const b = Buffer.alloc(24);
    b.writeUInt32LE(24, 0);
    b.writeUInt32LE(flags, 4);
    b.writeInt32LE(-5, 16);
    b.writeInt32LE(7, 20);
    return windows().readCursorInfo(b);
  };
  assert.deepEqual(info(1), { state: 'showing', x: -5, y: 7 });
  assert.equal(info(0).state, 'hidden');
  assert.equal(info(2).state, 'suppressed');
});

const status = (over: Partial<CursorStatus> = {}): CursorStatus => ({ state: 'showing', mousePresent: true, x: 10, y: 10, ...over });

test('pointeur visible : le nôtre dès que Windows ne dessine pas le sien', () => {
  assert.equal(needsDrawnPointer(status()), false);
  assert.equal(needsDrawnPointer(status({ state: 'hidden' })), true);
  assert.equal(needsDrawnPointer(status({ state: 'suppressed' })), true);
  assert.equal(needsDrawnPointer(status({ mousePresent: false })), true, 'borne sans souris');
});

test('pointeur visible : il suit, se journalise aux changements seulement et s’efface au repos', () => {
  let r = pointerFollowStep(pointerFollowStart(10, 10, 0), status({ state: 'suppressed' }), 150);
  assert.deepEqual(r.draw, { x: 10, y: 10 });
  assert.match(r.log!, /ne dessine pas le curseur \(suppressed/);
  r = pointerFollowStep(r.follow, status({ state: 'suppressed', x: 40 }), 200);
  assert.deepEqual([r.draw, r.log], [{ x: 40, y: 10 }, undefined]);
  r = pointerFollowStep(r.follow, status({ x: 40 }), 250);
  assert.equal(r.draw, undefined);
  assert.match(r.log!, /de nouveau dessiné/);
  r = pointerFollowStep(r.follow, status({ state: 'hidden', x: 40 }), 200 + POINTER_REST_MS);
  assert.deepEqual([r.done, r.draw], [true, undefined]);
});

test('pointeur visible : un seul chemin déplace le pointeur, et le suivi démarre avec l’application', () => {
  const source = read('packages', 'win-displays', 'src', 'windows.ts');
  assert.equal(source.match(/w\.SetCursorPos\(/g)?.length, 1, 'SetCursorPos seulement dans setCursorPosition, après l’entrée souris');
  assert.match(source, /export function setCursorPosition[\s\S]*?movePointerWith\([\s\S]*?cursorListeners/);
  assert.match(read('app', 'src', 'edge-login.ts'), /pointer: \(x, y\) => void w\.setCursorPosition\(x, y\)/);
  assert.match(read('app', 'src', 'main.ts'), /startPointerFallback\(\);/);
  const fallback = read('app', 'src', 'pointer-fallback.ts');
  assert.match(fallback, /setIgnoreMouseEvents\(true\)/);
  assert.match(fallback, /focusable: false/);
});
