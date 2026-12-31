// Fabrique l'exécutable de Cyber Pinball, ses installeurs, ou le déploie dans une racine.
//   node scripts/fabriquer.mjs                 -> release\win-unpacked\CyberPinball.exe
//   node scripts/fabriquer.mjs --installeur    -> idem, puis release\CyberPinball-Setup.exe (légère)
//                                                 et CyberPinball-Setup-complet.exe (avec VPX) ;
//                                                 --leger : sans la version complète
//   node scripts/fabriquer.mjs --deployer      -> idem, puis copie dans <racine>\app\ + raccourci
//   node scripts/fabriquer.mjs --application   -> l'application seule (build\app et son paquet),
//                                                 sans electron-builder : publication rapide
//
// Chaque fabrication écrit aussi release\CyberPinball-application.zip : le contenu de
// app\resources\app, que les bornes du même socle prennent en mise à jour légère
// (packages/core/src/update.ts). Le socle (Electron, electron-builder, icône et métadonnées de
// l'exécutable) est noté dans le package.json de l'application (cyberpinball.socle) : tout ce
// qui, hors de resources\app, demanderait l'installeur pour changer.
//
// Signature : facultative, par variables d'environnement (voir scripts/signature.mjs). Quand elle
// est configurée, tous les binaires livrés de Cyber Pinball sont signés : exécutable, natif\, installeurs.
//
// L'application est d'abord regroupée par esbuild en deux fichiers (processus
// principal, preload) : les paquets du monorepo y sont inclus. Seuls koffi, sodium-native et
// udx-native (réseau des bornes, Hyperswarm) restent à part, car ils contiennent des
// bibliothèques natives (.node) chargées depuis leur propre dossier.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileOnce } from './compilation-faite.mjs';
import { builtApart, forPublication, lockBuild, PUBLISHED_FILES, stageProblems, VITAL_FILES } from './paquet-application.mjs';
import { sign, signAll, signatureConfigured } from './signature.mjs';

delete process.env.PSModulePath; // hérité de PowerShell 7, il prive Windows PowerShell 5.1 de Get-FileHash (powershell-propre.test.ts)

const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = path.join(repo, 'build', 'app');
const release = path.join(repo, 'release');
const unpacked = path.join(release, 'win-unpacked');
const rootPkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
// CYBERPINBALL_VERSION_ESSAI : autre numéro de version, pour les essais de la mise à jour
// (deux installeurs de versions différentes sans toucher au package.json).
const version = process.env.CYBERPINBALL_VERSION_ESSAI || rootPkg.version;
// CYBERPINBALL_PAQUET_ESSAI=1 (posé par publier.mjs --local seulement) : paquet d'essai de borne, marqué dans son
// package.json (cyberpinball.essai) ; l'application qui le porte n'installe aucune mise à jour d'elle-même
// (packages/core/src/update-essai.ts).
const paquetEssai = process.env.CYBERPINBALL_PAQUET_ESSAI === '1';

function step(text) {
  console.log(`\n> ${text}`);
}

// Une seule fabrication à la fois dans ce dossier : la suivante viderait build\ pendant que celle-ci
// le remplit (préversion 0.1.13-essai.1 partie sans son code, scripts/paquet-application.mjs).
try {
  lockBuild(release);
} catch (error) {
  console.error(`Fabrication refusée : ${error.message}`);
  process.exit(1);
}

step('Compilation TypeScript');
// Déjà faite sur ces sources (contrôles du train, puis publier.mjs) : pas refaite (compilation-faite.mjs).
try {
  compileOnce(repo);
} catch (error) {
  console.error(`Fabrication arrêtée : ${error.message}`);
  process.exit(1);
}
// Copie de dossiers sûre avec les chemins accentués (packages/core/src/copytree.ts) : ce script
// tourne sous Node 22, dont fs.cpSync les abîme sous Windows.
const { copyTree } = require(path.join(repo, 'packages', 'core', 'dist', 'copytree.js'));

