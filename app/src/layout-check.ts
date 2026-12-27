// Garde-fou de mise en page, pour les essais sans opérateur : après chaque touche
// rejouée, chaque fenêtre est inspectée dans son rendu réel. Sont signalés :
// - deux textes ou commandes qui se chevauchent à l'écran (le compte à rebours
//   dessiné sur les boutons d'action, par exemple) ;
// - un texte ou une commande qui sort de la fenêtre ; un cadre (bordure visible) aussi, même vide,
//   et une poignée de redimensionnement ;
// - un texte coupé par un conteneur qui masque ce qui dépasse (overflow: hidden),
//   lui-même compris ;
// - une image ou une vidéo qui ne se charge pas (protocole des médias non branché,
//   fichier absent, format illisible) : l'aperçu montrerait une icône cassée ;
// - une image plus grande que sa boîte, qui en sort (logo du lancement en cinéma compris) ;
// - un texte ou une icône plus petits que 20 px (plancher du design system) tels qu'on les
//   voit, réduits par un transform compris (médaillons de la roue).
// Une superposition voulue (aide, menu par-dessus le menu des tables) n'est pas un
// chevauchement : le calque du dessus a un fond opaque qui cache celui du dessous, en entier.
// Un calque opaque qui n'en cache qu'une partie (un bandeau sur le bout d'une étiquette) la coupe :
// signalé. Un calque qui laisse passer la souris (pointer-events: none) se voit quand même : il
// était hors du relevé, et le bandeau d'aide de la disposition des écrans coupait l'étiquette de
// la zone du haut sans rien dire (novembre 2026).
// Tout texte est un texte de la page : un texte écrit par la feuille de style (::before, ::after)
// échappe à ce relevé comme à la traduction, il est signalé.
// Une icône reste sur la ligne de son texte : poussée seule au-dessus (ou au-dessous) de lui par un
// retour à la ligne, elle est signalée (« Fermé en mode invité », novembre 2026).
// Une coupure voulue non plus : « … » posé par le texte ou par le conteneur qui le coupe
// (text-overflow n'est pas hérité ; il n'excuse que la largeur, jamais une ligne rognée en
// hauteur), ou nombre de lignes limité (-webkit-line-clamp) ;
// seule la partie visible d'un texte compte alors (les lignes masquées ne chevauchent rien).
// Un texte limité en lignes qui coupe vraiment doit avoir un interligne d'au moins 1,2 :
// plus serré, l'accent d'une capitale de la ligne masquée dépasse sous la dernière ligne
// gardée (Saira dépasse sa ligne de 0,24 em vers le haut).
// Un voile décoratif (data-veil) ne doit jamais passer au-dessus d'un texte : le texte
// resterait là, mais assombri (menu en borne, octobre 2026).
// Enfin, les zones marquées data-stable (menu des tables) ne doivent pas bouger d'une
// touche à l'autre : même fenêtre, même taille, même présentation, même position au
// demi-pixel près. Changer de table ne change que leur contenu.
// Sur un écran sans playfield (fronton, DMD, topper), le fond du playfield ne doit pas se voir :
// seulement les zones des rôles, sur du noir.
// Les zones du menu (data-frame : cadre du plateau d'un côté, roue, fronton et informations de
// l'autre) ne se recouvrent pas et restent dans la zone du playfield.
// Au chargement d'une table : en borne, aucun texte de l'interface sur le média ; au bureau,
// l'encart du titre et des commandes ne recouvre pas le cadre du média.
// Une liste qui défile n'a jamais de fondu (mask-image), et son choix courant s'y voit en entier.
// Le lancement en cinéma traverse les écrans : le logo qui en sort n'est pas « coupé ».
// Une liste ne défile jamais sans geste de l'utilisateur (app/renderer/scroll-keeper.js) : un
// rendu qui la ramène ailleurs, un tic de progression par exemple, est signalé.
// Un tableau en colonnes (data-aligned) : cases, lignes de base et images alignées au pixel.
// L'ordre des flippers (data-nav-order, visualOrder) est celui des éléments à choisir dans la page,
// de haut en bas : un onglet du haut atteint après la dernière ligne est signalé.
// Les problèmes vont dans la console et dans <captures>\mise-en-page.txt.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { WebContents } from 'electron';

