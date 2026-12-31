// Banc du volume d'une source de son réglé en direct : le vrai VPX 10.8.1 avec le plugin « CyberPinballDmd »
// (packages/vpx-vision3d/src/son-direct.cpp), sur une table à PuP-Pack (--source pup, défaut), à ROM (--source rom)
// ou à sons AltSound (--source altsound). Le son ne sort sur aucun haut-parleur : SDL l'écrit dans un fichier (pilote « disk », 16 bits stéréo 44,1 kHz). Un plugin de banc
// (packages/vpx-vision3d/test/son-ton.cpp) remplace le son de la source par un son pur à 997 Hz, d'amplitude 0,25 :
// son niveau se lit seul dans le fichier, malgré les autres sons de la table ; il donne aussi le focus au plateau,
// sans quoi la partie reste en pause sur le bureau caché. Le volume est changé en cours de partie
// par le code du menu des MagnaSave (app/dist/table-mix.js).
// À lancer par scripts/banc-son-pup.ps1, sur le bureau caché, après npm run build et node scripts/vision3d.mjs.
//   node scripts/banc-son-pup.mjs --vpx <dossier de VPX 10.8.1> --table <fichier.vpx> [--source pup|rom|altsound] [--phase <ms>] [--paliers 100,0,200,50] [--lancement <volume>]
// --lancement : la table part avec ce volume déjà enregistré, mesuré avant tout réglage (0 et 200 ne tiennent pas dans
// le gain du .ini : le plugin complète). MusicVolume à 50 laisse la place à 200 % (quatre fois l'amplitude) sans saturer.

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copieVpx } from './banc-vpx.mjs';
import { BANC_PUP_PLUGIN } from './banc-pup-dmd.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].slice(2)] = process.argv[i + 1];
if (!args.vpx || !args.table) {
  console.error('node scripts/banc-son-pup.mjs --vpx <dossier de VPX> --table <fichier.vpx>');
  process.exit(2);
}
const dureePhase = Number(args.phase ?? 10000);
const paliers = String(args.paliers ?? '100,0,200,50,0,100').split(',').map(Number);

