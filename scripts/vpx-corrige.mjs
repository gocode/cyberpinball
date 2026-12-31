// Construit le VPX corrigé de Cyber Pinball : VPinballX_BGFX64.exe et le plugin PuP de VPX 10.8.1-5436, avec les
// correctifs de packages/vpx-corrige/correctifs, et la bibliothèque DOF (plugins\dof\dof64.dll, libdof de la 5436) avec
// ceux de packages/vpx-corrige/correctifs-libdof ; bgfx, lié à l'exécutable, reçoit ceux de
// packages/vpx-corrige/correctifs-bgfx (voir son LISEZMOI). Depuis la série 15, les plugins DMDUtil et PinMAME sont
// aussi reconstruits (correctifs de packages/vpx-corrige/correctifs), et la bibliothèque PinMAME (plugins\pinmame\
// pinmame64.dll, libpinmame de la 5436) reçoit ceux de packages/vpx-corrige/correctifs-pinmame. Le plugin B2S les rejoint
// à la série 25 et le plugin Inspector à la série 31 (correctifs de packages/vpx-corrige/correctifs). Cyber Pinball les pose
// à la place de ceux de l'archive officielle (app/src/vpx-corrige.ts) ; les autres plugins et les bibliothèques
// restent ceux de la 5436.
//   node scripts/vpx-corrige.mjs            -> build\vpx-corrige\VPinballX_BGFX64.exe (et .pdb), plugins\pup\plugin-pup64.dll,
//                                              plugins\dof\dof64.dll, plugins\dmdutil\plugin-dmdutil64.dll,
//                                              plugins\b2s\plugin-b2s64.dll, plugins\inspector\plugin-inspector64.dll,
//                                              plugins\pinmame\plugin-pinmame64.dll et pinmame64.dll
//   node scripts/vpx-corrige.mjs --libdof   -> dof64.dll seule (sans certificat : la construction complète la refait)
//   node scripts/vpx-corrige.mjs --propre   -> repart de zéro (sources, dépendances et compilation)
// Demande CMake, les outils C++ de Visual Studio (Build Tools 2022), curl et tar (fournis par Windows). Les sources
// sont téléchargées une fois, au commit exact de la 5436 (et les dépendances à ceux de son platforms/config.sh) ;
// le dossier de travail est court (.cpvpx du profil, ou CYBERPINBALL_VPX_BUILD) : certains chemins de bgfx
// dépassent sinon la limite de MSBuild. Compter 20 à 40 minutes la première fois, quelques minutes ensuite.
// Un essai à la main (source modifiée, cmake --build) se fait dans une copie de src-<série> et un autre dossier de
// compilation. Fait dans ceux des publications, il est détecté (vpx-cache.mjs) : tout y repart de zéro.

import { spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { cmakePath } from './casque-vr.mjs';
import { ARCHIVES_DIR } from './miroir-composants.mjs';
import { compileFromKnownState, matchingBuild, preparedSources, recipeFingerprint, saveBuild, verifiedArchive } from './vpx-cache.mjs';
import { windowsTar } from './paquet-application.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { copyTree } = createRequire(import.meta.url)(path.join(repo, 'packages', 'core', 'dist', 'copytree.js'));
const { writeFileAtomic } = createRequire(import.meta.url)(path.join(repo, 'packages', 'core', 'dist', 'atomicwrite.js'));
export const VPX_CORRIGE_SOURCE = path.join(repo, 'packages', 'vpx-corrige');
const out = path.join(repo, 'build', 'vpx-corrige');
/**
 * Certificat de la dernière construction de CE dossier : ses fichiers livrés (build\vpx-corrige) ne sont qu'à lui, le
 * dossier de travail est commun à tous. Avant le 28/12/2026, un seul certificat par série, dans le dossier de
 * compilation commun : chaque construction d'un autre dossier (branche, version d'essai) le récrivait avec ses propres
 * binaires (MSVC ne refait jamais les mêmes octets), et la publication suivante attendait le verrou puis
 * reconstruisait des fichiers déjà bons (25 min pour la 0.3.1-essai.96). Hors de build\vpx-corrige : jamais livré.
 */
const BUILD_CERTIFICATE = path.join(repo, 'build', 'vpx-corrige.construit.json');
export const VPX_CORRIGE_EXE = path.join(out, 'VPinballX_BGFX64.exe');
/** Le plugin PuP corrigé, posé dans <VPX>\plugins\pup (build\vpx-corrige\plugins\pup, natif\vpx-corrige\plugins\pup). */
export const VPX_CORRIGE_PUP = 'plugin-pup64.dll';
/** La bibliothèque DOF corrigée (libdof), posée dans <VPX>\plugins\dof à côté du plugin-dof64.dll officiel. */
export const VPX_CORRIGE_DOF = 'dof64.dll';
/** Correctifs de libdof (série 6) : la recette les applique aux sources de la libdof de la 5436. */
export const LIBDOF_PATCHES = path.join(VPX_CORRIGE_SOURCE, 'correctifs-libdof');
/** Banc de libdof (série 16) : fondus et journal, essayés sur les sources corrigées à chaque construction. */
export const LIBDOF_BENCH = path.join(VPX_CORRIGE_SOURCE, 'banc-libdof');
/** Correctifs de bgfx (série 11) : la recette les applique au fork de bgfx de VPX, lié statiquement à l'exécutable. */
export const BGFX_PATCHES = path.join(VPX_CORRIGE_SOURCE, 'correctifs-bgfx');
/** Le plugin DMDUtil corrigé (série 15), posé dans <VPX>\plugins\dmdutil ; il charge le dmdutil64.dll officiel. */
export const VPX_CORRIGE_DMDUTIL = 'plugin-dmdutil64.dll';
/** Le plugin B2S corrigé (série 25), posé dans <VPX>\plugins\b2s : scores des tables sans ROM sur le backglass. */
export const VPX_CORRIGE_B2S = 'plugin-b2s64.dll';
/** Le plugin Inspector corrigé (série 31), posé dans <VPX>\plugins\inspector : /api/segs, les afficheurs à segments des tables à ROM. */
export const VPX_CORRIGE_INSPECTOR = 'plugin-inspector64.dll';
/** Le plugin PinMAME corrigé (série 15), posé dans <VPX>\plugins\pinmame. */
export const VPX_CORRIGE_PINMAME_PLUGIN = 'plugin-pinmame64.dll';
/** La bibliothèque PinMAME corrigée (série 15, libpinmame de la 5436), à côté du plugin PinMAME. */
export const VPX_CORRIGE_PINMAME = 'pinmame64.dll';
/** Correctifs de libpinmame (série 15) : la recette les applique aux sources de PinMAME de la 5436. */
export const PINMAME_PATCHES = path.join(VPX_CORRIGE_SOURCE, 'correctifs-pinmame');

/** Les correctifs .patch d'un dossier, dans l'ordre, et leur empreinte (repère de la dépendance qui les reçoit). */
function patchSet(dir) {
  const patches = fs.readdirSync(dir).filter((f) => f.endsWith('.patch')).sort();
  const hash = crypto.createHash('sha256');
  for (const p of patches) hash.update(fs.readFileSync(path.join(dir, p)));
  return { patches, key: hash.digest('hex').slice(0, 16) };
}

/**
 * La version corrigée : commit de la 5436, révision gardée (le format des tables, les plugins et les réglages en
 * dépendent). `patch` : numéro de la série de correctifs, nommée en anglais partout où elle se voit (« patched Cyber
 * Pinball 1 ») : version produit de l'exécutable, journal de VPX, release des sources, fiche technique.
 */
export const VPX_BASE = { commit: 'af26b2d9392b4c9ec3e3edff4bbd69562085a44c', revision: '5436', patch: 36 };
VPX_BASE.sha = `af26b2d93-patched-cyberpinball-${VPX_BASE.patch}`;

// Jamais dans %LOCALAPPDATA% : une application empaquetée (MSIX) en voit une copie privée, et le même dossier y avait deux
// contenus à moitié mêlés, sans verrou commun (14/12/2026, vpx-cache.mjs).
const work = process.env.CYBERPINBALL_VPX_BUILD ?? path.join(os.homedir(), '.cpvpx');
/** Le dossier de travail (téléchargements dans dl\, sources dans src-<série>\) : l'archive des sources le relit. */
export const vpxCorrigeWorkDir = () => work;
const GENERATOR = ['-G', 'Visual Studio 17 2022', '-A', 'x64'];

/** Sortie des outils : à l'écran (commande seule), ou gardée et montrée en cas d'échec (fabrication). */
let quietOutput = false;

function run(cmd, args, cwd, label) {
  if (!quietOutput) console.log(`> ${label}`);
  // Aucun nœud MSBuild réutilisé : un nœud resté d'une autre compilation (autre session, autre vue de %LOCALAPPDATA%)
  // ne voit pas les projets générés ici (« MSB4025 : impossible de trouver une partie du chemin », PinMAME 13/12/2026).
  const env = { ...process.env, MSBUILDDISABLENODEREUSE: '1' };
  const r = spawnSync(cmd, args, { cwd, env, stdio: quietOutput ? 'pipe' : 'inherit', encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) {
    if (quietOutput) console.log(`${r.stdout ?? ''}${r.stderr ?? ''}`.split(/\r?\n/).slice(-40).join('\n'));
    throw new Error(`${label} : échec (code ${r.status ?? r.error?.message})`);
  }
}

/** Télécharge `url` dans dl\ (une fois) et l'extrait dans `dest` ; renvoie le dossier extrait (unique sous-dossier). */
function fetchTarball(url, name, dest, exclude = []) {
  const dl = path.join(work, 'dl');
  fs.mkdirSync(dl, { recursive: true });
  const archive = path.join(dl, name);
  if (!fs.existsSync(archive)) {
    run('curl.exe', ['-sSfL', url, '-o', `${archive}.part`], dl, `téléchargement de ${name}`);
    fs.renameSync(`${archive}.part`, archive);
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  run(windowsTar(), ['-xzf', archive, '-C', dest, ...exclude.flatMap((e) => ['--exclude', e])], dest, `extraction de ${name}`);
  const [inner] = fs.readdirSync(dest);
  return path.join(dest, inner);
}

/** Remplace `from` par `to` dans un fichier, et vérifie qu'il y était (sinon la recette ne suit plus la source). */
function replaceIn(file, from, to) {
  const text = fs.readFileSync(file, 'utf8');
  if (!text.includes(from)) throw new Error(`${path.basename(file)} : « ${from} » introuvable`);
  fs.writeFileSync(file, text.split(from).join(to));
}

/** Les dépendances de l'exécutable seul (SDL3, FreeImage, bgfx, OpenXR), aux commits de platforms/config.sh. */
function readConfig(src) {
  const config = fs.readFileSync(path.join(src, 'platforms', 'config.sh'), 'utf8');
  const get = (k) => {
    const m = new RegExp(`^${k}=(\\S+)`, 'm').exec(config);
    if (!m) throw new Error(`platforms/config.sh : ${k} absent`);
    return m[1];
  };
  return {
    sdl: get('SDL_SHA'),
    sdlImage: get('SDL_IMAGE_SHA'),
    sdlTtf: get('SDL_TTF_SHA'),
    freeimage: get('FREEIMAGE_SHA'),
    bgfxCmake: get('BGFX_CMAKE_VERSION'),
    bgfx: get('BGFX_PATCH_SHA'),
    openxr: get('OPENXR_SHA'),
    ffmpeg: get('FFMPEG_SHA'),
    dmdutil: get('LIBDMDUTIL_SHA'),
    pinmame: get('PINMAME_SHA'),
    libdof: get('LIBDOF_SHA'),
  };
}

/** L'archive officielle de la 5436 (packages/installer/components.json) : ses DLL donnent les bibliothèques d'import. */
function officialArchive() {
  const manifest = JSON.parse(fs.readFileSync(path.join(repo, 'packages', 'installer', 'components.json'), 'utf8'));
  const found = manifest.components.find((c) => /\/vpinball\/vpinball\/releases\/download\/v10\.8\.1-5436-[^/]+\/[^/]+\.zip$/.test(c.url ?? ''));
  if (!found) throw new Error('components.json : archive officielle de VPX 10.8.1-5436 introuvable');
  return found;
}

/** dumpbin et lib des Build Tools (vswhere). */
function msvcTool(name) {
  const vswhere = path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe');
  const r = spawnSync(vswhere, ['-latest', '-products', '*', '-property', 'installationPath'], { encoding: 'utf8', windowsHide: true });
  const vs = r.stdout?.trim();
  if (!vs) throw new Error('Build Tools 2022 introuvables (vswhere)');
  const tools = path.join(vs, 'VC', 'Tools', 'MSVC');
  for (const version of fs.readdirSync(tools).sort().reverse()) {
    const exe = path.join(tools, version, 'bin', 'Hostx64', 'x64', name);
    if (fs.existsSync(exe)) return exe;
  }
  throw new Error(`${name} introuvable dans ${tools}`);
}

/** Les noms exportés par une DLL (dumpbin /exports), dans l'ordre de sa table. */
export function exportNames(dll) {
  const r = spawnSync(msvcTool('dumpbin.exe'), ['/exports', dll], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`dumpbin ${path.basename(dll)} : échec`);
  const names = [];
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = /^\s+\d+\s+[0-9A-F]+\s+[0-9A-F]{8}\s+(\S+)/.exec(line);
    if (m) names.push(m[1]);
  }
  return names;
}

/** Les DLL qu'une DLL charge (dumpbin /dependents), en minuscules. */
export function dependentNames(dll) {
  const r = spawnSync(msvcTool('dumpbin.exe'), ['/dependents', dll], { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`dumpbin ${path.basename(dll)} : échec`);
  return [...r.stdout.matchAll(/^\s+(\S+\.dll)\s*$/gim)].map((m) => m[1].toLowerCase());
}

/**
 * Une DLL reconstruite doit pouvoir remplacer l'officielle sans rien changer pour qui la charge : mêmes exportations
 * (plugin-dof64.dll, officiel, lie dof64.dll par ses noms décorés C++), et aucune bibliothèque que l'officielle ne
 * charge pas déjà (sinon elle manquerait sur la borne). Renvoie les écarts, vide si elle convient.
 */
export function replacementGaps(official, rebuilt) {
  const gaps = [];
  const want = new Set(exportNames(official));
  const got = new Set(exportNames(rebuilt));
  if (!want.size) gaps.push(`${path.basename(official)} officielle : aucune exportation lue`);
  for (const name of want) if (!got.has(name)) gaps.push(`exportation absente : ${name}`);
  for (const name of got) if (!want.has(name)) gaps.push(`exportation en plus : ${name}`);
  const loads = new Set(dependentNames(official));
  for (const name of dependentNames(rebuilt)) if (!loads.has(name)) gaps.push(`bibliothèque chargée en plus : ${name}`);
  return gaps;
}

/** Bibliothèque d'import d'une DLL (ses exportations, relevées par dumpbin), pour lier sans reconstruire la DLL. */
function importLibrary(dll, outLib) {
  const names = exportNames(dll);
  if (!names.length) throw new Error(`${path.basename(dll)} : aucune exportation`);
  const def = outLib.replace(/\.lib$/i, '.def');
  fs.writeFileSync(def, `LIBRARY ${path.basename(dll)}\r\nEXPORTS\r\n${names.map((n) => `  ${n}`).join('\r\n')}\r\n`);
  run(msvcTool('lib.exe'), ['/nologo', `/def:${def}`, '/machine:x64', `/out:${outLib}`], path.dirname(outLib), `bibliothèque d'import de ${path.basename(dll)}`);
}

/** Le projet Xcode de SDL_image et SDL_ttf : liens symboliques que Windows refuse d'extraire (exclus aussi par VPX). */
const XCODE = ['*/Xcode/*'];

/** Le dossier d'un plugin dans l'archive officielle extraite (`plugins\pup`, `plugins\dof`), reconnu à l'une de ses DLL. */
function officialPluginDir(name, dll) {
  const archive = officialArchive();
  const official = dependency('vpx-officiel', archive.url, (dir) => {
    const dl = path.join(work, 'dl');
    const { archiveName, downloadUrls } = createRequire(import.meta.url)(path.join(repo, 'packages', 'installer', 'dist', 'mirrors.js'));
    const zip = verifiedArchive({
      dest: path.join(dl, archiveName(archive)),
      sha256: archive.sha256,
      locals: [path.join(ARCHIVES_DIR, archiveName(archive))],
      urls: downloadUrls(archive),
      download: (url, file) => run('curl.exe', ['-sSfL', url, '-o', file], dl, 'téléchargement de VPX 10.8.1-5436 officiel'),
    });
    fs.mkdirSync(path.join(dir, 'x'), { recursive: true });
    run(windowsTar(), ['-xf', zip, '-C', path.join(dir, 'x')], dir, 'extraction de VPX 10.8.1-5436 officiel');
  });
  const found = (function find(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (e.name.toLowerCase() === name && fs.existsSync(path.join(p, dll))) return p;
      const deeper = find(p);
      if (deeper) return deeper;
    }
    return undefined;
  })(path.join(official, 'x'));
  if (!found) throw new Error(`archive officielle : plugins\\${name} introuvable`);
  return found;
}

/**
 * Ce que demande le plugin PuP (plugins\pup\plugin-pup64.dll, reconstruit pour 07-pup-amont-bdbccaf30.patch).
 * Ses bibliothèques restent celles de l'archive officielle : seuls leurs en-têtes sont téléchargés (SDL_image,
 * SDL_ttf, FFmpeg aux commits de platforms/config.sh, pupdmd.h au commit de libdmdutil), et les bibliothèques
 * d'import sont tirées des DLL de l'archive officielle.
 */
function pupPluginDependencies(src, deps, lib, inc) {
  const pupDir = officialPluginDir('pup', 'plugin-pup64.dll');
  for (const name of ['SDL3_image64', 'SDL3_ttf64', 'pupdmd64']) importLibrary(path.join(pupDir, `${name}.dll`), path.join(lib, `${name}.lib`));

  const headers = dependency('pup-entetes', `${deps.sdlImage}-${deps.sdlTtf}-${deps.ffmpeg}-${deps.dmdutil}-${deps.pinmame}`, (dir) => {
    const image = fetchTarball(`https://github.com/libsdl-org/SDL_image/archive/${deps.sdlImage}.tar.gz`, `SDL_image-${deps.sdlImage}.tar.gz`, path.join(dir, 'image'), XCODE);
    copy(path.join(image, 'include', 'SDL3_image'), path.join(dir, 'include', 'SDL3_image'));
    const ttf = fetchTarball(`https://github.com/libsdl-org/SDL_ttf/archive/${deps.sdlTtf}.tar.gz`, `SDL_ttf-${deps.sdlTtf}.tar.gz`, path.join(dir, 'ttf'), XCODE);
    copy(path.join(ttf, 'include', 'SDL3_ttf'), path.join(dir, 'include', 'SDL3_ttf'));
    const ffmpeg = fetchTarball(`https://github.com/FFmpeg/FFmpeg/archive/${deps.ffmpeg}.tar.gz`, `FFmpeg-${deps.ffmpeg}.tar.gz`, path.join(dir, 'ffmpeg'));
    for (const part of ['libavcodec', 'libavformat', 'libavutil', 'libswresample', 'libswscale']) copy(path.join(ffmpeg, part), path.join(dir, 'include', part));
    // Écrit par le configure de FFmpeg : x64 petit-boutiste, accès non alignés rapides.
    fs.writeFileSync(path.join(dir, 'include', 'libavutil', 'avconfig.h'), '#ifndef AVUTIL_AVCONFIG_H\n#define AVUTIL_AVCONFIG_H\n#define AV_HAVE_BIGENDIAN 0\n#define AV_HAVE_FAST_UNALIGNED 1\n#endif\n');
    const dmdutil = fetchTarball(`https://github.com/vpinball/libdmdutil/archive/${deps.dmdutil}.tar.gz`, `libdmdutil-${deps.dmdutil}.tar.gz`, path.join(dir, 'dmdutil'));
    const pupdmdSha = /^LIBPUPDMD_SHA=(\S+)/m.exec(fs.readFileSync(path.join(dmdutil, 'platforms', 'config.sh'), 'utf8'))?.[1];
    if (!pupdmdSha) throw new Error('libdmdutil : LIBPUPDMD_SHA absent');
    const pupdmd = fetchTarball(`https://github.com/ppuc/libpupdmd/archive/${pupdmdSha}.tar.gz`, `libpupdmd-${pupdmdSha}.tar.gz`, path.join(dir, 'pupdmd'));
    copy(path.join(pupdmd, 'src', 'pupdmd.h'), path.join(dir, 'include', 'pupdmd.h'));
    // PinMAMEPlugin.h (messages du plugin PinMAME, que le plugin PuP écoute), copié comme le fait platforms/windows-x64/external.sh.
    const pinmame = fetchTarball(`https://github.com/vbousquet/pinmame/archive/${deps.pinmame}.tar.gz`, `pinmame-${deps.pinmame}.tar.gz`, path.join(dir, 'pinmame'));
    for (const h of ['libpinmame.h', 'PinMAMEPlugin.h']) copy(path.join(pinmame, 'src', 'libpinmame', h), path.join(dir, 'include', 'pinmame', h));
    for (const sub of ['image', 'ttf', 'ffmpeg', 'dmdutil', 'pupdmd', 'pinmame']) fs.rmSync(path.join(dir, sub), { recursive: true, force: true });
  });
  for (const e of fs.readdirSync(path.join(headers, 'include'))) copy(path.join(headers, 'include', e), path.join(inc, e));
}

/** Les DLL de plugins\dof dont dof64.dll se sert, et le nom de leur bibliothèque d'import dans le CMakeLists de libdof. */
const LIBDOF_LINKS = [
  ['libusb64-1.0.dll', 'libusb64-1.0.lib'],
  ['libserialport64-0.dll', 'libserialport64.lib'],
  ['hidapi64.dll', 'hidapi64.lib'],
  ['libftdi164.dll', 'libftdi164.lib'],
];

const libdofSrcDir = () => path.join(work, `libdof-${VPX_BASE.patch}`);
const libdofBuildDir = () => path.join(work, `libdof-build-${VPX_BASE.patch}`);

/**
 * La bibliothèque DOF corrigée (série 6) : libdof au commit de la 5436 (LIBDOF_SHA de platforms/config.sh), avec les
 * correctifs de correctifs-libdof, compilée par MSVC comme le fait VPX (platforms/windows-x64/external.sh). Ses
 * dépendances (libusb, libserialport, hidapi, libftdi, construites par VPX avec MSYS2) restent les DLL de l'archive
 * officielle : seuls leurs en-têtes sont téléchargés, aux commits du platforms/config.sh de libdof, et les
 * bibliothèques d'import sont tirées des DLL officielles. include/DOF/DOF.h n'est pas touché : le plugin-dof64.dll
 * officiel la charge telle quelle, ce que vérifie replacementGaps.
 */
function buildLibdof(cmake, deps) {
  const patches = fs.readdirSync(LIBDOF_PATCHES).filter((f) => f.endsWith('.patch')).sort();
  if (!patches.length) throw new Error('libdof : aucun correctif dans correctifs-libdof');
  const patchKey = crypto.createHash('sha256');
  for (const p of patches) patchKey.update(fs.readFileSync(path.join(LIBDOF_PATCHES, p)));
  const key = `${deps.libdof}-${patchKey.digest('hex').slice(0, 16)}`;
  const src = libdofSrcDir();
  preparedSources({ src, key, buildDir: libdofBuildDir(), label: 'libdof', prepare: () => {
    const scratch = `${src}-x`;
    const extracted = fetchTarball(`https://github.com/vpinball/libdof/archive/${deps.libdof}.tar.gz`, `libdof-${deps.libdof}.tar.gz`, scratch);
    fs.rmSync(src, { recursive: true, force: true });
    fs.renameSync(extracted, src);
    fs.rmSync(scratch, { recursive: true, force: true });
    for (const p of patches) run('git', ['apply', '--whitespace=nowarn', path.join(LIBDOF_PATCHES, p)], src, `libdof : correctif ${p}`);
  } });

  const config = fs.readFileSync(path.join(src, 'platforms', 'config.sh'), 'utf8');
  const sha = (k) => {
    const m = new RegExp(`^${k}=(\\S+)`, 'm').exec(config);
    if (!m) throw new Error(`libdof platforms/config.sh : ${k} absent`);
    return m[1];
  };
  const ext = { usb: sha('LIBUSB_SHA'), serial: sha('LIBSERIALPORT_SHA'), hid: sha('HIDAPI_SHA'), ftdi: sha('LIBFTDI_SHA') };
  const headers = dependency('libdof-entetes', `${ext.usb}-${ext.serial}-${ext.hid}-${ext.ftdi}`, (dir) => {
    // README.md de libusb : lien symbolique vers README, que Windows refuse d'extraire.
    const usb = fetchTarball(`https://github.com/libusb/libusb/archive/${ext.usb}.tar.gz`, `libusb-${ext.usb}.tar.gz`, path.join(dir, 'usb'), ['*/README.md']);
    copy(path.join(usb, 'libusb', 'libusb.h'), path.join(dir, 'include', 'libusb-1.0', 'libusb.h'));
    const serial = fetchTarball(`https://github.com/sigrokproject/libserialport/archive/${ext.serial}.tar.gz`, `libserialport-${ext.serial}.tar.gz`, path.join(dir, 'serial'));
    copy(path.join(serial, 'libserialport.h'), path.join(dir, 'include', 'libserialport.h'));
    const hid = fetchTarball(`https://github.com/libusb/hidapi/archive/${ext.hid}.tar.gz`, `hidapi-${ext.hid}.tar.gz`, path.join(dir, 'hid'));
    copy(path.join(hid, 'hidapi'), path.join(dir, 'include', 'hidapi'));
    const ftdi = fetchTarball(`https://github.com/jsm174/libftdi/archive/${ext.ftdi}.tar.gz`, `libftdi-${ext.ftdi}.tar.gz`, path.join(dir, 'ftdi'));
    copy(path.join(ftdi, 'src', 'ftdi.h'), path.join(dir, 'include', 'libftdi1', 'ftdi.h'));
    for (const sub of ['usb', 'serial', 'hid', 'ftdi']) fs.rmSync(path.join(dir, sub), { recursive: true, force: true });
  });
  const inc = path.join(src, 'third-party', 'include');
  for (const e of fs.readdirSync(path.join(headers, 'include'))) copy(path.join(headers, 'include', e), path.join(inc, e));

  const dofDir = officialPluginDir('dof', VPX_CORRIGE_DOF);
  const lib = path.join(src, 'third-party', 'build-libs', 'win', 'x64');
  fs.mkdirSync(lib, { recursive: true });
  for (const [dll, name] of LIBDOF_LINKS) importLibrary(path.join(dofDir, dll), path.join(lib, name));

  checkLibdof(cmake, src);

  const build = libdofBuildDir();
  compileFromKnownState(build, 'libdof', () => {
    run(cmake, ['-S', src, '-B', build, ...GENERATOR, '-DPLATFORM=win', '-DARCH=x64', '-DBUILD_SHARED=ON', '-DBUILD_STATIC=OFF', '-DPOST_BUILD_COPY_EXT_LIBS=OFF'], src, 'libdof : configuration');
    run(cmake, ['--build', build, '--config', 'Release', '--target', 'dof_shared', '--parallel'], src, 'libdof : compilation');
  });
  const built = path.join(build, 'Release', VPX_CORRIGE_DOF);
  if (!fs.existsSync(built)) throw new Error(`libdof : ${VPX_CORRIGE_DOF} introuvable après la compilation (${built})`);
  const gaps = replacementGaps(path.join(dofDir, VPX_CORRIGE_DOF), built);
  if (gaps.length) throw new Error(`libdof : ${VPX_CORRIGE_DOF} ne peut pas remplacer l'officielle (${gaps.slice(0, 8).join(' ; ')}${gaps.length > 8 ? ` ; et ${gaps.length - 8} autres` : ''})`);
  fs.mkdirSync(path.join(out, 'plugins', 'dof'), { recursive: true });
  fs.copyFileSync(built, path.join(out, 'plugins', 'dof', VPX_CORRIGE_DOF));
  // La licence de libdof voyage avec sa DLL.
  fs.copyFileSync(path.join(src, 'LICENSE'), path.join(out, 'plugins', 'dof', 'LICENSE-libdof'));
  return path.join(out, 'plugins', 'dof', VPX_CORRIGE_DOF);
}

/**
 * Le banc de libdof (série 16, packages/vpx-corrige/banc-libdof) : AlarmHandler.cpp, Logger.cpp et Config.cpp corrigés,
 * compilés à part. Un fondu qui traîne ou une erreur qui n'arrive pas au journal arrête la construction.
 */
function checkLibdof(cmake, src) {
  const build = `${libdofBuildDir()}-banc`;
  fs.rmSync(build, { recursive: true, force: true });
  run(cmake, ['-S', LIBDOF_BENCH, '-B', build, ...GENERATOR, `-DLIBDOF_SRC=${src.split(path.sep).join('/')}`], src, 'libdof : banc, configuration');
  run(cmake, ['--build', build, '--config', 'Release'], src, 'libdof : banc, compilation');
  run(path.join(build, 'Release', 'banc-libdof.exe'), [], build, 'libdof : banc (fondus et journal)');
}

/**
 * Ce que demandent les plugins DMDUtil et PinMAME (série 15). Leurs bibliothèques d'import sont tirées des DLL
 * officielles (dmdutil64.dll reste celle de l'archive ; pinmame64.dll reconstruite a les mêmes exportations, ce que
 * vérifie replacementGaps). Les en-têtes de DMDUtil viennent de libdmdutil au commit de la 5436 ; ceux de PinMAME sont
 * déjà posés par pupPluginDependencies.
 */
function dmdPluginDependencies(deps, lib, inc) {
  importLibrary(path.join(officialPluginDir('dmdutil', 'dmdutil64.dll'), 'dmdutil64.dll'), path.join(lib, 'dmdutil64.lib'));
  importLibrary(path.join(officialPluginDir('pinmame', VPX_CORRIGE_PINMAME), VPX_CORRIGE_PINMAME), path.join(lib, 'pinmame64.lib'));
  const headers = dependency('dmd-entetes', deps.dmdutil, (dir) => {
    const dmdutil = fetchTarball(`https://github.com/vpinball/libdmdutil/archive/${deps.dmdutil}.tar.gz`, `libdmdutil-${deps.dmdutil}.tar.gz`, path.join(dir, 'dmdutil'));
    copy(path.join(dmdutil, 'include', 'DMDUtil'), path.join(dir, 'include', 'DMDUtil'));
    fs.rmSync(path.join(dir, 'dmdutil'), { recursive: true, force: true });
  });
  copy(path.join(headers, 'include', 'DMDUtil'), path.join(inc, 'DMDUtil'));
}

/** Copie un plugin compilé (<build>\Release\plugins\<nom>) vers la sortie, s'il peut remplacer l'officiel. */
function deliverPlugin(vpxBuild, name, dll) {
  const built = path.join(vpxBuild, 'Release', 'plugins', name, dll);
  if (!fs.existsSync(built)) throw new Error(`plugin ${name} introuvable après la compilation (${built})`);
  const gaps = replacementGaps(path.join(officialPluginDir(name, dll), dll), built);
  if (gaps.length) throw new Error(`${dll} ne peut pas remplacer l'officiel (${gaps.slice(0, 8).join(' ; ')}${gaps.length > 8 ? ` ; et ${gaps.length - 8} autres` : ''})`);
  fs.mkdirSync(path.join(out, 'plugins', name), { recursive: true });
  fs.copyFileSync(built, path.join(out, 'plugins', name, dll));
}

const pinmameSrcDir = () => path.join(work, `pinmame-${VPX_BASE.patch}`);
const pinmameBuildDir = () => path.join(work, `pinmame-build-${VPX_BASE.patch}`);

/**
 * La bibliothèque PinMAME corrigée (série 15) : libpinmame au commit de la 5436 (PINMAME_SHA de platforms/config.sh),
 * avec les correctifs de correctifs-pinmame, compilée par MSVC comme le fait VPX (platforms/windows-x64/external.sh :
 * cmake/libpinmame/CMakeLists.txt copié à la racine, bibliothèque partagée seule). Toutes ses dépendances sont dans
 * l'archive (ext\). Elle doit avoir les exportations et les bibliothèques chargées de l'officielle.
 */
function buildLibpinmame(cmake, deps) {
  const patchesSet = patchSet(PINMAME_PATCHES);
  if (!patchesSet.patches.length) throw new Error('PinMAME : aucun correctif dans correctifs-pinmame');
  const key = `${deps.pinmame}-${patchesSet.key}`;
  const src = pinmameSrcDir();
  preparedSources({ src, key, buildDir: pinmameBuildDir(), label: 'PinMAME', prepare: () => {
    const scratch = `${src}-x`;
    const extracted = fetchTarball(`https://github.com/vbousquet/pinmame/archive/${deps.pinmame}.tar.gz`, `pinmame-${deps.pinmame}.tar.gz`, scratch);
    fs.rmSync(src, { recursive: true, force: true });
    fs.renameSync(extracted, src);
    fs.rmSync(scratch, { recursive: true, force: true });
    for (const p of patchesSet.patches) run('git', ['apply', '--whitespace=nowarn', path.join(PINMAME_PATCHES, p)], src, `PinMAME : correctif ${p}`);
    fs.copyFileSync(path.join(src, 'cmake', 'libpinmame', 'CMakeLists.txt'), path.join(src, 'CMakeLists.txt'));
  } });
  const build = pinmameBuildDir();
  compileFromKnownState(build, 'PinMAME', () => {
    run(cmake, ['-S', src, '-B', build, ...GENERATOR, '-DPLATFORM=win', '-DARCH=x64', '-DBUILD_SHARED=ON', '-DBUILD_STATIC=OFF'], src, 'PinMAME : configuration');
    run(cmake, ['--build', build, '--config', 'Release', '--target', 'pinmame_shared', '--parallel'], src, 'PinMAME : compilation');
  });
  const built = path.join(build, 'Release', VPX_CORRIGE_PINMAME);
  if (!fs.existsSync(built)) throw new Error(`PinMAME : ${VPX_CORRIGE_PINMAME} introuvable après la compilation (${built})`);
  const official = path.join(officialPluginDir('pinmame', VPX_CORRIGE_PINMAME), VPX_CORRIGE_PINMAME);
  const gaps = replacementGaps(official, built);
  if (gaps.length) throw new Error(`PinMAME : ${VPX_CORRIGE_PINMAME} ne peut pas remplacer l'officielle (${gaps.slice(0, 8).join(' ; ')}${gaps.length > 8 ? ` ; et ${gaps.length - 8} autres` : ''})`);
  fs.mkdirSync(path.join(out, 'plugins', 'pinmame'), { recursive: true });
  fs.copyFileSync(built, path.join(out, 'plugins', 'pinmame', VPX_CORRIGE_PINMAME));
  // La licence de PinMAME voyage avec sa DLL.
  fs.copyFileSync(path.join(src, 'LICENSE'), path.join(out, 'plugins', 'pinmame', 'LICENSE-pinmame'));
  return path.join(out, 'plugins', 'pinmame', VPX_CORRIGE_PINMAME);
}

/** Construit une dépendance si son repère (cache.txt) ne correspond pas. */
function dependency(name, key, build) {
  const dir = path.join(work, 'ext', name);
  const stamp = path.join(dir, 'cache.txt');
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === key) return dir;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  build(dir);
  fs.writeFileSync(stamp, key);
  return dir;
}

/** Copie d'un fichier, ou d'un dossier par copyTree (packages/core/src/copytree.ts : chemins accentués). */
function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (fs.statSync(from).isDirectory()) copyTree(from, to);
  else fs.copyFileSync(from, to);
}

