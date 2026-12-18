// Les listes de lecture de PinUP Popper reprises comme collections personnelles (cœur :
// packages/core/src/popper-collections.ts). Deux entrées :
// - Menu système > Tables > Collections > « Reprendre les listes de Popper… » : relit les listes d'une
//   installation de Popper trouvée sur ce PC et crée les collections à partir des tables déjà dans la borne ;
// - la reprise d'une table depuis Popper (installation-import.ts) : après l'installation des tables cochées,
//   une collection par liste dont au moins une table vient d'être reprise.
// Une collection du même nom est complétée (jamais écrasée), les tables de la liste introuvables dans la borne sont dites.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as path from 'node:path';
import {
  findInstallation,
  formatList,
  knownTableInstallations,
  planPopperCollections,
  popperListsOf,
  t,
  tn,
  type InstallationLayout,
  type MyCollection,
  type PopperCollectionPlan,
  type PopperCollectionResult,
  type TableEntry,
} from '@cyberpinball/core';
import type { Action, Built, Row } from './library';
import { installationHints } from './installation-hints';

export interface PopperCollectionsHost {
  /** Racine de Cyber Pinball : jamais prise pour une autre installation. */
  root(): string | undefined;
  tables(): readonly TableEntry[];
  /** Les collections personnelles du moment, et leur création ou complétion (collections-menu.ts) ; absent : pas de collections. */
  collections(): { mine(): readonly MyCollection[]; apply(plans: PopperCollectionPlan[]): PopperCollectionResult[] } | undefined;
  pickFolder(): Promise<string | undefined>;
  openCustom(build: () => Built, at?: number): void;
  cursor(): number;
  task(message: string, work: () => Promise<void> | void): Promise<void>;
}

/** Titres des tables introuvables : les premiers, puis le nombre des autres. */
function someTitles(titles: readonly string[], shown = 6): string {
  const first = titles.slice(0, shown);
  return titles.length > shown ? t('{titles} et {n} autres', { titles: first.join(', '), n: titles.length - shown }) : formatList(first);
}