/** Exécuté dans la page : renvoie la liste des problèmes, en clair. */
const SCRIPT = /* i18n-ignore : script de page, du code ; ses constats vont au rapport du développeur */ String.raw`(() => {
  const T = 2;
  const vw = innerWidth, vh = innerHeight;
  const label = (el) => {
    const text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    const icon = el.getAttribute('data-icon') ? '[' + el.getAttribute('data-icon') + ']' : '';
    return el.tagName.toLowerCase() + id + cls + icon + (text ? ' « ' + text + ' »' : '');
  };
  const shown = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
    }
    return true;
  };
  // Somme des rotations des ancêtres : un quart de tour couche le texte.
  const turn = (el) => {
    let angle = 0;
    for (let e = el; e; e = e.parentElement) {
      const m = getComputedStyle(e).transform.match(/^matrix\(([^)]+)\)/);
      if (m) {
        const [a, b] = m[1].split(',').map(Number);
        angle += Math.atan2(b, a);
      }
    }
    return angle;
  };
  const quarterTurned = (el) => Math.abs(Math.sin(turn(el))) > 0.7;
  // Ce qu'un conteneur laisse voir de ce qui dépasse : sa boîte s'il masque (overflow), ou celle de son
  // clip-path: inset() (la roue fait entrer et sortir ses logos par ses bords, pas par ceux de l'écran).
  // Les marges de inset() suivent la boîte de l'élément : dans une vue pivotée d'un quart de tour, son
  // haut est à droite (ou à gauche) de l'écran.
  const clipOf = (e) => {
    const s = getComputedStyle(e);
    const c = e.getBoundingClientRect();
    if (![s.overflowX, s.overflowY].every((o) => o === 'visible')) return { left: c.left, right: c.right, top: c.top, bottom: c.bottom };
    const m = /^inset\(([^)]*)\)/.exec(s.clipPath || '');
    if (!m) return undefined;
    const [t, r = t, b = t, l = r] = m[1].split(/\s+round\s+/)[0].trim().split(/\s+/);
    const len = (x, size) => (x.endsWith('%') ? (parseFloat(x) * size) / 100 : parseFloat(x));
    const local = [len(t, e.offsetHeight), len(r, e.offsetWidth), len(b, e.offsetHeight), len(l, e.offsetWidth)];
    const q = (((Math.round(turn(e) / (Math.PI / 2)) % 4) + 4) % 4);
    const side = [0, 1, 2, 3].map((i) => local[(i - q + 4) % 4]);
    return { left: c.left + side[3], right: c.right - side[1], top: c.top + side[0], bottom: c.bottom - side[2] };
  };
  // Texte réservé aux lecteurs d'écran (boîte d'un pixel rognée, clip: rect(0 0 0 0)) : il n'est pas
  // affiché, donc ni coupé ni chevauchant (le « Connecté » de la page du téléphone, 26/11/2026).
  const screenReaderOnly = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (/^rect\(0px,? 0px,? 0px,? 0px\)$/.test(s.clip) || s.clipPath === 'inset(50%)') return true;
      const r = e.getBoundingClientRect();
      if (r.width <= 1 && r.height <= 1 && [s.overflowX, s.overflowY].every((o) => o === 'hidden' || o === 'clip')) return true;
    }
    return false;
  };
  const boxes = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode()); ) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || !shown(el) || screenReaderOnly(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    // La boîte d'un texte va de l'ascendante à la descendante de la police (environ
    // 1,33 fois sa taille) : avec un interligne serré, deux lignes voisines se
    // recouvrent sans que leurs lettres se touchent. On garde la hauteur de la police.
    // Dans une vue pivotée d'un quart de tour (playfield vu de côté), cette hauteur est horizontale.
    const size = parseFloat(getComputedStyle(el).fontSize);
    const sideways = quarterTurned(el);
    for (const r of range.getClientRects()) {
      if (r.width <= 1 || r.height <= 1) continue;
      if (sideways) {
        const inset = Math.max(0, (r.width - size) / 2);
        boxes.push({ el, text: true, r: { left: r.left + inset, right: r.right - inset, top: r.top, bottom: r.bottom } });
      } else {
        const inset = Math.max(0, (r.height - size) / 2);
        boxes.push({ el, text: true, r: { left: r.left, right: r.right, top: r.top + inset, bottom: r.bottom - inset } });
      }
    }
  }
  for (const el of document.querySelectorAll('button, [data-act], input, select, textarea, svg.icon')) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 1 && r.height > 1) boxes.push({ el, r });
  }
  const problems = new Set();
  const opaque = (el) => {
    const c = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    return c && (c.length < 4 ? true : Number(c[3]) >= 0.8);
  };
  // Le calque de « top » cache-t-il « bottom » par un fond opaque, entre eux deux ? Rend ce calque.
  const masked = (top, bottom, x, y) => {
    for (let e = top; e && !e.contains(bottom); e = e.parentElement) {
      const r = e.getBoundingClientRect();
      if (opaque(e) && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return e;
    }
    return undefined;
  };
  // Un calque posé avant « top » dans un même conteneur, sans contenir « bottom » : le voile d'un moment
  // de badge (niveau.css), frère de la colonne qui porte le texte, s'y dessine dessous et passe sur la
  // roue. Il ne cache que tant qu'il est opaque à l'œil : fond et opacités des ancêtres compris (le
  // voile qui repart de zéro laissait voir la roue sous le texte du badge suivant, 18/11/2026).
  const seenOpacity = (e) => {
    let o = 1;
    for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
    return o;
  };
  const layerOver = (top, bottom, x, y) => {
    for (let e = top; e && !e.contains(bottom); e = e.parentElement) {
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) {
        if (s.contains(bottom)) continue;
        const st = getComputedStyle(s);
        if (st.position === 'static' || st.visibility === 'hidden') continue;
        const c = st.backgroundColor.match(/[\d.]+/g);
        const alpha = !c ? 0 : c.length < 4 ? 1 : Number(c[3]);
        if (alpha * seenOpacity(s) < 0.8) continue;
        const r = s.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return s;
      }
    }
    return undefined;
  };
  // Le temps d'un relevé au point, ces éléments reçoivent la souris (pointer-events), puis reprennent leur réglage.
  const touchable = (els, run) => {
    const saved = els.map((e) => [e.style.getPropertyValue('pointer-events'), e.style.getPropertyPriority('pointer-events')]);
    els.forEach((e) => e.style.setProperty('pointer-events', 'auto', 'important'));
    try {
      return run();
    } finally {
      els.forEach((e, i) => e.style.setProperty('pointer-events', saved[i][0], saved[i][1]));
    }
  };
  // Coupure voulue par ce conteneur : « … » en fin de ligne, ou lignes limitées.
  const truncates = (e) => {
    const s = getComputedStyle(e);
    return s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none');
  };
  // Partie réellement visible de chaque boîte : un conteneur qui masque ce qui dépasse
  // la rogne (ce qui dépasse est signalé plus bas comme coupé, pas comme chevauchement).
  // Pour un texte, l'élément qui le porte compte aussi (lignes masquées par line-clamp).
  const seen = boxes.map(({ el, r, text }) => {
    let v = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    for (let e = text ? el : el.parentElement; e && e !== document.body; e = e.parentElement) {
      const c = clipOf(e);
      if (!c) continue;
      v = { left: Math.max(v.left, c.left), right: Math.min(v.right, c.right), top: Math.max(v.top, c.top), bottom: Math.min(v.bottom, c.bottom) };
    }
    return v;
  });
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      // L'un derrière une fenêtre modale (rendu inerte, sous son voile), l'autre dans la fenêtre : ce qui
      // dépasse sous un panneau flottant est l'arrière-plan, pas un chevauchement (les onglets du bas
      // sous une haute feuille d'actions du téléphone, 09/12/2026).
      if (!a.el.closest('[inert]') !== !b.el.closest('[inert]')) continue;
      const va = seen[i], vb = seen[j];
      const w = Math.min(va.right, vb.right) - Math.max(va.left, vb.left);
      const h = Math.min(va.bottom, vb.bottom) - Math.max(va.top, vb.top);
      if (w <= T || h <= T) continue;
      const x = Math.max(va.left, vb.left) + w / 2;
      const y = Math.max(va.top, vb.top) + h / 2;
      // Les deux se voient au point visé, même s'ils laissent passer la souris (bandeau d'aide,
      // étiquette d'une zone) : sinon le point tomberait dessous, comme sur un troisième élément.
      const hit = touchable([a.el, b.el], () => document.elementFromPoint(x, y));
      if (!hit) continue;
      const onA = a.el === hit || a.el.contains(hit) || hit.contains(a.el);
      const onB = b.el === hit || b.el.contains(hit) || hit.contains(b.el);
      if (!onA && !onB) continue; // un troisième élément couvre les deux
      const [top, bottom] = onA ? [a.el, b.el] : [b.el, a.el];
      // Le logo du lancement en cinéma ne fait que passer sur l'écran : sur le titre du repli du
      // chargement, ce n'est ni un chevauchement ni une coupure.
      if (top.closest('.cinema')) continue;
      const at = (v) => '[' + [v.left, v.top, v.right, v.bottom].map(Math.round).join(', ') + ']';
      // Le moment d'un badge ou d'un niveau passe sur la roue sous son voile (88 %) : ce qui est
      // dessous est éteint, pas chevauché, tant que le voile est là. Une exception pour tout le moment
      // l'aurait laissé passer le texte sur une roue mal voilée.
      const cover = masked(top, bottom, x, y) ?? layerOver(top, bottom, x, y);
      if (cover) {
        // Caché en entier : voulu (un menu par-dessus un autre). En partie : coupé.
        const c = cover.getBoundingClientRect(), hidden = onA ? vb : va;
        const inside = (r) => hidden.left >= r.left - T && hidden.right <= r.right + T && hidden.top >= r.top - T && hidden.bottom <= r.bottom + T;
        if (inside(c)) continue;
        // Le voile de cette fenêtre (son frère posé avant elle) éteint déjà tout le texte : ce qui dépasse
        // de la carte est l'arrière-plan, pas une coupure (carte d'un didacticiel au bureau, 27/12/2026).
        const veil = layerOver(top, bottom, x, y);
        if (veil && inside(veil.getBoundingClientRect())) continue;
        // Un calque opaque plus large, entre les deux, le cache déjà en entier : la ligne choisie
        // (fond vert) d'un écran plein passe sur la roue du menu, que l'écran lui-même recouvre.
        let whole = false;
        for (let e = cover.parentElement; e && !e.contains(bottom); e = e.parentElement) {
          if (opaque(e) && inside(e.getBoundingClientRect())) {
            whole = true;
            break;
          }
        }
        if (whole) continue;
        // En-tête collant d'une liste qui défile (bilan de la santé de la borne) : ce qui passe dessous
        // a défilé, il n'est pas coupé.
        let sticky = false;
        for (let e = cover; e && !e.contains(bottom); e = e.parentElement) {
          if (getComputedStyle(e).position === 'sticky') {
            sticky = true;
            break;
          }
        }
        if (sticky) continue;
        problems.add('caché en partie : ' + label(bottom) + ' ' + at(hidden) + ' sous ' + label(cover).slice(0, 60) + ' ' + at(c));
        continue;
      }
      problems.add('chevauchement : ' + [label(a.el) + ' ' + at(va), label(b.el) + ' ' + at(vb)].sort().join(' et '));
    }
  }
  boxes.forEach(({ el, r }, i) => {
    // Lancement en cinéma : le logo (ou le titre de son médaillon) sort de son écran par le haut
    // et entre dans le fronton par le bas ; rogné par l'écran qu'il traverse, c'est voulu.
    if (el.closest('.cinema')) return;
    let scrolled = false;
    // Coupure voulue : « … » ou lignes limitées, par le texte lui-même ou par le premier
    // conteneur qui le coupe. Elle n'excuse que ce conteneur : ce qui en reste visible (les
    // lignes gardées) ne doit être rogné par aucun autre. Un titre limité à deux lignes dans
    // une zone haute d'une seule perdait sa première ligne sans être signalé (octobre 2026).
    let kept = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    let excuse = truncates(el);
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      const clip = [s.overflowX, s.overflowY];
      if (clip.some((o) => o === 'auto' || o === 'scroll')) { scrolled = true; break; }
      if (!clip.some((o) => o === 'hidden' || o === 'clip')) continue;
      const c = e.getBoundingClientRect();
      if (excuse || truncates(e)) {
        // « … » (text-overflow) ne vaut que pour la largeur : une ligne rognée en hauteur reste coupée.
        // Titre de la playlist du Juke-box au bureau, pris entre son intertitre et le fil d'Ariane (10/11/2026).
        // Une marge d'un cinquième de la ligne : la boîte du texte (jambages compris) dépasse un interligne serré.
        const s = getComputedStyle(e);
        const lineClamp = s.webkitLineClamp && s.webkitLineClamp !== 'none';
        // Texte couché d'un quart de tour (bande de la partie dans un encart tourné) : sa hauteur
        // de ligne est la largeur à l'écran, et son « … » coupe dans la hauteur de l'écran.
        const lying = quarterTurned(e);
        const [lo, hi] = lying ? ['left', 'right'] : ['top', 'bottom'];
        const tall = kept[hi] - kept[lo];
        if (!lineClamp && tall > T && (c[lo] - kept[lo] > Math.max(T, tall / 5) || kept[hi] - c[hi] > Math.max(T, tall / 5))) {
          problems.add('coupé en hauteur : ' + label(el) + ' par ' + label(e).slice(0, 60));
          break;
        }
        kept ={ left: Math.max(kept.left, c.left), right: Math.min(kept.right, c.right), top: Math.max(kept.top, c.top), bottom: Math.min(kept.bottom, c.bottom) };
        excuse = false;
        if (kept.right - kept.left <= T || kept.bottom - kept.top <= T) break; // ligne masquée par la coupure voulue
        continue;
      }
      if (kept.left < c.left - T || kept.right > c.right + T || kept.top < c.top - T || kept.bottom > c.bottom + T) {
        problems.add('coupé : ' + label(el) + ' par ' + label(e).slice(0, 60));
        break;
      }
    }
    // Hors de la fenêtre : la partie visible seulement (un texte coupé avec « … » reste dedans).
    const v = seen[i];
    if (!scrolled && v.right - v.left > T && v.bottom - v.top > T && (v.left < -T || v.top < -T || v.right > vw + T || v.bottom > vh + T)) problems.add('hors de la fenêtre : ' + label(el));
  });
  // Cadre (bordure visible) qui sort de la fenêtre : un panneau sans bord droit, une carte coupée,
  // même quand ses textes, eux, tiennent dedans (lecteur du Juke-box en borne, 10/11/2026). Seul
  // ce qui se voit compte : un cadre rogné par un conteneur ou dans une liste qui défile n'est
  // pas à l'écran. Un débord voulu se déclare (data-bleed).
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.cinema, [data-bleed]')) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden') continue;
    const framed = ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s['border' + side + 'Width']) >= 1 && s['border' + side + 'Style'] !== 'none' && !/rgba\([^)]*,\s*0\)|transparent/.test(s['border' + side + 'Color']));
    if (!framed) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= T || r.height <= T) continue;
    let v = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    let hidden = false;
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e);
      if ([p.overflowX, p.overflowY].some((o) => o === 'auto' || o === 'scroll')) { hidden = true; break; }
      if (![p.overflowX, p.overflowY].some((o) => o === 'hidden' || o === 'clip')) continue;
      const c = e.getBoundingClientRect();
      v = { left: Math.max(v.left, c.left), right: Math.min(v.right, c.right), top: Math.max(v.top, c.top), bottom: Math.min(v.bottom, c.bottom) };
    }
    if (hidden || v.right - v.left <= T || v.bottom - v.top <= T) continue;
    if (v.left < -T || v.top < -T || v.right > vw + T || v.bottom > vh + T) problems.add('cadre hors de la fenêtre : ' + label(el).slice(0, 80) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
  }
  // Poignée de redimensionnement (curseur -resize) qui sort de la fenêtre, même sans texte ni bordure :
  // on ne peut en saisir qu'un bout (coins du cadre du DMD et des zones de la disposition, 02/12/2026).
  for (const el of document.querySelectorAll('body *')) {
    const cursor = getComputedStyle(el).cursor;
    if (!/-resize$/.test(cursor) || (el.parentElement && getComputedStyle(el.parentElement).cursor === cursor)) continue;
    if (!shown(el) || el.closest('[data-bleed]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    if (r.left < -T || r.top < -T || r.right > vw + T || r.bottom > vh + T) problems.add('poignée hors de la fenêtre : ' + label(el).slice(0, 80) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
  }
  // Texte écrit par la feuille de style (content: 'texte' ou attr()) : hors de ce relevé (aucun nœud
  // de texte), et hors de la traduction. L'étiquette des zones de la disposition des écrans en était un.
  for (const el of document.querySelectorAll('*')) {
    for (const pseudo of ['::before', '::after']) {
      const s = getComputedStyle(el, pseudo);
      if (!s.content || s.content === 'none' || s.content === 'normal' || s.display === 'none') continue;
      const written = s.content.replace(/url\([^)]*\)|counters?\([^)]*\)/g, '');
      if (!/attr\(|[\p{L}\p{N}]/u.test(written) || !shown(el)) continue;
      problems.add('texte écrit par la feuille de style (' + pseudo + ') : ' + label(el).slice(0, 60) + ' ' + s.content.slice(0, 60));
    }
  }
  // Icône séparée de son texte par un retour à la ligne : seule au-dessus de lui (icône devant) ou
  // au-dessous (icône après). Seulement là où les deux se suivent sur une ligne : texte courant, ou
  // flex en ligne qui passe à la ligne (une grille, une colonne, les posent l'un sous l'autre exprès).
  // Dans une vue pivotée d'un quart de tour, le dessous est sur le côté.
  const along = (r, q) => (q === 1 ? { top: -r.right, bottom: -r.left } : q === 2 ? { top: -r.bottom, bottom: -r.top } : q === 3 ? { top: r.left, bottom: r.right } : { top: r.top, bottom: r.bottom });
  const rectsOf = (node) => {
    if (node.nodeType !== 3) return [...node.getClientRects()];
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  };
  // Voisin rendu le plus proche (texte non vide, ou élément affiché) ; seulement s'il porte du texte.
  const neighbour = (node, side) => {
    for (let n = node[side]; n; n = n[side]) {
      if (n.nodeType === 3) {
        if (n.textContent.trim()) return n;
        continue;
      }
      if (n.nodeType !== 1 || !shown(n)) continue;
      return (n.innerText || n.textContent || '').trim() ? n : undefined;
    }
    return undefined;
  };
  for (const icon of document.querySelectorAll('svg.icon')) {
    const parent = icon.parentElement;
    if (!parent || !shown(icon)) continue;
    const p = getComputedStyle(parent);
    if (/grid/.test(p.display)) continue;
    if (/flex/.test(p.display) && (!p.flexDirection.startsWith('row') || p.flexWrap === 'nowrap')) continue;
    const q = (((Math.round(turn(icon) / (Math.PI / 2)) % 4) + 4) % 4);
    const own = icon.getBoundingClientRect();
    if (own.width <= T || own.height <= T) continue;
    const me = along(own, q);
    const next = neighbour(icon, 'nextSibling'), prev = neighbour(icon, 'previousSibling');
    const first = next && rectsOf(next)[0], last = prev && rectsOf(prev).at(-1);
    const name = (n) => (n.nodeType === 3 ? label(n.parentElement) : label(n)).slice(0, 80);
    if (first && along(first, q).top >= me.bottom - T) problems.add('icône seule sur sa ligne, au-dessus de son texte : ' + label(icon) + ' et ' + name(next));
    if (last && me.top >= along(last, q).bottom - T) problems.add('icône seule sur sa ligne, au-dessous de son texte : ' + label(icon) + ' et ' + name(prev));
  }
  // Lignes limitées avec un interligne trop serré : l'encre de la ligne masquée dépasse.
  for (const el of document.querySelectorAll('*')) {
    const s = getComputedStyle(el);
    if (!s.webkitLineClamp || s.webkitLineClamp === 'none' || !shown(el)) continue;
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    const ratio = parseFloat(s.lineHeight) / parseFloat(s.fontSize);
    if (ratio < 1.19) problems.add('interligne trop serré (' + ratio.toFixed(2) + ') pour des lignes limitées : ' + label(el));
  }
  // Voile décoratif (data-veil) dessiné au-dessus d'un texte : le texte est là mais
  // assombri. Le voile, sans pointeur, est rendu « touchable » le temps de la mesure ; le
  // texte aussi : dans une couche passive (pointer-events: none, carte de retour de partie),
  // il manquait à la pile et son ancêtre body, sous tout voile, le faisait croire recouvert.
  const veils = [...document.querySelectorAll('[data-veil]')];
  if (veils.length) {
    const saved = veils.map((v) => v.style.pointerEvents);
    veils.forEach((v) => (v.style.pointerEvents = 'auto'));
    boxes.forEach(({ el }, i) => {
      if (veils.some((v) => v.contains(el))) return;
      const s = seen[i];
      if (s.right - s.left <= T || s.bottom - s.top <= T) return;
      const own = el.style.pointerEvents;
      el.style.pointerEvents = 'auto';
      const stack = document.elementsFromPoint((s.left + s.right) / 2, (s.top + s.bottom) / 2);
      el.style.pointerEvents = own;
      const veil = stack.findIndex((e) => veils.includes(e));
      const text = stack.findIndex((e) => e === el || el.contains(e));
      if (veil >= 0 && text >= 0 && veil < text) problems.add('sous un voile : ' + label(el));
    });
    veils.forEach((v, i) => (v.style.pointerEvents = saved[i]));
  }
  // Écran sans playfield (fronton, DMD, topper : html.annex) : rien du fond du playfield, seulement
  // les zones sur du noir (Poste à 3 écrans, octobre 2026 : le cadre 9:16 du plateau, celui du menu
  // au bureau, dessiné autour d'une bande DMD).
  if (document.documentElement.classList.contains('annex')) {
    const bg = document.getElementById('media-bg');
    if (bg && shown(bg) && bg.getBoundingClientRect().width > T) problems.add('fond du playfield sur un écran sans playfield : ' + label(bg));
  }
  // Écran de chargement d'une table (html.loading-phase, octobre 2026). En
  // borne, le média de chargement seul : aucun texte de l'interface sur le playfield, sauf le
  // repli du média (.cp-fb-loading : marque, titre, sans son libellé) et l'aide-mémoire du
  // réglage de l'affichage (.display-reminder). Au bureau, l'encart du titre et des commandes
  // ne recouvre pas le cadre du média, chants compris (20 sur un petit côté de 1080), et tient
  // dans la zone du playfield ; le repli du média est posé exactement dans le cadre.
  const page = document.documentElement;
  const zone = document.getElementById('root');
  if (page.classList.contains('loading-phase') && zone) {
    if (page.classList.contains('menu-cab')) {
      for (const { el, text } of boxes) {
        if (!text || !zone.contains(el) || el.closest('.display-reminder')) continue;
        if (el.closest('.cp-fb-loading') && !el.closest('.cp-ld-label')) continue;
        problems.add('texte sur le chargement en borne : ' + label(el));
      }
    } else {
      const card = zone.querySelector('.loading-card');
      const frame = document.getElementById('media-bg');
      const z = zone.getBoundingClientRect();
      const edge = (20 * Math.min(z.width, z.height)) / 1080;
      const grow = (r, d) => ({ left: r.left - d, right: r.right + d, top: r.top - d, bottom: r.bottom + d });
      if (!card || !shown(card)) problems.add('chargement au bureau sans l’encart du titre et des commandes');
      else if (frame) {
        const a = grow(card.getBoundingClientRect(), edge), b = grow(frame.getBoundingClientRect(), edge);
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > T && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > T) problems.add('encart du chargement sur le cadre du média : ' + label(card).slice(0, 60));
        if (a.left < z.left - T || a.top < z.top - T || a.right > z.right + T || a.bottom > z.bottom + T) problems.add('encart du chargement hors de la zone du playfield : ' + label(card).slice(0, 60));
        const standIn = zone.querySelector('.loading-fallback.in-frame');
        if (standIn && shown(standIn)) {
          const s = standIn.getBoundingClientRect(), f = frame.getBoundingClientRect();
          if (['left', 'top', 'right', 'bottom'].some((k) => Math.abs(s[k] - f[k]) > 1)) problems.add('repli du média de chargement hors du cadre : ' + label(standIn).slice(0, 60));
        }
      }
    }
  }
  // Zones du menu (data-frame : le nom de la zone de chaque cadre, « plateau » ou « menu ») : deux
  // zones différentes ne se recouvrent jamais, et aucun cadre ne sort de la zone du playfield. Au
  // bureau en 4:3 (octobre 2026), le fronton et le bandeau de la roue couvraient presque tout le
  // cadre 9:16 du plateau sans que rien ne le dise : aucun texte ne s'y chevauchait. Les cadres
  // d'une même zone peuvent se recouvrir (la roue mord sur le bas du fronton) ; un cadre qui
  // couvre toute la zone du playfield est un fond (le média du plateau en borne), pas un cadre.
  if (zone) {
    const z = zone.getBoundingClientRect();
    const frames = [...document.querySelectorAll('[data-frame]')].filter((el) => shown(el)).map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.width > T && r.height > T && !(r.width >= z.width - T && r.height >= z.height - T));
    const at = (r) => '[' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(', ') + ']';
    const name = (el) => el.dataset.frame + ' ' + label(el).split(' « ')[0];
    frames.forEach((a, i) => {
      if (a.r.left < z.left - T || a.r.top < z.top - T || a.r.right > z.right + T || a.r.bottom > z.bottom + T) problems.add('cadre hors de la zone du playfield : ' + name(a.el) + ' ' + at(a.r));
      for (const b of frames.slice(i + 1)) {
        if (a.el.dataset.frame === b.el.dataset.frame) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > T && h > T) problems.add('cadres qui se recouvrent : ' + [name(a.el) + ' ' + at(a.r), name(b.el) + ' ' + at(b.r)].sort().join(' et '));
      }
    });
  }
  // Liste qui défile : jamais de fondu (mask-image) sur elle, il fait passer la ligne du bord
  // pour désactivée (menu système, octobre 2026 : « Écrans et rôles ») ; et le choix courant
  // s'y voit en entier : ni rogné par la liste, ni caché par ce qui y reste accroché (bilan de
  // la santé). Un calque posé par-dessus la liste (attente, dialogue) n'est pas compté, ni une
// liste que l'utilisateur a lui-même éloignée du choix à la molette (data-user-scroll).
  const scrollsY = (e) => /^(auto|scroll)$/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + T;
  for (const el of document.querySelectorAll('*')) {
    if (!scrollsY(el) || !shown(el)) continue;
    const s = getComputedStyle(el);
    if ([s.maskImage, s.webkitMaskImage].some((m) => m && m !== 'none')) problems.add('fondu sur une liste qui défile : ' + label(el).slice(0, 60));
  }
  for (const el of document.querySelectorAll('.lib-action.current, .lib-row.selected, .chat-line.selected, .health-line.selected, .media-card.selected')) {
    if (!shown(el)) continue;
    let list = el.parentElement;
    while (list && list !== document.body && !scrollsY(list)) list = list.parentElement;
    // Liste éloignée du choix par l'utilisateur lui-même, à la molette (scroll-keeper.js) : voulu.
    if (!list || list === document.body || list.hasAttribute('data-user-scroll')) continue;
    const r = el.getBoundingClientRect(), c = list.getBoundingClientRect();
    let whole = r.left >= c.left - T && r.right <= c.right + T && r.top >= c.top - T && r.bottom <= c.bottom + T;
    const d = Math.min(4, r.width / 4, r.height / 4);
    const points = [[(r.left + r.right) / 2, r.top + d], [(r.left + r.right) / 2, r.bottom - d], [r.left + d, (r.top + r.bottom) / 2], [r.right - d, (r.top + r.bottom) / 2]];
    for (const [x, y] of whole ? points : []) {
      const hit = document.elementFromPoint(x, y);
      if (hit && list.contains(hit) && !el.contains(hit) && !hit.contains(el)) whole = false;
    }
    if (!whole) problems.add('choix pas entier dans sa liste : ' + label(el).slice(0, 60));
  }
  // Liste de contenu (cartes, lignes à choisir, lignes de la Santé) sur un écran qui a d'autres
  // actions : dans son cadre, avec son repère (listzones.ts, library.js zoneFrame). Sans lui, Exit
  // sort de la liste sans qu'on puisse le savoir.
  for (const body of document.querySelectorAll('.lib-body')) {
    if (!shown(body) || !body.querySelector('.lib-actions > .lib-action')) continue;
    const loose = [...body.querySelectorAll('.lib-row.pick[data-act], .media-card[data-act], .health-line[data-act]')].find((el) => !el.closest('.lib-section.options') && !el.closest('.lib-zone')?.querySelector(':scope > .lib-zone-bar .lib-zone-tag'));
    if (loose) problems.add('liste de contenu sans cadre ni repère : ' + label(loose).slice(0, 60));
  }
  // Texte qui défile sans rien à choisir dedans : les boutons doivent pouvoir le faire défiler
  // (packages/core/src/reading.ts), ce qu'il dit par data-reading (texte d'un écran du menu, détail
  // des réglages de VPX). Sans lui, seules la molette et la barre de défilement l'atteignent : les
  // nouveautés d'une mise à jour restaient hors d'atteinte sur le PinCab (30 octobre 2026). Une
  // liste de choix sans choix courant le dit par data-choices. Une liste qui a de quoi choisir est
  // atteinte en entier : au-delà de son premier ou de son dernier élément, et entre deux éléments
  // éloignés, les flippers la font défiler (packages/core/src/listpaging.ts).
  for (const el of document.querySelectorAll('*')) {
    if (!scrollsY(el) || !shown(el) || el.closest('[data-reading], [data-choices]')) continue;
    if (el.querySelector('[data-act], .selected, .current')) continue;
    problems.add('texte qui défile hors d’atteinte des boutons : ' + label(el).slice(0, 60));
  }
  // Image chargée sans pixels, vidéo en erreur : l'écran montrerait un aperçu cassé.
  for (const img of document.images) if (img.complete && img.getAttribute('src') && img.naturalWidth === 0) problems.add('image non chargée : ' + img.getAttribute('src').slice(0, 120));
  for (const video of document.querySelectorAll('video')) if (video.error) problems.add('vidéo non chargée : ' + (video.getAttribute('src') || '').slice(0, 120));
  // Image sortie de sa boîte : une grille dont la rangée suit la hauteur native de l'image ne la
  // borne plus (max-height: 100 %, height: 100 %) ; le logo du lancement en cinéma, une roue de
  // 1000 px, sortait par le bas du fronton, rogné et jamais centré (29/10/2026). Le cinéma n'est
  // pas mis à part ici : le logo s'envole avec sa boîte.
  for (const img of document.images) {
    const box = img.parentElement;
    if (!box || !img.naturalWidth || !shown(img)) continue;
    const r = img.getBoundingClientRect(), c = box.getBoundingClientRect();
    if (r.width <= T || r.height <= T) continue;
    if (r.left < c.left - T || r.top < c.top - T || r.right > c.right + T || r.bottom > c.bottom + T) problems.add('image hors de sa boîte : ' + label(img) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + ' dans ' + label(box).slice(0, 60) + ' ' + Math.round(c.width) + '×' + Math.round(c.height));
  }
  const px =1080 / Math.min(vw, vh);
  // Plancher du design system : aucun texte sous 20 px à l'échelle d'un petit côté de 1 080 px.
  // Le corps qui compte est celui qu'on voit : la police multipliée par l'échelle de chaque
  // transform au-dessus du texte. Les noms des petits médaillons de la roue, réduits par
  // scale(--s), passaient à 14 px sans que rien ne le dise : ce garde-fou ne mesurait que les
  // icônes, et le test des feuilles ne lit que les corps en cqmin.
  // Une animation qui tourne en boucle (pulsation) compte à son pas le plus petit : relevée à un
  // autre instant, elle passerait. Un glissement ou une animation qui s'arrête comptent tels
  // qu'à l'instant du relevé (les démonstrations en relèvent aussi en plein mouvement). Sont mis
  // à part : le lancement en cinéma, qui emporte le médaillon hors de l'écran ; les replis
  // (.cp-fb, fallback.js), médias dessinés à la place d'une image ou d'une vidéo du jeu, dont les
  // textes suivent la taille de leur zone comme ceux d'un média (le repli du chargement dans le
  // cadre 9:16 du bureau) ; un dernier recours voulu, déclaré par data-below-floor (encart du
  // chargement, frontend.js).
  const scaleOf = (transform) => {
    if (!transform || transform === 'none') return 1;
    let m;
    try {
      m = new DOMMatrix(transform);
    } catch {
      // Unités que DOMMatrix ne lit pas (cqh, %) : elles ne servent qu'aux translations.
      try {
        m = new DOMMatrix(transform.replace(/translate[XYZ3d]*\([^)]*\)/g, '').trim() || 'none');
      } catch {
        return 1;
      }
    }
    return Math.hypot(m.c, m.d);
  };
  const glyphScale = (el) => {
    let m = new DOMMatrix();
    let loop = 1;
    for (let e = el; e; e = e.parentElement) {
      const t = getComputedStyle(e).transform;
      if (t && t !== 'none') m = new DOMMatrix(t).multiply(m);
      for (const a of e.getAnimations()) {
        const timing = a.effect && a.effect.getComputedTiming();
        if (a.playState !== 'running' || !timing || timing.iterations !== Infinity || !a.effect.getKeyframes) continue;
        const now = scaleOf(t);
        for (const k of a.effect.getKeyframes()) if (k.transform && now > 0) loop = Math.min(loop, scaleOf(k.transform) / now);
      }
    }
    return Math.hypot(m.c, m.d) * loop * viewBoxScale(el);
  };
  // Texte d'un SVG : son corps est en unités du viewBox, que le SVG agrandit ou réduit à sa taille
  // (preserveAspectRatio par défaut, « meet » : la plus petite des deux échelles). Le schéma de la
  // borne de l'étape « Son » (viewBox de 480 de large, corps de 28) était relevé à 14 px sur le
  // playfield 4K, où il en fait 21 (02/12/2026).
  const viewBoxScale = (el) => {
    const svg = el instanceof SVGElement ? el.ownerSVGElement : null;
    const vb = svg && svg.viewBox && svg.viewBox.baseVal;
    if (!vb || !vb.width || !vb.height || !svg.clientWidth || !svg.clientHeight) return 1;
    return Math.min(svg.clientWidth / vb.width, svg.clientHeight / vb.height);
  };
  const measured = new Set();
  for (const { el, text } of boxes) {
    if (!text || measured.has(el) || el.closest('.cinema, .cp-fb, [data-below-floor]')) continue;
    measured.add(el);
    const size = parseFloat(getComputedStyle(el).fontSize) * glyphScale(el) * px;
    if (size > 0 && size < 19.5) problems.add('texte plus petit que 20 px (' + size.toFixed(1) + ' px) : ' + label(el));
  }
  // Icônes du registre (icons.js) : nom inconnu, plus petite que 20 px à l'échelle d'un petit
  // côté de 1 080 px, ou la même pour deux entrées d'un menu (data-icon-menu) : elle ne
  // distinguerait plus rien.
  for (const icon of document.querySelectorAll('svg.icon')) {
    if (!shown(icon)) continue;
    if (icon.classList.contains('icon-unknown')) problems.add('icône inconnue : ' + icon.getAttribute('data-icon'));
    const r = icon.getBoundingClientRect();
    const side = Math.min(r.width, r.height) * px;
    if (side > 0 && side < 19.5) problems.add('icône plus petite que 20 px (' + side.toFixed(1) + ' px) : ' + label(icon));
  }
  for (const menu of document.querySelectorAll('[data-icon-menu]')) {
    const seenIcons = new Map();
    for (const entry of menu.children) {
      const name = entry.querySelector('svg.icon')?.getAttribute('data-icon');
      if (!name) continue;
      if (seenIcons.has(name)) problems.add('même icône pour deux entrées d’un menu (' + name + ') : ' + label(seenIcons.get(name)) + ' et ' + label(entry));
      else seenIcons.set(name, entry);
    }
  }
  // Choix courant invisible (13/11/2026, tuiles du haut de la gestion du Juke-box : une règle plus
  // précise rendait leur fond et leur bordure, et seul l'éclat passait) : la ligne choisie doit se
  // distinguer de ses voisines de même forme, par son fond, sa bordure, sa couleur ou son contour.
  // Une ligne dont le choix est porté par une partie d'elle-même (la chronologie des Nouveautés : le
  // bloc, pas la colonne des dates) la désigne par data-choice : c'est elle qu'on compare.
  const look = (row) => {
    const el = row.querySelector(':scope > [data-choice]') ?? row;
    const s = getComputedStyle(el);
    return [s.backgroundColor, s.backgroundImage, s.borderTopColor, s.borderLeftColor, s.borderLeftWidth, s.color, s.outlineStyle, s.outlineColor, s.boxShadow].join('|');
  };
  for (const sel of document.querySelectorAll('.lib-row.selected, .lib-action.selected')) {
    if (!shown(sel) || !sel.parentElement) continue;
    const kind = sel.classList.contains('lib-row') ? 'lib-row' : 'lib-action';
    const peer = [...sel.parentElement.children].find((el) => el !== sel && el.classList.contains(kind) && !el.classList.contains('selected') && !el.classList.contains('current') && shown(el));
    if (peer && look(peer) === look(sel)) problems.add('choix courant invisible : il a le même fond, la même bordure et la même couleur que ses voisines : ' + label(sel));
  }
  // Mesures dans le repère d'une liste : dans une vue pivotée d'un quart de tour, sa gauche est en
  // haut (ou en bas) de l'écran.
  const localRect = (r, q) =>
    [
      { left: r.left, right: r.right, top: r.top, bottom: r.bottom },
      { left: r.top, right: r.bottom, top: -r.right, bottom: -r.left },
      { left: -r.right, right: -r.left, top: -r.bottom, bottom: -r.top },
      { left: -r.bottom, right: -r.top, top: r.left, bottom: r.right },
    ][q];
  // Liste à drapeaux (« Masquer un score ») : chaque texte part du même bord, qu'une ligne ait un
  // pays ou non.
  for (const list of document.querySelectorAll('.lib-rows')) {
    if (!shown(list) || !list.querySelector('.lib-row-flag')) continue;
    const q = (((Math.round(turn(list) / (Math.PI / 2)) % 4) + 4) % 4);
    const starts = [...list.querySelectorAll(':scope > .lib-row .lib-row-text')].filter(shown).map((el) => [localRect(el.getBoundingClientRect(), q).left, el]);
    const first = starts.reduce((a, b) => (b[0] < a[0] ? b : a), starts[0]);
    const last = starts.reduce((a, b) => (b[0] > a[0] ? b : a), starts[0]);
    if (starts.length > 1 && last[0] - first[0] > 0.5) problems.add('textes d’une liste qui ne partent pas du même bord (' + (last[0] - first[0]).toFixed(1) + ' px) : ' + label(first[1]) + ' et ' + label(last[1]));
  }
  // Ligne avec pastille (Joueurs en ligne) : la ligne du nom (le drapeau, ou le nom seul) part du même
  // bord que la ligne du dessous (13/11/2026 : prénoms décalés quand un joueur n'avait pas de drapeau).
  for (const row of document.querySelectorAll('.lib-row.with-avatar')) {
    if (!shown(row)) continue;
    const q = (((Math.round(turn(row) / (Math.PI / 2)) % 4) + 4) % 4);
    const first = [...row.querySelectorAll('.lib-row-line > *')].find(shown);
    const under = row.querySelector('.lib-row-detail');
    if (!first || !under || !shown(under)) continue;
    const gap = Math.abs(localRect(first.getBoundingClientRect(), q).left - localRect(under.getBoundingClientRect(), q).left);
    if (gap > 0.5) problems.add('nom décalé de sa ligne de détail (' + gap.toFixed(1) + ' px) : ' + label(row).slice(0, 60));
  }
  // Familles d'actions côte à côte (« Gérer la table ») : les titres d'une même ligne de la grille
  // commencent à la même hauteur (une marge propre à l'un les décalait).
  for (const list of document.querySelectorAll('.lib-actions')) {
    const byRow = new Map();
    for (const title of list.querySelectorAll(':scope > .lib-actions-family')) {
      if (!shown(title) || !title.style.gridRow) continue;
      (byRow.get(title.style.gridRow) ?? byRow.set(title.style.gridRow, []).get(title.style.gridRow)).push(title);
    }
    for (const titles of byRow.values()) {
      if (titles.length < 2) continue;
      const q = (((Math.round(turn(list) / (Math.PI / 2)) % 4) + 4) % 4);
      const tops = titles.map((el) => localRect(el.getBoundingClientRect(), q).top);
      const gap = Math.max(...tops) - Math.min(...tops);
      if (gap > 0.5) problems.add('titres de famille d’une même ligne pas alignés (' + gap.toFixed(1) + ' px) : ' + titles.map(label).join(' et '));
    }
  }
  // Tableaux en colonnes (data-aligned, le tableau des scores) : chaque case commence et finit au
  // même endroit sur toutes les lignes ; le texte d'une ligne partage une même ligne de base (une
  // sonde de taille nulle devant le premier texte de chaque élément) ; drapeau et pastille sont
  // centrés sur la ligne. Une demi-unité de pixel d'écart suffit à le signaler.
  for (const table of document.querySelectorAll('[data-aligned]')) {
    if (!shown(table)) continue;
    const q = (((Math.round(turn(table) / (Math.PI / 2)) % 4) + 4) % 4);
    const rect = (el) => localRect(el.getBoundingClientRect(), q);
    const rows = [...table.children].filter(shown);
    const columns = [];
    for (const row of rows) {
      if (row.children.length !== rows[0].children.length) problems.add('ligne de tableau sans toutes ses cases (' + row.children.length + ' au lieu de ' + rows[0].children.length + ') : ' + label(row));
      [...row.children].forEach((cell, i) => {
        const r = rect(cell);
        (columns[i] ??= []).push([r.left, r.right]);
        // Un texte plus large que sa case déborde sur la voisine (« 100+ » sur le drapeau) ; une case
        // qui masque ce qui dépasse (un nom abrégé par des points de suspension) l'a voulu.
        if (!cell.matches('.flag, .avatar, [data-picture]') && getComputedStyle(cell).overflowX === 'visible' && cell.scrollWidth > cell.clientWidth + 0.5) problems.add('texte qui déborde de sa case (' + (cell.scrollWidth - cell.clientWidth) + ' px) : ' + label(cell));
      });
      const probes = [];
      const seen = new Set();
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const host = n.parentElement;
        if (!n.textContent.trim() || seen.has(host) || host.closest('.flag, .avatar, [data-picture], [data-second-line]')) continue;
        seen.add(host);
        // Une ligne de tableau tient sur une ligne : un texte qui passe dessous la grandit, et
        // drapeau et pastille, centrés, ne sont plus en face du nom.
        const range = document.createRange();
        range.selectNodeContents(n);
        const tops = new Set([...range.getClientRects()].map((r) => Math.round(localRect(r, q).top)));
        if (tops.size > 1) problems.add('texte sur plusieurs lignes dans un tableau : ' + label(host));
        const probe = document.createElement('span');
        probe.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0';
        host.insertBefore(probe, n);
        probes.push([probe, host]);
      }
      const bases = probes.map(([p, host]) => [rect(p).bottom, host]);
      for (const [p] of probes) p.remove();
      const low = bases.reduce((a, b) => (b[0] < a[0] ? b : a), bases[0]);
      const high = bases.reduce((a, b) => (b[0] > a[0] ? b : a), bases[0]);
      if (bases.length > 1 && high[0] - low[0] > 0.5) problems.add('texte hors de la ligne de base (' + (high[0] - low[0]).toFixed(1) + ' px) : ' + label(low[1]) + ' et ' + label(high[1]));
      const rr = rect(row);
      const rs = getComputedStyle(row);
      const middle = (rr.top + parseFloat(rs.borderTopWidth) + parseFloat(rs.paddingTop) + rr.bottom - parseFloat(rs.borderBottomWidth) - parseFloat(rs.paddingBottom)) / 2;
      for (const pic of row.querySelectorAll(':scope > .flag, :scope > .avatar, :scope > [data-picture]')) {
        const r = rect(pic);
        if (Math.abs((r.top + r.bottom) / 2 - middle) > 0.5) problems.add('image pas centrée sur sa ligne (' + ((r.top + r.bottom) / 2 - middle).toFixed(1) + ' px) : ' + label(pic));
      }
    }
    columns.forEach((cells, i) => {
      for (const k of [0, 1]) {
        const v = cells.map((c) => c[k]);
        const gap = Math.max(...v) - Math.min(...v);
        if (gap > 0.5) problems.add('colonne ' + (i + 1) + ' décalée d’une ligne à l’autre (' + gap.toFixed(1) + ' px, bord ' + (k ? 'droit' : 'gauche') + ') : ' + label(table));
      }
    });
  }
  // Ordre de navigation (13/11/2026, onglets des Classements) : les flippers suivent l'ordre de
  // l'affichage, de haut en bas, jamais le rang des actions. L'ordre des flippers (data-nav-order,
  // visualOrder) doit être celui des éléments à choisir dans la page : un écart, et le choix remonte
  // ou redescend par-dessus d'autres éléments. Une colonne latérale (Section.side) se lit à part.
  for (const screen of document.querySelectorAll('.lib[data-nav-order]')) {
    if (!shown(screen) || screen.querySelector('.lib-content-side')) continue;
    const nav = screen.dataset.navOrder.split(',').filter(Boolean).map(Number);
    const seen = new Map();
    for (const el of screen.querySelectorAll('[data-act]')) {
      if (el.classList.contains('fixable') || !shown(el)) continue;
      let act;
      try {
        act = JSON.parse(el.dataset.act);
      } catch {
        continue;
      }
      if (act.type !== 'activate' || seen.has(act.index)) continue;
      seen.set(act.index, el);
    }
    const page = [...seen.keys()];
    const flippers = nav.filter((i) => seen.has(i));
    const at = page.findIndex((i, k) => flippers[k] !== i);
    if (at >= 0 && flippers[at] !== undefined) problems.add('ordre de navigation différent de l’affichage : ' + (at ? 'après ' + label(seen.get(page[at - 1])).slice(0, 50) + ', ' : '') + 'le flipper va à ' + label(seen.get(flippers[at])).slice(0, 50) + ' au lieu de ' + label(seen.get(page[at])).slice(0, 50));
  }
  return [...problems];
})()`;

