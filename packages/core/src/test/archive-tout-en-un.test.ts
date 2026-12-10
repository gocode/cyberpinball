// Archive « tout-en-un » d'un créateur : table, PuP-Pack, deux backglasses, musique, dossier
// UltraDMD et variante d'écrans livrés ensemble. Cas réel : Dark Princess (Original 2020),
// « Pack 2D » ; copiée d'un bloc dans pupvideos, la table cherchait le pack un dossier plus bas,
// éteignait PuP et retombait sur UltraDMD.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { archiveLines, archivePackages, guessImage, proposedAssignments, withProposals, type ArchiveDest } from '../archivecontent';
import { diagnose, scriptFacts } from '../doctor';
import { pathKey } from '../fileops';
import { applyOps } from '../fileops';
import { analysePack, findPackRoot, isDisplayVariant, isPackRoot, packInTableArchive, type PupCabinet } from '../puppack';
import { classifyDir } from '../tablefiles';
import { applyImport, planImport } from '../tableimport';
import { scanTables } from '../tables';

function write(file: string, content: string | Buffer = ''): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const HEADER = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos';
/** Trois écrans, scores sur le FullDMD (écran 5 dans sa propre fenêtre). */
const SCREENS_3 = [HEADER, '0,Topper,,,0,Off,0,', '2,Backglass,Backglass,,0,ForceON,0,', '5,FullDMD,,,0,ForceON,0,'].join('\r\n');
/** Deux écrans : l'écran 5 dessiné dans le backglass. */
const SCREENS_2 = [HEADER, '0,Topper,,,0,Off,0,', '2,Backglass,Backglass,,0,ForceON,0,', '5,FullDMD,,,0,ForceON,0,"2,0,60,100,40"'].join('\r\n');
/** Variante livrée hors du pack : deux écrans, avec un topper (diffère de celle du pack). */
const SCREENS_2_TOPPER = [HEADER, '0,Topper,,,0,ForceON,0,', '2,Backglass,Backglass,,0,ForceON,0,', '5,FullDMD,,,0,ForceON,0,"2,0,60,100,40"'].join('\r\n');

const PACK = 'darkprincess_e312';
const SCRIPT = `Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\nPuPlayer.B2SInit "", "${PACK}"`;
/** Borne d'essai : backglass, FullDMD 16:9, pas de topper. */
const CABINET_FULLDMD: PupCabinet = { backglass: true, dmd: true, topper: false, fullDmd: true, dmdRatio: 16 / 9, backglassRatio: 16 / 9 };
const CABINET_2: PupCabinet = { backglass: true, dmd: false, topper: false, backglassRatio: 16 / 9 };

/** Le contenu de « DarkPrincess - Pack 2D », tel que le créateur le livre. */
function darkPrincessArchive(dir: string): void {
  write(path.join(dir, 'Tables', 'DarkPrincess.vpx'), 'vpx de la table');
  write(path.join(dir, 'Tables', 'DarkPrincess.directb2s'), 'backglass principal');
  write(path.join(dir, 'Backglass-decoratif', 'DarkPrincess.directb2s'), 'backglass décoratif');
  write(path.join(dir, 'Options', '2-ecrans', 'screens.pup'), SCREENS_2_TOPPER);
  write(path.join(dir, 'Tables', 'music', 'theme.mp3'), 'musique');
  write(path.join(dir, 'Tables', 'DarkPrincess.UltraDMD', 'logo.png'), 'png');
  const pack = path.join(dir, 'Tables', 'pupvideos', PACK);
  write(path.join(pack, 'screens.pup'), SCREENS_3);
  write(path.join(pack, 'playlists.pup'), 'playlists');
  write(path.join(pack, 'triggers.pup'), 'triggers');
  write(path.join(pack, 'scenes', 'attract.mp4'), 'mp4');
  write(path.join(pack, 'worlds', 'monde.mp4'), 'mp4');
  write(path.join(pack, 'hud', 'hud.png'), 'png');
  write(path.join(pack, 'FONTS', 'police.ttf'), 'ttf');
  write(path.join(pack, '2screnn', 'screens.pup'), SCREENS_2);
  write(path.join(pack, '2screnn', 'original', 'screens.pup'), SCREENS_3);
}

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-tout-en-un-'));
}

