// Contenu des fichiers .info des tables, gardé d'un lancement à l'autre.
//
// Banc de fluidité (13/12/2026, 1 400 tables) : l'inventaire des tables ouvre et lit chaque .info au
// démarrage, et chaque ouverture passe par l'antivirus : 1,5 à 2,5 s pendant lesquelles le processus
// principal n'entend plus ni la roue ni les boutons. La lecture des dates et de la taille (statSync) ne
// l'ouvre pas : le contenu n'est relu que si l'une des deux a changé. Sans fichier de garde (les essais),
// rien n'est gardé et chaque .info est lu comme avant.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { readJsonFile } from './store';

/** À changer si la forme d'une ligne change. */
const VERSION = 1;
/** Délai avant d'écrire : un inventaire entier n'écrit qu'une fois. */
const SAVE_DELAY_MS = 3000;

type Row = [mtimeMs: number, size: number, info: unknown];

let cacheFile: string | undefined;
let rows = new Map<string, Row>();
let touched = new Set<string>();
let dirty = false;
let timer: NodeJS.Timeout | undefined;

/** Active la garde dans `file` (relue tout de suite) ; undefined la coupe. */
export function useInfoCache(file: string | undefined): void {
  cacheFile = file;
  rows = new Map();
  touched = new Set();
  dirty = false;
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (!file) return;
  try {
    const saved = readJsonFile(file) as { v?: number; rows?: Record<string, Row> } | undefined;
    if (saved?.v !== VERSION || !saved.rows) return;
    for (const [key, row] of Object.entries(saved.rows)) {
      if (Array.isArray(row) && typeof row[0] === 'number' && typeof row[1] === 'number') rows.set(key, row);
    }
  } catch {
    /* absent ou illisible : chaque .info sera relu */
  }
}

/**
 * Le .info `file` : celui de la garde si sa date et sa taille n'ont pas changé, sinon `read()` (qui rend {}
 * s'il est absent ou illisible : rien n'est gardé alors). Chaque appel rend une copie : les appelants
 * complètent l'objet (table de Zen) sans toucher à la garde.
 */
export function readInfoKept<T>(file: string, read: () => T): T {
  if (!cacheFile) return read();
  let st: fs.Stats;
  try {
    st = fs.statSync(file);
  } catch {
    return read();
  }
  touched.add(file);
  const known = rows.get(file);
  if (known && known[0] === st.mtimeMs && known[1] === st.size) return structuredClone(known[2]) as T;
  const info = read();
  if (info && typeof info === 'object' && Object.keys(info).length > 0) {
    rows.set(file, [st.mtimeMs, st.size, structuredClone(info)]);
    dirty = true;
    scheduleSave();
  }
  return info;
}

/** À appeler après avoir écrit un .info : deux écritures de même taille dans la même milliseconde. */
export function forgetInfo(file: string): void {
  if (rows.delete(file)) {
    dirty = true;
    scheduleSave();
  }
}

function scheduleSave(): void {
  if (timer || !cacheFile) return;
  timer = setTimeout(saveNow, SAVE_DELAY_MS);
  timer.unref();
}

/** Écrit tout de suite ce qui attend (à la sortie, et dans les essais). */
export function flushInfoCache(): void {
  if (timer) clearTimeout(timer);
  saveNow();
}

function saveNow(): void {
  timer = undefined;
  if (!cacheFile || !dirty) return;
  // Les tables retirées de la bibliothèque s'oublient : seuls les .info vus depuis le lancement restent.
  if (touched.size > 0) for (const key of [...rows.keys()]) if (!touched.has(key)) rows.delete(key);
  const out: Record<string, Row> = {};
  for (const [key, row] of rows) out[key] = row;
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    writeFileAtomic(cacheFile, JSON.stringify({ v: VERSION, rows: out }));
    dirty = false;
  } catch {
    /* tant pis : refait au prochain relevé */
  }
}
