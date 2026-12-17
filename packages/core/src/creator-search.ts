// Catalogue des créateurs : la recherche. Elle lit le titre, la description, le nom du créateur, les tables
// que complète la création, les noms de ses fichiers et, pour un pack, les noms de ses fichiers aussi : chercher
// « Medieval Madness » trouve le pack qui contient « Medieval Madness (Williams 1997).png ». Le détail d'un pack
// n'est pas dans l'index signé ; le service le cherche (op « cat-recherche ») et rend, par pack, les mots trouvés
// et quelques noms. Tous les mots saisis doivent se retrouver quelque part dans la création.

import type { CatalogIndex, CatalogWork } from './creator-catalog';

/** Mots d'une recherche au plus : le reste est ignoré. */
export const SEARCH_WORDS_MAX = 6;
/** Noms de fichiers montrés sous un résultat. */
export const SEARCH_NAMES_SHOWN = 3;

/** Un texte rendu comparable : minuscules, sans accents, tout ce qui n'est ni lettre ni chiffre devient une espace. */
export function catalogSearchKey(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Les mots d'une recherche, distincts, sans accents. Un mot d'une lettre ne cherche rien : il est ignoré. */
export function searchWords(query: string): string[] {
  return [...new Set(catalogSearchKey(query).split(' ').filter((w) => w.length >= 2 || /^\d$/.test(w)))].slice(0, SEARCH_WORDS_MAX);
}

/** Ce que le service rend pour un pack dont les noms de fichiers répondent. */
export interface PackHit {
  /** La création qui porte le pack. */
  id: string;
  /** Les mots de la recherche qu'un nom du pack contient. */
  trouves: string[];
  /** Les noms qui répondent le mieux, trois au plus. */
  noms: string[];
  /** Le nombre de fichiers du pack. */
  nombre: number;
}

/** Où la recherche a trouvé la création, du plus direct au plus lointain. */
export type SearchVia = 'titre' | 'createur' | 'table' | 'fichier' | 'description';

export interface CatalogSearchResult {
  work: CatalogWork;
  creator: string;
  via: SearchVia;
  /** Les noms de fichiers qui ont répondu (ceux de la fiche, puis ceux du pack). */
  fichiers: string[];
  /** Les fichiers du pack en tout, pour « et N autres ». */
  total: number;
}

const VIA_RANK: Record<SearchVia, number> = { titre: 0, createur: 1, table: 2, fichier: 3, description: 4 };

const has = (haystack: string, word: string): boolean => haystack.includes(word);

/**
 * Les créations qui répondent à la recherche, la plus directe d'abord (titre, créateur, table, fichier, description).
 * `packs` : ce que le service a trouvé dans les noms des packs ; sans lui (hors ligne), seuls l'index et les noms
 * des fichiers de chaque fiche sont lus.
 */
export function searchCatalog(index: CatalogIndex | undefined, query: string, packs: readonly PackHit[] = []): CatalogSearchResult[] {
  const words = searchWords(query);
  if (!index || !words.length) return [];
  const creators = new Map(index.createurs.map((c) => [c.id, c.nom]));
  const hits = new Map(packs.map((p) => [p.id, p]));
  const found: CatalogSearchResult[] = [];
  for (const work of index.oeuvres) {
    const sheet = work.fiche;
    const creator = creators.get(work.createur) ?? '';
    const fields: Record<SearchVia, string> = {
      titre: catalogSearchKey(work.titre),
      createur: catalogSearchKey(creator),
      table: catalogSearchKey((sheet?.tables ?? []).map((x) => x.titre).join(' ')),
      fichier: catalogSearchKey((sheet?.parties ?? []).map((p) => p.nom).join(' ')),
      description: catalogSearchKey(sheet?.texte ?? ''),
    };
    const hit = hits.get(work.id);
    const packWords = new Set(hit?.trouves.map(catalogSearchKey) ?? []);
    const where = (word: string): SearchVia | undefined => {
      for (const via of ['titre', 'createur', 'table', 'fichier', 'description'] as const) if (has(fields[via], word)) return via;
      return [...packWords].some((w) => has(w, word)) ? 'fichier' : undefined;
    };
    const vias = words.map(where);
    if (vias.some((v) => !v)) continue;
    const via = vias.reduce((best, v) => (VIA_RANK[v!] < VIA_RANK[best!] ? v : best), vias[0])!;
    const fromSheet = (sheet?.parties ?? []).map((p) => p.nom).filter((nom) => words.some((w) => has(catalogSearchKey(nom), w)));
    const fichiers = [...fromSheet, ...(hit?.noms ?? [])].filter((nom, i, all) => all.indexOf(nom) === i).slice(0, SEARCH_NAMES_SHOWN);
    found.push({ work, creator, via, fichiers, total: (sheet?.pack?.nombre ?? hit?.nombre ?? 0) + (sheet?.parties.length ?? 0) });
  }
  return found.sort((a, b) => VIA_RANK[a.via] - VIA_RANK[b.via] || a.work.titre.localeCompare(b.work.titre, undefined, { sensitivity: 'base' }));
}
