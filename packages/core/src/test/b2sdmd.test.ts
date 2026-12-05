// Score en double sur le FullDMD (b2sdmd.ts), signalé sur Back to the Future (05/12/2026) :
// l'invariant est qu'un .directb2s qui affiche lui-même le score à segments sur son FullDMD ne
// reçoit pas, en plus, le DMD de VPX incrusté.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { b2sCacheDir, b2sImages, romScoreOnDmd, scanB2s } from '../b2simage';
import { b2sOverlayUpdate, prepareB2sOverlay } from '../b2sdmd';
import { scriptFacts } from '../doctor';
import { IniDocument } from '../ini';
import { encodePng } from '../png';
import { readInfo, scanTables } from '../tables';
import { applySetting } from '../vpx-settings';

const TABLE = 'Time Machine (Example 1990)';
const ROM_SCRIPT = 'LoadVPM "01560000", "DE.VBS", 3.10\r\nController.GameName = "bttf_a27"\r\n';
const KEY = ['Plugin.B2S', 'ScoreViewDMDOverlay'] as const;

const score = (over: Partial<Record<'Parent' | 'ReelType' | 'Digits' | 'DisplayState', string>> = {}, id = 1) => {
  const a = { Parent: 'DMD', ReelType: 'Dream7LED14', Digits: '16', DisplayState: '0', ...over };
  return `    <Score Parent="${a.Parent}" ID="${id}" ReelType="${a.ReelType}" ReelLitColor="255.69.0" Digits="${a.Digits}" DisplayState="${a.DisplayState}" LocX="3" LocY="1" Width="12" Height="2" />`;
};

function directb2s(scores: string[]): string {
  const image = encodePng({ width: 16, height: 9, data: Buffer.alloc(16 * 9 * 4, 255) }).toString('base64');
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<DirectB2SData Version="1.23">',
    '  <DMDType Value="3" />',
    '  <Scores ReelCountOfIntermediates="0">',
    ...scores,
    '  </Scores>',
    '  <Illumination>',
    '    <Bulb Parent="Backglass" ID="1" Name="b" Visible="1" LocX="1" LocY="1" Width="2" Height="2" />',
    '  </Illumination>',
    '  <Images>',
    `    <BackglassImage Value="${image}" />`,
    `    <DMDImage Value="${image}" />`,
    '  </Images>',
    '</DirectB2SData>',
  ].join('\r\n');
}

const TWO_LINES = [score({}, 1), score({}, 2)];

function setup(opts: { scores?: string[]; ini?: string; script?: string } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-score-'));
  const folder = path.join(root, 'tables', TABLE);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `${TABLE}.vpx`), 'vpx');
  fs.writeFileSync(path.join(folder, `${TABLE}.info`), JSON.stringify({ CyberPinball: { autre: 1 } }));
  const b2s = path.join(folder, `${TABLE}.directb2s`);
  fs.writeFileSync(b2s, directb2s(opts.scores ?? TWO_LINES));
  const ini = path.join(folder, `${TABLE}.ini`);
  if (opts.ini !== undefined) fs.writeFileSync(ini, opts.ini);
  const facts = scriptFacts(opts.script ?? ROM_SCRIPT);
  const entry = () => scanTables(path.join(root, 'tables'))[0]!;
  const run = () => prepareB2sOverlay(entry(), { dataDir: path.join(root, 'data'), facts, trashDir: path.join(root, 'trash') });
  const overlay = () => (fs.existsSync(ini) ? IniDocument.parse(fs.readFileSync(ini, 'utf8')).get(...KEY) : undefined);
  const info = () => readInfo(entry().infoFile).CyberPinball as Record<string, unknown> | undefined;
  return { root, b2s, ini, run, overlay, info };
}

test('les afficheurs du .directb2s sont lus, avec leur image et leur visibilité', async () => {
  const t = setup({ scores: [score({}, 1), score({ Parent: 'Backglass', ReelType: 'ImportedReelEM', Digits: '4', DisplayState: '1' }, 2)] });
  const { scores, bulbs } = await scanB2s(t.b2s);
  assert.deepEqual(scores, [
    { parent: 'DMD', reelType: 'Dream7LED14', digits: 16, visible: true },
    { parent: 'Backglass', reelType: 'ImportedReelEM', digits: 4, visible: false },
  ]);
  assert.equal(bulbs.length, 1);
});