/**
 * Sources et compilation de VPX : un dossier par série de correctifs (src-2, vpx-build-2). Le 21/11/2026, une
 * publication groupée (série 1, depuis le dossier principal) et une branche (série 2) construisaient dans le même
 * src : chacune effaçait les sources de l'autre au milieu de sa compilation. Les téléchargements (dl) et les
 * dépendances (ext) restent communs, sous le verrou de construction.
 */
export const vpxCorrigeSrcDir = () => path.join(work, `src-${VPX_BASE.patch}`);

/** Les sources de shaders BGFX (chemins relatifs à src/shaders/bgfx) que des correctifs modifient. */
export function patchedShaderSources(patchTexts) {
  const touched = new Set();
  for (const text of patchTexts) for (const m of text.matchAll(/^\+\+\+ b\/src\/shaders\/bgfx\/(\S+)/gm)) touched.add(m[1]);
  return [...touched].sort();
}

/**
 * Les groupes de shaders.ps1 (drapeaux $gen_<groupe>, un en-tête src/shaders/bgfx_<groupe>.h chacun) à recompiler
 * pour des sources modifiées : ceux qui compilent un des fichiers, et tous si un fichier inclus (.sh, .hlsl,
 * varying.def.sc) a changé. Un fichier qu'aucun groupe ne compile est une erreur : son changement n'aurait aucun effet.
 */
