// Fin d'un défilement en douceur dans un vrai Chromium, pour les bancs qui en déclenchent.
//
// 23/12/2026, train de fusion arrêté : le banc des listes qui débordent jugeait le défilement fini
// quand la liste ne bougeait plus depuis quelques relevés. Sous la charge d'une suite, l'animation
// n'avait pas encore démarré : l'appui suivant partait de la cible de la page en cours (voulu, comme
// un flipper appuyé deux fois vite), les deux pages s'enchaînaient, et la page du milieu n'était
// jamais relevée (« cartes jamais montrées en entier »). Une liste immobile n'est donc pas une liste
// arrivée : on note la position demandée et on attend qu'elle soit atteinte.

/** À mettre dans le preload du banc (contextIsolation: false) : retient la dernière position demandée. */
export const SCROLL_GOAL_PRELOAD = String.raw`
const scrollTo = Element.prototype.scrollTo;
Element.prototype.scrollTo = function (...args) {
  if (args[0]?.top !== undefined) window.__scrollGoal = { node: this, top: args[0].top };
  return scrollTo.apply(this, args);
};
`;

/**
 * Expression à évaluer dans la page : la position demandée qui n'est pas encore atteinte, sinon null.
 * Une liste remplacée par un rendu ne compte plus (la neuve reçoit sa propre demande).
 */
export const SCROLL_PENDING = String.raw`(() => {
  const g = window.__scrollGoal;
  return g && g.node.isConnected && Math.abs(g.node.scrollTop - g.top) > 1 ? g.top : null;
})()`;
