// Calage d'une vue de la table (image tirée de la vidéo de plateau) sur le dessin à plat du plateau
// (image du .vpx), pour poser les coups du guide sur une table montrée avec ses rampes et bumpers.
// La vue est presque de dessus : une homographie suffit. Recherche grossière (cadrage droit, trois
// sens de la vidéo), puis des pavés du dessin retrouvés un à un dans la vue et une homographie
// ajustée en écartant les pavés aberrants (objets au-dessus du plateau). Calcul pur sur des images
// en niveaux de gris { data, w, h } : sans DOM, testé hors de la fenêtre.

/** Largeur de travail du dessin à plat et de la vue redressée. */
const GC_FLAT_W = 270;
const GC_VIEW_W = 270;

function gcGray(w, h) {
  return { data: new Float32Array(w * h), w, h };
}

/** Réduction par moyenne des points couverts (sans elle, le grain du dessin fausse les corrélations). */
function gcResize(img, w, h) {
  const out = gcGray(w, h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * img.h) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.h) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * img.w) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.w) / w));
      let sum = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) sum += img.data[j * img.w + i];
      out.data[y * w + x] = sum / ((y1 - y0) * (x1 - x0));
    }
  }
  return out;
}

/** Quart de tour : 0, 1 (sens horaire) ou 3 (sens inverse). */
function gcTurn(img, turn) {
  if (!turn) return img;
  const out = gcGray(img.h, img.w);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) out.data[y * out.w + x] = turn === 1 ? img.data[(img.h - 1 - x) * img.w + y] : img.data[x * img.w + (img.w - 1 - y)];
  }
  return out;
}

/** Contraste ramené au voisinage : l'éclairage du rendu diffère de celui du dessin. */
function gcContrast(img, r = 8) {
  const { w, h, data } = img;
  const sum = new Float64Array((w + 1) * (h + 1));
  const sq = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let a = 0;
    let b = 0;
    for (let x = 0; x < w; x++) {
      const v = data[y * w + x];
      a += v;
      b += v * v;
      const i = (y + 1) * (w + 1) + x + 1;
      sum[i] = sum[i - w - 1] + a;
      sq[i] = sq[i - w - 1] + b;
    }
  }
  const out = gcGray(w, h);
  const box = (t, x0, y0, x1, y1) => t[y1 * (w + 1) + x1] - t[y0 * (w + 1) + x1] - t[y1 * (w + 1) + x0] + t[y0 * (w + 1) + x0];
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const n = (x1 - x0) * (y1 - y0);
      const mean = box(sum, x0, y0, x1, y1) / n;
      const dev = Math.sqrt(Math.max(0, box(sq, x0, y0, x1, y1) / n - mean * mean));
      out.data[y * w + x] = (data[y * w + x] - mean) / (dev + 8);
    }
  }
  return out;
}

function gcSample(img, x, y) {
  if (x < 0 || y < 0 || x > img.w - 1.001 || y > img.h - 1.001) return NaN;
  const i = x | 0;
  const j = y | 0;
  const fx = x - i;
  const fy = y - j;
  const p = j * img.w + i;
  const d = img.data;
  return (d[p] * (1 - fx) + d[p + 1] * fx) * (1 - fy) + (d[p + img.w] * (1 - fx) + d[p + img.w + 1] * fx) * fy;
}

/** Corrélation normalisée de deux suites ; les points hors de la vue (NaN) sont ignorés. */
function gcNcc(a, b) {
  let n = 0;
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let k = 0; k < a.length; k++) {
    const y = b[k];
    if (y !== y) continue;
    const x = a[k];
    n++;
    sa += x;
    sb += y;
    saa += x * x;
    sbb += y * y;
    sab += x * y;
  }
  if (n < a.length * 0.7) return -1;
  const va = saa - (sa * sa) / n;
  const vb = sbb - (sb * sb) / n;
  return va > 1e-6 && vb > 1e-6 ? (sab - (sa * sb) / n) / Math.sqrt(va * vb) : -1;
}

/** Image d'un point par l'homographie h (9 termes). */
function gcApply(h, x, y) {
  const d = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
}

/** Homographie des moindres carrés sur des paires [x, y, X, Y] (au moins quatre). */
function gcFit(pairs) {
  const n = 8;
  const m = Array.from({ length: n }, () => new Float64Array(n + 1));
  for (const [x, y, X, Y] of pairs) {
    for (const [row, v] of [
      [[x, y, 1, 0, 0, 0, -X * x, -X * y], X],
      [[0, 0, 0, x, y, 1, -Y * x, -Y * y], Y],
    ]) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) m[i][j] += row[i] * row[j];
        m[i][n] += row[i] * v;
      }
    }
  }
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return undefined;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  return [...Array.from({ length: n }, (_, i) => m[i][n] / m[i][i]), 1];
}

