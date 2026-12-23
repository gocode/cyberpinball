// Grille du fronton (packages/core/src/grillefronton.ts, app/src/grille-fronton.ts) : le panneau des
// haut-parleurs d'un vrai flipper, dessiné dans le noir de part et d'autre du DMD au bas du fronton.
//
// Le dessin est celui des maquettes validées (tour 3),
// repris tel quel : mêmes calculs au pixel, mêmes couleurs de la table dans la lumière des LED et dans
// les reflets du cerclage. Seuls changent les LED en anneau, qui suivent maintenant le contour de chaque
// forme (cercle, hippodrome, rectangle arrondi, ensemble des ouïes) : un anneau rond dans un haut-parleur
// carré n'a pas de sens (décision du 20/12/2026). La matrice, elle, occupe toute la forme.
//
// Le calcul coûte de l'ordre d'une demi-seconde : il tourne dans un worker (ce même fichier, comme
// guide-calage.js) pour ne jamais figer le fronton, et chaque rendu est gardé pour revenir vite à une
// table déjà vue. La table montrée change vite à la roue : on attend qu'elle se pose.
//
// LED animées (21/12/2026) : le worker rend le panneau LED éteintes, et pour chaque haut-parleur la part
// de lumière que la grille laisse passer en chaque pixel (un masque) et la place de chaque LED. La page
// recompose la lumière à chaque image des bandes virtuelles (app/src/grille-fronton-leds.ts) : un halo
// par LED, découpé par le masque, puis la diffusion. Sans image reçue : les couleurs de la table, fixes.
// Le DMD n'a plus de cadre : il occupe sa place, les haut-parleurs se partagent le reste.
//
// API (page) : CyberFrontGrille.create(parent) → { update(view), leds(frame), destroy() } ; view :
// FrontGrilleView, ou undefined (rien de dessiné) ; frame : GrilleLedFrame. Le canevas se pose au début
// de parent (#zones) : les zones passent devant.
'use strict';

/* global OffscreenCanvas */

const FRONT_GRILLE_FALLBACK = ['#1fb5ad', '#8be23a', '#0b3d4a'];

/**
 * Dessine la grille LED éteintes sur canvas (OffscreenCanvas), aux dimensions du canevas : il couvre
 * view.band. Rend la lumière à composer : { bloom, bandY, bandH, regions: [{ side, x, y, w, h,
 * mask (ImageData : alpha = part de la lumière transmise), leds: [{ x, y, sc, sh, I, col, f | u, v }] }] }.
 */
