// Numéro d'une version d'essai de borne (scripts/publier.mjs --local).
//
// Une version d'essai sort de la numérotation des préversions (décision du 23/12/2026) : son numéro est
// <version de la branche>.<n>, où `n` vient d'un compteur partagé dans le dossier de coordination (dossier git commun
// aux worktrees) : unique pour toutes les sessions, sans que l'orchestrateur en attribue. L'application installe un
// flux d'essai dès que sa version diffère (packages/core/src/update-essai.ts) : le numéro n'a plus à dépasser celui de
// la borne ni des préversions.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { coordinationDir, readJson, sleep, tryLock, writeJson } from './coordination.mjs';

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
export const COMPTEUR = 'essai-compteur.json';

/** <base>.<n> ; une base finale (0.3.1) devient 0.3.1-borne.<n> (un numéro de version porte trois nombres, puis la préversion). */
export function versionEssai(base, n) {
  const m = VERSION.exec(String(base));
  if (!m) throw new Error(`Version de base illisible : ${base}`);
  if (!Number.isInteger(n) || n < 1) throw new Error(`Numéro d'essai illisible : ${n}`);
  return m[4] ? `${base}.${n}` : `${base}-borne.${n}`;
}

/**
 * Le numéro suivant du compteur partagé (1, 2, 3…), pris sous verrou : deux sessions simultanées n'ont jamais le même.
 * `dir` : dossier de coordination (défaut : celui du dépôt).
 */
export async function prochainNumeroEssai(dir = coordinationDir()) {
  fs.mkdirSync(dir, { recursive: true });
  const fichier = path.join(dir, COMPTEUR);
  const verrou = path.join(dir, `${COMPTEUR}.lock`);
  for (let i = 0; i < 200; i++) {
    const liberer = tryLock(verrou);
    if (liberer) {
      try {
        const n = (Number(readJson(fichier, {}).dernier) || 0) + 1;
        writeJson(fichier, { dernier: n, le: new Date().toISOString() });
        return n;
      } finally {
        liberer();
      }
    }
    await sleep(50);
  }
  throw new Error(`Compteur d'essais occupé (${verrou}) : réessaie dans un instant.`);
}
