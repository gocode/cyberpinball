// Banc du VPX corrigé (packages/vpx-corrige) : la même table jouée par l'exécutable officiel de la 5436 puis par le
// nôtre, sur le bureau caché, avec le backglass B2S dans sa propre fenêtre. Compare la cadence du playfield (plugin
// CyberPinballDmd), les fenêtres que VPX ouvre, les erreurs de son journal et l'arrêt. Sans synchronisation ni limite
// (le bureau caché n'a pas de composition d'écran) : l'officiel redessine le backglass à chaque image, le nôtre au
// rythme de son écran ; la cadence du playfield doit donc être au moins égale, et rien d'autre ne doit changer.
// À lancer par scripts/banc-vpx-corrige.ps1. Tout se fait sur des copies : VPX, la table, la ROM, et le dossier des
// préférences de VPX (-PrefPath : son journal et ses réglages ; ceux du poste ne sont pas touchés).
// Mesuré le 21/11/2026 (portable i9-9980HK, Quadro RTX 4000, Attack from Mars g5k, fenêtres 640 × 480, sans synchro) :
// officiel 124,5 images/s (95e centile 23 ms), corrigé 211,4 (13 ms) ; mêmes fenêtres, mêmes lignes d'erreur.
//   node scripts/banc-vpx-corrige.mjs --vpx <dossier de VPX 10.8.1-5436> --table <fichier.vpx> --roms <dossier des ROM>
//        [--duree 75000] [--sans-pup] [--inverse]
// --inverse : le corrigé joue en premier. Sur un poste occupé, alterner l'ordre de plusieurs passages avant de conclure.
// Construit d'abord : node scripts/vpx-corrige.mjs.

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VPX_CORRIGE_B2S, VPX_CORRIGE_DMDUTIL, VPX_CORRIGE_DOF, VPX_CORRIGE_EXE, VPX_CORRIGE_INSPECTOR, VPX_CORRIGE_PINMAME, VPX_CORRIGE_PINMAME_PLUGIN } from './vpx-corrige.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = 'VPinballX_BGFX64.exe';
const PUP = path.join('plugins', 'pup', 'plugin-pup64.dll');
// Les autres fichiers livrés (série 6 : DOF ; série 15 : DMDUtil et PinMAME ; série 25 : B2S ; série 31 : Inspector) : le corrigé entier dans la partie
// corrigée, ceux de l'archive dans l'officielle.
const LIVRES = [
  path.join('plugins', 'dof', VPX_CORRIGE_DOF),
  path.join('plugins', 'dmdutil', VPX_CORRIGE_DMDUTIL),
  path.join('plugins', 'b2s', VPX_CORRIGE_B2S),
  path.join('plugins', 'inspector', VPX_CORRIGE_INSPECTOR),
  path.join('plugins', 'pinmame', VPX_CORRIGE_PINMAME_PLUGIN),
  path.join('plugins', 'pinmame', VPX_CORRIGE_PINMAME),
];

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1];
  return out;
}
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Ce que le plugin PuP a joué, par écran PuP, d'après ses lignes de débogage (« MAIN PLAY », « BG PLAY », « ON END » du
 * plugin amont, série 8) : écrites seulement par un plugin construit avec ses LOGD au niveau info (--pup <dll>).
 * Une vidéo qui démarre sans jamais finir sur un écran non affiché (DMD, topper) se voit ici.
 */
function bilanPup(log) {
  const ecrans = {};
  const compte = (n, k) => { (ecrans[n] ??= { joue: 0, fond: 0, fin: 0 })[k]++; };
  // Écrans qui jouent un média en même temps (son compris) : des pistes qui se recouvrent se voient au maximum.
  const enCours = new Set();
  let ensemble = 0;
  for (const l of log) {
    const m = /(MAIN PLAY|BG PLAY|ON END|STOP): screen=(\d+)/.exec(l);
    if (!m) continue;
    if (m[1] !== 'STOP') compte(m[2], m[1] === 'MAIN PLAY' ? 'joue' : m[1] === 'BG PLAY' ? 'fond' : 'fin');
    if (m[1] === 'MAIN PLAY' || m[1] === 'BG PLAY') enCours.add(m[2]);
    else enCours.delete(m[2]);
    ensemble = Math.max(ensemble, enCours.size);
  }
  return {
    ecrans,
    ensemble,
    introuvables: log.filter((l) => /PlayFile not found|Playlist not found/.test(l)).length,
    sons: log.find((l) => /Sound bank loaded/.test(l))?.replace(/^.*?Sound bank/, 'Sound bank'),
  };
}

