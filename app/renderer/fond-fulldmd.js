'use strict';
// Fond FullDMD de Cyber Pinball (packages/core/src/fulldmdbackdrop.ts, app/src/fond-fulldmd.ts) : sur
// l'écran FullDMD, autour de la bande des points, un monde animé dans les couleurs de la table, choisi
// d'après son thème (espace, tempête, abysses, vitesse, scène, lumières, western, sortilège, circuit).
// Un seul shader WebGL dessine tout l'écran : les marges (le monde, ses réactions aux événements) et
// les points eux-mêmes, d'après l'image reçue du processus principal (128 × 32 nuances, comme
// l'afficheur de fallback.js). En tête, dans la plus grande marge, le logo et le nom de la table.
// Règles (maquettes validées) : jamais d'écran clair, pas de
// pulsation ni de barre qui balaie les points ; au repos, les points ne bougent pas.
//   const fond = CyberFullDmdBackdrop.create(conteneur);   // undefined sans WebGL
//   fond.update(vue, zone, couleurDmd, phase);  // vue : { world, colors, key, title?, maker?, wheel? }
//   fond.dots(points, rgb);                     // l'image du DMD
//   fond.event('bumper');                       // réaction : flipper, sling, bumper, spinner, ramp,
//                                               // target, kicker, launch, award, flasher, jackpot,
//                                               // multiball, drain, tilt, gi, wake
//   fond.destroy();

