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
//
// Fichiers : <dossier git commun>/coordination/jetons/<pid>-<n°>.json, et le verrou jetons.lock le temps d'un relevé.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { alive, coordinationDir, currentBranch, estReparation, markTrainWaiting, readJson, trainWaiting } from './coordination.mjs';
import { echeancePassee, heureEcheance, tempsEveilMs } from './eveil.mjs';
import { marquerPlace, placePerdue, placeTenue } from './veilleur-places.mjs';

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
  const dossier = dir ?? dossierJetons(cwd);
  // Le marqueur du train vit à côté des jetons (dossier de coordination).
  const coordination = path.dirname(dossier);
  const train = prioritaire ?? (estTrain() || estReparation(cwd, coordination));
  const debut = Date.now();
  let dit;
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
    if (deverrouiller) {
      let pris;
      let tenus = [];
      const repris = [];
      try {
        tenus = jetonsTenus(dossier, { repris });
        const libres = plafond - totalTenu(tenus);
        cede = !train && trainWaiting(coordination);
        if (libres >= minimum && !cede) {
          const n = Math.min(souhait, libres);
          const file = path.join(dossier, `${process.pid}-${++compteur}.json`);
          const maintenant = Date.now();
          const eveil = tempsEveilMs();
          const echeanceEveil = Number.isFinite(eveil) ? { eveil, echeanceEveil: eveil + echeanceMs } : {};
          fs.writeFileSync(file, JSON.stringify({ pid: process.pid, n, quoi, depuis: maintenant, echeance: maintenant + echeanceMs, ...echeanceEveil }));
          pris = { n, file };
        }
      } finally {
        deverrouiller();
      }
      if (repris.length) say(`Jetons de tests repris à ${repris.length} suite(s) arrêtée(s) ou échue(s) : ${repris.map((j) => `${j.quoi || '?'} (PID ${j.pid}, ${j.n})`).join(', ')}.`);
      if (pris) {
        if (train) markTrainWaiting(coordination, false);
        // La place dit au train que cette branche avance (veilleur-places.mjs) : plus d'attente, dernier progrès maintenant.
        marquerPlace({ attend: undefined, attendDepuis: undefined, progres: new Date().toISOString() });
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
      const tenue = !train && placeTenue() && readJson(placeTenue().file);
      if (tenue?.pid === process.pid && tenue.attend !== attend) marquerPlace({ attend, attendDepuis: new Date().toISOString() });
      const cle = `${cede}:${tenus.map((j) => `${j.pid}:${j.n}`).join(',')}`;
      if (dit !== cle) {
        const eveil = tempsEveilMs();
        const fin = tenus.length ? Math.min(...tenus.map((j) => heureEcheance(j, { eveil }))) : Date.now();
        say(cede ? `Tests en attente : le train de fusion ou la réparation de son arrêt attend des jetons de processus, il passe d'abord (${totalTenu(tenus)} des ${plafond} pris : ${resume(tenus)}).` : `Tests en attente : ${totalTenu(tenus)} des ${plafond} jetons de processus du poste sont pris (${resume(tenus)}), il en faut ${minimum} ; reprise au plus tard vers ${hhmm(fin)}.`);
        dit = cle;
      }
    }
    // Rafraîchi à chaque tour : un marqueur qui n'est plus rafraîchi (train figé ou arrêté) cesse vite de bloquer les branches.
    if (train) markTrainWaiting(coordination, true);
    await sleep(pause);
  }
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
