// Veilleur des places de vérification (veilleur-places.mjs) : le train qui attend une place défait seul un cycle ou une
// place figée, et la branche à qui il la reprend en attend une autre sans rien perdre. Les détenteurs sont de vrais
// processus (node qui attend), arrêtés à la fin de chaque essai ; dossiers temporaires, jamais la vraie coordination.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readJson, writeJson, TRAIN_ATTEND, TRAIN_ATTEND_PLACE } from './coordination.mjs';
import { prendrePlace, suiteSlots } from './avant-fusion.mjs';
import { PLACE_ENV, placeFigee } from './veilleur-places.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const MIN = 60_000;
const iso = (ms) => new Date(ms).toISOString();
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Un processus vivant qui ne fait rien : le détenteur d'une place. À arrêter par `arreter`. */
function detenteur() {
  return spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true });
}

function arreter(enfants) {
  for (const e of enfants) if (e.exitCode === null) e.kill();
}

/** La promesse, ou un échec si elle ne vient pas dans le délai : jamais d'attente sans fin dans un essai. */
function avant(promesse, ms, quoi) {
  let minuteur;
  return Promise.race([promesse, new Promise((_, ko) => (minuteur = setTimeout(() => ko(new Error(`${quoi} : rien après ${ms} ms`)), ms)))]).finally(() => clearTimeout(minuteur));
}

test('placeFigee : cycle après le délai de grâce, figée après le retard, jamais un détenteur qui fait des tests', () => {
  const now = Date.parse('2026-12-25T15:00:00Z');
  const cycle = { pid: 11, branche: 'claude/a', attend: 'train', attendDepuis: iso(now - 3 * MIN), since: iso(now - 10 * MIN), finPrevue: iso(now + 10 * MIN) };
  assert.equal(placeFigee(cycle, { now })?.raison, 'cycle');
  assert.match(placeFigee(cycle, { now }).texte, /claude\/a attend le train/);
  assert.equal(placeFigee({ ...cycle, attendDepuis: iso(now - 30_000) }, { now }), undefined, 'délai de grâce');
  assert.equal(placeFigee(cycle, { now, avecJetons: new Set([11]) }), undefined, 'elle tient des jetons : elle fait des tests');
  assert.equal(placeFigee({ ...cycle, attend: 'jetons' }, { now }), undefined, 'elle attend des jetons, pas le train, et sa fin prévue est à venir');
  const vieille = { pid: 12, branche: 'claude/b', since: iso(now - 90 * MIN), finPrevue: iso(now - 60 * MIN) };
  assert.equal(placeFigee(vieille, { now, attenteMs: 31 * MIN })?.raison, 'figee');
  assert.equal(placeFigee(vieille, { now, attenteMs: 5 * MIN }), undefined, 'le train vient d arriver');
  assert.equal(placeFigee({ ...vieille, progres: iso(now - 5 * MIN) }, { now, attenteMs: 31 * MIN }), undefined, 'des tests il y a 5 min');
  assert.equal(placeFigee({ ...vieille, finPrevue: iso(now - 10 * MIN) }, { now, attenteMs: 31 * MIN }), undefined, 'fin prévue récente');
  assert.equal(placeFigee(undefined, { now }), undefined);
});