step('Regroupement (esbuild)');
// Seul le contenu de l'application repart de zéro. Les dossiers de construction natifs voisins (build\casque-vr,
// build\vision3d, build\vpx-corrige…) restent : MSBuild n'y refait que ce qui a changé, et le certificat du VPX corrigé
// relit build\vpx-corrige. Avant le 23/12/2026, tout build\ était effacé : chaque publication recompilait tous les
// natifs de zéro et repassait par la construction du VPX corrigé (étape « Fichiers de l’application » de 36 à 68 min).
fs.rmSync(stage, { recursive: true, force: true });

/**
 * Construction native par `build` dans build\<nom>, reprise d'une publication à l'autre. Un échec dans un dossier repris
 * (compilation interrompue, outils mis à jour) est retenté une fois de zéro : un dossier abîmé ne bloque pas les
 * publications suivantes. Une construction de plus d'une minute est dite (de quoi voir ce qui ralentit une publication).
 */
function natif(nom, build) {
  const debut = Date.now();
  const dir = path.join(repo, 'build', nom);
  let fait = build();
  if (!fait && fs.existsSync(dir)) {
    console.log(`${nom} : construction échouée dans le dossier repris, nouvel essai de zéro.`);
    fs.rmSync(dir, { recursive: true, force: true });
    fait = build();
  }
  const s = Math.round((Date.now() - debut) / 1000);
  if (s >= 60) console.log(`${nom} : ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s de construction.`);
  return fait;
}
const esbuild = require('esbuild');
// Modules natifs du réseau des bornes : chargés par require-addon depuis le dossier de leur paquet.
const NATIVE_NET = ['sodium-native', 'udx-native'];
// Le script préchargé du bloqueur de publicités est copié à part (plus bas) : laissé hors du regroupement.
const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'koffi', '@ghostery/adblocker-electron-preload', ...NATIVE_NET], logLevel: 'warning' };
await esbuild.build({ ...common, entryPoints: [path.join(repo, 'app', 'dist', 'main.js')], outfile: path.join(stage, 'dist', 'main.js') });
// Un preload par type de fenêtre (preload.js, settings-preload.js…) : on les prend tous. Et les
// scripts lancés à part par leur nom (builtApart, paquet-application.mjs : mise à jour légère,
// veilleur, enregistreur de la musique des ROM, runtime Visual C++, sonde du PIN2DMD, serveur des
// morceaux du Juke-box).
for (const name of fs.readdirSync(path.join(repo, 'app', 'dist')).filter(builtApart)) {
  await esbuild.build({ ...common, entryPoints: [path.join(repo, 'app', 'dist', name)], outfile: path.join(stage, 'dist', name) });
}
// Script préchargé du bloqueur de publicités (app/src/ad-blocker.ts), injecté par la session
// dans les pages du navigateur intégré : déjà regroupé par Ghostery, il ne requiert qu'electron.
fs.copyFileSync(require.resolve('@ghostery/adblocker-electron-preload'), path.join(stage, 'dist', 'adblock-preload.js'));
// Décompresseur RAR de node-unrar-js (app/src/archives.ts, RAR que le tar de Windows refuse) : du
// WebAssembly que le regroupement n'embarque pas, lu à côté du code (dist\unrar.wasm).
fs.copyFileSync(require.resolve('node-unrar-js/dist/js/unrar.wasm'), path.join(stage, 'dist', 'unrar.wasm'));

