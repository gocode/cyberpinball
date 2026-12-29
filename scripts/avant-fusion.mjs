// Vérification d'une branche avant sa fusion dans proto/ecrans, et suite complète du train.
//   npm run avant-fusion                 -> vérification de branche (ce que fait npm run fusionner)
//   npm run avant-fusion -- --complete   -> suite complète : tous les tests lents
//
// Vérification de branche :
// 1. Contrôles express (scripts/controles.mjs) : compilation, traductions, audit de publication et
//    les tests rapides qui touchent la branche, avec les gardes du dépôt, tous les problèmes ensemble.
//    En cas d'échec, arrêt ici. Tous les tests rapides passent une fois par lot, à la porte du train,
//    qui écarte seul la branche en cause s'ils tombent (scripts/publication-groupee.mjs). Pourquoi
//    (23/12/2026) : les 700 fichiers rapides refaits par chaque branche prenaient tous les jetons de
//    processus du poste, et les vérifications passaient l'une après l'autre, jusqu'à 2 h chacune.
// 2. Les seuls tests lents (Electron, Chromium, processus) qui importent ou citent un fichier changé
//    par la branche. La suite lente complète ne tourne plus par branche : le train de fusion la passe
//    une fois sur proto/ecrans avant chaque préversion (scripts/publication-groupee.mjs).
//    Pourquoi (23/11/2026) : avec 3 à 5 sessions, chaque branche refaisait les 61 fichiers lents, même
//    pour un titre ; la vérification passait de 6 min (seule) à 11-22 min, alors qu'une petite
//    modification ne touche que 0 à 6 de ces fichiers.
//    `--complete` : tous les tests, rapides et lents.
// 3. Chaque fichier en échec est relancé à part. Passé : « instable », noté dans
//    .git/coordination/instables.json, et il ne bloque pas. Tombé encore : vrai échec.
// 4. Vérification verte : certificat de la branche (empreinte de son travail), que
//    scripts/fusionner.mjs reconnaît pour ne pas tout refaire après une simple intégration.
//
// Au plus SUITES_SIMULTANEES vérifications à la fois sur la machine (verrous suite-<n>.lock).
// Journal des tests lents : tmp/avant-fusion.txt.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APRES_TESTS_MS, DUREE_FUSION_MS, REPO, BASE, TRAIN_ATTEND_PLACE, alive, announce, coordinationDir, currentBranch, estReparation, expectedSuiteMs, git, lockHolder,
  markTrainWaiting, readDurations, readFlaky, readJson, recordDuration, sleep, trainWaiting, tryLock, withdraw, workFingerprint, writeCertificate, writeJson,
} from './coordination.mjs';
import { TEST_TIMEOUT_MS, printControles, rerunAlone, runControles, runSerie } from './controles.mjs';
import { VERROU_TRAIN } from './jetons-tests.mjs';
import { GENRES, avertissementsLents, lireDurees } from './durees-tests.mjs';
import { shortReport, totals } from './sortie-tests.mjs';
import { changedFiles, collectTests, testsDeBranche } from './verifier.mjs';
import { ensureElectron } from './tests-node.mjs';
import {
  ATTENTE_RAFRAICHIE_MS, RETARD_FIGE_MS, attentesPlaceAvant, noterAttentePlace, noterPlace, pidsAvecJetons, placeFigee, rendrePlace, reprendrePlaceFigee,
} from './veilleur-places.mjs';

const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const iso = (ms) => new Date(ms).toISOString();

/** Nombre de vérifications simultanées sur la machine. */
export const SUITES_SIMULTANEES = Math.max(1, Number(process.env.CYBERPINBALL_SUITES) || 3);
/** Durée prévue d'une vérification de branche tant qu'aucune n'a été mesurée. */
export const DUREE_BRANCHE_DEFAUT_MS = 4 * 60_000;

/** Les verrous des places de vérification (suite-1.lock, suite-2.lock…). */
export function suiteSlots(dir, n = SUITES_SIMULTANEES) {
  return Array.from({ length: n }, (_, i) => path.join(dir, `suite-${i + 1}.lock`));
}