test('25/12/2026 rejoué : trois branches tiennent les places et attendent le train ; le train en reprend une en quelques instants', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-cycle-'));
  const enfants = [detenteur(), detenteur(), detenteur()];
  try {
    const debut = Date.now() - 3 * MIN;
    suiteSlots(dir).forEach((f, i) => writeJson(f, { pid: enfants[i].pid, since: iso(debut), branche: `claude/b${i + 1}`, finPrevue: iso(debut + 20 * MIN), attend: 'train', attendDepuis: iso(debut) }));
    const dits = [];
    const rendre = await avant(prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, say: (l) => dits.push(l), pause: 20, veilleur: { graceMs: 100 } }), 5_000, 'le train attend une place');
    const prise = suiteSlots(dir).map((f) => readJson(f)).find((l) => l?.pid === process.pid);
    assert.ok(prise, 'le train tient une place');
    assert.equal(prise.branche, 'train/candidat');
    assert.equal(prise.reprise.raison, 'cycle');
    assert.match(prise.reprise.branche, /^claude\/b\d$/);
    assert.match(dits.join('\n'), /Attente figée défaite : claude\/b\d attend le train depuis \d\d:\d\d alors que le train attend sa place\. Je reprends sa place/);
    rendre();
    assert.equal(suiteSlots(dir).filter((f) => readJson(f)?.pid === process.pid).length, 0, 'rendue à la fin');
  } finally {
    arreter(enfants);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('des détenteurs qui font des tests gardent leur place : le train attend, le dit une fois, et prend la première libérée', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-tests-'));
  const jetons = path.join(dir, 'jetons');
  fs.mkdirSync(jetons);
  const enfants = [detenteur(), detenteur(), detenteur()];
  try {
    const debut = Date.now() - 90 * MIN;
    suiteSlots(dir).forEach((f, i) => {
      writeJson(f, { pid: enfants[i].pid, since: iso(debut), branche: `claude/t${i + 1}`, finPrevue: iso(debut + 10 * MIN) });
      writeJson(path.join(jetons, `${enfants[i].pid}-1.json`), { pid: enfants[i].pid, n: 2, quoi: `claude/t${i + 1}`, depuis: Date.now(), echeance: Date.now() + MIN });
    });
    const dits = [];
    let obtenu = false;
    const train = prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, say: (l) => dits.push(l), pause: 20, veilleur: { graceMs: 50, retardMs: 100 } }).then((r) => ((obtenu = true), r));
    await attendre(600);
    assert.equal(obtenu, false, 'aucune place reprise à une branche qui fait des tests');
    assert.equal(dits.filter((l) => /Attente anormale/.test(l)).length, 1, dits.join('\n'));
    enfants[1].kill();
    const rendre = await avant(train, 5_000, 'la place libérée');
    assert.equal(readJson(suiteSlots(dir)[1])?.pid, process.pid);
    assert.equal(readJson(suiteSlots(dir)[1])?.reprise, undefined, 'prise libre, pas reprise');
    rendre();
  } finally {
    arreter(enfants);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('la branche à qui le train reprend sa place en attend une autre, derrière lui, puis finit ses tests', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-branche-'));
  const jetons = path.join(dir, 'jetons');
  fs.mkdirSync(jetons);
  const autres = [detenteur(), detenteur()];
  const script = path.join(dir, 'branche.mjs');
  const url = (f) => pathToFileURL(path.join(ICI, f)).href;
  fs.writeFileSync(script, [
    `import { prendrePlace } from ${JSON.stringify(url('avant-fusion.mjs'))};`,
    `import { prendreJetons } from ${JSON.stringify(url('jetons-tests.mjs'))};`,
    'const [dir, jetons] = process.argv.slice(2);',
    "const rendrePlace = await prendrePlace({ dir, branche: 'claude/fille', expected: 60000, pause: 20 });",
    "console.log('place');",
    "const j = await prendreJetons({ dir: jetons, voulu: 2, max: 10, pause: 20, parent: false, train: false, say: (l) => console.log(l) });",
    "console.log('jetons ' + j.n);",
    'j.rendre();',
    'rendrePlace();',
    "console.log('fini');",
  ].join('\n'));
  let fille;
  try {
    // Places 2 et 3 : des branches qui font des tests (jetons tenus), jamais reprises. La place 1 est libre pour la fille.
    const slots = suiteSlots(dir);
    autres.forEach((e, i) => {
      writeJson(slots[i + 1], { pid: e.pid, since: iso(Date.now()), branche: `claude/autre${i + 1}`, finPrevue: iso(Date.now() + 10 * MIN) });
      writeJson(path.join(jetons, `${e.pid}-1.json`), { pid: e.pid, n: 1, quoi: `claude/autre${i + 1}`, depuis: Date.now(), echeance: Date.now() + 5 * MIN });
    });
    // La fille cédera ses jetons : un train (ce processus) dit attendre des jetons pendant qu'il attend une place, le cycle.
    writeJson(path.join(dir, TRAIN_ATTEND), { pid: process.pid, pour: 'jetons', since: iso(Date.now()), maj: iso(Date.now()) });
    const env = { ...process.env };
    delete env.CYBERPINBALL_TRAIN;
    delete env.CYBERPINBALL_JETONS_PARENT;
    fille = spawn(process.execPath, [script, dir, jetons], { cwd: dir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let sortie = '';
    fille.stdout.on('data', (d) => (sortie += d));
    fille.stderr.on('data', (d) => (sortie += d));
    const fin = new Promise((r) => fille.on('exit', r));
    const voir = async (motif, quoi) => {
      for (let i = 0; i < 250 && !motif.test(sortie); i++) await attendre(20);
      assert.match(sortie, motif, `${quoi}\n${sortie}`);
    };
    await voir(/^place$/m, 'la fille a sa place');
    for (let i = 0; i < 250 && readJson(slots[0])?.attend !== 'train'; i++) await attendre(20);
    assert.equal(readJson(slots[0])?.attend, 'train', 'sa place dit qu elle attend le train');
    assert.ok(readJson(slots[0])?.attendDepuis);
    const dits = [];
    const rendre = await avant(prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, say: (l) => dits.push(l), pause: 20, veilleur: { graceMs: 100 } }), 5_000, 'le train reprend la place');
    assert.equal(readJson(slots[0])?.pid, process.pid, 'la place de la fille est au train');
    assert.equal(readJson(slots[0])?.reprise?.branche, 'claude/fille');
    // Le train a sa place, il n'attend plus de jetons ; la fille voit qu'elle l'a perdue et en attend une autre.
    fs.rmSync(path.join(dir, TRAIN_ATTEND), { force: true });
    await voir(/Le train a repris ma place de vérification : j'attendais le train, qui attendait ma place\. J'en attends une autre/, 'la fille le dit');
    assert.doesNotMatch(sortie, /^jetons/m, 'aucun test sans place');
    rendre();
    assert.equal(await avant(fin, 10_000, 'la fille finit'), 0, sortie);
    assert.match(sortie, /^jetons 2$/m);
    assert.match(sortie, /^fini$/m);
    assert.equal(readJson(slots[0]), undefined, 'la place reprise est rendue à la fin');
  } finally {
    if (fille) arreter([fille]);
    arreter(autres);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('25/12/2026, 21 h 41 rejoué : le train attend une place, une vérification sans place laisse les jetons à la branche qui en tient une', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-devant-'));
  const jetons = path.join(dir, 'jetons');
  fs.mkdirSync(jetons);
  const tient = detenteur();
  const script = path.join(dir, 'verifier.mjs');
  fs.writeFileSync(script, [
    `import { prendreJetons } from ${JSON.stringify(pathToFileURL(path.join(ICI, 'jetons-tests.mjs')).href)};`,
    'const [jetons] = process.argv.slice(2);',
    "const j = await prendreJetons({ dir: jetons, voulu: 2, max: 10, pause: 20, parent: false, train: false, say: (l) => console.log(l) });",
    "console.log('jetons ' + j.n);",
    'j.rendre();',
  ].join('\n'));
  const enfants = [];
  const lancer = (place) => {
    const env = { ...process.env };
    delete env.CYBERPINBALL_TRAIN;
    delete env.CYBERPINBALL_JETONS_PARENT;
    delete env[PLACE_ENV];
    if (place) env[PLACE_ENV] = place;
    const e = spawn(process.execPath, [script, jetons], { cwd: dir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    e.sortie = '';
    e.stdout.on('data', (d) => (e.sortie += d));
    e.stderr.on('data', (d) => (e.sortie += d));
    e.fin = new Promise((r) => e.on('exit', r));
    enfants.push(e);
    return e;
  };
  const voir = async (e, motif, quoi) => {
    for (let i = 0; i < 250 && !motif.test(e.sortie); i++) await attendre(20);
    assert.match(e.sortie, motif, `${quoi}\n${e.sortie}`);
  };
  try {
    const slots = suiteSlots(dir);
    writeJson(slots[0], { pid: tient.pid, since: iso(Date.now()), branche: 'claude/tient', finPrevue: iso(Date.now() + 10 * MIN), attend: 'jetons', attendDepuis: iso(Date.now()) });
    writeJson(path.join(dir, TRAIN_ATTEND_PLACE), { pid: process.pid, pour: 'place', debut: iso(Date.now()), since: iso(Date.now()), maj: iso(Date.now()) });
    const sansPlace = lancer();
    // Un fils de la branche qui tient une place (tests relancés à part) n'attend pas : il travaille pour elle.
    const fils = lancer(slots[1]);
    assert.equal(await avant(fils.fin, 10_000, 'le fils de la branche'), 0, fils.sortie);
    assert.match(fils.sortie, /^jetons 2$/m);
    await voir(sansPlace, /le train attend une place de vérification ; claude\/tient en tient une et attend des jetons pour la libérer, elle passe d'abord/, 'la vérification sans place le dit');
    assert.doesNotMatch(sansPlace.sortie, /^jetons/m, 'aucun jeton pris devant la branche');
    // La branche a pris ses jetons (plus d'attente dans sa place) : la vérification sans place passe à son tour.
    writeJson(slots[0], { pid: tient.pid, since: iso(Date.now()), branche: 'claude/tient', finPrevue: iso(Date.now() + 10 * MIN), progres: iso(Date.now()) });
    assert.equal(await avant(sansPlace.fin, 10_000, 'la vérification sans place'), 0, sansPlace.sortie);
    assert.match(sansPlace.sortie, /^jetons 2$/m);
  } finally {
    arreter([...enfants, tient]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
