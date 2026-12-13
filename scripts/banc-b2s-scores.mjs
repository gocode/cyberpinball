// Banc des scores du backglass sans ROM (série 25 du VPX corrigé, correctif 24) : la table vide de VPX, un .directb2s
// fabriqué ici (rouleaux et segments) et un script qui donne des scores entiers par B2SSetScore, comme les tables sans
// ROM. VPX écrit l'image du backglass (-CaptureAttract), et le banc relit chaque chiffre : avec le plugin B2S officiel,
// puis avec le corrigé. Tout se fait sur des copies (VPX, table, préférences) ; rien du poste n'est touché.
// À lancer par scripts/banc-b2s-scores.ps1 (bureau caché).
//   node scripts/banc-b2s-scores.mjs --vpx <dossier de VPX 10.8.1-5436> [--sortie <dossier des images>] [--garder]
// Construit d'abord : node scripts/vpx-corrige.mjs.

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VPX_CORRIGE_B2S, VPX_CORRIGE_EXE } from './vpx-corrige.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = 'VPinballX_BGFX64.exe';
const LARGEUR = 1024;
const HAUTEUR = 768;

/** Une couleur franche par chiffre de rouleau : le chiffre affiché se relit au milieu de sa case. */
const COULEURS = [
  [255, 255, 255], [255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0],
  [255, 0, 255], [0, 255, 255], [255, 128, 0], [128, 0, 255], [128, 128, 128],
];

/**
 * Les afficheurs : `attendu` est ce que le joueur doit lire ('.' : chiffre éteint). `appel` : l'ordre du script ;
 * `tard` : donné pendant la partie, une fois le backglass chargé (les autres arrivent pendant son chargement).
 */
const AFFICHEURS = [
  { id: 1, type: 'Essai_0', chiffres: 6, y: 20, attendu: '123456', appel: 'B2SSetScore 1, 123456' },
  { id: 2, type: 'Essai_0', chiffres: 6, y: 110, attendu: '000090', appel: 'B2SSetScore 2, 90', joueur: 2, tard: true },
  { id: 3, type: 'Essai_0', chiffres: 6, y: 200, attendu: '007850', appel: 'B2SSetScorePlayer1 7850', joueur: 1 },
  { id: 4, type: 'Essai_0', chiffres: 2, y: 290, attendu: '07', appel: 'B2SSetScoreDigit 20, 7' },
  { id: 5, type: 'Dream7LED7', chiffres: 7, y: 380, attendu: '..12340', appel: 'B2SSetScore 5, 12340' },
  { id: 6, type: 'Dream7LED14', chiffres: 7, y: 470, attendu: '9056781', appel: 'B2SSetScore 6, 9056781', tard: true },
  { id: 7, type: 'RenderedLED7', chiffres: 7, y: 560, attendu: '......8', appel: 'B2SSetScore 7, 8' },
  { id: 8, type: 'Essai_0', chiffres: 4, y: 650, attendu: 'caché', appel: 'B2SSetScore 8, 1111', cache: true },
];
const X = 60;
const LARGEUR_CHIFFRE = 60;
const HAUTEUR_CHIFFRE = 80;

function image(core, w, h, [r, v, b]) {
  const data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set([r, v, b, 255], i);
  return core.encodePng({ width: w, height: h, data }).toString('base64');
}

export function backglass(core) {
  const score = (a) =>
    `<Score Parent="Backglass" ID="${a.id}" B2SStartDigit="0" B2SScoreType="0" B2SPlayerNo="${a.joueur ?? 0}" ReelType="${a.type}" ReelLitColor="255.69.0" ReelDarkColor="15.15.15" Glow="0" Thickness="0" Shear="0" Digits="${a.chiffres}" Spacing="0" DisplayState="${a.cache ? 1 : 0}" LocX="${X}" LocY="${a.y}" Width="${a.chiffres * LARGEUR_CHIFFRE}" Height="${HAUTEUR_CHIFFRE}" />`;
  return `<?xml version="1.0" encoding="utf-8"?>
<DirectB2SData Version="1.2"><Name Value="Essai" /><TableType Value="1" /><DMDType Value="0" /><GrillHeight Value="0" />
<Scores ReelCountOfIntermediates="0" ReelRollingDirection="Up" ReelRollingInterval="0">${AFFICHEURS.map(score).join('\n')}</Scores>
<Reels><Images>${COULEURS.map((c, i) => `<Image Name="Essai_${i}" CountOfIntermediates="0" Image="${image(core, 32, 48, c)}" />`).join('')}</Images></Reels>
<Illumination /><Animations />
<Images><BackglassImage Value="${image(core, LARGEUR, HAUTEUR, [0, 0, 0])}" /></Images></DirectB2SData>`;
}

