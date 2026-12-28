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
import { passerPlaceAuTrain, prendrePlace, suiteSlots } from './avant-fusion.mjs';
import { VERROU_TRAIN } from './jetons-tests.mjs';
import { PLACE_ENV, attentesPlusAnciennes, placeFigee } from './veilleur-places.mjs';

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
  // 28/12/2026 : elle n'attend que les jetons gardés au train (`reserveTrain`) : c'est un cycle.
  const reserve = { ...cycle, attend: 'jetons', attendDepuis: iso(now - 20 * MIN), reserveTrain: iso(now - 3 * MIN) };
  assert.equal(placeFigee(reserve, { now })?.raison, 'cycle');
  assert.match(placeFigee(reserve, { now }).texte, /claude\/a attend depuis .* les jetons gardés au train/);
  assert.equal(placeFigee({ ...reserve, reserveTrain: iso(now - 30_000) }, { now }), undefined, 'délai de grâce');
  assert.equal(placeFigee(reserve, { now, avecJetons: new Set([11]) }), undefined, 'elle tient des jetons : elle fait des tests');
  const vieille = { pid: 12, branche: 'claude/b', since: iso(now - 90 * MIN), finPrevue: iso(now - 60 * MIN) };
  assert.equal(placeFigee(vieille, { now, attenteMs: 31 * MIN })?.raison, 'figee');
  assert.equal(placeFigee(vieille, { now, attenteMs: 5 * MIN }), undefined, 'le train vient d arriver');
  assert.equal(placeFigee({ ...vieille, progres: iso(now - 5 * MIN) }, { now, attenteMs: 31 * MIN }), undefined, 'des tests il y a 5 min');
  assert.equal(placeFigee({ ...vieille, finPrevue: iso(now - 10 * MIN) }, { now, attenteMs: 31 * MIN }), undefined, 'fin prévue récente');
  assert.equal(placeFigee(undefined, { now }), undefined);
});

