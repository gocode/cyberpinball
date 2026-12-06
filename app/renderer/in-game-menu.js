// Réglages en partie (in-game-menu.ts, packages/core/src/dmdplace.ts) : une page par écran de la
// borne, transparente, par-dessus VPX en pause. Sur l'écran qui porte le DMD, son cadre : tiré à la
// souris pour le déplacer (jusque sur un autre écran), par un coin pour le redimensionner. Sur
// l'écran du plateau, le panneau, posé dans la zone du plateau et tourné vers le joueur, du côté
// opposé au DMD quand il est sur le même écran. Ce qu'elle montre arrive du processus principal,
// textes déjà traduits ; elle ne renvoie que les gestes de la souris.

const $ = (id) => document.getElementById(id);
const frame = $('frame');
const zoneBox = $('zone');
const turn = $('turn');
$('panel-icon').append(cyberIcon('dmd'));

/** Dernier état reçu. */
let state;

/**
 * Où est l'écran dans cette page, en pixels CSS (in-game-menu.ts, screenBox) : la fenêtre le couvre
 * d'ordinaire exactement, mais le cadre du DMD se pose sur l'écran même quand Windows l'a placée ou
 * taillée autrement (13/11/2026 : cadre qui n'atteignait pas le bas de l'écran du DMD).
 */
function box() {
  return state?.box ?? { x: 0, y: 0, width: innerWidth, height: innerHeight };
}

function act(action) {
  window.cyberInGame.act(action);
}

/** Cadre du DMD, en fractions de l'écran, là où VPX le montre. */
function renderFrame(f) {
  // Parti sur un autre écran pendant un geste : le cadre reste là, invisible, pour garder le pointeur.
  frame.hidden = !f && !drag;
  frame.classList.toggle('away', !f);
  if (!f) return;
  frame.classList.toggle('hidden-dmd', Boolean(f.hidden));
  // Aucune fenêtre du DMD de VPX dans cette partie : le cadre montre un aperçu de ce qui le remplira.
  frame.classList.toggle('preview', Boolean(f.preview));
  const b = box();
  const at = { left: b.x + f.zone.x * b.width, top: b.y + f.zone.y * b.height, width: f.zone.width * b.width, height: f.zone.height * b.height };
  frame.style.left = `${at.left}px`;
  frame.style.top = `${at.top}px`;
  frame.style.width = `${at.width}px`;
  frame.style.height = `${at.height}px`;
  // Place qui reste autour du cadre jusqu'au bord de ce qui se voit (l'écran, dans la fenêtre) : les
  // coins à tirer et l'étiquette ne la dépassent pas (in-game-menu.css, --room-*).
  const seen = { left: Math.max(0, b.x), top: Math.max(0, b.y), right: Math.min(innerWidth, b.x + b.width), bottom: Math.min(innerHeight, b.y + b.height) };
  const room = { left: at.left - seen.left, top: at.top - seen.top, right: seen.right - at.left - at.width, bottom: seen.bottom - at.top - at.height };
  for (const [side, px] of Object.entries(room)) frame.style.setProperty(`--room-${side}`, `${px}px`);
  const label = $('frame-label');
  label.textContent = f.label;
  // Étiquette sous le cadre ; dessus quand la place manque en bas ; dedans quand le DMD prend tout
  // l'écran en hauteur (la bande DMD d'une borne).
  const need = (label.offsetHeight + 16) / b.height;
  const below = 1 - (f.zone.y + f.zone.height);
  frame.dataset.label = below >= need ? 'below' : f.zone.y >= need ? 'above' : 'inside';
  // Centrée sur le cadre, puis ramenée dans l'écran quand un petit DMD est contre un bord.
  label.style.setProperty('--label-shift', '0px');
  const l = label.getBoundingClientRect();
  const shift = Math.max(seen.left - l.left, Math.min(0, seen.right - l.right));
  label.style.setProperty('--label-shift', `${shift}px`);
}

/** Places du panneau, vues du joueur, après celle qu'on préfère (dockFor). */
const DOCKS = ['bottom', 'top', 'middle', 'bottom-left', 'bottom-right', 'top-left', 'top-right', 'left', 'right'];

