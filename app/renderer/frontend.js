// Affiche l'état envoyé par le processus principal (frontend.ts). Chaque
// fenêtre connaît son rôle par l'URL ; toute la logique reste côté principal.

const params = new URLSearchParams(location.search);
const role = params.get('role') ?? 'playfield';
const root = document.getElementById('root');
// Rôles annexes de cet écran, chacun dans sa zone (fractions de l'écran) : backglass et
// DMD sur le même fronton, ou DMD incrusté dans le playfield (sans pivoter, comme dans VPX).
const parts = JSON.parse(params.get('zones') ?? '[]');
const zoneLayer = document.getElementById('zones');
// Zone du playfield sur son écran (poste de bureau : la table d'un côté) : la page s'y tient.
const playfieldZone = JSON.parse(params.get('playfield') ?? 'null');
if (playfieldZone) {
  for (const [key, value] of Object.entries({ x: playfieldZone.x, y: playfieldZone.y, w: playfieldZone.width, h: playfieldZone.height })) {
    document.documentElement.style.setProperty(`--pf-${key}`, String(value));
  }
}
// Rotation de la mise en page pour un joueur au bord des flippers (frontend.css).
document.documentElement.dataset.rotation = params.get('rotation') ?? '0';
// Écran sans playfield (fronton, DMD, topper) : du noir hors des zones, comme le panneau d'une
// borne autour de la découpe du DMD, jamais le fond d'ambiance du menu (frontend.css).
document.documentElement.classList.toggle('annex', role !== 'playfield');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = typo(text);
  return node;
}

/**
 * Typographie française à l'écran : l'espace avant « : ; ! ? » et dans les guillemets devient insécable, pour
 * qu'une ligne ne se coupe jamais juste avant « : » (essai.30 : « …les écrans / : Menu système »).
 */
function typo(text) {
  return typeof text === 'string' ? text.replace(/ ([:;!?»])/g, ' $1').replace(/« /g, '« ') : text;
}

/** Marque « CYBER PINBALL », PINBALL en vert signal (theme.css, .brand .pin). */
function brand(className = 'brand') {
  const node = el('div', className, 'CYBER ');
  node.append(el('span', 'pin', 'PINBALL'));
  return node;
}

function keysTable(title, rows) {
  const box = el('div');
  box.append(el('h2', '', title));
  const table = el('table');
  for (const [label, key] of rows) {
    const tr = el('tr');
    tr.append(el('td', '', label), el('td', '', key));
    table.append(tr);
  }
  box.append(table);
  return box;
}

/**
 * Commandes en grille compacte, sur plusieurs colonnes quand la place le permet : au
 * chargement, elles laissent voir la vidéo du jeu ou le titre, même long.
 */
function keysGrid(title, rows) {
  const box = el('div', 'game-keys');
  box.append(el('h2', '', title));
  const list = el('div', 'game-keys-list');
  for (const [label, key] of rows) {
    const row = el('div', 'game-key');
    row.append(el('span', '', label), el('span', 'game-key-name', key));
    list.append(row);
  }
  box.append(list);
  return box;
}

/** Encart d'un plantage dont le rapport automatique est parti : l'équipe est prévenue, rien à faire. */
function teamNotified() {
  const card = el('div', 'team-notified');
  card.setAttribute('role', 'status');
  card.append(el('span', 'team-notified-mark', '👌'));
  const text = el('div', 'team-notified-text');
  text.append(el('strong', '', t('L’équipe a été prévenue')), el('span', '', t('Le rapport de ce plantage est parti automatiquement aux développeurs : ils vont l’examiner.')));
  card.append(text);
  return card;
}

/** Pied de page : chaque commande est aussi cliquable (code de la touche équivalente). */
/**
 * Bandeau d'aide : « Start : fiche » (« Start: game page » en anglais, sans espace avant
 * les deux-points) devient une touche cerclée « START » suivie de « fiche ».
 * Un libellé sans « : » reste du texte.
 */
function footer(parts) {
  const box = el('div', 'footer');
  for (const [label, code, only] of parts) {
    const hint = el('span', 'hint');
    // Repère du bureau seulement (« desk ») : la barre d'une borne n'a pas sa place (wheel-quick.css).
    if (only === 'desk') hint.classList.add('desk-only');
    const m = /^(.+?) ?: (.+)$/.exec(label);
    // La pastille de Valider se détache en vert (.cap.confirm), dans la langue affichée.
    if (m) hint.append(el('span', `cap${m[1].toLowerCase().startsWith(t('Valider').toLowerCase()) ? ' confirm' : ''}`, m[1]), el('span', 'what', m[2]));
    else hint.append(el('span', 'what', label));
    if (code) hint.dataset.act = JSON.stringify({ type: 'key', code });
    box.append(hint);
  }
  return box;
}

/** Corps du titre de la table choisie : la zone du titre a une hauteur fixe, un titre long y prend un corps plus petit. */
function titleSize(title) {
  return title.length <= 22 ? 'l' : title.length <= 44 ? 'm' : 's';
}

// ---------- Roue des tables : les logos glissent d'une place à l'autre ----------

/**
 * Roues dessinées (réglage « Présentation du menu »), toutes posées sur un bandeau de
 * 1080 × 540 qui porte aussi le titre et la barre d'aide (frontend.css) ; toute autre
 * valeur donne la liste des titres.
 */
const WHEEL_STYLES = ['medaillons', 'bandeau', 'minimal', 'arche'];

/*
 * Médaillons (bandeau de 1080 × 540) : les logos de la communauté VPin sont des médaillons
 * carrés (image ronde cerclée de chrome, nom du jeu en bas). Sept visibles, de −3 à +3, qui
 * se chevauchent ; ±4 hors du bandeau, d'où ils entrent. Le centre est plus haut, son halo
 * vert derrière lui (frontend.css, .center), les voisins descendent le long de l'arc.
 */
const WHEELS = {
  medaillons: {
    face: [275, 275],
    x: [-90, 112, 222, 352, 540, 728, 858, 968, 1170],
    y: [222, 214, 188, 170, 150, 170, 188, 214, 222],
    box: [[120, 120], [134, 134], [152, 152], [170, 170], [275, 275], [170, 170], [152, 152], [134, 134], [120, 120]],
    opacity: [0, 0.82, 0.94, 1, 1, 1, 0.94, 0.82, 0],
  },
  // Cinq médaillons espacés sur une lame de verre droite ; ±3 attendent hors du bandeau.
  bandeau: {
    face: [275, 275],
    x: [-300, -90, 125, 330, 540, 750, 955, 1170, 1380],
    y: [160, 160, 160, 160, 160, 160, 160, 160, 160],
    box: [[150, 150], [150, 150], [170, 170], [190, 190], [280, 280], [190, 190], [170, 170], [150, 150], [150, 150]],
    opacity: [0, 0, 1, 1, 1, 1, 1, 0, 0],
  },
  // Cinq médaillons sur un simple filet lumineux : la table reste dégagée.
  minimal: {
    face: [275, 275],
    x: [-300, -90, 135, 330, 540, 750, 945, 1170, 1380],
    y: [170, 170, 170, 170, 170, 170, 170, 170, 170],
    box: [[140, 140], [140, 140], [160, 160], [170, 170], [250, 250], [170, 170], [160, 160], [140, 140], [140, 140]],
    opacity: [0, 0, 0.9, 1, 1, 1, 0.9, 0, 0],
  },
  // Cinq médaillons le long d'une arche de métal et de verre, comme un fronton.
  arche: {
    face: [275, 275],
    x: [-300, -60, 140, 330, 540, 750, 940, 1140, 1380],
    y: [420, 360, 277, 214, 190, 214, 277, 360, 420],
    box: [[140, 140], [140, 140], [150, 150], [170, 170], [250, 250], [170, 170], [150, 150], [140, 140], [140, 140]],
    opacity: [0, 0, 1, 1, 1, 1, 1, 0, 0],
  },
};

/**
 * Pose d'un logo à une place : le logo garde la boîte du centre et prend une échelle,
 * d'après son format, pour tenir sans déformation dans la boîte de sa place.
 */
function wheelPose(style, offset, ratio) {
  const g = WHEELS[style];
  const last = (g.x.length - 1) / 2;
  const i = Math.max(-last, Math.min(last, offset)) + last;
  const [w, h] = g.box[i];
  const [fw, fh] = g.face;
  return {
    x: g.x[i],
    y: g.y[i],
    s: Math.min(w, h * ratio) / Math.min(fw, fh * ratio),
    o: g.opacity[i],
  };
}

/**
 * Roue gardée d'un état à l'autre : chaque table garde son logo, qui glisse vers sa nouvelle
 * place (transitions de transform et d'opacité, frontend.css). Un nouvel appui pendant le
 * glissement repart de la pose visible ; une table qui sort s'efface, puis son logo est retiré.
 */
let wheelView;

/**
 * Logo d'une table dans la roue ; sans logo lisible, le titre en texte.
 * La zone cliquable (.wheel-hit) est le cœur du logo : les médaillons voisins se chevauchent,
 * pas leurs zones cliquables.
 */
function wheelItem(n) {
  const node = el('div', 'wheel-item');
  const face = el('div', 'wheel-logo');
  const hit = el('div', 'wheel-hit');
  const tilt = el('div', 'wheel-tilt');
  hit.append(tilt);
  face.append(hit);
  node.append(face);
  const item = { node, face, hit, tilt, ratio: 1, offset: n.offset, halo: wheelHalo() };
  fillWheelItem(item, n);
  return item;
}

/**
 * Jumeau d'un médaillon, qui porte le halo vert quand sa table est au centre (haloSync) : même
 * boîte, posé sous toute la roue (z 1). Il reçoit les mêmes places au même moment que son médaillon
 * (placeWheelItem) : mêmes transitions, partis du même point, ils glissent toujours ensemble.
 * Vide hors du centre : rien n'y est dessiné.
 *
 * Trois calques superposés reçoivent la même copie, chacun à son intensité de lueur (frontend.css) :
 * au repos, pendant le glissement, au sommet du souffle. Le halo passe de l'un à l'autre par
 * l'opacité, sans filtre animé (21/11/2026, fluidité de la roue).
 */
const HALO_LAYERS = ['halo-dos', 'halo-bas', 'halo-souffle'];

function wheelHalo() {
  const node = el('div', 'wheel-halo');
  const face = el('div', 'wheel-logo');
  const hit = el('div', 'wheel-hit');
  const tilts = HALO_LAYERS.map((k) => el('div', `wheel-tilt ${k}`));
  hit.append(...tilts);
  face.append(hit);
  node.append(face);
  node.style.zIndex = '1';
  node.setAttribute('aria-hidden', 'true');
  return { node, tilts, look: '' };
}

/** Médaillon et jumeau entrent dans la roue ensemble ; le jumeau sous l'anneau, comme avant. */
function addWheelItem(v, item) {
  v.layer.append(item.node);
  v.layer.insertBefore(item.halo.node, v.layer.querySelector('.wheel-rim'));
}

/** …et en sortent ensemble. */
function dropWheelItem(item) {
  item.node.remove();
  item.halo.node.remove();
}

/**
 * Place reprise sans glisser (autre collection, passage d'un bord à l'autre) : médaillon et jumeau
 * ensemble, transitions coupées le temps d'un calcul de mise en page.
 */
function jumpWheelItem(item, place) {
  for (const n of [item.node, item.halo.node]) n.classList.add('jump');
  place();
  void item.node.offsetWidth;
  for (const n of [item.node, item.halo.node]) n.classList.remove('jump');
}

/**
 * Contenu d'une place de la roue : le logo de la table, sinon son titre. Rappelé quand le
 * logo ou le titre change pour une table déjà dans la roue (média ajouté, remplacé ou
 * supprimé, table renommée : l'adresse du logo change avec le fichier, mediaUrl) ; la place
 * ne bouge pas, et l'ancien contenu reste jusqu'à ce que le nouveau logo soit prêt.
 */
function fillWheelItem(item, n) {
  item.wheel = n.wheel;
  item.title = n.title;
  const { node, tilt } = item;
  // Rubrique fermée à un profil Enfant (profils, 3c) : grisée, cadenas en coin ; Valider donne la raison.
  node.classList.toggle('wheel-shut', Boolean(n.locked));
  item.hit.querySelector(':scope > .wheel-shut-lock')?.remove();
  if (n.locked) item.hit.append(cyberIcon('lock', 'wheel-shut-lock'));
  // Entrée « Ajouter une table » (borne sans aucune table, empty-wheel.ts) : son médaillon, sur le
  // gabarit commun, à la taille des autres médaillons dessinés.
  if (n.addTable) {
    const img = el('img', 'wheel-img');
    img.src = 'medaillons/ajout-512.webp';
    img.alt = n.title;
    img.draggable = false;
    tilt.replaceChildren(img);
    node.classList.remove('disc', 'jukebox');
    node.classList.add('community');
    item.ratio = 1;
    if (wheelView) {
      placeWheelItem(item, wheelView.style);
      if (item.offset === 0) fitMedallion(wheelView);
    }
    return;
  }
  // Médaillons Communauté et Collections : leur intérieur vivant (« Montée », « Carrousel »,
  // medaillons-vivants.js) sous l'anneau chromé commun ; l'image fixe du générateur (medaillons.cjs)
  // faute de canevas. Les deux ont la classe community (taille et place du médaillon dessiné).
  // L'Arène (21/11/2026) de même : « Coupe », la coupe verte et ses confettis.
  // Les Applications (26/11/2026) : « Zapping », l'écran et ses tuiles ; les Jeux (04/12/2026), la manette.
  if (n.community || n.arena || n.applications || n.games || n.catalogueMedallion || n.collectionsMedallion) {
    const kind = n.community ? 'communaute' : n.arena ? 'arene' : n.applications ? 'applications' : n.games ? 'jeux' : n.catalogueMedallion ? 'catalogue' : 'collections';
    const alt = n.community ? t('Communauté') : n.arena ? t('Arène') : n.applications ? t('Applications') : n.games ? t('Jeux') : n.catalogueMedallion ? t('Catalogue') : t('Collections');
    if (window.CyberMedaillons) tilt.replaceChildren(...CyberMedaillons.wheelNodes(kind, alt));
    else {
      const img = el('img', 'wheel-img');
      img.src = `medaillons/${kind}-512.webp`;
      img.alt = alt;
      img.draggable = false;
      tilt.replaceChildren(img);
    }
    node.classList.remove('disc', 'jukebox');
    node.classList.add('community');
    item.ratio = 1;
    if (wheelView) {
      placeWheelItem(item, wheelView.style);
      if (item.offset === 0) fitMedallion(wheelView);
    }
    return;
  }
  node.classList.remove('community');
  // Médaillon Juke-box : son intérieur vivant (« Onde », medaillons-vivants.js) sous l'anneau chromé
  // commun ; le logo fixe de jukebox.js faute de canevas.
  if (n.jukebox && window.CyberJukebox) {
    if (window.CyberMedaillons) tilt.replaceChildren(...CyberMedaillons.wheelNodes('juke-box', t('Juke-box')));
    else tilt.replaceChildren(CyberJukebox.logo('wheel-img', { wheel: true }));
    node.classList.remove('disc');
    node.classList.add('jukebox');
    item.ratio = 1;
    if (wheelView) {
      placeWheelItem(item, wheelView.style);
      if (item.offset === 0) fitMedallion(wheelView);
    }
    return;
  }
  const current = () => item.wheel === n.wheel && item.title === n.title;
  const place = () => {
    if (!wheelView) return;
    placeWheelItem(item, wheelView.style);
    if (item.offset === 0) fitMedallion(wheelView);
  };
  // Le nom au centre ; les petits médaillons, où il passerait sous 20 px, portent l'initiale (frontend.css).
  const named = () => {
    if (!current()) return;
    tilt.replaceChildren(el('div', 'wheel-name', n.title), el('div', 'wheel-initial', initialOf(n.title)));
    node.classList.add('disc');
    item.ratio = 1;
    place();
  };
  // Logo animé dont la première image réduite existe : c'est elle qui défile. Le logo animé, souvent
  // de plusieurs Mo, n'est lu qu'à l'arrêt de la roue (livenWheel).
  item.still = n.wheelStill && CyberMedia.logo(n.wheelStill) ? n.wheelStill : undefined;
  item.lively = undefined;
  const logo = CyberMedia.logo(item.still ?? n.wheel)?.cloneNode();
  if (!logo) return named();
  logo.className = 'wheel-img';
  const shown = () => {
    if (!current() || !logo.naturalWidth) return;
    if (tilt.firstChild !== logo || tilt.childNodes.length > 1) tilt.replaceChildren(logo);
    item.ratio = logo.naturalWidth / logo.naturalHeight;
    // Logo qui n'est pas un médaillon carré (large, détouré) : posé sur un disque.
    node.classList.toggle('disc', item.ratio > 1.25 || item.ratio < 0.8);
    place();
    attachStill(item);
    // Après le rendu en cours : un appui n'a pas encore dit que la roue bouge (wheelMoved).
    if (item.still) queueMicrotask(() => livenWheel(wheelView));
  };
  // Image fixe illisible : le logo lui-même.
  const failed = () => (item.still && current() ? fillWheelItem(item, { ...n, wheelStill: undefined }) : named());
  // Place neuve : le logo y est posé tout de suite, mesuré une fois chargé.
  if (!tilt.firstChild) tilt.append(logo);
  if (logo.complete && logo.naturalWidth) shown();
  else {
    logo.addEventListener('load', shown, { once: true });
    logo.addEventListener('error', failed, { once: true });
  }
}

