// Le registre des dessins de la rubrique Jeux (04/12/2026) : le décor d'un jeu selon son genre (le
// logiciel ne livre aucune image de jeu) et l'anneau d'avancement. Des gabarits, pas des icônes : les
// icônes restent au registre (icons.js).
'use strict';

(() => {
  const SVG = 'http://www.w3.org/2000/svg';
  const SKY = '#5fb4cf';
  const DECOR = {
    course: [
      ['path', { d: 'M-20 240C90 130 180 260 280 150S430 90 460 40', fill: 'none', stroke: '#0007', 'stroke-width': 64 }],
      ['path', { d: 'M-20 240C90 130 180 260 280 150S430 90 460 40', fill: 'none', stroke: '#fff7', 'stroke-width': 3, 'stroke-dasharray': '14 14' }],
      ['rect', { x: 262, y: 132, width: 44, height: 28, rx: 8, fill: SKY, transform: 'rotate(-28 284 146)' }],
    ],
    plateforme: [
      ['rect', { x: 20, y: 170, width: 110, height: 26, rx: 6, fill: '#0008' }],
      ['rect', { x: 170, y: 130, width: 90, height: 26, rx: 6, fill: '#0008' }],
      ['rect', { x: 300, y: 90, width: 100, height: 26, rx: 6, fill: '#0008' }],
      ['circle', { cx: 214, cy: 102, r: 26, fill: SKY }],
      ['circle', { cx: 62, cy: 58, r: 8, fill: '#fff9' }],
      ['circle', { cx: 98, cy: 44, r: 8, fill: '#fff9' }],
      ['circle', { cx: 134, cy: 38, r: 8, fill: '#fff9' }],
    ],
    tir: [
      ['path', { d: 'M200 70l34 86-34-18-34 18z', fill: SKY }],
      ['circle', { cx: 70, cy: 60, r: 30, fill: '#0008' }],
      ['circle', { cx: 330, cy: 110, r: 42, fill: '#0008' }],
      ['circle', { cx: 296, cy: 36, r: 5, fill: SKY }],
      ['circle', { cx: 120, cy: 150, r: 4, fill: SKY }],
      ['path', { d: 'M200 20v30', stroke: '#fff', 'stroke-width': 6, 'stroke-linecap': 'round' }],
    ],
    blocs: [0, 1, 2, 3, 4, 5, 6].map((i) => ['rect', { x: 40 + i * 48, y: 150 - (i % 3) * 34, width: 40, height: 60 + (i % 3) * 34, rx: 7, fill: [SKY, '#0008', '#fff9'][i % 3] }]),
    rythme: [
      ...[0, 1, 2, 3].map((i) => ['path', { d: `M${164 + i * 24} 20L${70 + i * 88} 220`, stroke: '#fff3', 'stroke-width': 3 }]),
      ['rect', { x: 96, y: 150, width: 52, height: 18, rx: 9, fill: '#8be23a' }],
      ['rect', { x: 214, y: 92, width: 40, height: 14, rx: 7, fill: SKY }],
      ['rect', { x: 262, y: 176, width: 58, height: 20, rx: 10, fill: SKY }],
    ],
  };

  const shape = (tag, attrs) => {
    const node = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
    return node;
  };

  function decor(kind) {
    const svg = shape('svg', { viewBox: '0 0 400 220', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    for (const [tag, attrs] of DECOR[kind] ?? DECOR.blocs) svg.append(shape(tag, attrs));
    return svg;
  }

  /** L'anneau d'avancement ; sans pourcentage, la piste seule. */
  function ring(percent) {
    const svg = shape('svg', { viewBox: '0 0 320 320' });
    const circle = { cx: 160, cy: 160, r: 148, fill: 'none', 'stroke-width': 8 };
    svg.append(shape('circle', { ...circle, stroke: '#17302b' }));
    if (percent) svg.append(shape('circle', { ...circle, stroke: '#8be23a', 'stroke-linecap': 'round', 'stroke-dasharray': `${(930 * percent) / 100} 930`, transform: 'rotate(-90 160 160)' }));
    return svg;
  }

  window.CyberGameArt = { decor, ring };
})();
