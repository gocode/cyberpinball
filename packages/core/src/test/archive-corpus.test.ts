// Corpus des archives de créateurs : aucun ne range pareil. Chaque cas est une structure réelle
// (relevée sur une borne d'essai : archives-corpus-reel.ts) ou une disposition courante, avec la
// destination attendue de chaque ligne de l'écran « Contenu de l'archive ». Les éléments sont
// reconnus à leur contenu, à toute profondeur ; un dossier qui n'est pas lui-même un élément est
// ouvert, jamais pris d'un bloc ; une place unique (PuP-Pack, backglass) se départage, et le
// choix du joueur s'applique toujours, ou l'écran dit pourquoi.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { archiveLines, archivePackages, archiveReport, withProposals, type ArchiveDest, type ArchiveLine } from '../archivecontent';
import { scriptFacts } from '../doctor';
import { pathKey } from '../fileops';
import type { PupCabinet } from '../puppack';
import { applyImport, planImport, type PlanOptions } from '../tableimport';
import { BACK_TO_THE_FUTURE, DARK_PRINCESS_VR, HALLOWEEN_PACK, SPACE_CADET_PACK, type CorpusArchive } from './archives-corpus-reel';

const CABINET_FULLDMD: PupCabinet = { backglass: true, dmd: true, topper: false, fullDmd: true, dmdRatio: 16 / 9, backglassRatio: 16 / 9 };
const CABINET_2: PupCabinet = { backglass: true, dmd: false, topper: false, backglassRatio: 16 / 9 };
const PUP_SCRIPT = (pack: string) => `Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\nPuPlayer.B2SInit "", "${pack}"`;
const SCREENS = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n2,Backglass,Backglass,,0,ForceON,0,';

function write(file: string, content: string | Buffer = ''): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-corpus-'));
}

/** Les fichiers d'une archive du corpus, déballée dans `dir` ; le texte des .pup tel quel. */
function unpack(archive: CorpusArchive, dir: string): void {
  for (const file of archive.files) write(path.join(dir, ...file.split('/')), archive.texts[file] ?? `contenu de ${path.basename(file)}`);
}

/** Archive faite à la main : chemin → contenu (un .pup sans contenu reçoit un screens.pup simple). */
function build(dir: string, files: Record<string, string | undefined>): void {
  for (const [file, content] of Object.entries(files)) write(path.join(dir, ...file.split('/')), content ?? (/\.pup$/i.test(file) ? SCREENS : `contenu de ${path.basename(file)}`));
}

interface Case {
  root: string;
  staging: string;
  plan: (assignments?: Map<string, ArchiveDest>) => ReturnType<typeof planImport>;
}

function setup(label: string, fill: (dir: string) => void, opts: Partial<PlanOptions> & { pack?: string } = {}): Case {
  const root = tmp();
  const staging = path.join(root, 'staging', 'A');
  fill(staging);
  const scripts = new Map<string, ReturnType<typeof scriptFacts>>();
  if (opts.pack) {
    for (const vpx of fs.readdirSync(staging, { recursive: true }).map(String).filter((f) => /\.vpx$/i.test(f))) scripts.set(path.join(staging, vpx).toLowerCase(), scriptFacts(PUP_SCRIPT(opts.pack)));
  }
  const sources = [{ path: staging, label, mode: 'copy' as const, unpacked: true }];
  const { pack: _pack, ...rest } = opts;
  const plan = (assignments?: Map<string, ArchiveDest>) => planImport(sources, { tablesDir: path.join(root, 'tables'), scripts, ...rest, ...(assignments ? { assignments } : {}) });
  return { root, staging, plan };
}

const j = (...p: string[]) => p.join(' › ');

/** Destination de chaque ligne, par chemin dans l'archive. */
function destinations(lines: ArchiveLine[]): Record<string, ArchiveDest> {
  return Object.fromEntries(lines.map((l) => [l.name, l.dest]));
}

/**
 * Le choix du joueur s'applique toujours : pour chaque ligne et chaque destination offerte, la
 * ligne la prend, ou elle dit pourquoi elle ne le peut pas (jamais « sans place connue »).
 */
function everyChoiceApplies(c: Case): void {
  const lines = archiveLines(c.plan());
  for (const line of lines) {
    for (const dest of line.choices) {
      if (dest === line.dest) continue;
      const after = archiveLines(c.plan(new Map([[pathKey(line.path), dest]]))).find((l) => l.path === line.path)!;
      if (after.dest === dest) continue;
      assert.ok(after.reason && !/sans place connue/.test(after.reason), `${line.name} → ${dest} : devenu ${after.dest} sans raison (${after.reason ?? 'aucune'})`);
    }
  }
}

