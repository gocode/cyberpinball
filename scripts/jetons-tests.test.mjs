// Jetons de processus de tests (jetons-tests.mjs) : le plafond est partagé par toutes les suites du poste, et les jetons
// d'un processus mort ou échu sont repris. Dossier temporaire passé en `dir` (git seulement pour le nom d'une branche de
// réparation, dans un dépôt vide) ; lance des node de courte durée (PID mort, branche qui attend des jetons).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { estTrain, jetonsMax, jetonsTenus, partDuTrain, prendreJetons, reserverJetons, sousSuite, totalTenu, JETONS_PARENT, TRAIN_PID, VERROU_TRAIN } from './jetons-tests.mjs';
import { estReparation, trainWaiting, tryLock, writeJson, TRAIN_ATTEND } from './coordination.mjs';

const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jetons-'));
const sansParent = { parent: false };

/** Un PID qui ne vit plus : celui d'un node lancé et terminé. */
function pidMort() {
  const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8', windowsHide: true });
  return Number(r.stdout);
}

/** Jeton écrit comme par une autre suite (autre processus). */
function jetonDe(dir, { pid, n, echeance = Date.now() + 60_000, quoi = 'autre', ...eveil }) {
  fs.writeFileSync(path.join(dir, `${pid}-1.json`), JSON.stringify({ pid, n, quoi, depuis: Date.now(), echeance, ...eveil }));
}

test('plafond : 10 processus de tests sur 16 cœurs, réglable', () => {
  assert.equal(jetonsMax({}, 16), 10);
  assert.equal(jetonsMax({}, 2), 2);
  assert.equal(jetonsMax({ CYBERPINBALL_JETONS: '4' }, 16), 4);
});

test('part du train (26/12/2026, 00 h 04 et 01 h 06 rejoués) : tant qu il tourne, les branches lui laissent toujours 4 jetons', async () => {
  const coordination = dossier();
  const dir = path.join(coordination, 'jetons');
  fs.mkdirSync(dir);
  // Le train : un autre processus vivant, qui tient le verrou du train.
  const chef = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true });
  try {
    const dits = [];
    const say = (l) => dits.push(l);
    // Sans train vivant, une branche prend tout.
    const seule = await prendreJetons({ dir, voulu: 10, max: 10, quoi: 'seule', train: false, ...sansParent });
    assert.equal(seule.n, 10);
    seule.rendre();
    // Train vivant : la série lente d'une branche n'en prend que 6, sans attendre.
    fs.writeFileSync(path.join(coordination, VERROU_TRAIN), JSON.stringify({ pid: chef.pid, branche: 'train' }));
    const lente = await prendreJetons({ dir, voulu: 10, min: 10, max: 10, quoi: 'lente', say, train: false, ...sansParent });
    assert.equal(lente.n, 6, 'la part du train reste libre, sans que la branche attende');
    let obtenu;
    const autre = prendreJetons({ dir, voulu: 2, max: 10, quoi: 'autre', say, pause: 20, train: false, ...sansParent }).then((r) => (obtenu = r));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(obtenu, undefined, 'une autre branche attend : la part du train n est pas à elle');
    assert.match(dits.join('\n'), /4 des 10 jetons de processus du poste restent au train de fusion/);
    // Le train les trouve tout de suite, même avec la demande de sa série lente (10, au moins 4 : controles.mjs).
    const train = await prendreJetons({ dir, voulu: 10, min: 4, max: 10, quoi: 'train', train: true, pause: 20, ...sansParent });
    assert.equal(train.n, 4);
    lente.rendre();
    await autre;
    assert.equal(obtenu.n, 2);
    train.rendre();
    obtenu.rendre();
    // Le train part avec sa part même quand son minimum la dépasse (série de 12 fichiers à la fois, au moins 6).
    const grande = await prendreJetons({ dir, voulu: 10, min: 10, max: 10, quoi: 'lente', train: false, ...sansParent });
    const trainGrand = await prendreJetons({ dir, voulu: 10, min: 6, max: 10, quoi: 'train', train: true, pause: 20, ...sansParent });
    assert.equal(trainGrand.n, 4);
    trainGrand.rendre();
    grande.rendre();
    // Les jetons que le train tient déjà comptent dans sa part, aussi ceux d'une série lancée par un de ses sous-processus.
    assert.equal(partDuTrain(coordination, [{ pid: chef.pid, n: 2 }], 10), 2);
    assert.equal(partDuTrain(coordination, [{ pid: chef.pid, n: 5 }], 10), 0);
    assert.equal(partDuTrain(coordination, [{ pid: pidMort(), n: 3, train: true }], 10), 1, 'série du train dans un sous-processus');
    assert.equal(partDuTrain(coordination, [], 2), 1, 'un poste à deux jetons en laisse un aux branches');
    assert.equal(partDuTrain(coordination, [], 1), 0, 'un poste à un jeton le laisse à qui le demande');
    // Train arrêté (PID mort) : plus de part.
    fs.writeFileSync(path.join(coordination, VERROU_TRAIN), JSON.stringify({ pid: pidMort(), branche: 'train' }));
    assert.equal(partDuTrain(coordination, [], 10), 0);
  } finally {
    chef.kill();
    fs.rmSync(coordination, { recursive: true, force: true });
  }
});

