// Réparation automatique d'un rouge du train de fusion (scripts/publication-groupee.mjs).
//
// Un échec CONFIRMÉ sur proto/ecrans (porte du lot ou suite lente, tombé aussi à la relance à part) met le train à
// l'ARRÊT : plus aucune fusion ni préversion tant que ce n'est pas vert, sauf la branche de réparation, qui passe seule.
// Le train lance lui-même la réparation : un superviseur détaché (ce script, --superviser) crée un worktree depuis
// proto/ecrans, y lance une session Claude Code en arrière-plan (claude -p, Sonnet, effort medium, plafond de coût,
// permissions limitées), puis confie la branche au train (npm run fusionner). Dès qu'elle est fusionnée, la suite lente
// repasse sur le nouveau sommet : verte, l'arrêt est levé et le train reprend la file dans l'ordre.
//
// Une seule réparation à la fois : pas de seconde pour le même rouge, aucune si une réparation manuelle est déclarée
// (reparation-manuelle.json). Échec, délai (DELAI_REPARATION_MS) ou plafond dépassé : le train RESTE arrêté, sans
// nouvel essai, le dit en tête de chaque npm run fusionner, et le mainteneur est prévenu (notification au début et à la fin).
//
//   npm run reparation                              où en est l'arrêt du train et sa réparation
//   npm run reparation -- --manuelle <branche> [raison]   une réparation menée à la main : le train n'en lance pas
//   npm run reparation -- --fin-manuelle            retire ce marqueur
//   npm run reparation -- --lever                   lève l'arrêt à la main (le rouge reste affiché, la finale l'attend)
//   npm run reparation -- --relancer                après un abandon : relance une réparation automatique
//
// Fichiers (.git/coordination) : reparation.json (la réparation automatique), reparation-manuelle.json (le marqueur),
// train-etat.json (le rouge, lu ; `arretLeve` posé par --lever). Journal de la session : tmp/reparation-*.txt (et .jsonl)
// du dossier principal ; une ligne par étape dans train.txt.
//
// Pourquoi (11/12/2026) : une suite lente rouge laissait partir les préversions ; le rouge restait des heures sans
// personne pour le corriger, et chaque lot s'empilait dessus.

import { spawn, spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE, FICHIER_REPARATION, FICHIER_REPARATION_MANUELLE, alive, coordinationDir, detacher, expectedSuiteMs, git, mainDir, notifierWindows,
  readDurations, readFlaky, readJson, writeJson,
} from './coordination.mjs';
import { SANS_TESTS_RAPIDES } from './avant-fusion.mjs';
import { tempsEveilMs } from './eveil.mjs';
import { installer as installerDependances } from './dependances.mjs';

export const REPARATION = FICHIER_REPARATION;
export const REPARATION_MANUELLE = FICHIER_REPARATION_MANUELLE;
const STATE = 'train-etat.json';
const JOURNAL = 'train.txt';
/** Au-delà, la réparation est abandonnée et le train reste arrêté. */
export const DELAI_REPARATION_MS = 2 * 3600_000;
/** Plafond de coût de la session Claude, tous tours confondus (--max-budget-usd). */
export const BUDGET_REPARATION_USD = 15;
/** Tours de la session (le premier, puis une reprise par fusion refusée ou travail non commité). */
export const TOURS_REPARATION = 3;
/** Durée prévue d'une réparation, pour l'heure de reprise annoncée aux sessions en file. */
export const DUREE_REPARATION_PREVUE_MS = 45 * 60_000;
/** Le train ne conclut au délai dépassé qu'après cette marge (le superviseur s'arrête lui-même à la limite). */
const MARGE_MS = 10 * 60_000;
/**
 * Réparation sans limite en temps d'éveil (lancée par une version antérieure, ou hors de Windows), superviseur vivant :
 * c'est lui qui juge son délai, temps de veille du poste déduit ; le train ne le tient pour figé qu'au-delà de cette
 * marge. Au réveil, le train passe souvent avant que le superviseur ait repoussé sa limite.
 */
const MARGE_SUPERVISEUR_VIVANT_MS = 24 * 3600_000;
/**
 * Un saut d'horloge de plus que ce délai entre deux battements du superviseur (toutes les 15 s) : le poste dormait, la
 * limite est repoussée d'autant. Le 24/12/2026, une veille de 18:18 à 02:49 a fait abandonner au réveil une réparation
 * qui avait son correctif : le train est resté arrêté toute la nuit.
 */
export const SAUT_VEILLE_MS = 2 * 60_000;
/** Un superviseur sans numéro de processus après ce délai n'a pas démarré. */
const DEMARRAGE_MAX_MS = 2 * 60_000;

const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const iso = (ms = Date.now()) => new Date(ms).toISOString();

/** La clé d'un rouge : ses fichiers en échec (noms seuls, triés). Même clé = même rouge. */
export function cleRouge(echecs = []) {
  return [...new Set(echecs.map((f) => path.basename(String(f))))].sort().join('|');
}

export function readReparation(dir) {
  return readJson(path.join(dir, REPARATION));
}

export function writeReparation(dir, rep) {
  writeJson(path.join(dir, REPARATION), rep);
}

/** Met à jour la réparation `id` (jamais une autre, plus récente). `si` : seulement depuis ces états. */
export function majReparation(dir, id, patch, { si } = {}) {
  const rep = readReparation(dir);
  if (!rep || rep.id !== id || (si && !si.includes(rep.etat))) return false;
  writeReparation(dir, { ...rep, ...patch });
  return true;
}

export function readManuelle(dir) {
  const m = readJson(path.join(dir, REPARATION_MANUELLE));
  return m?.branche ? m : undefined;
}

