// Médaillons vivants des rubriques (13/11/2026) : l'intérieur des médaillons Juke-box (« Onde ») et
// Communauté (« Montée »), puis Collections (« Éclat », 13/11/2026), Arène (« Coupe », 21/11/2026) et Jeux
// (« Manette », 04/12/2026) dessiné en direct dans un canevas, sous l'anneau chromé commun
// (medaillons/contour.png, contour-512.webp). Dessin validé par le mainteneur sur la planche du
// 13/11/2026 : trois fils Soie en fuseau autour du rond à la note ; le même rond avec le bonhomme vert,
// et des bulles de discussion qui montent, portant des emojis ou trois points. Un reflet en haut à
// gauche donne le volume.
//
//   CyberMedaillons.wheelNodes(kind, alt)       // [canevas, anneau] pour une place de la roue
//   CyberMedaillons.medallion(kind, className)  // médaillon complet (canevas + anneau pleine définition)
//   CyberMedaillons.waves(canvas, anchor, opts) // fils d'Onde sur toute une zone (écran du Juke-box, fronton)
//   CyberMedaillons.track(canvas, bar, playing) // barre de progression en fil vert, étincelle en tête
//   CyberMedaillons.paint(kind, ctx, px, t)     // un intérieur dessiné dans un carré de px (générateur)
//
// Animation : une seule boucle pour tous les canevas. Dans la roue, seul le médaillon du centre
// s'anime ; un voisin revient à sa première image (réglage « Logos animés : tous » : tous s'animent).
// Image figée quand le système demande moins d'animations ou que la fenêtre est cachée.
// Repère des intérieurs : 300 × 300, disque de rayon 147 centré (le trou de l'anneau).

