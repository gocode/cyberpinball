// Modules des outils internes du mainteneur, que quelques tests d'une fonction publique relisent quand
// ils sont là (le service et l'outil qui l'administre doivent s'entendre). Le dépôt public ne les a pas :
// le test se met en attente sans eux. Un module se désigne par son seul nom de fichier, unique parmi les
// dossiers internes ; un test publié ne nomme pas le dossier qui le contient.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { REPO_ROOT } from './i18n-scan';

const INTERNAL = path.join(REPO_ROOT, 'interne');

/** Chemin du module interne `name`, ou undefined s'il n'est pas sur ce poste. Deux modules du même nom : erreur. */
export function internalModule(name: string): string | undefined {
  if (!fs.existsSync(INTERNAL)) return undefined;
  const found = fs
    .readdirSync(INTERNAL, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(INTERNAL, d.name, name))
    .filter((f) => fs.existsSync(f));
  if (found.length > 1) throw new Error(`module interne ambigu : ${name} (${found.length} dossiers)`);
  return found[0];
}

/** Raison d'attente d'un test qui a besoin de ces modules internes, ou false s'ils sont tous là. */
export function withoutInternal(...names: string[]): string | false {
  const missing = names.filter((n) => !internalModule(n));
  return missing.length ? `outil interne absent (${missing.join(', ')})` : false;
}