function paintFrontGrille(canvas, view) {
  const SHAPES = { round: 'rond2', oval: 'ovale', rect: 'rect', slots: 'ouies', flat: 'plat' };
  const MATERIALS = { metal: 'metal', cloth: 'tissu', honeycomb: 'nid' };
  const LEDS = { none: 'aucune', ring: 'anneau', matrix: 'matrice' };
  const P = { forme: SHAPES[view.shape] ?? 'rond2', matiere: MATERIALS[view.material] ?? 'metal' };
  // Fond (tour 4) : la matière et sa couleur, réglées à part. Ancien réglage unique : black, carbon, colors.
  const backMaterial = view.backMaterial ?? ({ carbon: 'carbon', colors: 'lacquer' })[view.back] ?? 'brushed';
  const backColor = view.backColor ?? (view.back === 'colors' ? 'table' : 'natural');
  // Backglass plein écran sous les haut-parleurs : le panneau est transparent, la grille se pose dessus.
  const under = view.backglass === 'under';
  // (behind : le backglass est aussi plein écran, mais le panneau reste opaque par-dessus, comme au-dessus.)
  // Backglass aux proportions d'origine : le canevas couvre aussi le haut de l'écran (view.area), où le
  // panneau continue autour de l'image, sans ombre ni filet à la limite de la bande.
  const area = view.area ?? view.band;
  const LED = P.forme === 'plat' ? 'aucune' : LEDS[view.leds] ?? 'anneau';
  const colors = view.colors ?? [];
  const TABLE = { a: colors[0] ?? FRONT_GRILLE_FALLBACK[0], b: colors[1] ?? colors[0] ?? FRONT_GRILLE_FALLBACK[1], c: colors[2] ?? colors[0] ?? FRONT_GRILLE_FALLBACK[2] };
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const makeCanvas = (w, h) => new OffscreenCanvas(w, h);

  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // ---------------------------------------------------------------- géométrie (pixels du canevas)
  const bandY = Math.round(((view.band.y - area.y) / area.height) * H);
  const bandH = H - bandY;
  const dmdX = Math.round(((view.dmd.x - area.x) / area.width) * W);
  const dmdW = Math.round((view.dmd.width / area.width) * W);
  // Plus de cadre autour du DMD (retour d'essai, 21/12/2026) : les haut-parleurs prennent tout le côté.
  const leftW = dmdX, rightW = W - (dmdX + dmdW);
  const sideW = Math.min(leftW, rightW);
  // Les LED sont derrière la grille ; seule une légère diffusion (bloom) déborde. Un flou de b s'étend
  // jusqu'à 1,5 b : le haut-parleur est dimensionné pour que diffusion et ombre portée restent dans la bande.
  const bloom = Math.max(4, Math.round(bandH * 0.03));
  const bezelW = P.forme === 'ouies' ? 0 : Math.max(6, Math.round(bandH * 0.038));
  const shadowW = Math.max(4, Math.round(bandH * 0.03));
  const reach = Math.max(bloom * 1.5, shadowW) + 4;
  const R = Math.floor(Math.min(sideW * 0.4, bandH / 2 - reach - bezelW));
  // Trous plus grands et mieux découpés : à 1080 lignes, des trous de 1,6 px se fondaient en gris (retour
  // d'essai, 21/12/2026 : « la définition est assez mauvaise »). 9 échantillons par pixel au bord des trous.
  const pitch = Math.max(5, bandH * 0.027);
  const holeR = pitch * 0.36;
  // Densité des LED : l'écart entre deux LED de l'anneau (en hauteur de bande), les LED d'un diamètre de matrice.
  const DENSITY = { sparse: { ring: 0.085, matrix: 10 }, dense: { ring: 0.056, matrix: 15 }, max: { ring: 0.038, matrix: 22 } }[view.ledDensity] ?? { ring: 0.056, matrix: 15 };
  const ringK = DENSITY.ring / 0.085;
  const ledCore = bandH * 0.017 * ringK ** 0.4, ledHalo = bandH * 0.07 * ringK ** 0.5;

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // ---------------------------------------------------------------- panneau
  // Maquettes du tour 4 (2e rendu : brossé
  // horizontal, uni, référence de luminosité mesurée) : la matière en noir,
  // puis la couleur, qui remplace le noir en gardant le relief de la matière. Brossé et carbone naturels
  // sont les fonds de la phase 1 au pixel près ; laqué aux couleurs de la table, l'ancien fond « couleurs ».
  // Le panneau couvre tout le canevas : la bande, et au-dessus d'elle quand le canevas y monte (area).
  function drawPanel() {
    if (under) return;
    const U = bandH;
    ctx.save();
    if (backMaterial === 'carbon') {
      const s = Math.max(8, Math.round(U * 0.035));
      const t = makeCanvas(s * 2, s * 2);
      const tc = t.getContext('2d');
      tc.fillStyle = '#0d1012'; tc.fillRect(0, 0, s * 2, s * 2);
      tc.fillStyle = '#1b1f23';
      tc.fillRect(0, 0, s, s / 2); tc.fillRect(s, s, s, s / 2);
      tc.fillStyle = '#15181b';
      tc.fillRect(s, 0, s / 2, s); tc.fillRect(0, s, s / 2, s);
      ctx.fillStyle = ctx.createPattern(t, 'repeat');
      ctx.fillRect(0, 0, W, H);
    } else if (backMaterial === 'lacquer') {
      ctx.fillStyle = '#08070f';
      ctx.fillRect(0, 0, W, H);
    } else if (backMaterial === 'plain') {
      ctx.fillStyle = '#0b0d0f';
      ctx.fillRect(0, 0, W, H);
    } else if (backMaterial === 'brushed-h') {
      ctx.fillStyle = '#0a0d0e';
      ctx.fillRect(0, 0, W, H);
      // Stries de 1 px, de longueurs inégales ; leur nombre suit la hauteur peinte (400 pour la bande).
      const n = Math.round((400 * H) / U);
      for (let i = 0; i < n; i++) {
        const len = W * (0.08 + rnd() * 0.5);
        const x = rnd() * W - len * 0.3;
        const y = rnd() * H;
        ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.03})`;
        ctx.fillRect(x, y, len, 1);
      }
    } else {
      ctx.fillStyle = '#0a0d0e';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(255,255,255,${rnd() * 0.025})`;
        ctx.fillRect(rnd() * W, 0, 1, H);
      }
    }

    // La couleur : en proportion de la luminosité de chaque pixel (relief gardé). Une case du nuancier
    // est la couleur moyenne du panneau telle quelle (FRONT_GRILLE_TINTS, déjà sombre et sourde) ; le
    // noir pur (#000000) efface tout, relief compris.
    if (backColor !== 'natural') {
      // Couleurs de la table : table.c à gauche, noir au centre, table.a à droite ; une teinte fixe : uniforme.
      const base = [8 / 255, 7 / 255, 15 / 255];
      const cl = backColor === 'table' ? null : hexToRgb(backColor);
      const left = hexToRgb(TABLE.c), right = hexToRgb(TABLE.a);
      const img = ctx.getImageData(0, 0, W, H);
      const d = img.data;
      // Luminosité moyenne de la matière peinte : la référence du relief, juste à toute taille.
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      const L0 = Math.max(0.001, sum / (W * H) / 765);
      const row = new Array(W);
      for (let x = 0; x < W; x++) {
        if (cl) { row[x] = cl; continue; }
        const u = (x + 0.5) / W;
        row[x] = u < 0.5 ? base.map((v, k) => v + (left[k] - v) * 0.55 * (1 - u * 2)) : base.map((v, k) => v + (right[k] - v) * 0.45 * (u * 2 - 1));
      }
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const m = (d[i] + d[i + 1] + d[i + 2]) / 765 / L0;
          const c = row[x];
          d[i] = Math.min(255, Math.round(c[0] * m * 255));
          d[i + 1] = Math.min(255, Math.round(c[1] * m * 255));
          d[i + 2] = Math.min(255, Math.round(c[2] * m * 255));
        }
      }
      ctx.putImageData(img, 0, 0);
    }

    // Le laqué : le bas plus sombre et un reflet large et doux.
    if (backMaterial === 'lacquer') {
      const v = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.3)');
      ctx.fillStyle = v;
      ctx.fillRect(0, bandY, W, bandH);
      const ry = bandY + bandH - U * 0.8;
      const r = ctx.createLinearGradient(0, ry, 0, ry + U * 0.28);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.45, 'rgba(255,255,255,0.035)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = r;
      ctx.fillRect(0, ry, W, U * 0.28);
    }

    // Ombre portée du fronton sur le panneau, et filet du haut (pas quand le panneau continue au-dessus).
    if (bandY === 0) {
      const sh = ctx.createLinearGradient(0, bandY, 0, bandY + bandH * 0.25);
      sh.addColorStop(0, 'rgba(0,0,0,0.55)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, bandY, W, bandH * 0.25);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(0, bandY, W, 1);
    }
    ctx.restore();
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  // ---------------------------------------------------------------- haut-parleurs (rendu au pixel)
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // Les fortes intensités tirent vers le blanc sans écrêter (comme une LED vue de face).
  const soft = (x) => (x <= 0.85 ? Math.max(0, x) : 0.85 + 0.15 * (1 - Math.exp(-(x - 0.85) / 0.15)));
  const finish = (c) => { const ex = Math.max(0, Math.max(c[0], c[1], c[2]) - 1) * 0.35; return c.map((v) => Math.round(255 * soft(v + ex))); };
  const COL = { a: rgb(TABLE.a), b: rgb(TABLE.b), c: rgb(TABLE.c) };
  const LIGHT = (() => { const v = [-0.42, -0.72, 0.55]; const n = Math.hypot(...v); return v.map((c) => c / n); })();
  const SUB = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  const SUB9 = [1, 3, 5].flatMap((a) => [1, 3, 5].map((b) => [a / 6, b / 6]));

  function geom(cx, cy) {
    const f = P.forme;
    const g = { cx, cy, kind: 'circle', rx: R, ry: R };
    if (f === 'ovale') {
      g.kind = 'stade';
      g.rx = Math.min(sideW / 2 - reach - bezelW, R * 1.5);
    } else if (f === 'rect' || f === 'ouies') {
      g.kind = 'rect';
      g.w = Math.min(sideW - (reach + bezelW) * 2, R * (f === 'ouies' ? 3 : 2.4));
      g.h = R * 2;
      g.rr = R * 0.22;
      g.rx = g.w / 2;
    }
    // Le haut-parleur derrière : ovale sous la grille ovale, rond partout ailleurs.
    g.spk = f === 'ovale' ? { rx: g.rx * 0.97, ry: g.ry * 0.97 } : { rx: R * (f === 'rond2' ? 0.97 : 0.93), ry: R * (f === 'rond2' ? 0.97 : 0.93) };
    g.coax = f === 'rond2' || f === 'ovale';
    g.spkP = f === 'ovale' ? 2.6 : 2;
    if (f === 'ouies') {
      const n = 9;
      g.slots = [];
      const sw = g.w / (n * 1.6), gap = (g.w - n * sw) / (n - 1);
      for (let i = 0; i < n; i++) {
        const h = g.h * (0.62 + 0.38 * Math.sin((Math.PI * (i + 0.5)) / n));
        g.slots.push({ x: cx - g.w / 2 + i * (sw + gap) + sw / 2, hl: h / 2, r: sw / 2 });
      }
      g.slotStep = sw + gap;
    }
    return g;
  }

  function sdShape(g, x, y) {
    const dx = x - g.cx, dy = y - g.cy;
    if (g.kind === 'circle') return Math.hypot(dx, dy) - g.rx;
    if (g.kind === 'stade') return Math.hypot(Math.max(Math.abs(dx) - (g.rx - g.ry), 0), dy) - g.ry;
    const qx = Math.abs(dx) - g.w / 2 + g.rr, qy = Math.abs(dy) - g.h / 2 + g.rr;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - g.rr;
  }

  function sdSlots(g, x, y) {
    const s0 = g.slots[0];
    const k = Math.round((x - s0.x) / g.slotStep);
    let best = 1e9;
    for (let i = k - 1; i <= k + 1; i++) {
      const s = g.slots[i];
      if (!s) continue;
      const dy = Math.max(Math.abs(y - g.cy) - (s.hl - s.r), 0);
      best = Math.min(best, Math.hypot(x - s.x, dy) - s.r);
    }
    return best;
  }

  /**
   * Le contour suivi par l'anneau, en retrait du bord de la grille : un rectangle arrondi de
   * demi-largeur hw, demi-hauteur hh et rayon r, ce qui couvre le cercle (hw = hh = r), l'hippodrome
   * (hh = r) et le rectangle arrondi. Rend la longueur et le point à l'abscisse s (départ en haut au
   * centre, sens horaire).
   */
  function ringPath(g) {
    let hw, hh, r;
    if (g.kind === 'circle') { hw = hh = r = R * 0.9; }
    else if (g.kind === 'stade') { hh = r = g.ry * 0.9; hw = g.rx - g.ry + r; }
    else if (P.forme === 'ouies') {
      // Ouïes : la couronne longe l'ensemble des fentes, sous leurs extrémités.
      const d = R * 0.1;
      hw = g.w / 2 - g.slots[0].r - d * 0.5; hh = g.h / 2 - d; r = Math.min(hw, hh) * 0.55;
    } else {
      const d = R * 0.1;
      hw = g.w / 2 - d; hh = g.h / 2 - d; r = Math.max(g.rr - d, R * 0.12);
    }
    const a = hw - r, b = hh - r, q = (Math.PI * r) / 2;
    const segs = [
      ['line', a, (s) => [s, -hh]],
      ['arc', q, (s) => { const t = -Math.PI / 2 + s / r; return [a + Math.cos(t) * r, -b + Math.sin(t) * r]; }],
      ['line', 2 * b, (s) => [hw, -b + s]],
      ['arc', q, (s) => { const t = s / r; return [a + Math.cos(t) * r, b + Math.sin(t) * r]; }],
      ['line', 2 * a, (s) => [a - s, hh]],
      ['arc', q, (s) => { const t = Math.PI / 2 + s / r; return [-a + Math.cos(t) * r, b + Math.sin(t) * r]; }],
      ['line', 2 * b, (s) => [-hw, b - s]],
      ['arc', q, (s) => { const t = Math.PI + s / r; return [-a + Math.cos(t) * r, -b + Math.sin(t) * r]; }],
      ['line', a, (s) => [-a + s, -hh]],
    ];
    const per = segs.reduce((n, [, len]) => n + len, 0);
    const at = (s) => {
      s = ((s % per) + per) % per;
      for (const [, len, fn] of segs) {
        if (s <= len) return fn(s);
        s -= len;
      }
      return [0, -hh];
    };
    return { per, at, hh };
  }

  // Les sources de lumière, en coordonnées du canevas.
  function sources(g) {
    const list = [];
    if (LED === 'anneau') {
      // Une couronne de LED derrière le bord de la grille, espacées régulièrement le long du contour.
      const path = ringPath(g);
      const n = Math.round(path.per / (bandH * DENSITY.ring));
      for (let i = 0; i < n; i++) {
        const [px, py] = path.at((i / n) * path.per);
        const col = mix(COL.a, COL.b, clamp(0.5 + py / (2 * path.hh)));
        // f : la place de la LED sur l'anneau (0 en haut au centre, sens horaire), pour lire la bande virtuelle.
        list.push({ x: g.cx + px, y: g.cy + py, col, I: ringK ** 0.6, sc: ledCore, sh: ledHalo, f: i / n });
      }
    } else if (LED === 'matrice') {
      // Matrice adressable posée derrière toute la grille : dégradé de la table.
      const m = (R * 2) / DENSITY.matrix;
      const nx = Math.ceil(g.rx / m), ny = Math.ceil(g.ry / m);
      // La grille régulière de la matrice : la lumière se compose d'un coup (lightFrontGrille, lightGrid).
      list.grid = { nx: 2 * nx + 1, ny: 2 * ny + 1, ox: g.cx - nx * m, oy: g.cy - ny * m, m };
      for (let j = -ny; j <= ny; j++) {
        for (let i = -nx; i <= nx; i++) {
          const x = g.cx + i * m, y = g.cy + j * m;
          if (sdShape(g, x, y) > m * 0.2) continue;
          const u = (x - g.cx) / g.rx, v = (y - g.cy) / g.ry, r = Math.min(1, Math.hypot(u, v));
          const col = r < 0.4 ? mix(COL.b, COL.a, r / 0.4) : mix(COL.a, COL.c, (r - 0.4) / 0.6);
          // u, v : la place dans la matrice (-1 à 1), pour lire la LED de la bande virtuelle.
          list.push({ x, y, col, I: 0.8 - 0.25 * r, sc: m * 0.15, sh: m * 0.42, u: clamp(u, -1, 1), v: clamp(v, -1, 1), gi: i + nx, gj: j + ny });
        }
      }
    }
    return list;
  }

  /** La lumière d'une LED blanche partout : la grille en garde la part transmise (le masque). */
  const ONE = [1, 1, 1];

  // Membrane vue derrière la grille : suspension en tore, cône nervuré, cache-noyau bombé, tweeter
  // coaxial pour les deux voies. Éclairée d'en haut à gauche, dans l'ombre de la grille.
  function cone(g, x, y) {
    if (LED === 'matrice') return 0.014; // circuit de la matrice, noir
    const dx = x - g.cx, dy = y - g.cy;
    const r = g.spkP === 2 ? Math.hypot(dx / g.spk.rx, dy / g.spk.ry)
      : (Math.abs(dx / g.spk.rx) ** g.spkP + Math.abs(dy / g.spk.ry) ** g.spkP) ** (1 / g.spkP);
    if (r > 1) return 0.01;
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const lr = ux * LIGHT[0] + uy * LIGHT[1];
    let c;
    if (r > 0.84) {
      const u = ((r - 0.84) / 0.16) * 2 - 1, nz = Math.sqrt(Math.max(0, 1 - u * u));
      c = 0.03 + 0.09 * Math.max(0, u * lr + nz * LIGHT[2]);
    } else if (r > 0.3) {
      c = 0.022 + 0.06 * Math.max(0, -0.35 * lr + 0.94 * LIGHT[2]) + 0.007 * Math.sin(r * 75);
    } else if (r > 0.27) {
      c = 0.012;
    } else {
      const q = r / 0.27, nz = Math.sqrt(Math.max(0, 1 - q * q)), d = Math.max(0, q * lr + nz * LIGHT[2]);
      c = 0.03 + 0.08 * d + 0.22 * d ** 30;
    }
    if (g.coax) {
      const q = len / (g.spk.ry * 0.12);
      if (q < 1) {
        const nz = Math.sqrt(1 - q * q), d = Math.max(0, q * lr + nz * LIGHT[2]);
        c = 0.07 + 0.22 * d + 0.5 * d ** 40;
      }
    }
    return c * 0.8;
  }

  // Le métal de face : tôle peinte noire (métal perforé) ou aluminium anodisé (nid d'abeille).
  function metalShade(g, x, y) {
    const t = clamp((y - (g.cy - g.ry)) / (g.ry * 2));
    const n = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
    return (P.matiere === 'nid' ? 0.075 + 0.05 * (1 - t) : 0.07 + 0.055 * (1 - t)) + (n - 0.5) * 0.008;
  }

  // Trous ronds en quinconce, toujours entiers : un trou qui toucherait le bord n'est pas percé.
  function nearestHole(g, x, y) {
    const rowH = pitch * 0.8660254;
    const j0 = Math.round((y - g.cy) / rowH);
    let best = null, bd = 1e9;
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const off = (j & 1) * pitch / 2;
      const i0 = Math.round((x - g.cx - off) / pitch);
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const hx = g.cx + off + i * pitch, hy = g.cy + j * rowH;
        const d = (x - hx) ** 2 + (y - hy) ** 2;
        if (d < bd) { bd = d; best = [hx, hy]; }
      }
    }
    return best;
  }

  // Cellules hexagonales : distance au bord de la cellule.
  function hexCell(g, x, y, s) {
    const hx = s * Math.sqrt(3), rowH = s * 1.5;
    const j0 = Math.round((y - g.cy) / rowH);
    let best = null, bd = 1e9;
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const off = (j & 1) * hx / 2;
      const i0 = Math.round((x - g.cx - off) / hx);
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        const cx = g.cx + off + i * hx, cy = g.cy + j * rowH;
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < bd) { bd = d; best = [cx, cy]; }
      }
    }
    const dx = Math.abs(x - best[0]), dy = Math.abs(y - best[1]);
    // Hexagone à pointes en haut : apothème s·√3/2 mesurée sur x et sur les deux diagonales.
    const ap = (s * Math.sqrt(3)) / 2;
    const hd = Math.max(dx, dx * 0.5 + dy * 0.8660254);
    return { edge: ap - hd, cy: best[1] };
  }

  // La face de la grille en un pixel : renvoie [couleur réfléchie (r,g,b), lumière émise (r,g,b)].
  function grilleFace(g, x, y, base, E, Es) {
    const out = [0, 0, 0], em = [0, 0, 0];
    const add = (c, k, e, ke) => {
      out[0] += c * k; out[1] += c * k; out[2] += c * k;
      if (e) { em[0] += e[0] * ke; em[1] += e[1] * ke; em[2] += e[2] * ke; }
    };
    const metal = metalShade(g, x, y);
    if (P.matiere === 'tissu') {
      // Toile tendue : fils croisés, la lumière diffusée traverse entre les fils.
      const tp = Math.max(2.2, bandH * 0.008);
      const u = x / tp, v = y / tp, fu = u - Math.floor(u), fv = v - Math.floor(v);
      const tx = Math.sin(Math.PI * fu) ** 0.7, ty = Math.sin(Math.PI * fv) ** 0.7;
      const over = (Math.floor(u) + Math.floor(v)) & 1 ? tx : ty;
      const gap = (1 - tx) * (1 - ty);
      add(0.035 + 0.05 * over, 1, Es, 0.16 + 0.12 * over + 0.62 * gap);
      add(base * gap * 0.6, 1);
      return [out, em];
    }
    if (P.matiere === 'nid') {
      const s = Math.max(6, bandH * 0.032), ww = Math.max(1.3, s * 0.17);
      for (const [ox, oy] of SUB) {
        const c = hexCell(g, x + ox, y + oy, s);
        if (c.edge < ww / 2) { add(metal * 1.5, 0.25, E, 0.05 * 0.25); continue; } // tranche de face
        const inner = c.edge - ww / 2, depth = s * 0.35;
        if (inner < depth) {
          // Paroi intérieure de la cellule : celle du haut est éclairée par la lumière qui vient de derrière.
          const up = y + oy < c.cy;
          const k = 1 - inner / depth;
          add(metal * (up ? 0.3 : 0.6) * k + base * (1 - k), 0.25, E, (up ? 0.55 : 0.3) * k + (1 - k));
        } else add(base, 0.25, E, 0.25);
      }
      return [out, em];
    }
    // Métal perforé : trous entiers, paroi visible en haut de chaque trou, arête éclairée en bas.
    const [hx, hy] = nearestHole(g, x + 0.5, y + 0.5);
    const valid = sdShape(g, hx, hy) < -(holeR + 1);
    const near = valid && Math.abs(Math.hypot(x + 0.5 - hx, y + 0.5 - hy) - holeR) < 1.2;
    const subs = near ? SUB9 : SUB;
    const ws = 1 / subs.length;
    for (const [ox, oy] of subs) {
      const sx = x + ox, sy = y + oy;
      const d = valid ? Math.hypot(sx - hx, sy - hy) : 1e9;
      if (d < holeR) {
        const wall = Math.hypot(sx - hx, sy - hy - holeR * 0.38) > holeR;
        if (wall) add(metal * 0.35, ws, E, ws * 0.22);
        else add(base, ws, E, ws);
      } else {
        const lip = d < holeR + 0.8 && sy > hy ? 0.08 : d < holeR + 0.8 ? -0.04 : 0;
        add(metal + lip, ws, E, ws * 0.03);
      }
    }
    return [out, em];
  }

  // Cerclage chromé : un tore qui reflète le fronton au-dessus (ses couleurs), un horizon clair et le sol
  // sombre ; son bord intérieur prend la lumière des LED.
  function chrome(t, gx, gy) {
    const u = t * 2 - 1, nz = Math.sqrt(Math.max(0, 1 - u * u));
    const nx = u * gx, ny = u * gy;
    const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
    const sky = mix(COL.c, COL.a, smooth(-0.9, -0.2, ry));
    const up = smooth(0.15, -0.25, ry), horizon = Math.exp(-(((ry - 0.02) / 0.09) ** 2));
    const ground = 0.07 + 0.05 * (1 - Math.abs(ry));
    const spec = Math.max(0, rx * LIGHT[0] + ry * LIGHT[1] + rz * LIGHT[2]) ** 40;
    const c = [0, 1, 2].map((k) => (sky[k] * 0.55 + 0.18) * up + ground * (1 - up) + 0.4 * horizon + 0.9 * spec);
    const edge = t < 0.08 || t > 0.94 ? 0.45 : 1; // filets sombres aux deux bords
    return c.map((v) => v * 0.9 * edge);
  }

  /** La part de la lumière des LED que prend le bord intérieur du cerclage. */
  const chromeLight = (t) => (t < 0.5 ? (1 - t * 2) * 0.35 : 0);

  function drawSpeaker(cx, cy, side) {
    const g = geom(cx, cy);
    const list = sources(g);
    const m = Math.ceil(bezelW + shadowW + 2);
    const x0 = Math.max(0, Math.floor(cx - g.rx - m)), y0 = Math.max(bandY, Math.floor(cy - g.ry - m));
    const x1 = Math.min(W, Math.ceil(cx + g.rx + m)), y1 = Math.min(H, Math.ceil(cy + g.ry + m));
    const w = x1 - x0, h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    const img = ctx.getImageData(x0, y0, w, h);
    const px = img.data;
    // Masque : alpha = part de la lumière des LED transmise en ce pixel (trous, toile, cellules, cerclage).
    const maskImg = list.length ? new ImageData(w, h) : undefined;
    const mpx = maskImg?.data;

    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const x = x0 + xx, y = y0 + yy, i = (yy * w + xx) * 4;
        const pcx = x + 0.5, pcy = y + 0.5;
        const sd = sdShape(g, pcx, pcy);
        if (sd > bezelW + shadowW + 1) continue;
        const gx0 = sdShape(g, pcx + 1, pcy) - sdShape(g, pcx - 1, pcy);
        const gy0 = sdShape(g, pcx, pcy + 1) - sdShape(g, pcx, pcy - 1);
        const gl = Math.hypot(gx0, gy0) || 1, gx = gx0 / gl, gy = gy0 / gl;
        const panel = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255];
        let col = panel, glowC = null;
        // Panneau transparent (under) : part opaque du pixel ; col est alors prémultiplié (le panneau lu est noir).
        let alpha = 1;

        if (P.forme === 'ouies') {
          // Fentes découpées dans le panneau : on voit le haut-parleur et les LED derrière.
          const ss = sdSlots(g, pcx, pcy);
          if (ss > 1.5) continue;
          if (ss < 0.5) {
            const wall = sdSlots(g, pcx, pcy - bandH * 0.013) > 0;
            const base = wall ? 0.02 : cone(g, pcx, pcy);
            const ke = wall ? 0.2 : 1;
            const cov = clamp(0.5 - ss);
            alpha = cov;
            col = [0, 1, 2].map((k) => base * cov + panel[k] * (1 - cov));
            glowC = ke * cov;
          } else {
            const lip = sdSlots(g, pcx, pcy - 1.2) < 0 ? 0.06 : sdSlots(g, pcx, pcy + 1.2) < 0 ? -0.03 : 0;
            alpha = 0;
            col = panel.map((v) => v + lip);
          }
        } else {
          let inside = null, through = 0;
          if (sd < 0.5) {
            const [refl, em] = grilleFace(g, x, y, cone(g, pcx, pcy), ONE, ONE);
            // Ombre du cerclage sur la grille, plus marquée en haut (lumière d'en haut).
            const k = sd > -bezelW * 1.4 ? (1 + sd / (bezelW * 1.4)) ** 2 * 0.6 * (0.55 - 0.45 * gy) : 0;
            inside = [0, 1, 2].map((c) => refl[c] * (1 - k));
            through = em[0];
          }
          let bez = null;
          if (sd > -0.5 && sd < bezelW + 0.5) bez = chrome(clamp(sd / bezelW), gx, gy);
          let out = null;
          let shade = 0;
          if (sd > bezelW - 0.5) {
            // Ombre portée du cerclage sur le panneau, vers le bas.
            const t = clamp((sd - bezelW) / shadowW);
            const k = (1 - t) ** 2 * 0.6 * (0.45 + 0.55 * Math.max(0, gy));
            shade = k;
            out = panel.map((v) => v * (1 - k));
          }
          const aIn = inside ? clamp(0.5 - sd) : 0;
          const aOut = out ? clamp(sd - bezelW + 0.5) : 0;
          const aBez = bez ? Math.max(0, 1 - aIn - aOut) : 0;
          const tot = aIn + aOut + aBez || 1;
          col = [0, 1, 2].map((c) => ((inside ? inside[c] * aIn : 0) + (bez ? bez[c] * aBez : 0) + (out ? out[c] * aOut : 0)) / tot);
          alpha = (aIn + aBez + aOut * shade) / tot;
          glowC = (through * aIn + (bez ? chromeLight(clamp(sd / bezelW)) * aBez : 0)) / tot;
        }
        if (mpx && glowC) {
          mpx[i] = 255; mpx[i + 1] = 255; mpx[i + 2] = 255; mpx[i + 3] = Math.round(clamp(glowC) * 255);
        }
        if (col === panel) continue;
        if (under) {
          // Rien sous la grille dans ce canevas (le backglass est dessous, dans sa zone) : ce qui est peint
          // (grille, cerclage, fentes) est opaque d'après sa couverture, l'ombre portée est du noir translucide.
          if (alpha <= 0.002) continue;
          const o = finish(col.map((v) => v / alpha));
          px[i] = o[0]; px[i + 1] = o[1]; px[i + 2] = o[2]; px[i + 3] = Math.round(Math.min(1, alpha) * 255);
          continue;
        }
        const o = finish(col);
        px[i] = o[0]; px[i + 1] = o[1]; px[i + 2] = o[2];
      }
    }
    ctx.putImageData(img, x0, y0);
    if (bezelW >= 8) drawScrews(g);
    if (maskImg) {
      // Les LED en coordonnées de la région ; la diffusion de la toile élargit chaque halo.
      const spread = P.matiere === 'tissu' ? 1.8 : 1;
      // La toile diffuse : halos plus larges, et plus de lumière pour qu'elle perce autant que le métal.
      const gain = P.matiere === 'tissu' ? 1.6 : 1;
      const leds = list.map((s) => ({ ...s, x: s.x - x0, y: s.y - y0, I: s.I * gain, sc: s.sc * spread, sh: s.sh * spread, core: 1.5 / spread }));
      const grid = list.grid && { ...list.grid, ox: list.grid.ox - x0, oy: list.grid.oy - y0 };
      regions.push({ side, x: x0, y: y0, w, h, mask: maskImg, leds, grid });
    }
  }

  // Vis du cerclage (tête bombée, empreinte cruciforme), comme sur les anneaux de finition du commerce.
  function drawScrews(g) {
    const r = bezelW * 0.36;
    const pts = [];
    if (g.kind === 'rect') {
      const ox = g.w / 2 + bezelW / 2 - g.rr * 0.29, oy = g.h / 2 + bezelW / 2 - g.rr * 0.29;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) pts.push([g.cx + sx * ox, g.cy + sy * oy]);
    } else if (g.kind === 'stade') {
      const ox = (g.rx - g.ry) * 0.55, oy = g.ry + bezelW / 2;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) pts.push([g.cx + sx * ox, g.cy + sy * oy]);
    } else {
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        pts.push([g.cx + Math.cos(a) * (g.rx + bezelW / 2), g.cy + Math.sin(a) * (g.ry + bezelW / 2)]);
      }
    }
    for (const [x, y] of pts) {
      const gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      gr.addColorStop(0, '#e9eef2');
      gr.addColorStop(0.5, '#8d979e');
      gr.addColorStop(1, '#2b3136');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20,24,28,0.85)';
      ctx.lineWidth = Math.max(1, r * 0.28);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.55, y - r * 0.2); ctx.lineTo(x + r * 0.55, y + r * 0.2);
      ctx.moveTo(x - r * 0.2, y + r * 0.55); ctx.lineTo(x + r * 0.2, y - r * 0.55);
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- rendu (ordre de la maquette)
  const regions = [];
  drawPanel();
  if (P.forme !== 'plat' && R >= 12) {
    drawSpeaker(leftW / 2, bandY + bandH / 2, 'left');
    drawSpeaker(W - rightW / 2, bandY + bandH / 2, 'right');
  }
  return { bloom, bandY, bandH, regions };
}