/** Tirage répétable : le même dessin et la même vue donnent toujours le même calage. */
function gcRandom(seed = 7) {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** Homographie retenue par le plus de paires (écart maximal tol), puis ajustée sur elles. */
function gcRansac(pairs, tol, random = gcRandom()) {
  if (pairs.length < 8) return undefined;
  const near = (h) => pairs.filter(([x, y, X, Y]) => {
    const [u, v] = gcApply(h, x, y);
    return Math.hypot(u - X, v - Y) <= tol;
  });
  let best = [];
  for (let k = 0; k < 600; k++) {
    const pick = new Set();
    while (pick.size < 4) pick.add(Math.floor(random() * pairs.length));
    const h = gcFit([...pick].map((i) => pairs[i]));
    if (!h) continue;
    const kept = near(h);
    if (kept.length > best.length) best = kept;
  }
  if (best.length < 8) return undefined;
  let h = gcFit(best);
  if (!h) return undefined;
  best = near(h);
  h = best.length >= 8 ? gcFit(best) : h;
  return h && { h, inliers: best.length };
}

/** Cadrage droit le plus ressemblant : échelles et décalages, sur un semis de points du dessin. */
function gcCoarse(flat, view) {
  const f = gcContrast(gcResize(flat, 68, Math.round((68 * flat.h) / flat.w)), 3);
  const v = gcContrast(gcResize(view, 68, Math.round((68 * view.h) / view.w)), 3);
  const pts = [];
  for (let y = 1; y < f.h - 1; y += 2) for (let x = 1; x < f.w - 1; x += 2) pts.push([x / (f.w - 1), y / (f.h - 1), f.data[y * f.w + x]]);
  const a = Float32Array.from(pts, (p) => p[2]);
  const b = new Float32Array(pts.length);
  const score = (sx, sy, tx, ty) => {
    for (let k = 0; k < pts.length; k++) b[k] = gcSample(v, (tx + pts[k][0] * sx) * (v.w - 1), (ty + pts[k][1] * sy) * (v.h - 1));
    return gcNcc(a, b);
  };
  let best = { score: -2 };
  for (let sx = 0.7; sx <= 1.201; sx += 0.04) {
    for (let sy = 0.7; sy <= 1.201; sy += 0.04) {
      for (let cx = 0.38; cx <= 0.621; cx += 0.03) {
        for (let cy = 0.38; cy <= 0.621; cy += 0.03) {
          const s = score(sx, sy, cx - sx / 2, cy - sy / 2);
          if (s > best.score) best = { score: s, sx, sy, tx: cx - sx / 2, ty: cy - sy / 2 };
        }
      }
    }
  }
  return best;
}

/** Chaque pavé du dessin cherché dans la vue autour de la place que lui donne h : paires trouvées. */
function gcMatch(f, v, h, radius, size) {
  const pairs = [];
  let tried = 0;
  const half = size >> 1;
  const a = new Float32Array(size * size);
  const b = new Float32Array(size * size);
  const at = new Float32Array(size * size * 2);
  // Un point sur deux, en damier, pour la recherche.
  const some = Array.from({ length: size * size }, (_, k) => k).filter((k) => ((k % size) + Math.floor(k / size)) % 2 === 0);
  const as = new Float32Array(some.length);
  const bs = new Float32Array(some.length);
  for (let cy = half + 2; cy < f.h - half - 2; cy += Math.round(size * 0.75)) {
    for (let cx = half + 2; cx < f.w - half - 2; cx += Math.round(size * 0.75)) {
      let k = 0;
      let energy = 0;
      for (let j = -half; j < size - half; j++) {
        for (let i = -half; i < size - half; i++, k++) {
          a[k] = f.data[(cy + j) * f.w + cx + i];
          energy += a[k] * a[k];
          const [x, y] = gcApply(h, cx + i, cy + j);
          at[2 * k] = x;
          at[2 * k + 1] = y;
        }
      }
      if (energy / k < 0.15) continue;
      tried++;
      for (let n = 0; n < some.length; n++) as[n] = a[some[n]];
      const quick = (dx, dy) => {
        for (let n = 0; n < some.length; n++) bs[n] = gcSample(v, at[2 * some[n]] + dx, at[2 * some[n] + 1] + dy);
        return gcNcc(as, bs);
      };
      const score = (dx, dy) => {
        for (let n = 0; n < b.length; n++) b[n] = gcSample(v, at[2 * n] + dx, at[2 * n + 1] + dy);
        return gcNcc(a, b);
      };
      let best = [-2, 0, 0];
      for (let dy = -radius; dy <= radius; dy += 1) for (let dx = -radius; dx <= radius; dx += 1) {
        const s = quick(dx, dy);
        if (s > best[0]) best = [s, dx, dy];
      }
      if (Math.abs(best[1]) === radius || Math.abs(best[2]) === radius) continue;
      best[0] = score(best[1], best[2]);
      if (best[0] < 0.35) continue;
      const peak = (m, c, p) => (m - 2 * c + p < 0 ? (0.5 * (m - p)) / (m - 2 * c + p) : 0);
      const dx = best[1] + peak(score(best[1] - 1, best[2]), best[0], score(best[1] + 1, best[2]));
      const dy = best[2] + peak(score(best[1], best[2] - 1), best[0], score(best[1], best[2] + 1));
      const [x, y] = gcApply(h, cx, cy);
      pairs.push([cx, cy, x + dx, y + dy]);
    }
  }
  return { pairs, tried };
}

/**
 * Cale la vue sur le dessin à plat. Rend { turn, matrix, score, support } : turn, quart de tour à
 * donner à la vidéo ; matrix, homographie des fractions du dessin (0 à 1) vers les fractions de la
 * vue redressée. Indéfini quand la vue ne se retrouve pas (autre table, caméra trop penchée).
 */
function gcCalibrate(flatImage, viewImage) {
  const flat = gcResize(flatImage, GC_FLAT_W, Math.round((GC_FLAT_W * flatImage.h) / flatImage.w));
  const turns = viewImage.w > viewImage.h ? [1, 3] : [0];
  let found;
  for (const turn of turns) {
    const turned = gcTurn(viewImage, turn);
    const view = gcResize(turned, GC_VIEW_W, Math.round((GC_VIEW_W * turned.h) / turned.w));
    const coarse = gcCoarse(flat, view);
    if (!found || coarse.score > found.coarse.score) found = { turn, view, coarse };
  }
  const { turn, view, coarse } = found;
  const f = gcContrast(flat);
  const v = gcContrast(view);
  let h = [(coarse.sx * (v.w - 1)) / (f.w - 1), 0, coarse.tx * (v.w - 1), 0, (coarse.sy * (v.h - 1)) / (f.h - 1), coarse.ty * (v.h - 1), 0, 0, 1];
  let last;
  for (const [radius, size, tol] of [[12, 32, 5], [9, 32, 3.5], [5, 24, 2], [3, 24, 1.6]]) {
    const { pairs, tried } = gcMatch(f, v, h, radius, size);
    const fit = gcRansac(pairs, tol);
    if (!fit) return undefined;
    h = fit.h;
    last = { inliers: fit.inliers, tried };
  }
  const support = last.inliers / Math.max(1, last.tried);
  if (last.inliers < 20 || support < 0.15) return undefined;
  // Des fractions du dessin aux fractions de la vue.
  const fw = f.w - 1;
  const fh = f.h - 1;
  const vw = v.w - 1;
  const vh = v.h - 1;
  const matrix = [(h[0] * fw) / vw, (h[1] * fh) / vw, h[2] / vw, (h[3] * fw) / vh, (h[4] * fh) / vh, h[5] / vh, h[6] * fw, h[7] * fh, h[8]];
  return { turn, matrix, score: coarse.score, support, inliers: last.inliers };
}

/** La vue vue d'aplomb : chaque point du dessin à plat relu dans la vue redressée (pixels RGBA). */
function gcRectify(view, matrix, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  const d = view.data;
  const row = view.w * 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [u, v] = gcApply(matrix, (x + 0.5) / w, (y + 0.5) / h);
      const px = Math.min(view.w - 1.001, Math.max(0, u * (view.w - 1)));
      const py = Math.min(view.h - 1.001, Math.max(0, v * (view.h - 1)));
      const fx = px - (px | 0);
      const fy = py - (py | 0);
      const p = (py | 0) * row + (px | 0) * 4;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (d[p + c] * (1 - fx) + d[p + 4 + c] * fx) * (1 - fy) + (d[p + row + c] * (1 - fx) + d[p + row + 4 + c] * fx) * fy;
      out[o + 3] = 255;
    }
  }
  return out;
}