test('Pack VR de Dark Princess : le pack dans pupvideos, Options ouvert, la variante et le backglass décoratif', () => {
  const c = setup(DARK_PRINCESS_VR.label, (dir) => unpack(DARK_PRINCESS_VR, dir), { pack: 'darkprincess_e312', cabinet: CABINET_2 });
  const lines = archiveLines(c.plan());
  const dests = destinations(lines);
  assert.equal(dests[j('Tables', 'DarkPrincess.vpx')], 'table');
  assert.equal(dests[j('Tables', 'pupvideos')], 'pup');
  // Options n'est pas un pack : ouvert, il donne une variante d'écrans et un backglass.
  assert.equal(dests['Options'], undefined);
  assert.equal(dests[j('Options', '2-ecrans')], 'pup');
  const variant = lines.find((l) => l.name === j('Options', '2-ecrans'))!;
  assert.match(variant.reason ?? '', /variante/);
  // Le backglass rangé dedans compte sur sa propre ligne, pas sur celle de la variante.
  assert.equal(variant.files, 1);
  assert.equal(dests[j('Options', '2-ecrans', 'Backglass-decoratif', 'DarkPrincess.directb2s')], 'ignore');
  assert.equal(dests[j('Tables', 'DarkPrincess.directb2s')], 'backglass');
  assert.equal(dests[j('Tables', 'music')], 'music');
  assert.equal(dests[j('Tables', 'DarkPrincess.UltraDMD')], 'dmdFolder');
  // Aucun élément reconnu sans place.
  for (const l of lines) assert.ok(!/sans place connue/.test(l.reason ?? ''), `${l.name} : ${l.reason}`);

  const table = c.plan().tables[0]!;
  const pack = table.steps.find((s) => s.pack)!;
  assert.equal(pack.from, path.join(c.staging, 'Tables', 'pupvideos', 'darkprincess_e312'));
  assert.equal(pack.target, path.join('pupvideos', 'darkprincess_e312'));
  // La variante ne copie que ses fichiers : jamais le backglass rangé dedans.
  assert.ok(!table.steps.some((s) => s.target.includes('Backglass-decoratif')));
  assert.ok(table.steps.some((s) => s.target === path.join('pupvideos', 'darkprincess_e312', 'Options', '2-ecrans', 'screens.pup')));
  fs.rmSync(c.root, { recursive: true });
});

test('Pack VR : avec un FullDMD qui montre les scores, un seul des deux backglasses', () => {
  const c = setup(DARK_PRINCESS_VR.label, (dir) => unpack(DARK_PRINCESS_VR, dir), { pack: 'darkprincess_e312', cabinet: CABINET_FULLDMD });
  const dests = destinations(archiveLines(c.plan()));
  const decorative = dests[j('Options', '2-ecrans', 'Backglass-decoratif', 'DarkPrincess.directb2s')];
  const main = dests[j('Tables', 'DarkPrincess.directb2s')];
  assert.deepEqual([decorative, main].sort(), ['backglass', 'ignore']);
  fs.rmSync(c.root, { recursive: true });
});

test('Pack VR : forcer PuP-Pack, ou toute autre destination, s’applique toujours', () => {
  const c = setup(DARK_PRINCESS_VR.label, (dir) => unpack(DARK_PRINCESS_VR, dir), { pack: 'darkprincess_e312', cabinet: CABINET_2 });
  const pupvideos = pathKey(path.join(c.staging, 'Tables', 'pupvideos'));
  assert.equal(destinations(archiveLines(c.plan(new Map([[pupvideos, 'pup']]))))[j('Tables', 'pupvideos')], 'pup');
  everyChoiceApplies(c);
  fs.rmSync(c.root, { recursive: true });
});

