// Le titre de la session de chaque branche : ce que le mainteneur reconnaît (« Règles en partie : tir par tir »), là où la branche
// n'est qu'un identifiant technique. Lu dans les fichiers de sessions de l'app Claude (un fichier JSON par session : titre, dossier
// de travail, branche) ; une branche est rattachée à sa session par son worktree (git worktree list), sinon par la branche notée
// dans le fichier de la session. Tout est en lecture seule ; un fichier illisible est ignoré. Rien n'est déduit du nom de la branche.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';

const JOURS = 24 * 3600_000;
/** Les sessions plus vieilles que ça ne sont plus lues : une branche en file est récente. */
export const AGE_MAX_MS = 30 * JOURS;

const norme = (p) => String(p ?? '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** Dossier des sessions de l'app (… /Claude-Data/<id>/claude-code-sessions) ; CLAUDE_SESSIONS_DIR l'impose (essais). */
export function dossierSessions(env = process.env) {
  if (env.CLAUDE_SESSIONS_DIR) return env.CLAUDE_SESSIONS_DIR;
  const data = env.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Claude-Data') : undefined;
  if (!data) return undefined;
  try {
    for (const e of fs.readdirSync(data, { withFileTypes: true })) {
      const d = path.join(data, e.name, 'claude-code-sessions');
      if (e.isDirectory() && fs.existsSync(d)) return d;
    }
  } catch {
    // Pas de dossier de données : pas de titres, les noms de branche s'affichent seuls.
  }
  return undefined;
}

/** Les fichiers local_*.json sous `dir` (jusqu'à trois niveaux : compte, organisation), avec leur date et leur taille. */
function fichiersSessions(dir, profondeur = 0) {
  const trouves = [];
  let entrees = [];
  try {
    entrees = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return trouves;
  }
  for (const e of entrees) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && profondeur < 3) trouves.push(...fichiersSessions(p, profondeur + 1));
    else if (e.isFile() && /^local_.*\.json$/.test(e.name)) {
      try {
        const s = fs.statSync(p);
        trouves.push({ file: p, mtimeMs: s.mtimeMs, size: s.size });
      } catch {
        // Disparu entre-temps.
      }
    }
  }
  return trouves;
}

/** Worktrees du dépôt : [{ chemin, branche }] (la branche sans refs/heads/). */
export function worktreesDuDepot(depot) {
  const r = spawnSync('git', ['worktree', 'list', '--porcelain'], { cwd: depot, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) return [];
  const rendu = [];
  let courant;
  for (const ligne of r.stdout.split(/\r?\n/)) {
    if (ligne.startsWith('worktree ')) {
      courant = { chemin: ligne.slice(9).trim(), branche: undefined };
      rendu.push(courant);
    } else if (ligne.startsWith('branch ') && courant) courant.branche = ligne.slice(7).trim().replace(/^refs\/heads\//, '');
  }
  // Le premier worktree de la liste est le dossier principal, d'où que la commande soit lancée.
  if (rendu[0]) rendu[0].principal = true;
  return rendu.filter((w) => w.branche);
}

/**
 * Rend `lire()` : { [branche]: titre }. Les fichiers de sessions ne sont relus que s'ils ont changé (date et taille), la liste
 * des worktrees et des fichiers au plus toutes les `ttlMs` : la console l'appelle toutes les 2 secondes.
 * `options.worktrees` et `options.maintenant` : essais.
 */
export function creerTitres({ depot, dirSessions = dossierSessions(), ttlMs = 30_000, worktrees = worktreesDuDepot, maintenant = Date.now } = {}) {
  const cache = new Map(); // fichier -> { mtimeMs, size, info }
  let dernier = { at: 0, titres: {} };
  const infoDe = (f) => {
    const vu = cache.get(f.file);
    if (vu && vu.mtimeMs === f.mtimeMs && vu.size === f.size) return vu.info;
    let info;
    try {
      const j = JSON.parse(fs.readFileSync(f.file, 'utf8'));
      if (typeof j.title === 'string' && j.title.trim()) info = { titre: j.title.trim(), dossier: norme(j.worktreePath || j.cwd), branche: typeof j.branch === 'string' ? j.branch : undefined, activite: Number(j.lastActivityAt) || f.mtimeMs, archivee: j.isArchived === true };
    } catch {
      // Fichier en cours d'écriture ou illisible : ignoré, relu au prochain changement.
    }
    cache.set(f.file, { mtimeMs: f.mtimeMs, size: f.size, info });
    return info;
  };
  // La plus récente d'abord, une session archivée après les autres : le titre d'une branche est celui de la session qui la porte.
  const meilleure = (liste) => [...liste].sort((a, b) => Number(a.archivee) - Number(b.archivee) || b.activite - a.activite)[0];

  return function lire() {
    const now = maintenant();
    if (now - dernier.at < ttlMs) return dernier.titres;
    const infos = dirSessions ? fichiersSessions(dirSessions).filter((f) => now - f.mtimeMs < AGE_MAX_MS).map(infoDe).filter(Boolean) : [];
    const parDossier = new Map();
    const parBranche = new Map();
    for (const i of infos) {
      if (i.dossier) parDossier.set(i.dossier, [...(parDossier.get(i.dossier) ?? []), i]);
      if (i.branche) parBranche.set(i.branche, [...(parBranche.get(i.branche) ?? []), i]);
    }
    const titres = {};
    const racine = norme(depot);
    let wts = [];
    try {
      wts = worktrees(depot);
    } catch {
      // git indisponible : seules les branches notées dans les sessions sont rattachées.
    }
    // Le dossier principal porte beaucoup de sessions : sa branche ne s'attache pas par le dossier.
    for (const w of wts) {
      const d = norme(w.chemin);
      if (w.principal || d === racine || !parDossier.has(d)) continue;
      titres[w.branche] = meilleure(parDossier.get(d)).titre;
    }
    for (const [b, liste] of parBranche) if (!titres[b]) titres[b] = meilleure(liste).titre;
    dernier = { at: now, titres };
    return titres;
  };
}