/**
 * Position des zones data-stable de la page, et ce qui doit être égal pour les comparer (taille,
 * présentation). Un écran au repos pendant que le menu est dans le casque (frontend.css,
 * in-headset) est une autre présentation : « casque » dans la forme.
 */
const STABLE = String.raw`(() => {
  const zones = {};
  for (const el of document.querySelectorAll('[data-stable]')) {
    const r = el.getBoundingClientRect();
    zones[el.dataset.stable] = [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 2) / 2);
  }
  const shape = [innerWidth, innerHeight, document.documentElement.classList.contains('in-headset') ? 'casque' : '', ...[...document.querySelectorAll('[data-stable-shape]')].map((e) => e.dataset.stableShape)].join(' ');
  return { shape, zones };
})()`;

type Stable = { shape: string; zones: Record<string, number[]> };

/**
 * Attend la fin des animations qui en ont une (ouverture d'un écran, glissement d'une zone), deux
 * secondes au plus ; les boucles (lueurs, spectre) ne comptent pas. Sur un poste chargé, l'écran du
 * Juke-box était relevé en pleine ouverture, puis « déplacé » au relevé suivant (12/11/2026).
 */
const SETTLED = String.raw`(() => {
  const ending = document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
  if (!ending.length) return true;
  return Promise.race([Promise.all(ending.map((a) => a.finished.catch(() => undefined))), new Promise((r) => setTimeout(r, 2000))]).then(() => true);
})()`;