test('attentesPlusAnciennes : les demandes de jetons plus anciennes, vivantes et rafraîchies, dans leur ordre', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-ordre-'));
  const enfants = [detenteur(), detenteur(), detenteur()];
  try {
    const now = Date.now();
    const [a, b, c] = suiteSlots(dir);
    writeJson(a, { pid: enfants[0].pid, branche: 'claude/deuxieme', attend: 'jetons', demandeDepuis: iso(now - 10 * MIN), vu: iso(now - 20_000) });
    writeJson(b, { pid: enfants[1].pid, branche: 'claude/premiere', attend: 'jetons', demandeDepuis: iso(now - 30 * MIN), vu: iso(now) });
    writeJson(c, { pid: enfants[2].pid, branche: 'claude/recente', attend: 'jetons', demandeDepuis: iso(now - MIN), vu: iso(now) });
    assert.deepEqual(attentesPlusAnciennes(dir, now - 5 * MIN, { now, env: {} }), ['claude/premiere', 'claude/deuxieme'], 'la plus ancienne d abord, jamais une plus récente');
    assert.deepEqual(attentesPlusAnciennes(dir, now - 60 * MIN, { now, env: {} }), [], 'la demande la plus ancienne ne cède à personne');
    // Sa propre place (tests relancés à part par la branche qui la tient) : jamais devant elle-même.
    assert.deepEqual(attentesPlusAnciennes(dir, now, { now, env: { [PLACE_ENV]: b } }), ['claude/deuxieme', 'claude/recente']);
    // Une attente qui n'est plus rafraîchie (processus figé) ne fait plus attendre personne.
    writeJson(a, { pid: enfants[0].pid, branche: 'claude/deuxieme', attend: 'jetons', demandeDepuis: iso(now - 10 * MIN), vu: iso(now - 4 * MIN) });
    writeJson(c, { pid: enfants[2].pid, branche: 'claude/recente', attend: 'jetons', demandeDepuis: iso(now - 4 * MIN), vu: iso(now - 4 * MIN) });
    assert.deepEqual(attentesPlusAnciennes(dir, now, { now, env: {} }), ['claude/premiere']);
    // 27/12/2026, 20 h 11 rejoué : l'ancien code (attendDepuis seul) ne rafraîchit pas, mais retire `attend` dès ses jetons
    // obtenus ; vivante, son attente compte, à son rang, jusqu'à ATTENTE_ANCIENNE_MS.
    writeJson(c, { pid: enfants[2].pid, branche: 'claude/essai-vpx-legacy-bgfx', attend: 'jetons', attendDepuis: iso(now - 40 * MIN) });
    assert.deepEqual(attentesPlusAnciennes(dir, now, { now, env: {} }), ['claude/essai-vpx-legacy-bgfx', 'claude/premiere']);
    writeJson(c, { pid: enfants[2].pid, branche: 'claude/essai-vpx-legacy-bgfx', attend: 'jetons', attendDepuis: iso(now - 3 * 60 * MIN) });
    assert.deepEqual(attentesPlusAnciennes(dir, now, { now, env: {} }), ['claude/premiere'], 'plus de deux heures : sans doute figée');
    // Ni une branche qui attend le train, ni un processus mort.
    writeJson(a, { pid: enfants[0].pid, branche: 'claude/deuxieme', attend: 'train', demandeDepuis: iso(now - 10 * MIN), vu: iso(now) });
    await new Promise((r) => {
      enfants[1].once('exit', r);
      enfants[1].kill();
    });
    assert.deepEqual(attentesPlusAnciennes(dir, now, { now, env: {} }), []);
  } finally {
    arreter(enfants);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('places chacune son tour (27/12/2026, 21 h 07 rejoué) : la place libérée va à la branche qui l attend depuis le plus longtemps', async () => {
  // Les deux places rendues à 21 h 07 sont allées aux premières qui regardaient, devant cinq vérifications qui attendaient
  // depuis plus longtemps : une place libre se prend seulement si les attentes plus anciennes en laissent une.
  const { DOSSIER_ATTENTES_PLACE, attentesPlaceAvant } = await import('./veilleur-places.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-places-ordre-'));
  const enfants = [detenteur(), detenteur(), detenteur()];
  const [tenant, ancienne] = enfants;
  const attentes = path.join(dir, DOSSIER_ATTENTES_PLACE);
  const sienne = () => (fs.existsSync(attentes) ? fs.readdirSync(attentes).filter((f) => f === `${process.pid}.json`) : []);
  const rendres = [];
  try {
    const now = Date.now();
    const [p1, p2] = suiteSlots(dir);
    writeJson(p1, { pid: tenant.pid, since: iso(now), branche: 'claude/borne-veilleur', finPrevue: iso(now + 10 * MIN) });
    writeJson(p2, { pid: tenant.pid, since: iso(now), branche: 'claude/a-toi-guide-decision', finPrevue: iso(now + 10 * MIN) });
    fs.mkdirSync(attentes, { recursive: true });
    const leur = path.join(attentes, `${ancienne.pid}.json`);
    writeJson(leur, { pid: ancienne.pid, branche: 'claude/jetons-ordre', depuis: iso(now - 40 * MIN), vu: iso(now) });
    assert.deepEqual(attentesPlaceAvant(dir, now), ['claude/jetons-ordre']);
    assert.deepEqual(attentesPlaceAvant(dir, now, { now: now + 4 * MIN }), [], 'plus rafraîchie : elle ne fait attendre personne');
    // Une place libre, une attente plus ancienne : la branche arrivée après attend, le dit, et note sa demande.
    const dits = [];
    let rendre;
    const demande = prendrePlace({ dir, branche: 'claude/recente', expected: MIN, say: (l) => dits.push(l), pause: 20 }).then((r) => (rendre = r));
    await attendre(300);
    assert.equal(rendre, undefined, 'la plus ancienne passe d abord');
    assert.match(dits.join('\n'), /avant moi, chacun son tour : claude\/jetons-ordre/);
    assert.equal(sienne().length, 1, 'sa demande est notée');
    // Deux places libres : l'attente plus ancienne en laisse une, la branche la prend sans attendre son tour.
    fs.rmSync(p2);
    rendres.push(await avant(demande, 5_000, 'deux places libres pour deux attentes'));
    assert.equal(sienne().length, 0, 'retirée dès la place prise');
    assert.equal(suiteSlots(dir).filter((f) => readJson(f)?.pid === process.pid).length, 1);
    // Le train ne fait pas la file : il prend la place libre même devant une attente plus ancienne.
    rendres.push(await avant(prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, pause: 20 }), 5_000, 'le train'));
    // L'attente plus ancienne retirée (place prise, ou processus mort), la suivante passe.
    for (const r of rendres.splice(0)) r();
    writeJson(p2, { pid: tenant.pid, since: iso(now), branche: 'claude/a-toi-guide-decision', finPrevue: iso(now + 10 * MIN) });
    let suivante;
    const apres = prendrePlace({ dir, branche: 'claude/suivante', expected: MIN, pause: 20 }).then((r) => (suivante = r));
    await attendre(300);
    assert.equal(suivante, undefined, 'une place libre, une attente plus ancienne vivante : elle attend');
    await new Promise((r) => {
      ancienne.once('exit', r);
      ancienne.kill();
    });
    rendres.push(await avant(apres, 5_000, 'après la mort de la plus ancienne'));
    assert.equal(fs.existsSync(leur), false, 'attente d un processus mort effacée');
  } finally {
    for (const r of rendres) r();
    arreter(enfants);
    fs.rmSync(dir, { recursive: true, force: true });
  }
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

test('28/12/2026, 20 h 38 rejoué : la branche qui n attend que les jetons gardés au train le dit dans sa place, le train la reprend', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-part-'));
  const jetons = path.join(dir, 'jetons');
  fs.mkdirSync(jetons);
  // Le train tourne (verrou du chef vivant) : 4 jetons lui restent. Places 2 et 3 : des branches qui en tiennent 6.
  const chef = detenteur();
  const autres = [detenteur(), detenteur()];
  const script = path.join(dir, 'branche.mjs');
  const url = (f) => pathToFileURL(path.join(ICI, f)).href;
  fs.writeFileSync(script, [
    `import { prendrePlace } from ${JSON.stringify(url('avant-fusion.mjs'))};`,
    `import { prendreJetons } from ${JSON.stringify(url('jetons-tests.mjs'))};`,
    `import { placeTenue } from ${JSON.stringify(url('veilleur-places.mjs'))};`,
    `import { readJson } from ${JSON.stringify(url('coordination.mjs'))};`,
    'const [dir, jetons] = process.argv.slice(2);',
    "const rendrePlace = await prendrePlace({ dir, branche: 'claude/vigoureuse', expected: 60000, pause: 20 });",
    "console.log('place');",
    "const j = await prendreJetons({ dir: jetons, voulu: 6, min: 2, max: 10, pause: 20, parent: false, train: false, say: (l) => console.log(l) });",
    "console.log('jetons ' + j.n + ' ' + JSON.stringify(readJson(placeTenue().file)));",
    'j.rendre();',
    'rendrePlace();',
    "console.log('fini');",
  ].join('\n'));
  let fille;
  try {
    const slots = suiteSlots(dir);
    writeJson(path.join(dir, VERROU_TRAIN), { pid: chef.pid, branche: 'train' });
    autres.forEach((e, i) => {
      writeJson(slots[i + 1], { pid: e.pid, since: iso(Date.now()), branche: `claude/autre${i + 1}`, finPrevue: iso(Date.now() + 10 * MIN) });
      writeJson(path.join(jetons, `${e.pid}-1.json`), { pid: e.pid, n: 3, quoi: `claude/autre${i + 1}`, depuis: Date.now(), echeance: Date.now() + 5 * MIN });
    });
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
    // 4 jetons libres, tous gardés au train : sans eux, sa série partirait. Sa place le dit, en attente de jetons.
    for (let i = 0; i < 250 && !readJson(slots[0])?.reserveTrain; i++) await attendre(20);
    assert.equal(readJson(slots[0])?.attend, 'jetons', JSON.stringify(readJson(slots[0])));
    assert.ok(readJson(slots[0])?.reserveTrain, 'sa place dit qu elle n attend que la part du train');
    const dits = [];
    const rendre = await avant(prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, say: (l) => dits.push(l), pause: 20, veilleur: { graceMs: 100 } }), 5_000, 'le train reprend la place');
    assert.equal(readJson(slots[0])?.pid, process.pid, 'la place de la fille est au train');
    assert.equal(readJson(slots[0])?.reprise?.branche, 'claude/vigoureuse');
    assert.match(dits.join('\n'), /claude\/vigoureuse attend depuis \d\d:\d\d les jetons gardés au train, alors que le train attend sa place/);
    await voir(/Le train a repris ma place de vérification : j'attendais le train, qui attendait ma place/, 'la fille le dit');
    // Le train fait sa porte, puis rend la place ; les autres branches finissent leurs séries.
    rendre();
    for (const e of autres) fs.rmSync(path.join(jetons, `${e.pid}-1.json`), { force: true });
    assert.equal(await avant(fin, 10_000, 'la fille finit'), 0, sortie);
    const ligne = sortie.match(/^jetons (\d+) (.*)$/m);
    assert.ok(ligne, sortie);
    assert.equal(Number(ligne[1]), 6, 'la part du train reste au train');
    assert.equal(JSON.parse(ligne[2]).reserveTrain, undefined, 'ses jetons pris, sa place ne dit plus attendre le train');
  } finally {
    if (fille) arreter([fille]);
    arreter([chef, ...autres]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('28/12/2026, 20 h 38 rejoué : la place qu une branche vérifiée rend en partant au train est pour lui, pas pour la branche qui attend', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-passation-'));
  // Le train vient d'être lancé : son verrou est vivant, il n'a pas encore demandé de place.
  const chef = detenteur();
  const autres = [detenteur(), detenteur()];
  try {
    const slots = suiteSlots(dir);
    writeJson(path.join(dir, VERROU_TRAIN), { pid: chef.pid, branche: 'train' });
    autres.forEach((e, i) => writeJson(slots[i + 1], { pid: e.pid, since: iso(Date.now()), branche: `claude/autre${i + 1}`, finPrevue: iso(Date.now() + 10 * MIN) }));
    // La branche vérifiée tient la place 1 et la rend en partant au train ; une autre attend une place.
    const rendreVerifiee = await avant(prendrePlace({ dir, branche: 'claude/verifiee', expected: MIN, pause: 20 }), 5_000, 'la branche vérifiée');
    let attente = false;
    const enAttente = prendrePlace({ dir, branche: 'claude/arrivee', expected: MIN, pause: 20, say: () => {} }).then((r) => ((attente = true), r));
    await attendre(100);
    assert.equal(passerPlaceAuTrain(dir), true, 'marqueur posé pour le train');
    assert.equal(readJson(path.join(dir, TRAIN_ATTEND_PLACE))?.passation, true);
    rendreVerifiee();
    await attendre(300);
    assert.equal(attente, false, 'la branche qui attend ne prend pas la place du train');
    assert.equal(readJson(slots[0]), undefined, 'la place reste libre');
    // Le train demande sa place : il la prend, et retire le marqueur posé pour lui.
    const rendreTrain = await avant(prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, pause: 20, say: () => {} }), 5_000, 'le train');
    assert.equal(readJson(slots[0])?.branche, 'train/candidat');
    assert.equal(readJson(path.join(dir, TRAIN_ATTEND_PLACE)), undefined, 'plus de marqueur');
    // Le train tient une place : une passation suivante ne pose rien (il la garde d'un lot à l'autre).
    writeJson(path.join(dir, VERROU_TRAIN), { pid: process.pid, branche: 'train' });
    assert.equal(passerPlaceAuTrain(dir), false);
    rendreTrain();
    const rendreArrivee = await avant(enAttente, 5_000, 'la branche qui attendait');
    rendreArrivee();
    // Sans rafraîchissement (train jamais venu), le marqueur ne retient personne au-delà de son délai : trainWaiting.
  } finally {
    arreter([chef, ...autres]);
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

test('27/12/2026, 19 h 39 rejoué : le train qui se relance passe sa place au nouveau, aucune branche ne la prend entre les deux', async () => {
  const { PLACE_TRAIN_ENV, placeGardee } = await import('./avant-fusion.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veilleur-relance-'));
  const script = path.join(dir, 'nouveau-train.mjs');
  // Le nouveau train : il reprend la place dès son lancement (ou après le signal `go`, pour l'autre ordre), puis vit.
  fs.writeFileSync(script, [
    "import * as fs from 'node:fs';",
    `import { placeGardee } from ${JSON.stringify(pathToFileURL(path.join(ICI, 'avant-fusion.mjs')).href)};`,
    'const [dir, go] = process.argv.slice(2);',
    'while (go && !fs.existsSync(go)) await new Promise((r) => setTimeout(r, 20));',
    'const g = placeGardee();',
    "console.log(g.reprendre(dir) ? 'repris ' + g.file : 'perdu');",
    'setInterval(() => {}, 1000);',
  ].join('\n'));
  const enfants = [];
  const lancer = (env, go) => {
    const e = spawn(process.execPath, [script, dir, ...(go ? [go] : [])], { cwd: ICI, env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    e.sortie = '';
    e.stdout.on('data', (d) => (e.sortie += d));
    e.stderr.on('data', (d) => (e.sortie += d));
    e.fin = new Promise((r) => e.on('exit', r));
    enfants.push(e);
    return e;
  };
  const voir = async (e, motif) => {
    for (let i = 0; i < 500 && !motif.test(e.sortie); i++) await attendre(20);
    assert.match(e.sortie, motif, e.sortie);
  };
  try {
    const slots = suiteSlots(dir);
    for (const ordre of ['le nouveau reprend avant que l ancien la passe', 'l ancien la passe avant que le nouveau la reprenne']) {
      const garde = placeGardee();
      (await prendrePlace({ dir, branche: 'train/candidat', expected: MIN, train: true, pause: 20, garde }))();
      const env = {};
      assert.equal(garde.annoncer(env), true, ordre);
      const go = ordre.startsWith('l ancien') ? path.join(dir, `go-${enfants.length}`) : undefined;
      const nouveau = lancer(env, go);
      if (!go) await voir(nouveau, /^repris .*suite-1\.lock$/m);
      // L'ancien la note au nom du nouveau : il ne la libère plus en sortant.
      garde.passer(nouveau.pid, env);
      assert.equal(env[PLACE_TRAIN_ENV], undefined, 'variable retirée');
      if (go) {
        fs.writeFileSync(go, '');
        await voir(nouveau, /^repris .*suite-1\.lock$/m);
      }
      assert.equal(readJson(slots[0])?.pid, nouveau.pid, `${ordre} : la place est au nouveau train`);
      assert.equal(garde.file, undefined, 'l ancien ne la tient plus');
      // Une branche qui arrive pendant ce temps ne la prend pas : elle prend une autre place.
      const branche = await avant(prendrePlace({ dir, branche: 'claude/arrivee', expected: MIN, pause: 20 }), 5_000, 'la branche');
      assert.notEqual(path.basename(placeTenueDe(slots, 'claude/arrivee') ?? ''), 'suite-1.lock');
      branche();
      // Le nouveau train s'arrête : la place se libère.
      nouveau.kill();
      await nouveau.fin;
    }
    // Sans place annoncée (ou reprise par une branche entre-temps), le nouveau train n'en reprend aucune.
    const seul = lancer({ [PLACE_TRAIN_ENV]: JSON.stringify({ file: slots[0], pid: 1 }) });
    await voir(seul, /^perdu$/m);
  } finally {
    arreter(enfants);
    await Promise.all(enfants.map((e) => e.fin));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** Le fichier de la place tenue par la branche nommée, ou undefined. */
function placeTenueDe(slots, branche) {
  return slots.find((f) => readJson(f)?.branche === branche);
}
