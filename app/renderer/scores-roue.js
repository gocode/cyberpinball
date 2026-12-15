// Les scores de la table centrée sur la roue (app/src/wheel-scores.ts, feuille scores-roue.css).
// Trois présentations : fenêtre en tuiles, tableau complet, bande d'une ligne. Le dessin attend que la
// roue soit arrêtée (SETTLE_MS depuis le dernier changement de table) et disparaît dès qu'elle bouge.
// Il ne lit aucune touche : aucune capture des flippers, la souris le traverse.

(() => {
  /** Délai depuis le dernier changement de table avant d'afficher (la vue envoyée par le processus principal arrive déjà un peu après). */
  const SETTLE_MS = 600;

  let host;
  /** Table et heure où elle est arrivée sur la roue. */
  let seen;
  let timer;
  let latest;
  /** Clé de ce qui est dessiné : un même contenu mis à jour ne rejoue pas l'entrée. */
  let drawn;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function hide() {
    clearTimeout(timer);
    timer = undefined;
    if (!host) return;
    host.hidden = true;
    host.replaceChildren();
    drawn = undefined;
  }

  const face = (a, className) => (typeof avatarNode === 'function' ? avatarNode(a, className) : el('span', className));
  const flag = (f, className) => (f && typeof flagNode === 'function' ? flagNode(f.code, f.src, f.name, className) : undefined);

  /** Une tuile : libellé, score en grand, qui l'a fait, et sa place. */
  function tile(tl) {
    const node = el('div', `sr-tile sr-${tl.kind} ${tl.state}`);
    node.append(el('div', 'sr-label', tl.label));
    if (tl.state !== 'ok') {
      const row = el('div', 'sr-empty');
      if (tl.kind !== 'world') row.append(face({ initials: '?' }, 'sr-av empty'));
      row.append(el('span', 'sr-note', tl.note || ''));
      node.append(row);
      return node;
    }
    node.append(el('div', 'sr-big', tl.score));
    if (tl.name || tl.face) {
      const who = el('div', 'sr-who');
      if (tl.face && tl.kind !== 'me') who.append(face(tl.face, 'sr-av'));
      const f = flag(tl.flag, 'sr-flag');
      if (f) who.append(f);
      if (tl.name && tl.kind !== 'me') who.append(el('span', 'sr-name', tl.name));
      if (tl.rank && tl.kind === 'cab') who.append(el('span', 'sr-rank', tl.rank));
      if (who.childNodes.length) node.append(who);
    }
    if (tl.kind === 'me' && tl.rank) node.append(el('div', 'sr-place', tl.rank));
    return node;
  }

  function chips(view) {
    const row = el('div', 'sr-chips');
    for (const c of view.chips) {
      const chip = el('div', `sr-chip${c.on ? ' sr-on' : ''}`);
      chip.append(el('span', 'sr-chip-label', c.label), el('b', '', c.rank), el('span', 'sr-chip-of', `/ ${c.of}`));
      row.append(chip);
    }
    return row;
  }

  function target(view) {
    const tg = view.target;
    if (!tg) return undefined;
    const row = el('div', 'sr-target');
    row.append(el('span', 'sr-label', tg.label));
    if (tg.note) {
      row.append(el('span', 'sr-note', tg.note));
      return row;
    }
    if (tg.face) row.append(face(tg.face, 'sr-av'));
    const f = flag(tg.flag, 'sr-flag');
    if (f) row.append(f);
    row.append(el('span', 'sr-name', tg.name || ''), el('span', 'sr-tscore', tg.score || ''));
    if (tg.gap) row.append(el('span', 'sr-gap', tg.gap));
    return row;
  }

  function head(view) {
    const row = el('div', 'sr-head');
    row.append(el('span', 'sr-kicker', view.kicker), el('span', 'sr-scope', [view.title, view.scope].filter(Boolean).join(' · ')));
    return row;
  }

  function window_(view) {
    const card = el('div', 'sr-card sr-window');
    const tiles = el('div', 'sr-tiles');
    for (const tl of view.tiles) tiles.append(tile(tl));
    card.append(head(view), tiles, chips(view));
    const tg = target(view);
    if (tg) card.append(tg);
    if (view.foot) card.append(el('div', 'sr-foot', view.foot));
    return card;
  }

  /** Un but du mode complet : le niveau et ta place, qui passer, ce qui manque, la place gagnée. */
  function goal(g) {
    const row = el('div', `sr-goal sr-g-${g.kind} ${g.state}`);
    row.append(el('span', 'sr-label', g.label), el('span', 'sr-now', g.now || ''));
    if (g.state !== 'ok') {
      row.append(el('span', 'sr-note', g.note || ''));
      return row;
    }
    const who = el('span', 'sr-who');
    if (g.face) who.append(face(g.face, 'sr-av'));
    const f = flag(g.flag, 'sr-flag');
    if (f) who.append(f);
    who.append(el('span', 'sr-name', g.name || ''), el('span', 'sr-tscore', g.score || ''));
    row.append(who, el('span', 'sr-gap', g.gap || ''), el('span', 'sr-next', g.next ? `→ ${g.next}` : ''));
    return row;
  }

  /** Complet : les trois records, puis qui passer pour monter dans le monde, le pays et sur la borne. */
  function full(view) {
    const card = el('div', 'sr-card sr-full');
    const tiles = el('div', 'sr-tiles');
    for (const tl of view.tiles) tiles.append(tile(tl));
    const goals = el('div', 'sr-goals');
    goals.append(el('div', 'sr-goals-title', view.goalsTitle));
    for (const g of view.goals || []) goals.append(goal(g));
    card.append(head(view), tiles, goals);
    if (view.foot) card.append(el('div', 'sr-foot', view.foot));
    return card;
  }

  function band(view) {
    const node = el('div', 'sr-band');
    for (const tl of view.tiles) {
      const seg = el('div', `sr-seg sr-${tl.kind} ${tl.state}`);
      if (tl.state === 'ok' && tl.face && tl.kind !== 'me') seg.append(face(tl.face, 'sr-av'));
      seg.append(el('span', 'sr-label', tl.short));
      const val = el('span', 'sr-val');
      if (tl.state === 'ok') {
        val.append(document.createTextNode(tl.score || ''));
        const small = tl.kind === 'me' ? tl.rank : tl.name;
        if (small) val.append(el('small', '', small));
      } else val.textContent = tl.note || '';
      seg.append(val);
      node.append(seg);
    }
    return node;
  }

  function show(view) {
    if (!host) return;
    const node = view.mode === 'band' ? band(view) : view.mode === 'full' ? full(view) : window_(view);
    node.classList.add('sr-shape');
    const fresh = drawn !== view.key;
    host.className = `sr-${view.mode}${document.documentElement.classList.contains('menu-desktop') ? ' sr-desk' : ''}`;
    host.setAttribute('role', 'status');
    host.setAttribute('aria-label', `${view.kicker} · ${view.title}`);
    node.classList.toggle('sr-enter', fresh);
    host.replaceChildren(node);
    host.hidden = false;
    drawn = view.key;
  }

  /** `view` : WheelScoresView, WheelScoresPending (la roue vient de bouger) ou rien. */
  function update(view) {
    host ??= document.getElementById('wheel-scores');
    if (!host) return;
    if (!view) {
      seen = undefined;
      latest = undefined;
      hide();
      return;
    }
    const now = performance.now();
    const table = String(view.key).split('|')[0];
    if (!seen || seen.table !== table) {
      seen = { table, at: now };
      hide();
    }
    if (view.pending) {
      latest = undefined;
      return;
    }
    latest = view;
    if (drawn) {
      // Même table déjà affichée : le contenu change sans que la fenêtre revienne (un score publié, un mode changé).
      show(view);
      return;
    }
    if (timer) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (latest) show(latest);
    }, Math.max(0, SETTLE_MS - (now - seen.at)));
  }

  window.CyberWheelScores = { update, hide };
})();
