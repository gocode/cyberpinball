// Dessin des didacticiels (packages/core/src/didacticiel.ts) : la carte d'une leçon, puis le
// bandeau « C'est ça ! ». Le même dessin sert la roue (frontend.html, #didacticiel) et la partie
// (didacticiel-partie.html). Les textes viennent du processus principal, déjà traduits. La carte
// n'est redessinée que si elle change : les animations du schéma ne repartent pas à chaque état reçu.
(() => {
  let shown;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** Flèche de 44 de long, pointe à droite (d = 1) ou à gauche (d = -1). */
  const sideArrow = (x, d) => `<path class="ls-arrow" d="M${x} 173h${d * 44}m${-d * 15} -14l${d * 15} 14l${-d * 15} 14"/>`;

  /** La borne de face : les boutons du geste en vert, animés ; celui qui est tenu reste enfoncé, sans flèche. */
  function cabinet(view) {
    const [first, second] = view.pressed;
    const magna = view.magna;
    const sides = magna
      ? `<g class="ls-on ${first ? 'ls-in-left' : 'ls-push-left'}"><rect class="ls-cap" x="238" y="150" width="34" height="46" rx="9"/></g>
         <g class="ls-on ${second ? 'ls-in-right' : 'ls-push-right'}"><rect class="ls-cap" x="640" y="150" width="34" height="46" rx="9"/></g>
         ${first ? '' : sideArrow(178, 1)}${second ? '' : sideArrow(734, -1)}
         <text class="ls-lab ls-end" x="160" y="168" data-label="left1"></text><text class="ls-lab ls-end" x="160" y="200" data-label="left2"></text>
         <text class="ls-lab" x="752" y="168" data-label="right1"></text><text class="ls-lab" x="752" y="200" data-label="right2"></text>`
      : '';
    const front = magna
      ? '<circle class="ls-cap" cx="324" cy="370" r="20"/>'
      : `<g class="ls-on ${first ? 'ls-in' : 'ls-push'}"><circle class="ls-cap" cx="300" cy="370" r="20"/></g>
         <g class="ls-on ${second ? 'ls-in' : 'ls-push'}"><circle class="ls-cap" cx="366" cy="370" r="20"/></g>
         ${first ? '' : '<path class="ls-arrow" d="M184 370H262m-15 -14l15 14l-15 14"/>'}
         ${second ? '' : '<path class="ls-arrow" d="M366 462V408m-14 15l14 -15l14 15"/>'}
         <text class="ls-lab ls-end" x="166" y="380" data-label="credit"></text><text class="ls-lab" x="396" y="466" data-label="start"></text>`;
    const holder = el('div', 'ls-picture');
    holder.innerHTML = `<svg viewBox="0 0 912 474" role="img">
      ${sides}
      <rect class="ls-cap" x="220" y="222" width="34" height="46" rx="9"/><rect class="ls-cap" x="658" y="222" width="34" height="46" rx="9"/>
      <text class="ls-end" x="200" y="254" data-label="flipper"></text><text x="712" y="254" data-label="flipper"></text>
      <path class="ls-body" d="M296 14H616L664 286H248Z"/>
      <path class="ls-thin" d="M322 40H590L630 262H282Z"/>
      <path class="ls-thin ls-bat" d="M352 190l66 38M560 190l-66 38"/>
      <circle class="ls-thin" cx="410" cy="92" r="20"/><circle class="ls-thin" cx="502" cy="92" r="20"/><circle class="ls-thin" cx="456" cy="138" r="20"/>
      <path class="ls-body" d="M236 286H676V314H236Z"/>
      <path class="ls-body" d="M248 314H664V426H248Z"/>
      <rect class="ls-thin" x="400" y="334" width="112" height="80" rx="6"/>
      ${front}
    </svg>`;
    for (const label of holder.querySelectorAll('[data-label]')) label.textContent = view.labels[label.dataset.label];
    holder.firstElementChild.setAttribute('aria-label', view.labels.picture);
    return holder;
  }

  function exit(choice, { key, text }) {
    const node = el('div', `ls-exit ls-${choice}`);
    const pill = el('span', 'ls-key');
    if (choice === 'never') pill.append(el('i'));
    pill.append(el('b', '', key));
    node.append(pill, el('span', '', text));
    // À la souris (bureau), un clic répond comme le bouton de la borne.
    node.addEventListener('click', () => window.cyber?.act?.({ type: 'lesson', choice }));
    return node;
  }

  function card(view, entering) {
    const node = el('section', `ls-card${view.holding ? ' ls-holding' : ''}${entering ? ' ls-enter' : ''}`);
    const exits = el('div', 'ls-exits');
    exits.append(exit('later', view.later), exit('never', view.never));
    node.append(el('h2', 'ls-title', view.title), el('p', 'ls-text', view.text), cabinet(view), exits);
    return node;
  }

  function learned(view) {
    const node = el('div', 'ls-learned ls-enter');
    node.append(el('strong', '', view.title), el('span', '', view.text));
    return node;
  }

  /** `view` : { card } (la leçon), { learned } (le geste vient de réussir), ou rien. */
  function update(view) {
    const host = document.getElementById('didacticiel');
    if (!host) return;
    const next = view ? JSON.stringify(view) : undefined;
    if (next === shown) return;
    const entering = !host.querySelector('.ls-card');
    shown = next;
    host.hidden = !view;
    if (!view) return host.replaceChildren();
    if (view.learned) return host.replaceChildren(learned(view.learned));
    host.replaceChildren(el('div', `ls-veil ls-veil-${view.card.lesson}`), card(view.card, entering));
  }

  window.CyberLesson = { update };
})();