export function shaderGroupsToRebuild(script, touched) {
  const groups = new Map();
  let current = null;
  for (const line of script.split(/\r?\n/)) {
    const flag = line.match(/^\$gen_(\w+)\s*=/);
    if (flag) groups.set(flag[1], new Set());
    const open = line.match(/^\s*if\s*\(\$gen_(\w+)\)/);
    if (open) current = open[1];
    for (const m of line.matchAll(/Process-Shader\s+"([^"]+)"/g)) if (current) groups.get(current)?.add(m[1]);
  }
  if (touched.some((f) => !/\.(sc|fs)$/.test(f) || f === 'varying.def.sc')) return [...groups.keys()];
  const chosen = [...groups].filter(([, files]) => touched.some((f) => files.has(f))).map(([name]) => name);
  const orphan = touched.filter((f) => ![...groups.values()].some((files) => files.has(f)));
  if (orphan.length) throw new Error(`shaders : ${orphan.join(', ')} n’est compilé par aucun groupe de shaders.ps1`);
  return chosen;
}

/** Le dossier x64 du SDK Windows le plus récent qui a le compilateur DXC et son signataire (dxil.dll). */
function windowsSdkDxc() {
  const kits = path.join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Windows Kits', '10', 'bin');
  const versions = fs.existsSync(kits) ? fs.readdirSync(kits).filter((v) => /^\d+(\.\d+)+$/.test(v)) : [];
  versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse();
  for (const v of versions) {
    const dir = path.join(kits, v, 'x64');
    if (['dxcompiler.dll', 'dxil.dll'].every((dll) => fs.existsSync(path.join(dir, dll)))) return dir;
  }
  throw new Error(`shaders : compilateur DXC (dxcompiler.dll et dxil.dll) introuvable dans ${kits} : installer le SDK Windows des Build Tools 2022`);
}

