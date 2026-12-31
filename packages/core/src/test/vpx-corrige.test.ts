// garde-depot : relit scripts/vpx-corrige.mjs (nœud MSBuild) ; rapide (2 s), passe à chaque vérification de branche.
// VPX corrigé (20/11/2026) : la 5436 présentait le backglass à chaque image du playfield, et un écran annexe à 50 ou
// 60 Hz calait toute la partie sur sa fréquence (rapports AE5_oja0iY et LLvRT2ian0). Cyber Pinball livre l'exécutable
// de la 5436 reconstruit avec le correctif de VPX (packages/vpx-corrige) et le pose avant chaque partie.
// Invariants : posé seulement sur la 5436, jamais sur un autre VPX ; pas recopié s'il est déjà là ; l'officiel gardé à
// côté et remis dès qu'une version ne livre plus le corrigé (retour arrière sans téléchargement) ; la vérification des
// fichiers de VPX ne le prend pas pour une modification, mais voit toujours un autre exécutable ; la fabrication le
// livre avec son correctif et son LISEZMOI (GPL) ; le correctif reste celui qui bride les fenêtres annexes.
// Série 3 (21/11/2026, The Matrix) : le plugin PuP corrigé est posé de même, et son correctif décode sans le verrou.
// Série 6 (23/11/2026, bornes à DudesCab) : la bibliothèque DOF (dof64.dll, libdof corrigée) est posée de même.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { sdlScancode, techBlocks, VPX_POV_DEFAULT_KEY, type TechFacts } from '../index';
import { REPO_ROOT } from './i18n-scan';

const corrige = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-corrige.js')) as {
  VPX_CORRIGE_VERSION: string;
  installVpxCorrige(vpxDir: string, version: string | undefined, appDir: string): string;
  vpxCorrigeSizes(appDir: string, version: string | undefined): Record<string, number>;
};
const installer = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'index.js')) as {
  checkComponentFiles(dir: string, c: { files?: Record<string, number>; executable?: string; executablePattern: string }, accepted?: Record<string, number>): { changed: { file: string }[] } | undefined;
};

const PUP = path.join('plugins', 'pup', 'plugin-pup64.dll');

/**
 * Un dossier d'application avec son VPX corrigé (natif\vpx-corrige : exécutable, et plugin PuP sauf `exeOnly`, comme
 * une version de la série 1), et un dossier de VPX aux fichiers officiels.
 */
function setup(exeOnly = false): { root: string; app: string; vpx: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-corrige-'));
  const app = path.join(root, 'app');
  fs.mkdirSync(path.join(app, 'natif', 'vpx-corrige', 'plugins', 'pup'), { recursive: true });
  fs.writeFileSync(path.join(app, 'natif', 'vpx-corrige', 'VPinballX_BGFX64.exe'), Buffer.alloc(50, 2));
  if (!exeOnly) fs.writeFileSync(path.join(app, 'natif', 'vpx-corrige', PUP), Buffer.alloc(30, 4));
  const vpx = path.join(root, 'vpx');
  fs.mkdirSync(path.join(vpx, 'plugins', 'pup'), { recursive: true });
  fs.writeFileSync(path.join(vpx, 'VPinballX_BGFX64.exe'), Buffer.alloc(40, 1));
  fs.writeFileSync(path.join(vpx, PUP), Buffer.alloc(20, 5));
  return { root, app, vpx };
}

test('posé sur la 5436 une fois, jamais sur un autre VPX', () => {
  const { root, app, vpx } = setup();
  try {
    assert.equal(corrige.installVpxCorrige(vpx, '10.9.0-7267', app), 'other-version');
    assert.equal(corrige.installVpxCorrige(vpx, undefined, app), 'other-version');
    assert.equal(fs.statSync(path.join(vpx, 'VPinballX_BGFX64.exe')).size, 40, 'un autre VPX garde son exécutable');
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'installed');
    assert.deepEqual(fs.readFileSync(path.join(vpx, 'VPinballX_BGFX64.exe')), Buffer.alloc(50, 2));
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'up-to-date');
    assert.deepEqual(fs.readdirSync(vpx).sort(), ['VPinballX_BGFX64.exe', 'VPinballX_BGFX64.exe.officiel', 'plugins'], 'l’officiel gardé à côté, aucun fichier de passage laissé');
    assert.deepEqual(fs.readFileSync(path.join(vpx, 'VPinballX_BGFX64.exe.officiel')), Buffer.alloc(40, 1));
    // Le plugin PuP corrigé (série 3) : posé de même, l'officiel gardé à côté.
    assert.deepEqual(fs.readFileSync(path.join(vpx, PUP)), Buffer.alloc(30, 4));
    assert.deepEqual(fs.readdirSync(path.join(vpx, 'plugins', 'pup')).sort(), ['plugin-pup64.dll', 'plugin-pup64.dll.officiel']);
    // Retour arrière : une version de Cyber Pinball sans corrigé remet les officiels, sans téléchargement.
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, path.join(root, 'sans')), 'restored');
    assert.deepEqual(fs.readFileSync(path.join(vpx, 'VPinballX_BGFX64.exe')), Buffer.alloc(40, 1));
    assert.deepEqual(fs.readFileSync(path.join(vpx, PUP)), Buffer.alloc(20, 5));
    assert.deepEqual(fs.readdirSync(vpx).sort(), ['VPinballX_BGFX64.exe', 'plugins']);
    assert.deepEqual(fs.readdirSync(path.join(vpx, 'plugins', 'pup')), ['plugin-pup64.dll']);
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, path.join(root, 'sans')), 'missing', 'ensuite, plus rien à faire');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('une version qui ne livre plus le plugin PuP corrigé remet l’officiel, et garde l’exécutable corrigé', () => {
  const { root, app, vpx } = setup();
  try {
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'installed');
    fs.rmSync(path.join(app, 'natif', 'vpx-corrige', PUP));
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'restored');
    assert.deepEqual(fs.readFileSync(path.join(vpx, PUP)), Buffer.alloc(20, 5));
    assert.deepEqual(fs.readFileSync(path.join(vpx, 'VPinballX_BGFX64.exe')), Buffer.alloc(50, 2));
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'up-to-date');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  // Corrigé de la série 1 (exécutable seul) : le plugin PuP officiel n'est pas touché.
  const old = setup(true);
  try {
    assert.equal(corrige.installVpxCorrige(old.vpx, corrige.VPX_CORRIGE_VERSION, old.app), 'installed');
    assert.deepEqual(fs.readdirSync(path.join(old.vpx, 'plugins', 'pup')), ['plugin-pup64.dll']);
  } finally {
    fs.rmSync(old.root, { recursive: true, force: true });
  }
});

test('fiche technique : « patched Cyber Pinball N » quand tout le corrigé est en place, en anglais dans toutes les langues', () => {
  const { root, app, vpx } = setup();
  try {
    const inPlace = (corrige as unknown as { vpxCorrigeInPlace(d: string, v: string | undefined, a: string): number | undefined }).vpxCorrigeInPlace;
    const patch = (corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH;
    assert.equal(inPlace(vpx, corrige.VPX_CORRIGE_VERSION, app), undefined, 'officiel en place');
    corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app);
    assert.equal(inPlace(vpx, corrige.VPX_CORRIGE_VERSION, app), patch);
    assert.equal(inPlace(vpx, '10.9.0-7267', app), undefined);
    fs.writeFileSync(path.join(vpx, PUP), Buffer.alloc(20, 5));
    assert.equal(inPlace(vpx, corrige.VPX_CORRIGE_VERSION, app), undefined, 'plugin PuP officiel remis : la série n’est pas en place');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  const software = techBlocks({ software: { vpx: { version: '10.8.1-5436', known: '10.8.1-5436', patch: 1 } } } as TechFacts).find((b) => b.id === 'software')!;
  assert.ok(JSON.stringify(software).includes('10.8.1-5436 patched Cyber Pinball 1'));
  const official = techBlocks({ software: { vpx: { version: '10.8.1-5436', known: '10.8.1-5436' } } } as TechFacts).find((b) => b.id === 'software')!;
  assert.ok(!JSON.stringify(official).includes('patched'));
});

test('posé dès le démarrage, avant le premier relevé de la fiche ; fiche relevée de nouveau après une partie qui l’a posé', () => {
  // Rapport du 21/11/2026 : fiche relevée au démarrage (13:01), corrigé posé au premier lancement (13:02) ; la fiche du
  // rapport disait VPX officiel et gardait l'alerte du fronton.
  const { root, app, vpx } = setup();
  try {
    const atStartup = (corrige as unknown as { installVpxCorrigeAtStartup(v: { exe: string; version: string } | undefined, a: string): string | undefined }).installVpxCorrigeAtStartup;
    assert.equal(atStartup(undefined, app), undefined, 'VPX pas installé : rien');
    assert.equal(atStartup({ exe: path.join(vpx, 'VPinballX_BGFX64.exe'), version: corrige.VPX_CORRIGE_VERSION }, app), 'installed');
    assert.equal(atStartup({ exe: path.join(vpx, 'VPinballX_BGFX64.exe'), version: corrige.VPX_CORRIGE_VERSION }, app), 'up-to-date');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const startup = frontend.indexOf('installVpxCorrigeAtStartup(vpxInstall(loc)');
  assert.ok(startup > 0 && startup < frontend.indexOf('library.watchHealth('), 'posé avant le premier relevé (25 s après le démarrage)');
  assert.match(frontend, /if \(corrige === 'installed' \|\| corrige === 'restored'\) library\.techFactsChanged\(\);/);
  const sheet = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'tech-sheet.ts'), 'utf8');
  assert.match(sheet, /function stalled\(\)[\s\S]*?if \(isQuiet\(\)\) return;[\s\S]*?void refresh\(\);/, 'nouveau relevé dès la fin de la partie, jamais pendant');
});

test('vérification des fichiers de VPX : le corrigé est admis, un autre exécutable reste signalé', () => {
  const { root, app, vpx } = setup();
  try {
    const component = { files: { 'VPinballX_BGFX64.exe': 40, 'plugins/pup/plugin-pup64.dll': 20 }, executable: 'VPinballX_BGFX64.exe', executablePattern: '^VPinballX.*64\\.exe$' };
    corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app);
    const accepted = corrige.vpxCorrigeSizes(app, corrige.VPX_CORRIGE_VERSION);
    assert.deepEqual(installer.checkComponentFiles(vpx, component, accepted)!.changed, []);
    assert.equal(installer.checkComponentFiles(vpx, component)!.changed.length, 2, 'sans lui, les tailles diffèrent');
    assert.deepEqual(corrige.vpxCorrigeSizes(app, '10.9.0-7267'), {}, 'rien d’admis pour une autre version');
    fs.writeFileSync(path.join(vpx, 'VPinballX_BGFX64.exe'), Buffer.alloc(33, 3));
    assert.equal(installer.checkComponentFiles(vpx, component, accepted)!.changed.length, 1, 'un exécutable étranger reste vu');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('une publication exige chaque fichier du VPX corrigé que l’application pose, et l’application dit quand il manque', async () => {
  const { PUBLISHED_NATIVE } = (await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'paquet-application.mjs')).href)) as { PUBLISHED_NATIVE: string[] };
  const files = (corrige as unknown as { VPX_CORRIGE_FILES: string[] }).VPX_CORRIGE_FILES;
  assert.deepEqual(PUBLISHED_NATIVE.filter((f) => f.startsWith('natif/vpx-corrige/')).sort(), files.map((f) => `natif/vpx-corrige/${f}`).sort());
  // Essais 0.2.7-essai.109 à 112 : rien au journal, après le premier démarrage, ne disait que la borne jouait avec l'officiel.
  const start = (corrige as unknown as { installVpxCorrigeAtStartup(vpx: { exe: string; version: string }, appDir: string): string }).installVpxCorrigeAtStartup;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-vpx-absent-'));
  const said: string[] = [];
  const warn = console.warn;
  console.warn = (line: string) => void said.push(line);
  try {
    const exe = path.join(root, 'vpx', 'VPinballX_BGFX64.exe');
    const appDir = path.join(root, 'a', 'b', 'app');
    fs.mkdirSync(path.dirname(exe), { recursive: true });
    fs.mkdirSync(appDir, { recursive: true });
    fs.writeFileSync(exe, 'officiel');
    assert.equal(start({ exe, version: corrige.VPX_CORRIGE_VERSION }, appDir), 'missing');
    assert.equal(said.length, 1);
    assert.match(said[0]!, /absent de cette version de Cyber Pinball/);
    start({ exe, version: '10.9.0-6000' }, appDir);
    assert.equal(said.length, 1, 'un autre VPX n’a pas de corrigé : rien à dire');
  } finally {
    console.warn = warn;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('le correctif livré bride bien chaque fenêtre annexe à son écran, et la fabrication le joint au binaire', () => {
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '01-cadence-fenetres-annexes.patch'), 'utf8');
  assert.match(diff, /\+\s+if \(output\.GetMode\(\) == VPX::RenderOutput::OM_WINDOW\)/);
  assert.match(diff, /GetRefreshRate\(\)/);
  assert.match(diff, /m_ancillaryWndNextRenderTime/);
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  const fabriquer = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.match(fabriquer, /natif', 'vpx-corrige'/);
  assert.match(fabriquer, /'LISEZMOI\.md', 'README\.md'/);
  assert.match(fabriquer, /correctifs/);
  assert.match(fabriquer, /'LICENSE'/, 'la licence de VPX voyage avec le binaire');
  // Sources complètes (licences de VPX) : la publication ne part pas sans elles, le LISEZMOI livré donne leur adresse.
  const publier = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'publier.mjs'), 'utf8');
  assert.match(publier, /ensureVpxCorrigeSources\(\{ repository, token \}\)\.catch\(\(error\) => fail\(/);
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  const patch = /patch: (\d+) \}/.exec(recette)?.[1];
  assert.ok(patch, 'numéro de la série de correctifs lisible dans la recette');
  assert.equal(String((corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH), patch, 'l’application annonce la série de correctifs qu’elle livre');
  const lisezmoi = ['LISEZMOI.md', 'README.md'].map((f) => fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', f), 'utf8')).join('\n');
  assert.equal(lisezmoi.split(`releases/tag/sources-vpx-10.8.1-5436-patched-cyberpinball-${patch}`).length - 1, 2, 'le LISEZMOI (FR et EN) mène aux sources de cette série de correctifs');
  assert.equal(lisezmoi.split(`af26b2d93-patched-cyberpinball-${patch}`).length - 1, 2, 'le nom affiché par VPX, en anglais, dit dans les deux langues');
  assert.match(patch === undefined ? '' : fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '01-cadence-fenetres-annexes.patch'), 'utf8'), /Cyber Pinball, \d{4}-\d{2}-\d{2}/, 'le code modifié dit qui l’a modifié, et quand (GPL)');
  const frontend = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /installVpxCorrige\(path\.dirname\(install\.exe\), install\.version/, 'posé avant chaque partie, avec la version du VPX lancé');
});

