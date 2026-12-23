// Écrans de gestion des tables (fiche, modification, médecin, suppression, ajout),
// décrits par le processus principal (library.ts). Ici on ne fait que dessiner,
// et renvoyer les clics de souris et les fichiers glissés sur la fenêtre.

function libEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

/**
 * Les cases des familles d'actions (Action.group) sur deux colonnes : deux familles côte à côte, les
 * deux suivantes dessous. Une action sans famille (Retour) prend toute la largeur, après la paire ouverte.
 */
function familyCells(list) {
  const titles = new Map();
  const actions = new Map();
  let top = 1; // Première ligne de la paire en cours.
  let bottom = 1; // Première ligne libre sous elle.
  let side = 1; // Colonne de la famille en cours.
  let row = 1;
  let family;
  list.forEach((a, i) => {
    if (!a.group) {
      actions.set(i, { row: String(bottom), column: '1 / -1' });
      bottom += 1;
      top = bottom;
      side = 1;
      family = undefined;
      return;
    }
    if (a.group !== family) {
      side = family && side === 1 ? 2 : 1;
      if (side === 1) top = bottom;
      row = top;
      titles.set(a.group, { row: String(row), column: String(side), first: row === 1 });
      row += 1;
      family = a.group;
    }
    actions.set(i, { row: String(row), column: String(side) });
    row += 1;
    bottom = Math.max(bottom, row);
  });
  return { titles, actions };
}

/** Valeur à droite d'une ligne, précédée de son icône s'il y en a une (le pouce des « J'aime »). */
function rowAside(row) {
  const aside = libEl('span', 'lib-row-aside', row.aside);
  if (row.asideIcon) aside.prepend(cyberIcon(row.asideIcon, 'lib-row-aside-icon'), ' ');
  return aside;
}

/**
 * Pastille d'état d'une ligne (Retours et propositions) : son icône et son mot, jamais la couleur
 * seule ; ton et remplissage (contour, plein, pointillés) en classes, library.css.
 */
function rowStatus(status) {
  const chip = libEl('span', `lib-status tone-${status.tone} fill-${status.fill}`);
  chip.append(cyberIcon(status.icon, 'lib-status-icon'), libEl('span', 'lib-status-text', status.text));
  return chip;
}

// Vue en cours de dessin : un clic part avec l'identité de l'action qu'il vise (focus.ts),
// pour valider cet élément même si la liste a bougé entre-temps.
let drawn;

function actOn(node, action) {
  const id = action.type === 'activate' ? drawn?.actions[action.index]?.id : undefined;
  node.dataset.act = JSON.stringify(id === undefined ? action : { ...action, id });
  // L'élément que `pending.target` désigne (pending-action.js) : l'anneau « en cours » se pose sur lui.
  if (id !== undefined) node.dataset.pendingId = id;
  return node;
}