export function createPopperCollections(host: PopperCollectionsHost) {
  let notice: string | undefined;
  const exclude = () => [host.root()].filter((r): r is string => Boolean(r));
  const places = () => knownTableInstallations(['C:', 'D:', 'E:', 'F:'], exclude(), installationHints()).filter((l) => popperListsOf(l).length);
  const plansOf = (layout: InstallationLayout, only?: ReadonlySet<string>) => planPopperCollections(popperListsOf(layout), host.tables(), { mine: host.collections()?.mine() ?? [] }, only);

  /** Point d'entrée : l'installation de Popper trouvée sur ce PC s'ouvre directement ; sinon on la choisit. */
  function open(back: () => void): void {
    void host.task(t('Lecture de l’installation…'), () => {
      const found = places();
      if (found.length === 1) return openLists(found[0]!, back);
      host.openCustom(() => buildPlaces(found, back));
    });
  }

  function buildPlaces(found: InstallationLayout[], back: () => void): Built {
    const actions: Action[] = found.map((f) => ({ label: f.root, detail: tn(popperListsOf(f).length, '{n} liste de lecture', '{n} listes de lecture'), opens: false as const, run: () => openLists(f, back) }));
    actions.push(
      { label: t('Choisir un dossier…'), detail: t('La racine de l’installation ou son dossier PinUPSystem'), icon: 'folder', run: () => void choose(back) },
      { label: t('Retour'), icon: 'back', run: back },
    );
    const rows: Row[] = found.map((f, i) => ({ text: f.root, detail: tn(popperListsOf(f).length, '{n} liste de lecture', '{n} listes de lecture'), action: i }));
    return {
      heading: t('Reprendre les listes de Popper'),
      icon: 'list',
      lead: lead(),
      sections: [
        ...(notice ? [{ rows: [{ text: notice, tone: 'warning' as const }] }] : []),
        { title: t('Installations de PinUP Popper trouvées sur ce PC'), rows: rows.length ? rows : [{ text: t('Aucune aux emplacements habituels'), detail: t('« Choisir un dossier… » : la racine de l’installation ou son dossier PinUPSystem.'), tone: 'quiet' }] },
      ],
      actions,
      back,
    };
  }

  async function choose(back: () => void): Promise<void> {
    const dir = await host.pickFolder();
    if (!dir) return open(back);
    const layout = findInstallation(dir, exclude(), installationHints());
    if (layout && popperListsOf(layout).length) {
      notice = undefined;
      return openLists(layout, back);
    }
    notice = t('« {dir} » : aucune liste de lecture de PinUP Popper trouvée (PUPDatabase.db absent, sans liste visible, ou sans table Visual Pinball).', { dir });
    host.openCustom(() => buildPlaces(places(), back));
  }

  function openLists(layout: InstallationLayout, back: () => void, at = 0): void {
    notice = undefined;
    host.openCustom(() => buildLists(layout, back), at);
  }

  function buildLists(layout: InstallationLayout, back: () => void): Built {
    const plans = plansOf(layout);
    const usable = plans.filter((p) => p.found.length);
    const actions: Action[] = [];
    const rows: Row[] = plans.map((p) => {
      const index =
        actions.push({
          label: p.name,
          key: `popper-list:${p.name}`,
          run: () => (p.found.length ? apply(layout, back, [p]) : undefined),
        }) - 1;
      return {
        text: p.name,
        detail: [
          p.found.length ? t('{found} sur {total} dans la borne', { found: p.found.length, total: p.total }) : t('Aucune des {total} tables n’est dans la borne', { total: p.total }),
          p.found.length && p.missing.length ? tn(p.missing.length, '{n} introuvable', '{n} introuvables') : undefined,
        ]
          .filter(Boolean)
          .join(' · '),
        badges: p.existing ? [t('Existe déjà : complétée, jamais écrasée')] : [],
        tone: p.found.length ? undefined : 'quiet',
        icon: 'list',
        action: index,
        pick: true,
      };
    });
    const total = usable.reduce((n, p) => n + p.add.length, 0);
    actions.push(
      {
        label: usable.length ? tn(usable.length, 'Créer la collection', 'Créer les {n} collections') : t('Aucune collection à créer'),
        detail: usable.length ? (total ? tn(total, '{n} table à y ranger', '{n} tables à y ranger') : t('Tout y est déjà')) : t('Aucune table de ces listes n’est dans la borne'),
        icon: 'plus',
        tone: usable.length && total ? 'ok' : undefined,
        run: () => (usable.length ? apply(layout, back, usable) : undefined),
      },
      { label: t('Une autre installation…'), detail: t('Choisir son dossier'), icon: 'folder', run: () => void choose(back) },
      { label: t('Retour'), icon: 'back', run: back },
    );
    return {
      heading: t('Reprendre les listes de Popper'),
      icon: 'list',
      subheading: [layout.root, tn(plans.length, '{n} liste', '{n} listes')].join(' · '),
      lead: lead(),
      sections: [{ title: t('Ses listes de lecture'), rows }],
      actions,
      back,
      listStart: t('créer la collection de cette liste'),
    };
  }

  function apply(layout: InstallationLayout, back: () => void, plans: PopperCollectionPlan[]): void {
    const collections = host.collections();
    const results = collections ? collections.apply(plans) : [];
    host.openCustom(() => buildDone(layout, back, plans, results));
  }

  function buildDone(layout: InstallationLayout, back: () => void, plans: PopperCollectionPlan[], results: PopperCollectionResult[]): Built {
    const again = () => openLists(layout, back);
    const made: Row[] = results.map((r) => ({
      text: r.name,
      detail: r.created ? tn(r.added, 'Créée : {n} table', 'Créée : {n} tables') : r.added ? t('Complétée : {added} ajoutées aux {already} qu’elle avait', { added: r.added, already: r.already }) : t('Déjà complète : {n} tables', { n: r.already }),
      tone: 'ok',
      icon: 'list',
    }));
    const missing: Row[] = plans.filter((p) => p.found.length && p.missing.length).map((p) => ({ text: p.name, detail: someTitles(p.missing), tone: 'warning' }));
    return {
      heading: t('Listes de Popper reprises'),
      icon: 'list',
      lead: t('Les collections sont dans Menu système > Tables > Collections ; une table s’y ajoute ou s’en retire sur sa fiche (« Favoris et collections… »).'),
      sections: [
        { title: t('Collections'), rows: made.length ? made : [{ text: t('Rien n’a été créé'), detail: t('Aucune table de ces listes n’est dans la borne.'), tone: 'quiet' }] },
        ...(missing.length ? [{ title: t('Tables des listes introuvables dans la borne'), rows: missing }] : []),
      ],
      actions: [
        { label: t('Retour aux listes'), icon: 'list', run: again },
        { label: t('Retour'), icon: 'back', run: back },
      ],
      back,
    };
  }

  /**
   * Après l'installation de tables reprises de Popper : une collection par liste dont au moins une de ces tables fait
   * partie (`vpx` : leurs chemins dans l'installation d'origine), créée ou complétée avec toutes les tables de la liste
   * déjà dans la borne. Les lignes dites à l'écran qui suit l'installation.
   */
  function afterImport(layout: InstallationLayout, vpx: string[]): Row[] {
    try {
      const collections = host.collections();
      if (!collections) return [];
      const taken = new Set(vpx.map((v) => path.resolve(v).toLowerCase()));
      const lists = popperListsOf(layout).filter((l) => l.games.some((g) => g.file && taken.has(path.resolve(g.file).toLowerCase())));
      const plans = plansOf(layout, new Set(lists.map((l) => l.name)));
      const results = collections.apply(plans);
      const rows: Row[] = results.map((r) => ({
        text: r.created ? t('Collection « {name} » créée', { name: r.name }) : t('Collection « {name} » complétée', { name: r.name }),
        detail: r.created ? t('{n} tables, dans l’ordre de la liste de Popper', { n: r.added }) : t('{added} tables ajoutées aux {already} qu’elle avait', { added: r.added, already: r.already }),
        tone: 'ok',
      }));
      const absent = plans.filter((p) => p.found.length && p.missing.length).reduce((n, p) => n + p.missing.length, 0);
      if (rows.length && absent) rows.push({ text: tn(absent, '{n} table des listes n’est pas dans la borne', '{n} tables des listes ne sont pas dans la borne'), detail: t('« Reprendre les listes de Popper » (Collections) les dit, liste par liste'), tone: 'quiet' });
      return rows;
    } catch (error) {
      console.log(`Listes de Popper : collections non créées (${(error as Error).message}).`); // i18n-ignore : journal
      return [];
    }
  }

  const lead = () =>
    t('Chaque liste de lecture de Popper devient une collection personnelle du même nom, avec celles de ses tables qui sont dans la borne, dans l’ordre de la liste. Une collection du même nom est complétée, jamais écrasée ; les tables de la liste introuvables dans la borne sont signalées. L’installation de Popper ne change pas.');

  return { open, afterImport };
}