/**
 * Éclaire la grille : sur ctx (où le panneau LED éteintes est déjà peint), la lumière de chaque LED de
 * light.regions, de la couleur que donne colorOf(led, side) (r, g, b de 0 à 1, ou plus pour un éclat),
 * à travers le masque de la grille, puis la diffusion. scratch : deux canevas réutilisés d'une image à
 * l'autre. Mêmes halos que le rendu fixe d'avant (deux gaussiennes, cœur et halo).
 */
/**
 * Tampons lumineux : une gaussienne de rayon rad (2,6 σ) en rouge, vert ou bleu pur, calculée une fois.
 * Additionnés (mode lighter) avec l'intensité de chaque canal, ils donnent la gaussienne de n'importe quelle
 * couleur : trois drawImage au lieu d'un dégradé recréé par LED et par image (la matrice très serrée
 * tombait à 14 images par seconde).
 */
const LED_STAMPS = new Map();
function ledStamp(channel, rad) {
  const size = Math.max(2, Math.ceil(rad * 2));
  const id = channel + ':' + size;
  let c = LED_STAMPS.get(id);
  if (c) return c;
  c = typeof document === 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const rgb = ['255,0,0', '0,255,0', '0,0,255', '255,255,255'][channel];
  for (let i = 0; i <= 12; i++) gr.addColorStop(i / 12, `rgba(${rgb},${Math.exp(-(((i / 12) * 2.6) ** 2)).toFixed(4)})`);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  if (LED_STAMPS.size > 96) LED_STAMPS.clear();
  LED_STAMPS.set(id, c);
  return c;
}