export function declarerManuelle(dir, { branche, raison } = {}) {
  writeJson(path.join(dir, REPARATION_MANUELLE), { branche, ...(raison ? { raison } : {}), depuis: iso() });
}

export function retirerManuelle(dir) {
  fs.rmSync(path.join(dir, REPARATION_MANUELLE), { force: true });
}

function readEtat(dir) {
  return readJson(path.join(dir, STATE), {});
}

/** Une ligne dans le journal du train (train.txt), pour ce qui ne passe pas par le `say` du train. */
export function noterJournal(dir, text) {
  try {
    fs.appendFileSync(path.join(dir, JOURNAL), `[${new Date().toLocaleTimeString('fr-FR')}] ${text}\n`);
  } catch {
    // Journal indisponible : rien de plus.
  }
}

/**
 * Le train est-il à l'arrêt ? Rend undefined, ou { etat, reparation, manuelle, permises, reparationFusionnee } : `permises`,
 * les branches qui passent quand même (la réparation automatique en cours, la réparation manuelle déclarée).
 * Un rouge écrit avant ce mécanisme avec `bloque: false` (il ne bloquait que la version finale) n'arrête rien, ni un
 * rouge dont le mainteneur a levé l'arrêt (`arretLeve`).
 */
export function arretTrain(dir) {
  const etat = readEtat(dir);
  if (etat.etat !== 'rouge' || etat.bloque === false || etat.arretLeve) return undefined;
  const reparation = readReparation(dir);
  const manuelle = readManuelle(dir);
  const permises = [];
  if (reparation?.branche && ['en-cours', 'fusionnee'].includes(reparation.etat)) permises.push(reparation.branche);
  if (manuelle) permises.push(manuelle.branche);
  return { etat, reparation, manuelle, permises, reparationFusionnee: reparation?.etat === 'fusionnee' || Boolean(manuelle?.fusionnee) };
}

/**
 * Que faire d'un rouge, d'après la réparation connue (pure, testée) :
 *   echec    : la réparation fusionnée n'a pas rendu le vert, délai dépassé, ou superviseur disparu
 *   attendre : une réparation est en cours
 *   manuelle : une réparation manuelle est déclarée, rien n'est lancé
 *   abandon  : la dernière réparation a échoué ; aucune relance tant que l'épisode n'est pas clos (vert, --relancer)
 *   levee    : le mainteneur a levé l'arrêt pour ce même rouge
 *   lancer   : lancer une réparation
 */
export function decisionReparation({ etat, rep, manuelle, now = Date.now(), vivant = alive, eveil = tempsEveilMs() }) {
  if (rep?.etat === 'fusionnee') return { decision: 'echec', raison: `${rep.branche} est fusionnée mais ${BASE} reste rouge (${(etat.echecs ?? []).join(', ')})` };
  if (rep?.etat === 'en-cours') {
    // Limite en temps d'éveil (veille du poste non comptée) : juste, que le superviseur vive ou non. Sans elle (réparation
    // lancée par une version antérieure, ou hors de Windows), en temps du mur, avec une marge large si le superviseur vit.
    const depasse = Number.isFinite(rep.limiteEveil) && Number.isFinite(eveil)
      ? eveil > rep.limiteEveil + MARGE_MS
      : now > Date.parse(rep.limite) + (rep.pid && vivant(rep.pid) ? MARGE_SUPERVISEUR_VIVANT_MS : MARGE_MS);
    if (depasse) return { decision: 'echec', raison: `délai de ${DELAI_REPARATION_MS / 3600_000} h dépassé` };
    if (rep.pid ? !vivant(rep.pid) : now - Date.parse(rep.debut) > DEMARRAGE_MAX_MS) return { decision: 'echec', raison: 'le superviseur de la réparation s\'est arrêté sans conclure' };
    return { decision: 'attendre' };
  }
  if (manuelle) return { decision: 'manuelle' };
  if (rep?.etat === 'echec') return { decision: 'abandon' };
  if (rep?.etat === 'levee' && rep.cle === cleRouge(etat.echecs)) return { decision: 'levee' };
  return { decision: 'lancer' };
}

/**
 * La fin d'une réparation automatique (idempotente : seulement depuis en-cours ou fusionnée) : une ligne au journal du
 * train, et le mainteneur prévenu d'une réussite ou d'un abandon.
 */
export function terminer(dir, etatFinal, raison, { say, notifier = notifierMainteneur } = {}) {
  const rep = readReparation(dir);
  if (!rep || !['en-cours', 'fusionnee'].includes(rep.etat)) return false;
  writeReparation(dir, { ...rep, etat: etatFinal, raison, fin: iso() });
  const dire = say ?? ((t) => noterJournal(dir, t));
  if (etatFinal === 'reussie') {
    dire(`Réparation réussie : ${rep.branche} est fusionnée et ${BASE} est vert (${raison}). L'arrêt est levé, le train reprend la file.`);
    notifier('Cyber Pinball : réparation réussie', `${rep.branche} a corrigé ${rep.echecs.join(', ')}. Le train reprend.`);
  } else if (etatFinal === 'echec') {
    dire(`Réparation ABANDONNÉE (${raison}) : le train reste arrêté, sans nouvel essai. Journal : ${rep.journal}. Pour le mainteneur : npm run reparation (état et commandes).`);
    notifier('Cyber Pinball : réparation abandonnée', `${raison}. Le train reste arrêté : npm run reparation.`);
  } else dire(`Réparation ${rep.branche} close (${raison}).`);
  return true;
}