/**
 * La place que le train garde d'un lot à l'autre, publication comprise (25/12/2026, 22 h 26 : rendue à la fin de la porte
 * rapide, une branche l'a prise deux secondes plus tard, et les deux places libérées pendant la publication aussi ; le
 * lot suivant a attendu la fin d'une vérification de branche, jusqu'à 30 min par lot). Le train la prend à sa première
 * vérification (prendrePlace, `garde`), la réutilise aux suivantes, et la rend quand il n'a plus rien à vérifier
 * (`rendre`) ; elle se libère aussi à sa sortie. Les branches se partagent les autres places.
 */
export function placeGardee() {
  const garde = {};
  garde.rendre = () => {
    const release = garde.release;
    garde.release = garde.file = undefined;
    release?.();
  };
  /**
   * Le train qui se relance (outillage changé) passe sa place au nouveau, sans la rendre entre les deux : le 27/12/2026 à
   * 19 h 39, rendue à la relance, une branche l'a prise huit secondes plus tard, et le lot suivant a attendu la fin de sa
   * vérification. `annoncer()` avant de lancer le nouveau train : la variable PLACE_TRAIN_ENV, qu'il hérite, la lui
   * désigne. `passer(pid)` ensuite : la place est notée à son PID, l'ancien ne la libère plus à sa sortie.
   */
  garde.annoncer = (env = process.env) => {
    if (!garde.file || readJson(garde.file)?.pid !== process.pid) return false;
    env[PLACE_TRAIN_ENV] = JSON.stringify({ file: garde.file, pid: process.pid });
    return true;
  };
  garde.passer = (pid, env = process.env) => {
    delete env[PLACE_TRAIN_ENV];
    const file = garde.file;
    const held = file && readJson(file);
    if (pid && held?.pid === process.pid) writeJson(file, { ...held, pid, passeePar: process.pid, maj: iso(Date.now()) });
    // Déjà reprise par le nouveau train, ou notée à son nom : passée. Sinon (pas de nouveau train) : rendue.
    const passee = Boolean(pid && file) && readJson(file)?.pid === pid;
    garde.rendre(); // ne retire le verrou que s'il est encore au nôtre
    return passee;
  };
  /** Le nouveau train reprend la place que l'ancien lui a passée (publication-groupee.mjs, au lancement). Rend true s'il la tient. */
  garde.reprendre = (dir, env = process.env) => {
    let passe;
    try {
      passe = JSON.parse(env[PLACE_TRAIN_ENV] ?? '');
    } catch {
      passe = undefined;
    }
    delete env[PLACE_TRAIN_ENV];
    const file = passe?.file && suiteSlots(dir).find((f) => path.resolve(f) === path.resolve(passe.file));
    if (!file) return false;
    // Encore au nom de l'ancien (il ne l'a pas encore notée au nôtre), ou déjà au nôtre ; prise par une branche : perdue.
    const held = readJson(file);
    if (!held || (held.pid !== process.pid && held.pid !== passe.pid)) return false;
    writeJson(file, { ...held, pid: process.pid, maj: iso(Date.now()) });
    const release = () => {
      process.off('exit', release);
      try {
        if (readJson(file)?.pid === process.pid) fs.rmSync(file, { force: true });
      } catch {
        // Tenu à l'instant par un autre processus : le verrou d'un PID mort se libère seul.
      }
    };
    process.once('exit', release);
    Object.assign(garde, { file, release });
    return true;
  };
  return garde;
}

/** Posée par le train qui se relance, héritée par le nouveau : la place qu'il lui passe ({ file, pid }). */
export const PLACE_TRAIN_ENV = 'CYBERPINBALL_PLACE_TRAIN';

