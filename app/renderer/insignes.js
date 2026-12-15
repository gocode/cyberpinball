// Insignes des divisions de la ligue (14/12/2026) : les dessins retenus par le mainteneur (style D2,
// formes pleines, flammes derrière le bouclier), un fichier par division dans insignes/. Montrés en
// image : leurs dégradés restent dans leur fichier, deux insignes côte à côte ne se mélangent pas.
'use strict';

(() => {
  const DIVISIONS = ['argent', 'or', 'platine', 'diamant'];

  /** L'image d'une division ; undefined : nom inconnu. */
  function node(division, className) {
    if (!DIVISIONS.includes(division)) return undefined;
    const img = document.createElement('img');
    img.className = `insigne ${className || ''}`.trim();
    img.src = `insignes/division-${division}.svg`;
    img.alt = '';
    img.draggable = false;
    return img;
  }

  window.CyberInsignes = { node };
})();
