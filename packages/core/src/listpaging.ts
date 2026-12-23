// Contenu d'une liste qu'un flipper passerait sans le montrer : il fait défiler d'une page à la place.
//
// 23 décembre 2026, conversation de la messagerie sur la borne : au-dessus du premier message, les
// cartes de l'activité du joueur (scores, tableaux d'honneur) ne se choisissent pas. Le flipper passait
// du premier message à la dernière action de l'écran : impossible de remonter en haut de la liste
// aux boutons. Déjà signalé auparavant sur d'autres écrans qui débordent. Les règles, pour toute
// liste qui défile autour de l'élément choisi (lignes, bulles, cartes, onglets, actions) :
// - un flipper va d'élément à choisir en élément à choisir, comme toujours (listzones.ts) ;
// - quand il n'y a plus rien à choisir de ce côté dans la liste mais qu'elle peut encore défiler, il
//   la fait défiler d'une page, le choix restant où il est ; une fois au bout, il reprend son
//   parcours (vers les actions de l'écran, ou le tour aux deux bouts) ;
// - de même entre deux éléments séparés par plus d'une vue de contenu (un long texte, un bloc
//   d'activité) : aller au suivant le ferait passer sans le montrer ; la liste défile d'abord ;
// - un flipper tenu fait défiler page après page et s'arrête au bout, sans sortir de la liste.
// Le processus principal ne voit pas la mise en page : le rendu mesure autour du choix
// (CyberScroll.skipped, app/renderer/scroll-keeper.js) et le lui dit (ListSkip). Tant qu'il ne
// l'a pas dit, ou si le choix a changé depuis, le flipper fait comme avant.

/** Ce que le rendu mesure autour de l'élément choisi, dans la liste qui le fait défiler. */
export interface ListSkip {
  /** Action choisie au moment de la mesure : une mesure faite pour un autre choix ne vaut plus. */
  cursor: number;
  /** Un flipper vers le haut passerait du contenu sans le montrer : la liste défile d'une page à la place. */
  up: boolean;
  /** De même vers le bas. */
  down: boolean;
}

/** Ce flipper (`dir` -1 vers le haut, 1 vers le bas) fait-il défiler la liste d'une page au lieu de changer de choix ? */
export function pagesInstead(skip: ListSkip | undefined, cursor: number, dir: -1 | 1): boolean {
  if (!skip || skip.cursor !== cursor || cursor < 0) return false;
  return dir === -1 ? skip.up : skip.down;
}

/** Page demandée au rendu : appliquée une seule fois (`id` croissant), à la liste du choix `cursor`. */
export interface ListPageMove {
  id: number;
  dir: -1 | 1;
  cursor: number;
}

/** Ce que la vue dit au rendu : l'écran mesuré (`key`) et la dernière page demandée. */
export interface ListPageView {
  key: number;
  move: ListPageMove;
}

/** Mesures et pages de l'écran affiché, côté processus principal. */
export interface ListPaging {
  /** Pour la vue de l'écran `screen`. */
  view(screen: unknown): ListPageView;
  /** Mesure reçue du rendu : oubliée si elle vient d'un autre écran que `screen` (`key`). */
  measured(screen: unknown, report: ListSkip & { key: number }): void;
  /**
   * Un flipper `dir` sur le choix `cursor` de `screen` : vrai s'il fait défiler la liste d'une page
   * (demandée au rendu par la vue) au lieu de changer de choix.
   */
  page(screen: unknown, cursor: number, dir: -1 | 1): boolean;
}

/** État remis à zéro quand un autre écran s'ouvre (`key` change : une mesure en route ne vaut plus). */
export function listPaging(): ListPaging {
  let state: { screen: unknown; key: number; skip?: ListSkip; move: ListPageMove } = { screen: undefined, key: 0, move: { id: 0, dir: 1, cursor: -1 } };
  const of = (screen: unknown) => {
    if (state.screen !== screen) state = { screen, key: state.key + 1, move: { id: 0, dir: 1, cursor: -1 } };
    return state;
  };
  return {
    view(screen) {
      const s = of(screen);
      return { key: s.key, move: s.move };
    },
    measured(screen, report) {
      const s = of(screen);
      if (report.key === s.key) s.skip = { cursor: report.cursor, up: report.up, down: report.down };
    },
    page(screen, cursor, dir) {
      const s = of(screen);
      if (!pagesInstead(s.skip, cursor, dir)) return false;
      s.move = { id: s.move.id + 1, dir, cursor };
      return true;
    },
  };
}
