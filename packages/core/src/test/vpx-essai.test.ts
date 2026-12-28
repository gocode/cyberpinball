// Mode d'essai de VPX (app/src/vpx-essai.ts, vpx-essai-menu.ts) : basculer sur la même installation entre le VPX de
// Cyber Pinball et une préversion décrite dans le manifeste (« trial »), réglages de VPX à part, jonction « current »
// intacte, ouvert à tous en option, mémoires des ROM et réglages de table à part, scores comptés comme avec l'autre VPX.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { SYSTEM_GROUPS, systemPathOf } from '../systemmenu';
import { componentPaths } from '../locations';
import { findTableIni, setTableIniProfile } from '../vpx-settings';

interface Entry {
  id: string;
  version: string;
  trial?: boolean;
  installDir: string;
  sha256: string;
  size: number;
}
const essai = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-essai.js')) as {
  trialVpxEntries(manifest?: Entry[]): Entry[];
  readTrialChoice(dataDir: string): string | undefined;
  writeTrialChoice(dataDir: string, version: string | undefined): void;
  trialIniDir(baseIni: string, version: string): string;
  seedTrialIni(baseIni: string, version: string, dataDir?: string): string;
  trialProfileName(version: string): string;
  importOwnSettings(baseIni: string, version: string, tablesDir: string | undefined): number;
  trialVpxInUse(root: string, dataDir: string, opts?: { manifest?: Entry[] }): { version: string; dir: string; trial: boolean } | undefined;
  ownVpx(loc: { root: string; dataDir: string }): { version: string; dir: string; trial: boolean } | undefined;
  vpxInUse(loc: { root: string; dataDir: string }): { version: string; trial: boolean } | undefined;
};
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as {
  findComponent(id: string): Entry;
  loadManifest(): Entry[];
};

const tmp = (prefix: string) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

test('le manifeste : la version d’essai existe, findComponent garde le VPX de Cyber Pinball', () => {
  const trials = essai.trialVpxEntries();
  assert.ok(trials.length >= 1);
  for (const e of trials) assert.equal(e.id, 'vpx');
  assert.equal(installer.findComponent('vpx').trial, undefined, 'installation, mise à jour et pare-feu ne voient jamais la version d’essai');
  assert.equal(installer.loadManifest().find((c) => c.id === 'vpx')!.trial, undefined, 'le VPX de Cyber Pinball reste en tête du manifeste');
});

test('ouvert à tous mais jamais par défaut : sans choix du joueur, le VPX de Cyber Pinball', () => {
  assert.equal(essai.trialVpxInUse(tmp('cp-essai-racine-'), tmp('cp-essai-data-')), undefined);
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-essai.ts'), 'utf8');
  assert.doesNotMatch(src, /loadPrivateChannel|devKey/, 'ni canal d’essai ni clé développeur');
});

test('le choix : écrit, relu, retiré', () => {
  const data = tmp('cp-essai-');
  assert.equal(essai.readTrialChoice(data), undefined);
  essai.writeTrialChoice(data, '10.9.0-7267');
  assert.equal(essai.readTrialChoice(data), '10.9.0-7267');
  essai.writeTrialChoice(data, undefined);
  assert.equal(essai.readTrialChoice(data), undefined);
  fs.writeFileSync(path.join(data, 'vpx-essai.json'), '{ cassé');
  assert.equal(essai.readTrialChoice(data), undefined, 'un fichier abîmé ramène au mode habituel');
});

test('réglages de VPX à part : copiés au premier passage, jamais écrasés ensuite', () => {
  const config = tmp('cp-essai-config-');
  const base = path.join(config, 'VPinballX.ini');
  fs.writeFileSync(base, '[Player]\r\nBGSet = 1\r\n');
  fs.writeFileSync(path.join(config, 'Salon.ini'), '[Player]\r\nBGSet = 2\r\n');
  fs.writeFileSync(path.join(config, 'notes.txt'), 'pas un ini');
  const dir = essai.seedTrialIni(base, '10.9.0-7267');
  assert.equal(dir, path.join(config, 'vpx-10.9'));
  assert.deepEqual(fs.readdirSync(dir).filter((n) => /\.ini$/.test(n)).sort(), ['Salon.ini', 'VPinballX.ini']);
  fs.writeFileSync(path.join(dir, 'VPinballX.ini'), '[Player]\r\nBGSet = 0\r\n');
  fs.writeFileSync(base, '[Player]\r\nBGSet = 1\r\nAutre = 1\r\n');
  essai.seedTrialIni(base, '10.9.0-7267');
  const kept = fs.readFileSync(path.join(dir, 'VPinballX.ini'), 'utf8');
  assert.match(kept, /^\[Player\]\r\nBGSet = 0\r\n/, 'la version d’essai garde ses réglages');
  assert.doesNotMatch(kept, /Autre/);
  assert.equal(fs.readFileSync(base, 'utf8'), '[Player]\r\nBGSet = 1\r\nAutre = 1\r\n', 'et ne touche jamais à ceux de l’autre version');
});

