// Qui voit quelle table : le seul endroit où le contrôle parental (réglé pour toute la borne) et les
// limites du profil Enfant (liste blanche du profil) se rejoignent. Les listes de tables de la roue,
// du téléphone, de la recherche, de la table surprise… passent toutes par ici ; aucune ne refait ce calcul.
//
// Une règle, qui vaut pour tous les profils : une table protégée l'emporte sur toute permission large d'un
// Enfant (moteur, fabricant, décennie). Les tables protégées sont celles de la borne (parental.ts les garde avec
// son réglage), pas celles du joueur actif.

export interface ReachParental {
  tableAllowed(id: string): boolean;
  tableProtected(id: string): boolean;
  readonly settings: { hidden: boolean };
}

export interface ReachChild {
  child(): boolean;
  tableAllowed(id: string): boolean;
}

export function createTableReach(host: { parental: ReachParental; child: ReachChild }) {
  const { parental, child } = host;
  const self = {
    /**
     * La table est ouverte à qui joue. `remote` : une vue sans déverrouillage possible (téléphone, amis, statistiques),
     * où une table protégée reste fermée même après le PIN.
     */
    open(id: string, remote = false): boolean {
      return child.tableAllowed(id) && (remote ? !parental.tableProtected(id) : parental.tableAllowed(id));
    },
    /** Une table fermée : protégée, ou hors de la liste blanche du profil Enfant. */
    shut(id: string): boolean {
      return parental.tableProtected(id) || !child.tableAllowed(id);
    },
    /** Les tables d'une liste que le joueur a le droit de voir. */
    browse<T extends { id: string }>(tables: readonly T[], remote = false): T[] {
      return tables.filter((table) => self.open(table.id, remote));
    },
    /**
     * Une étagère de la roue montre-t-elle cette table ? Un Enfant : seulement ce qui lui est ouvert (le masquage est
     * toujours actif pour lui). Les autres : tout, sauf si le réglage « masquer » est mis et que la table est verrouillée.
     */
    shelved(id: string): boolean {
      return child.child() ? self.open(id) : !parental.settings.hidden || parental.tableAllowed(id);
    },
  };
  return self;
}

export type TableReach = ReturnType<typeof createTableReach>;