// ---------- Dans la fenêtre : le fond du guide ----------

/** Instants de la vidéo essayés, en fraction de sa durée : un fondu noir ou un flash ne se cale pas. */
const GC_MOMENTS = [0.6, 0.3, 0.85];
/** Largeur du plateau redressé. */
const GC_OUT_W = 760;
const gcBackdrops = new Map();

function gcLoadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(url));
    img.src = url;
  });
}

function gcLoadVideo(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.preload = 'auto';
    video.onloadeddata = () => resolve(video);
    video.onerror = () => reject(new Error(url));
    video.src = url;
  });
}

function gcSeek(video, at) {
  return new Promise((resolve, reject) => {
    const late = setTimeout(() => reject(new Error(video.src)), 8000);
    video.onseeked = () => video.requestVideoFrameCallback ? setTimeout(done, 300) : done();
    function done() {
      clearTimeout(late);
      resolve(video);
    }
    video.currentTime = (video.duration || 0) * at;
  });
}

function gcPixels(source, width, height, turn = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = turn % 2 ? height : width;
  canvas.height = turn % 2 ? width : height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (turn === 1) g.setTransform(0, 1, -1, 0, height, 0);
  else if (turn === 3) g.setTransform(0, -1, 1, 0, 0, width);
  g.drawImage(source, 0, 0, width, height);
  return g.getImageData(0, 0, canvas.width, canvas.height);
}

