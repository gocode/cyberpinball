// Témoin des fichiers d'une machine Stern SPIKE 2 pendant une partie : lesquels changent, quand, de quelle taille,
// et le contenu des petits fichiers du dossier dump (scores_backup.txt…) quand ils cessent d'être vides.
// Lecture seule : rien n'est écrit dans la machine, seuls des COPIES vont dans le dossier de garde de Cyber Pinball.
// But : trouver si la machine laisse quelque part le score de la partie (essai du 13/12/2026 : scores_backup.txt
// créé à 0 octet à la fin de la partie, mémoire des records inchangée). Aucun score n'est tiré d'ici.

import * as fs from 'node:fs';
import * as path from 'node:path';

export interface WitnessDir {
  /** Nom court dans le journal (« mémoire », « données », « dump »). */
  label: string;
  dir: string;
  /** Copier le contenu des petits fichiers de ce dossier quand ils changent et ne sont pas vides. */
  keep?: boolean;
}

export interface WitnessOptions {
  dirs: WitnessDir[];
  /** Dossier où vont les copies (créé au besoin). */
  keepDir: string;
  log: (line: string) => void;
  now?: () => number;
}

export interface FileWitness {
  /** Un relevé : dit au journal ce qui a changé depuis le précédent. */
  sample(): void;
  /** Dernier relevé, puis le bilan de la partie. */
  finish(): void;
}

const MAX_DEPTH = 5;
const MAX_FILES = 600;
const MAX_LINES = 60;
const MAX_KEPT = 12;
const MAX_KEPT_BYTES = 256 * 1024;

type State = { size: number; mtime: number };

function scan(dir: string): Map<string, State> {
  const found = new Map<string, State>();
  const walk = (current: string, rel: string, depth: number): void => {
    if (found.size >= MAX_FILES) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return; // dossier absent ou en cours d'écriture : au relevé suivant
    }
    for (const entry of entries) {
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) walk(path.join(current, entry.name), name, depth + 1);
      } else if (entry.isFile()) {
        try {
          const stat = fs.statSync(path.join(current, entry.name));
          found.set(name, { size: stat.size, mtime: Math.round(stat.mtimeMs) });
        } catch {
          // disparu entre-temps
        }
      }
    }
  };
  walk(dir, '', 0);
  return found;
}

const safeName = (s: string) => s.replace(/[^\w.-]+/g, '_');

/** Le premier relevé fixe l'état de départ : il ne dit rien. */
export function createFileWitness(o: WitnessOptions): FileWitness {
  const now = o.now ?? Date.now;
  const started = now();
  const last = o.dirs.map((d) => scan(d.dir));
  const changes = new Map<string, number>();
  let lines = 0;
  let kept = 0;
  const say = (line: string) => {
    if (lines === MAX_LINES) o.log('Témoin de la machine Stern : trop de changements, la suite n\'est plus listée.'); // i18n-ignore : journal
    if (lines++ < MAX_LINES) o.log(line);
  };
  const at = () => `+${Math.round((now() - started) / 1000)} s`;

  function sample(): void {
    o.dirs.forEach((d, i) => {
      const before = last[i]!;
      const after = scan(d.dir);
      for (const [file, state] of after) {
        const was = before.get(file);
        if (was && was.size === state.size && was.mtime === state.mtime) continue;
        const key = `${d.label}/${file}`;
        changes.set(key, (changes.get(key) ?? 0) + 1);
        // Un fichier qui change à chaque relevé n'est dit qu'à ses premiers passages (journal de la puce, par exemple).
        if ((changes.get(key) ?? 0) <= 2) say(`Témoin de la machine Stern ${at()} : ${key} ${was ? `${was.size} → ${state.size} octets` : `créé, ${state.size} octets`}.`); // i18n-ignore : journal
        if (d.keep && state.size > 0 && state.size <= MAX_KEPT_BYTES && kept < MAX_KEPT) {
          try {
            fs.mkdirSync(o.keepDir, { recursive: true });
            const target = path.join(o.keepDir, `${safeName(file)}.${state.size}o`);
            fs.copyFileSync(path.join(d.dir, file), target);
            kept++;
            say(`Témoin de la machine Stern ${at()} : contenu de ${key} gardé (${state.size} octets).`); // i18n-ignore : journal
          } catch {
            // copie impossible (fichier pris) : au relevé suivant
          }
        }
      }
      for (const file of before.keys()) {
        if (!after.has(file)) say(`Témoin de la machine Stern ${at()} : ${d.label}/${file} supprimé.`); // i18n-ignore : journal
      }
      last[i] = after;
    });
  }

  return {
    sample,
    finish() {
      sample();
      const names = [...changes.keys()];
      o.log(names.length
        ? `Témoin de la machine Stern : ${names.length} fichier(s) changé(s) pendant la partie : ${names.slice(0, 12).join(', ')}${names.length > 12 ? '…' : ''}.` // i18n-ignore : journal
        : 'Témoin de la machine Stern : aucun fichier changé pendant la partie.'); // i18n-ignore : journal
    },
  };
}