/**
 * Logos animés, réglage « Logos animés : seulement la table choisie » (Tables > Roue, 12/11/2026 : les
 * voisins qui s'animent tous ensemble, « c'est très perturbant ») : la première image d'un logo
 * animé (CyberMedia.stillLogo) est posée à côté du logo, en .wheel-still ; hors du centre, la feuille
 * de style montre celle-ci et ne dessine plus le logo animé, qui reprend au centre. Un logo fixe
 * n'en reçoit pas. Rien n'est calculé quand tous les logos s'animent.
 */
function attachStill(item) {
  // Son image fixe est déjà là, faite d'avance (wheel-thumbs.ts).
  if (item.still) return;
  if (!wheelView?.stage.classList.contains('logos-fixes') || typeof CyberMedia.stillLogo !== 'function') return;
  const { tilt } = item;
  const logo = tilt.firstElementChild;
  const url = logo?.classList.contains('wheel-img') && !logo.classList.contains('wheel-still') ? logo.dataset.logo : undefined;
  if (!url || item.stillFor === url || tilt.querySelector(':scope > .wheel-still')?.dataset.of === url) return;
  item.stillFor = url;
  // Posée une fois décodée (stillLogo) : le logo animé ne laisse jamais une place vide. Un logo fixe
  // (null) garde stillFor : il n'est plus redemandé tant que son adresse ne change pas.
  CyberMedia.stillLogo(url, 'wheel-img wheel-still').then((still) => {
    if (item.stillFor !== url || !still) return;
    item.stillFor = undefined;
    if (tilt.firstElementChild !== logo) return;
    still.dataset.of = url;
    tilt.querySelector(':scope > .wheel-still')?.remove();
    tilt.append(still);
  });
}

/**
 * Roue à l'arrêt : le logo animé de la table choisie (de toutes, réglage « all ») prend la place de son
 * image fixe, une fois décodé. Pendant le défilement rien n'est lu : à dix tables par seconde, des logos
 * de plusieurs Mo chacun arrivaient après le passage de leur table, et la roue restait vide (12/12/2026).
 */
function livenWheel(v) {
  if (!v || v.stage.classList.contains('moving')) return;
  const all = !v.stage.classList.contains('logos-fixes');
  for (const item of v.items.values()) {
    if (!item.still || item.lively || item.leaving || (item.offset !== 0 && !all)) continue;
    const fixed = item.tilt.firstElementChild;
    if (!fixed?.naturalWidth || !fixed.classList.contains('wheel-img')) continue;
    const logo = CyberMedia.logo(item.wheel)?.cloneNode();
    if (!logo) continue;
    logo.className = 'wheel-img';
    const asked = (item.lively = item.wheel);
    logo.decode().then(
      () => {
        if (item.lively !== asked || item.tilt.firstElementChild !== fixed) return;
        // Repartie entre-temps : au prochain arrêt.
        if (v.stage.classList.contains('moving')) {
          item.lively = undefined;
          return;
        }
        fixed.classList.add('wheel-still');
        fixed.dataset.of = asked;
        item.tilt.prepend(logo);
        placeWheelItem(item, v.style);
        if (item.offset === 0) fitMedallion(v);
      },
      // Illisible : l'image fixe reste (media.js a signalé le fichier).
      () => {},
    );
  }
}

function placeWheelItem(item, style, hidden = item.leaving) {
  const p = wheelPose(style, item.offset, item.ratio);
  // Médaillon et jumeau du halo reçoivent la même place dans le même appel : leurs transitions
  // partent ensemble du même point, ils ne se séparent jamais (13/11/2026, médaillons dédoublés).
  // Sa place, pour la roue en relief (relief-roue.js : le médaillon choisi devant, ses voisins un peu moins).
  item.node.dataset.place = item.halo.node.dataset.place = String(item.offset);
  for (const st of [item.node.style, item.halo.node.style]) {
    st.setProperty('--x', String(p.x));
    st.setProperty('--y', String(p.y));
    st.setProperty('--s', p.s.toFixed(4));
    st.setProperty('--o', String(hidden ? 0 : p.o));
  }
  const center = item.offset === 0 && !hidden;
  // Place du centre : le nom d'un médaillon sans logo s'y lit, ailleurs son initiale.
  item.node.classList.toggle('center', center);
  // La table choisie passe devant ses voisines ; son halo vert, lui, reste derrière elles (haloSync).
  item.node.style.zIndex = String(20 - 2 * Math.min(4, Math.abs(item.offset)));
  haloSync(item, center);
  if (p.o > 0 && !hidden) item.hit.dataset.act = JSON.stringify({ type: 'wheel', offset: item.offset });
  else delete item.hit.dataset.act;
}

function wheelStage(s, style) {
  if (!wheelView) {
    const stage = el('div', 'wheel-stage');
    const layer = el('div', 'wheel-items');
    // La roue est un arc : ses médaillons voisins sortent de l'écran par construction (contrôles de débordement : data-bleed).
    layer.dataset.bleed = '';
    // Maquette validée (11/11/2026) : une lueur à la teinte de la table derrière le médaillon choisi
    // (.wheel-aura) ; à l'arrêt, un fil vert s'enroule au bord du médaillon, collé à lui, et une
    // étincelle en fait le tour (.wheel-rim) ; la lueur blanche le traverse (.wheel-glint).
    const rim = el('div', 'wheel-rim');
    rim.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="1"/></svg>';
    const orbit = el('div', 'wheel-orbit');
    orbit.append(el('i', 'wheel-spark'));
    layer.append(el('div', 'wheel-aura'), rim, orbit, el('div', 'wheel-glint'));
    stage.append(layer);
    wheelView = { stage, layer, items: new Map(), style };
  }
  const v = wheelView;
  v.style = style;
  // Le style de roue change seul : réécrire toute la classe effaçait .moving et .landed à chaque
  // état reçu, et l'anneau, l'étincelle et l'éclat disparaissaient en cours de route (12/11/2026).
  for (const c of [...v.stage.classList]) if (c.startsWith('roue-') && c !== `roue-${style}`) v.stage.classList.remove(c);
  v.stage.classList.add(`roue-${style}`);
  // Flèches dessinées sur le bandeau : cliquables (souris-roue.js).
  window.CyberSouris?.arrows(v.stage, style);
  // Logos animés : la table choisie seule (par défaut), ou tous (« all »).
  v.stage.classList.toggle('logos-fixes', s.wheelMotion !== 'all');
  // Roue remise à l'écran (retour du Juke-box, d'une partie) : les médaillons vivants reprennent.
  window.CyberMedaillons?.revive(v.stage);
  // Autre collection (MagnaSave, déverrouillage du mode invité) : les tables qu'elles partagent
  // glisseraient de leur ancienne place à la nouvelle en se croisant. La roue se repose d'un coup :
  // celles qui restent sautent à leur place (logo déjà mesuré), celles qui partent s'en vont
  // aussitôt, les nouvelles paraissent à leur place, en fondu, sans glisser.
  const shelf = s.shelf?.id;
  const swap = v.shelf !== undefined && shelf !== v.shelf;
  v.shelf = shelf;
  if (swap) {
    const keep = new Set(s.neighbors.map((n) => n.key));
    for (const [key, item] of v.items) {
      if (keep.has(key)) continue;
      clearTimeout(item.leaving);
      dropWheelItem(item);
      v.items.delete(key);
    }
  }
  // Les logos entrés à l'appui précédent ont pris leur premier style : .entering ne sert plus (il
  // referait un fondu si la roue quittait l'écran puis y revenait).
  for (const item of v.items.values()) {
    if (!item.entering) continue;
    item.entering = false;
    for (const node of [item.node, item.halo.node]) node.classList.remove('entering');
  }
  const live = new Set();
  // Sens du glissement : la nouvelle table du centre venait de la droite (+1) ou de la gauche (-1).
  let moved = 0;
  for (const n of s.neighbors) {
    live.add(n.key);
    let item = v.items.get(n.key);
    if (!swap && n.offset === 0 && item && !item.leaving && item.offset !== 0) moved = Math.sign(item.offset);
    if (item?.leaving) {
      clearTimeout(item.leaving);
      item.leaving = undefined;
    }
    if (item && swap) {
      item.offset = n.offset;
      jumpWheelItem(item, () => placeWheelItem(item, style));
    } else if (item && Math.abs(n.offset - item.offset) > 2) {
      // Moins de neuf tables, en boucle : la table passe d'un bord à l'autre. Elle n'y glisse
      // pas en travers de la roue : elle repart, sans transition, de l'extérieur du bord d'arrivée.
      const last = (WHEELS[style].x.length - 1) / 2;
      item.offset = Math.sign(n.offset) * last;
      jumpWheelItem(item, () => placeWheelItem(item, style, true));
      item.offset = n.offset;
    } else if (item) {
      item.offset = n.offset;
    } else {
      item = wheelItem(n);
      v.items.set(n.key, item);
      addWheelItem(v, item);
      // Logo nouveau (saut de plusieurs tables) : il apparaît à sa place, en fondu, sans glisser.
      // Le fondu part de l'opacité nulle de .entering (@starting-style, frontend.css) : aucun calcul
      // de mise en page forcé au milieu de l'appui (13/11/2026, fluidité de la roue).
      if (v.stage.isConnected) {
        for (const node of [item.node, item.halo.node]) node.classList.add('entering');
        item.entering = true;
      }
    }
    // Table restée dans la roue dont le logo ou le titre a changé : contenu refait sur place.
    if (item.wheel !== n.wheel || item.title !== n.title) fillWheelItem(item, n);
    placeWheelItem(item, style);
    // Réglage passé à « la table choisie » en route : les logos déjà posés reçoivent leur première image.
    attachStill(item);
  }
  for (const [key, item] of v.items) {
    if (live.has(key) || item.leaving) continue;
    item.leaving = setTimeout(() => {
      dropWheelItem(item);
      v.items.delete(key);
    }, 500);
    placeWheelItem(item, style);
  }
  const center = [...v.items.entries()].find(([, i]) => i.offset === 0 && !i.leaving)?.[0];
  if (moved) wheelMoved(v, moved);
  else if (center !== v.center) wheelMoved(v, 0);
  v.center = center;
  fitMedallion(v);
  // Roue déjà posée : la table choisie l'était avant (état renvoyé, réglage changé).
  livenWheel(v);
  return v.stage;
}

/**
 * Taille de l'anneau, de l'étincelle et de la lueur du médaillon choisi (11/11/2026) : les logos
 * n'occupent pas tous leur boîte (marges transparentes, logo posé sur un disque, Juke-box), un
 * cercle de taille fixe tombait dedans ou à côté. Le rayon (--rim-r) vient des pixels opaques du
 * logo (CyberMedia.reach), ou du disque. Le dessin et le mouvement restent ceux de la maquette.
 */
function fitMedallion(v) {
  const item = [...v.items.values()].find((i) => i.offset === 0 && !i.leaving);
  const img = item?.tilt.querySelector('img.wheel-img');
  const key = item ? `${v.style}|${item.wheel ?? item.title}|${img?.currentSrc || img?.src || ''}|${item.ratio}|${item.node.className}` : '';
  if (key === v.fitted) return;
  v.fitted = key;
  if (!item || !WHEELS[v.style]) return;
  const pose = wheelPose(v.style, 0, item.ratio);
  const box = WHEELS[v.style].face[0] * pose.s;
  const done = (r, dx = 0, dy = 0) => {
    if (v.fitted !== key) return;
    const st = v.layer.style;
    st.setProperty('--rim-r', r.toFixed(2));
    st.setProperty('--rim-dx', dx.toFixed(2));
    st.setProperty('--rim-dy', dy.toFixed(2));
  };
  // Disque (logo qui n'est pas un médaillon, ou titre seul) : le cercle de 225 unités.
  if (item.node.classList.contains('disc') || !img) return done(112.5 * pose.s);
  // Mesuré après l'image en cours : lire des tailles au milieu de l'appui forçait la mise en page
  // de toute la page (13/11/2026, fluidité de la roue). L'anneau ne paraît qu'à l'arrêt (.landed).
  afterPaint(() => {
    if (v.fitted !== key) return;
    // Le logo ne remplit pas toujours sa place (Juke-box : 232 unités sur 275).
    const part = img.offsetWidth > 0 && item.tilt.offsetWidth > 0 ? img.offsetWidth / item.tilt.offsetWidth : 1;
    const half = (part * box) / 2;
    // L'image fixe d'un logo animé a la même forme, sans relire plusieurs Mo.
    (CyberMedia.reach?.(item.still || img.currentSrc || img.src) ?? Promise.resolve({ r: 1, dx: 0, dy: 0 })).then((c) => done(c.r * half, c.dx * half, c.dy * half));
  });
}

/**
 * Après la prochaine image : la mise en page est alors à jour, la lire ne coûte rien. Sans
 * requestAnimationFrame (rendu des essais sans navigateur), au tour suivant.
 */
function afterPaint(fn) {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(fn, 0));
  else setTimeout(fn, 0);
}

/**
 * Halo vert de la table choisie, derrière toute la roue (11/11/2026) : porté par le médaillon du
 * centre, il passait sur ses voisins. Il est porté par le jumeau du médaillon (wheelHalo), posé sous
 * les voisins, que le vrai médaillon couvre : au centre, le jumeau reçoit une copie du logo (le
 * drop-shadow en suit la forme) ; hors du centre, il est vidé.
 *
 * 13/11/2026 : la copie était un seul élément, déplacé de table en table. À chaque nouvelle table au
 * centre, elle repartait de la place visée par cette table, pas de celle où on la voyait : en rafale,
 * copie et médaillon glissaient décalés, et on voyait deux médaillons. Le jumeau, lui, a toujours
 * suivi son médaillon : il n'a rien à rattraper (roue-rafale-chromium.test.ts).
 */
function haloSync(item, center) {
  const halo = item.halo;
  if (!center) {
    if (halo.look) {
      for (const t of halo.tilts) t.replaceChildren();
      halo.node.className = 'wheel-halo';
      halo.look = '';
    }
    return;
  }
  const look = `${item.node.className}|${item.tilt.innerHTML}`;
  if (halo.look === look) return;
  halo.look = look;
  // Classes du médaillon (disc, jukebox, community : tailles et disque), sans celles de sa place.
  const jump = halo.node.classList.contains('jump');
  halo.node.className = item.node.className.replace(/\b(wheel-item|center|jump)\b/g, ' ').replace(/\s+/g, ' ').trim();
  halo.node.classList.add('wheel-halo');
  if (jump) halo.node.classList.add('jump');
  for (const t of halo.tilts) {
    const copy = [...item.tilt.childNodes].map((n) => n.cloneNode(true));
    for (const n of copy) for (const a of n.querySelectorAll?.('[data-act]') ?? []) delete a.dataset.act;
    t.replaceChildren(...copy);
  }
}

/** Les mouvements Soie de la roue sont coupés quand le système demande moins d'animations. */
const quietMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Durée du glissement des logos, lue sur la scène (--wheel-time) ; 320 ms faute de feuille de style. */
function wheelTime(stage) {
  const raw = typeof getComputedStyle === 'function' ? getComputedStyle(stage).getPropertyValue?.('--wheel-time') : '';
  const ms = parseFloat(raw);
  return Number.isFinite(ms) && ms > 0 ? ms : 320;
}

/**
 * Un appui a fait glisser la roue : le halo baisse pendant le mouvement, une onde part dans le
 * sens du glissement, et l'arrêt est guetté. Chaque appui repousse l'arrêt : en rafale, ni
 * souffle du halo ni lueur ne se rejouent avant que la roue ne se pose (une seule réponse par arrêt).
 */