/** En-tête PNG d'une image de la taille donnée ; colorType 6 : avec transparence. */
function png(width: number, height: number, colorType = 2): Buffer {
  const b = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  b[24] = 8;
  b[25] = colorType;
  return b;
}

/** Destination de chaque ligne, par chemin dans l'archive. */
function destinations(plan: ReturnType<typeof planImport>): Record<string, ArchiveDest> {
  return Object.fromEntries(archiveLines(plan).map((l) => [l.name, l.dest]));
}

test("archive d'une table : jamais racine de pack, le pack est dans pupvideos", () => {
  const root = tmp();
  const archive = path.join(root, 'DarkPrincess - Pack 2D');
  darkPrincessArchive(archive);
  // Un dossier qui contient une table ou un pupvideos n'est pas un pack, même avec des « Options ».
  for (const dir of [archive, path.join(archive, 'Tables'), path.join(archive, 'Options')]) assert.equal(isPackRoot(dir), false, dir);
  assert.equal(findPackRoot(archive), undefined);
  assert.equal(packInTableArchive(archive), path.join(archive, 'Tables', 'pupvideos', PACK));
  // Rangée telle quelle à l'import, l'archive serait prise pour un PuP-Pack : jamais.
  assert.equal(classifyDir('DarkPrincess - Pack 2D', archive), undefined);
  assert.equal(classifyDir('Tables', path.join(archive, 'Tables')), undefined);
  assert.equal(classifyDir('Options', path.join(archive, 'Options')), undefined);
  fs.rmSync(root, { recursive: true });
});

test("screens.pup seul : une variante d'affichage, dans le pack comme à côté", () => {
  const root = tmp();
  darkPrincessArchive(root);
  const pack = path.join(root, 'Tables', 'pupvideos', PACK);
  assert.equal(isDisplayVariant(path.join(root, 'Options', '2-ecrans')), true);
  assert.equal(isDisplayVariant(path.join(pack, '2screnn')), true);
  assert.equal(isDisplayVariant(pack), false);
  const labels = analysePack(pack).variants.map((v) => v.label);
  assert.deepEqual(labels, ['2screnn', '2screnn/original']);
  const two = analysePack(pack).variants.find((v) => v.label === '2screnn')!;
  assert.deepEqual(two.copies, [{ from: path.join('2screnn', 'screens.pup'), to: 'screens.pup' }]);
  assert.equal(two.traits.dmd, 'backglass');
  fs.rmSync(root, { recursive: true });
});