/**
 * Côté préféré du panneau, vu du joueur : à l'opposé du DMD. La hauteur du joueur dépend du sens
 * du plateau (rotation de la page : 90° met le haut du joueur à droite de l'écran).
 */
function dockFor(f, rotation) {
  const cx = f.zone.x + f.zone.width / 2;
  const cy = f.zone.y + f.zone.height / 2;
  const r = ((rotation % 360) + 360) % 360;
  const playerY = r === 90 ? 1 - cx : r === 180 ? 1 - cy : r === 270 ? cx : cy;
  return playerY < 0.5 ? 'bottom' : 'top';
}

const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Étendue d'un rectangle de l'écran sur la hauteur du joueur, du haut vers le bas (page tournée de r degrés). */
function playerSpan(rect, r) {
  if (r === 90) return { start: -rect.right, end: -rect.left };
  if (r === 180) return { start: -rect.bottom, end: -rect.top };
  if (r === 270) return { start: rect.left, end: rect.right };
  return { start: rect.top, end: rect.bottom };
}

/**
 * Plus petite hauteur du panneau : tout ce qui ne défile pas, trois lignes de la liste, et la
 * question « quitter sans enregistrer » entière quand elle le couvre.
 */
function shortestPanel() {
  const panel = $('panel');
  const list = $('sections');
  const line = list.querySelector('.row')?.offsetHeight ?? list.offsetHeight;
  const shortest = panel.offsetHeight - Math.max(0, list.offsetHeight - 3 * line);
  const leaving = $('leaving');
  if (leaving.hidden) return shortest;
  const asked = [...leaving.children];
  const gap = parseFloat(getComputedStyle(leaving).rowGap) || 0;
  const needed = asked.reduce((sum, child) => sum + child.offsetHeight, gap * (asked.length + 1));
  return Math.max(shortest, needed);
}

/**
 * Aucune place à sa hauteur : le panneau se raccourcit (sa liste défile) du côté, en haut ou en bas
 * du joueur, où il en reste le plus à côté du DMD. Faux quand même raccourci il ne tient nulle part.
 */
function shortenPanel(targets, order, r) {
  const panel = $('panel');
  const shortest = shortestPanel();
  let room;
  for (const { label, target } of targets) {
    for (const dock of order) {
      const side = /^(top|bottom)/.exec(dock)?.[1];
      if (!side) continue;
      frame.dataset.label = label;
      turn.dataset.dock = dock;
      const at = playerSpan(panel.getBoundingClientRect(), r);
      const dmd = playerSpan(target, r);
      const height = Math.floor(side === 'top' ? dmd.start - at.start : at.end - dmd.end);
      if (height >= shortest && (!room || height > room.height)) room = { dock, label, height, target };
    }
  }
  if (!room) return false;
  frame.dataset.label = room.label;
  turn.dataset.dock = room.dock;
  panel.style.maxHeight = `${room.height}px`;
  if (overlap(panel.getBoundingClientRect(), room.target) === 0) return true;
  panel.style.maxHeight = '';
  return false;
}

/**
 * Le panneau ne cache jamais le DMD qu'on règle quand il est sur le même écran : chaque place est
 * essayée (mesurée après rotation), la première qui laisse voir le cadre et son étiquette est gardée.
 * Sinon il se raccourcit à côté du DMD ; sinon la place qui en cache le moins.
 */
function placePanel(s) {
  $('panel').style.maxHeight = '';
  if (!s.frame) {
    turn.dataset.dock = 'middle';
    return;
  }
  const preferred = dockFor(s.frame, s.rotation);
  const order = [preferred, ...DOCKS.filter((d) => d !== preferred)];
  let best;
  const targets = [];
  // L'étiquette où renderFrame l'a mise, puis dans le cadre si le panneau la toucherait partout.
  for (const label of [frame.dataset.label, 'inside']) {
    frame.dataset.label = label;
    const f = frame.getBoundingClientRect();
    const l = $('frame-label').getBoundingClientRect();
    const margin = 12;
    const target = { left: Math.min(f.left, l.left) - margin, top: Math.min(f.top, l.top) - margin, right: Math.max(f.right, l.right) + margin, bottom: Math.max(f.bottom, l.bottom) + margin };
    targets.push({ label, target });
    for (const dock of order) {
      turn.dataset.dock = dock;
      const covered = overlap($('panel').getBoundingClientRect(), target);
      if (covered === 0) return;
      if (!best || covered < best.covered) best = { dock, label, covered };
    }
  }
  if (shortenPanel(targets, order, ((s.rotation % 360) + 360) % 360)) return;
  frame.dataset.label = best.label;
  turn.dataset.dock = best.dock;
}

