import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { readDofSetup } from '../dof';
import { applyDofLedLevel, dofStripBrightness } from '../dof-niveau';
import { DEFAULT_NIGHT_MODE, NIGHT_CABINET_NAME, type NightModeSettings } from '../modenuit';
import { REPO_ROOT } from './i18n-scan';

// Mode nuit en partie : les réglages posés au lancement (plafond des LED, bandes en sommeil, repli)
// vont dans la config DOF du joueur, et la variante de la nuit se fait à partir d'elle. Posés sur la
// variante, le plafond des LED recalculait leur luminosité et annulait la baisse de la nuit.

interface NightMode {
  refresh(): void;
  game(active: boolean): void;
  withDayDof<T>(work: () => T): T;
}

const { createNightMode } = require(path.join(REPO_ROOT, 'app', 'dist', 'modenuit.js')) as { createNightMode(host: object): NightMode };

const OWNED = '<!-- Written by Cyber Pinball (LED et retours (DOF)), 2026-11-25T10:00:00.000Z. -->';
const CABINET = [
  '<?xml version="1.0" encoding="utf-8"?>',
  OWNED,
  '<Cabinet>',
  '  <Name>Cyber Pinball</Name>',
  '  <AutoConfigEnabled>true</AutoConfigEnabled>',
  '  <Toys>',
  '    <LedStrip>',
  '      <Name>Strip</Name>',
  '      <Width>10</Width>',
  '      <Height>1</Height>',
  '      <Brightness>80</Brightness>',
  '    </LedStrip>',
  '  </Toys>',
  '</Cabinet>',
  '',
].join('\r\n');
const GLOBAL = [
  '<?xml version="1.0" encoding="utf-8"?>',
  OWNED,
  '<GlobalConfig>',
  '  <CabinetConfigFilePattern>{GlobalConfigDir}\\Cabinet.xml</CabinetConfigFilePattern>',
  '</GlobalConfig>',
  '',
].join('\r\n');

/** Plafond des effets en partie à 25 % : comme au lancement d'une table. */
const GAIN = 0.25;

function borne(settings: Partial<NightModeSettings>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'modenuit-partie-'));
  const cabinet = path.join(dir, 'Cabinet.xml');
  const global = path.join(dir, 'GlobalConfig_B2SServer.xml');
  fs.writeFileSync(cabinet, CABINET);
  fs.writeFileSync(global, GLOBAL);
  // Cas courant : la borne a déjà joué de jour, son Cabinet.xml porte le plafond d'une partie.
  applyDofLedLevel({ file: cabinet }, GAIN);
  let changes = 0;
  // Son à 100 % : le volume de Windows n'est jamais touché par l'essai.
  const s: NightModeSettings = { ...DEFAULT_NIGHT_MODE, manual: true, volume: 100, ...settings };
  const mode = createNightMode({
    settings: () => s,
    scheduleNight: () => false,
    journalFile: path.join(dir, 'modenuit.json'),
    outputs: () => [],
    dofSetup: () => readDofSetup(dir),
    dofChanged: () => void changes++,
    ledMaster: () => {},
    changed: () => {},
    save: () => {},
    log: () => {},
  });
  mode.refresh();
  /** Ce que libdof lira : le fichier désigné par le GlobalConfig du moment. */
  const read = () => fs.readFileSync(readDofSetup(dir).cabinet!.file, 'utf8');
  const brightness = (text: string) => Number(/<Brightness>(\d+)<\/Brightness>/.exec(text)![1]);
  const prepare = () => mode.withDayDof(() => void applyDofLedLevel(readDofSetup(dir).cabinet, GAIN));
  return { dir, cabinet, global, mode, prepare, read, brightness, changes: () => changes };
}

for (const [name, settings, factor] of [
  ['LED à 30 %', { ledBrightness: 30 }, 0.3],
  ['LED éteintes', { ledsOff: true }, 0],
] as const) {
  test(`partie de nuit, ${name} : le plafond des LED en partie n’annule pas la baisse`, () => {
    const b = borne(settings);
    const capped = dofStripBrightness(80, GAIN);
    for (const game of [1, 2]) {
      b.mode.game(true);
      b.prepare();
      assert.equal(path.basename(readDofSetup(b.dir).cabinet!.file), NIGHT_CABINET_NAME);
      assert.equal(b.brightness(b.read()), Math.round(capped * factor), `partie ${game} : plafond puis nuit`);
      assert.equal(b.brightness(fs.readFileSync(b.cabinet, 'utf8')), capped, 'le plafond est dans le Cabinet.xml de la borne');
      b.mode.game(false);
      assert.equal(fs.readFileSync(b.global, 'utf8'), GLOBAL);
      assert.equal(fs.existsSync(path.join(b.dir, NIGHT_CABINET_NAME)), false);
    }
    assert.ok(b.changes() > 0, 'chaque échange de config est signalé (relevés gardés en mémoire à relire)');
  });
}

test('hors mode nuit, le réglage de partie s’écrit simplement dans la config de la borne', () => {
  const b = borne({ manual: false });
  b.mode.game(true);
  b.prepare();
  assert.equal(b.brightness(fs.readFileSync(b.cabinet, 'utf8')), dofStripBrightness(80, GAIN));
  assert.equal(b.changes(), 0);
});

// Un futur réglage de lancement posé hors de cette parenthèse reviendrait sur la variante de la nuit.
test('frontend : tout ce qui écrit la config DOF d’une partie passe par dayDof', () => {
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const ranges: [number, number][] = [];
  for (const m of source.matchAll(/\bdayDof\(/g)) {
    let depth = 1;
    let i = m.index! + m[0].length;
    for (; i < source.length && depth; i++) depth += source[i] === '(' ? 1 : source[i] === ')' ? -1 : 0;
    ranges.push([m.index!, i]);
  }
  const calls = [...source.matchAll(/(?<!function )\b(capDofLeds|dofReplace\.beforeGame|dofReplace\.afterGame|refreshRomFallback)\(/g)];
  assert.ok(calls.length >= 4, 'les appels attendus sont toujours là');
  for (const call of calls) {
    const line = source.slice(0, call.index).split('\n').length;
    assert.ok(ranges.some(([a, z]) => call.index! > a && call.index! < z), `frontend.ts:${line} : ${call[1]} hors de dayDof`);
  }
});