test('plafond partagé : la deuxième suite tourne avec ce qui reste, la troisième attend la fin de la première', async () => {
  const dir = dossier();
  try {
    const dits = [];
    const say = (l) => dits.push(l);
    const a = await prendreJetons({ dir, voulu: 7, max: 10, quoi: 'a', ...sansParent });
    assert.equal(a.n, 7);
    const b = await prendreJetons({ dir, voulu: 10, min: 2, max: 10, quoi: 'b', say, ...sansParent });
    assert.equal(b.n, 3, 'réduite aux jetons restants');
    assert.ok(b.reduit);
    assert.match(dits.join('\n'), /3 fichier\(s\) à la fois au lieu de 10/);
    assert.equal(totalTenu(jetonsTenus(dir)), 10, 'jamais au-delà du plafond');
    let obtenu;
    const c = prendreJetons({ dir, voulu: 4, min: 2, max: 10, quoi: 'c', say, pause: 20, ...sansParent }).then((r) => (obtenu = r));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(obtenu, undefined, 'plus de jeton : elle attend');
    assert.match(dits.join('\n'), /Tests en attente : 10 des 10 jetons/);
    a.rendre();
    await c;
    assert.equal(obtenu.n, 4);
    assert.ok(totalTenu(jetonsTenus(dir)) <= 10);
    b.rendre();
    obtenu.rendre();
    assert.equal(totalTenu(jetonsTenus(dir)), 0, 'tout est rendu');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('jeton orphelin : celui d un processus mort est repris, jamais une attente sans fin', async () => {
  const dir = dossier();
  try {
    jetonDe(dir, { pid: pidMort(), n: 10, quoi: 'suite arrêtée' });
    const dits = [];
    const j = await prendreJetons({ dir, voulu: 5, max: 10, say: (l) => dits.push(l), pause: 20, ...sansParent });
    assert.equal(j.n, 5);
    assert.match(dits.join('\n'), /repris à 1 suite.*suite arrêtée/);
    j.rendre();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('jeton échu : repris même si son PID vit encore (PID réutilisé, suite figée)', async () => {
  const dir = dossier();
  try {
    jetonDe(dir, { pid: process.ppid || process.pid, n: 10, echeance: Date.now() - 1 });
    const j = await prendreJetons({ dir, voulu: 3, max: 10, pause: 20, ...sansParent });
    assert.equal(j.n, 3);
    j.rendre();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('veille du poste : l échéance d un jeton se compte en temps d éveil, la nuit de veille ne le fait pas reprendre', async () => {
  const dir = dossier();
  try {
    const vivant = process.ppid || process.pid;
    const eveil = 50 * 3600_000;
    // Pris à 18 h pour 2 h, poste en veille jusqu'à 3 h : l'échéance du mur est passée, pas celle de l'éveil.
    jetonDe(dir, { pid: vivant, n: 10, echeance: Date.now() - 7 * 3600_000, eveil: eveil - 60_000, echeanceEveil: eveil + 3600_000 });
    assert.equal(totalTenu(jetonsTenus(dir, { eveil })), 10, 'la suite vivante garde ses jetons au réveil');
    // Échu en temps d'éveil (suite vraiment figée) : repris, même si l'échéance du mur n'est pas passée.
    const repris = [];
    assert.equal(totalTenu(jetonsTenus(dir, { eveil: eveil + 2 * 3600_000, maintenant: Date.now() - 8 * 3600_000, repris })), 0);
    assert.equal(repris.length, 1);
    // Un jeton pris ici porte l'échéance en temps d'éveil quand le poste la donne (Windows).
    const j = await prendreJetons({ dir, voulu: 2, max: 10, quoi: 'ici', ...sansParent });
    const ecrit = jetonsTenus(dir).find((t) => t.quoi === 'ici');
    if (process.platform === 'win32') {
      assert.ok(Number.isFinite(ecrit.eveil) && ecrit.echeanceEveil - ecrit.eveil === ecrit.echeance - ecrit.depuis, JSON.stringify(ecrit));
    }
    j.rendre();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('verrou de relevé abandonné par un processus mort : repris', async () => {
  const dir = dossier();
  try {
    fs.writeFileSync(path.join(dir, 'jetons.lock'), JSON.stringify({ pid: pidMort(), depuis: Date.now() }));
    const j = await prendreJetons({ dir, voulu: 2, max: 10, pause: 20, ...sansParent });
    assert.equal(j.n, 2);
    j.rendre();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('sous-suite : un test lancé par une suite qui tient des jetons n en reprend pas (sinon il attendrait sa propre suite)', async () => {
  assert.equal(sousSuite({ [JETONS_PARENT]: String(process.pid) }), false, 'son propre PID : pas une sous-suite');
  assert.equal(sousSuite({ [JETONS_PARENT]: String(pidMort()) }), false, 'parent mort : pas une sous-suite');
  assert.equal(sousSuite({}), false);
  const dir = dossier();
  try {
    jetonDe(dir, { pid: process.ppid || process.pid, n: 10 });
    const j = await prendreJetons({ dir, voulu: 3, max: 10, parent: true });
    assert.ok(j.imbrique);
    assert.equal(totalTenu(jetonsTenus(dir)), 10, 'rien de pris en plus');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le train passe avant : tant qu il attend des jetons, les séries des branches n en prennent plus', async () => {
  // Dossier de coordination à part : le marqueur du train (train-attend.json) vit à côté du dossier des jetons.
  const base = dossier();
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir);
  try {
    const dits = [];
    const say = (l) => dits.push(l);
    // 23/12/2026 : une branche tient les 10 jetons pour sa suite rapide, le train arrive.
    const branche = await prendreJetons({ dir, voulu: 10, max: 10, quoi: 'branche', ...sansParent, train: false });
    let duTrain;
    const train = prendreJetons({ dir, voulu: 10, min: 4, max: 10, quoi: 'train', pause: 20, ...sansParent, train: true }).then((r) => (duTrain = r));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(duTrain, undefined, 'plus de jeton : le train attend');
    assert.equal(trainWaiting(base), true, 'le train dit qu il attend');
    let autre;
    const seconde = prendreJetons({ dir, voulu: 4, max: 10, quoi: 'autre branche', say, pause: 20, ...sansParent, train: false }).then((r) => (autre = r));
    await new Promise((r) => setTimeout(r, 100));
    branche.rendre();
    await train;
    assert.equal(duTrain.n, 10, 'les jetons libérés vont au train, pas à la branche arrivée entre-temps');
    assert.equal(trainWaiting(base), false, 'jetons obtenus : marqueur retiré');
    assert.equal(autre, undefined, 'la branche attend la fin du train');
    assert.match(dits.join('\n'), /le train de fusion ou la réparation de son arrêt attend des jetons/);
    duTrain.rendre();
    await seconde;
    assert.equal(autre.n, 4, 'train fini : la branche passe');
    autre.rendre();
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('interblocage : un train qui attend une place ne prive pas de jetons les branches qui tiennent les places', async () => {
  // 25/12/2026 : le train attendait une place depuis 13 h 32, les trois branches qui les tenaient lui cédaient leurs jetons
  // et ne finissaient jamais ; 1 h 20 sans un test.
  const base = dossier();
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir);
  try {
    const { prendrePlace, suiteSlots } = await import('./avant-fusion.mjs');
    const places = suiteSlots(base).map((f) => tryLock(f));
    const train = prendrePlace({ dir: base, branche: 'train', expected: 60_000, train: true, pause: 20 });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(trainWaiting(base, Date.now(), 'place'), true, 'le train attend une place');
    const j = await prendreJetons({ dir, voulu: 4, max: 10, quoi: 'branche qui tient une place', pause: 20, ...sansParent, train: false });
    assert.equal(j.n, 4, 'la branche continue ses tests, et finira par rendre sa place');
    j.rendre();
    places[0]();
    (await train)();
    // Marqueur d'un train d'avant ce correctif (sans `pour`) : compté pour une place, jamais pour des jetons.
    writeJson(path.join(base, TRAIN_ATTEND), { pid: process.pid, since: new Date().toISOString() });
    assert.equal(trainWaiting(base, Date.now(), 'place'), true);
    const k = await prendreJetons({ dir, voulu: 2, max: 10, pause: 20, ...sansParent, train: false });
    assert.equal(k.n, 2);
    k.rendre();
    places[1]();
    places[2]();
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('chacun son tour (27/12/2026, 18 h 53 rejoué) : une branche qui demande des jetons après une autre la laisse passer', async () => {
  // didacticiel tenait une place et attendait 6 jetons depuis 18 h 53 ; pilotage-nouvelle-version, arrivée après elle et
  // qui en voulait moins, les a pris la première à 19 h 18. Désormais la plus ancienne demande passe d'abord.
  const base = dossier();
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir);
  const ancienne = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true });
  const { noterPlace, rendrePlace } = await import('./veilleur-places.mjs');
  const { suiteSlots } = await import('./avant-fusion.mjs');
  const [saPlace, maPlace] = suiteSlots(base);
  const maintenant = Date.now();
  try {
    writeJson(saPlace, { pid: ancienne.pid, since: new Date(maintenant - 40 * 60_000).toISOString(), branche: 'claude/didacticiel', attend: 'jetons', attendDepuis: new Date(maintenant - 30 * 60_000).toISOString(), demandeDepuis: new Date(maintenant - 30 * 60_000).toISOString(), vu: new Date(maintenant).toISOString() });
    // Cette branche tient l'autre place : sa demande, plus récente, attend malgré les 10 jetons libres, et le dit.
    writeJson(maPlace, { pid: process.pid, since: new Date().toISOString(), branche: 'claude/pilotage' });
    noterPlace({ file: maPlace, release: () => {} });
    const dits = [];
    let obtenu;
    const demande = prendreJetons({ dir, voulu: 4, max: 10, quoi: 'pilotage', say: (l) => dits.push(l), pause: 20, ...sansParent, train: false }).then((r) => (obtenu = r));
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(obtenu, undefined, 'la plus ancienne demande passe d abord');
    assert.match(dits.join('\n'), /claude\/didacticiel demande des jetons depuis plus longtemps, chacun son tour/);
    const marque = JSON.parse(fs.readFileSync(maPlace, 'utf8'));
    assert.equal(marque.attend, 'jetons');
    assert.ok(Date.parse(marque.demandeDepuis) >= maintenant, 'sa demande est datée de son début : son rang');
    assert.ok(Date.parse(marque.vu) >= maintenant, 'rafraîchie tant qu elle attend');
    // didacticiel obtient ses 6 jetons : sa place n'attend plus, la suivante prend ce qui reste.
    jetonDe(dir, { pid: ancienne.pid, n: 6, quoi: 'didacticiel' });
    writeJson(saPlace, { pid: ancienne.pid, since: new Date(maintenant - 40 * 60_000).toISOString(), branche: 'claude/didacticiel', progres: new Date().toISOString() });
    await demande;
    assert.equal(obtenu.n, 4);
    const apres = JSON.parse(fs.readFileSync(maPlace, 'utf8'));
    assert.equal(apres.attend, undefined, 'la place n attend plus');
    assert.equal(apres.demandeDepuis, undefined);
    assert.equal(apres.vu, undefined);
    obtenu.rendre();
  } finally {
    rendrePlace();
    ancienne.kill();
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('chacun son tour sans place (27/12/2026, 18 h 35 rejoué) : des contrôles qui attendent passent avant les séries arrivées après eux', async () => {
  // Les contrôles de config-par-mode-vr attendaient 4 jetons depuis 18 h 35 sans avoir passé un test ; des verifier arrivés
  // après eux (tests-instables-lents, vigorous-sinoussi) passaient devant : une demande sans place n'était notée nulle part.
  const { DOSSIER_ATTENTES, demandesSansPlace } = await import('./jetons-tests.mjs');
  const { noterPlace, rendrePlace } = await import('./veilleur-places.mjs');
  const { suiteSlots } = await import('./avant-fusion.mjs');
  const { TRAIN_ATTEND_PLACE } = await import('./coordination.mjs');
  const base = dossier();
  const dir = path.join(base, 'jetons');
  const attentes = path.join(dir, DOSSIER_ATTENTES);
  fs.mkdirSync(attentes, { recursive: true });
  const vivant = () => spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true });
  const controles = vivant();
  const train = vivant();
  const maintenant = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const leurAttente = path.join(attentes, `${controles.pid}-1.json`);
  const sienne = () => fs.readdirSync(attentes).filter((f) => f.startsWith(`${process.pid}-`));
  try {
    writeJson(leurAttente, { pid: controles.pid, quoi: 'claude/config-par-mode-vr (controles)', demandeDepuis: iso(maintenant - 70 * 60_000), vu: iso(maintenant) });
    assert.deepEqual(demandesSansPlace(dir, maintenant), ['claude/config-par-mode-vr (controles)']);
    assert.deepEqual(demandesSansPlace(dir, maintenant - 80 * 60_000), [], 'arrivée avant eux : rien devant elle');
    assert.deepEqual(demandesSansPlace(dir, maintenant, { now: maintenant + 4 * 60_000 }), [], 'plus rafraîchie : elle ne fait attendre personne');
    // Un verifier sans place, arrivé après : il attend malgré les 10 jetons libres, le dit, et se note au registre.
    const dits = [];
    let obtenu;
    const demande = prendreJetons({ dir, voulu: 1, max: 10, quoi: 'claude/vigorous (verifier)', say: (l) => dits.push(l), pause: 20, ...sansParent, train: false }).then((r) => (obtenu = r));
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(obtenu, undefined, 'la plus ancienne demande passe d abord');
    assert.match(dits.join('\n'), /claude\/config-par-mode-vr \(controles\) demande des jetons depuis plus longtemps, chacun son tour/);
    assert.equal(sienne().length, 1, 'sa demande est au registre');
    const note = JSON.parse(fs.readFileSync(path.join(attentes, sienne()[0]), 'utf8'));
    assert.equal(note.quoi, 'claude/vigorous (verifier)');
    assert.ok(Date.parse(note.demandeDepuis) >= maintenant, 'datée de son début : son rang');
    // Les contrôles obtiennent leurs 4 jetons et quittent le registre : le verifier prend le sien, et le quitte aussi.
    jetonDe(dir, { pid: controles.pid, n: 4, quoi: 'claude/config-par-mode-vr (controles)' });
    fs.rmSync(leurAttente);
    await demande;
    assert.equal(obtenu.n, 1);
    assert.deepEqual(sienne(), [], 'retirée du registre');
    obtenu.rendre();
    fs.rmSync(path.join(dir, `${controles.pid}-1.json`));
    // Une branche qui tient une place cède aussi aux contrôles plus anciens…
    writeJson(leurAttente, { pid: controles.pid, quoi: 'claude/config-par-mode-vr (controles)', demandeDepuis: iso(maintenant - 70 * 60_000), vu: iso(Date.now()) });
    const [maPlace] = suiteSlots(base);
    writeJson(maPlace, { pid: process.pid, since: iso(Date.now()), branche: 'claude/pilotage' });
    noterPlace({ file: maPlace, release: () => {} });
    let enPlace;
    const branche = prendreJetons({ dir, voulu: 4, max: 10, quoi: 'claude/pilotage (rapides)', pause: 20, ...sansParent, train: false }).then((r) => (enPlace = r));
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(enPlace, undefined, 'la branche en place cède aux contrôles plus anciens');
    assert.equal(sienne().length, 0, 'une branche en place note sa demande dans sa place, pas au registre');
    // … sauf quand le train attend une place : ce sont les demandes sans place qui lui cèdent, chacune attendrait l'autre.
    writeJson(path.join(base, TRAIN_ATTEND_PLACE), { pid: train.pid, pour: 'place', since: iso(Date.now()), maj: iso(Date.now()) });
    await avantDelai(branche, 5_000, 'la branche en place pendant que le train attend une place');
    assert.equal(enPlace.n, 4);
    enPlace.rendre();
  } finally {
    rendrePlace();
    controles.kill();
    train.kill();
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('28/12/2026 rejoué : tant qu une branche attend une place, des contrôles sans place laissent les jetons à celles qui en tiennent une', async () => {
  // die-hard-dmd et harry-potter-dof tenaient deux des trois places depuis 22 h 18 et 22 h 31, en attente de jetons : des
  // controles de sessions sans place, demandés avant elles, les prenaient l'un après l'autre. Dix branches attendaient une
  // place ; seule l'attente du train faisait céder les demandes sans place.
  const { DOSSIER_ATTENTES_PLACE } = await import('./veilleur-places.mjs');
  const { suiteSlots } = await import('./avant-fusion.mjs');
  const base = dossier();
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(base, DOSSIER_ATTENTES_PLACE));
  const vivant = () => spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore', windowsHide: true });
  const occupe = vivant();
  const enPlace = vivant();
  const attend = vivant();
  const iso = (ms) => new Date(ms).toISOString();
  const [saPlace] = suiteSlots(base);
  const placeQuiAttend = () => writeJson(saPlace, { pid: enPlace.pid, since: iso(Date.now()), branche: 'claude/die-hard-dmd', attend: 'jetons', attendDepuis: iso(Date.now()), demandeDepuis: iso(Date.now()), vu: iso(Date.now()) });
  const occupes = path.join(dir, `${occupe.pid}-1.json`);
  try {
    // Personne n'attend de place : chacun son tour, les contrôles demandés avant la branche passent d'abord.
    jetonDe(dir, { pid: occupe.pid, n: 10, quoi: 'claude/unspike (rapides)' });
    let premiers;
    const controles = prendreJetons({ dir, voulu: 6, min: 4, max: 10, quoi: 'claude/vpx-certificat (controles)', pause: 20, ...sansParent, train: false }).then((r) => (premiers = r));
    await new Promise((r) => setTimeout(r, 100));
    placeQuiAttend();
    fs.rmSync(occupes);
    await avantDelai(controles, 5_000, 'les contrôles plus anciens, sans place attendue');
    assert.equal(premiers.n, 6);
    premiers.rendre();
    // Une branche attend une place : les contrôles laissent passer celle qui en tient une, même demandée après eux.
    jetonDe(dir, { pid: occupe.pid, n: 10, quoi: 'claude/unspike (rapides)' });
    const dits = [];
    let seconds;
    const suivants = prendreJetons({ dir, voulu: 6, min: 4, max: 10, quoi: 'claude/vpx-certificat (controles)', say: (l) => dits.push(l), pause: 20, ...sansParent, train: false }).then((r) => (seconds = r));
    await new Promise((r) => setTimeout(r, 100));
    placeQuiAttend();
    writeJson(path.join(base, DOSSIER_ATTENTES_PLACE, `${attend.pid}.json`), { pid: attend.pid, branche: 'claude/trusting-swanson', depuis: iso(Date.now() - 2 * 60 * 60_000), vu: iso(Date.now()) });
    fs.rmSync(occupes);
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(seconds, undefined, 'la branche qui tient une place passe d abord');
    assert.match(dits.join('\n'), /une branche attend une place de vérification ; claude\/die-hard-dmd en tient une et attend des jetons pour la libérer, elle passe d'abord/);
    // Elle a ses jetons (plus d'attente notée dans sa place) : les contrôles prennent les leurs.
    writeJson(saPlace, { pid: enPlace.pid, since: iso(Date.now()), branche: 'claude/die-hard-dmd' });
    await avantDelai(suivants, 5_000, 'les contrôles une fois la branche servie');
    assert.equal(seconds.n, 6);
    seconds.rendre();
    // Et une branche qui tient une place ne cède pas aux contrôles sans place plus anciens qu'elle : chacune attendrait l'autre.
    const { DOSSIER_ATTENTES } = await import('./jetons-tests.mjs');
    const { noterPlace, rendrePlace } = await import('./veilleur-places.mjs');
    fs.mkdirSync(path.join(dir, DOSSIER_ATTENTES), { recursive: true });
    writeJson(path.join(dir, DOSSIER_ATTENTES, `${occupe.pid}-1.json`), { pid: occupe.pid, quoi: 'claude/unspike (controles)', demandeDepuis: iso(Date.now() - 30 * 60_000), vu: iso(Date.now()) });
    writeJson(saPlace, { pid: process.pid, since: iso(Date.now()), branche: 'claude/harry-potter-dof' });
    noterPlace({ file: saPlace, release: () => {} });
    try {
      const k = await avantDelai(prendreJetons({ dir, voulu: 4, max: 10, quoi: 'claude/harry-potter-dof (rapides)', pause: 20, ...sansParent, train: false }), 5_000, 'la branche en place pendant qu une autre attend une place');
      assert.equal(k.n, 4);
      k.rendre();
    } finally {
      rendrePlace();
    }
  } finally {
    for (const p of [occupe, enPlace, attend]) p.kill();
    fs.rmSync(base, { recursive: true, force: true });
  }
});

/** La promesse, ou un échec si elle ne vient pas dans le délai. */
function avantDelai(promesse, ms, quoi) {
  let minuteur;
  return Promise.race([promesse, new Promise((_, ko) => (minuteur = setTimeout(() => ko(new Error(`${quoi} : rien après ${ms} ms`)), ms)))]).finally(() => clearTimeout(minuteur));
}

test('la branche de réparation du train à l arrêt passe avant les autres, comme le train', async () => {
  // 24/12/2026 : les contrôles de la réparation attendaient les 10 jetons d'une branche qui ne pouvait de toute façon pas fusionner.
  const base = dossier();
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir);
  const depot = path.join(base, 'depot');
  fs.mkdirSync(depot);
  spawnSync('git', ['init', '-q', '-b', 'claude/reparation-essai'], { cwd: depot, windowsHide: true });
  try {
    const manuelle = path.join(base, 'reparation-manuelle.json');
    fs.writeFileSync(manuelle, JSON.stringify({ branche: 'claude/reparation-essai' }));
    assert.equal(estReparation(depot, base), true);
    const ordre = [];
    const branche = await prendreJetons({ dir, voulu: 10, max: 10, quoi: 'branche', ...sansParent, train: false });
    const reparation = prendreJetons({ cwd: depot, dir, voulu: 6, max: 10, quoi: 'réparation', pause: 20, ...sansParent }).then((r) => (ordre.push('réparation'), r));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(trainWaiting(base), true, 'la réparation dit qu elle attend');
    const autre = prendreJetons({ dir, voulu: 10, min: 10, max: 10, quoi: 'autre branche', pause: 20, ...sansParent, train: false }).then((r) => (ordre.push('autre'), r));
    await new Promise((r) => setTimeout(r, 100));
    branche.rendre();
    const r = await reparation;
    assert.equal(r.n, 6);
    assert.deepEqual(ordre, ['réparation'], 'les jetons libérés vont à la réparation');
    r.rendre();
    (await autre).rendre();
    // Fusionnée : plus de priorité.
    fs.writeFileSync(manuelle, JSON.stringify({ branche: 'claude/reparation-essai', fusionnee: 'abc' }));
    assert.equal(estReparation(depot, base), false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('train : seul le processus dont le PID est dans la variable est le train, pas ses fils', () => {
  assert.equal(estTrain({ [TRAIN_PID]: String(process.pid) }), true);
  assert.equal(estTrain({ [TRAIN_PID]: String(process.pid + 1) }), false, 'un fils hérite de la variable, pas du PID');
  assert.equal(estTrain({}), false);
});

test('controles et verifier passent les jetons obtenus à node --test, en priorité basse', () => {
  const lire = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
  const controles = lire('controles.mjs');
  const verifier = lire('verifier.mjs');
  for (const [nom, source] of [['controles', controles], ['verifier', verifier]]) {
    assert.match(source, /prendreJetons\(/, `${nom} prend des jetons`);
    assert.match(source, /--test-concurrency=\$\{jetons\.n\}/, `${nom} lance node --test avec les jetons obtenus`);
  }
  // Tout lancement de node --test passe par les jetons : un NODE_TEST_ARGS sans --test-concurrency repartirait à un par cœur.
  for (const ligne of controles.split('\n').filter((l) => l.includes('...NODE_TEST_ARGS'))) assert.match(ligne, /--test-concurrency=\$\{jetons\.n\}/, ligne.trim());
  assert.match(controles, /basse: true/);
  // Une suite coupée en parties (ligne de commande trop longue) garde ses jetons de l'une à l'autre : un seul prendreJetons
  // pour runSerie (au-dessus du découpage), un pour la relance.
  assert.equal(controles.match(/prendreJetons\(/g).length, 2, 'runSerie et rerunAlone seulement');
  assert.match(controles, /await serieAvecJetons\(\{ cwd, files: part,[^\n]*, jetons \}\)/, 'les parties reçoivent les jetons déjà pris');
  assert.match(verifier, /prioriteBasse\(\)/);
  const pkg = JSON.parse(lire('../package.json'));
  assert.doesNotMatch(pkg.scripts.test, /--test\b/, 'npm test passe par verifier (jetons), pas par node --test directement');
});

test('réserve (25/12/2026, 23 h 27 rejoué) : la recherche du train garde ses jetons entre deux étapes, une branche ne les prend pas', async () => {
  // Dossier de coordination à part : le marqueur du train (train-attend.json) vit à côté du dossier des jetons.
  const base = dossier();
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir);
  let reserve;
  try {
    reserve = await reserverJetons({ dir, voulu: 3, max: 4, quoi: 'train (recherche)', ...sansParent, train: true });
    assert.equal(reserve.n, 3);
    // Première étape : la série reprend la réserve, sans nouveau jeton ; sa fin ne rend rien.
    const etape = await prendreJetons({ dir, voulu: 2, max: 4, quoi: 'étape 1', ...sansParent, train: true });
    assert.equal(etape.n, 2);
    assert.ok(etape.reserve);
    etape.rendre();
    assert.equal(totalTenu(jetonsTenus(dir)), 3, 'la réserve reste tenue entre deux étapes');
    // Entre deux étapes (préparation de l'état suivant), une branche (autre processus) ne trouve que ce que la réserve laisse.
    const code = [
      `import { prendreJetons } from ${JSON.stringify(new URL('./jetons-tests.mjs', import.meta.url).href)};`,
      "const j = await prendreJetons({ dir: process.argv[1], voulu: 2, min: 2, max: 4, quoi: 'branche', pause: 20, parent: false, train: false });",
      "console.log('pris ' + j.n);",
      'j.rendre();',
    ].join('\n');
    const branche = spawn(process.execPath, ['--input-type=module', '-e', code, dir], { windowsHide: true });
    let sortie = '';
    branche.stdout.on('data', (d) => (sortie += d));
    const finie = new Promise((r) => branche.on('exit', r));
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(sortie, '', 'la branche attend : les jetons de la recherche ne sont pas libres');
    // Étape suivante, plus large que la réserve : réduite à la réserve, toujours sans attendre.
    const suivante = await prendreJetons({ dir, voulu: 10, max: 4, quoi: 'étape 2', ...sansParent, train: true });
    assert.equal(suivante.n, 3);
    assert.equal((await reserverJetons({ dir, voulu: 1, max: 4, ...sansParent })).n, 3, 'une réserve déjà tenue est reprise telle quelle');
    reserve.rendre();
    reserve.rendre();
    const fin = await Promise.race([finie, new Promise((r) => setTimeout(() => r('délai'), 15_000))]);
    if (fin === 'délai') branche.kill();
    assert.match(sortie, /pris 2/, 'rendue, la réserve libère la branche');
    assert.equal(totalTenu(jetonsTenus(dir)), 0);
    const apres = await prendreJetons({ dir, voulu: 1, max: 4, ...sansParent, train: true });
    assert.equal(apres.reserve, undefined, 'après la réserve, une série reprend ses propres jetons');
    apres.rendre();
  } finally {
    reserve?.rendre();
    fs.rmSync(base, { recursive: true, force: true });
  }
});