export function script() {
  const appels = (tard) => AFFICHEURS.filter((a) => Boolean(a.tard) === tard).map((a) => `  Controller.${a.appel}`);
  return ['Option Explicit', 'Dim Controller', 'Set Controller = CreateObject("B2S.Server")', 'Controller.B2SName = "essai"', 'Controller.Run', ...appels(false),
    'LeftSlingShot.TimerInterval = 5000', 'LeftSlingShot.TimerEnabled = True', 'Sub LeftSlingShot_Timer', '  LeftSlingShot.TimerEnabled = False', ...appels(true), 'End Sub', ''].join('\r\n');
}

/** Les segments allumés d'une case, en chiffre : a haut, b haut droite, c bas droite, d bas, e bas gauche, f haut gauche, g milieu. */
const SEGMENTS = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', abc: '7', abcdefg: '8', abcdfg: '9', '': '.' };
/** Milieu de chaque segment dans sa case (formes penchées de VPX : assets/7seg-williams.png et 14seg-williams.png), lu à 3 pixels près. */
const ZONES = { a: [0.5, 0.14], b: [0.67, 0.28], c: [0.62, 0.55], d: [0.38, 0.69], e: [0.2, 0.55], f: [0.27, 0.28], g: [0.45, 0.41] };

/** Relit un afficheur sur l'image du backglass. */
export function lire(img, a) {
  const sx = img.width / LARGEUR;
  const sy = img.height / HAUTEUR;
  const px = (x, y) => [...img.data.subarray((Math.round(y * sy) * img.width + Math.round(x * sx)) * 4).subarray(0, 3)];
  let lu = '';
  for (let i = 0; i < a.chiffres; i++) {
    const x = X + i * LARGEUR_CHIFFRE;
    if (a.type.startsWith('Essai')) {
      const p = px(x + LARGEUR_CHIFFRE / 2, a.y + HAUTEUR_CHIFFRE / 2);
      const ecarts = COULEURS.map((c) => Math.hypot(...c.map((v, k) => v - p[k])));
      const n = ecarts.indexOf(Math.min(...ecarts));
      lu += Math.max(...p) < 40 ? '.' : ecarts[n] < 90 ? String(n) : '?';
      continue;
    }
    let allumes = '';
    for (const [nom, [u, v]] of Object.entries(ZONES)) {
      let max = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) max = Math.max(max, ...px(x + u * LARGEUR_CHIFFRE + dx, a.y + v * HAUTEUR_CHIFFRE + dy));
      if (max > 200) allumes += nom;
    }
    lu += SEGMENTS[allumes] ?? '?';
  }
  return a.cache ? (/^\.+$/.test(lu) ? 'caché' : lu) : lu;
}

