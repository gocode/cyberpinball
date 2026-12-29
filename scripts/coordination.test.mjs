// Coordination des sessions : file des branches, attente de la publication groupée, verrous,
// lecture des sorties de tests. Sans git ni processus lancé (test rapide).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import fsCjs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  DUREE_PUBLICATION_DEFAUT_MS, DUREE_SUITE_DEFAUT_MS, IMMINENT_MS, PART_SANS_TESTS_RAPIDES, expectedPublicationMs, expectedSuiteMs, imminent, liveEntries, readDurations, readJson,
  TRAIN_ATTEND, TRAIN_ATTEND_MAX_MS, TRAIN_ATTEND_PLACE, announce, markTrainWaiting, recentFlaky, recordDuration, recordFlaky, recordPublication, trainWaiting, tryLock, writeJson,
} from './coordination.mjs';
import { autreVerification, flakyLine, outillageChange } from './fusionner.mjs';
import {
  ATTENTE_MAX_MS, dropMerge, enqueueMerge, pickSuspects, publicationPlan, publicationRetry, publicationSteps, readMergeQueue, stepsSummary, trainStatus, worthWaiting,
} from './publication-groupee.mjs';
import { failedFiles, failureDetails, totals } from './sortie-tests.mjs';
import { problemLines } from './controles.mjs';

const T0 = Date.parse('2026-11-21T12:00:00Z');
const at = (min) => new Date(T0 + min * 60_000).toISOString();

test('file : une branche compte tant que son processus vit ; une suite verte, jusqu’à sa fin prévue', () => {
  const entries = [
    { branche: 'a', etape: 'tests', pid: 1, finPrevue: at(5) },
    { branche: 'b', etape: 'tests', pid: 2, finPrevue: at(5) },
    { branche: 'c', etape: 'testee', pid: 3, finPrevue: at(3) },
    { branche: 'd', etape: 'testee', pid: 4, finPrevue: at(-1) },
  ];
  const kept = liveEntries(entries, T0, (pid) => pid === 1);
  assert.deepEqual(kept.map((e) => e.branche), ['a', 'c']);
});

test('publication groupée : elle n’attend que les fusions prévues dans les 2 minutes, jamais plus de 2 minutes', () => {
  assert.equal(IMMINENT_MS, 10 * 60_000);
  assert.equal(ATTENTE_MAX_MS, 2 * 60_000, 'deux minutes d’attente au plus pour grouper');
  const entries = [
    { branche: 'moi', etape: 'integration', finPrevue: at(1) },
    { branche: 'bientot', etape: 'tests', finPrevue: at(1.5) },
    { branche: 'plus-tard', etape: 'tests', finPrevue: at(8) },
    { branche: 'loin', etape: 'attente-suite', finPrevue: at(25) },
    { branche: 'faite', etape: 'fusionnee', finPrevue: at(0) },
    { branche: 'en-retard', etape: 'tests', finPrevue: at(-3) },
    { branche: 'un-peu-en-retard', etape: 'tests', finPrevue: at(-0.5) },
  ];
  assert.deepEqual(imminent(entries, { now: T0, except: 'moi' }).map((e) => e.branche), ['bientot', 'plus-tard', 'en-retard', 'un-peu-en-retard']);
  // Une fusion prévue au-delà du plafond, ou déjà en retard, n'est pas attendue : la publication part.
  assert.deepEqual(worthWaiting(entries, { now: T0, except: 'moi' }).map((e) => e.branche), ['bientot', 'un-peu-en-retard']);
});

test('publication interrompue : la relance reprend le numéro malgré le commit Version, puis garde le mode léger', () => {
  assert.equal(publicationPlan({ pending: 0 }), undefined);
  assert.deepEqual(publicationPlan({ pending: 0, retry: true }), { reprendre: true, args: ['--rapide'] });
  assert.deepEqual(publicationPlan({ pending: 0, retry: true, leger: true }), { reprendre: true, args: ['--leger'] });
  assert.deepEqual(publicationPlan({ pending: 1, retry: true }), { reprendre: false, args: ['--rapide', '--essai'] });
  assert.deepEqual(publicationPlan({ pending: 2, leger: true }), { reprendre: false, args: ['--leger', '--essai'] });
});

