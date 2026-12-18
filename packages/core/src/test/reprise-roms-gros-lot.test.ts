// Reprise d'une installation de PinUP Popper : 10 tables arrivent avec leur ROM, 100 d'un coup
// (essai.144, borne d'un joueur) en perdaient les deux tiers. L'invariant : chaque table reprise dont le
// script demande une ROM présente dans l'installation d'origine la reçoit, quelle que soit la taille du
// lot, que sa ROM soit partagée avec d'autres tables ou non, et même après « Reprendre l'import ».

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { scriptFacts } from '../doctor';
import { installationCompanions, type CompanionFacts } from '../installation';
import { buildZip } from '../romzip';
import { planImport, type ImportSource } from '../tableimport';
import { runInstall } from '../importjournal';

function write(file: string, data: string | Buffer = 'x'): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
}

function romZip(file: string, chip: string): string {
  const raw = write(path.join(path.dirname(file), '.chips', chip), Buffer.alloc(64, 3));
  write(file, buildZip([{ from: raw, name: chip }]));
  fs.rmSync(path.dirname(raw), { recursive: true });
  return file;
}

const SCRIPT = (rom: string) => `Option Explicit\r\nConst cGameName = "${rom}"\r\nLoadVPM "01560000", "WPC.VBS", 3.26\r\nSub Table1_Init\r\n  With Controller\r\n    .GameName = cGameName\r\n  End With\r\nEnd Sub\r\n`;

interface Fake {
  root: string;
  tables: string;
  own: string;
  library: string;
  /** Les .vpx, leur ROM. */
  list: { vpx: string; rom: string; title: string }[];
}

/** Une installation de Popper : un dossier par table, des ROM dans VPinMAME\roms (DirRoms), `games` jeux, `count` tables, des ROM partagées. */
function popper(count: number, distinct: number, perFolder = true): Fake {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gros-lot-'));
  const vp = path.join(root, 'vPinball');
  const vpx = path.join(vp, 'VisualPinball');
  const tables = path.join(vpx, 'Tables');
  const roms = path.join(vpx, 'VPinMAME', 'roms');
  const pinup = path.join(vp, 'PinUPSystem');
  write(path.join(vpx, 'VPinballX64.exe'));
  const own = path.join(root, 'CyberPinball');
  const library = path.join(own, 'pinmame', 'roms');
  fs.mkdirSync(library, { recursive: true });
  const list: Fake['list'] = [];
  for (let n = 1; n <= count; n++) {
    const id = String(n).padStart(3, '0');
    const title = `Jeu ${id} (Essai ${1980 + (n % 20)})`;
    const rom = `r${String(n % distinct).padStart(3, '0')}_l1`;
    const file = perFolder ? write(path.join(tables, title, `${title}.vpx`)) : write(path.join(tables, `${title}.vpx`));
    list.push({ vpx: file, rom, title });
  }
  for (let r = 0; r < distinct; r++) romZip(path.join(roms, `r${String(r).padStart(3, '0')}_l1.zip`), `r${String(r).padStart(3, '0')}.bin`);
  fs.mkdirSync(path.join(pinup), { recursive: true });
  const db = new DatabaseSync(path.join(pinup, 'PUPDatabase.db'));
  db.exec('create table Emulators (EMUID integer, EmuName text, DirGames text, DirMedia text, DirRoms text, GamesExt text)');
  db.exec('create table Games (GameID integer, EMUID integer, GameName text, GameFileName text, GameDisplay text, ROM text, Visible integer)');
  db.prepare('insert into Emulators values (1, ?, ?, ?, ?, ?)').run('Visual Pinball X', tables, path.join(pinup, 'POPMedia', 'Visual Pinball X'), roms, 'vpx');
  list.forEach((g, i) => db.prepare('insert into Games values (?, 1, ?, ?, ?, ?, ?)').run(i + 1, g.title, perFolder ? `${g.title}\\${g.title}.vpx` : `${g.title}.vpx`, g.title, g.rom, 1));
  db.close();
  return { root, tables, own, library, list };
}

