// Banc du score des tables sans ROM (série 27 du VPX corrigé, correctif 27).
// Table d'essai (par défaut) : la table vide de VPX et un script qui joue une partie à deux joueurs dans ses variables
// (Score(), CurrentPlayer, BallsRemaining(), bGameInPlay), avec un score au-delà de 2^31.
// Vraie table (--table, plusieurs possibles) : une copie de la table et de son script, auquel le banc ajoute un joueur
// (crédit, départ, lanceur, flippers) et un témoin qui écrit lui-même les vraies valeurs des variables. La table est
// jouée deux fois : avec le relevé de VPX, qui doit retrouver les valeurs du témoin, puis sans, pour la non-régression
// (mêmes erreurs au journal, partie jouée de même, durée voisine).
// VPX tourne en capture (-CaptureAttract) : le temps de jeu avance seul, et une erreur volontaire du script, à la fin,
// ferme VPX proprement (dernier relevé écrit). Les relevés passent au décodeur et au suivi des parties de l'application
// (scriptscore.ts, gametracker.ts). Tout se fait sur des copies (VPX, table, préférences) ; rien du poste n'est touché.
// À lancer par scripts/banc-script-scores.ps1 (bureau caché).
//   node scripts/banc-script-scores.mjs --vpx <dossier de VPX 10.8.1-5436> [--table <fichier.vpx>]... [--garder]
// Construit d'abord : npm run build, puis node scripts/vpx-corrige.mjs.

import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VPX_CORRIGE_EXE } from './vpx-corrige.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = 'VPinballX_BGFX64.exe';

/** La partie du script, une ligne par seconde de jeu ; la capture commence 31 s après le départ (temps de jeu). */
export const ATTENDU = { scores: [3_000_000_005, 1400], players: 2, ball: 2, finished: true };

export function script() {
  return [
    'Option Explicit',
    'Dim Score(4), BallsRemaining(4), bGameInPlay, CurrentPlayer, PlayersPlayingGame, Tick',
    'Private SecretScore', // jamais lu : une variable Private n'est pas demandée
    'bGameInPlay = False',
    'Tick = 0',
    'Function HighScore() : HighScore = 1 : End Function',
    'LeftSlingShot.TimerInterval = 1000',
    'LeftSlingShot.TimerEnabled = True',
    'Sub LeftSlingShot_Timer',
    '  Tick = Tick + 1',
    '  Select Case Tick',
    '    Case 33',
    '      PlayersPlayingGame = 2 : CurrentPlayer = 1 : BallsRemaining(1) = 3 : BallsRemaining(2) = 3',
    '      Score(1) = 2999990000 : Score(2) = 0 : bGameInPlay = True',
    '    Case 34, 35, 36, 37',
    '      Score(1) = Score(1) + 2500',
    '    Case 38',
    '      BallsRemaining(1) = 2 : CurrentPlayer = 2',
    '    Case 39, 40',
    '      Score(2) = Score(2) + 700',
    '    Case 41',
    '      BallsRemaining(2) = 2 : CurrentPlayer = 1 : Score(1) = Score(1) + 5',
    '    Case 42',
    '      bGameInPlay = False',
    '    Case 48',
    '      Err.Raise 1000, "banc", "fin du banc"', // en capture, une erreur du script ferme VPX proprement
    '  End Select',
    'End Sub',
    '',
  ].join('\r\n');
}

/** Minuteries qui tournent d'ordinaire pendant toute la partie, de la plus sûre à la moins sûre. */
const TICKERS = ['FrameTimer', 'GameTimer', 'RealTime', 'GameTimerTimer', 'GIUpdateTimer', 'MainTimer'];

/**
 * Le script d'une vraie table, plus un joueur et un témoin, accrochés à une minuterie qui tourne déjà (son Sub X_Timer
 * renommé, appelé d'abord) : crédit puis départ, lanceur tiré toutes les 6 s, flippers battus toutes les 0,4 s ; le
 * témoin écrit toutes les 0,5 s les valeurs des noms demandés ; à endAt (temps de jeu), une erreur ferme VPX.
 */
