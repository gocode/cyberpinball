// Dépendances d'un worktree sans réinstallation : une réserve par lockfile, des liens physiques vers elle.
//   npm run dependances              -> ce worktree : node_modules lié à la réserve partagée, sinon npm ci (une fois par lockfile)
//   npm run dependances -- --bilan   -> tous les worktrees : liés, copies à part (réinstallation inutile), absents ; réserves
//
// Constat du 15/12/2026 : 157 worktrees, 153 avec leur propre node_modules (Electron compris). Chaque session relançait
// npm ci, des dizaines de milliers de fichiers écrits que l'antivirus analysait un à un : le poste saturait.
//
// La réserve (<.git commun>\dependances\<empreinte>\node_modules) est installée une fois par empreinte du lockfile
// (versions des paquets seulement : le numéro de version du projet n'y entre pas). Le node_modules d'un worktree est un
// vrai dossier dont les fichiers sont des liens physiques vers ceux de la réserve : rien n'est écrit, rien n'est analysé,
// quelques secondes. Jamais de jonction (jonctions.test.ts : un rangement qui la suit vide la cible) : supprimer ou
// déplacer un worktree n'efface que ses propres noms de fichiers, jamais la réserve ni les autres worktrees. Les liens des
// espaces de travail (node_modules\@cyberpinball\*) restent ceux du worktree (liens-espaces.mjs).
//
// Seule précaution : un fichier lié est le même fichier partout. npm ci et npm install remplacent les fichiers (le lien
// se coupe, la réserve ne bouge pas) ; .package-lock.json, que npm réécrit sur place, est copié. Ne jamais modifier sur
// place un fichier de node_modules (patch à la main) : passer par npm.
// Garde-fou : scripts/dependances.test.mjs (aucun autre script ne lance npm ci).

import { spawnSync } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureWorkspaceLinks } from './liens-espaces.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');

/** Fichier posé dans node_modules : d'où il vient, pour quelle empreinte. Jamais lié (propre à chaque dossier). */
export const MARQUE = '.dependances-cyberpinball.json';
/** Copiés, jamais liés : npm les réécrit sur place. */
const COPIES = new Set(['.package-lock.json']);
/** Jamais repris dans la réserve ni dans un worktree. */
const IGNORES = new Set([MARQUE, '.cache', '.train-lock']);

/** Entrées du lockfile qui décrivent un paquet installé (pas le projet, pas les espaces de travail). */
export function entreesExternes(packages = {}) {
  return Object.entries(packages)
    .filter(([cle, v]) => /(^|\/)node_modules\//.test(cle) && !v.link)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Empreinte des dépendances d'un lockfile : change avec un paquet, jamais avec le numéro de version du projet. */
export function empreinte(lock) {
  const h = crypto.createHash('sha256');
  for (const [cle, v] of entreesExternes(lock.packages)) h.update(`${cle}\0${v.version ?? ''}\0${v.integrity ?? v.resolved ?? ''}\n`);
  return h.digest('hex').slice(0, 16);
}

const lireJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
};

export const lireLock = (root) => lireJson(path.join(root, 'package-lock.json'));
export const lireMarque = (nm) => lireJson(path.join(nm, MARQUE));

/**
 * node_modules installé conforme au lockfile, d'après le lockfile caché de npm (node_modules\.package-lock.json) : même
 * version pour chaque paquet, rien en trop ; un paquet facultatif absent (autre plateforme) est normal.
 */
export function conforme(nm, lock) {
  const cache = lireJson(path.join(nm, '.package-lock.json'));
  if (!cache?.packages || !lock?.packages) return false;
  const installes = new Map(entreesExternes(cache.packages));
  for (const [cle, v] of entreesExternes(lock.packages)) {
    const i = installes.get(cle);
    if (!i) {
      if (v.optional || v.devOptional) continue;
      return false;
    }
    if (i.version !== v.version) return false;
    installes.delete(cle);
  }
  return installes.size === 0;
}

/** Le dossier .git commun (celui du dossier principal), vu depuis un worktree. */
export function gitCommun(root = repo) {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`git rev-parse a échoué dans ${root} : ${r.stderr}`);
  return path.resolve(r.stdout.trim());
}

const memeDossier = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
export const reserveDe = (commun, e) => path.join(commun, 'dependances', e);
export const reservePrete = (r) => fs.existsSync(path.join(r, 'pret.json')) && fs.existsSync(path.join(r, 'node_modules'));

