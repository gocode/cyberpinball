// Jeu de rythme : l'ambiance d'une partie, dessinée sur la scène du playfield (rythme-piste.js).
//
// - Rails de feu : le long des deux bords de la piste, le feu monte de la ligne de frappe vers
//   l'horizon à mesure que le combo approche du palier suivant (×2 à 10, ×4 à 25, ×8 à 50), dans la
//   couleur du palier ; le prochain palier est écrit au bout des rails.
// - Annonce d'un palier : faisceaux venus des deux bords, gerbes d'étincelles au pied des rails, et
//   son nom (Crescendo, Fortissimo, Apothéose) ; à chaque centaine, l'Ovation et la foule.
// - Rupture : un combo d'au moins 10 perdu se fend en deux, les rails retombent en cendres.
// - Notes tenues : un ruban de lumière le long de la corde ; tenu, il vibre et compte ses points.
// - Solos : les notes du solo portent un anneau d'or, les bords de la piste s'habillent d'or.
//
// Rien ici ne touche aux règles : le moteur (rythme-moteur.js) décide, ce module montre.

/* global t */

(function (racine) {
  const BLANC = [255, 255, 255];
  const ROUGE = [255, 107, 107];
  const OR = [255, 226, 160];
  /** Couleurs des paliers : sans palier, ×2, ×4, ×8, puis l'Ovation (100 frappes et plus). */
  const PALIERS = [
    { mult: 1, c: [54, 201, 180] },
    { mult: 2, c: [139, 226, 58], seuil: 10 },
    { mult: 4, c: [255, 150, 60], seuil: 25 },
    { mult: 8, c: [255, 95, 200], seuil: 50 },
    { mult: 8, c: [255, 190, 235], seuil: 100 },
  ];
  const ANNONCE_DUREE = 1.7;
  const RUPTURE_DUREE = 1.2;
  /** Un combo plus court ne se fend pas à la rupture : il n'y avait pas grand-chose à perdre. */
  const RUPTURE_MIN = 10;

  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;
  const mel = (a, b, x) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * x));
  /** Bruit déterministe : les mêmes images à chaque essai. */
  const h = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  /** Noms des paliers (traduits à l'affichage). */
  function nomPalier(rang) {
    return [t('Crescendo'), t('Fortissimo'), t('Apothéose'), t('Ovation')][rang - 1] || '';
  }

  /** Rang de couleur d'un combo : 0 à 3 par les paliers, 4 à partir de 100. */
  function rangCombo(combo) {
    if (combo >= 100) return 4;
    return PALIERS.slice(1, 4).filter((p) => combo >= p.seuil).length;
  }

  /** Avancée vers le prochain palier (0 à 1) ; au-delà de 50, vers la prochaine centaine. */
  function progression(combo) {
    const seuils = [0, 10, 25, 50];
    for (let i = 1; i < seuils.length; i++) if (combo < seuils[i]) return (combo - seuils[i - 1]) / (seuils[i] - seuils[i - 1]);
    const bas = combo < 100 ? 50 : Math.floor(combo / 100) * 100;
    const haut = combo < 100 ? 100 : bas + 100;
    return (combo - bas) / (haut - bas);
  }

  function creer(R) {
    const etat = {
      annonce: null,
      rupture: null,
      foule: 0,
      pulse: 0,
      progres: 0,
      rang: 0,
    };

    function reinit() {
      etat.annonce = null;
      etat.rupture = null;
      etat.foule = 0;
      etat.pulse = 0;
      etat.progres = 0;
      etat.rang = 0;
    }

    /** Un événement du moteur (hors démonstration discrète). */
    function evenement(e) {
      if (e.type === 'palier') {
        etat.annonce = { rang: e.rang, combo: e.combo, age: 0 };
        etat.pulse = 1;
      } else if (e.type === 'ovation') {
        etat.annonce = { rang: 4, combo: e.combo, age: 0 };
        etat.pulse = 1;
        etat.foule = 1;
      } else if (e.type === 'rate' && e.l !== 'nudge') {
        if (e.combo >= RUPTURE_MIN) {
          etat.rupture = { combo: e.combo, rang: rangCombo(e.combo), progres: etat.progres, age: 0 };
          etat.annonce = null;
        }
      }
    }

    function pas(dt, combo) {
      if (etat.annonce && (etat.annonce.age += dt) > ANNONCE_DUREE) etat.annonce = null;
      if (etat.rupture && (etat.rupture.age += dt) > RUPTURE_DUREE) etat.rupture = null;
      etat.foule = Math.max(0, etat.foule - dt / 3.2);
      etat.pulse = Math.max(0, etat.pulse - dt * 2.5);
      // Le feu court vers sa cible ; il retombe d'un coup quand un palier est franchi.
      const rang = rangCombo(combo);
      const cible = progression(combo);
      if (rang !== etat.rang) {
        etat.progres = rang > etat.rang ? 0 : cible;
        etat.rang = rang;
      }
      etat.progres += (cible - etat.progres) * Math.min(1, dt * 8);
    }

    // --- Dessin ------------------------------------------------------------------------------------

    /** Bord de la piste : un peu au-delà du couloir le plus à droite. */
    function bord(o) {
      const vus = o.couloirsVus();
      const d = o.S.disposition[vus[vus.length - 1]];
      return d ? d.off + d.pas * 0.5 + 6 * o.G.u : o.G.larg / 2;
    }

    /** Une langue de feu, pointe vers le haut. */
    function langue(ctx, x, y, haut, larg, c, a, penche) {
      const g = ctx.createLinearGradient(0, y, 0, y - haut);
      g.addColorStop(0, rgba(mel(c, BLANC, 0.55), a));
      g.addColorStop(0.3, rgba(c, a * 0.75));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - larg, y);
      ctx.quadraticCurveTo(x - larg * 0.9, y - haut * 0.5, x + penche, y - haut);
      ctx.quadraticCurveTo(x + larg * 0.9, y - haut * 0.5, x + larg, y);
      ctx.quadraticCurveTo(x, y + larg * 0.6, x - larg, y);
      ctx.fill();
    }

    /** Les rails de feu (sous les volumes). */
    function rails(o, tm) {
      const r = etat.rupture;
      const cendre = !!r;
      const rang = cendre ? r.rang : etat.rang;
      const progres = cendre ? r.progres * (1 - r.age / RUPTURE_DUREE) : etat.progres;
      const ctx = o.ctx;
      const u = o.G.u;
      const e = bord(o);
      const c = PALIERS[rang].c;
      const sTete = 0.98 - progres * 0.96;
      ctx.globalCompositeOperation = 'lighter';
      for (const sens of [-1, 1]) {
        // La mèche : tout le rail, éteint, puis la partie allumée.
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const [x, y] = o.point(sens * e, 0.98 - (i / 40) * 0.96);
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.strokeStyle = rgba(c, 0.12);
        ctx.lineWidth = 2 * u;
        ctx.stroke();
        if (progres <= 0.002) continue;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const [x, y] = o.point(sens * e, 0.98 - (i / 40) * (0.98 - sTete));
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.strokeStyle = rgba(mel(c, BLANC, 0.4), cendre ? 0.25 : 0.9);
        ctx.lineWidth = 3 * u;
        ctx.stroke();
        ctx.strokeStyle = rgba(c, cendre ? 0.08 : 0.25);
        ctx.lineWidth = 14 * u;
        ctx.stroke();
        // Les langues de feu : plus hautes et plus larges à chaque palier.
        const n = Math.round(46 * progres) + 2;
        const cc = cendre ? mel(ROUGE, [90, 90, 90], 0.5) : c;
        for (let i = 0; i < n; i++) {
          const s = 0.98 - ((i + 0.5) / n) * (0.98 - sTete);
          const [x, y, k] = o.point(sens * e, s);
          const bruit = h(i * 3.1 + sens * 7 + Math.floor(tm * 14) * 0.37);
          const haut = (34 + rang * 18) * u * k * (0.55 + 0.9 * bruit) * (cendre ? 0.25 : 1);
          const larg = (7 + rang * 2.2) * u * k;
          R.halo(ctx, x, y - haut * 0.3, haut * 0.6, cc, 0.18);
          langue(ctx, x + sens * larg * 0.3, y, haut, larg, cc, cendre ? 0.35 : 0.85, sens * larg * (bruit - 0.5) * 1.6);
        }
        // Tête du feu : une étincelle vive.
        if (!cendre) {
          const [xt, yt, kt] = o.point(sens * e, sTete);
          R.halo(ctx, xt, yt, 46 * u * (0.4 + kt), mel(c, BLANC, 0.5), 0.9);
          R.halo(ctx, xt, yt, 14 * u * (0.4 + kt), BLANC, 1);
        }
        // Braises qui montent (ou tombent, à la rupture).
        for (let i = 0; i < 26; i++) {
          const s = 0.97 - h(i * 9.7 + sens) * (0.97 - sTete);
          const [x, y, k] = o.point(sens * e, s);
          const vol = (tm * 0.7 + h(i * 4.3 + sens * 2)) % 1;
          const dy = (cendre ? 1 : -1) * vol * 90 * u * k;
          const dx = sens * (h(i * 2.9) - 0.3) * 40 * u * k * vol;
          R.halo(ctx, x + dx, y + dy, (3 + 6 * h(i)) * u * (0.5 + k), cendre ? ROUGE : mel(c, BLANC, 0.3), (cendre ? 0.5 : 0.8) * (1 - vol * 0.7));
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      // Objectif : le prochain palier, écrit au bout des rails, près de l'horizon.
      if (!cendre && rang < 3) {
        const suiv = PALIERS[rang + 1];
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${30 * u}px Saira`;
        ctx.fillStyle = rgba(suiv.c, 0.75);
        ctx.shadowColor = rgba(suiv.c, 0.9);
        ctx.shadowBlur = 14 * u;
        for (const sens of [-1, 1]) {
          const [x, y] = o.point(sens * (e + 40 * u), 0.08);
          ctx.fillText(`×${suiv.mult}`, x + sens * 34 * u, y);
        }
        ctx.shadowBlur = 0;
      }
    }

    /** Un ruban de lumière le long d'une corde, de s0 (près) à s1 (loin). */
    function ruban(o, d, s0, s1, c, tenu, tm, a = 1) {
      const ctx = o.ctx;
      const u = o.G.u;
      const pts = [];
      for (let i = 0; i <= 30; i++) {
        const s = s0 + ((s1 - s0) * i) / 30;
        const [x, y, k] = o.point(d.off, s);
        const vib = tenu ? Math.sin(i * 1.4 - tm * 40) * 6 * u * k : 0;
        pts.push([x + vib, y, k]);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const [ep, al] of [
        [0.5, 0.18],
        [0.22, 0.5],
        [0.06, 0.95],
      ]) {
        ctx.beginPath();
        pts.forEach(([x, y, k], i) => (i ? ctx.lineTo(x - d.pas * ep * k, y) : ctx.moveTo(x - d.pas * ep * k, y)));
        for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0] + d.pas * ep * pts[i][2], pts[i][1]);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, pts[0][1], 0, pts[pts.length - 1][1]);
        g.addColorStop(0, rgba(mel(c, BLANC, ep < 0.1 ? 0.6 : 0), al * a * (tenu ? 1 : 0.7)));
        g.addColorStop(1, rgba(c, al * a * 0.4));
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    /** Notes tenues : les rubans (sous les volumes), et celle qu'on tient, à la ligne de frappe. */
    function tenues(o, tm) {
      const p = o.p;
      const vol = p.partition.vol;
      const ctx = o.ctx;
      const u = o.G.u;
      const enCours = new Map(p.moteur.etat(tm).tenues.map((x) => [x.note, x]));
      for (const c of p.moteur.cibles) {
        if (c.t > tm + vol) break;
        if (!c.d || c.t + c.d < tm - 0.1) continue;
        const d = o.S.disposition[c.l];
        if (!d) continue;
        const col = o.couleur(c.l);
        const loin = Math.max(0.005, o.avancee((c.t + c.d - tm) / vol));
        if (!c.jugement) {
          const pres = o.avancee((c.t - tm) / vol);
          if (pres > 0.005) ruban(o, d, Math.min(pres, 1.04), loin, col, false, tm, Math.min(1, pres * 4));
          continue;
        }
        const te = enCours.get(c.note);
        if (!te) continue;
        ruban(o, d, 1, loin, col, true, tm);
        const [x, y, k] = o.point(d.off, 1);
        o.prisme(x, y, d.pas * 0.27 * k, col, 1, false);
        ctx.globalCompositeOperation = 'lighter';
        R.halo(ctx, x, y, 120 * u, col, 0.6);
        for (let i = 0; i < 14; i++) {
          const vie = (tm * 1.6 + h(i * 2.3)) % 1;
          const ang = -Math.PI / 2 + (h(i * 5.7) - 0.5) * 2.2;
          const dist = (30 + 90 * vie) * u;
          R.halo(ctx, x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, (4 + 6 * h(i)) * u, mel(col, BLANC, 0.5), 0.9 * (1 - vie));
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${34 * u}px Saira`;
        ctx.fillStyle = rgba(mel(col, BLANC, 0.4), 1);
        ctx.shadowColor = rgba(col, 1);
        ctx.shadowBlur = 16 * u;
        // Au-dessus du jugement de la frappe (« Pile », qui monte depuis le récepteur) : jamais l'un sur l'autre.
        ctx.fillText(t('Tiens ! +{n}', { n: R.nombre(te.points) }), x, y - 195 * u);
        ctx.shadowBlur = 0;
      }
    }

    /** Le solo à venir ou en cours : anneaux d'or sur ses notes, bords dorés, compteur sous l'horizon. */
    function solo(o, tm) {
      const p = o.p;
      if (!p.moteur.solos || !p.moteur.solos.size) return;
      const vol = p.partition.vol;
      const ctx = o.ctx;
      const u = o.G.u;
      const G = o.G;
      let actif = null;
      for (const so of p.moteur.solos.values()) {
        if (so.perdu || so.faites >= so.total) continue;
        if (tm >= so.debut - vol && tm <= so.fin + 0.2) {
          actif = so;
          break;
        }
      }
      if (!actif) return;
      let sMin = 2;
      let sMax = -1;
      ctx.globalCompositeOperation = 'lighter';
      for (const c of p.moteur.cibles) {
        if (c.t > tm + vol) break;
        if (c.solo !== actif.id || c.jugement || c.l === 'nudge') continue;
        const s = o.avancee((c.t - tm) / vol);
        if (s < 0.005) continue;
        sMin = Math.min(sMin, s);
        sMax = Math.max(sMax, s);
        const d = o.S.disposition[c.l];
        if (!d) continue;
        const [x, y, k] = o.point(d.off, s);
        const r = d.pas * 0.27 * k;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.55, r * 0.95, 0, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(OR, 0.95);
        ctx.lineWidth = 3 * u * (0.5 + k);
        ctx.stroke();
        R.halo(ctx, x, y, r * 3, OR, 0.45);
      }
      if (sMax >= 0) {
        const e = bord(o);
        const s0 = Math.max(0.02, sMin - 0.04);
        const s1 = Math.min(1.02, sMax + 0.05);
        for (const sens of [-1, 1]) {
          ctx.beginPath();
          for (let i = 0; i <= 30; i++) {
            const [x, y] = o.point(sens * e, s0 + ((s1 - s0) * i) / 30);
            if (i) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.strokeStyle = rgba(OR, 0.9);
          ctx.lineWidth = 4 * u;
          ctx.stroke();
          ctx.strokeStyle = rgba(OR, 0.2);
          ctx.lineWidth = 22 * u;
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${44 * u}px Saira`;
      ctx.letterSpacing = `${8 * u}px`;
      ctx.fillStyle = rgba(mel(OR, BLANC, 0.3), 1);
      ctx.shadowColor = rgba(OR, 1);
      ctx.shadowBlur = 22 * u;
      ctx.fillText(t('Solo').toLocaleUpperCase(), G.cx + 4 * u, G.hz - 70 * u);
      ctx.letterSpacing = '0px';
      ctx.font = `600 ${30 * u}px Saira`;
      ctx.fillText(`${R.nombre(actif.faites)} / ${R.nombre(actif.total)}`, G.cx, G.hz - 28 * u);
      ctx.shadowBlur = 0;
    }

    /** Sous les volumes : rails, rubans des notes tenues. */
    function fond(o, tm) {
      rails(o, tm);
      tenues(o, tm);
    }

    /** Combo au milieu de la piste, dans la couleur du palier ; les volumes passent par-dessus. */
    function combo(o, e) {
      const ctx = o.ctx;
      const G = o.G;
      const u = G.u;
      const y = G.hz + (G.ln - G.hz) * 0.6;
      const c = e.envolee > 0 ? OR : PALIERS[rangCombo(e.combo)].c;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      if (e.combo >= 4) {
        ctx.font = `200 ${(e.combo >= 50 ? 120 : 100) * u * (1 + 0.15 * etat.pulse)}px Saira`;
        ctx.fillStyle = rgba(BLANC, 0.32 + 0.16 * Math.min(1, e.combo / 30));
        ctx.shadowColor = rgba(c, 0.9);
        ctx.shadowBlur = 30 * u;
        ctx.fillText(R.nombre(e.combo), G.cx, y);
        ctx.shadowBlur = 0;
        ctx.font = `500 ${22 * u}px Saira`;
        ctx.fillStyle = rgba(BLANC, 0.5);
        ctx.fillText(t('COMBO'), G.cx, y + 34 * u);
      }
      const mult = e.mult * (e.envolee > 0 ? 2 : 1);
      if (mult > 1) {
        ctx.font = `700 ${40 * u}px Saira`;
        ctx.fillStyle = rgba(c, 0.95);
        ctx.shadowColor = rgba(c, 0.9);
        ctx.shadowBlur = 16 * u;
        ctx.fillText(`×${mult}`, G.cx, y + 86 * u);
        ctx.shadowBlur = 0;
      }
    }

    /** Annonce d'un palier : faisceaux venus des deux bords, gerbes depuis le pied des rails, nom du palier. */
    function annonce(o) {
      const an = etat.annonce;
      const ctx = o.ctx;
      const G = o.G;
      const u = G.u;
      const c = PALIERS[an.rang].c;
      const y = G.hz + (G.ln - G.hz) * 0.36;
      const v = Math.min(1, an.age / 0.25);
      // Opacité : apparition franche, sortie douce sur la dernière demi-seconde.
      const a = Math.min(1, (ANNONCE_DUREE - an.age) / 0.5);
      ctx.globalCompositeOperation = 'lighter';
      for (const sens of [-1, 1]) {
        const x0 = sens < 0 ? 0 : G.W;
        const x1 = G.cx + sens * 40 * u;
        for (const [ep, al] of [
          [70, 0.12],
          [22, 0.35],
          [5, 0.95],
        ]) {
          const g = ctx.createLinearGradient(x0, 0, x1, 0);
          g.addColorStop(0, rgba(c, al * 0.2 * a));
          g.addColorStop(0.6, rgba(mel(c, BLANC, 0.3), al * a));
          g.addColorStop(1, rgba(BLANC, al * 0.2 * a));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x0, y - ep * u * 0.5);
          ctx.lineTo(x1, y - ep * u * 0.15);
          ctx.lineTo(x1, y + ep * u * 0.15);
          ctx.lineTo(x0, y + ep * u * 0.5);
          ctx.fill();
        }
        // Gerbes : des étincelles jaillissent du pied des rails vers le centre.
        const [xs, ys] = o.point(sens * bord(o), 0.98);
        const lance = Math.min(1, an.age / 0.6);
        for (let i = 0; i < 22; i++) {
          const ang = -Math.PI / 2 - sens * (0.25 + h(i * 3.3 + sens) * 0.5);
          const dist = (240 + 520 * h(i * 1.7 + sens * 5)) * u * (1 - Math.pow(1 - lance, 3));
          const xe = xs + Math.cos(ang) * dist;
          const ye = ys + Math.sin(ang) * dist + 300 * u * Math.pow(Math.max(0, an.age - 0.5), 2);
          const lg = ctx.createLinearGradient(xs, ys, xe, ye);
          lg.addColorStop(0, rgba(c, 0));
          lg.addColorStop(0.75, rgba(c, 0.25 * a));
          lg.addColorStop(1, rgba(mel(c, BLANC, 0.6), 0.9 * a));
          ctx.strokeStyle = lg;
          ctx.lineWidth = (2 + 2 * h(i)) * u;
          ctx.beginPath();
          ctx.moveTo(xe - (xe - xs) * 0.3, ye - (ye - ys) * 0.3);
          ctx.lineTo(xe, ye);
          ctx.stroke();
          R.halo(ctx, xe, ye, 10 * u, mel(c, BLANC, 0.5), 0.9 * a);
        }
      }
      R.halo(ctx, G.cx, y, 300 * u, c, 0.35 * a);
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = a;
      ctx.font = `700 ${150 * u * (1.2 - 0.2 * v)}px Saira`;
      ctx.fillStyle = rgba(mel(c, BLANC, 0.55), 1);
      ctx.shadowColor = rgba(c, 1);
      ctx.shadowBlur = 40 * u;
      ctx.fillText(an.rang === 4 ? R.nombre(an.combo) : `×${PALIERS[an.rang].mult}`, G.cx, y - 18 * u);
      ctx.font = `600 ${46 * u}px Saira`;
      ctx.letterSpacing = `${10 * u}px`;
      ctx.fillStyle = rgba(mel(c, BLANC, 0.3), 1);
      ctx.shadowBlur = 20 * u;
      ctx.fillText(nomPalier(an.rang).toLocaleUpperCase(), G.cx + 5 * u, y + 92 * u);
      ctx.letterSpacing = '0px';
      ctx.font = `500 ${26 * u}px Saira`;
      ctx.fillStyle = rgba(BLANC, 0.75);
      ctx.shadowBlur = 0;
      ctx.fillText(an.rang === 4 ? t('la foule est debout') : t('{n} frappes sans faute', { n: R.nombre(an.combo) }), G.cx, y + 142 * u);
      ctx.globalAlpha = 1;
    }

    /** Un combo perdu : le nombre se fend, « Combo perdu », voile rouge sur les bords. */
    function rupture(o) {
      const ru = etat.rupture;
      const ctx = o.ctx;
      const G = o.G;
      const u = G.u;
      const y = G.hz + (G.ln - G.hz) * 0.6;
      const v = ru.age / RUPTURE_DUREE;
      const a = v < 0.6 ? 1 : 1 - (v - 0.6) / 0.4;
      const ecart = 7 + 30 * v * v;
      const haut = 110 * u;
      const fente = [
        [G.cx + 10 * u, y - haut],
        [G.cx - 8 * u, y - haut * 0.62],
        [G.cx + 12 * u, y - haut * 0.36],
        [G.cx - 6 * u, y + 10 * u],
      ];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.globalAlpha = a;
      for (const sens of [-1, 1]) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sens < 0 ? 0 : G.W, y - haut - 40 * u);
        fente.forEach(([fx, fy]) => ctx.lineTo(fx, fy));
        ctx.lineTo(sens < 0 ? 0 : G.W, y + 20 * u);
        ctx.closePath();
        ctx.clip();
        ctx.translate(sens * ecart * u, sens * ecart * 0.7 * u + 40 * u * v * v);
        ctx.font = `300 ${haut}px Saira`;
        ctx.fillStyle = rgba(ROUGE, 0.85);
        ctx.shadowColor = rgba(ROUGE, 0.9);
        ctx.shadowBlur = 24 * u;
        ctx.fillText(R.nombre(ru.combo), G.cx, y);
        ctx.restore();
      }
      if (v < 0.35) {
        ctx.beginPath();
        fente.forEach(([fx, fy], i) => (i ? ctx.lineTo(fx, fy) : ctx.moveTo(fx, fy)));
        ctx.strokeStyle = rgba(mel(ROUGE, BLANC, 0.6), 0.9 * (1 - v / 0.35));
        ctx.lineWidth = 2 * u;
        ctx.stroke();
      }
      ctx.font = `600 ${30 * u}px Saira`;
      ctx.fillStyle = rgba(ROUGE, 0.95);
      ctx.fillText(t('Combo perdu').toLocaleUpperCase(), G.cx, y + 50 * u);
      ctx.font = `500 ${24 * u}px Saira`;
      ctx.fillStyle = rgba(BLANC, 0.7);
      ctx.fillText(t('retour à ×1'), G.cx, y + 86 * u);
      ctx.globalAlpha = 1;
      // Voile rouge qui monte des bords.
      ctx.globalCompositeOperation = 'lighter';
      for (const sens of [-1, 1]) {
        const x0 = sens < 0 ? 0 : G.W;
        const g = ctx.createLinearGradient(x0, 0, x0 - sens * 120 * u, 0);
        g.addColorStop(0, rgba(ROUGE, 0.22 * (1 - v)));
        g.addColorStop(1, rgba(ROUGE, 0));
        ctx.fillStyle = g;
        ctx.fillRect(Math.min(x0, x0 - sens * 120 * u), 0, 120 * u, G.H);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    /** La foule : silhouettes en contre-jour au pied de la piste, bras levés qui ondulent, flashs. */
    function foule(o, force, tm) {
      if (force <= 0.01) return;
      const ctx = o.ctx;
      const G = o.G;
      const u = G.u;
      const base = G.H;
      const monte = Math.min(1, force * 1.6);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(0, base, 0, base - 240 * u);
      g.addColorStop(0, rgba([255, 95, 200], 0));
      g.addColorStop(0.3, rgba([255, 150, 60], 0.35 * force));
      g.addColorStop(1, rgba([255, 150, 60], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, base - 240 * u, G.W, 240 * u);
      // Flashs : quelques-uns à la fois, à des places tirées du temps.
      for (let i = 0; i < 9; i++) {
        const cycle = Math.floor(tm * 3 + h(i) * 5);
        const vie = (tm * 3 + h(i) * 5) % 1;
        if (h(cycle * 1.7 + i) > 0.45) continue;
        const x = h(i * 5.1 + cycle * 0.3) * G.W;
        const y = base - (110 + 60 * h(i * 2.2 + cycle)) * u;
        R.halo(ctx, x, y, (30 + 40 * h(i)) * u, BLANC, 0.5 * force * (1 - vie));
        R.halo(ctx, x, y, 6 * u, BLANC, force * (1 - vie));
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#010303';
      ctx.strokeStyle = '#010303';
      ctx.lineCap = 'round';
      const n = 26;
      const bas = (1 - monte) * 160 * u;
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * G.W + (h(i * 3.7) - 0.5) * 16 * u;
        const tete = (22 + 8 * h(i * 1.3)) * u;
        const saut = Math.max(0, Math.sin(tm * 7 + i * 1.9)) * 10 * u * force;
        const y = base - (62 + 34 * h(i * 2.9)) * u + bas - saut;
        ctx.beginPath();
        ctx.ellipse(x, base + 10 * u + bas, tete * 1.9, (base - y + bas) * 0.85, 0, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, tete, 0, Math.PI * 2);
        ctx.fill();
        if (h(i * 7.7) < 0.55) {
          const sens = h(i * 1.9) < 0.5 ? -1 : 1;
          const agite = Math.sin(tm * 6 + i) * 0.5;
          ctx.lineWidth = tete * 0.7;
          ctx.beginPath();
          ctx.moveTo(x + sens * tete * 1.3, y + tete * 1.4);
          ctx.quadraticCurveTo(x + sens * tete * 2.2, y - tete * 0.5, x + sens * tete * (1.2 + h(i) * 1.4 + agite), y - tete * (2.4 + h(i * 4) * 1.2));
          ctx.stroke();
        }
      }
    }

    /** Par-dessus les volumes : combo ou rupture, solo, annonce, foule. */
    function dessus(o, tm) {
      const e = o.p.moteur.etat(tm);
      solo(o, tm);
      if (etat.rupture) rupture(o);
      else if (!etat.annonce) combo(o, e);
      if (etat.annonce) annonce(o);
      foule(o, etat.foule, tm);
    }

    /** L'annonce en cours, pour le fronton et le DMD : { id, grand, nom, sous, couleur, age } ou null. */
    function annonceVue() {
      const an = etat.annonce;
      if (!an) return null;
      return {
        id: `${an.rang}:${an.combo}`,
        grand: an.rang === 4 ? R.nombre(an.combo) : `×${PALIERS[an.rang].mult}`,
        nom: nomPalier(an.rang),
        sous: an.rang === 4 ? t('la foule est debout') : t('{n} frappes sans faute', { n: R.nombre(an.combo) }),
        couleur: PALIERS[an.rang].c,
        age: an.age,
      };
    }

    /** Secondes avant la fin de l'annonce en cours (0 sans annonce) : les messages du centre l'attendent. */
    const resteAnnonce = () => (etat.annonce ? Math.max(0, ANNONCE_DUREE - etat.annonce.age) : 0);

    return { reinit, evenement, pas, fond, dessus, foule, annonceVue, resteAnnonce, ANNONCE_DUREE, couleurPalier: (rang) => PALIERS[Math.max(0, Math.min(4, rang))].c, etat };
  }

  const api = { PALIERS, creer, rangCombo, progression };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.CyberRythmeAmbiance = api;
})(typeof self !== 'undefined' ? self : this);
