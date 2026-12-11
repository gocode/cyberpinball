// Les listes de lecture de PinUP Popper reprises comme collections personnelles de Cyber Pinball.
// Un joueur qui arrive de Popper avec des centaines de tables rangées en listes retrouve ses listes
// sans les refaire à la main : une collection par liste, sous le même nom, avec ses tables dans
// l'ordre de la liste. Rapprochement d'une table de Popper avec celle de la borne : le même que
// « Déjà dans la borne » de la reprise (alreadyInstalled : nom du .vpx, sinon titre et identité du jeu).
// Une collection du même nom n'est jamais écrasée ni vidée : elle est complétée, et on le dit.

import * as path from 'node:path';
import { addMyCollection, cleanCollectionName, type CollectionsSettings, type MyCollection } from './collections';
import { alreadyInstalled, type CatalogEntry, type InstallationLayout, type InstallationTable, type PopperList } from './installation';
import { nameKey } from './tablefiles';
import { parseTableName, type TableEntry } from './tables';

/** Ce que le plan dit d'une liste de Popper. */
export interface PopperCollectionPlan {
  /** Nom de la collection : celui de la liste, nettoyé comme tout nom de collection. */
  name: string;
  /** Tables Visual Pinball de la liste. */
  total: number;
  /** Les tables de la liste qui sont dans la borne, dans l'ordre de la liste. */
  found: TableEntry[];
  /** Titres des tables de la liste introuvables dans la borne, dans l'ordre de la liste. */
  missing: string[];
  /** La collection du même nom, si elle existe déjà : elle est complétée, jamais écrasée. */
  existing?: { id: MyCollection['id']; name: string };
  /** Les tables que la collection recevrait (celles de `found` qu'elle n'a pas déjà). */
  add: TableEntry[];
}

/** Ce qui a été fait pour une liste. */
export interface PopperCollectionResult {
  name: string;
  id: MyCollection['id'];
  /** Collection créée (sinon : une collection du même nom, complétée). */
  created: boolean;
  /** Tables ajoutées à la collection. */
  added: number;
  /** Tables qu'elle avait déjà. */
  already: number;
}

/** « Jeux d'été » et « jeux d’ete » sont le même nom de collection. */
function listKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** La table de Popper, comme la reprise la montre (titre tiré du nom du .vpx). */
function installationTableOf(entry: CatalogEntry): InstallationTable {
  const file = entry.file ?? `${entry.stem}.vpx`;
  const named = parseTableName(path.basename(file, path.extname(file)));
  return { vpx: file, title: named.title, ...(named.manufacturer ? { manufacturer: named.manufacturer } : {}), ...(named.year ? { year: named.year } : {}), backglass: false, medias: 0, playlists: [] };
}

const installedOf = (e: TableEntry) => ({ title: e.title, manufacturer: e.info.Info?.Manufacturer ?? e.manufacturer, year: e.info.Info?.Year ?? e.year, files: [e.file] });

/**
 * Rapproche les tables de Popper de celles de la borne. Un index par nom de fichier et par titre évite de
 * comparer chaque table de Popper à toute la borne (1 500 tables : plus de deux millions de comparaisons).
 */
export function popperTableMatcher(tables: readonly TableEntry[]): (entry: CatalogEntry) => TableEntry | undefined {
  const byFile = new Map<string, TableEntry[]>();
  const byTitle = new Map<string, TableEntry[]>();
  const push = (map: Map<string, TableEntry[]>, key: string, e: TableEntry) => map.set(key, [...(map.get(key) ?? []), e]);
  for (const e of tables) {
    if (!/\.vpx$/i.test(e.file)) continue;
    push(byFile, path.basename(e.file).toLowerCase(), e);
    push(byTitle, nameKey(e.title), e);
  }
  return (entry) => {
    const table = installationTableOf(entry);
    const candidates = [...(byFile.get(path.basename(table.vpx).toLowerCase()) ?? []), ...(byTitle.get(nameKey(table.title)) ?? [])];
    return candidates.find((c) => alreadyInstalled(table, [installedOf(c)]));
  };
}

/** Les noms des listes de Popper d'une installation, ou aucun. */
export function popperListsOf(layout: Pick<InstallationLayout, 'popperLists'>): PopperList[] {
  return layout.popperLists ?? [];
}

/**
 * Plan des collections à créer ou compléter, une par liste de lecture. `only` : seules ces listes (par
 * nom) comptent. Une liste sans aucune table dans la borne a un plan sans `found` : rien ne sera créé pour elle.
 */
export function planPopperCollections(lists: readonly PopperList[], tables: readonly TableEntry[], settings: { mine: readonly MyCollection[] }, only?: ReadonlySet<string>): PopperCollectionPlan[] {
  const match = popperTableMatcher(tables);
  const plans: PopperCollectionPlan[] = [];
  for (const list of lists) {
    if (only && !only.has(list.name)) continue;
    const name = cleanCollectionName(list.name);
    if (!name) continue;
    const found: TableEntry[] = [];
    const missing: string[] = [];
    for (const g of list.games) {
      const table = match(g);
      if (!table) missing.push(installationTableOf(g).title);
      else if (!found.includes(table)) found.push(table);
    }
    const existing = settings.mine.find((m) => listKey(m.name) === listKey(name));
    const had = new Set((existing?.tables ?? []).map((id) => id.toLowerCase()));
    plans.push({ name, total: list.games.length, found, missing, ...(existing ? { existing: { id: existing.id, name: existing.name } } : {}), add: found.filter((f) => !had.has(f.id.toLowerCase())) });
  }
  return plans;
}

/**
 * Crée ou complète les collections du plan. Une collection du même nom reçoit seulement les tables qui lui manquent
 * (à la suite de ses tables, rien n'est retiré ni réordonné) ; une liste sans table dans la borne ne crée rien.
 */
export function applyPopperCollections(settings: CollectionsSettings, plans: readonly PopperCollectionPlan[]): { settings: CollectionsSettings; results: PopperCollectionResult[] } {
  let current = settings;
  const results: PopperCollectionResult[] = [];
  for (const plan of plans) {
    if (!plan.found.length) continue;
    let target = current.mine.find((m) => listKey(m.name) === listKey(plan.name));
    let created = false;
    if (!target) {
      const made = addMyCollection(current, plan.name);
      if (!made.id) continue;
      current = made.settings;
      target = current.mine.find((m) => m.id === made.id)!;
      created = true;
    }
    const had = new Set(target.tables.map((id) => id.toLowerCase()));
    const add = plan.found.filter((f) => !had.has(f.id.toLowerCase()));
    const id = target.id;
    const merged = [...target.tables, ...add.map((f) => f.id)];
    current = { ...current, mine: current.mine.map((m) => (m.id === id ? { ...m, tables: merged } : m)) };
    results.push({ name: target.name, id, created, added: add.length, already: target.tables.length });
  }
  return { settings: current, results };
}