test('correctif 07 (série 8), plugin PuP amont bdbccaf30 sur l’interface de la 5436, et la fabrication livre le plugin', () => {
  // Novembre 2026 : PuP-Packs aux vidéos qui ne finissent pas, file bloquée, musique absente, sons superposés. Le plugin
  // de la 5436 n'avançait les médias qu'au dessin de leur écran ; celui de VPX au commit bdbccaf30 les tient à jour seul.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  assert.ok(!fs.existsSync(path.join(dir, '03-pup-label-sans-verrou.patch')), 'le correctif 03 est dans le plugin amont');
  const diff = fs.readFileSync(path.join(dir, '07-pup-amont-bdbccaf30.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 8\)/, 'le code modifié dit qui l’a modifié, et quand (GPL)');
  // Les autres plugins viennent de l'archive officielle : les en-têtes de l'interface de la 5436 ne changent pas.
  const touched = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]!);
  assert.deepEqual(touched.filter((f) => f.startsWith('plugins/plugins/')), ['plugins/plugins/PluginStrings.h'], 'seul un en-tête nouveau s’ajoute');
  assert.ok(touched.every((f) => f.startsWith('plugins/pup/') || f.startsWith('plugins/plugins/') || f === 'make/CMakeLists_plugin_PUP.txt'), 'rien d’autre que le plugin PuP');
  for (const f of ['plugins/pup/PUPSound.cpp', 'plugins/pup/Compat5436.h']) assert.ok(touched.includes(f), f);
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  assert.match(added, /void PUPManager::Tick\(\)\n\+\{\n\+.*GetGameTime\(\).*\n\+.*m_screenMap\)\n\+\s+screen->Update\(gameTime\);\n\+\s+RunLater\(0\.05/, 'médias tenus à jour sur une horloge, même sur un écran jamais dessiné');
  assert.match(added, /std::async\(std::launch::async, \[this, type = m_type, path = m_szPath[^\n]*\n\+\s+return UpdateImageTexture/, 'label décodé sans garder son verrou (ancien correctif 03)');
  assert.doesNotMatch(added, /#include "(plugins\/PagedUIPlugin|DMDOverlay\/)/, 'pas d’interface absente de la 5436');
  const fabriquer = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.match(fabriquer, /'plugins', 'pup', VPX_CORRIGE_PUP/, 'le plugin PuP corrigé part avec l’application');
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /'--target', 'vpinball', 'PUPPlugin'/);
  const sources = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige-sources.mjs'), 'utf8');
  for (const lib of ['SDL_image-', 'SDL_ttf-', 'FFmpeg-', 'libdmdutil-', 'libpupdmd-']) assert.ok(sources.includes(`'${lib}'`), `sources complètes : ${lib}`);
  assert.deepEqual((corrige as unknown as { VPX_CORRIGE_FILES: string[] }).VPX_CORRIGE_FILES.slice(0, 2), ['VPinballX_BGFX64.exe', 'plugins/pup/plugin-pup64.dll']);
});

test('correctif 08 (série 8) : playlistadd sur une playlist déjà déclarée la met à jour, comme PinUP Player', () => {
  // PinCab, 26/11/2026 : Stranger Things 4 déclare toutes ses playlists avec 30 s de repos et les remet à 0 par son
  // script ; le plugin ignorait l'appel (« Playlist already exists ») et sautait annonces et sons pendant 30 s.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const diff = fs.readFileSync(path.join(dir, '08-pup-playlistadd-met-a-jour.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 8\)/);
  const touched = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]!);
  assert.ok(touched.every((f) => f.startsWith('plugins/pup/')), 'rien d’autre que le plugin PuP');
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  assert.match(added, /pExisting->SetRandomize\(sort != 0\);\n\+\s+pExisting->SetRestSeconds\(restSeconds\);/, 'ordre et repos mis à jour');
  assert.doesNotMatch(added, /Playlist already exists/, 'l’appel n’est plus ignoré');
  // Appliqué après le 07, dont il modifie le code : l'ordre alphabétique des correctifs est celui de la recette.
  assert.ok(fs.readdirSync(dir).filter((f) => f.endsWith('.patch')).sort().indexOf('08-pup-playlistadd-met-a-jour.patch') > fs.readdirSync(dir).filter((f) => f.endsWith('.patch')).sort().indexOf('07-pup-amont-bdbccaf30.patch'));
});

test('correctif 09 (série 9) : une exception de libpupdmd sur PupCapture ne termine plus VPX', () => {
  // PinCab, 26/11/2026 : The Avengers Pro (avs_170) livre PupCapture/12341241234.bmp ; libpupdmd lit ce numéro avec
  // std::stoi, qui lève out_of_range sur un fil du plugin : VPX s'arrêtait en 0xC0000409 (plugin-pup64+0x7c4f5) à la
  // première image du DMD. Toute exception de la lecture est attrapée, et la lecture reprise sur les captures lisibles.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const diff = fs.readFileSync(path.join(dir, '09-pup-pupcapture-sans-plantage.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 9\)/);
  const touched = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]!);
  assert.deepEqual(touched, ['plugins/pup/PUPManager.cpp'], 'rien d’autre que le plugin PuP');
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1)).join('\n');
  // Chaque appel de Load est dans un try, et toute exception (de la bibliothèque standard ou non) est attrapée.
  const loads = [...added.matchAll(/m_dmd->Load\(/g)].length;
  assert.equal(loads, 2, 'la lecture du pack, puis celle des captures lisibles');
  // Le code tel qu'il est après le correctif (contexte et ajouts) : une accolade peut être une ligne de contexte.
  const after = diff.split('\n').filter((l) => /^[ +]/.test(l) && !l.startsWith('+++')).map((l) => l.slice(1)).join('\n');
  assert.match(after, /try\s*\{\s*m_dmd = newDmd\(\);\s*m_dmdTriggerDataLoaded = m_dmd->Load\([^;]*;\s*\}\s*catch \(const std::exception& e\)\s*\{[^}]*\}\s*catch \(\.\.\.\)/, 'la lecture du pack');
  assert.match(after, /try\s*\{[^}]*ReadableCaptureCopy\([^}]*m_dmd->Load\([^}]*\}\s*catch \(\.\.\.\)/, 'la lecture des captures lisibles');
  // Les captures gardées sont celles que libpupdmd sait lire : même motif, numéro dans un int, nom dans la page de code.
  assert.match(added, /std::regex pattern\(R"\(\(\\d\+\)\\\.bmp\)", std::regex_constants::icase\)/);
  assert.match(added, /digits\.size\(\) > 10 \|\| \(digits\.size\(\) == 10 && digits > "2147483647"\)/);
  assert.match(added, /entry\.path\(\)\.filename\(\)\.string\(\)/);
  assert.match(added, /temp_directory_path\(ec\)/, 'la copie va dans le dossier temporaire, jamais dans le pack du joueur');
  assert.doesNotMatch(added, /remove_all\(capture|remove\(entry/, 'aucune capture du pack n’est supprimée');
  const sorted = fs.readdirSync(dir).filter((f) => f.endsWith('.patch')).sort();
  assert.ok(sorted.indexOf('09-pup-pupcapture-sans-plantage.patch') > sorted.indexOf('07-pup-amont-bdbccaf30.patch'), 'appliqué après le 07, dont il modifie le code');
});

test('correctifs 10 et 11 (série 10) : le coût de chaque image va au journal, une ligne par seconde, sans rien changer au jeu', () => {
  // Fluidité en partie, 28/11/2026 : pour savoir pourquoi une partie descend sous la fréquence de l'écran, VPX écrit
  // chaque seconde ce que coûtent les vidéos PuP (« PuP live »), le fil logique (« Logic live ») et le fil de rendu
  // (« Render live »), y compris pour les seules images en retard. Diagnostic pur : aucun réglage ni rendu modifié.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const attendus: Record<string, { files: string[]; lines: RegExp[] }> = {
    '10-pup-cout-au-journal.patch': { files: ['plugins/pup/PUPMediaPlayer.cpp'], lines: [/PuP live/] },
    '11-images-par-etape-au-journal.patch': {
      files: ['src/core/player.cpp', 'src/renderer/RenderDevice.cpp'],
      lines: [/"Logic live: frames=\{\} late=\{\}/, /"Render live: frames=\{\} late=\{\} gpu=/],
    },
  };
  for (const [name, { files, lines }] of Object.entries(attendus)) {
    const diff = fs.readFileSync(path.join(dir, name), 'utf8');
    assert.doesNotMatch(diff, /\r/, `${name} : fins de ligne LF, comme les sources de VPX`);
    assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 10\)/, name);
    const touched = [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]!);
    assert.deepEqual(touched, files, `${name} : rien d'autre que ces fichiers`);
    const removed = diff.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---'));
    if (name.startsWith('11-')) assert.deepEqual(removed, [], `${name} : aucune ligne de VPX retirée, le correctif ne fait qu'ajouter des relevés`);
    for (const line of lines) assert.match(diff, line, name);
  }
  // Le 10 ne retire que les deux envois d'image au GPU, remplacés par un seul envoi chronométré, au même format.
  const pup = fs.readFileSync(path.join(dir, '10-pup-cout-au-journal.patch'), 'utf8');
  const pupRemoved = pup.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---'));
  assert.equal(pupRemoved.length, 2);
  for (const l of pupRemoved) assert.match(l, /^-\s+UpdateTexture\(.*VPXTEXFMT_sRGBA8, \w+(\.\w+)*->data\[0\]\);$/);
  assert.match(pup, /^\+\s+UpdateTexture\(texture, width, height, VPXTextureFormat::VPXTEXFMT_sRGBA8, image\);$/m, 'même envoi, même format : la vidéo n’est pas dégradée');
  // Une ligne par seconde au plus : le journal d'une longue partie reste lisible et l'écriture ne coûte rien.
  const logique = fs.readFileSync(path.join(dir, '11-images-par-etape-au-journal.patch'), 'utf8');
  assert.equal([...logique.matchAll(/< 1000000ull\)/g)].length, 2, 'le fil logique et le fil de rendu écrivent au plus une fois par seconde');
});

