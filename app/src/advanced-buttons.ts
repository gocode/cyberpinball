// « Boutons avancés », second écran des boutons du jeu (assistant complet et étape seule) : les boutons
// facultatifs d'actions de VPX qu'aucun encodeur n'envoie d'office (Crédit 2 à 4, Fire, règles, mode
// debug, mode nuit). Le premier écran ne montre que les boutons ordinaires ; celui-ci, que les avancés,
// avec le même récapitulatif : un clic (ou précédent, suivant, valider) relève l'un d'eux.

/** Une ligne de la liste des boutons : un bouton (son indice dans les boutons du jeu). */
export type ButtonRow = { kind: 'item'; index: number };

/**
 * Lignes montrées par un écran : les boutons ordinaires, ou, au second écran (`advanced`), les seuls
 * boutons avancés. Les boutons de l'interface n'ont pas d'avancés : tous y sont ordinaires.
 */
export function buttonRows(items: readonly { advanced?: boolean }[], advanced = false): ButtonRow[] {
  return items.flatMap((b, index): ButtonRow[] => (Boolean(b.advanced) === advanced ? [{ kind: 'item', index }] : []));
}