/** Dossier réel (pas une jonction ni un lien). */
function vraiDossier(p) {
  try {
    const s = fs.lstatSync(p);
    return s.isDirectory() && !s.isSymbolicLink();
  } catch {
    return false;
  }
}

/** Nombre de liens physiques d'un fichier témoin : 1 = copie à part, plus = lié à la réserve, 0 = introuvable. */
export function liensTemoin(nm) {
  for (const f of [path.join('electron', 'dist', 'electron.exe'), path.join('typescript', 'package.json')]) {
    try {
      return fs.statSync(path.join(nm, f)).nlink;
    } catch {
      // essai du suivant
    }
  }
  return 0;
}

/**
 * Copie `src` vers `dst` en liens physiques, sans jamais suivre ni reproduire un lien (les jonctions des espaces de
 * travail se reposent par liens-espaces.mjs). Un lien impossible (autre volume, 1 023 liens atteints) devient une copie.
 */
export async function cloner(src, dst, { parallele = 16 } = {}) {
  const bilan = { fichiers: 0, copies: 0, liensIgnores: [] };
  // Chaque lien coûte surtout l'attente des filtres du disque (antivirus) : en parallèle, 10 000 fichiers passent de
  // plusieurs minutes à moins d'une. Les dossiers se créent d'abord, dans l'ordre.
  const liens = [];
  const pile = [[src, dst, true]];
  while (pile.length) {
    const [s, d, top] = pile.pop();
    fs.mkdirSync(d, { recursive: true });
    for (const e of fs.readdirSync(s, { withFileTypes: true })) {
      if (top && IGNORES.has(e.name)) continue;
      const de = path.join(s, e.name);
      const vers = path.join(d, e.name);
      if (e.isSymbolicLink()) {
        bilan.liensIgnores.push(path.relative(src, de));
        continue;
      }
      if (e.isDirectory()) {
        pile.push([de, vers, false]);
        continue;
      }
      bilan.fichiers++;
      if (top && COPIES.has(e.name)) {
        fs.copyFileSync(de, vers);
        bilan.copies++;
        continue;
      }
      liens.push([de, vers]);
    }
  }
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < liens.length) {
      const [de, vers] = liens[suivant++];
      try {
        await fs.promises.link(de, vers);
      } catch {
        await fs.promises.copyFile(de, vers);
        bilan.copies++;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, parallele) }, ouvrier));
  return bilan;
}

/** Supprime un dossier sans jamais suivre un lien : une jonction perd son nom, sa cible reste intacte. */
export function supprimerSansSuivre(dir) {
  let s;
  try {
    s = fs.lstatSync(dir);
  } catch {
    return;
  }
  if (s.isSymbolicLink() || !s.isDirectory()) {
    fs.unlinkSync(dir);
    return;
  }
  for (const e of fs.readdirSync(dir)) supprimerSansSuivre(path.join(dir, e));
  fs.rmdirSync(dir);
}

/** Pose `nouveau` à la place de `cible` : l'ancien est d'abord renommé (échoue proprement si Electron le tient ouvert). */
function remplacer(cible, nouveau) {
  if (fs.existsSync(cible)) {
    const ancien = `${cible}.ancien-${process.pid}-${Date.now()}`;
    try {
      fs.renameSync(cible, ancien);
    } catch (error) {
      supprimerSansSuivre(nouveau);
      throw new Error(`${cible} est occupé (${error.code ?? error.message}) : fermez les applis lancées depuis ce worktree, puis relancez npm run dependances.`);
    }
    supprimerSansSuivre(ancien);
  }
  fs.renameSync(nouveau, cible);
}

/** Remplit la réserve depuis un node_modules conforme ; une autre session qui l'a remplie en même temps l'emporte. */
export async function amorcer(reserve, nmSource, e) {
  if (reservePrete(reserve)) return false;
  const partiel = `${reserve}.partiel-${process.pid}`;
  supprimerSansSuivre(partiel);
  const bilan = await cloner(nmSource, path.join(partiel, 'node_modules'));
  fs.writeFileSync(path.join(partiel, 'pret.json'), `${JSON.stringify({ empreinte: e, source: nmSource, date: new Date().toISOString(), fichiers: bilan.fichiers, copies: bilan.copies, liensIgnores: bilan.liensIgnores }, null, 2)}\n`);
  fs.mkdirSync(path.dirname(reserve), { recursive: true });
  try {
    fs.renameSync(partiel, reserve);
  } catch {
    supprimerSansSuivre(partiel);
    return false;
  }
  return true;
}