test('Pack VR installé : le pack, la variante et le backglass à leur place', () => {
  const c = setup(DARK_PRINCESS_VR.label, (dir) => unpack(DARK_PRINCESS_VR, dir), { pack: 'darkprincess_e312', cabinet: CABINET_2 });
  const table = c.plan().tables[0]!;
  applyImport(table, { trashDir: path.join(c.root, 'trash'), cleanupRoots: [path.join(c.root, 'staging')] });
  const pack = path.join(table.folder, 'pupvideos', 'darkprincess_e312');
  assert.ok(fs.existsSync(path.join(pack, 'playlists.pup')));
  assert.ok(fs.existsSync(path.join(pack, 'Options', '2-ecrans', 'screens.pup')));
  assert.ok(!fs.existsSync(path.join(pack, 'Options', '2-ecrans', 'Backglass-decoratif')));
  assert.ok(fs.existsSync(path.join(table.folder, 'DarkPrincess.directb2s')));
  assert.ok(!fs.existsSync(path.join(table.folder, 'pupvideos', 'Options')));
  fs.rmSync(c.root, { recursive: true });
});

test('Back to the Future : un backglass sans sa table, reconnu, et qui dit pourquoi il reste', () => {
  const c = setup(BACK_TO_THE_FUTURE.label, (dir) => unpack(BACK_TO_THE_FUTURE, dir));
  const lines = archiveLines(c.plan());
  const b2s = lines.find((l) => l.name === 'BackToTheFuture.directb2s')!;
  assert.equal(b2s.recognised, 'backglass');
  // Aucune table dans l'archive ni installée : il reste, avec la raison du plan.
  assert.ok(b2s.reason && !/sans place connue/.test(b2s.reason), b2s.reason);
  assert.ok(lines.some((l) => l.name === 'READ_ME.txt'));
  fs.rmSync(c.root, { recursive: true });
});

test('PuP-Packs livrés seuls (pack à la racine de l’archive) : reconnus d’un bloc', () => {
  for (const archive of [SPACE_CADET_PACK, HALLOWEEN_PACK]) {
    const c = setup(archive.label, (dir) => unpack(archive, dir));
    assert.ok(c.plan().elements!.some((e) => e.kind === 'pup' && e.path === c.staging), archive.label);
    fs.rmSync(c.root, { recursive: true });
  }
});

test('arborescence d’une installation : Visual Pinball, VPinMAME, PinUPSystem, POPMedia', () => {
  const c = setup(
    'Galaxy Quest (Original 2024) complet.zip',
    (dir) =>
      build(dir, {
        'Visual Pinball/Tables/Galaxy Quest (Original 2024).vpx': 'vpx',
        'Visual Pinball/Tables/Galaxy Quest (Original 2024).directb2s': 'b2s',
        'VPinMAME/roms/gquest_l1.zip': 'rom',
        'VPinMAME/altcolor/gquest_l1/pin2dmd.pal': 'pal',
        'VPinMAME/altsound/gquest_l1/altsound.csv': 'csv',
        'VPinMAME/altsound/gquest_l1/jingle/a.ogg': 'ogg',
        'PinUPSystem/PUPVideos/gquest_l1/screens.pup': undefined,
        'PinUPSystem/PUPVideos/gquest_l1/playlists.pup': 'ScreenNum,Folder',
        'PinUPSystem/PUPVideos/gquest_l1/Backglass/intro.mp4': 'mp4',
        'POPMedia/Visual Pinball X/Wheel/Galaxy Quest (Original 2024).png': 'png',
      }),
    { pack: 'gquest_l1' },
  );
  const dests = destinations(archiveLines(c.plan()));
  assert.equal(dests[j('Visual Pinball', 'Tables', 'Galaxy Quest (Original 2024).vpx')], 'table');
  assert.equal(dests[j('Visual Pinball', 'Tables', 'Galaxy Quest (Original 2024).directb2s')], 'backglass');
  assert.equal(dests[j('VPinMAME', 'roms', 'gquest_l1.zip')], 'rom');
  assert.equal(dests[j('VPinMAME', 'altcolor', 'gquest_l1')], 'colors');
  assert.equal(dests[j('VPinMAME', 'altsound', 'gquest_l1')], 'altsound');
  // Une chaîne de dossiers uniques jusqu'au pack : une ligne, le pack.
  assert.equal(dests['PinUPSystem'], 'pup');
  assert.equal(dests[j('POPMedia', 'Visual Pinball X', 'Wheel', 'Galaxy Quest (Original 2024).png')], 'wheel');
  everyChoiceApplies(c);
  fs.rmSync(c.root, { recursive: true });
});