function wheelMoved(v, dir) {
  clearTimeout(v.landing);
  // Durée lue une fois par style de roue : relue à chaque appui, elle forçait le calcul des styles
  // de toute la page au milieu de l'appui. Lue avant .wheel-fast, qui la raccourcit.
  if (v.timeOf !== v.style && v.stage.isConnected && !v.fast) {
    v.timeOf = v.style;
    v.time = wheelTime(v.stage);
  }
  // Défilement rapide (bouton tenu, jusqu'à 30 tables par seconde, wheel-repeat.ts) : chaque logo se
  // pose au centre en WHEEL_FAST_TIME, au lieu de glissements de 320 ms relancés avant leur fin, et
  // une onde au plus toutes les WHEEL_PULSE_EVERY_MS (une par appui en faisait vingt à la fois).
  const now = Date.now();
  const fast = now - (v.movedAt ?? -Infinity) < WHEEL_FAST_GAP_MS;
  v.movedAt = now;
  if (fast !== Boolean(v.fast)) {
    v.fast = fast;
    v.stage.classList.toggle('wheel-fast', fast);
  }
  v.stage.classList.remove('landed');
  v.stage.classList.add('moving');
  // Fluidité relevée sur la borne, pendant le défilement seulement (cadence-ecran.js, journal).
  if (role === 'playfield') window.CyberCadence?.watch();
  if (dir && (!fast || now - (v.pulseAt ?? -Infinity) >= WHEEL_PULSE_EVERY_MS)) {
    v.pulseAt = now;
    wheelPulse(v, dir);
  }
  v.landing = setTimeout(() => {
    v.fast = false;
    v.stage.classList.remove('moving', 'wheel-fast');
    livenWheel(v);
    // Le titre d'une rafale reçoit son effet à l'arrêt (menuPanel, titleOnLanding).
    v.onLanded?.();
    if (quietMotion()) return;
    // Classe reposée d'un coup : ses animations (souffle du halo, lueur) repartent de zéro.
    void v.stage.offsetWidth;
    v.stage.classList.add('landed');
  }, fast ? WHEEL_FAST_LAND_MS : (v.timeOf === v.style ? v.time : 320) + 40);
}

/** Moins de tant entre deux appuis : défilement rapide (wheelMoved). */
const WHEEL_FAST_GAP_MS = 80;
/** Glissement d'un logo en défilement rapide, celui de .wheel-fast (frontend.css). */
const WHEEL_FAST_TIME = 30;
/**
 * Arrêt d'un défilement rapide : la roue n'est dite arrêtée (logo animé lu, halo, lueur) qu'après ce
 * silence. Le glissement, lui, finit en WHEEL_FAST_TIME : guetter l'arrêt aussi tôt, une répétition un
 * peu en retard suffisait à faire décoder un logo animé de plusieurs Mo en pleine course. Même délai
 * que l'attente des médias pendant une rafale (WHEEL_BURST_MS).
 */
const WHEEL_FAST_LAND_MS = 200;
/** En défilement rapide, une onde au plus dans ce délai. */
const WHEEL_PULSE_EVERY_MS = 150;

/**
 * Onde d'un appui (maquette validée) : une lueur part du médaillon choisi et court le long de l'arc
 * des médaillons, dans le sens du glissement, en s'éteignant (800 ms). Chaque appui lance la sienne :
 * en rafale, elles se suivent et se fondent. Elle passe derrière les logos.
 */
/** Côté de l'onde, en unités de la roue (1080 de large) : .wheel-pulse, frontend.css. */
const PULSE_SIZE = 150;

