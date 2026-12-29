// Le train de fusion : il fusionne les branches vérifiées dans un candidat, passe la porte rapide une
// fois sur lui, avance proto/ecrans s'il est vert, publie la préversion d'essai, puis passe la suite
// lente complète (une fois pour plusieurs lots). Il tourne détaché
// des sessions.
//   npm run publication-groupee          (lancé d'office, détaché, par npm run fusionner)
//   npm run publication-groupee -- --sans-publier   (fusions et suite, sans publication)
//
// Un tour du train :
// 1. Le lot : chaque branche de a-fusionner.json (le commit exact que sa session a vérifié) est
//    fusionnée dans le CANDIDAT (worktree .claude/worktrees/train-candidat, ses propres node_modules),
//    en avance rapide si possible, sinon par un commit de fusion. Conflit : la branche est marquée
//    « conflit » et sa session le lit. Pendant 2 minutes au plus, il attend d'abord les branches
//    annoncées dans la file (scripts/coordination.mjs) dont la fusion est imminente, pour les emporter
//    dans le même lot.
// 2. Porte rapide sur le candidat (scripts/avant-fusion.mjs --complete, `lents: false`) : contrôles express
//    et tests rapides, sans les tests lents. proto/ecrans n'avance (avance rapide) QUE si elle est verte, et
//    la préversion part aussitôt. Les lots avancés sans suite lente creusent une dette (train-lente.json :
//    commit, date, nombre de lots). La suite lente complète passe ensuite sur proto/ecrans, pendant l'envoi de
//    la dernière préversion, une fois pour tous les lots (ou avant un lot de plus au plafond
//    LOTS_SANS_LENTE_MAX) : verte, la dette est soldée et l'état est « vert » ; rouge (confirmée à part),
//    l'état est « rouge ». Tout rouge confirmé sur proto/ecrans (porte ou suite lente) ARRÊTE le train :
//    plus aucune fusion ni préversion, sauf la branche de réparation, que le train lance lui-même
//    (scripts/reparation.mjs : session Claude en arrière-plan, une seule à la fois). Elle fusionnée, la
//    suite lente repasse aussitôt ; verte, l'arrêt est levé et la file reprend dans l'ordre. Avant le
//    11/12/2026, une suite lente rouge laissait partir les préversions (`bloque: false`) et le rouge restait.
//    Arbre déjà certifié : si le candidat a exactement l'arbre d'une vérification verte qui a passé
//    tous les tests rapides (certificats/ de niveau « complete », avant-fusion.mjs --complete), les tests
//    rapides ne sont pas repassés : compilation, traductions et audit seulement. Une vérification de
//    branche ne passe plus que les tests qu'elle touche (niveau « ciblee », 23/12/2026) : la porte passe
//    alors tous les tests rapides, une fois pour tout le lot.
//    Rouge confirmé (fichier tombé aussi à part) : la branche fautive est cherchée sur les états
//    successifs du lot, en ne rejouant que les fichiers en échec (dichotomie, scripts/avant-fusion.mjs
//    recheckFailures). Elle est écartée : refus.json (branche, commit, fichiers, message), lu en tête de
//    chaque npm run fusionner et par npm run refus ; le reste du lot est refait et revérifié en entier.
//    Un échec déjà présent sur proto/ecrans sans le lot ne fait écarter personne (état « rouge »).
//    Une sortie de test illisible est refaite (ILLISIBLE_MAX fois), jamais reprochée à une branche.
// 3. Publication : `node scripts/publier.mjs --rapide --essai --liberer` ; si le socle a changé
//    (Electron, exécutable), reprise d'office avec `--leger --essai`. Elle porte toujours le commit
//    vérifié : HEAD vérifié avant le lancement, et le commit à envoyer (« Version … ») contrôlé par le
//    train avant l'envoi (le commit vérifié plus son seul numéro), sinon l'envoi est refusé.
// 4. Envoi en parallèle : une fois la préversion fabriquée et son flux signé, publier.mjs rend le
//    dossier principal (--liberer) et envoie sur GitHub depuis une copie des fichiers. Le train
//    reprend aussitôt : il fusionne les branches arrivées et lance la vérification du lot suivant
//    pendant l'envoi. Les publications restent en série : la suivante attend la fin de l'envoi.
// Puis un nouveau tour pour les fusions arrivées entre-temps ; rien de neuf : le train s'arrête.
// Reprise d'une préversion interrompue (publication-a-reprendre.json) : jamais pendant un envoi (le plan
// est recalculé après lui), et jamais d'une version déjà en ligne (GitHub interrogé d'abord, sinon la
// réponse de publier.mjs) : l'état resté faux est alors effacé (04/12/2026 : la préversion juste
// publiée était relancée, « existe déjà », faux échec).
//
// Pendant la suite et la fabrication, le dossier principal ne bouge pas : les branches qui arrivent
// attendent dans a-fusionner.json, leur session n'attend pas (elle s'arrête à « en file »).
//
// Journal (train.txt) : chaque étape de publication est horodatée ([hh:mm:ss] > …) ; sa durée est
// notée dans durees.json (type « publication »), d'où l'heure de fin prévue des tours suivants.
//
// Veille du PC (scripts/veille-train.mjs) : le train tient une demande d'état d'exécution Windows (le système reste éveillé,
// l'écran libre de s'éteindre) de l'instant où il prend la main (le verrou du chef) jusqu'à son repos : lot, porte rapide,
// publication, envoi, suite lente. Prise et rendu sont au journal ; si le train meurt, Windows la retire seul.
//
// Pourquoi (23/11/2026, 3 à 5 sessions en même temps) : chaque branche refaisait toute la suite lente
// (11 à 22 min sous la charge), puis attendait la fabrication (5 à 15 min) pour fusionner, puis la
// publication. Une petite modification prenait 25 à 40 min et la session attendait tout ce temps.
// Avant (21/11/2026) : une préversion par fusion faisait 63 publications en trois jours.

import { spawn, spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BASE, IMMINENT_MS, coordinationDir, detacher, expectedPublicationMs, expectedSuiteMs, git, imminent, lockHolder, mainBusy, mainDir, readDurations, readJson, readQueue,
  readFlaky, recordFlaky, recordPublication, sleep, tryLock, writeJson,
} from './coordination.mjs';
import { outilsWindowsEnTete } from './chemin-windows.mjs';
import { TRAIN_PID, nomSuite, reserverJetons } from './jetons-tests.mjs';
import { versionOnlyDiff } from './compilation-faite.mjs';
import { NIVEAU_CIBLE, PORTE, PORTE_CERTIFIEE, SANS_TESTS_RAPIDES, placeGardee } from './avant-fusion.mjs';
import { shortReport } from './sortie-tests.mjs';
import { githubToken } from './jeton-github.mjs';
import { resoudreConflitsSimples } from './conflit-notes.mjs';
import { arretStatus, arretTrain, marquerFusionnees, reagirAuRouge, surVert } from './reparation.mjs';
import { creerVeille } from './veille-train.mjs';
import { LISTE_EN_RETARD } from './sortie-publier.mjs';

export const ATTENTE_MAX_MS = 2 * 60_000;
export const RETARD_MAX_MS = 60_000;
/** Le dossier principal occupé (modifications, autre branche) plus longtemps : le train s'arrête. */
const OCCUPE_MAX_MS = 30 * 60_000;
/** Recherches de branche fautive par lot, et essais de lecture d'une sortie illisible : au-delà, le train s'arrête (la file reste). */
export const RECHERCHES_MAX = 5;
export const ILLISIBLE_MAX = 3;
/** Reprises automatiques d'une branche refusée (contrôle ou retour dans un lot) ; au-delà, une session doit la corriger. */
export const REPRISES_MAX = 4;
const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export const LEADER = 'chef-publication.lock';
const MERGE_QUEUE = 'a-fusionner.json';
const MERGES = 'fusions.json';
const STATE = 'train-etat.json';
/** La suite lente due sur proto/ecrans : { sha, depuis, lots } (lots avancés depuis la dernière suite lente verte). */
const LENTE = 'train-lente.json';
/** Lots publiés d'affilée sans suite lente : au-delà, elle passe avant le lot suivant (la dette ne grossit pas sans fin). */
export const LOTS_SANS_LENTE_MAX = 3;
const REFUS = 'refus.json';
export const JOURNAL = 'train.txt';
export const CANDIDAT_BRANCHE = 'train/candidat';

/** Commits de proto/ecrans pas encore publiés (depuis le dernier « Version … »). */
export function pendingCommits(cwd, ref = BASE) {
  const last = git(['log', '-1', '--format=%H', '--extended-regexp', '--grep=^Version [0-9]', ref], cwd);
  if (!last) return 0;
  return Number(git(['rev-list', '--count', `${last}..${ref}`], cwd));
}

/** Les branches à attendre : fusion prévue dans ATTENTE_MAX_MS, pas en retard de plus de RETARD_MAX_MS. */
export function worthWaiting(entries, { now = Date.now(), except } = {}) {
  return imminent(entries, { now, horizon: Math.min(IMMINENT_MS, ATTENTE_MAX_MS), except }).filter((e) => Date.parse(e.finPrevue) >= now - RETARD_MAX_MS);
}

function legerFile(dir) {
  return path.join(dir, 'leger-demande.json');
}

/** Une branche fusionnée qui demande une publication complète légère (Electron ou exécutable changés). */
export function requestLeger(branche, dir = coordinationDir()) {
  const list = readJson(legerFile(dir), []);
  if (!list.includes(branche)) writeJson(legerFile(dir), [...list, branche]);
}

/** Une publication interrompue reprend le même numéro ; de nouveaux commits demandent une préversion. */
export function publicationPlan({ pending, retry = false, leger = false }) {
  if (!pending && !retry) return undefined;
  const reprendre = !pending && retry;
  return { reprendre, args: [leger ? '--leger' : '--rapide', ...(reprendre ? [] : ['--essai'])] };
}

/**
 * Un échec avant le commit de préversion ne doit pas republier la version précédente. Un échec
 * après la mise en ligne de la release (ligne « Publiée : » de publier.mjs, puis contrôle des bornes
 * en échec, 28/11/2026) non plus : le numéro est pris, la relance échouerait sur « existe déjà ».
 */
