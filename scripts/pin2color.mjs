// pin2color64.dll (composant de l'équipe PIN2DMD, colorisations .pac) : livrée dans l'installeur et la mise à jour,
// jamais dans le dépôt. Ce script la prend hors du dépôt et la pose à côté des DLL de nos plugins
// (build\vision3d\Release[\vpx-<version>]), pour le plugin « CyberPinballPac » (packages/vpx-vision3d/src/pac.cpp).
//
// Source, dans cet ordre : la variable CYBERPINBALL_PIN2COLOR (un dossier ou une archive .zip), sinon
// hors-depot\pac\pin2color.zip dans le dossier principal du dépôt (aussi depuis une copie de travail).
// Source absente : un message, et l'application part sans les .pac (la Santé le dit pour les tables qui en ont).
// Autre fichier que la version attendue (empreinte) : erreur, rien n'est posé.
//
// Nouvelle version reçue : la poser à la source, essayer (packages/core/src/test/pac-natif.test.ts), puis changer
// l'empreinte ci-dessous.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PIN2COLOR_DLL = 'pin2color64.dll';
/** SHA-256 de la version livrée : pin2color64.dll 4.52.220. */
export const PIN2COLOR_SHA256 = '8f4be498127c6e6514d5577bedd24362c215a0e58f13eea35df9da0978b40ff0';

/** hors-depot\pac\pin2color.zip du dossier principal : hors-depot n'existe pas dans les copies de travail. */
function sourceHabituelle() {
  const git = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: repo, encoding: 'utf8', windowsHide: true });
  const principal = git.status === 0 ? path.dirname(git.stdout.trim()) : repo;
  return path.join(principal, 'hors-depot', 'pac', 'pin2color.zip');
}

/** La DLL vérifiée, extraite au besoin dans `travail` ; undefined si la source manque. */
export function trouverPin2color(travail, source = process.env.CYBERPINBALL_PIN2COLOR || sourceHabituelle()) {
  if (!fs.existsSync(source)) return undefined;
  let dll = path.join(source, PIN2COLOR_DLL);
  if (!fs.statSync(source).isDirectory()) {
    fs.mkdirSync(travail, { recursive: true });
    // Le tar de Windows lit les .zip ; celui de Git, non.
    execFileSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', source, '-C', travail, PIN2COLOR_DLL], { stdio: 'pipe', windowsHide: true });
    dll = path.join(travail, PIN2COLOR_DLL);
  }
  const empreinte = createHash('sha256').update(fs.readFileSync(dll)).digest('hex');
  if (empreinte !== PIN2COLOR_SHA256) throw new Error(`${PIN2COLOR_DLL} de ${source} : empreinte ${empreinte}, pas celle de la version attendue (scripts/pin2color.mjs).`);
  return dll;
}

/** Pose la DLL dans chacun des dossiers donnés qui existe ; false si la source manque. */
export function poserPin2color(dossiers) {
  const dll = trouverPin2color(path.join(repo, 'build', 'pin2color'));
  if (!dll) return false;
  for (const dossier of dossiers) {
    if (!fs.existsSync(dossier)) continue;
    const cible = path.join(dossier, PIN2COLOR_DLL);
    // Déjà là à l'identique : pas réécrite (VPX ou un banc peut la tenir ouverte).
    if (fs.existsSync(cible) && fs.readFileSync(cible).equals(fs.readFileSync(dll))) continue;
    fs.copyFileSync(dll, cible);
  }
  return true;
}