/**
 * Les shaders BGFX de VPX sont livrés compilés (src/shaders/bgfx_<groupe>.h, produits par shaders.ps1 et le shaderc.exe
 * des sources) : un correctif qui touche un shader n'a d'effet qu'une fois son en-tête recompilé. Seuls les groupes
 * touchés le sont, par le script officiel (même shaderc, mêmes options) ; les autres en-têtes restent ceux de la 5436.
 */
function rebuildShaders(src, patchFiles) {
  const touched = patchedShaderSources(patchFiles.map((p) => fs.readFileSync(p, 'utf8')));
  if (!touched.length) return;
  const dir = path.join(src, 'src', 'shaders', 'bgfx');
  const script = fs.readFileSync(path.join(dir, 'shaders.ps1'), 'utf8');
  const groups = shaderGroupsToRebuild(script, touched);
  const only = script.replace(/^\$gen_(\w+)(\s*)=\s*\$(true|false)/gm, (_, name, sp) => `$gen_${name}${sp}= $${groups.includes(name) ? 'true' : 'false'}`);
  const runner = path.join(dir, 'cyberpinball-shaders.ps1');
  fs.writeFileSync(runner, only);
  // La cible Direct3D 12 (DXIL) demande le compilateur DXC, que les sources de VPX ne fournissent pas : celui du SDK
  // Windows (installé avec les Build Tools), dxil.dll compris pour signer le code. Les autres cibles en sont
  // indépendantes (reproduites à l'octet près : voir LISEZMOI).
  const dxc = windowsSdkDxc();
  for (const dll of ['dxcompiler.dll', 'dxil.dll']) fs.copyFileSync(path.join(dxc, dll), path.join(dir, dll));
  const before = new Map(groups.map((g) => [g, path.join(src, 'src', 'shaders', `bgfx_${g}.h`)]));
  for (const header of before.values()) fs.rmSync(header, { force: true });
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', runner], { cwd: dir, encoding: 'utf8', windowsHide: true, maxBuffer: 64 << 20 });
  for (const leftover of [runner, path.join(dir, 'dxcompiler.dll'), path.join(dir, 'dxil.dll')]) fs.rmSync(leftover, { force: true });
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  // shaders.ps1 ne regarde pas le code de sortie de shaderc : une erreur de compilation se lit dans sa sortie.
  const failure = output.split(/\r?\n/).find((l) => /error|failed|cannot find|impossible|introuvable/i.test(l));
  if (r.status !== 0 || failure) throw new Error(`shaders (${groups.join(', ')}) : ${failure ?? `code ${r.status}`}`);
  for (const [group, header] of before) {
    const text = fs.existsSync(header) ? fs.readFileSync(header, 'utf8') : '';
    if (!text.includes('BGFX_EMBEDDED_SHADER(')) throw new Error(`shaders : bgfx_${group}.h vide après la compilation`);
  }
  if (!quietOutput) console.log(`VPX corrigé : shaders recompilés (${groups.join(', ')}) pour ${touched.join(', ')}`);
}
const vpxBuildDir = () => path.join(work, `vpx-build-${VPX_BASE.patch}`);

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
};

