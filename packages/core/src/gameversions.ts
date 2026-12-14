// Les versions d'un même jeu rangées dans un même dossier (décision du 13/12/2026, qui remplace celle
// du 05/12) : un seul médaillon sur la roue, avec l'habillage de la version par défaut. Les identifiants
// de table, scores, favoris, statistiques, collections et défis restent par version : le regroupement
// se fait à l'affichage de la roue (collapseVersions), jamais dans l'inventaire.
//
// Une version d'un AUTRE jeu rangée dans le même dossier (un homonyme : « Time Machine (Zaccaria 1983) »
// à côté de « Time Machine (Data East 1988) ») n'est jamais regroupée : même règle que le diagnostic
// « otherGameInFolder » (distinctGames, et strangersByTitle pour un dossier qui rassemble des jeux de titres différents).
//
// La version par défaut se garde dans le .info du dossier (CyberPinball.defaultVersion, nom du .vpx en
// minuscules), les autres champs conservés. Sans choix : la version qui porte le plus grand numéro
// (« 1.25 » avant « 1.2 »), à défaut la modifiée en dernier, à défaut la première par son nom. Un numéro
// de version est ce que le joueur reconnaît d'une mise à jour ; la date d'un fichier seule mentirait après
// une copie d'installation (Popper, disque neuf), qui l'égalise ou la remet à zéro.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { nameKey } from './tablefiles';
import { distinctGames, identityOfName, identityOfNames, strangersByTitle, type GameIdentity } from './tableversions';
import { isVpxTable, ownIdentity, readInfo, tableBaseName, type TableEntry } from './tables';

/** Les versions d'un même jeu d'un dossier, de la préférée à la dernière. */
export interface GameVersions {
  /** Dossier + position du jeu dans le dossier : stable tant que les fichiers ne changent pas. */
  id: string;
  /** Préférée d'abord : la version par défaut (choisie, sinon la règle ci-dessus). */
  members: TableEntry[];
  /** Le joueur a-t-il choisi la version par défaut ? (sinon : la règle) */
  chosen: boolean;
}

/** Les groupes d'une liste de tables, par fichier de table (chemin en minuscules). Seuls les jeux à plusieurs versions y sont. */
export type GameVersionIndex = ReadonlyMap<string, GameVersions>;

const fileKey = (file: string): string => path.resolve(file).toLowerCase();

/** Nom du .info du dossier, qui garde la version par défaut. */
export function gameVersionsInfoFile(folder: string): string {
  return path.join(folder, `${path.basename(folder)}.info`);
}

/** Version par défaut choisie par le joueur pour un dossier : nom du .vpx en minuscules. */
export function chosenVersion(folder: string): string | undefined {
  const own = (readInfo(gameVersionsInfoFile(folder)).CyberPinball as { defaultVersion?: unknown } | undefined)?.defaultVersion;
  return typeof own === 'string' && own ? own.toLowerCase() : undefined;
}

const versionKey = (file: string): string => path.basename(file).toLowerCase();

/** Choisit la version par défaut d'un dossier, ou revient à la règle (`undefined`) ; les autres champs du .info sont gardés. */
export function setDefaultVersion(folder: string, tableFile: string | undefined): void {
  const infoFile = gameVersionsInfoFile(folder);
  const info = readInfo(infoFile);
  const own: Record<string, unknown> = { ...(info.CyberPinball as Record<string, unknown> | undefined) };
  if (tableFile) own.defaultVersion = versionKey(tableFile);
  else delete own.defaultVersion;
  if (Object.keys(own).length) info.CyberPinball = own;
  else delete info.CyberPinball;
  if (!tableFile && !fs.existsSync(infoFile)) return;
  writeFileAtomic(infoFile, JSON.stringify(info, null, 2) + '\n');
}

/** Numéro de version écrit dans le nom (« g5k 1.25 », « v2.0.1 »), le dernier ; vide s'il n'y en a pas. */
export function versionNumber(entry: Pick<TableEntry, 'file' | 'version'>): number[] {
  const text = `${entry.version ?? ''} ${tableBaseName(entry.file)}`;
  const found = [...text.matchAll(/(\d+(?:\.\d+)+)/g)].map((m) => m[1]!);
  return found.length ? found[found.length - 1]!.split('.').map(Number) : [];
}