step('Fichiers de l’application');
// Mêmes chemins relatifs qu'en développement : dist\..\renderer, dist\..\components.json.
copyTree(path.join(repo, 'app', 'renderer'), path.join(stage, 'renderer'));
// Notes de version, lues sur la borne : « Journal des versions » de l'écran de mise à jour (core/changelog.ts).
for (const name of ['CHANGELOG.md', 'CHANGELOG.en.md']) fs.copyFileSync(path.join(repo, name), path.join(stage, name));
// Diapason : morceaux livrés avec le jeu (app/src/rythme.ts, MORCEAUX_LIVRES), lus à côté du code.
copyTree(path.join(repo, 'app', 'ressources', 'rythme'), path.join(stage, 'ressources', 'rythme'));
const installerDir = path.join(repo, 'packages', 'installer');
for (const name of fs.readdirSync(installerDir)) {
  const from = path.join(installerDir, name);
  // Données du manifeste et schémas éventuels (par exemple vpx-settings\).
  if (name.endsWith('.json') && name !== 'package.json' && name !== 'tsconfig.json') fs.copyFileSync(from, path.join(stage, name));
  if (name === 'vpx-settings') copyTree(from, path.join(stage, name));
}
// Compagnon « menu dans le casque » (packages/casque-vr, app/src/casque.ts) : construit ici quand
// CMake et les outils C++ de Visual Studio sont là. Sans eux, l'application part sans lui, et le
// menu dans le casque le dit (« compagnon absent »).
{
  const { buildHeadset } = await import('./casque-vr.mjs');
  const exe = natif('casque-vr', () => buildHeadset({ quiet: true }));
  if (exe) {
    fs.mkdirSync(path.join(stage, 'natif'), { recursive: true });
    fs.copyFileSync(exe, path.join(stage, 'natif', path.basename(exe)));
    console.log('Compagnon du casque : natif\\' + path.basename(exe));
    // Sonde LibOVR (app/src/sonde-ovr.ts), construite avec le compagnon.
    const sonde = path.join(path.dirname(exe), 'cyberpinball-sonde-ovr.exe');
    if (fs.existsSync(sonde)) fs.copyFileSync(sonde, path.join(stage, 'natif', path.basename(sonde)));
    // Couche OpenXR du repère de la pièce (app/src/couche-repere.ts), chargée par VPX en partie : natif\couche-repere.
    const couche = ['XR_APILAYER_CYBERPINBALL_repere.dll', 'XR_APILAYER_CYBERPINBALL_repere.json'].map((f) => path.join(path.dirname(exe), f));
    if (couche.every((f) => fs.existsSync(f))) {
      fs.mkdirSync(path.join(stage, 'natif', 'couche-repere'), { recursive: true });
      for (const f of couche) fs.copyFileSync(f, path.join(stage, 'natif', 'couche-repere', path.basename(f)));
      console.log('Couche du repère de la pièce : natif\\couche-repere');
    }
    // Textures du décor de la VR (caisse et capsule, packages/core/src/decor.ts) : natif\decor.
    const decorSrc = path.join(repo, 'packages', 'casque-vr', 'decor');
    fs.mkdirSync(path.join(stage, 'natif', 'decor'), { recursive: true });
    for (const f of fs.readdirSync(decorSrc)) fs.copyFileSync(path.join(decorSrc, f), path.join(stage, 'natif', 'decor', f));
    console.log('Décor du casque : natif\\decor');
  }
}
// Son de Future Pinball (app/src/futurepinball-son.ts) : le mandataire de fmod (packages/fp-son, 32 bits comme le jeu),
// qui sépare la musique (fronton) des bruits mécaniques (plateau) : natif\fp-son. Sans lui, le jeu garde sa sortie unique.
{
  const { buildFpSon } = await import('./fp-son.mjs');
  const dll = natif('fp-son', () => buildFpSon({ quiet: true }));
  if (dll) {
    const dir = path.join(stage, 'natif', 'fp-son');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(dll, path.join(dir, path.basename(dll)));
    console.log('Son de Future Pinball : natif\\fp-son');
  }
}
// Préparation des tables UnSpike (app/src/unspike-table.ts) : natif\unspike.
{
  const { buildVpxtool, VPXTOOL_FILES } = await import('./unspike-vpxtool.mjs');
  const exe = natif('unspike-vpxtool', () => buildVpxtool({ quiet: true }));
  if (exe) {
    const dir = path.join(stage, 'natif', 'unspike');
    fs.mkdirSync(dir, { recursive: true });
    for (const f of [exe, ...VPXTOOL_FILES]) fs.copyFileSync(f, path.join(dir, path.basename(f) === 'LICENSE' ? 'LICENSE-UnSpike.txt' : path.basename(f)));
    console.log('Outil UnSpike : natif\\unspike');
  }
}
// Vision 3D (app/src/vision3d.ts) : le plugin VPX « Vision3D » (packages/vpx-vision3d, construit ici
// avec les mêmes outils que le compagnon du casque ; sans eux, l'entrée « Vision 3D » dit qu'il
// manque), MediaPipe pour la webcam (le seul script classique et son WebAssembly) et le modèle du visage.
{
  const { buildVision3d, VISION3D_SOURCE, VPX_PLUGIN_BUILDS } = await import('./vision3d.mjs');
  const { PIN2COLOR_DLL } = await import('./pin2color.mjs');
  const dll = natif('vision3d', () => buildVision3d({ quiet: true }));
  if (dll) {
    const dir = path.join(stage, 'natif', 'vision3d');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(dll, path.join(dir, path.basename(dll)));
    fs.copyFileSync(path.join(VISION3D_SOURCE, 'plugin.cfg'), path.join(dir, 'plugin.cfg'));
    console.log(`Plugin Vision 3D : ${path.join('natif', 'vision3d', path.basename(dll))}`);
    // Plugin « CyberPinball » (la pause dans le casque), construit avec lui (app/src/pause-vr.ts).
    const pauseDll = path.join(path.dirname(dll), 'plugin-cyberpinball64.dll');
    if (fs.existsSync(pauseDll)) {
      const pauseDir = path.join(stage, 'natif', 'cyberpinball');
      fs.mkdirSync(pauseDir, { recursive: true });
      fs.copyFileSync(pauseDll, path.join(pauseDir, path.basename(pauseDll)));
      fs.copyFileSync(path.join(VISION3D_SOURCE, 'cyberpinball.cfg'), path.join(pauseDir, 'plugin.cfg'));
      console.log(`Plugin de la pause dans le casque : ${path.join('natif', 'cyberpinball', path.basename(pauseDll))}`);
    }
    // Plugin « CyberPinballDmd » (le DMD remplit sa fenêtre redimensionnée en partie), construit avec lui (app/src/vpx-plugins.ts).
    const dmdDll = path.join(path.dirname(dll), 'plugin-cyberpinballdmd64.dll');
    if (fs.existsSync(dmdDll)) {
      const dmdDir = path.join(stage, 'natif', 'cyberpinball-dmd');
      fs.mkdirSync(dmdDir, { recursive: true });
      fs.copyFileSync(dmdDll, path.join(dmdDir, path.basename(dmdDll)));
      fs.copyFileSync(path.join(VISION3D_SOURCE, 'cyberpinball-dmd.cfg'), path.join(dmdDir, 'plugin.cfg'));
      console.log(`Plugin du DMD : ${path.join('natif', 'cyberpinball-dmd', path.basename(dmdDll))}`);
    }
    // Plugin « CyberPinballPac » (colorisations .pac) et pin2color64.dll à côté de lui (posée par buildVision3d, prise
    // hors du dépôt : scripts/pin2color.mjs). Sans elle, ni l'un ni l'autre ne partent.
    const pacDll = path.join(path.dirname(dll), 'plugin-cyberpinballpac64.dll');
    if (fs.existsSync(pacDll) && fs.existsSync(path.join(path.dirname(dll), PIN2COLOR_DLL))) {
      const pacDir = path.join(stage, 'natif', 'cyberpinball-pac');
      fs.mkdirSync(pacDir, { recursive: true });
      for (const name of [path.basename(pacDll), PIN2COLOR_DLL]) fs.copyFileSync(path.join(path.dirname(dll), name), path.join(pacDir, name));
      fs.copyFileSync(path.join(VISION3D_SOURCE, 'cyberpinball-pac.cfg'), path.join(pacDir, 'plugin.cfg'));
      console.log(`Plugin des colorisations .pac : ${path.join('natif', 'cyberpinball-pac', path.basename(pacDll))}`);
    }
    // Les mêmes plugins construits pour les autres API de VPX (10.9.0) : natif\<dossier>\vpx-<version>, à côté du
    // plugin.cfg commun ; chaque VPX reçoit le jeu de sa version (app/src/vpx-plugins.ts, vpxPluginSet).
    for (const [version, built] of Object.entries(VPX_PLUGIN_BUILDS)) {
      if (version === '10.8.1') continue;
      for (const [folder, name, ...extras] of [['vision3d', 'plugin-vision3d64.dll'], ['cyberpinball', 'plugin-cyberpinball64.dll'], ['cyberpinball-dmd', 'plugin-cyberpinballdmd64.dll'], ['cyberpinball-pac', 'plugin-cyberpinballpac64.dll', PIN2COLOR_DLL]]) {
        const from = path.join(built, name);
        if (!fs.existsSync(from) || !fs.existsSync(path.join(stage, 'natif', folder, 'plugin.cfg'))) continue;
        const to = path.join(stage, 'natif', folder, `vpx-${version}`);
        fs.mkdirSync(to, { recursive: true });
        for (const file of [name, ...extras]) fs.copyFileSync(path.join(built, file), path.join(to, file));
        console.log(`Plugin ${folder} pour VPX ${version} : ${path.join('natif', folder, `vpx-${version}`, name)}`);
      }
    }
  }
  const mediapipe = path.dirname(require.resolve('@mediapipe/tasks-vision', { paths: [path.join(repo, 'app')] }));
  const vendor = path.join(stage, 'vendor', 'mediapipe');
  fs.mkdirSync(vendor, { recursive: true });
  for (const [from, name] of [['vision_bundle.js', 'vision_bundle.js'], [path.join('wasm', 'vision_wasm_internal.js'), 'vision_wasm_internal.js'], [path.join('wasm', 'vision_wasm_internal.wasm'), 'vision_wasm_internal.wasm'], ['package.json', 'package.json']]) {
    // package.json : nom, version et licence (Apache-2.0) de MediaPipe, avec ses fichiers.
    if (fs.existsSync(path.join(mediapipe, from))) fs.copyFileSync(path.join(mediapipe, from), path.join(vendor, name));
  }
  copyTree(path.join(repo, 'app', 'ressources', 'vision3d'), path.join(stage, 'ressources', 'vision3d'));
}
// Serveur du DMD réel (app/src/dmd-server.ts) : cyberpinball-dmdserver (packages/dmdserver), construit
// avec les mêmes outils ; il charge le dmdutil64.dll de VPX. Sans eux, « Image du menu » dit qu'il manque.
{
  const { buildDmdServer } = await import('./dmdserver.mjs');
  const exe = natif('dmdserver', () => buildDmdServer({ quiet: true }));
  if (exe) {
    const dir = path.join(stage, 'natif', 'dmdserver');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(exe, path.join(dir, path.basename(exe)));
    console.log(`Serveur du DMD : ${path.join('natif', 'dmdserver', path.basename(exe))}`);
  }
}
// VPX corrigé (app/src/vpx-corrige.ts) : l'exécutable et les plugins PuP, DMDUtil et PinMAME de VPX 10.8.1-5436, les
// bibliothèques DOF et PinMAME, avec les correctifs de
// packages/vpx-corrige, posés à la place des officiels avant chaque partie. Construit avec les mêmes outils ; sans eux,
// ou en cas d'échec, l'application est faite sans lui et les parties gardent les fichiers officiels, sauf pour une
// publication, qui s'arrête (essais 0.2.7-essai.109 à 113 partis sans lui les 14 et 15/12/2026). Les correctifs et leur
// recette vont avec (licence GPL de VPX : les sources des changements accompagnent le binaire).
{
  const { buildVpxCorrige, VPX_CORRIGE_SOURCE, VPX_CORRIGE_PUP, VPX_CORRIGE_DOF, VPX_CORRIGE_DMDUTIL, VPX_CORRIGE_B2S, VPX_CORRIGE_INSPECTOR, VPX_CORRIGE_PINMAME_PLUGIN, VPX_CORRIGE_PINMAME } = await import('./vpx-corrige.mjs');
  try {
    const debutVpx = Date.now();
    const exe = buildVpxCorrige({ quiet: true });
    const s = Math.round((Date.now() - debutVpx) / 1000);
    if (s >= 60) console.log(`VPX corrigé : ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s (construction ou attente de celle d'une autre session).`);
    const dir = path.join(stage, 'natif', 'vpx-corrige');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(exe, path.join(dir, path.basename(exe)));
    fs.mkdirSync(path.join(dir, 'plugins', 'pup'), { recursive: true });
    fs.copyFileSync(path.join(path.dirname(exe), 'plugins', 'pup', VPX_CORRIGE_PUP), path.join(dir, 'plugins', 'pup', VPX_CORRIGE_PUP));
    // La bibliothèque DOF corrigée (série 6) et sa licence (libdof).
    fs.mkdirSync(path.join(dir, 'plugins', 'dof'), { recursive: true });
    for (const f of [VPX_CORRIGE_DOF, 'LICENSE-libdof']) fs.copyFileSync(path.join(path.dirname(exe), 'plugins', 'dof', f), path.join(dir, 'plugins', 'dof', f));
    // Les plugins DMDUtil et PinMAME corrigés, la bibliothèque PinMAME avec sa licence (série 15), le plugin B2S (série 25), le plugin Inspector (série 31).
    for (const [name, files] of [['dmdutil', [VPX_CORRIGE_DMDUTIL]], ['b2s', [VPX_CORRIGE_B2S]], ['inspector', [VPX_CORRIGE_INSPECTOR]], ['pinmame', [VPX_CORRIGE_PINMAME_PLUGIN, VPX_CORRIGE_PINMAME, 'LICENSE-pinmame']]]) {
      fs.mkdirSync(path.join(dir, 'plugins', name), { recursive: true });
      for (const f of files) fs.copyFileSync(path.join(path.dirname(exe), 'plugins', name, f), path.join(dir, 'plugins', name, f));
    }
    for (const patches of ['correctifs', 'correctifs-libdof', 'correctifs-pinmame', 'correctifs-bgfx']) {
      fs.mkdirSync(path.join(dir, patches), { recursive: true });
      for (const f of fs.readdirSync(path.join(VPX_CORRIGE_SOURCE, patches))) fs.copyFileSync(path.join(VPX_CORRIGE_SOURCE, patches, f), path.join(dir, patches, f));
    }
    for (const doc of ['LISEZMOI.md', 'README.md']) fs.copyFileSync(path.join(VPX_CORRIGE_SOURCE, doc), path.join(dir, doc));
    fs.copyFileSync(path.join(path.dirname(exe), 'LICENSE'), path.join(dir, 'LICENSE'));
    console.log(`VPX corrigé : ${path.join('natif', 'vpx-corrige', path.basename(exe))}`);
  } catch (error) {
    if (forPublication()) {
      console.error(`VPX corrigé : pas construit (${error.message}). Rien n'est publié : sans lui, chaque borne remettrait le VPX officiel. Relancer à part : node scripts/vpx-corrige.mjs (avec --propre s'il échoue encore).`);
      process.exit(1);
    }
    console.log(`VPX corrigé : pas construit (${error.message}) ; les parties garderont l'exécutable officiel.`);
  }
}
// Cyber Pup (app/src/cyberpup-launch.ts) : le lecteur des PuP-Packs de Future Pinball sans PinUP Player
// (packages/cyberpup), construit avec les mêmes outils et les sources de VPX corrigé ; il charge le plugin PuP de VPX.
// Après VPX corrigé, jamais avant : à chaque nouvelle série, ses sources (src-<série>) n'existent qu'une fois VPX construit.
{
  const { buildCyberPup } = await import('./cyberpup.mjs');
  const exe = buildCyberPup({ quiet: true });
  if (exe) {
    const dir = path.join(stage, 'natif', 'cyberpup');
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(exe, path.join(dir, path.basename(exe)));
    console.log(`Cyber Pup : ${path.join('natif', 'cyberpup', path.basename(exe))}`);
  }
}
// koffi et son binaire natif, livré à part dans un paquet propre à la plateforme
// (seul celui de win32-x64 est copié). Du paquet koffi, on ne garde que le
// JavaScript chargé à l'exécution : ni sources C++, ni en-têtes, ni documentation.
const koffiNative = `@koromix/koffi-${process.platform}-${process.arch}`;
const koffiRuntime = (src) => {
  if (fs.statSync(src).isDirectory()) return !['vendor', 'doc', 'lib'].includes(path.basename(src));
  const name = path.basename(src);
  return /^LICENSE/i.test(name) || (/\.(c?js|json|node)$/.test(name) && name !== 'cnoke.cjs');
};
for (const pkg of ['koffi', koffiNative]) {
  copyTree(path.join(repo, 'node_modules', pkg), path.join(stage, 'node_modules', pkg), { filter: koffiRuntime });
}
const versionOf = (pkg) => require(path.join(repo, 'node_modules', pkg, 'package.json')).version;