/**
 * Matrice : la lumière de toutes les LED d'un coup, quel que soit leur nombre. Une fois par région, deux
 * motifs en gris (la forme des LED : point blanc, puis cœur et halo) ; à chaque image, les couleurs dans
 * une petite image d'un pixel par LED, agrandie sur la région et multipliée par le motif. Dessiner chaque
 * LED à part coûtait trop en densité serrée (6 à 17 images par seconde au banc).
 */
const FIELD_PAD = 2;
function gridSetup(r, scale) {
  if (r.gridSetup) return r.gridSetup;
  const { nx, ny } = r.grid;
  const cols = nx + 2 * FIELD_PAD, rows = ny + 2 * FIELD_PAD;
  // Chaque case (marge comprise) prend la couleur de la LED la plus proche : halos du bord sans noir.
  const near = new Int32Array(cols * rows);
  for (let cj = 0; cj < rows; cj++) {
    for (let ci = 0; ci < cols; ci++) {
      let best = 0, bd = Infinity;
      r.leds.forEach((l, k) => {
        const d = (l.gi + FIELD_PAD - ci) ** 2 + (l.gj + FIELD_PAD - cj) ** 2;
        if (d < bd) { bd = d; best = k; }
      });
      near[cj * cols + ci] = best;
    }
  }
  const pattern = (layers) => {
    const c = Object.assign(document.createElement('canvas'), { width: r.w, height: r.h });
    const p = c.getContext('2d');
    p.fillStyle = '#000';
    p.fillRect(0, 0, r.w, r.h);
    p.globalCompositeOperation = 'lighter';
    for (const led of r.leds) {
      for (const [sigma, amp] of layers(led)) {
        const rad = sigma * 2.6;
        for (let left = amp * scale; left > 0.002; left -= 1) {
          p.globalAlpha = Math.min(1, left);
          p.drawImage(ledStamp(3, rad), led.x - rad, led.y - rad, rad * 2, rad * 2);
        }
      }
    }
    return c;
  };
  const field = () => Object.assign(document.createElement('canvas'), { width: cols, height: rows });
  r.gridSetup = {
    cols, rows, near,
    color: pattern((led) => [[led.sc, led.I * led.core * 1.15], [led.sh, led.I * 0.6]]),
    white: pattern((led) => [[led.sc * 0.45, led.I * led.core * 0.9]]),
    colorField: field(), whiteField: field(),
    colorData: new ImageData(cols, rows), whiteData: new ImageData(cols, rows),
  };
  return r.gridSetup;
}