function renderLibrary(v) {
  // Le choix a bougé dans le même écran : la ligne choisie reçoit l'éclat Soie (library.css, .moved).
  // Un état redessiné pour une autre raison (téléchargement, horloge) ne le rejoue pas.
  const moved = drawn !== undefined && drawn.screen === v.screen && drawn.heading === v.heading && drawn.cursor !== v.cursor;
  drawn = v;
  // Écran à onglets et à cartes (hub-screen.ts, l'Arène) : il se dessine en entier (hub.js).
  if (v.hub && window.CyberHub) {
    keepTextCatcher(false);
    const o = CyberHub.render(v);
    if (v.busy) {
      const busy = libEl('div', 'lib-busy');
      busy.append(libEl('div', 'spinner'), libEl('div', '', v.busy));
      o.append(busy);
    }
    forgetMediaNodes();
    forgetInfoCard();
    return o;
  }
  // L'échelle d'une table (scores-menu.ts) : tout l'écran (scores.js).
  if (v.scores && window.CyberScores) {
    keepTextCatcher(false);
    const o = CyberScores.render(v);
    forgetMediaNodes();
    forgetInfoCard();
    return o;
  }
  // Rubrique Applications (applications-menu.ts) : la fiche, les commandes et le QR (applications.js).
  if (v.apps && window.CyberApplications) {
    keepTextCatcher(false);
    const o = CyberApplications.render(v, (node, index) => actOn(node, { type: 'activate', index }), v.remote ? renderRemote(v.remote) : undefined);
    forgetMediaNodes();
    forgetInfoCard();
    return o;
  }
  // Rubrique Jeux (jeux-menu.ts) : de même, la grille, la fiche et les dialogues (jeux.js).
  if (v.games && window.CyberGames) {
    keepTextCatcher(false);
    const o = CyberGames.render(v, (node, index) => actOn(node, { type: 'activate', index }), v.remote ? renderRemote(v.remote) : undefined);
    forgetMediaNodes();
    forgetInfoCard();
    return o;
  }
  // Rang des lignes, pour leur arrivée en cascade (library.css, .lib-arrive) ; plafonné : une longue liste ne traîne pas.
  let rank = 0;
  // Page d'un guide du jeu : elle prend la place de l'en-tête (guide.css).
  const guide = v.pages?.help?.kind === 'guide';
  const o = libEl('section', `lib lib-${v.screen}${v.variant ? ` lib-${v.variant}` : ''}${guide ? ' lib-guide' : ''}`);
  // L'ordre des flippers : le garde-fou de mise en page (layout-check.ts) le compare à l'ordre de l'affichage.
  if (v.order) o.dataset.navOrder = v.order.join(',');
  const head = libEl('header', 'lib-head');
  // Interface propre (gestion du Juke-box) : ni « Retour » en tête ni bandeau de liste, ses commandes,
  // au pied, disent et font le retour.
  if (v.app) o.classList.add('lib-app');
  // Retour en tête : à la souris, inutile de descendre au bas de la liste chercher « Retour ».
  // Il nomme l'écran où il mène ; dans la liste d'un écran à deux zones, ce que fait Exit (passer aux actions), et un clic fait de même.
  if (v.back && !v.app) {
    const back = actOn(libEl('button', `lib-back${v.backTag ? ' exit-to-actions' : ''}`), v.backTag ? { type: 'zone' } : { type: 'back' });
    back.type = 'button';
    if (v.backTag) back.append(libEl('span', 'lib-keycap', v.backTag.key), libEl('span', '', v.backTag.text));
    else back.append(libEl('span', 'lib-back-arrow', '‹'), libEl('span', '', v.back));
    head.append(back);
  }
  const h1 = libEl('h1', '', v.heading);
  // Pastille du joueur dont parle l'écran (fiche d'un ami) : à la place de l'icône du titre.
  if (v.avatar) {
    h1.classList.add('with-icon');
    h1.prepend(avatarNode(v.avatar, 'lib-head-avatar'));
  }
  // Icône du titre : celle de l'entrée qui a ouvert l'écran (registre icons.js).
  else if (v.icon) {
    h1.classList.add('with-icon');
    h1.prepend(cyberIcon(v.icon, 'lib-head-icon'));
  }
  // Fiche d'une table en favori : l'étoile blanche, pleine, après le titre (jamais en vert).
  if (v.favorite) h1.append(cyberIcon('star-filled', 'lib-head-star'));
  head.append(h1);
  if (v.subheading) head.append(libEl('div', 'lib-sub', v.subheading));
  if (v.lead) head.append(libEl('p', 'lib-lead', v.lead));
  // Filet Soie sous l'en-tête : il se dessine à l'arrivée de l'écran, puis une lumière le parcourt sans en sortir.
  const rule = libEl('div', 'lib-rule');
  rule.append(libEl('i'), libEl('b'));
  head.append(rule);
  o.append(head);

  const body = libEl(
    'div',
    v.pages
      ? `lib-body lib-pages${guide ? ' lib-guide-body' : ''}`
      : v.newsPage
        ? 'lib-body lib-news-page'
      : v.anaglyph
        ? 'lib-body lib-anaglyph-body'
      : v.mixer
        ? 'lib-body lib-mixer-body'
      : v.crop
        ? 'lib-body lib-crop-body'
      : v.media
        ? `lib-body lib-media${v.media.large ? ' large' : ''}${v.media.gallery ? ' with-gallery' : ''}`
        : v.journey
          ? 'lib-body lib-journey'
          : v.health
            ? 'lib-body lib-health'
            : v.scoreboard
            ? 'lib-body lib-scoreboard'
            : v.sections.length || v.tabs?.length
            ? 'lib-body'
            : 'lib-body only-actions',
  );
  // Écran à deux zones (listzones.ts) : celle du choix est soulignée, l'autre s'éteint un peu.
  if (v.zone) body.classList.add(v.zone.active === 'list' ? 'zone-list' : 'zone-actions');
  // Texte en lecture (reading.ts) : de même, les actions s'éteignent un peu.
  else if (v.reading?.active) body.classList.add('zone-list');
  if (v.pages) body.append(renderPages(v.pages));
  else if (v.newsPage) body.append(renderNewsPage(v.newsPage, v));
  else if (v.anaglyph) body.append(renderAnaglyph(v.anaglyph));
  else if (v.mixer) body.append(renderMixer(v.mixer, v.cursor));
  else if (v.crop) body.append(renderCrop(v.crop));
  else if (v.journey) body.append(renderJourney(v.journey));
  else if (v.health) body.append(zoneFrame(renderHealth(v.health, v.cursor, v.tabs), v.zone));
  else if (v.scoreboard) body.append(renderScoreboard(v.scoreboard));
  // Des onglets sans ligne dessous (un filtre qui ne trouve rien) : dessinés quand même. Sans eux, le
  // curseur se posait sur des onglets absents de la page (ordre-flippers-rendu.test.ts, 02/12/2026).
  else if (v.media || v.sections.length || v.tabs?.length) {
    const content = libEl('div', 'lib-content');
    // Télécommande du téléphone : le QR code, le code à comparer ou le téléphone, en tête ; en bande
    // après les sections quand l'écran le demande (remoteBand, « Écrire dans le salon »).
    if (v.remote && !v.remoteBand) content.append(renderRemote(v.remote, false));
    // Onglets (Joueurs en ligne : les filtres), en tête de la liste, accrochés en haut quand elle défile.
    if (v.tabs?.length) content.append(renderTabs(v.tabs, v.cursor));
    // Médias : le message du moment, puis les cartes, puis les sections titrées.
    const sections = v.media ? [...v.sections.filter((x) => !x.title), { cards: true }, ...v.sections.filter((x) => x.title)] : v.sections;
    // Colonne latérale (Section.side : les choix d'un import) : à droite au bureau, dessous en borne.
    const side = sections.some((x) => x.side) ? libEl('div', 'lib-content-side') : undefined;
    const main = side ? libEl('div', 'lib-content-main') : content;
    if (side) {
      content.classList.add('with-side');
      content.append(main, side);
    }
    for (const section of sections) {
      if (section.cards) {
        content.append(renderMediaCards(v.media, v.cursor));
        continue;
      }
      // Badges (Section.kind « chips » : les phrases préparées d'un salon) : les uns à côté des autres,
      // à la ligne au bout ; chacun se choisit et s'envoie comme une ligne de la liste.
      if (section.kind === 'chips') {
        const box = libEl('section', 'lib-section kind-chips');
        if (section.title) box.append(libEl('h2', '', section.title));
        const chips = libEl('ul', 'lib-chips');
        for (const row of section.rows) {
          const li = libEl('li', 'lib-chip', row.text);
          if (row.action !== undefined) {
            li.classList.add('pick');
            if (row.action === v.cursor) li.classList.add('selected');
            actOn(li, { type: 'activate', index: row.action });
          }
          chips.append(li);
        }
        box.append(chips);
        (section.side ? side : main).append(box);
        continue;
      }
      // Liste d'options (Section.options) : pas une liste de contenu, le garde-fou ne lui demande pas de cadre.
      const box = libEl('section', `lib-section${section.kind ? ` kind-${section.kind}` : ''}${section.options ? ' options' : ''}`);
      if (section.title) box.append(libEl('h2', '', section.title));
      const list = libEl('ul', section.kind === 'news' ? 'lib-rows news-timeline' : 'lib-rows');
      // Dès qu'une ligne a un drapeau, les autres gardent sa case, vide : les textes partent tous du même bord.
      // Les icônes prennent alors la largeur du drapeau (library.css, .has-flags) : « Pays : France »
      // sous « Partage activé » (Partage et réseau) partait 0,8 cqmin plus loin.
      // Joueurs en ligne (kind « players ») : la case du drapeau dans chaque groupe, même sans aucun pays connu,
      // pour que les noms de tous les groupes partent du même bord.
      const flagged = section.rows.some((r) => r.flag) || section.kind === 'players';
      if (flagged) list.classList.add('has-flags');
      for (const row of section.rows) {
        // Quelqu'un écrit (fil, groupe, salon) : son badge et les trois points, sous le dernier message.
        if (row.typing) {
          list.append(typingLine(row));
          continue;
        }
        // Salon : une ligne du journal, à l'ancienne.
        if (row.log) {
          list.append(roomLogLine(row, v.cursor));
          continue;
        }
        // Fil de la messagerie : une bulle, une carte de la borne ou un séparateur de jour.
        if (row.bubble) {
          list.append(chatBubble(row, v.cursor));
          continue;
        }
        // Nouveautés : une ligne de la chronologie (date, fil, bloc).
        if (row.news) {
          list.append(newsLine(row, v.cursor, moved, Math.min(rank++, 12)));
          continue;
        }
        const li = libEl('li', `lib-row tone-${row.tone ?? 'none'}${row.current ? ' current' : ''}`);
        li.style.setProperty('--i', String(Math.min(rank++, 12)));
        if (row.action !== undefined) {
          li.classList.add(row.pick ? 'pick' : 'fixable');
          if (row.action === v.cursor) li.classList.add('selected');
          if (row.action === v.cursor && moved) li.classList.add('moved');
          actOn(li, { type: 'activate', index: row.action });
        }
        // Une table classée (Toutes les tables) : ses colonnes sont dessinées par scores.js.
        if (row.standing) {
          window.CyberScores.standing(li, row, flagNode);
          list.append(li);
          continue;
        }
        const line = libEl('div', 'lib-row-line');
        // Pastille d'un joueur (son avatar, sinon ses initiales) : à gauche de tout le bloc, à la place de l'icône.
        // Un pays : son drapeau devant le nom, à la place de l'icône ; un joueur sans pays a le drapeau
        // Cyber Pinball (playerFlag, 13/11/2026). Une ligne sans drapeau garde sa case, vide.
        // Un badge (Mes badges) : son dessin à gauche de tout le bloc tient lieu d'icône.
        if (row.flag) line.append(flagNode(row.flag.code, row.flag.src, row.flag.name, 'lib-row-flag'));
        else if (flagged && !row.icon && !row.avatar) line.append(libEl('span', 'flag lib-row-flag none'));
        else if (row.icon && !row.avatar && !row.medal) line.append(cyberIcon(row.icon, 'lib-row-icon'));
        // Une réaction : son emoji en grand à la place de l'icône, son mot dessous (tuiles « Réagir »).
        else if (row.emoji) line.append(libEl('span', 'lib-row-emoji', row.emoji));
        line.append(libEl('span', 'lib-row-text', row.text));
        // Pas encore lue (Activité récente) : la pastille rouge des entrées du menu, et son mot dans les badges.
        if (row.unread) line.append(libEl('span', 'lib-attention'));
        // Les joueurs d'une partie, en petites pastilles qui se chevauchent un peu.
        if (row.avatars?.length) {
          const stack = libEl('span', 'lib-avatars');
          for (const a of row.avatars) stack.append(avatarNode(a, 'lib-avatar-small'));
          line.append(stack);
        }
        for (const badge of row.badges ?? []) line.append(libEl('span', 'badge', badge));
        // Case, vignette et valeur à droite (Juke-box) : la ligne en colonnes, le texte dans la sienne.
        // Libellé à gauche (Fiche technique : « Processeur », « Mémoire ») : sa propre colonne, commune à la section.
        const parts = Boolean(row.check || row.thumb || row.aside || row.label || row.medal);
        // Schéma à droite (« Écran du DMD ») ou pastille à gauche : le texte passe dans une colonne à part.
        const main = row.figure || row.avatar || parts || row.controls ? libEl('div', 'lib-row-main') : li;
        main.append(line);
        // Pastille d'état (Retours et propositions) : en tête de la ligne du détail, au bord gauche du texte.
        if (row.status) {
          const detail = libEl('div', 'lib-row-detail with-status');
          detail.append(rowStatus(row.status));
          if (row.detail) detail.append(libEl('span', 'lib-row-detail-text', row.detail));
          main.append(detail);
        } else if (row.detail) main.append(libEl('div', 'lib-row-detail', row.detail));
        if (row.sub) main.append(libEl('div', 'lib-row-sub', row.sub));
        if (row.figure) li.append(main, dmdFigure(row.figure));
        // Légende du menu du casque : le schéma des manettes à gauche, la commande en vert ; sans dessin, une case vide.
        if (row.controls) {
          li.classList.add('with-controls');
          li.append((row.controls.length && schemaManettes(row.controls, 'schema-ligne')) || libEl('div', 'schema-manettes schema-ligne'), main);
        }
        if (row.avatar) {
          li.classList.add('with-avatar');
          // Une case (inviter des amis dans un groupe) devant la pastille, une valeur à droite : elles
          // restent, comme sur une ligne en colonnes ; sans elles, une case cochée ne se voyait pas.
          if (row.check) li.append(rowCheck(row.check, row.checkRank));
          // Bilan d'une partie à plusieurs : le rang devant la pastille.
          if (row.label && section.kind === 'local-results') li.append(libEl('span', 'lib-row-label', row.label));
          li.append(avatarNode(row.avatar, 'lib-row-avatar'), main);
          if (row.aside) li.append(rowAside(row));
        }
        if (parts && !row.figure && !row.avatar) {
          li.classList.add('with-parts');
          if (row.label) li.append(libEl('span', 'lib-row-label', row.label));
          if (row.check) li.append(rowCheck(row.check, row.checkRank));
          if (row.thumb) li.append(rowThumb(row.thumb, row.thumbIcon));
          if (row.medal) li.append(rowMedal(row.medal));
          li.append(main);
          if (row.aside) li.append(rowAside(row));
        }
        // Avec une pastille ou des colonnes, la barre et la note restent dans la colonne du texte.
        const tail = row.avatar || parts ? main : li;
        // Téléchargement : sa barre sous le détail ; sans valeur (taille inconnue), une barre sans fin.
        if (row.progress) tail.append(rowProgress(row.progress));
        // Badges d'un joueur (profil public) : leurs médailles dessinées (niveau.js), le nom dessous.
        if (row.medals?.length) tail.append(rowMedals(row.medals));
        // À quoi sert un fichier : signe et mot, jamais la couleur seule.
        if (row.note) {
          const note = libEl('div', `lib-row-note tone-${row.note.tone}`);
          note.append(libEl('span', 'lib-row-sign', row.note.sign), libEl('span', '', row.note.text));
          tail.append(note);
        }
        list.append(li);
      }
      if (section.more > 0) list.append(libEl('li', 'lib-row more', tn(section.more, '… et {n} autre', '… et {n} autres')));
      box.append(list);
      (section.side ? side : main).append(box);
    }
    if (v.remote && v.remoteBand) main.append(renderRemote(v.remote, true));
    // Galerie : le détail de la tuile choisie sous la liste qui défile, jamais par-dessus. Sur les
    // actions de l'écran, celui de la tuile où l'on reviendra : la galerie ne change pas de taille.
    const detail = v.media?.gallery ? galleryDetail(v.media, v.zone?.listCursor ?? v.cursor) : undefined;
    if (detail) {
      const column = libEl('div', `lib-gallery${v.media.files ? ' files' : ''}`);
      column.append(zoneFrame(content, v.zone), detail);
      body.append(column);
    } else if (v.reading) body.append(readingFrame(content, v.reading));
    else body.append(zoneFrame(content, v.zone));
  }

  // Prospectus et règles : les flippers tournent les pages ; les actions restent là pour la souris.
  const actions = libEl('ol', v.pages ? 'lib-actions pages-actions' : 'lib-actions');
  // Intitulé des actions qui portent sur l'élément choisi (Juke-box : la playlist), en tête de leur liste.
  if (v.actionsTitle) {
    actions.classList.add('with-title');
    actions.append(libEl('li', 'lib-actions-title', v.actionsTitle));
  }
  // Une colonne d'icônes dès qu'une action en a une : les libellés restent alignés.
  if (v.actions.some((a) => a.icon || a.flag)) {
    actions.classList.add('with-icons');
    // Deux entrées d'un même menu n'ont jamais la même icône (garde-fou de mise en page).
    actions.dataset.iconMenu = '';
  }
  // Les actions montrées en cartes (un média, une page, un fichier) ou en lignes à choisir
  // (un fichier de la table, un élément de la liste d'attente) ne sont pas répétées dans la liste.
  const carded = new Set(
    // La citation d'une bulle est un arrêt à elle (messages-citations.ts) : jamais une action en bas.
    [...(v.media?.cards ?? []), ...(v.mixer?.bars.flatMap((b) => [{ action: b.cardAction }, { action: b.listenAction }]) ?? []), ...v.sections.flatMap((s) => s.rows.filter((r) => r.pick)), ...v.sections.flatMap((s) => s.rows.filter((r) => r.quote?.action !== undefined).map((r) => r.quote)), ...(v.health?.groups.flatMap((g) => g.lines) ?? []), ...(v.scoreboard?.tabs ?? []), ...(v.scoreboard?.scopes ?? []), ...(v.tabs ?? [])].map((c) => c.action).filter((a) => a !== undefined),
  );
  // « Gérer la table » : ses familles deux par deux, l'ordre de la page restant celui des flippers.
  const cells = v.variant === 'manage' ? familyCells(v.actions) : undefined;
  const place = (li, cell) => {
    if (!cell) return;
    li.style.gridRow = cell.row;
    li.style.gridColumn = cell.column;
  };
  let family;
  v.actions.forEach((a, i) => {
    if (carded.has(i)) return;
    // Le titre de la famille, avant sa première action.
    if (a.group && a.group !== family) {
      const title = libEl('li', 'lib-actions-title lib-actions-family', a.group);
      place(title, cells?.titles.get(a.group));
      // Sur la première ligne, à côté d'une autre famille : pas de marge au-dessus, les deux titres alignés.
      if (cells?.titles.get(a.group)?.first) title.classList.add('first-row');
      actions.append(title);
    }
    family = a.group;
    const li = actOn(libEl('li', `lib-action tone-${a.tone ?? 'none'}${i === v.cursor && !v.pages ? ' current' : ''}`), { type: 'activate', index: i });
    // Libellé en attribut : une démonstration clique une action par son nom, pas par son rang.
    li.dataset.label = a.label;
    if (a.field) li.classList.add('search-field');
    if (a.activeChoice) {
      li.classList.add('active-choice');
      li.setAttribute('aria-current', 'true');
    }
    // Case du nuancier : la couleur en grand, le libellé dessous (écran « swatches »).
    if (a.swatch) {
      const chip = libEl('span', 'lib-swatch');
      chip.style.background = a.swatch;
      li.append(chip);
    }
    const label = libEl('span', 'label', a.label);
    // Pastille rouge : cette entrée attend l'utilisateur (une mise à jour disponible…). En haut
    // à droite de son icône, sinon après le libellé.
    const dot = a.attention ? libEl('span', 'lib-attention') : undefined;
    if (dot) dot.title = t('Attend ton intervention');
    if (a.icon || a.flag) {
      const glyph = libEl('span', 'lib-action-glyph');
      // Le choix du pays : le drapeau de chacun dans la colonne des icônes.
      glyph.append(a.flag ? flagNode(a.flag.code, a.flag.src, a.flag.name, 'lib-action-flag') : cyberIcon(a.icon, 'lib-action-icon'));
      if (dot) glyph.append(dot);
      li.append(glyph);
    } else if (dot) label.append(dot);
    // Badge (« BÊTA ») : une pastille après le libellé, sur sa ligne, jamais dans son texte. Il
    // reste collé au dernier mot : un libellé qui passe à la ligne emporte ce mot avec lui, le
    // badge n'est jamais seul sur sa ligne.
    if (a.badge) {
      const text = label.firstChild?.nodeType === Node.TEXT_NODE ? label.firstChild.textContent : '';
      const cut = text.lastIndexOf(' ');
      const tail = libEl('span', 'lib-badge-tail', cut >= 0 ? text.slice(cut + 1) : text);
      tail.append(libEl('span', 'lib-badge', a.badge));
      label.firstChild.textContent = cut >= 0 ? text.slice(0, cut + 1) : '';
      label.insertBefore(tail, label.firstChild.nextSibling);
    }
    if (a.activeChoice) {
      const badge = libEl('span', 'active-choice-badge', a.activeChoice);
      badge.prepend(cyberIcon('check', 'active-choice-check'));
      label.append(badge);
    }
    li.append(label);
    // Raccourci clavier de l'entrée, à droite : une touche cerclée par touche, comme le bandeau d'aide.
    if (a.keys?.length) {
      const keys = libEl('span', 'lib-action-keys');
      keys.title = a.keys.join('+');
      a.keys.forEach((k, n) => {
        if (n) keys.append(libEl('span', 'plus', '+'));
        keys.append(libEl('span', 'lib-keycap', k));
      });
      li.append(keys);
    }
    if (a.detail) li.append(libEl('span', 'detail', a.detail));
    place(li, cells?.actions.get(i));
    actions.append(li);
  });
  // La page web de l'élément choisi (une ligne des crédits) : Start l'ouvre ici, son QR code sur le téléphone.
  if (v.actionQr) {
    const li = libEl('li', 'lib-actions-qr');
    const qr = remoteQr(v.actionQr.qr);
    qr.className = 'lib-actions-qr-code';
    qr.setAttribute('aria-label', v.actionQr.title || t('QR code de la page'));
    // `hint` : un QR qui n'est pas une page (code de récupération du compte) dit lui-même à quoi il sert.
    li.append(libEl('p', 'lib-actions-qr-title', v.actionQr.title), qr, libEl('p', 'lib-actions-qr-url', v.actionQr.url), libEl('p', 'lib-actions-qr-hint', v.actionQr.hint || t('Valider l’ouvre ici. Vise ce code pour l’ouvrir sur ton téléphone.')));
    actions.append(li);
  }
  body.append(actions);
  o.append(body, v.commands ? appCommands(v.commands) : libEl('footer', 'lib-hint', v.hint));

  if (v.editor) o.append(renderEditor(v.editor));
  keepTextCatcher(Boolean(v.editor && v.editor.kind !== 'choice'));
  if (v.busy) {
    const busy = libEl('div', 'lib-busy');
    busy.append(libEl('div', 'spinner'), libEl('div', '', v.busy));
    o.append(busy);
  }
  forgetMediaNodes();
  if (v.pages?.fallback !== 'info-sheet') forgetInfoCard();
  return o;
}