// sodium-native et udx-native, avec les paquets qu'ils chargent eux-mêmes (require-addon…) :
// le JavaScript, la licence et le seul binaire de cette plateforme (prebuilds\win32-x64).
const nativeNet = new Set();
const closure = (pkg) => {
  if (nativeNet.has(pkg)) return;
  nativeNet.add(pkg);
  const meta = require(path.join(repo, 'node_modules', pkg, 'package.json'));
  for (const dep of Object.keys({ ...meta.dependencies, ...meta.optionalDependencies })) closure(dep);
};
for (const pkg of NATIVE_NET) closure(pkg);
for (const pkg of nativeNet) {
  const from = path.join(repo, 'node_modules', pkg);
  copyTree(from, path.join(stage, 'node_modules', pkg), {
    filter: (src) => {
      const rel = path.relative(from, src).split(path.sep);
      if (rel[0] === 'prebuilds' && rel[1] && rel[1] !== `${process.platform}-${process.arch}`) return false;
      if (['test', 'examples', 'deps', 'vendor', 'include', 'src', 'docs'].includes(rel[0])) return false;
      if (fs.statSync(src).isDirectory()) return true;
      const name = path.basename(src);
      return /^LICENSE/i.test(name) || /\.(c?js|mjs|json|node)$/.test(name);
    },
  });
}

