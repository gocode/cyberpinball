// Veilleur des places de vérification : aucune attente du train sur une place ne reste figée.
//
// Le 25/12/2026, le train a attendu une place de 13 h 32 à 16 h 20 : les trois branches qui les tenaient attendaient
// elles-mêmes le train (elles lui cédaient leurs jetons), et une place ne se libère qu'à la fin de sa vérification ou à la
// mort de son processus. Personne ne l'a vu pendant près de trois heures. Le correctif des marqueurs (coordination.mjs,
// trainWaiting) défait ce cycle-là ; ce veilleur défait les suivants, quelle que soit leur forme :
//   - chaque branche tient à jour, dans sa place (suite-<n>.lock), ce qu'elle attend (`attend`, `attendDepuis`) et quand
//     elle a avancé pour la dernière fois (`progres` : jetons pris ou rendus) ;
//   - le train qui attend une place regarde ses détenteurs à chaque tour : une branche qui attend le train depuis plus de
//     GRACE_CYCLE_MS (cycle : elle lui cède ses jetons, ou n'attend que la part de jetons gardée au train), ou qui
//     n'avance plus depuis RETARD_FIGE_MS après sa fin prévue (figée), lui rend sa place.
//     Le train la reprend et le dit dans son journal ;
//   - la branche le voit avant sa série de tests suivante (placePerdue) et attend une nouvelle place, derrière le train.
// Rien n'est arrêté : la branche continue, elle a seulement perdu son tour. Un détenteur qui tient des jetons fait des
// tests : on ne lui reprend jamais sa place.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { alive, readJson, writeJson } from './coordination.mjs';

/** Une branche qui attend le train alors que le train attend sa place : cycle, défait après ce délai. */
export const GRACE_CYCLE_MS = 2 * 60_000;
/** Une branche sans jetons depuis ce délai, et autant après sa fin prévue, est figée (le train attend aussi depuis ce délai). */
export const RETARD_FIGE_MS = 30 * 60_000;

const hhmm = (ms) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const date = (iso, defaut) => {
  const ms = Date.parse(iso ?? '');
  return Number.isFinite(ms) ? ms : defaut;
};

// ---------------------------------------------------------------- la place tenue par ce processus

/** La place de vérification que tient ce processus : { file, release, reprendre }, ou undefined. */
let tenue;

/**
 * Posée tant que ce processus tient une place : ses processus fils (tests relancés à part, sous-vérifications) héritent
 * de la variable et savent qu'ils travaillent pour une branche qui en tient une (avecPlace).
 */
export const PLACE_ENV = 'CYBERPINBALL_PLACE_TENUE';

/**
 * Note la place prise par ce processus (avant-fusion.mjs, prendrePlace). `reprendre()` attend une nouvelle place et la
 * range dans le même objet (file, release), noté à son tour : appelée quand le train a repris celle-ci.
 */
export function noterPlace(place) {
  tenue = place;
  if (place?.file) process.env[PLACE_ENV] = place.file;
}

export function placeTenue() {
  return tenue;
}

/** Ce processus, ou celui qui l'a lancé, tient-il une place de vérification ? */
export function avecPlace(env = process.env) {
  return Boolean(tenue || env[PLACE_ENV]);
}

/** Libère la place (par défaut celle notée), si elle est encore à ce processus, et l'oublie. */
export function rendrePlace(place = tenue) {
  if (!place) return;
  if (tenue === place) {
    tenue = undefined;
    delete process.env[PLACE_ENV];
  }
  place.release?.();
}

/**
 * Les branches qui tiennent une place et attendent des jetons pour avancer (`attend: 'jetons'`, processus vivant), lues
 * dans le dossier de coordination `dir`. Tant que le train attend une place, une vérification sans place (controles ou
 * verifier d'une session) leur laisse les jetons : le 25/12/2026 à 21 h 41, le train attendait une place, ses trois
 * détenteurs attendaient des jetons, et deux vérifications sans place les ont pris l'une après l'autre (10, puis 9).
 */
export function placesEnAttenteDeJetons(dir, { saufPid = process.pid } = {}) {
  let noms = [];
  try {
    noms = fs.readdirSync(dir).filter((f) => /^suite-\d+\.lock$/.test(f));
  } catch {
    return [];
  }
  const branches = [];
  for (const nom of noms.sort()) {
    const j = readJson(path.join(dir, nom));
    if (j?.attend === 'jetons' && j.pid !== saufPid && alive(j.pid)) branches.push(j.branche ?? `processus ${j.pid}`);
  }
  return branches;
}

/**
 * Une attente de jetons se rafraîchit dans sa place (`vu`) au plus tard après ce délai : au-delà de ATTENTE_FRAICHE_MS sans
 * rafraîchissement (processus figé, ou ancien code qui ne la rafraîchit pas), elle ne fait plus attendre les autres.
 */