function wheelPulse(v, dir) {
  if (quietMotion() || !WHEELS[v.style]) return;
  const pulse = el('div', 'wheel-pulse');
  if (!pulse.animate) return;
  v.layer.append(pulse);
  // Les places de la roue (wheelPose) : le centre, puis les voisines du côté où partent les logos.
  // En pour-cent de l'onde, qui fait 150 unités de côté (frontend.css) : x unités = x / 150 × 100 %.
  // Sans pixels, rien à mesurer : lire la largeur de la scène forçait la mise en page de toute la
  // page à chaque appui (13/11/2026).
  const at = (k) => wheelPose(v.style, -dir * k, 1);
  const pct = (u) => `${((u / PULSE_SIZE) * 100).toFixed(2)}%`;
  const frames = [0, 1, 2, 3].map((k, i) => {
    const p = at(k);
    return { transform: `translate(${pct(p.x)}, ${pct(p.y)}) translate(-50%, -50%)`, opacity: [0.95, 0.7, 0.35, 0][i], offset: i / 3 };
  });
  pulse.animate(frames, { duration: 800, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' }).onfinish = () => pulse.remove();
}

/** Liste : sept lignes fixes, la table choisie toujours sur celle du milieu. */
function tableList(s) {
  const list = el('ul', 'wheel');
  for (const n of s.neighbors) {
    if (Math.abs(n.offset) > 3) continue;
    const li = el('li', n.offset === 0 ? 'current' : '');
    li.style.gridRow = String(n.offset + 4);
    li.dataset.act = JSON.stringify({ type: 'wheel', offset: n.offset });
    li.append(logoSlot(n), el('span', 'name', n.title));
    if (n.version) li.append(el('span', 'v', n.version));
    list.append(li);
  }
  return list;
}

/**
 * Disposition du menu : « cab » quand la zone du playfield, vue du joueur, est en hauteur
 * (média plein écran), « desktop » sinon (média dans un cadre 9:16 à gauche). Posée sur
 * html, car le fond du playfield (#media-bg) est hors de la racine.
 */
function syncMenuShape() {
  const desktop = root.offsetWidth > root.offsetHeight;
  const changed = document.documentElement.classList.contains('menu-desktop') !== desktop;
  document.documentElement.classList.toggle('menu-desktop', desktop);
  document.documentElement.classList.toggle('menu-cab', !desktop);
  return changed;
}
// L'écran de chargement n'a pas la même composition en borne et au bureau : il est refait ; le
// menu des tables aussi, dont le fronton en fond n'existe qu'au bureau.
new ResizeObserver(() => syncMenuShape() && ['loading', 'menu'].includes(lastState?.phase) && !lastState.game && role === 'playfield' && renderPlayfield(lastState)).observe(root);
syncMenuShape();

/** Largeur de la page, tenue par un observateur de taille : la lire à chaque appui forçait la mise en page. */
let rootWidth = 0;
new ResizeObserver((entries) => {
  const e = entries[entries.length - 1];
  rootWidth = e?.borderBoxSize?.[0]?.inlineSize ?? e?.contentRect.width ?? 0;
}).observe(root);

/**
 * Menu des tables gardé d'un état à l'autre : ses zones de taille fixe (frontend.css)
 * restent en place, seul leur contenu change, et la roue y glisse (wheelStage). En borne,
 * le nom et fabricant · année seulement : la table filmée reste la vedette.
 */
let menuView;
/** Couche du fronton en fond du menu (bureau) : image ou vidéo, comme sur l'écran du fronton. */
let menuBackglass;

function menuPanel(s) {
  if (!menuView) {
    const node = el('section', 'menu');
    // Voile décoratif : sous les zones du menu (frontend.css) ; layout-check.ts vérifie qu'il ne passe jamais dessus.
    const scrim = el('div', 'menu-scrim');
    scrim.dataset.veil = '';
    const nav = el('div', 'menu-nav');
    const title = el('div', 'menu-title');
    const text = el('div', 'title');
    // L'étoile des favoris, blanche, devant le titre ; sa place est gardée hors des favoris.
    const star = cyberIcon('star-filled', 'menu-star');
    const line = el('div', 'menu-title-line');
    line.append(star, text);
    title.append(line);
    title.dataset.act = JSON.stringify({ type: 'wheel', offset: 0 });
    const meta = el('div', 'menu-meta');
    const counter = el('div', 'menu-count');
    // Repère de la collection (collections.ts) : sa place ne bouge jamais, seul son texte change.
    const shelf = el('div', 'menu-shelf');
    shelf.dataset.act = JSON.stringify({ type: 'collections', step: 1 });
    // Zones dont la position ne doit pas changer d'une table à l'autre (layout-check.ts, essais sans opérateur).
    nav.dataset.stable = 'navigation';
    title.dataset.stable = 'titre';
    meta.dataset.stable = 'fabricant';
    counter.dataset.stable = 'compteur';
    shelf.dataset.stable = 'collection';
    // Bureau, roues à bandeau : le fronton du jeu en fond, et les cadres chromés (frontend.css).
    const backglass = el('div', 'menu-backglass');
    // Classes des cadres : noms de la feuille de style (frontend.css), pas du texte affiché.
    const frames = [el('div', 'menu-frame plateau'), el('div', 'menu-frame fronton')]; // i18n-ignore : classes CSS
    // Zones du menu : le cadre du plateau d'un côté, tout le reste de l'autre ; layout-check.ts vérifie qu'elles ne se recouvrent jamais.
    const label = el('div', 'menu-label', t('Table sélectionnée'));
    frames[0].dataset.frame = 'plateau';
    for (const zone of [frames[1], backglass, nav, label, title, meta, counter, shelf]) zone.dataset.frame = 'menu';
    node.append(scrim, ...frames, backglass, nav, label, title, meta, counter, shelf);
    menuView = { node, nav, text, meta, counter, backglass, shelf, star };
    menuBackglass = CyberMedia.layer(backglass, { className: 'background' });
  }
  const v = menuView;
  const style = WHEEL_STYLES.includes(s.menuLayout) ? s.menuLayout : undefined;
  v.node.className = `menu layout-${style ? 'wheel' : 'list'}${style ? ` menu-${style} menu-band` : ''}`;
  // Sur html : le bandeau d'aide, hors du menu, se place aussi d'après la roue (frontend.css).
  document.documentElement.dataset.menuLayout = s.menuLayout;
  if (style) document.documentElement.dataset.menuBand = style;
  else delete document.documentElement.dataset.menuBand;
  showBackglass(s, Boolean(style));
  v.node.dataset.stableShape = style ?? 'list';
  // La roue glissait déjà quand cet état est arrivé : appui d'une rafale (lu avant que wheelStage ne relance le glissement).
  const inBurst = Boolean(style && wheelView?.stage.classList.contains('moving'));
  if (style) {
    const stage = wheelStage(s, style);
    if (v.nav.firstChild !== stage) v.nav.replaceChildren(stage);
  } else {
    v.nav.replaceChildren(tableList(s));
  }
  const newTitle = v.text.textContent !== s.table.title && v.text.textContent !== '';
  v.text.textContent = s.table.title;
  v.text.dataset.size = titleSize(s.table.title);
  // Soie (maquette validée) : le nouveau titre s'écarte en se précisant. Sur un appui isolé, tout de
  // suite ; pendant une rafale, le texte change sans effet et l'effet se joue une fois, sur le dernier
  // titre, quand la roue se pose (titleOnLanding), comme le souffle du halo (21/11/2026 : rejouer
  // l'effet à chaque appui recalculait la mise en page du titre pendant tout le défilement).
  if (newTitle && inBurst) v.titleWaiting = true;
  else if (newTitle) titleArrive(v);
  if (wheelView && !wheelView.onLanded) wheelView.onLanded = () => titleOnLanding();
  v.node.classList.toggle('jukebox-chosen', Boolean(s.table.jukebox));
  v.node.classList.toggle('community-chosen', Boolean(s.table.community || s.table.arena || s.table.applications || s.table.games || s.table.catalogueMedallion || s.table.collectionsMedallion || s.table.shut));
  // Médaillon Juke-box, Communauté, Arène, Applications, Jeux ou Collections choisi au bureau : son affiche dans le cadre du fronton du menu.
  const deskFront = style && document.documentElement.classList.contains('menu-desktop');
  const front =
    deskFront && s.jukebox?.wheel && window.CyberJukebox
      ? CyberJukebox.backglassPoster(s)
      : deskFront && s.community?.poster && window.CyberCommunity
        ? CyberCommunity.backglassPoster(s)
        : deskFront && s.arena?.poster && window.CyberArena
          ? CyberArena.backglassPoster(s)
          : deskFront && s.applications?.poster && window.CyberApplications
            ? CyberApplications.backglassPoster(s)
            : deskFront && s.gamesMenu?.poster && window.CyberGames
              ? CyberGames.backglassPoster(s)
              : deskFront && s.catalogueMedallion?.poster && window.CyberCatalogue
                ? CyberCatalogue.backglassPoster(s)
                : deskFront && s.collectionsMedallion?.poster && window.CyberCollections
                  ? CyberCollections.backglassPoster(s)
                  : undefined;
  // La même affiche reste en place (ses animations continuent) ; une autre la remplace.
  const shown = v.backglass.querySelector(':scope > .jb-wheel-fronton'); // i18n-ignore : sélecteur CSS
  if (shown !== front) {
    shown?.remove();
    if (front) v.backglass.append(front);
  }
  v.star.toggleAttribute('data-on', Boolean(s.table.favorite));
  fillShelf(v.shelf, s.shelf, s);
  v.node.classList.toggle('has-shelf', Boolean(s.shelf));
  // Le logiciel qui joue la table (« VPX », « Pinball FX ») : une puce devant fabricant · année
  // (maquette choisie le 17/11/2026). Les médaillons (Juke-box, Communauté…) n'en ont pas.
  if (s.table.engine) v.meta.replaceChildren(el('span', `menu-engine${s.table.engine === 'VPX' ? '' : ' other'}`, s.table.engine), s.table.subtitle ?? '');
  else v.meta.textContent = s.table.subtitle ?? '';
  // Dans une boîte flexible, l'espace en tête d'un texte nu disparaîtrait : un seul élément de texte.
  const count = el('span');
  count.append(el('b', '', tablePlace(s, true)), ` / ${s.count}`);
  // Aucune table : rien à compter.
  v.counter.replaceChildren(...(s.count ? [count] : []));
  return v.node;
}

/**
 * Effet d'arrivée du titre (maquette Soie validée) : il s'écarte en se précisant (360 ms), fabricant ·
 * année en fondu (160 ms). Il part plus serré que sa forme finale, jamais plus large : il ne change
 * pas de ligne, et sa zone ne bouge pas.
 */
function titleArrive(v) {
  v.titleWaiting = false;
  if (!v.text.animate || quietMotion()) return;
  // Sans lecture de mise en page ni de style au milieu de l'appui (13/11/2026) : la largeur de
  // l'écran vient de l'observateur de taille, et l'espacement final est celui de la feuille de
  // style (image clé finale implicite).
  const blur = (6 * (rootWidth || root.offsetWidth)) / 1080;
  const timing = { duration: 360, easing: 'cubic-bezier(0.22, 0.61, 0.36, 1)' };
  v.text.animate([{ opacity: 0, letterSpacing: '-0.06em' }, { opacity: 1 }], timing);
  // Le flou s'ajoute à la lueur verte du titre (filter de frontend.css, .menu-band .menu-title .title) au
  // lieu de la remplacer : animé seul, il l'éteignait pendant l'effet, et elle revenait d'un coup à la
  // fin, en retard sur le texte (21/11/2026). Animation à part : composite 'add' additionnerait aussi l'opacité.
  v.text.animate([{ filter: `blur(${blur.toFixed(1)}px)`, composite: 'add' }, { filter: 'blur(0px)', composite: 'add' }], timing);
  v.meta.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
}

/**
 * Place de la table choisie dans le compteur : il ne compte que les tables (medallionTableCounter).
 * Sur un médaillon (Juke-box, Communauté…), aucune table n'est choisie : un tiret.
 */
function tablePlace(s, padded) {
  if (!s.position) return '–';
  const place = String(s.position);
  return padded ? place.padStart(String(s.count).length, '0') : place;
}

/** La roue s'est posée après une rafale : le dernier titre reçoit son effet, une fois. */
function titleOnLanding() {
  if (menuView?.titleWaiting && menuView.node.isConnected) titleArrive(menuView);
}

/**
 * Repère de la collection active, « ☆ FAVORIS │ 1 / 4 » : la collection et la place de la table
 * choisie dedans, dans l'encart du dessus de la plaque du titre (frontend.css) ; il remplace le
 * compteur. Changer de table n'en change que le chiffre, changer de collection le nom. Mode
 * invité restreint à une collection : le cadenas à la place de l'icône, les MagnaSave n'en changent pas.
 */
function fillShelf(box, shelf, s) {
  box.hidden = !shelf;
  if (!shelf) return;
  box.classList.toggle('locked', Boolean(shelf.locked));
  box.title = shelf.title ?? shelf.label;
  const position = el('span', 'menu-shelf-position');
  position.append(el('b', '', tablePlace(s, false)), ` / ${s.count}`);
  box.replaceChildren(cyberIcon(shelf.locked ? 'lock' : shelf.icon, 'menu-shelf-icon'), el('span', 'menu-shelf-label', shelf.label), el('span', 'menu-shelf-rule'), position);
}

/**
 * Fronton du jeu choisi en fond (bureau, roues à bandeau) : son média Backglass, image ou
 * vidéo, par la couche de media.js comme sur l'écran du fronton (fondu enchaîné, erreur
 * remontée au médecin). Sans fronton, ou illisible, la place reste sombre. En borne la zone
 * est cachée (frontend.css) : rien n'y est chargé.
 */
function showBackglass(s, band) {
  const view = band && document.documentElement.classList.contains('menu-desktop') && s.backglass?.url ? s.backglass : undefined;
  menuBackglass.show(view && { ...view, fit: 'cover', fallback: 'none' }, { settle: inWheelBurst });
  // La vidéo ne joue que si elle se voit, comme le fond du playfield.
  menuBackglass.setActive(Boolean(view) && backgroundVisible(s));
}

/**
 * Enfants de la racine, sans déplacer ceux qui y sont déjà dans le bon ordre : un nœud
 * retiré du document, même un instant, perd ses transitions (la roue cesserait de glisser).
 */
function placeChildren(nodes) {
  placeInto(root, nodes);
}

/** Les enfants de parent deviennent nodes, dans l'ordre ; ceux qui restent ne sont jamais retirés (leurs animations continuent). */
function placeInto(parent, nodes) {
  const keep = new Set(nodes);
  for (const child of [...parent.children]) if (!keep.has(child)) child.remove();
  let next = parent.firstChild;
  for (const node of nodes) {
    if (node === next) next = next.nextSibling;
    else parent.insertBefore(node, next);
  }
}

/**
 * Case du logo dans la liste : le logo du jeu (Wheel), sinon l'initiale du titre. La case
 * a toujours la même taille, pour que les titres restent alignés quand la liste défile.
 */
function logoSlot(n) {
  const slot = el('span', 'logo-slot');
  if (n.addTable) {
    const img = el('img', 'list-logo');
    img.src = 'medaillons/ajout-512.webp';
    img.alt = '';
    slot.append(img);
    return slot;
  }
  const logo = CyberMedia.logo(n.wheel, 'list-logo');
  if (logo) slot.append(logo);
  else slot.append(el('span', 'initial', initialOf(n.title)));
  return slot;
}

/** Initiale d'un titre (première lettre ou premier chiffre), pour la liste et les petits médaillons de la roue. */
function initialOf(title) {
  return (title.match(/[\p{L}\p{N}]/u) ?? ['·'])[0].toUpperCase();
}

/** Écran de chargement de secours (fallback.js) gardé d'un état à l'autre : ses animations ne repartent pas de zéro. */
let loadingFallback;

function dropLoadingFallback() {
  loadingFallback?.handle.destroy();
  loadingFallback = undefined;
}

/**
 * Média de chargement absent : l'écran de chargement de secours (fallback.js : marque, titre,
 * fabricant, année, barre d'attente), à la place du média, sans libellé ni commandes ; `slot`
 * reçoit l'aide-mémoire du réglage de l'affichage en borne. Sans fallback.js, rien : le fond
 * du playfield reste sombre.
 */
function loadingStandIn(s, className, slot, objective) {
  const kit = window.CyberFallback;
  if (typeof kit?.loading !== 'function') {
    dropLoadingFallback();
    return undefined;
  }
  const key = JSON.stringify([className, s.table.title, s.table.manufacturer, s.table.year, slot ? s.loadingKeys : null, objective ? s.objective : null]);
  if (loadingFallback?.key !== key) {
    dropLoadingFallback();
    const box = el('section', `loading-fallback ${className}`);
    const handle = kit.loading(box, { title: s.table.title, manufacturer: s.table.manufacturer, year: s.table.year }, { label: false });
    if (slot) handle.slot?.append(slot);
    if (objective) handle.slot?.append(objective);
    loadingFallback = { key, box, handle };
  }
  return loadingFallback.box;
}

/**
 * Encart du chargement au bureau, à droite du cadre du média : titre, fabricant · année,
 * l'état avec sa barre d'attente, puis les commandes de la partie (ou les boutons du menu de
 * VPX pour le réglage de l'affichage). Mêmes marges que le cadre, même hauteur ; les
 * commandes passent sur une colonne quand l'encart est étroit, et rapetissent s'il le faut
 * pour tenir sans être rognées (fitLoadingCard).
 */
function loadingCard(s) {
  const card = el('section', 'loading-card');
  const title = el('h1', 'loading-title', s.table.title);
  title.dataset.size = titleSize(s.table.title);
  const head = el('div', 'loading-head');
  head.append(title);
  if (s.table.subtitle) head.append(el('div', 'loading-meta', s.table.subtitle));
  const state = el('div', 'loading-state');
  const bar = el('div', 'loading-bar');
  bar.append(el('div', 'loading-run'));
  // Chargement qui tarde : l'étape vue à la place de « Chargement de la table… », et sous la barre le temps écoulé et l'arrêt.
  state.append(el('span', s.slow ? 'loading-slow-step' : '', s.slow ? s.slow.step : t('Chargement de la table…')), bar);
  if (s.slow) state.append(slowMeta(s.slow));
  card.append(head, state);
  if (s.exitHint) card.append(el('div', 'loading-exit-hint', s.exitHint));
  // La carte « Objectif » dans l'encart : à droite du cadre du média, jamais dessus.
  if (s.objective) card.append(objectiveCard(s.objective));
  card.append(keysGrid(s.loadingKeys.title, s.loadingKeys.rows));
  return card;
}

/**
 * Carte « Objectif » du chargement (app/src/loading-objective.ts) : le joueur à battre, son score,
 * mon record et l'écart. Seulement sur ce que Cyber Pinball dessine lui-même (l'écran de repli en
 * borne, l'encart au bureau) : jamais sur un média de chargement choisi par le joueur, et sans son.
 */
function objectiveCard(o) {
  const card = el('section', 'loading-objective');
  card.append(el('div', 'loading-objective-label', o.label));
  const line = el('div', 'loading-objective-line');
  if (o.avatar && typeof avatarNode === 'function') line.append(avatarNode(o.avatar, 'loading-objective-avatar'));
  line.append(el('span', 'loading-objective-name', o.name));
  if (o.score) line.append(el('span', 'loading-objective-score', o.score));
  card.append(line);
  for (const text of o.lines ?? []) card.append(el('div', 'loading-objective-detail', text));
  return card;
}

/** « Depuis 12 s · Ctrl+Maj+K ou Exit : arrêter » : le temps compté ici, chaque seconde (tickSince). */
function slowMeta(slow) {
  const meta = el('span', 'loading-slow-meta');
  const since = el('span', 'loading-slow-since', sinceText(slow.since));
  since.dataset.since = String(slow.since);
  tickSince();
  meta.append(since);
  if (slow.stop) meta.append(el('span', 'loading-slow-stop', slow.stop));
  return meta;
}

/** Temps écoulé depuis le Start : « depuis 12 s », « depuis 1 min 05 s ». Jamais de pourcentage : rien n'est estimé. */
function sinceText(since) {
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
  const time = s < 60 ? t('{s} s', { s }) : t('{m} min {s} s', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') });
  return t('depuis {time}', { time });
}

/** Le temps écoulé, compté chaque seconde tant qu'un cartouche est affiché ; plus aucun : la minuterie s'arrête. */
let sinceTicker;
function tickSince() {
  sinceTicker ??= setInterval(() => {
    const nodes = document.querySelectorAll('[data-since]');
    for (const node of nodes) node.textContent = sinceText(Number(node.dataset.since));
    if (!nodes.length) {
      clearInterval(sinceTicker);
      sinceTicker = undefined;
    }
  }, 1000);
}

/**
 * Commandes de l'encart, sans rien rogner, au plus lisible qui tienne : deux colonnes sans
 * couper une touche sur deux lignes, sinon une colonne, sinon deux colonnes aux touches
 * coupées, le corps de 24 à 20 (plancher du design system) ; puis l'encart compact (marges et
 * titre réduits). En dernier recours seulement, sous le plancher (jusqu'à 15) : une commande
 * plus petite vaut mieux qu'une commande cachée.
 */
function fitLoadingCard(card) {
  const list = card?.isConnected && card.querySelector('.game-keys-list');
  if (!list) return;
  const rows = [...list.children];
  const fits = () => card.scrollHeight <= card.clientHeight + 1;
  // Un libellé ou une touche sur plus d'une ligne : plus haut qu'une fois et demie son interligne.
  const wraps = () => rows.some((row) => [...row.children].some((cell) => cell.offsetHeight > parseFloat(getComputedStyle(cell).lineHeight) * 1.5));
  const legible = [1, 0.917, 0.833];
  const tries = [
    ...legible.map((k) => [false, 2, k, false]),
    ...legible.map((k) => [false, 1, k, true]),
    ...legible.map((k) => [false, 2, k, true]),
    ...legible.map((k) => [true, 1, k, true]),
    [true, 2, 0.833, true],
    ...[0.75, 0.7, 0.65].map((k) => [true, 1, k, true]),
    [true, 2, 0.65, true],
  ];
  for (const [compact, columns, scale, wrapped] of tries) {
    card.classList.toggle('compact', compact);
    list.dataset.columns = String(columns);
    card.style.setProperty('--keys-scale', String(scale));
    // Corps de 24 × scale : sous 20, le dernier recours voulu, déclaré au garde-fou (layout-check.ts).
    list.toggleAttribute('data-below-floor', 24 * scale < 19.5);
    // Deux colonnes trop étroites (encart étroit) : la grille n'en garde qu'une.
    if (columns === 2 && (getComputedStyle(list).gridTemplateColumns ?? '').split(' ').length < 2) continue;
    if (fits() && (wrapped || !wraps())) return;
  }
}

const refitLoadingCard = () => fitLoadingCard(root.querySelector('.loading-card'));
new ResizeObserver(refitLoadingCard).observe(root);
document.fonts?.addEventListener('loadingdone', refitLoadingCard);

/**
 * Chargement d'une table, sur le playfield. En borne, le média de chargement du jeu (Loading)
 * prend tout l'écran, seul : ni titre, ni état, ni commandes (le réglage de l'affichage garde
 * son aide-mémoire, les boutons du menu de VPX) ; sans média, l'écran de chargement de
 * secours. Au bureau, le média (ou son repli) dans le cadre 9:16 du menu, l'encart du titre
 * et des commandes à sa droite (loadingCard), la marque à sa place.
 */
function loadingScreen(s) {
  const nodes = loadingNodes(s);
  // Pinball FX, Future Pinball : comment revenir à Cyber Pinball, sur tout média, même celui du joueur (demande du mainteneur, 27/11/2026).
  // Au bureau, elle est dans l'encart (loadingCard) ; en borne, une pastille au bas de l'écran, sur le média.
  if (s.exitHint && !document.documentElement.classList.contains('menu-desktop')) nodes.push(el('div', 'loading-exit-hint', s.exitHint));
  return nodes;
}

function loadingNodes(s) {
  const desktop = document.documentElement.classList.contains('menu-desktop');
  if (desktop) {
    const nodes = [brand(), loadingCard(s)];
    if (!s.loading?.url) {
      const standIn = loadingStandIn(s, 'in-frame');
      if (standIn) nodes.unshift(standIn);
    } else dropLoadingFallback();
    return nodes;
  }
  // Réglage de l'affichage : les boutons du menu de VPX restent lisibles, sur le média.
  const reminder = s.loadingKeys.display ? keysGrid(s.loadingKeys.title, s.loadingKeys.rows) : undefined;
  reminder?.classList.add('display-reminder');
  // Média de chargement du joueur : rien par-dessus, pas même l'objectif (règle du 21/11/2026) ; sur le repli, sous la barre d'attente.
  const standIn = s.loading?.url ? dropLoadingFallback() : loadingStandIn(s, 'full', reminder, s.objective ? objectiveCard(s.objective) : undefined);
  // En borne, rien d'autre sur le média, même quand la table tarde : ni commandes, ni cartouche
  // (demande du mainteneur, 06/11/2026). Exit et Ctrl+Maj+K arrêtent quand même le lancement.
  if (standIn) return [standIn];
  if (!reminder) return [];
  const o = el('section', 'loading-reminder');
  const panel = el('div', 'loading-panel');
  panel.append(reminder);
  o.append(panel);
  return [o];
}

/** Logo de secours du mode attente (fallback.js), gardé tant que la table montrée ne change pas. */
let attractLogo;

function dropAttractLogo() {
  attractLogo?.handle.destroy();
  attractLogo = undefined;
}

/**
 * Mode attente, sur le playfield : la table tirée au hasard, son logo (sinon son titre en
 * logo de secours), fabricant et année, et l'invite à appuyer sur un bouton. Le fond du
 * playfield joue son média ; les autres écrans montrent les siens.
 */
function attractScreen(s) {
  const a = s.attract;
  // Préavis d'arrêt (couche #stop, en bas du plateau) : l'écran d'attente lui laisse sa place.
  const box = el('section', s.stop ? 'attract has-stop' : 'attract');
  const middle = el('div', 'attract-middle');
  const logo = CyberMedia.logo(a.wheel, 'attract-image');
  const kit = window.CyberFallback;
  if (logo) {
    dropAttractLogo();
    const holder = el('div', 'attract-logo');
    holder.append(logo);
    middle.append(holder);
  } else if (typeof kit?.wheel === 'function') {
    const key = JSON.stringify([a.title, a.manufacturer, a.year]);
    if (attractLogo?.key !== key) {
      dropAttractLogo();
      const holder = el('div', 'attract-logo');
      attractLogo = { key, holder, handle: kit.wheel(holder, { title: a.title, manufacturer: a.manufacturer, year: a.year }) };
    }
    middle.append(attractLogo.holder);
  } else {
    middle.append(el('div', 'attract-title', a.title));
  }
  if (a.subtitle) middle.append(el('div', 'attract-subtitle', a.subtitle));
  box.append(brand(), middle);
  // Crédits de la table montrée, discrets, au-dessus de l'invite : rôle en retrait, noms en clair (credits.ts, attractCredits).
  if (a.credits?.length) {
    const line = el('p', 'attract-credits');
    a.credits.forEach((c, i) => {
      if (i) line.append(' · ');
      line.append(el('span', 'attract-credits-role', c.role), ' ', el('span', 'attract-credits-names', c.names));
    });
    box.append(line);
  }
  // Pendant le préavis d'arrêt de l'horaire, sa propre invite seule : pas deux consignes à la fois.
  if (!s.stop) box.append(el('div', 'attract-hint', t('Appuie sur un bouton pour revenir au front-end')));
  return box;
}

/**
 * Mode invité : le cadenas et le mot « Invité » dans le coin, à la place de la roue dentée. Une
 * porte fermée (Exit, Tab, clic sur le cadenas, fichiers glissés…) remplace le mot par la pastille
 * « Verrouillé · mode invité » quelques secondes ; la combinaison tenue remplit l'anneau du
 * cadenas. Rien n'y dit comment en sortir, sauf le rappel de l'activation (« Pour sortir : … », dix
 * secondes, à la place du mot « Invité ») et l'écran de l'entrée « Mode invité ».
 * Juste après le déverrouillage, un cadenas ouvert et « Mode invité désactivé », puis la roue.
 */
function guestLock(g) {
  const box = el('div', `guest-lock${g.hint ? ' knocked' : ''}${g.unlocking ? ' unlocking' : ''}${g.active ? '' : ' unlocked'}`);
  // Un clic frappe à la porte du menu système : le processus principal répond par l'indice.
  if (g.active) box.dataset.act = JSON.stringify({ type: 'config' });
  const label = g.hint ?? (g.unlocking ? t('Déverrouillage…') : g.active ? t('Invité') : t('Mode invité désactivé'));
  // Un Enfant a sa carte et ses pastilles à gauche du cadenas : le mot n'y a pas de place (il les recouvrait), seul le cadenas reste.
  if (!(g.child && g.active)) box.append(el('span', g.hint || !g.active ? 'guest-lock-pill' : 'guest-lock-label', label));
  const glyph = el('span', 'guest-lock-glyph');
  glyph.append(cyberIcon(g.active ? 'lock' : 'unlock', 'guest-lock-icon'));
  if (g.unlocking) {
    // L'anneau reprend où il en est à chaque rendu : délai négatif du temps déjà tenu.
    glyph.style.setProperty('--unlock-ms', `${g.unlocking.ms}ms`);
    glyph.style.setProperty('--unlock-delay', `${-Math.max(0, Date.now() - g.unlocking.since)}ms`);
  }
  box.append(glyph);
  return box;
}

/** Roue dentée : menu et configuration à la souris (ou Tab), même si les boutons de la borne ne répondent plus comme prévu. */
function gearButton(s) {
  // Toujours au-dessus des superpositions.
  // Écran plein : à la hauteur des pastilles posées sur la ligne de la marque (frontend.css, .gear.on-head).
  const gear = el('button', `gear${s.zone === 'head' ? ' on-head' : ''}`);
  gear.append(cyberIcon('gear'));
  gear.title = t('Menu système (Tab)');
  gear.dataset.act = JSON.stringify({ type: 'config' });
  // Pastille rouge : une entrée du menu système attend l'utilisateur (mise à jour disponible…).
  if (s.attention) {
    gear.classList.add('has-attention');
    gear.title = t('Menu système (Tab) : un élément attend ton intervention');
    gear.append(el('span', 'gear-dot'));
  }
  return gear;
}

/**
 * Téléchargements en cours, à gauche de la roue dentée : icône, « 2 · 45 % » ou « Prêt », et une
 * barre fine. Un clic ouvre le gestionnaire (aux boutons : Exit, puis Téléchargements, quatrième entrée
 * du menu système). Le mot dit l'état ; la couleur le redouble seulement.
 */
function downloadsPill(d) {
  const pill = el('button', `downloads-pill pill-${d.tone ?? 'info'}`);
  pill.type = 'button';
  pill.title = d.title;
  pill.dataset.act = JSON.stringify({ type: 'downloads' });
  pill.append(cyberIcon(d.icon ?? 'download', 'downloads-pill-icon'), el('span', 'downloads-pill-label', d.label));
  if (typeof d.value === 'number') {
    const bar = el('span', 'downloads-pill-bar');
    const fill = el('span', '');
    fill.style.width = `${Math.round(Math.max(0, Math.min(1, d.value)) * 100)}%`;
    bar.append(fill);
    pill.append(bar);
  }
  return pill;
}

/**
 * Amis en ligne, à gauche de la pastille des téléchargements : l'icône des amis, son point vert
 * et le nombre. Un clic ouvre « Mes amis ». Rien quand aucun ami n'est en ligne : un zéro ne dit
 * rien à qui passe devant la borne.
 */
function friendsPill(f) {
  // En recherche (démarrage, liaison tombée) : la pastille le montre, même à zéro, point évidé.
  const pill = el('button', `friends-pill${f.searching ? ' searching' : ''}`);
  pill.type = 'button';
  pill.title = f.title;
  pill.dataset.act = JSON.stringify({ type: 'friends' });
  const glyph = el('span', 'friends-pill-glyph');
  glyph.append(cyberIcon('friends', 'friends-pill-icon'), el('span', 'friends-pill-dot'));
  pill.append(glyph, el('span', 'friends-pill-count', String(f.count)));
  return pill;
}

/**
 * Messages en attente, à droite des amis en ligne : la bulle des messages et le nombre de messages non
 * lus (amis, groupes, mentions dans les salons) dans sa capsule bleue. Un clic ouvre « Messages en
 * attente » (inbox-menu.ts). Rien quand rien n'attend. Le nombre qui monte rejoue son entrée.
 */
let inboxShown;

function inboxPill(m) {
  const pill = el('button', 'inbox-pill');
  pill.type = 'button';
  pill.title = m.title;
  pill.dataset.act = JSON.stringify({ type: 'inbox' });
  const count = el('span', 'inbox-pill-count', m.count > 99 ? '99+' : String(m.count));
  if (inboxShown !== undefined && m.count > inboxShown) count.classList.add('arrived');
  inboxShown = m.count;
  pill.append(cyberIcon('message', 'inbox-pill-icon'), count);
  return pill;
}

/**
 * Notification du menu des tables (packages/core/src/notices.ts) : une seule à la fois, gardée
 * d'un rendu à l'autre tant que c'est la même (son entrée ne rejoue pas à chaque état) ; elle
 * s'estompe quand le processus principal la dit sur le départ (leaving).
 */
let noticeShown;

function noticeToast(n) {
  if (noticeShown?.id !== n.id) {
    const box = el('div', `notice-toast notice-${n.tone ?? 'info'}`);
    box.setAttribute('role', 'status');
    // Un clic mène à ce qu'elle annonce (Mes amis, les demandes, le gestionnaire de téléchargements).
    if (n.act) box.dataset.act = JSON.stringify(n.act);
    const text = el('span', 'notice-text');
    const title = el('span', 'notice-title', n.title);
    title.dataset.full = n.title;
    text.append(title);
    if (n.detail) {
      const detail = el('span', 'notice-detail', n.detail);
      detail.dataset.full = n.detail;
      text.append(detail);
    }
    // Un seul joueur en cause (un ami qui se connecte, une invitation) : sa pastille à la place de l'icône.
    box.append(n.avatar ? avatarNode(n.avatar, 'notice-icon notice-avatar') : cyberIcon(n.icon ?? 'info', 'notice-icon'), text);
    noticeShown = { id: n.id, box };
  }
  noticeShown.box.classList.toggle('leaving', Boolean(n.leaving));
  return noticeShown.box;
}

/**
 * La notification tient sur sa ligne : quand la largeur qui reste (entre la marque et les
 * pastilles au bureau, sous elles en borne) ne suffit pas, la précision perd ses derniers mots,
 * puis le titre, avec « … » ; le début, qui porte le sens (« Plus de place… », le nom), reste.
 * Repart du texte entier à chaque rendu : une pastille plus étroite rend la place.
 */
function fitNotice() {
  const box = noticeShown?.box;
  if (!box?.isConnected) return;
  const text = box.querySelector('.notice-text');
  const parts = [box.querySelector('.notice-detail'), box.querySelector('.notice-title')].filter(Boolean);
  for (const part of parts) part.textContent = part.dataset.full;
  const over = () => text.scrollWidth > text.clientWidth + 0.5;
  for (const part of parts) {
    // D'abord les segments entiers (« · de Bruno »), puis les mots du dernier qui reste.
    let segments = part.dataset.full.split(' · ');
    while (over() && segments.length > 1) {
      segments = segments.slice(0, -1);
      part.textContent = `${segments.join(' · ')} · …`;
    }
    let words = segments.join(' · ').split(' ');
    while (over() && words.length > 1) {
      words = words.slice(0, -1);
      part.textContent = `${words.join(' ').replace(/[\s·:,;]+$/, '')}…`;
    }
  }
}

/**
 * Coin d'état du menu des tables, à gauche de la roue dentée : la pastille des téléchargements,
 * celle des amis en ligne, puis la notification du moment. Au bureau, tout tient sur la ligne de
 * la marque ; en borne, la notification passe sous les pastilles, alignée à droite (frontend.css).
 * Le coin est gardé d'un rendu à l'autre, ses enfants placés sans être retirés : la notification
 * ne repart pas de zéro quand une pastille change.
 */
let statusCorner;

function cornerNodes(s) {
  const nodes = [];
  if (s.downloads) nodes.push(downloadsPill(s.downloads));
  if (s.friendsOnline) nodes.push(friendsPill(s.friendsOnline));
  if (s.inbox) nodes.push(inboxPill(s.inbox));
  else inboxShown = 0;
  // Le joueur : ses badges, puis sa carte (avatar, pseudo, niveau, barre), à gauche des pastilles (niveau.js).
  if (s.player && window.CyberLevels) {
    if (s.badges) nodes.push(CyberLevels.badgesPill(s.badges));
    nodes.push(CyberLevels.playerCard(s.player));
  }
  if (s.notice) {
    const line = statusCorner?.line ?? el('div', 'notice-line');
    const toast = noticeToast(s.notice);
    if (line.firstChild !== toast) line.replaceChildren(toast);
    nodes.push(line);
  } else noticeShown = undefined;
  return nodes;
}

function cornerBox(s) {
  const nodes = cornerNodes(s);
  if (!nodes.length) return undefined;
  statusCorner ??= { box: el('div', 'status-corner') };
  // Écran plein (menu système, aide, message, mode attente) : sur la ligne de la roue dentée, à droite
  // de la marque, au-dessus de l'en-tête (frontend.css) ; au menu des tables, le coin.
  statusCorner.box.classList.toggle('on-head', s.zone === 'head');
  statusCorner.line = nodes.find((n) => n.classList.contains('notice-line')) ?? statusCorner.line;
  placeInto(statusCorner.box, nodes);
  return statusCorner.box;
}

/**
 * Chaque état redessine l'écran ; les listes qui défilent restent où elles étaient
 * (library.js, revealSelection). L'écran est nommé par ce qu'il montre : un autre repart du haut.
 */
function renderPlayfield(s) {
  menuScroll.capture(root);
  drawPlayfield(s);
  // Menu des tables retiré (attente, chargement) : la vidéo de son fronton s'arrête.
  if (menuView && !menuView.node.isConnected) menuBackglass.setActive(false);
  const l = s.phase === 'library' ? s.library : undefined;
  const screen = l ? ['library', l.screen, l.variant ?? '', l.heading].join('|') : s.attract ? 'attract' : s.phase;
  // Arrivée Soie d'un écran de menu (library.css, .lib-arrive) : à son ouverture seulement, pas à
  // chaque appui ; un appui pendant l'arrivée redessine l'écran sans elle, aussitôt à sa place.
  if (l && screen !== shownScreen && !quietMotion()) root.querySelector('.lib')?.classList.add('lib-arrive');
  // Le menu des tables reste dessous ; l'écran de menu, à demi transparent, le fait cacher (frontend.css).
  document.documentElement.classList.toggle('menu-screen', Boolean(l));
  shownScreen = screen;
  revealSelection(root, screen);
}
/** Écran montré au dernier tracé (renderPlayfield) : un autre déclenche l'arrivée Soie. */
let shownScreen;

function drawPlayfield(s) {
  // Mode attente : la table tirée au hasard, sans la liste du menu.
  if (s.attract) {
    dropLoadingFallback();
    const corner = s.zone ? cornerBox(s) : undefined;
    if (!corner) noticeShown = undefined;
    root.replaceChildren(attractScreen(s), ...(corner ? [corner] : []));
    fitNotice();
    return;
  }
  dropAttractLogo();
  // Chargement : rien du menu dessous.
  if (s.phase === 'loading' && s.table) {
    root.replaceChildren(...loadingScreen(s));
    fitLoadingCard(root.querySelector('.loading-card'));
    return;
  }
  dropLoadingFallback();
  const jukebox = s.phase === 'jukebox' && s.jukebox?.player && window.CyberJukebox;
  const nodes = [];
  // Médaillon Juke-box choisi dans la roue : son affiche derrière le menu (tout le plateau en borne, le cadre 9:16 au bureau).
  if (s.phase === 'menu' && s.jukebox?.wheel && window.CyberJukebox) nodes.push(CyberJukebox.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Médaillon Communauté choisi : la sienne, de même (community.js).
  else if (s.phase === 'menu' && s.community?.poster && window.CyberCommunity) nodes.push(CyberCommunity.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Médaillon Arène choisi : la sienne (arena.js), son tableau à points.
  else if (s.phase === 'menu' && s.arena?.poster && window.CyberArena) nodes.push(CyberArena.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Médaillon Applications choisi : la sienne (applications.js, même mise en page que la Communauté).
  else if (s.phase === 'menu' && s.applications?.poster && window.CyberApplications) nodes.push(CyberApplications.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Médaillon Jeux choisi : de même (jeux.js).
  else if (s.phase === 'menu' && s.gamesMenu?.poster && window.CyberGames) nodes.push(CyberGames.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Médaillon Catalogue choisi : la sienne, même mise en page (community.js).
  else if (s.phase === 'menu' && s.catalogueMedallion?.poster && window.CyberCatalogue) nodes.push(CyberCatalogue.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Médaillon Collections choisi : la sienne, même mise en page (community.js).
  else if (s.phase === 'menu' && s.collectionsMedallion?.poster && window.CyberCollections) nodes.push(CyberCollections.wheelPoster(s, document.documentElement.classList.contains('menu-desktop')));
  // Extinction, veille ou redémarrage en cours : plus rien à choisir, ni roue dentée ni cadenas.
  // Mode invité : le cadenas prend la place de la roue dentée, le menu système est fermé.
  // Interface propre (gestion du Juke-box) : ni roue dentée, ni rubriques, ni cadre du menu système ;
  // les pastilles gardent la place qu'elles ont sur les autres écrans.
  const ownApp = s.phase === 'library' && s.library?.app;
  if (!(s.phase === 'message' && s.message?.action === 'power') && !jukebox && !ownApp) nodes.push(s.guest ? guestLock(s.guest) : gearButton(s));
  // La zone des notifications (noticezone.ts) : le processus principal dit où (s.zone), sur chaque
  // écran ; le rendu ne décide de rien. Coin du menu des tables, ou ligne de la roue dentée d'un écran plein.
  const corner = s.zone ? cornerBox(s) : undefined;
  if (corner) nodes.push(corner);
  else noticeShown = undefined;
  // Juke-box (jukebox.js) : la liste des morceaux (et le lecteur au bureau), sans le menu des tables
  // ni la roue dentée ; les notifications et le constat bref sur la ligne de la marque (jukebox.css).
  if (jukebox) {
    placeChildren([...CyberJukebox.playfield(s), ...nodes, ...(s.banner ? [el('div', 'banner', s.banner)] : [])]);
    fitNotice();
    return;
  }

  if (s.table) {
    CyberMedia.beginRender();
    nodes.push(menuPanel(s));
  }
  // Bandeau d'aide : au bureau sous les informations de la table ; en borne, absent du menu des tables.
  const help = footer(s.footer);
  if (s.table) {
    help.classList.add('menu-help');
    help.dataset.frame = 'menu';
  }
  nodes.push(help);

  // Écran plein par-dessus le menu (fiche, aide, confirmation, message) : il porte la marque
  // en tête, dans son flux (frontend.css, .brand) ; sinon, la marque du menu.
  let cover;
  // Zone qui reçoit le texte sans touche (emojis de Windows) : renderLibrary la reprend si le clavier à l'écran est ouvert.
  keepTextCatcher(false);
  if (s.phase === 'library' && s.library) {
    cover = renderLibrary(s.library);
  } else if (s.help) {
    cover = el('section', 'overlay');
    cover.append(el('h1', '', t('Commandes')));
    const keys = el('div', 'keys');
    keys.append(keysTable(t('Dans le front-end'), s.menuKeys), keysTable(t('Pendant une partie'), s.gameKeys));
    // Exit seul dans le badge : le nom du bouton de l'aide (« Bouton 14 du joystick ») n'y tient pas ; il ferme aussi.
    cover.append(keys, footer([[t('Retour : fermer'), s.nav.exit]]));
  } else if (s.phase === 'confirmQuit') {
    cover = el('section', 'overlay');
    cover.append(el('h1', '', t('Quitter Cyber Pinball ?')), el('div', 'lead', t('Valider : quitter · Retour : rester')));
  } else if (s.phase === 'message' && s.message?.wizard) {
    cover = el('section', 'overlay');
    cover.append(wizardCard(s.message.wizard));
  } else if (s.phase === 'message' && s.message) {
    cover = el('section', s.message.action === 'power' ? 'overlay power' : 'overlay');
    cover.append(el('h1', '', s.message.title));
    const box = el('div', 'message');
    for (const line of s.message.lines) box.append(el('p', /^\d{4}-\d\d-\d\d /.test(line) ? 'log' : '', line));
    // Plantage dont le rapport automatique est parti : l'encart « L'équipe a été prévenue », sous l'erreur,
    // dans sa colonne (mêmes bords que le texte).
    if (s.message.report?.notified) box.append(teamNotified());
    cover.append(box);
    // Une partie échouée : un flipper envoie un rapport aux développeurs, ce problème rappelé ; le rapport
    // automatique déjà parti (l'encart le dit), il n'ajoute plus que des détails.
    const report = s.message.report ? [[s.message.report.notified ? t('Flipper : ajouter des détails pour les développeurs') : t('Flipper : envoyer un rapport aux développeurs'), s.nav.next]] : [];
    // Partie échouée : Start mène au parcours « Ce qu'il manque pour jouer » (clic compris).
    if (s.message.action === 'journey') cover.append(footer([[t('Valider : voir ce qu’il manque pour jouer'), s.nav.confirm], [t('Retour : revenir au front-end'), s.nav.exit], ...report]));
    // Arrêt reconnu (script de la table, VPX fermé) : rien ne manque, Start relance la table, ou ouvre la partie entre amis.
    else if (s.message.action === 'no-pup') cover.append(footer([[t('Valider : rejouer sans le PuP-Pack'), s.nav.confirm], [t('Retour : revenir au front-end'), s.nav.exit], ...report]));
    else if (s.message.action === 'replay') cover.append(footer([[t('Valider : rejouer la table'), s.nav.confirm], [t('Retour : revenir au front-end'), s.nav.exit], ...report]));
    else if (s.message.action === 'live') cover.append(footer([[t('Valider : voir la partie entre amis'), s.nav.confirm], [t('Retour : revenir au front-end'), s.nav.exit], ...report]));
    else if (!s.message.action) cover.append(footer([[t('Revenir au front-end'), s.nav.exit], ...report]));
  }
  // Constat bref (configuration de la borne changée, mise à jour installée) : il s'efface seul.
  // Un écran plein le recouvrirait : il passe alors dans son flux, sous la marque, au-dessus du titre.
  if (s.banner && cover) (cover.querySelector('.lib-head') ?? cover).prepend(el('div', 'banner banner-inline', s.banner));
  // Au menu des tables, en dernier : ni le menu ni son voile ne le recouvrent (frontend.css, .banner).
  else if (s.banner) nodes.push(el('div', 'banner', s.banner));
  if (cover) {
    // L'écran noir de l'extinction ne porte que son message.
    if (!cover.classList.contains('power')) cover.prepend(brand());
    nodes.push(cover);
  } else nodes.unshift(brand());
  placeChildren(nodes);
  fitNotice();
  fitKeys(root.querySelector('.overlay .keys'));
  // Action validée qui n'a pas fini (pending-action.js) : l'anneau sur sa ligne, ou la pastille.
  CyberPending.mark(root, s.phase === 'library' ? s.library?.pending : undefined);
}

/**
 * Aide-mémoire (H) : des commandes de plus (« Start sur la roue : jouer directement », boutons de
 * joystick aux noms longs) le font déborder de l'écran, marque et bandeau d'aide poussés dehors.
 * Son corps se réduit alors par paliers, jamais sous le plancher de 20 px du design system.
 */
function fitKeys(keys) {
  const screen = keys?.closest('.overlay');
  if (!screen) return;
  const px = parseFloat(getComputedStyle(keys.querySelector('table') ?? keys).fontSize) / Number(keys.style.getPropertyValue('--keys-scale') || 1);
  for (const k of [1, 0.94, 0.88, 0.82, 0.76]) {
    if (px * k < 20) break;
    keys.style.setProperty('--keys-scale', String(k));
    if (screen.scrollHeight <= screen.clientHeight + 1) return;
  }
}

new ResizeObserver(() => fitKeys(root.querySelector('.overlay .keys'))).observe(root);

/** Repli minimal d'un écran annexe (sans fallback.js) : le titre de la table sur fond noir. */
function minimalCard(part, card) {
  const box = el('section', `secondary ${part}`);
  if (part === 'topper') {
    box.append(brand('title'));
  } else if (card?.title) {
    const title = el('div', 'title', card.title);
    title.dataset.fit = '';
    box.append(title);
    const subtitle = [card.manufacturer, card.year].filter(Boolean).join(' · ');
    if (subtitle) box.append(el('div', 'subtitle', subtitle));
  }
  return box;
}

/** Repli minimal pendant la partie : le titre en discret, en bas de l'écran. */
function gameCard(card) {
  const box = el('section', 'game');
  if (card?.title) box.append(el('div', 'game-title', card.title));
  return box;
}

// Sans fallback.js, le fond du playfield reste noir : le titre est déjà dans le menu.
const layerOptions = (part) => ({ minimal: (view) => (part === 'playfield' ? undefined : minimalCard(part, view.card)), inGame: (view) => gameCard(view.card) });

/**
 * Fond du playfield : son média en `cover`, tourné d'après le bord des flippers, sous la
 * liste du menu. Hors de la racine pivotée : la rotation du média se compte dans le repère
 * de l'écran (comme les incrustations).
 */
const background = role === 'playfield' ? CyberMedia.layer(document.getElementById('media-bg'), { ...layerOptions('playfield'), className: 'background' }) : undefined;
if (background) CyberMenuAudio.attachVideo(background);

/**
 * Chaque rôle annexe dans sa zone de l'écran, avec sa couche de média. Les zones sont
 * créées une fois (elles viennent de l'URL) : une vidéo n'est jamais recréée par un
 * nouvel état.
 */
const zones = parts.map((p) => {
  const zone = el('div', `zone zone-${p.role}`);
  zone.style.left = `${p.zone.x * 100}%`;
  zone.style.top = `${p.zone.y * 100}%`;
  zone.style.width = `${p.zone.width * 100}%`;
  zone.style.height = `${p.zone.height * 100}%`;
  zoneLayer.append(zone);
  return { role: p.role, node: zone, layer: CyberMedia.layer(zone, layerOptions(p.role)) };
});

/**
 * DMD du menu vivant (app/src/live-dmd.ts) : le processus principal envoie chaque image
 * changée de l'afficheur (128 × 32 nuances), toujours des points. L'afficheur se pose sur la zone du DMD, à la place dite par l'état (liveDmd :
 * celle réglée pour la table sur la roue, sinon dans le cadre du média FullDMD, ou la bande 4:1
 * sur du noir). liveDmd.hidden : DMD masqué pour cette table, la zone montre son média seul.
 * liveDmd.editing : « DMD sur la roue » ouvert, un cadre et sa légende autour des points. Sans
 * liveDmd (DMD classique, partie en cours), il disparaît et la zone montre son média comme avant.
 */
const dmdZone = zones.find((z) => z.role === 'dmd');
/**
 * Grille du fronton (grille-fronton.js) : les haut-parleurs dans le noir autour de la zone du DMD,
 * sous les zones (jamais sur un média) ; masquée avec elles quand les médias de partie sont éteints.
 */
const frontGrille = dmdZone && parts.some((p) => p.role === 'backglass') ? window.CyberFrontGrille?.create(zoneLayer) : undefined;
// Ses LED : une image des bandes virtuelles par 1/30 s (grille-fronton-leds.ts).
if (frontGrille) window.cyber.onGrilleLeds?.((frame) => frontGrille.leds(frame));
let liveDmd;
/** Dernière image reçue : elle peut arriver avant l'état qui crée l'afficheur. */
let lastDmdShot;

function dropLiveDmd() {
  liveDmd?.backdrop?.destroy();
  liveDmd?.matrix.destroy();
  liveDmd?.holder.remove();
  liveDmd?.edit.remove();
  liveDmd = undefined;
}

/** Les points ne se cachent que si le DMD est masqué pour la table : l'alternance n'a pas de page du média. */
function dmdDotsHidden() {
  return Boolean(liveDmd?.hidden);
}

/** La vidéo de la zone ne joue que si elle se voit : pas sous l'afficheur posé sur du noir. */
function dmdMediaActive() {
  if (liveDmd?.backdrop?.active() && !liveDmd.holder.hidden) return false;
  return !liveDmd || liveDmd.framed || liveDmd.holder.hidden;
}

/**
 * Fond FullDMD généré (fond-fulldmd.js) : quand le processus principal en donne un (spec.backdrop,
 * app/src/fond-fulldmd.ts), il remplace le noir sous les points, et dessine les points lui-même.
 * Pas pendant le Juke-box : son reflet des points garde le noir.
 */
function syncBackdrop(spec, s) {
  const view = !spec.hidden && s?.phase !== 'jukebox' ? spec.backdrop : undefined;
  if (view && !liveDmd.backdrop && !liveDmd.backdropFailed) {
    liveDmd.backdrop = window.CyberFullDmdBackdrop?.create(liveDmd.holder);
    liveDmd.backdropFailed = !liveDmd.backdrop;
  }
  liveDmd.backdrop?.update(view, spec.area, s?.dmdColor, s?.phase);
}

function syncLiveDmd(spec, s) {
  if (!dmdZone || !spec || typeof window.CyberFallback?.dotMatrix !== 'function') return dropLiveDmd();
  if (!liveDmd) {
    const holder = el('div', 'live-dmd');
    const box = el('div', 'live-dmd-dots');
    holder.append(box);
    // Cadre du réglage « DMD sur la roue » : par-dessus le média, même quand les points sont cachés.
    const edit = el('div', 'live-dmd-edit');
    edit.append(el('div', 'live-dmd-edit-label'));
    edit.hidden = true;
    dmdZone.node.append(holder, edit);
    // Les points remplissent la place réglée, quelles qu'en soient les proportions : pas de bandes noires.
    liveDmd = { holder, box, edit, matrix: CyberFallback.dotMatrix(box, { fill: true }) };
  }
  liveDmd.framed = spec.framed;
  liveDmd.hidden = Boolean(spec.hidden);
  liveDmd.holder.classList.toggle('framed', spec.framed);
  // Place sous la bande (FullDMD 16:9, la bande 4:1 au milieu) : le reflet du Juke-box y tient.
  liveDmd.holder.classList.toggle('room-below', spec.area.y + 2 * spec.area.height <= 1.02);
  const a = spec.area;
  const place = { left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.width * 100}%`, height: `${a.height * 100}%` };
  Object.assign(liveDmd.box.style, place);
  Object.assign(liveDmd.edit.style, place);
  liveDmd.edit.hidden = !spec.editing;
  liveDmd.edit.classList.toggle('masque', Boolean(spec.hidden));
  liveDmd.edit.classList.toggle('dessous', a.y < 0.15);
  liveDmd.edit.firstChild.textContent = spec.editing ?? '';
  liveDmd.holder.hidden = dmdDotsHidden();
  syncBackdrop(spec, s);
  // En partie, la dernière image du front-end ne revient pas dans la bande (VPX y pose son DMD).
  if (lastDmdShot && !s?.game) showDmdShot(lastDmdShot);
  else dmdZone.layer.setActive(dmdMediaActive());
}

function showDmdShot(shot) {
  lastDmdShot = shot;
  if (!liveDmd) return;
  liveDmd.holder.hidden = dmdDotsHidden();
  if (shot.dots) liveDmd.matrix.show(shot.dots, shot.rgb);
  if (shot.dots) liveDmd.backdrop?.dots(shot.dots, shot.rgb);
  dmdZone.layer.setActive(dmdMediaActive());
}

window.cyber.onDmd?.(showDmdShot);
// Partie avec le DMD de VPX dans la bande du fond : la table fait réagir le fond (fond-fulldmd-partie.ts).
window.cyber.onBackdropEvent?.((ev) => {
  if (ev && typeof ev.kind === 'string') liveDmd?.backdrop?.event(ev.kind, ev.side);
});

// ---------- Lancement en cinéma (cinema.ts, frontend.css) ----------

/**
 * Au Start d'une partie, l'état apporte la part de cette fenêtre (s.cinema) : le plateau, d'où
 * le logo s'allume et s'envole (#cinema, tourné comme la racine), et le fronton, où il se pose
 * (sa zone). La couche est posée une fois par lancement, à l'heure du Start (--cine-elapsed) :
 * la feuille de style fait le reste, sans rien demander au processus principal. Quand la
 * fenêtre de jeu de VPX paraît (s.game), elle s'efface en CINEMA_FADE_MS ; tout autre état
 * (échec, retour au menu) la retire aussitôt. Un lancement fini ne se rejoue jamais.
 */
const CINEMA_FADE_MS = 240;
const cinemaLayer = document.getElementById('cinema');
const backglassZone = zones.find((z) => z.role === 'backglass');
/** Couches posées pour le lancement en cours : { id, stages }. */
let cinemaShown;
/** Dernier lancement passé à VPX : ses états tardifs ne reposent pas la couche. */
let cinemaEnded;

/** Logo du jeu ; sans logo lisible, le médaillon de la roue avec le titre. */
function cinemaFace(view) {
  const disc = () => {
    const d = el('div', 'cine-disc');
    d.append(el('div', 'cine-disc-title', view.title));
    return d;
  };
  const logo = CyberMedia.logo(view.logo)?.cloneNode();
  if (!logo) return disc();
  logo.className = 'cine-img';
  logo.addEventListener('error', () => logo.replaceWith(disc()), { once: true });
  return logo;
}

/** Une scène de la chorégraphie : « depart » (plateau) ou « arrivee » (fronton), posée à l'heure du Start. */
function cinemaStage(view, part) {
  const stage = el('div', `cinema cinema-${part}`);
  stage.dataset.cinema = part;
  stage.style.setProperty('--cine-elapsed', String(Math.max(0, Date.now() - view.startedAt)));
  if (part === 'arrivee') stage.append(el('div', 'cine-scrim'));
  const flight = el('div', 'cine-flight');
  const logo = el('div', 'cine-logo');
  logo.append(cinemaFace(view));
  const ring = el('div', 'cine-ring');
  if (part === 'depart') {
    // Le recul de l'armement est porté à part : l'allumage et l'envol ne se recouvrent pas.
    const arm = el('div', 'cine-arm');
    arm.append(logo);
    flight.append(el('div', 'cine-trail'), arm, ring);
  } else flight.append(el('div', 'cine-trail'), logo, ring);
  const threads = cinemaThreads(view, part);
  if (threads) stage.append(threads);
  stage.append(flight);
  return stage;
}

/**
 * Fils de lumière du lancement (mouvement « Soie ») : sur le plateau, un faisceau part du logo et
 * le suit hors de l'écran par le haut ; sur le fronton, il remonte du bas et converge sur le logo,
 * puis une ignition anamorphique s'allume derrière lui à l'impact. Un canevas sous le logo, à
 * l'horloge du Start (view.startedAt, comme les délais CSS de la chorégraphie) ; il s'arrête seul.
 */
function cinemaThreads(view, part) {
  if (quietMotion() || typeof requestAnimationFrame !== 'function') return undefined;
  const canvas = el('canvas', 'cine-fils');
  const g = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!g) return undefined;
  const TAU = Math.PI * 2;
  const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const io3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const in3 = (t) => t * t * t;
  const out3 = (t) => 1 - Math.pow(1 - t, 3);
  const end = part === 'depart' ? 1600 : 2400;
  const bez = (p, u) => {
    const v = 1 - u;
    return [v * v * v * p[0][0] + 3 * v * v * u * p[1][0] + 3 * v * u * u * p[2][0] + u * u * u * p[3][0], v * v * v * p[0][1] + 3 * v * v * u * p[1][1] + 3 * v * u * u * p[2][1] + u * u * u * p[3][1]];
  };
  const strand = (pts, tail, head, color, alpha, width) => {
    if (head <= tail) return;
    g.beginPath();
    for (let q = 0; q <= 24; q++) {
      const [x, y] = bez(pts, tail + ((head - tail) * q) / 24);
      if (q) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.strokeStyle = `rgba(${color},${(alpha * 0.16).toFixed(3)})`;
    g.lineWidth = width * 5;
    g.stroke();
    g.strokeStyle = `rgba(${color},${alpha.toFixed(3)})`;
    g.lineWidth = width;
    g.stroke();
  };
  const flare = (x, y, R, a) => {
    if (a <= 0.01 || R <= 1) return;
    g.save();
    g.translate(x, y);
    g.scale(1, 0.045);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, R);
    f.addColorStop(0, `rgba(232,255,208,${a.toFixed(3)})`);
    f.addColorStop(0.14, `rgba(139,226,58,${(0.6 * a).toFixed(3)})`);
    f.addColorStop(1, 'rgba(54,201,180,0)');
    g.fillStyle = f;
    g.fillRect(-R, -R, 2 * R, 2 * R);
    g.restore();
  };
  const GREEN = '139,226,58';
  const TEAL = '54,201,180';
  const draw = () => {
    if (!canvas.isConnected && canvas.dataset.started) return;
    const e = Date.now() - view.startedAt;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    if (W && H) {
      canvas.dataset.started = '';
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(W * dpr)) canvas.width = Math.round(W * dpr);
      if (canvas.height !== Math.round(H * dpr)) canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      if (part === 'depart') {
        // Le faisceau part du pourtour du logo, au centre du plateau, et monte avec lui (envol : 340 à 740 ms).
        const cx = W / 2;
        const cy = H / 2;
        const r = Math.min(0.58 * W, 0.24 * H) * 0.42;
        const head = io3(seg(e, 300, 760));
        const tail = in3(seg(e, 560, 1040));
        for (let j = 0; j < 28; j++) {
          const ph = (j / 28) * TAU + 0.3;
          const c = Math.cos(ph);
          const s = Math.sin(ph);
          const pts = [
            [cx + r * c, cy + r * 0.9 * s],
            [cx + 1.9 * r * c, cy - 0.22 * H],
            [cx + 0.35 * r * c, cy - 0.62 * H],
            [cx + 0.1 * r * c, -0.04 * H],
          ];
          strand(pts, tail, head, j % 3 === 0 ? GREEN : TEAL, 0.75, Math.max(1, W / 540));
        }
        const fl = seg(e, 700, 780) * Math.exp(-Math.max(0, e - 780) / 260);
        flare(cx, 0, 0.95 * W, fl);
      } else {
        // Le faisceau remonte du bas du fronton et se referme sur le logo (arrivée : 840 à 1 200 ms) ; ignition à l'impact.
        const tx = W / 2;
        const ty = 0.47 * H;
        const head = out3(seg(e, 660, 1120));
        const tail = in3(seg(e, 940, 1320));
        for (let j = 0; j < 22; j++) {
          const x0 = W * (0.14 + (0.72 * j) / 21);
          const pts = [
            [x0, H * 1.02],
            [x0, H * 0.76],
            [tx + (x0 - tx) * 0.2, H * 0.6],
            [tx, ty],
          ];
          strand(pts, tail, head, j % 3 === 0 ? GREEN : TEAL, 0.7, Math.max(1, W / 760));
        }
        const ig = e > 1200 ? Math.exp(-(e - 1200) / 520) : 0;
        flare(tx, ty, 0.9 * W * (1 - Math.pow(2, -10 * seg(e, 1190, 1520))), ig);
      }
    }
    if (e < end) requestAnimationFrame(draw);
    else g.clearRect(0, 0, canvas.width, canvas.height);
  };
  requestAnimationFrame(draw);
  return canvas;
}

function dropCinema() {
  for (const stage of cinemaShown?.stages ?? []) {
    clearTimeout(stage.fade);
    stage.node.remove();
  }
  cinemaShown = undefined;
}

function syncCinema(s) {
  const view = s.cinema;
  if (view && view.id !== cinemaEnded) {
    if (cinemaShown?.id === view.id) return;
    dropCinema();
    const stages = [];
    if (view.depart && cinemaLayer) stages.push({ node: cinemaLayer.appendChild(cinemaStage(view, 'depart')) });
    if (view.arrivee && backglassZone) stages.push({ node: backglassZone.node.appendChild(cinemaStage(view, 'arrivee')) });
    cinemaShown = { id: view.id, stages };
    return;
  }
  if (!cinemaShown) return;
  if (!s.game) return dropCinema();
  // VPX a la main : fondu, puis la couche part ; ce lancement ne se rejoue plus.
  cinemaEnded = cinemaShown.id;
  for (const stage of cinemaShown.stages) {
    if (stage.fade) continue;
    stage.node.classList.add('cine-fin');
    stage.fade = setTimeout(() => stage.node.remove(), CINEMA_FADE_MS);
  }
}

/** Média du rôle pour la table choisie ; sans table, seul le topper garde son repli. */
function viewOf(s, part) {
  const view = s.medias?.[part];
  if (view) return view;
  return part === 'topper' ? { role: 'topper', type: 'Topper', source: 'fallback', fallback: 'topper-logo', fit: 'contain', rotation: 0, card: {} } : undefined;
}

/**
 * Messagerie (chat-menu.ts) : la carte de l'ami du fil ouvert, sur le fronton, à la place de son
 * média ; redessinée seulement quand elle change.
 */
let friendCardShown;
function showFriendCard(zone, c) {
  const key = JSON.stringify(c);
  if (friendCardShown?.key === key && friendCardShown.node.isConnected) return;
  hideFriendCard();
  const card = el('div', 'friend-card');
  const text = el('div', 'friend-card-text');
  text.append(el('div', 'friend-card-kicker', t('Ton ami')), el('div', 'friend-card-name', c.name), el('div', 'friend-card-presence', c.presence));
  for (const f of c.facts) text.append(el('div', 'friend-card-fact', f));
  card.append(avatarNode(c.avatar, 'friend-card-avatar'), text);
  zone.append(card);
  friendCardShown = { node: card, key };
}
function hideFriendCard() {
  friendCardShown?.node.remove();
  friendCardShown = undefined;
}

/** Un message arrivé au menu : le DMD l'annonce en points quelques secondes (« MESSAGE DE NOVA »). */
let dmdMessageShown;
function showDmdMessage(zone, text) {
  if (dmdMessageShown?.text === text && dmdMessageShown.node.isConnected) return;
  hideDmdMessage();
  const node = el('div', 'dmd-message');
  zone.append(node);
  dmdMessageShown = { node, text, handle: window.CyberFallback?.dmd(node, { title: text }, { animate: false }) };
}
function hideDmdMessage() {
  dmdMessageShown?.handle?.destroy();
  dmdMessageShown?.node.remove();
  dmdMessageShown = undefined;
}

/** `burst` : la table vient de changer en pleine rafale d'appuis dans la roue (wheelBurst) : les médias attendent l'arrêt. */
function renderZones(s, burst = false) {
  for (const z of zones) {
    // Messagerie : la carte de l'ami au fronton, l'annonce d'un message au DMD (par-dessus ses points).
    if (z.role === 'backglass' && !s.friendCard) hideFriendCard();
    if (z === dmdZone) {
      if (s.dmdMessage) showDmdMessage(z.node, s.dmdMessage);
      else hideDmdMessage();
    }
    if (z.role === 'backglass' && s.friendCard) {
      showFriendCard(z.node, s.friendCard);
      z.layer.show(undefined);
      z.layer.setActive(false);
      continue;
    }
    // Juke-box : le clip, l'affiche ou le morceau en cours à la place du média du fronton ; Communauté :
    // son affiche. Les deux sont appelés à chaque fois : chacun retire la sienne quand elle n'a plus lieu d'être.
    const jukeboxZone = Boolean(window.CyberJukebox?.zone(z.node, z.role, s));
    const communityZone = Boolean(window.CyberCommunity?.zone(z.node, z.role, s));
    const arenaZone = Boolean(window.CyberArena?.zone(z.node, z.role, s));
    const collectionsZone = Boolean(window.CyberCollections?.zone(z.node, z.role, s));
    const catalogueZone = Boolean(window.CyberCatalogue?.zone(z.node, z.role, s));
    // Applications : l'affiche du médaillon au fronton ; l'écran ouvert, la grille au fronton et le nom au DMD.
    const appsZone = Boolean(window.CyberApplications?.zone(z.node, z.role, s));
    // Jeux : de même, la grille au fronton et le nom au DMD (jeux.js).
    const gamesZone = Boolean(window.CyberGames?.zone(z.node, z.role, s));
    // Root Access : le titre et la tour des étages au fronton, aucun média au DMD (root-access-ecran.js).
    const rootAccessZone = Boolean(window.CyberRootAccess?.zone(z.node, z.role, s));
    if (jukeboxZone || communityZone || arenaZone || collectionsZone || catalogueZone || appsZone || gamesZone || rootAccessZone) {
      z.layer.show(undefined);
      z.layer.setActive(false);
      continue;
    }
    // Écran des tables : en rafale d'appuis, le média de la table attend l'arrêt (media.js, settle).
    z.layer.show(viewOf(s, z.role), { settle: burst });
    z.layer.setActive(z !== dmdZone || dmdMediaActive());
  }
}

/**
 * Fond de partie : ce que montre l'écran derrière VPX, et seul quand VPX ne l'occupe pas
 * (topper, backglass sans .directb2s, DMD absent). Lecture de chaque rôle décidée par le
 * processus principal (momentScreen) : la première image du média, figée (par défaut, et
 * toujours pour le playfield et les écrans que VPX occupe) ; le média animé ; ou du noir
 * avec le titre en discret.
 */
function renderGame(s) {
  const game = s.game;
  dropLoadingFallback();
  document.documentElement.classList.remove('loading-video');
  document.documentElement.classList.remove('loading-phase');
  const show = (layer, part) => {
    const view = game.medias?.[part] ?? viewOf(s, part);
    const play = game.play?.[part] ?? (game.mode === 'off' ? 'off' : 'still');
    if (play === 'off' || !view) return layer.show(undefined);
    const still = play !== 'animated';
    layer.show(view, { still, game: !view.url });
    layer.setActive(!still);
  };
  if (background) show(background, 'playfield');
  for (const z of zones) show(z.layer, z.role);
  // Fond de Cyber Pinball autour du DMD de VPX (s.game.liveDmd) : le média dessous ne joue pas.
  if (dmdZone && game.liveDmd) dmdZone.layer.setActive(dmdMediaActive());
  menuBackglass?.setActive(false);
  // Éteints : du noir et le titre en discret, sans les zones par-dessus. Un FullDMD habillé
  // (le DMD de VPX dans le cadre de son média, ou dans la bande du fond) garde son habillage : il fait partie de l'afficheur.
  const parts = [...(background ? ['playfield'] : []), ...zones.map((z) => z.role)];
  const off = !game.liveDmd && parts.every((part) => (game.play?.[part] ?? (game.mode === 'off' ? 'off' : 'still')) === 'off');
  zoneLayer.classList.toggle('off', off);
  if (s.vrWear) {
    zoneLayer.classList.add('off');
    return root.replaceChildren(vrWearCard(s.vrWear));
  }
  root.replaceChildren(...(off ? [gameCard(game.table)] : []));
}

/**
 * Appui tenu dans le casque (les deux joysticks : caler la borne) : un anneau qui se remplit en vert, le libellé
 * au milieu. L'animation part du temps déjà écoulé : un nouvel envoi de l'état ne la fait pas repartir de zéro.
 */
function headsetHoldRing(hold) {
  const card = el('section', 'headset-hold');
  // L'anneau est un dégradé conique masqué en couronne (frontend.css) : la part remplie suit --hold, de 0 à 1.
  const ring = el('div', 'headset-hold-ring');
  ring.style.animationDuration = `${hold.durationMs}ms`;
  ring.style.animationDelay = `-${Math.max(0, Math.min(hold.durationMs, Date.now() - hold.since))}ms`;
  card.append(ring, el('p', 'headset-hold-label', hold.label));
  return card;
}

/**
 * Une étape de l'assistant des manettes (planche validée le 13 novembre 2026) : l'étape, la fonction en grand, le
 * schéma avec le bouton proposé en vert, « Proposé : A · appuyez sur le bouton voulu », puis le retour.
 */
function wizardCard(w) {
  const card = el('div', 'wizard-card');
  card.append(el('h1', 'wizard-head', w.header), el('p', 'wizard-step', w.step));
  const schema = w.schema ? schemaManettes(w.schema, 'schema-assistant') : undefined;
  if (schema) card.append(schema);
  if (w.problem) card.append(el('p', 'wizard-problem', w.problem));
  const line = el('p', 'wizard-proposed');
  if (w.proposed) line.append(document.createTextNode(typo(`${w.proposedLabel} `)), el('b', '', w.proposed), document.createTextNode(typo(` · ${w.hint}`)));
  else line.textContent = typo(w.hint);
  card.append(line);
  if (w.back) card.append(el('p', 'wizard-back', w.back));
  return card;
}

/** La ligne des boutons d'une consigne, sa commande principale (`lead`, en tête) en vert, comme sur le schéma. */
function promptKeys(keys, lead) {
  const line = el('p', 'headset-prompt-keys');
  if (lead && keys.startsWith(lead)) line.append(el('b', '', lead), document.createTextNode(typo(keys.slice(lead.length))));
  else line.textContent = typo(keys);
  return line;
}

/** La carte d'un geste des manettes : le schéma en grand, le geste, puis une ligne courte (où, quel doigt). */
function headsetGestureCard(card) {
  const section = el('section', 'headset-prompt headset-gesture');
  const schema = card.schema ? schemaManettes(card.schema, 'schema-grand') : undefined;
  if (schema) section.append(schema);
  section.append(el('p', 'headset-prompt-text', card.text), el('p', 'headset-prompt-keys', card.detail));
  return section;
}

/**
 * Partie dans le casque, casque pas sur la tête : la consigne en grand, sur le playfield et le fronton de la
 * borne, du Start à la fin de la partie (VPX attend le casque pour démarrer la table).
 */
function vrWearCard(wear) {
  const card = el('section', 'overlay vr-wear');
  // Une consigne par ligne (Exit, puis jouer sur les écrans) : jamais deux consignes coupées l'une dans l'autre.
  const keys = Array.isArray(wear.keys) ? wear.keys : [wear.keys];
  card.append(el('p', 'vr-wear-status', wear.status), el('p', 'vr-wear-text', wear.text), ...keys.map((line) => el('p', 'vr-wear-keys', line)));
  return card;
}

// ---------- Ouverture au démarrage (intro.ts, intro.js) ----------

/** Ouverture dont l'animation du plateau est finie : l'invite à appuyer sur un bouton est posée. */
let introHintFor;
/** Ouverture dont les seconds tracés sont programmés. */
let introRepaintFor;

/**
 * Ouverture : chaque couche de la fenêtre (le fond du plateau, chaque zone) joue l'écran de son
 * rôle une fois, l'animation de Cyber Pinball ou le fichier de l'utilisateur, et garde sa
 * dernière image. Au bureau (plateau en largeur), le fond joue l'ouverture du fronton, plein
 * écran. Avant le départ (toutes les fenêtres prêtes), du noir. Le plateau dit comment
 * continuer quand son animation est finie ; c'est le processus principal qui reçoit le bouton.
 */
function renderIntro(s) {
  const intro = s.intro;
  const started = intro.startedAt !== undefined;
  const play = (layer, view, onEnd) => {
    layer.show(started ? view : undefined, { once: true, onEnd });
    layer.setActive(true);
  };
  zoneLayer.classList.remove('off');
  menuBackglass?.setActive(false);
  if (role === 'playfield') {
    dropLoadingFallback();
    dropAttractLogo();
    document.documentElement.classList.remove('has-backdrop');
    document.documentElement.classList.remove('loading-video');
    document.documentElement.classList.remove('loading-phase');
    document.documentElement.classList.remove('attract-mode');
    document.documentElement.classList.remove('power-phase');
    const desktop = document.documentElement.classList.contains('menu-desktop');
    play(background, desktop ? intro.desktop : intro.screens.playfield, () => {
      introHintFor = intro.id;
      if (lastState?.intro?.id === intro.id) renderIntro(lastState);
    });
    const hint = el('section', 'intro-hint-box');
    hint.append(el('div', 'attract-hint intro-hint', intro.hint));
    root.replaceChildren(...(started && introHintFor === intro.id ? [hint] : []));
  } else root.replaceChildren();
  for (const z of zones) play(z.layer, intro.screens[z.role]);
  // Un canevas de points posé avant la première peinture de la fenêtre peut ne pas être composé :
  // la dernière image, tenue sans changer, est redessinée une fois posée (comme le DMD vivant).
  if (started && introRepaintFor !== intro.id) {
    introRepaintFor = intro.id;
    const end = intro.screens.playfield?.intro?.timeline?.end ?? Object.values(intro.screens)[0]?.intro?.timeline?.end ?? 4000;
    for (const at of [400, end + 300]) setTimeout(() => window.CyberIntro?.repaint(), Math.max(0, at - (Date.now() - intro.startedAt)));
  }
  pauseUnderVeil();
}

/** Le fond du playfield ne joue que s'il se voit : les superpositions et la fiche sont opaques. */
function backgroundVisible(s) {
  return s.phase === 'menu' && !s.help && !s.jukebox?.wheel && !s.community?.poster && !s.arena?.poster && !s.applications?.poster && !s.gamesMenu?.poster && !s.catalogueMedallion?.poster && !s.collectionsMedallion?.poster;
}

// ---------- Horaire de la borne (arcadehours.ts, frontend.css) ----------

const nightVeil = document.getElementById('night-veil');
const stopLayer = document.getElementById('stop');
/** Durée de la descente du voile (frontend.css, .night-veil.on). */
const VEIL_MS = 4000;
/** Écrans noirs : passé la descente du voile, les médias s'arrêtent (rien ne tourne pour rien). */
let veilOpaque = false;
let veilTimer;

/**
 * Voile de nuit (s.night, 0 à 1) : sur toute la fenêtre, en attente. Il descend lentement, se
 * lève d'un coup. À 1 (écrans noirs), une fois opaque, les médias de la fenêtre s'arrêtent.
 */
function syncNight(s) {
  const level = s.game ? 0 : s.night ?? 0;
  nightVeil.style.setProperty('--night', String(level));
  nightVeil.classList.toggle('lowered', level > 0);
  if (level < 1) {
    clearTimeout(veilTimer);
    veilTimer = undefined;
    veilOpaque = false;
  } else if (!veilOpaque && !veilTimer) {
    veilTimer = setTimeout(() => {
      veilTimer = undefined;
      veilOpaque = true;
      pauseUnderVeil();
    }, VEIL_MS);
  }
}

/** Écrans noirs : vidéos et sons des médias arrêtés sous le voile opaque. */
function pauseUnderVeil() {
  if (!veilOpaque) return;
  background?.setActive(false);
  menuBackglass?.setActive(false);
  for (const z of zones) z.layer.setActive(false);
}

/** Préavis en cours : clé (heure de l'arrêt), élément du nombre, minuterie du compte. */
let stopShown;

function dropStop() {
  if (!stopShown) return;
  clearInterval(stopShown.timer);
  stopShown = undefined;
  stopLayer.replaceChildren();
}

/**
 * Préavis d'arrêt (s.stop), dessiné par le playfield au-dessus du voile : ce qui va arriver, le
 * temps restant, comment l'éviter. Nombre et jauge suivent la même échéance (s.stop.endsAt) ;
 * rien ici ne commande l'arrêt, décidé par le processus principal.
 */
function syncStop(s) {
  const stop = role === 'playfield' && !s.game && s.stop;
  if (!stop) return dropStop();
  const key = `${stop.action}:${stop.endsAt}`;
  if (stopShown?.key === key) return;
  dropStop();
  const box = el('div', 'stop-notice');
  box.append(
    cyberIcon(stop.action === 'sleep' ? 'moon' : 'power', 'stop-notice-icon'),
    el('div', 'stop-notice-label', stop.action === 'sleep' ? t('Mise en veille dans') : t('Extinction dans')),
  );
  const count = el('div', 'stop-notice-count');
  const bar = el('div', 'stop-notice-bar');
  bar.style.setProperty('--stop-ms', `${stop.ms}ms`);
  bar.style.setProperty('--stop-delay', `${-Math.max(0, stop.ms - (stop.endsAt - Date.now()))}ms`);
  box.append(count, bar, el('div', 'stop-notice-hint', t('Appuie sur un bouton pour garder la borne allumée')));
  const tick = () => {
    const seconds = Math.max(0, Math.ceil((stop.endsAt - Date.now()) / 1000));
    count.replaceChildren(String(seconds), el('small', '', t('s')));
  };
  tick();
  stopLayer.replaceChildren(box);
  stopShown = { key, timer: setInterval(tick, 250) };
}

/** Dernier état reçu, pour le relevé des essais sans opérateur (cyberEtat). */
let lastState;

/** Ce que montre cette fenêtre, relevé par l'autopilote après chaque étape (library.ts). */
window.cyberEtat = () => ({
  phase: lastState?.phase,
  verrouParental: Boolean(lastState?.parentalPin),
  position: lastState?.position,
  attente: lastState?.attract?.title,
  // Horaire : voile de nuit (opacité) et préavis d'arrêt affiché (action, secondes restantes).
  nuit: lastState?.night ?? 0,
  preavis: stopShown ? { action: lastState?.stop?.action, secondes: Number(stopLayer.querySelector('.stop-notice-count')?.firstChild?.textContent) } : undefined,
  // Titre de l'aide-mémoire du chargement : commandes de la partie, ou réglage de l'affichage.
  commandes: lastState?.phase === 'loading' ? lastState.loadingKeys?.title : undefined,
  // Gestion des tables (fiche, prospectus et règles, médias du jeu) : l'écran et la page montrés.
  fiche: lastState?.library && {
    ecran: lastState.library.screen,
    titre: lastState.library.heading,
    sousTitre: lastState.library.subheading,
    page: lastState.library.pages && { numero: lastState.library.pages.index + 1, sur: lastState.library.pages.count, element: lastState.library.pages.help?.kind ?? lastState.library.pages.page?.kind ?? 'repli', repli: lastState.library.pages.fallback, source: lastState.library.pages.help?.source },
  },
  tables: lastState?.count,
  // Juke-box : la lecture de cette fenêtre (clip, son, cartel, niveaux) et le temps du morceau.
  jukebox: window.CyberJukebox?.status(),
  // Coin du menu des tables : notification dessinée (titre, précision, sur le départ) et amis en ligne.
  notification: (() => {
    const box = document.querySelector('#root .notice-toast');
    return box ? { titre: box.querySelector('.notice-title')?.textContent, precision: box.querySelector('.notice-detail')?.textContent, depart: box.classList.contains('leaving') } : undefined;
  })(),
  amisEnLigne: Number(document.querySelector('#root .friends-pill-count')?.textContent) || undefined,
  // Roue du menu : chaque place, le logo affiché (fichier et version de son adresse) ou le titre.
  roue: [...document.querySelectorAll('.wheel-item')].map((n) => {
    const img = n.querySelector('img.wheel-img');
    return img ? decodeURIComponent(img.getAttribute('src')).replace(/^.*[\\/]/, '') : `titre : ${n.querySelector('.wheel-name')?.textContent ?? n.textContent}`; // i18n-ignore : relevé des essais
  }),
  // DMD du menu vivant : affiché ou non (page du média), dans le cadre du FullDMD ou sur du noir, points allumés.
  dmd: liveDmd && { visible: !liveDmd.holder.hidden, masque: Boolean(liveDmd.hidden), reglage: !liveDmd.edit.hidden, cadre: Boolean(liveDmd.framed), points: lastDmdShot?.dots ? lastDmdShot.dots.filter((v) => v > 0).length : 0 },
  // Ouverture : son numéro, si elle est partie, chaque animation de Cyber Pinball montée (instant, au bout) et l'invite.
  ouverture: lastState?.intro && { id: lastState.intro.id, partie: lastState.intro.startedAt !== undefined, scenes: window.CyberIntro?.scenes() ?? [], invite: Boolean(root.querySelector('.intro-hint')) },
  // Lancement en cinéma : les scènes posées (départ, arrivée), le logo ou le médaillon, et si elles s'effacent.
  cinema: [...document.querySelectorAll('.cinema')].map((n) => ({ scene: n.dataset.cinema, visage: n.querySelector('.cine-disc') ? 'médaillon' : 'logo', fin: n.classList.contains('cine-fin') })), // i18n-ignore : relevé des essais
  // « fronton-menu » : le fronton en fond du menu au bureau, à part de l'écran du fronton (backglass).
  couches: [...(background ? [['playfield', background]] : []), ...(menuBackglass ? [['fronton-menu', menuBackglass]] : []), ...zones.map((z) => [z.role, z.layer])].map(([part, layer]) => ({ role: part, ...layer.state() })),
});

/**
 * Rafale d'appuis dans la roue : la table choisie change moins de WHEEL_BURST_MS après le changement
 * précédent. Les médias de la table et le préchargement de ses voisines attendent alors l'arrêt
 * (media.js, settle) ; un appui isolé, ou le premier d'une rafale, les change tout de suite.
 */
const WHEEL_BURST_MS = 200;
let burstTable;
let burstAt = -Infinity;
/** L'état en cours de rendu fait partie d'une rafale (lu par showBackglass, plus loin dans le rendu). */
let inWheelBurst = false;

function wheelBurst(s) {
  if (s.phase !== 'menu' || s.game || s.intro) {
    burstTable = undefined;
    return false;
  }
  const table = s.neighbors?.find((n) => n.offset === 0)?.key ?? s.table?.title;
  if (table === burstTable) return false;
  const now = Date.now();
  const burst = burstTable !== undefined && now - burstAt < WHEEL_BURST_MS;
  burstTable = table;
  burstAt = now;
  return burst;
}

/** La partie dont le bilan est dessiné (sa clé) : la fenêtre n'est refaite, et son entrée rejouée, qu'à la suivante. */
let gameReturnKey;

/**
 * Le bilan de la dernière partie posé sur la roue (app/src/game-return.ts, fin de hub.css) : le
 * contenu d'un écran hub (CyberHub), dans une fenêtre en plus, la roue entière à côté. Aucun bilan : la
 * fenêtre part. game-return-desk : au bureau, la fenêtre prend le cadre du plateau (menu-desktop reste
 * à frontend.css, une classe par feuille).
 */
function renderGameReturn(view) {
  const host = document.getElementById('game-return');
  if (!host) return;
  if (!view || !window.CyberHub) {
    host.hidden = true;
    host.replaceChildren();
    gameReturnKey = undefined;
    return;
  }
  host.hidden = false;
  host.classList.toggle('game-return-desk', document.documentElement.classList.contains('menu-desktop'));
  if (gameReturnKey === view.key && host.firstChild) return;
  gameReturnKey = view.key;
  const card = CyberHub.render({ hub: view.hub, hint: view.hint, order: [] }, true);
  card.classList.add('game-return-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', view.hub.title);
  host.replaceChildren(card);
}

window.cyber.onState((s) => {
  if (role === 'playfield') window.CyberParentalPin?.(s.parentalPin);
  if (role === 'playfield') window.CyberWho?.(s.who);
  lastState = s;
  // Avant tout média : cet état fait-il partie d'une rafale d'appuis dans la roue ?
  const burst = wheelBurst(s);
  inWheelBurst = burst;
  // Écran des tables quitté : le relevé de fluidité en attente part au journal (cadence-ecran.js).
  if (s.phase !== 'menu') window.CyberCadence?.flush();
  // Chargement d'une table : la fluidité de cette fenêtre, et le temps où elle s'est crue cachée (cadence-ecran.js).
  window.CyberCadence?.loading(s.phase === 'loading', role);
  // Juke-box quitté (Exit, partie, extinction) : la lecture de cette fenêtre s'arrête, ses zones sont oubliées.
  document.documentElement.classList.toggle('jukebox-phase', s.phase === 'jukebox');
  // Au bureau, la gestion ouverte depuis le lecteur garde la musique : le clip, caché, joue en fond.
  // Contrôle de débordement, une fois par ouverture du Juke-box ou du menu système (sa gestion comprise).
  if (window.CyberJukebox && role === 'playfield') CyberJukebox.checkOnce(s);
  if (window.CyberJukebox && s.jukebox?.clip?.place === 'hidden') CyberJukebox.background(s);
  else if (window.CyberJukebox && s.phase !== 'jukebox' && (CyberJukebox.playing() || document.documentElement.classList.contains('jukebox-desk'))) CyberJukebox.leave();
  // Menu montré dans le casque : cet écran du PC se repose (plus rien à dessiner), un mot dit où il est.
  document.documentElement.classList.toggle('in-headset', Boolean(s.inHeadset));
  let rest = document.getElementById('headset-rest');
  if (s.inHeadset && !rest) {
    rest = el('div', '', t('Dans le casque'));
    rest.id = 'headset-rest';
    document.body.append(rest);
  } else if (!s.inHeadset && rest) rest.remove();
  document.documentElement.classList.toggle('in-game', Boolean(s.game));
  CyberMedia.preload(s.preload, { settle: burst });
  CyberMedia.preloadLogos?.(s.wheelAhead);
  // Sons de l'interface : muets pendant la partie, même si un ordre de jouer arrivait.
  window.CyberUiSounds?.setPhase(s.phase);
  // Hors de l'écran des tables, son aperçu sonore se tait : une partie lancée pendant qu'il joue
  // l'entendrait par-dessus la musique de la table ou de son PuP-Pack.
  if (s.phase !== 'library' && typeof silenceLibraryMedia === 'function') silenceLibraryMedia();
  // Son du menu (playfield seulement) : musique, son de lancement, son de la vidéo du plateau.
  if (role === 'playfield') {
    CyberMenuAudio.update(s.sound);
    background.setVolume(s.sound?.video ?? 0);
    // Badge reçu, niveau qui monte : le moment, au retour sur l'écran des tables (niveau.js).
    window.CyberLevels?.moment(s.levelMoment);
    // Le bilan de la dernière partie : une fenêtre posée sur la roue, qu'un geste ferme (game-return.ts).
    renderGameReturn(s.gameReturn);
    // Les scores de la table centrée (scores-roue.js) : ils attendent l'arrêt de la roue.
    window.CyberWheelScores?.update(s.wheelScores);
    // Les réglages rapides de la roue (wheel-quick.js), ouverts par les deux MagnaSave.
    window.CyberWheelQuick?.update(s.wheelQuick);
    // La leçon de ce geste (didacticiel.js), au-dessus d'eux.
    window.CyberLesson?.update(s.lesson);
  }
  // Fond de partie dès que la fenêtre de jeu de VPX s'affiche ; avant, au chargement, chaque
  // écran garde les médias du jeu (le playfield, sa vidéo de chargement et les commandes).
  // L'écran de chargement de secours reste d'un état à l'autre (renderPlayfield le quitte).
  // Couleur réglée des points (DMD du menu et replis) : avant l'afficheur, qui naît à la bonne couleur ;
  // le jeton --dmd sert au repli minimal, sans fallback.js.
  window.CyberFallback?.setDmdColor?.(s.dmdColor);
  if (s.dmdColor) document.documentElement.style.setProperty('--dmd', s.dmdColor);
  // Couleur de la table (packages/core/src/tabletint.ts) : l'ambiance du menu, en fondu (theme.css) ;
  // sans teinte, la sarcelle de la marque revient.
  if (s.tint) document.documentElement.style.setProperty('--table-tint', s.tint);
  else document.documentElement.style.removeProperty('--table-tint');
  // En partie, seul le fond de Cyber Pinball reste (s.game.liveDmd : le DMD de VPX dans sa bande).
  syncLiveDmd(s.game ? s.game.liveDmd : s.liveDmd, s);
  // Grille du fronton autour du DMD, au menu comme en partie (s.frontGrille) ; pas pendant le casque VR.
  frontGrille?.update(s.vrWear ? undefined : s.frontGrille);
  // Juke-box en FullDMD : le reflet des points sous la bande, sur le noir (frontend.css).
  liveDmd?.holder.classList.toggle('jukebox', s.phase === 'jukebox');
  // Lancement en cinéma : posé au Start, effacé quand VPX paraît (avant le fond de partie).
  syncCinema(s);
  window.CyberTableSurprise?.render(s.surprise);
  // Horaire : voile de nuit et préavis d'arrêt, levés pendant la partie et pour l'écran noir de l'arrêt.
  const powering = s.phase === 'message' && s.message?.action === 'power';
  syncNight(powering ? { ...s, night: 0 } : s);
  syncStop(powering ? { ...s, stop: undefined } : s);
  if (s.game) return renderGame(s);
  document.documentElement.classList.toggle('intro-phase', Boolean(s.intro));
  if (s.intro) return renderIntro(s);
  // Extinction, veille ou redémarrage : du noir sur chaque écran, sans média ni décor ; le
  // playfield seul dit ce qui se passe (frontend.css, html.power-phase).
  const power = s.phase === 'message' && s.message?.action === 'power';
  document.documentElement.classList.toggle('power-phase', power);
  if (power) {
    zoneLayer.classList.add('off');
    if (role !== 'playfield') return root.replaceChildren();
    background.show(undefined);
    return renderPlayfield(s);
  }
  document.documentElement.classList.toggle('attract-mode', Boolean(s.attract));
  zoneLayer.classList.remove('off');
  // Dans le casque, au milieu du regard (le fronton) : la consigne du calage en très gros, ou, au
  // chargement d'une partie, le bouton qui la quitte (essai du 10 novembre 2026 : textes illisibles
  // sur le plateau, sortie introuvable).
  if (s.phase === 'loading' && s.vrWear && (role === 'playfield' || role === 'backglass')) {
    zoneLayer.classList.add('off');
    if (role === 'playfield') {
      dropLoadingFallback();
      background.show(undefined);
    }
    root.replaceChildren(vrWearCard(s.vrWear));
    return;
  }
  // Les deux joysticks enfoncés ensemble (caler la borne) : une jauge circulaire au milieu du regard, qui se
  // remplit en 3 s ; lâchés avant, elle s'efface (frontend.ts, calibrationComboButton).
  if (role === 'backglass' && s.headsetHold) {
    zoneLayer.classList.add('off');
    root.replaceChildren(headsetHoldRing(s.headsetHold));
    return;
  }
  const prompt = s.phase === 'message' ? s.message?.prompt : undefined;
  const hint = s.phase === 'loading' ? s.headsetHint : undefined;
  // La carte d'un geste des manettes (rappel, aide des gâchettes) : au milieu du regard, sauf pendant une consigne.
  if (role === 'backglass' && s.headsetCard && !prompt && !hint) {
    zoneLayer.classList.add('off');
    root.replaceChildren(headsetGestureCard(s.headsetCard));
    return;
  }
  if (role === 'backglass' && (prompt || hint)) {
    zoneLayer.classList.add('off');
    const card = el('section', 'headset-prompt');
    if (prompt?.status) card.append(el('p', 'headset-prompt-status', prompt.status));
    card.append(el('p', 'headset-prompt-text', prompt ? prompt.text : hint));
    // Le schéma des manettes, la commande à actionner en vert (schema-manettes.js) : le dessin d'abord.
    const schema = prompt?.schema ? schemaManettes(prompt.schema, 'schema-moyen') : undefined;
    if (schema) {
      card.classList.add('with-schema');
      schema.classList.add('headset-prompt-schema');
      card.append(schema);
    }
    if (prompt?.problem) card.append(el('p', 'headset-prompt-problem', prompt.problem));
    // Chargement d'une partie : l'avertissement du réseau du casque, sous la consigne (Air Link sur un PC en Wi-Fi).
    if (!prompt && s.headsetNote) card.append(el('p', 'headset-prompt-problem', s.headsetNote));
    if (prompt?.keys) card.append(promptKeys(prompt.keys, prompt.keysLead));
    // En bas, le geste qui sert à tout moment (le premier calage : recaler d'un geste ensuite).
    if (prompt?.band) {
      card.classList.add('with-band');
      const band = el('div', 'headset-prompt-band');
      const small = prompt.band.schema ? schemaManettes(prompt.band.schema, 'schema-petit') : undefined;
      if (small) band.append(small);
      const text = el('p', '', prompt.band.text);
      text.append(el('span', '', prompt.band.detail));
      band.append(text);
      card.append(band);
    }
    root.replaceChildren(card);
    return;
  }
  if (role === 'playfield') {
    const loadingVideo = s.phase === 'loading' && s.loading?.url ? s.loading : undefined;
    const backdrop = loadingVideo ?? viewOf(s, 'playfield');
    // Média en fond : la liste prend un fond translucide pour rester lisible ; la vidéo de
    // chargement reste pleine, sans voile (plein écran en borne, dans le cadre au bureau).
    document.documentElement.classList.toggle('has-backdrop', Boolean(backdrop?.url));
    document.documentElement.classList.toggle('loading-video', Boolean(loadingVideo));
    // Écran de chargement (garde-fou de mise en page, layout-check.ts).
    document.documentElement.classList.toggle('loading-phase', s.phase === 'loading' && Boolean(s.table) && !s.attract);
    renderPlayfield(s);
    // Écran des tables : en rafale d'appuis, la vidéo de la table attend l'arrêt (media.js, settle).
    background.show(backdrop, { settle: burst });
    background.setActive(Boolean(loadingVideo) || backgroundVisible(s));
    // Roue en relief, avec des lunettes 3D (relief-roue.js) : chaque couche à sa profondeur.
    window.CyberRelief?.apply(s);
  } else root.replaceChildren();
  renderZones(s, burst);
  pauseUnderVeil();
});

// La souris (souris-roue.js) : un clic réveille ce qu'un bouton quelconque quitte, la molette
// fait tourner la roue de l'écran des tables.
window.CyberSouris?.install({
  waking: () => Boolean(lastState && !lastState.game && (lastState.intro || lastState.attract || lastState.stop)),
  wheelArea: () => (lastState?.phase === 'menu' && !lastState.game && menuView?.node.isConnected ? menuView.node : undefined),
});
window.cyber.ready();
