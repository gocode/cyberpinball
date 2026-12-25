// Scénarios du banc d'essai du casque (scripts/banc-casque.mjs) : le vrai compagnon sur le runtime OpenXR
// factice, sans casque ni fenêtre. Plus aucun correctif de la VR sans passage ici (13 novembre 2026).
// Le banc se construit avec le compagnon (npm run casque-vr) ; sans lui, ces essais sont sautés et le disent.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { describe, it } from 'node:test';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { BANC_RUNTIME, BANC_SONDE, bancPerime, bancPret, dossierDeTravail, etapesEnRetard, jouer, sonder, supprimer } from './banc-casque.mjs';

// Chaque essai joue un scénario en temps réel (8 à 18 s d'attente : le runtime factice et le compagnon tiennent leurs
// délais d'horloge, ceux du produit) : en série, les 29 faisaient 242 s à eux seuls, le goulet de toute la suite
// rapide (25/11/2026). Chacun a son dossier, son scénario, sa trace et ses processus, arrêtés par PID (voir « deux
// bancs en même temps ») : ils tournent ensemble, LOT_PARALLELE à la fois, en une trentaine de secondes.
// Garde-fou de durée : scripts/durees-tests.mjs.
const LOT_PARALLELE = 12;
const essais = [];
/** Enregistre un essai ; le lot en fin de fichier les lance ensemble. */
const test = (nom, options, corps) => essais.push(typeof options === 'function' ? [nom, {}, options] : [nom, options, corps]);

const pret = bancPret();
const sauf = pret ? {} : { skip: 'banc pas construit : npm run casque-vr' };

// Un banc compilé avant ses sources joue l'ancien code : ses échecs ne disent rien du nouveau (vu le 13/11/2026,
// une sonde de 21:16 face au test de 21:49). L'essai le dit au lieu de laisser chercher une fausse régression.
test('banc : compilé après ses sources', sauf, () => {
  const perimees = bancPerime();
  assert.deepEqual(perimees, [], `banc compilé avant ces sources, relancez npm run casque-vr : ${perimees.join(', ')}`);
});

const lignes = (r, re) => r.lignes.filter((l) => re.test(l.ligne));
const trace = (r, re) => {
  if (!r.trace) throw new Error('trace non demandée : jouer(scénario, { trace: true }) (voir jouer dans banc-casque.mjs)');
  return r.trace.filter((l) => re.test(l.ligne));
};

/**
 * Joue un scénario avec la trace du runtime et vérifie ce qu'il rend ; si la vérification échoue alors que le runtime a
 * appliqué une étape en retard (etapesEnRetard : disque ou poste arrêté pendant l'écriture de la trace, vu jusqu'à 3 s le
 * 23/12/2026), l'essai ne dit rien du compagnon et il est rejoué, trois fois au plus. Un essai tranquille qui échoue
 * échoue tout de suite : le retard ne sert jamais d'excuse à un compagnon qui se trompe à l'heure.
 */
async function jouerSansArret(scenario, options, verifier) {
  const perturbes = [];
  for (let essai = 1; essai <= 3; essai++) {
    const r = await jouer(scenario, { ...options, trace: true });
    try {
      verifier(r);
      return r;
    } catch (err) {
      const retards = etapesEnRetard(scenario, r.trace);
      if (!retards.length) throw err;
      perturbes.push(`essai ${essai} : ${retards.map((e) => `${e.etape} due à ${e.du} ms vue à ${e.vue} ms`).join(', ')} (${err.message.split('\n')[0]})`);
    }
  }
  throw new Error(`le runtime a été arrêté pendant trois essais de suite : ${perturbes.join(' ; ')}`);
}

// Les contrôles lancent les tests en priorité BelowNormal, héritée par tout ce qu'ils lancent : le banc joue des scénarios en
// temps réel (délais d'horloge), et à ce rang ses processus n'étaient plus ordonnancés à l'heure quand le poste était chargé
// (23/12/2026 : dix à quinze essais sur vingt-huit tombaient sous charge, zéro ou un à priorité normale). Le banc se remet donc
// en priorité normale (prioriteNormale de banc-casque.mjs). Cet essai refait la situation des contrôles : un processus qui
// se met en priorité basse comme eux, puis charge le banc et lance un compagnon et une sonde, dont il lit la priorité.
// Une lecture à 10 a été vue une fois dans le train (24/12/2026, dix fichiers lents à la fois sur un poste chargé), sans cause
// trouvée : passée seule, puis 60 fois sous 32 processus de charge, elle n'est jamais revenue. Un garde qui tombe sans cause est
// lui-même une instabilité : la première lecture mauvaise s'écrit comme avertissement (ce que lisent le processus d'essai, son
// parent, le processus de ce test, l'heure) et l'essai est refait ; il ne tombe que si la seconde est mauvaise aussi, ce que
// fait un banc qui ne se remet vraiment plus en priorité normale. Le vrai garde du banc reste ses essais de scénarios.
const BASSE = os.constants.priority.PRIORITY_BELOW_NORMAL;

async function lirePriorites() {
  const banc = new URL('./banc-casque.mjs', import.meta.url).href;
  const script = `
    import * as os from 'node:os';
    os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL);
    const avant = os.getPriority();
    const banc = await import(${JSON.stringify(banc)});
    const apresImport = os.getPriority();
    const compagnon = await banc.jouer('0 porte 1', { dureeMs: 1500 });
    const apresJouer = os.getPriority();
    const sonde = ${pret && fs.existsSync(BANC_SONDE) ? "await banc.sonder('0 porte 1', { dureeMs: 1000 })" : '{ priorites: [] }'};
    let parent;
    try { parent = os.getPriority(process.ppid); } catch (e) { parent = String(e.message); }
    console.log(JSON.stringify({ avant, posee: banc.prioriteNormalePosee, apresImport, apresJouer, apresSonde: os.getPriority(), parent, heure: new Date().toISOString(), compagnon: compagnon.priorites, sonde: sonde.priorites }));
  `;
  const sortie = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { windowsHide: true });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`code ${code} : ${out}`))));
  });
  const r = JSON.parse(sortie.trim().split(/\r?\n/).at(-1));
  r.ceTest = os.getPriority();
  return r;
}

/** Ce qui cloche dans une lecture : vide si le banc s'est bien remis en priorité normale. */
function anomaliesDePriorite(r) {
  const a = [];
  // Le point de départ est bien la priorité basse (sans quoi l'essai ne prouverait rien).
  if (r.avant !== BASSE) a.push(`point de départ ${r.avant} au lieu de ${BASSE}`);
  if (!r.posee) a.push("setPriority refusé à l'import du banc");
  for (const [quand, p] of [['après l\'import', r.apresImport], ['après jouer', r.apresJouer], ['après sonder', r.apresSonde]]) {
    if (!(p <= 0)) a.push(`le processus du banc est à la priorité ${p} ${quand}`);
  }
  if (!(r.compagnon.length >= 1 && r.compagnon.every((p) => typeof p === 'number' && p <= 0))) a.push(`compagnon : ${JSON.stringify(r.compagnon)}`);
  if (!r.sonde.every((p) => typeof p === 'number' && p <= 0)) a.push(`sonde : ${JSON.stringify(r.sonde)}`);
  return a;
}