test('un .ini d’essai ne reçoit aucune clé propre à la version de VPX de l’autre : écrans et plugins (issue 29)', () => {
  const config = tmp('cp-essai-transfert-');
  const data = tmp('cp-essai-transfert-data-');
  const base = path.join(config, 'VPinballX.ini');
  const from108 = [
    '[Player]', 'PlayfieldDisplay = SAMSUNG', 'BGSet = 1', 'Volume = 80',
    '[Backglass]', 'BackglassDisplay = U32J59x',
    '[ScoreView]', 'ScoreViewDisplay = U32J59x',
    '[Topper]', 'TopperDisplay = U32J59x',
    '[Plugin.VPMU]', 'Enable = 1', 'PinMAMEPath = E:\\pinmame\\',
    '[Plugin.B2S]', 'Enable = 1', '',
  ].join('\r\n');
  fs.writeFileSync(base, from108);
  // La mémoire de la synchronisation connaît ce que la 10.8.1 y avait écrit : retirer la clé ne doit pas passer pour une édition du joueur.
  const dir = path.join(config, 'vpx-10.9');
  fs.writeFileSync(path.join(data, 'vpx-owned.json'), JSON.stringify({ version: 2, files: [{ iniPath: path.join(dir, 'VPinballX.ini'), values: { 'Player.PlayfieldDisplay': 'SAMSUNG' } }] }));
  essai.seedTrialIni(base, '10.9.0-7267', data);
  const text = fs.readFileSync(path.join(dir, 'VPinballX.ini'), 'utf8');
  assert.doesNotMatch(text, /Display\s*=/, 'aucun écran « Nom » de la 10.8.1 : la synchronisation écrira « Nom [x, y] » de la 10.9');
  assert.doesNotMatch(text, /^Enable\s*=/m, 'aucun Enable de plugin de l’autre version');
  assert.match(text, /BGSet = 1/);
  assert.match(text, /Volume = 80/, 'les réglages du joueur passent');
  assert.match(text, /PinMAMEPath/, 'seule l’activation est propre à la version, pas les réglages du plugin');
  assert.match(fs.readFileSync(base, 'utf8'), /PlayfieldDisplay = SAMSUNG/, 'le .ini de l’autre version reste intact');
  assert.doesNotMatch(fs.readFileSync(path.join(data, 'vpx-owned.json'), 'utf8'), /PlayfieldDisplay/, 'la mémoire de ce .ini est oubliée');
});

test('un dossier d’.ini d’essai déjà abîmé est réparé une seule fois', () => {
  const config = tmp('cp-essai-repare-');
  const base = path.join(config, 'VPinballX.ini');
  fs.writeFileSync(base, '[Player]\r\nBGSet = 1\r\n');
  const dir = path.join(config, 'vpx-10.9');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'VPinballX.ini'), '[Player]\r\nPlayfieldDisplay = SAMSUNG\r\n[Plugin.VPMU]\r\nEnable = 1\r\n');
  essai.seedTrialIni(base, '10.9.0-7267');
  const repaired = fs.readFileSync(path.join(dir, 'VPinballX.ini'), 'utf8');
  assert.doesNotMatch(repaired, /PlayfieldDisplay|Enable/);
  // Ce que la synchronisation et VPX y écrivent ensuite reste.
  fs.writeFileSync(path.join(dir, 'VPinballX.ini'), '[Player]\r\nPlayfieldDisplay = SAMSUNG [1920, 0]\r\n');
  essai.seedTrialIni(base, '10.9.0-7267');
  assert.match(fs.readFileSync(path.join(dir, 'VPinballX.ini'), 'utf8'), /PlayfieldDisplay = SAMSUNG \[1920, 0\]/);
});

test('les écrans du VPinballX.ini suivent le VPX de la partie, jamais celui du démarrage (issue 29)', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  // Une table peut prendre le VPX d’essai (applyTableVpx) sur une borne démarrée avec celui de Cyber Pinball : un profil
  // figé au démarrage écrirait « Nom » (10.8.1) dans le .ini de la 10.9.
  assert.doesNotMatch(frontend, /^const \{ profile \} = vpxProfile\(loc\)/m);
  assert.doesNotMatch(frontend, /syncConfiguration\([^)]*, profile,/);
  assert.doesNotMatch(frontend, /\bprofile\.displayIdFormat/);
});