function gcLuma(image) {
  const out = gcGray(image.width, image.height);
  const d = image.data;
  for (let i = 0; i < out.data.length; i++) out.data[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
  return out;
}

/** Calage hors du fil de la fenêtre : quelques secondes de calcul, le menu reste fluide. */
function gcInWorker(flat, view) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('guide-calage.js');
    worker.onmessage = (e) => {
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message));
    };
    worker.postMessage({ flat, view });
  });
}

async function gcBuild(flatUrl, vue) {
  const flat = await gcLoadImage(flatUrl);
  const flatGray = gcLuma(gcPixels(flat, 540, Math.round((540 * flat.naturalHeight) / flat.naturalWidth)));
  const media = vue.video ? await gcLoadVideo(vue.url) : await gcLoadImage(vue.url);
  const mw = media.videoWidth || media.naturalWidth;
  const mh = media.videoHeight || media.naturalHeight;
  try {
    for (const at of vue.video ? GC_MOMENTS : [0]) {
      if (vue.video) await gcSeek(media, at);
      const small = Math.min(1, 960 / Math.max(mw, mh));
      const cal = await gcInWorker(flatGray, gcLuma(gcPixels(media, Math.round(mw * small), Math.round(mh * small))));
      if (!cal) continue;
      const big = Math.min(1, 1920 / Math.max(mw, mh));
      const frame = gcPixels(media, Math.round(mw * big), Math.round(mh * big), cal.turn);
      const w = GC_OUT_W;
      const h = Math.round((w * flat.naturalHeight) / flat.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').putImageData(new ImageData(gcRectify({ data: frame.data, w: frame.width, h: frame.height }, cal.matrix, w, h), w, h), 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
      return URL.createObjectURL(blob);
    }
  } finally {
    if (vue.video) {
      media.removeAttribute('src');
      media.load();
    }
  }
  console.log(`Guide : vue de la table non calée sur le dessin du plateau : ${vue.url}`); // i18n-ignore : journal
  return undefined;
}

/**
 * Fond du plateau du guide : la vue de la table (vidéo ou image « Plateau » de ses médias), calée sur
 * le dessin à plat, qui reste affiché pendant le calcul et quand la vue ne se cale pas. Calculé une
 * fois par table et par lancement.
 */
function gcBackdrop(el, flatUrl, vue) {
  const key = `${flatUrl}\n${vue.url}`;
  let made = gcBackdrops.get(key);
  if (!made) {
    made = gcBuild(flatUrl, vue).catch((e) => {
      console.log(`Guide : vue de la table illisible : ${e.message}`); // i18n-ignore : journal
      gcBackdrops.delete(key);
      return undefined;
    });
    gcBackdrops.set(key, made);
  }
  made.then((url) => {
    if (!url) return;
    el.style.backgroundImage = `url("${url}")`;
    el.dataset.vue = 'calee';
  });
}

if (typeof window === 'undefined' && typeof self !== 'undefined' && typeof module === 'undefined') {
  self.onmessage = (e) => self.postMessage(gcCalibrate(e.data.flat, e.data.view));
}

if (typeof module !== 'undefined') module.exports = { gcCalibrate, gcApply, gcFit, gcTurn, gcResize, gcRectify };
