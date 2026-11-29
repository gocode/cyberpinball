// Banc de l'écran DMD d'un PuP-Pack sur le DMD réel (bêta) : le vrai VPX 10.8.1 en 2D, avec PUP, ScoreView et le plugin
// « CyberPinballDmd » (packages/vpx-vision3d/src/pup-dmd.cpp), sur une table à PuP-Pack. Un faux dmdserver (ce script)
// reçoit les images DMDStream que le plugin envoie, comme le ferait le vrai (packages/dmdserver), et les compte.
// Deux parties, les deux cas de la conception :
//   fenetre  : ScoreViewOutput = 1, le rendu du plugin devant celui de PUP (tee : un seul appel du Render de PUP) ;
//   sans     : ScoreViewOutput = 0, aucune fenêtre : le Render de PUP est appelé par le plugin lui-même, sur un
//              contexte logiciel (fil, absence de plantage, LibAV et isUsableRoot de PUP).
// À lancer par scripts/banc-pup-dmd.ps1, sur le bureau caché.
//   node scripts/banc-pup-dmd.mjs --vpx <dossier de VPX 10.8.1> --table <fichier.vpx> [--mode fenetre|sans|tous]
//        [--duree <ms>] [--dmd 128x32] [--racine 1|5] [--cadrage 0|1]
// Construit d'abord : node scripts/vision3d.mjs. VPX est copié une fois dans le dossier temporaire ; la table jouée
// est une copie, son dossier pupvideos relié par une jonction (rien n'est écrit dans la bibliothèque).

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { copieVpx } from './banc-vpx.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BANC_PUP_PLUGIN = path.join(repo, 'build', 'vision3d', 'Release', 'plugin-cyberpinballdmd64.dll');
const VPX_EXE = 'VPinballX_BGFX64.exe';
const ENTETE = 25;

