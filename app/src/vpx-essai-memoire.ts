// Mémoire des ROM pendant une partie avec la version d'essai de VPX (vpx-essai.ts) : la NVRAM, les
// interrupteurs et les cartes mémoire de PinMAME sont des fichiers au même nom pour les deux versions.
// La version d'essai les « emprunte » le temps d'une partie : ceux du VPX de Cyber Pinball sont mis de
// côté, ceux de l'essai posés à leur place, puis l'inverse à la fin. Hors d'une partie d'essai, les
// fichiers en place sont toujours ceux du VPX de Cyber Pinball. Un journal (pret.json) tient le prêt :
// après une coupure, la remise en place reprend au démarrage suivant ou à la partie suivante.
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { readJsonFile, writeFileAtomic } from '@cyberpinball/core';

const FOLDERS = ['nvram', 'cfg', 'memcard'];
const LOAN_FILE = 'pret.json';

interface Loan {
  dirs: { key: string; dir: string; files: string[] }[];
}

/** Dossier des mémoires d'une version d'essai : <données>\vpx-essai-memoire\<majeure.mineure>. */
export function trialMemoryStore(dataDir: string, version: string): string {
  return path.join(dataDir, 'vpx-essai-memoire', version.split(/[.-]/).slice(0, 2).join('.'));
}

const dirKey = (dir: string) => createHash('sha1').update(path.resolve(dir).toLowerCase()).digest('hex').slice(0, 12);

/**
 * Où la version d'essai garde, hors partie, ce fichier de mémoire d'un dossier pinmame (rel : « nvram\gotg_115.nv »).
 * Un fichier que seule la version d'essai écrit (machine VPMU) n'est que là entre deux parties.
 */
export function trialMemoryFile(store: string, pinmameDir: string, rel: string): string {
  return path.join(store, 'essai', dirKey(pinmameDir), rel);
}

/** Un prêt est ouvert (partie d'essai en cours, ou coupure pas encore rattrapée) : la mémoire de l'essai est dans les dossiers pinmame. */
export function trialMemoryLent(store: string): boolean {
  return fs.existsSync(path.join(store, LOAN_FILE));
}

/** Les fichiers de mémoire d'un dossier pinmame, en chemins relatifs (« nvram\afm_113b.nv »). */
function memoryFiles(dir: string): string[] {
  return FOLDERS.flatMap((folder) => {
    const full = path.join(dir, folder);
    if (!fs.existsSync(full)) return [];
    return fs
      .readdirSync(full, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.join(folder, e.name));
  });
}

function copy(from: string, to: string): void {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function same(a: string, b: string): boolean {
  // lecture entière : mémoire d'une ROM écrite par PinMAME, quelques dizaines de Ko
  return fs.existsSync(a) && fs.existsSync(b) && fs.readFileSync(a).equals(fs.readFileSync(b));
}

/**
 * Avant une partie d'essai : met de côté la mémoire en place dans ces dossiers pinmame, puis pose celle
 * que la version d'essai avait laissée. Un fichier qu'elle n'a jamais changé reste celui en place.
 */
export function lendTrialMemory(store: string, pinmameDirs: string[]): void {
  returnTrialMemory(store);
  const official = path.join(store, 'officiel');
  fs.rmSync(official, { recursive: true, force: true });
  const seen = new Set<string>();
  const loan: Loan = { dirs: [] };
  for (const raw of pinmameDirs) {
    const dir = path.resolve(raw);
    const lower = dir.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    const key = dirKey(dir);
    const files = memoryFiles(dir);
    for (const file of files) copy(path.join(dir, file), path.join(official, key, file));
    loan.dirs.push({ key, dir, files });
  }
  // Le journal avant le premier fichier remplacé : toute coupure à partir d'ici se rattrape.
  fs.mkdirSync(store, { recursive: true });
  // registre-donnees : ignoré — dans vpx-essai-memoire/, inscrit au registre
  writeFileAtomic(path.join(store, LOAN_FILE), JSON.stringify(loan, null, 2) + '\n');
  for (const { key, dir } of loan.dirs) {
    const trial = path.join(store, 'essai', key);
    for (const file of memoryFiles(trial)) copy(path.join(trial, file), path.join(dir, file));
  }
}

/**
 * Après une partie d'essai (et au démarrage, après une coupure) : garde pour l'essai tout ce qui diffère
 * de la mémoire mise de côté, puis remet celle-ci en place. Sans prêt en cours, ne fait rien.
 * Renvoie le nombre de fichiers gardés pour l'essai.
 */
export function returnTrialMemory(store: string): number {
  const journal = path.join(store, LOAN_FILE);
  if (!fs.existsSync(journal)) return 0;
  const loan = readJsonFile(journal) as Loan;
  const official = path.join(store, 'officiel');
  let kept = 0;
  // Tout garder d'abord, remettre ensuite : interrompue entre les deux, la reprise ne perd rien.
  for (const { key, dir } of loan.dirs) {
    for (const file of memoryFiles(dir)) {
      if (same(path.join(dir, file), path.join(official, key, file))) continue;
      copy(path.join(dir, file), path.join(store, 'essai', key, file));
      kept++;
    }
  }
  for (const { key, dir, files } of loan.dirs) {
    const before = new Set(files);
    for (const file of memoryFiles(dir)) if (!before.has(file)) fs.rmSync(path.join(dir, file), { force: true });
    for (const file of files) {
      const saved = path.join(official, key, file);
      if (fs.existsSync(saved) && !same(saved, path.join(dir, file))) copy(saved, path.join(dir, file));
    }
  }
  fs.rmSync(journal, { force: true });
  fs.rmSync(official, { recursive: true, force: true });
  return kept;
}

/** Rend tout prêt resté ouvert, quelle que soit la version d'essai. */
export function recoverTrialMemory(dataDir: string, log: (line: string) => void): void {
  const base = path.join(dataDir, 'vpx-essai-memoire');
  if (!fs.existsSync(base)) return;
  for (const name of fs.readdirSync(base)) {
    const store = path.join(base, name);
    if (!fs.existsSync(path.join(store, LOAN_FILE))) continue;
    try {
      returnTrialMemory(store);
      log(`VPX d'essai : mémoire des ROM du VPX de Cyber Pinball remise en place (partie d'essai interrompue).`); // i18n-ignore : journal
    } catch (error) {
      log(`VPX d'essai : mémoire des ROM pas encore remise en place (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }
}
