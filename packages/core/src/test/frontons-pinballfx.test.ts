// Frontons des tables de Pinball FX (29/11/2026) : le fronton fabriqué (logo sur plateau, made-media.ts) ne
// passe qu'à défaut d'un vrai et n'en bloque jamais l'arrivée ; le Table_<n>.png fabriqué déposé pour le
// jeu cède la place à un vrai, jamais une image du joueur ; le pack de LaunchBox (pinballfx-media-pack.ts)
// donne à chaque table son image la plus sûre, sans rien remplacer.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  buildZip,
  findMadeMedia,
  importPinballFxPack,
  madeMediaNote,
  madeMediaPath,
  noteMadeMedia,
  packTitleKey,
  pinballFxPackCandidates,
  placeMissingMedia,
  planPinballFxPack,
  resolveMedia,
  scanTableMedias,
  scanTables,
  infoFileFor,
  PINBALLFX_PACK_ORIGIN,
  type TableEntry,
} from '..';
import { REPO_ROOT } from './i18n-scan';

const PNG = (tag: string) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(tag)]);

/** Racine d'essai avec des tables de Pinball FX : { titre de dossier : numéro de table }. */
function library(tables: Record<string, number>): { root: string; tablesDir: string; entries: TableEntry[] } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-frontons-'));
  const tablesDir = path.join(root, 'tables');
  for (const [name, id] of Object.entries(tables)) {
    const dir = path.join(tablesDir, name);
    fs.mkdirSync(path.join(dir, 'medias'), { recursive: true });
    fs.writeFileSync(path.join(dir, `${name}.pinballfx`), JSON.stringify({ PinballFX: { Table: id } }));
    fs.writeFileSync(path.join(dir, `${name}.info`), '{}\n');
  }
  return { root, tablesDir, entries: scanTables(tablesDir) };
}

test('fronton fabriqué : à défaut d’un vrai seulement, invisible pour l’inventaire, jamais un obstacle', () => {
  const { root, tablesDir, entries } = library({ "Sorcerer's Lair (Zen Studios)": 33 });
  const table = entries[0]!;
  const info = infoFileFor(table, tablesDir);
  assert.equal(findMadeMedia(table, 'Backglass'), undefined);
  const made = madeMediaPath(table, 'Backglass');
  fs.mkdirSync(path.dirname(made), { recursive: true });
  fs.writeFileSync(made, PNG('fabrique'));
  noteMadeMedia(info, 'Backglass', { date: '2026-11-29T00:00:00.000Z', version: 1, from: ['(Wheel) x.png'], file: path.basename(made) });
  assert.equal(path.basename(path.dirname(made)), 'fabrique');
  const fresh = scanTables(tablesDir)[0]!;
  assert.equal(madeMediaNote(fresh, 'Backglass')?.version, 1);
  assert.deepEqual([resolveMedia(fresh, root, 'Backglass').source, resolveMedia(fresh, root, 'Backglass').file], ['made', made]);
  // L'inventaire ne le voit pas : toute recherche de vrai fronton le compte manquant.
  assert.ok(!scanTableMedias(fresh).some((m) => m.type === 'Backglass'), 'medias\\fabrique hors inventaire');
  const staged = path.join(root, 'vrai.png');
  fs.writeFileSync(staged, PNG('vrai'));
  const placed = placeMissingMedia(fresh, info, 'Backglass', staged, { origin: PINBALLFX_PACK_ORIGIN, url: 'https://example.com/' });
  assert.ok(placed, 'un vrai fronton arrive malgré le fabriqué');
  const after = scanTables(tablesDir)[0]!;
  const real = resolveMedia(after, root, 'Backglass');
  assert.equal(real.file, placed, 'le vrai fronton passe devant le fabriqué');
  assert.notEqual(real.source, 'made');
});

test('Table_<n>.png fabriqué : remplacé par un vrai fronton, jamais l’image du joueur', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const app = require(path.join(REPO_ROOT, 'app', 'dist', 'pinballfx-backglass.js')) as {
    placePinballFxBackglass(install: { cabinetDir: string }, tableId: number, source: string | undefined, toPng?: (f: string) => Buffer, made?: string): { result: string; target: string };
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-frontons-jeu-'));
  const cabinetDir = path.join(root, 'Cabinet');
  const made = path.join(root, 'fabrique.png');
  const real = path.join(root, 'vrai.png');
  fs.writeFileSync(made, PNG('fabrique'));
  fs.writeFileSync(real, PNG('vrai'));
  const toPng = () => assert.fail('PNG copié, pas converti');
  // Sans vrai fronton : le fabriqué est déposé.
  const first = app.placePinballFxBackglass({ cabinetDir }, 33, made, toPng, made);
  assert.equal(first.result, 'placed');
  // Toujours sans vrai : rien ne bouge.
  assert.equal(app.placePinballFxBackglass({ cabinetDir }, 33, made, toPng, made).result, 'present');
  // Un vrai fronton arrive : il prend la place du fabriqué.
  assert.equal(app.placePinballFxBackglass({ cabinetDir }, 33, real, toPng, made).result, 'placed');
  assert.equal(fs.readFileSync(first.target, 'utf8'), fs.readFileSync(real, 'utf8'));
  // Une image du joueur (différente du fabriqué) reste.
  fs.writeFileSync(first.target, 'IMAGE-DU-JOUEUR');
  assert.equal(app.placePinballFxBackglass({ cabinetDir }, 33, real, toPng, made).result, 'present');
  assert.equal(fs.readFileSync(first.target, 'utf8'), 'IMAGE-DU-JOUEUR');
});