/**
 * Levée par prendrePlace quand `abandon` dit que l'attente n'a plus d'objet : le travail à vérifier est déjà dans
 * proto/ecrans. Le 28/12/2026, un fusionner attendait une place depuis 20 h 34 pour une branche fusionnée à 22 h 06 ;
 * il l'a prise à 22 h 20, devant quatre branches, pour revérifier un travail déjà publié dans la 0.3.1-essai.97.
 */
export class AttenteSansObjet extends Error {}
/** Intervalle entre deux questions `abandon` pendant l'attente d'une place (chacune lance un git). */
export const ABANDON_RELU_MS = 60_000;

/**
 * Une branche vérifiée part au train : la place qu'elle rend est pour lui. Le 28/12/2026 à 20 h 38, config-par-mode-vr a
 * rendu la sienne en entrant dans la file ; une branche qui attendait l'a prise sept secondes plus tard, dix-sept avant que
 * le train, tout juste lancé, la demande, et il a attendu la fin d'une autre vérification. Le marqueur de place du train est
 * posé avant de la rendre, au nom de ce processus (fusionner, qui attend ensuite le train) : sans rafraîchissement, il tient
 * TRAIN_ATTEND_MAX_MS (coordination.mjs), le temps que le train se lance et demande sa place ; le train le retire dès qu'il
 * en tient une (prendrePlace). Rien si le train tient déjà une place (il la garde d'un lot à l'autre), ni s'il attend déjà.
 * Rend true si le marqueur est posé.
 */
export function passerPlaceAuTrain(dir) {
  const chef = readJson(path.join(dir, VERROU_TRAIN));
  if (chef?.pid && alive(chef.pid) && suiteSlots(dir).some((f) => lockHolder(f)?.pid === chef.pid)) return false;
  const file = path.join(dir, TRAIN_ATTEND_PLACE);
  const held = readJson(file);
  if (held?.pid && held.pid !== process.pid && !held.passation && alive(held.pid)) return false;
  const now = iso(Date.now());
  writeJson(file, { pid: process.pid, pour: 'place', passation: true, debut: now, since: now, maj: now });
  return true;
}

/** Le train tient une place : le marqueur posé pour lui par une branche (passerPlaceAuTrain) n'a plus d'objet. */
function retirerPassation(dir) {
  const file = path.join(dir, TRAIN_ATTEND_PLACE);
  if (readJson(file)?.passation) fs.rmSync(file, { force: true });
}

/**
 * Attend une place de vérification et rend sa libération. Le train passe avant les branches : tant qu'il attend (marqueur
 * de place posé ici), une branche ne prend pas la place qui se libère (coordination.mjs, trainWaiting). Le train n'attend
 * ainsi que la fin des vérifications en cours, jamais derrière celles qui arrivent ; celles-ci, qui tiennent les places,
 * gardent leurs jetons de tests (sinon personne ne finit : 25/12/2026).
 * Le train qui attend regarde aussi ses détenteurs : une branche qui attend le train (cycle) ou figée lui rend sa place
 * (veilleur-places.mjs). Une branche note la place qu'elle tient (noterPlace) : reprise par le train, elle en attend une
 * autre avant sa série de tests suivante (jetons-tests.mjs), et la fonction rendue libère celle qu'elle tient à la fin.
 * `garde` (le train, placeGardee) : la place prise reste au train après la vérification, et la suivante la réutilise.
 * `veilleur` (essais) : { graceMs, retardMs }.
 * `abandon` (une branche) : relu toutes les `abandonMs` pendant l'attente ; s'il rend une raison, l'attente s'arrête par
 * AttenteSansObjet, sans place prise.
 */
