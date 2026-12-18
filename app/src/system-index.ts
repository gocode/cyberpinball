// Index vivant de la recherche du Menu système (17/12/2026). La liste écrite à la main des réglages
// rangés dans les écrans (systemsearch-places.ts) en oubliait la plupart : « score » ne trouvait pas
// « Scores de la table », une ligne de l'écran de la Roue. Ici, l'index se relève sur les écrans
// eux-mêmes : chaque entrée déclare son écran (ProvidedSystemItem.screen), chaque ligne qui ouvre un
// écran le déclare (Action.opens) ; on construit ces écrans, sans jamais valider une ligne, et chacune
// de leurs lignes devient un résultat possible, avec le chemin pour l'atteindre.
//
// Construire un écran ne fait rien d'autre que le décrire : c'est ce qui rend l'exploration sûre. Une
// ligne qui ouvre un écran sans le déclarer est signalée au journal quand on la valide (library.ts,
// « Index de recherche »), et le décompte des ouvertures non déclarées ne peut que baisser
// (index-recherche.test.ts).

import { rowName, SYSTEM_ITEM_IDS, t, type ScreenRow, type SystemItemId } from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem } from './library-types';

/** Profondeur au plus, en écrans traversés depuis celui de l'entrée. */
export const INDEX_DEPTH = 6;
/** Lignes au plus : un écran qui liste des milliers d'éléments ne noie pas la recherche. */
export const INDEX_MAX_ROWS = 6000;

/** Un écran traversé pour atteindre une ligne : la construction déclarée, et la ligne qui l'ouvre. */
export interface IndexStep {
  readonly opens: () => Built;
  readonly label: string;
  readonly key?: string;
}

export interface SystemIndexHost {
  item(id: SystemItemId): ProvidedSystemItem | undefined;
  shown(id: SystemItemId): boolean;
  /** Les actions qu'un écran montre ici (le mode invité et l'Enfant n'en voient qu'une partie). */
  visible(built: Built): readonly Action[];
}

/**
 * Une ligne qui ouvre un écran : `opens` et `run` d'un coup, pour qu'ils ne divergent jamais.
 * `open` : library.openCustom ; `at` : la ligne sous le curseur à l'ouverture.
 */
export function opening(open: (build: () => Built, at?: number) => void, build: () => Built, at?: () => number | undefined): Pick<Action, 'opens' | 'run'> {
  return { opens: build, run: () => open(build, at?.()) };
}

/** Les lignes qui ne sont pas des résultats : on ne cherche pas « Retour ». */
function generic(): ReadonlySet<string> {
  return new Set([t('Retour'), t('Annuler'), t('Fermer')]);
}

/** Toutes les lignes des écrans du Menu système que cette borne montre, dans la langue affichée. */
export function systemIndex(host: SystemIndexHost): ScreenRow[] {
  const rows: ScreenRow[] = [];
  const visited = new Set<() => Built>();
  const skip = generic();
  const failed: string[] = [];

  const walk = (parent: SystemItemId, build: () => Built, steps: readonly IndexStep[], headings: readonly string[]): void => {
    if (visited.has(build) || steps.length > INDEX_DEPTH || rows.length >= INDEX_MAX_ROWS) return;
    visited.add(build);
    let built: Built;
    try {
      built = build();
    } catch (error) {
      failed.push(`${parent}${headings.length ? ` › ${headings.join(' › ')}` : ''} : ${(error as Error)?.message ?? String(error)}`);
      return;
    }
    // L'écran de l'entrée porte son nom, déjà dans le chemin ; les suivants, leur titre.
    const here = steps.length ? [...headings, built.heading] : headings;
    for (const action of host.visible(built)) {
      if (action.field || !action.label || skip.has(action.label)) continue;
      if (rows.length >= INDEX_MAX_ROWS) break;
      rows.push({ parent, steps, headings: here, label: action.label, ...(action.key !== undefined ? { key: action.key } : {}), ...(action.detail ? { detail: action.detail } : {}) });
      if (action.opens) walk(parent, action.opens, [...steps, { opens: action.opens, label: action.label, ...(action.key !== undefined ? { key: action.key } : {}) }], here);
    }
  };

  for (const id of SYSTEM_ITEM_IDS) {
    if (id === 'search' || !host.shown(id)) continue;
    const screen = host.item(id)?.screen;
    if (screen) walk(id, screen, [], []);
  }
  if (failed.length) console.warn(`Index de recherche : écrans impossibles à construire (${failed.join(' ; ')}).`); // i18n-ignore : journal
  return rows;
}

/** La ligne de `actions` qui correspond à `wanted` : même clé, même libellé, ou même nom sans la valeur. */
export function rowIndex(actions: readonly Action[], wanted: { readonly label: string; readonly key?: string; readonly opens?: (() => Built) | false }): number {
  if (wanted.opens) {
    const same = actions.findIndex((a) => a.opens === wanted.opens);
    if (same >= 0) return same;
  }
  if (wanted.key !== undefined) {
    const keyed = actions.findIndex((a) => a.key === wanted.key);
    if (keyed >= 0) return keyed;
  }
  const exact = actions.findIndex((a) => a.label === wanted.label);
  if (exact >= 0) return exact;
  const name = rowName(wanted.label);
  return actions.findIndex((a) => rowName(a.label) === name);
}