test('pack de LaunchBox : numéro de table d’abord, titres reconnus sans ambiguïté', () => {
  const catalog = [
    { id: 33, title: "Sorcerer's Lair" },
    { id: 97, title: 'Back to the Future Pinball' },
    { id: 50, title: 'Jaws' },
    { id: 51, title: 'Jaws' },
  ];
  assert.equal(packTitleKey('The Sorcerer’s Lair'), packTitleKey("Sorcerer's Lair"));
  const plan = planPinballFxPack(
    [
      'Zen Pinball FX/Images/Game Title/Sorcerer’s Lair-01.png',
      'Zen Pinball FX/Images/Game Title/Sorcerer’s Lair-02.png',
      'Zen Pinball FX/Images/Steam Backglass/Back to the Future Pinball-01.png',
      'Zen Pinball FX/Images/Game Title/Back to the Future Pinball-01.png',
      'Zen Pinball FX/Images/Game Title/Jaws-01.png',
      'Zen Pinball FX/Images/Box - Front/Sorcerer’s Lair-01.png',
      'Zen Pinball FX/Images/Game Title/Inconnue-01.png',
    ],
    catalog,
  );
  assert.deepEqual(
    plan.map((p) => [p.tableId, p.kind, path.posix.basename(p.entry)]),
    [
      [33, 'game-title', 'Sorcerer’s Lair-01.png'],
      [97, 'backglass', 'Back to the Future Pinball-01.png'],
    ],
    'Jaws ambigu laissé, « Box - Front » pas un fronton, -01 avant -02',
  );
  const nested = planPinballFxPack(['Table_33.png', 'Table_999.png', 'readme.txt'], catalog, 'Cabinet.zip');
  assert.deepEqual(nested.map((p) => [p.tableId, p.kind, p.nested]), [[33, 'cabinet', 'Cabinet.zip']]);
});

test('pack de LaunchBox : import depuis un vrai zip, zip imbriqué compris, rien de remplacé', () => {
  const { root, tablesDir, entries } = library({ "Sorcerer's Lair (Zen Studios)": 33, 'Back to the Future Pinball (Zen Studios)': 97, 'Jaws (Zen Studios)': 50 });
  const work = path.join(root, 'zip');
  fs.mkdirSync(work);
  const file = (name: string, data: Buffer) => (fs.writeFileSync(path.join(work, name), data), path.join(work, name));
  const inner = path.join(work, 'Cabinet.zip');
  fs.writeFileSync(inner, buildZip([{ name: 'Table_33.png', from: file('t33.png', PNG('cabinet-33')) }]));
  const zip = path.join(root, 'Downloads', 'Zen Pinball FX Media Pack.zip');
  fs.mkdirSync(path.dirname(zip));
  fs.writeFileSync(
    zip,
    buildZip([
      { name: 'Images/Game Title/Sorcerer’s Lair-01.png', from: file('gt33.png', PNG('titre-33')) },
      { name: 'Images/Game Title/Back to the Future Pinball-01.png', from: file('gt97.png', PNG('titre-97')) },
      { name: 'Cabinet.zip', from: inner },
    ]),
  );
  assert.deepEqual(pinballFxPackCandidates(path.dirname(zip)), [zip]);
  // Back to the Future a déjà son fronton : gardé.
  const bttf = entries.find((e) => e.pinballFxTable === 97)!;
  fs.writeFileSync(path.join(path.dirname(bttf.file), 'medias', `(Backglass) ${path.basename(path.dirname(bttf.file))}.png`), PNG('du-joueur'));
  const tables = scanTables(tablesDir).map((table) => ({ table, infoFile: infoFileFor(table, tablesDir), id: table.pinballFxTable! }));
  const report = importPinballFxPack(zip, tables, [{ id: 33, title: "Sorcerer's Lair" }, { id: 97, title: 'Back to the Future Pinball' }, { id: 50, title: 'Jaws' }], path.join(root, 'travail'));
  assert.deepEqual([report.placed, report.kept, report.missing, report.failed], [["Sorcerer's Lair"], 1, [entries.find((e) => e.pinballFxTable === 50)!.title], []]);
  assert.ok(!fs.existsSync(path.join(root, 'travail')), 'dossier de travail vidé');
  const sorcerer = scanTables(tablesDir).find((e) => e.pinballFxTable === 33)!;
  const got = resolveMedia(sorcerer, root, 'Backglass');
  assert.equal(fs.readFileSync(got.file!).subarray(8).toString(), 'cabinet-33', 'l’image du mode borne (Cabinet.zip) passe devant « Game Title »');
  const kept = scanTables(tablesDir).find((e) => e.pinballFxTable === 97)!;
  assert.equal(fs.readFileSync(resolveMedia(kept, root, 'Backglass').file!).subarray(8).toString(), 'du-joueur');
  // La source est notée dans le .info.
  const info = JSON.parse(fs.readFileSync(infoFileFor(sorcerer, tablesDir), 'utf8')) as { CyberPinball: { medias: { sources: { Backglass: { origin: string; key: string } } } } };
  assert.deepEqual([info.CyberPinball.medias.sources.Backglass.origin, info.CyberPinball.medias.sources.Backglass.key], [PINBALLFX_PACK_ORIGIN, 'Cabinet.zip/Table_33.png']);
  // Un zip qui n'est pas le pack.
  assert.equal(importPinballFxPack(file('autre.zip', buildZip([{ name: 'a.txt', from: file('a.txt', Buffer.from('a')) }])), tables, [], path.join(root, 't2')).unreadable, true);
});