export const ATTENTE_RAFRAICHIE_MS = 30_000;
export const ATTENTE_FRAICHE_MS = 3 * 60_000;
/** Au-delà, une attente notée par l'ancien code (jamais rafraîchie) ne fait plus attendre personne : processus sans doute figé. */
export const ATTENTE_ANCIENNE_MS = 2 * 60 * 60_000;

/**
 * Les branches qui tiennent une place et demandent des jetons depuis avant `depuis` (ms) : elles passent d'abord, dans
 * l'ordre de leur demande (`demandeDepuis`, à défaut `attendDepuis`). Le 27/12/2026, didacticiel attendait des jetons
 * depuis 18 h 53 en tenant une place ; pilotage-nouvelle-version, arrivée après elle, les a pris à 19 h 18 (la première
 * qui regarde les prend) : 37 min d'attente, et une place de moins pour le train pendant tout ce temps.
 */
export function attentesPlusAnciennes(dir, depuis, { saufPid = process.pid, now = Date.now(), fraicheMs = ATTENTE_FRAICHE_MS, env = process.env } = {}) {
  let noms = [];
  try {
    noms = fs.readdirSync(dir).filter((f) => /^suite-\d+\.lock$/.test(f));
  } catch {
    return [];
  }
  // La place de la branche pour qui travaille ce processus (ses tests relancés à part) : jamais devant elle-même.
  const sienne = env[PLACE_ENV] ? path.resolve(env[PLACE_ENV]) : undefined;
  const avant = [];
  for (const nom of noms) {
    if (sienne && path.resolve(dir, nom) === sienne) continue;
    const j = readJson(path.join(dir, nom));
    if (j?.attend !== 'jetons' || !j.pid || j.pid === saufPid) continue;
    const demande = date(j.demandeDepuis, date(j.attendDepuis, Infinity));
    // Une attente notée par le code d'avant le 27/12/2026 (ni `vu` ni `demandeDepuis`) n'est jamais rafraîchie, mais ce code
    // retire `attend` dès qu'il a ses jetons : vivante, elle attend vraiment (jusqu'à ATTENTE_ANCIENNE_MS). Le 27/12/2026 à
    // 20 h 11, des contrôles arrivés après elles ont pris les 6 jetons libres devant deux branches qui attendaient en tenant
    // une place depuis 19 h 36 et 19 h 39, toutes sur ce code : le nouveau doit leur céder aussi pendant la transition.
    const ancien = j.vu === undefined && j.demandeDepuis === undefined;
    const vu = ancien ? (now - demande <= ATTENTE_ANCIENNE_MS ? now : 0) : date(j.vu, 0);
    if (demande < depuis && now - vu <= fraicheMs && alive(j.pid)) avant.push({ branche: j.branche ?? `processus ${j.pid}`, demande });
  }
  return avant.sort((a, b) => a.demande - b.demande).map((a) => a.branche);
}

/**
 * Les branches qui attendent une place de vérification, chacune son tour : <coordination>/places-attente/<pid>.json,
 * { pid, branche, depuis, vu }, noté par prendrePlace (avant-fusion.mjs) tant qu'elle attend, rafraîchi toutes les 30 s,
 * retiré dès la place prise. Avant, la place libérée allait à la première qui regardait (toutes les 10 s) : le 27/12/2026
 * à 21 h 07, les deux places rendues sont allées à borne-veilleur et a-toi-guide-decision, devant cinq vérifications qui
 * attendaient depuis plus longtemps (jetons-ordre depuis 20 h 24).
 */
export const DOSSIER_ATTENTES_PLACE = 'places-attente';

/** Note (ou rafraîchit) l'attente d'une place de ce processus ; rend le fichier. */
export function noterAttentePlace(dir, { branche, depuis, now = Date.now() }) {
  const rep = path.join(dir, DOSSIER_ATTENTES_PLACE);
  fs.mkdirSync(rep, { recursive: true });
  const file = path.join(rep, `${process.pid}.json`);
  writeJson(file, { pid: process.pid, branche, depuis: new Date(depuis).toISOString(), vu: new Date(now).toISOString() });
  return file;
}

/**
 * Les branches qui attendent une place depuis avant `depuis` (ms), dans leur ordre. Une attente dont le processus est mort
 * est effacée ; une qui n'est plus rafraîchie (processus figé) ne fait attendre personne.
 */