test('score montré par le FullDMD : seulement des segments visibles, sur le FullDMD, assez de chiffres', () => {
  const s = { parent: 'DMD', reelType: 'Dream7LED14', digits: 16, visible: true };
  assert.ok(romScoreOnDmd([s]));
  assert.ok(romScoreOnDmd([1, 2, 3, 4].map(() => ({ ...s, reelType: 'RenderedLED', digits: 7 }))));
  assert.ok(!romScoreOnDmd([{ ...s, parent: 'Backglass' }]));
  assert.ok(!romScoreOnDmd([{ ...s, visible: false }]));
  assert.ok(!romScoreOnDmd([{ ...s, reelType: 'ImportedReelEM' }]));
  assert.ok(!romScoreOnDmd([{ ...s, digits: 2 }, { ...s, digits: 2 }]), 'un compteur de crédits seul');
});

test('invariant : le fond montre déjà le score, l’incrustation est coupée pour la table, puis gardée telle quelle', async () => {
  const t = setup({ ini: '[ScoreView]\r\nPriority.PUP = 0\r\n' });
  assert.equal(await t.run(), 'cut');
  assert.equal(t.overlay(), '0');
  assert.equal(IniDocument.parse(fs.readFileSync(t.ini, 'utf8')).get('ScoreView', 'Priority.PUP'), '0');
  assert.deepEqual(t.info(), { autre: 1, b2sOverlayOff: true });
  assert.equal(await t.run(), undefined);
  assert.equal(t.overlay(), '0');
  // Le résultat vient aussi du cache.
  const images = await b2sImages(t.b2s, b2sCacheDir(path.join(t.root, 'data')));
  assert.equal(images.dmdScore, true);
});

test('le .directb2s remplacé par un fond sans score rend l’incrustation', async () => {
  const t = setup();
  await t.run();
  fs.writeFileSync(t.b2s, directb2s([]));
  assert.equal(await t.run(), 'restored');
  assert.ok(!fs.existsSync(t.ini), 'le .ini créé par nous disparaît');
  assert.deepEqual(t.info(), { autre: 1 });
});

test('le choix du joueur pour la table est gardé', async () => {
  const chosen = setup({ ini: '[Plugin.B2S]\r\nScoreViewDMDOverlay = 1\r\n' });
  assert.equal(await chosen.run(), undefined);
  assert.equal(chosen.overlay(), '1');
  // Remis à Oui après notre coupure : la clé redevient la sienne, même si le fond change ensuite.
  const later = setup();
  await later.run();
  fs.writeFileSync(later.ini, '[Plugin.B2S]\r\nScoreViewDMDOverlay = 1\r\n');
  await later.run();
  assert.equal(later.overlay(), '1');
  assert.deepEqual(later.info(), { autre: 1 });
});

test('« Oui » remis dans les réglages de la table efface la clé : elle n’est pas réécrite', async () => {
  const t = setup({ ini: '[ScoreView]\r\nPriority.PUP = 0\r\n' });
  await t.run();
  const def = { section: KEY[0], key: KEY[1], type: 'bool', default: false } as Parameters<typeof applySetting>[1];
  const doc = IniDocument.parse(fs.readFileSync(t.ini, 'utf8'));
  assert.ok(applySetting(doc, def, true, 'table', IniDocument.parse('[Plugin.B2S]\r\nScoreViewDMDOverlay = 1\r\n')));
  fs.writeFileSync(t.ini, doc.toString());
  assert.equal(await t.run(), undefined);
  assert.equal(t.overlay(), undefined);
});

test('rien ne change sans ROM, sans score sur le FullDMD ou sans script lu', async () => {
  for (const t of [setup({ script: 'Sub Table1_Init\r\nEnd Sub\r\n' }), setup({ scores: [score({ Parent: 'Backglass' })] })]) {
    assert.equal(await t.run(), undefined);
    assert.ok(!fs.existsSync(t.ini));
  }
  const t = setup();
  await prepareB2sOverlay(scanTables(path.join(t.root, 'tables'))[0]!, { dataDir: path.join(t.root, 'data'), facts: undefined, trashDir: path.join(t.root, 'trash') });
  assert.ok(!fs.existsSync(t.ini));
});

test('décision sur le .ini : une valeur 0 écrite par le joueur n’est pas retirée', () => {
  assert.deepEqual(b2sOverlayUpdate('[Plugin.B2S]\r\nScoreViewDMDOverlay = 0\r\n', false, false), {});
  assert.deepEqual(b2sOverlayUpdate('', false, true), { ours: false });
});