/** Défilements sans geste relevés par la page depuis la dernière inspection (scroll-keeper.js). */
const DRIFTS = `(typeof CyberScroll === 'object' ? CyberScroll.takeDrifts() : [])`;

/** Zones data-stable qui ont bougé depuis le relevé précédent de la même page. */
function moved(before: Stable | undefined, now: Stable): string[] {
  if (!before || before.shape !== now.shape) return [];
  const out: string[] = [];
  for (const [name, box] of Object.entries(now.zones)) {
    const old = before.zones[name];
    if (old && old.some((v, i) => Math.abs(v - box[i]!) > 0.5)) out.push(`zone déplacée : ${name} [${old.join(', ')}] → [${box.join(', ')}]`); // i18n-ignore : rapport de mise en page, pour le développeur
  }
  return out;
}

/** Problèmes de mise en page de la page affichée ; vide si tout va bien (ou si la page n'a pas répondu). */
export async function checkLayout(contents: WebContents): Promise<string[]> {
  try {
    return (await contents.executeJavaScript(SCRIPT)) as string[];
  } catch {
    return [];
  }
}

/** Relevé des problèmes d'un essai sans opérateur, écrit dans <captures>\mise-en-page.txt. */
export class LayoutReport {
  private readonly lines: string[] = [];
  /** Dernier relevé des zones stables de chaque page (par identifiant de WebContents). */
  private readonly stable = new Map<number, Stable>();

