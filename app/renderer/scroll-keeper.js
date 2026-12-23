// Défilement des listes gardé d'un rendu à l'autre : le seul endroit qui fait défiler une liste
// (frontend.js et library.js pour le menu, settings.js pour les réglages de VPX).
//
// Chaque état reçu du processus principal redessine l'écran : les listes sont neuves et
// repartent en haut. Octobre 2026, « Chargement : propositions » de The Matrix : pendant un
// téléchargement, chaque tic de progression redessinait la liste, puis l'élément choisi y était
// ramené (scrollIntoView). Impossible de parcourir les autres propositions à la molette ;
// même chose sur tout écran qui se met à jour seul (Téléchargements, Récupérés et attendus…).
//
// La règle : la position d'une liste ne suit que les gestes de l'utilisateur. Un rendu remet
// chaque liste où elle était ; l'élément choisi n'est ramené dans la vue que lorsque le choix
// change (flippers, Tab, clic) ou qu'un autre écran s'ouvre. Une ligne choisie aux boutons se
// tient alors au milieu de la partie visible de sa liste (05/12/2026, « Joueurs en ligne » : elle
// collait au bord, sans rien montrer de la suite) ; aux deux bouts, la liste s'arrête. Un choix
// à la souris ne déplace la liste que pour le montrer : rien ne bouge sous le pointeur. Une liste dont le contenu change
// de nature garde sa clé à elle (data-scroll-key) : elle repart alors du haut.
// Ce qu'on voit ne bouge pas non plus : l'élément choisi, s'il était dans la vue, reste au même
// endroit de sa liste quand une mise à jour insère quelque chose au-dessus (le bandeau « Non
// connecté » d'un site qui arrive en tête des propositions de GOTG poussait la tuile choisie
// hors de la galerie, octobre 2026) ; s'il y était entier et qu'il grandit (pastille « Choisi,
// à enregistrer »), la liste avance juste assez pour qu'il le reste.
//
// Un écran ouvert directement sur un élément plus bas (médias reçus d'un ami, octobre 2026) : la
// liste y est amenée, puis les images des cartes se chargent, grandissent et le repoussent hors de
// la vue. Tant que l'utilisateur n'a fait aucun geste, le choix fait à l'ouverture (ou au dernier
// changement) reste donc entier dans la vue, à chaque rendu comme à chaque image chargée.
//
// Une liste que l'utilisateur a éloignée du choix (molette, barre de défilement) porte
// data-user-scroll jusqu'au prochain changement de choix : le garde-fou de mise en page ne lui
// reproche pas un choix hors de la vue.
//
// Diagnostic : une liste qui défile sans geste de l'utilisateur (molette, pointeur, clavier dans
// la page) ni rendu d'ici est notée dans la console et relevée par le garde-fou de mise en page
// (app/src/layout-check.ts, « défilement sans geste »). Le test defilement.test.ts refuse tout
// scrollIntoView ou scrollTop posé ailleurs que dans ce fichier.