test('version d’essai utilisée seulement si choisie, décrite et installée', () => {
  const root = tmp('cp-essai-racine-');
  const data = tmp('cp-essai-data-');
  const entry: Entry = { id: 'vpx', version: '10.9.0-1', trial: true, installDir: 'emulators/vpx', sha256: '', size: 0 };
  const manifest = [{ ...entry, version: '10.8.1-1', trial: undefined }, entry];
  const use = () => essai.trialVpxInUse(root, data, { manifest });
  assert.equal(use(), undefined, 'aucun choix');
  essai.writeTrialChoice(data, '10.9.0-1');
  assert.equal(use(), undefined, 'pas encore installée');
  const dir = componentPaths(root, 'emulators/vpx', '10.9.0-1').version;
  fs.mkdirSync(dir, { recursive: true });
  assert.deepEqual(use(), { version: '10.9.0-1', entry, dir, trial: true });
  essai.writeTrialChoice(data, '10.9.0-2');
  assert.equal(use(), undefined, 'version que le manifeste ne décrit plus');
});

test('ownVpx : le VPX de Cyber Pinball reste lisible quand une version d’essai fait les parties (serveur du DMD)', () => {
  const root = tmp('cp-essai-racine-');
  const data = tmp('cp-essai-data-');
  const base = installer.loadManifest().find((c) => c.id === 'vpx' && !c.trial)!;
  const trial = essai.trialVpxEntries()[0]!;
  const current = componentPaths(root, base.installDir, base.version).current;
  fs.mkdirSync(current, { recursive: true });
  fs.writeFileSync(path.join(current, '.cyberpinball-component.json'), JSON.stringify({ version: base.version }));
  fs.mkdirSync(componentPaths(root, trial.installDir, trial.version).version, { recursive: true });
  essai.writeTrialChoice(data, trial.version);
  assert.equal(essai.vpxInUse({ root, dataDir: data })?.version, trial.version, 'les parties : la version d’essai');
  const own = essai.ownVpx({ root, dataDir: data });
  assert.equal(own?.version, base.version);
  assert.equal(own?.dir, current);
  assert.equal(own?.trial, false);
});

test('la version d’essai se télécharge directement, empreinte vérifiée, sans passer par un compte', () => {
  for (const e of essai.trialVpxEntries()) {
    assert.match((e as Entry & { url: string }).url, /^https:\/\/github\.com\/vpinball\/vpinball\/releases\/download\//, 'une release publique, jamais un artefact de la CI');
    assert.notEqual((e as Entry & { distribution: string }).distribution, 'manual');
    assert.match(e.sha256, /^[0-9a-f]{64}$/);
    assert.ok(e.size > 0);
  }
});

test('menu système : « VPX d’essai (bêta) » dans Borne, proposé à tous avec son avertissement', () => {
  assert.ok(Object.values(SYSTEM_GROUPS).some((g) => (g.entries as readonly string[]).includes('vpx-trial')));
  assert.ok(systemPathOf('vpx-trial'));
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /^library\.provideSystemItem\('vpx-trial'/m);
  const menu = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-essai-menu.ts'), 'utf8');
  assert.match(menu, /préversion de VPX/);
  assert.match(menu, /comptent comme les autres/);
  // La reprise des réglages se propose au choix de la bêta, jamais comme une entrée à part.
  assert.match(menu, /function choose\(entry: Component\)[\s\S]*importOwnSettings\(/);
  assert.doesNotMatch(menu, /entries\.filter\(installed\)/);
});

test('scores faits avec le VPX d’essai : publiés comme les autres (décision du 22/12/2026)', () => {
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const from = frontend.indexOf('async function rankedGame');
  // Le VPX joué ne décide jamais si une partie compte : seul partie-comptee.ts le dit (partie-comptee.test.ts).
  assert.doesNotMatch(frontend.slice(from, frontend.indexOf('\n}', from)), /trial/i);
  assert.doesNotMatch(frontend, /trialVpxGame|trialPlayed/);
  // Seul à la table ou à plusieurs, la version classée vient toujours de là.
  assert.match(frontend.slice(frontend.indexOf('async function publishScores'), from), /const game = await rankedGame\(table\);\s*if \(!game\) return;/);
  assert.match(frontend, /localPlayersMenu\.gameOver\([^;]*rankedGame\(table\)/);
});

test('la jonction « current » n’est jamais repointée vers la version d’essai', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-essai-menu.ts'), 'utf8');
  for (const m of src.matchAll(/installComponent\(([^;]*)\);/g)) assert.match(m[1]!, /activate: false/);
});

const memoire = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-essai-memoire.js')) as {
  trialMemoryStore(dataDir: string, version: string): string;
  lendTrialMemory(store: string, pinmameDirs: string[]): void;
  returnTrialMemory(store: string): number;
  recoverTrialMemory(dataDir: string, log: (line: string) => void): void;
};
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined);