test('la série livrée est celle du correctif le plus récent', () => {
  // Le journal de VPX, ses rapports et l'adresse des sources publiées disent la série : un nouveau correctif la fait monter.
  // Tous les dossiers de correctifs comptent (VPX, libdof, bgfx) : la série 11 ne touche que bgfx.
  const root = path.join(REPO_ROOT, 'packages', 'vpx-corrige');
  const dirs = fs.readdirSync(root).filter((d) => /^correctifs(-|$)/.test(d)).map((d) => path.join(root, d));
  assert.ok(dirs.length >= 3, 'correctifs, correctifs-libdof, correctifs-bgfx');
  const series = dirs.flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.patch'))
    .flatMap((f) => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/patched Cyber Pinball (\d+)\)/g)].map((m) => Number(m[1]))));
  assert.ok(series.length, 'les correctifs disent leur série');
  assert.equal(Math.max(...series), (corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH);
});

test('série 11, bgfx : au moins trois tampons pour les fenêtres annexes, rien d’autre ne change', () => {
  // Fluidité en partie, 28/11/2026 (Back to the Future et son PuP-Pack, playfield 120 Hz, écrans annexes 60 Hz) : avec
  // deux tampons, l'image d'une fenêtre annexe attendait que son écran plus lent libère le tampon affiché, et bloquait
  // toute la file de la carte graphique : 9 % d'images du playfield en retard, 1 % avec trois tampons.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-bgfx');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['01-fenetres-annexes-trois-tampons.patch', '02-copies-de-textures-apres-present.patch']);
  const diff = fs.readFileSync(path.join(dir, '01-fenetres-annexes-trois-tampons.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de bgfx');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 11\)/, 'le code modifié dit qui l’a modifié, et quand');
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/renderer_d3d11.cpp']);
  const removed = diff.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---'));
  assert.deepEqual(removed, [], 'rien de bgfx retiré');
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++') && !/^\+\s*(\/\/.*)?$/.test(l));
  // Seulement le nombre de tampons, seulement en mode flip, jamais diminué : ni le format, ni la synchronisation, ni le
  // swapchain principal (dont le nombre de tampons vient de VPX) ne bougent.
  assert.deepEqual(added.map((l) => l.trim()), [
    '+\t\tif (DXGI_SWAP_EFFECT_FLIP_DISCARD == scd.swapEffect || DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL == scd.swapEffect)'.trim(),
    '+\t\t{'.trim(),
    '+\t\t\tscd.bufferCount = bx::max<uint32_t>(scd.bufferCount, 3);'.trim(),
    '+\t\t}'.trim(),
  ]);
  assert.match(diff, /^@@ .* @@ namespace bgfx \{ namespace d3d11\n \t\tscd\.ndt {8}= NULL;\n \t\tscd\.sampleDesc = s_msaa\[0\];$/m, 'dans FrameBufferD3D11::create (fenêtres annexes), après la copie de la description du swapchain principal');

  // La recette applique les correctifs au fork, avant la compilation, et le repère de bgfx porte leur empreinte.
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /dependency\('bgfx', `\$\{deps\.bgfxCmake\}-\$\{deps\.bgfx\}-\$\{bgfxPatches\.key\}`/);
  assert.match(recette, /for \(const p of bgfxPatches\.patches\) run\('git', \['apply'.*BGFX_PATCHES, p\)\], fork,/);
  assert.match(recette, /LIBDOF_PATCHES, BGFX_PATCHES,/, 'les correctifs de bgfx font partie des entrées du certificat');
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8'), /'correctifs-bgfx'\]/);
  assert.match(fs.readFileSync(path.join(REPO_ROOT, '.gitattributes'), 'utf8'), /^packages\/vpx-corrige\/correctifs-bgfx\/\*\.patch -text$/m);
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('`correctifs-bgfx/`'), `${doc} décrit le correctif`);
});

test('correctif 12 (série 12) : GetRoot répond avant le choix du jeu, avec le dossier pupvideos de la table', () => {
  // Darkest Dungeon (Original 2023), 28/11/2026 : son script lit PuPlayer.GetRoot & "DarkestDungeon\ScreenType.txt" en code global.
  // Vide, la lecture échouait et le script s'arrêtait avant ses objets (« Objet requis » en boucle). PinUP Player répond
  // avec sa racine PUPVideos, séparateur final compris : sans dossier global, c'est le pupvideos à côté de la table.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const diff = fs.readFileSync(path.join(dir, '12-pup-getroot-avant-le-jeu.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 12\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['plugins/pup/PUPManager.cpp', 'plugins/pup/PUPManager.h', 'plugins/pup/PUPPinDisplay.cpp']);
  assert.match(diff, /GetTablePupRoot\(\)/);
  assert.match(diff, /root \/ ""sv/, 'le séparateur final est gardé');
});

test('correctif 13 (série 13) : le script peut changer le numéro d’une bille, comme en VPX 10.8.0', () => {
  // AC/DC LUCI Premium VR, 29/11/2026 : InitBell fait « CageBall.ID = 1000 » puis reconnaît ses billes de cloche à 999 et
  // 1000. La 10.8.1 refusait l'écriture (E_FAIL) : l'initialisation s'arrêtait, la cloche restait figée, « Objet requis:
  // 'ColBall' » en boucle. Ignorer l'écriture ne suffirait pas : le script relit le numéro pour trier ses billes.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const diff = fs.readFileSync(path.join(dir, '13-id-de-bille-modifiable.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 13\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/parts/ball.cpp', 'src/parts/ball.h']);
  assert.match(diff, /^-\s+return E_FAIL;$/m, 'le refus de la 10.8.1 est retiré');
  assert.match(diff, /^\+\s+m_scriptId = newVal;$/m, 'l’écriture est gardée');
  assert.match(diff, /^\+\s+\*pVal = m_scriptId;/m, 'la lecture rend le numéro écrit');
  assert.doesNotMatch(diff, /^[-+].*const unsigned int m_id/m, 'le numéro unique interne ne change pas');
});

test('correctif 14 (série 14) : le menu de VPX en partie se règle avec les boutons du front-end', () => {
  // 29/11/2026 : dans le menu de VPX (« Tous les réglages de VPX »), les mêmes boutons que dans le front-end :
  // flippers pour se déplacer, Start pour valider, Exit pour sortir ou annuler. VPX câblait Start sur « Enregistrer »
  // et les flippers n'y faisaient rien : une correspondance de touches dans VPinballX.ini ne pouvait pas suffire.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const diff = fs.readFileSync(path.join(dir, '14-menu-vpx-comme-le-front-end.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 14\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), [
    'src/input/InputAction.h', 'src/input/InputManager.cpp',
    'src/ui/live/ingameui/InGameUI.cpp', 'src/ui/live/ingameui/InGameUI.h',
    'src/ui/live/ingameui/InGameUIPage.cpp', 'src/ui/live/ingameui/InGameUIPage.h',
  ]);
  assert.match(diff, /^-\s+m_player->m_liveUI->m_inGameUI\.OnUISaveChanges\(\);$/m, 'Start n’enregistre plus d’office');
  assert.match(diff, /^\+.*OnUIStartAction\(\);/m, 'Start valide la ligne choisie');
  assert.match(diff, /^\+.*OnUIFlipperAction\(action\.GetActionId\(\) == m_leftFlipperActionId\)/m, 'les flippers changent de ligne');
  assert.match(diff, /^\+\s+if \(GetActivePage\(\) && GetActivePage\(\)->CancelEdit\(\)\)$/m, 'Exit annule d’abord la valeur ouverte');
  assert.match(diff, /^\+bool InGameUI::IsShadowedUIAction/m, 'une action UI sur le bouton d’un flipper, de Start ou d’Exit ne joue pas deux fois');
});

test('série 18 : la source d’une position PuP désigne l’écran physique', () => {
  // 02/12/2026 : Pulp Fiction et Retour vers le futur posent leur écran 5 sur le 2 et d’autres écrans sur « 5 » ;
  // le plugin les dessinait sur le fronton, à l’intérieur de l’écran 5 du pack, au lieu du FullDMD.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '18-pup-source-ecran-physique.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 18\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['plugins/pup/PUPManager.cpp', 'plugins/pup/PUPScreen.cpp', 'plugins/pup/PUPScreen.h']);
  assert.match(diff, /^\+int PUPScreen::GetWindowScreenNum\(\) const$/m);
  assert.match(diff, /^-\s+auto isUsableRoot/m);
  assert.doesNotMatch(diff, /^\+.*PinUpPlayer\.ini/m, 'rien n’est lu dans une installation de PinUP Popper');
});