// ---------- Avatar d'un joueur (packages/core/src/avatar.ts) ----------

// La pastille elle-même : avatarNode (avatar.js, chargé avant ce fichier).

// ---------- Recadrage (avatar-menu.ts) ----------

/**
 * L'image entière, le carré gardé par-dessus (l'extérieur assombri, le rond que verront les amis
 * dessiné dedans), et l'aperçu à droite, en grand puis à la taille des listes. Les boutons sont
 * les actions de l'écran ; à la souris, on glisse le cadre (un seul geste envoyé au lâcher, pour
 * que le dessin suive le pointeur sans attendre) et la molette zoome.
 */
/**
 * Calibrage des lunettes 3D (anaglyph-menu.ts) : deux carrés côte à côte, un visage de la couleur pure
 * sur le gris réglé, puis un visage gris sur la couleur pure (le calibrage de VPX, StereoSettingsPage.cpp) ;
 * dessous, un point par étape et la consigne. Une mire, pas une icône : dessinée sur un canevas, les
 * couleurs écrites telles quelles (sRGB), comme VPX. Le visage arrive en polygones d'un carré de 160 × 320.
 */
function renderAnaglyph(a) {
  const box = libEl('div', 'lib-anaglyph');
  const canvas = libEl('canvas', 'lib-anaglyph-faces');
  canvas.setAttribute('aria-hidden', 'true');
  // Deux fois la taille du dessin : net à l'écran, la page le réduit (library.css).
  const scale = 2;
  canvas.width = 320 * scale;
  canvas.height = 320 * scale;
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  for (const v of [0, 1]) {
    g.fillStyle = v === 0 ? a.gray : a.color;
    g.fillRect(160 * v, 0, 160, 320);
    // Chaque morceau rempli et cerné de sa couleur : remplis seuls, ils laissaient un liseré du fond entre eux.
    g.fillStyle = g.strokeStyle = v === 0 ? a.color : a.gray;
    g.lineWidth = 0.8;
    g.lineJoin = 'round';
    for (const points of a.face) {
      g.beginPath();
      points.split(' ').forEach((p, i) => {
        const [x, y] = p.split(',').map(Number);
        if (i === 0) g.moveTo(160 * v + x, y);
        else g.lineTo(160 * v + x, y);
      });
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
  const steps = libEl('div', 'lib-anaglyph-steps');
  for (let i = 0; i < a.steps; i++) steps.append(libEl('i', i < a.step ? 'done' : i === a.step ? 'current' : ''));
  const copy = libEl('div', 'lib-anaglyph-copy');
  for (const line of a.lines) copy.append(libEl('p', '', line));
  box.append(canvas, steps, copy);
  return box;
}

/**
 * Mixeur des sorties (mixeur-sorties-menu.ts) : une barre verticale par sortie audio, comme un potentiomètre,
 * côte à côte. Le niveau (en haut), la glissière, le nom de la sortie, puis son « Écouter ». Glisser sur la
 * glissière, cliquer ou tourner la molette règle le volume de Windows de la sortie (UiAction « mixer »).
 */
function renderMixer(m, cursor) {
  const box = libEl('div', 'lib-mixer');
  m.bars.forEach((bar, index) => {
    const column = libEl('div', `lib-mixer-bar${cursor === bar.cardAction ? ' current' : ''}${bar.adjusting ? ' setting' : ''}`);
    column.dataset.mixerIndex = String(index);
    const value = libEl('span', 'lib-mixer-value', `${bar.percent} %`);
    const track = libEl('div', 'lib-mixer-track');
    track.setAttribute('role', 'slider');
    track.setAttribute('aria-label', bar.label);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-valuenow', String(bar.percent));
    const fill = libEl('div', 'lib-mixer-fill');
    fill.style.height = `${bar.percent}%`;
    const knob = libEl('div', 'lib-mixer-knob');
    knob.style.bottom = `${bar.percent}%`;
    track.append(fill, knob);
    // Une seule mise à jour toutes les 60 ms pendant un glissement : chacune écrit le volume de Windows.
    let last = 0;
    const percentAt = (event) => {
      const rect = track.getBoundingClientRect();
      return Math.round(Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height)) * 100);
    };
    const send = (event, force) => {
      const now = Date.now();
      if (!force && now - last < 60) return;
      last = now;
      window.cyber.act({ type: 'mixer', index, percent: percentAt(event) });
    };
    track.addEventListener('pointerdown', (event) => {
      track.setPointerCapture(event.pointerId);
      send(event, true);
    });
    track.addEventListener('pointermove', (event) => {
      if (track.hasPointerCapture(event.pointerId)) send(event, false);
    });
    track.addEventListener('pointerup', (event) => {
      if (track.hasPointerCapture(event.pointerId)) send(event, true);
    });
    track.addEventListener('wheel', (event) => {
      event.preventDefault();
      window.cyber.act({ type: 'mixer', index, percent: Math.min(100, Math.max(0, bar.percent + (event.deltaY < 0 ? 5 : -5))) });
    }, { passive: false });
    const name = actOn(libEl('span', 'lib-mixer-name', bar.label), { type: 'activate', index: bar.cardAction });
    column.append(value, track, name);
    if (bar.detail) column.append(libEl('span', 'lib-mixer-detail', bar.detail));
    const listen = actOn(libEl('button', `lib-mixer-listen${bar.listening ? ' busy' : ''}${cursor === bar.listenAction ? ' current' : ''}`), { type: 'activate', index: bar.listenAction });
    listen.type = 'button';
    listen.disabled = bar.listening;
    listen.append(cyberIcon('volume', 'lib-mixer-listen-icon'), libEl('span', '', bar.listening ? t('Écoute en cours…') : t('Écouter')));
    column.append(listen);
    box.append(column);
  });
  return box;
}

function renderCrop(c) {
  const box = libEl('div', 'lib-crop');
  const area = libEl('div', 'lib-crop-area');
  const stage = libEl('div', 'lib-crop-stage');
  // Proportion de l'image : la zone la fait tenir en largeur comme en hauteur (library.css).
  stage.style.setProperty('--ratio', String(c.width / c.height));
  area.append(stage);
  const img = libEl('img', 'lib-crop-image');
  img.alt = '';
  img.draggable = false;
  img.src = c.src;
  const frame = libEl('div', 'lib-crop-frame');
  frame.append(libEl('div', 'lib-crop-circle'));
  stage.append(img, frame);

  const preview = libEl('figure', 'lib-crop-preview');
  const discs = libEl('div', 'lib-crop-discs');
  // L'aperçu : l'image en fond du rond, agrandie et décalée pour que le carré gardé le remplisse
  // (rien ne déborde de sa boîte : le garde-fou de mise en page reste muet).
  const big = libEl('div', 'lib-crop-disc');
  const small = libEl('div', 'lib-crop-disc small');
  const shots = [big, small];
  for (const disc of shots) disc.style.backgroundImage = `url("${c.src}")`;
  discs.append(big, small);
  preview.append(discs, libEl('figcaption', '', c.caption));

  const place = (b) => {
    frame.style.left = `${b.left * 100}%`;
    frame.style.top = `${b.top * 100}%`;
    frame.style.width = `${b.width * 100}%`;
    frame.style.height = `${b.height * 100}%`;
    // Position en pourcentage d'une image de fond : p = décalage / (boîte − image), d'où left / (1 − largeur).
    const at = (start, part) => (part >= 1 ? 0 : (start / (1 - part)) * 100);
    for (const shot of shots) {
      shot.style.backgroundSize = `${100 / b.width}% ${100 / b.height}%`;
      shot.style.backgroundPosition = `${at(b.left, b.width)}% ${at(b.top, b.height)}%`;
    }

  };
  place(c.box);

  // Glisser : le cadre suit le pointeur, borné à l'image ; le geste part au lâcher.
  let drag;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, w: stage.offsetWidth, h: stage.offsetHeight, dx: 0, dy: 0 };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const moved = CyberScroll.unturn(e.clientX - drag.x, e.clientY - drag.y);
    drag.dx = clamp(moved.x / drag.w, -c.box.left, 1 - c.box.left - c.box.width);
    drag.dy = clamp(moved.y / drag.h, -c.box.top, 1 - c.box.top - c.box.height);
    place({ ...c.box, left: c.box.left + drag.dx, top: c.box.top + drag.dy });
  });
  const release = () => {
    if (!drag) return;
    const { dx, dy } = drag;
    drag = undefined;
    stage.classList.remove('dragging');
    if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) window.cyber.act({ type: 'crop', dx, dy });
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  // Molette : un cran à la fois, au plus tous les 120 ms (un pavé tactile en envoie des dizaines).
  let wheelAt = 0;
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (!e.deltaY || Date.now() - wheelAt < 120) return;
      wheelAt = Date.now();
      window.cyber.act({ type: 'crop', zoom: e.deltaY < 0 ? 1 : -1 });
    },
    { passive: false },
  );
  box.append(area, preview);
  return box;

}

// ---------- Liste de contenu : son cadre et son repère (listzones.ts) ----------


/**
 * Liste de contenu d'un écran à deux zones (jeux, médias, fichiers…) : dans un cadre à elle, avec
 * un bandeau hors de ce qui défile. À gauche, la position du choix (« 12 / 42 ») ou le nombre
 * d'éléments ; l'initiale du saut par lettre pendant qu'un flipper est tenu ; à droite, le repère :
 * « Exit · Sortir de la liste » tant qu'on y est, « MagnaSave · Revenir à la liste » sinon (un clic
 * fait la même chose). Un seul focus : le cadre actif s'éclaire en sarcelle, jamais en vert.
 */
function zoneFrame(content, z) {
  if (!z) return content;
  const frame = libEl('div', `lib-zone ${z.active === 'list' ? 'active' : 'idle'}`);
  const bar = libEl('div', 'lib-zone-bar');
  const count = libEl('span', 'lib-zone-count');
  if (z.position) count.append(libEl('b', '', String(z.position)), libEl('span', 'of', `/ ${z.total}`));
  else count.textContent = tn(z.total, '{n} élément', '{n} éléments');
  bar.append(count);
  if (z.letter) bar.append(libEl('span', 'lib-zone-letter', z.letter));
  const tag = actOn(libEl('span', 'lib-zone-tag'), { type: 'zone' });
  tag.append(libEl('span', 'lib-keycap', z.tag.key), libEl('span', 'lib-zone-tag-text', z.tag.text));
  bar.append(tag);
  frame.append(bar, content);
  return frame;
}

/**
 * Texte de l'écran où il n'y a rien à choisir (packages/core/src/reading.ts) : s'il dépasse, il
 * prend le cadre d'une liste de contenu, avec la part lue et son repère (« MagnaSave · Faire défiler
 * le texte » hors de lui, « Exit · Revenir aux actions » dedans). Sinon le cadre ne se voit pas :
 * settleReading le mesure après la mise en page.
 */
function readingFrame(content, r) {
  const frame = libEl('div', `lib-zone lib-reading ${r.active ? 'active' : 'idle'}`);
  frame.dataset.reading = '';
  const bar = libEl('div', 'lib-zone-bar');
  bar.append(libEl('span', 'lib-zone-count lib-reading-read'));
  const tag = actOn(libEl('span', 'lib-zone-tag'), { type: 'zone' });
  tag.append(libEl('span', 'lib-keycap', r.tag.key), libEl('span', 'lib-zone-tag-text', r.tag.text));
  bar.append(tag);
  frame.append(bar, content);
  return frame;
}

/** Dernière zone de lecture vue : son écran (`key`), le dernier défilement fait, la dernière mesure envoyée. */
let readingSeen = { key: undefined, move: 0, sent: '' };

/**
 * Avant de remettre les listes en place : le cadre du texte ne se montre que s'il dépasse, mesuré
 * le bandeau caché (le montrer ne fait que réduire la place : le texte dépasse toujours).
 */
function measureReading() {
  const frame = document.querySelector('.lib-reading');
  const content = frame?.querySelector(':scope > .lib-content');
  if (content) frame.classList.toggle('overflows', CyberScroll.readingAt(content).overflow);
}

/**
 * Après : la page demandée par un flipper (une seule fois chacune), puis la mesure envoyée au
 * processus principal quand elle change, et à chaque défilement (molette comprise).
 */
function settleReading(v) {
  const frame = document.querySelector('.lib-reading');
  const content = frame?.querySelector(':scope > .lib-content');
  if (!content || !v?.reading) return;
  const r = v.reading;
  if (readingSeen.key !== r.key) readingSeen = { key: r.key, move: 0, sent: '' };
  if (r.move.id > readingSeen.move) {
    readingSeen.move = r.move.id;
    if (frame.classList.contains('overflows')) CyberScroll.page(content, r.move.dir);
  }
  const report = () => {
    const at = CyberScroll.readingAt(content);
    frame.querySelector('.lib-reading-read').replaceChildren(libEl('b', '', `${at.read} %`), libEl('span', 'of', t('lu')));
    const sent = `${at.overflow}|${at.top}|${at.bottom}`;
    if (sent === readingSeen.sent || readingSeen.key !== r.key) return;
    readingSeen.sent = sent;
    window.cyber.act({ type: 'reading', key: r.key, overflow: at.overflow, top: at.top, bottom: at.bottom });
  };
  report();
  content.addEventListener('scroll', report, { passive: true });
}

// ---------- Contenu qu'un flipper passerait sans le montrer (packages/core/src/listpaging.ts) ----------

