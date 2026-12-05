// Jeu de rythme : analyse d'un morceau et partitions.
//
// Pur calcul, sans DOM : chargé par le Web Worker de l'analyse (rythme-worker.js, importScripts), par
// la page du playfield (règles des couloirs) et par les tests (Node, module.exports). Le son arrive
// déjà décodé, en mono à 22 050 Hz : les octets du morceau ne passent jamais par le processus principal.
//
//   analyser(echantillons, frequence, progression?) -> analyse (tempo, temps, attaques par bande, intensité)
//   partition(analyse, niveau)                     -> { niveau, couloirs, notes: [{ t, l: [couloir…], n? }] }
//   partitions(analyse)                            -> les quatre niveaux
//   jouable(partition)                             -> liste des infractions (vide : jouable)

(function (racine) {
  'use strict';

  /** Change à chaque évolution du calcul : les partitions en cache sont refaites. */
  const VERSION = 2;
  const FREQUENCE = 22050;
  const FENETRE = 1024;
  const PAS = 256;

  /** Couloirs, de gauche à droite sur l'écran, et la main qui les joue. */
  const COULOIRS = ['start', 'magnaG', 'flipG', 'flipD', 'magnaD', 'lancer'];
  const MAIN = { start: 'g', magnaG: 'g', flipG: 'g', flipD: 'd', magnaD: 'd', lancer: 'd' };
  const LOINTAINS = new Set(['start', 'lancer']);

  /** Bandes du flux spectral, en Hz : graves, bas-médiums, médiums, aigus. */
  const BANDES = [
    [30, 150],
    [150, 600],
    [600, 2500],
    [2500, 10000],
  ];

  /**
   * Niveaux (concept, « Difficultés ») : grille (subdivisions du temps), densité visée (notes par
   * seconde au plus fort), écarts minimaux en secondes (toutes notes ; même main, même bouton ; même main,
   * autre bouton ; vers Start ou Lancer), accords, nudge, temps de vol des volumes ; notes tenues (durée
   * minimale et écart entre deux tenues, en s) et taille des solos (notes).
   */
  const NIVEAUX = {
    eveil: { grille: 1, densite: 1.1, ecart: 0.3, meme: 0.33, change: 0.4, lointain: 0.6, accords: false, couloirs: ['magnaG', 'flipG', 'flipD', 'magnaD'], nudge: false, vol: 1.9, tenue: 0.75, tenueEspace: 6, solo: 6 },
    normal: { grille: 2, densite: 2.1, ecart: 0.15, meme: 0.19, change: 0.24, lointain: 0.45, accords: true, couloirs: ['magnaG', 'flipG', 'flipD', 'magnaD'], nudge: false, vol: 1.6, tenue: 0.6, tenueEspace: 5, solo: 8 },
    difficile: { grille: 4, densite: 3.1, ecart: 0.1, meme: 0.13, change: 0.17, lointain: 0.36, accords: true, couloirs: COULOIRS, nudge: false, vol: 1.35, tenue: 0.5, tenueEspace: 4, solo: 10 },
    virtuose: { grille: 4, densite: 4.2, ecart: 0.085, meme: 0.1, change: 0.14, lointain: 0.3, accords: true, couloirs: COULOIRS, nudge: true, vol: 1.15, tenue: 0.45, tenueEspace: 3.5, solo: 12 },
  };
  const ORDRE_NIVEAUX = ['eveil', 'normal', 'difficile', 'virtuose'];
  /** Deux appuis d'un accord : écart toléré entre eux (s). */
  const ACCORD_TOLERANCE = 0.04;
  /** Deux nudges : écart minimal (s). */
  const NUDGE_ECART = 1.5;
  /** Note tenue : durée maximale (s). */
  const TENUE_MAX = 2.5;
  /** Solos : un toutes les SOLO_ESPACE secondes au plus, jamais avant SOLO_DEBUT (on se met en jambes). */
  const SOLO_ESPACE = 40;
  const SOLO_DEBUT = 12;

  // ---------------------------------------------------------------------------------------------
  // Spectre

  /** Transformée de Fourier rapide en place (radix 2), parties réelle et imaginaire. */
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let x = re[i]; re[i] = re[j]; re[j] = x;
        x = im[i]; im[i] = im[j]; im[j] = x;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wr = Math.cos(ang);
      const wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1;
        let ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const a = i + k;
          const b = a + len / 2;
          const xr = re[b] * cr - im[b] * ci;
          const xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
          const t = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = t;
        }
      }
    }
  }

  function percentile(valeurs, p) {
    const tri = Array.from(valeurs).sort((a, b) => a - b);
    if (!tri.length) return 0;
    return tri[Math.min(tri.length - 1, Math.max(0, Math.round((p / 100) * (tri.length - 1))))];
  }

  /** Moyenne glissante centrée de demi-largeur `r`. */
  function lisse(v, r) {
    const n = v.length;
    const out = new Float32Array(n);
    let s = 0;
    let a = 0;
    let b = -1;
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - r);
      const hi = Math.min(n - 1, i + r);
      while (b < hi) s += v[++b];
      while (a < lo) s -= v[a++];
      out[i] = s / (hi - lo + 1);
    }
    return out;
  }

  /**
   * Analyse du morceau : flux spectral par bande, attaques, tempo, temps et temps forts, intensité.
   * `progression(fraction, etape)` est appelé de temps en temps (écran « Analyse »).
   */
  function analyser(echantillons, frequence, progression) {
    const sr = frequence || FREQUENCE;
    const fps = sr / PAS;
    const trames = Math.max(0, Math.floor((echantillons.length - FENETRE) / PAS) + 1);
    const prog = typeof progression === 'function' ? progression : () => {};
    const hann = new Float32Array(FENETRE);
    for (let i = 0; i < FENETRE; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FENETRE);
    const binHz = sr / FENETRE;
    const bornes = BANDES.map(([lo, hi]) => [Math.max(1, Math.round(lo / binHz)), Math.min(FENETRE / 2 - 1, Math.round(hi / binHz))]);
    const flux = BANDES.map(() => new Float32Array(trames));
    const energie = new Float32Array(trames);
    const centre = new Float32Array(trames);
    const re = new Float32Array(FENETRE);
    const im = new Float32Array(FENETRE);
    let avant = new Float32Array(FENETRE / 2);
    let maintenant = new Float32Array(FENETRE / 2);
    const palier = Math.max(1, Math.floor(trames / 40));
    for (let f = 0; f < trames; f++) {
      const o = f * PAS;
      let rms = 0;
      for (let i = 0; i < FENETRE; i++) {
        const x = echantillons[o + i];
        rms += x * x;
        re[i] = x * hann[i];
        im[i] = 0;
      }
      energie[f] = Math.sqrt(rms / FENETRE);
      fft(re, im);
      let num = 0;
      let den = 0;
      for (let k = 1; k < FENETRE / 2; k++) {
        const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
        // Compression logarithmique : une attaque douce compte, un coup fort n'écrase pas tout.
        maintenant[k] = Math.log1p(100 * m);
        if (k >= bornes[1][0] && k <= bornes[2][1]) {
          num += k * m;
          den += m;
        }
      }
      centre[f] = den > 0 ? (num / den) * binHz : 0;
      if (f > 0) {
        for (let b = 0; b < bornes.length; b++) {
          let s = 0;
          for (let k = bornes[b][0]; k <= bornes[b][1]; k++) {
            const d = maintenant[k] - avant[k];
            if (d > 0) s += d;
          }
          flux[b][f] = s / (bornes[b][1] - bornes[b][0] + 1);
        }
      }
      const t = avant;
      avant = maintenant;
      maintenant = t;
      if (f % palier === 0) prog(0.1 + 0.6 * (f / trames), 'attaques');
    }

    // Attaques par bande : seuil adaptatif (moyenne locale + écart), pic local.
    const normes = flux.map((v) => percentile(v, 97) || 1);
    const attaques = [];
    const enveloppe = new Float32Array(trames);
    for (let b = 0; b < flux.length; b++) {
      const v = flux[b].map((x) => x / normes[b]);
      for (let f = 0; f < trames; f++) enveloppe[f] += v[f] * (b === 0 ? 1.2 : 1);
      const moyenne = lisse(v, Math.round(0.12 * fps));
      const voisin = Math.max(1, Math.round(0.035 * fps));
      for (let f = 1; f < trames - 1; f++) {
        const x = v[f];
        const seuil = moyenne[f] * 1.25 + 0.12;
        if (x < seuil) continue;
        let pic = true;
        for (let j = Math.max(0, f - voisin); j <= Math.min(trames - 1, f + voisin) && pic; j++) if (v[j] > x) pic = false;
        if (!pic) continue;
        attaques.push({ t: f / fps, b, force: Math.min(2, x - seuil + 0.2), hauteur: centre[f] });
      }
    }
    attaques.sort((a, b) => a.t - b.t);
    prog(0.75, 'tempo');

    // Tempo : autocorrélation de l'enveloppe, préférence douce autour de 120 BPM.
    const env = lisse(enveloppe, 1);
    let m = 0;
    for (let f = 0; f < trames; f++) m += env[f];
    m /= Math.max(1, trames);
    const centree = env.map((x) => Math.max(0, x - m));
    const lagMin = Math.floor((60 / 190) * fps);
    const lagMax = Math.ceil((60 / 70) * fps);
    const ac = new Float32Array(lagMax + 2);
    for (let lag = lagMin - 1; lag <= lagMax + 1; lag++) {
      let s = 0;
      for (let f = lag; f < trames; f++) s += centree[f] * centree[f - lag];
      ac[lag] = s / Math.max(1, trames - lag);
    }
    let meilleur = lagMin;
    let note = -Infinity;
    for (let lag = lagMin; lag <= lagMax; lag++) {
      // Un tempo vaut aussi par ses doubles : l'autocorrélation à 2× et 4× le confirme.
      const double = 2 * lag < ac.length ? ac[2 * lag] : 0;
      const bpm = (60 * fps) / lag;
      const prefere = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
      const s = (ac[lag] + 0.5 * double) * prefere;
      if (s > note) {
        note = s;
        meilleur = lag;
      }
    }
    // Affinage parabolique.
    const a0 = ac[meilleur - 1] || 0;
    const a1 = ac[meilleur];
    const a2 = ac[meilleur + 1] || 0;
    const courbure = a0 - 2 * a1 + a2;
    const periode = meilleur + (courbure < 0 ? (0.5 * (a0 - a2)) / courbure : 0);
    const bpm = (60 * fps) / periode;
    prog(0.85, 'temps');

    // Temps : programmation dynamique (suivi des battements), écart à la période pénalisé.
    const P = periode;
    const score = new Float32Array(trames);
    const prec = new Int32Array(trames).fill(-1);
    for (let f = 0; f < trames; f++) {
      let best = 0;
      let arg = -1;
      const lo = Math.max(0, Math.floor(f - 2 * P));
      const hi = Math.floor(f - P / 2);
      for (let j = lo; j <= hi; j++) {
        const r = Math.log((f - j) / P);
        const s = score[j] - 400 * r * r;
        if (s > best || arg < 0) {
          best = s;
          arg = j;
        }
      }
      score[f] = env[f] + (arg >= 0 ? Math.max(0, best) : 0);
      prec[f] = arg >= 0 && best > 0 ? arg : -1;
    }
    let fin = trames - 1;
    for (let f = Math.max(0, trames - Math.ceil(P)); f < trames; f++) if (score[f] > score[fin]) fin = f;
    const temps = [];
    for (let f = fin; f >= 0; f = prec[f]) {
      temps.push(f / fps);
      if (prec[f] < 0) break;
    }
    temps.reverse();
    // Le début du morceau (avant le premier temps suivi) : prolongé à la période.
    while (temps.length && temps[0] - P / fps > 0.2) temps.unshift(temps[0] - P / fps);

    // Temps forts : la phase de la mesure (4 temps) où les graves frappent le plus.
    const grave = flux[0];
    const phases = [0, 0, 0, 0];
    temps.forEach((t, i) => {
      const f = Math.round(t * fps);
      let s = 0;
      for (let j = Math.max(0, f - 2); j <= Math.min(trames - 1, f + 2); j++) s = Math.max(s, grave[j] / normes[0] + enveloppe[j] * 0.25);
      phases[i % 4] += s;
    });
    const phase = phases.indexOf(Math.max(...phases));
    const fortsTemps = temps.filter((_, i) => i % 4 === phase);

    // Intensité : densité d'attaques et énergie, lissées sur 2 s, rapportées à leur haut (une valeur par 1/10 s).
    // Sans étirer le bas : un morceau égal reste égal, au lieu de grossir ses petites variations.
    const pasI = Math.max(1, Math.round(fps / 10));
    const frappes = new Float32Array(trames);
    for (const a of attaques) frappes[Math.min(trames - 1, Math.round(a.t * fps))] += a.force;
    const densite = lisse(frappes, Math.round(fps));
    const brut = lisse(energie, Math.round(fps));
    const hautD = percentile(densite, 95) || 1;
    const hautE = percentile(brut, 95) || 1;
    const intensite = [];
    for (let f = 0; f < trames; f += pasI) {
      const x = 0.6 * Math.pow(Math.min(1.2, densite[f] / hautD), 1.5) + 0.4 * Math.pow(Math.min(1.2, brut[f] / hautE), 2);
      intensite.push(Math.round(100 * Math.min(1, Math.max(0, x))) / 100);
    }

    // Aperçu pour l'écran d'analyse : forme d'onde réduite à 480 points.
    const points = 480;
    const forme = [];
    const parPoint = Math.max(1, Math.floor(echantillons.length / points));
    for (let p = 0; p < points; p++) {
      let crete = 0;
      for (let i = p * parPoint; i < Math.min(echantillons.length, (p + 1) * parPoint); i += 8) crete = Math.max(crete, Math.abs(echantillons[i]));
      forme.push(Math.round(crete * 1000) / 1000);
    }
    prog(0.95, 'partitions');

    // Une trame est datée par son début, mais l'attaque se voit quand elle atteint le milieu de la fenêtre.
    const milieu = FENETRE / 2 / sr;
    const date = (t) => arrondi(t + milieu);
    return {
      version: VERSION,
      duree: echantillons.length / sr,
      bpm: Math.round(bpm * 10) / 10,
      temps: temps.map(date),
      fortsTemps: fortsTemps.map(date),
      attaques: attaques.map((a) => ({ t: date(a.t), b: a.b, force: Math.round(a.force * 100) / 100, hauteur: Math.round(a.hauteur) })),
      intensite,
      forme,
    };
  }

  function arrondi(t) {
    return Math.round(t * 1000) / 1000;
  }

  // ---------------------------------------------------------------------------------------------
  // Partition

  /** Intensité (0 à 1) au temps t. */
  function intensiteA(analyse, t) {
    const i = Math.min(analyse.intensite.length - 1, Math.max(0, Math.round(t * 10)));
    return analyse.intensite[i] ?? 0.5;
  }

  /** Grille des temps subdivisés : chaque point, son rang dans le temps (0 = sur le temps) et s'il est fort. */
  function grille(analyse, sub) {
    const forts = new Set(analyse.fortsTemps.map((t) => Math.round(t * 1000)));
    const points = [];
    const temps = analyse.temps;
    for (let i = 0; i < temps.length; i++) {
      const t0 = temps[i];
      const t1 = i + 1 < temps.length ? temps[i + 1] : t0 + (i > 0 ? t0 - temps[i - 1] : 0.5);
      for (let s = 0; s < sub; s++) points.push({ t: t0 + ((t1 - t0) * s) / sub, rang: s, fort: s === 0 && forts.has(Math.round(t0 * 1000)), pas: (t1 - t0) / sub });
    }
    return points;
  }

  /**
   * Partition d'un niveau. Les attaques sont calées sur la grille du niveau, retenues par force (plus
   * facilement dans les passages intenses), puis posées sur les couloirs : une bande donne une famille de
   * couloirs, la hauteur du son choisit le côté, les mains alternent quand le rythme presse. Tout ce qui
   * enfreindrait les règles de jouabilité est écarté (jouable() le vérifie).
   */
  function partition(analyse, niveau) {
    const n = NIVEAUX[niveau];
    if (!n) throw new Error(`niveau inconnu : ${niveau}`);
    const points = grille(analyse, n.grille);
    // Force de chaque point de grille : la plus forte attaque à portée, par bande.
    const att = analyse.attaques;
    let j = 0;
    const candidats = [];
    for (const p of points) {
      const portee = Math.min(0.07, p.pas * 0.5 || 0.07);
      while (j < att.length && att[j].t < p.t - portee) j++;
      const parBande = [0, 0, 0, 0];
      const hauteurs = [0, 0, 0, 0];
      for (let k = j; k < att.length && att[k].t <= p.t + portee; k++) {
        if (att[k].force > parBande[att[k].b]) {
          parBande[att[k].b] = att[k].force;
          hauteurs[att[k].b] = att[k].hauteur;
        }
      }
      const force = Math.max(...parBande);
      if (force <= 0) continue;
      const bande = parBande.indexOf(force);
      const intense = intensiteA(analyse, p.t);
      const bonus = p.fort ? 0.35 : p.rang === 0 ? 0.18 : p.rang === n.grille / 2 ? 0.06 : 0;
      candidats.push({ t: p.t, force, bande, parBande, hauteur: hauteurs[bande] || hauteurs.find(Boolean) || 0, intense, fort: p.fort, surTemps: p.rang === 0, note: (force + bonus) * (0.55 + 0.9 * intense) });
    }
    // Densité : on garde les meilleurs, dans la limite de la densité visée par fenêtre de 4 s.
    const fenetre = 4;
    const quota = new Map();
    const retenus = [];
    const tri = candidats.slice().sort((a, b) => b.note - a.note);
    for (const c of tri) {
      const f = Math.floor(c.t / fenetre);
      const max = Math.round(n.densite * fenetre * (0.45 + 0.55 * c.intense));
      const pris = quota.get(f) ?? 0;
      if (pris >= max) continue;
      quota.set(f, pris + 1);
      retenus.push(c);
    }
    retenus.sort((a, b) => a.t - b.t);

    // Seuil des accents (accords, Start, Lancer, nudge) : le haut de la distribution.
    const notes = retenus.map((c) => c.note);
    const accent = percentile(notes, 88);
    const grandAccent = percentile(notes, 96);

    const couloirs = n.couloirs;
    const dernier = { g: { t: -9, l: '' }, d: { t: -9, l: '' } };
    let dernierNudge = -9;
    let derniereHauteur = 0;
    let dernierT = -9;
    let cote = 'g';
    const sortie = [];
    const libre = (main, l, t) => {
      const d = dernier[main];
      const ecart = t - d.t;
      if (d.l === l) return ecart >= n.meme;
      if (LOINTAINS.has(l) || LOINTAINS.has(d.l)) return ecart >= n.lointain;
      return ecart >= n.change;
    };
    const poser = (main, l, t) => {
      dernier[main] = { t, l };
    };
    // Derniers couloirs posés : un couloir trop servi cède sa place, pour que la partition voyage.
    const recents = [];
    for (const c of retenus) {
      if (c.t - dernierT < n.ecart) continue;
      // Famille de couloirs : graves et bas-médiums vers les flippers, médiums et aigus vers les MagnaSave ;
      // les plus grands accents vers Start et Lancer (niveaux à six boutons).
      const famille = c.bande <= 1 ? ['flipG', 'flipD'] : ['magnaG', 'magnaD'];
      const lointain = c.note >= grandAccent && c.surTemps;
      // Côté : la hauteur qui monte va à droite, qui descend à gauche ; sinon les mains alternent.
      const voulu = c.hauteur > derniereHauteur * 1.08 ? 'd' : c.hauteur < derniereHauteur * 0.92 ? 'g' : cote === 'g' ? 'd' : 'g';
      let choix = null;
      let cout = Infinity;
      for (const l of couloirs) {
        const main = MAIN[l];
        if (!libre(main, l, c.t)) continue;
        let k = 0;
        if (LOINTAINS.has(l)) k += lointain ? 0 : 3;
        else if (!famille.includes(l)) k += 0.6;
        if (main !== voulu) k += 0.45;
        k += 0.28 * recents.filter((x) => x === l).length;
        if (recents[recents.length - 1] === l) k += 0.25;
        if (k < cout) {
          cout = k;
          choix = [main, l];
        }
      }
      if (!choix) continue;
      const [main, l] = choix;
      recents.push(l);
      if (recents.length > 6) recents.shift();
      const note = { t: arrondi(c.t), l: [l] };
      // Nudge : les grands accents d'un temps fort, espacés (4 s au moins) ; il passe avant l'accord, avec
      // lequel il ne va jamais.
      if (n.nudge && c.fort && c.note >= accent && c.intense >= 0.6 && c.t - dernierNudge >= Math.max(NUDGE_ECART, 4)) {
        note.n = 1;
        dernierNudge = c.t;
      }
      // Accord : une touche de l'autre main, sur les accents d'un passage intense.
      const autre = main === 'g' ? 'd' : 'g';
      if (n.accords && !note.n && c.note >= accent && c.intense >= 0.55 && c.surTemps) {
        const miroir = { flipG: 'flipD', flipD: 'flipG', magnaG: 'magnaD', magnaD: 'magnaG', start: 'lancer', lancer: 'start' }[l];
        const second = [c.parBande[0] + c.parBande[1] >= c.parBande[2] + c.parBande[3] ? (autre === 'g' ? 'flipG' : 'flipD') : miroir, miroir].find((x) => couloirs.includes(x) && MAIN[x] === autre && libre(autre, x, c.t));
        if (second) {
          note.l.push(second);
          poser(autre, second, c.t);
        }
      }
      poser(main, l, c.t);
      note.l.sort((a, b) => COULOIRS.indexOf(a) - COULOIRS.indexOf(b));
      sortie.push(note);
      derniereHauteur = c.hauteur || derniereHauteur;
      dernierT = c.t;
      cote = main;
    }
    ajouteTenues(analyse, n, sortie);
    ajouteSolos(analyse, n, sortie);
    return { version: VERSION, niveau, couloirs: couloirs.slice(), vol: n.vol, nudge: n.nudge, notes: sortie };
  }

  /**
   * Notes tenues : une note d'un seul bouton, que sa main n'a pas à quitter tout de suite. Elle se tient
   * jusqu'à un temps du morceau, et la main garde ensuite de quoi changer de bouton (écart « change » du
   * niveau). Jamais avec un nudge ; espacées d'au moins tenueEspace secondes.
   */
  function ajouteTenues(analyse, n, notes) {
    const temps = analyse.temps;
    let derniere = -99;
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i];
      if (note.l.length !== 1 || note.n || note.t - derniere < n.tenueEspace) continue;
      const main = MAIN[note.l[0]];
      // Prochaine note de cette main, ou prochain nudge.
      let suivante = analyse.duree;
      for (let k = i + 1; k < notes.length; k++) {
        if (notes[k].n || notes[k].l.some((l) => MAIN[l] === main)) {
          suivante = notes[k].t;
          break;
        }
      }
      // Fin : le dernier temps du morceau avant la limite.
      const limite = Math.min(note.t + TENUE_MAX, suivante - n.change);
      let fin = 0;
      for (const b of temps) {
        if (b > limite + 1e-6) break;
        fin = b;
      }
      const d = arrondi(fin - note.t);
      if (d < n.tenue) continue;
      note.d = d;
      derniere = note.t;
    }
  }

  /**
   * Solos : les suites de notes (taille du niveau) des passages les plus intenses, numérotées dans
   * l'ordre ; toutes frappées, elles paient un bonus. Un solo toutes les SOLO_ESPACE secondes au plus.
   */
  function ajouteSolos(analyse, n, notes) {
    const taille = n.solo;
    if (notes.length < taille * 3) return;
    const fenetres = [];
    for (let i = 0; i + taille <= notes.length; i++) {
      if (notes[i].t < SOLO_DEBUT) continue;
      let somme = 0;
      for (let k = i; k < i + taille; k++) somme += intensiteA(analyse, notes[k].t);
      fenetres.push({ i, note: somme / taille });
    }
    fenetres.sort((a, b) => b.note - a.note || a.i - b.i);
    const max = Math.max(1, Math.floor(analyse.duree / SOLO_ESPACE));
    const pris = [];
    for (const f of fenetres) {
      if (pris.length >= max) break;
      const t0 = notes[f.i].t;
      const t1 = notes[f.i + taille - 1].t;
      if (pris.some((p) => t0 < p.t1 + SOLO_ESPACE / 2 && t1 > p.t0 - SOLO_ESPACE / 2)) continue;
      pris.push({ i: f.i, t0, t1 });
    }
    pris.sort((a, b) => a.t0 - b.t0);
    pris.forEach((p, k) => {
      for (let j = p.i; j < p.i + taille; j++) notes[j].s = k + 1;
    });
  }

  function partitions(analyse) {
    const out = {};
    for (const niveau of ORDRE_NIVEAUX) out[niveau] = partition(analyse, niveau);
    return out;
  }

  /** Infractions aux règles de jouabilité (concept, « Couloirs et mains ») ; vide : jouable. */
  function jouable(p) {
    const n = NIVEAUX[p.niveau];
    const fautes = [];
    const dernier = { g: { t: -9, l: '' }, d: { t: -9, l: '' } };
    let dernierNudge = -9;
    let precedent = -9;
    /** Fin de la note tenue en cours, par main. */
    const tenue = { g: -9, d: -9 };
    const solos = [];
    let soloPrecedent = 0;
    for (const note of p.notes) {
      if (note.t - precedent < n.ecart - 1e-6) fautes.push(`${note.t} : trop près de la note précédente`); // i18n-ignore : diagnostic des tests, jamais affiché
      precedent = note.t;
      const mains = note.l.map((l) => MAIN[l]);
      if (new Set(mains).size !== mains.length) fautes.push(`${note.t} : deux boutons pour une main (${note.l.join('+')})`); // i18n-ignore : diagnostic des tests, jamais affiché
      for (const l of note.l) {
        if (!p.couloirs.includes(l)) fautes.push(`${note.t} : couloir ${l} absent du niveau`); // i18n-ignore : diagnostic des tests, jamais affiché
        const d = dernier[MAIN[l]];
        const ecart = note.t - d.t;
        const min = d.l === l ? n.meme : LOINTAINS.has(l) || LOINTAINS.has(d.l) ? n.lointain : n.change;
        if (ecart < min - 1e-6) fautes.push(`${note.t} : main ${MAIN[l]} pas encore libre (${Math.round(ecart * 1000)} ms)`); // i18n-ignore : diagnostic des tests, jamais affiché
        if (note.t < tenue[MAIN[l]] + n.change - 1e-6) fautes.push(`${note.t} : main ${MAIN[l]} encore sur une note tenue`); // i18n-ignore : diagnostic des tests, jamais affiché
        dernier[MAIN[l]] = { t: note.t, l };
      }
      if (note.n && (note.t < tenue.g - 1e-6 || note.t < tenue.d - 1e-6)) fautes.push(`${note.t} : nudge pendant une note tenue`); // i18n-ignore : diagnostic des tests, jamais affiché
      if (note.d) {
        if (note.l.length !== 1 || note.n) fautes.push(`${note.t} : note tenue sur un accord ou un nudge`); // i18n-ignore : diagnostic des tests, jamais affiché
        else tenue[MAIN[note.l[0]]] = note.t + note.d;
      }
      // Un solo d'un seul tenant : ses notes se suivent, les numéros dans l'ordre.
      if (note.s && note.s !== soloPrecedent) {
        if (solos.includes(note.s) || note.s !== solos.length + 1) fautes.push(`${note.t} : solo ${note.s} en morceaux ou hors d'ordre`); // i18n-ignore : diagnostic des tests, jamais affiché
        solos.push(note.s);
      }
      soloPrecedent = note.s || 0;
      if (note.n) {
        if (!n.nudge) fautes.push(`${note.t} : nudge hors du niveau Virtuose`); // i18n-ignore : diagnostic des tests, jamais affiché
        if (note.t - dernierNudge < NUDGE_ECART - 1e-6) fautes.push(`${note.t} : nudges trop rapprochés`); // i18n-ignore : diagnostic des tests, jamais affiché
        if (note.l.length > 1) fautes.push(`${note.t} : nudge pendant un accord de deux boutons`); // i18n-ignore : diagnostic des tests, jamais affiché
        dernierNudge = note.t;
      }
    }
    return fautes;
  }

  const api = { VERSION, FREQUENCE, COULOIRS, MAIN, NIVEAUX, ORDRE_NIVEAUX, ACCORD_TOLERANCE, NUDGE_ECART, TENUE_MAX, SOLO_ESPACE, fft, analyser, partition, partitions, jouable };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.CyberRythmeAnalyse = api;
})(typeof self !== 'undefined' ? self : this);
