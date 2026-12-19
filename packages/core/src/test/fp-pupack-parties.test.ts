import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { EN_MESSAGES } from '../i18n/en';
import { fpPackState, fpPackText } from '../fp-pupack';
import type { FpPackFacts } from '../fp-script';
import { fpTablePages, partWebFiles, tableGame } from '../gameparts';
import { applyImport, planImport } from '../tableimport';
import type { TableEntry } from '../tables';
import { createVpsDb, type VpsGame } from '../vps';

// « Parties du jeu » d'une table Future Pinball (18/12/2026) : la fiche d'une table PinEvent V2 la grisait
// (« tient dans son fichier .fpt : rien à ajouter ») alors que la table a un PuP-Pack comme une table VPX.
// Ces tests fixent ce qui doit rester vrai : le pack d'une archive va dans pupvideos\<nom du script> du dossier
// de la table, et l'écran ne retombe pas dans l'ancien refus.

const REPO = path.join(__dirname, '..', '..', '..', '..');
const MOTU: FpPackFacts = { usesPup: true, folder: 'FP_PE_MOTU_CE', required: 'FP_PE_MOTU_CE - v1.4' };
const TABLE = "Masters of the Universe - Collector's Edition (PinEvent V2, FizX - 1.41).fpt";

function write(file: string, content = ''): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

test('Parties du jeu : le refus « tient dans son fichier .fpt » n’existe plus, ni à l’écran ni dans le dictionnaire', () => {
  const old = 'tient dans son fichier .fpt : rien à ajouter';
  for (const file of ['app/src/library.ts', 'app/src/game-parts.ts']) {
    assert.ok(!fs.readFileSync(path.join(REPO, file), 'utf8').includes(old), `${file} garde l'ancien refus`);
  }
  assert.ok(!Object.keys(EN_MESSAGES).some((k) => k.includes(old)), 'le dictionnaire anglais garde l’ancien refus');
});

test('Parties du jeu : seule la partie PuP-Pack est montrée pour une table Future Pinball', () => {
  const source = fs.readFileSync(path.join(REPO, 'app', 'src', 'game-parts.ts'), 'utf8');
  assert.match(source, /table\.emulator === 'futurepinball' \? GAME_PARTS\.filter\(\(p\) => p === 'pup'\)/);
  // Aucun parcours de toutes les parties ne reste hors de partsFor : une ligne ROM ou fronton sur une table .fpt serait fausse.
  assert.equal(source.match(/GAME_PARTS\./g)?.length, 1);
  assert.ok(!/GAME_PARTS\.(indexOf|map)/.test(source), 'GAME_PARTS parcouru sans passer par partsFor');
});