test('série 19 : un relâchement franc du lanceur analogique lance la bille, sans vitesse envoyée par la carte', () => {
  // 23/11 au 03/12/2026 : sur une carte qui n’envoie que la position, la bille ne partait que si le joueur
  // accompagnait la tige. La 5436 y menait la tige simulée par son seul ressort, qui arrivait trop tard ou trop
  // lentement sur la bille (reports de VPX 89e4310 et 5dbcc03).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '19-lanceur-relachement-franc.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 19\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/input/PlungerHandler.cpp', 'src/input/PlungerHandler.h', 'src/physics/hitplunger.cpp', 'src/physics/hitplunger.h']);
  assert.match(diff, /^\+\s+if \(m_position > releaseApexPu - 0\.1f\)$/m, 'sommet et position comparés dans la même unité');
  assert.match(diff, /^\+\s+m_speed = releaseVelocity \* m_frameLen/m, 'la tige est menée à la vitesse du lancer');
  assert.match(diff, /^\+.*GetVelocitySensor\(\)->IsMapped\(\) \? 0\.f/m, 'une carte qui envoie sa vitesse garde le ressort');
  assert.match(diff, /^\+.*PLOGI << "Plunger release:/m, 'chaque relâchement est écrit au journal de VPX');
});

test('série 20 : les sorties 37 à 40 des ROM WPC95 arrivent au script de la table', () => {
  // 28/11 au 05/12/2026, Medieval Madness : le pont-levis s’abaissait au DMD, pas sur le plateau. Sans le mode des
  // sorties physiques, libpinmame lisait les sorties 37 à 44 au-delà des 32 bits des solénoïdes : le moteur du pont
  // (sortie 37) n’arrivait jamais au script. PinMAME lit ces sorties aux bits 28 à 31, (n° - 13) | 4 (core_getSol).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-pinmame', '02-wpc95-sorties-37-40.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 20\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/libpinmame/libpinmame.cpp']);
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  assert.ok(added.includes('1u << (28 + (i & 3))'), 'le masque est dans les 32 bits des solénoïdes');
  for (let i = 0; i < 8; i++) assert.equal(28 + (i & 3), (37 + (i & 3) - 13) | 4, 'sorties 37 à 44 : les bits que lit core_getSol');
});

test('série 21 : une action de VPX ouvre directement la page Point Of View, que l’appli appuie pour « Cadrage de cette table »', () => {
  // 06/12/2026 : « Cadrage de cette table » appuyait seulement la touche du menu de VPX, le joueur devait encore choisir
  // « Point Of View » ; la page d'accueil de VPX change avec la table (règles, options, VR), aucune suite de touches
  // n'y mène sûrement. Comme ShowRules, une action ouvre la page par son chemin (settings/pov, settings/vr dans le casque).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '20-menu-vpx-page-pov.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 21\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/input/InputManager.cpp']);
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  assert.ok(added.includes('"ShowPOV"s'), 'l’action que lit Mapping.ShowPOV');
  assert.ok(added.includes('keyMapping(SDL_SCANCODE_F24)'), 'F24 d’office : la touche que l’appli appuie (buttons.ts, VPX_POV_DEFAULT_KEY)');
  assert.ok(added.includes('"settings/pov"s') && added.includes('"settings/vr"s'), 'la page du point de vue, celle de la VR dans le casque');
  assert.equal(sdlScancode(VPX_POV_DEFAULT_KEY), 115, 'SDL_SCANCODE_F24');
  assert.ok((corrige as unknown as { POV_PAGE_VPX_PATCH: number }).POV_PAGE_VPX_PATCH <= (corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH);
});

test('série 22 : la copie d’une image vidéo vers la carte graphique passe après les Present, sans image en arrière', () => {
  // 07/12/2026, borne de test (playfield 4K à 120 Hz, backglass et DMD à 60 Hz) : sur Terrifier et ses vidéos PuP, la
  // copie de chaque image vidéo (8 Mo en 1920x1080) passait avant les vues du playfield, qui manquait son rafraîchissement
  // (99 à 109 images par seconde). bgfx reporte la copie des grosses mises à jour après les Present ; VPX attend l'image
  // suivante pour les mipmaps, et PuP montre l'image précédente pendant le rendu où la nouvelle part vers la carte.
  const root = path.join(REPO_ROOT, 'packages', 'vpx-corrige');
  const bgfx = fs.readFileSync(path.join(root, 'correctifs-bgfx', '02-copies-de-textures-apres-present.patch'), 'utf8');
  const vpx = fs.readFileSync(path.join(root, 'correctifs', '21-backglass-sans-blocage.patch'), 'utf8');
  const lines = (diff: string, sign: '+' | '-') => diff.split('\n').filter((l) => l.startsWith(sign) && !l.startsWith(sign.repeat(3)));
  for (const diff of [bgfx, vpx]) {
    assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
    assert.match(diff, /Added by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 22\)/);
  }
  assert.deepEqual([...bgfx.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/renderer_d3d11.cpp', 'src/renderer_d3d11.h']);
  assert.deepEqual(lines(bgfx, '-'), [], 'rien de bgfx retiré');
  const bAdded = lines(bgfx, '+').join('\n');
  // Seulement les grosses mises à jour d'une texture 2D ordinaire déjà envoyée une fois : ni cible de rendu, ni texture
  // partagée, ni format compressé, ni profondeur ; la première mise à jour (chargement) reste immédiate.
  assert.match(bAdded, /TextureD3D11::Texture2D == m_type/);
  assert.match(bAdded, /!bimg::isCompressed\(/);
  assert.match(bAdded, /0 == \(m_flags & \(BGFX_TEXTURE_RT_MASK \| BGFX_SAMPLER_INTERNAL_SHARED\) \)/);
  assert.match(bAdded, /slicePitch >= \(1u << 20\) \)/);
  assert.match(bAdded, /if \(0 == _tex\.m_cpUpdates\+\+/);
  // Copie après les Present, et au début de l'image suivante pour une image sans Present ; une mise à jour plus petite
  // de la même texture passe d'abord la copie en attente (ordre gardé) ; une texture détruite oublie la sienne.
  assert.match(bgfx, /getLostReason[^]*?\n\+\t+if \(!m_lost\)\n\+\t+\{\n\+\t+cpFlushPending\(m_deviceCtx, false\);/);
  assert.match(bAdded, /cpFlushPending\(m_deviceCtx, true\);\n\+\t+\+\+s_cpFrameCount;/);
  assert.match(bAdded, /else\n\+\t+\{\n\+\t+cpFlushTexture\(deviceCtx, \*this\);/);
  assert.match(bAdded, /cpRemove\(\*this\);\n\+\t+DX_RELEASE\(m_cpStaging, 0\);/);
  assert.match(bAdded, /D3D11_MAP_FLAG_DO_NOT_WAIT/, 'jamais d’attente du GPU : la copie directe reprend si la texture de passage est prise');

  assert.deepEqual([...vpx.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]),
    ['plugins/pup/PUPMediaPlayer.cpp', 'plugins/pup/PUPMediaPlayer.h', 'src/renderer/RenderDevice.cpp', 'src/renderer/RenderDevice.h', 'src/renderer/Sampler.cpp', 'src/renderer/Sampler.h']);
  const vAdded = lines(vpx, '+').join('\n');
  // VPX reporte les mipmaps exactement quand bgfx reporte la copie : Direct3D 11, même seuil.
  assert.ok(vAdded.includes('bgfx::getRendererType() == bgfx::RendererType::Direct3D11 && bgfx::isValid(m_mipsTexture) && m_textureUpdate->size >= (1u << 20);'));
  assert.ok(vAdded.includes('if (m_pendingMipMapGen && !IsMipMapGenDelayed())'));
  assert.ok(vAdded.includes('GetCoreTexture(true); // Only generates the waiting mipmaps'), 'une texture mise à jour à chaque image a quand même ses mipmaps');
  assert.ok(vAdded.includes('m_lastFrameIdx = frameIdx;'), 'chaque image soumise compte, présentée ou non');
  // PuP : au rendu de son envoi, la nouvelle image est seulement dessinée invisible (VPX envoie une texture quand elle est
  // dessinée) et l'image précédente reste ; la texture de maintien n'est libérée que quand la nouvelle vidéo s'affiche.
  assert.match(vAdded, /drawTexture\(frame\.texture, alpha \* \(1\.f \/ 4096\.f\)\);\n\+\s+drawTexture\(previous, alpha\);/);
  assert.ok(vAdded.includes('if (m_holdTexture && drawn == 1)'));
});

test('série 23 : la bille ne se reflète plus elle-même, et la recette recompile tout shader qu’un correctif touche', async () => {
  // 09/12/2026, borne en recadrage automatique (X-Files, partout sur la table) : le reflet du playfield dans le bas de
  // la bille est lu dans l'image précédente, où la bille cache le playfield sous elle ; la bille y voyait sa propre
  // image, coupée net au bord de sa silhouette. Le shader efface ce reflet en fondu là où le point lu tombe dans la
  // silhouette de la bille. Les shaders de VPX sont livrés compilés : sans recompilation, le correctif n'aurait aucun effet.
  const root = path.join(REPO_ROOT, 'packages', 'vpx-corrige');
  const diff = fs.readFileSync(path.join(root, 'correctifs', '22-reflet-de-bille-sans-elle-meme.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Added by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 23\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/shaders/bgfx/fs_ball.sc']);
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  assert.ok(added.includes('uniform mat4 orientation;'), 'la position de la bille, la même que pour le vertex shader');
  // Silhouette : centre et trois demi-axes de la bille (anti-étirement compris), projetés comme le point lu.
  for (const axis of ['vec4(0., 0., 0., 1.)', 'vec4(1., 0., 0., 0.)', 'vec4(0., 1., 0., 0.)', 'vec4(0., 0., 1., 0.)']) assert.ok(added.includes(`mul(orientation, ${axis})`));
  assert.match(added, /const float notSelf = smoothstep\(1\.0, 1\.5625, q\);/, 'un fondu au bord de la silhouette, jamais une coupe nette');
  assert.ok(added.includes('smoothstep(0.0, 0.15, NdotR) * invTableRes_reflection.z * notSelf);'), 'seul le reflet du playfield dans la bille change');

  const recipe = (await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs')).href)) as {
    patchedShaderSources(texts: string[]): string[];
    shaderGroupsToRebuild(script: string, touched: string[]): string[];
  };
  // Tout correctif livré qui touche un shader est vu par la recette.
  const patches = fs.readdirSync(path.join(root, 'correctifs')).filter((f) => f.endsWith('.patch')).map((f) => fs.readFileSync(path.join(root, 'correctifs', f), 'utf8'));
  assert.deepEqual(recipe.patchedShaderSources(patches), ['fs_ball.sc']);
  // shaders.ps1 de VPX : un drapeau $gen_<groupe> par en-tête, ses Process-Shader dans le bloc « if ($gen_<groupe>) ».
  const script = [
    '$gen_ball = $true', '$gen_basic = $true', '', 'function Process-Shader {', '   Param($Source, $OutputFile)', '}',
    'if ($gen_basic)', '{', '    Process-Shader "vs_basic.sc" "basic.h" "vs_basic_" "vertex"', '}',
    'if ($gen_ball)', '{', '\t\tProcess-Shader "fs_ball.sc" "ball.h" ("fs_ball_" + $v) "fragment" @($stereo[$k], $v)', '}',
  ].join('\r\n');
  assert.deepEqual(recipe.shaderGroupsToRebuild(script, ['fs_ball.sc']), ['ball'], 'seul l’en-tête du shader touché change');
  assert.deepEqual(recipe.shaderGroupsToRebuild(script, ['common.sh']).sort(), ['ball', 'basic'], 'un fichier inclus recompile tout');
  assert.throws(() => recipe.shaderGroupsToRebuild(script, ['fs_inconnu.sc']), /aucun groupe/, 'un shader jamais compilé serait un correctif sans effet');
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /src, `correctif \$\{p\}`\);\r?\n\s+rebuildShaders\(src, patches\.map/, 'recompilés juste après les correctifs, avant le repère des sources');
  assert.match(recette, /if \(r\.status !== 0 \|\| failure\) throw/, 'une erreur de shaderc arrête la construction');
});

test('série 24 : un flasher recopie un écran du plugin PuP (VideoCapUpdate "PUPSCREEN<n>"), par le bus de messages', () => {
  // 08/12/2026 : les animations de l'apron (Big Trouble : pupflasher6 et 7 sur PUPSCREEN18 et 19 ; Back to the Future :
  // PUPSCREEN2 et 0) restaient blanches. VPX copiait la fenêtre « PUPSCREEN<n> » de PinUP Player (FindWindowW,
  // StretchBlt), que le plugin PuP de VPX, qui dessine ses écrans dans VPX, n'ouvre jamais.
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const name = '23-pup-ecrans-recopies-par-les-flashers.patch';
  const diff = fs.readFileSync(path.join(dir, name), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /(Added|Modified) by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 24\)/);
  const sorted = fs.readdirSync(dir).filter((f) => f.endsWith('.patch')).sort();
  assert.equal(sorted[sorted.indexOf(name) - 1], '22-reflet-de-bille-sans-elle-meme.patch', 'appliqué après ceux dont il reprend les fichiers');
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), [
    'plugins/plugins/VPXPlugin.h', 'plugins/pup/PUPManager.cpp', 'plugins/pup/PUPManager.h', 'plugins/pup/PUPScreen.cpp', 'plugins/pup/PUPScreen.h',
    'src/core/player.cpp', 'src/core/player.h', 'src/parts/flasher.cpp', 'src/parts/flasher.h', 'src/renderer/Renderer.cpp', 'src/renderer/Renderer.h',
  ]);
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  // Le lien passe par le bus de messages des plugins, jamais par un appel direct d'un module à l'autre.
  assert.match(added, /#define VPXPI_MSG_RENDER_CAPTURE\s+"RenderCapture"/);
  assert.ok(added.includes('m_renderCaptureId = msgApi->GetMsgID(VPXPI_NAMESPACE, VPXPI_MSG_RENDER_CAPTURE);'));
  assert.ok(added.includes('m_msgApi->SubscribeMsg(m_endpointId, m_renderCaptureId, OnRenderCapture, this);'));
  assert.ok(added.includes('m_msgApi->UnsubscribeMsg(m_renderCaptureId, OnRenderCapture, this);'), 'désabonné à la destruction du plugin');
  // La fenêtre de PinUP Player d'abord : le plugin seulement quand aucune fenêtre ne porte ce titre.
  assert.match(diff, /m_videoCapHwnd = ::FindWindowW\(nullptr, cWinTitle\);\n\s+if \(m_videoCapHwnd == nullptr\)\n-\s+return S_FALSE;\n\+\s+return UpdatePluginCapture\(wstring\(cWinTitle\)\);/);
  // Le plugin reconnaît PUPSCREEN<n> et dessine l'écran même 'Off' dans screens.pup, ou absent du pack.
  assert.ok(added.includes('constexpr std::string_view prefix = "PUPSCREEN";'));
  assert.ok(added.includes('me->AddScreen(screenNum);'), 'écran absent du pack : créé');
  assert.ok(added.includes('if (m_mode == Mode::Off && !m_pManager->IsCaptured(m_screenNum))'), 'écran Off recopié : ses vidéos jouent');
  assert.ok(added.includes('void PUPScreen::RenderCapture(VPXRenderContext2D* const ctx)'));
  // Image opaque (le flasher multiplie par l'alpha de sa texture), dans sa propre passe, états de rendu remis ensuite.
  assert.ok(added.includes('static_cast<RenderState::RenderStateValue>(0x00000008u)); // Alpha only'));
  assert.ok(added.includes('rd->CopyRenderAndShaderStates(true, *m_pluginCaptureState);'));
  assert.ok(added.includes('rd->CopyRenderAndShaderStates(false, *m_pluginCaptureState);'));
  assert.ok(added.includes('m_renderer->m_renderDevice->AddRenderTargetDependency(m_pluginCapRT);'), 'la passe de capture précède le rendu du flasher');
  assert.ok((corrige as unknown as { PUP_FLASHER_CAPTURE_VPX_PATCH: number }).PUP_FLASHER_CAPTURE_VPX_PATCH <= (corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH);
});

test('série 25 : B2SSetScore donne le score entier d’un afficheur, rouleaux ou segments, sans ROM', () => {
  // Rapports de 12/2026 (Aztec, table sans ROM) : le backglass gardait ses scores à zéro. Le plugin B2S de la 5436
  // rangeait le score entier dans un seul chiffre (B2SSetScore 1, 1250 -> chiffre n° 1 = 1250, aucune image).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '24-b2s-scores-sans-rom.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 25\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]),
    ['plugins/b2s/B2SDataModel.cpp', 'plugins/b2s/B2SDataModel.h', 'plugins/b2s/B2SRenderer.cpp', 'plugins/b2s/B2SServer.cpp', 'plugins/b2s/B2SServer.h']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Le score est réparti sur les chiffres de l'afficheur trouvé par son ID ; un chiffre seul reste un chiffre.
  assert.ok(added.includes('const B2SScore* const score = b2s->FindScoreDisplay(display);'));
  assert.ok(added.includes('score->DistributeScore(value)'));
  assert.ok(added.includes('void B2SSetCredits(int value)                             { m_defaultStateNameMask |= 1ull << 29; B2SSetScoreDigit(29, value); }'));
  // Un score reçu pendant le chargement du fichier attend, et le rendu prend les chiffres aux mêmes numéros que le script.
  assert.ok(added.includes('m_pendingScores.emplace_back(display, value);'));
  assert.ok(added.includes('const int index = reel.m_firstDigit + i;'));
  // Segments sans ROM : plus de luminances au hasard, RenderedLED dessiné.
  assert.ok(added.includes('std::array<float, 16> brightness {};'));
  assert.ok(added.includes('case B2SScoreRenderer::RenderedLED: // Modified by Cyber Pinball: was not drawn'));
  // Compilé par notre Visual C++ (14.44), « node ? B2SImage(*node) : B2SImage() » passait par un temporaire dont le
  // destructeur libérait l'image rendue : 0xC0000005 au premier dessin du backglass. La copie de ces objets est refusée.
  assert.match(diff, /^-\s+return node \? B2SImage\(\*node\) : B2SImage\(\);$/m);
  for (const c of ['B2SImage', 'B2SReelImage', 'B2SBulb']) assert.ok(added.includes(`${c}(const ${c}&) = delete;`), c);

  // Construit, comparé à l'officiel, livré avec l'application et posé dans VPX ; ses sources sont publiées.
  const script = (name: string) => fs.readFileSync(path.join(REPO_ROOT, 'scripts', name), 'utf8');
  assert.match(script('vpx-corrige.mjs'), /'PinMAMEPlugin', 'B2SPlugin', 'InspectorPlugin', '--parallel'/);
  assert.match(script('vpx-corrige.mjs'), /deliverPlugin\(vpxBuild, 'b2s', VPX_CORRIGE_B2S\)/);
  assert.match(script('vpx-corrige.mjs'), /path\.join\(out, 'plugins', 'b2s', VPX_CORRIGE_B2S\)/);
  assert.match(script('fabriquer.mjs'), /\['b2s', \[VPX_CORRIGE_B2S\]\]/);
  assert.equal(script('vpx-corrige-sources.mjs').match(/plugins\/b2s\/plugin-b2s64\.dll/g)?.length, 2, 'FR et EN');
  assert.ok((corrige as unknown as { VPX_CORRIGE_FILES: string[] }).VPX_CORRIGE_FILES.includes('plugins/b2s/plugin-b2s64.dll'));
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('24-b2s-scores-sans-rom.patch'), doc + ' décrit le correctif');
});

test('série 26 : un écran PuP dessiné plusieurs fois dans une image de VPX garde la même image de la vidéo', () => {
  // 13/12/2026 : un flasher qui recopie un écran du pack (PUPSCREEN<n>, série 24) le dessinait une seconde fois par
  // image ; ce second dessin montrait l'image de trois crans en arrière (70 % des changements d'image reculaient).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '25-pup-ecran-dessine-plusieurs-fois.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 26\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]),
    ['plugins/pup/PUPManager.cpp', 'plugins/pup/PUPManager.h', 'plugins/pup/PUPMediaPlayer.cpp', 'plugins/pup/PUPMediaPlayer.h']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Le compteur d'images vient de VPX, et le lecteur s'en sert pour ne choisir qu'une image par rendu.
  for (const line of ['VPXPI_EVT_ON_PREPARE_FRAME', 'OnVpxFrame()', 'static std::atomic<uint32_t> m_vpxFrame', 'm_renderedVpxFrame']) assert.ok(added.includes(line), line);
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('25-pup-ecran-dessine-plusieurs-fois.patch'), doc + ' décrit le correctif');
});

test('série 26 : une texture dessinée en sRGB et en linéaire garde une marque "à renvoyer" par échantillonneur', () => {
  // 13/12/2026 : le backglass de Back to the Future (vidéo du PuP-Pack, aussi recopiée sur le plateau) revenait en arrière :
  // 23 à 41 % des changements d'image retrouvaient une image déjà vue. TextureManager a deux échantillonneurs par texture
  // (sRGB et linéaire) mais n'avait qu'une marque dirty : le premier dessin la remettait à zéro, l'autre ne renvoyait rien.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '26-texture-dessinee-deux-fois.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /(Added|Modified) by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 26\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/renderer/TextureManager.cpp', 'src/renderer/TextureManager.h']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Une marque par échantillonneur : celle de l'échantillonneur demandé est lue et remise à zéro, SetDirty les lève toutes les deux.
  assert.ok(added.includes('bool linearDirty = false;'));
  assert.ok(added.includes('bool& dirty = force_linear_rgb ? entry.linearDirty : entry.dirty;'));
  assert.ok(added.includes('it->second.linearDirty = true;'));
  assert.match(diff, /^-\s+else if \(entry\.dirty\)$/m, 'le test de la marque unique est remplacé');
  const sorted = fs.readdirSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs')).filter((f) => f.endsWith('.patch')).sort();
  assert.ok(sorted.includes('26-texture-dessinee-deux-fois.patch'), 'correctif de la série 26');
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('26-texture-dessinee-deux-fois.patch'), doc + ' décrit le correctif');
});