  /** Erreurs non rattrapées de chaque page suivie, pas encore relevées. */
  private readonly errors = new Map<number, string[]>();

  constructor(private readonly captureDir: string | undefined) {}

  /**
   * Erreurs non rattrapées de la page : une page qui plante peut rester vide sans que la
   * mise en page y trouve rien à redire (catalogue de traduction absent, par exemple).
   */
  private watch(contents: WebContents): string[] {
    let list = this.errors.get(contents.id);
    if (list) return list;
    const errors: string[] = [];
    list = errors;
    this.errors.set(contents.id, errors);
    contents.on('console-message', (event) => {
      if (event.level === 'error' && /^Uncaught\b/.test(event.message)) errors.push(`erreur de la page : ${event.message}`); // i18n-ignore : rapport de mise en page, pour le développeur
      // Contenu refusé par la politique de sécurité de la page (12/11/2026 : les logos animés de la roue
      // n'étaient jamais figés, la lecture de leur fichier étant refusée) : l'essai échoue.
      if (/violates (the following|the document's) Content Security Policy/.test(event.message)) errors.push(`politique de sécurité de la page : ${event.message}`); // i18n-ignore : rapport de mise en page, pour le développeur
    });
    return list;
  }

  async check(contents: WebContents, where: string): Promise<void> {
    this.record(where, await this.inspect(contents));
  }

  /**
   * Plusieurs fenêtres d'un coup : chacune a son processus de rendu, elles sont inspectées en même
   * temps, et leurs problèmes notés dans l'ordre donné. L'une après l'autre, l'assistant (quatre
   * écrans, jusqu'à 2 s d'attente des animations chacun) passait environ 5 s par touche rejouée :
   * l'essentiel des tests de l'assistant (23/11/2026).
   */
  async checkAll(pages: { contents: WebContents; where: string }[]): Promise<void> {
    const found = await Promise.all(pages.map(({ contents }) => this.inspect(contents)));
    pages.forEach(({ where }, i) => this.record(where, found[i]!));
  }

  private record(where: string, problems: string[]): void {
    for (const problem of problems) {
      const line = `${where} : ${problem}`;
      console.log(`Mise en page : ${line}`);
      this.lines.push(line);
    }
  }

  private async inspect(contents: WebContents): Promise<string[]> {
    const errors = this.watch(contents);
    await contents.executeJavaScript(SETTLED).catch(() => undefined);
    let now: Stable | undefined;
    try {
      now = (await contents.executeJavaScript(STABLE)) as Stable;
    } catch {
      now = undefined;
    }
    const shifts = now ? moved(this.stable.get(contents.id), now) : [];
    if (now) this.stable.set(contents.id, now);
    let drifts: string[] = [];
    try {
      drifts = ((await contents.executeJavaScript(DRIFTS)) as string[]).map((d) => `défilement sans geste de l'utilisateur : ${d}`); // i18n-ignore : rapport de mise en page, pour le développeur
    } catch {
      drifts = [];
    }
    return [...errors.splice(0), ...(await checkLayout(contents)), ...shifts, ...drifts];
  }

  /** Écrit le relevé (même vide : son absence voudrait dire que le contrôle n'a pas tourné). */
  save(): void {
    if (!this.captureDir) return;
    fs.mkdirSync(this.captureDir, { recursive: true });
    const text = this.lines.length ? this.lines.join('\n') : 'Aucun problème de mise en page.'; // i18n-ignore : rapport de mise en page, pour le développeur
    fs.writeFileSync(path.join(this.captureDir, 'mise-en-page.txt'), `${text}\n`, 'utf8');
    console.log(`Mise en page : ${this.lines.length} problème${this.lines.length > 1 ? 's' : ''}.`);
  }
}