test('import de l’archive Dark Princess : chaque élément à sa place, la variante dans le pack', () => {
  const root = tmp();
  const tablesDir = path.join(root, 'tables');
  const staging = path.join(root, 'staging', 'DP');
  darkPrincessArchive(staging);
  const vpx = path.join(staging, 'Tables', 'DarkPrincess.vpx');
  const scripts = new Map([[vpx.toLowerCase(), scriptFacts(SCRIPT)]]);
  const sources = [{ path: staging, label: 'DarkPrincess - Pack 2D.zip', mode: 'move' as const, unpacked: true }];
  const plan = planImport(sources, { tablesDir, scripts, cabinet: CABINET_FULLDMD });
  assert.equal(plan.tables.length, 1);
  const table = plan.tables[0]!;
  const target = (from: string) => table.steps.find((s) => s.from === from)?.target;
  const pack = path.join(staging, 'Tables', 'pupvideos', PACK);
  assert.equal(target(pack), path.join('pupvideos', PACK));
  assert.equal(target(path.join(staging, 'Options', '2-ecrans')), path.join('pupvideos', PACK, 'Options', '2-ecrans'));
  assert.equal(target(path.join(staging, 'Tables', 'music')), 'music');
  assert.equal(target(path.join(staging, 'Tables', 'DarkPrincess.UltraDMD')), 'DarkPrincess.UltraDMD');
  // Scores sur le FullDMD de la borne : le backglass décoratif (sans scores), le principal mis de côté.
  assert.equal(target(path.join(staging, 'Backglass-decoratif', 'DarkPrincess.directb2s')), 'DarkPrincess.directb2s');
  assert.equal(target(path.join(staging, 'Tables', 'DarkPrincess.directb2s')), undefined);
  assert.deepEqual(table.skipped?.map((s) => s.from), [path.join(staging, 'Tables', 'DarkPrincess.directb2s')]);
  const step = table.steps.find((s) => s.pack)!;
  assert.deepEqual(step.pack!.variants.map((v) => v.label), ['2screnn', '2screnn/original', '2-ecrans']);

  applyImport(table, { trashDir: path.join(root, 'trash'), cleanupRoots: [path.join(root, 'staging')] });
  const installed = path.join(table.folder, 'pupvideos', PACK);
  // Ce que le script cherche, là où il le cherche.
  assert.ok(fs.existsSync(path.join(installed, 'scenes', 'attract.mp4')));
  assert.ok(fs.existsSync(path.join(installed, 'Options', '2-ecrans', 'screens.pup')));
  assert.equal(fs.readFileSync(path.join(table.folder, 'DarkPrincess.directb2s'), 'utf8'), 'backglass décoratif');
  assert.ok(fs.existsSync(path.join(table.folder, 'music', 'theme.mp3')));
  assert.ok(fs.existsSync(path.join(table.folder, 'DarkPrincess.UltraDMD', 'logo.png')));
  // Une fois rangée, la variante livrée à côté est une option du pack comme les autres.
  assert.ok(analysePack(installed).variants.some((v) => v.label === '2-ecrans'));
  fs.rmSync(root, { recursive: true });
});

test('deux backglasses : le principal sans FullDMD qui montre les scores', () => {
  const root = tmp();
  const staging = path.join(root, 'staging', 'DP');
  darkPrincessArchive(staging);
  const vpx = path.join(staging, 'Tables', 'DarkPrincess.vpx');
  const scripts = new Map([[vpx.toLowerCase(), scriptFacts(SCRIPT)]]);
  const sources = [{ path: staging, label: 'DarkPrincess - Pack 2D.zip', mode: 'copy' as const, unpacked: true }];
  for (const cabinet of [CABINET_2, undefined]) {
    const table = planImport(sources, { tablesDir: path.join(root, 'tables'), scripts, ...(cabinet && { cabinet }) }).tables[0]!;
    const b2s = table.steps.filter((s) => s.kind === 'backglass');
    assert.deepEqual(
      b2s.map((s) => s.from),
      [path.join(staging, 'Tables', 'DarkPrincess.directb2s')],
    );
  }
  fs.rmSync(root, { recursive: true });
});