export async function prendrePlace({ dir, branche, expected, train = false, say = () => {}, note = () => {}, pause = 10_000, veilleur = {}, place: aRemplir, garde, depuis, abandon, abandonMs = ABANDON_RELU_MS }) {
  const slots = suiteSlots(dir);
  const debut = Date.now();
  // Le rang de la branche parmi celles qui attendent une place (veilleur-places.mjs, attentesPlaceAvant) : celui de sa
  // première demande, gardé quand le train lui reprend sa place (elle n'a rien fait pour la perdre).
  const rang = depuis ?? debut;
  const options = { dir, branche, expected, train, say, note, pause, veilleur, depuis: rang };
  // La place gardée par le train, toujours à lui : elle porte la vérification qui commence (branche, fin prévue).
  if (garde?.release) {
    const held = lockHolder(garde.file);
    if (held?.pid === process.pid) {
      writeJson(garde.file, { ...held, branche, finPrevue: iso(Date.now() + expected) });
      return () => {};
    }
    garde.release = garde.file = undefined;
  }
  const garder = (file, release) => {
    if (!garde) return release;
    Object.assign(garde, { file, release });
    return () => {};
  };
  let release;
  let told;
  let anormal;
  let attente;
  let attenteVue = 0;
  let abandonVu = debut;
  const retirerAttente = () => {
    process.off('exit', retirerAttente);
    if (attente) fs.rmSync(attente, { force: true });
    attente = undefined;
  };
  try {
    for (;;) {
      if (abandon && !train && Date.now() - abandonVu >= abandonMs) {
        abandonVu = Date.now();
        const raison = abandon();
        if (raison) throw new AttenteSansObjet(raison);
      }
      const laisse = !train && trainWaiting(dir, Date.now(), 'place');
      // Entre branches, chacune son tour : noter sa demande, et ne prendre une place libre que si celles qui attendent
      // depuis plus longtemps en laissent une (le train passe avant tout le monde, sans file).
      let devantMoi = [];
      if (!train) {
        if (Date.now() - attenteVue >= ATTENTE_RAFRAICHIE_MS) {
          if (!attente) process.once('exit', retirerAttente);
          attenteVue = Date.now();
          attente = noterAttentePlace(dir, { branche, depuis: rang });
        }
        devantMoi = attentesPlaceAvant(dir, rang);
      }
      const libres = slots.filter((f) => !lockHolder(f)).length;
      let file;
      if (!laisse && devantMoi.length < libres) for (file of slots) if ((release = tryLock(file, { branche, finPrevue: iso(Date.now() + expected) }))) break;
      if (release && train) return garder(file, release);
      if (release) {
        retirerAttente();
        // La place est notée pour ce processus : si le train la reprend, la branche en attend une autre (jetons-tests.mjs),
        // rangée dans le même objet ; la fonction rendue libère toujours celle qu'elle tient au moment de finir.
        const place = aRemplir ?? {};
        Object.assign(place, { file, release, reprendre: () => prendrePlace({ ...options, place }) });
        noterPlace(place);
        return () => rendrePlace(place);
      }
      if (train) {
        // Veilleur : un détenteur qui attend le train, ou figé, rend sa place au train (25/12/2026, 2 h 48 d'attente).
        const avecJetons = pidsAvecJetons(path.join(dir, 'jetons'));
        const attenteMs = Date.now() - debut;
        for (const file of slots) {
          const holder = lockHolder(file);
          const figee = holder && placeFigee(holder, { avecJetons, attenteMs, ...veilleur });
          if (!figee) continue;
          const reprise = reprendrePlaceFigee(file, holder, figee, { branche, finPrevue: iso(Date.now() + expected) });
          // Relu un peu après : la branche a pu réécrire sa place au même instant (ce qu'elle attend) ; elle la garde alors.
          await sleep(Math.min(pause, 500));
          if (lockHolder(file)?.pid !== process.pid) {
            reprise();
            continue;
          }
          say(`Attente figée défaite : ${figee.texte}. Je reprends sa place de vérification ; elle en reprendra une après moi, sans rien perdre.`);
          return garder(file, reprise);
        }
        markTrainWaiting(dir, true, 'place');
        // Rien à reprendre, mais une attente anormalement longue : dite une fois dans le journal du train.
        if (!anormal && attenteMs >= (veilleur.retardMs ?? RETARD_FIGE_MS)) {
          anormal = true;
          const qui = slots.map((f) => lockHolder(f)).filter(Boolean).map((h) => `${h.branche ?? h.pid} (fin prévue ${h.finPrevue ? hhmm(h.finPrevue) : '?'})`);
          say(`Attente anormale : le train attend une place depuis ${Math.round(attenteMs / 60_000)} min (${qui.join(', ') || 'aucun détenteur lisible'}). Les détenteurs font encore des tests ; je continue d'attendre.`);
        }
      }
      const holders = slots.map((f) => lockHolder(f)).filter(Boolean);
      const firstEnd = holders.length ? Math.min(...holders.map((h) => (h.finPrevue ? Date.parse(h.finPrevue) : Date.now() + expected))) : Date.now();
      note({ etape: 'attente-suite', finPrevue: iso(Math.max(firstEnd, Date.now()) + expected + DUREE_FUSION_MS) });
      const key = `${laisse}:${holders.map((h) => h.pid).join(',')}:${devantMoi.join(',')}`;
      if (told !== key) {
        // Une fin prévue déjà passée (détenteur en retard) ne s'annonce pas comme une heure à venir (27/12/2026 : « vers 18:12 » dit à 18 h 59).
        const quand = firstEnd > Date.now() ? `vers ${hhmm(firstEnd)}` : `fin prévue dépassée depuis ${hhmm(firstEnd)}, dès que l'une se termine`;
        const tour = devantMoi.length ? ` ; avant moi, chacun son tour : ${devantMoi.join(', ')}` : '';
        say(laisse ? `Le train (ou la réparation de son arrêt) attend une place de vérification : je lui laisse la place (${holders.length} en cours, ${quand}).` : `${holders.length} vérifications tournent déjà (${holders.map((h) => h.branche ?? '?').join(', ')}) : attente d'une place, ${quand}${tour}.`);
        told = key;
      }
      await sleep(pause);
    }
  } finally {
    retirerAttente();
    if (train) {
      markTrainWaiting(dir, false, 'place');
      retirerPassation(dir);
    }
  }
}

