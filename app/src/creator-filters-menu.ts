// Les filtres de l'avant-première du Catalogue : catégorie et groupe, simulateur, usage, écrans, format des
// médias, nature, jeu VPS. Chaque critère se règle d'un appui (la valeur suivante, puis « tous »), aux flippers
// comme au clavier. L'état du filtre vit ici ; l'avant-première (creator-catalog-menu.ts) ne fait que l'afficher.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import {
  filterActive,
  kindsOfGroup,
  t,
  tn,
  VPX_MINS,
  WORK_DEFINITIONS,
  WORK_GROUPS,
  WORK_LANGUES,
  WORK_KIND_GROUP,
  WORK_NATURES,
  WORK_ORIENTATIONS,
  WORK_SIMULATORS,
  WORK_SUPPORTS,
  WORK_USAGES,
  workGroupLabel,
  workKindLabel,
  workMatches,
  type CatalogWork,
  type WorkFilter,
  type WorkGroup,
  workKinds,
  type WorkKind,
} from '@cyberpinball/core';
import { nextOf, PROP_LABEL } from './creator-work-props-menu';
import type { Action, Built, Row } from './library';

export interface CreatorFiltersHost {
  library: { openCustom(build: () => Built, at?: number): void };
}

/** Les jeux VPS que citent les créations de l'index, pour le critère « Jeu ». */
function vpsGamesOf(works: CatalogWork[]): { id: string; titre: string }[] {
  const games = new Map<string, string>();
  for (const w of works) for (const x of w.fiche?.tables ?? []) if (x.vps && !games.has(x.vps)) games.set(x.vps, x.titre);
  return [...games].map(([id, titre]) => ({ id, titre })).sort((a, b) => a.titre.localeCompare(b.titre));
}