test('installation cassée (archive copiée dans pupvideos) : le pack remonte, le reste est repris avant la corbeille', () => {
  const tablesDir = tmp();
  const folder = path.join(tablesDir, 'Dark Princess (Original 2020)');
  write(path.join(folder, 'DarkPrincess.vpx'), 'vpx de la table');
  write(path.join(folder, 'music', 'deja-la.mp3'), 'ne bouge pas');
  darkPrincessArchive(path.join(folder, 'pupvideos', PACK));
  const ctx = { tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET_FULLDMD };
  const finding = diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'pupNested');
  assert.ok(finding?.fix, 'pupNested attendu');
  const trashDir = `${tablesDir}-corbeille`;
  applyOps(finding.fix.ops, { trashDir });
  const pack = path.join(folder, 'pupvideos', PACK);
  assert.ok(fs.existsSync(path.join(pack, 'scenes', 'attract.mp4')));
  assert.ok(fs.existsSync(path.join(pack, 'screens.pup')));
  // Repris à côté de la table : le backglass principal, la musique (fusionnée), le dossier UltraDMD.
  assert.equal(fs.readFileSync(path.join(folder, 'DarkPrincess.directb2s'), 'utf8'), 'backglass principal');
  assert.ok(fs.existsSync(path.join(folder, 'music', 'theme.mp3')));
  assert.equal(fs.readFileSync(path.join(folder, 'music', 'deja-la.mp3'), 'utf8'), 'ne bouge pas');
  assert.ok(fs.existsSync(path.join(folder, 'DarkPrincess.UltraDMD', 'logo.png')));
  // La variante livrée à côté rejoint les options du pack ; plus de table ni de pupvideos dedans.
  assert.ok(fs.existsSync(path.join(pack, 'Options', '2-ecrans', 'screens.pup')));
  assert.ok(!fs.existsSync(path.join(pack, 'Tables')));
  assert.equal(findPackRoot(pack), pack);
  assert.ok(!diagnose(scanTables(tablesDir)[0]!, ctx).some((f) => f.code === 'pupNested'));
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test("contenu de l'archive : une ligne par élément, la destination déjà remplie", () => {
  const root = tmp();
  const staging = path.join(root, 'staging', 'DP');
  darkPrincessArchive(staging);
  write(path.join(staging, 'Images', 'logo.png'), png(512, 512, 6));
  write(path.join(staging, 'Images', 'image1.png'), png(1280, 320));
  write(path.join(staging, 'Images', 'image2.png'), png(1920, 1080));
  const scripts = new Map([[path.join(staging, 'Tables', 'DarkPrincess.vpx').toLowerCase(), scriptFacts(SCRIPT)]]);
  const sources = [{ path: staging, label: 'DarkPrincess - Pack 2D.zip', mode: 'copy' as const, unpacked: true }];
  const opts = { tablesDir: path.join(root, 'tables'), scripts, cabinet: CABINET_FULLDMD };
  const plan = planImport(sources, opts);
  const j = (...p: string[]) => p.join(' › ');
  const dests = destinations(plan);
  assert.equal(dests[j('Tables', 'DarkPrincess.vpx')], 'table');
  assert.equal(dests[j('Tables', 'pupvideos')], 'pup');
  assert.equal(dests[j('Options', '2-ecrans')], 'pup');
  assert.equal(dests[j('Tables', 'music')], 'music');
  assert.equal(dests[j('Tables', 'DarkPrincess.UltraDMD')], 'dmdFolder');
  assert.equal(dests[j('Backglass-decoratif', 'DarkPrincess.directb2s')], 'backglass');
  assert.equal(dests[j('Tables', 'DarkPrincess.directb2s')], 'ignore');
  const lines = archiveLines(plan);
  const line = (name: string) => lines.find((l) => l.name === name)!;
  assert.match(line(j('Tables', 'DarkPrincess.directb2s')).reason ?? '', /FullDMD/);
  assert.deepEqual(line(j('Tables', 'DarkPrincess.directb2s')).choices, ['backglass', 'ignore']);
  // Aperçu : l'image elle-même, la première image d'un dossier ; nombre de fichiers.
  assert.equal(line(j('Images', 'logo.png')).preview?.file, path.join(staging, 'Images', 'logo.png'));
  assert.equal(line(j('Tables', 'pupvideos')).preview?.kind, 'image');
  assert.equal(line(j('Tables', 'pupvideos')).files, 9);

  // Images en vrac : d'après le nom, puis la forme (carrée ou transparente, 4:1, 16:9).
  const proposed = proposedAssignments(lines);
  assert.equal(proposed.get(pathKey(path.join(staging, 'Images', 'logo.png'))), 'wheel');
  assert.equal(proposed.get(pathKey(path.join(staging, 'Images', 'image1.png'))), 'dmd');
  assert.equal(proposed.get(pathKey(path.join(staging, 'Images', 'image2.png'))), 'backglass');
  const again = planImport(sources, { ...opts, assignments: proposed });
  // Le fil du plan fait la même chose d'un coup (withProposals) ; une table seule n'a pas d'écran.
  const auto = withProposals(plan, undefined, (assignments) => planImport(sources, { ...opts, assignments }));
  assert.deepEqual(auto.assignments, proposed);
  assert.equal(auto.lines?.length, lines.length);
  // Le choix du joueur survit au calcul suivant : la proposition ne le remplace jamais.
  const image1 = pathKey(path.join(staging, 'Images', 'image1.png'));
  const mine = withProposals(plan, new Map([[image1, 'topper']]), (assignments) => planImport(sources, { ...opts, assignments }));
  assert.equal(mine.assignments?.get(image1), 'topper');
  assert.equal(mine.lines?.find((l) => pathKey(l.path) === image1)?.dest, 'topper');
  assert.equal(mine.assignments?.get(pathKey(path.join(staging, 'Images', 'logo.png'))), 'wheel');
  // Un dossier apporté tel quel (déjà extrait, déposé) compte comme une archive.
  assert.deepEqual(archivePackages(planImport(sources.map((s) => ({ ...s, unpacked: false })), opts)), [0]);
  assert.deepEqual(archivePackages(plan), [0]);
  const lone = path.join(root, 'seule');
  write(path.join(lone, 'Lone.vpx'), Buffer.from('vpx'));
  assert.deepEqual(archivePackages(planImport([{ path: lone, label: 'Lone.zip', mode: 'copy', unpacked: true }], { tablesDir: opts.tablesDir })), []);
  const medias = again.tables[0]!.steps.filter((s) => s.media).map((s) => s.media!.type).sort();
  assert.deepEqual(medias, ['Backglass', 'DMD', 'Wheel']);
  assert.deepEqual(destinations(again)[j('Images', 'image1.png')], 'dmd');

  // Changer une ligne : l'autre backglass, une image en topper, la musique ignorée.
  const chosen = new Map(proposed);
  chosen.set(pathKey(path.join(staging, 'Tables', 'DarkPrincess.directb2s')), 'backglass');
  chosen.set(pathKey(path.join(staging, 'Images', 'image2.png')), 'topper');
  chosen.set(pathKey(path.join(staging, 'Tables', 'music')), 'ignore');
  const changed = planImport(sources, { ...opts, assignments: chosen });
  const table = changed.tables[0]!;
  assert.deepEqual(table.steps.filter((s) => s.kind === 'backglass').map((s) => s.from), [path.join(staging, 'Tables', 'DarkPrincess.directb2s')]);
  assert.ok(table.steps.some((s) => s.media?.type === 'Topper' && s.from.endsWith('image2.png')));
  assert.ok(!table.steps.some((s) => s.kind === 'music'));
  const after = destinations(changed);
  assert.equal(after[j('Backglass-decoratif', 'DarkPrincess.directb2s')], 'ignore');
  assert.equal(after[j('Tables', 'music')], 'ignore');
  assert.ok(archiveLines(changed).find((l) => l.name === j('Tables', 'music'))!.assigned);
  fs.rmSync(root, { recursive: true });
});

test('forme des images en vrac', () => {
  const root = tmp();
  const at = (name: string, bytes: Buffer) => write(path.join(root, name), bytes);
  assert.deepEqual(guessImage(at('a.png', png(400, 400))), { dest: 'wheel', by: 'shape' });
  assert.deepEqual(guessImage(at('b.png', png(600, 400, 6))), { dest: 'wheel', by: 'shape' });
  assert.deepEqual(guessImage(at('c.png', png(1024, 256))), { dest: 'dmd', by: 'shape' });
  assert.deepEqual(guessImage(at('d.png', png(1024, 768))), { dest: 'backglass', by: 'shape' });
  // Fronton exporté avec un canal alpha qu'il n'utilise pas : sa forme l'emporte.
  assert.deepEqual(guessImage(at('d2.png', png(1024, 768, 6))), { dest: 'backglass', by: 'shape' });
  assert.deepEqual(guessImage(at('d3.png', png(1920, 1080, 6))), { dest: 'backglass', by: 'shape' });
  assert.deepEqual(guessImage(at('e.png', png(1080, 1920))), undefined);
  assert.deepEqual(guessImage(at('Topper.png', png(1080, 1920))), { dest: 'topper', by: 'name' });
  assert.deepEqual(guessImage(at('fond FullDMD.png', png(1920, 1080))), { dest: 'fulldmd', by: 'name' });
  fs.rmSync(root, { recursive: true });
});

test('table identique à celle installée : proposée « Ignorer », ses parties complètent la table', () => {
  const root = tmp();
  const tablesDir = path.join(root, 'tables');
  const first = path.join(root, 'staging', 'A');
  darkPrincessArchive(first);
  const scriptsOf = (dir: string) => new Map([[path.join(dir, 'Tables', 'DarkPrincess.vpx').toLowerCase(), scriptFacts(SCRIPT)]]);
  const installed = planImport([{ path: first, label: 'DarkPrincess - Pack 2D.zip', mode: 'move', unpacked: true }], { tablesDir, scripts: scriptsOf(first), cabinet: CABINET_FULLDMD }).tables[0]!;
  applyImport(installed, { trashDir: path.join(root, 'trash'), cleanupRoots: [path.join(root, 'staging')] });
  fs.rmSync(path.join(installed.folder, 'pupvideos'), { recursive: true });

  // La même archive, reçue une deuxième fois, sous un autre nom de fichier.
  const second = path.join(root, 'staging', 'B');
  darkPrincessArchive(second);
  fs.renameSync(path.join(second, 'Tables', 'DarkPrincess.vpx'), path.join(second, 'Tables', 'Dark Princess (Original 2020).vpx'));
  const scripts = new Map([[path.join(second, 'Tables', 'Dark Princess (Original 2020).vpx').toLowerCase(), scriptFacts(SCRIPT)]]);
  // Connue sous le nom de son jeu (VPS) : c'est elle que la nouvelle archive complète.
  const existing = [{ folder: installed.folder, title: 'Dark Princess', roms: [], pupNames: [PACK] }];
  const opts = { tablesDir, scripts, existing, cabinet: CABINET_FULLDMD };
  const sources = [{ path: second, label: 'DarkPrincess v2.zip', mode: 'copy' as const, unpacked: true }];
  const plan = planImport(sources, opts);
  const vpx = archiveLines(plan).find((l) => l.name.endsWith('.vpx'))!;
  assert.equal(vpx.identical, true);
  const proposed = proposedAssignments(archiveLines(plan));
  assert.equal(proposed.get(pathKey(vpx.path)), 'ignore');
  const kept = planImport(sources, { ...opts, assignments: proposed }).tables;
  assert.equal(kept.length, 1);
  assert.equal(kept[0]!.folder, installed.folder);
  assert.equal(kept[0]!.version, undefined);
  assert.ok(!kept[0]!.steps.some((s) => s.kind === 'table'));
  assert.ok(kept[0]!.steps.some((s) => s.target === path.join('pupvideos', PACK)));
  const line = archiveLines(planImport(sources, { ...opts, assignments: proposed })).find((l) => l.name.endsWith('.vpx'))!;
  assert.deepEqual([line.dest, line.reason], ['ignore', 'identique à la table installée']);
  fs.rmSync(root, { recursive: true });
});