/** proto/ecrans est vert : l'épisode est clos (réparation réussie, abandon ou levée soldés, marqueur manuel retiré). */
export function surVert(dir, { say, notifier = notifierMainteneur } = {}) {
  const dire = say ?? ((t) => noterJournal(dir, t));
  const rep = readReparation(dir);
  if (rep?.etat === 'fusionnee') terminer(dir, 'reussie', `suite lente verte sur ${BASE}`, { say, notifier });
  else if (rep?.etat === 'en-cours') terminer(dir, 'close', 'le vert est revenu sans elle', { say, notifier });
  else if (rep && ['echec', 'levee'].includes(rep.etat)) writeReparation(dir, { ...rep, etat: 'close', fin: iso() });
  const manuelle = readManuelle(dir);
  if (manuelle) {
    retirerManuelle(dir);
    dire(`Réparation manuelle ${manuelle.branche} : ${BASE} est vert, le marqueur est retiré.`);
  }
}

/** Après une avance de proto/ecrans : la réparation (automatique ou manuelle) fait-elle partie du lot ? */
export function marquerFusionnees(dir, branches, sha) {
  const rep = readReparation(dir);
  if (rep?.etat === 'en-cours' && branches.includes(rep.branche)) writeReparation(dir, { ...rep, etat: 'fusionnee', fusionneeLe: iso(), sha });
  const manuelle = readManuelle(dir);
  if (manuelle && branches.includes(manuelle.branche)) writeJson(path.join(dir, REPARATION_MANUELLE), { ...manuelle, fusionnee: sha });
}

/**
 * Le train vient de trouver (ou retrouve) proto/ecrans rouge et à l'arrêt : il lance la réparation s'il le faut, une
 * seule à la fois, et conclut celles qui ont échoué. Rend la décision prise (undefined sans arrêt).
 * `lancer` (essais) : lance le superviseur et rend son processus ; `notifier` : prévient le mainteneur.
 */
export async function reagirAuRouge({ main, dir, say, lancer = lancerSuperviseur, notifier = notifierMainteneur, now = Date.now(), vivant = alive } = {}) {
  const etat = readEtat(dir);
  if (etat.etat !== 'rouge' || etat.bloque === false || etat.arretLeve) return undefined;
  const dire = say ?? ((t) => noterJournal(dir, t));
  const manuelle = readManuelle(dir);
  if (manuelle?.fusionnee) {
    const { fusionnee, ...reste } = manuelle;
    writeJson(path.join(dir, REPARATION_MANUELLE), reste);
    dire(`Réparation manuelle ${manuelle.branche} fusionnée (${String(fusionnee).slice(0, 8)}), mais ${BASE} reste rouge : le train reste arrêté.`);
  }
  const rep = readReparation(dir);
  const { decision, raison } = decisionReparation({ etat, rep, manuelle, now, vivant });
  if (decision === 'echec') terminer(dir, 'echec', raison, { say, notifier });
  else if (decision === 'levee') writeJson(path.join(dir, STATE), { ...etat, arretLeve: true });
  else if (decision === 'lancer') return demarrer({ main, dir, etat, lancer, notifier, dire, now });
  return decision;
}