/**
 * Dernière mesure autour du choix : son écran (`key`), la dernière page faite, la dernière mesure
 * envoyée, le choix et ses voisins dans l'ordre des flippers.
 */
let listSeen = { key: undefined, move: 0, sent: '', around: undefined };

/** Élément de chaque action du rendu (data-act) ; s'il y en a deux, celui qu'une liste fait défiler. */
function actionNodes(root) {
  const out = new Map();
  // actOn écrit le type en premier : la roue et les pastilles de l'accueil ne sont même pas lues.
  for (const node of root.querySelectorAll('[data-act^=\'{"type":"activate"\']')) {
    let act;
    try {
      act = JSON.parse(node.dataset.act);
    } catch {
      continue;
    }
    if (act?.type !== 'activate' || typeof act.index !== 'number') continue;
    const had = out.get(act.index);
    if (!had || (!CyberScroll.listOf(had) && CyberScroll.listOf(node))) out.set(act.index, node);
  }
  return out;
}

/**
 * Après chaque rendu : la page demandée par un flipper (une seule fois chacune, pour le choix
 * qu'elle visait), puis la mesure envoyée au processus principal quand elle change, et à chaque
 * défilement de la liste (molette comprise).
 */
function settleListPage(root, v) {
  const p = v?.listPage;
  if (!p) {
    listSeen.around = undefined;
    return;
  }
  if (listSeen.key !== p.key) listSeen = { key: p.key, move: 0, sent: '', around: undefined };
  const nodes = actionNodes(root);
  const node = nodes.get(v.cursor);
  const order = v.order ?? [];
  const at = order.indexOf(v.cursor);
  const near = (step) => (at < 0 || order.length < 2 ? undefined : nodes.get(order[(at + step + order.length) % order.length]));
  listSeen.around = node ? { key: p.key, cursor: v.cursor, node, before: near(-1), after: near(1) } : undefined;
  if (p.move.id > listSeen.move) {
    listSeen.move = p.move.id;
    if (node && p.move.cursor === v.cursor) CyberScroll.pageAround(node, p.move.dir);
  }
  reportListPage();
  const list = node && CyberScroll.listOf(node);
  if (list && list.dataset.skipWatch === undefined) {
    list.dataset.skipWatch = '';
    list.addEventListener('scroll', reportListPage, { passive: true });
  }
}

function reportListPage() {
  const a = listSeen.around;
  if (!a || !a.node.isConnected) return;
  const skip = CyberScroll.skipped(a.node, a.before, a.after) ?? { up: false, down: false };
  const sent = `${a.key}|${a.cursor}|${skip.up}|${skip.down}`;
  if (sent === listSeen.sent) return;
  listSeen.sent = sent;
  window.cyber.act({ type: 'listSkip', key: a.key, cursor: a.cursor, up: skip.up, down: skip.down });
}

// ---------- Ce qu'il manque pour jouer (journey.ts) ----------

/**
 * Parcours d'une table : « Étape n sur N », une barre d'un segment par étape (réglée,
 * courante, à faire, facultative), puis les étapes numérotées, chacune avec son mot et
 * son signe d'état ; la courante est marquée d'un filet clair, jamais en vert (le vert
 * reste au geste choisi, dans la liste des actions). Un clic sur une étape déclenche
 * son premier geste.
 */
/**
 * Schéma de l'écran du DMD (« Écran du DMD ») : FullDMD, un média 16:9 avec le DMD du jeu
 * incrusté dans un cadre ; DMD seul, une bande au milieu du noir.
 */
function dmdFigure(kind) {
  const figure = libEl('div', `dmd-figure kind-${kind}`);
  figure.setAttribute('aria-hidden', 'true');
  if (kind === 'fulldmd') figure.append(libEl('span', 'dmd-figure-media', t('Média 16:9')));
  figure.append(libEl('span', 'dmd-figure-dmd', 'DMD'));
  return figure;
}

function renderJourney(j) {
  const box = libEl('div', 'lib-content journey');
  const progress = libEl('div', 'journey-progress');
  const top = libEl('div', 'journey-top');
  top.append(libEl('span', 'journey-position', j.position), libEl('span', 'journey-summary', j.summary));
  const bar = libEl('div', 'journey-bar');
  for (const s of j.steps) bar.append(libEl('i', s.state === 'done' ? 'done' : s.current ? 'current' : s.state === 'optional' ? 'optional' : ''));
  progress.append(top, bar);
  box.append(progress);
  if (j.notice) box.append(libEl('div', `journey-notice tone-${j.notice.tone}`, j.notice.text));
  box.append(journeyList(j.steps, 'ol'));
  // Facultatif, après le chemin : jamais compté dans « Étape n sur N ».
  if (j.extras?.length) {
    box.append(libEl('div', 'journey-extras-title', j.extrasTitle), journeyList(j.extras, 'ul', 'journey-extras'));
  }
  return box;
}

/** Étapes du parcours : numérotées (le chemin), ou marquées « + » (pour aller plus loin). */
function journeyList(steps, tag, extra = '') {
  const list = libEl(tag, `journey-steps ${extra}`.trim());
  for (const s of steps) {
    const li = libEl('li', `journey-step state-${s.state}${s.current ? ' current' : ''}`);
    if (s.action !== undefined) {
      li.classList.add('fixable');
      actOn(li, { type: 'activate', index: s.action });
    }
    const text = libEl('div', 'journey-text');
    text.append(libEl('div', 'journey-title', s.title));
    if (s.detail) text.append(libEl('div', 'journey-detail', s.detail));
    if (s.note) text.append(libEl('div', 'journey-note', s.note));
    const state = libEl('span', `journey-state tone-${s.tone}`);
    state.append(libEl('span', 'journey-sign', s.sign), libEl('span', '', s.word));
    li.append(libEl('span', s.n === undefined ? 'journey-num extra' : 'journey-num', s.n === undefined ? '+' : String(s.n)), text, state);
    list.append(li);
  }
  return list;
}

// ---------- Santé de la borne (health.ts) ----------

/**
 * Bilan en tête (autant de Bloquant, d'À vérifier, d'OK ; quand il date), puis les contrôles
 * par domaine : chaque ligne a son état (signe et mot, jamais la couleur seule) et ce qu'elle
 * ouvre pour réparer. La ligne est l'action : flippers pour la choisir, Start l'ouvre.
 */
function renderHealth(h, cursor, tabs) {
  const box = libEl('div', 'lib-content health');
  // En-tête accroché en haut du cadre (library.css, .health-head) : les onglets (Vue d'ensemble,
  // Performances), puis le bilan. Les lignes défilent dessous, jamais les onglets (02/12/2026).
  const head = libEl('div', 'health-head');
  if (tabs?.length) head.append(renderTabs(tabs, cursor));
  const summary = libEl('div', 'health-summary');
  const counts = libEl('div', 'health-counts');
  for (const c of h.counts) {
    const count = libEl('span', `health-count tone-${c.tone}${c.n ? '' : ' none'}`);
    count.append(libEl('span', 'health-sign', c.sign), libEl('b', '', String(c.n)), libEl('span', '', c.word));
    counts.append(count);
  }
  summary.append(counts, libEl('span', `health-when${h.busy ? ' busy' : ''}`, h.when));
  head.append(summary);
  box.append(head);
  for (const g of h.groups) {
    const group = libEl('section', 'health-group');
    const title = libEl('h2', 'health-group-title');
    if (g.icon) title.append(cyberIcon(g.icon, 'health-group-icon'));
    title.append(libEl('span', '', g.title));
    if (g.meta) title.append(libEl('span', 'health-group-meta', g.meta));
    const list = libEl('ul', 'health-lines');
    for (const l of g.lines) {
      const li = actOn(libEl('li', `health-line state-${l.state}${l.action === cursor ? ' selected' : ''}`), { type: 'activate', index: l.action });
      const text = libEl('div', 'health-text');
      text.append(libEl('div', 'health-title', l.title));
      if (l.detail) text.append(libEl('div', 'health-detail', l.detail));
      const go = libEl('div', 'health-go');
      go.append(libEl('span', 'health-go-arrow', '›'), libEl('span', '', l.go));
      text.append(go);
      const state = libEl('span', `health-state tone-${l.tone}`);
      state.append(libEl('span', 'health-sign', l.sign), libEl('span', '', l.word));
      li.append(text, state);
      list.append(li);
    }
    group.append(title, list);
    box.append(group);
  }
  return box;
}

// ---------- Fil de la messagerie ----------

/**
 * Une ligne du fil (chat-menu.ts) : bulle reçue à gauche, envoyée à droite (en pointillés tant
 * qu'elle attend la connexion de l'ami), carte d'un évènement au centre, séparateur de jour. La
 * bulle choisie prend le vert ; ses réactions sont des pastilles dessous, puis l'heure et l'état.
 */
function chatBubble(row, cursor) {
  if (row.bubble === 'day') return libEl('li', 'chat-day', row.text);
  const li = libEl('li', `chat-line chat-${row.bubble}`);
  // Une réponse : sa citation en tête, au-dessus de la bulle (l'auteur cité, l'extrait). Quand elle se
  // choisit, elle vient avant la bulle dans la page comme pour les flippers (data-nav-order suit l'ordre
  // de l'affichage) : l'action de la bulle passe alors sur le bloc qui la suit, pas sur toute la ligne.
  const quoted = row.quote?.action !== undefined;
  if (row.quote) {
    li.classList.add('with-quote');
    li.append(chatQuote(row.quote, cursor));
  }
  const hit = quoted ? libEl('div', 'chat-hit') : li;
  if (quoted) li.append(hit);
  if (row.action !== undefined) {
    li.classList.add('pick');
    if (row.action === cursor) li.classList.add('selected');
    actOn(hit, { type: 'activate', index: row.action });
  }
  if (row.bubble === 'card') {
    if (row.icon) li.append(cyberIcon(row.icon, 'chat-card-icon'));
    const text = libEl('div', 'chat-card-text');
    text.append(libEl('div', 'chat-card-title', row.text));
    if (row.detail) text.append(libEl('div', 'chat-card-detail', row.detail));
    li.append(text);
    return li;
  }
  const bubble = libEl('div', 'chat-bubble');
  // Les mentions mises en évidence (messages-citations.ts) ; la mienne plus fort.
  if (row.pieces?.length) {
    for (const p of row.pieces) bubble.append(p.mention ? libEl('span', `chat-mention${p.mention === 'me' ? ' me' : ''}`, p.text) : document.createTextNode(p.text));
    if (row.pieces.some((p) => p.mention === 'me')) li.classList.add('mentions-me');
  } else bubble.textContent = row.text;
  hit.append(bubble);
  if (row.badges?.length) {
    const chips = libEl('div', 'chat-reactions');
    for (const b of row.badges) chips.append(libEl('span', 'chat-reaction', b));
    hit.append(chips);
  }
  if (row.detail) hit.append(libEl('div', 'chat-meta', row.detail));
  return li;
}

/**
 * La citation d'une bulle qui répond (Row.quote) : l'auteur cité, l'extrait sur deux lignes au plus.
 * Le message cité encore affiché : elle se choisit (curseur, clic) et ramène à lui, sans ouvrir la bulle ;
 * disparu : sa mention discrète (« message supprimé »).
 */
function chatQuote(quote, cursor) {
  const box = libEl('div', 'chat-quote');
  box.append(libEl('div', 'chat-quote-name', quote.name), libEl('div', 'chat-quote-text', quote.text));
  if (quote.missing) {
    box.classList.add('missing');
    box.append(libEl('div', 'chat-quote-missing', quote.missing));
  }
  if (quote.action !== undefined) {
    box.classList.add('pick');
    if (quote.action === cursor) box.classList.add('selected');
    // Le clic sur la citation va au message cité.
    actOn(box, { type: 'activate', index: quote.action });
  }
  return box;
}

// ---------- En train d'écrire ----------

/** Durée d'un tour des trois points (library.css, typing-dot). */
const TYPING_CYCLE_MS = 1200;

/**
 * « En train d'écrire » (Row.typing, typing.ts) : sous le dernier message d'un fil, d'un groupe ou d'un
 * salon, un badge par joueur (sa pastille, son pseudo, trois points qui s'allument l'un après l'autre),
 * puis « +2 » au-delà. Jamais choisi par le curseur ; annoncé aux lecteurs d'écran par son texte.
 */
function typingLine(row) {
  const li = libEl('li', 'typing-line');
  li.setAttribute('role', 'status');
  li.setAttribute('aria-label', row.text);
  for (const p of row.typing.players) {
    const badge = libEl('span', 'typing-badge');
    badge.append(avatarNode(p.avatar, 'typing-avatar'), libEl('span', 'typing-name', p.name), typingDots());
    li.append(badge);
  }
  if (row.typing.more) li.append(libEl('span', 'typing-more', `+${row.typing.more}`));
  return li;
}

/**
 * Les trois points. L'écran est redessiné à chaque changement (une frappe, une ligne qui arrive) : leur
 * animation part avec un retard négatif tiré de l'horloge, pour reprendre exactement où elle en était.
 */
function typingDots() {
  const dots = libEl('span', 'typing-dots');
  dots.setAttribute('aria-hidden', 'true');
  dots.style.setProperty('--typing-phase', `${-(Date.now() % TYPING_CYCLE_MS)}ms`);
  for (let i = 0; i < 3; i++) dots.append(libEl('i', 'typing-dot'));
  return dots;
}

// ---------- Drapeaux ----------