test('série 28 : un fichier média endommagé d’un PuP-Pack est abandonné au lieu d’être rebouclé en erreur', () => {
  // 13/12/2026 : le fond de Back to the Future restait figé pour toute la partie quand le script choisissait BackToGlass01.mp4,
  // dont 704 Ko du milieu étaient à zéro (téléchargement abîmé) : le décodeur refusait chaque paquet (AVERROR_INVALIDDATA,
  // 367 audio et 234 vidéo en 20 ms au journal), le lecteur rebouclait le fichier et gardait des images périmées à l'écran.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '28-pup-fichier-endommage.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Added by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 28\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]),
    ['plugins/pup/PUPMediaManager.cpp', 'plugins/pup/PUPMediaPlayer.cpp', 'plugins/pup/PUPMediaPlayer.h']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Le lecteur compte les paquets refusés, abandonne le fichier au-delà de la moitié (30 au moins) et le retient ;
  // le gestionnaire ne le rejoue plus et ne fait rien de plus qu'un défaut isolé (une ligne au journal, pas une par paquet).
  for (const line of ['failVideo >= 30 && failVideo * 2 > sentVideo', 'g_brokenMedia.insert(m_filename)', 'Damaged media file, playback abandoned', 'IsBrokenMedia(szPath)', 'IsBrokenMedia(m_bg.szPath)'])
    assert.ok(added.includes(line), line);
  assert.doesNotMatch(added, /LOGE\("Unable to send (audio|video) packet"s\)/, 'plus une ligne par paquet');
  assert.match(diff, /^-\s+LOGE\("Unable to send video packet"s\);$/m, 'la ligne par paquet est retirée');
  const sorted = fs.readdirSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs')).filter((f) => f.endsWith('.patch')).sort();
  assert.ok(sorted.includes('28-pup-fichier-endommage.patch'), 'correctif de la série 28 présent');
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('28-pup-fichier-endommage.patch'), doc + ' décrit le correctif');
});

test('série 29 : la copie d’un écran PuP sur un flasher est redessinée à chaque image, pas à chaque tick du timer de la table', () => {
  // 14/12/2026 : Back to the Future (timer du flasher à 40 ms, soit 25 Hz) sur un playfield à 120 Hz : la vidéo recopiée à
  // l'apron et au fronton avançait par pas irréguliers, l'image bougeait et se dédoublait. La série 24 ne dessinait la copie
  // qu'à chaque VideoCapUpdate ; la série 23 n'avait pas ce défaut (pas de copie), la série 21 non plus.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '29-pup-copie-flasher-a-chaque-image.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 29\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['plugins/pup/PUPScreen.cpp', 'src/parts/flasher.cpp']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1)).join('\n');
  // La copie est dessinée à chaque image : plus de condition sur m_pluginCapPending avant RenderPluginCapture.
  assert.ok(added.includes('m_renderer->RenderPluginCapture(m_pluginCapRT, m_pluginCapTitle.c_str());'));
  assert.ok(removed.includes('if (m_pluginCapPending)'), 'la condition est retirée');
  // Un écran Off que seule une copie de flasher fait jouer reste muet.
  assert.ok(added.includes('if (m_mode == Mode::Off)'));
  assert.ok(added.includes('return 0.f;'));
  const sorted = fs.readdirSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs')).filter((f) => f.endsWith('.patch')).sort();
  assert.ok(sorted.includes('29-pup-copie-flasher-a-chaque-image.patch'), 'correctif de la série 29 présent');
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('29-pup-copie-flasher-a-chaque-image.patch'), doc + ' décrit le correctif');
});

test('série 33 : la bille qui roule d’un PuP-Pack suit le script par tranches de 50 ms', () => {
  // 22/12/2026, Masters of the Universe (Future Pinball, PinEvent V2) avec Cyber Pup : le script envoie ballroll0.wav toutes les
  // 100 ms (volume 5 puis 0) ; le plugin mettait l'échantillon entier en file au volume du premier appel, et la bille roulait
  // plusieurs secondes après s'être tue.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '32-pup-bille-qui-roule-suit-le-script.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['plugins/pup/PUPSound.cpp', 'plugins/pup/PUPSound.h']);
  assert.match(diff, /\(patched Cyber Pinball 33\)/);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  assert.match(added, /constexpr double kChunk = 0\.05, kAhead = 0\.1;/, 'tranches de 50 ms, 100 ms d’avance');
  assert.match(added, /Queue\(roll\.streamId, sample, roll\.volume, roll\.x, roll\.rate, roll\.pos, count\)/, 'chaque tranche prend le dernier volume, la position et la vitesse');
  assert.match(added, /const int k = \(start \+ i\) % sample\.frames;/, 'la tranche reboucle sur la fin de l’échantillon');
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1)).join('\n');
  assert.match(removed, /Queue\(roll\.streamId, \*roll\.sample, roll\.volume, roll\.x, roll\.rate\);/, 'plus d’échantillon entier par tour de boucle');
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('32-pup-bille-qui-roule-suit-le-script.patch'), doc + ' décrit le correctif');
});

test('série 30 : la copie d’un écran PuP sur un flasher reprend l’image du fronton sans faire avancer la vidéo', () => {
  // 15/12/2026 : avec la série 29, la copie (120 Hz) et la fenêtre du fronton (60 Hz) faisaient toutes deux avancer la vidéo ;
  // selon celle qui envoyait l'image en premier, le fronton montrait la nouvelle ou la précédente : saccades par moments
  // derrière le cadre du B2S de Back to the Future. Essai à l'aveugle sur la borne : fluide sans copie, fluide en copie miroir.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '30-pup-copie-miroir-du-fronton.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Added by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 30\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['plugins/pup/PUPManager.cpp', 'plugins/pup/PUPMediaPlayer.cpp', 'plugins/pup/PUPMediaPlayer.h']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1)).join('\n');
  assert.equal(removed.trim(), '', 'aucune ligne de la série 29 retirée');
  // La copie est marquée pendant son dessin, et dessine alors l'image affichée par la fenêtre, avant BeginRender (pas d'envoi, pas de vieillissement).
  assert.ok(added.includes('PUPMediaPlayer::SetCapturePass(true);') && added.includes('PUPMediaPlayer::SetCapturePass(false);'));
  assert.ok(added.includes('m_displayedTexture = previous != nullptr ? previous : frame.texture;'));
  assert.ok(added.indexOf('if (s_capturePass && m_displayedTexture != nullptr') < added.indexOf('m_lastWindowRenderTicks = SDL_GetTicks();'));
  // Une texture disparue (slot libéré) n'est jamais dessinée : repli sur le dessin d'avant.
  assert.ok(added.includes('alive = alive || frame.texture == m_displayedTexture;'));
  const sorted = fs.readdirSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs')).filter((f) => f.endsWith('.patch')).sort();
  assert.ok(sorted.includes('30-pup-copie-miroir-du-fronton.patch'), 'le correctif de la série 30');
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('30-pup-copie-miroir-du-fronton.patch'), doc + ' décrit le correctif');
});