// Configuration de l'exécutable (electron-builder). Avec la version d'Electron, d'electron-builder
// et l'icône, elle fait le socle : tout ce qui entoure resources\app dans app\.
const icon = path.join(repo, 'app', 'ressources', 'icone.ico');
const builderConfig = {
  appId: 'org.cyberpinball.app',
  productName: 'Cyber Pinball',
  executableName: 'CyberPinball',
  copyright: 'Cyber Pinball, logiciel libre',
  electronVersion: rootPkg.devDependencies.electron,
  // koffi charge des .node : hors archive asar pour qu'ils restent chargeables.
  asar: false,
  npmRebuild: false,
  nodeGypRebuild: false,
};
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
// CYBERPINBALL_SOCLE_ESSAI : un autre socle, pour les essais de la mise à jour par installeur
// (comme après un changement d'Electron).
const socle = process.env.CYBERPINBALL_SOCLE_ESSAI || `electron-${builderConfig.electronVersion}-${sha256(
  JSON.stringify({ builderConfig, electronBuilder: versionOf('electron-builder'), icon: sha256(fs.readFileSync(icon)), platform: `${process.platform}-${process.arch}` }),
).slice(0, 12)}`;

fs.writeFileSync(
  path.join(stage, 'package.json'),
  JSON.stringify(
    {
      name: 'cyberpinball',
      productName: 'Cyber Pinball',
      version: version,
      description: 'Frontend de borne de flipper virtuel',
      main: 'dist/main.js',
      author: 'Cyber Pinball',
      dependencies: { koffi: versionOf('koffi'), [koffiNative]: versionOf(koffiNative), ...Object.fromEntries(NATIVE_NET.map((pkg) => [pkg, versionOf(pkg)])) },
      // essaiMaj : cette application installe un flux d'essai de version différente (l'outil d'essai de la borne la lit).
      cyberpinball: { socle, essaiMaj: 1, ...(paquetEssai && { essai: true }) },
    },
    null,
    2,
  ),
);

