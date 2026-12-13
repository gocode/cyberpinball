// Analyse d'un import de centaines de tables (13/12/2026) : pour chaque table jamais lue, readScript
// (app/src/vbs.ts) lançait VPX -ExtractVBS (environ 1 s, le .vpx entier copié s'il venait d'un autre
// disque), et scripts.json était réécrit en entier après chaque table. Invariants : un script lisible
// dans le .vpx ne lance jamais VPX ; seul un script protégé passe par lui ; un lot (holdScriptCache)
// écrit scripts.json une seule fois, à sa fin.

import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { ScriptFacts } from '../doctor';
import { vpxWithScript } from './fixtures';
import { REPO_ROOT } from './i18n-scan';

interface VbsApi {
  readScript(exe: string | undefined, table: string, dataDir: string): Promise<ScriptFacts | { error: string }>;
  holdScriptCache<T>(work: () => Promise<T> | T): Promise<T>;
  forgetScriptCache(): void;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const vbs = require(path.join(REPO_ROOT, 'app', 'dist', 'vbs.js')) as VbsApi;
// Le vrai module : vbs.js y prend spawn au moment de l'appel.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const childProcess = require('node:child_process') as { spawn: (...args: unknown[]) => unknown };

const SCRIPT = (rom: string) => `Option Explicit\r\nConst cGameName = "${rom}"\r\nLoadVPM "01560000", "WPC.VBS", 3.26\r\nSub Table1_Init\r\n  With Controller\r\n    .GameName = cGameName\r\n  End With\r\nEnd Sub\r\n`;

/** Remplace VPX : chaque lancement est noté, et le script extrait (`extracted`) posé comme le ferait -ExtractVBS. */
function fakeVpx(extracted: string): { launches: string[][]; restore: () => void } {
  const real = childProcess.spawn;
  const launches: string[][] = [];
  childProcess.spawn = (_exe: unknown, args: unknown) => {
    const list = args as string[];
    launches.push(list);
    const child = Object.assign(new EventEmitter(), { kill: () => true });
    const table = list[list.indexOf('-ExtractVBS') + 1]!;
    setImmediate(() => {
      fs.writeFileSync(table.replace(/\.vpx$/i, '.vbs'), extracted, 'latin1');
      child.emit('exit', 0);
    });
    return child;
  };
  return { launches, restore: () => (childProcess.spawn = real) };
}

function setup(): { dir: string; dataDir: string; exe: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-import-rapide-'));
  const exe = path.join(dir, 'VPX', 'VPinballX64.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, 'pas un vrai VPX');
  vbs.forgetScriptCache();
  return { dir, dataDir: path.join(dir, 'data'), exe };
}

test('import : un script lisible dans le .vpx ne lance jamais VPX, même pour une table jamais lue', async () => {
  const { dir, dataDir, exe } = setup();
  const vpx = fakeVpx(SCRIPT('faux_l1'));
  try {
    const tables = Array.from({ length: 20 }, (_, i) => path.join(dir, `Table ${i}.vpx`));
    tables.forEach((table, i) => fs.writeFileSync(table, vpxWithScript(SCRIPT(`rom_${i}`))));
    for (const [i, table] of tables.entries()) {
      const facts = await vbs.readScript(exe, table, dataDir);
      assert.ok(!('error' in facts));
      assert.deepEqual((facts as ScriptFacts).roms, [`rom_${i}`], 'la ROM du script écrit dans le .vpx');
    }
    assert.equal(vpx.launches.length, 0, 'aucun lancement de VPX');
    // Aucune copie du .vpx pour l'extraction (dossiers script-* du cache).
    const cache = path.join(dataDir, 'cache');
    assert.deepEqual(fs.readdirSync(cache).filter((f) => f.startsWith('script-')), []);
  } finally {
    vpx.restore();
    vbs.forgetScriptCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('import : un script protégé passe toujours par VPX, et sa lecture sert tant que la table ne change pas', async () => {
  const { dir, dataDir, exe } = setup();
  const vpx = fakeVpx(SCRIPT('protege_l2'));
  try {
    const table = path.join(dir, 'Protegee.vpx');
    fs.writeFileSync(table, vpxWithScript(SCRIPT('illisible'), true));
    const facts = await vbs.readScript(exe, table, dataDir);
    assert.ok(!('error' in facts));
    assert.deepEqual((facts as ScriptFacts).roms, ['protege_l2'], 'le script déchiffré par VPX');
    assert.equal(vpx.launches.length, 1);
    // Relue (même après l'oubli du cache en mémoire) : scripts.json suffit, VPX n'est pas relancé.
    vbs.forgetScriptCache();
    assert.deepEqual(((await vbs.readScript(exe, table, dataDir)) as ScriptFacts).roms, ['protege_l2']);
    assert.equal(vpx.launches.length, 1, 'pas de second lancement');
  } finally {
    vpx.restore();
    vbs.forgetScriptCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('import : un lot de tables écrit scripts.json une seule fois, à sa fin', async () => {
  const { dir, dataDir, exe } = setup();
  try {
    const tables = Array.from({ length: 200 }, (_, i) => path.join(dir, `Table ${i}.vpx`));
    tables.forEach((table, i) => fs.writeFileSync(table, vpxWithScript(SCRIPT(`rom_${i}`))));
    const cacheFile = path.join(dataDir, 'cache', 'scripts.json');
    await vbs.holdScriptCache(async () => {
      for (const table of tables) await vbs.readScript(exe, table, dataDir);
      assert.equal(fs.existsSync(cacheFile), false, 'rien d’écrit pendant le lot');
    });
    const saved = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as Record<string, { facts: ScriptFacts }>;
    assert.equal(Object.keys(saved).length, 200, 'toutes les lectures du lot écrites à sa fin');
    assert.deepEqual(saved[tables[199]!.toLowerCase()]?.facts.roms, ['rom_199']);
    // Hors lot : écrit tout de suite, comme avant.
    const extra = path.join(dir, 'Seule.vpx');
    fs.writeFileSync(extra, vpxWithScript(SCRIPT('seule_l1')));
    await vbs.readScript(exe, extra, dataDir);
    const after = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as Record<string, unknown>;
    assert.ok(after[extra.toLowerCase()]);
  } finally {
    vbs.forgetScriptCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
