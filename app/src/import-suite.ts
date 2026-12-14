// La suite d'un import : ce que fait install() APRÈS la copie des fichiers (lectures de scripts reportées sur
// les tables arrivées, version et jeu VPS du menu d'origine, cadrage d'origine figé, réparations des PuP-Packs,
// provenance du catalogue, médias de VPinMediaDB, collections des listes de Popper).
//
// La copie est reprenable (importjournal.ts) ; sans cette suite, une table reprise après coupure perdait pour de bon
// son cadrage d'origine, ses médias et ses collections. Ici, tout ce qu'il faut pour les refaire est écrit sur
// le disque AVANT la copie (suite.json, une fois), et chaque étape finie est notée (etat.json, réécrit atomiquement
// après chacune) : une coupure à n'importe quel point, puis « Reprendre », donne le même résultat qu'un import sans
// coupure. Chaque étape est idempotente (un .info réécrit à l'identique, une collection complétée jamais écrasée, des
// médias posés seulement s'ils manquent) : une étape coupée en route est simplement refaite.
//
// Aucun import d'electron ni de library.ts : les actions arrivent par `SuiteDeps` (library.ts les branche ; le test les
// remplace par des doublures qui écrivent dans des fichiers).

import * as fs from 'node:fs';
import * as path from 'node:path';
import { DIAGNOSE_NOW_UP_TO, writeFileAtomic, type ConfirmEntry, type InstallationLayout, type ScriptFacts, type WaitItem } from '@cyberpinball/core';
import type { Row } from './library-types';

const SUITE_FILE = 'suite.json';
const DONE_FILE = 'etat.json';

/** Ce qu'il faut pour refaire les étapes d'après la copie ; tout est de la donnée simple (JSON). */
export interface ImportSuite {
  v: 1;
  startedAt: string;
  /** Les lectures de script faites avant la copie, par chemin d'arrivée du .vpx. */
  scripts: Array<[string, ScriptFacts]>;
  /** Une entrée par table du plan : son dossier d'arrivée, et ses fichiers de table d'arrivée. */
  tables: Array<{ folder: string; files: Array<{ from: string; to: string }> }>;
  /** Dossiers des tables que les ROM relient seulement (non déjà « reliées ») : revérifiées elles aussi. */
  linkedFolders: string[];
  /** Le .vpx d'origine et le VPX qui le jouait, par chemin d'arrivée en minuscules : pour figer le cadrage. */
  origins: Array<[string, { vpx: string; exe: string }]>;
  /** Chemins d'arrivée (minuscules) des tables copiées par cet ajout. */
  copied: string[];
  /** Version et jeu VPS que le menu d'origine notait, par chemin d'arrivée du .vpx. */
  menuFacts: Array<[string, { version?: string; vpsId?: string }]>;
  /** Médias de VPinMediaDB retenus dans le plan (nombre de fichiers) : ceux qui manquent sont posés. */
  medias: number;
  /** Questions du plan restées sans réponse, pour « Tables à confirmer ». */
  confirm?: ConfirmEntry[];
  acquisition?: { gameId: string; items: WaitItem[]; quick?: boolean };
  journey?: string;
  /** Collections des listes de Popper : l'installation d'origine et les .vpx cochés. */
  collect?: { layout: InstallationLayout; vpx: string[] };
  /** Dossier de travail des archives à effacer une fois la copie finie. */
  staging?: string;
}

export interface SuiteDeps {
  /** Le premier fichier de table d'un dossier d'arrivée (tables sans .vpx copié : ROM seule, PuP-Pack…). */
  firstIn(folder: string): string | undefined;
  reload(file?: string): void;
  /** Une lecture de script reportée sur la table arrivée. */
  rememberScript(file: string, facts: ScriptFacts): void;
  /** Écrit version et jeu VPS du menu d'origine dans le .info ; vrai si le .info a changé. */
  writeMenuFacts(file: string, facts: { version?: string; vpsId?: string }): boolean;
  /** Fige le cadrage d'origine (ou note qu'il n'y en a pas) ; vrai si un .info a été noté. */
  frame(file: string, origin: { vpx: string; exe: string } | undefined, copied: boolean): boolean;
  /** Les réparations du PuP-Pack que le menu fait avant chaque partie. */
  repair(file: string): void;
  noteSource(acquisition: NonNullable<ImportSuite['acquisition']>, files: string[]): void;
  fillMedias(files: string[]): Promise<Row[]>;
  collect(collect: NonNullable<ImportSuite['collect']>): Row[];
  cleanupStaging(staging: string): void;
  /** Garde les questions dans « Tables à confirmer » (idempotent) ; la ligne à dire. */
  noteConfirm(entries: ConfirmEntry[]): Row | undefined;
  /** Grand import : ces tables seront diagnostiquées avant leur première partie (idempotent). */
  noteToVerify(files: string[]): void;
  breathe(): Promise<void>;
  hold<T>(run: () => Promise<T>): Promise<T>;
  /** Dit où l'on en est (écran « Installation… »). */
  say?(text: string): void;
}

export const suiteDirOf = (dataDir: string): string => path.join(dataDir, 'import-suite');