test('import : le PuP-Pack d’une archive va dans pupvideos\\<nom du script> du dossier d’une table .fpt, puis la table le voit en place', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-pupack-import-'));
  try {
    const tablesDir = path.join(root, 'tables');
    const table = path.join(tablesDir, 'Masters of the Universe (Original 2018)');
    write(path.join(table, TABLE), 'fpt');
    // Archive déballée : un dossier de nom libre, le pack dedans sous le nom que lit le script.
    const staging = path.join(root, 'staging', 'MOTU');
    const pack = path.join(staging, "Masters of the Universe - Collector's Edition (PinEvent V2, FizX - 1.4) - PuP-Pack", MOTU.folder!);
    write(path.join(pack, 'screens.pup'), 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\n');
    write(path.join(pack, 'playlists.pup'), 'x');
    write(path.join(pack, 'Backglass', 'intro.mp4'), 'video');
    write(path.join(pack, 'version.txt'), `PupPack_version = "${MOTU.required}"\r\n`);

    const existing = [{ folder: table, title: 'Masters of the Universe', roms: [], pupNames: [MOTU.folder!] }];
    const plan = planImport([{ path: staging, label: 'MOTU PuP-Pack.zip', mode: 'move' as const, unpacked: true }], { tablesDir, existing });
    assert.equal(plan.tables.length, 1);
    const t = plan.tables[0]!;
    assert.equal(t.isNew, false);
    const step = t.steps.find((s) => s.kind === 'pup')!;
    assert.ok(step, 'le plan range le pack');
    assert.equal(step.target, path.join('pupvideos', MOTU.folder!));
    assert.equal(step.pack!.name, MOTU.folder);

    assert.equal(fpPackState(table, MOTU).kind, 'absent');
    applyImport(t, { trashDir: path.join(root, 'trash'), cleanupRoots: [path.join(root, 'staging')] });
    assert.ok(fs.existsSync(path.join(table, 'pupvideos', MOTU.folder!, 'version.txt')));
    const state = fpPackState(table, MOTU);
    assert.equal(state.kind, 'ready');
    assert.equal(fpPackText(state).tone, 'ok');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

// ---------- Le chemin de récupération : identification VPS, propositions, archive reçue ----------

/** Base VPS à la forme de la vraie pour « Masters of the Universe » : 2018 avec des versions FP, 2021 en VPX seulement. */
function motuDb() {
  const link = (url: string) => [{ url }];
  const games: VpsGame[] = [
    {
      id: 'game2018',
      name: 'Masters of the Universe',
      manufacturer: 'Original',
      year: 2018,
      tableFiles: [
        { id: 'fp141', tableFormat: 'FP', version: '1.41', authors: ['TerryRed'], urls: link('https://vpuniverse.com/files/file/22783-masters-of-the-universe-collectors-edition-pinevent-v2-fizx-33/') },
        { id: 'fp100', tableFormat: 'FP', version: '1.0.0', authors: ['TerryRed'], urls: link('https://vpuniverse.com/files/file/4824-masters-of-the-universe-mastered-edition-doflinx-cabinet-edition/') },
        { id: 'fpdead', tableFormat: 'FP', version: '1.0.0', authors: ['Open6l'], urls: [{ url: 'https://www.vpforums.org/index.php?app=downloads&showfile=6688', broken: true }] },
        { id: 'vpx18', tableFormat: 'VPX', version: '1.0', authors: ['Someone'], urls: link('https://vpuniverse.com/files/file/1-motu/') },
      ],
    } as VpsGame,
    { id: 'game2021', name: 'Masters of the Universe', manufacturer: 'Original', year: 2021, tableFiles: [{ id: 'vpx21', tableFormat: 'VPX', version: '1.0', authors: ['Other'], urls: link('https://vpuniverse.com/files/file/2-motu/') }] } as VpsGame,
  ];
  return createVpsDb(games);
}

function fpEntry(extra: Partial<TableEntry> = {}): TableEntry {
  const folder = path.join('C:\\CyberPinball\\tables', 'Masters of the Universe (Original 2018)');
  return { id: 'Masters of the Universe (Original 2018)/x', title: "Masters of the Universe - Collector's Edition (PinEvent V2, FizX - 1.41)", file: path.join(folder, TABLE), folder, info: {}, emulator: 'futurepinball', ...extra } as unknown as TableEntry;
}

test('identification : une table .fpt retient le jeu qui a une version Future Pinball chez VPS, pas son homonyme VPX', () => {
  const db = motuDb();
  const found = tableGame(db, fpEntry(), { pupDirs: [MOTU.folder!] });
  assert.equal(found.game?.id, 'game2018');
  assert.equal(found.how, 'search');
  // La même table vue comme une table VPX garde les deux jeux à égalité : le format est ce qui les départage.
  const asVpx = tableGame(db, fpEntry({ emulator: 'vpx' } as Partial<TableEntry>), { pupDirs: [MOTU.folder!] });
  assert.equal(asVpx.game, undefined);
});

test('propositions : le PuP-Pack d’une table PinEvent V2 se cherche sur la fiche de la table (sa version d’abord), pas ailleurs', () => {
  const db = motuDb();
  const game = db.games.find((g) => g.id === 'game2018')!;
  const name = path.basename(TABLE, '.fpt');
  const pages = fpTablePages(game, name).map((f) => f.id);
  assert.deepEqual(pages, ['fp141', 'fp100'], 'la fiche de la version de la table d’abord, le lien mort et le VPX absents');
  assert.deepEqual(partWebFiles(game, 'pup', name).map((f) => f.id), ['fp141', 'fp100']);
  // Une table VPX, ou une autre partie : rien de changé.
  assert.deepEqual(partWebFiles(game, 'pup'), []);
  assert.deepEqual(partWebFiles(game, 'b2s', name), []);
  assert.deepEqual(fpTablePages(undefined, name), []);
});

test('archive reçue : le pack se range sous le nom du script quelle que soit la mise en forme de l’archive, et la mauvaise version se voit', () => {
  const layouts: [string, string[], string][] = [
    ['pack à la racine de l’archive', [], MOTU.required!],
    ['sous un dossier PUPVideos', ['PUPVideos'], MOTU.required!],
    ['sous un dossier de nom libre puis PUPVideos', ['MOTU PuP-Pack 1.4', 'PUPVideos'], MOTU.required!],
  ];
  for (const [label, prefix, version] of layouts) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-pupack-recu-'));
    try {
      const tablesDir = path.join(root, 'tables');
      const table = path.join(tablesDir, 'Masters of the Universe (Original 2018)');
      write(path.join(table, TABLE), 'fpt');
      const staging = path.join(root, 'staging', 'zip');
      const pack = path.join(staging, ...prefix, MOTU.folder!);
      write(path.join(pack, 'screens.pup'), 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\n');
      write(path.join(pack, 'Backglass', 'intro.mp4'), 'video');
      write(path.join(pack, 'version.txt'), `PupPack_version = "${version}"\r\n`);
      const existing = [{ folder: table, title: 'Masters of the Universe', roms: [], pupNames: [MOTU.folder!] }];
      const plan = planImport([{ path: staging, label: 'MOTU PuP-Pack.zip', mode: 'move' as const, unpacked: true }], { tablesDir, existing });
      const step = plan.tables[0]?.steps.find((s) => s.kind === 'pup');
      assert.ok(step, `${label} : le plan range le pack`);
      assert.equal(step.target, path.join('pupvideos', MOTU.folder!), label);
      applyImport(plan.tables[0]!, { trashDir: path.join(root, 'trash'), cleanupRoots: [path.join(root, 'staging')] });
      assert.equal(fpPackState(table, MOTU).kind, 'ready', label);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  }
  // Un pack d'une autre version (la v1.0 de PinUP, par exemple) est rangé, mais la table le dit : la sienne ne le jouerait pas.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-pupack-v10-'));
  try {
    const table = path.join(root, 'table');
    write(path.join(table, 'pupvideos', MOTU.folder!, 'version.txt'), 'PupPack_version = "FP_PE_MOTU_CE - v1.0"\r\n');
    const state = fpPackState(table, MOTU);
    assert.equal(state.kind, 'wrong-version');
    assert.equal(fpPackText(state).tone, 'warning');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Parties du jeu : les fiches de la table passent par partWebFiles avec le nom du fichier .fpt, jamais pour une table VPX', () => {
  const source = fs.readFileSync(path.join(REPO, 'app', 'src', 'game-parts.ts'), 'utf8');
  assert.match(source, /partWebFiles\(game\(\), part, fpName\(table\)\)/);
  assert.ok(!/webFiles\(part\)/.test(source), 'un appel de webFiles sans la table oublierait les fiches de la table');
});