export function publicationRetry({ before, head, subject, reprendre, leger, out = '' }) {
  if (!/^Version [0-9]+[.][0-9]+[.][0-9]+-essai[.][0-9]+$/.test(subject) || (!reprendre && before === head)) return undefined;
  if (/^Publiée : https?:\/\//m.test(out)) return undefined;
  return { head, leger };
}

/**
 * La release v`version` du dépôt de `main` est-elle en ligne ? true, false, ou undefined si on ne peut pas le savoir
 * (dépôt sans adresse GitHub, réseau coupé, réponse inattendue) : publier.mjs le vérifie alors lui-même. Un brouillon
 * laissé par un envoi interrompu n'est pas « en ligne » : GitHub ne le donne pas par son étiquette.
 */
export async function releaseEnLigne(version, main, { fetch = globalThis.fetch, token = githubToken()?.token } = {}) {
  const repository = /github[.]com[/]([^/]+[/][^/.]+)/.exec(readJson(path.join(main, 'package.json'), {})?.repository?.url ?? '')?.[1];
  if (!repository) return undefined;
  try {
    const { status } = await fetch(`https://api.github.com/repos/${repository}/releases/tags/v${version}`, {
      headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(token && { authorization: `Bearer ${token}` }) },
      signal: AbortSignal.timeout(20_000),
    });
    return status === 200 ? true : status === 404 ? false : undefined;
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- file des fusions

/** Petit verrou synchrone autour d'une lecture-écriture de la file (sessions et train y écrivent). */
function withQueueLock(dir, fn) {
  const lock = path.join(dir, `${MERGE_QUEUE}.lock`);
  for (let i = 0; ; i++) {
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let age = 0;
      try {
        age = Date.now() - fs.statSync(lock).mtimeMs;
      } catch {
        continue;
      }
      if (age > 30_000 || i > 200) fs.rmSync(lock, { force: true });
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  try {
    const queue = readJson(path.join(dir, MERGE_QUEUE), []);
    const result = fn(Array.isArray(queue) ? queue : []);
    if (result?.queue) writeJson(path.join(dir, MERGE_QUEUE), result.queue);
    return result?.value;
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

export function readMergeQueue(dir = coordinationDir()) {
  const queue = readJson(path.join(dir, MERGE_QUEUE), []);
  return Array.isArray(queue) ? queue : [];
}

/** La branche, au commit vérifié `head`, confiée au train (remplace une entrée précédente). */
export function enqueueMerge({ branche, head }, dir = coordinationDir(), { garderRefus = false } = {}) {
  withQueueLock(dir, (queue) => ({ queue: [...queue.filter((e) => e.branche !== branche), { branche, head, date: new Date().toISOString(), etat: 'en-file' }] }));
  // Une branche reconfiée par sa session repart à zéro : son refus d'avant ne la désigne plus. La reprise du train, elle,
  // garde le refus (et son compte de reprises) jusqu'à ce que la branche soit fusionnée.
  if (!garderRefus) clearRefus(branche, dir);
}

// ---------------------------------------------------------------- refus (branches écartées du train)

/**
 * Les branches que le train a écartées d'un lot parce que leur travail fait tomber la suite : [{ branche, head, date,
 * lot, fichiers, etape, message, tentatives }]. Le fichier vit jusqu'à ce que la branche soit reconfiée ou fusionnée :
 * la refuser ne doit jamais l'effacer en silence (26/11/2026).
 */
export function readRefus(dir = coordinationDir()) {
  const list = readJson(path.join(dir, REFUS), []);
  return Array.isArray(list) ? list : [];
}

export function recordRefus(refus, dir = coordinationDir()) {
  const previous = readRefus(dir).find((r) => r.branche === refus.branche);
  writeJson(path.join(dir, REFUS), [...readRefus(dir).filter((r) => r.branche !== refus.branche), { tentatives: 1, ...refus, date: new Date().toISOString(), reprises: previous?.reprises ?? 0, ...(previous ? { tentatives: (previous.tentatives ?? 1) + 1 } : {}) }]);
}

/** Met à jour des champs d'un refus (base du dernier contrôle, nombre de reprises). */
export function majRefus(branche, fields, dir = coordinationDir()) {
  writeJson(path.join(dir, REFUS), readRefus(dir).map((r) => (r.branche === branche ? { ...r, ...fields } : r)));
}

/**
 * Que faire d'une branche refusée à ce tour du train ? Jamais « rien, pour toujours » : elle est reprise ('controler'), elle
 * attend que proto/ecrans change ('attendre'), elle est déjà repartie ('en-file'), ou elle est signalée à une session
 * ('epuisee' : reprises automatiques épuisées ; 'disparue' : son commit n'existe plus). Les deux derniers restent affichés en tête
 * de chaque npm run fusionner avec le brief de reprise (npm run refus).
 */
export function decisionReprise(r, { utile, existe = true, enFile = false }) {
  if (enFile) return 'en-file';
  if (!existe) return 'disparue';
  if ((r.reprises ?? 0) >= REPRISES_MAX) return 'epuisee';
  if (r.utile && r.utile === utile) return 'attendre';
  return 'controler';
}

/** Le dernier commit de proto/ecrans qui n'est pas un commit « Version … » : une préversion ne change aucun test, elle ne déclenche pas de reprise. */
export function dernierCommitUtile(cwd) {
  return git(['log', '-1', '--format=%H', '--extended-regexp', '--grep=^Version [0-9]', '--invert-grep', 'HEAD'], cwd);
}

export function clearRefus(branche, dir = coordinationDir()) {
  const list = readRefus(dir);
  if (list.some((r) => r.branche === branche)) writeJson(path.join(dir, REFUS), list.filter((r) => r.branche !== branche));
}

/** Ce que dit un refus, en quelques lignes : la branche, son commit, les fichiers et le message en cause. */
export function refusLine(r) {
  const fichiers = (r.fichiers ?? []).join(', ') || r.etape || '?';
  const reprises = (r.reprises ?? 0) >= REPRISES_MAX
    ? `, reprises automatiques épuisées (${r.reprises}/${REPRISES_MAX}) : une session doit la corriger`
    : `, reprise automatique à chaque changement de ${BASE} (${r.reprises ?? 0}/${REPRISES_MAX})`;
  return `${r.branche} (commit ${String(r.head).slice(0, 8)}, écartée à ${hhmm(r.date)}${r.tentatives > 1 ? `, ${r.tentatives}e refus` : ''}${reprises}) : ${fichiers}${r.message ? ` — ${String(r.message).split('\n').filter(Boolean).slice(0, 2).join(' / ').slice(0, 300)}` : ''}`;
}

/** Le brief prêt à donner à une session pour reprendre une branche refusée. */
export function refusBrief(r) {
  return [
    `La branche ${r.branche} (commit ${r.head}) a été écartée du train de fusion le ${r.date} : sa suite complète est rouge, et les tests suivants échouent avec son travail seulement (le lot sans elle passe) :`,
    ...(r.fichiers ?? []).map((f) => `  - ${f}`),
    r.message ? `Message : ${r.message}` : '',
    r.lot?.length ? `Lot du train : ${r.lot.join(', ')}.` : '',
    `Reprise : dans le worktree de la branche, relancer le test en cause (node scripts/verifier.mjs <nom du fichier de test>), corriger la cause (pas le test, sauf s'il est faux), commiter, puis npm run fusionner.`,
  ].filter(Boolean).join('\n');
}

/** Les refus à lire en tête de chaque npm run fusionner, ou undefined. */
export function refusStatus(dir = coordinationDir()) {
  const list = readRefus(dir);
  if (!list.length) return undefined;
  return `REFUSÉES par le train (leur travail fait tomber la suite). Le train les reprend seul : à chaque changement de ${BASE}, si leurs fichiers en échec passent sur ${BASE} + la branche, elles repartent dans le lot suivant. Une branche aux reprises épuisées attend une session qui la corrige, puis npm run fusionner :\n${list.map((r) => `  - ${refusLine(r)}`).join('\n')}\nnpm run refus : détail et brief de reprise.`;
}

/**
 * Les branches restées en conflit ou en erreur dans la file depuis plus de `delaiMs` (1 h) sans que leur session les ait
 * reprises : leur travail est bloqué et personne ne le sait. Affichées en tête de chaque npm run fusionner.
 */
export function bloqueesStatus(dir = coordinationDir(), { delaiMs = 60 * 60_000, now = Date.now() } = {}) {
  const list = readMergeQueue(dir).filter((e) => (e.etat === 'conflit' || e.etat === 'erreur') && now - (Date.parse(e.date ?? '') || now) > delaiMs);
  if (!list.length) return undefined;
  const ligne = (e) => `  - ${e.branche} (commit ${String(e.head).slice(0, 8)}, confiée à ${hhmm(e.date)}) : ${e.etat === 'conflit' ? `conflit sur ${(e.fichiers ?? []).join(', ') || '?'}` : `erreur ${String(e.message ?? '?').split('\n')[0].slice(0, 160)}`}`;
  return `BLOQUÉES dans la file du train, sans session pour les reprendre (leurs améliorations n'arrivent pas) : une session doit les mettre à jour et relancer npm run fusionner (le train retente seul les conflits quand ${BASE} change) :\n${list.map(ligne).join('\n')}`;
}

/** Retire l'entrée de la branche (fusionnée, ou conflit lu par sa session). */
export function dropMerge(branche, dir = coordinationDir()) {
  withQueueLock(dir, (queue) => ({ queue: queue.filter((e) => e.branche !== branche) }));
}

function markMerge(branche, fields, dir) {
  withQueueLock(dir, (queue) => ({ queue: queue.map((e) => (e.branche === branche ? { ...e, ...fields } : e)) }));
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

const gitRun = (args, cwd) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });

/**
 * Fusionne les branches `entries` (le commit exact que chaque session a vérifié) dans l'arbre de `cwd`, dans l'ordre
 * d'arrivée : en avance rapide si possible, sinon par un commit de fusion. Un conflit annule cette fusion seule.
 * Rend { merged: [{ entry, avant, apres }], conflicts: [{ entry, fichiers, message, base }] } ; `avant` et `apres` sont
 * les états successifs du lot : le train y revient pour chercher la branche en cause (« préfixes » du lot).
 * Le train ne s'en sert que dans son candidat (un worktree à lui) : le dossier principal n'avance qu'une fois ce lot vert
 * (mergeQueued : ce nom est aussi le repère par lequel launchTrain reconnaît un script qui connaît la file des fusions).
 */
export function mergeQueued(cwd, entries, say = console.log) {
  const merged = [];
  const conflicts = [];
  for (const entry of entries) {
    const avant = git(['rev-parse', 'HEAD'], cwd);
    let r = gitRun(['merge', '--ff-only', entry.head], cwd);
    if (r.status !== 0) {
      r = gitRun(['merge', '--no-ff', '--no-edit', '-m', `Merge branch '${entry.branche}' into ${BASE}`, entry.head], cwd);
      // Une note changements/*.md supprimée par une publication et retouchée par la branche (27/11/2026), ou un document .md
      // complété des deux côtés au même endroit (28/12/2026) : résolus seuls.
      if (r.status !== 0 && resoudreConflitsSimples(cwd, { say }).resolu) r = { status: 0 };
      if (r.status !== 0) {
        const fichiers = git(['diff', '--name-only', '--diff-filter=U'], cwd).split('\n').filter(Boolean);
        const message = `${r.stdout}${r.stderr}`.trim().slice(0, 800);
        gitRun(['merge', '--abort'], cwd);
        conflicts.push({ entry, fichiers, message, base: avant });
        say(fichiers.length ? `Conflit en fusionnant ${entry.branche} : ${fichiers.join(', ')}. Sa session doit relancer npm run fusionner.` : `Fusion de ${entry.branche} impossible : ${message.slice(0, 300)}`);
        continue;
      }
    }
    merged.push({ entry, avant, apres: git(['rev-parse', 'HEAD'], cwd) });
  }
  return { merged, conflicts };
}

// ---------------------------------------------------------------- le candidat

/** Le worktree où le train fusionne et vérifie un lot, avant que proto/ecrans n'avance. */
export function candidateDir(main) {
  return path.join(main, '.claude', 'worktrees', 'train-candidat');
}

/**
 * Amène le candidat sur `sha` (il est créé au premier besoin), sans rien garder d'une fusion ou d'un essai précédent.
 * Le dossier principal reste intact : c'est tout l'intérêt (proto/ecrans ne reçoit jamais un travail non vérifié).
 */
export function resetCandidate(main, cand, sha) {
  gitRun(['worktree', 'prune'], main);
  if (!fs.existsSync(path.join(cand, '.git'))) {
    fs.mkdirSync(path.dirname(cand), { recursive: true });
    const r = gitRun(['worktree', 'add', '-q', '-f', '-B', CANDIDAT_BRANCHE, cand, sha], main);
    if (r.status !== 0) throw new Error(`candidat impossible à créer : ${`${r.stdout}${r.stderr}`.trim().slice(0, 400)}`);
    return;
  }
  gitRun(['merge', '--abort'], cand);
  const r = gitRun(['checkout', '-q', '-f', '-B', CANDIDAT_BRANCHE, sha], cand);
  if (r.status !== 0) throw new Error(`candidat impossible à remettre sur ${sha.slice(0, 8)} : ${`${r.stdout}${r.stderr}`.trim().slice(0, 400)}`);
  gitRun(['reset', '-q', '--hard', sha], cand);
  gitRun(['clean', '-fdq'], cand);
}

/**
 * Le candidat a ses propres node_modules (jamais ceux du dossier principal : npm ci les efface) ; npm ci ne tourne que
 * s'ils manquent ou si le lockfile n'est plus celui de leur installation. Rend false si l'installation échoue.
 */
export function prepareCandidate(cand, say = () => {}) {
  const lock = path.join(cand, 'package-lock.json');
  if (!fs.existsSync(lock)) return true;
  const hash = crypto.createHash('sha1').update(fs.readFileSync(lock)).digest('hex');
  const mark = path.join(cand, 'node_modules', '.train-lock');
  if (readText(mark).trim() === hash) return true;
  say('Candidat : npm ci (lockfile nouveau ou premier lot)…');
  const r = spawnSync('npm ci --prefer-offline --no-audit --no-fund', { cwd: cand, shell: true, encoding: 'utf8', windowsHide: true, timeout: 20 * 60_000, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    say(`npm ci du candidat a échoué : ${`${r.stdout}${r.stderr}`.trim().slice(-400)}`);
    return false;
  }
  fs.writeFileSync(mark, hash);
  return true;
}

// ---------------------------------------------------------------- état du train (vert, rouge)

export function readTrainState(dir = coordinationDir()) {
  return readJson(path.join(dir, STATE), {});
}

function writeTrainState(dir, state) {
  writeJson(path.join(dir, STATE), { ...state, date: new Date().toISOString() });
}

/** La suite lente due sur proto/ecrans ({ sha, depuis, lots }), ou undefined si proto/ecrans a passé sa dernière suite lente. */
export function readLente(dir = coordinationDir()) {
  const l = readJson(path.join(dir, LENTE));
  return l?.sha ? l : undefined;
}

/** Un lot de plus avancé sans suite lente : la dette se creuse (sa date reste celle du premier lot). */
function noterLente(dir, sha) {
  const avant = readLente(dir);
  writeJson(path.join(dir, LENTE), { sha, depuis: avant?.depuis ?? new Date().toISOString(), lots: (avant?.lots ?? 0) + 1 });
}

function solderLente(dir) {
  fs.rmSync(path.join(dir, LENTE), { force: true });
}

/**
 * La branche dont une vérification verte porte exactement sur l'arbre de `sha` : { branche, head, date },
 * ou undefined. Les certificats (avant-fusion.mjs) ne sont écrits qu'après les tests, sur un travail
 * entièrement commité ; leur commit garde donc l'arbre vérifié. Ceux d'une vérification de branche
 * (niveau « ciblee » : seulement les tests qu'elle touche) ne valent pas pour toute la suite rapide et
 * sont ignorés. Un seul appel à git pour tous les certificats (commits disparus ignorés).
 */
export function certifiedBy(main, dir, sha) {
  const folder = path.join(dir, 'certificats');
  let names = [];
  try {
    names = fs.readdirSync(folder).filter((f) => f.endsWith('.json'));
  } catch {
    return undefined;
  }
  const certs = names.map((n) => ({ branche: n.replace(/\.json$/, ''), ...readJson(path.join(folder, n), {}) })).filter((c) => /^[0-9a-f]{40}$/.test(c.head ?? '') && c.niveau !== NIVEAU_CIBLE);
  if (!certs.length) return undefined;
  const r = spawnSync('git', ['cat-file', '--batch-check=%(objectname)'], { cwd: main, input: `${[`${sha}^{tree}`, ...certs.map((c) => `${c.head}^{tree}`)].join('\n')}\n`, encoding: 'utf8', windowsHide: true });
  const lines = (r.stdout ?? '').split(/\r?\n/);
  if (r.status !== 0 || !/^[0-9a-f]{40}$/.test(lines[0])) return undefined;
  const hit = certs.find((c, i) => lines[i + 1] === lines[0]);
  return hit && { branche: hit.branche, head: hit.head, date: hit.date };
}

/**
 * Les branches suspectes d'une suite rouge : celles dont le changement touche un fichier de test en
 * échec ; aucune ne le touche (contrôles en échec, test qui relit tout) : toutes celles du lot.
 * `merges` : [{ branche, tests: [noms de fichiers de test touchés] }].
 */
export function pickSuspects(failing, merges, flaky = {}) {
  const names = new Set(failing.map((f) => path.basename(f)));
  const touching = merges.filter((m) => m.tests.some((t) => names.has(t)));
  const list = touching.length ? touching : merges;
  // Tous les échecs ont un lourd historique d'instabilité (INSTABLE_CONNU_FOIS chutes puis passés seuls) : un
  // test qui tombe sous charge ne prouve rien contre la branche qui le touche, jamais « en cause » avec certitude.
  // Mais il est aussi retombé seul : une branche qui le touche reste la première à regarder (dejaInstable). Seul un
  // échec qu'aucune branche ne touche est « probablement sans lien » (instableConnu). Le 28/12/2026, un fichier de
  // test instable sur un sous-test est tombé sur un autre, cassé par la branche qui le touchait, et le message
  // d'arrêt la disait « probablement sans lien ».
  const knownFlaky = names.size > 0 && [...names].every((n) => (flaky[n]?.fois ?? 0) >= INSTABLE_CONNU_FOIS);
  const marque = knownFlaky ? (touching.length ? { dejaInstable: true } : { instableConnu: true }) : {};
  return { suspects: [...new Set(list.map((m) => m.branche))], certain: touching.length > 0 && !knownFlaky, ...marque };
}

/** Chutes passées seuls à partir desquelles un test est « instable connu » (instables.json). */
export const INSTABLE_CONNU_FOIS = 5;

async function suspectsFor(failing, main, dir, since) {
  const flaky = readFlaky(dir);
  const { collectTests, testsForChanges } = await import('./verifier.mjs');
  const log = readJson(path.join(dir, MERGES), []);
  const merges = (Array.isArray(log) ? log : []).filter((m) => !since || m.date > since);
  const all = collectTests(main);
  const names = all.map((t) => t.name);
  return pickSuspects(failing, merges.map((m) => {
    let changed = [];
    try {
      changed = git(['diff', '--name-only', m.avant, m.apres], main).split('\n').filter(Boolean);
    } catch {
      // Commit disparu : la branche reste suspecte avec les autres.
    }
    return { branche: m.branche, tests: testsForChanges(changed, names, (n) => all.find((t) => t.name === n)?.source()) };
  }), flaky);
}

/** Ce qu'une session doit savoir de proto/ecrans (suite rouge), ou undefined. */
export function trainStatus(dir = coordinationDir()) {
  const s = readTrainState(dir);
  if (s.etat === 'illisible') return `ATTENTION : le train n'a pas pu lire la sortie des tests (${ILLISIBLE_MAX} essais, depuis ${hhmm(s.date)}) : rien n'est écarté ni fusionné, les branches restent en file. npm run publication-groupee relance le train ; détails : .git/coordination/train.txt.`;
  if (s.etat !== 'rouge') return undefined;
  // Train à l'arrêt (rouge confirmé, réparation en cours ou abandonnée) : scripts/reparation.mjs le dit, heure de reprise comprise.
  const arret = arretStatus(dir);
  if (arret) return arret;
  const suspects = s.instableConnu ? ` Instable connu (déjà tombé puis passé seul à de nombreuses reprises), probablement sans lien avec les branches du lot${s.suspects?.length ? ` (${s.suspects.join(', ')})` : ''} : aucune n'est écartée pour cela.`
    : s.dejaInstable && s.suspects?.length ? ` Branche(s) possibles : ${s.suspects.join(', ')}, qui touchent ce test. Il est déjà tombé puis passé seul à de nombreuses reprises, mais il est retombé seul ici : la chute peut venir d'elles.`
      : s.suspects?.length ? ` Branche(s) ${s.suspectsCertains ? 'en cause' : 'possibles'} : ${s.suspects.join(', ')}.` : '';
  const avant = s.anterieur ? ' Elle était déjà rouge avant le dernier lot : aucune branche n\'est écartée pour cela.' : '';
  // Arrêt levé à la main par le mainteneur (npm run reparation -- --lever), ou rouge d'avant l'arrêt automatique : les préversions
  // continuent, seule la version finale attend le vert.
  if (s.bloque === false || s.arretLeve) return `ATTENTION : la suite ${s.origine === 'porte' ? 'rapide' : 'lente'} est rouge sur ${BASE} depuis ${hhmm(s.date)} (commit ${String(s.sha).slice(0, 8)}) : ${(s.echecs ?? []).join(', ')}.${suspects}${s.arretLeve ? ' Arrêt du train levé à la main :' : ''} Les préversions continuent ; la version finale attend le vert (une branche qui corrige, puis npm run fusionner). Détails : .git/coordination/train.txt.`;
  return `ATTENTION : la suite complète est rouge sur ${BASE} depuis ${hhmm(s.date)} (commit ${String(s.sha).slice(0, 8)}) : ${(s.echecs ?? []).join(', ')}.${avant}${suspects} Aucune préversion ne part avant une correction (une branche qui corrige, puis npm run fusionner). Détails : .git/coordination/train.txt.`;
}

/**
 * Une version finale exige la suite lente verte sur proto/ecrans (les préversions partent avant elle). Rend la raison qui
 * l'interdit, ou undefined : suite rouge, suite lente encore due, ou état jamais écrit par un train qui a passé la suite.
 */
export function finaleBloquee(dir = coordinationDir()) {
  const s = readTrainState(dir);
  if (!s.etat) return undefined; // aucun train n'a jamais tourné sur ce poste : rien à exiger
  if (s.etat === 'rouge') return `la suite lente est rouge sur ${BASE} (${(s.echecs ?? []).join(', ') || 'échecs'}) : une branche doit la corriger (npm run fusionner) avant une version finale.`;
  if (s.etat !== 'vert') return `la suite lente n'est pas verte sur ${BASE} (état : ${s.etat ?? 'inconnu'}).`;
  const l = readLente(dir);
  if (l) return `la suite lente n'a pas encore passé sur les derniers lots de ${BASE} (${l.lots} lot(s) depuis ${hhmm(l.depuis)}) : attends la fin du train (.git/coordination/train.txt).`;
  return undefined;
}

// ---------------------------------------------------------------- lancement détaché

/**
 * Lance le train détaché de la session, sans fenêtre, et rend son numéro de processus.
 * Sous Windows, par WMI (Win32_Process.Create) : le processus naît hors de l'arbre et du job de la
 * session, et survit à sa fin ; la console de node est cachée (ShowWindow 0). L'environnement de la
 * session lui est transmis, sans les variables de npm run.
 */
export function launchTrain(main, { args = [], dir = coordinationDir(main) } = {}) {
  // Le script du dossier principal (le plus récent de proto/ecrans) ; tant qu'il ne connaît pas encore
  // la file des fusions (première fusion du train lui-même), celui de la branche.
  const fromMain = path.join(main, 'scripts', 'publication-groupee.mjs');
  const script = /mergeQueued/.test(readText(fromMain)) ? fromMain : fileURLToPath(import.meta.url);
  return detacher([script, '--train', ...args], { cwd: main, dir, tag: 'train-lancement' });
}

/**
 * Empreinte de l'outillage du train sur proto/ecrans : les fichiers de scripts/ (sans leurs tests) du commit du dossier
 * principal. Un lot qui la change relance le train (publishGrouped) : un processus garde le code de son lancement, et le
 * 25/12/2026 le correctif de l'interblocage fusionné ne servait à rien tant que le train d'avant tournait.
 */
export function empreinteOutillage(main) {
  try {
    return git(['ls-tree', 'HEAD', 'scripts/'], main).split('\n').filter((l) => l && !/\.test\.mjs$/.test(l)).join('\n');
  } catch {
    return undefined;
  }
}

/** Le train en cours : { pid, etat, phase, finPrevue… }, ou undefined. */
export function trainHolder(dir = coordinationDir()) {
  return lockHolder(path.join(dir, LEADER));
}

// ---------------------------------------------------------------- le train

const heure = (ms = Date.now()) => new Date(ms).toLocaleTimeString('fr-FR');

/** Une durée lisible : « 42 s », « 3 min 05 s ». */
export function duree(ms) {
  const s = Math.round(Math.max(0, ms) / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

/**
 * Horodatage des étapes de publier.mjs (lignes « > … ») : `line` met [hh:mm:ss] devant chacune et
 * note son début ; `end` rend [{ etape, ms }], chaque étape durant jusqu'au début de la suivante.
 */
export function publicationSteps() {
  const etapes = [];
  return {
    line(text, now = Date.now()) {
      if (!text.startsWith('> ')) return text;
      const last = etapes.at(-1);
      if (last) last.ms = now - last.debut;
      etapes.push({ etape: text.slice(2).trim(), debut: now });
      return `[${heure(now)}] ${text}`;
    },
    end(now = Date.now()) {
      const last = etapes.at(-1);
      if (last && last.ms === undefined) last.ms = now - last.debut;
      return etapes.map(({ etape, ms }) => ({ etape, ms }));
    },
  };
}

/** Une ligne de bilan : la durée de chaque étape, la plus longue en tête de lecture facile. */
export function stepsSummary({ etapes = [], totalMs, libereMs }) {
  const list = etapes.map((e) => `${e.etape.replace(/\s*\(.*$/, '')} ${duree(e.ms)}`).join(', ');
  return `${list}${list ? ' ; ' : ''}total ${duree(totalMs)}${libereMs ? `, dossier principal rendu après ${duree(libereMs)}` : ''}`;
}

/**
 * Le commit qu'une publication va envoyer est-il celui que le train a vérifié ? Le commit vérifié
 * lui-même (reprise), ou son enfant direct qui ne change que le numéro de version (commit
 * « Version … » : package.json, package-lock.json, CHANGELOG, changements/). Rend le problème, ou
 * undefined.
 */
export function unverifiedProblem(main, verified, frozen) {
  if (frozen && frozen === verified) return undefined;
  let parent;
  try {
    parent = git(['rev-parse', `${frozen}^`], main);
  } catch {
    parent = undefined;
  }
  if (parent && parent === verified && versionOnlyDiff(main, verified, frozen)) return undefined;
  return `le commit à publier (${String(frozen).slice(0, 8)}) n'est pas le commit vérifié (${String(verified).slice(0, 8)}) suivi de son seul numéro de version`;
}

/**
 * Lance publier.mjs (--liberer) en recopiant sa sortie, chaque étape horodatée. Rend
 * { freed, done } : `freed` se résout en { frozen, version } quand publier.mjs rend le dossier
 * principal pour l'envoi (après que `validate(frozen)` l'a accepté), ou en undefined s'il se termine
 * sans le rendre ; `done` en { code, out, etapes, totalMs, libereMs } à sa fin.
 */
export function startPublication(main, args, { say, write, validate }) {
  const started = Date.now();
  say(`> node scripts/publier.mjs ${args.join(' ')} --liberer (dossier principal)`);
  const child = spawn(process.execPath, [path.join(main, 'scripts', 'publier.mjs'), ...args, '--liberer'], { cwd: main, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  const steps = publicationSteps();
  let out = '';
  let freedAt;
  let resolveFreed;
  const freed = new Promise((resolve) => {
    resolveFreed = resolve;
  });
  // Lignes entières seulement (horodatage) ; après la libération, l'envoi se mêle aux messages du train.
  const reader = () => {
    let rest = '';
    return {
      data(d) {
        out += d;
        rest += d;
        const lines = rest.split(/\r?\n/);
        rest = lines.pop();
        for (const text of lines) {
          const shown = steps.line(text);
          write(`${freedAt && shown === text && text ? 'envoi | ' : ''}${shown}\n`);
        }
      },
      flush() {
        if (rest) write(`${rest}\n`);
        rest = '';
      },
    };
  };
  const stdout = reader();
  const stderr = reader();
  child.stdout.on('data', (d) => stdout.data(String(d)));
  child.stderr.on('data', (d) => stderr.data(String(d)));
  child.on('message', (message) => {
    if (!message?.libere) return;
    const problem = validate(message.frozen);
    try {
      child.send({ continuer: !problem, raison: problem });
    } catch {
      // publier.mjs déjà parti : sa fin le dira.
    }
    if (problem) {
      say(`Envoi refusé par le train : ${problem}.`);
      resolveFreed(undefined);
      return;
    }
    freedAt = Date.now();
    resolveFreed({ frozen: message.frozen, version: message.version });
  });
  const done = new Promise((resolve) => {
    let settled = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      stdout.flush();
      stderr.flush();
      resolveFreed(undefined);
      const end = Date.now();
      resolve({ code, out, etapes: steps.end(end), totalMs: end - started, libereMs: freedAt ? freedAt - started : undefined });
    };
    child.on('error', (error) => {
      out += String(error.message);
      finish(1);
    });
    child.on('close', (code) => finish(code ?? 1));
  });
  return { freed, done };
}

/**
 * Le train. Rend 0 si tout ce qu'il y avait à publier l'est (ou si un autre train s'en charge, ou s'il
 * n'y a rien à publier), 1 sinon (suite rouge, publication en échec, dossier principal occupé).
 * `deps` (essais) : `verify` (scripts/avant-fusion.mjs, runAvantFusion), `publish`
 * (startPublication), `published` (releaseEnLigne), `pause` (attente entre deux regards sur la file).
 */
export async function publishGrouped({ cwd = process.cwd(), say = console.log, write = (d) => process.stdout.write(d), publier = true, deps = {} } = {}) {
  const dir = coordinationDir(cwd);
  const main = mainDir(cwd);
  const leaderFile = path.join(dir, LEADER);
  const retryFile = path.join(dir, 'publication-a-reprendre.json');
  const verify = deps.verify ?? (async (options) => (await import('./avant-fusion.mjs')).runAvantFusion(options));
  const recheck = deps.recheck ?? (async (options) => (await import('./avant-fusion.mjs')).recheckFailures(options));
  const prepare = deps.prepare ?? prepareCandidate;
  const publish = deps.publish ?? startPublication;
  const published = deps.published ?? releaseEnLigne;
  const pause = deps.pause ?? sleep;
  const cand = deps.candidat ?? candidateDir(main);
  // La place de vérification du train lui reste d'un lot à l'autre, publication et suite lente comprises : une branche ne
  // la prend plus pendant qu'il publie (avant-fusion.mjs, placeGardee). Rendue quand il n'a plus rien à vérifier.
  const placeTrain = placeGardee();
  // Les jetons de la recherche d'une branche fautive, gardés d'une étape à l'autre (jetons-tests.mjs, reserverJetons) ;
  // jamais pris dans les essais qui ne donnent pas de quoi les réserver.
  const reserver = deps.reserverJetons ?? (deps.recheck ? async () => ({ n: 0, rendre: () => {} }) : reserverJetons);
  let jetonsRecherche;
  // Relance avec le nouveau code quand un lot change l'outillage (entre deux lots) ; jamais dans les essais qui ne la donnent pas.
  const outillageDe = deps.outillage ?? empreinteOutillage;
  const relancer = deps.relancer ?? (deps.verify ? undefined : (args) => launchTrain(main, { args, dir }));
  const release = tryLock(leaderFile, { branche: 'train', etat: 'attente', phase: 'attente' });
  if (!release) {
    say(`Le train tourne déjà (processus ${trainHolder(dir)?.pid ?? '?'}) : il emportera ces fusions.`);
    return 0;
  }
  // Lancé par un train qui s'est relancé : il nous a passé sa place de vérification (avant-fusion.mjs, placeGardee).
  if (placeTrain.reprendre(dir)) say(`Place de vérification du train précédent reprise (${path.basename(placeTrain.file)}) : aucune branche ne l'a prise entre les deux.`);
  const outillage = outillageDe(main);
  let relance = false;
  // etat « publication » : le dossier principal ne doit pas bouger (lu aussi par les anciens fusionner.mjs).
  const setState = (etat, phase, extra = {}) => writeJson(leaderFile, { ...readJson(leaderFile, {}), etat, phase, pid: process.pid, maj: new Date().toISOString(), finPrevue: undefined, ...extra });
  // Pendant un envoi, le train attend sans tenir le dossier principal ; la fin prévue est celle de l'envoi.
  let envoi;
  // L'envoi fini (préversion en ligne ou en échec) n'est plus « ouvert », même tant que le train n'en a pas tiré le bilan :
  // fusionner rend la main dès que la préversion de sa branche est en ligne, sans attendre le lot suivant ni la suite lente.
  const envoiOuvert = () => (envoi && !envoi.fini ? envoi.version : undefined);
  const idle = () => (envoiOuvert() ? setState('attente', 'attente', { envoi: envoi.version, finPrevue: envoi.finPrevue, lot: undefined, candidat: undefined }) : setState('attente', 'attente', { envoi: undefined, lot: undefined, candidat: undefined }));
  const key = (f) => path.basename(String(f));
  /** proto/ecrans rouge et le train à l'arrêt : la réparation est lancée (une seule à la fois) ou conclue (scripts/reparation.mjs). */
  const surRouge = async () => {
    // Le train s'arrête : sa place va à la réparation et aux branches.
    placeTrain.rendre();
    try {
      await reagirAuRouge({ main, dir, say, ...(deps.lancerSuperviseur ? { lancer: deps.lancerSuperviseur } : {}), ...(deps.notifier ? { notifier: deps.notifier } : {}) });
    } catch (error) {
      say(`Réparation automatique non lancée : ${error.message}. npm run reparation -- --relancer la relance.`);
    }
  };
  const surVertOpts = deps.notifier ? { say, notifier: deps.notifier } : { say };
  // `deps.veilleSysteme` (essais) : { plateforme, appel }, l'appel Windows simulé.
  const veille = creerVeille({ say, ...deps.veilleSysteme });

  /**
   * Le lot en file : fusionné dans le candidat (un worktree à part), suite complète passée sur lui ; proto/ecrans n'avance
   * (avance rapide) que si elle est verte, jamais avant. Rouge : la branche fautive est cherchée sur les états
   * successifs du lot en ne rejouant que les fichiers en échec, écartée (refus.json) et le reste est revérifié en entier.
   * Rend { rouge, arret } : `rouge` si la suite reste rouge sur proto/ecrans lui-même (déjà rouge avant le lot),
   * `arret` si le train doit s'arrêter (la file reste intacte).
   */
  /**
   * Les branches refusées d'un lot précédent sont reprises : seulement si proto/ecrans a changé depuis leur dernier contrôle
   * (ce qui les faisait tomber peut être réparé) ET si leurs fichiers en échec passent sur proto/ecrans + la branche (contrôle
   * rapide, dans le candidat). Alors elles repartent en file, avec leur compte de reprises ; sinon elles restent refusées et
   * visibles. REPRISES_MAX contrôles ou retours par branche : au-delà, une session doit la corriger (brief : npm run refus).
   */
  const refusesCeTour = new Set();
  const reprendre = async () => {
    // Train à l'arrêt : seules les branches de réparation passent, rien n'est repris.
    if (arretTrain(dir)) return;
    for (const r of readRefus(dir)) {
      // Écartée par ce train même : la recherche vient de la rejouer sur les états du lot ; la reprise attend le prochain train.
      if (refusesCeTour.has(r.branche)) continue;
      const base = git(['rev-parse', 'HEAD'], main);
      const utile = dernierCommitUtile(main);
      const enFile = readMergeQueue(dir).some((e) => e.branche === r.branche && e.etat === 'en-file');
      const existe = gitRun(['cat-file', '-e', `${r.head}^{commit}`], main).status === 0;
      if (decisionReprise(r, { utile, existe, enFile }) !== 'controler') continue;
      const essai = (r.reprises ?? 0) + 1;
      resetCandidate(main, cand, base);
      const { merged } = mergeQueued(cand, [{ branche: r.branche, head: r.head }], () => {});
      let encore = [];
      if (merged.length) {
        if (!prepare(cand, say)) throw new Error('candidat non préparé');
        setState('publication', 'recherche', { envoi: envoiOuvert() });
        say(`Reprise de ${r.branche} (essai ${essai}/${REPRISES_MAX}) : ${(r.fichiers ?? []).join(', ') || 'contrôles'} rejoué(s) sur ${BASE} (${base.slice(0, 8)}) + la branche.`);
        encore = (await recheck({ cwd: cand, failures: r.fichiers ?? [], say })).map(key);
      }
      if (!merged.length || encore.length) {
        majRefus(r.branche, { utile, reprises: essai, controleLe: new Date().toISOString() }, dir);
        say(merged.length
          ? `Reprise de ${r.branche} : ${encore.join(', ')} tombe encore sur ${BASE} + la branche ; elle reste refusée (essai ${essai}/${REPRISES_MAX}).`
          : `Reprise de ${r.branche} : elle ne se fusionne plus sans conflit avec ${BASE} ; elle reste refusée, sa session doit la remettre à jour (essai ${essai}/${REPRISES_MAX}).`);
        continue;
      }
      enqueueMerge({ branche: r.branche, head: r.head }, dir, { garderRefus: true });
      majRefus(r.branche, { utile, reprises: essai, repriseLe: new Date().toISOString() }, dir);
      say(`Reprise de ${r.branche} : ses échecs passent sur ${BASE} + la branche ; elle repart dans le lot.`);
    }
  };

  const integrate = async () => {
    let illisibles = 0;
    let recherches = 0;
    for (let essai = 1; essai <= 4 * RECHERCHES_MAX + ILLISIBLE_MAX; essai++) {
      await reprendre();
      // Un refus lu par sa session (ou resté sans lecteur plus de 15 min) sort de la file ; refus.json le garde.
      for (const e of readMergeQueue(dir)) if (e.etat === 'refusee' && Date.now() - (Date.parse(e.refuseeLe ?? '') || 0) > 15 * 60_000) dropMerge(e.branche, dir);
      const base = git(['rev-parse', 'HEAD'], main);
      // Un conflit que sa session n'a pas lu (elle a fini) est retenté dès que proto/ecrans a bougé : il a pu disparaître
      // (27/11/2026 : un conflit sur une note laissé 17 h sans lecteur). Un conflit qui revient est marqué sur la nouvelle base.
      for (const e of readMergeQueue(dir)) if (e.etat === 'conflit' && e.surBase !== base) markMerge(e.branche, { etat: 'en-file', fichiers: undefined, surBase: undefined }, dir);
      let entries = readMergeQueue(dir).filter((e) => e.etat === 'en-file');
      // Train à l'arrêt (rouge confirmé sur proto/ecrans) : la branche de réparation passe seule, les autres restent en file.
      const arret = arretTrain(dir);
      if (arret) {
        const retenues = entries.filter((e) => !arret.permises.includes(e.branche)).map((e) => e.branche);
        entries = entries.filter((e) => arret.permises.includes(e.branche));
        if (entries.length && retenues.length) say(`Train à l'arrêt : seule la réparation (${entries.map((e) => e.branche).join(', ')}) passe ; ${retenues.join(', ')} attend(ent) en file.`);
      }
      if (!entries.length) return { vide: true };
      setState('publication', 'fusion', { envoi: envoiOuvert() });
      resetCandidate(main, cand, base);
      const { merged, conflicts } = mergeQueued(cand, entries, say);
      for (const c of conflicts) markMerge(c.entry.branche, c.fichiers.length ? { etat: 'conflit', fichiers: c.fichiers, base: c.base, surBase: base } : { etat: 'erreur', message: c.message }, dir);
      if (!merged.length) continue;
      const candSha = git(['rev-parse', 'HEAD'], cand);
      const noms = merged.map((m) => m.entry.branche);
      if (!prepare(cand, say)) {
        say('Train arrêté : le candidat n\'a pas pu être préparé (npm ci). Les branches restent en file ; npm run publication-groupee le relance.');
        return { arret: true };
      }
      const certified = certifiedBy(main, dir, candSha);
      // La porte du lot : contrôles express et tests rapides, sans les tests lents (chaque branche a passé ceux qu'elle touche) ;
      // le lot avance et part en préversion, la suite lente complète passe ensuite sur proto/ecrans (suiteLente).
      const chemin = { chemin: certified ? PORTE_CERTIFIEE : PORTE };
      const expected = expectedSuiteMs(readDurations(dir), undefined, chemin);
      // Le lot et le candidat sont écrits pour la vue du train (scripts/train-vue.mjs).
      setState('publication', 'verification', { finPrevue: new Date(Date.now() + expected).toISOString(), envoi: envoiOuvert(), lot: noms, candidat: candSha.slice(0, 8) });
      if (certified) say(`Arbre déjà certifié vert par ${certified.branche} (${certified.head.slice(0, 8)}, tous les tests rapides passés) : tests rapides sautés.`);
      say(`Candidat ${candSha.slice(0, 8)} (${noms.join(', ')} sur ${base.slice(0, 8)}) : porte rapide${certified ? ' sans tests rapides' : ''} (sans les tests lents), fin prévue vers ${hhmm(Date.now() + expected)}${envoi ? `, pendant l'envoi de la ${envoi.version}` : ''}. ${BASE} n'avance qu'une fois elle verte ; la suite lente passe ensuite.`);
      const result = await verify({ cwd: cand, say, complete: true, train: true, testsRapides: !certified, lents: false, garde: placeTrain });
      if (result.ok) {
        const avance = await advance({ merged, base, candSha });
        if (avance.refaire) continue;
        return avance;
      }
      // Sortie des tests illisible : refaite sans rien reprocher à personne.
      if (result.illisible) {
        if (++illisibles < ILLISIBLE_MAX) {
          say(`Sortie des tests illisible (essai ${illisibles}/${ILLISIBLE_MAX}) : la suite est refaite, aucune branche n'est écartée.`);
          await pause(30_000);
          continue;
        }
        writeTrainState(dir, { etat: 'illisible', sha: candSha, echecs: result.failures });
        say(`\n${trainStatus(dir)}`);
        return { arret: true };
      }
      // Échec confirmé : qui l'a causé ?
      let echecs = [...new Set(result.failures.map(key))];
      // Les jetons de la recherche sont gardés d'un état à l'autre : chaque état se prépare quelques minutes sans test, et
      // une branche qui prenait alors les jetons rendus faisait attendre la fin de sa série à l'état suivant (25/12/2026).
      // Rendus avant toute avance de proto/ecrans (publication) et à la fin de la dichotomie.
      const fichiersEchec = echecs.filter((f) => /\.test\.m?js$/.test(f)).length;
      jetonsRecherche = await reserver({ cwd: cand, voulu: Math.min(3, Math.max(1, fichiersEchec)), min: 1, quoi: nomSuite(cand, 'recherche'), say });
      const cache = new Map();
      /**
       * Parmi les échecs du lot, ceux qui tombent encore sur le préfixe k (k branches fusionnées), jamais la suite entière.
       * `isole` : un fichier à la fois, sans la charge d'une relance en groupe (confirmation sur le lot entier).
       */
      const encore = async (k, { isole = false } = {}) => {
        if (!cache.has(k)) {
          const sha = k === 0 ? base : merged[k - 1].apres;
          resetCandidate(main, cand, sha);
          if (!prepare(cand, say)) throw new Error('candidat non préparé');
          setState('publication', 'recherche', { envoi: envoiOuvert() });
          say(`${isole ? 'Confirmation' : 'Recherche'} : ${k === 0 ? `${BASE} seul` : `lot jusqu'à ${merged[k - 1].entry.branche}`} (${sha.slice(0, 8)}), ${echecs.length} échec(s) rejoué(s)${isole ? ', un à la fois' : ''}.`);
          cache.set(k, (await recheck({ cwd: cand, failures: echecs, say, ...(isole ? { concurrence: 1 } : {}) })).map(key));
        }
        return cache.get(k);
      };
      // Avant d'accuser une branche : le lot entier est rejoué sur ces seuls échecs, un fichier à la fois. Ce qui passe alors
      // est tombé sous la charge (suite lancée avec d'autres, relance à plusieurs) : noté instable, il n'écarte personne
      // (06/12/2026 : des lots entiers refaits pour un test de délai qui passait seul).
      const reproduits = await encore(merged.length, { isole: true });
      const instables = echecs.filter((f) => !reproduits.includes(f));
      if (instables.length) {
        try {
          recordFlaky(instables, 'train', dir);
        } catch {
          // Registre illisible : la confirmation verte suffit.
        }
        echecs = echecs.filter((f) => reproduits.includes(f));
        say(`${instables.join(', ')} : tombé pendant la suite, passé seul sur le lot entier : instable (charge), non bloquant, aucune branche écartée.`);
        if (!echecs.length) {
          jetonsRecherche.rendre();
          const avance = await advance({ merged, base, candSha });
          if (avance.refaire) continue;
          return avance;
        }
      }
      const etat = readTrainState(dir);
      // Un proto/ecrans qui a lui-même passé la porte (ou une suite verte) n'a pas de test rapide en échec : rien à rechercher dessus.
      const anterieurs = (etat.etat === 'vert' && etat.sha === base) || readLente(dir)?.sha === base ? [] : await encore(0);
      const restants = echecs.filter((f) => !anterieurs.includes(f));
      if (!restants.length) {
        // Rouge avant le lot, identiquement : le lot n'a rien cassé. Il avance, la suite reste rouge (correction à venir).
        say(`Les échecs (${echecs.join(', ')}) existent déjà sur ${BASE} sans le lot : aucune branche n'est écartée.`);
        jetonsRecherche.rendre();
        const avance = await advance({ merged, base, candSha, rouge: { echecs, anterieur: true } });
        if (avance.refaire) continue;
        return { ...avance, rouge: true };
      }
      // Recherche par dichotomie : le préfixe 0 passe (sur ces fichiers), le lot entier tombe ; la première branche dont
      // l'ajout fait tomber l'un des échecs est la fautive, de CES échecs seulement (ceux qui tombent sur son préfixe).
      // Les autres viennent d'une branche plus loin : la recherche reprend après elle, et toutes les fautives sont écartées
      // en un seul passage. Le 25/12/2026 à 23 h 33, deux branches fautives dans un lot : la première a reçu les deux
      // échecs, la seconde est restée dans le lot refait, qui est retombé (une porte et une recherche de plus).
      const fautives = [];
      let reste = restants;
      let depuis = 0;
      while (reste.length) {
        let lo = depuis;
        let hi = merged.length;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if ((await encore(mid)).some((f) => reste.includes(f))) hi = mid;
          else lo = mid;
        }
        const siens = (await encore(hi)).filter((f) => reste.includes(f));
        // Rien de reproduit sur son préfixe (cas qui ne devrait pas arriver : le préfixe complet est la confirmation) :
        // tout le reste lui revient, la recherche s'arrête.
        const fichiers = siens.length ? siens : reste;
        fautives.push({ entry: merged[hi - 1].entry, fichiers });
        reste = reste.filter((f) => !fichiers.includes(f));
        depuis = hi;
      }
      jetonsRecherche.rendre();
      for (const { entry: fautive, fichiers } of fautives) {
        const detail = (result.details ?? []).find((d) => fichiers.includes(key(d.file)));
        const probleme = (result.problems ?? []).find((p) => fichiers.includes(p.etape) || (p.fichiers ?? []).some((f) => fichiers.includes(key(f))));
        const message = detail ? shortReport(detail.details, 4) : (probleme?.lignes ?? []).slice(0, 6).join('\n');
        recordRefus({ branche: fautive.branche, head: fautive.head, utile: dernierCommitUtile(main), lot: noms, fichiers, etape: probleme?.etape, message: String(message ?? '').slice(0, 1200) }, dir);
        refusesCeTour.add(fautive.branche);
        markMerge(fautive.branche, { etat: 'refusee', fichiers, message: String(message ?? '').slice(0, 800), refuseeLe: new Date().toISOString() }, dir);
        say(`\nBranche écartée du lot : ${refusLine(readRefus(dir).find((r) => r.branche === fautive.branche))}. Elle ne part pas ; le reste du lot est refait et revérifié en entier.`);
      }
      recherches += fautives.length;
      if (recherches >= RECHERCHES_MAX) {
        say(`Train arrêté : ${recherches} branches écartées de suite dans ce lot. Le reste de la file n'est pas touché ; npm run publication-groupee le relance.`);
        return { arret: true };
      }
    }
    say('Train arrêté : trop d\'essais sur ce lot. La file reste intacte ; npm run publication-groupee le relance.');
    return { arret: true };
  };

  /** Le lot est vert dans le candidat : proto/ecrans avance dessus (avance rapide), et la file est soldée. */
  const advance = async ({ merged, base, candSha, rouge }) => {
    setState('publication', 'avance', { envoi: envoiOuvert() });
    const waited = Date.now();
    let last;
    for (;;) {
      const busy = mainBusy(main);
      if (!busy) break;
      if (!lockHolder(path.join(main, 'release', '.fabrication.lock')) && Date.now() - waited > OCCUPE_MAX_MS) {
        say(`Train arrêté : ${busy} depuis ${OCCUPE_MAX_MS / 60_000} min, le lot vert ne peut pas avancer ${BASE}. Les branches restent en file ; npm run publication-groupee le relance.`);
        return { arret: true };
      }
      if (busy !== last) say(`Lot vert : j'attends que le dossier principal soit libre (${busy}).`);
      last = busy;
      await pause(10_000);
    }
    const now = git(['rev-parse', 'HEAD'], main);
    if (now !== base) {
      say(`${BASE} a bougé pendant la vérification (${base.slice(0, 8)} -> ${now.slice(0, 8)}) : le lot est refait sur le nouveau ${BASE}.`);
      return { refaire: true };
    }
    // Rouge sur la porte elle-même (compilation, tests rapides déjà en échec sur proto/ecrans) : le train s'arrête, comme avant.
    // Sinon le lot a passé la porte : la suite lente est due sur ce commit (suiteLente), l'état vert/rouge reste celui de la dernière.
    const r = gitRun(['merge', '--ff-only', candSha], main);
    if (r.status !== 0) {
      say(`Avance de ${BASE} impossible : ${`${r.stdout}${r.stderr}`.trim().slice(0, 300)}. Le lot est refait.`);
      return { refaire: true };
    }
    if (rouge) writeTrainState(dir, { etat: 'rouge', sha: candSha, echecs: rouge.echecs, suspects: [], anterieur: rouge.anterieur, bloque: true, origine: 'porte' });
    else noterLente(dir, candSha);
    // La réparation (automatique ou manuelle) est dans ce lot : le train repassera la suite lente pour lever l'arrêt.
    marquerFusionnees(dir, merged.map((m) => m.entry.branche), candSha);
    const log = readJson(path.join(dir, MERGES), []);
    writeJson(path.join(dir, MERGES), [...(Array.isArray(log) ? log : []), ...merged.map((m) => ({ branche: m.entry.branche, head: m.entry.head, avant: m.avant, apres: m.apres, date: new Date().toISOString() }))].slice(-100));
    for (const m of merged) {
      dropMerge(m.entry.branche, dir);
      clearRefus(m.entry.branche, dir);
    }
    say(`${BASE} avancé sur le lot vert : ${merged.map((m) => m.entry.branche).join(', ')} (${git(['log', '-1', '--format=%h %s', 'HEAD'], main)}).`);
    idle();
    return {};
  };

  /** Suspectes d'une suite rouge : les fusions depuis la dernière suite verte, sinon depuis la dernière préversion. */
  const depuisDernierVert = (state) => {
    const lastVersion = git(['log', '-1', '--format=%cI', '--extended-regexp', '--grep=^Version [0-9]', BASE], main);
    return (state.etat === 'vert' ? state.date : state.dernierVert) ?? (lastVersion ? new Date(lastVersion).toISOString() : undefined);
  };

  /** La suite lente n'a pas pu conclure dans ce train (candidat non préparé, sortie illisible) : elle n'est pas retentée en boucle. */
  let lenteAbandonnee = false;
  /**
   * La suite lente complète sur proto/ecrans, passée APRÈS la publication du lot (pendant son envoi) : la porte rapide l'a
   * déjà laissé partir. Elle tourne dans le candidat, jamais dans le dossier principal. Verte : état vert, dette soldée,
   * réparation close (surVert). Rouge confirmée (un fichier à la fois, sur le même commit : ce qui tombe seulement sous la
   * charge est noté instable) : état rouge avec ses suspects, aucune branche écartée (elles sont déjà dans proto/ecrans), et le
   * train S'ARRÊTE (arreter, puis la réparation automatique). Rend { arret } si le train ne peut pas continuer.
   */
  const suiteLente = async () => {
    const due = readLente(dir);
    if (!due) return {};
    const sha = git(['rev-parse', 'HEAD'], main);
    resetCandidate(main, cand, sha);
    if (!prepare(cand, say)) {
      say('Suite lente reportée : le candidat n\'a pas pu être préparé (npm ci). Les préversions ne l\'attendent pas ; npm run publication-groupee la repasse.');
      lenteAbandonnee = true;
      return {};
    }
    const expected = expectedSuiteMs(readDurations(dir), undefined, { chemin: SANS_TESTS_RAPIDES });
    setState('publication', 'lente', { finPrevue: new Date(Date.now() + expected).toISOString(), envoi: envoiOuvert(), lot: undefined, candidat: sha.slice(0, 8) });
    say(`Suite lente complète sur ${BASE} (${sha.slice(0, 8)}, ${due.lots} lot(s) publiés depuis ${hhmm(due.depuis)}), fin prévue vers ${hhmm(Date.now() + expected)}${envoi ? `, pendant l'envoi de la ${envoi.version}` : ''}. Les préversions ne l'attendent pas.`);
    let result;
    for (let essai = 1; ; essai++) {
      result = await verify({ cwd: cand, say, complete: true, train: true, testsRapides: false, garde: placeTrain });
      if (!result.illisible || essai >= ILLISIBLE_MAX) break;
      say(`Sortie des tests illisible (essai ${essai}/${ILLISIBLE_MAX}) : la suite lente est refaite.`);
      await pause(30_000);
    }
    if (result.illisible) {
      say('Suite lente : sortie des tests toujours illisible, elle reste due (la version finale l\'attend).');
      lenteAbandonnee = true;
      return {};
    }
    if (result.ok) {
      writeTrainState(dir, { etat: 'vert', sha });
      solderLente(dir);
      say(`Suite lente verte sur ${BASE} (${sha.slice(0, 8)}).`);
      surVert(dir, surVertOpts);
      return {};
    }
    // Confirmation à part, un fichier à la fois, sur le même commit : ce qui passe seul est tombé sous la charge.
    let echecs = [...new Set(result.failures.map(key))];
    const reproduits = (await recheck({ cwd: cand, failures: echecs, say, concurrence: 1 })).map(key);
    const instables = echecs.filter((f) => !reproduits.includes(f));
    if (instables.length) {
      try {
        recordFlaky(instables, 'train', dir);
      } catch {
        // Registre illisible : la confirmation suffit.
      }
      echecs = echecs.filter((f) => reproduits.includes(f));
      say(`${instables.join(', ')} : tombé pendant la suite lente, passé seul : instable (charge), non bloquant.`);
    }
    if (!echecs.length) {
      writeTrainState(dir, { etat: 'vert', sha });
      solderLente(dir);
      say(`Suite lente verte sur ${BASE} (${sha.slice(0, 8)}), instables mis à part.`);
      surVert(dir, surVertOpts);
      return {};
    }
    const since = depuisDernierVert(readTrainState(dir));
    const { suspects, certain, ...marque } = await suspectsFor(echecs, main, dir, since);
    writeTrainState(dir, { etat: 'rouge', sha, echecs, suspects, suspectsCertains: certain, ...marque, dernierVert: since, bloque: true, origine: 'lente' });
    solderLente(dir);
    say(`Suite lente ROUGE sur ${BASE} (${sha.slice(0, 8)}), confirmée à part : ${echecs.join(', ')}. Le train s'arrête.`);
    return { rouge: true };
  };

  /**
   * Le train est-il à l'arrêt (rouge confirmé sur proto/ecrans) ? Si la réparation vient d'être fusionnée, la suite lente
   * repasse aussitôt sur le nouveau sommet : verte, l'arrêt est levé (rend 'reprise' : la file reprend dans l'ordre). Sinon la
   * réparation est lancée ou conclue (surRouge), l'état est dit, l'envoi en cours fini, et rend true : le train s'arrête.
   * Rend false sans arrêt (ou arrêt levé à la main pour ce rouge).
   */
  const arreter = async () => {
    const a = arretTrain(dir);
    if (!a) return false;
    if (a.reparationFusionnee && readLente(dir) && !lenteAbandonnee) {
      say(`Réparation fusionnée : la suite lente repasse sur ${BASE} pour lever l'arrêt.`);
      await suiteLente();
      if (!arretTrain(dir)) {
        say('Arrêt levé : le train reprend la file dans l\'ordre.');
        return 'reprise';
      }
    }
    await surRouge();
    if (!arretTrain(dir)) return false;
    say(`\n${trainStatus(dir)}`);
    await finishEnvoi();
    return true;
  };

  /** Plus rien à reprendre : la note de reprise et la marque d'échec (lue par npm run fusionner) sont effacées. */
  const solderReprise = () => {
    fs.rmSync(retryFile, { force: true });
    const { publication, ...state } = readTrainState(dir);
    if (publication) writeTrainState(dir, state);
  };
  /** Avant toute reprise : une préversion déjà en ligne n'est jamais relancée, et l'état resté faux est réparé. */
  const oublierRepriseFaite = async () => {
    const previous = readJson(retryFile);
    if (!previous?.head) return;
    const subject = gitRun(['log', '-1', '--format=%s', previous.head], main).stdout?.trim() ?? '';
    const version = /^Version ([0-9]\S*)$/.exec(subject)?.[1];
    if (!version || (await published(version, main)) !== true) return;
    solderReprise();
    say(`La ${version} est déjà en ligne : rien à reprendre, la reprise notée est effacée.`);
  };

  /** La fin d'une publication : préversion en ligne, ou échec noté pour la reprise. Rend true si publiée. */
  const settle = (result, lot) => {
    if (result.etapes?.length) say(`Durées de la publication${lot.version ? ` ${lot.version}` : ''} : ${stepsSummary(result)}.`);
    // Reprise d'une version que publier.mjs trouve déjà en ligne (GitHub illisible au moment du plan) : ce n'est pas un échec.
    if (result.code !== 0 && lot.plan.reprendre && /la release v\S+ existe déjà/.test(result.out ?? '')) {
      solderReprise();
      say('Cette préversion était déjà en ligne : rien à reprendre.');
      return true;
    }
    // En ligne et lue par les bornes d'aujourd'hui ; seule la liste des anciennes bornes est en retard, rattrapée par la
    // première publication d'un autre jour : un avertissement, jamais un arrêt (29/12/2026, 0.3.1-essai.100).
    if (result.code === LISTE_EN_RETARD) say(`Avertissement : la ${lot.version ?? 'préversion'} est en ligne et lue par les bornes d'aujourd'hui ; celles installées avant le 28/11/2026 ne la verront qu'à la prochaine publication d'un autre jour (UTC). Le train continue.`);
    else if (result.code !== 0) {
      const head = lot.frozen ?? git(['rev-parse', 'HEAD'], main);
      const interrupted = publicationRetry({ before: lot.verified, head, subject: git(['log', '-1', '--format=%s', head], main), reprendre: lot.plan.reprendre, leger: lot.args[0] === '--leger', out: result.out ?? '' });
      const online = /^Publiée : https?:\/\//m.test(result.out ?? '');
      if (interrupted) writeJson(retryFile, interrupted);
      else if (online) fs.rmSync(retryFile, { force: true });
      // Le commit de la publication en échec : npm run fusionner ne s'en croit concerné que s'il contient sa branche.
      writeTrainState(dir, { ...readTrainState(dir), publication: 'echec', publicationSha: head, publicationVersion: lot.version, publicationEnLigne: online });
      if (online) say(`\nPréversion${lot.version ? ` ${lot.version}` : ''} en ligne, mais le contrôle des bornes a échoué : voir la sortie ci-dessus. Pas de relance sous le même numéro.`);
      else say(`\nPublication${lot.version ? ` de la ${lot.version}` : ''} en échec : voir la sortie ci-dessus. npm run publication-groupee la relance${lot.frozen ? ' (même numéro)' : ' telle quelle'}.`);
      return false;
    }
    fs.rmSync(retryFile, { force: true });
    if (result.totalMs) recordPublication({ version: lot.version, args: lot.args, totalMs: result.totalMs, libereMs: result.libereMs, etapes: result.etapes ?? [] }, dir);
    // Le commit « Version … » est celui de la suite verte plus le numéro : il reste vert, sauf si le
    // lot suivant, vérifié pendant l'envoi, a déjà son propre résultat.
    const sha = lot.frozen ?? git(['rev-parse', 'HEAD'], main);
    const current = readTrainState(dir);
    // La suite lente due sur le commit vérifié l'est maintenant sur son commit « Version … » (même arbre, un numéro de plus) ;
    // le vert ne se reporte que sans suite lente due.
    const due = readLente(dir);
    if (due) {
      if (due.sha === lot.verified) writeJson(path.join(dir, LENTE), { ...due, sha });
    } else if (current.etat !== 'rouge' && (!current.sha || current.sha === lot.verified)) writeTrainState(dir, { etat: 'vert', sha });
    solderReprise();
    if (lot.leger.length) writeJson(legerFile(dir), readJson(legerFile(dir), []).filter((b) => !lot.leger.includes(b)));
    say(`Préversion publiée (${git(['log', '-1', '--format=%s', sha], main)}).`);
    return true;
  };
  /** Attend la fin de l'envoi en cours (s'il y en a un). Rend true s'il a réussi. */
  const finishEnvoi = async () => {
    if (!envoi) return true;
    const current = envoi;
    if (current.waitSaid) say(current.waitSaid);
    const result = await current.done;
    envoi = undefined;
    idle();
    return settle(result, current);
  };

  // Le train prend la main : le PC ne se met pas en veille avant son repos (rendue dans le finally, envoi compris).
  veille.prendre();
  try {
    let tours = 0;
    for (let round = 1; round <= 6; ) {
      if (++tours > 20) {
        say('Train arrêté : trop de tours sans publication (proto/ecrans bouge sans cesse). npm run publication-groupee le relance.');
        break;
      }
      // 0. Un lot a changé l'outillage du train (scripts/) : il se relance avec le nouveau code, entre deux lots, après
      // l'envoi en cours. Les branches en file attendent quelques secondes ; le nouveau train les reprend.
      if (relancer && outillage !== undefined && outillageDe(main) !== outillage) {
        if (!(await finishEnvoi())) return 1;
        say('Outillage du train changé sur proto/ecrans : je me relance avec le nouveau code.');
        relance = true;
        return 0;
      }
      // 1. Attente (2 min au plus) des branches sur le point d'arriver, puis le lot : fusionné dans le candidat, suite
      // complète, et proto/ecrans n'avance que si elle est verte. Pendant un envoi aussi : le dossier principal est
      // rendu, les branches en file n'attendent pas la fin.
      const start = Date.now();
      let last = '';
      let capped = false;
      for (;;) {
        const busy = mainBusy(main);
        const fabrication = lockHolder(path.join(main, 'release', '.fabrication.lock'));
        if (busy && !fabrication && Date.now() - start > OCCUPE_MAX_MS) {
          say(`Train arrêté : ${busy} depuis ${OCCUPE_MAX_MS / 60_000} min. Les branches restent en file ; npm run publication-groupee le relance.`);
          await finishEnvoi();
          return 1;
        }
        const over = Date.now() - start > ATTENTE_MAX_MS;
        const queued = worthWaiting(readQueue(dir));
        if (over && queued.length && !capped) say(`Attente plafonnée à ${ATTENTE_MAX_MS / 60_000} min : départ sans ${queued.map((e) => e.branche).join(', ')}.`);
        capped ||= over;
        const waiting = capped ? [] : queued;
        if (!waiting.length && !busy) break;
        const what = busy ?? waiting.map((e) => `${e.branche} (${e.etape}, fusion prévue vers ${hhmm(e.finPrevue)})`).join(', ');
        if (what !== last) say(`Train : j'attends ${what}.`);
        last = what;
        await pause(10_000);
      }
      let integration;
      try {
        // La dette de suite lente ne grossit pas sans fin : après LOTS_SANS_LENTE_MAX lots, elle passe avant le lot suivant
        // (le lot précédent est déjà parti en préversion, elle tourne pendant son envoi).
        // Jamais avant la publication d'un lot déjà avancé : la préversion part d'abord.
        if (!lenteAbandonnee && !arretTrain(dir) && (readLente(dir)?.lots ?? 0) >= LOTS_SANS_LENTE_MAX && !(publier && pendingCommits(main) > 0)) await suiteLente();
        integration = await integrate();
      } catch (error) {
        say(`Train arrêté : ${error.message}. Les branches restent en file ; npm run publication-groupee le relance.`);
        await finishEnvoi();
        return 1;
      }
      if (integration.arret) {
        await finishEnvoi();
        return 1;
      }
      // Rouge confirmé sur proto/ecrans (déjà présent sans le lot, suite lente) : arrêt, réparation, ou reprise après elle.
      try {
        const arret = await arreter();
        if (arret === 'reprise') continue;
        if (arret) return 1;
      } catch (error) {
        say(`Train arrêté : ${error.message}. npm run publication-groupee le relance.`);
        await finishEnvoi();
        return 1;
      }
      if (!publier) {
        // Sans publication, rien ne passe avant la suite lente : elle se fait ici, puis le train s'arrête.
        if (readLente(dir) && !lenteAbandonnee) await suiteLente();
        if (arretTrain(dir)) await surRouge();
        say('Fusions et suite faites ; publication non demandée (--sans-publier).');
        return (await finishEnvoi()) && readTrainState(dir).etat !== 'rouge' ? 0 : 1;
      }
      // Pendant un envoi, la reprise notée peut être celle qu'il est en train de faire : elle ne compte pas.
      if (!envoi) await oublierRepriseFaite();
      const pending = pendingCommits(main);
      const previous = readJson(retryFile);
      const before = git(['rev-parse', 'HEAD'], main);
      const retry = !envoi && previous?.head === before;
      const leger = readJson(legerFile(dir), []);
      const plan = publicationPlan({ pending, retry, leger: leger.length > 0 || (retry && previous.leger) });
      if (!plan) {
        // Rien à publier : la suite lente due passe maintenant, pendant l'envoi en cours s'il y en a un (jamais un envoi
        // déjà fini et resté ouvert : sa session attend sa fin avant de savoir que la préversion est en ligne).
        if (readLente(dir) && !lenteAbandonnee) {
          if (envoi?.fini) {
            if (!(await finishEnvoi())) return 1;
            continue;
          }
          try {
            await suiteLente();
            // Rouge : le train s'arrête ici et lance la réparation (pas de nouveau tour).
            if ((await arreter()) === true) return 1;
          } catch (error) {
            say(`Train arrêté : ${error.message}. npm run publication-groupee le relance.`);
            await finishEnvoi();
            return 1;
          }
          continue;
        }
        if (envoi) {
          // Rien de neuf pour l'instant : la fin de l'envoi, puis un dernier regard sur la file. Plus rien à vérifier
          // d'ici là : la place du train va aux branches (il en reprendra une pour le prochain lot).
          placeTrain.rendre();
          if (!(await finishEnvoi())) return 1;
          continue;
        }
        say(round === 1 ? 'Rien de neuf sur proto/ecrans depuis la dernière préversion : rien à publier.' : 'Plus rien de neuf : train terminé.');
        return 0;
      }
      // 2. Le commit à publier a passé la porte (un lot avancé par le train : la suite lente est due sur lui, après la
      // publication) ou la suite lente (vert). Un commit venu d'ailleurs (direct sur proto/ecrans) passe la porte ici.
      const state = readTrainState(dir);
      const due = readLente(dir);
      // Le commit « Version … » d'une publication interrompue a l'arbre vérifié de son parent : il est couvert comme lui.
      const parent = /^Version [0-9]/.test(git(['log', '-1', '--format=%s', before], main)) ? git(['rev-parse', `${before}~1`], main) : before;
      if ((state.etat === 'vert' && [before, parent].includes(state.sha)) || [before, parent].includes(due?.sha)) {
        say(due && [before, parent].includes(due.sha) ? 'Porte déjà passée sur ce commit (la suite lente passe après la publication).' : 'Suite complète déjà verte sur ce commit.');
      } else {
        const certified = certifiedBy(main, dir, before);
        const chemin = { chemin: certified ? PORTE_CERTIFIEE : PORTE };
        const expected = expectedSuiteMs(readDurations(dir), undefined, chemin);
        setState('publication', 'verification', { finPrevue: new Date(Date.now() + expected).toISOString(), envoi: envoiOuvert() });
        if (certified) say(`Arbre déjà certifié vert par ${certified.branche} (${certified.head.slice(0, 8)}, tous les tests rapides passés) : tests rapides sautés.`);
        say(`Porte rapide${certified ? ' sans tests rapides' : ''} sur ${BASE} (${before.slice(0, 8)}, ${pending} commit(s) à publier), fin prévue vers ${hhmm(Date.now() + expected)}${envoi ? `, pendant l'envoi de la ${envoi.version}` : ''}.`);
        const result = await verify({ cwd: main, say, complete: true, train: true, testsRapides: !certified, lents: false, garde: placeTrain });
        if (!result.ok) {
          const since = depuisDernierVert(state);
          const { suspects, certain, ...marque } = await suspectsFor(result.failures, main, dir, since);
          writeTrainState(dir, { etat: 'rouge', sha: before, echecs: result.failures, suspects, suspectsCertains: certain, ...marque, dernierVert: since, bloque: true, origine: 'porte' });
          await surRouge();
          say(`\n${trainStatus(dir)}`);
          await finishEnvoi();
          return 1;
        }
        noterLente(dir, before);
      }
      // 3. Publication, en série : l'envoi précédent d'abord. Sa fin change ce qu'il reste à faire (reprise soldée,
      // publication légère faite) : le plan est recalculé, jamais gardé d'avant elle.
      if (envoi) {
        envoi.waitSaid = `Vérification faite ; j'attends la fin de l'envoi de la ${envoi.version} avant de publier ce lot.`;
        if (!(await finishEnvoi())) return 1;
        continue;
      }
      // Jamais un commit non vérifié : le dossier principal n'a pas bougé depuis la vérification.
      const head = git(['rev-parse', 'HEAD'], main);
      if (head !== before) {
        say(`${BASE} a bougé pendant la vérification (${before.slice(0, 8)} -> ${head.slice(0, 8)}) : nouvelle vérification avant de publier.`);
        continue;
      }
      round++;
      const { libereMs, totalMs } = expectedPublicationMs(readDurations(dir));
      setState('publication', 'fabrication', { finPrevue: new Date(Date.now() + libereMs).toISOString() });
      say(`Publication : ${pending} commit(s) de ${BASE}${leger.length ? ` ; publication légère demandée par ${leger.join(', ')}` : ''}, dossier principal rendu vers ${hhmm(Date.now() + libereMs)}, préversion en ligne vers ${hhmm(Date.now() + totalMs)}.`);
      if (plan.reprendre) say('Reprise de la préversion interrompue, sans changer son numéro.');
      const launch = async (args) => {
        const started = publish(main, args, { say, write, validate: (frozen) => unverifiedProblem(main, before, frozen) });
        const freed = await started.freed;
        return freed ? { freed, done: started.done, args } : { result: await started.done, args };
      };
      let run = await launch(plan.args);
      if (run.result && run.result.code !== 0 && run.args[0] === '--rapide' && /le socle a changé/.test(run.result.out)) {
        say('Le socle a changé : reprise en publication légère (installeurs refaits).');
        run = await launch(publicationPlan({ pending, retry, leger: true }).args);
      }
      const lot = { verified: before, plan, args: run.args, leger };
      if (run.result) {
        if (!settle(run.result, lot)) return 1;
        continue;
      }
      // 4. Envoi en parallèle : le dossier principal est rendu, le tour suivant commence.
      const envoiMs = Math.max(60_000, totalMs - libereMs);
      envoi = { ...lot, ...run.freed, done: run.done, finPrevue: new Date(Date.now() + envoiMs).toISOString(), fini: false };
      const ouvert = envoi;
      // Fin de l'envoi : le verrou le dit aussitôt (envoiFini), lu par fusionner.mjs. Le 28/12/2026, la 0.3.1-essai.83 était
      // en ligne à 00 h 24, et le fusionner de ses branches attendait encore à 00 h 47 la fin du lot suivant (jusqu'à 2 h).
      const finEnvoi = (ok) => {
        ouvert.fini = true;
        const verrou = readJson(leaderFile, {});
        if (verrou.pid !== process.pid) return;
        writeJson(leaderFile, { ...verrou, envoi: verrou.envoi === ouvert.version ? undefined : verrou.envoi, envoiFini: { version: ouvert.version, ok, fin: new Date().toISOString() } });
        if (ok) say(`Envoi fini : la ${ouvert.version} est en ligne (bilan de la publication au prochain lot).`);
      };
      run.done.then((r) => finEnvoi(r?.code === 0), () => finEnvoi(false));
      idle();
      say(`Dossier principal rendu : envoi de la ${envoi.version} sur GitHub (fin prévue vers ${hhmm(Date.now() + envoiMs)}) ; les branches en file sont fusionnées pendant ce temps.`);
    }
    return (await finishEnvoi()) ? 0 : 1;
  } finally {
    // À la relance, la place passe au nouveau train (plus bas), jamais rendue entre les deux.
    if (!relance) placeTrain.rendre();
    jetonsRecherche?.rendre();
    // Jamais de publier.mjs laissé sans lecteur : sa sortie coupée arrêterait l'envoi.
    if (envoi) await envoi.done.catch(() => undefined);
    veille.rendre();
    release();
    // Après la libération du verrou : le nouveau train le prend aussitôt (sinon il croirait le train déjà lancé).
    if (relance) {
      const annoncee = placeTrain.annoncer();
      try {
        const pid = relancer(publier ? [] : ['--sans-publier']);
        const passee = annoncee && placeTrain.passer(pid);
        say(`Nouveau train lancé (processus ${pid ?? '?'})${passee ? ', ma place de vérification lui est passée' : ''}.`);
      } catch (error) {
        say(`Relance du train impossible (${error.message}) : la prochaine fusion le relancera (npm run publication-groupee).`);
      } finally {
        // Relance impossible : pas de nouveau train pour la reprendre, rendue.
        placeTrain.passer(undefined);
      }
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Journal commun : le train tourne souvent détaché, sans console visible.
  const journal = path.join(coordinationDir(), JOURNAL);
  const write = (d) => {
    process.stdout.write(d);
    try {
      fs.appendFileSync(journal, d);
    } catch {
      // Journal indisponible : la sortie reste à l'écran.
    }
  };
  const say = (text) => write(`[${new Date().toLocaleTimeString('fr-FR')}] ${text}\n`);
  // Suite et publication héritent de ce PATH, même si le train vient d'une session lancée depuis Git Bash.
  outilsWindowsEnTete();
  // Les séries de tests du train passent avant celles des branches (jetons-tests.mjs) : ce processus seul, pas ses fils.
  process.env[TRAIN_PID] = String(process.pid);
  try {
    // Le journal garde les derniers tours seulement.
    if (fs.statSync(journal).size > 2_000_000) fs.writeFileSync(journal, fs.readFileSync(journal, 'utf8').slice(-500_000));
  } catch {
    // Pas encore de journal.
  }
  say(`--- Train lancé (processus ${process.pid}${process.argv.includes('--train') ? ', détaché' : ''}).`);
  const code = await publishGrouped({ say, write, publier: !process.argv.includes('--sans-publier') });
  say(`--- Train terminé (code ${code}).`);
  process.exit(code);
}