/** release\CyberPinball-application.zip : build\app tel quel, écrit par le tar.exe de Windows (bsdtar, qui fait les zip). */
function packageApplication() {
  const { UPDATE_APP_NAME, windowsTar } = require(path.join(repo, 'packages', 'core', 'dist', 'update.js'));
  const zip = path.join(release, UPDATE_APP_NAME);
  const missing = stageProblems(stage, forPublication() ? PUBLISHED_FILES : VITAL_FILES);
  if (missing.length) throw new Error(`build\\app incomplet, paquet pas fait : il manque ${missing.join(', ')}.`);
  fs.mkdirSync(release, { recursive: true });
  fs.rmSync(zip, { force: true });
  const run = spawnSync(windowsTar(), ['-a', '-c', '-f', zip, '-C', stage, ...fs.readdirSync(stage)], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`Paquet de l'application impossible : ${run.stderr || run.error?.message}`);
  console.log(`\nPaquet de l'application : ${zip} (${(fs.statSync(zip).size / 1024 ** 2).toFixed(1)} Mio, socle ${socle})`);
}

// Nos binaires natifs (compagnon du casque, plugins de VPX, couche OpenXR, serveur du DMD) : signés
// comme l'exécutable, et avant le paquet de mise à jour qui les embarque.
if (signatureConfigured()) {
  step('Signature des binaires natifs');
  await signAll(path.join(stage, 'natif'));
}

