/*
 * « Qui joue ? » (app/src/profile-picker.ts) : les joueurs de la borne en ligne, le focus comme celui
 * d'une table dans la roue (lueur, aura, anneau, étincelle, lueur qui traverse : frontend.css).
 * Les tuiles restent d'un état à l'autre : seul un nouveau focus rejoue ses animations.
 */
(() => {
  let root;
  let drawn = '';
  let focused = -1;
  let title;
  let list;
  let note;
  let foot;

  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function medallion(tile) {
    const face = make('span', 'who-face');
    if (tile.kind === 'add') face.append(make('span', 'who-plus', '+'));
    else if (tile.kind === 'guest') {
      face.append(cyberIcon('guest', 'who-guest'));
    } else face.append(avatarNode(tile.avatar, 'who-avatar'));
    return face;
  }

  function tileNode(tile, at) {
    const node = make('button', `who-tile who-${tile.kind}`);
    node.type = 'button';
    node.style.setProperty('--teinte', `hsl(${Number(tile.avatar?.hue ?? 170)} 70% 50%)`);
    const disc = make('span', 'who-disc');
    const rim = make('span', 'wheel-rim who-rim');
    rim.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg>';
    const orbit = make('span', 'wheel-orbit who-orbit');
    orbit.append(make('i', 'wheel-spark'));
    disc.append(make('span', 'wheel-aura who-aura'), rim, orbit, medallion(tile), make('span', 'wheel-glint who-glint'));
    if (tile.lock) {
      const lock = make('span', 'who-lock');
      lock.append(cyberIcon('lock'));
      disc.append(lock);
    }
    node.append(disc, make('span', 'who-name', tile.name), make('span', 'who-sub', tile.sub));
    node.addEventListener('click', () => window.cyber.profiles('pick', at));
    return node;
  }

  function build() {
    root = document.getElementById('who');
    title = make('h1', 'who-title');
    list = make('div', 'who-list');
    note = make('p', 'who-note');
    foot = make('div', 'who-foot');
    root.append(title, list, note, foot);
  }

  const scroll = CyberScroll.keeper([['.who-tile.who-focus', 'middle']]);

  window.CyberWho = (view) => {
    if (!root) build();
    root.hidden = !view;
    if (!view) {
      focused = -1;
      return;
    }
    scroll.capture(root);
    const [before, after] = view.title.split(view.accent);
    title.replaceChildren(before ?? '', make('em', '', view.accent), after ?? '');
    const key = JSON.stringify(view.tiles);
    if (key !== drawn) {
      drawn = key;
      focused = -1;
      list.dataset.count = String(view.tiles.length);
      list.replaceChildren(...view.tiles.map(tileNode));
    }
    if (focused !== view.index) {
      focused = view.index;
      [...list.children].forEach((node, at) => node.classList.toggle('who-focus', at === view.index));
    }
    note.textContent = view.status || view.note;
    note.classList.toggle('who-error', Boolean(view.status));
    foot.replaceChildren(footer(view.hints));
    scroll.settle(root, 'who');
  };
})();
