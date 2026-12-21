// Rubrique Jeux (04/12/2026, d'après les maquettes validées).
// - L'affiche du médaillon au focus dans la roue : celle de la Communauté (community.js, CyberPosterKit).
// - La grille et le catalogue : les tuiles au fronton ; au playfield, la fiche du jeu choisi. Sans
//   fronton (ou au bureau), la grille prend la place de la fiche. Au DMD, la rubrique et le nom du jeu.
// - Le téléchargement et la fermeture (anneau et étapes), les erreurs (dialogue), le jeu en cours
//   (boutons de la borne au playfield, assombri après 30 s sans geste).
// Le processus principal choisit et traduit tout (jeux-menu.ts, GamesView) ; ici, on dessine. En-tête,
// commandes, listes de boutons et faits : les classes de la rubrique Applications (applications.css).
'use strict';

(() => {
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };
  const icon = (name, className) => (typeof cyberIcon === 'function' ? cyberIcon(name, className) : el('span', className));
  const kit = window.CyberPosterKit ? window.CyberPosterKit('jeux', (s) => s.gamesMenu) : undefined;

  // ---------- Le visuel d'un jeu ----------
  // Le logiciel ne livre aucune image de jeu : un décor selon le genre, ou l'image du jeu ajouté.

  const decor = (kind) => window.CyberGameArt.decor(kind);

  /** w × h en pixels de maquette ; title : le nom écrit sur le visuel. */
  function art(face, w, h, title = false) {
    const box = el('div', 'jx-art');
    box.style.setProperty('--c1', face.colors[0]);
    box.style.setProperty('--c2', face.colors[1]);
    box.style.setProperty('--w', String(w));
    box.style.setProperty('--h', String(h));
    if (face.image) {
      box.classList.add(face.icon ? 'jx-art-icon' : 'jx-art-photo');
      // L'icône d'un programme est montrée entière sur le décor uni ; une image choisie remplit le cadre.
      const img = el('img');
      img.src = face.image;
      img.alt = '';
      img.draggable = false;
      img.addEventListener('error', () => {
        box.classList.remove('jx-art-icon', 'jx-art-photo');
        img.replaceWith(decor(face.art));
      });
      box.append(img);
    } else box.append(decor(face.art));
    if (title) {
      const name = el('strong', '', face.name);
      // Un nom long rétrécit pour tenir sur une ligne.
      name.style.fontSize = `calc(${Math.round(Math.min(w / 11, h / 4.6, w / (0.64 * Math.max(1, face.name.length))))} * var(--u))`;
      box.append(name);
    }
    return box;
  }

  // ---------- Morceaux ----------

  function head(v) {
    const box = el('header', 'ap-head');
    const brand = el('div', 'ap-brand', 'CYBER ');
    brand.append(el('b', '', 'PINBALL'));
    const where = el('div', 'ap-where-title');
    where.append(icon(v.mode === 'catalog' ? 'download' : 'gamepad', 'ap-where-icon'), el('span', '', v.heading));
    const status = el('div', 'ap-status');
    status.append(el('span', `ap-dot${v.online.on ? '' : ' ap-off'}`), el('span', '', v.online.text));
    box.append(brand, where, status);
    return box;
  }

  function banner(text) {
    const box = el('div', 'ap-banner');
    box.append(icon('alert', 'ap-banner-icon'), el('span', '', text));
    return box;
  }

  function commands(list, text) {
    const box = el('footer', 'ap-cmds jx-cmds');
    if (!list.length && text) box.append(el('span', 'ap-cmd', text));
    for (const c of list) {
      const cmd = el('span', 'ap-cmd');
      cmd.append(el('span', 'ap-key', c.key), el('span', '', c.text));
      box.append(cmd);
    }
    return box;
  }

  /** Les tuiles : un clic ouvre (ou ajoute), comme Valider. */
  function grid(v, act) {
    const box = el('div', 'jx-grid');
    v.tiles.forEach((tile, i) => {
      const node = act(el('div', `jx-tile${i === v.current ? ' jx-focus' : ''}`), tile.action);
      const line = el('div', 'jx-line');
      const name = el('h3', 'jx-name', tile.name);
      name.title = tile.name;
      const where = el('div', `jx-where${tile.tone ? ` jx-${tile.tone}` : ''}`);
      where.append(icon(tile.lineIcon, 'jx-where-icon'), el('span', '', tile.line));
      line.append(name, where);
      node.append(art(tile, 422, 212), line);
      box.append(node);
    });
    // Deux cases d'ajout au plus (un jeu, un émulateur) : chacune à son rang, après les tuiles de la page.
    [[v.add, v.tiles.length, 'plus'], [v.add2, v.tiles.length + (v.add ? 1 : 0), 'chip']].forEach(([add, rank, glyph]) => {
      if (!add) return;
      const slot = el('div', 'jx-add');
      const row = act(el('div', `jx-add-row${v.current === rank ? ' jx-focus' : ''}`), add.action);
      const copy = el('div', 'jx-add-copy');
      copy.append(el('b', '', add.label), el('span', '', add.detail));
      row.append(icon(glyph, 'jx-add-icon'), copy);
      if (add.attention) row.append(el('i', 'jx-add-attention'));
      slot.append(row);
      box.append(slot);
    });
    return box;
  }

  function pager(p) {
    const box = el('div', 'ap-pager jx-pager');
    for (let i = 0; i < p.count; i++) box.append(el('i', i === p.at ? 'ap-on' : ''));
    return box;
  }

  function ring(p) {
    const box = el('div', 'jx-ring');
    box.append(window.CyberGameArt.ring(p.percent), art(p, 220, 220));
    return box;
  }

  function progress(p) {
    const box = el('div', 'jx-progress');
    const steps = el('div', 'jx-steps');
    for (const s of p.steps) {
      const row = el('div', `jx-step jx-step-${s.state}`);
      row.append(icon(s.state === 'done' ? 'check' : s.state === 'cur' ? 'refresh' : 'clock', 'jx-step-icon'), el('span', 'jx-step-label', s.label), el('span', 'jx-step-detail', s.detail));
      steps.append(row);
    }
    box.append(ring(p), el('h1', 'jx-progress-title', p.title), steps);
    return box;
  }

  function dialog(d, act) {
    const box = el('div', 'jx-scrim');
    const card = el('div', 'jx-dialog');
    const label = el('span', `jx-dialog-label jx-${d.tone}`);
    label.append(icon('alert', 'jx-dialog-icon'), el('span', '', d.label));
    card.append(label, el('h1', '', d.title), el('p', '', d.text));
    d.choices.forEach((c, i) => {
      const row = act(el('div', `jx-choice${i === d.current ? ' jx-focus' : ''}`), c.action);
      row.append(el('b', '', c.label));
      if (c.detail) row.append(el('span', '', c.detail));
      card.append(row);
    });
    box.append(card);
    return box;
  }

  function nowPlaying(o, w, h) {
    const box = el('div', 'jx-now');
    const copy = el('div', 'ap-now-copy');
    copy.append(el('p', 'ap-eyebrow', o.label), el('h1', 'ap-now-name jx-now-name', o.name), el('p', 'ap-muted', o.where));
    box.append(art(o, w, h), copy);
    return box;
  }

  // ---------- Fronton ----------

  /** Les bandes autour d'un jeu qui garde son format : l'écran reste tout noir dessous. */
  const black = (side) => el('section', `jx-screen ap-screen ${side} jx-black`); // i18n-ignore : classes CSS

  function fronton(v, act) {
    if (v.black === 'backglass') return black('ap-fronton jx-fronton'); // i18n-ignore : classes CSS
    const box = el('section', `jx-screen ap-screen ap-fronton jx-fronton${v.dim ? ' ap-dim' : ''}`); // i18n-ignore : classes CSS
    box.append(head(v));
    if (v.mode === 'running' && v.open) {
      box.append(nowPlaying(v.open, 460, 300), commands(v.open.buttons.map((b) => ({ key: b.key, text: b.text }))));
      return box;
    }
    if (v.progress) {
      box.append(progress(v.progress), commands(v.commands, v.progress.note));
      return box;
    }
    if (v.banner) box.append(banner(v.banner));
    const body = el('div', 'jx-body');
    body.append(grid(v, v.dialog ? (n) => n : act));
    if (v.dialog) body.append(dialog(v.dialog, act));
    box.append(body);
    if (v.note) box.append(el('p', 'ap-muted jx-note', v.note));
    if (v.pager) box.append(pager(v.pager));
    box.append(commands(v.commands));
    return box;
  }

  // ---------- Playfield ----------

  function facts(list) {
    const box = el('dl', 'ap-facts jx-facts');
    for (const fact of list) {
      const dt = el('dt');
      dt.append(icon(fact.icon, 'ap-fact-icon'), el('span', '', fact.label));
      const dd = el('dd', '', fact.value);
      dd.title = fact.value;
      box.append(dt, dd);
    }
    return box;
  }

  function keysList(list) {
    const box = el('div', 'ap-keys jx-keys');
    for (const k of list) {
      const key = el('div', 'ap-keys-key');
      key.append(el('span', 'ap-key', k.key));
      const act = el('div', 'ap-keys-act');
      act.append(el('span', '', k.text));
      box.append(key, act);
    }
    return box;
  }

  function fiche(v) {
    const parts = [];
    if (v.fiche) {
      const f = v.fiche;
      parts.push(art(f, 968, v.mode === 'grid' ? 430 : 380, true));
      if (f.label) parts.push(el('p', 'ap-eyebrow jx-label', f.label));
      parts.push(el('p', 'ap-muted jx-what', f.what), facts(f.facts));
      if (f.buttons) parts.push(el('h2', 'ap-section-title', f.buttonsTitle), keysList(f.buttons));
      if (f.quit) {
        const quit = el('div', 'jx-quit');
        quit.append(el('span', 'ap-key', f.quit.key), el('span', '', f.quit.text));
        parts.push(quit);
      }
    } else if (v.addCard) {
      const card = el('div', 'ap-hero');
      const plus = el('div', 'ap-plus ap-plus-big'); // i18n-ignore : classes CSS
      plus.append(icon('plus', 'ap-plus-icon'));
      card.append(plus, el('h1', 'ap-hero-name', v.addCard.label), el('p', 'ap-muted ap-hero-detail', v.addCard.detail));
      parts.push(card);
    }
    return parts;
  }

  /** Le playfield (écran du front-end, dessiné par library.js). */
  function render(lib, act, remote) {
    const v = lib.games;
    if (v.black === 'playfield') {
      const bars = black('lib lib-apps lib-games ap-playfield jx-playfield'); // i18n-ignore : classes CSS
      // Lu par frontend.css, qui retire la roue dentée et les pastilles autour du jeu.
      bars.dataset.gameBars = '';
      return bars;
    }
    const desktop = document.documentElement.classList.contains('menu-desktop');
    // Au bureau, le cadre du plateau est plus large que haut : la grille, jamais la fiche en hauteur.
    const tall = v.fronton && !desktop;
    const box = el('section', `lib lib-apps lib-games jx-screen ap-screen ap-playfield jx-playfield${tall ? '' : ' ap-solo jx-solo'}${desktop ? ' ap-desktop jx-desktop' : ''}${v.dim ? ' ap-dim' : ''}`); // i18n-ignore : classes CSS
    box.append(head(v));
    if (v.mode === 'running' && v.open) {
      box.append(nowPlaying(v.open, 270, 170), el('h2', 'ap-section-title', v.open.buttonsTitle), keysList(v.open.buttons));
      const quit = el('div', 'jx-quit-big');
      quit.append(el('span', 'ap-key jx-quit-key', v.open.quit.key), el('h2', '', v.open.quit.text), el('p', 'ap-muted', v.open.quit.small));
      box.append(quit);
    } else if (v.dialog) box.append(dialog(v.dialog, act), commands(v.commands));
    else if (v.progress && !tall) box.append(progress(v.progress), commands(v.commands, v.progress.note));
    else {
      if (v.banner) box.append(banner(v.banner));
      if (tall) box.append(...fiche(v));
      else {
        box.append(grid(v, act));
        if (v.note) box.append(el('p', 'ap-muted jx-note', v.note));
        if (v.pager) box.append(pager(v.pager));
      }
      box.append(commands(v.commands, v.progress?.note));
    }
    // Le QR du téléphone : au catalogue (un jeu déjà installé) et pendant une partie. Pas au bureau :
    // la souris et le clavier sont là, et le cadre, plus large que haut, n'a pas la place du panneau.
    if (!desktop && (v.mode === 'catalog' || v.mode === 'running')) {
      box.append(el('p', 'ap-muted ap-remote-note', v.remote.text));
      if (remote) {
        remote.classList.add('ap-remote');
        // Sans la fiche en hauteur, la bande basse de library.css : la place manque.
        if (!tall) remote.classList.add('lib-remote-band');
        box.append(remote);
      }
    }
    if (!desktop && v.mode === 'running' && v.open?.note) box.append(el('p', 'ap-muted ap-dim-note', v.open.note));
    return box;
  }

  // ---------- Fronton et DMD ----------

  const zoneNodes = new Map();
  const dmds = new Map();

  function dropDmd(node) {
    const d = dmds.get(node);
    if (!d) return;
    d.handle.destroy();
    dmds.delete(node);
  }

  /** Les trois lignes du DMD : la rubrique, le nom (entre deux flèches dans les listes), le geste. */
  function dmdDots(v) {
    const dots = new Uint8Array(128 * 32);
    const points = window.CyberFallback.points;
    const write = (text, y, level, room) => {
      let line = text;
      let image = points.text(line, 'petit', level);
      while (image.w > room && line.length > 1) {
        line = line.slice(0, -1).trimEnd();
        image = points.text(`${line}.`, 'petit', level);
      }
      const x = Math.floor((128 - image.w) / 2);
      for (let j = 0; j < image.h && y + j < 32; j++) for (let i = 0; i < image.w; i++) if (image.px[j * image.w + i]) dots[(y + j) * 128 + x + i] = image.px[j * image.w + i];
    };
    const arrows = v.mode === 'grid' || v.mode === 'catalog';
    const { main, secondary } = points.levels;
    write(v.dmd.label, 2, secondary, 126);
    write(v.dmd.name, 13, main, arrows ? 108 : 126);
    if (v.dmd.hint) write(v.dmd.hint, 23, secondary, 126);
    if (arrows) {
      for (let i = 0; i < 4; i++)
        for (let j = -i; j <= i; j++) {
          dots[(16 + j) * 128 + 4 + i] = secondary;
          dots[(16 + j) * 128 + 123 - i] = secondary;
        }
    }
    return dots;
  }

  function zone(node, part, s) {
    const v = s.phase === 'library' ? s.library?.games : undefined;
    if (part === 'dmd' && v && window.CyberFallback?.dotMatrix) {
      let d = dmds.get(node);
      // La zone a pu être vidée entre deux passages : l'afficheur est alors reposé.
      if (d && !d.handle.element.isConnected) {
        dropDmd(node);
        d = undefined;
      }
      if (!d) {
        const wrap = el('div', 'jb-zone-fill jx-dmd');
        node.append(wrap);
        const handle = window.CyberFallback.dotMatrix(wrap);
        d = { handle: { element: handle.element, show: handle.show, destroy: () => (handle.destroy(), wrap.remove()) }, key: '' };
        dmds.set(node, d);
      }
      const key = JSON.stringify([v.mode, v.dmd]);
      if (d.key !== key) {
        d.key = key;
        d.handle.show(dmdDots(v));
      }
      return true;
    }
    dropDmd(node);
    let content;
    if (part === 'backglass' && v?.fronton) content = fronton(v, (n, index) => (typeof actOn === 'function' ? actOn(n, { type: 'activate', index }) : n));
    if (!content && kit && part === 'backglass' && s.gamesMenu?.poster) return kit.zone(node, part, s);
    if (kit) kit.zone(node, part, { ...s, gamesMenu: undefined });
    const old = zoneNodes.get(node);
    if (!content) {
      if (old) {
        old.remove();
        zoneNodes.delete(node);
      }
      return false;
    }
    let wrap = old;
    if (!wrap) {
      wrap = el('div', 'jb-zone-fill jx-zone');
      node.append(wrap);
      zoneNodes.set(node, wrap);
    }
    wrap.replaceChildren(content);
    return true;
  }

  window.CyberGames = {
    wheelPoster: (s, isDesk) => kit.wheelPoster(s, isDesk),
    backglassPoster: (s) => kit.backglassPoster(s),
    zone,
    render,
  };
})();