const CyberScroll = (() => {
  /** Un défilement dans ce délai après un geste de l'utilisateur est le sien. */
  const GESTURE_MS = 1500;
  let lastGesture = -Infinity;
  /** Le dernier geste vu par la page est-il celui d'un pointeur (souris, doigt) ? */
  let pointed = false;
  /** Position posée ici (ou suivie d'un geste) : un événement scroll qui l'atteint est attendu. */
  const expected = new WeakMap();
  const drifts = [];

  const gesture = (event) => {
    lastGesture = Date.now();
    pointed = /^(pointer|mouse|touch)/.test(event?.type ?? '');
  };
  for (const type of ['wheel', 'pointerdown', 'mousedown', 'keydown', 'touchstart']) {
    document.addEventListener(type, gesture, { capture: true, passive: true });
  }
  /** Un clic ou un doigt vient de choisir (les boutons de la borne, eux, ne passent pas par la page). */
  const byPointer = () => pointed && Date.now() - lastGesture <= GESTURE_MS;

  const positionOf = (node) => [node.scrollTop || 0, node.scrollLeft || 0];
  const same = (a, b) => Boolean(a && b) && Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1;

  /** Nom d'un élément dans sa clé : balise, classe de base, clé de contenu éventuelle. */
  const baseOf = (node) => `${node.tagName}.${typeof node.className === 'string' ? node.className.trim().split(/\s+/)[0] : ''}${node.dataset?.scrollKey ? `[${encodeURIComponent(node.dataset.scrollKey)}]` : ''}`;

  /** Chemin de l'élément depuis `root`, d'un rendu à l'autre : base et rang parmi les frères de même base. */
  function keyOf(node, root) {
    const parts = [];
    for (let n = node; n && n !== root; n = n.parentElement) {
      const base = baseOf(n);
      let rank = 0;
      for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (baseOf(s) === base) rank++;
      parts.push(`${base}:${rank}`);
    }
    return parts.reverse().join('>');
  }

  /** L'élément du nouveau rendu qui porte cette clé. */
  function find(root, key) {
    let node = root;
    for (const part of key.split('>')) {
      const at = part.lastIndexOf(':');
      const base = part.slice(0, at);
      let rank = Number(part.slice(at + 1));
      let next;
      for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
        if (baseOf(c) === base && rank-- === 0) {
          next = c;
          break;
        }
      }
      if (!next) return undefined;
      node = next;
    }
    return node;
  }

  const byUser = (node) => node.dataset?.userScroll !== undefined;

  /** Éléments défilés sous `root` (ou éloignés du choix par l'utilisateur), avec leur position. */
  function scrolled(root) {
    const out = [];
    for (const node of root.querySelectorAll('*')) {
      const at = positionOf(node);
      if (at[0] || at[1] || byUser(node)) out.push([node, at]);
    }
    return out;
  }

  // Un défilement que ni un geste ni ce fichier n'explique : noté pour le diagnostic.
  document.addEventListener(
    'scroll',
    (event) => {
      const node = event.target;
      if (!node || node.nodeType !== 1 || !node.isConnected) return;
      const now = positionOf(node);
      if (same(expected.get(node), now)) return;
      if (Date.now() - lastGesture > GESTURE_MS) {
        const drift = `${keyOf(node, document.body)} → ${now[0]}`;
        drifts.push(drift);
        console.warn(`Défilement sans geste de l'utilisateur : ${drift}`);
      } else node.dataset.userScroll = '';
      expected.set(node, now);
    },
    { capture: true, passive: true },
  );

  /** La liste qui fait défiler `node` (sans mise en page, comme sous linkedom : aucune). */
  function listOf(node) {
    if (typeof getComputedStyle !== 'function') return undefined;
    for (let n = node.parentElement; n; n = n.parentElement) {
      if (/^(auto|scroll)$/.test(getComputedStyle(n).overflowY ?? '') && n.scrollHeight > n.clientHeight) return n;
    }
    return undefined;
  }

  // Positions dans la mise en page de la liste, jamais à l'écran : le plateau d'une borne est
  // tourné (transform), et getBoundingClientRect y mesure l'axe d'écran, pas celui où la liste
  // défile ; un choix qui débordait passait pour entier (médias reçus d'un ami, octobre 2026).
  /** Haut de `node` dans la page, d'après la mise en page (offsetTop), sans défilement ni rotation. */
  const layoutTop = (node) => {
    let y = 0;
    for (let n = node; n; n = n.offsetParent) y += (n.offsetTop || 0) + (n !== node ? n.clientTop || 0 : 0);
    return y;
  };
  /** Haut de `node` dans le contenu de sa liste, quel que soit son défilement. */
  const contentTop = (node, list) => layoutTop(node) - layoutTop(list) - (list.clientTop || 0);
  /** Écart entre le haut de `node` et celui de la vue de sa liste. */
  const offsetIn = (node, list) => contentTop(node, list) - list.scrollTop;
  /** `node` entier dans la vue de sa liste. */
  const wholeIn = (node, list) => {
    const offset = offsetIn(node, list);
    return offset >= -1 && offset + node.offsetHeight <= list.clientHeight + 1;
  };

  /**
   * `node` au milieu de la partie visible de sa liste : sous les en-têtes accrochés et au-dessus du
   * bas, d'après la réserve de défilement (scroll-padding). Seule sa liste bouge, et le navigateur
   * l'arrête aux deux bouts. Un élément plus haut que la vue y entre par son haut, juste sous le
   * bord du cadre : `nearest` montrait son bas en descendant, et son haut restait caché (16/12/2026,
   * « Publier une création » : la carte choisie passait sous le bandeau de la liste).
   */
  function middle(node, list) {
    list.scrollTop = middleTop(node, list);
  }

  /** Position où middle() mettrait `list` pour y montrer `node`, sans la déplacer. */
  function middleTop(node, list) {
    const style = getComputedStyle(list);
    const before = parseFloat(style.scrollPaddingBlockStart) || 0;
    const view = list.clientHeight - before - (parseFloat(style.scrollPaddingBlockEnd) || 0);
    const top = contentTop(node, list) - before - Math.max(0, (view - node.offsetHeight) / 2);
    return Math.round(Math.max(0, Math.min(list.scrollHeight - list.clientHeight, top)));
  }

  /** Amène le choix `node` dans la vue : `block` de scrollIntoView, ou 'middle' (au milieu de sa liste). */
  function bring(node, block, pointer) {
    node.scrollIntoView?.({ block: block === 'middle' ? 'nearest' : block, inline: 'nearest' });
    if (block !== 'middle' || pointer) return;
    const list = listOf(node);
    if (list) middle(node, list);
  }

  /**
   * Gardien d'une fenêtre : capture(root) juste avant de redessiner `root`, settle(root, screen)
   * juste après. `screen` nomme l'écran (un autre écran repart du haut). `reveal` donne les
   * éléments choisis à garder visibles, [sélecteur, block] : 'middle' pour les lignes et les cartes
   * d'une liste, 'nearest' pour ce qui reste accroché en place (onglets, touches).
   */
  function keeper(reveal) {
    let last;
    let captured = [];
    /** capture() a précédé ce rendu : on sait ce qui était défilé avant lui. */
    let fresh = false;
    let anchors = [];
    /** Choix amené dans la vue sans geste de l'utilisateur depuis : il y reste entier (images chargées ensuite). */
    let revealed;
    const chosenIn = (root) => reveal.flatMap(([selector, block]) => [...root.querySelectorAll(selector)].map((node) => [node, block]));
    /** Le choix tout juste amené est-il encore à garder entier (aucun geste depuis) ? */
    const stillRevealed = () => revealed !== undefined && lastGesture < revealed.at;
    /** Ramène dans la vue le choix qui en déborde, sauf dans une liste que l'utilisateur a déplacée. */
    function keepWhole(root) {
      for (const [node, block] of chosenIn(root)) {
        const list = listOf(node);
        if (!list || byUser(list)) continue;
        // Tant que le choix vient d'être amené au milieu, il y revient quand les cartes grandissent.
        const centred = block === 'middle' && !revealed.pointer;
        if (!centred && wholeIn(node, list)) continue;
        bring(node, block, revealed.pointer);
        expected.set(list, positionOf(list));
      }
    }
    // Une image ou une vidéo chargée change la hauteur des cartes : le choix tout juste amené reste entier.
    for (const type of ['load', 'loadedmetadata']) {
      document.addEventListener(
        type,
        (event) => {
          if (!stillRevealed() || !revealed.root.isConnected || !revealed.root.contains(event.target)) return;
          keepWhole(revealed.root);
        },
        { capture: true, passive: true },
      );
    }
    return {
      capture(root) {
        captured = scrolled(root).map(([node, at]) => [keyOf(node, root), at, byUser(node), pendingOf(node)]);
        fresh = true;
        // Élément choisi dans la vue de sa liste : il y restera à la même place.
        anchors = [];
        chosenIn(root).forEach(([node], rank) => {
          const list = listOf(node);
          if (!list || !root.contains(list)) return;
          const offset = offsetIn(node, list);
          if (offset + node.offsetHeight > 0 && offset < list.clientHeight) anchors.push([rank, offset, wholeIn(node, list)]);
        });
      },
      settle(root, screen) {
        const chosen = chosenIn(root);
        const selection = chosen.map(([node]) => node.dataset?.act ?? keyOf(node, root)).join('|');
        const sameScreen = last !== undefined && last.screen === screen;
        // Listes déplacées ici, même revenues en haut : leurs événements scroll sont attendus.
        const moved = new Set();
        /** Pages d'un flipper en cours d'animation : la liste neuve les finit (un rendu ne les arrête pas à mi-chemin). */
        const resumes = [];
        if (sameScreen) {
          for (const [key, [top, left], user, pending] of captured) {
            const node = find(root, key);
            if (!node) continue;
            node.scrollTop = top;
            node.scrollLeft = left;
            if (user) node.dataset.userScroll = '';
            if (pending) resumes.push([node, pending]);
            moved.add(node);
          }
        }
        if (sameScreen && selection === last.selection) {
          // Même choix : le rang parmi les éléments choisis désigne le même élément.
          for (const [rank, offset, whole] of anchors) {
            const node = chosen[rank]?.[0];
            const list = node && listOf(node);
            if (!list) continue;
            list.scrollTop += offsetIn(node, list) - offset;
            if ((whole || stillRevealed()) && !byUser(list) && !wholeIn(node, list)) node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            moved.add(list);
          }
          // Poussé tout entier hors de la vue (rien d'ancré) : ramené tant qu'aucun geste n'a suivi.
          if (stillRevealed()) keepWhole(root);
          // En dernier : poser scrollTop ensuite arrêterait l'animation. Un autre choix, lui, est amené dans la vue.
          for (const [node, pending] of resumes) resume(node, pending);
        } else {
          revealed = { root, at: Date.now(), pointer: byPointer() };
          for (const [node, block] of chosen) {
            bring(node, block, revealed.pointer);
            for (let n = node.parentElement; n; n = n.parentElement) {
              moved.add(n);
              delete n.dataset?.userScroll;
            }
          }
        }
        for (const node of moved) expected.set(node, positionOf(node));
        // Rien n'était défilé avant le rendu et rien ne l'a été ici : le rendu n'a pu défiler aucun
        // élément (un élément neuf part du haut, l'ancrage du défilement ne déplace qu'une liste déjà
        // défilée). Relire la position de chaque élément de la page forçait alors sa mise en page à
        // chaque appui, roue des tables comprise (13/11/2026, fluidité de la roue).
        if (!fresh || captured.length || moved.size) for (const [node, at] of scrolled(root)) expected.set(node, at);
        fresh = false;
        captured = [];
        anchors = [];
        last = { screen, selection };
      },
    };
  }

  // ---------- Texte lu aux boutons (zone de lecture, packages/core/src/reading.ts) ----------

  /** Part de la vue qu'avance une page : deux lignes de la précédente restent, pour ne pas perdre le fil. */
  const READING_PAGE = 0.85;
  /** Page en cours d'animation : sa cible, le temps qu'elle l'atteigne. */
  const paging = new WeakMap();

  /** Page en cours d'animation dans `list` (pas encore arrivée), undefined sinon. */
  function pendingOf(list) {
    const pending = paging.get(list);
    return pending && Date.now() < pending.until && Math.abs((list.scrollTop || 0) - pending.target) > 1 ? pending : undefined;
  }

  /** Position de `list`, ou la cible de sa page en cours d'animation : un second appui rapide part de là. */
  function scrollAt(list) {
    return pendingOf(list)?.target ?? (list.scrollTop || 0);
  }

  /** La liste neuve d'un rendu finit la page que l'ancienne animait. */
  function resume(list, pending) {
    paging.set(list, pending);
    if (typeof list.scrollTo === 'function') list.scrollTo({ top: pending.target, behavior: 'smooth' });
    else list.scrollTop = pending.target;
  }

  /**
   * Une page plus bas (`dir` 1) ou plus haut (-1) dans `list`, en douceur. C'est un geste de
   * l'utilisateur (un flipper, que la page ne voit pas passer) : la liste ne ramène plus le choix.
   */
  function page(list, dir) {
    gesture();
    const max = list.scrollHeight - list.clientHeight;
    const target = Math.max(0, Math.min(max, Math.round(scrollAt(list) + dir * list.clientHeight * READING_PAGE)));
    list.dataset.userScroll = '';
    paging.set(list, { target, until: Date.now() + 800 });
    if (typeof list.scrollTo === 'function') list.scrollTo({ top: target, behavior: 'smooth' });
    else list.scrollTop = target;
  }

  /**
   * Où en est la lecture de `list` : dépasse-t-elle, haut et bas visibles, part lue (en %). Pendant
   * une page animée, d'après sa cible : un second appui rapide sait déjà qu'on est au bout.
   */
  function readingAt(list) {
    const slack = 2;
    const max = list.scrollHeight - list.clientHeight;
    const at = scrollAt(list);
    const overflow = max > slack;
    return {
      overflow,
      top: at <= slack,
      bottom: at >= max - slack,
      read: overflow ? Math.min(100, Math.round(((at + list.clientHeight) / list.scrollHeight) * 100)) : 100,
    };
  }

  // ---------- Contenu qu'un flipper passerait sans le montrer (packages/core/src/listpaging.ts) ----------

  /**
   * Autour du choix `node`, dans la liste qui le fait défiler : un flipper vers le haut (`up`) ou vers
   * le bas (`down`) passerait-il du contenu sans le montrer ? `before` et `after` sont les éléments où
   * il mènerait (l'ordre des flippers), undefined s'il n'y en a pas. Vrai d'un côté quand la liste
   * peut encore défiler de ce côté et :
   * - que le voisin n'est pas dans cette liste : il n'y reste rien à choisir de ce côté (les cartes
   *   d'activité au-dessus du premier message d'une conversation, 23/12/2026) ;
   * - ou que le voisin, amené au milieu de la vue (middle), laisserait caché ce qui le sépare de la
   *   vue d'aujourd'hui (un long bloc entre deux éléments, ou le choix lui-même hors de la vue après
   *   quelques pages).
   * La partie visible s'entend sous les en-têtes accrochés (scroll-padding). undefined hors d'une
   * liste qui défile.
   */
  function skipped(node, before, after) {
    const list = listOf(node);
    if (!list) return undefined;
    const slack = 2;
    const at = scrollAt(list);
    const max = list.scrollHeight - list.clientHeight;
    const style = getComputedStyle(list);
    const padTop = parseFloat(style.scrollPaddingBlockStart) || 0;
    const padBottom = parseFloat(style.scrollPaddingBlockEnd) || 0;
    /** Partie visible de la liste posée à `top`, dans les coordonnées de son contenu. */
    const seen = (top) => [top + padTop, top + list.clientHeight - padBottom];
    const [from, to] = seen(at);
    const here = contentTop(node, list);
    /**
     * Partie visible une fois le voisin choisi, s'il est dans la même liste et du bon côté : celui
     * d'un tour (du premier au dernier) n'est pas un voisin, il n'y a plus rien de ce côté.
     */
    const next = (other, side) => {
      if (!other || other === node || listOf(other) !== list || side * (contentTop(other, list) - here) < 0) return undefined;
      return seen(middleTop(other, list));
    };
    const above = next(before, -1);
    const below = next(after, 1);
    // Sans voisin de ce côté : seulement ce qui est caché au-delà du choix lui-même. Des onglets
    // accrochés en haut de la liste (posés en tête du contenu) ne cachent rien au-dessus d'eux :
    // la liste défilée plus bas, le flipper fait le tour comme avant.
    const hiddenAbove = Math.min(here, from);
    const hiddenBelow = list.scrollHeight - Math.max(here + (node.offsetHeight || 0), to);
    return {
      up: at > slack && (above ? above[1] < from - slack : hiddenAbove > slack),
      down: at < max - slack && (below ? below[0] > to + slack : hiddenBelow > slack),
    };
  }

  /** Une page plus haut ou plus bas dans la liste qui fait défiler `node` (le choix reste où il est). */
  function pageAround(node, dir) {
    const list = listOf(node);
    if (list) page(list, dir);
  }

  /**
   * Déplacement à l'écran (pointeur, boîtes de getBoundingClientRect) rendu dans les axes de la page :
   * plateau tourné (data-rotation, frontend.css), les deux diffèrent. Les tailles de mise en page, elles,
   * se lisent par offsetWidth et offsetHeight.
   */
  function unturn(dx, dy) {
    const turn = Number(document.documentElement?.dataset?.rotation) || 0;
    if (turn === 90) return { x: dy, y: -dx };
    if (turn === 180) return { x: -dx, y: -dy };
    if (turn === 270) return { x: -dy, y: dx };
    return { x: dx, y: dy };
  }

  return {
    keeper,
    page,
    unturn,
    readingAt,
    skipped,
    pageAround,
    listOf,
    /** Geste simulé (autopilote des essais) : le défilement qui suit est voulu. */
    gesture,
    /** Défilements sans geste relevés depuis le dernier appel (garde-fou de mise en page). */
    takeDrifts: () => drifts.splice(0),
  };
})();

if (typeof module === 'object') module.exports = { CyberScroll };