/**
 * Drapeau d'un pays (app/renderer/drapeaux, flag-icons) dans un cadre 4:3 de taille fixe. Sans
 * image (code inconnu, fichier illisible), le code en deux lettres prend le même cadre : rien ne
 * bouge autour. Le nom du pays en bulle et pour les lecteurs d'écran.
 */
function flagNode(code, src, name, className) {
  const node = libEl('span', `flag ${className}`);
  node.title = name || code;
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', name || code);
  const fallback = () => {
    node.classList.add('code');
    node.textContent = code;
  };
  if (!src) {
    fallback();
    return node;
  }
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  img.addEventListener('error', () => {
    img.remove();
    fallback();
  });
  img.src = src;
  node.append(img);
  return node;
}

// ---------- Tableau des scores d'une table ----------

/**
 * Avatar d'un joueur classé et sa marque de présence, posée en bas à droite comme sur toutes les
 * messageries : point vert en ligne, point vert et anneau vert en partie, point creux hors ligne,
 * rien pour un joueur jamais vu. Le statut en toutes lettres (« Vu il y a 2 h ») en bulle.
 */
function scoreboardFace(l) {
  const presence = l.status ? (l.status.state === 'seen' ? 'offline' : l.status.state) : '';
  const face = libEl('span', `scoreboard-face${presence ? ` presence-${presence}` : ''}`);
  // Garde-fou de mise en page : une image, centrée sur sa ligne.
  face.dataset.picture = '';
  face.append(avatarNode(l.avatar, 'scoreboard-avatar'));
  if (l.status) {
    face.append(libEl('span', 'presence-dot'));
    face.title = l.status.label;
    face.setAttribute('aria-label', l.status.label);
  }
  return face;
}

/**
 * Une ligne d'un salon (Row.log) : l'heure, le drapeau, « <pseudo> » à la teinte de sa clé, le texte
 * qui revient à la ligne sous lui ; une action (/me) en italique, une ligne qui me cite surlignée en
 * bleu, une ligne de service (arrivée, départ) plus discrète. Choisie, le cadre vert du choix.
 */
function roomLogLine(row, cursor) {
  const l = row.log;
  const li = libEl('li', `room-line kind-${l.kind}`);
  if (row.action !== undefined) {
    li.classList.add('pick');
    if (row.action === cursor) li.classList.add('selected');
    actOn(li, { type: 'activate', index: row.action });
  }
  li.append(libEl('time', 'room-time', l.time));
  const body = libEl('span', 'room-text');
  if (l.flag) body.append(flagNode(l.flag.code, l.flag.src, l.flag.name, 'room-flag'));
  if (l.nick) {
    const nick = libEl('span', 'room-nick', l.nick);
    if (typeof l.hue === 'number') nick.style.setProperty('--h', String(l.hue));
    body.append(nick);
  }
  body.append(libEl('span', l.kind === 'me' ? 'room-say room-act' : 'room-say', l.text));
  li.append(body);
  // Ses réactions : des pastilles sous le texte, alignées sur lui ; la mienne cerclée.
  if (l.reactions?.length) {
    const chips = libEl('span', 'room-reactions');
    for (const r of l.reactions) chips.append(libEl('span', `room-reaction${r.mine ? ' mine' : ''}`, r.text));
    li.append(chips);
  }
  return li;
}

/**
 * Onglets en tête d'une liste (Built.tabs) : libellé, puis le nombre ou la raison d'un onglet grisé.
 * L'onglet ouvert est en bleu méta : le vert signal reste au seul choix du curseur.
 */
function renderTabs(tabs, cursor) {
  const box = libEl('div', 'lib-tabs');
  box.setAttribute('role', 'tablist');
  for (const tab of tabs) {
    // Le curseur sur un onglet (flippers dans les actions) : le cadre vert du choix.
    const node = actOn(libEl('button', `lib-tab${tab.current ? ' current' : ''}${tab.disabled ? ' lib-tab-off' : ''}${tab.action === cursor ? ' selected' : ''}`), { type: 'activate', index: tab.action });
    node.type = 'button';
    node.setAttribute('role', 'tab');
    node.setAttribute('aria-selected', String(tab.current));
    if (tab.disabled) node.setAttribute('aria-disabled', 'true');
    const label = libEl('span', 'lib-tab-label');
    if (tab.flag) label.append(flagNode(tab.flag.code, tab.flag.src, tab.flag.name, 'lib-tab-flag'));
    label.append(libEl('span', '', tab.label));
    // Un nombre tu (moins de six joueurs en ligne) : la case reste, vide, pour garder la hauteur des onglets.
    node.append(label, libEl('span', 'lib-tab-count', tab.count || ' '));
    box.append(node);
  }
  return box;
}

/**
 * Les quatre périodes en onglets (l'onglet ouvert plein, en vert signal), puis le tableau : place,
 * initiales, score aligné à droite en chiffres tabulaires, et quand. Une période vide le dit.
 */
function renderScoreboard(b) {
  const box = libEl('div', 'lib-content scoreboard');
  // Les portées (cette borne, amis, pays, monde) : une rangée plus discrète, au-dessus des périodes.
  if (b.scopes?.length) {
    const scopes = libEl('div', 'scoreboard-scopes');
    scopes.setAttribute('role', 'tablist');
    for (const sc of b.scopes) {
      const node = actOn(libEl('button', `scoreboard-scope${sc.current ? ' current' : ''}`, sc.label), { type: 'activate', index: sc.action });
      node.type = 'button';
      node.setAttribute('role', 'tab');
      node.setAttribute('aria-selected', String(sc.current));
      scopes.append(node);
    }
    box.append(scopes);
  }
  const tabs = libEl('div', 'scoreboard-tabs');
  tabs.setAttribute('role', 'tablist');
  for (const tab of b.tabs) {
    const node = actOn(libEl('button', `scoreboard-tab${tab.current ? ' current' : ''}`), { type: 'activate', index: tab.action });
    node.type = 'button';
    node.setAttribute('role', 'tab');
    node.setAttribute('aria-selected', String(tab.current));
    node.append(libEl('span', 'scoreboard-tab-label', tab.label), libEl('span', 'scoreboard-tab-count', tab.count));
    tabs.append(node);
  }
  box.append(tabs);
  if (b.lines.length) {
    // Une seule grille pour tout le tableau (chaque ligne en sous-grille) : rang, drapeau, pastille,
    // nom, score et date tombent dans les mêmes colonnes d'une ligne à l'autre, au pixel près. Dès
    // qu'une ligne a un drapeau ou une pastille, leur colonne existe pour toutes, vide au besoin.
    const flags = b.lines.some((l) => l.flag || l.country);
    const avatars = b.lines.some((l) => l.avatar);
    // Le niveau des joueurs (17/11/2026) : sa colonne, entre le nom et le score, dès qu'un joueur en a un.
    const levels = b.lines.some((l) => l.levelText);
    const list = libEl('ol', `scoreboard-lines${flags ? ' with-flags' : ''}${avatars ? ' with-avatars' : ''}${levels ? ' with-levels' : ''}`);
    // Garde-fou de mise en page (layout-check.ts) : colonnes, lignes de base et images alignées.
    list.dataset.aligned = '';
    for (const l of b.lines) {
      const li = libEl('li', `scoreboard-line${l.first ? ' first' : ''}${l.mine ? ' mine' : ''}${l.apart ? ' apart' : ''}`);
      li.append(libEl('span', 'scoreboard-rank', l.rank));
      if (flags) li.append(l.flag || l.country ? flagNode(l.country ?? '', l.flag, l.countryName, 'scoreboard-flag') : libEl('span', 'scoreboard-flag none'));
      // Classements en réseau : la pastille du joueur, cerclée de vert quand sa borne est en ligne.
      if (avatars) li.append(l.avatar ? scoreboardFace(l) : libEl('span', 'scoreboard-face none'));
      const name = libEl('span', `scoreboard-name${l.anonymous ? ' anonymous' : ''}`);
      name.append(libEl('span', 'scoreboard-name-text', l.name));
      // « La famille » : le type du profil, sur une seconde ligne voulue (layout-check.ts ne l'aligne pas au rang).
      if (l.sub) {
        const sub = libEl('span', 'scoreboard-name-sub', l.sub);
        sub.dataset.secondLine = '';
        name.append(sub);
      }
      li.append(name);
      // Pastille du niveau à la couleur du palier ; « ? » en pointillés : invraisemblable pour son ancienneté.
      if (levels) {
        const cell = libEl('span', 'scoreboard-level');
        if (l.levelText) {
          const chip = libEl('span', `scoreboard-level-chip${l.level ? '' : ' unsure'}`, l.levelText);
          if (l.level) chip.dataset.tier = avatarTier(l.level);
          cell.append(chip);
        }
        li.append(cell);
      }
      li.append(libEl('span', 'scoreboard-score', l.score), libEl('span', 'scoreboard-when', l.when));
      list.append(li);
    }
    box.append(list);
  } else if (b.empty) {
    const empty = libEl('div', 'scoreboard-empty');
    empty.append(libEl('div', 'scoreboard-empty-title', b.empty.title), libEl('div', 'scoreboard-empty-detail', b.empty.detail));
    box.append(empty);
  }
  // Où se trouve le joueur dans ce classement (portée et période), sous le tableau.
  if (b.position) box.append(libEl('p', 'scoreboard-position', b.position));
  // Une dernière ligne : la note à gauche, et à droite, discrète, ce que dit chaque marque de présence.
  if (b.note || b.legend?.length) {
    const foot = libEl('div', 'scoreboard-foot');
    if (b.note) foot.append(libEl('p', 'scoreboard-note', b.note));
    if (b.legend?.length) {
      const legend = libEl('p', 'scoreboard-legend');
      for (const item of b.legend) {
        const entry = libEl('span', `scoreboard-legend-item presence-${item.presence}`);
        const sample = libEl('span', 'scoreboard-legend-face');
        sample.append(libEl('span', 'presence-dot'));
        entry.append(sample, libEl('span', '', item.label));
        legend.append(entry);
      }
      foot.append(legend);
    }
    box.append(foot);
  }
  return box;
}

// ---------- Prospectus et règles, page par page ----------

/**
 * Une ligne des Nouveautés (news-menu.ts) : à gauche la date et la version, sur la première ligne de
 * leur jour seulement ; au milieu le fil de la chronologie et son point (vert tant qu'elle est
 * nouvelle) ; à droite le bloc, choisi comme une ligne de liste : le petit aperçu s'il y en a un, le
 * titre et ses badges, le détail, et sous la ligne choisie ce que fait Start.
 */
function newsLine(row, cursor, moved, rank) {
  const n = row.news;
  const li = libEl('li', `lib-row news-item${n.first ? ' first' : ''}${n.last ? ' last' : ''}${n.unread ? ' unread' : ''}`);
  li.style.setProperty('--i', String(rank));
  const date = libEl('div', 'news-date');
  if (n.first) date.append(libEl('b', '', n.date), libEl('span', '', n.version));
  const rail = libEl('div', 'news-rail');
  rail.append(libEl('i'));
  const block = libEl('div', 'news-block');
  // Le choix est porté par le bloc, pas par la ligne entière (la date reste neutre) : le garde-fou
  // de mise en page compare ce bloc (layout-check.ts, « choix courant invisible »).
  block.dataset.choice = '';
  if (row.action !== undefined) {
    li.classList.add('pick');
    if (row.action === cursor) li.classList.add('selected');
    if (row.action === cursor && moved) li.classList.add('moved');
    actOn(li, { type: 'activate', index: row.action });
  }
  // L'aperçu et le texte côte à côte ; les réactions passent dessous, au début du bloc.
  const main = libEl('div', 'news-main');
  if (n.preview) {
    const img = libEl('img', 'news-thumb');
    img.src = n.preview;
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    main.append(img);
  }
  const text = libEl('div', 'news-text');
  const head = libEl('div', 'news-head');
  head.append(libEl('span', 'news-title', row.text));
  for (const b of n.badges) head.append(libEl('span', `news-badge ${b.kind}`, b.text));
  text.append(head);
  if (row.detail) text.append(libEl('div', 'news-detail', row.detail));
  if (row.action === cursor && n.start) text.append(libEl('div', 'news-start', t('Valider : {action}', { action: n.start })));
  main.append(text);
  block.append(main);
  // Les réactions des joueurs en bref, sous la ligne comme sous un message : les trois emojis les plus
  // choisis et le total, toujours à la ligne et au début du bloc, avec ou sans aperçu.
  if (n.reactions) {
    const r = libEl('span', `news-reacts${n.reactions.mine ? ' mine' : ''}`);
    r.title = n.reactions.label;
    r.setAttribute('aria-label', n.reactions.label);
    r.append(libEl('span', 'news-reacts-faces', n.reactions.emojis.join('')), libEl('b', 'news-reacts-total', String(n.reactions.total)));
    block.append(r);
  }
  li.append(date, rail, block);
  return li;
}

/** Une nouveauté agrandie : le grand aperçu, le texte entier, où la trouver. */
function renderNewsPage(p, v) {
  const card = libEl('div', `news-page${p.preview ? '' : ' no-preview'}`);
  if (p.preview) {
    const img = libEl('img', 'news-shot');
    img.src = p.preview;
    img.alt = '';
    img.draggable = false;
    card.append(img);
  }
  const copy = libEl('div', 'news-copy');
  for (const line of p.lines) copy.append(libEl('p', 'news-line', line));
  copy.append(libEl('p', 'news-where', p.where));
  card.append(copy);
  // « Réagir » (Section.kind « news-reactions ») : les sept réactions en tuiles, sur toute la
  // largeur de la carte, sous l'aperçu et le texte (au bureau, la colonne du texte n'a pas la place).
  const tiles = v.sections.find((s) => s.kind === 'news-reactions');
  if (tiles) card.append(newsReactions(tiles, p.note, v.cursor));
  return card;
}