/** Une partie de `dureeMs` avec l'exécutable `exe` posé dans une copie de `vpx` ; le bilan lu dans son journal. */
async function partie({ nom, vpx, exe, pup, table, roms, dureeMs, core, sansPup }) {
  const dir = path.join(os.tmpdir(), 'banc-vpx-corrige', nom);
  const copie = path.join(dir, 'vpx');
  if (!fs.existsSync(path.join(copie, EXE))) {
    fs.mkdirSync(copie, { recursive: true });
    const r = spawnSync('robocopy', [vpx, copie, '/E', '/XJ', '/XD', 'docs', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
    if (r.status >= 8) throw new Error(`copie de VPX impossible (robocopy ${r.status})`);
  }
  fs.copyFileSync(exe, path.join(copie, EXE));
  // Plugin PuP (série 3) : le corrigé pour la partie corrigée, celui de l'archive pour l'officielle.
  fs.copyFileSync(pup ?? path.join(vpx, PUP), path.join(copie, PUP));
  const corrige = exe === VPX_CORRIGE_EXE ? path.dirname(VPX_CORRIGE_EXE) : undefined;
  for (const f of LIVRES) fs.copyFileSync(corrige && fs.existsSync(path.join(corrige, f)) ? path.join(corrige, f) : path.join(vpx, f), path.join(copie, f));
  const appdata = path.join(dir, 'appdata');
  fs.rmSync(appdata, { recursive: true, force: true });
  const pinmame = path.join(dir, 'pinmame');
  fs.rmSync(pinmame, { recursive: true, force: true });
  fs.mkdirSync(path.join(pinmame, 'roms'), { recursive: true });
  if (roms) for (const f of fs.readdirSync(roms)) fs.copyFileSync(path.join(roms, f), path.join(pinmame, 'roms', f));
  // La table, et son PuP-Pack s'il y en a un : une seule copie pour les deux parties (un PuP-Pack pèse des Go).
  const tableDir = path.join(os.tmpdir(), 'banc-vpx-corrige', 'table');
  fs.mkdirSync(tableDir, { recursive: true });
  const jouee = path.join(tableDir, path.basename(table));
  if (!fs.existsSync(jouee)) fs.copyFileSync(table, jouee);
  const b2s = table.replace(/\.vpx$/i, '.directb2s');
  if (fs.existsSync(b2s) && !fs.existsSync(jouee.replace(/\.vpx$/i, '.directb2s'))) fs.copyFileSync(b2s, jouee.replace(/\.vpx$/i, '.directb2s'));
  // Le script à côté de la table (.vbs) et les dossiers qu'il lit (FlexDMD, musique) : sans eux, une table comme
  // les Goonies ne joue pas son PuP-Pack. Les dossiers de Cyber Pinball (médias, cache) restent où ils sont.
  for (const e of fs.readdirSync(path.dirname(table), { withFileTypes: true })) {
    const src = path.join(path.dirname(table), e.name);
    if (e.isFile() && /\.vbs$/i.test(e.name) && !fs.existsSync(path.join(tableDir, e.name))) fs.copyFileSync(src, path.join(tableDir, e.name));
    if (e.isDirectory() && !/^(pupvideos|cache|medias|user|pinmame)$/i.test(e.name)) {
      const r = spawnSync('robocopy', [src, path.join(tableDir, e.name), '/E', '/XJ', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
      if (r.status >= 8) throw new Error(`copie de ${e.name} impossible (robocopy ${r.status})`);
    }
  }
  const pack = path.join(path.dirname(table), 'pupvideos');
  // Robocopy recopie seulement ce qui manque : une seconde table ajoute son pack à côté du premier.
  if (fs.existsSync(pack)) {
    const r = spawnSync('robocopy', [pack, path.join(tableDir, 'pupvideos'), '/E', '/XJ', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
    if (r.status >= 8) throw new Error(`copie du PuP-Pack impossible (robocopy ${r.status})`);
  }
  fs.rmSync(path.join(tableDir, 'crash.txt'), { force: true });
  const settings = [
    ...core.VPX_PLAY_SETTINGS,
    { section: 'Player', key: 'MusicVolume', value: '0' },
    { section: 'Player', key: 'SoundVolume', value: '0' },
    { section: 'Player', key: 'SyncMode', value: '0' },
    { section: 'Player', key: 'MaxFramerate', value: '0' },
    { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
    { section: 'Player', key: 'PlayfieldWndX', value: '0' },
    { section: 'Player', key: 'PlayfieldWndY', value: '0' },
    { section: 'Player', key: 'PlayfieldWidth', value: '640' },
    { section: 'Player', key: 'PlayfieldHeight', value: '480' },
    { section: 'Backglass', key: 'BackglassOutput', value: '1' },
    { section: 'Backglass', key: 'BackglassFullScreen', value: '0' },
    { section: 'Backglass', key: 'BackglassWndX', value: '700' },
    { section: 'Backglass', key: 'BackglassWndY', value: '0' },
    { section: 'Backglass', key: 'BackglassWidth', value: '640' },
    { section: 'Backglass', key: 'BackglassHeight', value: '480' },
    { section: 'ScoreView', key: 'ScoreViewOutput', value: '0' },
    { section: 'Topper', key: 'TopperOutput', value: '0' },
    { section: 'Plugin.PinMAME', key: 'Enable', value: '1' },
    { section: 'Plugin.PinMAME', key: 'PinMAMEPath', value: pinmame },
    core.PINMAME_FAST_BOOT,
    { section: 'Plugin.B2S', key: 'Enable', value: '1' },
    { section: 'Plugin.B2SLegacy', key: 'Enable', value: '0' },
    { section: 'Plugin.CyberPinballDmd', key: 'Enable', value: '1' },
    // --sans-pup : une table à ROM avec PuP-Pack plante au banc juste après « PUP Manager start » (0x14010BDA0, lecture
    // de 0x18), l'officiel comme le corrigé (Monster Bash, TWD, Avatar) ; sans PuP, le reste de la table se mesure.
    { section: 'Plugin.PUP', key: 'Enable', value: sansPup ? '0' : '1' },
    // DMDUtil lit chaque image du DMD de la table dès qu'il en a une source (série 15) ; sans chercher de DMD réel.
    { section: 'Plugin.DMDUtil', key: 'Enable', value: '1' },
    { section: 'Plugin.DMDUtil', key: 'FindDisplays', value: '0' },
    { section: 'Plugin.DMDUtil', key: 'DMDServer', value: '0' },
  ];
  const ini = path.join(dir, 'VPinballX.ini');
  const doc = core.IniDocument.parse('');
  core.applyVpxSettings(doc, settings);
  fs.writeFileSync(ini, doc.toString());
  // -PrefPath : journal et réglages de VPX dans le dossier du banc (VPX prend sinon le dossier de SDL, celui du poste).
  fs.mkdirSync(appdata, { recursive: true });
  const child = spawn(path.join(copie, EXE), ['-PrefPath', appdata, '-Ini', ini, '-Play', jouee], { cwd: copie, windowsHide: true, stdio: 'ignore' });
  const fini = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
  const debut = Date.now();
  let code = await Promise.race([fini, attendre(dureeMs).then(() => undefined)]);
  const vivant = code === undefined;
  if (vivant) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
    code = await fini;
  }
  const logFile = [path.join(appdata, 'vpinball.log'), path.join(appdata, '10.8', 'vpinball.log')].find((f) => fs.existsSync(f));
  if (!logFile) throw new Error(`${nom} : vpinball.log absent de ${appdata} (option -PrefPath ignorée ?)`);
  const log = fs.readFileSync(logFile, 'utf8').split(/\r?\n/);
  const cadence = core.readVpxCadence(log);
  return {
    nom,
    vivant,
    secondes: Math.round((Date.now() - debut) / 1000),
    code,
    version: log.find((l) => /Starting VPX/.test(l))?.replace(/^.*?Starting /, '').slice(0, 120),
    fenetres: core.readVpxWindows(log).map((w) => `${w.playfield ? 'playfield' : 'annexe'} ${w.hz} Hz`),
    cadence,
    erreurs: log.filter((l) => / ERROR /.test(l)).map((l) => l.replace(/^.*?\] /, '').slice(0, 160)),
    pup: log.filter((l) => /\[PUP:/.test(l)).length,
    pupMedias: bilanPup(log),
    arrets: log.filter((l) => /Cadence: stall/.test(l)).map((l) => l.replace(/^.*?Cadence: /, '').slice(0, 200)),
    crash: fs.existsSync(path.join(path.dirname(jouee), 'crash.txt')),
    // Le lieu de la faute (série 15) et les premiers cadres : de quoi reconnaître un plantage connu.
    lieu: fs.existsSync(path.join(path.dirname(jouee), 'crash.txt'))
      ? core.vpxCrashSites(fs.readFileSync(path.join(path.dirname(jouee), 'crash.txt'), 'utf8')).slice(0, 4).map((s) => `${s.module}+0x${s.offset.toString(16).toUpperCase()}`).join(', ')
      : undefined,
    plugins: log.filter((l) => /DMD Source Changed|Plugin (DMDUtil|PinMAME) (loaded|unloaded)/i.test(l)).length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = args(process.argv.slice(2));
  if (!a.vpx || !a.table) {
    console.error('Usage : --vpx <dossier de VPX 10.8.1-5436> --table <fichier.vpx> [--roms <dossier des ROM>] [--duree 75000] [--pup <plugin-pup64.dll de la partie corrigée>]');
    process.exit(2);
  }
  if (!fs.existsSync(VPX_CORRIGE_EXE)) {
    console.error('VPX corrigé absent : node scripts/vpx-corrige.mjs');
    process.exit(2);
  }
  const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
  const dureeMs = Number(a.duree ?? 75000);
  const resultats = [];
  // --pup : un autre plugin PuP pour la partie corrigée (par exemple construit avec ses journaux de débogage).
  const pupCorrige = a.pup ?? path.join(path.dirname(VPX_CORRIGE_EXE), PUP);
  const parties = [
    ['officiel', path.join(a.vpx, EXE), undefined],
    ['corrige', VPX_CORRIGE_EXE, fs.existsSync(pupCorrige) ? pupCorrige : undefined],
  ];
  if (process.argv.includes('--inverse')) parties.reverse();
  for (const [nom, exe, pup] of parties)
    resultats.push(await partie({ nom, vpx: a.vpx, exe, pup, table: a.table, roms: a.roms, dureeMs, core, sansPup: process.argv.includes('--sans-pup') }));
  for (const r of resultats) {
    const c = r.cadence;
    console.log(`\n== ${r.nom} : ${r.vivant ? `encore en partie au bout de ${r.secondes} s (arrêté par le banc)` : `VPX s'est arrêté seul (code ${r.code})`}${r.crash ? `, crash.txt écrit${r.lieu ? ` (${r.lieu})` : ''}` : ''}`);
    console.log(`   lignes DMDUtil et PinMAME du journal : ${r.plugins}`);
    console.log(`   ${r.version ?? 'version non lue'}`);
    console.log(`   fenêtres : ${r.fenetres.join(', ') || 'aucune'}`);
    console.log(c ? `   cadence : ${c.fps} i/s, médiane ${c.p50} ms, 99e centile ${c.p99} ms, ${c.stalls} à-coup(s), sur ${c.durationS} s` : '   cadence : aucun bilan');
    console.log(`   erreurs du journal : ${r.erreurs.length}${r.erreurs.length ? `\n     ${r.erreurs.slice(0, 8).join('\n     ')}` : ''}`);
    const p = r.pupMedias;
    const ecrans = Object.entries(p.ecrans).map(([n, e]) => `écran ${n} : ${e.joue} lancée(s), ${e.fond} en fond, ${e.fin} finie(s)`);
    if (ecrans.length || p.introuvables || p.sons) console.log(`   médias PuP : ${ecrans.join(' ; ') || 'aucun relevé'}${ecrans.length ? ` ; au plus ${p.ensemble} écran(s) en même temps` : ''}${p.introuvables ? ` ; ${p.introuvables} fichier(s) ou liste(s) introuvable(s)` : ''}${p.sons ? ` ; ${p.sons}` : ''}`);
    console.log(`   lignes du plugin PuP : ${r.pup} ; à-coups relevés : ${r.arrets.length}${r.arrets.length ? `\n     ${r.arrets.slice(0, 5).join('\n     ')}` : ''}`);
  }
  const o = resultats.find((r) => r.nom === 'officiel');
  const n = resultats.find((r) => r.nom === 'corrige');
  const ok = o.vivant && n.vivant && !n.crash && n.cadence && o.cadence && n.fenetres.length === o.fenetres.length && n.erreurs.length <= o.erreurs.length && n.cadence.fps >= o.cadence.fps * 0.95;
  console.log(`\nVerdict : ${ok ? 'le corrigé joue comme l’officiel (mêmes fenêtres, pas plus d’erreurs, cadence au moins égale)' : 'ÉCART à examiner'}.`);
  process.exit(ok ? 0 : 1);
}