/**
 * Une construction à la fois dans le dossier de travail (commun aux worktrees et au dossier principal) : la suivante
 * attend (fabrication d'une publication, branche qui construit). Le verrou d'un processus disparu est repris.
 */
function withBuildLock(fn) {
  fs.mkdirSync(work, { recursive: true });
  const lock = path.join(work, 'construction.verrou');
  let announced = false;
  for (;;) {
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const holder = Number(fs.readFileSync(lock, 'utf8').trim());
      if (!holder || !alive(holder)) {
        fs.rmSync(lock, { force: true });
        continue;
      }
      if (!announced) console.log(`VPX corrigé : une autre construction est en cours (processus ${holder}), attente de sa fin…`);
      announced = true;
      sleep(5000);
    }
  }
  try {
    return fn();
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

export function buildVpxCorrige({ clean = false, quiet = false, dofOnly = false } = {}) {
  quietOutput = quiet;
  const cmake = cmakePath();
  if (!cmake) throw new Error('CMake absent (winget install Kitware.CMake).');
  // Compilation déjà certifiée : reprise sans le verrou. Avant le 23/12/2026, une publication sans rien à recompiler
  // attendait la fin de la construction d'une autre série (branche, banc), jusqu'à 40 min. Le certificat n'est écrit
  // qu'après une construction finie : s'il répond aux entrées et aux sorties lues ici, elles en sont le résultat.
  if (!clean && !dofOnly && reusedBuild(cmake)) return VPX_CORRIGE_EXE;
  return withBuildLock(() => buildLocked(cmake, clean, dofOnly));
}

/** Vrai si la dernière construction certifiée répond aux sources et aux fichiers livrés d'ici (message dit). */
function reusedBuild(cmake) {
  try {
    if (!fs.existsSync(BUILD_CERTIFICATE) || !matchingBuild(BUILD_CERTIFICATE, buildInputs(cmake), builtOutputs())) return false;
  } catch {
    // Une entrée absente ou invalide impose de repasser par la construction.
    return false;
  }
  console.log('VPX corrigé : exécutable, plugins (PuP, DMDUtil, PinMAME, B2S, Inspector) et bibliothèques (DOF, PinMAME) vérifiés, compilation réutilisée.');
  return true;
}

/** Les fichiers construits, que le certificat couvre (et que la fabrication livre). */
const builtOutputs = () => [
  VPX_CORRIGE_EXE,
  path.join(out, 'plugins', 'pup', VPX_CORRIGE_PUP),
  path.join(out, 'plugins', 'dof', VPX_CORRIGE_DOF),
  path.join(out, 'plugins', 'dof', 'LICENSE-libdof'),
  path.join(out, 'plugins', 'dmdutil', VPX_CORRIGE_DMDUTIL),
  path.join(out, 'plugins', 'b2s', VPX_CORRIGE_B2S),
  path.join(out, 'plugins', 'inspector', VPX_CORRIGE_INSPECTOR),
  path.join(out, 'plugins', 'pinmame', VPX_CORRIGE_PINMAME_PLUGIN),
  path.join(out, 'plugins', 'pinmame', VPX_CORRIGE_PINMAME),
  path.join(out, 'plugins', 'pinmame', 'LICENSE-pinmame'),
  path.join(out, 'LICENSE'),
];

function buildInputs(cmake) {
  const located = spawnSync('where.exe', [cmake], { encoding: 'utf8', windowsHide: true });
  const cmakeExe = path.isAbsolute(cmake) ? cmake : located.stdout?.trim().split(/\r?\n/)[0];
  if (!cmakeExe) throw new Error('CMake : chemin de l’outil introuvable');
  return recipeFingerprint([
    fileURLToPath(import.meta.url), path.join(repo, 'scripts', 'vpx-cache.mjs'),
    path.join(repo, 'scripts', 'casque-vr.mjs'),
    path.join(VPX_CORRIGE_SOURCE, 'correctifs'), LIBDOF_PATCHES, BGFX_PATCHES, PINMAME_PATCHES, LIBDOF_BENCH,
    path.join(repo, 'packages', 'installer', 'components.json'),
    path.join(vpxBuildDir(), 'CMakeCache.txt'), cmakeExe,
    path.join(libdofBuildDir(), 'CMakeCache.txt'),
    path.join(pinmameBuildDir(), 'CMakeCache.txt'),
    // cl.exe charge notamment c1xx.dll et c2.dll : le pilote seul ne décrit pas le compilateur.
    path.dirname(msvcTool('cl.exe')),
    // Les sources préparées, sans third-party\ que chaque construction remplit de nouveau (recipeFingerprint).
  ], [vpxCorrigeSrcDir(), libdofSrcDir(), pinmameSrcDir()]);
}

function buildLocked(cmake, clean, dofOnly) {
  const certificate = BUILD_CERTIFICATE;
  const outputs = builtOutputs();
  // Relu sous le verrou : une construction de ce même dossier, qu'on attendait, a pu certifier ces mêmes sources.
  if (!clean && !dofOnly && reusedBuild(cmake)) return VPX_CORRIGE_EXE;
  if (clean) {
    for (const dir of [vpxCorrigeSrcDir(), vpxBuildDir(), libdofSrcDir(), libdofBuildDir(), pinmameSrcDir(), pinmameBuildDir()]) fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.rmSync(certificate, { force: true });
  if (clean) for (const shared of ['dl', 'ext']) fs.rmSync(path.join(work, shared), { recursive: true, force: true });

  // Sources de la 5436, puis les correctifs, puis la version (comme le workflow de VPX : 9999 et « unknown »).
  const patches = fs.readdirSync(path.join(VPX_CORRIGE_SOURCE, 'correctifs')).filter((f) => f.endsWith('.patch')).sort();
  const patchKey = crypto.createHash('sha256');
  for (const p of patches) patchKey.update(fs.readFileSync(path.join(VPX_CORRIGE_SOURCE, 'correctifs', p)));
  const srcKey = `${VPX_BASE.commit}-${VPX_BASE.sha}-${patchKey.digest('hex').slice(0, 16)}`;
  const src = vpxCorrigeSrcDir();
  preparedSources({ src, key: srcKey, buildDir: vpxBuildDir(), label: 'VPX', prepare: () => {
    const scratch = `${src}-x`;
    const extracted = fetchTarball(`https://github.com/vpinball/vpinball/archive/${VPX_BASE.commit}.tar.gz`, `vpinball-${VPX_BASE.commit}.tar.gz`, scratch);
    fs.rmSync(src, { recursive: true, force: true });
    fs.renameSync(extracted, src);
    fs.rmSync(scratch, { recursive: true, force: true });
    for (const p of patches) run('git', ['apply', '--whitespace=nowarn', path.join(VPX_CORRIGE_SOURCE, 'correctifs', p)], src, `correctif ${p}`);
    rebuildShaders(src, patches.map((p) => path.join(VPX_CORRIGE_SOURCE, 'correctifs', p)));
    const version = path.join(src, 'src', 'core', 'git_version.h');
    replaceIn(version, '9999', VPX_BASE.revision);
    replaceIn(version, '"unknown"', `"${VPX_BASE.sha}"`);
  } });
  const deps = readConfig(src);
  if (dofOnly) return buildLibdof(cmake, deps);
  const lib = path.join(src, 'third-party', 'build-libs', 'windows-x64');
  const inc = path.join(src, 'third-party', 'include');
  fs.mkdirSync(lib, { recursive: true });

  // SDL3 (SDL364.dll ; seule la bibliothèque d'import sert : la DLL livrée reste celle de la 5436).
  const sdl = dependency('SDL3', deps.sdl, (dir) => {
    const s = fetchTarball(`https://github.com/libsdl-org/SDL/archive/${deps.sdl}.tar.gz`, `SDL-${deps.sdl}.tar.gz`, path.join(dir, 'x'));
    replaceIn(path.join(s, 'CMakeLists.txt'), 'OUTPUT_NAME "SDL3"', 'OUTPUT_NAME "SDL364"');
    run(cmake, [...GENERATOR, '-DSDL_SHARED=ON', '-DSDL_STATIC=OFF', '-DSDL_TEST_LIBRARY=OFF', '-B', 'build'], s, 'SDL3 : configuration');
    run(cmake, ['--build', 'build', '--config', 'Release'], s, 'SDL3 : compilation');
  });
  const sdlDir = path.join(sdl, 'x', fs.readdirSync(path.join(sdl, 'x'))[0]);
  copy(path.join(sdlDir, 'build', 'Release', 'SDL364.lib'), path.join(lib, 'SDL364.lib'));
  copy(path.join(sdlDir, 'include', 'SDL3'), path.join(inc, 'SDL3'));

  // FreeImage (freeimage64.dll).
  const fi = dependency('freeimage', deps.freeimage, (dir) => {
    const s = fetchTarball(`https://github.com/toxieainc/freeimage/archive/${deps.freeimage}.tar.gz`, `freeimage-${deps.freeimage}.tar.gz`, path.join(dir, 'x'));
    run(cmake, [...GENERATOR, '-DPLATFORM=win', '-DARCH=x64', '-DBUILD_SHARED=ON', '-DBUILD_STATIC=OFF', '-B', 'build'], s, 'FreeImage : configuration');
    run(cmake, ['--build', 'build', '--config', 'Release'], s, 'FreeImage : compilation');
  });
  const fiDir = path.join(fi, 'x', fs.readdirSync(path.join(fi, 'x'))[0]);
  copy(path.join(fiDir, 'build', 'Release', 'freeimage64.lib'), path.join(lib, 'freeimage64.lib'));
  copy(path.join(fiDir, 'Source', 'FreeImage.h'), path.join(inc, 'FreeImage.h'));

  // bgfx (statique), au commit du fork de VPX, dans bgfx.cmake, avec les correctifs de correctifs-bgfx (le repère de la
  // dépendance porte leur empreinte : un correctif changé reconstruit bgfx, puis l'exécutable qui le lie).
  const bgfxPatches = patchSet(BGFX_PATCHES);
  const bgfx = dependency('bgfx', `${deps.bgfxCmake}-${deps.bgfx}-${bgfxPatches.key}`, (dir) => {
    const cm = fetchTarball(`https://github.com/bkaradzic/bgfx.cmake/releases/download/v${deps.bgfxCmake}/bgfx.cmake.v${deps.bgfxCmake}.tar.gz`, `bgfx.cmake.v${deps.bgfxCmake}.tar.gz`, path.join(dir, 'x'));
    const fork = fetchTarball(`https://github.com/vbousquet/bgfx/archive/${deps.bgfx}.tar.gz`, `bgfx-${deps.bgfx}.tar.gz`, path.join(dir, 'fork'));
    for (const p of bgfxPatches.patches) run('git', ['apply', '--whitespace=nowarn', path.join(BGFX_PATCHES, p)], fork, `bgfx : correctif ${p}`);
    fs.rmSync(path.join(cm, 'bgfx'), { recursive: true, force: true });
    fs.renameSync(fork, path.join(cm, 'bgfx'));
    for (const [file, target, name] of [
      ['cmake/bx/bx.cmake', 'bx', 'bx64'],
      ['cmake/bimg/bimg.cmake', 'bimg', 'bimg64'],
      ['cmake/bimg/bimg_decode.cmake', 'bimg_decode', 'bimg_decode64'],
      ['cmake/bimg/bimg_encode.cmake', 'bimg_encode', 'bimg_encode64'],
      ['cmake/bgfx/bgfx.cmake', 'bgfx', 'bgfx64'],
    ])
      replaceIn(path.join(cm, ...file.split('/')), `set_target_properties(${target} PROPERTIES FOLDER "bgfx")`, `set_target_properties(${target} PROPERTIES FOLDER "bgfx" OUTPUT_NAME "${name}")`);
    run(
      cmake,
      [...GENERATOR, '-S.', '-DBGFX_LIBRARY_TYPE=STATIC', '-DBGFX_BUILD_TOOLS=OFF', '-DBGFX_BUILD_EXAMPLES=OFF', '-DBGFX_CONFIG_MULTITHREADED=ON', '-DBGFX_CONFIG_MAX_FRAME_BUFFERS=256', '-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded$<$<CONFIG:Debug>:Debug>', '-B', 'build'],
      cm,
      'bgfx : configuration',
    );
    run(cmake, ['--build', 'build', '--config', 'Release'], cm, 'bgfx : compilation');
  });
  const cm = path.join(bgfx, 'x', fs.readdirSync(path.join(bgfx, 'x'))[0]);
  for (const name of ['bgfx', 'bimg', 'bx']) copy(path.join(cm, name, 'include', name), path.join(inc, name));
  copy(path.join(cm, 'build', 'cmake', 'bgfx', 'Release', 'bgfx64.lib'), path.join(lib, 'bgfx64.lib'));
  copy(path.join(cm, 'build', 'cmake', 'bimg', 'Release', 'bimg64.lib'), path.join(lib, 'bimg64.lib'));
  copy(path.join(cm, 'build', 'cmake', 'bimg', 'Release', 'bimg_decode64.lib'), path.join(lib, 'bimg_decode64.lib'));
  copy(path.join(cm, 'build', 'cmake', 'bx', 'Release', 'bx64.lib'), path.join(lib, 'bx64.lib'));

  // OpenXR (openxr_loader64.dll).
  const xr = dependency('openxr', deps.openxr, (dir) => {
    const s = fetchTarball(`https://github.com/KhronosGroup/OpenXR-SDK-Source/archive/${deps.openxr}.tar.gz`, `OpenXR-SDK-Source-${deps.openxr}.tar.gz`, path.join(dir, 'x'));
    const loader = path.join(s, 'src', 'loader', 'CMakeLists.txt');
    replaceIn(loader, 'set_target_properties(openxr_loader PROPERTIES FOLDER ${LOADER_FOLDER})', 'set_target_properties(openxr_loader PROPERTIES FOLDER ${LOADER_FOLDER} OUTPUT_NAME "openxr_loader64")');
    replaceIn(loader, '${CMAKE_CURRENT_BINARY_DIR}/$<CONFIGURATION>/openxr_loader', '${CMAKE_CURRENT_BINARY_DIR}/$<CONFIGURATION>/openxr_loader64');
    run(cmake, [...GENERATOR, '-DBUILD_TESTS=OFF', '-DDYNAMIC_LOADER=ON', '-DOPENXR_DEBUG_POSTFIX=', '-B', 'build'], s, 'OpenXR : configuration');
    run(cmake, ['--build', 'build', '--config', 'Release'], s, 'OpenXR : compilation');
  });
  const xrDir = path.join(xr, 'x', fs.readdirSync(path.join(xr, 'x'))[0]);
  copy(path.join(xrDir, 'build', 'src', 'loader', 'Release', 'openxr_loader64.lib'), path.join(lib, 'openxr_loader64.lib'));
  copy(path.join(xrDir, 'include', 'openxr'), path.join(inc, 'openxr'));

  pupPluginDependencies(src, deps, lib, inc);
  dmdPluginDependencies(deps, lib, inc);

  // VPX : l'exécutable et les plugins PuP, DMDUtil, PinMAME, B2S et Inspector (les autres plugins et les bibliothèques restent ceux de
  // l'archive officielle).
  const vpxBuild = vpxBuildDir();
  compileFromKnownState(vpxBuild, 'VPX', () => {
    run(cmake, ['-S', src, '-B', vpxBuild, ...GENERATOR, '-DRENDERER=BGFX', '-DPLATFORM=windows', '-DARCH=x64', '-DPOST_BUILD_COPY_EXT_LIBS=OFF'], src, 'VPX : configuration');
    run(cmake, ['--build', vpxBuild, '--config', 'Release', '--target', 'vpinball', 'PUPPlugin', 'DMDUtilPlugin', 'PinMAMEPlugin', 'B2SPlugin', 'InspectorPlugin', '--parallel'], src, 'VPX : compilation');
  });
  const exe = fs.readdirSync(path.join(vpxBuild, 'Release')).find((f) => /^VPinballX.*64\.exe$/i.test(f));
  if (!exe) throw new Error('VPX : exécutable introuvable après la compilation');
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(path.join(vpxBuild, 'Release', exe), VPX_CORRIGE_EXE);
  const pdb = path.join(vpxBuild, 'Release', exe.replace(/\.exe$/i, '.pdb'));
  if (fs.existsSync(pdb)) fs.copyFileSync(pdb, VPX_CORRIGE_EXE.replace(/\.exe$/i, '.pdb'));
  // Le plugin PuP : copié par sa cible dans <sortie>\plugins\pup.
  const pup = path.join(vpxBuild, 'Release', 'plugins', 'pup', VPX_CORRIGE_PUP);
  if (!fs.existsSync(pup)) throw new Error(`plugin PuP introuvable après la compilation (${pup})`);
  fs.mkdirSync(path.join(out, 'plugins', 'pup'), { recursive: true });
  fs.copyFileSync(pup, path.join(out, 'plugins', 'pup', VPX_CORRIGE_PUP));
  // Les plugins DMDUtil et PinMAME (série 15) : mêmes exportations et bibliothèques chargées que les officiels.
  deliverPlugin(vpxBuild, 'dmdutil', VPX_CORRIGE_DMDUTIL);
  deliverPlugin(vpxBuild, 'pinmame', VPX_CORRIGE_PINMAME_PLUGIN);
  // Le plugin B2S (série 25), avec la même vérification.
  deliverPlugin(vpxBuild, 'b2s', VPX_CORRIGE_B2S);
  // Le plugin Inspector (série 31), avec la même vérification.
  deliverPlugin(vpxBuild, 'inspector', VPX_CORRIGE_INSPECTOR);
  // La licence de VPX (GPLv3+ et licence héritée de MAME) voyage avec le binaire.
  fs.copyFileSync(path.join(src, 'LICENSE'), path.join(out, 'LICENSE'));
  // La bibliothèque DOF (série 6) : libdof de la 5436 corrigée, chargée par le plugin-dof64.dll officiel.
  buildLibdof(cmake, deps);
  // La bibliothèque PinMAME (série 15) : libpinmame de la 5436 corrigée, chargée par le plugin PinMAME.
  buildLibpinmame(cmake, deps);
  saveBuild(certificate, buildInputs(cmake), outputs, writeFileAtomic);
  return VPX_CORRIGE_EXE;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const built = buildVpxCorrige({ clean: process.argv.includes('--propre'), dofOnly: process.argv.includes('--libdof') });
    console.log(`VPX corrigé : ${built}`);
  } catch (error) {
    console.error(`VPX corrigé : ${error.message}`);
    process.exit(1);
  }
}
