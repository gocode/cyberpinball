// Lecture des flashers et textbox DMD d'un .vpx (readVpxDmdItems) : tables construites en mémoire, comme VPX les enregistre
// (GameStg/GameItem<N> : le type de l'objet sur 4 octets, puis des enregistrements BIFF).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { readVpxDmdItems } from '../vpxinfo';
import { biff, biffStr, cfb, u32 } from './fixtures';

const wide = (s: string): Buffer => {
  const b = Buffer.from(s, 'utf16le');
  return Buffer.concat([u32(b.length), b]);
};
const float = (v: number): Buffer => {
  const b = Buffer.alloc(4);
  b.writeFloatLE(v, 0);
  return b;
};

/** Un flasher : les enregistrements dans l'ordre où on les donne (le dernier IDMD ou RDMD l'emporte). */
const flasher = (records: [string, Buffer][]): Buffer => Buffer.concat([u32(20), ...records.map(([tag, data]) => biff(tag, data)), biff('ENDB')]);
const textbox = (records: [string, Buffer][]): Buffer => Buffer.concat([u32(4), ...records.map(([tag, data]) => biff(tag, data)), biff('ENDB')]);

function table(items: Buffer[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpxdmd-'));
  const file = path.join(dir, 'Table.vpx');
  const game: Record<string, Buffer> = { GameData: Buffer.concat([biff('NAME', biffStr('Table1')), biff('ENDB')]) };
  items.forEach((item, i) => (game[`GameItem${i}`] = item));
  fs.writeFileSync(file, cfb({ TableName: 'Table' }, game));
  return file;
}

const cleanup = (file: string) => fs.rmSync(path.dirname(file), { recursive: true, force: true });

test('flasher DMD : mode, profil (RSTL), verre et marges', () => {
  const file = table([
    flasher([
      ['NAME', wide('DMDFlasher')],
      ['RDMD', u32(1)],
      ['RSTL', u32(3)],
      ['FVIS', u32(1)],
      ['BGLS', u32(1)],
      ['LINK', biffStr('ctrl://default/display')],
      ['IMAG', biffStr('Glass-Dirty-1')],
      ['GRGH', float(0.25)],
      ['GAMB', u32(0x00ff8040)],
      ['GTOP', float(0.5)],
      ['GBOT', float(0.25)],
      ['GLFT', float(1)],
      ['GRHT', float(2)],
    ]),
  ]);
  try {
    const items = readVpxDmdItems(file)!;
    assert.equal(items.flashers.length, 1);
    const f = items.flashers[0]!;
    assert.equal(f.name, 'DMDFlasher');
    assert.equal(f.mode, 'dmd');
    assert.equal(f.profile, 3);
    assert.equal(f.legacyMarker, false);
    assert.equal(f.visible, true);
    assert.equal(f.desktopBackdrop, true);
    assert.equal(f.source, 'ctrl://default/display');
    assert.equal(f.glass.image, 'Glass-Dirty-1');
    assert.ok(Math.abs(f.glass.roughness - 0.25) < 1e-6);
    // COLORREF : 0x00BBGGRR.
    assert.deepEqual(f.glass.ambient, { r: 0x40, g: 0x80, b: 0xff });
    assert.deepEqual(f.glass.padding, { top: 0.5, bottom: 0.25, left: 1, right: 2 });
  } finally {
    cleanup(file);
  }
});

test('flasher d’une table d’avant 10.8.1 : le marqueur IDMD seul donne un DMD ; RDMD, s’il suit, décide', () => {
  const file = table([
    flasher([['NAME', wide('Old')], ['IDMD', u32(1)]]),
    flasher([['NAME', wide('Newer')], ['IDMD', u32(1)], ['RDMD', u32(2)], ['RSTL', u32(1)]]),
    flasher([['NAME', wide('Plain')], ['IDMD', u32(0)]]),
    flasher([['NAME', wide('Ext')], ['RDMD', u32(4)]]),
  ]);
  try {
    const items = readVpxDmdItems(file)!;
    assert.deepEqual(
      items.flashers.map((f) => [f.name, f.mode, f.legacyMarker]),
      [
        ['Old', 'dmd', true],
        ['Newer', 'display', false],
      ],
    );
  } finally {
    cleanup(file);
  }
});

test('flasher de segments : la forme et le profil se lisent dans RSTL', () => {
  const file = table([flasher([['NAME', wide('Alpha')], ['RDMD', u32(3)], ['RSTL', u32(10)]])]);
  try {
    const f = readVpxDmdItems(file)!.flashers[0]!;
    assert.equal(f.mode, 'segments');
    assert.equal(f.profile, 10);
  } finally {
    cleanup(file);
  }
});

test('textbox : IDMD, ou l’ancien repère du mot DMD dans le texte ; une textbox ordinaire est ignorée', () => {
  const file = table([
    textbox([['NAME', wide('Marked')], ['IDMD', u32(1)], ['TEXT', biffStr('')]]),
    textbox([['NAME', wide('ByText')], ['IDMD', u32(0)], ['TEXT', biffStr('Virtual DMD')]]),
    textbox([['NAME', wide('Score')], ['IDMD', u32(0)], ['TEXT', biffStr('Player 1')]]),
  ]);
  try {
    assert.deepEqual(readVpxDmdItems(file)!.textboxes, [
      { name: 'Marked', viaText: false },
      { name: 'ByText', viaText: true },
    ]);
  } finally {
    cleanup(file);
  }
});

test('fichier illisible ou absent : undefined', () => {
  assert.equal(readVpxDmdItems(path.join(os.tmpdir(), 'cp-vpxdmd-absent.vpx')), undefined);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpxdmd-'));
  const file = path.join(dir, 'Bad.vpx');
  fs.writeFileSync(file, 'ceci n’est pas un fichier composé');
  try {
    assert.equal(readVpxDmdItems(file), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