test('reprise : seulement une préversion effectivement préparée, jamais une finale ni la version précédente', () => {
  const attempt = { before: 'old', head: 'new', subject: 'Version 0.2.3-essai.46', reprendre: false, leger: true };
  assert.deepEqual(publicationRetry(attempt), { head: 'new', leger: true });
  assert.equal(publicationRetry({ ...attempt, head: 'old' }), undefined, 'échec avant le commit de version');
  assert.equal(publicationRetry({ ...attempt, subject: 'Version 0.2.3' }), undefined, 'aucune finale automatique');
  assert.equal(publicationRetry({ ...attempt, subject: 'Autre correction' }), undefined);
  assert.deepEqual(publicationRetry({ ...attempt, head: 'old', reprendre: true }), { head: 'old', leger: true }, 'une reprise peut échouer avant de refabriquer');
  // Release en ligne, puis contrôle des bornes en échec (0.2.4-essai.100 invisible, 27/11/2026) : le numéro est pris.
  const online = 'envoyé\n\nPubliée : https://github.com/o/r/releases/tag/v0.2.3-essai.46\n\nPublication arrêtée : la release 0.2.3-essai.46 est publiée (…), mais …';
  assert.equal(publicationRetry({ ...attempt, out: online }), undefined, 'jamais republiée sous le même numéro');
  assert.equal(publicationRetry({ ...attempt, reprendre: true, out: online }), undefined);
  assert.deepEqual(publicationRetry({ ...attempt, out: 'envoi de CyberPinball-Setup.exe refusé (HTTP 502). La release reste en brouillon.' }), { head: 'new', leger: true });
});

test('durée prévue d’une suite : médiane des dernières mesures, sinon la valeur par défaut', () => {
  assert.equal(expectedSuiteMs([]), DUREE_SUITE_DEFAUT_MS);
  assert.equal(expectedSuiteMs([{ ms: 300_000 }, { ms: 900_000 }, { ms: 400_000 }]), 400_000);
});

