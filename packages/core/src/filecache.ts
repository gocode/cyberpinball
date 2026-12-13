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
  /** Dernier contrôle (Date.now), pour le délai de grâce `ttlMs`. */
  checkedAt: number;
}

/** Au plus autant de fichiers gardés : un dossier de profils n'en compte qu'une poignée. */
const MAX_FILES = 200;
const entries = new Map<string, Entry>();

/**
 * Le contenu de `file` passé par `parse`, relu seulement si le fichier a changé depuis. `undefined` :
 * fichier absent ou illisible (rien n'est gardé). Une erreur de `parse` remonte, et rien n'est gardé non
 * plus. La valeur rendue est partagée : à ne pas modifier.
 *
 * `ttlMs` : un fichier (ou son absence) contrôlé depuis moins que cela n'est même pas interrogé (une page qui l'appelle des
 * centaines de fois par seconde, 13/12/2026 : 8 s de statSync cumulés dans le banc de fluidité). Un
 * changement venu d'un autre processus est vu au bout de ce délai ; un fichier écrit ici s'oublie avec
 * forgetCachedFile et se voit aussitôt.
 */
export function readFileCached<T>(file: string, parse: (text: string) => T, ttlMs = 0): T | undefined {
  const now = Date.now();
  const recent = ttlMs > 0 ? entries.get(file) : undefined;
  if (recent && now - recent.checkedAt >= 0 && now - recent.checkedAt < ttlMs) return recent.value as T;
  let st: fs.Stats;
  try {
    st = fs.statSync(file);
  } catch {
    // Un fichier absent se garde aussi le temps du délai : sans cela, un joueur sans fichier de profils
    // (le cas le plus courant) paierait un statSync à chaque appel (7 s d'arrêt dans le banc de fluidité).
    if (ttlMs > 0) entries.set(file, { mtimeMs: -1, size: -1, ino: -1, value: undefined, checkedAt: now });
    else entries.delete(file);
    return undefined;
  }
  const known = entries.get(file);
  if (known && known.mtimeMs === st.mtimeMs && known.size === st.size && known.ino === st.ino) {
    known.checkedAt = now;
    return known.value as T;
  }
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    entries.delete(file);
    return undefined;
  }
  const value = parse(text);
  if (entries.size >= MAX_FILES) entries.delete(entries.keys().next().value as string);
  entries.set(file, { mtimeMs: st.mtimeMs, size: st.size, ino: st.ino, value, checkedAt: now });
  return value;
}

/** Oublie un fichier (à appeler après l'avoir écrit : deux écritures de même taille dans la même milliseconde). */
export function forgetCachedFile(file: string): void {
  entries.delete(file);
}