function compareNumbers(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** La règle sans choix du joueur : plus grand numéro, puis modifiée en dernier, puis nom. */
function byRule(a: TableEntry, b: TableEntry): number {
  const number = compareNumbers(versionNumber(b), versionNumber(a));
  if (number) return number;
  const modified = (e: TableEntry) => {
    try {
      return fs.statSync(e.file).mtimeMs;
    } catch {
      return 0;
    }
  };
  const date = modified(b) - modified(a);
  if (date) return date;
  return path.basename(a.file).localeCompare(path.basename(b.file), 'en', { sensitivity: 'base', numeric: true });
}

/** Ce que le nom, le .info de la version et le titre disent de son jeu. */
function identityOf(entry: TableEntry): GameIdentity {
  const own = ownIdentity(entry.info, entry.file);
  const named = identityOfName(tableBaseName(entry.file));
  return { manufacturer: own.Manufacturer ?? named.manufacturer, year: own.Year ?? named.year };
}

/**
 * Les groupes de versions d'un même jeu. Un jeu forme un groupe quand son dossier en contient au moins
 * deux versions : même titre, et pas d'autre fabricant ni d'année éloignée (distinctGames). Une table seule,
 * en vrac à la racine, ou d'un autre logiciel que VPX n'est jamais groupée.
 */
export function gameVersionGroups(all: readonly TableEntry[]): GameVersionIndex {
  const byFolder = new Map<string, TableEntry[]>();
  for (const table of all) {
    if (!isVpxTable(table) || !table.id.includes('/')) continue;
    const key = path.resolve(table.folder).toLowerCase();
    byFolder.set(key, [...(byFolder.get(key) ?? []), table]);
  }
  const index = new Map<string, GameVersions>();
  for (const [folderKey, inFolder] of byFolder) {
    if (inFolder.length < 2) continue;
    const sorted = [...inFolder].sort((a, b) => path.basename(a.file).localeCompare(path.basename(b.file), 'en', { sensitivity: 'base' }));
    const folder = sorted[0]!.folder;
    // Comme planOwnFolder : le dossier qui dit un fabricant ou une année fait référence, sinon le premier .vpx qui en dit un.
    const folderIdentity = identityOfName(path.basename(folder));
    const reference = folderIdentity.manufacturer || folderIdentity.year ? folderIdentity : identityOfNames(...sorted.map((t) => tableBaseName(t.file)));
    const clusters: { reference: GameIdentity; title: string; members: TableEntry[] }[] = [];
    // A collection in one folder (games told apart by their titles alone, otherGameInFolder): each one stays alone,
    // even under the title the folder's .info gives them all ("24" for 75 tables, 14/12/2026).
    const strangers = strangersByTitle(path.basename(folder), sorted.map((t) => path.basename(t.file)));
    for (const table of sorted) {
      if (strangers.has(path.basename(table.file).toLowerCase())) continue;
      const identity = identityOf(table);
      const home = clusters.find((c) => nameKey(c.title) === nameKey(table.title) && !distinctGames(identity, c.reference));
      if (home) home.members.push(table);
      else {
        // Le jeu du dossier a pour référence le dossier ; tout autre jeu, sa première version.
        const folderGame = !distinctGames(identity, reference) && !clusters.some((c) => c.reference === reference);
        clusters.push({ reference: folderGame ? reference : identity, title: table.title, members: [table] });
      }
    }
    const wanted = chosenVersion(folder);
    clusters.forEach((cluster, n) => {
      if (cluster.members.length < 2) return;
      const ranked = [...cluster.members].sort(byRule);
      const picked = wanted ? ranked.find((m) => versionKey(m.file) === wanted) : undefined;
      const members = picked ? [picked, ...ranked.filter((m) => m !== picked)] : ranked;
      const group: GameVersions = { id: `${folderKey}#${n}`, members, chosen: Boolean(picked) };
      for (const m of members) index.set(fileKey(m.file), group);
    });
  }
  return index;
}

// Les groupes d'une liste de tables ne sont calculés qu'une fois : une table relue est un nouveau tableau.
const memo = new WeakMap<readonly TableEntry[], GameVersionIndex>();

/** gameVersionGroups, gardé tant que la liste est la même. */
export function gameVersionsOf(all: readonly TableEntry[]): GameVersionIndex {
  let index = memo.get(all);
  if (!index) memo.set(all, (index = gameVersionGroups(all)));
  return index;
}

/** Les autres versions du même jeu que cette table (vide si elle est seule de son jeu), préférée d'abord. */
export function otherVersionsOf(table: Pick<TableEntry, 'file'>, all: readonly TableEntry[]): TableEntry[] {
  const group = gameVersionsOf(all).get(fileKey(table.file));
  return group ? group.members.filter((m) => fileKey(m.file) !== fileKey(table.file)) : [];
}

/** Les versions du jeu de cette table, elle comprise, préférée d'abord ; seule : elle-même. */
export function versionsOfGame<T extends TableEntry>(table: T, all: readonly TableEntry[]): TableEntry[] {
  const group = gameVersionsOf(all).get(fileKey(table.file));
  return group ? group.members : [table];
}

/**
 * Ce que montre la roue : une seule table par jeu. Parmi les versions présentes dans `shown`, celle que le
 * groupe préfère (sa version par défaut, sinon la règle) ; elle garde sa place dans la liste. Une collection
 * qui ne contient que la version non préférée (un favori) montre celle-là.
 */
export function collapseVersions<T extends TableEntry>(shown: readonly T[], all: readonly TableEntry[]): T[] {
  const groups = gameVersionsOf(all);
  if (!groups.size) return shown as T[];
  const best = new Map<string, T>();
  for (const table of shown) {
    const group = groups.get(fileKey(table.file));
    if (!group) continue;
    const held = best.get(group.id);
    if (!held || group.members.findIndex((m) => fileKey(m.file) === fileKey(table.file)) < group.members.findIndex((m) => fileKey(m.file) === fileKey(held.file))) best.set(group.id, table);
  }
  return shown.filter((table) => {
    const group = groups.get(fileKey(table.file));
    return !group || best.get(group.id) === table;
  });
}

/** La version de ce jeu que la roue montre (celle de `shown`), quand la table choisie est une autre version du même jeu. */
export function representativeIn<T extends TableEntry>(table: TableEntry, shown: readonly T[], all: readonly TableEntry[]): T | undefined {
  const group = gameVersionsOf(all).get(fileKey(table.file));
  if (!group) return undefined;
  return collapseVersions(shown.filter((t) => group.members.some((m) => fileKey(m.file) === fileKey(t.file))), all)[0];
}

/** Le groupe de versions de cette table (undefined : seule de son jeu). */
export function gameGroupOf(table: Pick<TableEntry, 'file'>, all: readonly TableEntry[]): GameVersions | undefined {
  return gameVersionsOf(all).get(fileKey(table.file));
}