/**
 * Les réactions d'une nouveauté : une tuile par réaction, l'emoji et le nombre de joueurs dessous ;
 * la mienne cerclée de bleu méta (le vert reste au choix du curseur) ; grisées quand réagir est
 * impossible, la raison dans la ligne d'état.
 */
function newsReactions(section, note, cursor) {
  // Une liste d'options (Section.options), pas une liste de contenu : pas de cadre ni de repère
  // (layout-check.ts) ; Exit revient à la liste des nouveautés.
  const box = libEl('section', `lib-section${section.options ? ' options' : ''} news-react`);
  box.append(libEl('h3', 'news-react-title', section.title));
  const list = libEl('ul', 'lib-rows news-react-tiles');
  for (const row of section.rows) {
    const li = libEl('li', `lib-row news-react-tile tone-${row.tone ?? 'none'}${row.current ? ' mine' : ''}`);
    li.title = row.text;
    if (row.action !== undefined) {
      li.classList.add('pick');
      if (row.action === cursor) li.classList.add('selected');
      actOn(li, { type: 'activate', index: row.action });
    }
    li.append(libEl('span', 'news-react-emoji', row.emoji), libEl('span', 'news-react-count', row.badges?.[0] ?? ''));
    list.append(li);
  }
  box.append(list);
  if (note) box.append(libEl('p', 'news-react-note', note));
  return box;
}

function renderPages(p) {
  const stage = libEl('div', 'pages-stage');
  if (p.help) stage.append(...renderHelp(p.help));
  else if (p.page) stage.append(pageMedia(p.page));
  else stage.append(renderInfoSheet(p.card));
  return stage;
}

function pageMedia(page) {
  const node = mediaNode(page.kind, page.url);
  if (page.kind === 'video') {
    node.loop = true;
    node.autoplay = true;
    if (node.paused) node.play().catch(() => {});
  }
  return node;
}

/** Une page des règles (table-rules.ts) : carte, texte, vidéo, ou les commandes en dernier. */
function renderHelp(h) {
  if (h.kind === 'media') return [pageMedia(h.page), libEl('p', 'help-caption', h.source)];
  if (h.kind === 'guide') return [renderGuidePage(h)];
  if (h.kind === 'request') return [renderRuleRequest(h)];
  if (h.kind === 'text') return [renderRuleText(h)];
  if (h.kind === 'video') return [renderRuleVideo(h)];
  return [renderGameKeys(h.keys ?? [], h.sources ?? [])];
}

/** Vidéo d'explication : sa vignette, son titre, et le QR code pour la regarder sur le téléphone. */
function renderRuleVideo(h) {
  const box = libEl('div', 'rule-video');
  const shot = libEl('div', 'rule-video-shot');
  if (h.thumb) {
    const img = libEl('img', '');
    img.src = h.thumb;
    img.alt = '';
    shot.append(img);
  }
  shot.append(cyberIcon('play', 'rule-video-play'));
  const side = libEl('div', 'rule-video-side');
  side.append(libEl('h2', '', t('Vidéo d’explication')));
  if (h.title) side.append(libEl('p', 'rule-video-title', h.title));
  if (h.authors) side.append(libEl('p', 'rule-video-by', t('par {authors}', { authors: h.authors })));
  const qr = remoteQr(h.qr);
  qr.className = 'rule-video-qr';
  qr.setAttribute('aria-label', t('QR code de la vidéo'));
  side.append(qr, libEl('p', 'rule-video-hint', t('Vise ce code avec ton téléphone pour regarder la vidéo.')));
  box.append(shot, side, helpSource(h));
  return box;
}

// Carte de fronton du prospectus généré (fallback.js), gardée d'un affichage à l'autre.
let infoCard;

function forgetInfoCard() {
  infoCard?.handle?.destroy();
  infoCard = undefined;
}

/** Prospectus généré depuis le .info : carte de fronton, fabricant, année, auteurs, description. */
function renderInfoSheet(card) {
  const sheet = libEl('div', 'info-sheet');
  const key = JSON.stringify([card.title, card.manufacturer, card.year]);
  if (infoCard?.key !== key) {
    forgetInfoCard();
    const box = libEl('div', 'info-card');
    infoCard = { key, box, handle: window.CyberFallback?.backglass(box, card, { animate: true }) };
  }
  sheet.append(infoCard.box);
  const facts = libEl('dl', 'info-facts');
  for (const [label, value] of [[t('Fabricant'), card.manufacturer], [t('Année'), card.year], [t('Auteurs'), card.authors], [t('Version'), card.version]]) {
    if (value === undefined || value === '') continue;
    facts.append(libEl('dt', '', label), libEl('dd', '', String(value)));
  }
  if (facts.childElementCount) sheet.append(facts);
  if (card.description) sheet.append(libEl('p', 'info-desc', card.description));
  sheet.append(libEl('p', 'pages-note', t('Pas de prospectus pour ce jeu : « Gérer la table… » puis « Médias du jeu », sur la fiche, permet d’en ajouter.')));
  return sheet;
}

/** Dernière page des règles : les commandes de la partie, puis ce que chaque source de règles a donné. */
function renderGameKeys(rows, sources) {
  const box = libEl('div', 'game-keys pages-keys');
  box.append(libEl('h2', '', t('Commandes de la partie')));
  const list = libEl('div', 'game-keys-list');
  for (const [label, key] of rows) {
    const row = libEl('div', 'game-key');
    row.append(libEl('span', '', label), libEl('span', 'game-key-name', key));
    list.append(row);
  }
  box.append(list);
  if (sources.length) {
    const found = libEl('div', 'rule-sources');
    found.append(libEl('h3', '', t('Règles de ce jeu')));
    for (const src of sources) {
      const row = libEl('div', `rule-source state-${src.state}`);
      row.append(libEl('span', 'rule-source-label', src.label), libEl('span', 'rule-source-detail', src.detail));
      found.append(row);
    }
    box.append(found);
  }
  if (!sources.some((src) => src.state === 'found' || src.state === 'searching')) {
    box.append(libEl('p', 'pages-note', t('Pas de carte de règles pour ce jeu : « Gérer la table… » puis « Médias du jeu », sur la fiche, permet d’en ajouter.')));
  }
  return box;
}

// ---------- Médias d'un jeu ----------

// Images et vidéos des aperçus, gardées d'un affichage à l'autre : l'écran est redessiné
// à chaque bouton, et recharger une vidéo la ferait clignoter.
const mediaNodes = new Map();
let mediaUsed = new Set();

/*
 * Aperçu vidéo du Catalogue (t.whenVisible) : muet, en boucle, sans contrôles, et lu seulement tant qu'il est visible ;
 * l'affiche (une image fixe) reste à sa place jusqu'à la première image. Hors de l'écran des tables, plus rien ne joue.
 */
let visibleObserver;
let mediaSilenced = false;
function playWhenVisible(node) {
  visibleObserver ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting && !mediaSilenced) e.target.play().catch(() => undefined);
        else e.target.pause();
      }
    },
    { threshold: 0.25 },
  );
  // Une nouvelle observation rend un premier état : un aperçu remis à l'écran repart de lui-même.
  visibleObserver.unobserve(node);
  visibleObserver.observe(node);
}

function mediaNode(kind, url, thumb) {
  // Le même fichier peut apparaître sur deux cartes (afficheur large servant de repli à l'afficheur).
  let n = 1;
  while (mediaUsed.has(`${kind} ${url} ${n}`)) n++;
  const key = `${kind} ${url} ${n}`;
  mediaUsed.add(key);
  let node = mediaNodes.get(key);
  if (!node) {
    node = libEl(kind === 'video' ? 'video' : kind === 'audio' ? 'audio' : 'img', 'media-file');
    if (kind === 'video') {
      // Une vidéo déjà sur la borne s'anime d'elle-même, muette et en boucle, comme un GIF.
      node.muted = true;
      node.loop = true;
      node.autoplay = !thumb?.whenVisible;
      node.preload = 'auto';
      if (thumb?.whenVisible) {
        node.dataset.whenVisible = '1';
        node.playsInline = true;
        node.controls = false;
        if (thumb.poster) node.poster = thumb.poster;
      }
    } else if (kind === 'audio') {
      node.preload = 'none';
      node.loop = true;
      node.volume = 0.6;
    } else node.alt = '';
    node.src = url;
    // Sur la sortie de la borne, comme la musique du menu, pas sur celle de Windows.
    if (kind !== 'image') window.CyberMenuAudio?.route?.(node);
    mediaNodes.set(key, node);
  }
  if (kind === 'video' && thumb?.whenVisible) playWhenVisible(node);
  return node;
}

/**
 * Habillage que Cyber Pinball dessine à la place d'un média absent (fallback.js), figé : gardé
 * d'un affichage à l'autre comme les fichiers, il n'est pas redessiné à chaque bouton.
 */
function drawnNode(d) {
  const key = `drawn ${d.part} ${d.game.title}|${d.game.manufacturer ?? ''}|${d.game.year ?? ''}`;
  mediaUsed.add(key);
  let node = mediaNodes.get(key);
  if (!node) {
    node = libEl('div', 'media-drawn');
    mediaNodes.set(key, node);
    // Le composant mesure son conteneur : dessiné une fois la vignette dans le document.
    requestAnimationFrame(() => window.CyberFallback?.[d.part]?.(node, d.game, { animate: false }));
  }
  return node;
}

function forgetMediaNodes() {
  for (const [key, node] of mediaNodes) {
    if (mediaUsed.has(key)) continue;
    // Un son ou une vidéo retirés de l'écran continueraient de jouer, détachés.
    if (node.tagName === 'AUDIO' || node.tagName === 'VIDEO') node.pause();
    visibleObserver?.unobserve(node);
    mediaNodes.delete(key);
  }
  mediaSilenced = false;
  mediaUsed = new Set();
  syncAudio();
  playingAudio = null;
}

function renderThumb(t, selected = false) {
  const box = libEl('div', `media-thumb kind-${t.kind} rot-${t.rotation}${t.outlined ? ' outlined' : ''}`);
  const file = (t.kind === 'image' || t.kind === 'video') && t.url ? mediaNode(t.kind, t.url, t) : undefined;
  if (file) box.append(file);
  // Un son peut montrer une image pendant qu'il s'écoute : sa forme d'onde (recherche libre, découpe).
  else if (t.kind === 'audio' && t.poster) box.append(mediaNode('image', t.poster));
  else if (t.kind === 'drawn' && t.drawn) box.append(drawnNode(t.drawn));
  // Une tuile qui n'est pas un fichier (« Chercher plus », la dernière des propositions) : son icône.
  else if (t.icon) box.append(cyberIcon(t.icon, 'media-thumb-icon'));
  else if (t.pending) {
    // Un travail est en cours (rendu par VPX) : le texte dit lequel, le loader montre qu'il avance.
    const wait = libEl('span', 'media-placeholder media-waiting');
    wait.append(libEl('span', 'media-loader'), libEl('span', 'media-waiting-text', t.text ?? ''));
    box.append(wait);
  } else box.append(libEl('span', 'media-placeholder', t.text ?? ''));
  /*
   * Contenu animé (vidéo, GIF, APNG, son) : l'icône de lecture au coin. Déjà là et léger, il
   * s'anime de lui-même ; lourd ou pas encore récupéré (onDemand), l'aperçu reste une image fixe
   * et Start le récupère et le lit en grand. Le son porte une note.
   */
  const motion = t.onDemand ?? (t.kind === 'video' && file ? 'video' : t.animated ? 'image' : t.kind === 'audio' ? 'audio' : undefined);
  if (motion) {
    box.classList.add('animated');
    if (t.onDemand) box.classList.add('on-demand');
    box.append(libEl('span', `media-play${motion === 'audio' ? ' note' : ''}`));
  }
  // Un son proposé s'écoute quand sa carte est choisie : on ne choisit pas une musique sans l'entendre.
  if (t.kind === 'audio' && t.url) {
    const audio = mediaNode('audio', t.url);
    box.append(audio);
    if (selected) {
      box.classList.add('playing');
      playingAudio = audio;
    }
  }
  return box;
}

// Son de la carte choisie : un seul à la fois, arrêté dès qu'on change de carte ou d'écran.
let playingAudio = null;

/** Hors de l'écran des tables (partie lancée, autre écran) : plus un son de ses aperçus ne joue. */
function silenceLibraryMedia() {
  playingAudio = null;
  mediaSilenced = true;
  for (const node of mediaNodes.values()) if (!node.paused && (node.tagName === 'AUDIO' || node.dataset.whenVisible)) node.pause();
}

function syncAudio() {
  for (const [key, node] of mediaNodes) {
    if (!key.startsWith('audio ')) continue;
    if (node === playingAudio) {
      // Joué avant d'entrer dans le document : le filet de menu-audio.js ne le verrait pas.
      window.CyberMenuAudio?.route?.(node);
      if (node.paused) node.play().catch(() => undefined);
    } else if (!node.paused) node.pause();
  }
}