test('mémoire des ROM : chaque version garde la sienne, partie après partie', () => {
  const data = tmp('cp-essai-mem-');
  const pinmame = path.join(tmp('cp-essai-table-'), 'pinmame');
  const nv = path.join(pinmame, 'nvram', 'rom_a.nv');
  const neuf = path.join(pinmame, 'cfg', 'rom_a.cfg');
  write(nv, 'officiel 1');
  const store = memoire.trialMemoryStore(data, '10.9.0-7267');
  memoire.lendTrialMemory(store, [pinmame, pinmame]);
  assert.equal(read(nv), 'officiel 1', 'premier essai : on part de la mémoire en place');
  write(nv, 'essai 1');
  write(neuf, 'essai cfg');
  assert.equal(memoire.returnTrialMemory(store), 2);
  assert.equal(read(nv), 'officiel 1');
  assert.equal(read(neuf), undefined, 'un fichier créé par l’essai ne reste pas');
  write(nv, 'officiel 2');
  memoire.lendTrialMemory(store, [pinmame]);
  assert.equal(read(nv), 'essai 1');
  assert.equal(read(neuf), 'essai cfg');
  memoire.returnTrialMemory(store);
  assert.equal(read(nv), 'officiel 2');
  assert.equal(memoire.returnTrialMemory(store), 0, 'sans prêt en cours, rien');
});

test('mémoire des ROM : après une coupure en partie, la reprise rend l’habituelle sans rien perdre', () => {
  const data = tmp('cp-essai-mem-');
  const pinmame = path.join(tmp('cp-essai-table-'), 'pinmame');
  const nv = path.join(pinmame, 'nvram', 'rom_a.nv');
  write(nv, 'officiel');
  const store = memoire.trialMemoryStore(data, '10.9.0-7267');
  memoire.lendTrialMemory(store, [pinmame]);
  write(nv, 'essai coupé');
  const lines: string[] = [];
  memoire.recoverTrialMemory(data, (l) => lines.push(l));
  assert.equal(read(nv), 'officiel');
  assert.equal(lines.length, 1);
  memoire.lendTrialMemory(store, [pinmame]);
  assert.equal(read(nv), 'essai coupé');
  memoire.returnTrialMemory(store);
});

test('réglages de table : l’essai a son fichier, le fichier habituel ne bouge pas', () => {
  const folder = tmp('cp-essai-table-');
  const table = path.join(folder, 'Table 1.2.vpx');
  const own = path.join(folder, 'Table 1.2.ini');
  write(own, '[Player]\r\nBGSet = 1\r\n');
  try {
    setTableIniProfile(essai.trialProfileName('10.9.0-7267'));
    const found = findTableIni(table);
    assert.equal(found.path, path.join(folder, 'Table 1.2.vpx109.ini'));
    assert.equal(read(found.path), read(own), 'créé d’après l’habituel : VPX n’écrit alors plus dans celui-ci');
    write(found.path, 'essai');
    assert.equal(findTableIni(table).path, found.path);
    assert.equal(read(found.path), 'essai', 'jamais écrasé ensuite');
    assert.equal(findTableIni(path.join(folder, 'Autre.vpx')).path, path.join(folder, 'Autre.vpx109.ini'));
  } finally {
    setTableIniProfile('');
  }
  assert.equal(findTableIni(table).path, own);
});

test('reprendre les réglages : VPinballX.ini et .ini de table recopiés, l’ancien état gardé', () => {
  const config = tmp('cp-essai-config-');
  const base = path.join(config, 'VPinballX.ini');
  write(base, '[Player]\r\nBGSet = 1\r\n');
  const dir = essai.seedTrialIni(base, '10.9.0-7267');
  const trial = path.join(dir, 'VPinballX.ini');
  assert.match(read(trial)!, /ProfileName = .vpx109/);
  assert.doesNotMatch(read(base)!, /ProfileName/, 'le VPX de Cyber Pinball n’a pas de profil');
  write(trial, '[Player]\r\nBGSet = 2\r\n');
  const tables = tmp('cp-essai-tables-');
  const own = path.join(tables, 'T', 'T.ini');
  const beta = path.join(tables, 'T', 'T.vpx109.ini');
  write(own, 'habituel');
  write(beta, 'essai');
  assert.equal(essai.importOwnSettings(base, '10.9.0-7267', tables), 1);
  assert.match(read(trial)!, /BGSet = 1/);
  assert.match(read(trial)!, /ProfileName = .vpx109/);
  assert.equal(read(beta), undefined);
  assert.equal(read(`${beta}.avant-import`), 'essai');
  assert.equal(read(own), 'habituel');
});