function brancheExiste(main, branche) {
  return spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branche}`], { cwd: main, windowsHide: true }).status === 0;
}

async function demarrer({ main, dir, etat, lancer, notifier, dire, now }) {
  const racine = `claude/reparation-${String(etat.sha ?? 'inconnu').slice(0, 8)}`;
  let branche = racine;
  for (let i = 2; brancheExiste(main, branche); i++) branche = `${racine}-${i}`;
  const id = branche.replace(/^claude\//, '');
  git(['branch', branche, BASE], main);
  const echecs = (etat.echecs ?? []).map((f) => path.basename(String(f)));
  // La même limite en temps d'éveil du poste : le train la juge sans compter une veille (decisionReparation).
  const eveil = tempsEveilMs();
  const rep = {
    ...(Number.isFinite(eveil) ? { limiteEveil: eveil + DELAI_REPARATION_MS } : {}),
    mode: 'auto', etat: 'en-cours', id, branche, cle: cleRouge(echecs), echecs, sha: etat.sha, origine: etat.origine ?? 'porte',
    suspects: etat.suspects ?? [], suspectsCertains: Boolean(etat.suspectsCertains), instableConnu: Boolean(etat.instableConnu), dejaInstable: Boolean(etat.dejaInstable),
    debut: iso(now), limite: iso(now + DELAI_REPARATION_MS), budgetUsd: BUDGET_REPARATION_USD, journal: path.join(main, 'tmp', `${id}.txt`),
  };
  writeReparation(dir, rep);
  let pid;
  try {
    pid = await lancer({ main, dir, rep });
  } catch (error) {
    terminer(dir, 'echec', `superviseur non lancé : ${error.message}`, { say: dire, notifier });
    return 'echec';
  }
  if (pid) majReparation(dir, id, { pid }, { si: ['en-cours'] });
  dire(`Réparation automatique lancée : ${branche} (session Claude Sonnet en arrière-plan, superviseur ${pid ?? '?'}, plafond ${BUDGET_REPARATION_USD} $, abandon à ${hhmm(rep.limite)}). Journal : ${rep.journal}.`);
  notifier('Cyber Pinball : réparation lancée', `${echecs.join(', ')} rouge sur ${BASE} : le train est arrêté, une session Claude répare (${branche}).`);
  return 'lancer';
}

/** Lance le superviseur détaché (le script du dossier principal s'il existe, sinon celui-ci). Jamais pendant les tests. */
export function lancerSuperviseur({ main, dir }) {
  if (process.env.NODE_TEST_CONTEXT) throw new Error('lancement réel interdit pendant les tests');
  const fromMain = path.join(main, 'scripts', 'reparation.mjs');
  const script = fs.existsSync(fromMain) ? fromMain : fileURLToPath(import.meta.url);
  return detacher([script, '--superviser'], { cwd: main, dir, tag: 'reparation-lancement' });
}

/** Une notification Windows au mainteneur (début et fin d'une réparation seulement). Jamais pendant les tests. */
export function notifierMainteneur(titre, texte) {
  notifierWindows(titre, texte);
}

// ---------------------------------------------------------------- ce que voient les sessions

/** L'heure de reprise estimée : fin prévue de la réparation, plus une suite lente. */
export function repriseEstimee(dir, now = Date.now()) {
  const rep = readReparation(dir);
  const lente = expectedSuiteMs(readDurations(dir), undefined, { chemin: SANS_TESTS_RAPIDES });
  const finReparation = rep?.etat === 'en-cours' ? Math.min(Date.parse(rep.limite), Math.max(now, Date.parse(rep.debut) + DUREE_REPARATION_PREVUE_MS)) : now;
  return finReparation + lente;
}

/** Ce qu'une session doit savoir de l'arrêt du train, ou undefined. */
export function arretStatus(dir = coordinationDir(), now = Date.now()) {
  const a = arretTrain(dir);
  if (!a) return undefined;
  const { etat, reparation: rep, manuelle } = a;
  const quoi = etat.origine === 'lente' ? 'la suite lente complète' : 'la porte rapide';
  const suspects = etat.instableConnu
    ? ` Instable connu, probablement sans lien avec les branches récentes${etat.suspects?.length ? ` (${etat.suspects.join(', ')})` : ''}.`
    : etat.dejaInstable && etat.suspects?.length ? ` Branche(s) possibles : ${etat.suspects.join(', ')}, qui touchent ce test (déjà instable par le passé, mais retombé seul ici).`
    : etat.suspects?.length ? ` Branche(s) ${etat.suspectsCertains ? 'en cause' : 'possibles'} : ${etat.suspects.join(', ')}.` : '';
  const tete = `ARRÊT DU TRAIN : ${quoi} est rouge sur ${BASE} depuis ${hhmm(etat.date)} (commit ${String(etat.sha).slice(0, 8)}) : ${(etat.echecs ?? []).join(', ')}.${suspects} Plus aucune fusion ni préversion tant que ce n'est pas vert, sauf la branche de réparation, qui passe en premier.`;
  let suite;
  if (manuelle) suite = `Réparation manuelle en cours (${manuelle.branche}${manuelle.raison ? `, ${manuelle.raison}` : ''}, déclarée à ${hhmm(manuelle.depuis)}) : le train la fusionne seule, repasse la suite lente, puis reprend la file.`;
  else if (rep?.etat === 'en-cours') suite = `Réparation automatique en cours (${rep.branche}, session Claude en arrière-plan, abandon au plus tard à ${hhmm(rep.limite)}) ; reprise estimée vers ${hhmm(repriseEstimee(dir, now))}.`;
  else if (rep?.etat === 'fusionnee') suite = `La réparation ${rep.branche} est fusionnée : la suite lente repasse sur ${BASE} pour lever l'arrêt (reprise estimée vers ${hhmm(repriseEstimee(dir, now))}).`;
  else if (rep?.etat === 'echec') suite = `La réparation automatique a ÉCHOUÉ (${rep.raison ?? '?'}) : le train reste arrêté, sans nouvel essai. Pour le mainteneur : npm run reparation -- --manuelle <branche> (réparation à la main), --relancer (nouvel essai automatique) ou --lever (lever l'arrêt).`;
  else suite = 'La réparation automatique va être lancée par le train.';
  return `${tete} ${suite} Les branches en file attendent et repartiront seules. État : npm run reparation ; journal : .git/coordination/train.txt.`;
}

// ---------------------------------------------------------------- le brief de la session réparatrice