// Une carte par média (ou par page, ou par fichier à prendre) : aperçu, nom, où il s'affiche,
// à quoi il sert, ce qui est montré aujourd'hui.
function renderMediaCards(m, cursor) {
  if (m.gallery) return renderGallery(m, cursor);
  const list = libEl('ol', `media-cards${m.large ? ' large' : ''}`);
  if (m.summary) {
    const sum = libEl('li', 'media-summary');
    sum.append(libEl('strong', '', m.summary.strong), ` ${m.summary.text}`);
    list.append(sum);
  }
  let group;
  for (const c of m.cards) {
    if (c.group && c.group !== group) list.append(libEl('li', 'media-group', c.group));
    group = c.group;
    const li = libEl('li', `media-card${c.action === cursor ? ' selected' : ''}${c.note ? ' unused' : ''}${c.more ? ' media-more' : ''}${c.off ? ' media-off' : ''}`);
    if (c.action !== undefined) actOn(li, { type: 'activate', index: c.action });
    li.append(c.more ? renderMore(c.more) : renderThumb(c.thumb, c.action === cursor));
    const text = libEl('div', 'media-text');
    const top = libEl('div', 'media-top');
    top.append(libEl('span', 'media-title', c.title));
    if (c.code) top.append(libEl('span', 'badge', c.code));
    if (c.source) top.append(libEl('span', `badge media-source-badge${c.source.base ? ' base' : ''}`, c.source.label));
    if (c.state) top.append(libEl('span', `badge media-state tone-${c.state.tone}`, c.state.label));
    // Étiquettes neutres (logiciels d'un jeu du catalogue : VPX, FP, FX, FX3…).
    for (const tag of c.tags ?? []) top.append(libEl('span', 'badge media-tag', tag));
    text.append(top);
    const line = (className, label, value) => {
      const div = libEl('div', className);
      if (label) div.append(libEl('span', 'media-label', label));
      div.append(value);
      text.append(div);
    };
    if (c.where) line('media-where', t('Où'), c.where);
    if (c.note) line('media-note', '', c.note);
    if (c.description) line('media-desc', t('Rôle'), c.description);
    if (c.facts) line('media-facts', '', c.facts);
    if (typeof c.progress === 'number') {
      const bar = libEl('div', 'media-progress');
      const fill = libEl('span', '');
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, c.progress)) * 100)}%`;
      bar.append(fill);
      text.append(bar);
    }
    if (c.transfer) {
      text.append(rowProgress(c.transfer));
      if (c.transfer.text) line('media-facts', '', c.transfer.text);
    }
    if (c.pending) line('media-pending', '', c.pending);
    for (const extra of c.extra ?? []) line('media-extra', '', extra);
    li.append(text);
    list.append(li);
  }
  return list;
}

/** Bande d'aperçus du bloc « Autres choix » : quatre au plus, puis « +n » ; sans aperçu, la raison. */
function renderMore(more) {
  if (!more.minis.length) return libEl('div', 'media-strip none', more.none ?? '—');
  const strip = libEl('div', 'media-strip');
  for (const t of more.minis.slice(0, 4)) {
    const mini = libEl('span', 'media-mini');
    if (t.kind === 'image' && t.url) mini.append(mediaNode('image', t.url));
    strip.append(mini);
  }
  const rest = more.count - Math.min(4, more.minis.length);
  if (rest > 0) strip.append(libEl('span', 'media-mini rest', `+${rest}`));
  return strip;
}

// Propositions d'un média en galerie : chaque aperçu en grand, au format de l'écran qui le
// montrera ; nom, provenance, état et popularité sur la tuile. Le détail de la tuile choisie
// (d'où elle vient, ce qui arrivera au téléchargement) reste sous la galerie, toujours visible.
function renderGallery(m, cursor) {
  const list = libEl('ol', `media-cards gallery${m.files ? ' files' : ''}`);
  if (m.aspect) list.style.setProperty('--thumb-aspect', m.aspect);
  for (const c of m.cards) {
    const selected = c.action === cursor;
    const li = libEl('li', `media-card media-tile${selected ? ' selected' : ''}`);
    if (c.action !== undefined) actOn(li, { type: 'activate', index: c.action });
    li.append(renderThumb(c.thumb, selected));
    const top = libEl('div', 'media-top');
    top.append(libEl('span', 'media-title', c.title));
    li.append(top);
    // Étiquettes courtes seulement (état, autre jeu, ce que le fichier sait faire) ; la provenance ouvre la ligne de faits.
    if (c.state || c.flag || c.tags?.length) {
      const badges = libEl('div', 'media-badges');
      if (c.state) badges.append(libEl('span', `badge media-state tone-${c.state.tone}`, c.state.label));
      if (c.flag) badges.append(libEl('span', `badge media-flag tone-${c.flag.tone}`, c.flag.label));
      for (const tag of c.tags ?? []) badges.append(libEl('span', 'badge media-tag', tag));
      li.append(badges);
    }
    // Une ligne : d'où vient la proposition, puis sa popularité si le site la donne (téléchargements
    // en icône et en chiffre, note), sinon ce qu'est le fichier ; le reste au détail, sous la galerie.
    const line = libEl('div', 'media-facts media-foot');
    if (c.code) line.append(libEl('span', 'media-source', c.code));
    const popular = c.downloads !== undefined || c.popularity;
    const what = popular ? popularityNodes(c) : c.facts ? [c.facts] : [];
    what.forEach((part) => line.append(c.code || line.childNodes.length ? ' · ' : '', part));
    li.append(line);
    // Fichier à choisir : date et site sous la popularité.
    if (c.meta) li.append(libEl('div', 'media-facts media-meta', c.meta));
    if (typeof c.progress === 'number') li.append(progressBar(c.progress));
    list.append(li);
  }
  return list;
}

/**
 * Popularité d'une proposition : ses téléchargements en icône (flèche vers le bas) et en chiffre,
 * jamais le mot (« 412 télé… » coupé sur la tuile, 17/11/2026) ; le mot reste pour le lecteur
 * d'écran et l'infobulle. Puis la note du site, s'il y en a une.
 */
function popularityNodes(c) {
  const nodes = [];
  if (c.downloads !== undefined) {
    const pop = libEl('span', 'media-pop media-downloads');
    const words = tn(c.downloads, '{n} téléchargement', '{n} téléchargements');
    pop.title = words;
    pop.setAttribute('aria-label', words);
    pop.append(cyberIcon('download', 'media-pop-icon'), libEl('span', '', c.downloads.toLocaleString(I18N.locale)));
    nodes.push(pop);
  }
  if (c.popularity) nodes.push(libEl('span', 'media-pop', c.popularity));
  return nodes;
}

/** Détail de la tuile choisie : d'où elle vient, ce qui arrivera au téléchargement ; rien hors des tuiles. */
function galleryDetail(m, cursor) {
  const chosen = m.cards.find((c) => c.action === cursor);
  if (!chosen) return undefined;
  const detail = libEl('div', 'media-detail');
  const top = libEl('div', 'media-top');
  top.append(libEl('span', 'media-title', chosen.title));
  // Un fichier à choisir a déjà sa popularité et sa date sur la tuile : le détail ne les redit pas.
  if (!m.files) {
    const parts = [chosen.code, ...popularityNodes(chosen), chosen.facts].filter(Boolean);
    if (parts.length) {
      const facts = libEl('span', 'media-facts');
      parts.forEach((part, i) => facts.append(i ? ' · ' : '', part));
      top.append(facts);
    }
  }
  detail.append(top);
  if (chosen.pending) detail.append(libEl('div', 'media-pending', chosen.pending));
  for (const extra of chosen.extra ?? []) detail.append(libEl('div', 'media-extra', extra));
  return detail;
}

/**
 * Commandes d'une interface propre (gestion du Juke-box), comme le bandeau des maquettes : une
 * pastille par bouton ou touche (vert signal), puis ce qu'elle fait ; un clic fait le geste quand il
 * en a un (Exit : retour, MagnaSave : la liste ou les actions).
 */
function appCommands(commands) {
  const bar = libEl('footer', 'lib-hint lib-commands');
  for (const c of commands) {
    const item = c.act ? actOn(libEl('button', 'lib-command'), c.act) : libEl('span', 'lib-command');
    if (c.act) item.type = 'button';
    item.append(libEl('span', 'lib-command-key', c.key), libEl('span', 'lib-command-text', c.text));
    bar.append(item);
  }
  return bar;
}

/**
 * Case d'une ligne (Juke-box) : cochée (coche), vide, ou barrée (croix : sautée, refusée). Avec un
 * numéro (vérification du code) : le numéro à la place de la coche ; vide, celui qu'elle prendrait,
 * montré par le style quand la ligne est sous le curseur.
 */
function rowCheck(state, rank) {
  const box = libEl('span', `lib-check state-${state}`);
  if (rank !== undefined && state !== 'skip') box.append(libEl('span', 'lib-check-rank', String(rank)));
  else if (state === 'on') box.append(cyberIcon('check', 'lib-check-icon'));
  if (state === 'skip') box.append(cyberIcon('close', 'lib-check-icon'));
  return box;
}

/**
 * Les vidéos des vignettes ne se chargent que quand leur ligne devient visible (un dossier de centaines de fichiers ne
 * lance pas des centaines de lectures) ; les images, par leur chargement différé (`loading="lazy"`).
 */
const lazyThumbVideos =
  typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(
        (entries, observer) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            entry.target.src = entry.target.dataset.src;
          }
        },
        { rootMargin: '300px 0px' },
      )
    : null;

/** Vignette carrée d'une ligne : l'image (protocole des médias), sinon l'icône nommée, sur un fond sombre. */
function rowThumb(thumb, icon = 'music') {
  const box = libEl('span', 'lib-thumb');
  // Une vidéo (Contenu de l'archive) : sa première image, muette et immobile.
  if (/^cyber-media:/.test(thumb) && /\.(mp4|m4v|webm|mov|avi|f4v|flv|mkv)$/i.test(decodeURIComponent(thumb.split('?')[0]))) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.disablePictureInPicture = true;
    video.dataset.src = `${thumb}#t=0.1`;
    if (lazyThumbVideos) lazyThumbVideos.observe(video);
    else video.src = video.dataset.src;
    video.addEventListener('error', () => {
      box.classList.add('placeholder');
      video.replaceWith(cyberIcon(icon, 'lib-thumb-icon'));
    });
    box.append(video);
  } else if (/^cyber-media:/.test(thumb)) {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = thumb;
    img.alt = '';
    img.decoding = 'async';
    // Image illisible : l'icône à sa place, jamais un carré blanc ni cassé.
    img.addEventListener('error', () => {
      box.classList.add('placeholder');
      img.replaceWith(cyberIcon(icon, 'lib-thumb-icon'));
    });
    box.append(img);
  } else {
    box.classList.add('placeholder');
    box.append(cyberIcon(thumb, 'lib-thumb-icon'));
  }
  return box;
}

/**
 * Barre d'un téléchargement dans une ligne (Téléchargements) : remplie à `value` (0 à 1), sans
 * valeur une bande qui n'avance pas, hachurée ; `tone` : la couleur de l'état (en cours, en
 * attente, en pause, fini). Le mot de l'état est dans la ligne : la couleur ne le dit jamais seule.
 */
/**
 * Rangée de médailles (Row.medals) : chaque badge dans sa forme et sa rareté, son nom dessous, puis
 * les XP qu'il rapporte (« +150 XP », à la couleur de sa rareté), pour donner envie de l'avoir.
 */
function rowMedals(medals) {
  const strip = libEl('div', 'lib-medals');
  for (const m of medals) {
    const cell = libEl('div', `lib-medal rarity-${m.rarity}`);
    const art = libEl('span', 'lib-medal-art');
    // Le dessin vient du registre des badges (niveau.js) ; sans lui, l'icône seule.
    if (window.CyberLevels) art.innerHTML = CyberLevels.badgeSvg(m.icon, m.rarity);
    else art.append(cyberIcon(m.icon));
    cell.append(art, libEl('span', 'lib-medal-label', m.label));
    if (m.xp) cell.append(libEl('span', 'lib-medal-xp', `+${m.xp.toLocaleString(document.documentElement.lang || undefined)} XP`));
    strip.append(cell);
  }
  return strip;
}

/**
 * Le badge d'une ligne (Row.medal) : dessiné dans sa forme et sa rareté (niveau.js). Reçu, il
 * brille (halo de sa rareté, reflet qui passe) ; pas encore, il est gris, éteint et immobile.
 */
function rowMedal(m) {
  const art = libEl('span', `lib-row-medal rarity-${m.rarity} ${m.earned ? 'medal-earned' : 'medal-locked'}`);
  if (window.CyberLevels) art.innerHTML = CyberLevels.badgeSvg(m.icon, m.rarity, !m.earned);
  else art.append(cyberIcon(m.icon));
  return art;
}

function rowProgress(p) {
  // busy : une recherche en cours (Amis : « Recherche des amis… ») ; une bande qui va et vient.
  const bar = libEl('div', `lib-row-progress tone-${p.tone ?? 'info'}${typeof p.value === 'number' ? '' : p.busy ? ' busy' : ' unknown'}`);
  const fill = libEl('span', '');
  if (typeof p.value === 'number') fill.style.width = `${Math.round(Math.max(0, Math.min(1, p.value)) * 1000) / 10}%`;
  bar.append(fill);
  return bar;
}

function progressBar(value) {
  const bar = libEl('div', 'media-progress');
  const fill = libEl('span', '');
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
  bar.append(fill);
  return bar;
}

// ---------- Télécommande du téléphone (app/src/phone-remote-menu.ts) ----------

/**
 * QR code : modules sombres sur fond clair (les téléphones le lisent le mieux ainsi), marge de
 * quatre modules. Dessiné à 12 px le module puis réduit sans lissage (image-rendering) : net à
 * toute taille, sans attendre la mise en page.
 */