export function saveSuite(dir: string, suite: ImportSuite): void {
  fs.mkdirSync(dir, { recursive: true });
  writeFileAtomic(path.join(dir, DONE_FILE), JSON.stringify({ done: [] }) + '\n');
  writeFileAtomic(path.join(dir, SUITE_FILE), JSON.stringify(suite) + '\n');
}

export function clearSuite(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

function readJson<T>(file: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return undefined;
  }
}

/** La suite d'un import et les étapes déjà finies ; absente (ou illisible) : rien à finir. */
export function loadSuite(dir: string): { suite: ImportSuite; done: Set<string> } | undefined {
  const suite = readJson<ImportSuite>(path.join(dir, SUITE_FILE));
  if (!suite || suite.v !== 1) return undefined;
  const state = readJson<{ done?: string[] }>(path.join(dir, DONE_FILE));
  return { suite, done: new Set(state?.done ?? []) };
}

/** Les chiffres d'une suite inachevée, pour l'écran « Reprendre l'import ». */
export function pendingSuite(dir: string): { tables: number; startedAt: string } | undefined {
  const loaded = loadSuite(dir);
  return loaded && { tables: loaded.suite.tables.length, startedAt: loaded.suite.startedAt };
}

/**
 * Fait ce qui suit la copie, étape par étape, en notant chaque étape finie. Reprise : les étapes notées sont
 * sautées, les autres refaites. Le dossier de la suite s'efface à la fin (jamais avant : une étape qui échoue
 * laisse tout ce qu'il faut pour la refaire). Rend les fichiers de table à vérifier et les lignes à dire.
 */
export async function finishInstall(dir: string, loaded: { suite: ImportSuite; done: Set<string> }, deps: SuiteDeps): Promise<{ checked: string[]; added: Row[] }> {
  const { suite, done } = loaded;
  const mark = (key: string): void => {
    done.add(key);
    writeFileAtomic(path.join(dir, DONE_FILE), JSON.stringify({ done: [...done] }) + '\n');
  };
  const once = async (key: string, run: () => void | Promise<void>): Promise<void> => {
    if (done.has(key)) return;
    await run();
    mark(key);
  };

  // Les fichiers de table à vérifier : ceux copiés, puis, pour une table sans .vpx copié, le premier de son dossier.
  const checked: string[] = [];
  for (const table of suite.tables) {
    if (table.files.length) checked.push(...table.files.map((v) => v.to));
    else {
      const first = deps.firstIn(table.folder);
      if (first) checked.push(first);
    }
  }
  const copiedFolders = new Set(checked.map((f) => path.dirname(f).toLowerCase()));
  for (const folder of suite.linkedFolders) {
    if (copiedFolders.has(folder.toLowerCase())) continue;
    const first = deps.firstIn(folder);
    if (first) checked.push(first);
  }

  // Les lectures reportées sur les tables arrivées : scripts.json écrit une fois pour tout le lot.
  await once('scripts', () =>
    deps.hold(async () => {
      const facts = new Map(suite.scripts);
      for (const table of suite.tables) {
        // Entre deux tables, la main est rendue : les touches en attente passent.
        await deps.breathe();
        for (const v of table.files) {
          const known = facts.get(v.from.toLowerCase());
          if (known) deps.rememberScript(v.to, known);
        }
      }
    }),
  );
  if (suite.staging) deps.cleanupStaging(suite.staging);
  deps.reload(checked[0]);

  await once('menu-facts', () => {
    let wrote = false;
    for (const [to, facts] of suite.menuFacts) if (deps.writeMenuFacts(to, facts)) wrote = true;
    if (wrote) deps.reload(checked[0]);
  });

  // Le cadrage d'origine, puis les réparations du PuP-Pack : table par table, chacune notée.
  const copied = new Set(suite.copied);
  const origins = new Map(suite.origins);
  let framedAny = false;
  for (const [i, file] of checked.entries()) {
    if (done.has(`table:${file.toLowerCase()}`)) continue;
    await deps.breathe();
    deps.say?.(`${i + 1} / ${checked.length}`);
    const key = path.resolve(file).toLowerCase();
    if (deps.frame(file, origins.get(key), copied.has(key))) framedAny = true;
    deps.repair(file);
    mark(`table:${file.toLowerCase()}`);
  }
  // Les .info notés (CyberPinball.framing) : la fiche et le diagnostic les relisent.
  if (framedAny) deps.reload(checked[0]);

  await once('source', () => {
    if (suite.acquisition) deps.noteSource(suite.acquisition, checked);
  });

  const added: Row[] = [];
  if (suite.medias > 0 && !done.has('medias')) {
    added.push(...(await deps.fillMedias(checked)));
    mark('medias');
  }
  if (suite.collect && !done.has('collect')) {
    added.push(...deps.collect(suite.collect));
    mark('collect');
  }
  await once('confirm', () => {
    const row = suite.confirm?.length ? deps.noteConfirm(suite.confirm) : undefined;
    if (row) added.push(row);
  });
  await once('verify', () => {
    if (checked.length > DIAGNOSE_NOW_UP_TO) deps.noteToVerify(checked);
  });
  clearSuite(dir);
  return { checked, added };
}
