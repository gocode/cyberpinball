// Jetons de processus de tests, partagés par tous les worktrees du poste.
//
// Pourquoi : node --test lance par défaut autant de fichiers en même temps que de cœurs moins un. Le 18/12/2026 à 9 h,
// deux worktrees faisaient tourner chacun 16 processus de tests (32 pour 16 cœurs), plus deux tsc -b : processeur à
// 100 %, dont 48 % en temps noyau (l'antivirus analyse chaque fichier lu par les tests). Les places de vérification
// (avant-fusion.mjs, prendrePlace) limitent le nombre de suites, pas leurs processus, et `npm run controles` comme
// `npm run verifier` n'en prenaient aucune.
//
// Chaque série de tests prend ici des jetons (un par fichier lancé en même temps) avant de lancer node --test, et lui
// passe --test-concurrency du nombre obtenu. Le total du poste est plafonné (jetonsMax). Une série qui arrive quand les
// jetons manquent tourne avec ceux qui restent (au moins `min`), sinon attend. Les jetons d'un processus mort, ou dont
// l'échéance est passée (PID réutilisé, processus figé), sont repris : jamais d'attente sans fin. L'échéance se compte en
// temps d'éveil du poste (eveil.mjs) : le 24/12/2026, après une nuit de veille, les jetons de suites encore vivantes
// étaient repris au réveil par d'autres, et le poste faisait tourner plus de processus que de jetons.
//
// Le train de fusion passe avant les branches : tant qu'il attend des jetons, il le dit (train-attend.json, coordination.mjs)
// et les séries des branches n'en prennent plus. Avant le 23/12/2026, le premier arrivé prenait les 10 jetons et le train
// attendait la fin de la suite rapide d'une branche (« reprise au plus tard vers 12:47 »).
// Tant qu'une place est attendue, par le train ou par une branche, les branches qui en tiennent une passent avant les
// vérifications sans place (controles, verifier d'une session) : leur fin libère une place (veilleur-places.mjs,
// placesEnAttenteDeJetons, attentesPlusAnciennes).
//
// Fichiers : <dossier git commun>/coordination/jetons/<pid>-<n°>.json, et le verrou jetons.lock le temps d'un relevé.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alive, coordinationDir, currentBranch, estReparation, markTrainWaiting, readJson, trainWaiting, writeJson } from './coordination.mjs';
import { echeancePassee, heureEcheance, tempsEveilMs } from './eveil.mjs';
import {
  ATTENTE_FRAICHE_MS, ATTENTE_RAFRAICHIE_MS, attentesPlaceAvant, attentesPlusAnciennes, avecPlace, marquerPlace, placePerdue, placesEnAttenteDeJetons,
  placeTenue,
} from './veilleur-places.mjs';

/** Variable que pose le train de fusion (scripts/publication-groupee.mjs) : son PID. Ses séries de tests passent avant les autres. */
export const TRAIN_PID = 'CYBERPINBALL_TRAIN';

/** Ce processus est-il le train ? Ses processus fils héritent de la variable, mais pas de son PID. */
export const estTrain = (env = process.env) => env[TRAIN_PID] === String(process.pid);

/** Processus de tests en même temps au plus sur le poste, tous worktrees confondus (10 sur 16 cœurs). */
export function jetonsMax(env = process.env, coeurs = os.availableParallelism()) {
  const fixe = Number(env.CYBERPINBALL_JETONS);
  if (Number.isInteger(fixe) && fixe > 0) return fixe;
  return Math.max(2, Math.round(coeurs * 0.6));
}

/** Échéance par défaut d'un jeton : au-delà, il est repris même si son processus vit encore. */
export const ECHEANCE_DEFAUT_MS = 2 * 60 * 60_000;
/** Un verrou de relevé (ou un jeton illisible) plus vieux que ça est abandonné : son auteur est mort entre deux lignes. */
const VERROU_MAX_MS = 30_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hhmm = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