export function createCreatorFilters(host: CreatorFiltersHost) {
  let filter: WorkFilter = {};

  /** Les créations de l'index qui passent le filtre. Une création sans fiche ne peut répondre à aucun critère : elle disparaît dès qu'un filtre est réglé. */
  const visible = (works: CatalogWork[]): CatalogWork[] => (filterActive(filter) ? works.filter((w) => w.fiche && workMatches(w.fiche, filter)) : works);

  const label = <K extends keyof typeof PROP_LABEL>(group: K, value: string | number | boolean | undefined): string | undefined =>
    value === undefined ? undefined : (PROP_LABEL[group] as Record<string, () => string>)[String(value)]?.();

  function build(works: CatalogWork[], back: () => void): Built {
    const games = vpsGamesOf(works);
    const kindsHere = (filter.groupe ? kindsOfGroup(filter.groupe) : (works.flatMap((w) => (w.fiche ? workKinds(w.fiche) : [])) as WorkKind[])).filter((k, i, all) => all.indexOf(k) === i);
    const lines: { label: string; value: string | undefined; next: () => void }[] = [];
    const add = (name: string, value: string | undefined, next: () => void) => lines.push({ label: name, value, next });
    const set = (change: (f: WorkFilter) => void) => () => {
      const next = { ...filter };
      change(next);
      // Un critère retiré ne reste pas à undefined : le filtre vide doit être vide.
      filter = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as WorkFilter;
    };

    add(t('Groupe'), filter.groupe ? workGroupLabel(filter.groupe) : undefined, set((f) => {
      f.groupe = nextOf(WORK_GROUPS, f.groupe);
      if (f.categorie && f.groupe && WORK_KIND_GROUP[f.categorie] !== f.groupe) f.categorie = undefined;
    }));
    add(t('Catégorie'), filter.categorie ? workKindLabel(filter.categorie) : undefined, set((f) => (f.categorie = nextOf(kindsHere, f.categorie))));
    add(t('Simulateur'), label('simulateur', filter.simulateur), set((f) => (f.simulateur = nextOf(WORK_SIMULATORS, f.simulateur))));
    add(t('Version de VPX'), label('vpxMin', filter.vpxMin), set((f) => (f.vpxMin = nextOf(VPX_MINS, f.vpxMin))));
    add(t('Usage'), label('usage', filter.usage), set((f) => (f.usage = nextOf(WORK_USAGES, f.usage))));
    add(t('Langue'), label('langue', filter.langue), set((f) => (f.langue = nextOf(WORK_LANGUES, f.langue))));
    add(t('Écrans'), label('ecrans', filter.ecrans), set((f) => (f.ecrans = nextOf([2, 3] as const, f.ecrans))));
    add(t('DMD'), filter.dmd === undefined ? undefined : PROP_LABEL.dmd[String(filter.dmd) as 'true' | 'false'](), set((f) => (f.dmd = f.dmd === undefined ? true : f.dmd ? false : undefined)));
    add(t('Format'), label('orientation', filter.orientation), set((f) => (f.orientation = nextOf(WORK_ORIENTATIONS, f.orientation))));
    add(t('Définition'), label('definition', filter.definition), set((f) => (f.definition = nextOf(WORK_DEFINITIONS, f.definition))));
    add(t('Support'), label('support', filter.support), set((f) => (f.support = nextOf(WORK_SUPPORTS, f.support))));
    add(t('Nature'), label('nature', filter.nature), set((f) => (f.nature = nextOf(WORK_NATURES, f.nature))));
    add(t('Jeu VPS'), games.find((g) => g.id === filter.vps)?.titre, set((f) => (f.vps = nextOf(games.map((g) => g.id), f.vps))));

    const shown = visible(works).length;
    const rows: Row[] = lines.map((l, i) => ({ text: l.label, detail: l.value ?? t('Tous'), icon: l.value ? ('check' as const) : ('filter' as const), action: i, pick: true, ...(l.value ? {} : { tone: 'quiet' as const }) }));
    const here = (at: number) => host.library.openCustom(() => build(works, back), at);
    const actions: Action[] = [
      ...lines.map((l, i) => ({
        label: l.label,
        key: `filtre-${i}`,
        run: () => {
          l.next();
          here(i);
        },
      })),
      ...(filterActive(filter)
        ? [{
            label: t('Tout effacer'),
            icon: 'close' as const,
            run: () => {
              filter = {};
              here(0);
            },
          }]
        : []),
      { label: t('Voir les créations'), detail: t('{n} sur {total}', { n: shown, total: works.length }), icon: 'back', tone: 'ok', run: back },
    ];
    return {
      heading: t('Filtrer le Catalogue'),
      icon: 'filter',
      subheading: t('{n} sur {total}', { n: shown, total: works.length }),
      lead: t('Chaque appui passe à la valeur suivante, puis revient à « Tous ». Une création qui n’a pas coché une propriété ne répond pas à ce critère.'),
      sections: [{ rows }],
      actions,
      back,
    };
  }

  // ---------- Parcourir par catégorie ----------

  /** Les créations qui passent tous les critères sauf la catégorie : de quoi compter chaque catégorie. */
  const apart = (works: CatalogWork[]): CatalogWork[] => {
    const others: WorkFilter = { ...filter };
    delete others.groupe;
    delete others.categorie;
    return filterActive(others) ? works.filter((w) => w.fiche && workMatches(w.fiche, others)) : works;
  };
  const countOf = (works: CatalogWork[], has: (kind: WorkKind) => boolean): number => apart(works).filter((w) => w.fiche && workKinds(w.fiche).some((k) => has(k))).length;
  const howMany = (n: number): string => (n ? tn(n, '{n} création', '{n} créations') : t('Aucune pour l’instant'));

  /** Retient une catégorie, un groupe entier, ou rien. */
  const pickKind = (groupe: WorkGroup | undefined, categorie: WorkKind | undefined): void => {
    const next: WorkFilter = { ...filter };
    delete next.groupe;
    delete next.categorie;
    if (groupe) next.groupe = groupe;
    if (categorie) next.categorie = categorie;
    filter = next;
  };

  /** Les catégories d'un groupe, chacune avec son nombre de créations : un appui la retient. */
  function buildGroup(works: CatalogWork[], group: WorkGroup, back: () => void, done: () => void): Built {
    const kinds = kindsOfGroup(group);
    const entries: { label: string; count: number; icon: 'layers' | 'folder'; groupe?: WorkGroup; categorie?: WorkKind }[] = [
      { label: t('Tout : {group}', { group: workGroupLabel(group) }), count: countOf(works, (k) => WORK_KIND_GROUP[k] === group), icon: 'layers', groupe: group },
      ...kinds.map((k) => ({ label: workKindLabel(k), count: countOf(works, (x) => x === k), icon: 'folder' as const, categorie: k })),
    ];
    const chosen = (e: (typeof entries)[number]): boolean => (e.categorie ? filter.categorie === e.categorie : filter.groupe === group && !filter.categorie);
    return {
      heading: workGroupLabel(group),
      icon: 'layers',
      subheading: t('Catégories'),
      lead: t('Choisis une catégorie : l’avant-première n’affiche plus que ses créations.'),
      sections: [{ rows: entries.map((e, i) => ({ text: e.label, detail: howMany(e.count), icon: e.icon, action: i, pick: true, ...(chosen(e) ? { badges: [t('Choisie')] } : {}), ...(e.count ? {} : { tone: 'quiet' as const }) })) }],
      actions: [
        ...entries.map((e, i) => ({
          label: e.label,
          key: `categorie-${i}`,
          run: () => {
            pickKind(e.groupe, e.categorie);
            done();
          },
        })),
        { label: t('Retour'), icon: 'back' as const, run: back },
      ],
      back,
    };
  }

  /**
   * Les quatre groupes de catégories en tête de l'avant-première, chacun avec son nombre de créations, et
   * la catégorie retenue s'il y en a une (un appui la retire). Les actions s'ajoutent à celles de l'écran, à partir de `base`.
   */
  function shelf(works: CatalogWork[], base: number, show: (build: () => Built) => void, again: () => void): { rows: Row[]; actions: Action[] } {
    const rows: Row[] = [];
    const actions: Action[] = [];
    if (filter.groupe || filter.categorie) {
      rows.push({ text: t('Catégorie : {name}', { name: filter.categorie ? workKindLabel(filter.categorie) : workGroupLabel(filter.groupe!) }), detail: t('Appuie pour tout afficher'), icon: 'check', action: base + actions.length, pick: true, tone: 'ok' });
      actions.push({
        label: t('Toutes les catégories'),
        key: 'categorie-toutes',
        run: () => {
          pickKind(undefined, undefined);
          again();
        },
      });
    }
    for (const group of WORK_GROUPS) {
      const n = countOf(works, (k) => WORK_KIND_GROUP[k] === group);
      rows.push({ text: workGroupLabel(group), detail: howMany(n), icon: 'layers', action: base + actions.length, pick: true, ...(n ? {} : { tone: 'quiet' as const }) });
      actions.push({ label: workGroupLabel(group), key: `groupe-${group}`, opens: false as const, run: () => show(() => buildGroup(works, group, again, again)) });
    }
    return { rows, actions };
  }

  return {
    shelf,
    state: (): WorkFilter => filter,
    active: (): boolean => filterActive(filter),
    visible,
    build,
  };
}

export type CreatorFilters = ReturnType<typeof createCreatorFilters>;