test('série 31 : l’inspector donne les afficheurs à segments (/api/segs), en lecture seule, et la fabrication livre le plugin', () => {
  // 16/12/2026 : 96 parties sans score sur la borne d'un joueur (Old Coney Island, Fox Lady, Bally, Williams, Gottlieb) : la mémoire de la ROM
  // ne donne pas leur score, mais PinMAME montre les afficheurs du backglass. L'inspector de la 5436 n'en donne que le nom.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '31-inspector-segments.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Added by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 31\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['plugins/inspector/InspectorPlugin.cpp', 'plugins/inspector/WebServer.cpp', 'plugins/inspector/WebServer.h']);
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1)).join('\n');
  assert.equal(removed.trim(), '', 'aucune ligne des autres pages retirée : tout est ajouté');
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Une page de plus, lue à la demande : masque de 16 bits par élément, segment allumé au-dessus de 0,5 (la règle du plugin B2S).
  assert.ok(added.includes('"/api/segs"') && added.includes('std::string GetSegsJson()'));
  assert.ok(added.includes('frame.frame[i * 16 + j] > 0.5f') && added.includes('mask |= 1u << j'));
  // Les sources sont mémorisées avec l'arbre, vidées avec lui, et l'arbre lui-même ne change pas.
  assert.ok(added.includes('segGetters.clear();') && added.includes('segGetters.push_back(provider);'));
  assert.ok(!/(^|\n)\+.*item\["name"s\]/.test(diff), 'l’arbre /api/tree ne change pas');
  // L'application attend la série pour relever les segments, et la fabrication livre le plugin.
  const corrige = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-corrige.ts'), 'utf8');
  assert.match(corrige, /SEGMENTS_VPX_PATCH = 31;/);
  assert.ok(corrige.includes("'plugins/inspector/plugin-inspector64.dll'"));
  const build = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.ok(build.includes("export const VPX_CORRIGE_INSPECTOR = 'plugin-inspector64.dll';") && build.includes("'InspectorPlugin'") && build.includes("deliverPlugin(vpxBuild, 'inspector', VPX_CORRIGE_INSPECTOR);"));
  assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8').includes("['inspector', [VPX_CORRIGE_INSPECTOR]]"));
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('31-inspector-segments.patch'), doc + ' décrit le correctif');
});

test('série 34 : en pause, les sons de la table se figent avec la partie et reprennent là où ils étaient', () => {
  // 23/12/2026 : une pause prise pendant qu'une bille roulait faisait entendre la bille sans fin. VPX ne mettait en pause que la
  // musique ; le roulement (PlaySound en boucle, réglé puis arrêté par un timer du script) continuait au dernier volume, les
  // timers étant arrêtés en pause. Les deux moteurs audio (fronton, plateau) s'arrêtent maintenant avec la partie.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '33-sons-de-la-table-figes-en-pause.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 34\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/audio/AudioPlayer.cpp', 'src/audio/AudioPlayer.h', 'src/core/player.cpp', 'src/core/player.h']);
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1)).join('\n');
  assert.equal(removed.trim(), '', 'rien de retiré : la pause de la musique reste telle quelle');
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Les deux moteurs s'arrêtent et repartent ensemble : un son figé reprend au même échantillon, aucune fin de son ne relance une boucle.
  for (const engine of ['m_backglassEngine', 'm_playfieldEngine']) {
    assert.ok(added.includes(`if (${engine}) ma_engine_stop(${engine}.get());`), engine + ' arrêté à la pause');
    assert.ok(added.includes(`if (${engine}) ma_engine_start(${engine}.get());`), engine + ' relancé à la reprise');
  }
  // La pause du démarrage (avant la première image, sons d'initialisation du script) ne fige rien ; la reprise ne relance que ce qui a été figé.
  assert.ok(added.includes('bool m_canPauseSounds = false;') && added.includes('m_canPauseSounds = true;'));
  assert.ok(added.indexOf('if (m_soundsPaused)') < added.indexOf('if (m_canPauseSounds)'), 'reprise puis pause, dans l’ordre de SetPlayState');
  // Le journal de VPX dit chaque pause et chaque reprise des sons : c'est ce qu'on relit après un essai sur une borne.
  assert.ok(added.includes('PLOGI << "Table sounds frozen with the game";') && added.includes('PLOGI << "Table sounds resumed";'));
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('33-sons-de-la-table-figes-en-pause.patch'), doc + ' décrit le correctif');
});

test('série 36 : l’accélération du son DCS sature ses huit additions et soustractions (grésillement de Medieval Madness)', () => {
  // 15/12/2026 : grésillement des tables DCS aux sons forts. L'accélération native (dcs_speedup) calculait sur des INT16 qui
  // bouclent, alors que la ROM tourne avec la saturation AR de l'ADSP-2100. Mesuré sur un banc interne qui rejoue les commandes de son d'une vraie partie.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-pinmame', '03-dcs-acceleration-saturation.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 36\)/);
  assert.match(diff, /084e394c607c96ce03a5c032fa4040c3da996f86/, 'l’origine du correctif est dite');
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/wpc/wmssnd.c']);
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1).trim());
  const added = diff.split('\n').filter((l) => /^\+\s+ar = /.test(l)).map((l) => l.slice(1).trim());
  assert.equal(removed.length, 8);
  // Chaque opération retirée revient saturée, avec les mêmes opérandes : rien d'autre ne change dans la boucle.
  assert.deepEqual(added, removed.map((l) => l.replace(/^ar = (.*);$/, 'ar = dcs_ar_sat($1);')));
});

test('série 35 : en pause, la bille qui roule d’un PuP-Pack s’arrête avec la partie (VPX prévient les plugins)', () => {
  // 23/12/2026 : la série 34 fige les deux moteurs audio de VPX, pas les sorties des plugins. Le plugin PuP relance sa boucle de
  // bille (PuPSound "ballroll0.wav", tables PinEvent V2) toutes les 50 ms et met en file des tranches au dernier volume tant que
  // le script n'arrête pas la bille (vitesse 0) ; en pause les timers du script sont arrêtés, la bille roulait donc sans fin.
  // VPX diffuse maintenant un événement de pause aux plugins, que le plugin PuP lit pour fermer ses flux de bille.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '34-pup-bille-qui-roule-figee-en-pause.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /Added by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 35\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), [
    'plugins/plugins/VPXPlugin.h', 'plugins/pup/PUPManager.cpp', 'plugins/pup/PUPManager.h', 'plugins/pup/PUPSound.cpp', 'plugins/pup/PUPSound.h', 'src/core/player.cpp', 'src/core/player.h',
  ]);
  const removed = diff.split('\n').filter((l) => /^-(?!--)/.test(l)).map((l) => l.slice(1)).join('\n');
  assert.equal(removed.trim(), '', 'rien de retiré : le correctif ajoute un événement, il ne change aucun autre comportement');
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // L'événement et sa structure sont publics (VPXPlugin.h) : « 0 = en pause, 1 = reprise ».
  assert.ok(added.includes('#define VPXPI_EVT_ON_PLAY_STATE_CHANGED "OnPlayStateChanged"') && added.includes('} VPXPlayStateEvent;'));
  // VPX le diffuse aux deux endroits où la série 34 fige et relance les sons, et nulle part ailleurs : pas pour la pause du démarrage
  // (avant la première image, l'identifiant de message n'existe pas encore), dans l'ordre de SetPlayState (reprise puis pause).
  const resume = added.indexOf('VPXPlayStateEvent playState { 1 };');
  const pause = added.indexOf('VPXPlayStateEvent playState { 0 };');
  assert.ok(resume >= 0 && pause > resume, 'reprise puis pause, comme les sons de la table dans SetPlayState');
  assert.equal(added.split('BroadcastVPXMsg(m_onPlayStateChangedMsgId, &playState)').length - 1, 2, 'une diffusion à la pause, une à la reprise');
  assert.ok(added.includes('m_onPlayStateChangedMsgId = msgApi->GetMsgID(VPXPI_NAMESPACE, VPXPI_EVT_ON_PLAY_STATE_CHANGED);') && added.includes('msgApi->ReleaseMsgID(m_onPlayStateChangedMsgId);'));
  // Le plugin PuP s'abonne et se désabonne (jamais de rappel vers un gestionnaire détruit), puis lit l'état.
  assert.ok(added.includes('SubscribeMsg(m_endpointId, m_onPlayStateChangedId, OnPlayStateChanged, this)') && added.includes('UnsubscribeMsg(m_onPlayStateChangedId, OnPlayStateChanged, this)'));
  assert.ok(added.includes('m_sounds.SetPaused(static_cast<const VPXPlayStateEvent*>(msgData)->isPlaying == 0)'));
  // Pas de supposition sur la table : à la pause les flux de bille sont fermés (le son en file est jeté), la boucle ne met plus rien
  // en file, et à la reprise elle repart de maintenant avec les dernières valeurs, jusqu'à ce que le script envoie les siennes.
  assert.ok(added.includes('StopAudioStream(roll.streamId);') && added.includes('roll.queuedUntil = {};'));
  assert.match(added, /if \(m_paused\)\s*\{\s*m_pManager->RunLater\(kChunk, \[this, slot, generation\]\(\) \{ LoopBallRoll\(slot, generation\); \}\);\s*return;\s*\}/);
  // Le journal de VPX dit chaque pause et chaque reprise du plugin : c'est ce qu'on relit après un essai sur une borne.
  assert.ok(added.includes('"Sound bank {}: ball rolls playing={}", paused ? "paused" : "resumed"'));
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('34-pup-bille-qui-roule-figee-en-pause.patch'), doc + ' décrit le correctif');
});

test('série 27 : les variables globales du script lues pendant la partie, pour le score des tables sans ROM', () => {
  // 13/12/2026 : une table originale (Big Lebowski, The Matrix, Goonies…) ne gardait que le score entré à son tableau
  // d'honneur. VPX lit, sur le fil du script, les variables demandées par CYBERPINBALL_SCRIPT_VARS et écrit leurs valeurs
  // dans CYBERPINBALL_SCRIPT_VARS_OUT (script-score-watch.ts).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '27-variables-du-script.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
  assert.match(diff, /(Added|Modified) by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 27\)/);
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/core/ScriptVarsWatch.h', 'src/core/player.cpp']);
  const added = diff.split('\n').filter((l) => /^\+(?!\+\+)/.test(l)).map((l) => l.slice(1)).join('\n');
  // Les noms et le fichier des valeurs viennent de l'environnement, que l'application pose (vpx-env.ts).
  assert.ok(added.includes('_wgetenv(L"CYBERPINBALL_SCRIPT_VARS")'));
  assert.ok(added.includes('_wgetenv(L"CYBERPINBALL_SCRIPT_VARS_OUT")'));
  // Une lecture de propriété, jamais un appel : une Sub ou une Function n'est pas exécutée.
  assert.ok(added.includes('DISPATCH_PROPERTYGET'));
  assert.doesNotMatch(added, /DISPATCH_METHOD/);
  // Fichier remplacé d'un coup : l'application ne lit jamais un JSON à moitié écrit.
  assert.ok(added.includes('MOVEFILE_REPLACE_EXISTING'));
  // Lu pendant la partie depuis FireTimers (fil du script), puis une dernière fois avant l'arrêt du script.
  assert.ok(added.includes('if (mode == 0 && s_scriptVarsWatch && m_scriptInterpreter && s_scriptVarsWatch->Due(m_time_msec))'));
  assert.ok(added.includes('s_scriptVarsWatch->Poll(script, m_time_msec, true);'));
  const sorted = fs.readdirSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs')).filter((f) => f.endsWith('.patch')).sort();
  // La série 28 (fichier PuP endommagé) est développée en parallèle : le 27 est dans la série, pas forcément le dernier.
  assert.ok(sorted.includes('27-variables-du-script.patch'), 'correctif de la série 27 présent');
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('27-variables-du-script.patch'), doc + ' décrit le correctif');
});