function remoteQr(rows) {
  const n = rows.length;
  const quiet = 4;
  const scale = 12;
  const canvas = document.createElement('canvas');
  canvas.className = 'lib-remote-qr';
  canvas.width = canvas.height = (n + quiet * 2) * scale;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('QR code de la télécommande'));
  const g = canvas.getContext('2d');
  g.fillStyle = '#e6f0ec';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#030807';
  rows.forEach((row, y) => {
    for (let x = 0; x < n; x++) if (row[x] === '1') g.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  });
  return canvas;
}

/** Le bloc : le QR, le code à comparer, ou le téléphone (connecté, ou grisé quand c'est indisponible). `compact` : sous le clavier à l'écran. */
function renderRemote(r, compact) {
  const box = libEl('div', `lib-remote phase-${r.phase}${compact ? ' lib-remote-band' : ''}${r.help ? ' lib-remote-help' : ''}`);
  const left = libEl('div', 'lib-remote-left');
  if (r.phase === 'offer' && r.qr) left.append(remoteQr(r.qr));
  else if (r.phase === 'pending') left.append(libEl('div', 'lib-remote-code', r.code ?? ''));
  else left.append(cyberIcon('phone', 'lib-remote-icon'));
  const text = libEl('div', 'lib-remote-text');
  text.append(libEl('div', 'lib-remote-title', r.title));
  for (const line of r.lines) text.append(libEl('div', 'lib-remote-line', line));
  box.append(left, text);
  return box;
}

function renderEditor(e) {
  const box = libEl('div', `lib-editor editor-${e.kind}`);
  const panel = libEl('div', 'panel');
  panel.append(libEl('h2', '', e.label));
  if (e.value !== undefined) {
    const value = libEl('div', 'value');
    // Champ à préfixe (lien du Juke-box) : le début fixe, en retrait, puis ce qui est tapé.
    if (e.prefix) value.append(libEl('span', 'prefix', e.prefix));
    // Le point d'insertion entre le texte avant lui et celui après (flèches, touches ◀ ▶).
    value.append(document.createTextNode(e.value));
    value.append(libEl('span', 'caret'));
    if (e.after) value.append(document.createTextNode(e.after));
    panel.append(value);
    if (e.warning !== undefined) panel.append(libEl('div', `editor-warning${e.hint ? ' editor-hint' : ''}`, e.warning));
  }
  // Résultats à chaque lettre (recherche du Menu système) : entre le texte et les touches, jamais dessus.
  if (e.live) panel.append(renderLiveResults(e.live));
  const keys = libEl('div', 'keys-grid');
  e.keys.forEach((k, i) => {
    const wide = k.length > 1 ? ' wide' : '';
    // Touches de préfixe, après le clavier (« Playlist », « Vidéo ») : celle du préfixe affiché est allumée.
    const mode = e.firstExtra !== undefined && i >= e.firstExtra ? ' mode' : '';
    const on = (i === e.shiftKey && e.shift) || (e.on ?? []).includes(i) ? ' on' : '';
    // Touche indisponible ici (emojis dans un lien) : grisée, sa raison au survol.
    const off = (e.off ?? []).find((o) => o.index === i);
    const button = actOn(libEl('button', `key${wide}${mode}${i === e.cursor ? ' current' : ''}${on}${off ? ' key-off' : ''}`, k), { type: 'editor', index: i });
    if (off) button.title = off.why;
    keys.append(button);
  });
  // Panneau des emojis : à côté des touches (en dessous sur un écran en hauteur), jamais sur le texte.
  if (e.emoji) {
    const area = libEl('div', 'editor-keys with-emoji');
    const emojis = libEl('div', 'emoji-grid');
    e.emoji.keys.forEach((k, n) => {
      const i = e.emoji.base + n;
      const close = n === e.emoji.keys.length - 1;
      emojis.append(actOn(libEl('button', `key ${close ? 'emoji-close' : 'emoji'}${i === e.cursor ? ' current' : ''}`, k), { type: 'editor', index: i }));
    });
    area.append(keys, emojis);
    panel.append(area);
  } else panel.append(keys);
  // Taper au téléphone : une vraie rangée sous les touches, jamais par-dessus.
  if (e.remote) panel.append(renderRemote(e.remote, true));
  box.append(panel);
  return box;
}

/**
 * Résultats d'une saisie, à chaque lettre : leur zone garde sa hauteur (le clavier ne bouge pas quand
 * leur nombre change). Chaque ligne : le nom à gauche, où il se trouve à droite ; un clic l'ouvre.
 */
function renderLiveResults(live) {
  const box = libEl('div', 'editor-live');
  if (!live.rows.length) {
    box.append(libEl('p', 'editor-live-empty', live.empty ?? ''));
    return box;
  }
  const list = libEl('ol', 'editor-live-rows');
  live.rows.forEach((row, i) => {
    const li = actOn(libEl('li', 'editor-live-row'), { type: 'editor-result', index: i });
    li.dataset.label = row.label;
    li.append(libEl('span', 'editor-live-label', row.label));
    if (row.detail) li.append(libEl('span', 'editor-live-path', row.detail));
    list.append(li);
  });
  box.append(list);
  if (live.footer) box.append(libEl('p', 'editor-live-footer', live.footer));
  return box;
}

/**
 * Zone de saisie invisible, tenue au focus tant que le clavier à l'écran est ouvert : elle reçoit
 * le texte qui n'arrive par aucune touche. Novembre 2026 : le panneau des emojis de Windows
 * (Win + point) s'ouvrait, mais un emoji cliqué n'allait nulle part, la page n'ayant aucun champ
 * au focus ; de même pour une méthode de saisie d'une autre langue. Les touches, elles, restent
 * traitées par le processus principal : celles qu'il traite sont annulées avant d'y écrire
 * (preload.ts), seul le texte inséré sans touche y arrive, et il lui est remis aussitôt.
 */
let textCatcher;
// Voulue après ce rendu : le focus n'est rendu qu'une fois le rendu fini (frontend.js la retire
// avant chaque rendu, renderLibrary la reprend), sans quoi chaque emoji inséré ferait perdre
// sa cible au panneau de Windows resté ouvert.
let catcherWanted = false;
function keepTextCatcher(open) {
  catcherWanted = open;
  if (!open) {
    if (textCatcher) (window.requestAnimationFrame ?? setTimeout)(placeTextCatcher);
    return;
  }
  if (!textCatcher) {
    textCatcher = document.createElement('textarea');
    textCatcher.className = 'text-catcher';
    textCatcher.setAttribute('aria-hidden', 'true');
    textCatcher.tabIndex = -1;
    const flush = () => {
      const text = textCatcher.value;
      textCatcher.value = '';
      if (text) window.cyber.act({ type: 'editor-text', text });
    };
    // Une composition en cours (méthode de saisie) n'est remise qu'une fois validée.
    textCatcher.addEventListener('input', (event) => {
      if (!event.isComposing) flush();
    });
    textCatcher.addEventListener('compositionend', flush);
    document.body.append(textCatcher);
  }
  // Une fois le clavier à l'écran en place (le rendu le pose après renderLibrary).
  (window.requestAnimationFrame ?? setTimeout)(placeTextCatcher);
}
function placeTextCatcher() {
  if (!textCatcher) return;
  const caret = document.querySelector('.lib-editor .caret');
  if (!catcherWanted || !caret) {
    if (document.activeElement === textCatcher) textCatcher.blur();
    return;
  }
  // Posée sur le point d'insertion affiché : le panneau de Windows s'ouvre là, sous le texte.
  const r = caret.getBoundingClientRect();
  textCatcher.style.left = `${Math.round(r.left)}px`;
  textCatcher.style.top = `${Math.round(r.bottom)}px`;
  // Un clic sur une touche à l'écran prend le focus : il revient à la zone, sans faire défiler.
  if (document.activeElement !== textCatcher) textCatcher.focus({ preventScroll: true });
}
document.addEventListener('mouseup', () => {
  if (textCatcher && document.querySelector('.lib-editor')) textCatcher.focus({ preventScroll: true });
});

// Souris : le pointeur n'apparaît que lorsqu'on s'en sert (une borne n'en a pas).
let mouseTimer;
document.addEventListener('mousemove', () => {
  document.body.classList.add('mouse');
  clearTimeout(mouseTimer);
  mouseTimer = setTimeout(() => document.body.classList.remove('mouse'), 4000);
});

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-act]');
  if (target) window.cyber.act(JSON.parse(target.dataset.act));
});

// Glisser-déposer de fichiers : c'est un ajout de table (ou d'un média, sur l'écran des médias).
// L'invite est un élément de la racine, pour pivoter avec elle : traduite, et vue du garde-fou.
// Un rendu remplace le contenu de la racine : l'invite y revient tant que le geste dure.
function placeDropHint() {
  const root = document.getElementById('root');
  if (!root || !document.body.classList.contains('dragging')) return;
  let hint = root.querySelector(':scope > .drop-hint');
  if (!hint) {
    hint = document.createElement('div');
    hint.className = 'drop-hint';
    root.append(hint);
  }
  const text = root.querySelector('.lib-media') ? t('Dépose le fichier du média ici') : t('Dépose les fichiers de la table ici');
  if (hint.textContent !== text) hint.textContent = text;
}
// Créé au premier geste seulement : le rendu des tests (linkedom) n'a pas de MutationObserver.
let dropHintKeeper;
function showDropHint() {
  document.body.classList.add('dragging');
  placeDropHint();
  const root = document.getElementById('root');
  dropHintKeeper ??= new MutationObserver(placeDropHint);
  if (root) dropHintKeeper.observe(root, { childList: true });
}
function hideDropHint() {
  document.body.classList.remove('dragging');
  dropHintKeeper?.disconnect();
  document.getElementById('root')?.querySelector(':scope > .drop-hint')?.remove();
}
document.addEventListener('dragover', (event) => {
  event.preventDefault();
  if (!document.body.classList.contains('dragging')) showDropHint();
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) hideDropHint();
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  hideDropHint();
  const paths = [...event.dataTransfer.files].map((f) => window.cyber.pathOf(f)).filter(Boolean);
  if (paths.length) window.cyber.act({ type: 'drop', paths });
});

/**
 * Défilement du menu (scroll-keeper.js) : capture avant chaque rendu, revealSelection après. Tout
 * élément que le curseur choisit y figure : un onglet oublié ici (Santé, 02/12/2026) restait hors de
 * vue en haut du bilan, choisi sans qu'on le voie (garde : parcours-ordre-visuel.test.ts).
 */
const menuScroll = CyberScroll.keeper([
  // Onglets et touches du clavier : ils tiennent en place, montrés seulement s'ils débordent. En premier :
  // quand une ligne est choisie aussi, c'est elle qui place la liste.
  ['.lib-tab.selected, .hub-tab.selected, .key.current', 'nearest'],
  ['.lib-row.selected, .chat-line.selected, .health-line.selected, .lib-action.current, .media-card.selected, .hub-card.selected, .hub-button.selected, .hub-block-focus', 'middle'],
]);

/**
 * Remet chaque liste où elle était, et garde visible l'élément choisi quand la liste dépasse
 * de l'écran : seulement quand le choix change (geste) ou qu'un autre écran s'ouvre, jamais
 * à un tic de progression. `screen` nomme l'écran affiché.
 */
function revealSelection(root, screen) {
  measureReading();
  clearStickyHeads();
  menuScroll.settle(root, screen);
  settleReading(drawn);
  settleListPage(root, drawn);
  // Une liste qui défile seule dans son écran (morceaux d'un import en borne) a aussi ses filets.
  for (const list of document.querySelectorAll('.lib-actions, .lib-content, .kind-jb-entries > .lib-rows, .hub-body')) {
    markOverflow(list);
    if (list.dataset.overflowWatch) continue;
    list.dataset.overflowWatch = '';
    list.addEventListener('scroll', () => markOverflow(list), { passive: true });
  }
}

/**
 * En-têtes accrochés en haut d'une liste qui défile (onglets d'une liste, onglets et bilan de la Santé) :
 * la ligne choisie s'arrête sous eux, jamais dessous. La réserve suit leur vraie hauteur (une langue plus
 * longue, un bilan sur trois rangées), avec la même marge qu'au bas de la liste.
 */
function clearStickyHeads() {
  for (const head of document.querySelectorAll('.lib-content > .lib-tabs, .lib-content > .health-head')) {
    // Hauteur de mise en page : plateau tourné, la boîte à l'écran donne la largeur à la place.
    const height = head.offsetHeight || 0;
    // Pas encore mis en page (ou caché) : la réserve de library.css tient en attendant.
    if (!height) continue;
    const list = head.parentElement;
    const below = parseFloat(getComputedStyle(list).scrollPaddingBlockEnd) || 0;
    list.style.scrollPaddingBlockStart = `${Math.ceil(height + below)}px`;
  }
}

/**
 * Liste qui défile : un filet sur le bord derrière lequel il reste des entrées (library.css,
 * .more-above / .more-below). Sans indication, la dernière entrée visible était coupée net
 * au milieu d'une ligne (écran PuP-Pack de GOTG, 26 octobre 2026). Seule une liste qui défile
 * vraiment est marquée : une liste qui déborde sans défiler (boutons des pages) n'a rien à cacher.
 */
function markOverflow(list) {
  const slack = 2;
  const scrolls = /^(auto|scroll)$/.test(getComputedStyle(list).overflowY);
  list.classList.toggle('more-above', scrolls && list.scrollTop > slack);
  list.classList.toggle('more-below', scrolls && list.scrollTop + list.clientHeight < list.scrollHeight - slack);
}
