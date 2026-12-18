// La recherche du Catalogue des créateurs, à la borne : le titre, la description, le créateur, les tables que complète
// la création, les noms de ses fichiers et, pour un pack, les noms de tous ses fichiers (le service les cherche, le
// détail d'un pack n'est pas dans l'index signé). Chercher « Medieval Madness » trouve le pack qui contient
// « Medieval Madness (Williams 1997).png ». Hors ligne, l'index local répond seul : jamais d'erreur à montrer.
//
// Vocabulaire : installer, jamais « partager ».

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { searchCatalog, searchWords, t, tn, type CatalogWork, type CatalogSearchResult, type PackHit, type SearchVia } from '@cyberpinball/core';
import type { CreatorCatalog } from './creator-catalog';
import type { Action, Built, PromptOptions } from './library';
import type { MediaCard } from './library-medias';

export interface CreatorSearchHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    showing(build: () => Built): boolean;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
  };
  catalog: Pick<CreatorCatalog, 'index' | 'searchPacks'>;
  works: { openWork(work: CatalogWork, creator: string, back: () => void): void; cover(work: CatalogWork): MediaCard['thumb'] };
}

const VIA: Record<SearchVia, () => string> = {
  titre: () => t('Dans le titre'),
  createur: () => t('Du créateur'),
  table: () => t('Va avec cette table'),
  fichier: () => t('Dans le nom d’un fichier'),
  description: () => t('Dans la description'),
};

export function createCreatorSearch(host: CreatorSearchHost) {
  const { library, catalog } = host;
  let last = '';

  /** Demande les mots à chercher, puis montre les résultats ; `back` revient à l'écran d'où l'on vient. */
  function ask(back: () => void): void {
    library.openPrompt(
      t('Rechercher dans le Catalogue'),
      t('Un titre, un créateur, une table, un nom de fichier'),
      last,
      (typed) => {
        if (typed === undefined) return back();
        last = typed.trim();
        void run(last, back);
      },
      t('Les accents et les majuscules n’y changent rien. Les noms des fichiers de chaque pack sont lus aussi : un nom de table trouve le pack qui contient son fichier.'),
    );
  }

  async function run(query: string, back: () => void): Promise<void> {
    const words = searchWords(query);
    if (!words.length) return show(query, [], false, back);
    const wait = (): Built => ({
      heading: t('Rechercher dans le Catalogue'),
      icon: 'search',
      sections: [{ rows: [{ text: t('Recherche de « {query} »…', { query }), icon: 'clock' }] }],
      actions: [{ label: t('Retour'), icon: 'back', run: back }],
      back,
    });
    library.openCustom(wait);
    // Sans réponse du service (hors ligne, pas invité) : l'index local répond seul.
    const hits = await catalog.searchPacks(words).then((r): PackHit[] | undefined => (r.ok ? r.packs : undefined), () => undefined);
    if (!library.showing(wait)) return;
    show(query, searchCatalog(catalog.index(), query, hits ?? []), hits === undefined, back);
  }

  function show(query: string, found: CatalogSearchResult[], partial: boolean, back: () => void): void {
    const again = (): void => ask(back);
    const here = (at = 0): void => library.openCustom(build, at);
    const build = (): Built => {
      const actions: Action[] = [];
      const cards: MediaCard[] = found.map((r) => {
        const action = actions.push({ label: r.work.titre, key: r.work.id, opens: false as const, run: () => host.works.openWork(r.work, r.creator, () => here(action)) }) - 1;
        const more = r.total > r.fichiers.length ? tn(r.total - r.fichiers.length, 'et {n} autre fichier', 'et {n} autres fichiers') : '';
        return {
          action,
          title: r.work.titre,
          source: { label: r.creator },
          thumb: host.works.cover(r.work),
          facts: VIA[r.via](),
          ...(r.fichiers.length ? { extra: [...r.fichiers, ...(more ? [more] : [])] } : {}),
        };
      });
      actions.push({ label: t('Chercher autre chose…'), icon: 'search', run: again }, { label: t('Retour'), icon: 'back', run: back });
      return {
        heading: t('Rechercher dans le Catalogue'),
        icon: 'search',
        subheading: query ? t('« {query} » : {n}', { query, n: found.length }) : undefined,
        lead: partial ? t('Hors ligne ou sans réponse du service : seuls les titres, descriptions, créateurs et fichiers de chaque fiche sont lus, pas les fichiers des packs.') : undefined,
        sections: found.length ? [] : [{ rows: [{ text: query ? t('Rien dans le Catalogue pour « {query} »', { query }) : t('Tape au moins un mot de deux lettres'), tone: 'quiet' }] }],
        ...(found.length ? { media: { cards, gallery: true, aspect: '4 / 3' } } : {}),
        actions,
        back,
      };
    };
    here();
  }

  return { ask };
}

export type CreatorSearch = ReturnType<typeof createCreatorSearch>;
