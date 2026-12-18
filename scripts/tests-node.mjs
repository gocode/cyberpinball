// Ce que partage chaque lancement de node --test (vérifier, contrôles, avant-fusion, fusionner).
// console-sur-stderr.mjs : la console des tests ne se mêle pas aux résultats sérialisés de node --test.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const NODE_TEST_ARGS = ['--import', pathToFileURL(path.join(here, 'console-sur-stderr.mjs')).href, '--test'];

/** Longueur d'une ligne de commande de Windows au plus (CreateProcess), en caractères. */
export const LIGNE_DE_COMMANDE_MAX = 32_767;

/**
 * Les fichiers de test en arguments de node --test, regroupés par dossier en motifs à accolades
 * (`dossier/{a,b}.test.js`, que node --test développe) : chaque fichier n'y coûte que son nom. Le
 * 18/12/2026, 699 chemins complets ont dépassé la ligne de commande de Windows (spawn ENAMETOOLONG) et
 * arrêté toutes les fusions. Un nom qui contient un caractère de motif est passé tel quel.
 */
export function argumentsDeTests(files, cwd) {
  const groupes = new Map();
  const seuls = [];
  for (const f of files) {
    const rel = path.relative(cwd, f).replace(/\\/g, '/');
    const m = /^((?:[\w.-]+\/)*)([\w.-]+)(\.test\.[cm]?js)$/.exec(rel);
    if (!m) {
      seuls.push(rel);
      continue;
    }
    const cle = `${m[1]}|${m[3]}`;
    if (!groupes.has(cle)) groupes.set(cle, { dossier: m[1], fin: m[3], noms: [] });
    if (!groupes.get(cle).noms.includes(m[2])) groupes.get(cle).noms.push(m[2]);
  }
  const motifs = [...groupes.values()].map(({ dossier, fin, noms }) => (noms.length === 1 ? `${dossier}${noms[0]}${fin}` : `${dossier}{${noms.join(',')}}${fin}`));
  return [...motifs, ...seuls];
}

/** Le binaire d'Electron du dossier `cwd`. */
export const electronExe = (cwd) => path.join(cwd, 'node_modules', 'electron', 'dist', 'electron.exe');

/**
 * Electron installé avant tout test lent. Sinon chaque fichier de test qui le lance déclenche son
 * téléchargement en même temps que les autres, et ceux qui arrivent pendant l'extraction tombent sur
 * « spawnSync … electron.exe EBUSY » en 0,1 s (21/11/2026 : tous les tests de l'assistant, juste après
 * le npm ci de fusionner). Rend false si l'installation a échoué.
 */
export function ensureElectron(cwd, say = console.log) {
  if (process.platform !== 'win32' || fs.existsSync(electronExe(cwd))) return true;
  const install = path.join(cwd, 'node_modules', 'electron', 'install.js');
  if (!fs.existsSync(install)) return true; // pas d'Electron dans ce dossier : les tests lents se sautent d'eux-mêmes
  say('Electron pas encore téléchargé dans ce dossier : installation…');
  const r = spawnSync(process.execPath, [install], { cwd, stdio: 'inherit', windowsHide: true });
  if (r.status === 0 && fs.existsSync(electronExe(cwd))) return true;
  say('Installation d’Electron impossible : les tests lents vont échouer.');
  return false;
}