test('pack imbriqué (rom\\rom), options dans le pack, dossier FlexDMD', () => {
  const c = setup(
    'Moon Rangers.zip',
    (dir) =>
      build(dir, {
        'Moon Rangers.vpx': 'vpx',
        'mrangers/mrangers/screens.pup': undefined,
        'mrangers/mrangers/playlists.pup': 'ScreenNum,Folder',
        'mrangers/mrangers/Backglass/a.mp4': 'mp4',
        'mrangers/mrangers/PuP-Pack_Options/Option 1 - 2 ecrans/screens.pup': undefined,
        'MoonRangersDMD/font.fnt': 'fnt',
        'MoonRangersDMD/logo.png': 'png',
      }),
    { pack: 'mrangers' },
  );
  const dests = destinations(archiveLines(c.plan()));
  assert.equal(dests['mrangers'], 'pup');
  assert.equal(dests['MoonRangersDMD'], 'dmdFolder');
  assert.equal(Object.keys(dests).filter((n) => n.startsWith('mrangers')).length, 1);
  fs.rmSync(c.root, { recursive: true });
});

test('deux backglasses dans « Backglass » : un seul gardé, l’autre avec sa raison', () => {
  const c = setup('Star Corsair.zip', (dir) =>
    build(dir, {
      'Star Corsair.vpx': 'vpx',
      'Backglass/Star Corsair.directb2s': 'principal',
      'Backglass/Sans scores/Star Corsair.directb2s': 'décoratif',
    }),
  );
  const lines = archiveLines(c.plan());
  const b2s = lines.filter((l) => /\.directb2s$/.test(l.name));
  assert.deepEqual(b2s.map((l) => l.dest).sort(), ['backglass', 'ignore']);
  assert.ok(b2s.find((l) => l.dest === 'ignore')!.reason);
  everyChoiceApplies(c);
  fs.rmSync(c.root, { recursive: true });
});

test('deux PuP-Packs pour une table : le plus complet gagne, l’autre dit pourquoi, le choix du joueur l’emporte', () => {
  const c = setup(
    'Neon Harbor.zip',
    (dir) =>
      build(dir, {
        'Neon Harbor.vpx': 'vpx',
        'Alternatif/nharbor/screens.pup': undefined,
        'Alternatif/nharbor/playlists.pup': 'ScreenNum,Folder',
        'Alternatif/nharbor/Backglass/a.mp4': 'mp4',
        'PUPVideos/nharbor/screens.pup': undefined,
        'PUPVideos/nharbor/playlists.pup': 'ScreenNum,Folder',
        'PUPVideos/nharbor/triggers.pup': 'ID,Active',
        'PUPVideos/nharbor/Backglass/a.mp4': 'mp4',
        'PUPVideos/nharbor/Backglass/b.mp4': 'mp4',
        'PUPVideos/nharbor/Topper/c.mp4': 'mp4',
      }),
    { pack: 'nharbor' },
  );
  const lines = archiveLines(c.plan());
  const dests = destinations(lines);
  const full = Object.keys(dests).find((n) => n.startsWith('PUPVideos'))!;
  const alt = Object.keys(dests).find((n) => n.startsWith('Alternatif'))!;
  assert.equal(dests[full], 'pup');
  assert.equal(dests[alt], 'ignore');
  assert.match(lines.find((l) => l.name === alt)!.reason ?? '', /PuP-Pack/);
  // Le joueur choisit l'autre : il passe, le premier est mis de côté.
  const altPath = lines.find((l) => l.name === alt)!.path;
  const forced = destinations(archiveLines(c.plan(new Map([[pathKey(altPath), 'pup']]))));
  assert.deepEqual([forced[alt], forced[full]], ['pup', 'ignore']);
  everyChoiceApplies(c);
  fs.rmSync(c.root, { recursive: true });
});

/** Le Pack 2D de Dark Princess, tel que le créateur le livre (le Pack VR : archives-corpus-reel.ts). */
function darkPrincess2D(dir: string): void {
  build(dir, {
    'Tables/DarkPrincess.vpx': 'vpx 2D',
    'Tables/DarkPrincess.directb2s': 'b2s',
    'Backglass-decoratif/DarkPrincess.directb2s': 'b2s décoratif',
    'Options/2-ecrans/screens.pup': undefined,
    'Tables/music/theme.mp3': 'mp3',
    'Tables/pupvideos/darkprincess_e312/screens.pup': undefined,
    'Tables/pupvideos/darkprincess_e312/playlists.pup': 'playlists',
    'Tables/pupvideos/darkprincess_e312/triggers.pup': 'triggers',
    'Tables/pupvideos/darkprincess_e312/scenes/attract.mp4': 'mp4',
  });
}

