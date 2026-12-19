// Banc du relevé des afficheurs à segments (série 31 du VPX corrigé, correctif 31) : une table à ROM jouée avec le VPX
// corrigé et son inspector (127.0.0.1), la page /api/segs lue toutes les 500 ms comme le fait l'application
// (segment-score-watch.ts) et passée au décodeur de packages/core (segscore.ts). Le banc dit les afficheurs vus (types
// et nombre d'éléments), les blocs retenus comme scores et les chiffres lus. Tout se fait sur des copies (VPX, préférences,
// ROM) ; rien du poste n'est touché. À lancer par scripts/banc-segments.ps1 (bureau caché).
//   node scripts/banc-segments.mjs --vpx <dossier de VPX 10.8.1-5436> --table <fichier.vpx> --roms <dossier des ROM> [--duree 60000] [--port 19731]
//   node scripts/banc-segments.mjs --vpx <dossier de VPX 10.8.1-5436> --jeu <nom de la ROM> --roms <dossier des ROM> [--interrupteurs 3,4]
// --jeu : sans table, la table vide de VPX et un script qui lance la ROM (VPinMAME.Controller) puis, à partir de la 10e seconde,
// frappe les interrupteurs donnés (crédit, départ, lanceur…) toutes les quelques secondes : de quoi voir les afficheurs d'une vraie partie.
// Une table à DMD n'a aucun afficheur à segments : la page répond alors une liste vide, et c'est ce que le banc contrôle.
// Construit d'abord : npm run build, puis node scripts/vpx-corrige.mjs.

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VPX_CORRIGE_B2S, VPX_CORRIGE_DMDUTIL, VPX_CORRIGE_DOF, VPX_CORRIGE_EXE, VPX_CORRIGE_INSPECTOR, VPX_CORRIGE_PINMAME, VPX_CORRIGE_PINMAME_PLUGIN } from './vpx-corrige.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = 'VPinballX_BGFX64.exe';
const PUP = path.join('plugins', 'pup', 'plugin-pup64.dll');
const LIVRES = [
  path.join('plugins', 'dof', VPX_CORRIGE_DOF),
  path.join('plugins', 'dmdutil', VPX_CORRIGE_DMDUTIL),
  path.join('plugins', 'b2s', VPX_CORRIGE_B2S),
  path.join('plugins', 'inspector', VPX_CORRIGE_INSPECTOR),
  path.join('plugins', 'pinmame', VPX_CORRIGE_PINMAME_PLUGIN),
  path.join('plugins', 'pinmame', VPX_CORRIGE_PINMAME),
];

const args = (argv) => {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[i + 1];
  return o;
};
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Le script d'une table vide qui lance une ROM et tape des interrupteurs (une rafale à intervalles réguliers). */
export function scriptJeu(jeu, interrupteurs) {
  // Un interrupteur reste fermé une seconde (une impulsion plus courte n'est pas vue par les ROM), un par tranche de 3 s.
  const periode = 3 * interrupteurs.length + 6;
  const frappes = interrupteurs.flatMap((n, k) => [`If P = ${3 * k} Then Controller.Switch(${n}) = True`, `If P = ${3 * k + 1} Then Controller.Switch(${n}) = False`]);
  return [
    'Option Explicit',
    'Dim Controller, Tick',
    'Set Controller = CreateObject("VPinMAME.Controller")',
    `Controller.GameName = "${jeu}"`,
    'Controller.Run',
    'Tick = 0',
    'LeftSlingShot.TimerInterval = 1000',
    'LeftSlingShot.TimerEnabled = True',
    'Sub LeftSlingShot_Timer',
    '  Tick = Tick + 1',
    '  If Tick >= 10 Then',
    `    Dim P : P = (Tick - 10) Mod ${periode}`,
    ...frappes.map((f) => `    ${f}`),
    '  End If',
    'End Sub',
    '',
  ].join('\r\n');
}