test('série 15 : plugins DMDUtil et PinMAME sans image, son DCS dans la mémoire, rapport de plantage qui nomme les modules', () => {
  // 29 et 30/11/2026 : 0xC0000005 à plugin-dmdutil64.dll+0x48A0 (image DMD absente : F1, écran apparu en cours de
  // partie) et à pinmame64.dll+0x1FE9E8 (accélération du son DCS qui lisait hors mémoire). Le crash.txt de la 5436
  // écrivait « <Unknown?> » à chaque cadre : le module de chaque adresse y est maintenant.
  const vpxDir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs');
  const files = (dir: string, name: string) => fs.readFileSync(path.join(dir, name), 'utf8');
  const changed = (diff: string) => [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]);
  const dmd = files(vpxDir, '15-plugins-dmd-sans-image.patch');
  const report = files(vpxDir, '16-rapport-de-plantage-modules.patch');
  const pinmameDir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-pinmame');
  assert.deepEqual(fs.readdirSync(pinmameDir).sort(), ['01-dcs-volume-hors-memoire.patch', '02-wpc95-sorties-37-40.patch', '03-dcs-acceleration-saturation.patch']);
  const dcs = files(pinmameDir, '01-dcs-volume-hors-memoire.patch');
  for (const diff of [dmd, report, dcs]) {
    assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources');
    assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 15\)/);
  }
  // Seuls les plugins : ni flasher.cpp, ni textbox.cpp, ni UpscaleDMD, ni l'inspecteur, ni B2S.
  assert.deepEqual(changed(dmd), ['plugins/dmdutil/DMDUtilPlugin.cpp', 'plugins/pinmame/Controller.cpp']);
  assert.equal(dmd.match(/^\+.*frame\.frame == nullptr/gm)?.length, 3, 'UpdateThread, GetRawDmdPixels et GetRawDmdColoredPixels');
  assert.deepEqual(changed(report), ['src/utils/CrashHandler.cpp']);
  assert.match(report, /RtlVirtualUnwind/, 'la pile se déroule par les tables de x64');
  assert.match(report, /Fault site: /);
  assert.deepEqual(changed(dcs), ['src/cpu/adsp2100/adsp2100.c', 'src/wpc/wmssnd.c']);
  assert.match(dcs, /^\+#define DCS_SPEEDUP_DECLINED 0xffffffffu/m);
  assert.match(dcs, /^\+\s+if \(sped != DCS_SPEEDUP_DECLINED\)/m, 'le cœur ADSP-2100 exécute le code d’origine quand l’accélération est refusée');

  // Recette : les deux plugins compilés avec VPX, libpinmame à part ; chaque DLL comparée à l'officielle.
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /'--target', 'vpinball', 'PUPPlugin', 'DMDUtilPlugin', 'PinMAMEPlugin'/);
  assert.match(recette, /deliverPlugin\(vpxBuild, 'dmdutil', VPX_CORRIGE_DMDUTIL\)/);
  assert.match(recette, /deliverPlugin\(vpxBuild, 'pinmame', VPX_CORRIGE_PINMAME_PLUGIN\)/);
  assert.match(recette, /buildLibpinmame\(cmake, deps\);/);
  assert.match(recette, /BGFX_PATCHES, PINMAME_PATCHES,/, 'les correctifs de PinMAME font partie des entrées du certificat');
  assert.ok((recette.match(/replacementGaps\(/g)?.length ?? 0) >= 3, 'plugins et libpinmame comparés aux DLL officielles');
  const fabriquer = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.match(fabriquer, /'correctifs-pinmame'/);
  assert.match(fabriquer, /\[VPX_CORRIGE_PINMAME_PLUGIN, VPX_CORRIGE_PINMAME, 'LICENSE-pinmame'\]/, 'la DLL et sa licence partent avec l’application');
  const sources = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige-sources.mjs'), 'utf8');
  for (const dll of ['plugins/dmdutil/plugin-dmdutil64.dll', 'plugins/pinmame/plugin-pinmame64.dll', 'plugins/pinmame/pinmame64.dll'])
    assert.ok(sources.includes(dll), `les sources publiées nomment ${dll}`);
  assert.match(fs.readFileSync(path.join(REPO_ROOT, '.gitattributes'), 'utf8'), /^packages\/vpx-corrige\/correctifs-pinmame\/\*\.patch -text$/m);
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('`correctifs-pinmame/`'), `${doc} décrit le correctif`);

  // Posés avant chaque partie, l'officiel gardé à côté (.officiel) ; dmdutil64.dll reste celui de l'archive.
  const files15 = (corrige as unknown as { VPX_CORRIGE_FILES: string[] }).VPX_CORRIGE_FILES.map((f) => f.replace(/\\/g, '/'));
  for (const f of ['plugins/dmdutil/plugin-dmdutil64.dll', 'plugins/pinmame/plugin-pinmame64.dll', 'plugins/pinmame/pinmame64.dll'])
    assert.ok(files15.includes(f), `${f} est livré`);
  assert.ok(!files15.some((f) => f.endsWith('/dmdutil64.dll')), 'la bibliothèque dmdutil64.dll n’est pas remplacée');
});

test('série 6, bibliothèque DOF : posée à côté du plugin-dof64.dll officiel, qui n’est jamais touché', () => {
  // Rapports du 19/11 et du 23/11/2026 (bornes à DudesCab) : VPX plantait en se fermant, pendant le déchargement de DOF.
  const DOF = path.join('plugins', 'dof', 'dof64.dll');
  const PLUGIN = path.join('plugins', 'dof', 'plugin-dof64.dll');
  const { root, app, vpx } = setup();
  try {
    fs.mkdirSync(path.join(app, 'natif', 'vpx-corrige', 'plugins', 'dof'), { recursive: true });
    fs.writeFileSync(path.join(app, 'natif', 'vpx-corrige', DOF), Buffer.alloc(70, 6));
    fs.mkdirSync(path.join(vpx, 'plugins', 'dof'), { recursive: true });
    fs.writeFileSync(path.join(vpx, DOF), Buffer.alloc(60, 7));
    fs.writeFileSync(path.join(vpx, PLUGIN), Buffer.alloc(10, 8));
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'installed');
    assert.deepEqual(fs.readFileSync(path.join(vpx, DOF)), Buffer.alloc(70, 6));
    assert.deepEqual(fs.readdirSync(path.join(vpx, 'plugins', 'dof')).sort(), ['dof64.dll', 'dof64.dll.officiel', 'plugin-dof64.dll']);
    assert.deepEqual(fs.readFileSync(path.join(vpx, PLUGIN)), Buffer.alloc(10, 8), 'le plugin officiel charge la libdof corrigée telle quelle');
    const inPlace = (corrige as unknown as { vpxCorrigeInPlace(d: string, v: string | undefined, a: string): number | undefined }).vpxCorrigeInPlace;
    assert.equal(inPlace(vpx, corrige.VPX_CORRIGE_VERSION, app), (corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH);
    // « Remettre les fichiers d'origine » a remis l'officielle : la série n'est plus en place, et la partie suivante la repose.
    fs.writeFileSync(path.join(vpx, DOF), Buffer.alloc(60, 7));
    assert.equal(inPlace(vpx, corrige.VPX_CORRIGE_VERSION, app), undefined);
    assert.equal(corrige.installVpxCorrige(vpx, corrige.VPX_CORRIGE_VERSION, app), 'installed');
    assert.deepEqual(fs.readFileSync(path.join(vpx, `${DOF}.officiel`)), Buffer.alloc(60, 7));
    assert.equal(corrige.vpxCorrigeSizes(app, corrige.VPX_CORRIGE_VERSION)['plugins/dof/dof64.dll'], 70, 'la vérification des fichiers de VPX l’accepte');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('série 17 : plateau avant-arrière (Sound3D 6 et 7), le reste du son inchangé', () => {
  // 02/12/2026 : écran du playfield couché, ses deux haut-parleurs l'un côté joueur, l'autre côté fronton.
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '17-plateau-avant-arriere.patch'), 'utf8');
  assert.deepEqual([...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]), ['src/audio/AudioPlayer.h', 'src/audio/SoundPlayer.cpp', 'src/core/Settings_properties.inl']);
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 17\)/);
  assert.match(diff, /^\+\s+SNDCFG_SND3DLEFTATLOCKBAR = 6,$/m);
  assert.match(diff, /^\+\s+SNDCFG_SND3DRIGHTATLOCKBAR = 7$/m);
  // Les valeurs 0 à 5 gardent leur sens : aucune ligne de leur mixage retirée.
  const removed = diff.split('\n').filter((l) => l.startsWith('-') && !l.startsWith('---'));
  assert.deepEqual(removed.filter((l) => /SNDCFG_\w+ = \d/.test(l)), ['-   SNDCFG_SND3DSSF = 5'], 'les modes officiels gardent leur numéro (une virgule ajoutée au dernier)');
  assert.match(diff, /^\+\s+SNDCFG_SND3DSSF = 5,$/m);
  assert.doesNotMatch(diff, /@[a-z0-9-]+\.(com|org|net)/i, 'pas d’adresse électronique recopiée de l’amont');
  // L'application n'écrit 6 ou 7 qu'avec ce VPX en place (le VPX officiel rendrait le plateau muet).
  const audio = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'core', 'src', 'audio.ts'), 'utf8');
  assert.match(audio, /export const FRONT_REAR_VPX_PATCH = 17;/);
  const ini = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'vpx-ini.ts'), 'utf8');
  assert.match(ini, />= FRONT_REAR_VPX_PATCH;/);
});

test('série 16, libdof : fondus à la bonne vitesse, avertissements et erreurs au journal de VPX, banc à chaque construction', () => {
  // 02/12/2026 : un fondu de 600 ms durait 1,1 s sur toutes les cartes (alarme réenregistrée avancée deux fois), et le
  // journal de VPX ne disait rien des erreurs de libdof (DOF_LogLevel comparé comme s'il était rangé par gravité).
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-libdof');
  const fades = fs.readFileSync(path.join(dir, '03-alarmes-des-fondus.patch'), 'utf8');
  const log = fs.readFileSync(path.join(dir, '04-erreurs-au-journal.patch'), 'utf8');
  const changed = (diff: string) => [...diff.matchAll(/^diff --git a\/(\S+)/gm)].map((m) => m[1]);
  for (const diff of [fades, log]) {
    assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de libdof');
    assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 16\)/);
    assert.doesNotMatch(diff, /^diff --git a\/include\//m, 'aucun en-tête public de libdof touché');
    assert.doesNotMatch(diff, /@[a-z0-9-]+\.(com|org|net)/i, 'pas d’adresse électronique recopiée de l’amont');
  }
  assert.deepEqual(changed(fades), ['src/pinballsupport/AlarmHandler.cpp', 'src/pinballsupport/AlarmHandler.h']);
  assert.match(fades, /^\+.*m_nextIntervalAlarmId\+\+\);$/m, 'chaque enregistrement a son numéro');
  assert.match(fades, /^-\s+std::vector<size_t> toUpdateIndices;$/m, 'plus d’avance par position dans la liste');
  assert.deepEqual(changed(log), ['src/Logger.cpp']);
  assert.match(log, /^\+.*Severity\(logLevel\) < Severity\(pConfig->GetLogLevel\(\)\)/m, 'la gravité, pas le numéro du niveau');
  assert.match(log, /"Warning: %s"/, 'le plugin officiel n’écrit pas DOF_LogLevel_WARN : l’avertissement passe en INFO');

  // Le banc compile les fichiers corrigés et arrête la construction : à garder pour toute nouvelle version de libdof.
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /^ {2}checkLibdof\(cmake, src\);$/m);
  assert.match(recette, /run\(path\.join\(build, 'Release', 'banc-libdof\.exe'\)/);
  assert.match(recette, /PINMAME_PATCHES, LIBDOF_BENCH,/, 'le banc fait partie des entrées du certificat');
  const bench = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'banc-libdof', 'banc.cpp'), 'utf8');
  for (const piece of ['CheckFades(1)', 'CheckFades(2)', 'Warning: carte 2 absente', 'return failures ? 1 : 0;']) assert.ok(bench.includes(piece), `banc : ${piece}`);
  for (const doc of ['LISEZMOI.md', 'README.md'])
    assert.ok(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', doc), 'utf8').includes('`banc-libdof/`'), `${doc} décrit les correctifs`);
});

