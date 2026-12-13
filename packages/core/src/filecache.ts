// Lecture d'un petit fichier d'état relue souvent : gardée tant que le fichier n'a pas changé.
//
// Relevé sur une borne (13/12/2026) : le processus principal se figeait 0,5 à 1,5 s par moment dans
// readFileSync, relancé à chaque carte de la roue pour les mêmes réglages des profils. Lire un fichier,
// c'est l'ouvrir, et chaque ouverture passe par l'antivirus ; la lecture de ses dates et de sa taille
// (statSync) ne l'ouvre pas. Le contenu n'est donc relu que si la date de modification, la taille ou
// l'identité du fichier ont changé : un autre processus (la fenêtre des réglages) qui l'écrit est vu à
// la lecture suivante, sans attendre un délai.

import * as fs from 'node:fs';

interface Entry {
  mtimeMs: number;
  size: number;
  ino: number;
  value: unknown;
}

/** Au plus autant de fichiers gardés : un dossier de profils n'en compte qu'une poignée. */
const MAX_FILES = 200;
const entries = new Map<string, Entry>();

/**
 * Le contenu de `file` passé par `parse`, relu seulement si le fichier a changé depuis. `undefined` :
 * fichier absent ou illisible (rien n'est gardé). Une erreur de `parse` remonte, et rien n'est gardé non
 * plus. La valeur rendue est partagée : à ne pas modifier.
 */
export function readFileCached<T>(file: string, parse: (text: string) => T): T | undefined {
  let st: fs.Stats;
  try {
    st = fs.statSync(file);
  } catch {
    entries.delete(file);
    return undefined;
  }
  const known = entries.get(file);
  if (known && known.mtimeMs === st.mtimeMs && known.size === st.size && known.ino === st.ino) return known.value as T;
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    entries.delete(file);
    return undefined;
  }
  const value = parse(text);
  if (entries.size >= MAX_FILES) entries.delete(entries.keys().next().value as string);
  entries.set(file, { mtimeMs: st.mtimeMs, size: st.size, ino: st.ino, value });
  return value;
}

/** Oublie un fichier (à appeler après l'avoir écrit : deux écritures de même taille dans la même milliseconde). */
export function forgetCachedFile(file: string): void {
  entries.delete(file);
}