async function partie({ nom, vpx, plugin, dir, core }) {
  const copie = path.join(dir, 'vpx');
  if (!fs.existsSync(path.join(copie, EXE))) {
    fs.mkdirSync(copie, { recursive: true });
    const r = spawnSync('robocopy', [vpx, copie, '/E', '/XJ', '/XD', 'docs', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
    if (r.status >= 8) throw new Error(`copie de VPX impossible (robocopy ${r.status})`);
    fs.copyFileSync(VPX_CORRIGE_EXE, path.join(copie, EXE));
  }
  fs.copyFileSync(plugin, path.join(copie, 'plugins', 'b2s', VPX_CORRIGE_B2S));
  const tableDir = path.join(dir, nom);
  const prefs = path.join(tableDir, 'prefs');
  fs.mkdirSync(prefs, { recursive: true });
  const table = path.join(tableDir, 'essai.vpx');
  fs.copyFileSync(path.join(vpx, 'assets', 'strippedTable.vpx'), table);
  fs.writeFileSync(path.join(tableDir, 'essai.vbs'), script());
  fs.writeFileSync(path.join(tableDir, 'essai.directb2s'), backglass(core));
  const doc = core.IniDocument.parse('');
  const fenetre = (section, prefixe, x, w, h) => [
    { section, key: `${prefixe}FullScreen`, value: '0' },
    { section, key: `${prefixe}WndX`, value: String(x) },
    { section, key: `${prefixe}WndY`, value: '0' },
    { section, key: `${prefixe}Width`, value: String(w) },
    { section, key: `${prefixe}Height`, value: String(h) },
  ];
  core.applyVpxSettings(doc, [
    ...core.VPX_PLAY_SETTINGS,
    { section: 'Editor', key: 'EnableLog', value: '1' },
    { section: 'Player', key: 'MusicVolume', value: '0' },
    { section: 'Player', key: 'SoundVolume', value: '0' },
    ...fenetre('Player', 'Playfield', 0, 360, 640),
    { section: 'Backglass', key: 'BackglassOutput', value: '1' },
    ...fenetre('Backglass', 'Backglass', 400, LARGEUR, HAUTEUR),
    { section: 'ScoreView', key: 'ScoreViewOutput', value: '0' },
    { section: 'Topper', key: 'TopperOutput', value: '0' },
    { section: 'Plugin.B2S', key: 'Enable', value: '1' },
    { section: 'Plugin.B2SLegacy', key: 'Enable', value: '0' },
  ]);
  const ini = path.join(tableDir, 'VPinballX.ini');
  fs.writeFileSync(ini, doc.toString());
  const child = spawn(path.join(copie, EXE), ['-PrefPath', prefs, '-Ini', ini, '-CaptureAttract', '1', '1', table, 'noloop'], { cwd: copie, windowsHide: true, stdio: 'ignore' });
  let minuterie;
  const code = await Promise.race([new Promise((r) => child.on('exit', r)), new Promise((r) => (minuterie = setTimeout(() => r('délai'), 180000)))]);
  clearTimeout(minuterie);
  if (code === 'délai') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  const capture = path.join(tableDir, 'Capture');
  const fichier = fs.existsSync(capture) ? fs.readdirSync(capture).find((f) => /^Backglass_\d+.*\.qoi$/i.test(f)) : undefined;
  if (!fichier) {
    const log = [path.join(prefs, 'vpinball.log'), path.join(prefs, '10.8', 'vpinball.log')].find((f) => fs.existsSync(f));
    const erreurs = log ? fs.readFileSync(log, 'utf8').split(/\r?\n/).filter((l) => / (ERROR|FATAL|WARN) /.test(l)).slice(0, 8) : ['journal absent'];
    throw new Error(`${nom} : aucune image du backglass (VPX ${code})\n${erreurs.join('\n')}`);
  }
  return core.decodeQoi(fs.readFileSync(path.join(capture, fichier)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const valeur = (nom) => (process.argv.includes(nom) ? path.resolve(process.argv[process.argv.indexOf(nom) + 1]) : undefined);
  const vpx = valeur('--vpx');
  const corrige = path.join(path.dirname(VPX_CORRIGE_EXE), 'plugins', 'b2s', VPX_CORRIGE_B2S);
  if (!vpx || !fs.existsSync(corrige)) {
    console.error('Usage : --vpx <dossier de VPX 10.8.1-5436> [--sortie <dossier des images>] ; le VPX corrigé doit être construit (node scripts/vpx-corrige.mjs).');
    process.exit(2);
  }
  const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
  const sortie = valeur('--sortie') ?? path.join(repo, 'tmp', 'banc-b2s-scores');
  fs.mkdirSync(sortie, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-b2s-'));
  let fautes = 0;
  try {
    for (const [nom, plugin] of [['officiel', path.join(vpx, 'plugins', 'b2s', VPX_CORRIGE_B2S)], ['corrige', corrige]]) {
      const img = await partie({ nom, vpx, plugin, dir, core });
      fs.writeFileSync(path.join(sortie, `${nom}.png`), core.encodePng(img));
      console.log(`\n== ${nom}`);
      for (const a of AFFICHEURS) {
        const lu = lire(img, a);
        const juste = lu === a.attendu;
        if (nom === 'corrige' && !juste) fautes++;
        console.log(`   ${juste ? 'juste' : 'FAUX '}  ${a.type.padEnd(13)} ${a.appel.padEnd(28)} attendu ${a.attendu.padEnd(8)} lu ${lu}`);
      }
    }
  } finally {
    if (process.argv.includes('--garder')) console.log(`Dossier gardé : ${dir}`);
    else fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
  console.log(`\nVerdict : ${fautes ? `${fautes} afficheur(s) faux avec le plugin corrigé` : 'chaque score se lit en entier avec le plugin corrigé'}. Images : ${sortie}`);
  process.exit(fautes ? 1 : 0);
}