/**
 * Les tests lents à passer : tous pour la suite complète, sinon ceux que la branche touche.
 * `changed` : fichiers changés par la branche (scripts/verifier.mjs, changedFiles).
 */
export function slowTestsFor(all, { complete, changed = [] }) {
  const slow = all.filter((t) => t.slow);
  if (complete) return slow;
  // Les gardes du dépôt (// garde-depot, scripts/verifier.mjs) passent à chaque branche : touchées ou non.
  return testsDeBranche(changed, slow, all);
}

/** Niveau du certificat d'une vérification de branche : tests ciblés, que la porte du train ne prend pas pour la suite rapide entière. */
export const NIVEAU_CIBLE = 'ciblee';

/** Chemin d'une suite du train dont l'arbre est déjà certifié vert par une branche (scripts/publication-groupee.mjs). */
export const SANS_TESTS_RAPIDES = 'sans-tests-rapides';
/** Chemins de la porte du train (sans les tests lents) : avec les tests rapides, ou sans (arbre déjà certifié). */
export const PORTE = 'porte';
export const PORTE_CERTIFIEE = 'porte-certifiee';

/**
 * La vérification. Rend { ok, flaky: [...], failures: [...], problems?: [...] }.
 * `complete` : tous les tests lents (le train, ou avant une version finale) ; sinon ceux de la branche.
 * `train` : lancée par le train sur proto/ecrans : ni annonce dans la file, ni certificat.
 * `testsRapides: false` : contrôles express sans les tests rapides (compilation, traductions, audit
 * gardés), pour un arbre qu'une branche a déjà passé aux contrôles express complets (le train).
 * `lents: false` : la porte du train, sans aucun test lent : le lot part, la suite lente passe ensuite sur proto/ecrans.
 * `garde` (le train, placeGardee) : la place de vérification lui reste à la fin, pour le lot suivant.
 * `abandon` (fusionner) : relu pendant l'attente d'une place (prendrePlace) ; une raison rendue arrête tout, sans test :
 * { ok: false, sansObjet: raison }.
 * `passerAuTrain` (fusionner) : vérification verte et certifiée, la place rendue est pour le train (passerPlaceAuTrain).
 */