/** Une ligne de bruit (Chromium, Electron) dans une sortie de test. */
const BRUIT = /\[\d+:\d+:\d{4}\/\d{6}\.\d{3}:[A-Z]+:|^\s*(duration_ms|type):|^\s*---\s*$/;

/**
 * Les blocs « not ok » d'une sortie TAP, sans le bruit : du « not ok » à la fin de son rapport (« ... ») ou au test
 * suivant, `lignes` lignes au plus chacun.
 */
export function extraireEchecs(texte, { lignes = 30 } = {}) {
  const blocs = [];
  let bloc;
  for (const ligne of String(texte ?? '').split(/\r?\n/)) {
    if (/^\s*not ok \d+/.test(ligne)) {
      bloc = [ligne.trim()];
      blocs.push(bloc);
      continue;
    }
    if (!bloc) continue;
    if (/^\s*(ok|not ok) \d+/.test(ligne) || /^\s*\.\.\.\s*$/.test(ligne) || /^\d+\.\.\d+/.test(ligne)) {
      bloc = undefined;
      continue;
    }
    if (!BRUIT.test(ligne) && ligne.trim() && bloc.length < lignes) bloc.push(ligne.replace(/\s+$/, ''));
  }
  return blocs.map((b) => b.join('\n'));
}

/** Les extraits d'erreur des dernières relances du candidat du train (tmp/ du worktree train-candidat), dédoublonnés. */
export function lireExtraits(main, { max = 8000 } = {}) {
  const tmp = path.join(main, '.claude', 'worktrees', 'train-candidat', 'tmp');
  let noms = [];
  try {
    noms = fs.readdirSync(tmp).filter((n) => n === 'avant-fusion-relance.txt' || /^recherche-\d+\.txt$/.test(n) || n === 'avant-fusion.txt');
  } catch {
    return '';
  }
  const vus = new Set();
  const sortie = [];
  for (const n of noms.sort((a, b) => (a === 'avant-fusion.txt') - (b === 'avant-fusion.txt'))) {
    let texte = '';
    try {
      texte = fs.readFileSync(path.join(tmp, n), 'utf8');
    } catch {
      continue;
    }
    for (const b of extraireEchecs(texte)) {
      const titre = b.split('\n')[0].replace(/^not ok \d+ - /, '');
      if (vus.has(titre)) continue;
      vus.add(titre);
      sortie.push(`[${n}]\n${b}`);
    }
  }
  return sortie.join('\n\n').slice(0, max);
}

/** Le brief de la session réparatrice (pur, testé). */
export function construireBrief({ rep, flaky = {}, extraits = '' }) {
  const motif = (t) => t.replace(/\.test\.(c|m)?[jt]s$/, '');
  const histo = rep.echecs.map((t) => {
    const e = flaky[t];
    return e ? `- ${t} : tombé puis passé seul ${e.fois} fois (dernière fois ${e.dernier}${e.branche ? `, pendant ${e.branche}` : ''}).` : `- ${t} : aucun historique d'instabilité.`;
  });
  const suspects = rep.instableConnu
    ? `Instable connu : probablement sans lien avec les branches récentes${rep.suspects.length ? ` (${rep.suspects.join(', ')})` : ''}.`
    : rep.dejaInstable && rep.suspects.length ? `Possibles : ${rep.suspects.join(', ')} (fusions depuis le dernier vert, qui touchent ce test). Il est déjà tombé puis passé seul à de nombreuses reprises, mais il est retombé seul : regarde d'abord ce que ces branches y ont changé. Le sous-test en échec n'est pas forcément celui qui est instable d'habitude.`
    : rep.suspects.length ? `${rep.suspectsCertains ? 'En cause' : 'Possibles'} : ${rep.suspects.join(', ')} (fusions depuis le dernier vert).` : 'Aucune désignée.';
  return [
    `# Réparation automatique du train de fusion (${rep.branche})`,
    '',
    `Le train de fusion de Cyber Pinball est à l'ARRÊT : ${rep.origine === 'lente' ? 'la suite lente complète' : 'la porte rapide'} est rouge sur ${BASE} (commit ${String(rep.sha).slice(0, 8)}), échec confirmé à la relance à part, un fichier à la fois. Plus aucune fusion ni préversion ne part avant ta correction. Tu travailles dans ce worktree, sur la branche ${rep.branche}, créée depuis ${BASE}.`,
    '',
    '## Tests en échec',
    ...rep.echecs.map((t) => `- ${t} (reproduire : npm run verifier -- ${motif(t)})`),
    '',
    '## Branches soupçonnées',
    suspects,
    '',
    '## Historique d\'instabilité (.git/coordination/instables.json)',
    ...histo,
    '',
    '## Extraits d\'erreur (dernières relances dans le candidat du train)',
    '```text',
    extraits || '(aucun extrait lisible : reproduis le test pour voir l\'erreur)',
    '```',
    '',
    '## Ce qu\'on attend de toi',
    '1. Applique la méthode du CLAUDE.md du projet (chargé d\'office), en particulier : corriger la CLASSE de problème, pas le cas. Allonger un délai ou relâcher une tolérance seuls ne sont pas une correction : trouve le mécanisme qui fait tomber le test (charge, ordre, état partagé, dépendance au temps) et corrige-le pour tous les cas semblables, avec de quoi le détecter à l\'avenir.',
    '2. Reproduis avec npm run verifier -- <motif> (en arrière-plan si c\'est long), corrige, puis repasse le test plusieurs fois et npm run controles.',
    '   Ne finis jamais ton tour pendant qu\'une commande tourne : tu es une session non interactive, personne ne te relancera à sa fin. Une commande en arrière-plan s\'attend dans le même tour (lecture de sa sortie à sa notification), et ta branche passe avant les autres pour les jetons de tests.',
    '3. Commite tout sur cette branche (git add, git commit ; message en français). Une note changements/<branche>.md (FR + EN) seulement si un joueur peut voir la différence ; pour des tests ou de l\'outillage, aucune.',
    '4. Ne lance PAS npm run fusionner : le superviseur de la réparation le fait après toi et te dira s\'il échoue.',
    '',
    '## Interdits',
    '- git push, toute publication (publier, envoyer, publication-groupee), GARDE_PUBLICATION=off, --no-verify.',
    '- Toucher CHANGELOG.md ou le numéro de version de package.json ; sortir de ce worktree (ni le dossier principal ni un autre worktree).',
    '- Navigateur et réseau ; Grep et Glob toujours avec un path explicite (sans path, ils parcourent tout le disque).',
    '',
    '## Fin attendue',
    'Tout est commité, puis un résumé en français : la cause, la correction, les vérifications passées. Si tu ne trouves pas de correction sûre : ne commite rien et explique pourquoi.',
  ].join('\n');
}

// ---------------------------------------------------------------- le superviseur (processus détaché)

const COMMANDES_PERMISES = ['npm run verifier', 'npm run controles', 'git status', 'git diff', 'git log', 'git show', 'git add', 'git commit', 'git rev-parse', 'git restore', `git merge ${BASE}`];
/** Outils de la session réparatrice : fichiers, vérifications, git en local. Tout le reste est refusé (--permission-mode dontAsk). */
export const OUTILS_PERMIS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'TodoWrite', ...COMMANDES_PERMISES.flatMap((c) => [`Bash(${c}:*)`, `PowerShell(${c}:*)`])];
export const OUTILS_INTERDITS = ['Bash(git push:*)', 'PowerShell(git push:*)', 'WebFetch', 'WebSearch', 'Agent', 'Task'];