/** Une ligne du menu ; `notice` : la nouvelle du bas du panneau, que la ligne ne répète pas. */
function row(item, notice) {
  const li = document.createElement('li');
  li.className = ['row', item.selected && 'selected', item.open && 'open', item.disabled && 'disabled', item.attention && 'attention'].filter(Boolean).join(' ');
  li.addEventListener('click', () => act({ op: 'item', index: item.index }));
  const label = document.createElement('span');
  label.className = 'row-label';
  label.textContent = item.label;
  li.append(label);
  if (item.open) {
    // Ligne ouverte : − et + à la souris.
    for (const [text, delta] of [['◀', -1], ['▶', 1]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'step';
      button.textContent = text;
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        act({ op: 'step', delta });
      });
      if (delta === -1) li.append(button);
      else {
        const value = document.createElement('b');
        value.className = 'row-value';
        value.textContent = item.value;
        li.append(value, button);
      }
    }
  } else if (item.value) {
    const value = document.createElement('b');
    value.className = 'row-value';
    value.textContent = item.value;
    li.append(value);
  }
  if (item.selected && item.disabled && item.disabled !== notice) {
    const why = document.createElement('span');
    why.className = 'row-why';
    why.textContent = item.disabled;
    li.append(why);
  }
  return li;
}

/**
 * La liste des lignes défile quand le panneau est plus haut que l'écran (plateau en paysage, ou beaucoup de
 * sorties). Le défilement passe par CyberScroll (scroll-keeper.js) : la liste reste où elle était d'un rendu
 * à l'autre, et la ligne choisie est amenée au milieu de la vue quand le choix change (la marge de défilement
 * du CSS reste hors du fondu).
 */
const menuScroll = CyberScroll.keeper([['.row.selected', 'middle']]);

/** Filet sur le bord de la liste là où des lignes sont cachées (.more-above, .more-below, lus par le CSS). */
function markHiddenRows(box) {
  const hiddenBelow = box.scrollTop + box.clientHeight < box.scrollHeight - 1;
  box.classList.toggle('more-above', box.scrollTop > 1);
  box.classList.toggle('more-below', hiddenBelow);
}