(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const D = Math.PI / 180;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const frac = (v) => v - Math.floor(v);
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  const mix = (a, b, u) => a.map((v, i) => Math.round(v + (b[i] - v) * u));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const VIOLET = [170, 132, 220];
  const TEAL = [53, 200, 189];
  const SIGNAL = [139, 226, 58];
  const META = [95, 180, 207];
  /** Part du trou de l'anneau dans l'image du contour (742 px sur 920, rayon 371 : sous le chrome). */
  const HOLE = 742 / 920;

  // ---------- Pièces communes ----------

  function ring(c, r) {
    c.beginPath();
    c.arc(150, 150, r, 0, TAU);
    c.stroke();
  }

  /** Disque sarcelle éclairé d'en haut à gauche, deux sillons discrets. */
  function disc(c) {
    const g = c.createRadialGradient(91.2, 73.6, 0, 91.2, 73.6, 241);
    g.addColorStop(0, '#173c3c');
    g.addColorStop(1, '#06100f');
    c.fillStyle = g;
    c.fillRect(0, 0, 300, 300);
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(113,155,155,.42)';
    ring(c, 134);
    c.strokeStyle = 'rgba(113,155,155,.26)';
    ring(c, 124);
  }

  /** Le rond central (rayon 61, liseré sarcelle), commun aux deux médaillons. */
  function label(c, k, glow) {
    const r = 61;
    const g = c.createLinearGradient(150 - r, 150 - r, 150 + r, 150 + r);
    g.addColorStop(0, '#13322e');
    g.addColorStop(1, '#06100f');
    c.save();
    c.shadowColor = 'rgba(0,0,0,.6)';
    c.shadowBlur = 10 * k;
    c.fillStyle = g;
    c.beginPath();
    c.arc(150, 150, r, 0, TAU);
    c.fill();
    c.restore();
    c.save();
    c.shadowColor = `rgba(53,200,189,${glow})`;
    c.shadowBlur = 14 * k;
    c.lineWidth = 3.5;
    c.strokeStyle = '#35c8bd';
    ring(c, r);
    c.restore();
  }

  /** Volume : ombre légère en bas à droite, reflet de verre bombé en haut à gauche, par-dessus tout. */
  function volume(c) {
    const sh = c.createRadialGradient(118, 104, 40, 150, 150, 152);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(0.7, 'rgba(0,0,0,.05)');
    sh.addColorStop(1, 'rgba(0,0,0,.42)');
    c.fillStyle = sh;
    c.fillRect(0, 0, 300, 300);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.translate(104, 86);
    c.rotate(-0.62);
    const g = c.createLinearGradient(0, -58, 0, 46);
    g.addColorStop(0, 'rgba(225,255,248,.3)');
    g.addColorStop(0.45, 'rgba(225,255,248,.1)');
    g.addColorStop(1, 'rgba(225,255,248,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, 0, 98, 54, 0, 0, TAU);
    c.fill();
    const s = c.createRadialGradient(-22, -26, 0, -22, -26, 38);
    s.addColorStop(0, 'rgba(255,255,255,.26)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = s;
    c.beginPath();
    c.ellipse(-22, -26, 46, 24, 0, 0, TAU);
    c.fill();
    c.restore();
  }

  // ---------- Juke-box : « Onde » ----------

  const NOTE = typeof Path2D === 'function' ? new Path2D('M137 111 186 99V166H178V121L145 129V176H137Z') : undefined;

  /** Les deux croches liées, vert signal, centrées sur leur centre de masse. */
  function note(c, s, k) {
    c.save();
    c.translate(150, 150);
    c.scale(s, s);
    c.translate(-158, -143);
    c.fillStyle = '#8be23a';
    c.shadowColor = 'rgba(139,226,58,.55)';
    c.shadowBlur = 12 * k;
    c.fill(NOTE);
    c.beginPath();
    c.ellipse(132, 176, 15, 10, -20 * D, 0, TAU);
    c.fill();
    c.beginPath();
    c.ellipse(173, 166, 15, 10, -20 * D, 0, TAU);
    c.fill();
    c.restore();
  }

  /** Les trois fils : violet, sarcelle (trois brins chacun), vert signal (un brin lumineux). */
  const THREADS = [
    { col: VIOLET, A: 44, kx: 0.052, w: -1.25, ph: 1.2, n: 3, lw: 1.5, a: 0.8 },
    { col: TEAL, A: 54, kx: 0.04, w: 1.0, ph: 2.6, n: 3, lw: 1.5, a: 0.85 },
    { col: SIGNAL, A: 66, kx: 0.033, w: 1.65, ph: 0, n: 1, lw: 3.4, a: 1, glow: true },
  ];

  function onde(c, t, k) {
    disc(c);
    const Y = (o, x, off, amp) => {
      const u = (x - 12) / 276;
      return 150 + amp * Math.pow(Math.sin(Math.PI * clamp(u)), 1.4) * Math.sin(o.kx * x - o.w * t + o.ph + off);
    };
    const ampOf = (o) => o.A * (0.8 + 0.2 * Math.sin(t * 0.8 + o.ph));
    for (const o of THREADS) {
      const amp = ampOf(o);
      const mid = (o.n - 1) / 2;
      for (let j = 0; j < o.n; j++) {
        const off = (j - mid) * 0.3;
        const ampj = amp * (1 - Math.abs(j - mid) * 0.08);
        c.save();
        c.lineWidth = o.lw;
        c.lineCap = 'round';
        c.strokeStyle = rgba(o.col, o.a * (j === mid ? 1 : 0.5));
        if (o.glow) {
          c.shadowColor = 'rgba(139,226,58,.75)';
          c.shadowBlur = 9 * k;
        }
        c.beginPath();
        for (let x = 12; x <= 288; x += 3) {
          const y = Y(o, x, off, ampj);
          if (x === 12) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
        c.restore();
      }
    }
    // L'étincelle sur le fil vert, de gauche à droite, avec sa traîne.
    const g = THREADS[2];
    const amp = ampOf(g);
    const u = ease(frac(t / 3.6));
    for (let i = 9; i >= 0; i--) {
      const uu = u - i * 0.011;
      if (uu < 0) continue;
      const x = 12 + 276 * uu;
      const y = Y(g, x, 0, amp);
      c.save();
      c.globalAlpha = Math.sin(Math.PI * uu) * (1 - i / 10) * (i ? 0.55 : 1);
      c.fillStyle = i ? '#c8f59a' : '#ffffff';
      if (!i) {
        c.shadowColor = '#e9ffd2';
        c.shadowBlur = 12 * k;
      }
      c.beginPath();
      c.arc(x, y, i ? 1.7 : 2.9, 0, TAU);
      c.fill();
      c.restore();
    }
    label(c, k, 0.5);
    note(c, 0.86, k);
    volume(c);
  }

  // ---------- Communauté : « Montée » ----------

  /** Silhouette du joueur : ancre en haut du buste, s = demi-largeur des épaules. */
  function player(c, x, y, s, fill, outline) {
    c.beginPath();
    c.arc(x, y - 0.8 * s, 0.52 * s, 0, TAU);
    c.moveTo(x - s, y + 1.16 * s);
    c.bezierCurveTo(x - s, y + 0.44 * s, x - 0.56 * s, y, x, y);
    c.bezierCurveTo(x + 0.56 * s, y, x + s, y + 0.44 * s, x + s, y + 1.16 * s);
    c.closePath();
    c.save();
    c.shadowColor = 'transparent';
    c.lineWidth = outline;
    c.lineJoin = 'round';
    c.strokeStyle = '#0a1a19';
    c.stroke();
    c.restore();
    c.fillStyle = fill;
    c.fill();
  }

  /**
   * Bulle de discussion d'un seul tenant : une forme arrondie dont un coin du bas descend tout droit
   * en une petite pointe anguleuse, courte et plafonnée (6,5 unités), sans arrondi de ce côté.
   */
  function bubblePath(c, x, y, w, h) {
    const r = h * 0.48;
    const b = y + h;
    const e = Math.min(h * 0.19, 6.5);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, b - r);
    c.arcTo(x + w, b, x + w - r, b, r);
    c.lineTo(x + e * 1.5, b);
    c.lineTo(x, b + e);
    c.lineTo(x, y + r);
    c.arcTo(x, y, x + r, y, r);
    c.closePath();
  }

  /** Bulles violettes, bleues et vertes ; jamais grises. */
  const BUBBLE_COLORS = [VIOLET, META, SIGNAL, VIOLET, META, SIGNAL, VIOLET];
  /** Amitié, compétition, scores. Pas de drapeaux : Windows les affiche en deux lettres. */
  const SAYS = ['❤️', '🏆', '😄', '🥇', '🔥', '👋', '⭐', '👑', '🎉', '🤝'];
  const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; // i18n-ignore : noms de polices

  /** Une bulle centrée en (cx, cy), large de w ; `say` : un emoji, ou 'dots' (trois points). */
  function bubble(c, cx, cy, w, flip, col, a, sc, say) {
    if (a <= 0.01 || sc <= 0.01) return;
    const h = w * 0.64;
    c.save();
    c.translate(cx, cy);
    c.scale(sc * (flip ? -1 : 1), sc);
    c.globalAlpha = a;
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, rgba(mix(col, [255, 255, 255], 0.22), 1));
    g.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.18), 1));
    c.fillStyle = g;
    bubblePath(c, -w / 2, -h / 2, w, h);
    c.fill();
    if (flip) c.scale(-1, 1);
    if (say === 'dots') {
      c.fillStyle = 'rgba(6,18,16,.78)';
      for (let j = 0; j < 3; j++) {
        c.beginPath();
        c.arc((j - 1) * h * 0.27, 0, h * 0.085, 0, TAU);
        c.fill();
      }
    } else {
      // Vrai emoji (police de couleur du système), centré, la moitié de la hauteur : de l'air autour.
      c.font = `${(h * 0.5).toFixed(2)}px ${EMOJI_FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(say, 0, h * 0.04);
    }
    c.restore();
  }

  /** Tirage fixe par bulle (mêmes couloirs et tailles à chaque image). */
  const seed = (i, s) => frac(Math.sin(i * 127.1 + s * 311.7) * 43758.5453);

  function montee(c, t, k) {
    disc(c);
    // Sept bulles, couloirs répartis au nombre d'or, départs réguliers, même vitesse : elles ne se rattrapent pas.
    for (let i = 0; i < 7; i++) {
      const ph = frac(t * 0.08 + i / 7);
      const x = 52 + 196 * frac(i * 0.618) + 5 * Math.sin(t * 1.1 + i);
      const y = 286 - 272 * ph;
      const w = 54 + 8 * seed(i, 4);
      const env = Math.sin(Math.PI * ph);
      bubble(c, x, y, w, i % 2 === 1, BUBBLE_COLORS[i], Math.min(1, 3.5 * env), 0.8 + 0.2 * env, i % 3 === 2 ? 'dots' : SAYS[i]);
    }
    label(c, k, 0.45);
    c.save();
    c.shadowColor = 'rgba(139,226,58,.5)';
    c.shadowBlur = 12 * k;
    player(c, 150, 152.6, 33, '#8be23a', 6);
    c.restore();
    volume(c);
  }

  // ---------- Collections : « Éclat » ----------

  /*
   * Choisi par le mainteneur le 13/11/2026 (planche des médaillons vivants, premier tour Collections).
   * Le même rond que les deux autres, avec l'étoile vert signal des favoris à la place de la note ou du
   * bonhomme. Derrière, de petites étoiles violettes, bleues et vertes partent du rond l'une après
   * l'autre et filent vers le bord en tournant, comme un favori qu'on ajoute ; elles grandissent puis
   * s'effacent avant l'anneau. Formes pleines, aucun fil, aucune pulsation.
   */
  const STAR_COLORS = [VIOLET, META, SIGNAL];

  /** Étoile à cinq branches centrée en (x, y), rayon extérieur R ; `inner` : part du rayon intérieur. */
  function starPath(c, x, y, R, rot = 0, inner = 0.47) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + rot + (i * Math.PI) / 5;
      const r = i % 2 ? R * inner : R;
      if (i) c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
      else c.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
    }
    c.closePath();
  }

  /** Petite étoile de couleur : dégradé doux, pointes adoucies, liseré sombre pour se détacher. */
  function smallStar(c, x, y, R, rot, col, a) {
    if (a <= 0.01 || R <= 0.3) return;
    c.save();
    c.globalAlpha = a;
    c.lineJoin = 'round';
    starPath(c, x, y, R, rot);
    c.lineWidth = Math.max(2, R * 0.32);
    c.strokeStyle = '#0a1a19';
    c.stroke();
    const g = c.createLinearGradient(x, y - R, x, y + R);
    g.addColorStop(0, rgba(mix(col, [255, 255, 255], 0.25), 1));
    g.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.15), 1));
    c.fillStyle = g;
    c.strokeStyle = g;
    c.lineWidth = R * 0.16;
    c.fill();
    c.stroke();
    c.restore();
  }

  /** L'étoile verte du rond, de la taille de la note d'Onde. */
  function favoriteStar(c, k) {
    c.save();
    c.lineJoin = 'round';
    c.fillStyle = '#8be23a';
    c.strokeStyle = '#8be23a';
    c.lineWidth = 5;
    c.shadowColor = 'rgba(139,226,58,.55)';
    c.shadowBlur = 12 * k;
    starPath(c, 150, 153, 40, 0, 0.46);
    c.fill();
    c.stroke();
    c.restore();
  }

  function eclat(c, t, k) {
    disc(c);
    // Dix étoiles, départs réguliers (une toutes les 0,34 s), directions à l'angle d'or : jamais deux de suite au même endroit.
    for (let i = 0; i < 10; i++) {
      const P = 3.4;
      const u = frac(t / P + i / 10);
      const cycle = Math.floor(t / P + i / 10);
      const a = (i * 137.5 + cycle * 61) * D;
      const r = 64 + 72 * ease(u);
      const size = 8 + 10 * Math.sin(Math.PI * clamp(u * 1.2));
      const alpha = Math.min(1, 6 * u) * (1 - clamp((u - 0.75) / 0.25));
      smallStar(c, 150 + r * Math.cos(a), 150 + r * Math.sin(a), size, u * 3 + i, STAR_COLORS[i % 3], alpha);
    }
    label(c, k, 0.45);
    favoriteStar(c, k);
    volume(c);
  }

  // ---------- Arène : « Coupe » ----------

  /*
   * Retenu par le mainteneur le 21/11/2026 (planche de l'engagement, piste « Coupe ») : le même rond
   * que les autres, la coupe vert signal au centre (descendue de 9 unités : son dessin pèse en haut,
   * demandé après un premier essai à 6), et derrière, des confettis violets, bleus et verts qui
   * tombent doucement en tournant. Formes pleines, aucun fil, aucune pulsation.
   */
  const CONFETTI_COLORS = [VIOLET, META, SIGNAL];

  /** Un confetti : dégradé doux, liseré sombre pour se détacher (comme les étoiles d'Éclat). */
  function confettiPiece(c, w, col, a) {
    if (a <= 0.01) return;
    const R = w / 2;
    c.save();
    c.globalAlpha = a;
    c.lineJoin = 'round';
    c.beginPath();
    if (c.roundRect) c.roundRect(-R, -w * 0.32, w, w * 0.64, 2);
    else c.rect(-R, -w * 0.32, w, w * 0.64);
    c.lineWidth = Math.max(2, R * 0.3);
    c.strokeStyle = '#0a1a19';
    c.stroke();
    const g = c.createLinearGradient(0, -R, 0, R);
    g.addColorStop(0, rgba(mix(col, [255, 255, 255], 0.25), 1));
    g.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.15), 1));
    c.fillStyle = g;
    c.fill();
    c.restore();
  }

  /** Quatorze confettis, couloirs au nombre d'or, départs réguliers : ils tombent sans se rattraper. */
  function confetti(c, t) {
    for (let i = 0; i < 14; i++) {
      const ph = frac(t * 0.09 + i / 14);
      const x = 40 + 220 * frac(i * 0.618) + 8 * Math.sin(t * 0.9 + i * 1.7);
      const y = 10 + 280 * ph;
      const env = Math.sin(Math.PI * ph);
      const w = 13 + 4 * seed(i, 3);
      const flip = Math.cos(t * (1.6 + seed(i, 5)) + i);
      // Jamais plus mince que le tiers de sa largeur (vu sur la tranche, un confetti devenait un trait
      // à 250 px), et un fondu avant l'anneau (une trajectoire de côté passait sous le chrome à moitié
      // allumée) : éteint à 4 unités du bord, sur 12 unités.
      const reachPiece = Math.hypot(w / 2, w * 0.32) + Math.max(2, w * 0.15) / 2;
      const margin = 147 - Math.hypot(x - 150, y - 150) - reachPiece;
      c.save();
      c.translate(x, y);
      c.rotate(t * 0.8 + i);
      c.scale(Math.max(0.35, Math.abs(flip)), 1);
      confettiPiece(c, w, CONFETTI_COLORS[i % 3], Math.min(1, 3 * env) * clamp((margin - 4) / 12));
      c.restore();
    }
  }

  /** La coupe verte du rond, avec sa lueur : vasque, anses, pied et socle. */
  function cup(c, k) {
    c.save();
    c.translate(150, 150);
    c.scale(1.22, 1.22);
    c.translate(-150, -141);
    c.fillStyle = '#8be23a';
    c.strokeStyle = '#8be23a';
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.shadowColor = 'rgba(139,226,58,.55)';
    c.shadowBlur = 12 * k;
    c.beginPath();
    c.moveTo(124, 112);
    c.lineTo(176, 112);
    c.lineTo(174, 128);
    c.bezierCurveTo(172, 146, 162, 154, 150, 155);
    c.bezierCurveTo(138, 154, 128, 146, 126, 128);
    c.closePath();
    c.fill();
    c.lineWidth = 5;
    c.beginPath();
    c.arc(125, 125, 10, 0.5 * Math.PI, 1.5 * Math.PI);
    c.stroke();
    c.beginPath();
    c.arc(175, 125, 10, -0.5 * Math.PI, 0.5 * Math.PI);
    c.stroke();
    c.fillRect(145, 153, 10, 14);
    c.beginPath();
    if (c.roundRect) c.roundRect(131, 166, 38, 10, 3);
    else c.rect(131, 166, 38, 10);
    c.fill();
    c.restore();
  }

  function coupe(c, t, k) {
    disc(c);
    confetti(c, t);
    label(c, k, 0.45);
    cup(c, k);
    volume(c);
  }

  // ---------- Applications : « Écran » ----------

  /*
   * « Zapping » (choisi le 26/11/2026 sur la planche des médaillons, avec l'icône « Écran ») : douze
   * tuiles d'applications posées autour du rond, violettes, bleues et vertes, une sur quatre avec sa
   * lecture. Un cadre vert glisse de l'une à l'autre comme la sélection à la télécommande, et la tuile
   * choisie s'allume ; le seul mouvement est ce glissement, sans pulsation.
   */
  const ZAP_STEP = 1.1;
  const ZAP_MOVE = 0.35;
  const ZAP_COLS = [VIOLET, META, SIGNAL];
  /** Les tuiles de la grille de pas 44 qui tombent entre les rayons 80 et 105, dans l'ordre du tour. */
  const ZAP_RING = (() => {
    const r = [];
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const d = Math.hypot(i, j) * 44;
        if (d > 80 && d < 105) r.push([150 + i * 44, 150 + j * 44]);
      }
    }
    return r.sort((a, b) => Math.atan2(a[1] - 150, a[0] - 150) - Math.atan2(b[1] - 150, b[0] - 150));
  })();

  function roundedRect(c, x, y, w, h, r) {
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
  }

  function zapTile(c, x, y, col, a, glyph) {
    const s = 30;
    c.save();
    c.globalAlpha = a;
    c.fillStyle = rgba(col, 0.88);
    c.beginPath();
    roundedRect(c, x - s / 2, y - s / 2, s, s, s * 0.24);
    if (glyph) {
      c.moveTo(x - s * 0.14, y - s * 0.2);
      c.lineTo(x - s * 0.14, y + s * 0.2);
      c.lineTo(x + s * 0.22, y);
      c.closePath();
    }
    c.fill('evenodd');
    c.restore();
  }

  function zapping(c, t, k) {
    const n = ZAP_RING.length;
    const step = Math.floor(t / ZAP_STEP);
    const u = ease(clamp((t - step * ZAP_STEP) / ZAP_MOVE));
    const to = ((step % n) + n) % n;
    const from = (to + n - 1) % n;
    ZAP_RING.forEach(([x, y], j) => {
      const lit = j === to ? u : j === from ? 1 - u : 0;
      zapTile(c, x, y, ZAP_COLS[j % 3], 0.3 + 0.6 * lit, j % 4 === 1);
    });
    const [x0, y0] = ZAP_RING[from];
    const [x1, y1] = ZAP_RING[to];
    const x = x0 + (x1 - x0) * u;
    const y = y0 + (y1 - y0) * u;
    c.save();
    c.strokeStyle = '#8be23a';
    c.lineWidth = 2.5;
    c.shadowColor = 'rgba(139,226,58,.7)';
    c.shadowBlur = 8 * k;
    c.beginPath();
    roundedRect(c, x - 19, y - 19, 38, 38, 10);
    c.stroke();
    c.restore();
  }

  /*
   * Icône (maquettes validées le 26/11/2026, « Oui, code-la ») : dans le rond commun, un écran au liseré
   * vert signal et ses six tuiles (la première allumée en vert, les autres en sarcelle éteinte), et son pied.
   */
  function screenIcon(c, k) {
    const s = 0.95;
    c.save();
    c.translate(150 - 50 * s, 150 - 50 * s);
    c.scale(s, s);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.save();
    c.shadowColor = 'rgba(139,226,58,.5)';
    c.shadowBlur = 12 * k;
    c.fillStyle = '#081514';
    c.strokeStyle = '#8be23a';
    c.lineWidth = 4;
    c.beginPath();
    roundedRect(c, 6, 14, 88, 60, 8);
    c.fill();
    c.stroke();
    c.restore();
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i === 0 ? '#8be23a' : 'rgba(113,155,155,.55)';
      c.beginPath();
      roundedRect(c, 16 + 24 * (i % 3), 23 + 23 * Math.floor(i / 3), 20, 18, 4);
      c.fill();
    }
    c.strokeStyle = 'rgba(160,190,188,.8)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(38, 86);
    c.lineTo(62, 86);
    c.stroke();
    c.restore();
  }

  function ecran(c, t, k) {
    disc(c);
    zapping(c, t, k);
    label(c, k, 0.45);
    screenIcon(c, k);
    volume(c);
  }

  // ---------- Jeux : « Manette » ----------

  /*
   * La manette seule, en grand sur le disque, bleu nuit au liseré vert signal, et « Combo » derrière elle :
   * un bouton s'enfonce et sa couleur jaillit en ronds, carrés, croix et triangles ; la croix s'incline un
   * bouton sur quatre (04/12/2026). Le corps de la manette ne bouge pas : peint une fois par taille
   * (deux flous), puis reposé à chaque image.
   * Repère de la manette : largeur ± 97, haut des gâchettes à -58, bas des poignées à 64.
   */
  const PAD_VIOLET = [172, 128, 232];
  const PAD_BLEU = [78, 160, 236];
  const PAD_AMBRE = [244, 188, 74];
  const BLANC = [255, 255, 255];
  const NOIR = [0, 0, 0];
  /** Haut, droite, bas, gauche : les quatre boutons de la manette, leurs couleurs et leurs places. */
  const PAD_COLS = [PAD_VIOLET, PAD_BLEU, SIGNAL, PAD_AMBRE];
  const PAD_AT = [[0, -14.5], [14.5, 0], [0, 14.5], [-14.5, 0]];
  const PAD_SCALE = 1.06;

  function padBody(c) {
    c.beginPath();
    c.moveTo(0, -39);
    c.bezierCurveTo(13, -39, 27, -44.5, 46, -44.5);
    c.bezierCurveTo(69, -44.5, 82, -32, 87.5, -12);
    c.bezierCurveTo(93.5, 10, 98.5, 30, 96.5, 45);
    c.bezierCurveTo(94.5, 61, 82, 68, 71, 60.5);
    c.bezierCurveTo(59.5, 52.5, 55, 39, 43, 31);
    c.bezierCurveTo(35, 25.5, 24, 25.5, 0, 25.5);
    c.bezierCurveTo(-24, 25.5, -35, 25.5, -43, 31);
    c.bezierCurveTo(-55, 39, -59.5, 52.5, -71, 60.5);
    c.bezierCurveTo(-82, 68, -94.5, 61, -96.5, 45);
    c.bezierCurveTo(-98.5, 30, -93.5, 10, -87.5, -12);
    c.bezierCurveTo(-82, -32, -69, -44.5, -46, -44.5);
    c.bezierCurveTo(-27, -44.5, -13, -39, 0, -39);
    c.closePath();
  }

  /** Une gâchette d'un seul tenant, qui épouse l'épaule ; `s` : côté (1 ou -1). */
  function padTrigger(c, s) {
    c.beginPath();
    c.moveTo(28.5 * s, -45.6);
    c.bezierCurveTo(40 * s, -48.4, 57 * s, -48.2, 67 * s, -43);
    c.bezierCurveTo(71 * s, -40.8, 74 * s, -38.4, 76 * s, -35.8);
    c.bezierCurveTo(79 * s, -37, 78.4 * s, -40.6, 75 * s, -44.2);
    c.bezierCurveTo(66 * s, -53.4, 52 * s, -56, 40 * s, -55);
    c.bezierCurveTo(31.5 * s, -54.2, 25.4 * s, -49, 28.5 * s, -45.6);
    c.closePath();
  }

  /** La croix : bras de demi-largeur 6,4, de demi-longueur 19, coins adoucis. */
  function padCross(c) {
    const a = 6.4, L = 19, r = 3.2;
    const pts = [[-a, -L], [a, -L], [a, -a], [L, -a], [L, a], [a, a], [a, L], [-a, L], [-a, a], [-L, a], [-L, -a], [-a, -a]];
    c.beginPath();
    c.moveTo(0, -L);
    for (let i = 1; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      const q = pts[(i + 1) % pts.length];
      c.arcTo(p[0], p[1], q[0], q[1], Math.abs(p[0]) === a && Math.abs(p[1]) === a ? 1.4 : r);
    }
    c.closePath();
  }

  function dot(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  function upright(c, y0, y1, ...stops) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([at, col]) => g.addColorStop(at, col));
    return g;
  }

  function glowing(c, color, blur) {
    c.shadowColor = color;
    c.shadowBlur = blur;
  }

  /** Ce qui ne bouge pas : ombre portée, gâchettes, corps, volume et cuvettes. `f` : pixels par unité. */
  function padShell(c, f) {
    c.lineJoin = 'round';
    c.save();
    glowing(c, 'rgba(0,0,0,.65)', 22 * f);
    c.shadowOffsetY = 9 * f;
    c.fillStyle = '#04100e';
    padBody(c);
    c.fill();
    c.restore();
    for (const side of [1, -1]) {
      c.fillStyle = upright(c, -60, -44, [0, '#b6f56b'], [1, '#5fae1e']);
      padTrigger(c, side);
      c.fill();
    }
    c.save();
    glowing(c, 'rgba(139,226,58,.55)', 13 * f);
    c.fillStyle = upright(c, -45, 66, [0, '#2b5751'], [0.45, '#15312d'], [1, '#071412']);
    padBody(c);
    c.fill();
    c.lineWidth = 3.6;
    c.strokeStyle = '#8be23a';
    c.stroke();
    c.restore();
    // Volume : lumière douce sous l'arête du dessus, ombre fondue au bas, reflet sur chaque poignée.
    c.save();
    padBody(c);
    c.clip();
    c.filter = `blur(${(2.4 * f).toFixed(2)}px)`;
    c.lineWidth = 6;
    c.strokeStyle = upright(c, -48, 8, [0, 'rgba(205,255,238,.34)'], [1, 'rgba(255,255,255,0)']);
    c.translate(0, 4.4);
    padBody(c);
    c.stroke();
    c.filter = `blur(${(4.5 * f).toFixed(2)}px)`;
    c.translate(0, -11.4);
    c.strokeStyle = upright(c, 2, 62, [0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.34)']);
    c.lineWidth = 13;
    padBody(c);
    c.stroke();
    c.restore();
    c.save();
    padBody(c);
    c.clip();
    for (const side of [-1, 1]) {
      c.save();
      c.translate(78 * side, 24);
      c.rotate(-0.34 * side);
      c.scale(0.42, 1);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, 'rgba(150,240,200,.20)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      dot(c, 0, 0, 30);
      c.restore();
    }
    c.restore();
    c.fillStyle = 'rgba(0,0,0,.34)';
    for (const x of [-51, 51]) dot(c, x, -13, 23);
  }

  /** Le corps peint à l'avance, par taille ; sa marge garde l'ombre et la lueur entières. */
  const padShells = new Map();
  const PAD_BOX = { x: -130, y: -90, w: 260, h: 200 };

  function padShellImage(f) {
    const key = Math.round(f * 1000);
    let image = padShells.get(key);
    if (image) return image;
    image = document.createElement('canvas');
    image.width = Math.ceil(PAD_BOX.w * f);
    image.height = Math.ceil(PAD_BOX.h * f);
    const c = image.getContext('2d');
    c.setTransform(f, 0, 0, f, -PAD_BOX.x * f, -PAD_BOX.y * f);
    padShell(c, f);
    padShells.set(key, image);
    if (padShells.size > 6) padShells.delete(padShells.keys().next().value);
    return image;
  }

  /** La manette au centre du disque ; `press` : appui de chaque bouton (0 à 1), `dir` : poussée de la croix. */
  function gamepad(c, k, tilt, press, dir) {
    const f = k * PAD_SCALE;
    c.save();
    c.translate(150, 150);
    c.rotate(tilt);
    c.scale(PAD_SCALE, PAD_SCALE);
    c.translate(0, -3.5);
    const shell = padShellImage(f);
    c.drawImage(shell, PAD_BOX.x, PAD_BOX.y, shell.width / f, shell.height / f);
    c.lineJoin = 'round';
    c.save();
    c.translate(-51 + dir[0] * 1.6, -13 + dir[1] * 1.6);
    c.save();
    glowing(c, 'rgba(0,0,0,.5)', 4 * f);
    c.shadowOffsetY = 2.2 * f;
    c.fillStyle = upright(c, -19, 19, [0, '#f2fbf7'], [1, '#9fc2b8']);
    padCross(c);
    c.fill();
    c.restore();
    const force = Math.max(Math.abs(dir[0]), Math.abs(dir[1]));
    if (force > 0.05) {
      c.save();
      padCross(c);
      c.clip();
      const g = c.createRadialGradient(dir[0] * 17, dir[1] * 17, 0, dir[0] * 17, dir[1] * 17, 17);
      g.addColorStop(0, rgba(SIGNAL, force));
      g.addColorStop(1, rgba(SIGNAL, 0));
      c.fillStyle = g;
      c.fillRect(-20, -20, 40, 40);
      c.restore();
    }
    c.fillStyle = 'rgba(0,0,0,.18)';
    dot(c, 0, 0, 3.6);
    c.restore();
    PAD_AT.forEach(([x, y], i) => {
      const p = press[i];
      const base = mix(PAD_COLS[i], mix(PAD_COLS[i], BLANC, 0.45), p);
      c.save();
      c.translate(51 + x, -13 + y + p * 1.4);
      c.fillStyle = 'rgba(0,0,0,.35)';
      dot(c, 0, 0.4, 8.6);
      const r = 7.7 - p * 0.7;
      const g = c.createRadialGradient(-2.4, -3, 0.5, 0, 0, r * 1.25);
      g.addColorStop(0, rgba(mix(base, BLANC, 0.55), 1));
      g.addColorStop(0.5, rgba(base, 1));
      g.addColorStop(1, rgba(mix(base, NOIR, 0.38), 1));
      c.fillStyle = g;
      if (p > 0.02) glowing(c, rgba(PAD_COLS[i], p), 12 * f);
      dot(c, 0, 0, r);
      c.restore();
    });
    // Les deux sticks.
    for (const x of [-21, 21]) {
      c.fillStyle = 'rgba(0,0,0,.42)';
      dot(c, x, 8, 12.4);
      c.save();
      c.translate(x, 8);
      glowing(c, 'rgba(0,0,0,.55)', 4 * f);
      c.shadowOffsetY = 2 * f;
      c.fillStyle = upright(c, -9.5, 9.5, [0, '#4a7169'], [1, '#12241f']);
      dot(c, 0, 0, 9.6);
      c.shadowColor = 'transparent';
      c.lineWidth = 1.3;
      c.strokeStyle = upright(c, -9.6, 9.6, [0, 'rgba(235,255,247,.55)'], [0.6, 'rgba(235,255,247,.08)'], [1, 'rgba(235,255,247,0)']);
      c.beginPath();
      c.arc(0, 0, 8.9, 0, TAU);
      c.stroke();
      c.fillStyle = upright(c, -6, 6, [0, 'rgba(0,0,0,.45)'], [1, 'rgba(255,255,255,.14)']);
      dot(c, 0, 0, 5.6);
      c.restore();
    }
    // Les deux petits boutons et le voyant central.
    c.fillStyle = '#9fc2b8';
    for (const x of [-10, 10]) {
      c.beginPath();
      roundedRect(c, x - 4.8, -27.4, 9.6, 4.8, 2.4);
      c.fill();
    }
    c.save();
    glowing(c, 'rgba(53,220,200,.9)', 8 * f);
    c.fillStyle = '#35d9c8';
    dot(c, 0, -11, 3.3);
    c.restore();
    c.restore();
  }

  /** Une des quatre formes lancées par un bouton : rond, carré, croix, triangle. */
  function spark(c, x, y, rot, shape, r, col, a) {
    if (a <= 0.01) return;
    c.save();
    c.globalAlpha = a;
    c.translate(x, y);
    c.rotate(rot);
    c.lineJoin = 'round';
    c.beginPath();
    if (shape === 0) c.arc(0, 0, r, 0, TAU);
    else if (shape === 1) roundedRect(c, -r * 0.9, -r * 0.9, r * 1.8, r * 1.8, r * 0.42);
    else if (shape === 2) {
      roundedRect(c, -r, -r * 0.36, r * 2, r * 0.72, r * 0.36);
      roundedRect(c, -r * 0.36, -r, r * 0.72, r * 2, r * 0.36);
    } else {
      c.moveTo(0, -r * 1.15);
      c.lineTo(r * 1.05, r * 0.75);
      c.lineTo(-r * 1.05, r * 0.75);
      c.closePath();
    }
    c.lineWidth = Math.max(2, r * 0.34);
    c.strokeStyle = '#0a1a19';
    c.stroke();
    c.fillStyle = upright(c, -r, r, [0, rgba(mix(col, BLANC, 0.3), 1)], [1, rgba(mix(col, NOIR, 0.14), 1)]);
    c.fill();
    c.restore();
  }

  const COMBO_STEP = 0.48;
  const COMBO_ORDER = [2, 1, 0, 3, 1, 2, 3, 0];
  const COMBO_LIFE = 3.2;
  const pushed = (age) => (age < 0 || age > 0.34 ? 0 : Math.sin((Math.PI * age) / 0.34));

  function jeux(c, t, k) {
    disc(c);
    const step = Math.floor(t / COMBO_STEP);
    const press = [0, 0, 0, 0];
    for (let n = step - 7; n <= step; n++) {
      const age = t - n * COMBO_STEP;
      const b = COMBO_ORDER[((n % 8) + 8) % 8];
      press[b] = Math.max(press[b], pushed(age));
      const life = age / COMBO_LIFE;
      if (life >= 1) continue;
      for (let j = 0; j < 4; j++) {
        const a = n * 2.39996 + j * (TAU / 4) + seed(n, j) * 0.9;
        const r = 66 + 70 * (1 - Math.pow(1 - life, 1.8));
        const x = 150 + r * Math.cos(a), y = 150 + r * Math.sin(a) * 0.98;
        const size = (7 + 5.5 * seed(n, j + 7)) * (0.55 + 0.45 * clamp(life * 4));
        // La forme s'efface avant de toucher l'anneau.
        const edge = clamp((141 - Math.hypot(x - 150, y - 150) - size) / 11);
        spark(c, x, y, a + age * (seed(n, j + 3) - 0.5) * 4, b, size, PAD_COLS[b], clamp(life * 9) * (1 - clamp((life - 0.7) / 0.3)) * edge);
      }
    }
    const turn = Math.floor(t / (COMBO_STEP * 4));
    const push = pushed((t - turn * COMBO_STEP * 4) * 0.5);
    const dir = [[-1, 0], [0, -1], [1, 0], [0, 1]][((turn % 4) + 4) % 4].map((v) => v * push);
    gamepad(c, k, 0.035 * Math.sin(t * 0.9), press, dir);
    volume(c);
  }

  /** Les intérieurs, et l'instant de leur première image (la plus parlante, montrée à l'arrêt). */
  const KINDS = {
    'juke-box': { draw: onde, t0: 1.1 },
    communaute: { draw: montee, t0: 4 },
    arene: { draw: coupe, t0: 4 },
    collections: { draw: eclat, t0: 1.6 },
    applications: { draw: ecran, t0: 1.6 },
    jeux: { draw: jeux, t0: 2.1 },
  };

  /*
   * Intérieurs fixes, rendus en images par le générateur (medaillons.cjs) sous le même anneau :
   *   vierge : le disque seul, fond du médaillon par défaut de la roue ; le nom, l'initiale ou un logo
   *            qui n'est pas un médaillon s'y posent (04/12/2026, à la place d'un disque en CSS) ;
   *   ajout  : « Ajouter une table », le plus vert signal dans le rond commun.
   */
  const STILLS = {
    vierge: (c) => {
      disc(c);
      volume(c);
    },
    ajout: (c, t, k) => {
      disc(c);
      label(c, k, 0.45);
      c.save();
      c.strokeStyle = '#8be23a';
      c.lineWidth = 13;
      c.lineCap = 'round';
      c.shadowColor = 'rgba(139,226,58,.6)';
      c.shadowBlur = 12 * k;
      c.beginPath();
      c.moveTo(121, 150);
      c.lineTo(179, 150);
      c.moveTo(150, 121);
      c.lineTo(150, 179);
      c.stroke();
      c.restore();
      volume(c);
    },
  };

  /** Un intérieur dans un carré de px × px (le disque de rayon 147 le remplit). */
  function paint(kind, c, px, t = KINDS[kind]?.t0 ?? 0) {
    const k = px / 294;
    c.save();
    c.setTransform(k, 0, 0, k, -3 * k, -3 * k);
    (STILLS[kind] ?? KINDS[kind].draw)(c, t, k);
    c.restore();
  }

  // ---------- Fils d'Onde sur une zone, barre de progression ----------

  /*
   * Lueurs jamais coupées (13/11/2026, la barre du Juke-box sur le PinCab : le halo du fil s'arrêtait
   * net au bord de son canevas, un rectangle sombre autour de l'onde). Règle de ce module : un flou de
   * `b` pixels CSS (shadowBlur multiplié par la densité de pixels, sinon il change d'un écran à
   * l'autre) s'étend jusqu'à 1,5 b ; tout ce qui est dessiné, lueur comprise, reste à cette distance du
   * bord. Les canevas débordent de leur élément pour la donner, et l'amplitude est plafonnée par elle.
   * Preuve : medaillons-vivants-chromium.test.ts (aucun pixel allumé au bord d'un canevas).
   */
  const reach = (blur) => 1.5 * blur;

  /** Fils de bord à bord, centrés sur la hauteur de `anchor` (le médaillon, la pochette). */
  function drawWaves(c, W, H, t, opts, geo) {
    const s = geo.unit;
    const k = opts.canvas.width / W;
    const y0 = geo.y;
    // Place laissée à la lueur de l'étincelle (la plus large) au-dessus et au-dessous des fils.
    const room = reach(12 * s) + 2.6 * s;
    const A = Math.min(geo.amp * (opts.playing() ? 0.85 : 0.07), Math.max(0, Math.min(y0, H - y0) - room));
    const tt = opts.playing() ? t : t * 0.25;
    const Y = (o, u, off) => y0 + A * (o.A / 66) * Math.pow(Math.sin(Math.PI * u), 1.1) * Math.sin(TAU * o.cyc * u - o.w * tt + o.ph + off);
    for (const o of WAVE_THREADS) {
      const mid = (o.n - 1) / 2;
      for (let j = 0; j < o.n; j++) {
        const off = (j - mid) * 0.3;
        c.save();
        c.lineCap = 'round';
        c.lineWidth = o.lw * s * (j === mid ? 1.5 : 1);
        c.strokeStyle = rgba(o.col, o.a * opts.alpha * (j === mid ? 1 : 0.5));
        if (o.glow) {
          c.shadowColor = 'rgba(139,226,58,.7)';
          c.shadowBlur = 8 * s * k;
        }
        c.beginPath();
        for (let i = 0; i <= 200; i++) {
          const u = i / 200;
          const y = Y(o, u, off);
          if (i) c.lineTo(W * u, y);
          else c.moveTo(0, y);
        }
        c.stroke();
        c.restore();
      }
    }
    if (opts.playing()) {
      const u = ease(frac(t / 4.2));
      c.save();
      c.globalAlpha = Math.sin(Math.PI * u) * opts.alpha;
      c.fillStyle = '#fff';
      c.shadowColor = '#e9ffd2';
      c.shadowBlur = 12 * s * k;
      c.beginPath();
      c.arc(W * u, Y(WAVE_THREADS[2], u, 0), 2.6 * s, 0, TAU);
      c.fill();
      c.restore();
    }
  }
  const WAVE_THREADS = [
    { col: VIOLET, A: 41, cyc: 4, w: -1.25, ph: 1.2, n: 3, lw: 1, a: 0.42 },
    { col: TEAL, A: 51, cyc: 3.1, w: 1, ph: 2.6, n: 3, lw: 1, a: 0.48 },
    { col: SIGNAL, A: 66, cyc: 2.4, w: 1.65, ph: 0, n: 1, lw: 2, a: 0.85, glow: true },
  ];

  /** La barre de progression en fil vert : ondulée sur la part jouée, plate ensuite, l'étincelle en tête. */
  /*
   * Le canevas de la barre déborde d'elle (jukebox.css, .jb-fil-trace) : 32 unités de chaque côté et
   * 64 de haut, soit 16 s de marge pour s = H / 32. Lueur du fil : 3,6 s d'amplitude + 0,9 s de trait
   * + reach(5 s) = 12 s ; étincelle : reach(8 s) + 2,6 s = 14,6 s. Les deux tiennent dans 16 s.
   */
  const TRACK_PAD = 16;

  function drawTrack(c, W, H, t, opts) {
    const fill = opts.bar.querySelector(':scope > span');
    const p = clamp((parseFloat(fill?.style.width) || 0) / 100);
    const playing = opts.playing();
    const s = H / 32;
    const k = opts.canvas.width / W;
    const y = H / 2;
    const x0 = TRACK_PAD * s;
    const x1 = W - TRACK_PAD * s;
    const xp = x0 + (x1 - x0) * p;
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(230,240,236,.18)';
    c.lineWidth = 1.6 * s;
    c.beginPath();
    c.moveTo(xp, y);
    c.lineTo(x1, y);
    c.stroke();
    if (xp > x0 + s) {
      c.strokeStyle = '#8be23a';
      c.lineWidth = 1.8 * s;
      if (playing) {
        c.shadowColor = 'rgba(139,226,58,.8)';
        c.shadowBlur = 5 * s * k;
      }
      const amp = (playing ? 3.6 : 0) * s;
      c.beginPath();
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        const x = x0 + (xp - x0) * u;
        const yy = y + amp * Math.sin(Math.PI * u) * Math.sin(TAU * 2.2 * u - 2 * t);
        if (i) c.lineTo(x, yy);
        else c.moveTo(x, yy);
      }
      c.stroke();
    }
    c.restore();
    c.save();
    if (playing) {
      c.fillStyle = '#fff';
      c.shadowColor = '#e9ffd2';
      c.shadowBlur = 8 * s * k;
      c.beginPath();
      c.arc(xp, y, 2.6 * s, 0, TAU);
      c.fill();
    } else {
      c.fillStyle = 'rgba(139,226,58,.75)';
      c.beginPath();
      c.arc(xp, y, 2.2 * s, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  // ---------- Boucle ----------

  const entries = new Set();
  const quiet = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  let frame;

  /** Le canevas à la taille affichée (pixels de l'écran, plafonnés) ; false s'il n'est pas affiché. */
  function fit(e) {
    const cv = e.canvas;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return false;
    const pw = Math.min(e.max ?? 4096, Math.round(w * DPR()));
    const ph = Math.round((pw * h) / w);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
      e.drawnAt = undefined;
      e.geo = undefined;
    }
    return true;
  }

  function render(e, t) {
    if (!e.ctx || !fit(e)) return;
    const c = e.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, e.canvas.width, e.canvas.height);
    if (e.kind) paint(e.kind, c, e.canvas.width, t);
    else {
      const w = e.canvas.clientWidth;
      c.setTransform(e.canvas.width / w, 0, 0, e.canvas.width / w, 0, 0);
      // Position remesurée chaque seconde (disposition qui change, cinématique d'entrée).
      const now = performance.now();
      if (e.measure && (!e.geo || now - (e.geoAt ?? 0) > 1000)) {
        e.geo = e.measure();
        e.geoAt = now;
      }
      if (e.measure && !e.geo) return;
      e.draw(c, w, e.canvas.clientHeight, t, e, e.geo);
    }
  }

  /**
   * Une image de chaque canevas suivi. La boucle ne tourne que tant qu'il y a quelque chose à faire
   * (un médaillon vivant, une première image à poser, un canevas sorti à oublier) : figée, elle
   * réveillait la page à chaque image pour rien. Elle repart par wake (revive à chaque état de la
   * roue, track, taille ou visibilité changées).
   */
  function tick(now) {
    frame = undefined;
    const still = quiet() || document.hidden;
    let busy = false;
    for (const e of entries) {
      // Hors de la page : oublié au bout de 10 s (l'affiche ou l'écran gardés en mémoire le réveillent, revive).
      if (!e.canvas.isConnected) {
        e.goneSince ??= now;
        if (now - e.goneSince > 10_000) entries.delete(e);
        else busy = true;
        e.drawnAt = undefined;
        continue;
      }
      e.goneSince = undefined;
      const live = !still && e.live();
      if (live) {
        // L'animation part de la première image à l'instant où elle commence (médaillon arrivé au centre).
        if (e.drawnAt !== 'live') e.since = now;
        render(e, (e.t0 ?? 0) + (now - e.since) / 1000);
        e.drawnAt = 'live';
        busy = true;
      } else if (e.drawnAt !== 'still') {
        // Première image, dessinée une fois (et à nouveau si la taille change).
        render(e, e.t0 ?? 0);
        if (e.canvas.width) e.drawnAt = 'still';
        else busy = true;
      }
    }
    if (busy) frame = requestAnimationFrame(tick);
  }

  /** Relance la boucle si elle est arrêtée et qu'il reste des canevas suivis. */
  function wake() {
    if (!frame && entries.size && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
  }

  function track(e) {
    e.canvas.medaillon = e;
    entries.add(e);
    wake();
    return e.canvas;
  }

  function canvas(className) {
    const cv = document.createElement('canvas');
    cv.className = className;
    cv.setAttribute('aria-hidden', 'true');
    return cv;
  }

  /** Dans la roue : le médaillon du centre s'anime ; tous au réglage « Logos animés : tous ». */
  function liveInWheel(cv) {
    const item = cv.closest('.wheel-item');
    if (!item) return false;
    if (item.classList.contains('center')) return true;
    const stage = cv.closest('.wheel-stage');
    return Boolean(stage) && !stage.classList.contains('logos-fixes');
  }

  /**
   * Place de la roue : le canevas (dans le trou), puis l'anneau chromé en image (img.wheel-img), qui
   * le couvre. Le halo vert et le cercle lumineux de la roue se calent sur l'anneau, comme avant.
   */
  function wheelNodes(kind, alt) {
    const cv = canvas('wheel-vivant');
    const ctx = cv.getContext?.('2d');
    if (ctx) track({ canvas: cv, ctx, kind, t0: KINDS[kind].t0, max: 640, live: () => liveInWheel(cv) });
    const img = document.createElement('img');
    img.className = 'wheel-img';
    img.src = 'medaillons/contour-512.webp';
    img.alt = alt;
    img.draggable = false;
    return [cv, img];
  }

  /** Médaillon complet hors de la roue (affiche du fronton), toujours vivant. */
  function medallion(kind, className) {
    const box = document.createElement('div');
    box.className = `medaillon-vivant ${className}`.trim();
    box.setAttribute('aria-hidden', 'true');
    const cv = canvas('medaillon-vivant-fond');
    const ctx = cv.getContext?.('2d');
    if (ctx) track({ canvas: cv, ctx, kind, t0: KINDS[kind].t0, max: 1024, live: () => true });
    const img = document.createElement('img');
    img.className = 'medaillon-vivant-anneau';
    img.src = 'medaillons/contour.png';
    img.alt = '';
    img.draggable = false;
    box.append(cv, img);
    return box;
  }

  /**
   * Fils d'Onde sur tout le canevas, centrés sur la hauteur de `anchor` ; `opts.playing()` : en
   * lecture (fils déployés, étincelle), sinon presque à plat. `opts.alpha` : intensité.
   */
  function waves(cv, anchor, opts = {}) {
    const ctx = cv.getContext?.('2d');
    if (!ctx) return cv;
    const playing = opts.playing ?? (() => true);
    const e = {
      canvas: cv,
      ctx,
      draw: drawWaves,
      alpha: opts.alpha ?? 1,
      playing,
      t0: 1,
      live: () => true,
      // Mesure dans le repère de la page (offsetTop), pas de l'écran : le plateau de la borne est
      // tourné, et getBoundingClientRect y donnait une largeur pour une hauteur. Rien tant que le
      // médaillon n'a pas de taille (écran pas encore disposé).
      measure: () => {
        const root = cv.offsetParent;
        if (!root || !anchor.offsetHeight) return undefined;
        let y = 0;
        let n = anchor;
        while (n && n !== root) {
          y += n.offsetTop;
          n = n.offsetParent;
        }
        if (n !== root) return undefined;
        y += anchor.offsetHeight / 2 - cv.offsetTop;
        return { y, amp: (opts.amp ?? 0.62) * anchor.offsetHeight, unit: cv.clientWidth / (opts.reference ?? 560) };
      },
    };
    return track(e);
  }

  /** Barre de progression (.jb-progress, sa part jouée en largeur %) redessinée en fil vert. */
  function trackBar(cv, bar, playing) {
    const ctx = cv.getContext?.('2d');
    if (!ctx) return cv;
    // Toujours redessinée : même en pause, la barre suit un déplacement dans le morceau.
    return track({ canvas: cv, ctx, draw: drawTrack, bar, playing, t0: 0, live: () => true });
  }

  /**
   * Canevas d'un nœud gardé en mémoire et remis à l'écran (affiche, écran du Juke-box, roue) : ils
   * reprennent leur animation, même oubliés après 10 s hors de la page.
   */
  function revive(root) {
    if (!root?.querySelectorAll) return;
    for (const cv of root.querySelectorAll('canvas')) {
      const e = cv.medaillon;
      if (!e) continue;
      e.goneSince = undefined;
      e.geo = undefined;
      entries.add(e);
    }
    // Rappelé à chaque état de la roue : un médaillon arrivé au centre (ou qui l'a quitté) est revu
    // à l'image suivante, même si la boucle s'était arrêtée faute de mouvement.
    wake();
  }

  // Taille changée (écran pivoté, fenêtre redimensionnée) : les positions des fils sont remesurées.
  window.addEventListener?.('resize', () => {
    for (const e of entries) {
      e.geo = undefined;
      e.drawnAt = undefined;
    }
    wake();
  });
  document.addEventListener?.('visibilitychange', () => {
    for (const e of entries) e.drawnAt = undefined;
    wake();
  });

  window.CyberMedaillons = { wheelNodes, medallion, waves, track: trackBar, revive, paint, HOLE, kinds: Object.keys(KINDS) };
})();