/** Dossiers des worktrees du dépôt (sous .claude\worktrees du dossier principal). */
export function worktrees(commun) {
  const racine = path.join(path.dirname(commun), '.claude', 'worktrees');
  try {
    return fs.readdirSync(racine, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(racine, d.name));
  } catch {
    return [];
  }
}

/** Un node_modules d'un autre worktree conforme à ce lockfile, pour amorcer la réserve sans rien installer. */
export function chercherSource(commun, lock, e, sauf) {
  const candidats = worktrees(commun).filter((w) => !memeDossier(w, sauf)).map((w) => path.join(w, 'node_modules')).filter(vraiDossier);
  // D'abord ceux qui portent déjà la bonne marque (une lecture), ensuite le lockfile caché de chacun.
  const marques = candidats.filter((nm) => lireMarque(nm)?.empreinte === e);
  for (const nm of [...marques, ...candidats.filter((c) => !marques.includes(c))]) {
    if (liensTemoin(nm) && conforme(nm, lock)) return nm;
  }
  return null;
}

function npmCiParDefaut({ cwd, journal }) {
  const r = spawnSync('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund'], { cwd, shell: true, windowsHide: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (journal) {
    fs.mkdirSync(path.dirname(journal), { recursive: true });
    fs.appendFileSync(journal, `${r.stdout ?? ''}${r.stderr ?? ''}\n`);
  }
  return r.status ?? 1;
}

const marquer = (nm, e, source) => fs.writeFileSync(path.join(nm, MARQUE), `${JSON.stringify({ empreinte: e, source, date: new Date().toISOString() }, null, 2)}\n`);

/**
 * Installe les dépendances du worktree `root`. Rend { action, empreinte, detail } ; action : `a-jour`, `liee` (liens vers la
 * réserve), `conforme` (copie à part gardée : Electron occupé), `npm-ci` (lockfile sans réserve : installé, puis réserve
 * amorcée). `deps` (essais) : commun, npmCi, liens.
 */
export async function installer(root = repo, { say = console.log, journal, deps = {} } = {}) {
  const commun = deps.commun ?? gitCommun(root);
  if (memeDossier(path.dirname(commun), root)) throw new Error('Dossier principal réservé : npm run dependances se lance dans un worktree.');
  const npmCi = deps.npmCi ?? npmCiParDefaut;
  const liens = deps.liens ?? ((r) => ensureWorkspaceLinks(r));
  const lock = lireLock(root);
  if (!lock) throw new Error(`package-lock.json illisible dans ${root}`);
  const e = empreinte(lock);
  const nm = path.join(root, 'node_modules');
  const reserve = reserveDe(commun, e);
  const fin = (action, detail) => {
    for (const l of liens(root)) say(`lien d'espace de travail posé : ${l}`);
    return { action, empreinte: e, detail };
  };

  if (vraiDossier(nm) && lireMarque(nm)?.empreinte === e && liensTemoin(nm) > 1) return fin('a-jour', 'node_modules déjà lié à la réserve');

  if (!reservePrete(reserve)) {
    const source = vraiDossier(nm) && conforme(nm, lock) ? nm : chercherSource(commun, lock, e, root);
    if (source) {
      say(`Réserve des dépendances ${e} : amorcée depuis ${source} (liens physiques, rien d'installé)…`);
      await amorcer(reserve, source, e);
    }
  }

  if (reservePrete(reserve)) {
    if (vraiDossier(nm) && liensTemoin(nm) > 1 && conforme(nm, lock)) {
      marquer(nm, e, 'reserve');
      return fin('a-jour', 'node_modules déjà lié à la réserve');
    }
    const partiel = `${nm}.partiel-${process.pid}`;
    supprimerSansSuivre(partiel);
    const t0 = Date.now();
    const copie = await cloner(path.join(reserve, 'node_modules'), partiel);
    try {
      remplacer(nm, partiel);
    } catch (error) {
      if (vraiDossier(nm) && conforme(nm, lock)) {
        say(`${error.message} Copie à part gardée, conforme au lockfile.`);
        return fin('conforme', error.message);
      }
      throw error;
    }
    marquer(nm, e, 'reserve');
    say(`Dépendances liées à la réserve ${e} : ${copie.fichiers} fichiers en ${((Date.now() - t0) / 1000).toFixed(1)} s, rien de téléchargé ni d'écrit.`);
    return fin('liee', reserve);
  }

  say(`Aucune réserve pour ce lockfile (${e}) : npm ci, une seule fois pour tous les worktrees de ce lockfile…`);
  const code = await npmCi({ cwd: root, journal });
  if (code !== 0) throw new Error(`npm ci a échoué (code ${code})${journal ? ` : voir ${journal}` : ''}.`);
  marquer(nm, e, 'npm ci');
  if (conforme(nm, lock)) await amorcer(reserve, nm, e);
  return fin('npm-ci', 'installé puis réserve amorcée');
}

/** Aucune dépendance installée dans ce worktree : à installer avant toute compilation. */
export const sansDependances = (root = repo) => !fs.existsSync(path.join(root, 'node_modules', 'typescript', 'package.json'));

/**
 * Avertissement (jamais bloquant) : ce worktree a une copie à part de ses dépendances alors que la réserve de son lockfile
 * existe, donc une réinstallation inutile (npm ci lancé à la main). null sinon.
 */
export function avertissementCopie(root = repo, { commun } = {}) {
  try {
    const nm = path.join(root, 'node_modules');
    // Le candidat du train garde sa propre installation (publication-groupee.mjs, marque .train-lock).
    if (!vraiDossier(nm) || liensTemoin(nm) !== 1 || fs.existsSync(path.join(nm, '.train-lock'))) return null;
    const c = commun ?? gitCommun(root);
    if (memeDossier(path.dirname(c), root)) return null;
    const lock = lireLock(root);
    if (!lock || !reservePrete(reserveDe(c, empreinte(lock)))) return null;
    return 'node_modules de ce worktree est une copie à part (npm ci) alors que la réserve partagée de ce lockfile existe : npm run dependances la remplace par des liens. Jamais npm ci à la main.';
  } catch {
    return null;
  }
}

/**
 * Avant une compilation ou des tests (controles.mjs, verifier.mjs) : un worktree neuf, sans node_modules, reçoit ses
 * dépendances par la réserve ; une copie à part inutile est signalée. Jamais dans le dossier principal ni hors d'un dépôt.
 */
export async function preparerDependances(root = repo, say = console.log) {
  try {
    if (sansDependances(root)) {
      const commun = gitCommun(root);
      if (memeDossier(path.dirname(commun), root)) return;
      say('Aucune dépendance dans ce worktree : npm run dependances…');
      await installer(root, { say, journal: path.join(root, 'tmp', 'dependances.txt'), deps: { commun } });
      return;
    }
    const avis = avertissementCopie(root);
    if (avis) say(`Avertissement : ${avis}`);
  } catch (error) {
    say(`Dépendances : ${error instanceof Error ? error.message : error}`);
  }
}

/** État de chaque worktree : lié, copie à part (réinstallation inutile si la réserve existe), absent. */
export function bilan(commun = gitCommun(repo)) {
  const reserves = new Set();
  try {
    for (const d of fs.readdirSync(path.join(commun, 'dependances'))) if (reservePrete(path.join(commun, 'dependances', d))) reserves.add(d);
  } catch {
    // aucune réserve
  }
  const lignes = worktrees(commun).map((w) => {
    const nm = path.join(w, 'node_modules');
    const lock = lireLock(w);
    const e = lock ? empreinte(lock) : null;
    let etat = 'absent';
    if (vraiDossier(nm)) etat = liensTemoin(nm) > 1 ? 'lié' : 'copie';
    return { worktree: path.basename(w), etat, empreinte: e, reserve: !!e && reserves.has(e) };
  });
  return { reserves: [...reserves], lignes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--bilan')) {
      const { reserves, lignes } = bilan();
      const compte = (f) => lignes.filter(f).length;
      console.log(`Réserves : ${reserves.join(', ') || 'aucune'}`);
      console.log(`${lignes.length} worktrees : ${compte((l) => l.etat === 'lié')} liés, ${compte((l) => l.etat === 'copie')} copies à part, ${compte((l) => l.etat === 'absent')} sans node_modules.`);
      const inutiles = lignes.filter((l) => l.etat === 'copie' && l.reserve);
      if (inutiles.length) {
        console.log('Copies à part alors que la réserve de leur lockfile existe (npm run dependances dans chacun les relie) :');
        for (const l of inutiles) console.log(`  - ${l.worktree}`);
      }
    } else {
      const r = await installer(repo);
      if (r.action === 'a-jour') console.log(`Dépendances à jour (réserve ${r.empreinte}).`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