function renderPanel(s) {
  zoneBox.hidden = !s.panel;
  if (!s.panel) return;
  const p = s.panel;
  const b = box();
  zoneBox.style.left = `${b.x + s.zone.x * b.width}px`;
  zoneBox.style.top = `${b.y + s.zone.y * b.height}px`;
  zoneBox.style.width = `${s.zone.width * b.width}px`;
  zoneBox.style.height = `${s.zone.height * b.height}px`;
  // Cadre vu du joueur : couché quand le plateau l'est.
  const r = ((s.rotation % 360) + 360) % 360;
  const quarter = r === 90 || r === 270;
  const w = s.zone.width * b.width;
  const h = s.zone.height * b.height;
  turn.style.setProperty('--w', `${quarter ? h : w}px`);
  turn.style.setProperty('--h', `${quarter ? w : h}px`);
  turn.style.setProperty('--turn', `${r}deg`);
  $('title').textContent = p.title;
  $('detail').textContent = p.detail;
  const sectionsBox = $('sections');
  menuScroll.capture(sectionsBox);
  sectionsBox.replaceChildren(
    ...p.sections.map((section) => {
      const box = document.createElement('div');
      box.className = 'section';
      if (section.title) {
        const h2 = document.createElement('h2');
        h2.textContent = section.title;
        box.append(h2);
      }
      const ol = document.createElement('ol');
      ol.className = 'rows';
      ol.append(...section.items.map((item) => row(item, p.notice)));
      box.append(ol);
      return box;
    }),
  );
  const choices = $('choices');
  choices.hidden = !p.choices;
  choices.replaceChildren(
    ...(p.choices ?? []).map((c) => {
      const li = document.createElement('li');
      li.className = c.selected ? 'selected' : '';
      li.textContent = c.label;
      return li;
    }),
  );
  for (const [id, text] of [['live', p.live], ['notice', p.notice]]) {
    $(id).hidden = !text;
    $(id).textContent = text ?? '';
  }
  $('hint').textContent = p.hint;
  $('mouse').textContent = p.mouse;
  const leaving = $('leaving');
  leaving.hidden = !p.leaving;
  // Sous la question, la liste n'a plus de ligne choisie : c'est la question qui prend les boutons.
  sectionsBox.toggleAttribute('data-choices', Boolean(p.leaving));
  if (p.leaving) {
    $('leaving-title').textContent = p.leaving.title;
    $('leaving-hint').textContent = p.hint;
    $('leaving-choices').replaceChildren(
      ...p.leaving.choices.map((c, index) => {
        const li = document.createElement('li');
        li.className = c.selected ? 'selected' : '';
        li.textContent = c.label;
        li.addEventListener('click', () => act({ op: 'leave', index }));
        return li;
      }),
    );
  }
  placePanel(s);
  // Après placePanel : la place du panneau (côté, largeur) fixe la hauteur disponible pour la liste.
  menuScroll.settle(sectionsBox, p.title);
  markHiddenRows(sectionsBox);
  // La mise en page peut encore bouger d'un cran (polices, place du panneau) : le choix tout juste amené
  // reste entier dans la vue, recalé à l'image suivante (sans geste de l'utilisateur depuis).
  requestAnimationFrame(() => {
    menuScroll.settle(sectionsBox, p.title);
    markHiddenRows(sectionsBox);
  });
}

window.cyberInGame.onState((s) => {
  state = s;
  renderFrame(s.frame);
  renderPanel(s);
  renderRules(s.rules, box());
  document.body.classList.toggle('dirty', Boolean(s.dirty));
});

// Le DMD tiré à la souris. Le rectangle part toujours de celui du début du geste ; le processus
// principal le ramène dans l'écran, au format verrouillé, et l'aimante (sauf Alt). Le pointeur est
// aussi donné en fractions de cet écran, hors de 0..1 quand il l'a quitté : tiré hors de son
// écran, le DMD passe sur l'écran visé (planDrag, packages/core/src/zones.ts).
let drag;
let pending;
frame.addEventListener('pointerdown', (event) => {
  if (state?.frame?.hidden) return;
  const handle = event.target.closest('.handle')?.dataset.handle ?? 'move';
  drag = { handle, x0: event.clientX, y0: event.clientY, r: frame.getBoundingClientRect() };
  try {
    frame.setPointerCapture(event.pointerId);
  } catch {
    // Événement rejoué sans vrai pointeur : la suite du geste arrive quand même.
  }
  act({ op: 'grab', screen: state?.screen ?? 0 });
  event.preventDefault();
});
document.addEventListener('pointermove', (event) => {
  if (!drag) return;
  const dx = event.clientX - drag.x0;
  const dy = event.clientY - drag.y0;
  const { left, top, width, height } = drag.r;
  const h = drag.handle;
  const x = h === 'move' || h === 'nw' || h === 'sw' ? left + dx : left;
  const y = h === 'move' || h === 'nw' || h === 'ne' ? top + dy : top;
  const w = h === 'move' ? width : h === 'nw' || h === 'sw' ? width - dx : width + dx;
  const hh = h === 'move' ? height : h === 'nw' || h === 'ne' ? height - dy : height + dy;
  const first = !pending;
  // En fractions de l'écran (pas de la fenêtre) : celles que le processus principal attend.
  const b = box();
  pending = {
    op: 'drag',
    handle: h,
    rect: { x: (x - b.x) / b.width, y: (y - b.y) / b.height, width: w / b.width, height: hh / b.height },
    pointer: { x: (event.clientX - b.x) / b.width, y: (event.clientY - b.y) / b.height },
    free: event.altKey,
  };
  if (first) {
    requestAnimationFrame(() => {
      act(pending);
      pending = undefined;
    });
  }
});
document.addEventListener('pointerup', () => {
  drag = undefined;
  if (!state?.frame) frame.hidden = true;
});