export function playerScript(vbs, { names, truth, endAt, ticker }) {
  const subs = (suffix) => new Set([...vbs.matchAll(new RegExp(`^[ \\t]*(?:Public[ \\t]+)?Sub[ \\t]+(\\w+)_${suffix}\\b`, 'gim'))].map((m) => m[1].toLowerCase()));
  const timers = subs('Timer');
  const keyDown = [...vbs.matchAll(/^[ \t]*(?:Public[ \t]+)?Sub[ \t]+(\w+)_KeyDown\b/gim)].map((m) => m[1]);
  const table = keyDown[0];
  if (!table) throw new Error('aucun Sub <table>_KeyDown dans le script');
  const keyUp = subs('KeyUp').has(table.toLowerCase());
  const tick = ticker ?? TICKERS.find((t) => timers.has(t.toLowerCase()));
  if (!tick) throw new Error(`aucune minuterie connue parmi ${TICKERS.join(', ')} (--minuterie)`);
  const header = new RegExp(`^([ \\t]*(?:Public[ \\t]+)?Sub[ \\t]+)${tick}_Timer\\b`, 'im');
  const renamed = vbs.replace(header, `$1${tick}_Timer_CP`);
  const up = (key) => (keyUp ? `${table}_KeyUp ${key}` : "' pas de KeyUp");
  const q = (s) => `"${s.replace(/"/g, '""')}"`;
  const values = names.map((n) => `${q(n)} & "=" & CP_Val(Eval(${q(n)}))`).join(' & ";" & ');
  return [
    renamed,
    '',
    "' --- banc-script-scores : joueur et témoin ---",
    'Dim CP_Etape, CP_Debut, CP_Dernier, CP_LanceurBas, CP_LanceurT, CP_FlipBas, CP_FlipT',
    'CP_Etape = 0 : CP_Debut = -1 : CP_Dernier = -100000',
    'CP_LanceurBas = False : CP_LanceurT = 0 : CP_FlipBas = False : CP_FlipT = 0',
    `Sub ${tick}_Timer`,
    `  ${tick}_Timer_CP`,
    '  CP_Tick',
    'End Sub',
    'Function CP_Un(x)',
    '  If IsObject(x) Then',
    '    CP_Un = "objet"',
    '  ElseIf IsEmpty(x) Or IsNull(x) Then',
    '    CP_Un = ""',
    '  Else',
    '    CP_Un = CStr(x)',
    '  End If',
    'End Function',
    'Function CP_Val(v)',
    '  Dim i, s',
    '  If IsArray(v) Then',
    '    s = ""',
    '    For i = LBound(v) To UBound(v)',
    '      If i > LBound(v) Then s = s & "|"',
    '      s = s & CP_Un(v(i))',
    '    Next',
    '    CP_Val = s',
    '  Else',
    '    CP_Val = CP_Un(v)',
    '  End If',
    'End Function',
    'Sub CP_Ecrire(t)',
    '  Dim f',
    `  Set f = CreateObject("Scripting.FileSystemObject").OpenTextFile(${q(truth)}, 8, True)`,
    `  f.WriteLine t & ";" & ${values}`,
    '  f.Close',
    'End Sub',
    'Sub CP_Tick',
    '  Dim t, e',
    '  t = GameTime',
    '  If CP_Debut < 0 Then CP_Debut = t',
    '  e = t - CP_Debut',
    `  If CP_Etape = 0 And e > 2000 Then ${table}_KeyDown AddCreditKey : CP_Etape = 1`,
    `  If CP_Etape = 1 And e > 2300 Then ${up('AddCreditKey')} : CP_Etape = 2`,
    `  If CP_Etape = 2 And e > 3000 Then ${table}_KeyDown StartGameKey : CP_Etape = 3`,
    `  If CP_Etape = 3 And e > 3300 Then ${up('StartGameKey')} : CP_Etape = 4`,
    '  If CP_Etape >= 4 Then',
    '    If CP_LanceurBas Then',
    `      If t - CP_LanceurT > 1000 Then CP_LanceurBas = False : CP_LanceurT = t : ${up('PlungerKey')}`,
    `    ElseIf t - CP_LanceurT > 6000 Then`,
    `      CP_LanceurBas = True : CP_LanceurT = t : ${table}_KeyDown PlungerKey`,
    '    End If',
    '    If CP_FlipBas Then',
    `      If t - CP_FlipT > 150 Then CP_FlipBas = False : CP_FlipT = t : ${up('LeftFlipperKey')} : ${up('RightFlipperKey')}`,
    `    ElseIf t - CP_FlipT > 400 Then`,
    `      CP_FlipBas = True : CP_FlipT = t : ${table}_KeyDown LeftFlipperKey : ${table}_KeyDown RightFlipperKey`,
    '    End If',
    '  End If',
    '  If t - CP_Dernier >= 500 Then CP_Dernier = t : CP_Ecrire t',
    `  If t > ${endAt} Then CP_Ecrire t : Err.Raise 1000, "banc", "fin du banc"`,
    'End Sub',
    '',
  ].join('\r\n');
}

