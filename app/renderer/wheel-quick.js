// Les réglages rapides de la roue (app/src/wheel-quick.ts, feuille wheel-quick.css) : une carte posée
// au-dessus de la roue, qui reste visible et change à chaque appui. Les touches sont lues par le
// processus principal ; la page ne fait que dessiner la vue qu'il envoie. La souris la traverse.

(() => {
  let host;
  /** Ouverte au dernier dessin : l'entrée ne se rejoue qu'à l'ouverture. */
  let wasOpen = false;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const icon = (name, className) => (typeof cyberIcon === 'function' ? cyberIcon(name, className) : el('span', className));

  function draw(view) {
    const card = el('section', `wq-card${wasOpen ? '' : ' wq-enter'}`);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', view.heading);

    const head = el('header', 'wq-head');
    head.append(icon('wheel', 'wq-head-icon'), el('h2', 'wq-title', view.heading));
    card.append(head);

    // Une grille commune : icône, nom, valeur ; chaque ligne en sous-grille (colonnes alignées).
    const list = el('ol', 'wq-lines');
    view.lines.forEach((line, i) => {
      const chosen = i === view.cursor;
      // L'intertitre d'un groupe (« Son », avant les volumes) : une ligne de la grille, jamais choisie.
      if (line.section) list.append(el('li', 'wq-section', line.section));
      const row = el('li', `wq-line${chosen ? ' chosen' : ''}${line.opens ? ' opens' : ''}${line.adjusting ? ' adjusting' : ''}`);
      row.dataset.row = line.key;
      if (chosen) row.setAttribute('aria-current', 'true');
      const value = el('span', 'wq-value');
      if (line.opens) value.append(el('span', 'wq-value-text', line.value), icon('chevron-right', 'wq-go'));
      else {
        value.append(icon('chevron-left', 'wq-step'));
        // Un volume : sa jauge, à gauche du nombre.
        if (typeof line.level === 'number') {
          const gauge = el('span', 'wq-gauge');
          gauge.style.setProperty('--level', String(Math.max(0, Math.min(100, line.level)) / 100));
          value.append(gauge);
        }
        value.append(el('span', 'wq-value-text', line.value), icon('chevron-right', 'wq-step'));
      }
      row.append(icon(line.icon, 'wq-icon'), el('span', 'wq-name', line.name), value);
      list.append(row);
    });
    card.append(list);

    const foot = el('footer', 'wq-foot');
    foot.append(el('p', 'wq-detail', view.detail), el('p', 'wq-hint', view.hint));
    card.append(foot);
    host.replaceChildren(card);
  }

  function update(view) {
    host ??= document.getElementById('wheel-quick');
    if (!host) return;
    if (!view) {
      host.hidden = true;
      host.replaceChildren();
      wasOpen = false;
      return;
    }
    host.hidden = false;
    // En liste, la carte se cale sur les rangées de la roue (wheel-quick.css).
    host.dataset.layout = view.layout || '';
    draw(view);
    wasOpen = true;
  }

  window.CyberWheelQuick = { update };
})();
