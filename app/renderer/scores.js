// Onglet « Scores » de l'Arène (app/src/scores-menu.ts) : le panorama de mes tables (une section de
// hub.js) et l'échelle d'une table (un écran entier, à la place des sections de library.js). Les actions
// de l'écran sont les colonnes, les lignes et les choix : la sélection vient de l'état. Styles : scores.css.
'use strict';

(() => {
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };
  const act = (node, index) => (typeof actOn === 'function' ? actOn(node, { type: 'activate', index }) : node);
  const face = (a) => (typeof avatarNode === 'function' ? avatarNode(a, 'sc-face') : el('span', 'avatar sc-face'));
  const desk = () => document.documentElement.classList.contains('menu-desktop');
  const window_ = (length, at, size) => Math.max(0, Math.min(length - size, at - Math.floor(size / 2)));

  /** Une ligne de joueur : place, pays, pastille, nom, score, écart. */
  function row(r, className) {
    const node = el('div', `sc-row sc-${r.tone}${className ? ` ${className}` : ''}`);
    node.append(el('span', 'sc-rank', r.rank));
    node.append(typeof flagNode === 'function' ? flagNode(r.flag.code, r.flag.src, r.flag.name, 'sc-flag') : el('span', 'sc-flag'));
    node.append(face(r.face));
    const name = el('span', 'sc-name');
    const text = el('span', 'sc-name-text', r.name);
    text.title = r.name;
    name.append(text);
    if (r.version) name.append(el('em', 'sc-version', r.version));
    node.append(name, el('span', 'sc-score', r.score), el('span', 'sc-diff', r.diff ?? ''));
    return node;
  }

  /** Toutes les tables : ma place à gauche, la table et son premier, les joueurs à droite ; colonnes communes. */
  function standing(li, row, flagNode) {
    const s = row.standing;
    li.classList.add('sc-tr');
    const main = el('div', 'sc-tr-main');
    const leader = el('div', 'sc-tr-leader');
    if (s.flag) leader.append(flagNode(s.flag.code, s.flag.src, s.flag.name, 'sc-tr-flag'));
    leader.append(el('span', '', s.leader));
    main.append(el('div', 'sc-tr-name', row.text), leader);
    const side = el('div', 'sc-tr-side');
    side.append(el('span', '', s.players), el('em', '', s.when ?? ''));
    li.append(el('b', s.first ? 'sc-tr-rank sc-tr-first' : s.rank ? 'sc-tr-rank' : 'sc-tr-rank sc-tr-none', s.rank ?? '–'), main, side);
  }

  /** La section « panorama » de l'Arène : les colonnes, puis le panneau de la colonne visée. */
  function panorama(section, cursor) {
    const cards = section.cards;
    const chosen = cards.findIndex((c) => c.action === cursor);
    const at = Math.max(0, chosen);
    const size = desk() ? 12 : 10;
    const from = window_(cards.length, at, size);
    const box = el('section', desk() ? 'sc-sky sc-desk' : 'sc-sky');
    if (section.title) {
      const head = el('div', 'hub-eyebrow');
      head.append(el('span', '', section.title));
      if (section.note) head.append(el('em', '', section.note));
      box.append(head);
    }
    const left = el('div', 'sc-left');
    const cols = el('div', 'sc-cols');
    cards.slice(from, from + size).forEach((c, i) => {
      const p = c.pano;
      const col = el('div', `sc-col sc-${p.state}${from + i === at ? ' sc-on' : ''}${from + i === chosen ? ' selected' : ''}`);
      if (c.action !== undefined) act(col, c.action);
      const fill = el('span', 'sc-fill');
      fill.style.height = `${Math.round((p.fill ?? 0) * 100)}%`;
      const label = el('span', 'sc-colname', p.name);
      col.title = p.title;
      col.append(fill, label, el('span', 'sc-colrank', p.rank));
      cols.append(col);
    });
    cols.append(el('div', 'sc-half'));
    const legend = el('div', 'sc-legend');
    legend.append(el('span', '', from ? `‹ ${from}` : ''), el('span', 'sc-legend-half', t('- - - la moitié des joueurs')), el('span', '', cards.length > from + size ? `${cards.length - from - size} ›` : ''));
    left.append(cols, legend);

    const p = cards[at].pano;
    const panel = el('div', 'sc-panel');
    panel.append(el('h3', 'sc-title', p.title), el('p', 'sc-line', p.line));
    const rows = el('div', 'sc-rows');
    for (const r of p.rows) rows.append(row(r));
    panel.append(rows);
    if (p.cta) {
      const cta = el('div', `sc-cta${chosen >= 0 ? '' : ' sc-cta-idle'}`);
      cta.append(el('span', 'sc-cta-label', p.cta.label), el('b', 'sc-cta-value', p.cta.value));
      panel.append(cta);
    }
    const body = el('div', 'sc-sky-body');
    body.append(left, panel);
    box.append(body);
    return box;
  }

  function altimeter(v) {
    const alt = el('div', 'sc-alt');
    alt.append(el('span', 'sc-alt-track'));
    const top = (i) => `${v.total > 1 ? (i / (v.total - 1)) * 100 : 0}%`;
    const mark = (i, className, label) => {
      const m = el('span', `sc-mark ${className}`);
      m.style.top = top(i);
      if (label) m.append(el('em', '', label));
      alt.append(m);
    };
    if (v.total > 1) {
      // Les repères qui se chevaucheraient avec le curseur ou ma ligne s'effacent devant eux.
      const taken = [v.focus, v.me?.at].filter((x) => x !== undefined).map((x) => x / (v.total - 1));
      const free = (i) => taken.every((x) => Math.abs(x - i / (v.total - 1)) > 0.04);
      if (free(0)) mark(0, 'sc-mark-ref', t('1er'));
      const half = Math.round((v.total - 1) / 2);
      if (v.total > 3 && free(half)) mark(half, 'sc-mark-ref', t('moitié'));
      if (free(v.total - 1)) mark(v.total - 1, 'sc-mark-ref', String(v.total));
    }
    if (v.total) {
      if (v.me) mark(v.me.at, 'sc-mark-me', t('Toi'));
      // Trop près de la mienne : le repère reste, sa place se lit dans la liste.
      const near = v.me && Math.abs(v.focus - v.me.at) / Math.max(1, v.total - 1) < 0.045;
      if (v.focus !== v.me?.at) mark(v.focus, 'sc-mark-focus', near ? undefined : v.rows.find((r) => r.at === v.focus)?.rank);
    }
    return alt;
  }

  function card(c) {
    const box = el('div', 'sc-card');
    box.append(el('h3', 'sc-card-title', c.title));
    if (c.value) box.append(el('b', `sc-card-value sc-${c.tone}`, c.value));
    box.append(el('p', 'sc-card-line', c.line));
    if (c.games) {
      const games = el('div', 'sc-games');
      games.append(el('small', '', c.games.title));
      const bars = el('div', 'sc-bars');
      for (const b of c.games.bars) {
        const bar = el('i', b.best ? 'sc-best' : '');
        bar.style.height = `${Math.max(2, b.height * 100)}%`;
        bars.append(bar);
      }
      if (c.games.target !== undefined) {
        const line = el('u');
        line.style.bottom = `${c.games.target * 100}%`;
        bars.append(line);
      }
      games.append(bars, el('p', '', c.games.note));
      box.append(games);
    }
    return box;
  }

  function menu(m, cursor) {
    const veil = el('div', 'sc-veil');
    const box = el('div', 'sc-menu');
    box.append(el('h3', '', m.title));
    const ol = el('ol', 'lib-actions');
    for (const it of m.items) {
      const li = el('li', `lib-action${it.off ? ' tone-quiet' : ''}${it.action === cursor ? ' current' : ''}`);
      li.append(el('span', 'label', it.label));
      const detail = it.off ?? it.detail;
      if (detail) li.append(el('span', 'detail', detail));
      if (it.action !== undefined) act(li, it.action);
      ol.append(li);
    }
    box.append(ol);
    veil.append(box);
    return veil;
  }

  /** L'écran de l'échelle (renderLibrary le renvoie à la place de l'écran de menu). */
  function render(view) {
    const v = view.scores;
    const o = el('section', `lib lib-hub lib-ladder${desk() ? ' hub-desk sc-desk' : ''}`);
    const head = el('header', 'sc-head');
    const titles = el('div', 'sc-titles');
    titles.append(el('h1', 'hub-title', v.title), el('p', 'sc-facts', v.facts.join(' · ')));
    const chips = el('div', 'sc-chips');
    for (const c of v.chips) chips.append(el('span', 'sc-chip', c));
    head.append(titles, chips);
    if (v.note) head.append(el('p', 'sc-note', v.note));

    const main = el('div', 'sc-main');
    const list = el('div', 'sc-ladder');
    if (v.empty) list.append(el('p', 'sc-empty', v.empty));
    else {
      const size = desk() ? 11 : 15;
      const from = window_(v.total, v.focus, size);
      const to = Math.min(v.total, from + size);
      list.style.setProperty('--rows', String(size));
      const byAt = new Map(v.rows.map((r) => [r.at, r]));
      for (let i = from; i < to; i++) {
        let r = byAt.get(i);
        let pinned = false;
        // Ma ligne reste au bord quand je suis loin.
        if (v.me && ((i === from && v.me.at < from) || (i === to - 1 && v.me.at >= to)) && i !== v.focus) {
          r = v.me;
          pinned = true;
        }
        if (!r) continue;
        const node = row(r, `${i === v.focus ? 'sc-focus selected' : ''}${pinned ? ' sc-pinned' : ''}`);
        if (r.action !== undefined) act(node, r.action);
        list.append(node);
      }
    }
    main.append(list, altimeter(v));
    o.append(head, main);
    if (v.card) o.append(card(v.card));
    const foot = el('footer', 'hub-foot');
    for (const part of v.hint.split(' · ')) {
      const m = part.match(/^(.+?) ?: (.*)$/);
      const item = el('span');
      if (m) item.append(el('kbd', '', m[1]), document.createTextNode(m[2]));
      else item.textContent = part;
      foot.append(item);
    }
    o.append(foot);
    if (v.menu) o.append(menu(v.menu, view.cursor));
    return o;
  }

  window.CyberScores = { panorama, standing, render };
})();
