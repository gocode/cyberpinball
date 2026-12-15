// Annonce du disque avant l'analyse (importdisque.ts) : même disque ≈ 0, autre disque = somme des
// parties, libre après = libre avant − besoin, chaque partie mesurée une seule fois.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { overrideLinkProbe } from '../fileops';
import { importDiskEstimate, spreadOrder } from '../importdisque';
import { importLinks } from '../importlinks';
import { importSpace } from '../importspace';
import { planImport } from '../tableimport';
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

test('temps imparti : au-delà, le reste est extrapolé et dit partiel ; les parties trouvées sont gardées', () => {
  const { layout, vpxs, rom, dir } = fixture(100);
  let searches = 0;
  const parts = () => (searches++, [rom]);
  const partsCache = new Map<string, string[]>();
  const base = { parts, partsCache, free: () => 5000, same: () => false };
  const slow = importDiskEstimate(layout, vpxs, dir, { ...base, budgetMs: -1 });
  assert.equal(slow.partial, true);
  assert.equal(searches, 20, 'au moins 20 tables mesurées avant de s\'arrêter');
  assert.ok(slow.total > 0);
  const full = importDiskEstimate(layout, vpxs, dir, base);
  assert.equal(full.partial, undefined);
  assert.equal(full.total, 100 * 100 + 300);
  assert.equal(searches, 100, 'les 20 premières tables ne sont pas cherchées une seconde fois');
});

test('un énorme PuP-Pack sur une table au-delà des 20 premières est compté dans le chiffre complet, la mesure de fond y arrive par tranches', () => {
  const { layout, vpxs, dir } = fixture(100);
  const big = path.join(dir, 'pack-enorme.bin');
  fs.writeFileSync(big, Buffer.alloc(1_000_000));
  const target = vpxs[70]!.vpx;
  const parts = (vpx: string) => (vpx === target ? [big] : []);
  const caches = { parts, partsCache: new Map<string, string[]>(), sizes: new Map<string, number>(), free: () => 5_000_000, same: () => false, budgetMs: -1 };
  const first = importDiskEstimate(layout, vpxs, dir, caches);
  assert.equal(first.partial, true);
  let last = first;
  let slices = 1;
  while (last.partial && slices < 20) {
    last = importDiskEstimate(layout, vpxs, dir, caches);
    slices++;
  }
  assert.equal(last.partial, undefined, 'la mesure de fond finit');
  assert.ok(slices > 1, 'plusieurs tranches');
  assert.equal(last.total, 100 * 100 + 1_000_000, 'le gros pack est dans le chiffre complet');
  assert.equal(last.after, 5_000_000 - last.total);
});

test('ordre réparti : chaque début de la suite couvre toute la liste', () => {
  const order = spreadOrder(100);
  assert.equal(new Set(order).size, 100);
  const head = order.slice(0, 20);
  assert.ok(Math.max(...head) >= 90 && Math.min(...head) <= 5 && head.filter((n) => n >= 50).length >= 8);
});

// Invariant : « même disque » ne promet des liens que si le disque sait en faire (exFAT, FAT32, réseau : non).
test('même volume sans liens physiques : place comptée en entier, aucune promesse de lien', () => {
  const { layout, vpxs, rom, dir } = fixture(2);
  overrideLinkProbe(() => false);
  try {
    const e = importDiskEstimate(layout, vpxs, dir, { parts: () => [rom], free: () => 5000 });
    assert.equal(e.sameDisk, false);
    assert.equal(e.noLinks, true);
    assert.equal(e.need, e.total);
    assert.equal(e.need, 500);
    assert.equal(e.after, 5000 - 500);
    const plan = planImport([{ path: dir, mode: 'copy', link: true }], { tablesDir: path.join(dir, 'Tables') });
    const links = importLinks(plan);
    assert.equal(links?.linkedFiles ?? 0, 0, 'aucun lien promis');
    assert.ok(links?.noLinks, 'le plan dit que ce disque ne permet pas les liens');
    assert.equal(links?.otherDisk, undefined);
    const space = importSpace(plan, { free: () => 1024 ** 4 });
    assert.ok(space.bytes >= 200, 'les .vpx comptent en entier');
  } finally {
    overrideLinkProbe(undefined);
  }
});
