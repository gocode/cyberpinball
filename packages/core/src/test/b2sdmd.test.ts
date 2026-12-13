// Score en double sur le FullDMD (b2sdmd.ts), signalé sur Back to the Future (05/12/2026) :
// l'invariant est qu'un .directb2s qui affiche lui-même le score à segments sur son FullDMD ne
// reçoit pas, en plus, le DMD de VPX incrusté.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { b2sCacheDir, b2sImages, romScoreOnDmd, scanB2s } from '../b2simage';
import { b2sDmdScore, b2sOverlayUpdate, knownB2sDmdScore, prepareB2sOverlay } from '../b2sdmd';
import { backglassShowsScore, dmdAutoHide, dmdRepeatsBackglassScore } from '../b2sfondscore';
import type { DmdPlacesFile } from '../dmdplace';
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

test('FullDMD du .directb2s qui montre le score : reconnu pour une table à ROM, relu dans le cache sans attendre', async () => {
  const facts = scriptFacts(ROM_SCRIPT);
  const t = setup();
  const data = path.join(t.root, 'data');
  const entry = scanTables(path.join(t.root, 'tables'))[0]!;
  assert.equal(knownB2sDmdScore(entry, data, facts), false, 'jamais lu');
  assert.equal(await b2sDmdScore(entry, data, facts), true);
  assert.equal(knownB2sDmdScore(entry, data, facts), true);
  assert.equal(await b2sDmdScore(entry, data, scriptFacts('Option Explicit\r\n')), false, 'table sans ROM');
  assert.equal(await b2sDmdScore(entry, data, undefined), false);
  assert.equal(knownB2sDmdScore(entry, data, { error: 'illisible' }), false);
  // Le fichier change : le cache ne vaut plus, puis l'image FullDMD sans afficheurs laisse la fenêtre au pack.
  fs.writeFileSync(t.b2s, directb2s([score({ Parent: 'Backglass' }, 1)]));
  assert.equal(knownB2sDmdScore(entry, data, facts), false);
  assert.equal(await b2sDmdScore(entry, data, facts), false);
});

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

test('« Oui » remis dans les réglages de la table reste écrit, même égal à la valeur générale, et gardé', async () => {
  const t = setup({ ini: '[ScoreView]\r\nPriority.PUP = 0\r\n' });
  await t.run();
  const def = { section: KEY[0], key: KEY[1], type: 'bool', default: false } as Parameters<typeof applySetting>[1];
  const doc = IniDocument.parse(fs.readFileSync(t.ini, 'utf8'));
  assert.ok(applySetting(doc, def, true, 'table', IniDocument.parse('[Plugin.B2S]\r\nScoreViewDMDOverlay = 1\r\n')));
  fs.writeFileSync(t.ini, doc.toString());
  assert.equal(t.overlay(), '1');
  assert.equal(await t.run(), undefined);
  assert.equal(t.overlay(), '1');
  assert.deepEqual(t.info(), { autre: 1 });
});

test('invariant : notre clé perdue (.ini remplacé à l’import, marque restée dans le .info) est remise à chaque partie', async () => {
  // Back to the Future sur une borne de joueur, 13/12/2026 : le .ini remplacé le 28/11 n'avait plus la ligne, le .info
  // gardait b2sOverlayOff, et la clé absente passait pour un « Oui » du joueur : DMD de nouveau en double.
  const t = setup({ ini: '[ScoreView]\r\nPriority.PUP = -1\r\n' });
  assert.equal(await t.run(), 'cut');
  fs.writeFileSync(t.ini, '[ScoreView]\r\nPriority.PUP = -1\r\n');
  assert.deepEqual(t.info(), { autre: 1, b2sOverlayOff: true });
  assert.equal(await t.run(), 'recut');
  assert.equal(t.overlay(), '0');
  assert.equal(IniDocument.parse(fs.readFileSync(t.ini, 'utf8')).get('ScoreView', 'Priority.PUP'), '-1', 'le reste du .ini est gardé');
  assert.equal(await t.run(), undefined);
  // Même .ini disparu tout entier.
  fs.rmSync(t.ini);
  assert.equal(await t.run(), 'recut');
  assert.equal(t.overlay(), '0');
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
  const lost = b2sOverlayUpdate('', true, true);
  assert.equal(IniDocument.parse(lost.content ?? '').get(...KEY), '0');
  assert.deepEqual({ ours: lost.ours, lost: lost.lost }, { ours: true, lost: true });
});

// ---------------------------------------------------------------------------
// Score sur le FOND du .directb2s (brentgl, issue 21, 10/12/2026) : le DMD est masqué par défaut.

const fondScore = (digits: number, over: Record<string, string> = {}, id = 1) => score({ Parent: 'Backglass', ReelType: 'ImportedLED', Digits: String(digits), ...over }, id);
const SPOT = { screen: 'écran-dmd', zone: { x: 0.1, y: 0.2, width: 0.5, height: 0.2 } };
const NO_PLACES: DmdPlacesFile = { version: 1, places: {} };
const decide = (over: Partial<Parameters<typeof dmdAutoHide>[0]> = {}) =>
  dmdAutoHide({ repeats: true, places: NO_PLACES, info: {}, configuration: 'borne', table: 'sorcerer', spot: SPOT, now: '2026-12-11T10:00:00.000Z', ...over });