/** Lignes du témoin (t;Nom=valeur;Nom=a|b|c) → { t, v } comme le fichier de VPX (nombres, booléens, tableaux). */
export function parseTruth(text) {
  const value = (s) => {
    if (s === '') return null;
    if (/^(Vrai|True)$/i.test(s)) return true;
    if (/^(Faux|False)$/i.test(s)) return false;
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : s;
  };
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => {
      const [t, ...pairs] = l.split(';');
      const v = {};
      for (const p of pairs) {
        const at = p.indexOf('=');
        const raw = p.slice(at + 1);
        v[p.slice(0, at)] = raw.includes('|') ? raw.split('|').map(value) : value(raw);
      }
      return { t: Number(t), v };
    });
}

async function lancer({ vpx, dir, core, table, vbs, recipe, frames, fps, watch }) {
  const copie = path.join(dir, 'vpx');
  if (!fs.existsSync(copie)) {
    fs.mkdirSync(copie, { recursive: true });
    const r = spawnSync('robocopy', [vpx, copie, '/E', '/XJ', '/XD', 'docs', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { windowsHide: true });
    if (r.status >= 8) throw new Error(`copie de VPX impossible (robocopy ${r.status})`);
    fs.copyFileSync(VPX_CORRIGE_EXE, path.join(copie, EXE));
  }
  // Un seul dossier (table, préférences, caches) pour tous les passages : ils partent des mêmes fichiers.
  const tableDir = path.join(dir, 'table');
  const prefs = path.join(tableDir, 'prefs');
  fs.mkdirSync(prefs, { recursive: true });
  const played = path.join(tableDir, path.basename(table));
  if (!fs.existsSync(played)) fs.copyFileSync(table, played);
  fs.writeFileSync(played.replace(/\.vpx$/i, '.vbs'), vbs, 'latin1');
  const request = path.join(tableDir, 'variables.txt');
  const output = path.join(tableDir, 'variables.json');
  fs.rmSync(output, { force: true });
  const log0 = [path.join(prefs, 'vpinball.log'), path.join(prefs, '10.8', 'vpinball.log')];
  for (const f of log0) fs.rmSync(f, { force: true });
  fs.writeFileSync(request, core.scriptVarsRequest(recipe));
  const doc = core.IniDocument.parse('');
  core.applyVpxSettings(doc, [
    ...core.VPX_PLAY_SETTINGS,
    { section: 'Editor', key: 'EnableLog', value: '1' },
    { section: 'Player', key: 'MusicVolume', value: '0' },
    { section: 'Player', key: 'SoundVolume', value: '0' },
    { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
    { section: 'Player', key: 'PlayfieldWndX', value: '0' },
    { section: 'Player', key: 'PlayfieldWndY', value: '0' },
    { section: 'Player', key: 'PlayfieldWidth', value: '180' },
    { section: 'Player', key: 'PlayfieldHeight', value: '320' },
    { section: 'Backglass', key: 'BackglassOutput', value: '0' },
    { section: 'ScoreView', key: 'ScoreViewOutput', value: '0' },
    { section: 'Topper', key: 'TopperOutput', value: '0' },
    // Les tables récentes créent leur DMD par FlexDMD et leurs écrans par PinUP, que fournissent les plugins de VPX
    // (sans eux, erreur du script, et VPX se ferme en capture).
    ...['FlexDMD', 'PUP'].filter((p) => fs.existsSync(path.join(vpx, 'plugins', p.toLowerCase()))).map((p) => ({ section: `Plugin.${p}`, key: 'Enable', value: '1' })),
  ]);
  const ini = path.join(tableDir, 'VPinballX.ini');
  fs.writeFileSync(ini, doc.toString());
  const env = { ...process.env };
  delete env.CYBERPINBALL_SCRIPT_VARS;
  delete env.CYBERPINBALL_SCRIPT_VARS_OUT;
  if (watch) Object.assign(env, { CYBERPINBALL_SCRIPT_VARS: request, CYBERPINBALL_SCRIPT_VARS_OUT: output });
  const debut = Date.now();
  const child = spawn(path.join(copie, EXE), ['-PrefPath', prefs, '-Ini', ini, '-CaptureAttract', String(frames), String(fps), played, 'noloop'], { cwd: copie, windowsHide: true, stdio: 'ignore', env });
  // Le fichier relu comme le fait l'application, chaque fois qu'il change.
  const vus = [];
  let dernier;
  const lire = () => {
    try {
      const texte = fs.readFileSync(output, 'utf8');
      if (texte !== dernier) {
        dernier = texte;
        const o = core.parseScriptVars(texte);
        if (o) vus.push(o);
        else console.log(`   illisible : ${texte.slice(0, 120)}`);
      }
    } catch {
      // pas encore écrit
    }
  };
  const releve = setInterval(lire, 20);
  let minuterie;
  const code = await Promise.race([new Promise((res) => child.on('exit', res)), new Promise((res) => (minuterie = setTimeout(() => res('délai'), 480000)))]);
  clearTimeout(minuterie);
  clearInterval(releve);
  if (code === 'délai') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
  lire(); // le dernier relevé, écrit à la fermeture
  const duree = Date.now() - debut;
  const log = [path.join(prefs, 'vpinball.log'), path.join(prefs, '10.8', 'vpinball.log')].find((f) => fs.existsSync(f));
  if (log) fs.copyFileSync(log, path.join(dir, `vpinball-${debut}-${watch ? 'avec' : 'sans'}.log`)); // gardé avec --garder
  const lignes = log ? fs.readFileSync(log, 'utf8').split(/\r?\n/) : ['journal absent'];
  const journal = lignes.filter((l) => /Script variables|error on line| (ERROR|FATAL) |journal absent/.test(l));
  const parImage = lignes.map((l) => /Logic live: .*?\| all: script=([\d.]+)/.exec(l)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
  const script = parImage.length ? parImage[Math.floor(parImage.length / 2)].toFixed(1) : '?';
  return { code, vus, journal, duree, tableDir, script };
}

/** Passe les relevés au décodeur et au suivi de l'application, puis 5 s de repos comme les relectures de l'application. */
function suivre(core, recipe, vus, fautes) {
  const decoder = new core.ScriptScoreDecoder(recipe);
  const tracker = new core.GameTracker();
  const finies = [];
  const nourrir = (o, at) => {
    const sample = decoder.decode(o, at);
    if (!sample) return fautes.push(`relevé t=${o.t} sans score lisible`);
    const fin = tracker.feed(sample);
    if (fin) finies.push(fin);
  };
  for (const o of vus) nourrir(o, o.t);
  if (vus.length) nourrir(vus.at(-1), vus.at(-1).t + 5000);
  return { finies, toutes: tracker.games() };
}

async function tableEssai({ vpx, dir, core, fautes }) {
  const table = path.join(dir, 'essai.vpx');
  fs.copyFileSync(path.join(vpx, 'assets', 'strippedTable.vpx'), table);
  const vbs = script();
  const recipe = core.scriptScoreRecipe(vbs);
  if (!recipe) throw new Error('aucune variable de score reconnue dans le script du banc');
  // 80 images à 4 par seconde : 20 s de jeu après les 31 s d'avance rapide, plus que la partie du script.
  const { code, vus, journal } = await lancer({ vpx, dir, core, table, vbs, recipe, frames: 80, fps: 4, watch: true });
  console.log(`VPX fermé (${code}). Variables demandées : ${core.scriptScoreNames(recipe).join(', ')}`);
  console.log(`Journal de VPX :\n${journal.map((l) => `   ${l}`).join('\n')}`);
  console.log(`Relevés vus : ${vus.length}`);
  for (const o of vus) console.log(`   t=${o.t} ${JSON.stringify(o.v)}`);
  if (!journal.some((l) => /Script variables: watching \d+ names/.test(l))) fautes.push('VPX ne dit pas les noms suivis');
  if (!vus.length) fautes.push('aucun relevé écrit');
  const { finies, toutes } = suivre(core, recipe, vus, fautes);
  console.log(`Parties suivies : ${JSON.stringify(toutes)}`);
  const partie1 = finies[0] ?? toutes[0];
  if (!partie1) fautes.push('aucune partie suivie');
  else {
    if (JSON.stringify(partie1.scores) !== JSON.stringify(ATTENDU.scores)) fautes.push(`scores ${partie1.scores.join('/')} au lieu de ${ATTENDU.scores.join('/')}`);
    if (partie1.finished !== ATTENDU.finished) fautes.push('partie pas finie');
    if (partie1.ball !== ATTENDU.ball) fautes.push(`bille ${partie1.ball} au lieu de ${ATTENDU.ball}`);
    if ((partie1.players ?? 0) !== ATTENDU.players) fautes.push(`${partie1.players} joueur(s) au lieu de ${ATTENDU.players}`);
  }
  if (vus.some((o) => 'SecretScore' in o.v || 'HighScore' in o.v)) fautes.push('une variable Private ou une Function a été demandée');
}

async function vraieTable({ vpx, dir, core, table, ticker, fautes }) {
  const nom = path.basename(table);
  const vbsFile = table.replace(/\.vpx$/i, '.vbs');
  const original = fs.existsSync(vbsFile) ? fs.readFileSync(vbsFile, 'latin1') : core.readVpxScript?.(table);
  if (!original) throw new Error(`${nom} : script introuvable (pas de .vbs à côté)`);
  const recipe = core.scriptScoreRecipe(original);
  if (!recipe) return fautes.push(`${nom} : aucune variable de score reconnue`);
  const names = core.scriptScoreNames(recipe);
  // 240 images à 4 par seconde : 60 s de jeu après les 31 s d'avance rapide ; le banc ferme VPX à 88 s.
  const frames = 240;
  const fps = 4;
  const endAt = 88000;
  const run = async (watch) => {
    const d = path.join(dir, watch ? 'releve' : 'sans');
    fs.mkdirSync(d, { recursive: true });
    const truth = path.join(d, 'temoin.txt');
    fs.rmSync(truth, { force: true });
    const vbs = playerScript(original, { names, truth, endAt, ticker });
    const r = await lancer({ vpx, dir, core, table, vbs, recipe, frames, fps, watch });
    const temoin = fs.existsSync(truth) ? parseTruth(fs.readFileSync(truth, 'latin1')) : [];
    return { ...r, temoin };
  };
  console.log(`\n=== ${nom} : variables ${names.join(', ')}${recipe.guessed ? ' (socle)' : ''}`);
  // Un premier passage sans relevé chauffe les caches (disque, shaders) : les deux passages comparés partent à égalité.
  const chauffe = await run(false);
  console.log(`-- chauffe : VPX fermé (${chauffe.code}) en ${(chauffe.duree / 1000).toFixed(1)} s`);
  const avec = await run(true);
  const sans = await run(false);
  for (const [titre, r] of [['avec le relevé', avec], ['sans le relevé', sans]]) {
    console.log(`-- ${titre} : VPX fermé (${r.code}) en ${(r.duree / 1000).toFixed(1)} s, ${r.temoin.length} lignes du témoin, ${r.vus.length} relevés de VPX`);
    for (const l of r.journal) console.log(`   ${l}`);
  }
  const fin = (r) => r.temoin.at(-1)?.v;
  console.log(`   témoin, fin avec le relevé : ${JSON.stringify(fin(avec))}`);
  console.log(`   témoin, fin sans le relevé : ${JSON.stringify(fin(sans))}`);
  console.log(`   VPX, dernier relevé       : ${JSON.stringify(avec.vus.at(-1)?.v)}`);
  // Le relevé de VPX retrouve les valeurs du témoin.
  if (!avec.journal.some((l) => new RegExp(`Script variables: ${names.length} of ${names.length} names readable`).test(l))) fautes.push(`${nom} : VPX ne lit pas tous les noms`);
  if (!avec.vus.length) fautes.push(`${nom} : aucun relevé de VPX`);
  const inGame = (r) => r.temoin.some((x) => recipe.inGame && (x.v[recipe.inGame] === true || (typeof x.v[recipe.inGame] === 'number' && x.v[recipe.inGame] !== 0)));
  for (const [titre, r] of [['avec', avec], ['sans', sans]]) {
    if (!r.temoin.length) fautes.push(`${nom} (${titre}) : le témoin n'a rien écrit (minuterie ${ticker ?? 'par défaut'} arrêtée ?)`);
    else if (recipe.inGame && !inGame(r)) fautes.push(`${nom} (${titre}) : aucune partie lancée`);
  }
  const score = recipe.score.kind === 'value' ? recipe.score.name : undefined;
  if (score && fin(avec) && avec.vus.length) {
    const vrai = JSON.stringify(fin(avec)[score]);
    const lu = JSON.stringify(avec.vus.at(-1).v[score]);
    if (vrai !== lu) fautes.push(`${nom} : score lu ${lu}, vrai score ${vrai}`);
  }
  // Chaque valeur lue par VPX a été vue par le témoin (le relevé ne lit pas autre chose que le script).
  if (score) {
    const vues = new Set(avec.temoin.map((x) => JSON.stringify(x.v[score])));
    const etrangers = avec.vus.map((o) => JSON.stringify(o.v[score])).filter((s) => !vues.has(s));
    console.log(`   valeurs du score lues par VPX : ${new Set(avec.vus.map((o) => JSON.stringify(o.v[score]))).size}, dont ${new Set(etrangers).size} jamais écrites par le témoin (relevé entre deux lignes du témoin)`);
  }
  const { finies, toutes } = suivre(core, recipe, avec.vus, fautes);
  console.log(`   parties suivies : ${JSON.stringify(toutes)}${finies.length ? ` ; finies : ${finies.length}` : ''}`);
  if (!toutes.some((g) => g.scores.some((s) => s > 0))) fautes.push(`${nom} : aucune partie avec des points dans le suivi`);
  // Non-régression : les mêmes erreurs au journal (hors fin du banc et lignes du relevé), une durée voisine.
  const erreurs = (r) => r.journal.filter((l) => !/fin du banc|Script variables/.test(l)).map((l) => l.replace(/^\S+ \S+ /, '').replace(/\[\d+\]/, '[fil]'));
  const nouvelles = erreurs(avec).filter((l) => !erreurs(sans).includes(l));
  if (nouvelles.length) fautes.push(`${nom} : erreurs seulement avec le relevé : ${nouvelles.join(' | ')}`);
  if (avec.vus.length && sans.vus.length) fautes.push(`${nom} : VPX a écrit des relevés sans qu'on les lui demande`);
  if (sans.journal.some((l) => /Script variables/.test(l))) fautes.push(`${nom} : le relevé s'est mis en route sans les variables d'environnement`);
  // Durées : le poste partagé fait varier un même passage du simple au double ; le passage avec relevé est jugé
  // contre les deux passages sans relevé qui l'encadrent (chauffe avant, sans après), et le temps du script par image
  // (statistiques de VPX, médiane) est donné pour information.
  const ecart = avec.duree / Math.max(1, chauffe.duree, sans.duree);
  console.log(`   durées : chauffe ${(chauffe.duree / 1000).toFixed(1)} s, avec ${(avec.duree / 1000).toFixed(1)} s, sans ${(sans.duree / 1000).toFixed(1)} s ; script par image (médiane) : chauffe ${chauffe.script} ms, avec ${avec.script} ms, sans ${sans.script} ms`);
  if (ecart > 1.25) fautes.push(`${nom} : ${Math.round((ecart - 1) * 100)} % plus lent avec le relevé que le plus lent des passages sans`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const valeurs = (nom) => process.argv.flatMap((a, i) => (a === nom && process.argv[i + 1] ? [process.argv[i + 1]] : []));
  const vpx = valeurs('--vpx')[0] && path.resolve(valeurs('--vpx')[0]);
  const tables = valeurs('--table').map((t) => path.resolve(t));
  const ticker = valeurs('--minuterie')[0];
  if (!vpx || !fs.existsSync(VPX_CORRIGE_EXE)) {
    console.error('Usage : --vpx <dossier de VPX 10.8.1-5436> [--table <fichier.vpx>]... [--minuterie <nom>] ; le VPX corrigé doit être construit (node scripts/vpx-corrige.mjs).');
    process.exit(2);
  }
  const core = await import(pathToFileURL(path.join(repo, 'packages', 'core', 'dist', 'index.js')).href);
  const fautes = [];
  for (const table of tables.length ? tables : [undefined]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-script-'));
    try {
      if (table) await vraieTable({ vpx, dir, core, table, ticker, fautes });
      else await tableEssai({ vpx, dir, core, fautes });
    } catch (e) {
      fautes.push(`${table ? path.basename(table) : "table d'essai"} : ${e.message}`);
    } finally {
      if (process.argv.includes('--garder')) console.log(`Dossier gardé : ${dir}`);
      else fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    }
  }
  console.log(`\nVerdict : ${fautes.length ? `FAUX : ${fautes.join(' ; ')}` : tables.length ? 'le relevé retrouve le score du script de chaque table, sans rien changer à la partie' : 'le score de la partie se lit dans les variables du script, partie finie comprise'}.`);
  process.exit(fautes.length ? 1 : 0);
}
