import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { vpxKeyLog, type VpxKeyOutcome } from '../vpxkey';

// Touches appuyées pour VPX. Essai sur le PinCab (23/12/2026) : VPX 10.9 (SDL3) ignore une touche
// envoyée sans code de balayage (keybd_event(vk, 0, …)) ; « Cadrage de cette table » n'ouvrait rien,
// et le journal disait pourtant « menu de VPX ouvert ». Aucun essai n'appuie de vraie touche.
const REPO = path.join(__dirname, '..', '..', '..', '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(REPO, ...parts), 'utf8');

interface WinDisplays {
  keyboardInput(vk: number, scan: number, down: boolean): Buffer;
}
const windows = (): WinDisplays => require(path.join(REPO, 'packages', 'win-displays', 'dist', 'windows.js')) as WinDisplays;

test('touches pour VPX : une frappe est une entrée clavier avec son code de balayage', () => {
  const down = windows().keyboardInput(0x7b, 0x58, true);
  assert.equal(down.length, 40);
  assert.equal(down.readUInt32LE(0), 1, 'INPUT_KEYBOARD');
  assert.equal(down.readUInt16LE(8), 0x7b, 'touche virtuelle F12');
  assert.equal(down.readUInt16LE(10), 0x58, 'code de balayage de F12');
  assert.equal(down.readUInt32LE(12), 0, 'appui');
  assert.equal(windows().keyboardInput(0x7b, 0x58, false).readUInt32LE(12), 0x2, 'relâchement');
  assert.equal(windows().keyboardInput(0x26, 0x48, true).readUInt32LE(12), 0x1, 'flèche : bloc étendu');
});

test('touches pour VPX : keybd_event ne sert qu’à Alt (verrou de premier plan), jamais à une touche de VPX', () => {
  const src = read('packages', 'win-displays', 'src', 'windows.ts');
  // Les appels (w.keybd_event(…)), pas la déclaration de la fonction de Windows.
  const calls = [...src.matchAll(/\.keybd_event\(([^,]+),/g)].map((m) => m[1]!.trim());
  assert.ok(calls.length > 0);
  assert.deepEqual([...new Set(calls)], ['VK_MENU'], `keybd_event sans code de balayage : ${calls.join(', ')}`);
  const tap = /export function tapKey[\s\S]*?\r?\n}\r?\n/.exec(src)?.[0] ?? '';
  assert.match(tap, /setKeyDown\(vk, true\)/, 'tapKey appuie comme un vrai clavier (setKeyDown)');
});

test('touches pour VPX : toute frappe passe par sendVpxKey, qui rend ce qui est parti', () => {
  const dir = path.join(REPO, 'app', 'src');
  const callers = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .filter((f) => /\btapKey\(|\bkeybd_event\b/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(callers, ['vpx-key.ts']);
});

test('touches pour VPX : le journal ne dit que ce qui est parti, jamais « ouvert »', () => {
  const outcomes: VpxKeyOutcome[] = ['sent', 'refused', 'not-front', 'no-window', 'no-key'];
  for (const o of outcomes) {
    const line = vpxKeyLog('ouvrir son menu', 'F12', o);
    assert.doesNotMatch(line, /\bouverte?\b/, `${o} : ${line}`);
    assert.match(line, /ouvrir son menu/);
    if (o === 'sent') assert.match(line, /touche F12 appuyée pour VPX/);
    else assert.match(line, /\b(pas|rien|aucune)\b/, `${o} dit que rien n’est parti : ${line}`);
  }
});