/**
 * Le dossier des jetons du poste : dans le dossier git commun, le même pour tous les worktrees. Hors d'un dépôt (dossier
 * d'essai temporaire), celui du dépôt de ce script.
 */
export function dossierJetons(cwd) {
  let base;
  try {
    base = coordinationDir(cwd);
  } catch {
    base = coordinationDir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  }
  const dir = path.join(base, 'jetons');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Variable qui dit aux processus lancés qu'une suite parente tient déjà leurs jetons (son PID). */
export const JETONS_PARENT = 'CYBERPINBALL_JETONS_PARENT';

/**
 * Lancé par une suite qui tient déjà des jetons (un test qui lance lui-même node --test) : ses processus sont comptés dans le
 * jeton du fichier de test parent. Il n'en reprend pas : il attendrait la fin de sa propre suite, sans fin.
 */
export function sousSuite(env = process.env) {
  const parent = Number(env[JETONS_PARENT]);
  return Number.isInteger(parent) && parent > 0 && parent !== process.pid && alive(parent);
}

/** Le nom d'une suite pour les autres qui attendent : la branche (ou le dossier) et ce qu'elle lance. */
export function nomSuite(cwd, genre) {
  let qui = path.basename(cwd);
  try {
    qui = currentBranch(cwd) || qui;
  } catch {
    // hors d'un dépôt : le dossier
  }
  return genre ? `${qui} (${genre})` : qui;
}

function ageMs(file) {
  try {
    return Date.now() - fs.statSync(file).mtimeMs;
  } catch {
    return undefined;
  }
}

/** Verrou court du relevé : rend sa libération, ou undefined s'il est tenu par un autre processus vivant. */
function verrouiller(dir) {
  const file = path.join(dir, 'jetons.lock');
  for (let essai = 0; essai < 3; essai++) {
    try {
      fs.writeFileSync(file, JSON.stringify({ pid: process.pid, depuis: Date.now() }), { flag: 'wx' });
      return () => {
        if (readJson(file)?.pid === process.pid) fs.rmSync(file, { force: true });
      };
    } catch (error) {
      if (error.code !== 'EEXIST' && error.code !== 'EPERM') throw error;
      const age = ageMs(file);
      if (age === undefined) continue; // libéré entre-temps
      const tenu = readJson(file);
      // Tenu par un vivant, ou illisible car en cours d'écriture : on attend. Mort ou trop vieux : repris.
      if (age < VERROU_MAX_MS && (!tenu || alive(tenu.pid))) return undefined;
      fs.rmSync(file, { force: true });
    }
  }
  return undefined;
}

/**
 * Les jetons en cours : [{ file, pid, n, quoi, depuis, echeance, eveil, echeanceEveil }]. Ceux d'un processus mort ou à
 * l'échéance passée (en temps d'éveil du poste quand le jeton l'a : la veille ne compte pas) sont effacés au passage et
 * ajoutés à `repris`.
 */
export function jetonsTenus(dir, { maintenant = Date.now(), eveil = tempsEveilMs(), repris = [] } = {}) {
  const tenus = [];
  let noms = [];
  try {
    noms = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  } catch {
    return tenus;
  }
  for (const nom of noms) {
    const file = path.join(dir, nom);
    const j = readJson(file);
    if (!j) {
      if ((ageMs(file) ?? 0) > VERROU_MAX_MS) fs.rmSync(file, { force: true });
      continue;
    }
    if (!alive(j.pid) || echeancePassee(j, { maintenant, eveil })) {
      fs.rmSync(file, { force: true });
      repris.push({ ...j, file });
      continue;
    }
    tenus.push({ ...j, file });
  }
  return tenus;
}

/** Total des jetons tenus sur le poste. */
export const totalTenu = (tenus) => tenus.reduce((s, j) => s + (Number(j.n) || 0), 0);

let compteur = 0;

/**
 * Le registre des demandes sans place qui attendent des jetons (`npm run controles`, `npm run verifier` d'une session) :
 * <jetons>/attentes/<pid>-<n°>.json, { pid, quoi, demandeDepuis, vu }. Une branche qui tient une place note déjà sa demande
 * dans sa place (veilleur-places.mjs, attentesPlusAnciennes) ; une demande sans place n'était notée nulle part. Le
 * 27/12/2026, les contrôles de config-par-mode-vr attendaient 4 jetons depuis 18 h 35 sans avoir passé un test, pendant
 * que des séries arrivées après eux (verifier de tests-instables-lents, puis de vigorous-sinoussi) passaient devant.
 */
export const DOSSIER_ATTENTES = 'attentes';

/** Note (ou rafraîchit) la demande sans place de cet appel ; rend le fichier. */
function noterAttente(dossier, cle, { debut, quoi, maintenant = Date.now() }) {
  const rep = path.join(dossier, DOSSIER_ATTENTES);
  fs.mkdirSync(rep, { recursive: true });
  const file = path.join(rep, `${process.pid}-${cle}.json`);
  writeJson(file, { pid: process.pid, quoi, demandeDepuis: new Date(debut).toISOString(), vu: new Date(maintenant).toISOString() });
  return file;
}

/**
 * Les demandes sans place plus anciennes que `depuis` (ms), dans leur ordre : ce que les autres verront (`quoi`). Une
 * demande dont le processus est mort est effacée ; une qui n'est plus rafraîchie (processus figé) ne fait attendre personne.
 */
export function demandesSansPlace(dossier, depuis, { saufPid = process.pid, now = Date.now(), fraicheMs = ATTENTE_FRAICHE_MS } = {}) {
  const rep = path.join(dossier, DOSSIER_ATTENTES);
  let noms = [];
  try {
    noms = fs.readdirSync(rep).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  const avant = [];
  for (const nom of noms) {
    const file = path.join(rep, nom);
    const j = readJson(file);
    if (!j?.pid) {
      if ((ageMs(file) ?? 0) > VERROU_MAX_MS) fs.rmSync(file, { force: true });
      continue;
    }
    if (j.pid === saufPid) continue;
    if (!alive(j.pid)) {
      fs.rmSync(file, { force: true });
      continue;
    }
    const demande = Date.parse(j.demandeDepuis ?? '');
    const vu = Date.parse(j.vu ?? '');
    if (Number.isFinite(demande) && demande < depuis && Number.isFinite(vu) && now - vu <= fraicheMs) avant.push({ quoi: j.quoi || `processus ${j.pid}`, demande });
  }
  return avant.sort((a, b) => a.demande - b.demande).map((a) => a.quoi);
}

/**
 * Prend des jetons pour une série de tests. `voulu` : fichiers à lancer en même temps au mieux ; `min` : en dessous, la série
 * attend plutôt que de se traîner. Rend { n, rendre, attenteMs, reduit } : passer `--test-concurrency=${n}` à node --test et
 * appeler `rendre()` à la fin (fait aussi à la sortie du processus). `quoi` : ce que verront les suites qui attendent.
 * `max`, `pause`, `echeanceMs` : réglables pour les tests. `train` : la série passe avant les autres ; par défaut, celle du
 * train ou d'une branche de réparation pendant l'arrêt (coordination.mjs, estReparation).
 */
export async function prendreJetons({ cwd, dir, voulu, min = 1, quoi = '', say = () => {}, max = jetonsMax(), pause = 5_000, echeanceMs = ECHEANCE_DEFAUT_MS, parent = sousSuite(), train: prioritaire }) {
  const plafond = Math.max(1, max);
  const souhait = Math.max(1, Math.min(Math.floor(voulu) || 1, plafond));
  const minimum = Math.max(1, Math.min(Math.floor(min) || 1, souhait));
  if (parent) return { n: souhait, rendre: () => {}, attenteMs: 0, reduit: false, imbrique: true };
  // Jetons gardés par ce processus pour toute une suite d'étapes (reserverJetons) : la série les reprend sans attendre.
  if (reserve) return { n: Math.min(souhait, reserve.n), rendre: () => {}, attenteMs: 0, reduit: false, reserve: true };
  const dossier = dir ?? dossierJetons(cwd);
  // Le marqueur du train vit à côté des jetons (dossier de coordination).
  const coordination = path.dirname(dossier);
  const train = prioritaire ?? (estTrain() || estReparation(cwd, coordination));
  const debut = Date.now();
  let dit;
  // Demande sans place : notée au registre tant qu'elle attend (demandesSansPlace), retirée dès qu'elle a ses jetons.
  const cleAttente = ++compteur;
  let attente;
  let attenteVue = 0;
  const retirerAttente = () => {
    process.off('exit', retirerAttente);
    if (attente) fs.rmSync(attente, { force: true });
    attente = undefined;
  };
  for (;;) {
    // Le train a repris la place de vérification de cette branche (veilleur-places.mjs : elle attendait le train, ou ne
    // progressait plus) : elle en attend une autre avant de lancer quoi que ce soit, derrière lui.
    const perdue = !train && placePerdue();
    if (perdue) {
      const pourquoi = { cycle: " : j'attendais le train, qui attendait ma place", figee: " : je n'avançais plus" }[perdue.reprise?.raison] ?? '';
      say(`Le train a repris ma place de vérification${pourquoi}. J'en attends une autre, derrière lui, puis je reprends où j'en étais.`);
      await placeTenue().reprendre();
      dit = undefined;
      continue;
    }
    const deverrouiller = verrouiller(dossier);
    let cede = false;
    // Qui attend une place : 'train', ou le nombre de branches qui en attendent une ; undefined, personne.
    let attendue;
    let devant = [];
    let avant = [];
    let part = 0;
    let pourLeTrain = false;
    if (deverrouiller) {
      let pris;
      let tenus = [];
      const repris = [];
      try {
        tenus = jetonsTenus(dossier, { repris });
        part = train ? 0 : partDuTrain(coordination, tenus, plafond);
        const libres = plafond - totalTenu(tenus) - part;
        cede = !train && trainWaiting(coordination);
        // Une place est attendue, par le train ou par une branche (places-attente, avant-fusion.mjs) : une vérification sans
        // place laisse passer les branches qui en tiennent une et attendent des jetons, puisque leur fin libère une place
        // (veilleur-places.mjs, placesEnAttenteDeJetons). Avant le 28/12/2026, seule l'attente du train comptait : ce
        // soir-là, die-hard-dmd et harry-potter-dof ont tenu deux des trois places de 22 h 18 et 22 h 31 à plus de 23 h 10,
        // en attente de jetons pris par des controles de sessions sans place, demandés avant elles. Dix branches attendaient
        // une place, trusting-swanson depuis 21 h 05.
        if (!train && !cede) attendue = trainWaiting(coordination, Date.now(), 'place') ? 'train' : attentesPlaceAvant(coordination, Infinity).length || undefined;
        devant = !train && !cede && !avecPlace() && attendue ? (attendue === 'train' ? placesEnAttenteDeJetons(coordination) : attentesPlusAnciennes(coordination, Infinity)) : [];
        // Entre branches, chacune son tour : les demandes plus anciennes passent d'abord, qu'elles tiennent une place
        // (notée dans la place : veilleur-places.mjs, attentesPlusAnciennes) ou non (registre : demandesSansPlace). Le train
        // n'attend personne, ni le sous-processus d'une branche qui tient une place (tests relancés à part) : il finit un
        // travail en cours, qui libère cette place. Une branche qui tient une place pendant qu'une autre (ou le train) en
        // attend une ne cède pas aux demandes sans place : ce sont elles qui lui cèdent (`devant`), chacune attendrait l'autre.
        const sousVerification = avecPlace() && !placeTenue();
        if (!train && !cede && !devant.length && !sousVerification) {
          const sansPlace = placeTenue() && attendue ? [] : demandesSansPlace(dossier, debut);
          avant = [...attentesPlusAnciennes(coordination, debut), ...sansPlace];
        }
        // Une branche qui en voudrait plus que ce que la part du train lui laisse partirait avec moins, jamais attendre sans fin.
        // Le train part dès qu'il a sa part, même s'il en voulait plus (26/12/2026, 01 h 06 : il en demandait 4, les branches
        // lui en laissaient 3, il attendait la fin de leur série lente).
        const seuil = train ? Math.min(minimum, partReservee(plafond)) : Math.min(minimum, plafond - part);
        if (libres >= seuil && libres > 0 && !cede && !devant.length && !avant.length) {
          const n = Math.min(souhait, libres);
          const file = path.join(dossier, `${process.pid}-${++compteur}.json`);
          const maintenant = Date.now();
          const eveil = tempsEveilMs();
          const echeanceEveil = Number.isFinite(eveil) ? { eveil, echeanceEveil: eveil + echeanceMs } : {};
          // `train` : les jetons d'une série du train (lancée par un sous-processus) comptent dans sa part (partDuTrain).
          fs.writeFileSync(file, JSON.stringify({ pid: process.pid, n, quoi, depuis: maintenant, echeance: maintenant + echeanceMs, ...(train ? { train: true } : {}), ...echeanceEveil }));
          pris = { n, file };
        } else {
          // Elle n'attend que la part gardée au train : sans elle, la série partirait. Si le train attend la place de cette
          // branche, chacun attend l'autre ; la place le dit (`reserveTrain`), le train la reprend (veilleur-places.mjs,
          // placeFigee). Le 28/12/2026 à 20 h 38, deux branches tenaient ainsi deux places pendant que le train en attendait
          // une, sans que rien ne le voie : elles se disaient en attente de jetons, pas du train.
          pourLeTrain = !train && !cede && !devant.length && !avant.length && part > 0 && plafond - totalTenu(tenus) >= minimum;
        }
      } finally {
        deverrouiller();
      }
      if (repris.length) say(`Jetons de tests repris à ${repris.length} suite(s) arrêtée(s) ou échue(s) : ${repris.map((j) => `${j.quoi || '?'} (PID ${j.pid}, ${j.n})`).join(', ')}.`);
      if (pris) {
        retirerAttente();
        if (train) markTrainWaiting(coordination, false);
        // La place dit au train que cette branche avance (veilleur-places.mjs) : plus d'attente, dernier progrès maintenant.
        marquerPlace({ attend: undefined, attendDepuis: undefined, demandeDepuis: undefined, vu: undefined, reserveTrain: undefined, progres: new Date().toISOString() });
        let rendu = false;
        const rendre = () => {
          if (rendu) return;
          rendu = true;
          process.off('exit', rendre);
          fs.rmSync(pris.file, { force: true });
          marquerPlace({ progres: new Date().toISOString() });
        };
        process.on('exit', rendre);
        // Les processus lancés ensuite savent que leurs jetons sont tenus ici (sousSuite).
        process.env[JETONS_PARENT] = String(process.pid);
        const reduit = pris.n < souhait;
        const attenteMs = Date.now() - debut;
        if (reduit) say(`Tests : ${pris.n} fichier(s) à la fois au lieu de ${souhait} : ${totalTenu(tenus)} des ${plafond} jetons de processus du poste sont pris par d'autres suites (${resume(tenus)}).`);
        else if (attenteMs >= pause) say(`Jetons de tests obtenus après ${Math.round(attenteMs / 1000)} s d'attente : ${pris.n} fichier(s) à la fois.`);
        return { n: pris.n, rendre, attenteMs, reduit };
      }
      // La place dit ce que la branche attend, et depuis quand : le train qui attend cette place défait un cycle.
      const attend = cede ? 'train' : 'jetons';
      // `demandeDepuis` : le début de cette demande, son rang parmi les branches ; `vu` : rafraîchi tant qu'elle attend, une
      // place figée ne fait attendre personne.
      const tenue = !train && placeTenue() && readJson(placeTenue().file);
      if (tenue?.pid === process.pid) {
        const maintenant = Date.now();
        const change = tenue.attend !== attend;
        const vu = Date.parse(tenue.vu ?? '');
        const jetons = attend === 'jetons';
        const reserve = jetons && pourLeTrain;
        const reserveChange = Boolean(tenue.reserveTrain) !== reserve;
        // Seule une attente de jetons se rafraîchit : une branche qui attend le train garde sa place telle quelle, le train
        // qui la reprend (cycle) n'a pas à craindre une écriture concurrente.
        if (change || reserveChange || (jetons && (!Number.isFinite(vu) || maintenant - vu >= ATTENTE_RAFRAICHIE_MS))) {
          const iso = new Date(maintenant).toISOString();
          // `reserveTrain` : depuis quand elle n'attend que la part du train, gardé tant que c'est vrai.
          const reserveTrain = reserve ? (reserveChange ? iso : tenue.reserveTrain) : undefined;
          marquerPlace({ attend, ...(change ? { attendDepuis: iso } : {}), demandeDepuis: jetons ? new Date(debut).toISOString() : undefined, vu: jetons ? iso : undefined, reserveTrain });
        }
      } else if (!train && !avecPlace() && Date.now() - attenteVue >= ATTENTE_RAFRAICHIE_MS) {
        // Sans place (ni celle d'une branche dont ce processus fait les tests) : au registre, rafraîchie toutes les 30 s.
        if (!attente) process.once('exit', retirerAttente);
        attenteVue = Date.now();
        attente = noterAttente(dossier, cleAttente, { debut, quoi });
      }
      const cle = `${cede}:${devant.join(',')}:${avant.join(',')}:${tenus.map((j) => `${j.pid}:${j.n}`).join(',')}`;
      if (dit !== cle) {
        const eveil = tempsEveilMs();
        const fin = tenus.length ? Math.min(...tenus.map((j) => heureEcheance(j, { eveil }))) : Date.now();
        if (cede) say(`Tests en attente : le train de fusion ou la réparation de son arrêt attend des jetons de processus, il passe d'abord (${totalTenu(tenus)} des ${plafond} pris : ${resume(tenus)}).`);
        else if (devant.length) say(`Tests en attente : ${attendue === 'train' ? 'le train attend' : attendue > 1 ? `${attendue} branches attendent` : 'une branche attend'} une place de vérification ; ${devant.join(', ')} en ${devant.length > 1 ? 'tiennent' : 'tient'} une et ${devant.length > 1 ? 'attendent' : 'attend'} des jetons pour la libérer, ${devant.length > 1 ? 'elles passent' : 'elle passe'} d'abord.`);
        else if (avant.length) say(`Tests en attente : ${avant.join(', ')} ${avant.length > 1 ? 'demandent' : 'demande'} des jetons depuis plus longtemps, chacun son tour (${totalTenu(tenus)} des ${plafond} pris${tenus.length ? ` : ${resume(tenus)}` : ''}).`);
        else if (part && plafond - totalTenu(tenus) >= minimum) say(`Tests en attente : ${part} des ${plafond} jetons de processus du poste restent au train de fusion, toujours prêts pour lui ; ${totalTenu(tenus)} sont pris (${resume(tenus) || 'aucun'}), il en faut ${minimum}.`);
        else say(`Tests en attente : ${totalTenu(tenus)} des ${plafond} jetons de processus du poste sont pris (${resume(tenus)}), il en faut ${minimum} ; reprise au plus tard vers ${hhmm(fin)}.`);
        dit = cle;
      }
    }
    // Rafraîchi à chaque tour : un marqueur qui n'est plus rafraîchi (train figé ou arrêté) cesse vite de bloquer les branches.
    if (train) markTrainWaiting(coordination, true);
    await sleep(pause);
  }
}

/** Le verrou du train de fusion, dans le dossier de coordination (publication-groupee.mjs, LEADER). */
export const VERROU_TRAIN = 'chef-publication.lock';
/**
 * Les jetons que les branches laissent toujours au train qui tourne : le minimum de ses séries (controles.mjs : le tiers
 * de 10, arrondi au-dessus), pour qu'il n'attende jamais une branche.
 */
export const PART_TRAIN = 4;

/** La part du train sur ce poste : un poste à très peu de cœurs laisse toujours un jeton aux branches. */
export function partReservee(plafond = jetonsMax()) {
  return Math.max(1, Math.min(PART_TRAIN, plafond - 1));
}

/**
 * Ce qu'une branche doit laisser libre pour le train : tant qu'il tourne, les branches ne prennent jamais ses PART_TRAIN
 * derniers jetons (moins ceux qu'il tient déjà). Le 26/12/2026 à 00 h 04 puis 00 h 10, la série lente d'une branche a pris
 * les 10 jetons pendant que la recherche du train préparait son état suivant : le train a attendu la fin de cette série
 * (« reprise au plus tard vers 06:18 »). L'attente prioritaire ne suffit pas, elle n'arrête que les prises qui suivent.
 */
export function partDuTrain(coordination, tenus, plafond = jetonsMax()) {
  const chef = readJson(path.join(coordination, VERROU_TRAIN));
  if (!chef?.pid || !alive(chef.pid)) return 0;
  const siens = tenus.filter((j) => j.train || j.pid === chef.pid).reduce((s, j) => s + (j.n || 0), 0);
  if (plafond <= 1) return 0;
  return Math.max(0, partReservee(plafond) - siens);
}

/** Les jetons que garde ce processus d'une étape à l'autre (reserverJetons), ou undefined. */
let reserve;

/**
 * Garde des jetons d'un bout à l'autre d'une suite d'étapes : la recherche du train, où chaque état se prépare quelques
 * minutes sans test avant de rejouer ses fichiers en échec. Les séries de ce processus les reprennent sans attendre
 * (prendreJetons), et les branches ne les prennent pas entre deux étapes. Le 25/12/2026, de 23 h 27 à 23 h 33, chaque étape
 * de la recherche a attendu la fin de la série d'une branche, qui avait pris pendant la préparation les jetons rendus.
 * Mêmes options que prendreJetons ; rend { n, rendre }, `rendre()` étant sans effet la seconde fois (fait aussi à la sortie
 * du processus). Une réserve déjà tenue est reprise telle quelle, sans rien prendre de plus.
 */
export async function reserverJetons(options) {
  if (reserve) return { n: reserve.n, rendre: () => {} };
  const pris = await prendreJetons({ echeanceMs: 4 * 60 * 60_000, ...options });
  const tenue = {
    n: pris.n,
    rendre: () => {
      if (reserve === tenue) reserve = undefined;
      pris.rendre();
    },
  };
  reserve = tenue;
  return tenue;
}

function resume(tenus) {
  return tenus.length ? tenus.map((j) => `${j.quoi || `PID ${j.pid}`} : ${j.n}`).join(', ') : 'aucune';
}

/**
 * Priorité basse (BelowNormal) pour un processus de tests ou de compilation : l'interface et les autres sessions restent
 * fluides. Sous Windows, les processus qu'il lance (fichiers de test, Electron) héritent de cette priorité. Sans effet si
 * le processus est déjà parti.
 */
export function prioriteBasse(pid = 0) {
  try {
    os.setPriority(pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    return true;
  } catch {
    return false;
  }
}