export function attentesPlaceAvant(dir, depuis, { saufPid = process.pid, now = Date.now(), fraicheMs = ATTENTE_FRAICHE_MS } = {}) {
  const rep = path.join(dir, DOSSIER_ATTENTES_PLACE);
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
    if (!j?.pid || j.pid === saufPid) continue;
    if (!alive(j.pid)) {
      fs.rmSync(file, { force: true });
      continue;
    }
    const rang = date(j.depuis, Infinity);
    if (rang < depuis && now - date(j.vu, 0) <= fraicheMs) avant.push({ branche: j.branche ?? `processus ${j.pid}`, rang });
  }
  return avant.sort((a, b) => a.rang - b.rang).map((a) => a.branche);
}

/** Le train a-t-il repris la place de ce processus ? Rend le verrou qui l'a remplacée, ou undefined. */
export function placePerdue() {
  if (!tenue) return undefined;
  // Dossier de coordination disparu (essai rangé) : plus rien à reprendre, la place est oubliée.
  if (!fs.existsSync(path.dirname(tenue.file))) {
    tenue = undefined;
    return undefined;
  }
  const held = readJson(tenue.file);
  return held?.pid === process.pid ? undefined : held ?? {};
}

/** Ajoute ou efface (undefined) des champs dans la place tenue, si elle est toujours à ce processus. Rend false sinon. */
export function marquerPlace(champs) {
  if (!tenue) return false;
  const held = readJson(tenue.file);
  if (held?.pid !== process.pid) return false;
  const suivant = { ...held, ...champs };
  for (const [k, v] of Object.entries(suivant)) if (v === undefined) delete suivant[k];
  writeJson(tenue.file, suivant);
  return true;
}

// ---------------------------------------------------------------- le regard du train sur les détenteurs

/** Les PID qui tiennent des jetons de tests en ce moment (lecture seule du dossier des jetons). */
export function pidsAvecJetons(dossier) {
  const pids = new Set();
  let noms = [];
  try {
    noms = fs.readdirSync(dossier).filter((f) => f.endsWith('.json'));
  } catch {
    return pids;
  }
  for (const nom of noms) {
    const j = readJson(path.join(dossier, nom));
    if (j?.pid && alive(j.pid)) pids.add(j.pid);
  }
  return pids;
}

/**
 * Le détenteur d'une place est-il figé, du point de vue d'un train qui attend depuis `attenteMs` ? Rend { raison, texte }
 * (raison : 'cycle' ou 'figee'), ou undefined. `avecJetons` : PID qui tiennent des jetons (ils font des tests).
 */
export function placeFigee(holder, { now = Date.now(), avecJetons = new Set(), attenteMs = 0, graceMs = GRACE_CYCLE_MS, retardMs = RETARD_FIGE_MS } = {}) {
  if (!holder?.pid || avecJetons.has(holder.pid)) return undefined;
  const branche = holder.branche ?? `processus ${holder.pid}`;
  const attendDepuis = date(holder.attendDepuis, undefined);
  if (holder.attend === 'train' && attendDepuis !== undefined && now - attendDepuis >= graceMs) {
    return { raison: 'cycle', texte: `${branche} attend le train depuis ${hhmm(attendDepuis)} alors que le train attend sa place` };
  }
  // Elle n'attend que les jetons gardés au train (jetons-tests.mjs, `reserveTrain`) : c'est encore attendre le train.
  const reserveDepuis = date(holder.reserveTrain, undefined);
  if (holder.attend === 'jetons' && reserveDepuis !== undefined && now - reserveDepuis >= graceMs) {
    return { raison: 'cycle', texte: `${branche} attend depuis ${hhmm(reserveDepuis)} les jetons gardés au train, alors que le train attend sa place` };
  }
  const depuis = date(holder.progres, date(holder.since, now));
  const fin = date(holder.finPrevue, depuis);
  if (attenteMs >= retardMs && now - fin >= retardMs && now - depuis >= retardMs) {
    return { raison: 'figee', texte: `${branche} n'avance plus (fin prévue à ${hhmm(fin)}, aucun test depuis ${hhmm(depuis)})` };
  }
  return undefined;
}

/**
 * Le train reprend la place `file` à son détenteur figé : le verrou passe à ce processus, avec la trace de la reprise
 * (`reprise` : branche, PID, raison). Rend la fonction qui la libère, comme tryLock. Le détenteur ne peut plus ni la
 * libérer ni l'écrire (son PID n'y est plus) ; il le voit par placePerdue.
 */
export function reprendrePlaceFigee(file, holder, figee, info = {}) {
  writeJson(file, { pid: process.pid, since: new Date().toISOString(), ...info, reprise: { branche: holder.branche, pid: holder.pid, raison: figee.raison, texte: figee.texte } });
  const release = () => {
    process.off('exit', release);
    if (readJson(file)?.pid === process.pid) fs.rmSync(file, { force: true });
  };
  process.once('exit', release);
  return release;
}