const SOURCES = { pup: 'PUP', rom: 'PinMAME', altsound: 'AltSound' };
const SOURCE = SOURCES[args.source ?? 'pup'];
if (!SOURCE) {
  console.error(`--source ${args.source} : pup, rom ou altsound`);
  process.exit(2);
}
const kind = SOURCE === 'PUP' ? 'pup' : 'rom';
const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
const mix = require(path.join(repo, 'app', 'dist', 'table-mix.js'));
const copie = copieVpx(args.vpx);
const plugin = path.join(copie, 'plugins', 'cyberpinball-dmd');
fs.mkdirSync(plugin, { recursive: true });
fs.copyFileSync(BANC_PUP_PLUGIN, path.join(plugin, path.basename(BANC_PUP_PLUGIN)));
fs.copyFileSync(path.join(repo, 'packages', 'vpx-vision3d', 'cyberpinball-dmd.cfg'), path.join(plugin, 'plugin.cfg'));
// Le son pur, dans la copie de VPX réservée aux bancs ; sans son activation dans le .ini, VPX ne le charge pas.
const ton = path.join(copie, 'plugins', 'banc-son-ton');
const TON_DLL = 'plugin-bancsonton64.dll';
fs.mkdirSync(ton, { recursive: true });
fs.copyFileSync(path.join(path.dirname(BANC_PUP_PLUGIN), TON_DLL), path.join(ton, TON_DLL));
fs.writeFileSync(path.join(ton, 'plugin.cfg'), `[configuration]
id = "BancSonTon"
name = "Banc son pur"
description = "Banc"
author = "Cyber Pinball"
version = "1.0"
link = ""

[libraries]
windows.x64 = "${TON_DLL}"
`);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-son-pup-'));
const journal = path.join(dir, 'dmd.txt');
const sortie = path.join(dir, 'son.raw');
const ini = path.join(dir, 'VPinballX.ini');
const doc = core.IniDocument.parse('');
core.applyVpxSettings(doc, [
  ...core.VPX_PLAY_SETTINGS,
  { section: 'Player', key: 'MusicVolume', value: '50' },
  { section: 'Player', key: 'SoundVolume', value: '0' },
  { section: 'Player', key: 'SyncMode', value: '0' },
  { section: 'Player', key: 'MaxFramerate', value: '60' },
  { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
  { section: 'Player', key: 'PlayfieldWidth', value: '640' },
  { section: 'Player', key: 'PlayfieldHeight', value: '480' },
  { section: 'Plugin.PUP', key: 'Enable', value: kind === 'pup' ? '1' : '0' },
  { section: 'Plugin.PinMAME', key: 'Enable', value: '1' },
  { section: 'Plugin.AltSound', key: 'Enable', value: SOURCE === 'AltSound' ? '1' : '0' },
  { section: 'Plugin.B2S', key: 'Enable', value: '0' },
  { section: 'Plugin.CyberPinballDmd', key: 'Enable', value: '1' },
  { section: 'Plugin.BancSonTon', key: 'Enable', value: '1' },
  { section: 'Plugin.CyberPinballDmd', key: 'LogFile', value: journal },
]);
fs.writeFileSync(ini, doc.toString());
const source = path.dirname(args.table);
const jouee = path.join(dir, path.basename(args.table));
fs.copyFileSync(args.table, jouee);
for (const ext of ['.vbs', '.directb2s', '.ini']) {
  const voisin = args.table.replace(/\.vpx$/i, ext);
  if (fs.existsSync(voisin)) fs.copyFileSync(voisin, jouee.replace(/\.vpx$/i, ext));
}
for (const sous of ['pupvideos', 'cache', 'music', 'altsound']) {
  if (fs.existsSync(path.join(source, sous))) fs.symlinkSync(path.join(source, sous), path.join(dir, sous), 'junction');
}
// PinMAME écrit dans ce dossier (nvram) : une copie, la bibliothèque n'est pas touchée.
if (fs.existsSync(path.join(source, 'pinmame'))) core.copyTree(path.join(source, 'pinmame'), path.join(dir, 'pinmame'));
// folder : le vrai dossier de la table (la jonction pupvideos de la copie n'est pas vue comme un dossier).
const partie = { table: { id: 'banc', file: jouee, folder: source, title: 'Banc' }, configurationIni: ini, dataDir: path.join(dir, 'data') };
const lancement = args.lancement === undefined ? undefined : Number(args.lancement);
if (lancement !== undefined) {
  const iniTable = core.findTableIni(jouee).path;
  mix.chooseTableMix(
    { table: partie.table, dataDir: partie.dataDir, readTableIni: () => core.readTextIfExists(iniTable), writeTableIni: (texte) => fs.writeFileSync(iniTable, texte), readGlobalIni: () => core.readTextIfExists(ini) },
    kind,
    lancement,
  );
  console.log(`Lancement à ${lancement} % : ${core.readTextIfExists(iniTable).split(/\r?\n/).filter((l) => l.startsWith('AudioSource.')).join(', ')}`);
}
mix.prepareSoundDirect(partie, console.log);
const env = { ...process.env, SDL_AUDIO_DRIVER: 'disk', SDL_AUDIODRIVER: 'disk', SDL_AUDIO_DISK_OUTPUT_FILE: sortie, CYBERPINBALL_BANC_SOURCE: SOURCE };
const child = spawn(path.join(copie, 'VPinballX_BGFX64.exe'), ['-Ini', ini, '-Play', jouee], { cwd: copie, env, windowsHide: true, stdio: 'ignore' });
const lire = () => (fs.existsSync(journal) ? fs.readFileSync(journal, 'utf8') : '');
const taille = () => (fs.existsSync(sortie) ? fs.statSync(sortie).size : 0);
const fini = new Promise((resolve) => child.on('exit', resolve));
const phases = [];
// Les jonctions vers la bibliothèque retirées (la jonction seule), même après un échec : le dossier du banc peut
// alors être effacé sans risque.
function retirerJonctions() {
  for (const sous of fs.readdirSync(dir)) {
    const chemin = path.join(dir, sous);
    if (fs.lstatSync(chemin).isSymbolicLink()) fs.rmdirSync(chemin);
  }
}
try {
  const t0 = Date.now();
  while (!lire().includes(`son ${SOURCE} recu`) && Date.now() - t0 < 150000 && child.exitCode === null) await attendre(500);
  if (!lire().includes(`son ${SOURCE} recu`)) throw new Error(`Aucun son de ${SOURCE} reçu (VPX ${child.exitCode ?? 'en cours'}).\n${lire()}`);
  const session = mix.startGainVolume(kind, { ...partie, pid: child.pid }, console.log);
  if (!session) throw new Error(`La table ne propose pas ce réglage (${kind}).`);
  for (const palier of lancement === undefined ? paliers : [undefined, ...paliers]) {
    const note = palier === undefined ? 'au lancement' : session.set(palier);
    await attendre(1000); // le son déjà en file
    const debut = taille();
    const t = Date.now();
    await attendre(dureePhase);
    phases.push({ palier: palier ?? lancement, note, debut, fin: taille(), ms: Date.now() - t });
  }
  session.end();
} finally {
  if (child.exitCode === null) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  retirerJonctions();
}
await fini;

/** Le fichier du son, dès que Windows le rend (VPX tué le tient encore un instant). */
async function lireSon() {
  for (let essai = 0; ; essai++) {
    try {
      return fs.readFileSync(sortie);
    } catch (error) {
      if (essai >= 60) throw error;
      await attendre(500);
    }
  }
}
const brut = await lireSon();
const AMPLITUDE = 0.125; // 0,25 au plugin de banc, MusicVolume à 50
/** La courbe du cœur (volumeGain), redite ici : le banc juge ce qui sort, pas la fonction qui l'a calculé. */
const attendu = (palier) => AMPLITUDE * (palier / 100) ** 2;
const FREQUENCE_SORTIE = 44100;
/** Dix périodes du son pur, un centième de seconde : un pack envoie parfois des sons aussi brefs que 25 ms. */
const BLOC = Math.round((10 * FREQUENCE_SORTIE) / 997);
/**
 * Amplitude du son pur (algorithme de Goertzel, voie gauche). Ne comptent que les blocs où il est seul et entier : son
 * énergie est celle du bloc, à 2 % près. Un PuP-Pack joue par à-coups, plusieurs vidéos à la fois (leurs sons
 * s'ajoutent), et la table a sa propre musique : la médiane de tous les blocs n'y dit rien. Parmi ces blocs, le niveau
 * le plus fréquent, à 2 % près ; 0 si le son pur n'est jamais là.
 */
function niveau(debut, fin) {
  const k = 2 * Math.cos((2 * Math.PI * 997) / FREQUENCE_SORTIE);
  const seuls = [];
  for (let d = Math.ceil(debut / 4) * 4; d + BLOC * 4 <= Math.min(fin, brut.length); d += BLOC * 4) {
    let s1 = 0;
    let s2 = 0;
    let energie = 0;
    for (let i = 0; i < BLOC; i++) {
      const v = brut.readInt16LE(d + i * 4) / 32768;
      energie += v * v;
      const s = v + k * s1 - s2;
      s2 = s1;
      s1 = s;
    }
    const amplitude = (2 * Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2))) / BLOC;
    const efficace = Math.sqrt((2 * energie) / BLOC);
    if (efficace > 0.0005 && Math.abs(amplitude - efficace) < 0.02 * efficace) seuls.push(amplitude);
  }
  seuls.sort((a, b) => a - b);
  let mieux = 0;
  let valeur = 0;
  for (let i = 0, j = 0; i < seuls.length; i++) {
    while (j < seuls.length && seuls[j] <= seuls[i] * 1.02) j++;
    if (j - i > mieux) {
      mieux = j - i;
      valeur = seuls[i + ((j - i) >> 1)];
    }
  }
  return valeur;
}
console.log(`--- ${dir} ; ${brut.length} octets ---`);
for (const p of phases) console.log(`${String(p.palier).padStart(3)} % : son pur ${niveau(p.debut, p.fin).toFixed(4)}, attendu ${attendu(p.palier).toFixed(4)}  « ${p.note} »`);
console.log(lire().split(/\r?\n/).filter((l) => l.startsWith('son ')).join('\n'));
// Tolérance : 3 % du niveau attendu, et au silence, rien du son pur.
const ok = phases.length === paliers.length + (lancement === undefined ? 0 : 1) && phases.every((p) => Math.abs(niveau(p.debut, p.fin) - attendu(p.palier)) <= 0.03 * attendu(p.palier));
console.log(ok ? 'OK : le niveau suit le réglage pendant la partie.' : 'ÉCHEC : le niveau ne suit pas le réglage.');
process.exit(ok ? 0 : 1);