test('série 6 : correctifs de libdof (amont 0383246 et c79bcff), recette, fabrication, sources et diagnostic accordés', () => {
  const dir = path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-libdof');
  const patches = fs.readdirSync(dir).sort().slice(0, 2);
  assert.deepEqual(patches, ['01-dudescab-sans-second-arret.patch', '02-fils-de-sortie-attendus.patch']);
  const diffs = patches.map((p) => fs.readFileSync(path.join(dir, p), 'utf8'));
  for (const diff of diffs) {
    assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de libdof');
    assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 6\)/, 'le code modifié dit qui l’a modifié, et quand (GPL)');
    // Le plugin-dof64.dll officiel charge dof64.dll par l'interface de DOF.h : elle ne change pas.
    assert.doesNotMatch(diff, /^diff --git a\/include\//m, 'aucun en-tête public de libdof touché');
    assert.doesNotMatch(diff, /@[a-z0-9-]+\.(com|org|net)/i, 'pas d’adresse électronique recopiée de l’amont');
  }
  const added = (diff: string, marker: string) => diff.split('\n').filter((l) => l.startsWith(marker) && !l.startsWith(marker.repeat(3))).join('\n');
  assert.match(added(diffs[0]!, '-'), /DudesCab::~DudesCab\(\) \{ Finish\(\); \}/, 'le destructeur relançait Finish');
  assert.match(added(diffs[0]!, '+'), /DudesCab::~DudesCab\(\) \{ \}/);
  assert.match(added(diffs[0]!, '-'), /m_dev->AllOff\(\);/);
  assert.doesNotMatch(added(diffs[0]!, '+'), /AllOff/, 'plus d’AllOff après la vraie fermeture');
  assert.match(added(diffs[1]!, '-'), /m_updaterThread->detach\(\);/);
  assert.match(added(diffs[1]!, '+'), /m_updaterThread->join\(\);/);
  assert.doesNotMatch(added(diffs[1]!, '+'), /detach\(\)/);

  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /'--target', 'dof_shared'/);
  assert.match(recette, /replacementGaps\(path\.join\(dofDir, VPX_CORRIGE_DOF\), built\)/, 'exportations et dépendances comparées à l’officielle');
  assert.match(recette, /LIBDOF_PATCHES,/, 'les correctifs de libdof font partie des entrées du certificat');
  assert.match(recette, /path\.join\(out, 'plugins', 'dof', VPX_CORRIGE_DOF\)/, 'la DLL fait partie des sorties du certificat');
  const fabriquer = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.match(fabriquer, /\[VPX_CORRIGE_DOF, 'LICENSE-libdof'\]/, 'la DLL et sa licence partent avec l’application');
  assert.match(fabriquer, /\['correctifs', 'correctifs-libdof'[,\]]/);
  const sources = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige-sources.mjs'), 'utf8');
  for (const lib of ['libdof-', 'libusb-', 'libserialport-', 'hidapi-', 'libftdi-']) assert.ok(sources.includes(`'${lib}'`), `sources complètes : ${lib}`);
  assert.ok(sources.includes('plugins/dof/dof64.dll'), 'la release des sources nomme la DLL');
  assert.match(fs.readFileSync(path.join(REPO_ROOT, '.gitattributes'), 'utf8'), /^packages\/vpx-corrige\/correctifs-libdof\/\*\.patch -text$/m);

  const files = (corrige as unknown as { VPX_CORRIGE_FILES: string[] }).VPX_CORRIGE_FILES;
  assert.ok(files.includes('plugins/dof/dof64.dll'));
  assert.ok(!files.includes('plugins/dof/plugin-dof64.dll'), 'le plugin DOF reste l’officiel');
  // L'écran d'échec annonce la correction à partir de la série qui la livre : jamais d'une série pas encore livrée.
  const { DOF_UNLOAD_FIXED_IN } = require(path.join(REPO_ROOT, 'packages', 'core', 'dist', 'vpxfailure.js')) as { DOF_UNLOAD_FIXED_IN: number };
  assert.ok(DOF_UNLOAD_FIXED_IN <= (corrige as unknown as { VPX_CORRIGE_PATCH: number }).VPX_CORRIGE_PATCH);
});

test('correctif 05 : import POV sans éditeur et champs anciens vides protégés, banc natif avec conservation des réglages', () => {
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '05-pov-sans-editeur.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'les correctifs natifs gardent les fins de ligne LF');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2}/);
  assert.match(diff, /\+   if \(m_vpinball\)\n\+      m_vpinball->SetPropSel/, 'le lancement direct n’a aucun éditeur');
  assert.match(diff, /\+.*Importing POV settings:/, 'le prochain rapport identifie le fichier importé');
  const bench = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'banc-vpx-pov.mjs'), 'utf8');
  for (const scenario of ['without-pov', 'named-pov', 'automatic-pov', 'empty-legacy-fields', 'invalid-legacy-fields', 'valid-legacy-fields']) assert.ok(bench.includes(scenario));
  assert.match(bench, /assert\.equal\(number\(key\), expected/, 'le banc natif vérifie aussi les réglages numériques valides');
});

test('correctif 06 : NVIDIA 3D Vision en mode direct, Direct3D 11 et plein écran exclusif, repli côte à côte', () => {
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '06-nvidia-3d-vision.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Modified by Cyber Pinball, \d{4}-\d{2}-\d{2} \(patched Cyber Pinball 7\)/, 'le code modifié dit qui l’a modifié, et quand (GPL)');
  assert.match(diff, /\+PropBool\(Player, Stereo3DNvidiaDirect,[^\n]*, false\);/, 'désactivé par défaut : sans la clé, VPX rend comme la 5436');
  assert.match(diff, /NvAPI_Stereo_SetDriverMode/, 'mode direct demandé avant la création du device');
  assert.match(diff, /NvAPI_Stereo_SetActiveEye/, 'chaque œil présenté au pilote');
  assert.match(diff, /falling back to plain side by side rendering/, 'un échec garde une partie jouable');
  // Le front-end lit le bilan de la partie dans ces lignes (nvidia3dVisionOutcome).
  for (const line of ['direct mode requested', 'direct mode ready', 'stereo " << (activated ? "activated" : "not activated', 'stereo is disabled in the NVIDIA control panel']) assert.ok(diff.includes(line), line);
  const schema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'installer', 'vpx-settings', '10.8.1-5436.json'), 'utf8')) as { settings: { section: string; key: string }[] };
  assert.ok(schema.settings.some((s) => s.section === 'Player' && s.key === 'Stereo3DNvidiaDirect'), 'le schéma de la 5436 connaît le réglage');
});

test('construction : un dossier de sources par série de correctifs, une construction à la fois', () => {
  // 21/11/2026 : une publication groupée (série 1) et une branche (série 2) construisaient dans le même dossier de
  // sources ; chacune effaçait les sources de l'autre au milieu de sa compilation.
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /path\.join\(work, `src-\$\{VPX_BASE\.patch\}`\)/);
  assert.match(recette, /path\.join\(work, `vpx-build-\$\{VPX_BASE\.patch\}`\)/);
  assert.doesNotMatch(recette, /path\.join\(work, 'src'\)|path\.join\(work, 'vpx-build'\)/, 'plus de dossier de sources commun à toutes les séries');
  assert.match(recette, /return withBuildLock\(\(\) => buildLocked\(/, 'toute construction passe par le verrou');
  assert.match(recette, /flag: 'wx'/, 'verrou pris de façon exclusive');
});

test('publication : constructions natives reprises, VPX corrigé certifié repris sans attendre le verrou', () => {
  // 23/12/2026 : la fabrication effaçait tout build\ ; chaque publication recompilait les natifs de zéro et repassait
  // par la construction du VPX corrigé (sorties de build\vpx-corrige effacées : certificat jamais valable), souvent
  // derrière celle d'une autre session. Étape « Fichiers de l’application » : 36 à 68 min au lieu de quelques minutes.
  const fabriquer = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.doesNotMatch(fabriquer, /fs\.rmSync\(path\.join\(repo, 'build'\)/, 'build\\ n’est plus effacé en entier');
  assert.match(fabriquer, /fs\.rmSync\(stage, \{ recursive: true, force: true \}\)/, 'seul le contenu de l’application repart de zéro');
  for (const [nom, fn] of [['casque-vr', 'buildHeadset'], ['fp-son', 'buildFpSon'], ['unspike-vpxtool', 'buildVpxtool'], ['vision3d', 'buildVision3d'], ['dmdserver', 'buildDmdServer']]) {
    assert.match(fabriquer, new RegExp(`natif\\('${nom}', \\(\\) => ${fn}\\(`), `${fn} : dossier repris, nouvel essai de zéro en cas d’échec`);
  }
  const recette = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  assert.match(recette, /if \(!clean && !dofOnly && reusedBuild\(cmake\)\) return VPX_CORRIGE_EXE;\s*return withBuildLock\(/, 'compilation certifiée reprise avant le verrou');
  assert.match(recette, /const out = path\.join\(repo, 'build', 'vpx-corrige'\);/, 'le certificat relit build\\vpx-corrige, que la fabrication garde');
  // 28/12/2026 : un seul certificat par série, dans le dossier de compilation commun, récrit par chaque construction d'un
  // autre dossier (branche, version d'essai) ; la publication suivante attendait le verrou et reconstruisait.
  assert.match(recette, /const BUILD_CERTIFICATE = path\.join\(repo, 'build', 'vpx-corrige\.construit\.json'\);/, 'un certificat par dossier, hors des fichiers livrés');
  assert.doesNotMatch(recette, /path\.join\(vpxBuildDir\(\), 'construit\.json'\)/, 'plus de certificat commun à tous les dossiers');
  assert.match(recette, /return recipeFingerprint\(\[[\s\S]*?\], \[vpxCorrigeSrcDir\(\), libdofSrcDir\(\), pinmameSrcDir\(\)\]\);/, 'sources sans third-party\\, que chaque construction remplit de nouveau');
});

test('correctif 02 : « Fit Table » garde le haut de la table, réglages connus du schéma de la 5436 seulement', () => {
  // 21/11/2026 : sur un 16:9, « Fit Table » pouvait couper le fond du plateau (Attack from Mars : la soucoupe ; ViewSetup::SetWindowAutofit).
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs', '02-cadrage-garde-le-haut.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/, 'fins de ligne LF, comme les sources de VPX');
  assert.match(diff, /Cyber Pinball, \d{4}-\d{2}-\d{2}/, 'le code modifié dit qui l’a modifié, et quand (GPL)');
  assert.match(diff, /\+PropBool\(Player, CabinetAutofitKeepTop,[^\n]*, false\);/, 'désactivé par défaut : sans la clé, VPX cadre comme la 5436');
  assert.match(diff, /\+PropFloat\(Player, CabinetAutofitMaxStretch,[^\n]*0\.f, 0\.5f, 0\.f\);/);
  assert.match(diff, /\+\s+if \(const float fillScale = mSceneScaleX; settings\.GetPlayer_CabinetAutofitKeepTop\(\) && fillScale > 1\.f\)/, 'seulement dans « Fit Table » (sans étirement)');
  assert.match(diff, /mSceneScaleX = clamp\(fillScale, zoom, zoom \* \(1\.f \+ maxStretch\)\)/, 'étirement plafonné, jamais une table rétrécie en largeur');
  assert.match(diff, /placeVertically\(true\);/, 'les règles de VPX (pas de vide en haut, 5 % en bas au plus) gardent le dernier mot');
  assert.doesNotMatch(diff, /mViewportRotation =/, 'la rotation reste celle du cadrage automatique : le sens des tables est inchangé');
  // Le schéma de la 5436 (celle que remplace le VPX corrigé) connaît ces réglages ; celui de la 10.9 non.
  const schema = (v: string) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'installer', 'vpx-settings', `${v}.json`), 'utf8')) as { settings: { section: string; key: string }[] };
  const has = (v: string, key: string) => schema(v).settings.some((s) => s.section === 'Player' && s.key === key);
  assert.ok(has('10.8.1-5436', 'CabinetAutofitKeepTop') && has('10.8.1-5436', 'CabinetAutofitMaxStretch'));
  assert.ok(!has('10.9.0-7267', 'CabinetAutofitKeepTop'));
  const own = require(path.join(REPO_ROOT, 'packages', 'installer', 'dist', 'vpx-own-plugins.js')) as { patchedSettingsSource(dir: string): string };
  assert.match(own.patchedSettingsSource(path.join(REPO_ROOT, 'packages')), /^PropBool\(Player, CabinetAutofitKeepTop/m, 'le schéma lit les réglages dans les correctifs eux-mêmes');
});

test('fabrication : Cyber Pup se construit après VPX corrigé, dont il lit les sources', () => {
  // 28/12/2026 : au passage à la série 36, Cyber Pup cherchait src-36 avant que VPX corrigé l'ait créé, et le paquet échouait.
  const fabriquer = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'fabriquer.mjs'), 'utf8');
  const vpx = fabriquer.indexOf('buildVpxCorrige({');
  assert.ok(vpx > 0 && fabriquer.indexOf('buildCyberPup({') > vpx);
});

test('fabrication : aucune compilation ne réutilise un nœud MSBuild resté d’ailleurs', () => {
  // 13/12/2026 : un nœud MSBuild d'une autre compilation ne voyait pas pinmame-build-27 (MSB4025, chemin introuvable).
  const src = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'vpx-corrige.mjs'), 'utf8');
  const run = src.slice(src.indexOf('function run('), src.indexOf('\n}\n', src.indexOf('function run(')));
  assert.match(run, /MSBUILDDISABLENODEREUSE: '1'/);
  assert.match(run, /spawnSync\(cmd, args, \{ cwd, env,/);
});

test('série 32 : les fragments HID PWM et MX de la DudesCab tiennent dans 64 octets', () => {
  const diff = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'vpx-corrige', 'correctifs-libdof', '05-dudescab-hid-64.patch'), 'utf8');
  assert.doesNotMatch(diff, /\r/);
  const header = Number(/^\s+uint8_t bufferOffset = (\d+);/m.exec(diff)?.[1]);
  const payload = Number(/^\+\s+constexpr uint8_t partSize = (\d+);/m.exec(diff)?.[1]);
  assert.equal(header, 5);
  assert.equal(header + payload, 64);
  assert.match(diff, /data\.size\(\) \/ partSize\) \+ 1/);
  for (const [size, expected] of [[0, [5]], [58, [63]], [59, [64, 5]], [60, [64, 6]], [118, [64, 64, 5]]] as const) {
    const parts = Math.floor(size / payload) + 1;
    const reports: number[] = Array.from({ length: parts }, (_unused: unknown, i: number): number => header + Math.min(payload, size - i * payload));
    assert.deepEqual(reports, expected);
  }
});