if (process.argv.includes('--application')) {
  packageApplication();
  process.exit(0);
}

step('Assemblage de l’exécutable (electron-builder)');
const { build, Platform } = require('electron-builder');
await build({
  targets: Platform.WINDOWS.createTarget('dir'),
  config: {
    ...builderConfig,
    directories: { app: stage, output: release },
    // Icône et métadonnées (version, description) écrites dans l'exe. La signature,
    // facultative, est faite ensuite par scripts/signature.mjs, comme pour les installeurs.
    win: { icon, signExecutable: false },
  },
});
packageApplication();
const exe = path.join(unpacked, 'CyberPinball.exe');
if (signatureConfigured()) {
  step('Signature');
  await sign(exe);
}
console.log(`\nExécutable : ${exe}`);

if (process.argv.includes('--installeur')) {
  const { buildInstallers } = await import('./installeur.mjs');
  await buildInstallers({ complete: !process.argv.includes('--leger') });
}

if (process.argv.includes('--deployer')) {
  const pointer = path.join(process.env.APPDATA ?? '', 'CyberPinball', 'root.json');
  const root = process.env.CYBERPINBALL_ROOT ?? (fs.existsSync(pointer) ? JSON.parse(fs.readFileSync(pointer, 'utf8')).root : undefined);
  if (!root) throw new Error("Aucune racine : lancez d'abord l'installation (setup) ou définissez CYBERPINBALL_ROOT.");
  const target = path.join(root, 'app');

  // Le veilleur de la relance par Start (CyberPinball.exe --veilleur, sans fenêtre) tient
  // l'exécutable : arrêté d'abord, Cyber Pinball le relance à son prochain démarrage.
  const watcherPidFile = path.join(root, 'data', 'relance-start', 'veilleur.pid');
  const watcherPid = fs.existsSync(watcherPidFile) ? Number.parseInt(fs.readFileSync(watcherPidFile, 'utf8'), 10) : NaN;
  if (watcherPid > 0) {
    // Sans /T : le veilleur seul (Cyber Pinball, lancé par lui, en est l'enfant).
    spawnSync('taskkill', ['/F', '/FI', `PID eq ${watcherPid}`, '/FI', 'IMAGENAME eq CyberPinball.exe'], { stdio: 'ignore' });
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
  }
  const running = spawnSync('tasklist', ['/FI', 'IMAGENAME eq CyberPinball.exe', '/NH'], { encoding: 'utf8' }).stdout;
  if (running.includes('CyberPinball.exe')) throw new Error('Cyber Pinball est en cours d’exécution : fermez-le avant de déployer.');

  step(`Déploiement dans ${target}`);
  // /MIR : le dossier app\ devient l'exact reflet de la nouvelle version, sauf le
  // désinstalleur et son journal, posés là par l'installeur.
  const keep = ['/XF', 'Désinstaller Cyber Pinball.exe', 'installation.ini'];
  const copy = spawnSync('robocopy', [unpacked, target, '/MIR', ...keep, '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { stdio: 'inherit' });
  if (copy.status === null || copy.status >= 8) throw new Error(`robocopy a échoué (code ${copy.status}).`);

  const shortcut = path.join(root, 'Cyber Pinball.lnk');
  const ps = [
    '$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:CP_LNK)',
    '$s.TargetPath = $env:CP_EXE',
    '$s.WorkingDirectory = $env:CP_DIR',
    "$s.Description = 'Cyber Pinball'",
    '$s.Save()',
  ].join('; ');
  execFileSync('powershell', ['-NoProfile', '-Command', ps], {
    env: { ...process.env, CP_LNK: shortcut, CP_EXE: path.join(target, 'CyberPinball.exe'), CP_DIR: target },
  });
  console.log(`Raccourci : ${shortcut}`);
}