/** Le faux dmdserver : lit les images DMDStream (25 octets d'en-tête, puis RVB24) de chaque client. */
export function serveurImages(port) {
  const etat = { images: [], clients: 0, superposition: 0, autres: 0, derniere: undefined };
  const serveur = net.createServer((socket) => {
    etat.clients++;
    let tampon = Buffer.alloc(0);
    socket.on('data', (morceau) => {
      tampon = Buffer.concat([tampon, morceau]);
      for (;;) {
        if (tampon.length < ENTETE) return;
        if (tampon.toString('latin1', 0, 9) !== 'DMDStream') return socket.destroy();
        const mode = tampon.readUInt32BE(11);
        const largeur = tampon.readUInt16BE(15);
        const hauteur = tampon.readUInt16BE(17);
        const disconnectOthers = tampon.readUInt8(20);
        const longueur = tampon.readUInt32BE(21);
        if (tampon.length < ENTETE + longueur) return;
        const rvb = tampon.subarray(ENTETE, ENTETE + longueur);
        tampon = tampon.subarray(ENTETE + longueur);
        if (disconnectOthers === 2) etat.superposition++;
        else etat.autres++;
        let allumes = 0;
        let somme = 0;
        for (let i = 0; i < rvb.length; i += 3) {
          const v = rvb[i] + rvb[i + 1] + rvb[i + 2];
          if (v > 30) allumes++;
          somme += v;
        }
        const image = { t: Date.now(), mode, largeur, hauteur, longueur, allumes, moyenne: somme / Math.max(1, rvb.length), rvb: Buffer.from(rvb) };
        etat.images.push({ ...image, rvb: undefined });
        if (allumes > 0) etat.derniere = image;
      }
    });
    socket.on('error', () => {});
  });
  return new Promise((resolve, reject) => {
    serveur.once('error', reject);
    serveur.listen(port, '127.0.0.1', () => resolve({ etat, fermer: () => serveur.close() }));
  });
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Les lignes « pup-dmd … » du journal du plugin. */
export function lireJournal(texte) {
  return texte
    .split(/\r?\n/)
    .filter((l) => l.includes('pup-dmd'))
    .map((l) => l.replace(/^.*?(pup-dmd)/, '$1'));
}

/** PPM (P6) écrit par le plugin (PupDmdDump), ou undefined. */
export function lirePpm(fichier) {
  if (!fs.existsSync(fichier)) return undefined;
  const b = fs.readFileSync(fichier);
  const m = /^P6\n(\d+) (\d+)\n255\n/.exec(b.toString('latin1', 0, 32));
  if (!m) return undefined;
  const largeur = Number(m[1]);
  const hauteur = Number(m[2]);
  return { largeur, hauteur, rvb: b.subarray(m[0].length) };
}

/** Une partie : `mode` fenetre ou sans, `dureeMs` après la première image reçue. */
export async function partie({ vpx, table, mode = 'fenetre', dureeMs = 20000, dmd = { width: 128, height: 32 }, racine = 1, cadrage = 0, chargementMs = 90000, port = 16789 + (mode === 'sans' ? 1 : 0) }) {
  if (!fs.existsSync(BANC_PUP_PLUGIN)) throw new Error('Plugin absent : node scripts/vision3d.mjs.');
  const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
  const copie = copieVpx(vpx);
  const plugin = path.join(copie, 'plugins', 'cyberpinball-dmd');
  fs.mkdirSync(plugin, { recursive: true });
  fs.copyFileSync(BANC_PUP_PLUGIN, path.join(plugin, path.basename(BANC_PUP_PLUGIN)));
  fs.copyFileSync(path.join(repo, 'packages', 'vpx-vision3d', 'cyberpinball-dmd.cfg'), path.join(plugin, 'plugin.cfg'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-pup-dmd-'));
  const layouts = core.prepareScoreViewLayouts(path.join(copie, 'plugins', 'scoreview', 'layouts'), dir);
  const log = path.join(dir, 'dmd.txt');
  const dump = path.join(dir, 'dmd.ppm');
  const fenetre = mode === 'fenetre';
  const settings = [
    ...core.VPX_PLAY_SETTINGS,
    { section: 'Player', key: 'MusicVolume', value: '0' },
    { section: 'Player', key: 'SoundVolume', value: '0' },
    { section: 'Player', key: 'SyncMode', value: '0' },
    { section: 'Player', key: 'MaxFramerate', value: '60' },
    { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
    { section: 'Player', key: 'PlayfieldWndX', value: '0' },
    { section: 'Player', key: 'PlayfieldWndY', value: '0' },
    { section: 'Player', key: 'PlayfieldWidth', value: '640' },
    { section: 'Player', key: 'PlayfieldHeight', value: '480' },
    { section: 'Backglass', key: 'BackglassOutput', value: '0' },
    { section: 'Topper', key: 'TopperOutput', value: '0' },
    { section: 'ScoreView', key: 'ScoreViewOutput', value: fenetre ? '1' : '0' },
    { section: 'ScoreView', key: 'ScoreViewFullScreen', value: '0' },
    { section: 'ScoreView', key: 'ScoreViewWndX', value: '700' },
    { section: 'ScoreView', key: 'ScoreViewWndY', value: '0' },
    { section: 'ScoreView', key: 'ScoreViewWidth', value: '512' },
    { section: 'ScoreView', key: 'ScoreViewHeight', value: '128' },
    // Le rendu du plugin devant tous les autres ; PUP coupé (jamais deux appels de son Render).
    { section: 'ScoreView', key: 'Priority.CyberPinballDmd.Pup', value: '100' },
    { section: 'ScoreView', key: 'Priority.PUP', value: '-1' },
    { section: 'Plugin.PUP', key: 'Enable', value: '1' },
    { section: 'Plugin.B2S', key: 'Enable', value: '0' },
    { section: 'Plugin.ScoreView', key: 'Enable', value: '1' },
    ...(layouts ? [{ section: 'Plugin.ScoreView', key: 'LayoutFolder', value: layouts }] : []),
    { section: 'Plugin.CyberPinballDmd', key: 'Enable', value: '1' },
    { section: 'Plugin.CyberPinballDmd', key: 'LogFile', value: log },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmd', value: '1' },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmdWidth', value: String(dmd.width) },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmdHeight', value: String(dmd.height) },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmdRoot', value: String(racine) },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmdFit', value: String(cadrage) },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmdPort', value: String(port) },
    { section: 'Plugin.CyberPinballDmd', key: 'PupDmdDump', value: dump },
  ];
  const ini = path.join(dir, 'VPinballX.ini');
  const doc = core.IniDocument.parse('');
  core.applyVpxSettings(doc, settings);
  fs.writeFileSync(ini, doc.toString());
  const dossierTable = path.dirname(table);
  const jouee = path.join(dir, path.basename(table));
  fs.copyFileSync(table, jouee);
  for (const ext of ['.vbs', '.directb2s', '.ini']) {
    const voisin = table.replace(/\.vpx$/i, ext);
    if (fs.existsSync(voisin)) fs.copyFileSync(voisin, jouee.replace(/\.vpx$/i, ext));
  }
  for (const sous of ['pupvideos', 'cache']) {
    const source = path.join(dossierTable, sous);
    if (fs.existsSync(source)) fs.symlinkSync(source, path.join(dir, sous), 'junction');
  }
  const serveur = await serveurImages(port);
  const child = spawn(path.join(copie, VPX_EXE), ['-Ini', ini, '-Play', jouee], { cwd: copie, windowsHide: true, stdio: 'ignore' });
  const fini = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
  const lire = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '');
  let plante;
  let debut;
  try {
    const t0 = Date.now();
    while (!serveur.etat.images.length) {
      if (Date.now() - t0 > chargementMs) break;
      if (child.exitCode !== null) {
        plante = child.exitCode;
        break;
      }
      await attendre(500);
    }
    debut = Date.now();
    while (Date.now() - debut < dureeMs && child.exitCode === null) await attendre(500);
    if (child.exitCode !== null && plante === undefined) plante = child.exitCode;
  } finally {
    const vivant = child.exitCode === null;
    if (vivant) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
    await fini;
    serveur.fermer();
  }
  return { dir, journal: lire(), lignes: lireJournal(lire()), images: serveur.etat.images, derniere: serveur.etat.derniere, clients: serveur.etat.clients, superposition: serveur.etat.superposition, plante, ppm: lirePpm(dump), dump };
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1];
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = args(process.argv.slice(2));
  if (!a.vpx || !a.table) {
    console.error('node scripts/banc-pup-dmd.mjs --vpx <dossier de VPX> --table <fichier.vpx> [--mode fenetre|sans|tous]');
    process.exit(2);
  }
  const [dl, dh] = (a.dmd ?? '128x32').split('x').map(Number);
  const modes = a.mode === 'fenetre' || a.mode === 'sans' ? [a.mode] : ['fenetre', 'sans'];
  let ok = true;
  for (const mode of modes) {
    const r = await partie({ vpx: a.vpx, table: a.table, mode, dureeMs: Number(a.duree ?? 20000), dmd: { width: dl, height: dh }, racine: Number(a.racine ?? 1), cadrage: Number(a.cadrage ?? 0) });
    const vues = r.images.filter((i) => i.allumes > 0).length;
    console.log(`--- ${mode} (${r.dir}) ---`);
    for (const l of r.lignes.slice(0, 30)) console.log(`  ${l}`);
    console.log(`images reçues : ${r.images.length} (superposition ${r.superposition}), non noires : ${vues}, clients : ${r.clients}${r.plante !== undefined ? `, VPX arrêté (code ${r.plante})` : ''}`);
    if (r.images[0]) console.log(`première image : ${r.images[0].largeur}x${r.images[0].hauteur} mode ${r.images[0].mode}`);
    if (!r.images.length || r.plante !== undefined) ok = false;
  }
  console.log(ok ? 'banc PuP-Pack sur le DMD réel : des images reçues' : 'banc PuP-Pack sur le DMD réel : ÉCHEC (voir ci-dessus)');
  process.exit(ok ? 0 : 1);
}