/** Ce que fait « Ajouter » pour ces tables : scripts lus, plan, copie. Rend les tables restées sans leur ROM. */
function importThem(f: Fake, chosen: Fake['list'], facts: 'script' | 'aucun' = 'script', tablesDir = path.join(f.own, 'tables')): string[] {
  const scripts = new Map<string, CompanionFacts>();
  if (facts === 'script') for (const c of chosen) scripts.set(c.vpx.toLowerCase(), scriptFacts(SCRIPT(c.rom)) as CompanionFacts);
  const sources: ImportSource[] = chosen.map((c) => ({ path: c.vpx, mode: 'copy' }));
  const found = installationCompanions(sources, (v) => scripts.get(v.toLowerCase()), [f.own]);
  const plan = planImport(found.sources, { tablesDir, romLibrary: f.library, scripts: scripts as never, companions: found.reports });
  const trashDir = path.join(f.root, 'corbeille');
  runInstall(path.join(f.root, 'journal'), { tables: plan.tables, roms: plan.roms, archives: [], trashDir, cleanupRoots: [] });
  const bare: string[] = [];
  for (const c of chosen) {
    const table = plan.tables.find((t) => t.title === c.title || t.folder.includes(c.title));
    assert.ok(table, c.title);
    if (!fs.existsSync(path.join(table.folder, 'pinmame', 'roms', `${c.rom}.zip`))) bare.push(`${c.title} (${c.rom})`);
  }
  return bare;
}

test('reprise de Popper : 10 tables, puis 40, toutes reçoivent leur ROM (ROM distinctes)', () => {
  const small = popper(10, 10);
  assert.deepEqual(importThem(small, small.list), []);
  const big = popper(40, 40);
  assert.deepEqual(importThem(big, big.list), []);
});

test('reprise de Popper : 40 tables dont les ROM sont partagées par plusieurs tables', () => {
  const big = popper(40, 16);
  assert.deepEqual(importThem(big, big.list), []);
});

test('reprise de Popper : 60 tables, scripts non lus (ROM du menu), ROM partagées', () => {
  const big = popper(60, 25);
  assert.deepEqual(importThem(big, big.list, 'aucun'), []);
});

test('reprise de Popper : 30 tables à plat dans Tables', () => {
  const big = popper(30, 12, false);
  assert.deepEqual(importThem(big, big.list), []);
});

test('reprise de Popper : la ROM du menu est notée dans le .info, et rejouer l\'ajout rend leur ROM aux tables qui l\'avaient perdue', () => {
  const lot = popper(30, 10);
  assert.deepEqual(importThem(lot, lot.list, 'aucun'), []);
  const dirs = fs.readdirSync(path.join(lot.own, 'tables'));
  assert.equal(dirs.length, 30);
  // Chaque table sait quelle ROM l'installation lui a donnée (le médecin la vérifie à partir de là).
  for (const c of lot.list) {
    const folder = path.join(lot.own, 'tables', dirs.find((d) => d.includes(c.title))!);
    const info = fs.readdirSync(folder).find((f) => f.toLowerCase().endsWith('.info'));
    assert.ok(info, c.title);
    const text = JSON.parse(fs.readFileSync(path.join(folder, info), 'utf8')) as { CyberPinball?: { InstallationRoms?: string[] } };
    assert.deepEqual(text.CyberPinball?.InstallationRoms, [c.rom], c.title);
  }
  // Des tables déjà arrivées sans leur ROM (import d'avant le correctif) : on rejoue l'ajout.
  for (const c of lot.list.slice(10)) {
    const folder = path.join(lot.own, 'tables', dirs.find((d) => d.includes(c.title))!);
    fs.rmSync(path.join(folder, 'pinmame', 'roms', `${c.rom}.zip`), { force: true });
  }
  assert.equal(importThem(lot, lot.list, 'aucun').length, 0);
});