/** Les arguments de claude pour un tour de la session (consigne par l'entrée standard). */
export function argumentsClaude({ sessionId, reprise = false, budgetUsd, outils = OUTILS_PERMIS, interdits = OUTILS_INTERDITS }) {
  return [
    '-p', '--model', 'sonnet', '--effort', 'medium', '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'dontAsk', '--strict-mcp-config', '--max-budget-usd', Math.max(0.01, budgetUsd).toFixed(2),
    '--allowedTools', outils.join(','), '--disallowedTools', interdits.join(','),
    ...(reprise ? ['--resume', sessionId] : ['--session-id', sessionId]),
  ];
}

function exeClaude() {
  if (process.env.CYBERPINBALL_CLAUDE) return process.env.CYBERPINBALL_CLAUDE;
  const local = path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
  return fs.existsSync(local) ? local : 'claude';
}

/** Arrête un processus que le superviseur a lancé lui-même, avec ses enfants (par son numéro, jamais par nom). */
function tuer(pid) {
  if (!pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { windowsHide: true });
  else try { process.kill(pid); } catch { /* déjà parti */ }
}

/** Lance un processus, sa sortie au journal ; arrêté (avec ses enfants) dès que `continuer()` devient faux. */
function executer(exe, args, { cwd, env = process.env, entree, journal, continuer, surLigne }) {
  return new Promise((resolve) => {
    const child = spawn(exe, args, { cwd, env, windowsHide: true, stdio: [entree === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    let fin = '';
    let reste = '';
    let interrompu = false;
    const garde = setInterval(() => {
      if (continuer()) return;
      interrompu = true;
      tuer(child.pid);
    }, 15_000);
    const ajouter = (d) => {
      const s = String(d);
      fin = (fin + s).slice(-6000);
      if (!surLigne) return fs.appendFileSync(journal, s);
      reste += s;
      const lignes = reste.split(/\r?\n/);
      reste = lignes.pop();
      for (const l of lignes) surLigne(l);
    };
    child.stdout.on('data', ajouter);
    child.stderr.on('data', (d) => {
      fin = (fin + String(d)).slice(-6000);
      fs.appendFileSync(journal, String(d));
    });
    child.on('error', (error) => {
      clearInterval(garde);
      resolve({ code: 1, fin: `${fin}\n${error.message}`, interrompu });
    });
    child.on('close', (code) => {
      clearInterval(garde);
      if (surLigne && reste) surLigne(reste);
      resolve({ code: code ?? 1, fin, interrompu });
    });
    if (entree !== undefined) child.stdin.end(entree);
  });
}

/** L'environnement de la session Claude de la réparation. */
export function envClaude(base = process.env) {
  const env = { ...base };
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SSE_PORT', 'NODE_TEST_CONTEXT']) delete env[k];
  // claude -p arrête ses tâches de fond 10 min après son dernier tour : le 24/12/2026, il a coupé les contrôles de la
  // réparation, qui attendaient leurs jetons. Elles vont à leur terme ; c'est le délai du superviseur qui borne la session.
  env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS = '0';
  return env;
}

/** Un tour de la session Claude : rend { code, cout, resultat, interrompu }. Le flux complet va dans <journal>.jsonl. */
export async function lancerClaude({ cwd, consigne, sessionId, reprise, budgetUsd, journal, continuer, outils, interdits, env: envPlus }) {
  const env = { ...envClaude(), ...(envPlus ?? {}) };
  const brut = journal.replace(/\.txt$/, '.jsonl');
  let cout = 0;
  let resultat = '';
  const r = await executer(exeClaude(), argumentsClaude({ sessionId, reprise, budgetUsd, ...(outils ? { outils } : {}), ...(interdits ? { interdits } : {}) }), {
    cwd, env, entree: consigne, journal, continuer,
    surLigne(l) {
      if (!l.trim()) return;
      fs.appendFileSync(brut, `${l}\n`);
      let m;
      try {
        m = JSON.parse(l);
      } catch {
        return fs.appendFileSync(journal, `${l}\n`);
      }
      if (m.type === 'result') {
        cout = Number(m.total_cost_usd) || 0;
        resultat = String(m.result ?? '');
        fs.appendFileSync(journal, `\n[fin du tour : ${m.subtype ?? '?'}, ${cout.toFixed(2)} $]\n${resultat}\n`);
      } else if (m.type === 'assistant') {
        for (const c of m.message?.content ?? []) {
          if (c.type === 'text' && c.text) fs.appendFileSync(journal, `Claude : ${c.text}\n`);
          else if (c.type === 'tool_use') fs.appendFileSync(journal, `  outil ${c.name} ${JSON.stringify(c.input ?? {}).slice(0, 300)}\n`);
        }
      }
    },
  });
  return { code: r.code, cout, resultat, interrompu: r.interrompu };
}

/** npm run fusionner dans le worktree de la réparation (la branche confiée au train, attendue jusqu'à sa fusion). */
export function lancerFusionner({ cwd, journal, continuer }) {
  return executer(process.execPath, [path.join(cwd, 'scripts', 'fusionner.mjs')], { cwd, journal, continuer });
}

/** Dépendances du worktree de la réparation : liens vers la réserve partagée, npm ci seulement pour un lockfile nouveau. */
async function npmCi({ cwd, journal }) {
  const say = (t) => fs.appendFileSync(journal, `${t}\n`);
  try {
    await installerDependances(cwd, { say, journal });
    return 0;
  } catch (error) {
    say(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

function estDans(main, head) {
  return spawnSync('git', ['merge-base', '--is-ancestor', head, BASE], { cwd: main, windowsHide: true }).status === 0;
}

/**
 * Le superviseur d'une réparation : worktree depuis proto/ecrans, session Claude (TOURS_REPARATION tours au plus, plafond de
 * coût), puis npm run fusionner. Fusionnée : `fusionnee` (le train repasse la suite lente et conclut). Délai, plafond,
 * rien de commité, erreur : `echec`, le train reste arrêté. S'arrête aussitôt si la réparation n'est plus la sienne
 * (levée à la main, close). `deps` (essais) : claude, fusionner, npmCi, notifier, pause.
 */
export async function superviser({ main = mainDir(), dir = coordinationDir(main), deps = {} } = {}) {
  const rep0 = readReparation(dir);
  if (rep0?.etat !== 'en-cours') return 1;
  const { id, branche } = rep0;
  const claude = deps.claude ?? lancerClaude;
  const fusionner = deps.fusionner ?? lancerFusionner;
  const installer = deps.npmCi ?? npmCi;
  const notifier = deps.notifier ?? notifierMainteneur;
  const maintenant = deps.maintenant ?? Date.now;
  let limite = Date.parse(rep0.limite);
  const journal = rep0.journal;
  fs.mkdirSync(path.dirname(journal), { recursive: true });
  const log = (t) => fs.appendFileSync(journal, `[${new Date().toLocaleTimeString('fr-FR')}] ${t}\n`);
  const actif = () => {
    const r = readReparation(dir);
    return r?.id === id && r.etat === 'en-cours';
  };
  // Le délai ne compte que le temps où le poste est éveillé : un saut d'horloge entre deux battements est une veille.
  let dernier = maintenant();
  const horloge = () => {
    const t = maintenant();
    const saut = t - dernier;
    dernier = t;
    if (saut > SAUT_VEILLE_MS) {
      limite += saut;
      majReparation(dir, id, { limite: iso(limite) }, { si: ['en-cours'] });
      log(`Poste en veille pendant ${Math.round(saut / 60_000)} min : ce temps ne compte pas, abandon repoussé à ${hhmm(limite)}.`);
    }
    return t;
  };
  const depasse = () => horloge() >= limite;
  const battement = setInterval(horloge, 15_000);
  battement.unref();
  const continuer = () => actif() && !depasse();
  const echec = (raison) => {
    log(`Abandon : ${raison}.`);
    terminer(dir, 'echec', raison, { notifier });
    return 1;
  };
  majReparation(dir, id, { pid: process.pid }, { si: ['en-cours'] });
  log(`Superviseur ${process.pid} : réparation de ${rep0.echecs.join(', ')} sur ${branche}, limite ${hhmm(limite)}.`);
  try {
    const wt = path.join(main, '.claude', 'worktrees', id);
    if (!fs.existsSync(wt)) git(['worktree', 'add', wt, branche], main);
    majReparation(dir, id, { worktree: wt });
    log(`Worktree ${wt} ; dépendances (réserve partagée, sinon npm ci).`);
    if ((await installer({ cwd: wt, journal })) !== 0) return echec('les dépendances du worktree de la réparation n\'ont pas pu être installées');
    const brief = construireBrief({ rep: rep0, flaky: readFlaky(dir), extraits: lireExtraits(main) });
    fs.mkdirSync(path.join(wt, 'tmp'), { recursive: true });
    fs.writeFileSync(path.join(wt, 'tmp', 'reparation-brief.md'), brief);
    const sessionId = crypto.randomUUID();
    let cout = 0;
    let consigne = brief;
    for (let tour = 1; tour <= TOURS_REPARATION; tour++) {
      if (!actif()) return 0;
      if (depasse()) return echec(`délai de ${DELAI_REPARATION_MS / 3600_000} h dépassé`);
      const restant = rep0.budgetUsd - cout;
      if (restant < 0.5) return echec(`plafond de ${rep0.budgetUsd} $ atteint`);
      log(`Session Claude, tour ${tour}/${TOURS_REPARATION} (budget restant ${restant.toFixed(2)} $).`);
      const r = await claude({ cwd: wt, consigne, sessionId, reprise: tour > 1, budgetUsd: restant, journal, continuer });
      cout += r.cout ?? 0;
      majReparation(dir, id, { coutUsd: Number(cout.toFixed(2)), tours: tour, sessionId });
      if (!actif()) return 0;
      if (r.interrompu || depasse()) return echec(`délai de ${DELAI_REPARATION_MS / 3600_000} h dépassé pendant la session Claude`);
      const commits = Number(git(['rev-list', '--count', `${BASE}..HEAD`], wt));
      const sale = git(['status', '--porcelain', '--untracked-files=no'], wt);
      if (!commits && !sale) return echec(`aucune correction commitée${r.resultat ? ` (${r.resultat.replace(/\s+/g, ' ').slice(0, 200)})` : ''}`);
      if (sale) {
        consigne = 'Des modifications ne sont pas commitées dans le worktree. Commite ce qui fait partie de la correction, annule le reste (git restore), puis fais ton résumé.';
        continue;
      }
      const head = git(['rev-parse', 'HEAD'], wt);
      log(`${commits} commit(s) ; npm run fusionner (la branche est confiée au train, qui la fait passer seule).`);
      const f = await fusionner({ cwd: wt, journal, continuer });
      if (!actif()) {
        log('La réparation a été conclue par le train (fusionnée) ou levée : fin du superviseur.');
        return 0;
      }
      if (f.code === 0 && estDans(main, head)) {
        majReparation(dir, id, { etat: 'fusionnee', fusionneeLe: iso() }, { si: ['en-cours'] });
        log('Fusionnée : le train repasse la suite lente pour lever l\'arrêt.');
        return 0;
      }
      if (f.interrompu || depasse()) return echec(`délai de ${DELAI_REPARATION_MS / 3600_000} h dépassé pendant la fusion`);
      consigne = `npm run fusionner n'a pas fusionné ta branche (code ${f.code}). Fin de sa sortie :\n\n${f.fin.slice(-3000)}\n\nCorrige la cause sur cette branche, commite, puis fais ton résumé.`;
    }
    return echec(`${TOURS_REPARATION} tours sans fusion`);
  } catch (error) {
    return echec(`erreur du superviseur : ${error.message}`);
  } finally {
    clearInterval(battement);
  }
}

/**
 * Le mainteneur lève l'arrêt à la main (npm run reparation -- --lever) : la file reprend, proto/ecrans reste rouge et la version
 * finale attend le vert. La réparation en cours s'arrête d'elle-même (elle n'est plus « en-cours ») ; ce même rouge ne
 * relance rien. Rend false si proto/ecrans n'est pas rouge.
 */
export function leverArret(dir, { say = () => {} } = {}) {
  const etat = readEtat(dir);
  if (etat.etat !== 'rouge') return false;
  const rep = readReparation(dir);
  writeJson(path.join(dir, STATE), { ...etat, arretLeve: true, arretLeveLe: iso() });
  writeReparation(dir, { ...(rep ?? { mode: 'manuel' }), etat: 'levee', cle: cleRouge(etat.echecs), fin: iso() });
  noterJournal(dir, `Arrêt du train levé à la main (${(etat.echecs ?? []).join(', ')} reste rouge, la version finale attend le vert).`);
  say(`Arrêt levé : le train reprend la file ; ${BASE} reste rouge (${(etat.echecs ?? []).join(', ')}), la version finale attend le vert.${rep?.etat === 'en-cours' ? ` La réparation ${rep.branche} s'arrête (worktree et branche gardés).` : ''}`);
  return true;
}

// ---------------------------------------------------------------- ligne de commande

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const main = mainDir();
  const dir = coordinationDir(main);
  const say = (t) => console.log(t);
  let code = 0;
  if (args.includes('--superviser')) {
    (await import('./chemin-windows.mjs')).outilsWindowsEnTete();
    code = await superviser({ main, dir });
  } else if (args[0] === '--manuelle') {
    const branche = args[1];
    if (!branche) {
      say('Usage : npm run reparation -- --manuelle <branche> [raison]');
      code = 1;
    } else {
      declarerManuelle(dir, { branche, raison: args.slice(2).join(' ') || undefined });
      noterJournal(dir, `Réparation manuelle déclarée : ${branche}. Le train ne lance pas de réparation automatique et laisse passer cette branche pendant l'arrêt.`);
      say(`Réparation manuelle déclarée : ${branche}. Le train la laisse passer pendant l'arrêt et ne lance pas de réparation automatique.`);
      if (readReparation(dir)?.etat === 'en-cours') say(`Attention : une réparation automatique est déjà en cours (${readReparation(dir).branche}) ; npm run reparation -- --lever l'arrête.`);
    }
  } else if (args[0] === '--fin-manuelle') {
    retirerManuelle(dir);
    say('Marqueur de réparation manuelle retiré.');
  } else if (args[0] === '--lever' || args[0] === '--relancer') {
    const etat = readEtat(dir);
    const rep = readReparation(dir);
    if (etat.etat !== 'rouge') {
      say(`${BASE} n'est pas rouge (état : ${etat.etat ?? 'inconnu'}) : rien à lever ni à relancer.`);
    } else if (args[0] === '--lever') {
      leverArret(dir, { say });
    } else {
      if (rep) writeReparation(dir, { ...rep, etat: 'close', fin: iso() });
      const { arretLeve, arretLeveLe, ...sans } = etat;
      writeJson(path.join(dir, STATE), { ...sans, bloque: true });
      say(`Nouvelle réparation : ${await reagirAuRouge({ main, dir, say })}.`);
    }
    const { readMergeQueue, trainHolder, launchTrain } = await import('./publication-groupee.mjs');
    if (args[0] === '--lever' && !trainHolder(dir) && readMergeQueue(dir).some((e) => e.etat === 'en-file')) say(`Train relancé (processus ${launchTrain(main, { dir })}).`);
  } else {
    const rep = readReparation(dir);
    const manuelle = readManuelle(dir);
    say(arretStatus(dir) ?? `Le train n'est pas à l'arrêt (${BASE} : ${readEtat(dir).etat ?? 'état inconnu'}${readEtat(dir).arretLeve ? ', rouge, arrêt levé à la main' : ''}).`);
    if (rep) say(`\nDernière réparation automatique : ${rep.branche ?? '?'} — ${rep.etat}${rep.raison ? ` (${rep.raison})` : ''}${rep.coutUsd !== undefined ? `, ${rep.coutUsd} $` : ''}${rep.journal ? `, journal ${rep.journal}` : ''}.`);
    if (manuelle) say(`Réparation manuelle déclarée : ${manuelle.branche}${manuelle.raison ? ` (${manuelle.raison})` : ''}, depuis ${hhmm(manuelle.depuis)}.`);
    say('\nCommandes : npm run reparation -- --manuelle <branche> [raison] | --fin-manuelle | --lever | --relancer');
  }
  process.exit(code);
}