async function essai({ vpx, table, roms, dureeMs, port, core, jeu, interrupteurs }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-segments-'));
  const garder = process.argv.includes('--garder');
  let child;
  try {
    const copie = path.join(dir, 'vpx');
    fs.mkdirSync(copie, { recursive: true });
    const r = spawnSync('robocopy', [vpx, copie, '/E', '/XJ', '/XD', 'docs', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
    if (r.status >= 8) throw new Error(`copie de VPX impossible (robocopy ${r.status})`);
    fs.copyFileSync(VPX_CORRIGE_EXE, path.join(copie, EXE));
    const corrige = path.dirname(VPX_CORRIGE_EXE);
    fs.copyFileSync(path.join(corrige, PUP), path.join(copie, PUP));
    for (const f of LIVRES) {
      fs.mkdirSync(path.dirname(path.join(copie, f)), { recursive: true });
      fs.copyFileSync(path.join(corrige, f), path.join(copie, f));
    }
    const appdata = path.join(dir, 'appdata');
    fs.mkdirSync(appdata, { recursive: true });
    const pinmame = path.join(dir, 'pinmame');
    fs.mkdirSync(path.join(pinmame, 'roms'), { recursive: true });
    if (roms) for (const f of fs.readdirSync(roms)) fs.copyFileSync(path.join(roms, f), path.join(pinmame, 'roms', f));
    const tableDir = path.join(dir, 'table');
    fs.mkdirSync(tableDir, { recursive: true });
    const jouee = path.join(tableDir, jeu ? 'jeu.vpx' : path.basename(table));
    if (jeu) {
      fs.copyFileSync(path.join(vpx, 'assets', 'strippedTable.vpx'), jouee);
      fs.writeFileSync(jouee.replace(/\.vpx$/i, '.vbs'), scriptJeu(jeu, interrupteurs), 'latin1');
    } else {
      fs.copyFileSync(table, jouee);
      const vbs = table.replace(/\.vpx$/i, '.vbs');
      if (fs.existsSync(vbs)) fs.copyFileSync(vbs, jouee.replace(/\.vpx$/i, '.vbs'));
    }
    const doc = core.IniDocument.parse('');
    core.applyVpxSettings(doc, [
      ...core.VPX_PLAY_SETTINGS,
      { section: 'Player', key: 'MusicVolume', value: '0' },
      { section: 'Player', key: 'SoundVolume', value: '0' },
      { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
      { section: 'Player', key: 'PlayfieldWndX', value: '0' },
      { section: 'Player', key: 'PlayfieldWndY', value: '0' },
      { section: 'Player', key: 'PlayfieldWidth', value: '640' },
      { section: 'Player', key: 'PlayfieldHeight', value: '480' },
      { section: 'Backglass', key: 'BackglassOutput', value: '0' },
      { section: 'ScoreView', key: 'ScoreViewOutput', value: '0' },
      { section: 'Topper', key: 'TopperOutput', value: '0' },
      { section: 'Plugin.PinMAME', key: 'Enable', value: '1' },
      { section: 'Plugin.PinMAME', key: 'PinMAMEPath', value: pinmame },
      core.PINMAME_FAST_BOOT,
      { section: 'Plugin.B2S', key: 'Enable', value: '1' },
      { section: 'Plugin.B2SLegacy', key: 'Enable', value: '0' },
      { section: 'Plugin.PUP', key: 'Enable', value: '0' },
      { section: 'Plugin.DMDUtil', key: 'Enable', value: '1' },
      { section: 'Plugin.DMDUtil', key: 'FindDisplays', value: '0' },
      { section: 'Plugin.DMDUtil', key: 'DMDServer', value: '0' },
    ]);
    const ini = path.join(dir, 'VPinballX.ini');
    fs.writeFileSync(ini, core.iniWithInspector(doc.toString(), port));
    child = spawn(path.join(copie, EXE), ['-PrefPath', appdata, '-Ini', ini, '-Play', jouee], { cwd: copie, windowsHide: true, stdio: 'ignore' });
    const fini = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
    const reader = new core.SegScoreReader();
    const debut = Date.now();
    const vus = { reponses: 0, statuts: new Set(), afficheurs: new Map(), blocs: new Set(), lectures: [], echantillons: 0 };
    let code;
    while (Date.now() - debut < dureeMs) {
      const sorti = await Promise.race([fini, attendre(500).then(() => 'tic')]);
      if (sorti !== 'tic') {
        code = sorti;
        break;
      }
      try {
        const rep = await fetch(`http://127.0.0.1:${port}/api/segs`, { signal: AbortSignal.timeout(800) });
        vus.statuts.add(rep.status);
        if (!rep.ok) continue;
        vus.reponses++;
        const brut = await rep.json();
        vus.dernier = brut;
        const afficheurs = core.inspectorSegs(brut);
        for (const d of afficheurs) vus.afficheurs.set(d.id, `${d.masks.length}x${[...new Set(d.types)].join('+')}`);
        const blocs = core.segScoreBlocks(afficheurs);
        if (blocs.length) vus.blocs.add(core.segLayoutKey(blocs));
        const lu = reader.read(afficheurs, Date.now());
        if (lu) {
          vus.echantillons++;
          const ligne = `${lu.sample.inGame ? 'partie' : 'attente'} ${lu.sample.scores.join('/')}`;
          if (vus.lectures.at(-1) !== ligne) vus.lectures.push(ligne);
        }
      } catch {
        // VPX charge encore la table, ou l'inspector ne répond pas : au prochain tour.
      }
    }
    const vivant = code === undefined;
    if (vivant) {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
      code = await fini;
    }
    const logFile = [path.join(appdata, 'vpinball.log'), path.join(appdata, '10.8', 'vpinball.log')].find((f) => fs.existsSync(f));
    const log = logFile ? fs.readFileSync(logFile, 'utf8').split(/\r?\n/) : [];
    const crash = fs.existsSync(path.join(tableDir, 'crash.txt'));
    return { vivant, code, vus, erreurs: log.filter((l) => / ERROR /.test(l)).map((l) => l.replace(/^.*?\] /, '').slice(0, 160)), inspector: log.filter((l) => /inspector/i.test(l)).slice(0, 4), crash, secondes: Math.round((Date.now() - debut) / 1000) };
  } finally {
    if (child && child.exitCode === null) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
    if (garder) console.log(`Dossier gardé : ${dir}`);
    else fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = args(process.argv.slice(2));
  if (!a.vpx || !(a.table || a.jeu)) {
    console.error('Usage : --vpx <dossier de VPX 10.8.1-5436> (--table <fichier.vpx> | --jeu <ROM> [--interrupteurs 3,4]) [--roms <dossier des ROM>] [--duree 60000] [--port 19731] ; le VPX corrigé doit être construit (node scripts/vpx-corrige.mjs).');
    process.exit(2);
  }
  if (!fs.existsSync(VPX_CORRIGE_EXE) || !fs.existsSync(path.join(path.dirname(VPX_CORRIGE_EXE), 'plugins', 'inspector', VPX_CORRIGE_INSPECTOR))) {
    console.error('VPX corrigé (avec l’inspector de la série 31) absent : node scripts/vpx-corrige.mjs');
    process.exit(2);
  }
  const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
  const r = await essai({ vpx: path.resolve(a.vpx), table: a.table && path.resolve(a.table), jeu: a.jeu, interrupteurs: String(a.interrupteurs ?? '').split(',').filter(Boolean).map(Number), roms: a.roms && path.resolve(a.roms), dureeMs: Number(a.duree ?? 60000), port: Number(a.port ?? 19731), core });
  console.log(`VPX ${r.vivant ? `encore en partie au bout de ${r.secondes} s (arrêté par le banc)` : `arrêté seul (code ${r.code})`}${r.crash ? ', crash.txt écrit' : ''}`);
  console.log(`Réponses de /api/segs : ${r.vus.reponses} (statuts ${[...r.vus.statuts].join(', ') || 'aucun'})`);
  console.log(`Afficheurs vus : ${r.vus.afficheurs.size ? [...r.vus.afficheurs].map(([id, t]) => `${id}:${t}`).join(' ') : 'aucun'}`);
  if (process.argv.includes('--brut')) console.log(`Dernière réponse : ${JSON.stringify(r.vus.dernier)}`);
  console.log(`Blocs de score : ${[...r.vus.blocs].join(' ; ') || 'aucun'}`);
  console.log(`Lectures du décodeur (${r.vus.echantillons}) :\n${r.vus.lectures.slice(0, 40).map((l) => `   ${l}`).join('\n') || '   aucune'}`);
  console.log(`Erreurs du journal : ${r.erreurs.length}${r.erreurs.length ? `\n   ${r.erreurs.slice(0, 6).join('\n   ')}` : ''}`);
  const fautes = [];
  if (!r.vus.reponses) fautes.push('la page /api/segs n’a jamais répondu');
  if (r.crash) fautes.push('VPX a planté');
  console.log(`\nVerdict : ${fautes.length ? `FAUX : ${fautes.join(' ; ')}` : 'la page répond'}${fautes.length || !r.vus.afficheurs.size ? '' : ` ; ${r.vus.blocs.size ? 'des blocs de score sont lus' : 'afficheurs vus mais aucun bloc de score retenu'}`}.`);
  process.exit(fautes.length ? 1 : 0);
}