/** Ajoute à a (mode lighter) la lumière de la matrice de la région r. */
function lightGrid(a, r, colorOf, scale, layer) {
  const G = gridSetup(r, scale);
  const lit = r.leds.map((led) => colorOf(led, r.side));
  const cd = G.colorData.data, wd = G.whiteData.data;
  for (let k = 0; k < G.near.length; k++) {
    const c = lit[G.near[k]];
    const m = Math.max(c[0], c[1], c[2]);
    // Valeurs divisées par deux (place pour l'éclat au-delà de 1), la couche est donc ajoutée deux fois.
    const hot = 0.8 * Math.min(1, Math.max(0, (m - 0.2) / 0.6));
    for (let ch = 0; ch < 3; ch++) {
      cd[k * 4 + ch] = Math.min(255, c[ch] * 127.5);
      const n = m > 0 ? c[ch] / m : 0;
      wd[k * 4 + ch] = Math.min(255, hot * m * (n + (1 - n) * hot) * 127.5);
    }
    cd[k * 4 + 3] = 255;
    wd[k * 4 + 3] = 255;
  }
  const { ox, oy, m } = r.grid;
  const fx = ox - (FIELD_PAD + 0.5) * m, fy = oy - (FIELD_PAD + 0.5) * m;
  const L = layer.getContext('2d');
  for (const [pattern, fieldCanvas, data] of [[G.color, G.colorField, G.colorData], [G.white, G.whiteField, G.whiteData]]) {
    fieldCanvas.getContext('2d').putImageData(data, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.drawImage(pattern, 0, 0);
    L.globalCompositeOperation = 'multiply';
    L.imageSmoothingEnabled = true;
    L.drawImage(fieldCanvas, fx, fy, G.cols * m, G.rows * m);
    a.drawImage(layer, 0, 0);
    a.drawImage(layer, 0, 0);
  }
}

function lightFrontGrille(ctx, light, colorOf, scratch) {
  // La lumière s'accumule au tiers, puis est triplée après le masque : jamais d'écrêtage sous la grille.
  const SCALE = 1 / 3;
  for (const r of light.regions) {
    const acc = scratch.canvas(r.side, 'acc', r.w, r.h);
    const out = scratch.canvas(r.side, 'out', r.w, r.h);
    const a = acc.getContext('2d');
    a.globalCompositeOperation = 'source-over';
    a.clearRect(0, 0, r.w, r.h);
    a.globalCompositeOperation = 'lighter';
    if (r.grid) lightGrid(a, r, colorOf, SCALE, scratch.canvas(r.side, 'layer', r.w, r.h));
    else for (const led of r.leds) {
      const c = colorOf(led, r.side);
      const m = Math.max(c[0], c[1], c[2]);
      if (m < 0.004) continue;
      const n = [c[0] / m, c[1] / m, c[2] / m];
      // Une vraie LED : son centre tire vers le blanc, d'autant plus qu'elle est allumée fort.
      const hot = 0.8 * Math.min(1, Math.max(0, (m - 0.2) / 0.6));
      const white = [n[0] + (1 - n[0]) * hot, n[1] + (1 - n[1]) * hot, n[2] + (1 - n[2]) * hot];
      // Trois gaussiennes : le point blanc, le cœur (exp(-d²/sc²)), puis le halo (exp(-d²/sh²)), chacune jusqu'à 2,6 σ.
      for (const [sigma, amp, tone] of [[led.sc * 0.45, led.I * led.core * 0.9 * hot, white], [led.sc, led.I * led.core * 1.15, n], [led.sh, led.I * 0.6, n]]) {
        const k = amp * m * SCALE;
        if (k < 0.002) continue;
        const rad = sigma * 2.6;
        for (let ch = 0; ch < 3; ch++) {
          // Au-delà de 1, le tampon est posé plusieurs fois (globalAlpha plafonne à 1).
          for (let left = k * tone[ch]; left > 0.002; left -= 1) {
            a.globalAlpha = Math.min(1, left);
            a.drawImage(ledStamp(ch, rad), led.x - rad, led.y - rad, rad * 2, rad * 2);
          }
        }
      }
    }
    a.globalAlpha = 1;
    // La grille ne laisse passer que sa part : le masque, puis la lumière remise à son niveau.
    a.globalCompositeOperation = 'destination-in';
    a.drawImage(r.mask, 0, 0);
    const o = out.getContext('2d');
    o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, r.w, r.h);
    o.globalCompositeOperation = 'lighter';
    for (let n = 0; n < 1 / SCALE; n++) o.drawImage(acc, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(out, r.x, r.y);
    // Diffusion optique : la lumière qui sort des trous bave un peu (bloom), sans quitter la bande.
    ctx.beginPath();
    ctx.rect(0, light.bandY, ctx.canvas.width, light.bandH);
    ctx.clip();
    ctx.filter = `blur(${light.bloom}px)`;
    ctx.globalAlpha = 0.75;
    ctx.drawImage(out, r.x, r.y);
    ctx.filter = `blur(${Math.max(1, light.bloom / 4)}px)`;
    ctx.globalAlpha = 0.45;
    ctx.drawImage(out, r.x, r.y);
    ctx.restore();
  }
}

/**
 * Rendu suréchantillonné : la grille est dessinée ss fois plus grande puis réduite avec un filtrage de
 * qualité, la lumière (masque, LED, diffusion) ramenée à la même échelle. Sans cela, cerclage, reflets et
 * bords des trous crénelaient (retour d'essai, 21/12/2026 : « beaucoup de pixelisation, d'aliasing »).
 * ss : 3 pour une bande de moins de 200 px, 2 jusqu'à 400 px, 1 au-delà ; plafonné en surface totale.
 */
function renderFrontGrille(w, h, view) {
  const area = view.area ?? view.band;
  const bandPx = (view.band.height / area.height) * h;
  const ss = Math.max(1, Math.min(bandPx < 200 ? 3 : bandPx < 400 ? 2 : 1, Math.floor(Math.sqrt(12e6 / (w * h)))));
  if (ss === 1) {
    const canvas = new OffscreenCanvas(w, h);
    return { canvas, light: paintFrontGrille(canvas, view), ss };
  }
  const big = new OffscreenCanvas(w * ss, h * ss);
  const raw = paintFrontGrille(big, view);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(big, 0, 0, w, h);
  const regions = raw.regions.map((r) => {
    const x = Math.floor(r.x / ss), y = Math.floor(r.y / ss);
    const rw = Math.max(1, Math.ceil((r.x + r.w) / ss) - x), rh = Math.max(1, Math.ceil((r.y + r.h) / ss) - y);
    const src = new OffscreenCanvas(r.w, r.h);
    src.getContext('2d').putImageData(r.mask, 0, 0);
    const dst = new OffscreenCanvas(rw, rh);
    const d = dst.getContext('2d');
    d.imageSmoothingEnabled = true;
    d.imageSmoothingQuality = 'high';
    d.drawImage(src, r.x / ss - x, r.y / ss - y, r.w / ss, r.h / ss);
    const leds = r.leds.map((l) => ({ ...l, x: (l.x + r.x) / ss - x, y: (l.y + r.y) / ss - y, sc: l.sc / ss, sh: l.sh / ss }));
    const grid = r.grid && { ...r.grid, ox: (r.grid.ox + r.x) / ss - x, oy: (r.grid.oy + r.y) / ss - y, m: r.grid.m / ss };
    return { side: r.side, x, y, w: rw, h: rh, mask: d.getImageData(0, 0, rw, rh), leds, grid };
  });
  const light = { bloom: Math.max(2, raw.bloom / ss), bandY: Math.round(raw.bandY / ss), bandH: Math.round(raw.bandH / ss), regions };
  return { canvas, light, ss };
}

if (typeof document === 'undefined') {
  // Worker : un rendu par demande, rendu en ImageBitmap (transféré, sans copie).
  self.onmessage = ({ data }) => {
    try {
      const t0 = performance.now();
      const { canvas, light, ss } = renderFrontGrille(data.w, data.h, data.view);
      const bitmap = canvas.transferToImageBitmap();
      light.ms = Math.round(performance.now() - t0);
      light.ss = ss;
      self.postMessage({ key: data.key, bitmap, light }, [bitmap, ...light.regions.map((r) => r.mask.data.buffer)]);
    } catch (error) {
      self.postMessage({ key: data.key, error: String(error && error.stack || error) });
    }
  };
} else {
  (function () {
    /** Rendus gardés (≈ 2 Mo chacun en 1920 × 280) : revenir à une table déjà vue est immédiat. */
    const KEEP = 6;
    /** Les bandes virtuelles plafonnent l'ambiance à 70 % (LED_AMBIENT_CEILING) : la grille la remet à pleine lumière. */
    const LED_GAIN = 1 / 0.7;
    /** Plus d'image des bandes depuis ce délai : les couleurs fixes de la table reviennent. */
    const FRAME_STALE_MS = 1500;

    /** Le masque reçu (ImageData) en canevas, une fois : drawImage s'en sert à chaque image. */
    function lightCanvases(light) {
      for (const r of light.regions) {
        if (!(r.mask instanceof ImageData)) continue;
        const c = document.createElement('canvas');
        c.width = r.w;
        c.height = r.h;
        c.getContext('2d').putImageData(r.mask, 0, 0);
        r.mask = c;
      }
      return light;
    }
    /** La roue défile : on attend que la table montrée reste posée avant de calculer. */
    const SETTLE_MS = 250;

    function create(parent) {
      const out = document.createElement('canvas');
      out.className = 'front-grille';
      out.hidden = true;
      parent.prepend(out);
      const cache = new Map();
      let view;
      /** L'entrée montrée : { bitmap, light } ; la dernière image des bandes virtuelles et son heure. */
      let shown;
      let frame;
      let frameAt = 0;
      let raf = 0;
      const scratchCanvases = new Map();
      const scratch = {
        canvas(side, kind, w, h) {
          const id = side + kind;
          let c = scratchCanvases.get(id);
          if (!c) scratchCanvases.set(id, (c = document.createElement('canvas')));
          if (c.width !== w || c.height !== h) {
            c.width = w;
            c.height = h;
          }
          return c;
        },
      };

      /** La couleur d'une LED : celle de la bande virtuelle quand elle arrive, sinon la couleur fixe de la table. */
      function colorOf(led, side) {
        const f = frame && performance.now() - frameAt < FRAME_STALE_MS && frame.leds === view?.leds ? frame : undefined;
        if (!f) return led.col;
        const strip = side === 'right' ? f.right : f.left;
        let index;
        if (led.f !== undefined) index = Math.min(f.width - 1, Math.floor(led.f * f.width));
        else {
          const col = Math.min(f.width - 1, Math.max(0, Math.floor(((led.u + 1) / 2) * f.width)));
          const row = Math.min(f.height - 1, Math.max(0, Math.floor(((led.v + 1) / 2) * f.height)));
          index = row * f.width + col;
        }
        const k = LED_GAIN / 255;
        return [strip[index * 3] * k, strip[index * 3 + 1] * k, strip[index * 3 + 2] * k];
      }

      /** Peint l'entrée montrée : le panneau LED éteintes, puis la lumière de ses LED. */
      function paint() {
        raf = 0;
        if (!shown) return;
        const ctx = out.getContext('2d');
        ctx.clearRect(0, 0, out.width, out.height);
        ctx.drawImage(shown.bitmap, 0, 0);
        if (shown.light?.regions.length) lightFrontGrille(ctx, shown.light, colorOf, scratch);
      }
      let wanted = '';
      let pending = '';
      let timer = 0;
      let worker;
      try {
        worker = new Worker('grille-fronton.js');
      } catch (error) {
        console.error('[grille du fronton] worker indisponible, rendu dans la page', error);
      }

      function show(key) {
        const entry = cache.get(key);
        if (!entry) return false;
        cache.delete(key);
        cache.set(key, entry);
        if (out.width !== entry.bitmap.width || out.height !== entry.bitmap.height) {
          out.width = entry.bitmap.width;
          out.height = entry.bitmap.height;
        }
        shown = entry;
        paint();
        out.hidden = !view;
        return true;
      }

      function keep(key, bitmap, light) {
        cache.set(key, { bitmap, light: lightCanvases(light) });
        while (cache.size > KEEP) {
          const [old, e] = cache.entries().next().value;
          cache.delete(old);
          if (e === shown) shown = undefined;
          e.bitmap.close?.();
        }
      }

      function request() {
        timer = 0;
        if (!view || show(wanted) || pending === wanted) return;
        const dpr = window.devicePixelRatio || 1;
        const a = view.area ?? view.band;
        const w = Math.max(1, Math.round(a.width * window.innerWidth * dpr));
        const h = Math.max(1, Math.round(a.height * window.innerHeight * dpr));
        pending = wanted;
        if (worker) {
          worker.postMessage({ key: wanted, w, h, view });
          return;
        }
        try {
          const { canvas, light } = renderFrontGrille(w, h, view);
          keep(wanted, canvas.transferToImageBitmap(), light);
          show(wanted);
        } catch (error) {
          console.error('[grille du fronton]', error);
        }
        pending = '';
      }

      if (worker) {
        worker.onmessage = ({ data }) => {
          if (data.key === pending) pending = '';
          if (data.error) {
            console.error('[grille du fronton]', data.error);
            return;
          }
          // Diagnostic : échelle du suréchantillonnage et durée du rendu, lisibles dans l'inspecteur.
          out.dataset.rendu = `${data.light.ss}x ${data.light.ms} ms`;
          if (data.light.ms > 1500) console.warn('[grille du fronton] rendu lent', out.dataset.rendu);
          keep(data.key, data.bitmap, data.light);
          if (data.key === wanted) show(wanted);
          else if (!timer) timer = setTimeout(request, 0);
        };
      }

      function keyOf(next) {
        const dpr = window.devicePixelRatio || 1;
        // Les couleurs de la table ne comptent que si le dessin s'en sert (LED, fond aux couleurs de la table).
        const colors = next.leds !== 'none' || next.backColor === 'table' ? next.colors : [];
        return JSON.stringify([window.innerWidth, window.innerHeight, dpr, next.band, next.dmd, next.area, next.shape, next.material, next.backMaterial, next.backColor, next.backglass, next.leds, next.ledDensity, colors]);
      }

      /**
       * Placement du backglass : la zone du backglass (#zones .zone-backglass) occupe le haut de l'écran
       * jusqu'à la bande (ratio, stretch) ou tout l'écran sous la grille (under) ; frontend.css s'en charge
       * d'après data-backglass et --grille-haut. Sans grille, la zone reprend sa place réglée.
       */
      function place(next) {
        if (!next) {
          delete parent.dataset.backglass;
          parent.style.removeProperty('--grille-haut');
          parent.style.removeProperty('--grille-dmd-echelle');
          return;
        }
        parent.dataset.backglass = next.backglass ?? 'ratio';
        parent.style.setProperty('--grille-haut', `${next.band.y * 100}%`);
        // Marge du DMD : la zone garde sa place réglée, son contenu se réduit au centre (comme la fenêtre de VPX en partie).
        parent.style.setProperty('--grille-dmd-echelle', String(next.dmdScale ?? 1));
      }

      // Les haut-parleurs gardent leur place quel que soit le média du DMD : un FullDMD 16:9, plus étroit que la
      // bande, se pose au centre de sa zone sur le panneau de la grille (frontend.css), sans bande noire. Les
      // coller à l'image les faisait bouger d'une table à l'autre (retour d'essai, 21/12/2026, Gardiens de la
      // Galaxie puis AC/DC).

      /** Le canevas : la bande ; aux proportions d'origine, aussi le haut de l'écran (le panneau autour de l'image). */
      function withArea(next) {
        const b = next.band;
        const area = next.backglass === 'ratio' || next.backglass === undefined ? { x: 0, y: 0, width: 1, height: b.y + b.height } : b;
        return { ...next, area };
      }

      const onResize = () => {
        if (!view) return;
        wanted = keyOf(view);
        clearTimeout(timer);
        timer = setTimeout(request, SETTLE_MS);
      };
      window.addEventListener('resize', onResize);

      const api = {
        update(raw) {
          const next = raw && withArea(raw);
          view = next;
          place(next);
          if (!next) {
            out.hidden = true;
            return;
          }
          const b = next.area;
          Object.assign(out.style, { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.width * 100}%`, height: `${b.height * 100}%` });
          const key = keyOf(next);
          if (key === wanted) {
            if (out.hidden) show(key);
            return;
          }
          wanted = key;
          // Déjà calculé : tout de suite. Sinon l'ancien rendu reste en place jusqu'au nouveau.
          if (show(key)) return;
          clearTimeout(timer);
          timer = setTimeout(request, cache.size ? SETTLE_MS : 0);
        },
        /** Une image des bandes virtuelles (grille-fronton-leds.ts) : la lumière suit, une fois par image affichée. */
        leds(next) {
          frame = next;
          frameAt = performance.now();
          if (!raf && shown?.light?.regions.length && !out.hidden) raf = requestAnimationFrame(paint);
        },
        destroy() {
          clearTimeout(timer);
          if (raf) cancelAnimationFrame(raf);
          window.removeEventListener('resize', onResize);
          worker?.terminate();
          for (const e of cache.values()) e.bitmap.close?.();
          cache.clear();
          out.remove();
          place(undefined);
        },
      };
      return api;
    }

    window.CyberFrontGrille = { create };
  })();
}