export async function runAvantFusion({ cwd = REPO, say = console.log, complete = false, train = false, testsRapides = true, lents = true, garde, abandon, passerAuTrain = false } = {}) {
  const dir = coordinationDir(cwd);
  const branche = currentBranch(cwd);
  const durations = complete ? 'durees.json' : 'durees-branche.json';
  // Durées rangées par chemin : une suite sans tests rapides dure moitié moins (estimation à part).
  const chemin = !lents ? { chemin: testsRapides ? PORTE : PORTE_CERTIFIEE } : testsRapides ? undefined : { chemin: SANS_TESTS_RAPIDES };
  const expected = expectedSuiteMs(readDurations(dir, durations), complete ? undefined : DUREE_BRANCHE_DEFAUT_MS, chemin);
  const note = (entry) => {
    if (!train) announce({ branche, ...entry }, dir);
  };
  const leave = () => {
    if (!train) withdraw(branche, dir);
  };
  const tmp = path.join(cwd, 'tmp');
  fs.mkdirSync(tmp, { recursive: true });

  say(!lents ? `Porte du lot ${branche} : contrôles express${testsRapides ? ' et tests rapides' : ' (arbre déjà certifié, sans tests rapides)'}, sans les tests lents (ils passent après la publication).` : complete ? `Suite complète de ${branche}${testsRapides ? '' : ' sans tests rapides (compilation, traductions, audit, puis tous les tests lents)'}.` : `Vérification de la branche ${branche} : contrôles express et tests rapides qu'elle touche, puis les tests lents qu'elle touche (tous passent ensuite dans le train).`);
  // Au plus SUITES_SIMULTANEES vérifications à la fois sur la machine, contrôles express compris :
  // trois ou quatre suites menées ensemble mettaient le processeur à 100 % (21/11/2026).
  // La branche de réparation du train à l'arrêt passe avant les autres, comme le train (coordination.mjs, estReparation).
  let release;
  try {
    release = await prendrePlace({ dir, branche, expected, train: train || estReparation(cwd, dir), say, note, pause: 10_000, garde: train ? garde : undefined, abandon: train ? undefined : abandon });
  } catch (error) {
    if (!(error instanceof AttenteSansObjet)) throw error;
    leave();
    return { ok: false, failures: [], flaky: [], sansObjet: error.message };
  }
  const started = Date.now();
  // Le travail vérifié est fixé ICI, avant tout contrôle : le certificat porte sur ce commit et cette empreinte, jamais
  // sur ce que HEAD est devenu à la fin. Un commit ou une intégration de proto/ecrans faits pendant les tests étaient
  // sinon certifiés sans avoir été vus (audit et tests lus sur l'arbre d'avant), et le train sautait ensuite les tests
  // rapides sur cette foi (26/11/2026).
  const verifie = train ? undefined : etatVerifie(cwd);
  note({ etape: 'tests', finPrevue: iso(started + expected + DUREE_FUSION_MS) });
  // Une branche ne passe que les tests qu'elle touche (et les gardes) ; le train et la suite complète, tous.
  const changed = complete || train ? undefined : changedFiles(cwd, BASE);
  let certifie = false;
  try {
    const controles = await runControles({ cwd, say, tests: testsRapides, cibles: changed });
    printControles(controles, say);
    if (!controles.ok) {
      leave();
      // Fichiers en échec nommés (tests rapides), sinon l'étape : le train en cherche la branche en cause.
      const illisible = controles.problems.every((p) => p.illisible);
      return { ok: false, failures: controles.problems.flatMap((p) => (p.fichiers?.length ? p.fichiers : [p.etape])), flaky: [], problems: controles.problems, illisible };
    }
    if (!lents) {
      recordDuration(Date.now() - started, dir, durations, chemin);
      say(`\nPorte du lot : vert (${Math.round((Date.now() - started) / 60_000)} min).`);
      return { ok: true, failures: [], flaky: [], head: verifie?.head, certifie: false };
    }
    const chosen = slowTestsFor(collectTests(cwd), { complete, changed: changed ?? [] });
    let t = {};
    let failing = [];
    let illisible;
    if (!chosen.length) {
      say('Aucun test lent ne touche cette branche : le train passera la suite complète sur proto/ecrans avant la préversion.');
      recordDuration(Date.now() - started, dir, durations, chemin);
    } else {
      ensureElectron(cwd, say);
      say(`Tests lents : ${chosen.length} fichier(s)${complete ? '' : ` touché(s) par la branche ou gardes du dépôt (${chosen.map((c) => c.name.replace(/\.test\.m?js$/, '')).join(', ')})`}…`);
      const log = path.join(tmp, 'avant-fusion.txt');
      // Un test figé échoue à TEST_TIMEOUT_MS ; un lanceur qui ne rend pas la main est arrêté au plafond. Sortie
      // illisible : la série est refaite une fois (controles.mjs, runSerie), jamais un blâme sans fichier.
      const first = await runSerie({ cwd, files: chosen.map((c) => c.file), log, genre: 'lents', timeoutMs: Math.max(3 * expected, 20 * 60_000), say });
      if (first.timedOut) say(`Tests lents arrêtés au plafond${first.hung.length ? ` ; figés : ${first.hung.map((f) => path.basename(f)).join(', ')}` : ''}.`);
      else recordDuration(Date.now() - started, dir, durations, chemin);
      for (const l of avertissementsLents(lireDurees(cwd, 'lents')?.fichiers ?? {}, GENRES.lents.seuilMs, 'lents')) say(l);
      t = totals(first.out);
      failing = first.failing;
      illisible = first.illisible;
    }
    // La place reste tenue pendant la relance : rendue avant, une autre vérification démarrait en même temps et la relance
    // (jusqu'à dix fichiers Electron) tombait sur une machine saturée, au plafond de 20 min (6/12/2026 : assistant-ordre-parcours,
    // 1 200 s à chaque passage, la branche écartée et tout le lot refait, une heure de plus). La relance qui confirme un échec
    // se fait dans les conditions les plus calmes possibles ; la place est rendue juste après (finally).
    const { flaky, failures } = await rerunAlone(failing.filter((f) => f.endsWith('js')), { cwd, say, prefix: 'avant-fusion-relance' });
    if (illisible) failures.push({ file: '(sortie illisible)', details: [{ name: 'diagnostic', error: illisible }] });
    if (failures.length) {
      say(`\nÉchecs confirmés (tombés aussi à part) :`);
      for (const f of failures) say(`  ${f.file}\n${shortReport(f.details, 6)}`);
      say(`\nTests lents : ${t.pass ?? '?'} passés, ${failures.length} fichier(s) en échec. Journal : tmp/avant-fusion.txt.`);
      leave();
      return { ok: false, failures: failures.map((f) => f.file), flaky, details: failures, illisible: Boolean(illisible) && failures.length === 1 };
    }
    if (!train) {
      // Certificat seulement pour un travail entièrement commité, resté le même du début à la fin : l'empreinte ne
      // voit que les commits.
      const fin = etatVerifie(cwd);
      if (!verifie.propre) say('Modifications non commitées : pas de certificat, npm run fusionner refera la vérification après le commit.');
      else if (fin.head !== verifie.head || !fin.propre) say(`Le travail a changé pendant la vérification (${verifie.head.slice(0, 8)} -> ${fin.head.slice(0, 8)}) : pas de certificat, npm run fusionner refera la vérification.`);
      // Vérification ciblée : le commit sous `commit`, pas `head`, que lit certifiedBy (publication-groupee.mjs) : un train
      // lancé avant ce changement, qui ne connaît pas le niveau, ne la prend pas pour toute la suite rapide.
      else {
        if (complete) writeCertificate(branche, { empreinte: verifie.empreinte, head: verifie.head, base: verifie.base, niveau: 'complete' }, dir);
        else writeCertificate(branche, { empreinte: verifie.empreinte, commit: verifie.head, base: verifie.base, niveau: NIVEAU_CIBLE }, dir);
        certifie = true;
      }
      note({ etape: 'testee', finPrevue: iso(Date.now() + APRES_TESTS_MS) });
    }
    say(`\n${complete ? 'Suite complète' : 'Vérification de branche'} : vert (${Math.round((Date.now() - started) / 60_000)} min, ${t.pass ?? 0} tests lents passés${flaky.length ? `, ${flaky.length} instable(s)` : ''}).${train ? '' : ' Suite : npm run fusionner.'}`);
    return { ok: true, failures: [], flaky, head: verifie?.head, certifie: Boolean(verifie?.propre) };
  } finally {
    // Avant de la rendre : la place d'une branche qui part au train est pour lui, aucune branche ne la prend entre les deux.
    if (certifie && passerAuTrain) passerPlaceAuTrain(dir);
    release();
  }
}