test('banc : les processus du banc ne gardent pas la priorité basse des contrôles', sauf, async (t) => {
  const premiere = await lirePriorites();
  const mauvaisePremiere = anomaliesDePriorite(premiere);
  if (!mauvaisePremiere.length) return;
  t.diagnostic(`AVERTISSEMENT priorité du banc, première lecture : ${mauvaisePremiere.join(' ; ')} (lectures : ${JSON.stringify(premiere)} ; priorité normale = 0, basse = ${BASSE}) ; essai refait`);
  const seconde = await lirePriorites();
  assert.deepEqual(anomaliesDePriorite(seconde), [], `mauvaise deux fois de suite : première ${JSON.stringify(premiere)}, seconde ${JSON.stringify(seconde)}`);
});

// Le disque s'arrête parfois plusieurs secondes sous charge (23/12/2026 : mkdtempSync 7,6 s, existsSync 4,7 s, rmSync 4,5 s) ; un
// appel synchrone du système de fichiers arrête alors la boucle d'événements du processus d'essai, donc les douze scénarios qu'il
// mène en parallèle (tubes non lus, garde de la sonde retardée). Ce garde-fou lit le code des essais du banc : ils n'ont aucun
// appel synchrone (bancPret, bancPerime et la ligne de commande, qui tournent avant ou hors des essais, en gardent).
test('banc : les essais du banc n’appellent jamais le système de fichiers en synchrone', () => {
  const sansCommentaires = (texte) => texte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  const banc = fs.readFileSync(new URL('./banc-casque.mjs', import.meta.url), 'utf8');
  const entre = (source, debut, fin) => {
    const a = source.indexOf(debut);
    const b = source.indexOf(fin, a);
    assert.ok(a >= 0 && b > a, `repère introuvable : ${debut} … ${fin}`);
    return sansCommentaires(source.slice(a, b));
  };
  const parties = {
    sonder: entre(banc, 'export async function sonder(', 'export function bancPret('),
    'dossier, suppression, trace et jouer': entre(banc, 'export async function dossierDeTravail(', 'export function etapesEnRetard('),
  };
  const test = fs.readFileSync(new URL('./banc-casque.test.mjs', import.meta.url), 'utf8');
  // Les repères commencent à la ligne : ceux de ce garde-fou, entre guillemets, ne comptent pas.
  parties['sondeAppli'] = entre(test, '\nasync function sondeAppli(', '\nconst RELANCE_GARDE');
  for (const [nom, code] of Object.entries(parties)) {
    const synchrones = code.match(/\b\w+Sync\s*\(/g) ?? [];
    assert.deepEqual(synchrones, [], `${nom} : appel synchrone ${synchrones.join(', ')} (utiliser fs.promises)`);
  }
});

// Sans trace du runtime (voir jouer) : les retraits ne durent que 600 ms, un arrêt du disque pendant l'écriture de la
// trace les ferait passer inaperçus. Ce que la trace seule prouve (une seule session, les images reprises) est dans l'essai
// suivant, aux retraits plus longs.
test('banc : dix retraits du casque de suite, une seule vie du compagnon, une suspension et une reprise chaque fois', sauf, async () => {
  const etapes = ['0 porte 1', '0 limite fixe'];
  for (let i = 0; i < 10; i++) etapes.push(`${1500 + i * 1200} porte 0`, `${2100 + i * 1200} porte 1`);
  const r = await jouer(etapes.join('\n'), { dureeMs: 15000, relancer: true });
  assert.equal(r.lancements, 1, 'le compagnon n’est jamais relancé');
  assert.equal(lignes(r, /^session-suspendue$/).length, 10);
  assert.equal(lignes(r, /^session-reprise ok/).length, 10);
  assert.equal(lignes(r, /^porte 1$/).length, 11);
  assert.equal(lignes(r, /^session-arretee/).length, 0);
});

test('banc : retraits du casque de suite, une seule session du runtime et les images reprises à chaque remise', sauf, async () => {
  const etapes = ['0 porte 1', '0 limite fixe'];
  for (let i = 0; i < 3; i++) etapes.push(`${1500 + i * 3500} porte 0`, `${3500 + i * 3500} porte 1`);
  await jouerSansArret(etapes.join('\n'), { dureeMs: 12500, relancer: true }, (r) => {
    assert.equal(r.lancements, 1, 'le compagnon n’est jamais relancé');
    assert.equal(trace(r, /^session creee$/).length, 1, 'une seule session');
    assert.equal(lignes(r, /^session-suspendue$/).length, 3);
    assert.equal(lignes(r, /^session-reprise ok/).length, 3);
    assert.equal(lignes(r, /^session-arretee/).length, 0);
    // Le casque remis, les images repartent dans la même session.
    assert.equal(trace(r, /^begin$/).length, 4);
  });
});

test('banc : une étape du scénario appliquée en retard par le runtime est repérée dans sa trace', () => {
  const scenario = ['0 porte 1', '1500 porte 0', '2100 porte 1', '4000 limite piece 2 3'].join('\n');
  const a = (ms, ligne) => ({ ms, pid: 1, ligne });
  // À l'heure (quelques dizaines de millisecondes de jeu) : rien à signaler.
  assert.deepEqual(etapesEnRetard(scenario, [a(1520, 'scenario porte 0'), a(2110, 'scenario porte 1'), a(4030, 'scenario limite piece')]), []);
  // Le runtime arrêté 1,6 s : les deux étapes passent d'un coup, la suspension n'a jamais été vue du compagnon.
  const arret = etapesEnRetard(scenario, [a(3100, 'scenario porte 0'), a(3101, 'scenario porte 1'), a(4030, 'scenario limite piece')]);
  assert.deepEqual(arret.map((e) => [e.etape, e.retard]), [['porte 0', 1600], ['porte 1', 1001]]);
  // Une étape pas vue (essai interrompu) ou des essais répétés : chaque « porte 0 » est comparée à la sienne.
  assert.deepEqual(etapesEnRetard(scenario, []), []);
  const deux = ['0 porte 1', '1000 porte 0', '1600 porte 1', '5000 porte 0', '5600 porte 1'].join('\n');
  const retard = etapesEnRetard(deux, [a(1010, 'scenario porte 0'), a(1610, 'scenario porte 1'), a(7000, 'scenario porte 0'), a(7001, 'scenario porte 1')]);
  assert.deepEqual(retard.map((e) => [e.etape, e.du]), [['porte 0', 5000], ['porte 1', 5600]]);
});

test('banc : Link qui ne redonne pas la session (accueil à rechoisir) ; repli sur une session neuve', sauf, async () => {
  const r = await jouer(['0 porte 1', '0 reprise manuelle', '1500 porte 0', '2200 porte 1'].join('\n'), { dureeMs: 7000, relancer: true, suspensionMaxMs: 3000 });
  assert.equal(lignes(r, /^session-suspendue$/).length, 1);
  assert.equal(lignes(r, /^session-arretee pas reprise en 3 s$/).length, 1, 'repli dit au journal');
  assert.equal(r.lancements, 2, 'compagnon relancé une fois, après le délai seulement');
  // La session neuve prend le casque porté.
  assert.equal(lignes(r, /^porte 1$/).filter((l) => l.pid !== r.lignes[0].pid).length, 1);
});

test('banc : la session redonnée quand l’application est rechoisie, avant le repli', sauf, async () => {
  const r = await jouer(['0 porte 1', '0 reprise manuelle', '1500 porte 0', '2200 porte 1', '3500 choisir'].join('\n'), { dureeMs: 6000, relancer: true, suspensionMaxMs: 10000 });
  assert.equal(r.lancements, 1);
  assert.equal(lignes(r, /^session-reprise ok/).length, 1);
});

test('banc : limite fixe ou limite de pièce, dites au lancement', sauf, async () => {
  const fixe = await jouer('0 porte 1\n0 limite fixe', { dureeMs: 2500 });
  assert.equal(lignes(fixe, /^piece aucune$/).length, 1);
  const piece = await jouer('0 porte 1\n0 limite piece 2.49 3.38', { dureeMs: 2500 });
  assert.equal(lignes(piece, /^piece 2\.49\d* 3\.38\d*$/).length, 1);
});

test('banc : les deux clics des joysticks arrivent au menu, casque porté', sauf, async () => {
  const r = await jouer(
    ['0 porte 1', '1500 bouton /user/hand/left/input/thumbstick/click 1', '1600 bouton /user/hand/right/input/thumbstick/click 1', '2500 bouton /user/hand/left/input/thumbstick/click 0', '2500 bouton /user/hand/right/input/thumbstick/click 0'].join('\n'),
    { dureeMs: 3500 },
  );
  assert.equal(lignes(r, /^bouton clic-joystick-gauche 1$/).length, 1);
  assert.equal(lignes(r, /^bouton clic-joystick-droit 1$/).length, 1);
  assert.equal(lignes(r, /^bouton clic-joystick-gauche 0$/).length, 1);
});

test('banc : calage, les deux bouts et les deux prises des manettes à la gâchette', sauf, async () => {
  const r = await jouer(['0 porte 1', '0 manette gauche -0.3 1.02 -0.35', '0 manette droite 0.3 1.02 -0.35', '1500 valeur /user/hand/right/input/trigger/value 1'].join('\n'), { dureeMs: 2500, commandes: [[800, 'calage 1']] });
  const p = lignes(r, /^pointes droite /);
  assert.equal(p.length, 1);
  assert.match(p[0].ligne, /^pointes droite -0\.30\d* 1\.02\d* -0\.35\d* 0\.30\d* 1\.02\d* -0\.35\d* tete [-\d.]+ [-\d.]+ prises -0\.30\d* 1\.05\d* -0\.27\d* 0\.30\d* 1\.05\d* -0\.27\d*$/);
});

test('banc : sonde LibOVR, client invisible : limite fixée à la pièce, tête, manettes, clics bruts', pret && fs.existsSync(BANC_SONDE) ? {} : { skip: 'sonde pas construite : npm run casque-vr' }, async () => {
  const r = await sonder(
    [
      '0 porte 1',
      '0 limite piece 2.5 3.4',
      '0 contour -1.2,-1.6 1.3,-1.7 1.4,1.5 -1.1,1.8 -1.5,0.2',
      '0 tete 0.1 1.6 0.2 0.3',
      '1000 bouton /user/hand/left/input/thumbstick/click 1',
      '1300 bouton /user/hand/left/input/thumbstick/click 0',
      '1400 bouton /user/hand/right/input/thumbstick/click 1',
      '1500 origine 0.5 0.2 0.7',
      '2600 ovr-entrees 0',
      '2700 bouton /user/hand/right/input/thumbstick/click 0',
    ].join('\n'),
    { dureeMs: 4000 },
  );
  const l = (re) => r.lignes.filter((x) => re.test(x));
  assert.equal(r.code, 0, r.lignes.join('\n'));
  assert.equal(l(/^ovr charge /).length, 1);
  assert.deepEqual(l(/^ovr init /), ['ovr init 0 version 1.43']);
  assert.deepEqual(l(/^ovr etat /), ['ovr etat visible=0 casque=1 porte=1 regard=0']);
  assert.match(l(/^ovr tete /)[0], /^ovr tete 0\.100 1\.600 0\.200 0\.300 suivi=15$/);
  assert.match(l(/^ovr manettes /)[0], /^ovr manettes -0\.300 1\.000 -0\.350 suivi=15 0\.300 1\.000 -0\.350 suivi=15$/);
  // Le contour et l'aire sont fixés à la pièce : l'origine déplacée (Link), ils changent dans l'espace de suivi.
  const contours = l(/^ovr contour exterieur /);
  assert.equal(contours.length, 2);
  assert.match(contours[0], /n=5 pts=-1\.200,-1\.600 1\.300,-1\.700 /);
  assert.equal(l(/^ovr aire code=0 n=4 dims=2\.500x3\.400 /).length, 2);
  // Chaque appui et relâchement des clics, bruts ; les entrées rendues à zéro (sans regard) relâchent le droit.
  assert.deepEqual(l(/^ovr bouton /), ['ovr bouton clic-joystick-gauche 1', 'ovr bouton clic-joystick-gauche 0', 'ovr bouton clic-joystick-droit 1', 'ovr bouton clic-joystick-droit 0']);
  assert.equal(l(/^ovr fin$/).length, 1);
});

// La sonde trouvée comme l'application la trouve (app/src/sonde-ovr.ts, activeOvrDll), depuis un manifeste copié
// sur celui de Meta Horizon Link (13 novembre 2026 : il nomme LibOVRRTImpl64_1.dll ; la sonde cherchait le nom du
// manifeste, « pas lancée » sur la borne). La DLL d'entrée LibOVRRT64_1.dll d'abord, l'autre à défaut.
const sondeOvr = createRequire(import.meta.url)('../app/dist/sonde-ovr.js');
const vraiManifeste = JSON.stringify({ file_format_version: '1.0.0', runtime: { name: 'Oculus OpenXR', library_path: '.\\LibOVRRTImpl64_1.dll' } }, null, 4);

test('banc : la DLL de LibOVR trouvée depuis le manifeste réel de Meta (LibOVRRTImpl64_1.dll nommée)', pret && fs.existsSync(BANC_SONDE) ? {} : { skip: 'sonde pas construite : npm run casque-vr' }, async () => {
  const dir = await dossierDeTravail('banc-manifeste-meta-');
  try {
    const manifeste = path.join(dir, 'oculus_openxr_64.json');
    await fs.promises.writeFile(manifeste, vraiManifeste);
    assert.equal(sondeOvr.activeOvrDll(manifeste), undefined);
    await fs.promises.copyFile(BANC_RUNTIME, path.join(dir, 'LibOVRRTImpl64_1.dll'));
    assert.equal(sondeOvr.activeOvrDll(manifeste), path.join(dir, 'LibOVRRTImpl64_1.dll'));
    await fs.promises.copyFile(BANC_RUNTIME, path.join(dir, 'LibOVRRT64_1.dll'));
    const dll = sondeOvr.activeOvrDll(manifeste);
    assert.equal(dll, path.join(dir, 'LibOVRRT64_1.dll'));
    const r = await sonder('0 porte 1', { dureeMs: 1500, dll });
    assert.ok(r.lignes.includes(`ovr charge ${dll}`), r.lignes.join('\n'));
    assert.ok(r.lignes.includes('ovr init 0 version 1.43'), r.lignes.join('\n'));
  } finally {
    await supprimer(dir);
  }
});

// Le vrai runtime de Meta, s'il est installé sur ce poste : la sonde chargée et initialisée en client invisible.
// Sans casque branché, ovr_Create répond « No HMD attached » (-1007) : attendu, et dit au journal.
const META = 'C:\\Program Files\\Meta Horizon\\Support\\oculus-runtime\\oculus_openxr_64.json';
test('sonde sur le vrai runtime de Meta (poste où il est installé) : chargée, initialisée, session dite', fs.existsSync(META) && fs.existsSync(BANC_SONDE) ? {} : { skip: 'runtime de Meta absent de ce poste' }, async () => {
  const dll = sondeOvr.activeOvrDll(META);
  assert.ok(dll && /LibOVRRT64_1\.dll$/i.test(dll), String(dll));
  const r = await sonder('', { dureeMs: 4000, dll, reel: true });
  assert.ok(r.lignes.includes(`ovr charge ${dll}`), r.lignes.join('\n'));
  assert.ok(r.lignes.some((l) => /^ovr init 0 /.test(l)), r.lignes.join('\n'));
  assert.ok(r.lignes.some((l) => /^ovr session (0|-1007)\b/.test(l)), r.lignes.join('\n'));
});

// La borne reposée sur la limite du Quest et par les sauts mesurés, sur la vraie sonde et le runtime factice (essai réel
// du 13 novembre 2026 en Air Link) : un contour de 406 points fixé à la pièce, l'origine de suivi que le Quest remet sur
// la tête à chaque remise du casque, les manettes posées sur la vraie barre comme témoin indépendant. Le repère de la
// pièce (RoomFrame) : J, les sauts mesurés depuis le dernier contour rafraîchi, reporte le contour lu dans le repère
// courant ; la place garde ce contour effectif.
const core = createRequire(import.meta.url)('../packages/core/dist/index.js');

/** Un contour de pièce irrégulier de 406 points, dans le monde (mètres). */
function contourMonde() {
  const pts = [];
  for (let i = 0; i < 406; i++) {
    const a = (2 * Math.PI * i) / 406;
    const r = 1.7 + 0.25 * Math.cos(2 * a) + 0.15 * Math.sin(3 * a) + 0.1 * Math.cos(5 * a + 1);
    pts.push([0.3 + r * Math.cos(a), -0.2 + r * Math.sin(a)]);
  }
  return pts;
}

/** Rotation du lacet `a` autour de Y, comme yawQuat du runtime factice (x' = x cos a + z sin a). */
const tourner = (a, [x, z]) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

/** L'origine qui envoie le point `m` du monde en `m + d` dans le nouvel espace de suivi, tourné de `a`. */
function origineVers(m, d, a) {
  const [rx, rz] = tourner(a, [m[0] + d[0], m[1] + d[1]]);
  return [m[0] - rx, m[1] - rz];
}

const GAUCHE = [0.6, 0.95, -0.45];
const DROITE = [1.15, 0.95, -0.45];
const TETE = [0.87, 1.6, -0.12];
const pts = (c) => c.map(([x, z]) => `${x.toFixed(4)},${z.toFixed(4)}`).join(' ');
const lire = (r) => ({
  points: r.lignes.filter((l) => l.startsWith('ovr points ')).map((l) => sondeOvr.parseOvrPoints(l)),
  bouts: r.lignes
    .filter((l) => l.startsWith('ovr manettes '))
    .map((l) => {
      const v = l.split(' ').slice(2).filter((x) => !x.startsWith('suivi')).map(Number);
      return [{ x: v[0], y: v[1], z: v[2] }, { x: v[3], y: v[4], z: v[5] }];
    }),
  tetes: r.lignes.filter((l) => l.startsWith('ovr tete ')).map((l) => l.split(' ').slice(2, 6).map(Number)),
  sauts: r.lignes.filter((l) => l.startsWith('ovr saut ')).map((l) => sondeOvr.parseOvrJump(l)),
});
const sansPoints = (r) => r.lignes.filter((l) => !l.startsWith('ovr points')).join('\n');

/** La place calée sur les manettes posées (comme le calage à la main), avec la tête et le contour du même repère. */
function calee(bouts, tete, contour) {
  return { ...core.lockbarPlace(bouts[0], bouts[1]), head: { x: tete[0], z: tete[2] }, contour };
}

const banc = pret && fs.existsSync(BANC_SONDE) ? {} : { skip: 'sonde pas construite : npm run casque-vr' };

test('banc : ancrage sur la limite du Quest, saut de 155 cm et 97° (contour qui suit la pièce), la borne reposée à moins de 2 cm et 1°', banc, async () => {
  const a = (97 * Math.PI) / 180;
  const milieu = [(GAUCHE[0] + DROITE[0]) / 2, (GAUCHE[2] + DROITE[2]) / 2];
  const origine = origineVers(milieu, [1.55, 0], a);
  const r = await sonder(
    ['0 porte 1', '0 limite piece 3.4 3.6', `0 contour ${pts(contourMonde())}`, `0 tete ${TETE.join(' ')} 0`, `0 manette gauche ${GAUCHE.join(' ')}`, `0 manette droite ${DROITE.join(' ')}`, `7000 origine ${origine[0]} ${origine[1]} ${a}`].join('\n'),
    { dureeMs: 13000 },
  );
  const { points, bouts, tetes, sauts } = lire(r);
  assert.equal(points.length, 2, sansPoints(r));
  // La tête n'arrive pas à l'origine : ce n'est pas la signature de la remise d'origine, la sonde refuse le bond.
  assert.equal(sauts.length, 0);
  assert.ok(r.lignes.some((l) => /^ovr saut-refuse raison=arrivee-hors-origine/.test(l)), sansPoints(r));
  const avant = calee(bouts[0], tetes[0], points[0]);
  const vraie = core.lockbarPlace(bouts.at(-1)[0], bouts.at(-1)[1]);
  const ancre = core.anchorPlace(avant, points[1]);
  assert.equal(ancre.kind, 'moved');
  const reste = core.placeGap(ancre.place, vraie);
  assert.ok(reste.cm < 2 && reste.deg < 1, `reste ${JSON.stringify(reste)}`);
  assert.equal(core.anchorPlace(ancre.place, points[1]).kind, 'same');
});

test('banc : contour lu figé après le saut (périmé), vu par ovr_TestBoundary face au contour lu', banc, async () => {
  const r = await sonder(
    ['0 porte 1', '0 limite piece 3.4 3.6', `0 contour ${pts(contourMonde())}`, `0 tete ${TETE.join(' ')} 0`, '6990 contour-fige 1', '7000 origine 0.4 -0.3 0.9'].join('\n'),
    { dureeMs: 17000 },
  );
  const tests = r.lignes.filter((l) => l.startsWith('ovr test-limite code=0'));
  const ecart = (l) => Number(/ ecart=([\d.]+)/.exec(l)[1]);
  const points = (l) => Number(/ points=([\d.]+)/.exec(l)[1]);
  assert.ok(tests.length >= 2, sansPoints(r));
  assert.ok(points(tests[0]) < 1 && ecart(tests[0]) < 1, tests[0]);
  assert.ok(tests.slice(1).some((l) => points(l) > 20), tests.join(' | '));
});

// Les neuf remises d'origine du 13 novembre 2026 (20:08-20:12, Air Link) : la tête d'avant (« de= » du journal), puis
// l'origine remise sur elle ; la sonde doit les prendre toutes, avec la rotation relevée.
const REMISES = [
  [0.429, 1.655, -0.165, -0.447],
  [-0.3, 1.609, 0.69, 0.344],
  [-0.201, 1.679, -1.556, 2.598],
  [-1.052, 1.653, -1.538, -1.461],
  [0.413, 1.658, -0.059, -0.676],
  [-0.391, 1.649, 0.485, 1.078],
  [0.704, 1.64, 0.064, -0.884],
  [0.121, 1.666, 0.213, -1.184],
  [-0.111, 1.667, 0.012, 0.634],
];

test('banc : les neuf remises d’origine réelles du 13 novembre 2026, toutes mesurées, la tête arrivée à l’origine', banc, async () => {
  const etapes = ['0 porte 1'];
  let o = [0, 0, 0]; // l'origine courante dans le monde (x, z, lacet)
  REMISES.forEach(([x, y, z, yaw], i) => {
    // La tête, vue dans l'espace courant comme dans le journal, puis l'origine remise sur elle.
    const [wx, wz] = tourner(o[2], [x, z]);
    const tete = [o[0] + wx, o[1] + wz, o[2] + yaw];
    const t = 500 + i * 1000;
    etapes.push(`${t} tete ${tete[0]} ${y} ${tete[1]} ${tete[2]}`, `${t + 600} origine ${tete[0]} ${tete[1]} ${tete[2]}`);
    o = tete;
  });
  const r = await sonder(etapes.join('\n'), { dureeMs: 11000 });
  const { sauts } = lire(r);
  assert.equal(sauts.length, REMISES.length, r.lignes.filter((l) => l.startsWith('ovr saut')).join('\n'));
  sauts.forEach((s, i) => {
    assert.ok(Math.abs(Math.abs(s.angle) - Math.abs(REMISES[i][3])) < 0.01, `${i} : ${s.angle}`);
    assert.ok(Math.hypot(s.headAfter.x, s.headAfter.z) < 0.02, JSON.stringify(s.headAfter));
  });
});

test('banc : rafales du casque tenu en main (tête basculée vers 90°, cap qui tourne sans bouger) refusées, même à l’origine', banc, async () => {
  const etapes = ['0 porte 1', '0 tete 0.4 1.6 0.3 0', '500 tete-penche 1.45'];
  // Ailleurs, puis à l'origine même : le cap saute de 15 à 30° toutes les 5 ms, la position ne bouge pas.
  for (let i = 0; i < 8; i++) etapes.push(`${1000 + i * 5} tete 0.4 1.6 0.3 ${(i * 0.4) % 6.28}`);
  for (let i = 0; i < 8; i++) etapes.push(`${2500 + i * 5} tete 0 1.6 0 ${i === 7 ? 0 : (i * 0.5) % 6.28}`);
  const r = await sonder(etapes.join('\n'), { dureeMs: 4000 });
  const { sauts } = lire(r);
  assert.equal(sauts.length, 0, r.lignes.filter((l) => l.startsWith('ovr saut')).join('\n'));
  assert.ok(r.lignes.some((l) => /^ovr saut-refuse raison=tete-inclinee/.test(l)), r.lignes.filter((l) => l.startsWith('ovr saut')).join('\n'));
});

/** Le saut de 18:37 rejoué : tête et barre du jour, l'origine remise sur la tête ; contour figé ou non, saut refusé. */
async function sauterReel({ figer = false, suivie = true, rafraichir = false } = {}) {
  const monde = contourMonde();
  const r = await sonder(
    [
      '0 porte 1',
      '0 limite piece 3.4 3.6',
      `0 contour ${pts(monde)}`,
      '0 tete 1.142 1.358 0.090 -1.667',
      '0 manette gauche 0.548584 0.9 -0.441898',
      '0 manette droite 1.127474 0.9 -0.436842',
      ...(suivie ? [] : ['6900 tete-suivie 0']),
      ...(figer ? ['6990 contour-fige 1'] : []),
      '7000 origine 1.142 0.090 -1.667',
      // Le contour rafraîchi par le runtime (à la session neuve d'une application, fait 4 du 13 novembre).
      ...(rafraichir ? ['10500 contour-fige 0'] : []),
    ].join('\n'),
    { dureeMs: 13000 },
  );
  const l = lire(r);
  return { r, ...l, avant: calee(l.bouts[0], l.tetes[0], l.points[0]), vraie: core.lockbarPlace(l.bouts.at(-1)[0], l.bouts.at(-1)[1]) };
}

/** Ce que fait l'application : J au saut, la borne reposée par lui, la place gardée avec le contour effectif. */
function rejouer({ points, sauts, avant }) {
  const frame = new core.RoomFrame();
  frame.onRead(points[0]);
  let place = avant;
  for (const s of sauts) {
    frame.onJump(s);
    place = { ...core.movePlace(place, s), contour: frame.effective() };
  }
  const kinds = points.slice(1).map((p) => frame.onRead(p));
  return { frame, place, kinds };
}

test('banc : saut de 18:37 rejoué (contour figé), la borne reposée par le saut, l’ancrage ne la défait pas', banc, async () => {
  const run = await sauterReel({ figer: true });
  assert.equal(run.sauts.length, 1, sansPoints(run.r));
  const { frame, place, kinds } = rejouer(run);
  assert.ok(kinds.every((k) => k === 'inchange'), kinds.join(','));
  const reste = core.placeGap(place, run.vraie);
  assert.ok(reste.cm < 2 && reste.deg < 1, JSON.stringify(reste));
  assert.deepEqual(core.anchorPlace(place, frame.effective()), { kind: 'same' });
});

test('banc : contour qui suit la remise d’origine, une seule correction (le saut, puis le contour qui confirme)', banc, async () => {
  const run = await sauterReel();
  assert.equal(run.sauts.length, 1);
  const { frame, place, kinds } = rejouer(run);
  assert.ok(kinds.includes('rafraichi'), kinds.join(','));
  const reste = core.placeGap(place, run.vraie);
  assert.ok(reste.cm < 2 && reste.deg < 1, JSON.stringify(reste));
  assert.deepEqual(core.anchorPlace(place, frame.effective()), { kind: 'same' });
});

test('banc : saut refusé (tête suivie en orientation seule), le contour rafraîchi ensuite repose seul la borne', banc, async () => {
  const run = await sauterReel({ suivie: false, figer: true, rafraichir: true });
  assert.equal(run.sauts.length, 0, run.r.lignes.filter((l) => l.startsWith('ovr saut')).join('\n'));
  assert.ok(run.r.lignes.some((l) => /^ovr saut-refuse raison=suivi-incomplet/.test(l)));
  const { frame, place, kinds } = rejouer(run);
  assert.ok(kinds.includes('rafraichi'), kinds.join(','));
  const ancre = core.anchorPlace(place, frame.effective());
  assert.equal(ancre.kind, 'moved');
  const reste = core.placeGap(ancre.place, run.vraie);
  assert.ok(reste.cm < 2 && reste.deg < 1, JSON.stringify(reste));
});

// Une tête qui tourne vite (6 rad/s, 344°/s) n'est pas un saut : la sonde avance la tête d'avant par sa vitesse.
test('banc : tête qui tourne vite (344°/s), aucun saut ; la remise d’origine ensuite, mesurée', banc, async () => {
  const r = await sonder(['0 porte 1', '0 tete 0.2 1.6 0.1 0', '500 tete-tourne 6', '4000 tete-tourne 0', '4100 tete 0.2 1.6 0.1 0', '5000 origine 0.2 0.1 0'].join('\n'), { dureeMs: 8000 });
  const sauts = r.lignes.filter((l) => l.startsWith('ovr saut '));
  const tous = r.lignes.filter((l) => l.startsWith('ovr saut')).join(' | ');
  // Pendant la rotation : aucun saut. La remise ensuite : mesurée, ou refusée pour un intervalle trop long quand la
  // machine du banc est saturée (la suite complète en parallèle) ; jamais un faux saut, jamais un saut mal mesuré.
  assert.ok(sauts.length <= 1, tous);
  if (sauts.length) assert.ok(Math.abs(sondeOvr.parseOvrJump(sauts[0]).tx + 0.2) < 0.02, sauts[0]);
  else assert.ok(r.lignes.some((l) => /^ovr saut-refuse raison=intervalle-long .*bond=22/.test(l)), tous);
});

// Une borne calée avant l'ancrage n'a pas de contour gardé : l'ancrage ne peut rien (anchorPlace undefined, d'où le
// calage proposé une fois au menu) ; après le calage, la place garde le contour effectif et l'ancrage agit.
test('banc : place sans contour, contour lu, rien à ancrer ; après le calage, la remise d’origine est rattrapée', banc, async () => {
  const run = await sauterReel({ figer: true, suivie: false, rafraichir: true });
  const { points, bouts, tetes } = run;
  const sans = { ...calee(bouts[0], tetes[0], undefined) };
  delete sans.contour;
  assert.equal(core.anchorPlace(sans, points[0]), undefined);
  // Le calage refait avec le contour du moment : la remise d'origine (non mesurée ici), rattrapée au rafraîchissement.
  const frame = new core.RoomFrame();
  frame.onRead(points[0]);
  const recalee = { ...sans, contour: frame.effective() };
  assert.equal(frame.onRead(points.at(-1)), 'rafraichi');
  const ancre = core.anchorPlace(recalee, frame.effective());
  assert.equal(ancre.kind, 'moved');
  const reste = core.placeGap(ancre.place, run.vraie);
  assert.ok(reste.cm < 2 && reste.deg < 1, JSON.stringify(reste));
});

// Le lecteur des sauts de l'application vérifie aussi la signature (13 novembre 2026) : des lignes réelles du journal
// d'essai.13, les remises (arrivée à l'origine) gardées, les rafales du casque tenu en main (acceptées par la sonde
// d'alors) écartées, même si une sonde plus ancienne les annonçait encore.
test('lecteur des sauts : lignes réelles d’essai.13, remises gardées, rafales du casque en main écartées', () => {
  const remise = 'ovr saut angle=-0.44330 deplacement=-0.4686,0.0369 sol=-0.0013 rotation=-25.4 dt=4.5 bond=45.250cm,25.428deg de=0.429,1.655,-0.165,-0.447 a=0.007,1.654,-0.003,-0.003';
  const rafale = 'ovr saut angle=-0.17627 deplacement=-0.0322,0.0848 sol=-0.0054 rotation=-10.1 dt=4.1 bond=0.250cm,10.061deg de=-0.485,1.624,0.305,1.609 a=-0.485,1.619,0.303,1.785';
  const rafaleOrigine = 'ovr saut angle=-1.95096 deplacement=0.0010,0.0002 sol=0.0012 rotation=-111.8 dt=4.1 bond=0.284cm,111.781deg de=-0.002,1.620,0.001,2.675 a=0.002,1.620,0.001,0.724';
  const j = sondeOvr.parseOvrJump(remise);
  assert.ok(j && Math.abs(j.angle + 0.4433) < 1e-6 && j.dtMs === 4.5, JSON.stringify(j));
  assert.equal(sondeOvr.parseOvrJump(rafale), undefined);
  assert.equal(sondeOvr.parseOvrJump(rafaleOrigine), undefined);
});

// --- Sonde qui se remet seule, contour valable seulement dans la connexion en cours (essai réel du 13 novembre 2026,
// 23:35-23:48 : sonde muette toute une séance, borne reposée de 121 cm sur un contour d'une connexion de Link passée).

/** La sonde de l'application (OvrProbe) sur le banc : le runtime factice joue `scenario` ; rend ses journaux et suivis. */
async function sondeAppli(scenario, { dureeMs, companionReady = () => true, pendant, jusqua, maxMs = 45000 } = {}) {
  const dir = await dossierDeTravail('banc-appli-sonde-');
  await fs.promises.writeFile(path.join(dir, 'scenario.txt'), scenario.trim() + '\n');
  // Sans trace du runtime factice : aucun essai ne la lit, et son écriture entre deux relevés de la tête les espaçait trop (voir sonder).
  const env = { ...process.env, CYBERPINBALL_XR_SCENARIO: path.join(dir, 'scenario.txt'), CYBERPINBALL_XR_DEBUT_FICHIER: path.join(dir, 'debut.txt') };
  delete env.CYBERPINBALL_XR_TRACE;
  const debut = Date.now();
  const journal = [];
  const suivis = [];
  const contours = [];
  const probe = new sondeOvr.OvrProbe({
    appDir: dir,
    exe: BANC_SONDE,
    dll: BANC_RUNTIME,
    env,
    log: (l) => journal.push({ ms: Date.now() - debut, l }),
    onContour: (p) => contours.push({ ms: Date.now() - debut, p }),
    onTracking: (on, why) => suivis.push({ ms: Date.now() - debut, on, why }),
    companionReady,
  });
  pendant?.(probe, { journal, suivis, contours, debut });
  probe.set(true);
  if (jusqua) {
    // Attendre l'événement attendu (au plus maxMs) plutôt qu'un délai d'horloge : la sonde met plus de temps à le produire quand
    // le poste est chargé (sa mise en route, la garde d'une seconde), et le délai tombait avant lui (23/12/2026).
    const fin = Date.now() + maxMs;
    while (Date.now() < fin && !jusqua({ journal, suivis, contours })) await new Promise((r) => setTimeout(r, 100));
  } else {
    await new Promise((r) => setTimeout(r, dureeMs));
  }
  probe.set(false);
  await new Promise((r) => setTimeout(r, 500));
  // L'instant zéro du scénario (la première session créée), en ms depuis le lancement de la sonde : la mise en route de la
  // sonde ne compte pas dans les délais du scénario ni dans ceux de la garde.
  let decalage = 0;
  try {
    decalage = Math.max(0, Number(await fs.promises.readFile(path.join(dir, 'debut.txt'), 'utf8')) - debut) || 0;
  } catch {
    // Pas de session créée : aucun décalage à dire.
  }
  await supprimer(dir);
  return { journal, suivis, contours, lignes: journal.map((j) => j.l), decalage };
}

const RELANCE_GARDE = /: muette depuis \d+ s alors que le compagnon a le casque ; relancée \(aucun saut ne peut être mesuré sans elle\)\.$/;

test('banc : Link coupé puis revenu (erreur -3003), la sonde refait sa session seule et relit le contour du nouveau repère', banc, async () => {
  const r = await sonder(
    ['0 porte 1', '0 limite piece 3.4 3.6', `0 contour ${pts(contourMonde())}`, `0 tete ${TETE.join(' ')} 0`, `0 manette gauche ${GAUCHE.join(' ')}`, `0 manette droite ${DROITE.join(' ')}`, '3000 link 0', '5000 origine 0.9 -0.6 1.9', '6000 link 1'].join('\n'),
    { dureeMs: 13000 },
  );
  assert.ok(r.lignes.includes('ovr entrees -3003 type=3'), sansPoints(r));
  assert.ok(r.lignes.includes('ovr session refaite raison=entrees code=-3003'), sansPoints(r));
  // Le casque absent tant que Link est coupé, puis une session neuve qui le voit.
  assert.ok(r.lignes.some((l) => l.startsWith('ovr session -6000')), sansPoints(r));
  assert.equal(r.lignes.filter((l) => l === 'ovr session 0').length, 2, sansPoints(r));
  assert.ok(r.lignes.some((l) => l === 'ovr pouls casque=0 porte=0'));
  assert.equal(r.lignes.filter((l) => l.startsWith('ovr pouls ')).at(-1), 'ovr pouls casque=1 porte=1');
  const { points, bouts, tetes } = lire(r);
  assert.equal(points.length, 2, sansPoints(r));
  // Le contour relu dans la session neuve est celui du nouveau repère : l'ancrage y repose la borne juste.
  const ancre = core.anchorPlace(calee(bouts[0], tetes[0], points[0]), points[1]);
  assert.equal(ancre.kind, 'moved');
  const reste = core.placeGap(ancre.place, core.lockbarPlace(bouts.at(-1)[0], bouts.at(-1)[1]));
  assert.ok(reste.cm < 2 && reste.deg < 1, JSON.stringify(reste));
});

test('banc : session LibOVR restée d’une connexion passée (casque=0 sans erreur), refaite après 10 s', banc, async () => {
  const r = await sonder(['0 porte 1', '0 tete 0.2 1.6 0.1 0', '2000 sonde-perimee'].join('\n'), { dureeMs: 15000 });
  assert.ok(r.lignes.includes('ovr session refaite raison=casque-absent'), sansPoints(r));
  const i = r.lignes.indexOf('ovr session refaite raison=casque-absent');
  assert.ok(r.lignes.slice(i).includes('ovr etat visible=0 casque=1 porte=1 regard=0'), sansPoints(r));
});

test('banc : sonde gelée, la garde de l’application la relance (compagnon prêt), le suivi revient', banc, async () => {
  const r = await sondeAppli(['0 porte 1', '0 tete 0.2 1.6 0.1 0', '2000 sonde-gelee'].join('\n'), {
    dureeMs: 15000,
    jusqua: ({ journal, suivis }) => {
      const relancee = journal.find((j) => RELANCE_GARDE.test(j.l));
      return Boolean(relancee) && suivis.some((s) => s.on && s.ms > relancee.ms);
    },
  });
  const perdu = r.suivis.find((s) => !s.on);
  assert.ok(perdu && /^muette depuis \d+ s$/.test(perdu.why), JSON.stringify(r.suivis));
  const relance = r.journal.find((j) => RELANCE_GARDE.test(j.l));
  assert.ok(relance, `pas relancée : ${JSON.stringify(r.suivis)}\n${r.lignes.join('\n')}`);
  // Sans pouls 3 s, puis 5 s de garde, la garde ne comptant qu'à la seconde : relancée entre 6 et 14 s du scénario (gel à
  // 2 s, donc moins de 12 s après le gel), l'instant zéro étant celui de la première session de la sonde.
  const apres = relance.ms - r.decalage;
  assert.ok(apres > 6000 && apres < 14000, `relancée à ${apres} ms du scénario (décalage ${r.decalage} ms)`);
  assert.ok(r.suivis.some((s) => s.on && s.ms > relance.ms), JSON.stringify(r.suivis));
  // Une sonde remplacée ne dit pas « arrêtée, relancée dans 30 s ».
  assert.equal(r.lignes.some((l) => /arrêtée \(code/.test(l)), false, r.lignes.join('\n'));
});

test('banc : compagnon pas prêt (Link coupé pour lui aussi), la garde ne relance pas la sonde', banc, async () => {
  const r = await sondeAppli(['0 porte 1', '0 tete 0.2 1.6 0.1 0', '2000 sonde-gelee'].join('\n'), { dureeMs: 11000, companionReady: () => false });
  assert.ok(r.suivis.some((s) => !s.on), JSON.stringify(r.suivis));
  assert.equal(r.lignes.some((l) => /relancée \(aucun saut/.test(l)), false, r.lignes.join('\n'));
});

// 23:39 rejoué : contour lu dans une connexion, la sonde perd le casque (23:35:12), Link coupé (23:38:22) et revenu dans
// un autre repère (23:39:19), la session du compagnon prête avant que la sonde ne suive de nouveau. Avant : l'ancien
// contour servait à l'ancrage (borne reposée à tort) et était attaché au calage suivant. Désormais : rien d'ancré, rien
// d'attaché ; la sonde suit de nouveau, la session du compagnon refaite, le contour relu repose la borne juste.
test('banc : 23:39 rejoué, ancrage refusé sur le contour périmé, rien d’attaché, puis borne reposée juste', banc, async () => {
  const frame = new core.RoomFrame();
  let ancienContour;
  let blocageVu = false;
  let refaiteA;
  let effectif;
  const etapes = ['0 porte 1', '0 limite piece 3.4 3.6', `0 contour ${pts(contourMonde())}`, `0 tete ${TETE.join(' ')} 0`, `0 manette gauche ${GAUCHE.join(' ')}`, `0 manette droite ${DROITE.join(' ')}`, '2500 sonde-perimee', '4000 link 0', '5000 origine 0.9 -0.6 1.9', '6000 link 1'];
  const r = await sondeAppli(etapes.join('\n'), {
    dureeMs: 14000,
    pendant: (probe, { journal }) => {
      // L'application : la session du compagnon au départ, puis prête de nouveau à 6,2 s (Link revenu).
      setTimeout(() => frame.companionSession(probe.tracking()), 1500);
      setTimeout(() => {
        frame.companionSession(probe.tracking());
        blocageVu = frame.state() === 'bloque' && frame.effective() === undefined;
      }, 6200);
      probe.opts.onContour = (p) => {
        const kind = frame.onRead(p);
        if (!ancienContour && kind === 'premier') ancienContour = p;
        // Gardé à la lecture : l'arrêt de la sonde en fin d'essai (réalité virtuelle désactivée) oublie tout.
        if (refaiteA && frame.state() === 'pret') effectif = frame.effective();
      };
      probe.opts.onTracking = (on) => {
        if (!on) return frame.probeLost();
        // Sonde suivie de nouveau, contour bloqué : session neuve du compagnon (frontend.ts, probeTracking).
        if (frame.state() === 'bloque' && ancienContour) {
          refaiteA = Date.now();
          frame.companionSession(true);
          probe.send('contour');
        }
      };
      void journal;
    },
  });
  assert.ok(ancienContour, r.lignes.join('\n'));
  assert.ok(blocageVu, 'à la session du compagnon prête Link revenu, la sonde ne suit pas : pas de contour utilisable');
  assert.ok(refaiteA, r.lignes.join('\n'));
  // La place calée dans la première connexion, et la vraie barre dans la seconde.
  const manettes = r.lignes.filter((l) => / manettes /.test(l)).map((l) => {
    const v = l.split(' manettes ')[1].split(' ').filter((x) => !x.startsWith('suivi')).map(Number);
    return [{ x: v[0], y: v[1], z: v[2] }, { x: v[3], y: v[4], z: v[5] }];
  });
  const place = { ...core.lockbarPlace(manettes[0][0], manettes[0][1]), contour: ancienContour };
  const vraie = core.lockbarPlace(manettes.at(-1)[0], manettes.at(-1)[1]);
  // Le défaut : l'ancien contour n'apprenait rien (« same »), la borne restait à 3 m de sa vraie place.
  assert.equal(core.anchorPlace(place, ancienContour).kind, 'same');
  assert.ok(core.placeGap(place, vraie).cm > 50);
  // Désormais : le contour relu dans la session suivie repose la borne juste.
  assert.ok(effectif, 'contour relu dans la session suivie');
  const ancre = core.anchorPlace(place, effectif);
  assert.equal(ancre.kind, 'moved');
  const reste = core.placeGap(ancre.place, vraie);
  assert.ok(reste.cm < 2 && reste.deg < 1, JSON.stringify(reste));
});

// Runtime qui refuse xrWaitFrame (Pimax OpenXR, 26/11/2026 : sortie muette de code 0, relancée toutes les 2 s) :
// la raison est écrite et le code de sortie n'est pas nul.
test('banc : xrWaitFrame refusé (validation), raison écrite et sortie en erreur', sauf, async () => {
  const r = await jouer('0 porte 1\n0 attente-refusee 1', { dureeMs: 3000 });
  assert.equal(lignes(r, /^erreur-runtime xrWaitFrame 0x/i).length >= 1, true, r.lignes.map((l) => l.ligne).join('\n'));
  const sortie = lignes(r, /^\(sortie /)[0];
  assert.ok(sortie, 'le compagnon est sorti');
  assert.doesNotMatch(sortie.ligne, /^\(sortie 0\)$/, 'code de sortie non nul');
});

test('banc : le compagnon passe de vraies structures d’entrée à xrWaitFrame et xrBeginFrame (jamais nullptr)', sauf, async () => {
  const r = await jouer('0 porte 1\n0 info-nulle-refusee 1', { dureeMs: 3000, trace: true });
  assert.equal(lignes(r, /^erreur-runtime/).length, 0, r.lignes.map((l) => l.ligne).join('\n'));
  assert.ok(trace(r, /^begin$/).length >= 1, 'des images sont commencées');
});

// Deux bancs en même temps (nuit du 14 novembre 2026, deux sessions sur le même poste) : chacun a son scénario, sa
// trace et son instant zéro, et n'arrête que ses propres processus (par PID) ; aucun ne voit ni ne gêne l'autre.
test('banc : deux bancs en même temps, chacun son scénario, aucun ne gêne l’autre', banc, async () => {
  const [a, b, c, d] = await Promise.all([
    sonder(['0 porte 1', '0 tete 0.111 1.6 0.222 0'].join('\n'), { dureeMs: 6000 }),
    sonder(['0 porte 1', '0 tete -0.333 1.6 0.444 0', '2000 link 0'].join('\n'), { dureeMs: 6000 }),
    jouer('0 porte 1\n0 limite piece 2.49 3.38', { dureeMs: 5000 }),
    jouer('0 porte 1\n0 limite fixe', { dureeMs: 5000 }),
  ]);
  assert.ok(a.lignes.includes('ovr tete 0.111 1.600 0.222 0.000 suivi=15'), a.lignes.join('\n'));
  assert.ok(!a.lignes.some((l) => l.startsWith('ovr session refaite')), a.lignes.join('\n'));
  assert.ok(b.lignes.includes('ovr tete -0.333 1.600 0.444 0.000 suivi=15'), b.lignes.join('\n'));
  assert.ok(b.lignes.includes('ovr session refaite raison=entrees code=-3003'), b.lignes.join('\n'));
  assert.equal(c.lignes.filter((l) => /^piece 2\.49\d* 3\.38\d*$/.test(l.ligne)).length, 1);
  assert.equal(c.lignes.filter((l) => l.ligne === 'piece aucune').length, 0);
  assert.equal(d.lignes.filter((l) => l.ligne === 'piece aucune').length, 1);
  // Les arrêts des bancs visent un PID, jamais un nom de processus.
  for (const f of ['banc-casque.mjs', 'banc-vpx.mjs', 'bureau-cache.ps1', 'banc-dmd.mjs']) {
    const text = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /taskkill[^\n]*\/IM|Stop-Process[^\n]*-Name|killall/i, f);
  }
});

describe('banc du casque', { concurrency: LOT_PARALLELE }, () => {
  for (const [nom, options, corps] of essais) it(nom, options, corps);
});
