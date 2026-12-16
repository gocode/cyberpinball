// Les filtres de l'avant-première du Catalogue : catégorie et groupe, simulateur, usage, écrans, format des
// médias, nature, jeu VPS. Chaque critère se règle d'un appui (la valeur suivante, puis « tous »), aux flippers
// comme au clavier. L'état du filtre vit ici ; l'avant-première (creator-catalog-menu.ts) ne fait que l'afficher.

import {
  filterActive,
  kindsOfGroup,
  t,
  VPX_MINS,
  WORK_DEFINITIONS,
  WORK_GROUPS,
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
    const kindsHere = (filter.groupe ? kindsOfGroup(filter.groupe) : (works.flatMap((w) => w.fiche?.parties.map((p) => p.sorte) ?? []) as WorkKind[])).filter((k, i, all) => all.indexOf(k) === i);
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

  return {
    state: (): WorkFilter => filter,
    active: (): boolean => filterActive(filter),
    visible,
    build,
  };
}

export type CreatorFilters = ReturnType<typeof createCreatorFilters>;
