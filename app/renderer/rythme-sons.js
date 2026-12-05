// Diapason : bruitages synthétisés (Web Audio), sans aucun fichier.
//
//   const sons = CyberRythmeSons.creer(contexteAudio, sortie)
//   sons.frappe('flipG', 'pile', t)  sons.palier(2, t)  sons.rupture(t)  sons.foule(force, t) ...
//
// Tout est original : partiels de verre, arpèges, bruits filtrés. La foule est faite de voix
// (dents de scie passées dans des formants), de souffle et d'applaudissements tirés au hasard.

(function (racine) {
  'use strict';

  function creer(ac, sortie, graine = 11) {
    let s = graine >>> 0;
    const hasard = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const maintenant = (t) => (t == null ? ac.currentTime : t);

    // Bruit blanc partagé (2 s, en boucle).
    const bruitTampon = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    {
      const d = bruitTampon.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = hasard() * 2 - 1;
    }
    function bruit(t, duree) {
      const b = ac.createBufferSource();
      b.buffer = bruitTampon;
      b.loop = true;
      b.start(t, hasard() * 1.5);
      b.stop(t + duree + 0.05);
      return b;
    }
    function gain(v) {
      const g = ac.createGain();
      g.gain.value = v;
      return g;
    }
    function filtre(type, f, q = 1) {
      const b = ac.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    }
    /** Enveloppe percussive : attaque a, chute exponentielle en d secondes. */
    function enveloppe(g, t, crete, a, d) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(crete, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    }
    function osc(type, f, t, duree) {
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.start(t);
      o.stop(t + duree + 0.05);
      return o;
    }

    const bus = gain(0.9);
    // Une compression douce : la foule et les bruitages ne saturent jamais par-dessus la musique.
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    bus.connect(comp).connect(sortie);

    // Une petite réverbération (réponse synthétique) pour l'air de la salle.
    const rev = ac.createConvolver();
    {
      const n = Math.round(ac.sampleRate * 1.8);
      const ir = ac.createBuffer(2, n, ac.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < n; i++) d[i] = (hasard() * 2 - 1) * Math.pow(1 - i / n, 3.2);
      }
      rev.buffer = ir;
    }
    const envoiRev = gain(0.22);
    envoiRev.connect(rev).connect(bus);

    function vers(noeud, sec = 1, humide = 0.25) {
      const g = gain(sec);
      noeud.connect(g).connect(bus);
      if (humide) {
        const h = gain(humide);
        noeud.connect(h).connect(envoiRev);
      }
      return g;
    }

    // ---------------------------------------------------------------------------------------------
    // Frappes : un tintement de verre, accordé par couloir (partiels inharmoniques : il ne jure avec
    // aucune tonalité), plus brillant pour Pile.
    const HAUTEURS = { start: 1046, magnaG: 1174, flipG: 1318, flipD: 1568, magnaD: 1760, lancer: 2093, nudge: 784 };
    function frappe(l, jugement, t) {
      t = maintenant(t);
      const f = HAUTEURS[l] || 1318;
      const force = jugement === 'pile' ? 1 : jugement === 'juste' ? 0.7 : 0.45;
      const m = gain(1);
      for (const [k, a, d] of [
        [1, 0.16, 0.22],
        [2.76, 0.07, 0.12],
        [5.4, 0.035 * force, 0.06],
      ]) {
        const o = osc('sine', f * k, t, d + 0.05);
        const g = gain(0);
        enveloppe(g, t, a * force, 0.002, d);
        o.connect(g).connect(m);
      }
      // Le « tic » d'attaque.
      const b = bruit(t, 0.03);
      const hp = filtre('highpass', 5000);
      const g = gain(0);
      enveloppe(g, t, 0.05 * force, 0.001, 0.02);
      b.connect(hp).connect(g).connect(m);
      vers(m, 0.8, 0.15);
    }

    // ---------------------------------------------------------------------------------------------
    // Palier : arpège montant (pentatonique), plus long et plus haut à chaque palier, et un souffle qui monte.
    const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const note = (base, demi) => base * Math.pow(2, demi / 12);
    function palier(rang, t) {
      t = maintenant(t);
      const base = 392 * Math.pow(2, (rang - 1) * 2 / 12);
      const n = 3 + rang;
      const pas = 0.065;
      for (let i = 0; i < n; i++) {
        const ti = t + i * pas;
        const f = note(base, PENTA[i]);
        const m = gain(0);
        enveloppe(m, ti, 0.11, 0.004, 0.35 + (i === n - 1 ? 0.5 : 0));
        const o1 = osc('sawtooth', f, ti, 1);
        const o2 = osc('sawtooth', f * 1.006, ti, 1);
        const lp = filtre('lowpass', 2600, 2);
        lp.frequency.setValueAtTime(4200, ti);
        lp.frequency.exponentialRampToValueAtTime(1200, ti + 0.4);
        o1.connect(lp);
        o2.connect(lp);
        lp.connect(m);
        vers(m, 0.55, 0.35);
        // Étincelle au-dessus.
        const sc = osc('sine', f * 4, ti, 0.2);
        const sg = gain(0);
        enveloppe(sg, ti, 0.03, 0.002, 0.15);
        sc.connect(sg);
        vers(sg, 1, 0.4);
      }
      // Souffle qui monte jusqu'à la dernière note.
      const fin = t + n * pas;
      const b = bruit(t, fin - t + 0.6);
      const bp = filtre('bandpass', 400, 3);
      bp.frequency.setValueAtTime(400, t);
      bp.frequency.exponentialRampToValueAtTime(6000, fin);
      const g = gain(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, fin);
      g.gain.exponentialRampToValueAtTime(0.0001, fin + 0.5);
      b.connect(bp).connect(g);
      vers(g, 1, 0.3);
      if (rang >= 3) impact(fin, 0.9);
    }

    /** Impact grave : une caisse profonde, pour les grands moments. */
    function impact(t, force = 1) {
      t = maintenant(t);
      const o = osc('sine', 120, t, 1.2);
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.6);
      const g = gain(0);
      enveloppe(g, t, 0.5 * force, 0.004, 0.9);
      o.connect(g);
      vers(g, 1, 0.2);
      const b = bruit(t, 0.3);
      const lp = filtre('lowpass', 900);
      const gb = gain(0);
      enveloppe(gb, t, 0.18 * force, 0.002, 0.25);
      b.connect(lp).connect(gb);
      vers(gb, 1, 0.4);
    }

    // ---------------------------------------------------------------------------------------------
    // Rupture : du verre qui se brise (éclats aigus au hasard) et une note qui tombe.
    function rupture(t, force = 1) {
      t = maintenant(t);
      const b = bruit(t, 0.4);
      const hp = filtre('highpass', 3000);
      const g = gain(0);
      enveloppe(g, t, 0.14 * force, 0.002, 0.3);
      b.connect(hp).connect(g);
      vers(g, 1, 0.3);
      for (let i = 0; i < 9; i++) {
        const ti = t + hasard() * 0.22;
        const f = 2500 + hasard() * 4500;
        const o = osc('sine', f, ti, 0.12);
        const gi = gain(0);
        enveloppe(gi, ti, 0.05 * force, 0.001, 0.08 + hasard() * 0.08);
        o.connect(gi);
        vers(gi, 1, 0.4);
      }
      const o = osc('triangle', 520, t, 0.7);
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(110, t + 0.6);
      const go = gain(0);
      enveloppe(go, t, 0.13 * force, 0.01, 0.6);
      o.connect(go);
      vers(go, 1, 0.3);
    }

    // ---------------------------------------------------------------------------------------------
    // Résonance pleine : un accord qui scintille.
    function jauge(t) {
      t = maintenant(t);
      for (const [i, d] of [0, 4, 7, 11, 14].entries()) {
        const f = note(523, d);
        const o = osc('sine', f, t + i * 0.03, 1.6);
        const v = osc('sine', 6 + i, t, 1.6);
        const vg = gain(f * 0.004);
        v.connect(vg).connect(o.frequency);
        const g = gain(0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06, t + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
        o.connect(g);
        vers(g, 1, 0.6);
      }
    }

    // Envolée : impact, souffle qui s'ouvre et accord large.
    function envolee(t) {
      t = maintenant(t);
      impact(t, 1);
      const b = bruit(t, 1.6);
      const bp = filtre('bandpass', 800, 1.5);
      bp.frequency.setValueAtTime(800, t);
      bp.frequency.exponentialRampToValueAtTime(9000, t + 1.2);
      const g = gain(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      b.connect(bp).connect(g);
      vers(g, 1, 0.5);
      for (const d of [0, 7, 12, 16, 19, 24]) {
        const f = note(196, d);
        const o1 = osc('sawtooth', f, t, 2.2);
        const o2 = osc('sawtooth', f * 1.008, t, 2.2);
        const lp = filtre('lowpass', 1800, 0.7);
        const gg = gain(0);
        gg.gain.setValueAtTime(0.0001, t);
        gg.gain.exponentialRampToValueAtTime(0.035, t + 0.12);
        gg.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
        o1.connect(lp);
        o2.connect(lp);
        lp.connect(gg);
        vers(gg, 1, 0.5);
      }
    }

    // ---------------------------------------------------------------------------------------------
    // Foule : voix (formants de « é », « a », « o »), souffle, applaudissements et sifflets.
    const VOYELLES = [
      [530, 1840, 2480],
      [730, 1090, 2440],
      [570, 840, 2410],
      [390, 2000, 2550],
    ];
    function foule(force = 1, t, duree = 3.2) {
      t = maintenant(t);
      const sommet = t + 0.35;
      const fin = t + duree;
      const masse = gain(0);
      masse.gain.setValueAtTime(0.0001, t);
      masse.gain.exponentialRampToValueAtTime(0.9 * force, sommet);
      masse.gain.setValueAtTime(0.9 * force, fin - duree * 0.45);
      masse.gain.exponentialRampToValueAtTime(0.0001, fin);
      vers(masse, 1, 0.5);
      // Voix : chaque spectateur crie une voyelle, avec sa propre hauteur, son vibrato et son souffle.
      const voix = Math.round(18 + 22 * force);
      for (let i = 0; i < voix; i++) {
        const ti = t + hasard() * 0.5;
        const d = duree * (0.45 + hasard() * 0.5);
        const f0 = (hasard() < 0.5 ? 150 : 260) * (0.85 + hasard() * 0.5);
        const o = osc('sawtooth', f0, ti, d);
        o.frequency.setValueAtTime(f0 * 0.92, ti);
        o.frequency.linearRampToValueAtTime(f0 * (1.05 + hasard() * 0.2), ti + 0.25);
        o.frequency.linearRampToValueAtTime(f0 * (0.85 + hasard() * 0.1), ti + d);
        const vib = osc('sine', 4 + hasard() * 3, ti, d);
        const vg = gain(f0 * 0.03);
        vib.connect(vg).connect(o.frequency);
        const v = VOYELLES[Math.floor(hasard() * VOYELLES.length)];
        const g = gain(0);
        g.gain.setValueAtTime(0.0001, ti);
        g.gain.exponentialRampToValueAtTime(0.022, ti + 0.12 + hasard() * 0.2);
        g.gain.exponentialRampToValueAtTime(0.0001, ti + d);
        for (const [k, fo] of v.entries()) {
          const bp = filtre('bandpass', fo, 9 + k * 3);
          const gk = gain([1, 0.6, 0.25][k]);
          o.connect(bp).connect(gk).connect(g);
        }
        const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
        if (pan) {
          pan.pan.value = hasard() * 1.6 - 0.8;
          g.connect(pan).connect(masse);
        } else g.connect(masse);
      }
      // Souffle de la salle.
      const b = bruit(t, duree);
      const bp = filtre('bandpass', 1100, 0.6);
      const gb = gain(0.07);
      b.connect(bp).connect(gb).connect(masse);
      // Applaudissements : chaque spectateur frappe ~4 fois par seconde, un peu au hasard.
      const mains = Math.round(14 + 20 * force);
      for (let i = 0; i < mains; i++) {
        let ti = t + 0.15 + hasard() * 0.4;
        const rythme = 0.2 + hasard() * 0.08;
        const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
        const sortieMain = gain(1);
        if (pan) {
          pan.pan.value = hasard() * 1.8 - 0.9;
          sortieMain.connect(pan).connect(masse);
        } else sortieMain.connect(masse);
        const fc = 900 + hasard() * 1600;
        while (ti < fin - 0.3) {
          const c = bruit(ti, 0.03);
          const cf = filtre('bandpass', fc, 1.2);
          const cg = gain(0);
          enveloppe(cg, ti, 0.06 + hasard() * 0.05, 0.001, 0.025);
          c.connect(cf).connect(cg).connect(sortieMain);
          ti += rythme * (0.85 + hasard() * 0.3);
        }
      }
      // Sifflets (deux ou trois enthousiastes).
      const sifflets = force > 0.6 ? 3 : 1;
      for (let i = 0; i < sifflets; i++) {
        const ti = t + 0.2 + hasard() * duree * 0.4;
        const f = 2200 + hasard() * 900;
        const o = osc('sine', f, ti, 0.9);
        o.frequency.setValueAtTime(f * 0.8, ti);
        o.frequency.exponentialRampToValueAtTime(f * 1.15, ti + 0.18);
        o.frequency.setValueAtTime(f * 1.15, ti + 0.5);
        o.frequency.exponentialRampToValueAtTime(f * 0.75, ti + 0.85);
        const g = gain(0);
        g.gain.setValueAtTime(0.0001, ti);
        g.gain.exponentialRampToValueAtTime(0.03, ti + 0.05);
        g.gain.setValueAtTime(0.03, ti + 0.75);
        g.gain.exponentialRampToValueAtTime(0.0001, ti + 0.88);
        o.connect(g).connect(masse);
      }
    }

    /** Note tenue : un bourdon qui vibre tant que le bouton est tenu ; arrete() le coupe au lâcher. */
    function tenue(l, t, duree) {
      t = maintenant(t);
      const f = (HAUTEURS[l] || 1318) / 4;
      const o = osc('sawtooth', f, t, duree);
      const o2 = osc('sawtooth', f * 1.5, t, duree);
      const lp = filtre('lowpass', 900, 4);
      const lfo = osc('sine', 5.5, t, duree);
      const lg = gain(500);
      lfo.connect(lg).connect(lp.frequency);
      const g = gain(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.05);
      g.gain.setValueAtTime(0.05, t + duree - 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      o.connect(lp);
      o2.connect(lp);
      lp.connect(g);
      vers(g, 1, 0.3);
      return {
        arrete(ta) {
          ta = Math.max(t, maintenant(ta));
          g.gain.cancelScheduledValues(ta);
          g.gain.setValueAtTime(0.05, ta);
          g.gain.exponentialRampToValueAtTime(0.0001, ta + 0.08);
          for (const n of [o, o2, lfo]) {
            try {
              n.stop(ta + 0.1);
            } catch {
              /* déjà arrêté */
            }
          }
        },
      };
    }

    /** Note piégée touchée : un grincement dissonant. */
    function piege(t) {
      t = maintenant(t);
      for (const f of [233, 247, 311]) {
        const o = osc('square', f, t, 0.5);
        const g = gain(0);
        enveloppe(g, t, 0.05, 0.005, 0.45);
        const lp = filtre('lowpass', 1400);
        o.connect(lp).connect(g);
        vers(g, 1, 0.2);
      }
    }

    return { frappe, palier, impact, rupture, jauge, envolee, foule, tenue, piege };
  }

  const api = { creer };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.CyberRythmeSons = api;
})(typeof self !== 'undefined' ? self : this);
