// Annonce du disque avant l'analyse (importdisque.ts) : même disque ≈ 0, autre disque = somme des
// parties, libre après = libre avant − besoin, chaque partie mesurée une seule fois.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { importDiskEstimate } from '../importdisque';
import type { InstallationLayout, InstallationTable } from '../installation';

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-disque-'));
}

function table(vpx: string): InstallationTable {
  return { vpx, title: path.basename(vpx), backglass: false, medias: 0, playlists: [] };
}

function fixture(count: number) {
  const dir = tmp();
  const rom = path.join(dir, 'rom.zip');
  fs.writeFileSync(rom, Buffer.alloc(300));
  const vpxs = Array.from({ length: count }, (_, n) => {
    const f = path.join(dir, `t${n}.vpx`);
    fs.writeFileSync(f, Buffer.alloc(100));
    return table(f);
  });
  return { dir, rom, vpxs, layout: { tables: dir } as InstallationLayout };
}

test('même disque : rien à écrire, les parties sont tout de même comptées', () => {
  const { layout, vpxs, rom, dir } = fixture(2);
  const e = importDiskEstimate(layout, vpxs, dir, { parts: () => [rom], free: () => 5000, same: () => true });
  assert.equal(e.sameDisk, true);
  assert.equal(e.need, 0);
  assert.equal(e.total, 500);
  assert.equal(e.after, 5000);
  assert.equal(e.short, false);
});

test('autre disque : besoin = somme des tailles (ROM partagée une fois), libre après = libre avant − besoin', () => {
  const { layout, vpxs, rom, dir } = fixture(2);
  const e = importDiskEstimate(layout, vpxs, dir, { parts: () => [rom], free: () => 10_000, same: () => false });
  assert.equal(e.sameDisk, false);
  assert.equal(e.total, 100 + 100 + 300);
  assert.equal(e.need, e.total);
  assert.equal(e.after, e.free! - e.need);
  assert.equal(e.short, true, 'la marge de Windows (1 Go) dépasse les 10 ko libres');
  const roomy = importDiskEstimate(layout, vpxs, dir, { parts: () => [rom], free: () => 10 * 1024 ** 3, same: () => false });
  assert.equal(roomy.short, false);
  const unknown = importDiskEstimate(layout, vpxs, dir, { parts: () => [rom], free: () => undefined, same: () => false });
  assert.equal(unknown.free, undefined);
  assert.equal(unknown.after, undefined);
  assert.equal(unknown.short, false);
});

test('chaque partie n’est mesurée qu’une fois : cocher une table de plus ne relit presque rien', () => {
  const { layout, vpxs, rom, dir } = fixture(50);
  const sizes = new Map<string, number>();
  const opts = { parts: () => [rom], free: () => 1e12, same: () => false, sizes };
  importDiskEstimate(layout, vpxs.slice(0, 49), dir, opts);
  assert.equal(sizes.size, 49 + 1, 'un fichier par table, une ROM partagée');
  importDiskEstimate(layout, vpxs, dir, opts);
  assert.equal(sizes.size, 50 + 1, 'seule la table ajoutée est mesurée');
});