/** Le travail d'une branche à un instant : son commit, son empreinte, la base, et s'il est entièrement commité. */
export function etatVerifie(cwd) {
  return { head: git(['rev-parse', 'HEAD'], cwd), empreinte: workFingerprint(cwd), base: git(['rev-parse', BASE], cwd), propre: !git(['status', '--porcelain'], cwd) };
}

/**
 * Parmi `failures` (fichiers de test et étapes rendus par runAvantFusion), ceux qui échouent encore dans `cwd` :
 * c'est la question que pose le train à chaque état intermédiaire de son lot pour trouver la branche en cause. Seuls les
 * échecs nommés sont rejoués (compilation, traductions et audit sans les tests, puis les fichiers de test en échec,
 * chacun deux fois s'il tombe : un fichier qui passe à la seconde fois n'accuse personne), jamais la suite.
 */
export async function recheckFailures({ cwd, failures, say = () => {}, concurrence }) {
  const files = failures.filter((f) => /\.test\.m?js$/.test(f)).map((f) => path.basename(f));
  const steps = failures.filter((f) => !/\.test\.m?js$/.test(f));
  const controles = await runControles({ cwd, say: () => {}, tests: false });
  const still = controles.problems.filter((p) => steps.includes(p.etape)).map((p) => p.etape);
  // Compilation cassée dans cet état : les tests ne peuvent pas tourner, l'état est en échec.
  if (controles.problems.some((p) => ['liens-espaces', 'sorties-orphelines', 'compilation'].includes(p.etape))) return [...new Set([...still, ...controles.problems.map((p) => p.etape)])];
  let wanted = collectTests(cwd).filter((x) => files.includes(x.name));
  if (wanted.some((x) => x.slow)) ensureElectron(cwd, say);
  for (let essai = 1; essai <= 2 && wanted.length; essai++) {
    const r = await runSerie({ cwd, files: wanted.map((x) => x.file), log: path.join(cwd, 'tmp', `recherche-${essai}.txt`), genre: 'lents', timeoutMs: TEST_TIMEOUT_MS + 60_000, say, concurrence });
    if (r.code === 0) return [...new Set(still)];
    const names = r.failing.length ? r.failing.map((x) => path.basename(x)) : wanted.map((x) => x.name);
    wanted = wanted.filter((x) => names.includes(x.name));
    if (essai === 2) still.push(...wanted.map((x) => x.name));
  }
  return [...new Set(still)];
}

/** Les instables les plus fréquents, pour qui voudra les corriger. */
export function flakySummary(dir = coordinationDir(), max = 10) {
  return Object.entries(readFlaky(dir)).sort((a, b) => b[1].fois - a[1].fois).slice(0, max).map(([f, e]) => `${String(e.fois).padStart(3)}  ${f}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--instables')) {
    console.log(flakySummary().join('\n') || 'Aucun test instable noté.');
    process.exit(0);
  }
  const result = await runAvantFusion({ complete: process.argv.includes('--complete') });
  process.exit(result.ok ? 0 : 1);
}