test('durées prévues selon le chemin du train : sans tests rapides à part, publications à part', () => {
  const sans = { chemin: 'sans-tests-rapides' };
  const suites = [{ ms: 600_000 }, { ms: 800_000 }, { ms: 700_000 }];
  // Pas encore de mesure sans tests rapides : une part de la suite complète.
  assert.equal(expectedSuiteMs(suites, undefined, sans), Math.round(PART_SANS_TESTS_RAPIDES * 700_000));
  const all = [...suites, { ms: 200_000, chemin: 'sans-tests-rapides' }, { ms: 300_000, chemin: 'sans-tests-rapides' }, { type: 'publication', totalMs: 400_000, libereMs: 250_000 }];
  assert.equal(expectedSuiteMs(all), 700_000, 'la suite complète ne compte ni les suites sans tests rapides ni les publications');
  assert.equal(expectedSuiteMs(all, undefined, sans), 300_000);
  assert.deepEqual(expectedPublicationMs(all), { totalMs: 400_000, libereMs: 250_000 });
  assert.deepEqual(expectedPublicationMs([]), { totalMs: DUREE_PUBLICATION_DEFAUT_MS, libereMs: DUREE_PUBLICATION_DEFAUT_MS });
  // Chaque sorte garde ses 30 dernières mesures : les publications ne chassent pas les suites.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-durees-'));
  try {
    for (let i = 0; i < 5; i++) recordDuration(100_000 + i, dir);
    for (let i = 0; i < 40; i++) recordPublication({ version: `0.0.${i}`, totalMs: 1000, libereMs: 500, etapes: [] }, dir);
    const kept = readDurations(dir);
    assert.equal(kept.filter((d) => d.type === 'publication').length, 30);
    assert.deepEqual(kept.filter((d) => !d.type).map((d) => d.ms), [100_000, 100_001, 100_002, 100_003, 100_004]);
    assert.ok(kept.every((d) => d.type !== 'publication' || d.ms === undefined), 'une publication n’a pas de champ ms (anciens lecteurs)');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('étapes de publication horodatées, et leur durée', () => {
  const steps = publicationSteps();
  assert.equal(steps.line('texte ordinaire', 0), 'texte ordinaire');
  assert.match(steps.line('> Compilation TypeScript', 1_000), /^\[\d{2}:\d{2}:\d{2}\] > Compilation TypeScript$/);
  steps.line('> Fabrication de l’application seule (sans electron-builder ni installeurs)', 3_000);
  steps.line('> Flux signé', 93_000);
  assert.deepEqual(steps.end(95_000), [{ etape: 'Compilation TypeScript', ms: 2_000 }, { etape: 'Fabrication de l’application seule (sans electron-builder ni installeurs)', ms: 90_000 }, { etape: 'Flux signé', ms: 2_000 }]);
  assert.equal(stepsSummary({ etapes: steps.end(95_000), totalMs: 200_000, libereMs: 95_000 }), 'Compilation TypeScript 2 s, Fabrication de l’application seule 1 min 30 s, Flux signé 2 s ; total 3 min 20 s, dossier principal rendu après 1 min 35 s');
});

test('verrou : exclusif tant que son processus vit, repris quand il a disparu', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-coordination-'));
  try {
    const file = path.join(dir, 'x.lock');
    const release = tryLock(file, { branche: 'a' });
    assert.ok(release);
    assert.equal(tryLock(file), undefined, 'tenu par ce processus, vivant');
    release();
    assert.equal(fs.existsSync(file), false);
    // Verrou d'un processus disparu (numéro très improbable) : repris.
    writeJson(file, { pid: 2 ** 22 + 12345, since: at(0) });
    const again = tryLock(file);
    assert.ok(again);
    assert.equal(readJson(file).pid, process.pid);
    again();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('verrou sous Windows : EPERM, EBUSY ou EACCES à l’ouverture veulent dire « occupé », jamais une erreur', () => {
  // 20/12/2026 : un autre processus supprimait borne.lock, l'ouverture rendait EPERM et l'attente du guichet perdait sa place.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-verrou-eperm-'));
  const vrai = fsCjs.writeFileSync;
  try {
    const file = path.join(dir, 'x.lock');
    for (const code of ['EPERM', 'EBUSY', 'EACCES']) {
      fsCjs.writeFileSync = (f, ...reste) => {
        if (f === file) throw Object.assign(new Error(`${code}: operation not permitted, open '${f}'`), { code });
        return vrai(f, ...reste);
      };
      syncBuiltinESMExports();
      assert.equal(tryLock(file), undefined, code);
    }
    fsCjs.writeFileSync = vrai;
    syncBuiltinESMExports();
    // Verrou illisible tout juste créé (un autre l'écrit encore) : laissé ; vieilli, repris.
    fs.writeFileSync(file, '');
    assert.equal(tryLock(file), undefined);
    assert.ok(fs.existsSync(file));
    fs.utimesSync(file, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
    const release = tryLock(file);
    assert.ok(release);
    release();
  } finally {
    fsCjs.writeFileSync = vrai;
    syncBuiltinESMExports();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('train : le marqueur « il attend une place » se pose, se lit, expire, et ne se retire que par son processus', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-attend-'));
  try {
    assert.equal(trainWaiting(dir), false, 'rien posé : les branches passent');
    markTrainWaiting(dir, true);
    assert.equal(trainWaiting(dir), true, 'posé par un processus vivant');
    assert.equal(trainWaiting(dir, Date.now() + TRAIN_ATTEND_MAX_MS + 1000), false, 'un marqueur trop vieux est ignoré : un train figé n’arrête pas les branches');
    const file = path.join(dir, TRAIN_ATTEND);
    // Une longue attente ne fait pas perdre la priorité : c'est le dernier rafraîchissement qui compte, pas le début
    // (23/12/2026 : marqueur posé à 3 h 59, ignoré à 4 h 44, places prises par des branches à 10 h 40 et 11 h 20).
    const ilYa8h = new Date(Date.now() - 8 * 3600_000).toISOString();
    writeJson(file, { pid: process.pid, debut: ilYa8h, since: ilYa8h });
    assert.equal(trainWaiting(dir), false, 'posé il y a 8 h sans rafraîchissement : ignoré');
    markTrainWaiting(dir, true);
    const rafraichi = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(rafraichi.debut, ilYa8h, 'le début de l’attente est gardé');
    assert.ok(Date.now() - Date.parse(rafraichi.since) < 60_000, '`since` rafraîchi : une vérification à l’ancien code (45 min depuis `since`) laisse aussi la place');
    assert.equal(trainWaiting(dir), true, 'rafraîchi : de nouveau prioritaire, même après 8 h d’attente');
    // Marqueur d'un autre processus : on ne le retire pas.
    writeJson(file, { pid: process.pid + 100000, since: new Date().toISOString() });
    markTrainWaiting(dir, false);
    assert.ok(fs.existsSync(file), 'le marqueur d’un autre processus reste');
    // Processus disparu : ignoré.
    assert.equal(trainWaiting(dir), false, 'processus absent : ignoré');
    writeJson(file, { pid: process.pid, since: new Date().toISOString() });
    markTrainWaiting(dir, false);
    assert.equal(fs.existsSync(file), false, 'retiré par son processus');
    // Deux attentes, deux marqueurs : une place ne se confond pas avec des jetons (interblocage du 25/12/2026).
    markTrainWaiting(dir, true, 'place');
    assert.equal(trainWaiting(dir, Date.now(), 'place'), true);
    assert.equal(trainWaiting(dir), false, 'le train attend une place : les branches gardent leurs jetons');
    markTrainWaiting(dir, true);
    assert.equal(trainWaiting(dir, Date.now(), 'place'), true);
    assert.equal(trainWaiting(dir), true);
    markTrainWaiting(dir, false, 'place');
    assert.equal(trainWaiting(dir, Date.now(), 'place'), false, 'le train attend des jetons : il tient une place, une branche peut prendre celle qui se libère');
    markTrainWaiting(dir, false);
    // Marqueur d'un train d'avant (sans `pour`) : compté pour une place, jamais pour des jetons.
    writeJson(file, { pid: process.pid, since: new Date().toISOString() });
    assert.equal(trainWaiting(dir, Date.now(), 'place'), true);
    assert.equal(trainWaiting(dir), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('vérification de branche : tant que le train attend une place, elle ne prend pas celle qui se libère', async () => {
  const { prendrePlace, suiteSlots } = await import('./avant-fusion.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-priorite-'));
  try {
    const slots = suiteSlots(dir);
    const messages = [];
    const say = (m) => messages.push(m);
    // Deux places prises sur trois, une libre ; le train attend (marqueur d'un autre processus vivant : celui-ci).
    const a = tryLock(slots[0]);
    const b = tryLock(slots[1]);
    writeJson(path.join(dir, TRAIN_ATTEND_PLACE), { pid: process.pid, pour: 'place', since: new Date().toISOString() });
    const branche = prendrePlace({ dir, branche: 'b1', expected: 60_000, say, pause: 20 });
    let prise = false;
    branche.then(() => (prise = true));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(prise, false, 'la branche ne prend pas la place libre tant que le train attend');
    assert.equal(fs.existsSync(slots[2]), false, 'la troisième place est restée libre pour le train');
    assert.ok(messages.some((m) => /Le train \(ou la réparation de son arrêt\) attend une place de vérification : je lui laisse/.test(m)), messages.join('\n'));
    // Le train, lui, la prend aussitôt, et son marqueur disparaît.
    const train = await prendrePlace({ dir, branche: 'train', expected: 60_000, train: true, say, pause: 20 });
    assert.ok(fs.existsSync(slots[2]), 'le train a la troisième place');
    fs.rmSync(path.join(dir, TRAIN_ATTEND_PLACE), { force: true });
    // Plus de train en attente, plus de place : la branche attend, puis prend la première qui se libère.
    a();
    const libre = await branche;
    assert.equal(typeof libre, 'function');
    libre();
    train();
    b();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('train : en attente, il pose son marqueur ; une fois la place prise, il le retire', async () => {
  const { prendrePlace, suiteSlots } = await import('./avant-fusion.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-marqueur-'));
  try {
    const locks = suiteSlots(dir).map((f) => tryLock(f));
    assert.ok(locks.every(Boolean), 'trois places prises');
    const train = prendrePlace({ dir, branche: 'train', expected: 60_000, train: true, pause: 20 });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(trainWaiting(dir, Date.now(), 'place'), true, 'toutes les places sont prises : le train signale qu’il attend');
    assert.equal(trainWaiting(dir), false, 'une place, pas des jetons');
    locks[0]();
    const libere = await train;
    assert.equal(trainWaiting(dir, Date.now(), 'place'), false, 'place prise : marqueur retiré');
    libere();
    locks[1]();
    locks[2]();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('28/12/2026 rejoué : une branche fusionnée pendant qu’elle attend une place n’en prend pas, et sort de la file', async () => {
  const { AttenteSansObjet, prendrePlace, suiteSlots } = await import('./avant-fusion.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-sans-objet-'));
  try {
    const locks = suiteSlots(dir).map((f) => tryLock(f));
    assert.ok(locks.every(Boolean), 'trois places prises');
    let fusionnee = false;
    let questions = 0;
    const abandon = () => {
      questions++;
      return fusionnee ? 'Rien à vérifier : proto/ecrans contient déjà tout le travail de cette branche.' : undefined;
    };
    const attente = prendrePlace({ dir, branche: 'claude/doublon', expected: 60_000, pause: 20, abandon, abandonMs: 20 });
    let fin;
    attente.then(() => (fin = 'place prise'), (e) => (fin = e));
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(fin, undefined, 'elle attend tant que son travail n’est pas dans proto/ecrans');
    assert.ok(questions >= 2, 'la question est reposée pendant l’attente');
    assert.equal(fs.readdirSync(path.join(dir, 'places-attente')).length, 1, 'son attente est notée');
    fusionnee = true;
    await assert.rejects(attente, (e) => e instanceof AttenteSansObjet && /contient déjà tout le travail/.test(e.message));
    assert.deepEqual(fs.readdirSync(path.join(dir, 'places-attente')), [], 'son attente est retirée : elle ne fait plus attendre les suivantes');
    // Le train, lui, ne pose jamais la question : il vérifie proto/ecrans lui-même.
    questions = 0;
    const train = prendrePlace({ dir, branche: 'train', expected: 60_000, train: true, pause: 20, abandon, abandonMs: 20 });
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(questions, 0, 'aucune question pour le train');
    locks[0]();
    (await train)();
    locks[1]();
    locks[2]();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fusionner : un second fusionner de la même branche est refusé tant que le premier vérifie (28/12/2026)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-doublon-'));
  try {
    // Le premier (un autre processus vivant : le parent de ce test) attend une place pour claude/doublon.
    announce({ branche: 'claude/doublon', etape: 'attente-suite', pid: process.ppid, finPrevue: new Date(Date.now() + 3_600_000).toISOString() }, dir);
    assert.equal(autreVerification('claude/doublon', dir)?.pid, process.ppid, 'le second le voit');
    assert.equal(autreVerification('claude/doublon', dir, process.ppid), undefined, 'le premier ne se voit pas lui-même');
    assert.equal(autreVerification('claude/autre', dir), undefined, 'une autre branche passe');
    // Une vérification finie (« testee ») reste affichée un moment, sans retenir personne.
    announce({ branche: 'claude/finie', etape: 'testee', pid: process.ppid, finPrevue: new Date(Date.now() + 3_600_000).toISOString() }, dir);
    assert.equal(autreVerification('claude/finie', dir), undefined, 'vérification finie : un nouveau fusionner passe');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('25/12/2026, 22 h 26 rejoué : le train garde sa place d’un lot à l’autre, une branche ne la prend pas pendant qu’il publie', async () => {
  const { placeGardee, prendrePlace, suiteSlots } = await import('./avant-fusion.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-garde-'));
  try {
    const slots = suiteSlots(dir);
    const garde = placeGardee();
    // Porte du lot : la place prise, puis la vérification finie (sa fonction de fin ne la rend pas).
    const finPorte = await prendrePlace({ dir, branche: 'train/candidat', expected: 60_000, train: true, pause: 20, garde });
    finPorte();
    assert.equal(readJson(slots[0])?.pid, process.pid, 'la place reste au train après la porte');
    // Pendant la publication, les deux autres places sont prises et une branche en demande une : elle attend.
    const autres = [tryLock(slots[1]), tryLock(slots[2])];
    const branche = prendrePlace({ dir, branche: 'claude/arrivee', expected: 60_000, pause: 20 });
    let prise = false;
    branche.then(() => (prise = true));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(prise, false, 'la branche ne prend pas la place du train');
    // Lot suivant (ou suite lente) : la même place, sans attente, à son nom.
    const finLot = await prendrePlace({ dir, branche: 'train/lot-2', expected: 60_000, train: true, pause: 20, garde });
    assert.equal(readJson(slots[0])?.branche, 'train/lot-2');
    assert.equal(trainWaiting(dir, Date.now(), 'place'), false, 'aucune attente de place');
    finLot();
    // Plus rien à vérifier : la place va à la branche.
    garde.rendre();
    const libre = await branche;
    assert.equal(readJson(slots[0])?.branche, 'claude/arrivee');
    libre();
    // Place gardée perdue (verrou retiré) : la vérification suivante en reprend une.
    (await prendrePlace({ dir, branche: 'train/lot-3', expected: 60_000, train: true, pause: 20, garde }))();
    fs.rmSync(slots[0]);
    (await prendrePlace({ dir, branche: 'train/lot-4', expected: 60_000, train: true, pause: 20, garde }))();
    assert.equal(readJson(slots[0])?.branche, 'train/lot-4');
    assert.equal(garde.file, slots[0]);
    garde.rendre();
    assert.equal(fs.existsSync(slots[0]), false, 'rendue');
    autres.forEach((f) => f());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('train : chaque vérification passe la place gardée, rendue au rouge, quand plus rien n’est à vérifier et à la sortie', () => {
  const source = fs.readFileSync(new URL('./publication-groupee.mjs', import.meta.url), 'utf8');
  const verifications = source.match(/await verify\(\{[^}]*\}\)/g) ?? [];
  assert.ok(verifications.length >= 3, verifications.join('\n'));
  for (const v of verifications) assert.match(v, /garde: placeTrain/, `vérification du train sans sa place gardée : ${v}`);
  assert.match(source, /const surRouge = async \(\) => \{[^]*?placeTrain\.rendre\(\);[^]*?reagirAuRouge/, 'rendue au rouge');
  // Rendue à la sortie, sauf à la relance : passée au nouveau train (27/12/2026, 19 h 39), rendue si la relance échoue.
  assert.match(source, /\} finally \{\s*(\/\/[^\n]*\n\s*)*if \(!relance\) placeTrain\.rendre\(\);/, 'rendue à la sortie du train');
  assert.match(source, /placeTrain\.annoncer\(\);[^]*?relancer\([^]*?placeTrain\.passer\(pid\)[^]*?finally \{[^]*?placeTrain\.passer\(undefined\)/, 'passée au nouveau train à la relance');
});

test('relance des fichiers en échec : trois à la fois au plus', async () => {
  const { RELANCE_CONCURRENCE } = await import('./controles.mjs');
  assert.ok(RELANCE_CONCURRENCE >= 1 && RELANCE_CONCURRENCE <= 4, 'ni dix fichiers Electron ensemble, ni un par un (5 à 10 min de plus)');
  const source = fs.readFileSync(new URL('./controles.mjs', import.meta.url), 'utf8');
  assert.match(source, /voulu: Math\.min\(RELANCE_CONCURRENCE, files\.length\)/, 'rerunAlone demande au plus RELANCE_CONCURRENCE jetons');
  assert.match(source, /--test-concurrency=\$\{jetons\.n\}/, 'rerunAlone passe à node --test les jetons obtenus');
});

test('places de vérification : trois par défaut ; quand toutes sont prises, la suivante attend', async () => {
  const { suiteSlots, SUITES_SIMULTANEES } = await import('./avant-fusion.mjs');
  assert.equal(SUITES_SIMULTANEES, Math.max(1, Number(process.env.CYBERPINBALL_SUITES) || 3));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-places-'));
  try {
    const slots = suiteSlots(dir, 2);
    const take = () => {
      for (const f of slots) {
        const r = tryLock(f);
        if (r) return r;
      }
      return undefined;
    };
    const a = take();
    const b = take();
    assert.ok(a && b, 'deux places');
    assert.equal(take(), undefined, 'la troisième attend');
    a();
    const c = take();
    assert.ok(c, 'une place libérée est reprise');
    b();
    c();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('train : une entrée par branche dans la file, au dernier commit vérifié ; retirée une fois lue', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-file-fusion-'));
  try {
    enqueueMerge({ branche: 'a', head: 'aaa' }, dir);
    enqueueMerge({ branche: 'b', head: 'bbb' }, dir);
    enqueueMerge({ branche: 'a', head: 'aaa2' }, dir);
    assert.deepEqual(readMergeQueue(dir).map((e) => [e.branche, e.head, e.etat]), [['b', 'bbb', 'en-file'], ['a', 'aaa2', 'en-file']]);
    dropMerge('b', dir);
    assert.deepEqual(readMergeQueue(dir).map((e) => e.branche), ['a']);
    assert.equal(fs.existsSync(path.join(dir, 'a-fusionner.json.lock')), false, 'verrou de la file rendu');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('train rouge : la branche qui touche le test en échec est désignée ; sinon tout le lot', () => {
  const merges = [
    { branche: 'roue', tests: ['roue.test.js', 'ecrans-rapides.test.js'] },
    { branche: 'son', tests: ['jukebox-app.test.js'] },
    { branche: 'doc', tests: [] },
  ];
  assert.deepEqual(pickSuspects(['D:\\x\\packages\\core\\dist\\test\\roue.test.js'], merges), { suspects: ['roue'], certain: true });
  assert.deepEqual(pickSuspects(['compilation'], merges), { suspects: ['roue', 'son', 'doc'], certain: false });
  assert.deepEqual(pickSuspects(['x.test.js'], []), { suspects: [], certain: false });
});

test('train rouge : un échec au lourd historique d\'instabilité n\'accuse jamais une branche avec certitude', () => {
  const merges = [{ branche: 'tables', tests: ['root-access-menu.test.js'] }, { branche: 'doc', tests: [] }];
  const flaky = { 'root-access-menu.test.js': { fois: 71 }, 'rare.test.js': { fois: 1 } };
  // Une branche touche le test : possible, jamais certaine ; il est retombé seul, donc jamais « sans lien » (28/12/2026).
  assert.deepEqual(pickSuspects(['x\\root-access-menu.test.js'], merges, flaky), { suspects: ['tables'], certain: false, dejaInstable: true });
  // Aucune branche ne le touche : probablement sans lien, toutes restent listées.
  assert.deepEqual(pickSuspects(['x\\root-access-menu.test.js'], [{ branche: 'doc', tests: [] }], flaky), { suspects: ['doc'], certain: false, instableConnu: true });
  // Peu de chutes, ou un autre échec en plus : l'attribution reste certaine.
  assert.equal(pickSuspects(['rare.test.js'], [{ branche: 'r', tests: ['rare.test.js'] }], flaky).certain, true);
  assert.equal(pickSuspects(['root-access-menu.test.js', 'rare.test.js'], merges, flaky).certain, true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-instable-'));
  try {
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: '0123456789abcdef', date: at(0), echecs: ['root-access-menu.test.js'], suspects: ['doc'], suspectsCertains: false, instableConnu: true, bloque: false });
    let msg = trainStatus(dir);
    assert.match(msg, /Instable connu[\s\S]*probablement sans lien/);
    assert.doesNotMatch(msg, /en cause/);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: '0123456789abcdef', date: at(0), echecs: ['root-access-menu.test.js'], suspects: ['tables'], suspectsCertains: false, dejaInstable: true, bloque: false });
    msg = trainStatus(dir);
    assert.match(msg, /possibles : tables, qui touchent ce test[\s\S]*retombé seul/);
    assert.doesNotMatch(msg, /en cause|sans lien/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('train rouge : chaque session le lit (échecs, branches en cause) ; vert : rien à dire', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-train-etat-'));
  try {
    assert.equal(trainStatus(dir), undefined);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'rouge', sha: '0123456789abcdef', date: at(0), echecs: ['roue.test.js'], suspects: ['roue'], suspectsCertains: true });
    assert.match(trainStatus(dir), /rouge sur proto\/ecrans[\s\S]*01234567[\s\S]*roue\.test\.js[\s\S]*en cause : roue/);
    writeJson(path.join(dir, 'train-etat.json'), { etat: 'vert', sha: 'x', date: at(0) });
    assert.equal(trainStatus(dir), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const TAP = `TAP version 13
# Subtest: packages\\core\\dist\\test\\groupes.test.js
    # Subtest: réseau
        # Subtest: groupes publics sur le réseau
        not ok 1 - groupes publics sur le réseau
          ---
          location: 'D:\\\\x\\\\packages\\\\core\\\\dist\\\\test\\\\groupes.test.js:120:3'
          error: 'attendu : le groupe public chez Eve'
          ...
        1..1
    not ok 1 - réseau
      ---
      location: 'D:\\\\x\\\\packages\\\\core\\\\dist\\\\test\\\\groupes.test.js:100:1'
      error: '1 subtest failed'
      ...
    1..1
not ok 1 - packages\\core\\dist\\test\\groupes.test.js
  ---
  ...
# Subtest: scripts\\verifier.test.mjs
ok 2 - scripts\\verifier.test.mjs
1..2
# tests 40
# pass 39
# fail 1
`;

test('instables : npm run fusionner dit d’abord les trois tests tombés le plus souvent ces 7 derniers jours', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-instables-'));
  try {
    assert.deepEqual(recentFlaky(dir), []);
    assert.equal(flakyLine([]), '', 'rien à dire sans instable');
    const day = 24 * 3600_000;
    const now = T0 + 40 * day;
    // Une entrée d'avant les dates : sa dernière chute seule compte.
    writeJson(path.join(dir, 'instables.json'), { 'ancien.test.js': { fois: 9, dernier: new Date(now - 2 * day).toISOString(), branche: 'x' } });
    recordFlaky(['a.test.js', 'b.test.js'], 'x', dir, now - 8 * day); // hors des 7 jours
    recordFlaky(['a.test.js', 'c.test.js'], 'x', dir, now - 3 * day);
    recordFlaky(['a.test.js', 'c.test.js', 'd.test.js'], 'y', dir, now - day);
    recordFlaky(['e.test.js'], 'y', dir, now - 33 * day); // oubliée au relevé suivant, 31 jours plus tard
    recordFlaky(['e.test.js'], 'y', dir, now - 2 * day);
    const reg = readJson(path.join(dir, 'instables.json'), {});
    assert.equal(reg['a.test.js'].fois, 3, 'le total ne change pas de sens');
    assert.equal(reg['e.test.js'].dates.length, 1, 'les dates de plus de 30 jours sont oubliées');
    const recent = recentFlaky(dir, { nowMs: now });
    assert.deepEqual(recent.map((e) => [e.test, e.fois]), [['a.test.js', 2], ['c.test.js', 2], ['d.test.js', 1]], 'les plus fréquents, puis le plus récent');
    assert.equal(recentFlaky(dir, { nowMs: now, max: 10 }).find((e) => e.test === 'b.test.js'), undefined, 'b n’est tombé qu’il y a 8 jours');
    assert.equal(recentFlaky(dir, { nowMs: now, max: 10 }).find((e) => e.test === 'ancien.test.js')?.fois, 1);
    assert.equal(flakyLine(recent), 'Tests instables des 7 derniers jours (tombés dans la suite complète, passés seuls) : a.test.js (2 fois), c.test.js (2 fois), d.test.js (1 fois).');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fusionner se relance quand l intégration de proto/ecrans change l outillage, jamais pour un test ou le reste du dépôt (25/12/2026)', () => {
  assert.equal(outillageChange(['scripts/avant-fusion.mjs', 'app/src/main.ts']), true);
  assert.equal(outillageChange(['scripts/jetons-tests.test.mjs', 'app/src/main.ts', 'package.json', '']), false);
  assert.equal(outillageChange([]), false);
});

test('sortie des tests : fichiers en échec, cas le plus profond et son erreur, totaux', () => {
  assert.deepEqual(failedFiles(TAP), ['packages\\core\\dist\\test\\groupes.test.js']);
  const details = failureDetails(TAP);
  assert.equal(details.length, 1, 'le parent « réseau » n’est pas répété');
  assert.equal(details[0].name, 'groupes publics sur le réseau');
  assert.equal(details[0].file, 'groupes.test.js');
  assert.match(details[0].error, /attendu : le groupe public chez Eve/);
  assert.deepEqual(totals(TAP), { tests: 40, pass: 39, fail: 1 });
});

test('sortie des tests à plat (node récent, plusieurs fichiers) : le fichier vient de la location', () => {
  const flat = `TAP version 13
# Subtest: sorties du son, vrai Chromium
not ok 124 - sorties du son, vrai Chromium
  ---
  duration_ms: 289.6
  location: 'D:\\\\x\\\\packages\\\\core\\\\dist\\\\test\\\\jukebox-sorties-chromium.test.js:137:22'
  failureType: 'testCodeFailure'
  error: 'le morceau continue pendant le changement de plan'
  ...
# Subtest: autre
ok 125 - autre
# fail 1
`;
  assert.deepEqual(failedFiles(flat), ['D:\\x\\packages\\core\\dist\\test\\jukebox-sorties-chromium.test.js']);
  const details = failureDetails(flat);
  assert.equal(details.length, 1);
  assert.equal(details[0].file, 'jukebox-sorties-chromium.test.js');
  assert.match(details[0].error, /changement de plan/);
});

test('contrôles : seules les lignes qui disent le problème, sans le bruit de npm', () => {
  const out = '> cyberpinball@0.2.3 build\n> tsc -b\n\napp/src/x.ts(3,1): error TS2304: Cannot find name foo.\nnpm error code 1\n    at foo (node:internal/x)\n';
  assert.deepEqual(problemLines(out), ['  app/src/x.ts(3,1): error TS2304: Cannot find name foo.']);
});