test('fond qui montre le score : assez de chiffres visibles sur Backglass, segments ou rouleaux EM', () => {
  const s = (parent: string, reelType: string, digits: number, visible = true) => ({ parent, reelType, digits, visible });
  assert.equal(backglassShowsScore([s('Backglass', 'ImportedLED', 28)]), true, 'quatre joueurs à 7 chiffres');
  assert.equal(backglassShowsScore([s('Backglass', 'ImportedReelEM', 5), s('Backglass', 'ImportedReelEM', 5), s('Backglass', 'ImportedReelEM', 5)]), true, 'rouleaux EM');
  assert.equal(backglassShowsScore([s('backglass', 'Dream7LED', 12)]), true, 'casse du parent indifférente');
  assert.equal(backglassShowsScore([s('Backglass', 'ImportedLED', 2), s('Backglass', 'ImportedLED', 1)]), false, 'crédits et billes');
  assert.equal(backglassShowsScore([s('Backglass', 'ImportedLED', 28, false)]), false, 'afficheurs cachés');
  assert.equal(backglassShowsScore([s('DMD', 'Dream7LED14', 16)]), false, 'posés sur le DMD : cas de b2sdmd.ts');
});

test('le DMD répète le score du fond seulement sans FullDMD dans le .directb2s', async () => {
  const withDmd = setup({ scores: [fondScore(28)] });
  const a = await b2sImages(withDmd.b2s, b2sCacheDir(path.join(withDmd.root, 'data')));
  assert.equal(a.backglassScore, true);
  assert.equal(dmdRepeatsBackglassScore(a), false, 'une image DMD : le DMD porte autre chose que le score');
  const bare = setup({ scores: [fondScore(28)] });
  fs.writeFileSync(bare.b2s, fs.readFileSync(bare.b2s, 'utf8').replace(/<DMDImage [^>]*\/>/, ''));
  const b = await b2sImages(bare.b2s, b2sCacheDir(path.join(bare.root, 'data')));
  assert.equal(b.dmd, undefined);
  assert.equal(dmdRepeatsBackglassScore(b), true);
  const none = setup({ scores: [fondScore(3)] });
  fs.writeFileSync(none.b2s, fs.readFileSync(none.b2s, 'utf8').replace(/<DMDImage [^>]*\/>/, ''));
  assert.equal(dmdRepeatsBackglassScore(await b2sImages(none.b2s, b2sCacheDir(path.join(none.root, 'data')))), false);
});

test('invariant : DMD masqué une fois par défaut, jamais par-dessus un choix du joueur', () => {
  const first = decide();
  assert.equal(first.state, 'hidden');
  const place = first.places!.places.borne!.sorcerer!;
  assert.deepEqual([place.hidden, place.screen, place.zone], [true, 'écran-dmd', SPOT.zone]);
  assert.deepEqual((first.info!.CyberPinball as { b2sDmdHide: unknown }).b2sDmdHide, { borne: '2026-12-11T10:00:00.000Z' });

  // Une place enregistrée (affichée par le joueur, ou réglée) n'est jamais remplacée.
  const shown = { ...place, hidden: undefined, at: 'plus tard' };
  const mine: DmdPlacesFile = { version: 1, places: { borne: { sorcerer: shown } } };
  assert.deepEqual(decide({ places: mine }), {});
  // Le joueur a réaffiché le DMD puis est revenu à la place générale : ce choix est gardé, pas refait.
  assert.deepEqual(decide({ info: first.info! }), {});
  // Autre configuration de borne : décision à part.
  assert.equal(decide({ info: first.info!, configuration: 'salon' }).state, 'hidden');
  // Configuration sans DMD : rien.
  assert.deepEqual(decide({ spot: undefined }), {});
  // Le fond ne montre pas le score : rien.
  assert.deepEqual(decide({ repeats: false }), {});
});

test('notre masquage est défait si le fond ne montre plus le score, jamais celui du joueur', () => {
  const first = decide();
  const back = decide({ repeats: false, places: first.places!, info: first.info! });
  assert.equal(back.state, 'restored');
  assert.deepEqual(back.places!.places, {});
  assert.equal(back.info!.CyberPinball, undefined);
  // Le joueur a refait la place (autre date) : elle reste, seule la mémoire est oubliée.
  const edited: DmdPlacesFile = { version: 1, places: { borne: { sorcerer: { ...first.places!.places.borne!.sorcerer!, at: 'refaite' } } } };
  const kept = decide({ repeats: false, places: edited, info: first.info! });
  assert.equal(kept.places, undefined);
  assert.equal(kept.state, undefined);
  assert.equal(kept.info!.CyberPinball, undefined);
});