// Le 10/12/2026, sur une borne d'essai, l'écran « Contenu de l'archive » a semblé perdu pour une table déjà installée :
// le fichier reçu était un .vpx seul de la même page. Toute archive à plusieurs éléments ouvre
// l'écran, que la table existe déjà ou non, par chaque entrée (téléchargement ou glisser-déposer :
// rien ; Parties du jeu, Téléchargements « ajouter à la table », réception : la table visée ;
// catalogue : son jeu VPS) ; son .vpx y est une ligne, jamais un remplacement direct.
test('Pack 2D et Pack VR reçus pour une table installée : l’écran du contenu, par chaque entrée', () => {
  for (const [label, fill] of [
    ['DarkPrincess - Pack 2D.zip', darkPrincess2D],
    [DARK_PRINCESS_VR.label, (dir: string) => unpack(DARK_PRINCESS_VR, dir)],
  ] as const) {
    const first = setup(label, fill, { pack: 'darkprincess_e312', cabinet: CABINET_2 });
    const installed = first.plan().tables[0]!;
    applyImport(installed, { trashDir: path.join(first.root, 'trash'), cleanupRoots: [path.join(first.root, 'staging')] });
    const existing = [{ folder: installed.folder, title: 'Dark Princess', roms: [], pupNames: ['darkprincess_e312'], vpsId: 'Ezm1deQ6' }];
    const entries: Record<string, Partial<PlanOptions>> = {
      'téléchargement, glisser-déposer': {},
      'Parties du jeu, Téléchargements, réception': { target: installed.folder },
      catalogue: { target: installed.folder, vpsGame: 'Ezm1deQ6' },
      'catalogue sans table visée': { vpsGame: 'Ezm1deQ6' },
    };
    for (const [entry, opts] of Object.entries(entries)) {
      const again = setup(label, fill, { pack: 'darkprincess_e312', cabinet: CABINET_2, existing, ...opts });
      const plan = again.plan();
      assert.equal(archivePackages(plan).length, 1, `${label}, ${entry} : pas d'écran du contenu`);
      const auto = withProposals(plan, undefined, (assignments) => again.plan(assignments));
      const vpx = auto.lines?.find((l) => /\.vpx$/i.test(l.name));
      assert.ok(vpx, `${label}, ${entry} : le .vpx n'est pas une ligne de l'écran`);
      assert.ok(vpx.choices.includes('table') && vpx.choices.includes('ignore'), `${label}, ${entry} : ${vpx.choices.join(', ')}`);
      assert.ok((auto.lines?.length ?? 0) >= 3, `${label}, ${entry} : ${auto.lines?.length} ligne(s)`);
      fs.rmSync(again.root, { recursive: true });
    }
    fs.rmSync(first.root, { recursive: true });
  }
  // Un .vpx seul (le cas du 10/12/2026) : rien à trier, pas d'écran.
  const lone = setup('DarkPrincess - VR-v2.1.vpx', (dir) => build(dir, { 'DarkPrincess - VR-v2.1.vpx': 'vpx' }));
  assert.deepEqual(archivePackages(planImport([{ path: path.join(lone.staging, 'DarkPrincess - VR-v2.1.vpx'), mode: 'copy' }], { tablesDir: path.join(lone.root, 'tables') })), []);
  fs.rmSync(lone.root, { recursive: true });
});

test('relevé pour le journal : choix contraires et éléments sans place', () => {
  const c = setup('Neon Harbor.zip', (dir) =>
    build(dir, {
      'Neon Harbor.vpx': 'vpx',
      'Neon Harbor.directb2s': 'b2s',
    }),
  );
  const b2s = pathKey(path.join(c.staging, 'Neon Harbor.directb2s'));
  const lines = archiveLines(c.plan(new Map([[b2s, 'ignore']])));
  const report = archiveReport('Neon Harbor.zip', lines, new Map([[b2s, 'backglass']]));
  assert.ok(report.some((l) => l.includes('Neon Harbor.directb2s') && l.includes('backglass') && l.includes('ignore')), report.join('\n'));
  // Rien de signalé quand le joueur confirme la proposition.
  assert.deepEqual(archiveReport('Neon Harbor.zip', lines, new Map([[b2s, 'ignore']])), []);
  fs.rmSync(c.root, { recursive: true });
});