(function () {
  const MAX = 10;
  /** Événements dessinés un par un (le reste agit sur tout le monde : jackpot, multiball, perte de bille, tilt…). */
  const CODES = { flipper: 1, sling: 2, bumper: 3, spinner: 4, ramp: 5, target: 6, kicker: 7, launch: 8, award: 9, flasher: 10 };
  /** Plus grande largeur rendue : au-delà, le canevas est agrandi par l'écran (les points restent nets à 12 px). */
  const MAX_WIDTH = 1600;
  /** Pendant la partie : une image toutes les 32 ms au plus. */
  const GAME_FRAME_MS = 32;
  /** Le temps des shaders repart de zéro au-delà (précision des sinus rapides). */
  const TIME_WRAP = 2400;
  /** Nuances des points : la courbe de l'afficheur de fallback.js (LEVELS_16). */
  const LEVELS = Array.from({ length: 16 }, (_, v) => (v ? Math.round(255 * (0.12 + 0.88 * Math.pow(v / 15, 1.6))) : 0));

  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }';

  const COMMON = `
precision highp float;
uniform float uTime; uniform vec2 uRes; uniform vec4 uBand;
uniform vec3 uC0, uC1, uC2, uDmd;
uniform sampler2D uDots; uniform sampler2D uRgb; uniform float uHasRgb;
uniform float uBurst; uniform float uBurstT; uniform float uWarp;
uniform vec4 uEv[${MAX}];
uniform float uFever; uniform float uDim; uniform float uTilt; uniform float uWake;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
vec3 pal(float k){ k = fract(k); return k < 0.5 ? mix(uC0, uC1, k * 2.0) : mix(uC1, uC2, k * 2.0 - 1.0); }
vec2 px(){ return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y); }
float dots(vec2 uv, float blur){ return texture2D(uDots, clamp(uv, 0.0, 1.0), blur).r; }
vec3 finish(vec3 c, vec2 p){
  float g = hash(p + fract(uTime * 7.13) * 91.7) - 0.5;
  vec2 v = p / uRes - 0.5; c *= 1.0 - 0.55 * dot(v, v) * 1.6;
  c += g * 0.018;
  return clamp(c, 0.0, 0.92);
}
vec2 bandCenter(){ return vec2(uBand.x + uBand.z * 0.5, uBand.y + uBand.w * 0.5); }
vec2 worldShake(){ return vec2(sin(uTime * 83.0), cos(uTime * 71.0)) * uTilt * uRes.y * 0.012; }
float ring(float x, float r, float w){ return exp(-pow((x - r) / w, 2.0)); }
vec2 spot(float seed){
  float x = uRes.x * (0.08 + 0.84 * hash(vec2(seed, 1.0)));
  float k = 0.25 + 0.5 * hash(vec2(seed, 3.0));
  float below = uRes.y - uBand.y - uBand.w;
  bool top = hash(vec2(seed, 2.0)) < 0.5 ? uBand.y > uRes.y * 0.08 : below < uRes.y * 0.08;
  return top ? vec2(x, uBand.y * k) : vec2(x, uBand.y + uBand.w + below * k);
}
float comet(vec2 p, vec2 a, vec2 b, float bend, float s, float trail){
  float acc = 0.0;
  for (int k = 0; k < 40; k++) {
    float fk = float(k) / 40.0;
    float sk = s - trail * fk;
    if (sk < 0.0 || sk > 1.0) continue;
    vec2 pt = mix(a, b, sk) + vec2(0.0, -sin(sk * 3.14159) * bend);
    float r = length(p - pt) / uRes.y;
    float w = 0.011 * (1.0 - fk) + 0.003;
    acc += exp(-r * r / (w * w)) * (1.0 - fk) * 0.32;
  }
  return acc;
}
`;

  // Les points du DMD, rendus ici d'après l'image reçue : ils réagissent aux événements sans jamais
  // bouger au repos (une onde de lumière part du côté de l'événement, le flasher les colore,
  // l'extra-bille les fait scintiller, le jackpot les bouscule d'une onde de choc, le multiball fait
  // tourner les couleurs de la table, le tilt les secoue en rouge, la perte de bille les éteint à moitié).
  const DMD = `
vec3 hit(vec2 p, vec2 s, float age, float big, float seed);
vec3 dmdWorld(vec2 p){
  vec2 cs = uBand.zw / vec2(128.0, 32.0);
  vec2 cell = (p - uBand.xy) / cs;
  vec2 id = floor(cell); vec2 f = fract(cell) - 0.5;
  float gx = (id.x + 0.5) / 128.0;
  vec2 rel = (id + 0.5 - vec2(64.0, 16.0)) / vec2(64.0, 16.0);
  float rn = length(rel * vec2(1.0, 0.3));
  float shock = exp(-pow((rn - uBurstT * 1.5) / 0.1, 2.0)) * step(uBurstT, 1.6);
  vec2 sid = id - floor(normalize(rel + 1e-4) * shock * vec2(2.4, 1.4) + 0.5);
  sid.x += floor(sin(id.y * 1.7 + uTime * 40.0) * 1.6 * uTilt + 0.5);
  vec2 suv = (sid + 0.5) / vec2(128.0, 32.0);
  float v = texture2D(uDots, suv, -8.0).r;
  vec3 own = mix(uDmd, texture2D(uRgb, suv, -8.0).rgb, uHasRgb);
  float halo = dots(cell / vec2(128.0, 32.0), 2.0);
  float boost = 0.0; vec3 tint = vec3(0.0); float spark = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    vec4 e = uEv[i];
    float ty = e.x, sd = e.y, age = e.z, seed = e.w;
    if (ty < 0.5 || age > 4.0) continue;
    if (ty > 9.5) { tint += pal(hash(vec2(seed, 9.0))) * exp(-age * 6.0) * 1.2; continue; }
    if (ty > 8.5) { spark += exp(-age * 0.9); continue; }
    if (ty > 3.5 && ty < 4.5) { boost += step(0.72, fract(gx * 9.0 - (1.0 - exp(-age * 1.1)) * 25.0 * sd)) * exp(-age * 1.1) * 0.8; continue; }
    float x0 = ty < 2.5 ? (sd < 0.0 ? 0.0 : 1.0) : ty < 5.5 && ty > 4.5 ? (sd < 0.0 ? 0.0 : 1.0) : ty > 7.5 ? 1.0 : clamp((spot(seed).x - uBand.x) / uBand.z, 0.0, 1.0);
    float a = age - (ty > 6.5 && ty < 7.5 ? 0.55 : 0.0);
    if (a < 0.0) continue;
    float w = ring(abs(gx - x0), a * 1.7, 0.06) * exp(-a * 2.6);
    boost += w * 1.3;
    tint += mix(uC1, vec3(1.0), 0.35) * w;
  }
  vec3 col = mix(own, pal(0.5 + 0.5 * sin(6.2832 * (gx * 0.7 - uTime * 0.25))), 0.6 * uFever + 0.5 * uBurst);
  col = col * (1.0 + boost) + tint * 0.5 + vec3(1.0) * uBurst * 0.25;
  col += vec3(1.0, 0.9, 0.55) * step(0.9, hash(id + floor(uTime * 14.0))) * min(spark, 1.0) * 1.5;
  col *= 1.0 - 0.6 * uDim;
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(col, vec3(1.0, 0.16, 0.1) * lum * 1.3, uTilt);
  vec3 dark = vec3(0.055, 0.07, 0.067) + tint * 0.22 + mix(uC0, uC1, 0.5) * boost * 0.08;
  float m = smoothstep(0.40, 0.33, length(f));
  return m * mix(dark, col * v, step(0.03, v)) + (1.0 - m) * col * halo * 0.2;
}
vec3 events(vec2 p, float d, float side, float u){
  vec3 col = vec3(0.0);
  float H = uRes.y;
  for (int i = 0; i < ${MAX}; i++) {
    vec4 e = uEv[i];
    float ty = e.x, sd = e.y, age = e.z, seed = e.w;
    if (ty < 0.5 || age > 4.0 || age < 0.0) continue;
    if (ty < 1.5) {
      vec2 o = vec2(sd < 0.0 ? 0.0 : uRes.x, uRes.y);
      vec2 v = p - o;
      float a = atan(-v.y, sd < 0.0 ? v.x : -v.x);
      float sweep = min(0.1 + age * 10.0, 1.0);
      float fan = exp(-pow((a - sweep) / 0.09, 2.0)) * exp(-length(v) / H * 1.1);
      col += mix(uC1, vec3(1.0), 0.3) * fan * exp(-age * 4.0) * 1.5;
    } else if (ty < 2.5) {
      float x = sd < 0.0 ? p.x : uRes.x - p.x;
      col += mix(uC0, uC1, 0.5) * exp(-x / (H * (0.04 + age * 0.7))) * exp(-age * 6.0) * 1.4;
    } else if (ty < 3.5 || (ty > 5.5 && ty < 6.5)) {
      col += hit(p, spot(seed), age, ty < 3.5 ? 1.0 : 0.6, seed);
    } else if (ty < 4.5) {
      float spd = exp(-age * 1.1);
      float st = smoothstep(0.75, 0.9, fract(p.x / H * 12.0 - (1.0 - spd) * 30.0 * sd));
      col += mix(uC1, vec3(1.0), 0.3) * st * exp(-d * 5.0) * spd * 0.9;
    } else if (ty < 5.5) {
      vec2 a = vec2(sd < 0.0 ? -0.05 * uRes.x : 1.05 * uRes.x, uBand.y * 0.9);
      vec2 b = vec2(uRes.x - a.x, uBand.y * 0.9);
      col += mix(uC1, vec3(1.0), 0.4) * comet(p, a, b, uBand.y * 0.65, age / 1.2, 0.35) * 1.7;
    } else if (ty < 7.5) {
      vec2 s = spot(seed);
      float r = length(p - s) / H;
      col += uC0 * ring(r, max(0.3 - age * 0.6, 0.0), 0.012) * step(age, 0.5) * 1.3;
      if (age > 0.55) col += hit(p, s, age - 0.55, 0.85, seed);
    } else if (ty < 8.5) {
      vec2 a = vec2(uRes.x * 0.965, uRes.y * 1.03), b = vec2(uRes.x * 0.965, -uRes.y * 0.06);
      col += mix(uC1, vec3(1.0), 0.5) * comet(p, a, b, 0.0, age / 0.9, 0.3) * 2.0;
    } else if (ty < 9.5) {
      col += mix(uC1, vec3(1.0, 0.85, 0.4), 0.6) * ring(d, age * 0.9, 0.07) * exp(-age * 1.2) * 1.4;
      col += vec3(1.0, 0.9, 0.6) * pow(hash(floor(p / 4.0) + floor(uTime * 10.0)), 70.0) * exp(-age * 0.7) * 1.6;
    } else {
      col += pal(hash(vec2(seed, 9.0))) * exp(-age * 7.0) * (0.85 - d * 0.35);
    }
  }
  return col;
}
vec3 worldPost(vec3 c, vec2 p, float d, float side, float u){
  c *= 1.0 + uFever * 0.7;
  c += pal(0.5 + 0.5 * sin(6.2832 * (u * 0.75 + uTime * 0.2))) * uFever * 0.16 * (1.0 - d * 0.6);
  c *= 1.0 - 0.82 * uDim;
  float lum = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, vec3(lum * 1.5, lum * 0.22, lum * 0.18), uTilt * 0.85);
  c *= smoothstep(uWake, uWake - 0.25, d);
  c += events(p, d, side, u) * (1.0 - uTilt) * (1.0 - 0.6 * uDim);
  return c;
}
`;

  // Squelette : dans la bande, les points ; dehors, le monde. Une bande plus étroite que l'écran
  // (place réglée) : à côté d'elle, le monde aussi, au ras de son bord.
  const MAIN = `
vec3 effect(vec2 p, float d, float side, float u);
void main(){
  vec2 p = px();
  float top = uBand.y, bot = uBand.y + uBand.w;
  bool rows = p.y >= top && p.y < bot;
  if (rows && p.x >= uBand.x && p.x < uBand.x + uBand.z) { gl_FragColor = vec4(dmdWorld(p), 1.0); return; }
  float side = rows ? (p.y < top + uBand.w * 0.5 ? -1.0 : 1.0) : (p.y < top ? -1.0 : 1.0);
  float room = side < 0.0 ? top : uRes.y - bot;
  float gap = rows ? 0.0 : (side < 0.0 ? top - p.y : p.y - bot);
  float d = gap / max(room, 1.0);
  float u = p.x / uRes.x;
  vec3 c = effect(p + worldShake(), d, side, u);
  c = worldPost(c, p, d, side, u);
  float edge = rows ? 0.0 : exp(-pow(gap / (uRes.y * 0.004), 2.0)) * step(uBand.x, p.x) * step(p.x, uBand.x + uBand.z);
  c += mix(uC0, uDmd, 0.5) * edge * 0.55 * pow(sin(3.14159 * clamp((p.x - uBand.x) / uBand.z, 0.0, 1.0)), 2.0);
  gl_FragColor = vec4(finish(c, p), 1.0);
}
`;

  // Les mondes : le décor (effect), et l'impact propre à chacun (hit) pour les bumpers, cibles, kickers.
  const WORLDS = {
    // Espace : on file dans un champ d'étoiles qui jaillit de derrière les points, nébuleuse aux
    // couleurs de la table ; au jackpot, saut en hyperespace et onde de choc.
    espace: `
float streaks(vec2 q, float n, float seed){
  float a = atan(q.y, q.x) / 6.28318 + 0.5;
  float r = length(q);
  float s = a * n;
  float id = floor(s);
  float f = fract(s) - 0.5;
  float h = hash(vec2(id, seed));
  float ph = fract(h * 7.3 + uWarp * (0.35 + h * 0.65));
  float rp = 0.2 + ph * ph * 1.7;
  float len = (0.02 + ph * 0.22) * (1.0 + uBurst * 6.0);
  float along = smoothstep(rp - len, rp, r) * step(r, rp + 0.003);
  float w = abs(f) * 6.28318 * r / n;
  float thick = 0.0008 + ph * 0.0022;
  return along * exp(-pow(w / thick, 2.0)) * (0.2 + ph * 1.2) * step(0.3, h);
}
vec3 effect(vec2 p, float d, float side, float u){
  vec2 q = (p - bandCenter()) / uRes.y;
  float n1 = fbm(q * 2.0 + vec2(uTime * 0.012, -uTime * 0.007));
  float n2 = fbm(q * 4.0 - n1 * 1.4 + uTime * 0.01);
  vec3 neb = pal(n2 * 1.4 + n1) * pow(n2, 2.4) * 0.9 + uC2 * pow(n1, 3.0) * 0.25;
  vec3 col = neb * (0.35 + 0.65 * d);
  float st = streaks(q, 230.0, 1.0) + streaks(q, 141.0, 2.0) * 0.8 + streaks(q, 317.0, 3.0) * 0.6;
  col += mix(pal(fract(st * 3.0)), vec3(1.0), 0.5) * st * 1.3;
  float r = length(q);
  float shock = exp(-pow((r - (0.23 + uBurstT * 0.75)) / 0.03, 2.0)) * exp(-uBurstT * 1.3);
  col += uC1 * shock * 0.8 + mix(uC0, uC1, 0.5) * exp(-d * 4.0) * uBurst * 0.8;
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  vec2 v = (p - s) / uRes.y;
  float fade = exp(-age * 3.2);
  float core = exp(-dot(v, v) / (0.0005 * big));
  float sp = exp(-abs(v.y) / 0.0018) * exp(-abs(v.x) / (0.11 * big)) + exp(-abs(v.x) / 0.0018) * exp(-abs(v.y) / (0.07 * big));
  vec2 w = mat2(0.7071, -0.7071, 0.7071, 0.7071) * v;
  sp += 0.4 * (exp(-abs(w.y) / 0.0013) * exp(-abs(w.x) / (0.045 * big)) + exp(-abs(w.x) / 0.0013) * exp(-abs(w.y) / (0.045 * big)));
  float halo = ring(length(v), 0.02 + age * 0.4 * big, 0.006);
  return mix(uC1, vec3(1.0), 0.5) * (core * 1.6 + sp * 1.1) * fade + pal(fract(seed)) * halo * exp(-age * 2.5) * 0.9;
}`,

    // Tempête : brume qui roule, braises qui montent ; des éclairs frappent la bande, le sol mouillé
    // les reflète ; au jackpot, la foudre tombe sur les points et toute la brume s'allume.
    tempete: `
float bolt(vec2 p, float x0, float seed, float y0, float y1){
  float y = (p.y - y0) / (y1 - y0);
  if (y < 0.0 || y > 1.0) return 0.0;
  float x = x0 + (fbm(vec2(y * 5.0, seed)) - 0.5) * uRes.y * 0.45 + (noise(vec2(y * 45.0, seed + 9.0)) - 0.5) * uRes.y * 0.035;
  float dx = abs(p.x - x);
  float fade = smoothstep(0.0, 0.15, y);
  return (exp(-dx / (uRes.y * 0.0022)) * 1.3 + exp(-dx / (uRes.y * 0.035)) * 0.4) * (0.4 + 0.6 * fade);
}
vec3 effect(vec2 p, float d, float side, float u){
  vec2 q = p / uRes.y;
  float f1 = fbm(q * 1.8 + vec2(uTime * 0.035, uTime * 0.008));
  float f2 = fbm(q * 4.0 - vec2(uTime * 0.06, 0.0) + f1 * 1.6);
  float fog = pow(f2, 1.7) * (0.5 + 0.5 * d);
  float ev = floor(uTime / 3.7);
  float tk = uTime - ev * 3.7;
  float flick = step(tk, 0.32) * (0.55 + 0.45 * sin(tk * 70.0));
  float flash = flick * 0.45 + uBurst * 1.1;
  vec2 pp = p;
  float refl = 1.0;
  if (side > 0.0) { pp.y = uBand.y - (p.y - uBand.y - uBand.w) * 1.3; refl = 0.35 * (1.0 - d); }
  float hx = hash(vec2(ev, 3.0));
  float L = bolt(pp, uRes.x * (hx < 0.5 ? 0.06 + 0.4 * hx : 0.5 + 0.4 * hx), ev, 0.0, uBand.y) * flick
          + (bolt(pp, uRes.x * 0.8, 77.0 + floor(uWarp), 0.0, uBand.y) * 1.6
          + bolt(pp, uRes.x * 0.16, 41.0 + floor(uWarp), 0.0, uBand.y) * step(0.12, uBurstT) * 1.3
          + bolt(pp, uRes.x * 0.62, 19.0 + floor(uWarp), 0.0, uBand.y * 0.7) * step(0.3, uBurstT)) * uBurst;
  flash += uBurst * step(0.45, fract(uBurstT * 7.0)) * 0.9;
  vec3 col = mix(uC2, uC0, f1) * fog * (0.38 + flash * 1.1);
  col += mix(uC1, vec3(1.0), 0.6) * L * refl;
  vec2 g = q * vec2(16.0, 10.0) + vec2(sin(q.y * 6.0 + uTime * 0.4) * 0.3, uTime * 0.45);
  vec2 gi = floor(g); vec2 gf = fract(g) - 0.5;
  float hh = hash(gi);
  vec2 off = (vec2(hash(gi + 3.1), hash(gi + 7.7)) - 0.5) * 0.7;
  float e = exp(-dot(gf - off, gf - off) * 700.0) * step(0.74, hh) * (0.55 + 0.45 * sin(uTime * 3.0 + hh * 40.0));
  col += mix(uC1, uC0, hh) * e * 1.2 * (0.4 + 0.6 * d);
  col += mix(uC0, uC1, 0.5) * exp(-d * 5.0) * uBurst * 0.5;
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  bool top = s.y < uBand.y;
  float b = bolt(p, s.x, seed * 3.1, top ? 0.0 : uRes.y, s.y);
  float fl = exp(-age * 6.0) * (0.55 + 0.45 * step(0.5, fract(age * 16.0)));
  float r = length(p - s) / uRes.y;
  return mix(uC1, vec3(1.0), 0.55) * (b * big * fl * 2.4 + exp(-r * r / 0.002) * fl * 0.9) + mix(uC2, uC0, 0.5) * exp(-r / 0.18) * fl * 0.6;
}`,

    // Abysses : les points sont sous l'eau ; rayons qui descendent de la surface, caustiques au sol,
    // bulles ; au jackpot, une onde part de la bande et fait vibrer toute la lumière.
    abysses: `
float ridged(vec2 q){ float n = fbm(q); return pow(1.0 - abs(2.0 * n - 1.0), 7.0); }
vec3 bubbles(vec2 q, float scale, float speed, float seed, float soft){
  vec2 g = q * scale + vec2(0.0, uTime * speed * scale);
  vec2 gi = floor(g);
  g.x += sin(uTime * 1.3 + gi.y * 2.1 + seed) * 0.12;
  vec2 gf = fract(g) - 0.5;
  float hh = hash(gi + seed);
  if (hh < 0.78) return vec3(0.0);
  vec2 off = (vec2(hash(gi + seed + 1.3), hash(gi + seed + 5.9)) - 0.5) * 0.25;
  float rad = 0.07 + 0.13 * hash(gi + seed + 2.2);
  vec2 n = (gf - off) / rad;
  float r2 = dot(n, n);
  float inside = smoothstep(1.0, 1.0 - max(soft * scale, 0.04) / rad, sqrt(r2));
  float z = sqrt(max(1.0 - r2, 0.0));
  float fres = pow(1.0 - z, 3.0);
  float spec = pow(max(dot(normalize(vec3(n, z)), normalize(vec3(-0.45, -0.55, 0.7))), 0.0), 60.0);
  vec3 tint = mix(uC1, vec3(1.0), 0.55);
  return (tint * (fres * 0.9 + 0.05) + vec3(1.0) * spec * 1.4) * inside;
}
vec3 effect(vec2 p, float d, float side, float u){
  vec2 q = p / uRes.y;
  vec2 rc = (p - bandCenter()) / uRes.y;
  float r = length(rc);
  float wr = 0.23 + uBurstT * 0.6;
  float wave = exp(-pow((r - wr) / 0.05, 2.0)) * exp(-uBurstT * 1.1);
  q += normalize(rc + 1e-4) * wave * 0.04;
  float t = uTime * 0.12;
  float c = ridged(q * 3.2 + vec2(t, -t * 0.6) + fbm(q * 2.0 + t) * 0.8);
  c += ridged(q * 5.5 - vec2(t * 0.8, t * 0.3) + 4.0) * 0.6;
  float ray = pow(noise(vec2((p.x + p.y * 0.45) / uRes.y * 7.0 + uTime * 0.05, 1.0)), 3.0);
  vec3 col = mix(uC0, uC2, u) * 0.07;
  if (side < 0.0) {
    col += mix(uC1, uC0, 0.4) * ray * pow(d, 1.2) * 0.75;
    col += uC1 * c * pow(d, 2.5) * 0.45;
  } else {
    col += mix(uC1, vec3(1.0), 0.2) * c * (0.15 + 0.85 * d) * 0.6;
    col += mix(uC0, uC1, 0.5) * ray * (1.0 - d) * 0.12;
  }
  col += bubbles(q, 6.0, 0.18, 0.0, 0.010) * 0.55 + bubbles(q, 13.0, 0.32, 7.0, 0.05) * 0.25;
  col += bubbles(q * vec2(1.0, 0.6), 9.0, 1.6, 3.0, 0.012) * uBurst * 1.3 + bubbles(q, 18.0, 2.4, 11.0, 0.03) * uBurst * 0.8;
  col += mix(uC1, vec3(1.0), 0.3) * ray * uBurst * 0.9 * (side < 0.0 ? d : 1.0 - d);
  col *= 1.0 + wave * 2.2 + uBurst * 0.4;
  col += uC1 * wave * 0.25;
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  vec3 col = vec3(0.0);
  float H = uRes.y;
  for (int k = 0; k < 10; k++) {
    float fk = float(k);
    float h1 = hash(vec2(seed, fk)), h2 = hash(vec2(fk, seed + 3.0));
    vec2 c = s + vec2((h1 - 0.5) * 0.16 * H * big * min(age * 2.5, 1.0) + sin(age * 5.0 + fk) * 0.008 * H, -age * H * (0.1 + 0.22 * h2));
    float rad = H * (0.006 + 0.014 * h2) * big;
    vec2 n = (p - c) / rad;
    float r2 = dot(n, n);
    float z = sqrt(max(1.0 - r2, 0.0));
    float shell = (pow(1.0 - z, 3.0) * 0.9 + pow(max(dot(normalize(vec3(n, z)), normalize(vec3(-0.45, -0.55, 0.7))), 0.0), 50.0) * 1.5) * step(r2, 1.0);
    col += mix(uC1, vec3(1.0), 0.55) * shell * exp(-age * 0.9);
  }
  float rr = length(p - s) / H;
  return col + uC1 * ring(rr, age * 0.4 * big, 0.008) * exp(-age * 3.0) * 0.9 + mix(uC1, vec3(1.0), 0.5) * exp(-rr * rr / 0.0006) * exp(-age * 8.0);
}`,

    // Vitesse : un tunnel de lumière file vers les points (plafond au-dessus, piste au-dessous) ;
    // au jackpot, turbo : tout s'étire et la sortie du tunnel s'embrase.
    vitesse: `
vec3 effect(vec2 p, float d, float side, float u){
  vec2 c = bandCenter();
  float dy = max(abs(p.y - c.y), uBand.w * 0.5) / uRes.y;
  float z = 0.3 / dy;
  float X = (p.x - c.x) / uRes.y / dy * 1.2;
  float zz = z + uWarp * 6.0;
  float blur = 0.05 + uBurst * 0.35;
  float barF = fract(zz * 6.0);
  float bar = exp(-pow((barF - 0.5) / blur, 2.0)) * smoothstep(3.0, 1.0, abs(X));
  float laneX = fract(X / 1.2 + 0.5) - 0.5;
  float lane = exp(-pow(laneX / 0.025, 2.0)) * step(abs(X), 3.2) * (0.35 + 0.65 * step(0.45, fract(zz * 3.0)));
  float sideX = abs(abs(X) - 3.7);
  float rail = exp(-pow(sideX / 0.06, 2.0));
  float trail = rail * (0.3 + 0.7 * smoothstep(0.25 + uBurst * 0.25, 0.0, abs(fract(zz * 1.6 + 0.5 * step(0.0, X)) - 0.5)));
  vec3 col = vec3(0.0);
  float near = smoothstep(0.0, 0.6, d);
  if (side < 0.0) {
    col += mix(uC0, uC1, 0.3) * bar * 0.9 * near;
    col += uC2 * trail * 0.8;
  } else {
    col += uC1 * lane * 0.7 * near;
    col += uC2 * trail * 0.8;
    col += mix(uC0, uC1, 0.3) * bar * 0.25 * near * (0.6 + 0.4 * noise(vec2(X * 30.0, zz * 4.0)));
  }
  col += uC0 * fbm(vec2(X * 0.6, zz * 0.3)) * 0.08 * near;
  float sl = pow(noise(vec2(p.y / uRes.y * 140.0, abs(p.x - c.x) / uRes.y * 2.5 - uTime * 6.0)), 10.0);
  col += mix(uC1, vec3(1.0), 0.4) * sl * uBurst * 5.0 * smoothstep(0.05, 0.3, abs(u - 0.5));
  col += uC2 * rail * uBurst * 1.2;
  col += mix(uC1, vec3(1.0), 0.3) * exp(-d * 6.0) * (0.22 + uBurst * 0.9) * pow(sin(3.14159 * u), 2.0);
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  vec3 col = vec3(0.0);
  float H = uRes.y;
  for (int k = 0; k < 12; k++) {
    float fk = float(k);
    float h1 = hash(vec2(seed, fk)), h2 = hash(vec2(fk, seed + 5.0));
    float dir = h1 < 0.5 ? -1.0 : 1.0;
    float spd = (0.5 + h2) * H * big;
    vec2 vel = vec2(dir * spd, (h2 - 0.5) * 0.2 * H + 0.7 * H * age);
    vec2 head = s + vec2(dir * spd * age, (h2 - 0.5) * 0.2 * H * age + 0.35 * H * age * age);
    vec2 tail = head - vel * 0.06;
    vec2 pa = p - tail, ba = head - tail;
    float hs = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    float dd = length(pa - ba * hs) / H;
    col += mix(uC1, vec3(1.0, 0.9, 0.6), 0.5) * exp(-dd * dd / 0.000005) * hs * exp(-age * 2.2) * 1.6;
  }
  float rr = length(p - s) / H;
  return col + mix(uC1, vec3(1.0), 0.6) * exp(-rr * rr / 0.0008) * exp(-age * 9.0) * 1.5;
}`,

    // Scène : projecteurs de concert qui balaient la fumée depuis les bords ; au jackpot, ils se
    // braquent tous sur les points, stroboscope.
    scene: `
vec3 effect(vec2 p, float d, float side, float u){
  vec2 q = p / uRes.y;
  float smoke = 0.3 + 0.7 * fbm(q * 2.4 + vec2(uTime * 0.05, -uTime * 0.03));
  vec3 col = mix(uC0, uC2, u) * 0.025 * smoke;
  vec2 c = bandCenter();
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec2 o = vec2(uRes.x * (0.07 + fi * 0.143), side < 0.0 ? -uRes.y * 0.03 : uRes.y * 1.03);
    float base = side < 0.0 ? 1.5708 : -1.5708;
    float sweep = base + sin(uTime * (0.32 + 0.06 * fi) + fi * 1.9 + side) * 0.6;
    vec2 tc = c + vec2((fi - 3.0) * uRes.y * 0.12, 0.0) - o;
    float ang = mix(sweep, atan(tc.y, tc.x), uBurst);
    vec2 v = p - o;
    float da = abs(mod(atan(v.y, v.x) - ang + 3.14159, 6.28318) - 3.14159);
    float w = 0.035 + 0.015 * sin(fi * 3.1);
    float dist = length(v) / uRes.y;
    float beam = (exp(-pow(da / w, 2.0)) + exp(-pow(da / (w * 3.5), 2.0)) * 0.2) * smoothstep(0.0, 0.12, dist) * exp(-dist * 0.9);
    col += pal(fi / 7.0 + uTime * 0.03) * beam * smoke * 0.75;
  }
  col *= 1.0 + uBurst * step(0.5, fract(uTime * 11.0)) * 0.9;
  col += mix(uC0, uC1, 0.5) * exp(-d * 5.0) * uBurst * 0.5;
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  float H = uRes.y;
  vec2 o = vec2(s.x + (hash(vec2(seed, 1.7)) - 0.5) * 0.7 * H, s.y < uBand.y ? -0.03 * H : 1.03 * H);
  vec2 v = p - o, t = s - o;
  float da = abs(mod(atan(v.y, v.x) - atan(t.y, t.x) + 3.14159, 6.28318) - 3.14159);
  float L = length(v) / max(length(t), 1.0);
  float beam = exp(-pow(da / (0.04 * big), 2.0)) * smoothstep(1.3, 0.95, L);
  float rr = length(p - s) / H;
  float smoke = 0.5 + 0.7 * fbm(p / H * 6.0 + age * 0.5);
  return pal(hash(vec2(seed, 4.0))) * (beam * 1.1 + exp(-rr * rr / (0.004 * big)) * 0.9) * smoke * exp(-age * 3.5);
}`,

    // Lumières : rangées d'ampoules qui courent comme une enseigne de casino ou de cirque, rideau de
    // velours, éventail de rayons ; au jackpot, les ampoules s'affolent et les confettis tombent.
    lumieres: `
float bulbs(vec2 p, float y, float phase, float flash){
  float s = uRes.y * 0.042;
  float i = floor(p.x / s);
  vec2 cc = vec2((i + 0.5) * s, y);
  float dd = length(p - cc) / s;
  float lit = mix(0.18, 1.0, step(0.6, fract((i + phase) / 3.0)));
  lit = mix(lit, step(0.5, fract(uTime * 7.0 + i * 0.5)), flash);
  return (exp(-dd * dd * 45.0) * 1.3 + exp(-dd * dd * 5.0) * 0.22) * lit;
}
vec3 effect(vec2 p, float d, float side, float u){
  vec2 q = p / uRes.y;
  float folds = 0.55 + 0.45 * sin(q.x * 38.0 + fbm(q * 3.0) * 3.0);
  vec3 col = mix(uC2, uC0, 0.3) * 0.11 * folds * (0.5 + 0.5 * d);
  vec2 c = bandCenter();
  vec2 rc = p - c;
  float rays = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(atan(rc.y, rc.x) * 18.0 + uTime * 0.15));
  col += mix(uC0, uC1, 0.4) * rays * 0.07 * (1.0 - d);
  float m = uRes.y * 0.04;
  float y0 = side < 0.0 ? m : uBand.y + uBand.w + m;
  float y1 = side < 0.0 ? uBand.y - m : uRes.y - m;
  float flash = step(0.25, uBurst);
  float b = bulbs(p, y0, uWarp * 30.0, flash) + bulbs(p, y1, -uWarp * 30.0, flash);
  col += mix(uC1, vec3(1.0, 0.92, 0.75), 0.55) * b;
  vec2 g = q * vec2(18.0, 12.0) + vec2(0.0, -uBurstT * 4.5);
  vec2 gi = floor(g); vec2 gf = fract(g) - 0.5;
  float hh = hash(gi + 21.0);
  float ca = hash(gi + 4.0) * 6.28 + uTime * 4.0;
  vec2 rf = mat2(cos(ca), -sin(ca), sin(ca), cos(ca)) * gf;
  float conf = step(abs(rf.x), 0.16) * step(abs(rf.y), 0.05 + 0.04 * abs(sin(uTime * 6.0 + hh * 9.0))) * step(0.82, hh);
  col += pal(hh * 3.0) * conf * exp(-uBurstT * 0.5) * 1.1;
  float tw = pow(hash(floor(p / 3.0) + floor(uTime * 6.0)), 60.0);
  col += uC1 * tw * 0.6 * (1.0 - d * 0.5);
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  float H = uRes.y;
  vec2 v = p - s;
  float R = H * 0.065 * big * (1.0 + age * 0.3);
  float n = 14.0;
  float i = floor((atan(v.y, v.x) / 6.2832 + 0.5) * n);
  float ac = (i + 0.5) / n * 6.2832 - 3.14159;
  float dd = length(p - (s + vec2(cos(ac), sin(ac)) * R)) / (H * 0.011 * big);
  float lit = step(i, age * 45.0);
  float b = (exp(-dd * dd * 2.0) * 1.4 + exp(-dd * dd * 0.2) * 0.22) * lit;
  float rr = length(v) / H;
  return mix(uC1, vec3(1.0, 0.92, 0.75), 0.5) * b * exp(-age * 1.4) + pal(hash(vec2(seed, 2.0))) * exp(-rr * rr / 0.0015) * exp(-age * 6.0);
}`,

    // Western : soleil couchant qui plonge derrière les points, mesas en silhouette, chaleur qui
    // ondule, poussière ; au jackpot, le soleil lance ses rayons et une bourrasque de poussière passe.
    western: `
vec3 effect(vec2 p, float d, float side, float u){
  vec2 c = bandCenter();
  vec3 col;
  float heat = sin(p.y * 0.12 + uTime * 3.0) * (1.0 - d) * 2.0;
  vec2 pp = p + vec2(heat, 0.0);
  vec2 q = pp / uRes.y;
  float gust = exp(-pow((q.x - (uBurstT * 1.6 - 0.3)) * 2.0, 2.0)) * exp(-uBurstT * 0.6);
  if (side < 0.0) {
    col = mix(uC2 * 0.35, uC0 * 0.9, pow(1.0 - d, 2.2)) * (0.25 + 0.75 * pow(1.0 - d, 1.5));
    vec2 sc = vec2(uRes.x * 0.78, uBand.y + uRes.y * 0.02);
    float sd = length(pp - sc) / uRes.y;
    float R = 0.24;
    col += mix(uC1, vec3(1.0, 0.95, 0.8), 0.35) * smoothstep(R, R - 0.003, sd) * 0.9;
    col += uC1 * exp(-max(sd - R, 0.0) * 9.0) * 0.35;
    vec2 sv = pp - sc;
    float rays = pow(0.5 + 0.5 * sin(atan(sv.y, sv.x) * 26.0 + uTime * 0.4), 6.0) * smoothstep(R, R + 0.05, sd);
    col += uC1 * rays * (0.05 + uBurst * 0.6) * exp(-(sd - R) * 2.0);
    float x = q.x;
    float h = uRes.y * (0.012 + 0.085 * smoothstep(0.42, 0.52, noise(vec2(x * 2.6, 3.0))) + 0.012 * noise(vec2(x * 22.0, 1.0)));
    float above = uBand.y - p.y;
    col = mix(col, uC2 * 0.06, smoothstep(h + 1.0, h - 1.0, above));
    float dust = fbm(vec2(q.x * 1.5 - uTime * 0.04, q.y * 9.0));
    col += uC1 * pow(dust, 3.0) * 0.25 * (1.0 - d) + uC1 * pow(dust, 2.0) * gust * 0.8;
  } else {
    float dy = max(p.y - c.y, uBand.w * 0.5) / uRes.y;
    float z = 0.25 / dy;
    float X = (p.x - c.x) / uRes.y / dy * 0.25;
    float rip = 0.5 + 0.5 * sin(z * 55.0 + noise(vec2(X * 3.0, z * 2.0)) * 6.0);
    vec3 sand = mix(uC2 * 0.25, uC0 * 0.75, rip) * exp(-d * 1.6) * (0.4 + 0.6 * exp(-abs(X) * 0.5));
    col = sand + uC1 * exp(-d * 7.0) * 0.3;
    float dust = fbm(vec2(q.x * 1.2 - uTime * 0.06, q.y * 6.0));
    col += uC1 * pow(dust, 2.0) * gust * 0.9;
  }
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  float H = uRes.y;
  vec2 v = (p - s) / H;
  float R = (0.025 + age * 0.2) * big;
  float n = fbm(v * 12.0 / big + seed + vec2(age * 0.8, 0.0));
  float cloud = smoothstep(1.0, 0.25, length(v * vec2(0.8, 1.2)) / R) * n;
  vec3 col = mix(uC0, uC1, n) * cloud * exp(-age * 1.1) * 2.4;
  for (int k = 0; k < 10; k++) {
    float fk = float(k);
    float ang = hash(vec2(seed, fk)) * 6.2832;
    float spd = (0.15 + 0.3 * hash(vec2(fk, seed))) * big;
    vec2 g = s + vec2(cos(ang), sin(ang) - 0.6) * spd * H * age + vec2(0.0, 0.45 * H * age * age);
    float rr = length(p - g) / H;
    col += mix(uC1, vec3(1.0, 0.9, 0.7), 0.4) * exp(-rr * rr / 0.00002) * exp(-age * 1.8) * 1.5;
  }
  return col;
}`,

    // Sortilège : filaments de lumière qui ondulent comme une fumée enchantée, et une flamme magique
    // qui borde les points ; au jackpot, elle s'embrase et monte jusqu'aux bords.
    sortilege: `
vec3 effect(vec2 p, float d, float side, float u){
  vec2 q = p / uRes.y;
  vec3 col = mix(uC0, uC2, u) * 0.03;
  float t = uTime * 0.06;
  float w = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float f = sin((q.y * 1.5 + fbm(q * (1.4 + fi * 0.5) + vec2(t * (1.0 + fi * 0.4), fi * 7.0)) * 2.2) * (22.0 + fi * 9.0));
    w += exp(-abs(f) * (14.0 - fi * 3.0)) * (0.6 - fi * 0.15);
  }
  col += pal(fbm(q * 1.2 + t) * 1.5) * w * 0.55 * (0.35 + 0.65 * d);
  float height = 0.22 + uBurst * 0.95;
  float n = fbm(vec2(q.x * 5.0, d * 3.5 - uTime * 1.6));
  float flame = smoothstep(0.0, 0.5, n * 1.3 - d / height);
  float core = smoothstep(0.3, 0.9, n * 1.3 - d / height);
  col += mix(uC0, uC1, flame) * flame * 0.75 + mix(uC1, vec3(1.0), 0.5) * core * 0.6;
  vec2 g = q * vec2(20.0, 14.0) + vec2(0.0, uTime * 0.25 * side);
  vec2 gi = floor(g); vec2 gf = fract(g) - 0.5;
  float hh = hash(gi + 31.0);
  float sp = exp(-dot(gf, gf) * 260.0) * step(0.86, hh) * (0.5 + 0.5 * sin(uTime * 2.5 + hh * 30.0));
  col += mix(uC2, vec3(1.0), 0.4) * sp * 0.9;
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  float H = uRes.y;
  vec3 col = vec3(0.0);
  for (int k = 0; k < 14; k++) {
    float fk = float(k);
    for (int j = 0; j < 4; j++) {
      float a2 = age - float(j) * 0.03;
      if (a2 < 0.0) continue;
      float a = fk / 14.0 * 6.2832 + a2 * 7.0 + seed;
      float r = H * (0.008 + a2 * 0.17) * big * (0.8 + 0.4 * hash(vec2(fk, seed)));
      float rr = length(p - (s + vec2(cos(a), sin(a)) * r)) / H;
      col += pal(fk / 14.0) * exp(-rr * rr / 0.00003) * exp(-age * 1.7) * (1.6 - float(j) * 0.35);
    }
  }
  float rr = length(p - s) / H;
  return col + mix(uC0, uC1, 0.5) * exp(-rr / (0.05 * big)) * exp(-age * 3.0) * 0.8;
}`,

    // Circuit : pistes de circuit imprimé qui alimentent les points, des impulsions courent vers la
    // bande ; au jackpot, une décharge allume toutes les pistes. Monde des thèmes sans monde.
    circuit: `
vec3 effect(vec2 p, float d, float side, float u){
  float s = uRes.y * 0.022;
  float room = side < 0.0 ? uBand.y : uRes.y - uBand.y - uBand.w;
  float dpx = d * room;
  float i = floor(p.x / s);
  float h = hash(vec2(i, side));
  float start = 0.25 + 0.75 * hash(vec2(i, side + 5.0));
  float jog = 0.15 + 0.5 * hash(vec2(i, side + 9.0));
  float shift = (hash(vec2(i, side + 13.0)) > 0.5 ? 1.0 : -1.0) * s * 0.5 * smoothstep(jog * room - s * 0.5, jog * room + s * 0.5, dpx);
  float x = (i + 0.5) * s + shift;
  float on = step(0.4, h) * step(d, start);
  float line = exp(-pow((p.x - x) / 1.2, 2.0)) * on;
  vec2 pc = vec2(x, side < 0.0 ? uBand.y - start * room : uBand.y + uBand.w + start * room);
  float pr = length(p - pc);
  float pad = (smoothstep(s * 0.28, s * 0.22, pr) - smoothstep(s * 0.16, s * 0.1, pr)) * step(0.4, h);
  float ph = fract(d * 1.5 + uWarp * (1.2 + h) + h * 7.0);
  float pulse = exp(-pow((ph - 0.5) / 0.03, 2.0)) * line;
  vec3 col = mix(uC0, uC2, u) * 0.03;
  col += uC0 * (line * 0.22 + pad * 0.5) * (1.0 + uBurst * 3.0);
  col += mix(uC1, vec3(1.0), 0.3) * (pulse * 1.4 + exp(-pow((p.x - x) / 6.0, 2.0)) * on * exp(-pow((ph - 0.5) / 0.05, 2.0)) * 0.3);
  col += mix(uC0, uC1, 0.5) * exp(-d * 5.0) * (0.12 + uBurst * 0.6);
  return col;
}
vec3 hit(vec2 p, vec2 s, float age, float big, float seed){
  float H = uRes.y;
  vec2 v = p - s;
  float m = abs(v.x) + abs(v.y);
  float front = age * H * 0.9 * big;
  float ln = max(exp(-pow(v.y / 1.6, 2.0)), exp(-pow(v.x / 1.6, 2.0))) * smoothstep(H * 0.5 * big, H * 0.2 * big, m);
  float pulse = exp(-pow((m - front) / (H * 0.012), 2.0));
  float sq = max(abs(v.x), abs(v.y)) / H;
  float node = smoothstep(0.013, 0.010, sq) - smoothstep(0.008, 0.005, sq);
  return mix(uC1, vec3(1.0), 0.4) * (ln * (pulse * 1.8 + step(m, front) * 0.35) * exp(-age * 1.5) + node * exp(-age * 2.0) * 1.3) + uC0 * exp(-sq * sq / 0.0008) * exp(-age * 5.0);
}`,
  };

  /** Source complète du shader d'un monde (essais : compilés tous dans Chromium). */
  function fragmentSource(world) {
    return COMMON + DMD + MAIN + (WORLDS[world] ?? WORLDS.circuit);
  }

  function env(age, rise, hold, fall) {
    if (age < 0) return 0;
    if (age < rise) return age / rise;
    if (age < rise + hold) return 1;
    return Math.max(0, 1 - (age - rise - hold) / fall);
  }

  const JACKPOT_K = 1.2;

  /**
   * État des réactions à l'instant t : list [{ kind, side, at, seed }] dans l'ordre d'arrivée,
   * warpBase la part du voyage déjà acquise par les jackpots oubliés.
   */
  function stateAt(t, list, warpBase = 0) {
    const ev = new Float32Array(MAX * 4);
    const visual = list.filter((e) => CODES[e.kind] && t - e.at < 4 && e.at <= t).slice(-MAX);
    visual.forEach((e, i) => ev.set([CODES[e.kind], e.side || 0, t - e.at, e.seed], i * 4));
    const last = (kind) => {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].kind === kind && list[i].at <= t) return t - list[i].at;
      return Infinity;
    };
    const sinceJ = last('jackpot');
    const warp = t * 0.1 + warpBase + 0.9 * list.filter((e) => e.kind === 'jackpot' && e.at <= t).reduce((s, e) => s + (1 - Math.exp(-JACKPOT_K * (t - e.at))) / JACKPOT_K, 0);
    // Réveil : une nouvelle table naît vite de la bande (wake), un début de partie plus lentement.
    const wakes = [last('wake') * 2.4, last('game-start') * 1.1].filter(Number.isFinite);
    return {
      ev,
      burst: Number.isFinite(sinceJ) ? Math.exp(-JACKPOT_K * sinceJ) : 0,
      since: Number.isFinite(sinceJ) ? sinceJ : 99,
      warp,
      fever: env(last('multiball'), 0.5, 7, 1.5),
      dim: Math.max(env(last('drain'), 0.25, 1.4, 1.2), env(last('gi'), 0.05, 1.2, 0.3) * 0.8),
      tilt: env(last('tilt'), 0.05, 2.2, 0.6),
      wake: wakes.length ? Math.min(1.25, Math.min(...wakes)) : 1.25,
    };
  }

  function rgb(hex, fallback) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return fallback;
    return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  }

  const el = (tag, className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  };

  /**
   * Fond dans `holder` (la couche des points de la zone du DMD) : le canevas en dessous de tout,
   * l'en-tête au-dessus. undefined si WebGL manque : l'afficheur à points reste seul, sur du noir.
   */
  function create(holder) {
    const canvas = el('canvas', 'fond-fulldmd');
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!gl) return undefined;
    const head = el('div', 'fond-fulldmd-tete');
    const logo = el('div', 'fond-fulldmd-logo');
    const logoImg = el('img');
    logoImg.alt = '';
    logoImg.decoding = 'async';
    const logoShine = el('div', 'fond-fulldmd-logo-eclat');
    logo.append(logoImg, logoShine);
    const words = el('div', 'fond-fulldmd-mots');
    const title = el('div', 'fond-fulldmd-titre');
    const titleText = el('span');
    const titleShine = el('span', 'fond-fulldmd-titre-eclat');
    titleShine.setAttribute('aria-hidden', 'true');
    title.append(titleText, titleShine);
    const maker = el('div', 'fond-fulldmd-fabricant');
    words.append(title, maker);
    head.append(logo, words);
    head.hidden = true;
    logoImg.addEventListener('error', () => logo.classList.add('absent'));
    logoImg.addEventListener('load', () => logo.classList.remove('absent'));
    holder.prepend(canvas, head);

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const texture = (unit) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };
    const dotsTex = texture(0);
    const rgbTex = texture(1);
    const lum = new Uint8Array(128 * 32);
    const colors = new Uint8Array(128 * 32 * 3);
    let hasRgb = false;
    const upload = () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dotsTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 128, 32, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, lum);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, rgbTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 128, 32, 0, gl.RGB, gl.UNSIGNED_BYTE, colors);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
    upload();

    // Un programme par monde, compilé à sa première table et gardé.
    const programs = new Map();
    function program(world) {
      if (programs.has(world)) return programs.get(world);
      const shader = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Fond FullDMD (${world}) : ${gl.getShaderInfoLog(s)}`);
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fragmentSource(world)));
      gl.linkProgram(prog);
      const names = ['uTime', 'uRes', 'uBand', 'uC0', 'uC1', 'uC2', 'uDmd', 'uDots', 'uRgb', 'uHasRgb', 'uBurst', 'uBurstT', 'uWarp', 'uEv[0]', 'uFever', 'uDim', 'uTilt', 'uWake'];
      const entry = { prog, attr: gl.getAttribLocation(prog, 'a'), u: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)])) };
      programs.set(world, entry);
      return entry;
    }

    const t0 = performance.now();
    const clock = () => ((performance.now() - t0) / 1000) % TIME_WRAP;
    /** Événements récents, dans l'ordre d'arrivée ; les plus vieux s'oublient. */
    let list = [];
    let warpBase = 0;
    let seedCount = 0;
    let view;
    let area = { x: 0, y: 0.375, width: 1, height: 0.25 };
    let dmd = [1, 0.42, 0.1];
    let phase;
    let frame = 0;
    /** Heure du dernier dessin : en partie, 30 images par seconde au plus (VPX garde la carte graphique). */
    let drawnAt = 0;
    let lost = false;
    let failed = false;

    function event(kind, side = 0) {
      const t = clock();
      // Le temps vient de repartir de zéro : les anciens événements n'ont plus de sens.
      if (list.length && list[list.length - 1].at > t) {
        list = [];
        warpBase = 0;
      }
      list.push({ kind, side: side < 0 ? -1 : side > 0 ? 1 : 0, at: t, seed: (seedCount++ * 13.7 + t * 3.1) % 97 });
      // Au-delà de 12 s, un événement ne se voit plus (le multiball dure 9 s) ; un jackpot oublié laisse son voyage acquis.
      const keep = [];
      for (const e of list) {
        if (t - e.at < 12) keep.push(e);
        else if (e.kind === 'jackpot') warpBase += 0.9 / JACKPOT_K;
      }
      list = keep.slice(-40);
    }

    function head_(v, a) {
      const titled = Boolean(v?.title);
      // L'en-tête va dans la plus grande marge, si elle est assez haute pour le lire.
      const above = a.y;
      const below = 1 - a.y - a.height;
      const room = Math.max(above, below);
      head.hidden = !titled || room < 0.12;
      if (head.hidden) return;
      const top = above >= below;
      Object.assign(head.style, top ? { top: '0', bottom: '' } : { top: '', bottom: '0' });
      head.style.height = `${room * 100}%`;
      if (titleText.textContent !== v.title) {
        titleText.textContent = v.title;
        titleShine.textContent = v.title;
      }
      maker.textContent = v.maker ?? '';
      maker.hidden = !v.maker;
      const c = v.colors ?? [];
      head.style.setProperty('--fond-c0', c[0] ?? '#19c3b3');
      head.style.setProperty('--fond-c1', c[1] ?? c[0] ?? '#8be23a');
      if (v.wheel) {
        if (logoImg.getAttribute('src') !== v.wheel) {
          logo.classList.remove('absent');
          logoImg.src = v.wheel;
          logoShine.style.setProperty('-webkit-mask-image', `url("${v.wheel.replace(/"/g, '%22')}")`);
        }
      } else {
        logo.classList.add('absent');
        logoImg.removeAttribute('src');
      }
    }

    function draw() {
      frame = 0;
      if (!view || lost || failed) return;
      frame = requestAnimationFrame(draw);
      const now = performance.now();
      if (phase === 'playing' && now - drawnAt < GAME_FRAME_MS) return;
      drawnAt = now;
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (!cw || !ch) return;
      const scale = Math.min(window.devicePixelRatio || 1, MAX_WIDTH / cw);
      const W = Math.max(1, Math.round(cw * scale));
      const H = Math.max(1, Math.round(ch * scale));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      let p;
      try {
        p = program(view.world);
      } catch (error) {
        failed = true;
        console.warn(error.message);
        holder.classList.remove('fond');
        return;
      }
      const t = clock();
      const st = stateAt(t, list, warpBase);
      const pal = view.colors ?? [];
      const c0 = rgb(pal[0], [0.1, 0.76, 0.7]);
      const c1 = rgb(pal[1], c0);
      const c2 = rgb(pal[2], c1);
      gl.viewport(0, 0, W, H);
      gl.useProgram(p.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(p.attr);
      gl.vertexAttribPointer(p.attr, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dotsTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, rgbTex);
      const u = p.u;
      gl.uniform1i(u.uDots, 0);
      gl.uniform1i(u.uRgb, 1);
      gl.uniform1f(u.uHasRgb, hasRgb ? 1 : 0);
      gl.uniform3fv(u.uC0, c0);
      gl.uniform3fv(u.uC1, c1);
      gl.uniform3fv(u.uC2, c2);
      gl.uniform3fv(u.uDmd, dmd);
      gl.uniform1f(u.uTime, t);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform4f(u.uBand, area.x * W, area.y * H, area.width * W, area.height * H);
      gl.uniform1f(u.uBurst, st.burst);
      gl.uniform1f(u.uBurstT, st.since);
      gl.uniform1f(u.uWarp, st.warp);
      gl.uniform4fv(u['uEv[0]'], st.ev);
      gl.uniform1f(u.uFever, st.fever);
      gl.uniform1f(u.uDim, st.dim);
      gl.uniform1f(u.uTilt, st.tilt);
      gl.uniform1f(u.uWake, st.wake);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      lost = true;
      holder.classList.remove('fond');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      programs.clear();
      upload();
      if (view) {
        holder.classList.add('fond');
        if (!frame) draw();
      }
    });

    return {
      /** Ce qu'il faut dessiner : la vue du processus principal (undefined : plus de fond), la place des points, leur couleur, la phase. */
      update(next, place, dmdColor, nextPhase) {
        if (place) area = place;
        dmd = rgb(dmdColor, dmd);
        // Nouvelle table : le monde naît de la bande ; lancement : la bille part.
        if (next && next.key !== view?.key) event('wake');
        if (nextPhase === 'loading' && phase !== 'loading' && next) event('launch');
        // Partie : le DMD de VPX se pose dans la bande ; l'image du front-end n'y reste pas.
        if (nextPhase === 'playing' && phase !== 'playing') {
          lum.fill(0);
          hasRgb = false;
          if (!lost) upload();
        }
        phase = nextPhase;
        view = next;
        const on = Boolean(view) && !lost && !failed;
        holder.classList.toggle('fond', on);
        canvas.hidden = !on;
        head_(on ? view : undefined, area);
        if (on && !frame) draw();
        if (!on && frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      },
      /** Image du DMD (128 × 32 nuances de 0 à 15), et la couleur de chaque point s'il y en a. */
      dots(points, pointColors) {
        if (!points || points.length !== lum.length || lost) return;
        for (let i = 0; i < lum.length; i++) lum[i] = LEVELS[points[i] & 15];
        hasRgb = Boolean(pointColors && pointColors.length === colors.length);
        if (hasRgb) colors.set(pointColors);
        upload();
      },
      event,
      /** Le fond se dessine (sinon : l'afficheur à points habituel). */
      active: () => Boolean(view) && !lost && !failed,
      destroy() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        view = undefined;
        holder.classList.remove('fond');
        canvas.remove();
        head.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      },
    };
  }

  window.CyberFullDmdBackdrop = { create, fragmentSource, vertexSource: VERT, worlds: Object.keys(WORLDS), stateAt, CODES };
})();
