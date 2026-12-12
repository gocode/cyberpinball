// Jeu de rythme : le playfield (portrait, vu du joueur). Il mène tout : menus, lecture et analyse du
// morceau, partie (son, partition, frappes), et envoie son état au fronton et au DMD.
//
// La scène : des cordes de lumière tendues de l'horizon à la ligne de frappe ; des volumes (prismes de
// verre éclairés de l'intérieur) glissent le long des cordes ; frappé au bon moment, un volume se brise
// et fait vibrer sa corde. Tout est dessiné sur un canevas (mélange additif) ; les menus sont en HTML
// par-dessus (#calque).
//
// Le temps : `pas(t, dt)` fait avancer le jeu, `dessine(t)` peint. En partie, t est l'horloge du son
// (Web Audio) ; en démonstration (captures, essais), une horloge virtuelle qu'on avance à la main
// (window.rythmeDemo), image par image : le rendu est le même, à l'image près.

/* global t, tn, RYTHME, CyberRythmeAnalyse, CyberRythmeMoteur, CyberRythmeAmbiance, CyberRythmeSons */

(() => {
  if (RYTHME.role !== 'piste') return;
  const R = RYTHME;
  const A = CyberRythmeAnalyse;
  const M = CyberRythmeMoteur;
  /** Rails de feu, annonces des paliers, rupture, foule, notes tenues et solos (rythme-ambiance.js). */
  const ambiance = CyberRythmeAmbiance.creer(R);
  const toile = document.getElementById('toile');
  const ctx = toile.getContext('2d');
  const calque = document.getElementById('calque');

  const OR = [255, 226, 160];
  const BLANC = [255, 255, 255];
  const ROUGE = [255, 107, 107];
  const SARCELLE = [54, 201, 180];
  const VIOLET = [167, 123, 255];
  /** Perspective : plus K est grand, plus la piste fuit. */
  const K = 4.4;
  const P1 = 1 / (1 + K);
  /** Avant le premier temps : le joueur voit les boutons nommés et le compte à rebours. */
  const ELAN = 3;
  const EXIT_TENU_MS = 1000;
  /** Navigation par défaut (page ouverte seule) : les boutons du clavier du front-end, et leurs replis. */
  const NAV_DEFAUT = {
    ShiftLeft: 'precedent',
    ArrowUp: 'precedent',
    ArrowLeft: 'precedent',
    ShiftRight: 'suivant',
    ArrowDown: 'suivant',
    ArrowRight: 'suivant',
    Digit1: 'valider',
    Enter: 'valider',
    NumpadEnter: 'valider',
    Escape: 'retour',
  };

  const S = {
    ecran: 'accueil',
    menu: 0,
    boutons: { ...R.TOUCHES_DEFAUT },
    /**
     * Hors partie, les écrans se pilotent comme le front-end : ses boutons Précédent, Suivant, Valider et
     * Retour (code → rôle), et leurs noms pour les gestes affichés. En partie, seuls comptent les boutons du jeu.
     */
    nav: { ...NAV_DEFAUT },
    nomsNav: { precedent: R.NOMS.flipG, suivant: R.NOMS.flipD, valider: 'Start', retour: 'Exit' },
    /** Réglage en cours dans l'écran du décalage : Précédent et Suivant changent la valeur. */
    regle: false,
    /** Défilement de la liste des morceaux (px) : il ne bouge que si le morceau choisi sortirait de la vue. */
    defileY: 0,
    reglages: { decalageSon: 0, decalageImage: 0, niveau: 'normal', meilleurs: {} },
    morceaux: [],
    selection: 0,
    morceau: null,
    tampon: null,
    analyse: null,
    partitions: null,
    etapes: {},
    erreur: '',
    partie: null,
    attract: null,
    resultats: null,
    record: false,
    exitDepuis: 0,
    disposition: {},
    cordes: {},
    recepteurs: {},
    effets: [],
    textes: [],
    eclats: [],
    anneaux: [],
    colonnes: [],
    poussieres: [],
    envolee: 0,
    lumiere: 0,
    horloge: null,
    tv: 0,
  };
  let G = { W: 1, H: 1, u: 1, cx: 0, hz: 0, ln: 0, larg: 0 };
  let audio = null;
  let travailleur = null;

  // ---------------------------------------------------------------------------------------------
  // Géométrie

  function cadre() {
    const { W, H, u } = R.ajuste(toile);
    G = { W, H, u, cx: W / 2, hz: H * 0.2, ln: H * 0.8, larg: Math.min(W * 0.88, H * 0.62) };
  }
  /** Profondeur z (0 : ligne de frappe, 1 : horizon) → avancée s (0 : horizon, 1 : ligne, au-delà : plus près). */
  function avancee(z) {
    const p = 1 / (1 + K * Math.max(-0.18, z));
    return (p - P1) / (1 - P1);
  }
  function point(decalage, s) {
    const k = 0.04 + 0.96 * s;
    return [G.cx + decalage * k, G.hz + (G.ln - G.hz) * s, k];
  }
  function couloirsVus() {
    if (S.partie) return S.partie.partition.couloirs;
    if (S.ecran === 'accueil' || S.ecran === 'decalage') return ['magnaG', 'flipG', 'flipD', 'magnaD'];
    const n = A.NIVEAUX[S.reglages.niveau] || A.NIVEAUX.normal;
    return n.couloirs;
  }
  /** Les couloirs glissent vers leur place quand leur nombre change (4 ↔ 6). */
  function disposer(dt) {
    const vus = couloirsVus();
    const pas = G.larg / vus.length;
    for (const l of A.COULOIRS) {
      const i = vus.indexOf(l);
      const cible = i >= 0 ? { off: (i - (vus.length - 1) / 2) * pas, a: 1 } : { off: (A.COULOIRS.indexOf(l) - 2.5) * pas * 1.1, a: 0 };
      const d = S.disposition[l] || (S.disposition[l] = { ...cible });
      const k = dt === Infinity ? 1 : 1 - Math.exp(-dt * 7);
      d.off += (cible.off - d.off) * k;
      d.a += (cible.a - d.a) * k;
      d.pas = pas;
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Musique : énergie par bande, tirée de l'analyse (les mêmes images à chaque essai, son coupé ou non)

  function energie(t) {
    const an = S.analyse;
    if (!an) return { bandes: [0.15, 0.1, 0.1, 0.08], intensite: 0.3 };
    const bandes = [0, 0, 0, 0];
    const att = an.attaques || [];
    // Recherche dichotomique de la première attaque dans la dernière demi-seconde.
    let lo = 0;
    let hi = att.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (att[m].t < t - 0.5) lo = m + 1;
      else hi = m;
    }
    for (let i = lo; i < att.length && att[i].t <= t; i++) {
      const a = att[i];
      bandes[a.b] = Math.max(bandes[a.b], Math.min(1, a.force * 0.7) * Math.exp(-(t - a.t) * 7));
    }
    const k = Math.min(an.intensite.length - 1, Math.max(0, Math.round(t * 10)));
    return { bandes, intensite: an.intensite[k] ?? 0.4 };
  }

  // ---------------------------------------------------------------------------------------------
  // Effets

  function corde(l) {
    return S.cordes[l] || (S.cordes[l] = { e: 0, age: 9, rate: 0, lum: 0 });
  }
  function pousse(l, force) {
    const c = corde(l);
    c.e = Math.min(1.2, Math.max(c.e * Math.exp(-c.age * 2.4), 0) + force);
    c.age = 0;
  }
  function couleur(l) {
    const c = R.COULEURS[l] || BLANC;
    return S.envolee > 0 ? R.melange(c, OR, 0.55) : c;
  }
  function eclats(x, y, c, n, force) {
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
      const v = (180 + Math.random() * 520) * force * G.u;
      S.eclats.push({
        x,
        y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        age: 0,
        vie: 0.45 + Math.random() * 0.5,
        c: Math.random() < 0.3 ? R.melange(c, BLANC, 0.7) : c,
        taille: (5 + Math.random() * 11) * G.u,
        rot: Math.random() * 6.3,
        vrot: (Math.random() - 0.5) * 18,
      });
    }
  }
  function texte(chaine, x, y, c, taille, vie = 0.6, monte = 46) {
    S.textes.push({ chaine, x, y, c, taille, age: 0, vie, monte });
  }

  /**
   * Message au centre de la piste (Résonance pleine, Envolée, solo) : il occupe la place de
   * l'annonce des paliers, donc il attend qu'elle soit finie au lieu de s'écrire dessus.
   */
  function texteCentre(chaine, x, y, c, taille, vie = 0.6, monte = 46) {
    S.textes.push({ chaine, x, y, c, taille, age: -ambiance.resteAnnonce(), vie, monte, centre: true });
  }

  /** Un palier s'annonce : les messages du centre encore visibles se rejouent après lui. */
  function laissePlaceAnnonce() {
    for (const tx of S.textes) if (tx.centre && tx.age < tx.vie) tx.age = -ambiance.ANNONCE_DUREE;
  }

  function recepteur(l) {
    const d = S.disposition[l];
    if (!d) return null;
    return point(d.off, 1);
  }

  /** Les événements du moteur deviennent lumière. */
  // ---------------------------------------------------------------------------------------------
  // Bruitages synthétisés (rythme-sons.js) : seulement en vraie partie, jamais dans l'attract ni à
  // l'horloge virtuelle des captures. Les sons de frappe se coupent dans les réglages.

  let sons = null;
  /** Bourdons des notes tenues en cours, par couloir. */
  const tenuesSon = new Map();

  function bruitages() {
    if (S.horloge === 'virtuelle') return null;
    if (!sons) {
      const a = contexteSon();
      const sortie = a.createGain();
      sortie.gain.value = 0.8;
      sortie.connect(a.destination);
      sons = CyberRythmeSons.creer(a, sortie);
    }
    return sons;
  }

  function coupeTenues() {
    for (const h of tenuesSon.values()) h.arrete();
    tenuesSon.clear();
  }

  function bruite(e) {
    const s = bruitages();
    if (!s) return;
    if (e.type === 'frappe') {
      if (S.reglages.sonsFrappe !== false) s.frappe(e.l, e.jugement);
    } else if (e.type === 'palier') s.palier(e.rang);
    else if (e.type === 'ovation') {
      s.palier(4);
      s.foule(1);
    } else if (e.type === 'rate' && e.combo >= 10) s.rupture(undefined, Math.min(1, 0.5 + e.combo / 100));
    else if (e.type === 'jauge') s.jauge();
    else if (e.type === 'envolee') s.envolee();
    else if (e.type === 'tenueDebut') {
      tenuesSon.get(e.l)?.arrete();
      tenuesSon.set(e.l, s.tenue(e.l, undefined, Math.max(0.2, e.fin - e.t)));
    } else if (e.type === 'tenueFin' || e.type === 'tenueLachee') {
      tenuesSon.get(e.l)?.arrete();
      tenuesSon.delete(e.l);
      if (e.type === 'tenueFin') s.impact(undefined, 0.4);
    } else if (e.type === 'solo') {
      s.impact(undefined, 0.8);
      s.foule(0.6, undefined, 2.4);
    } else if (e.type === 'soloRate') s.rupture(undefined, 0.4);
  }

  function traite(evts, discret = false) {
    const k = discret ? 0.45 : 1;
    for (const e of evts) {
      if (!discret) {
        if (e.type === 'palier' || e.type === 'ovation') laissePlaceAnnonce();
        ambiance.evenement(e);
        bruite(e);
      }
      if (e.type === 'frappe') {
        if (e.l === 'nudge') {
          for (const l of couloirsVus()) pousse(l, 0.55 * k);
          S.anneaux.push({ x: G.cx, y: G.ln, r0: G.larg * 0.1, r1: G.larg * 0.75, age: 0, vie: 0.7, c: couleur('nudge'), ep: 5 });
          texte(t('Nudge !'), G.cx, G.ln - 150 * G.u, couleur('nudge'), 46 * G.u, 0.8);
          continue;
        }
        const p = recepteur(e.l);
        if (!p) continue;
        const c = couleur(e.l);
        const f = e.jugement === 'pile' ? 1 : e.jugement === 'juste' ? 0.72 : 0.42;
        pousse(e.l, f * k);
        eclats(p[0], p[1], c, Math.round((e.jugement === 'pile' ? 20 : e.jugement === 'juste' ? 13 : 7) * k), f);
        S.anneaux.push({ x: p[0], y: p[1], r0: 20 * G.u, r1: (e.jugement === 'pile' ? 150 : 110) * G.u, age: 0, vie: 0.42, c, ep: 3 });
        S.colonnes.push({ l: e.l, age: 0, vie: e.jugement === 'pile' ? 0.5 : 0.36, f: f * k });
        corde(e.l).lum = 1;
        if (!discret) {
          const libelle = e.jugement === 'limite' ? `${R.JUGEMENTS.limite} · ${e.ecart < 0 ? t('tôt') : t('tard')}` : R.JUGEMENTS[e.jugement];
          texte(libelle, p[0], p[1] - 92 * G.u, e.jugement === 'pile' ? R.melange(c, BLANC, 0.5) : c, (e.jugement === 'pile' ? 34 : 28) * G.u);
        }
      } else if (e.type === 'rate') {
        if (e.l === 'nudge') continue;
        const p = recepteur(e.l);
        corde(e.l).rate = 1;
        if (p && !discret) texte(R.JUGEMENTS.rate, p[0], p[1] - 92 * G.u, ROUGE, 26 * G.u, 0.55, 20);
      } else if ((e.type === 'palier' || e.type === 'ovation') && !discret) {
        for (const l of couloirsVus()) pousse(l, e.type === 'ovation' ? 0.7 : 0.35);
        const c = ambiance.couleurPalier(e.type === 'ovation' ? 4 : e.rang);
        S.anneaux.push({ x: G.cx, y: G.hz + (G.ln - G.hz) * 0.62, r0: 40 * G.u, r1: G.larg * 0.62, age: 0, vie: 0.8, c, ep: 4 });
      } else if ((e.type === 'tenueFin' || e.type === 'tenueLachee') && !discret) {
        const p = recepteur(e.l);
        const fin = e.type === 'tenueFin';
        if (p && e.points > 0) texte(fin ? t('Tenu ! +{n}', { n: R.nombre(e.points) }) : `+${R.nombre(e.points)}`, p[0], p[1] - 130 * G.u, fin ? R.melange(couleur(e.l), BLANC, 0.4) : couleur(e.l), (fin ? 34 : 26) * G.u, 0.9, 40);
        if (fin) pousse(e.l, 0.6);
      } else if (e.type === 'solo' && !discret) {
        for (const l of couloirsVus()) pousse(l, 0.6);
        S.anneaux.push({ x: G.cx, y: G.ln, r0: 30 * G.u, r1: G.larg * 0.9, age: 0, vie: 1, c: OR, ep: 6 });
        texteCentre(t('Solo réussi !'), G.cx, G.hz - 50 * G.u + 0.3 * (G.ln - G.hz), R.melange(OR, BLANC, 0.3), 52 * G.u, 1.6, 20);
        texteCentre(`+${R.nombre(e.bonus)}`, G.cx, G.hz + 10 * G.u + 0.3 * (G.ln - G.hz), OR, 40 * G.u, 1.6, 20);
      } else if (e.type === 'soloRate' && !discret) {
        texteCentre(t('Solo raté'), G.cx, G.hz - 50 * G.u, ROUGE, 34 * G.u, 1.2, 10);
      } else if (e.type === 'jauge' && !discret) {
        const p = S.partie;
        texteCentre(t('Résonance pleine'), G.cx, G.hz + (G.ln - G.hz) * 0.38, OR, 34 * G.u, 1.6, 12);
        texteCentre(R.gesteEnvolee(p && p.moteur.etat().lancerLibere), G.cx, G.hz + (G.ln - G.hz) * 0.38 + 44 * G.u, R.melange(OR, BLANC, 0.3), 24 * G.u, 1.6, 12);
      } else if (e.type === 'envolee') {
        S.envolee = 10;
        for (const l of couloirsVus()) pousse(l, 0.9);
        S.anneaux.push({ x: G.cx, y: G.ln, r0: 30 * G.u, r1: G.H * 0.9, age: 0, vie: 1.2, c: OR, ep: 8 });
        texteCentre(t('Envolée'), G.cx, G.hz + (G.ln - G.hz) * 0.42, R.melange(OR, BLANC, 0.4), 72 * G.u, 1.4, 30);
      } else if (e.type === 'vide') {
        const p = recepteur(e.l);
        if (p) corde(e.l).lum = Math.max(corde(e.l).lum, 0.35);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Pas de jeu

  /** Démonstration et écran d'accueil : un joueur fantôme frappe les notes, juste mais pas parfait. */
  function joueurFantome(p, t, ratio) {
    for (const c of p.moteur.cibles) {
      if (c.jugement || c.fantome) continue;
      if (c.t > t + 0.13) break;
      // Imprécision tirée du rang de la cible : la même partie donne les mêmes frappes.
      const h = Math.sin((c.t * 1000 + A.COULOIRS.indexOf(c.l) * 17) * 12.9898) * 43758.5453;
      const r = h - Math.floor(h);
      c.fantome = true;
      if (r < (p.rates ?? 0.03)) continue;
      const ecart = (r - 0.5) * (ratio ?? 0.09);
      const tf = c.t + ecart;
      if (tf > t) {
        c.fantome = false;
        continue;
      }
      const evts = c.l === 'nudge' ? p.moteur.nudge(tf) : c.l === 'lancer' ? p.moteur.lancer(tf) : p.moteur.appui(c.l, tf);
      traite(evts, p === S.attract);
      if (c.l !== 'nudge') S.recepteurs[c.l] = 1;
    }
  }

  function pas(t, dt) {
    disposer(dt);
    const p = S.partie && S.ecran === 'partie' ? S.partie : S.ecran === 'accueil' || S.ecran === 'decalage' ? S.attract : null;
    if (p) {
      if (p.fantome) joueurFantome(p, t, p.ecartFantome);
      traite(p.moteur.avance(t), p === S.attract);
      if (p === S.partie && S.exitDepuis && performance.now() - S.exitDepuis >= EXIT_TENU_MS) {
        S.exitDepuis = 0;
        abandonner();
      }
    }
    if (S.envolee > 0) S.envolee = Math.max(0, S.partie ? S.partie.moteur.etat(t).envolee : S.envolee - dt);
    for (const l of Object.keys(S.cordes)) {
      const c = S.cordes[l];
      c.age += dt;
      c.rate = Math.max(0, c.rate - dt * 2.2);
      c.lum = Math.max(0, c.lum - dt * 3.2);
    }
    for (const l of Object.keys(S.recepteurs)) S.recepteurs[l] = Math.max(S.pressees?.has(l) ? 0.85 : 0, S.recepteurs[l] - dt * 6);
    for (const e of S.eclats) {
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.exp(-dt * 2.6);
      e.vy = e.vy * Math.exp(-dt * 2.6) + 900 * G.u * dt;
      e.rot += e.vrot * dt;
    }
    S.eclats = S.eclats.filter((e) => e.age < e.vie);
    for (const lst of [S.textes, S.anneaux, S.colonnes]) for (const e of lst) e.age += dt;
    S.textes = S.textes.filter((e) => e.age < e.vie);
    S.anneaux = S.anneaux.filter((e) => e.age < e.vie);
    S.colonnes = S.colonnes.filter((e) => e.age < e.vie);
    if (S.partie && S.ecran === 'partie') ambiance.pas(dt, S.partie.moteur.etat(t).combo);
    // Poussière de lumière qui vient vers le joueur, le long de la piste.
    const vitesse = S.partie ? 1 / S.partie.partition.vol : 0.45;
    while (S.poussieres.length < 70) S.poussieres.push({ z: Math.random() * 1.2 + (S.poussieres.length ? 1 : 0) * 0, x: (Math.random() - 0.5) * 1.5, c: [SARCELLE, VIOLET, [139, 226, 58], [79, 141, 255]][Math.floor(Math.random() * 4)], a: 0.3 + Math.random() * 0.7 });
    for (const d of S.poussieres) {
      d.z -= dt * vitesse * (0.8 + d.a * 0.4);
      if (d.z < -0.15) {
        d.z = 1 + Math.random() * 0.1;
        d.x = (Math.random() - 0.5) * 1.5;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Dessin

  function fond(t, en) {
    const { W, H } = G;
    const ciel = ctx.createLinearGradient(0, 0, 0, H);
    ciel.addColorStop(0, '#020605');
    ciel.addColorStop(0.2, '#04110f');
    ciel.addColorStop(0.55, '#030a09');
    ciel.addColorStop(1, '#020504');
    ctx.fillStyle = ciel;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    // Lueur de l'horizon : elle respire avec les graves, sans battre la mesure (décroissance douce).
    const graves = en.bandes[0] * 0.6 + en.bandes[1] * 0.25;
    S.lumiere += (graves - S.lumiere) * 0.18;
    const teinte = S.envolee > 0 ? R.melange(SARCELLE, OR, 0.7) : SARCELLE;
    R.halo(ctx, G.cx, G.hz, G.W * (0.75 + 0.25 * en.intensite), teinte, 0.14 + 0.18 * S.lumiere + 0.1 * en.intensite);
    R.halo(ctx, G.cx, G.hz, G.W * 0.28, R.melange(teinte, BLANC, 0.4), 0.1 + 0.22 * S.lumiere);
    // Fils de soie au-dessus de l'horizon : lents, leur ampleur suit l'intensité du passage.
    const fils = [
      [VIOLET, 0.0, 0.11],
      [[139, 226, 58], 1.7, 0.08],
      [[79, 141, 255], 3.1, 0.1],
      [SARCELLE, 4.4, 0.07],
    ];
    for (const [c, ph, a] of fils) {
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const x = (i / 60) * W;
        const n = R.bruit(i * 0.09 + ph * 3 + t * 0.12) - 0.5;
        const y = G.hz - H * 0.035 + Math.sin(i * 0.11 + ph + t * 0.25) * H * 0.012 * (0.6 + en.intensite) + n * H * 0.05;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = R.rgba(S.envolee > 0 ? R.melange(c, OR, 0.6) : c, a * (0.7 + 0.6 * en.intensite));
      ctx.lineWidth = 2.2 * G.u;
      ctx.stroke();
      ctx.strokeStyle = R.rgba(c, a * 0.35);
      ctx.lineWidth = 10 * G.u;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // Sol : un voile sombre qui s'ouvre de l'horizon vers le joueur.
    const sol = ctx.createLinearGradient(0, G.hz, 0, H);
    sol.addColorStop(0, 'rgba(6,20,18,0)');
    sol.addColorStop(0.7, 'rgba(6,20,18,0.55)');
    sol.addColorStop(1, 'rgba(2,6,5,0.9)');
    ctx.fillStyle = sol;
    const g0 = point(-G.larg * 0.62, 0);
    const d0 = point(G.larg * 0.62, 0);
    const g1 = point(-G.larg * 0.62, 1.2);
    const d1 = point(G.larg * 0.62, 1.2);
    ctx.beginPath();
    ctx.moveTo(g0[0], g0[1]);
    ctx.lineTo(d0[0], d0[1]);
    ctx.lineTo(d1[0], d1[1]);
    ctx.lineTo(g1[0], g1[1]);
    ctx.closePath();
    ctx.fill();
  }

  function poussieres() {
    ctx.globalCompositeOperation = 'lighter';
    for (const d of S.poussieres) {
      const s = avancee(d.z);
      if (s < 0.02 || s > 1.25) continue;
      const [x, y, k] = point(d.x * G.larg * 0.6, s);
      const a = d.a * Math.min(1, s * 2.5) * 0.5;
      R.halo(ctx, x, y, (3 + 9 * k) * G.u, d.c, a);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Lignes des temps : de fins traits entre les cordes extrêmes, plus vifs sur les temps forts. */
  function temps(t, vol) {
    const an = S.analyse;
    if (!an || !S.partie) return;
    const vus = couloirsVus();
    const g = S.disposition[vus[0]].off - S.disposition[vus[0]].pas * 0.5;
    const d = S.disposition[vus[vus.length - 1]].off + S.disposition[vus[0]].pas * 0.5;
    const forts = new Set(an.fortsTemps.map((x) => Math.round(x * 1000)));
    ctx.globalCompositeOperation = 'lighter';
    for (const tb of an.temps) {
      if (tb < t - 0.1) continue;
      if (tb > t + vol) break;
      const s = avancee((tb - t) / vol);
      const [x0, y] = point(g, s);
      const [x1] = point(d, s);
      const fort = forts.has(Math.round(tb * 1000));
      const a = (fort ? 0.22 : 0.08) * Math.min(1, s * 3) * (s > 1 ? Math.max(0, 1 - (s - 1) * 8) : 1);
      ctx.strokeStyle = R.rgba(S.envolee > 0 ? OR : SARCELLE, a);
      ctx.lineWidth = (fort ? 2.2 : 1.2) * G.u * (0.4 + s);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function cordes(t) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const l of A.COULOIRS) {
      const d = S.disposition[l];
      if (!d || d.a < 0.01) continue;
      const c = couleur(l);
      const co = corde(l);
      const presse = S.recepteurs[l] || 0;
      const vib = co.e * Math.exp(-co.age * 2.6);
      const base = 0.32 + 0.25 * presse + 0.55 * co.lum;
      const pts = [];
      for (let i = 0; i <= 56; i++) {
        const s = (i / 56) * 1.1;
        const u = Math.max(0, 1 - s);
        // Onde qui remonte la corde (front à u = âge × 1,5), et vibration stationnaire qui s'éteint.
        const front = Math.exp(-Math.pow((u - co.age * 1.5) / 0.12, 2));
        const dep = (Math.sin(u * 38 - co.age * 46) * vib * 0.55 * (1 - u) + front * vib * 0.6 * Math.sin(u * 60)) * 16 * G.u;
        const [x, y, k] = point(d.off, s);
        pts.push([x + dep * k * 2, y, front]);
      }
      const trace = () => {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      };
      const rouge = co.rate;
      const cc = rouge > 0 ? R.melange(c, ROUGE, rouge * 0.8) : c;
      trace();
      ctx.strokeStyle = R.rgba(cc, 0.06 * d.a * (1 + presse + co.lum * 2));
      ctx.lineWidth = 26 * G.u;
      ctx.stroke();
      ctx.strokeStyle = R.rgba(cc, 0.2 * base * d.a);
      ctx.lineWidth = 7 * G.u;
      ctx.stroke();
      ctx.strokeStyle = R.rgba(R.melange(cc, BLANC, 0.35), Math.min(1, 0.75 * base + 0.2) * d.a);
      ctx.lineWidth = 1.8 * G.u;
      ctx.stroke();
      // Le front de l'onde : un grain de lumière qui file vers l'horizon.
      if (vib > 0.05 && co.age < 0.75) {
        const u = Math.min(1, co.age * 1.5);
        const [x, y, k] = point(d.off, 1 - u);
        R.halo(ctx, x, y, (30 + 40 * vib) * k * G.u + 10 * G.u, cc, vib * 0.9 * (1 - u));
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function colonnes() {
    ctx.globalCompositeOperation = 'lighter';
    for (const col of S.colonnes) {
      const d = S.disposition[col.l];
      if (!d) continue;
      const v = 1 - col.age / col.vie;
      const [x, y, k] = point(d.off, 1);
      const larg = d.pas * 0.42 * k * (0.6 + 0.4 * v);
      const haut = (G.ln - G.hz) * (0.25 + 0.35 * col.f) * (0.7 + 0.3 * (1 - v));
      const g = ctx.createLinearGradient(0, y, 0, y - haut);
      const c = couleur(col.l);
      g.addColorStop(0, R.rgba(R.melange(c, BLANC, 0.4), 0.5 * v * col.f));
      g.addColorStop(0.3, R.rgba(c, 0.2 * v * col.f));
      g.addColorStop(1, R.rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - larg, y);
      ctx.lineTo(x - larg * 0.35, y - haut);
      ctx.lineTo(x + larg * 0.35, y - haut);
      ctx.lineTo(x + larg, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /** La ligne de frappe et ses récepteurs, nommés par le bouton qui les joue. */
  function recepteurs(etiquettes) {
    const vus = couloirsVus();
    ctx.globalCompositeOperation = 'lighter';
    const g = S.disposition[vus[0]];
    const d = S.disposition[vus[vus.length - 1]];
    if (g && d) {
      const x0 = G.cx + g.off - g.pas * 0.55;
      const x1 = G.cx + d.off + d.pas * 0.55;
      const lg = ctx.createLinearGradient(x0, 0, x1, 0);
      lg.addColorStop(0, 'rgba(54,201,180,0)');
      lg.addColorStop(0.15, 'rgba(54,201,180,0.32)');
      lg.addColorStop(0.85, 'rgba(54,201,180,0.32)');
      lg.addColorStop(1, 'rgba(54,201,180,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(x0, G.ln - 1.2 * G.u, x1 - x0, 2.4 * G.u);
    }
    for (const l of A.COULOIRS) {
      const dl = S.disposition[l];
      if (!dl || dl.a < 0.01) continue;
      const [x, y] = point(dl.off, 1);
      const c = couleur(l);
      const presse = S.recepteurs[l] || 0;
      const lum = corde(l).lum;
      const rx = dl.pas * 0.3;
      const ry = rx * 0.38;
      R.halo(ctx, x, y, rx * (1.6 + presse * 0.8 + lum), c, (0.12 + 0.3 * presse + 0.4 * lum) * dl.a);
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = R.rgba(R.melange(c, BLANC, 0.25 + 0.4 * presse), (0.55 + 0.45 * Math.max(presse, lum)) * dl.a);
      ctx.lineWidth = (2.2 + 2 * presse) * G.u;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = R.rgba(c, (0.08 + 0.3 * presse + 0.3 * lum) * dl.a);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    if (!etiquettes) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const l of A.COULOIRS) {
      const dl = S.disposition[l];
      if (!dl || dl.a < 0.01) continue;
      const [x, y] = point(dl.off, 1);
      const c = couleur(l);
      const nom = R.nom(l).toUpperCase();
      let taille = Math.min(20, dl.pas / G.u / 7.4) * G.u;
      ctx.font = `500 ${taille}px Saira`;
      // Jamais deux noms qui se touchent : le nom tient dans son couloir (six couloirs, anglais compris).
      const largeur = ctx.measureText(nom).width;
      if (largeur > dl.pas * 0.88) {
        taille *= (dl.pas * 0.88) / largeur;
        ctx.font = `500 ${taille}px Saira`;
      }
      ctx.fillStyle = R.rgba(R.melange(c, BLANC, 0.35), 0.82 * dl.a * etiquettes);
      ctx.fillText(nom, x, y + dl.pas * 0.17);
    }
  }

  /** Un volume : prisme de verre vu de trois quarts, éclairé de l'intérieur. */
  function prisme(x, y, r, c, a, eteint) {
    const h = r * 0.5;
    const clair = R.melange(c, BLANC, eteint ? 0.1 : 0.55);
    const sombre = eteint ? [40, 48, 46] : R.melange(c, [0, 0, 0], 0.55);
    if (!eteint) {
      ctx.globalCompositeOperation = 'lighter';
      R.halo(ctx, x, y, r * 2.3, c, 0.5 * a);
      ctx.globalCompositeOperation = 'source-over';
    }
    const cote = [
      [x - r, y],
      [x - r * 0.58, y - h],
      [x + r * 0.58, y - h],
      [x + r, y],
      [x + r * 0.58, y + h],
      [x - r * 0.58, y + h],
    ];
    const g = ctx.createLinearGradient(0, y - h, 0, y + h);
    g.addColorStop(0, R.rgba(clair, 0.95 * a));
    g.addColorStop(0.45, R.rgba(eteint ? sombre : c, 0.9 * a));
    g.addColorStop(1, R.rgba(sombre, 0.95 * a));
    ctx.beginPath();
    cote.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // Table du prisme : la facette du dessus, plus claire.
    ctx.beginPath();
    ctx.moveTo(x - r * 0.72, y - h * 0.18);
    ctx.lineTo(x - r * 0.42, y - h * 0.82);
    ctx.lineTo(x + r * 0.42, y - h * 0.82);
    ctx.lineTo(x + r * 0.72, y - h * 0.18);
    ctx.closePath();
    ctx.fillStyle = R.rgba(BLANC, (eteint ? 0.06 : 0.22) * a);
    ctx.fill();
    // Cœur lumineux et arêtes.
    if (!eteint) {
      ctx.globalCompositeOperation = 'lighter';
      R.halo(ctx, x, y + h * 0.1, r * 0.75, R.melange(c, BLANC, 0.6), 0.75 * a);
    }
    ctx.beginPath();
    cote.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.strokeStyle = R.rgba(R.melange(c, BLANC, eteint ? 0 : 0.65), (eteint ? 0.35 : 0.95) * a);
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.strokeStyle = R.rgba(BLANC, (eteint ? 0.08 : 0.35) * a);
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  function volumes(p, t) {
    const vol = p.partition.vol;
    const notes = p.partition.notes;
    const parNote = new Map();
    for (const c of p.moteur.cibles) {
      if (c.t > t + vol) break;
      if (c.t < t - 0.4) continue;
      if (!parNote.has(c.note)) parNote.set(c.note, []);
      parNote.get(c.note).push(c);
    }
    // Du plus loin au plus proche : les volumes proches passent devant.
    const liste = [...parNote.entries()].sort((a, b) => notes[b[0]].t - notes[a[0]].t);
    for (const [, cibles] of liste) {
      const tn = cibles[0].t;
      const s = avancee((tn - t) / vol);
      if (s < 0.005) continue;
      const apparition = Math.min(1, s * 4);
      const passe = s > 1 ? Math.max(0, 1 - (s - 1) * 5) : 1;
      // Pont de lumière d'un accord.
      const vus = cibles.filter((c) => c.l !== 'nudge' && c.jugement !== 'pile' && c.jugement !== 'juste' && c.jugement !== 'limite');
      if (vus.length >= 2) {
        const [a, b] = vus.map((c) => point(S.disposition[c.l].off, s));
        const lg = ctx.createLinearGradient(a[0], 0, b[0], 0);
        lg.addColorStop(0, R.rgba(couleur(vus[0].l), 0.75 * apparition * passe));
        lg.addColorStop(0.5, R.rgba(BLANC, 0.85 * apparition * passe));
        lg.addColorStop(1, R.rgba(couleur(vus[1].l), 0.75 * apparition * passe));
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = lg;
        ctx.lineWidth = 4 * G.u * a[2];
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        ctx.lineWidth = 14 * G.u * a[2];
        ctx.globalAlpha = 0.25;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      for (const c of cibles) {
        if (c.jugement && c.jugement !== 'rate') continue;
        if (c.l === 'nudge') {
          onde(s, apparition * passe, c.jugement === 'rate');
          continue;
        }
        const d = S.disposition[c.l];
        if (!d) continue;
        const [x, y, k] = point(d.off, s);
        const r = d.pas * 0.27 * k;
        const eteint = c.jugement === 'rate';
        // Traîne : la lumière que le volume laisse derrière lui sur sa corde.
        if (!eteint) {
          const [, y2] = point(d.off, Math.max(0, s - 0.09));
          const tg = ctx.createLinearGradient(0, y, 0, y2);
          tg.addColorStop(0, R.rgba(couleur(c.l), 0.35 * apparition));
          tg.addColorStop(1, R.rgba(couleur(c.l), 0));
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = tg;
          ctx.fillRect(x - r * 0.18, y2, r * 0.36, y - y2);
          ctx.globalCompositeOperation = 'source-over';
        }
        prisme(x, y, r, couleur(c.l), apparition * passe * (eteint ? 0.7 : 1), eteint);
      }
    }
  }

  /** Le nudge : une onde dorée qui barre toute la piste. */
  function onde(s, a, eteint) {
    const vus = couloirsVus();
    const g = S.disposition[vus[0]];
    const d = S.disposition[vus[vus.length - 1]];
    const [x0, y, k] = point(g.off - g.pas * 0.6, s);
    const [x1] = point(d.off + d.pas * 0.6, s);
    const c = eteint ? [90, 90, 90] : couleur('nudge');
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const x = x0 + ((x1 - x0) * i) / 40;
      const yy = y + Math.sin(i * 0.9) * 7 * G.u * k;
      if (i) ctx.lineTo(x, yy);
      else ctx.moveTo(x, yy);
    }
    ctx.strokeStyle = R.rgba(c, 0.9 * a);
    ctx.lineWidth = 3.5 * G.u * k;
    ctx.stroke();
    ctx.strokeStyle = R.rgba(c, 0.25 * a);
    ctx.lineWidth = 18 * G.u * k;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    if (s > 0.45) {
      ctx.font = `600 ${22 * G.u * k}px Saira`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = R.rgba(c, a);
      ctx.fillText(R.nom('nudge').toUpperCase(), x1, y - 10 * G.u * k);
    }
  }

  function effets() {
    ctx.globalCompositeOperation = 'lighter';
    for (const a of S.anneaux) {
      const v = a.age / a.vie;
      const r = a.r0 + (a.r1 - a.r0) * (1 - Math.pow(1 - v, 3));
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, r, r * 0.36, 0, 0, Math.PI * 2);
      ctx.strokeStyle = R.rgba(a.c, 0.7 * (1 - v));
      ctx.lineWidth = a.ep * G.u * (1 - v * 0.6);
      ctx.stroke();
    }
    for (const e of S.eclats) {
      const v = e.age / e.vie;
      const a = 1 - v;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.rot);
      ctx.beginPath();
      ctx.moveTo(0, -e.taille);
      ctx.lineTo(e.taille * 0.45, e.taille * 0.5);
      ctx.lineTo(-e.taille * 0.4, e.taille * 0.35);
      ctx.closePath();
      ctx.fillStyle = R.rgba(e.c, 0.9 * a);
      ctx.fill();
      ctx.restore();
      R.halo(ctx, e.x, e.y, e.taille * 2.2, e.c, 0.25 * a);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tx of S.textes) {
      if (tx.age < 0) continue; // message du centre qui attend la fin d'une annonce
      const v = tx.age / tx.vie;
      const a = v < 0.15 ? v / 0.15 : 1 - Math.max(0, (v - 0.55) / 0.45);
      const y = tx.y - tx.monte * G.u * Math.sqrt(v);
      const echelle = 1 + 0.25 * Math.max(0, 1 - v * 6);
      ctx.font = `600 ${tx.taille * echelle}px Saira`;
      ctx.shadowColor = R.rgba(tx.c, 0.9);
      ctx.shadowBlur = 18 * G.u;
      ctx.fillStyle = R.rgba(R.melange(tx.c, BLANC, 0.25), a);
      ctx.fillText(tx.chaine, tx.x, y);
      ctx.shadowBlur = 0;
    }
  }

  /** Teinte d'Envolée : la scène passe au blanc doré, par le bas (jamais un éclair clair). */
  function voileEnvolee() {
    if (S.envolee <= 0) return;
    const a = Math.min(1, S.envolee / 1.5) * Math.min(1, (10 - S.envolee) * 3 + 0.3);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, G.H, 0, G.hz);
    g.addColorStop(0, R.rgba(OR, 0.1 * a));
    g.addColorStop(0.5, R.rgba(OR, 0.04 * a));
    g.addColorStop(1, R.rgba(OR, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, G.hz, G.W, G.H - G.hz);
    ctx.globalCompositeOperation = 'source-over';
  }

  function dessine(t) {
    cadre();
    const p = S.ecran === 'partie' || S.ecran === 'pause' ? S.partie : S.ecran === 'accueil' || S.ecran === 'decalage' ? S.attract : null;
    const en = energie(p === S.partie && p ? t : -1);
    fond(t, p === S.partie ? en : { bandes: [0.12 + 0.08 * Math.sin(t * 0.7), 0.1, 0.1, 0.1], intensite: 0.35 });
    poussieres();
    if (p === S.partie && p) temps(t, p.partition.vol);
    colonnes();
    cordes(t);
    const etiquettes = S.ecran === 'partie' || S.ecran === 'pause' ? (t < 1.5 ? 1 : 0.55) : S.ecran === 'choix' || S.ecran === 'analyse' ? 0.7 : 0;
    recepteurs(etiquettes);
    const enPartie = p === S.partie && p && (S.ecran === 'partie' || S.ecran === 'pause');
    const scene = { ctx, G, S, p, point, prisme, avancee, couleur, couloirsVus };
    if (enPartie) ambiance.fond(scene, t);
    if (p) volumes(p, t);
    voileEnvolee();
    effets();
    if (enPartie) ambiance.dessus(scene, t);
    // Fin de morceau au rang Musicien ou mieux : la foule acclame, sous le voile des menus.
    if (S.ecran === 'fin' && S.resultats && ['virtuose', 'soliste', 'musicien'].includes(S.resultats.rang)) ambiance.foule(scene, 0.75, t);
    // Les écrans de menu assombrissent la scène pour que le texte reste lisible.
    if (S.ecran === 'choix' || S.ecran === 'analyse' || S.ecran === 'fin' || S.ecran === 'decalage') {
      ctx.fillStyle = S.ecran === 'fin' ? 'rgba(3,8,7,0.45)' : 'rgba(3,8,7,0.62)';
      ctx.fillRect(0, 0, G.W, G.H);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Horloges

  /** Temps du morceau à un instant de performance.now() (horloge du son, décalage du son compris). */
  function tempsA(instant) {
    const p = S.partie;
    if (!p) return 0;
    if (S.horloge === 'virtuelle') return S.tv;
    if (p.pause) return p.tPause;
    const ts = audio.getOutputTimestamp ? audio.getOutputTimestamp() : null;
    let ctxT = audio.currentTime - (audio.outputLatency || audio.baseLatency || 0);
    let perf = performance.now();
    if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
      ctxT = ts.contextTime;
      perf = ts.performanceTime;
    }
    return ctxT + (instant - perf) / 1000 - p.debut - (S.reglages.decalageSon || 0) / 1000;
  }

  // ---------------------------------------------------------------------------------------------
  // Écrans (HTML par-dessus la scène)

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // Icônes du registre (icons.js) ; couleurs et épaisseur par rythme.css (.vignette, .etoiles).
  const NOTE_SVG = cyberIcon('music').outerHTML;
  const CADENAS_SVG = cyberIcon('lock', 'cadenas').outerHTML;
  const etoile = (pleine) => cyberIcon('star-filled', pleine ? 'pleine' : '').outerHTML;
  const marque = () => `<div class="marque">CYBER <b>PINBALL</b> · ${esc(R.NOM_DU_JEU)}</div>`; // i18n-ignore : marque
  const gestes = (liste) => `<div class="gestes">${liste.map(([b, quoi]) => `<span><b>${esc(b)}</b> ${esc(quoi)}</span>`).join('')}</div>`;

  function menuAccueil() {
    return [
      { id: 'jouer', libelle: t('Jouer'), detail: tn(S.morceaux.filter((m) => m.disponible).length, '{n} morceau sur la borne', '{n} morceaux sur la borne', { n: S.morceaux.filter((m) => m.disponible).length }) },
      { id: 'decalage', libelle: t('Décalage du son et de l’image'), detail: `${signe(S.reglages.decalageSon)} ms · ${signe(S.reglages.decalageImage)} ms` },
      ...(S.boutonsReglables ? [{ id: 'boutons', libelle: t('Boutons'), detail: t('Choisir le bouton de chaque couloir') }] : []),
      { id: 'quitter', libelle: t('Quitter'), detail: t('Retour au front-end') },
    ];
  }
  function signe(ms) {
    const v = Math.round(ms || 0);
    return v > 0 ? `+${v}` : String(v);
  }

  function rendAccueil() {
    const items = menuAccueil();
    calque.innerHTML = /* i18n-ignore : balisage */ `<div class="accueil">
      <div class="titre marque">${esc(R.NOM_DU_JEU)}</div>
      <div class="sous-titre">${esc(t('Jeu de rythme du Juke-box'))}</div>
      <div class="liste">${items.map((it, i) => /* i18n-ignore : balisage */ `<div class="choix${i === S.menu ? ' actif' : ''}"><div class="libelle">${esc(it.libelle)}</div><div class="detail">${esc(it.detail)}</div></div>`).join('')}</div>
      ${gestes([[choisirNav(), t('choisir')], [S.nomsNav.valider, t('valider')], [S.nomsNav.retour, t('quitter')]])}
    </div>`;
  }

  /** « Flipper gauche · Flipper droit » : les boutons Précédent et Suivant de l'interface. */
  function choisirNav() {
    return S.nomsNav.precedent + ' · ' + S.nomsNav.suivant;
  }

  /**
   * Les quatre niveaux ; avec `fleches`, deux flèches qui disent qu'on en change (écran « Prêt »).
   * Les noms des boutons restent dans la barre du bas : sur une borne, « Bouton 5 du joystick »
   * écrasait les onglets (05/12/2026).
   */
  function niveauxHtml(fleches) {
    const notes = (niv) => {
      const n = A.NIVEAUX[niv];
      return n.couloirs.length === 6 ? (n.nudge ? t('6 boutons + nudge') : t('6 boutons')) : t('4 boutons');
    };
    const ouverts = niveauxOuverts();
    const niveaux = A.ORDRE_NIVEAUX.map((niv) =>
      ouverts.includes(niv)
        ? `<div class="niveau${niv === S.reglages.niveau ? ' actif' : ''}">${esc(R.NIVEAUX[niv])}<small>${esc(notes(niv))}</small></div>`
        : `<div class="niveau ferme">${CADENAS_SVG}${esc(R.NIVEAUX[niv])}<small>${esc(t('Fermé'))}</small></div>`,
    ).join('');
    // Le prochain niveau à ouvrir, et comment.
    const suivant = A.ORDRE_NIVEAUX[ouverts.length];
    const indice = suivant ? `<div class="indice-niveau">${esc(t('Finis un morceau en {niveau} au rang {rang} pour ouvrir {suivant}.', { niveau: R.NIVEAUX[ouverts[ouverts.length - 1]], rang: R.RANGS[M.RANG_POUR_OUVRIR], suivant: R.NIVEAUX[suivant] }))}</div>` : '';
    return (fleches ? `<div class="niveaux"><div class="geste">◂</div>${niveaux}<div class="geste">▸</div></div>` : `<div class="niveaux">${niveaux}</div>`) + indice;
  }

  function rendChoix() {
    const lignes = [];
    let groupe = null;
    S.morceaux.forEach((m, i) => {
      if (m.liste !== groupe) {
        groupe = m.liste;
        lignes.push(`<div class="groupe">${esc(groupe)}</div>`);
      }
      const meilleur = S.reglages.meilleurs?.[`${m.empreinte}:${S.reglages.niveau}`];
      const detail = !m.disponible
        ? `<span class="etiquette">${esc(m.raison || t('Télécharge-le d’abord'))}</span>`
        : meilleur
          ? `<b>${esc(R.nombre(meilleur.score))}</b><span class="etiquette">${esc(R.RANGS[meilleur.rang] || '')}</span>`
          : m.pret
            ? `<span class="etiquette prete">${esc(t('Partition prête'))}</span>`
            : `<span class="etiquette">${esc(t('À analyser'))}</span>`;
      const image = m.image ? ` style="background-image:url('${esc(m.image)}')"` : '';
      lignes.push(/* i18n-ignore : balisage */ `<div class="morceau choix${i === S.selection ? ' actif' : ''}${m.disponible ? '' : ' grise'}" data-i="${i}">
        <div class="vignette"${image}>${m.image ? '' : NOTE_SVG}</div>
        <div class="textes"><div class="libelle">${esc(m.titre)}</div><div class="sous">${esc([m.artiste, R.duree(m.duree)].filter(Boolean).join(' · '))}</div></div>
        <div class="detail">${detail}</div></div>`);
    });
    const vide = !S.morceaux.length ? `<div class="vide">${esc(t('Aucun morceau dans le Juke-box.'))}<br>${esc(t('Télécharge des morceaux ou ajoute tes fichiers dans le Juke-box, puis reviens.'))}</div>` : '';
    calque.innerHTML = `<div class="ecran-plein">
      ${marque()}
      <h1>${esc(t('Choisis un morceau'))}</h1>
      ${niveauxHtml()}
      <div class="morceaux"><div class="defile">${lignes.join('')}</div>${vide}</div>
      ${gestes([[choisirNav(), t('choisir')], [S.nomsNav.valider, t('jouer')], [S.nomsNav.retour, t('revenir')]])}
    </div>`;
    placeListe();
  }

  /**
   * Changement de morceau : la liste n'est pas reconstruite (la ligne choisie change seulement de classe),
   * sinon elle sauterait à chaque appui, sans transition.
   */
  function majChoix() {
    const lignes = calque.querySelectorAll('.morceau.choix');
    if (lignes.length !== S.morceaux.length) return rendChoix();
    lignes.forEach((el, i) => el.classList.toggle('actif', i === S.selection));
    placeListe();
  }

  /**
   * Le morceau choisi reste visible : la liste ne défile que s'il sortirait de la vue (avec une marge
   * d'une ligne, pour voir le suivant), et garde sinon sa place. 05/12/2026, sur la borne : recentrée à
   * chaque appui, elle sautait d'un cran à chaque morceau.
   */
  function placeListe() {
    const actif = calque.querySelector('.morceau.actif');
    const boite = calque.querySelector('.morceaux');
    const defile = calque.querySelector('.defile');
    if (!actif || !boite || !defile) return;
    const vue = boite.clientHeight;
    const marge = Math.min(actif.offsetHeight, vue * 0.25);
    const haut = actif.offsetTop - marge;
    const bas = actif.offsetTop + actif.offsetHeight + marge;
    let y = S.defileY;
    if (haut < y) y = haut;
    else if (bas > y + vue) y = bas - vue;
    y = Math.max(0, Math.min(Math.max(0, defile.scrollHeight - vue), y));
    S.defileY = y;
    defile.style.transform = `translateY(${-y}px)`;
  }

  const ETAPES = [
    ['lecture', () => t('Lecture du fichier')],
    ['decodage', () => t('Décodage du son')],
    ['attaques', () => t('Attaques, sur quatre bandes')],
    ['tempo', () => t('Tempo')],
    ['temps', () => t('Temps et temps forts')],
    ['partitions', () => t('Partitions des quatre niveaux')],
  ];

  function rendAnalyse() {
    const m = S.morceau || {};
    const fini = !!S.partitions;
    const part = fini ? S.partitions[S.reglages.niveau] : null;
    const image = m.image ? ` style="background-image:url('${esc(m.image)}')"` : '';
    calque.innerHTML = `<div class="analyse">
      ${marque()}
      <div class="pochette"${image}></div>
      <div class="morceau-titre">${esc(m.titre)}</div>
      <div class="morceau-artiste">${esc(m.artiste || '')}</div>
      <canvas class="forme"></canvas>
      <div class="etapes">${ETAPES.map(([id, nom]) => {
        const e = S.etapes[id] || {};
        return `<div class="etape${e.fait ? ' faite' : e.encours ? ' encours' : ''}"><span class="puce"></span><span>${esc(nom())}</span><span class="valeur">${esc(e.valeur || '')}</span></div>`;
      }).join('')}</div>
      ${S.erreur ? `<div class="erreur">${esc(S.erreur)}</div>` : fini ? `${niveauxHtml(true)}<div class="resume">${esc(t('Niveau {niveau} :', { niveau: R.NIVEAUX[S.reglages.niveau] }))} <b>${esc(tn(part.notes.length, '{n} note', '{n} notes', { n: R.nombre(part.notes.length) }))}</b> · ${esc(t('{bpm} BPM', { bpm: Math.round(S.analyse.bpm) }))}</div>` : ''}
      ${gestes(fini ? [[choisirNav(), t('difficulté')], [S.nomsNav.valider, t('jouer')], [S.nomsNav.retour, t('revenir')]] : [[S.nomsNav.retour, t('revenir')]])}
    </div>`;
    dessineForme();
  }

  /** La forme d'onde qui se dessine pendant l'analyse ; ses temps forts s'allument une fois le tempo trouvé. */
  function dessineForme() {
    const c = calque.querySelector('.forme');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(c.clientWidth * dpr) || Math.round(r.width);
    c.height = Math.round(c.clientHeight * dpr) || Math.round(r.height);
    const g = c.getContext('2d');
    const forme = S.formeProvisoire || S.analyse?.forme;
    if (!forme) return;
    const avance = S.analyse ? 1 : S.etapes.attaques?.fraction ?? 0;
    const n = forme.length;
    const w = c.width / n;
    const max = Math.max(0.05, ...forme);
    for (let i = 0; i < n; i++) {
      const x = i * w;
      const h = (forme[i] / max) * c.height * 0.46;
      const lu = i / n <= avance;
      const grad = g.createLinearGradient(0, c.height / 2 - h, 0, c.height / 2 + h);
      grad.addColorStop(0, lu ? 'rgba(139,226,58,0.95)' : 'rgba(98,119,111,0.35)');
      grad.addColorStop(0.5, lu ? 'rgba(54,201,180,0.9)' : 'rgba(98,119,111,0.25)');
      grad.addColorStop(1, lu ? 'rgba(167,123,255,0.85)' : 'rgba(98,119,111,0.35)');
      g.fillStyle = grad;
      g.fillRect(x + w * 0.15, c.height / 2 - h, Math.max(1, w * 0.7), 2 * h);
    }
    if (S.analyse) {
      g.globalCompositeOperation = 'lighter';
      for (const tb of S.analyse.fortsTemps) {
        const x = (tb / S.analyse.duree) * c.width;
        g.fillStyle = 'rgba(255,226,160,0.5)';
        g.fillRect(x, c.height * 0.08, Math.max(1, dpr), c.height * 0.84);
      }
      g.globalCompositeOperation = 'source-over';
    }
  }

  function rendPartie() {
    const m = S.morceau || {};
    calque.innerHTML = `<div class="bandeau"><div class="titre-court"><b>${esc(m.titre)}</b>${m.artiste ? ` · ${esc(m.artiste)}` : ''} · ${esc(R.NIVEAUX[S.partie.niveau])}</div><div class="score">0</div><div class="fil"><i style="width:0%"></i></div></div><div class="depart"></div>`;
    S.dom = { score: calque.querySelector('.score'), fil: calque.querySelector('.fil i'), depart: calque.querySelector('.depart') };
  }
  function majPartie(tm) {
    if (!S.dom || !S.partie) return;
    const e = S.partie.moteur.etat(tm);
    const score = R.nombre(e.score);
    if (S.dom.score.textContent !== score) S.dom.score.textContent = score;
    S.dom.fil.style.width = `${Math.max(0, Math.min(100, (tm / (S.analyse?.duree || 1)) * 100))}%`;
    const avant = -tm;
    let html = '';
    if (avant > 0) html = `<div class="compte">${Math.ceil(avant)}</div><div class="consigne">${esc(t('Exit maintenu : abandonner · Exit : pause'))}</div>`;
    if (S.dom.departHtml !== html) {
      S.dom.depart.innerHTML = html;
      S.dom.departHtml = html;
    }
  }

  function rendPause() {
    const items = [t('Reprendre'), t('Recommencer'), t('Quitter le morceau')];
    calque.insertAdjacentHTML('beforeend', `<div class="voile"><h2>${esc(t('Pause'))}</h2><div class="liste">${items.map((l, i) => `<div class="choix${i === S.menu ? ' actif' : ''}"><div class="libelle">${esc(l)}</div><div class="detail"></div></div>`).join('')}</div>${gestes([[choisirNav(), t('choisir')], [S.nomsNav.valider, t('valider')], [S.nomsNav.retour, t('reprendre')]])}</div>`); // i18n-ignore : balisage
  }

  function rendFin() {
    const r = S.resultats;
    const m = S.morceau || {};
    const ecart = r.ecartMoyen;
    const conseil =
      Math.abs(ecart) < 12
        ? t('Tes frappes tombent en moyenne pile sur le temps.')
        : ecart > 0
          ? t('Tu frappes en moyenne {ms} ms en retard : si c’est le cas à chaque morceau, règle le décalage du son.', { ms: ecart })
          : t('Tu frappes en moyenne {ms} ms en avance : si c’est le cas à chaque morceau, règle le décalage du son.', { ms: -ecart });
    calque.innerHTML = `<div class="fin">
      ${marque()}
      <div class="titre-morceau">${esc(m.titre)}${m.artiste ? ` · ${esc(m.artiste)}` : ''} · ${esc(R.NIVEAUX[S.partie?.niveau || S.reglages.niveau])}</div>
      <div class="rang">${esc(R.RANGS[r.rang])}</div>
      <div class="etoiles">${[1, 2, 3, 4, 5].map((i) => etoile(i <= r.etoiles)).join('')}</div>
      <div class="score-final">${esc(R.nombre(r.score))}</div>
      ${S.record ? `<div class="record">${esc(t('Meilleur score'))}</div>` : ''}
      ${S.debloque ? `<div class="debloque">${esc(t('Niveau {niveau} débloqué !', { niveau: R.NIVEAUX[S.debloque] }))}</div>` : ''}
      <div class="chiffres">
        <div class="chiffre">${esc(t('Précision'))}<b>${esc(R.pourcent(r.precision))}</b></div>
        <div class="chiffre">${esc(t('Plus long combo'))}<b>${esc(R.nombre(r.plusLong))}</b></div>
        <div class="chiffre">${esc(R.JUGEMENTS.pile)}<b>${esc(R.nombre(r.compte.pile))}</b></div>
        <div class="chiffre">${esc(R.JUGEMENTS.juste)}<b>${esc(R.nombre(r.compte.juste))}</b></div>
        <div class="chiffre">${esc(R.JUGEMENTS.limite)}<b>${esc(R.nombre(r.compte.limite))}</b></div>
        <div class="chiffre">${esc(R.JUGEMENTS.rate)}<b>${esc(R.nombre(r.compte.rate))}</b></div>
      </div>
      <div class="conseil">${esc(conseil)}</div>
      ${gestes([[S.nomsNav.valider, t('rejouer')], [S.nomsNav.retour, t('choisir un autre morceau')]])}
    </div>`;
  }

  function menuDecalage() {
    return [
      { id: 'son', libelle: t('Décalage du son'), valeur: `${signe(S.reglages.decalageSon)} ms`, detail: t('Le son arrive en retard : augmente') },
      { id: 'image', libelle: t('Décalage de l’image'), valeur: `${signe(S.reglages.decalageImage)} ms`, detail: t('Les volumes arrivent en retard : augmente') },
      { id: 'frappe', libelle: t('Sons de frappe'), valeur: S.reglages.sonsFrappe === false ? t('Coupés') : t('Activés'), detail: t('Un tintement à chaque note touchée') },
      { id: 'retour', libelle: t('Retour'), valeur: '', detail: '' },
    ];
  }
  function rendDecalage() {
    const items = menuDecalage();
    calque.innerHTML = `<div class="decalage">
      ${marque()}
      <h1>${esc(t('Décalage du son et de l’image'))}</h1>
      <p>${esc(t('Le son d’une borne peut arriver un peu après l’image (ampli, barre de son, Bluetooth). Si tes frappes semblent toujours en retard ou en avance, corrige ici, par pas de 5 ms.'))}</p>
      <div class="liste">${items.map((it, i) => /* i18n-ignore : balisage */ `<div class="choix${i === S.menu ? ' actif' : ''}${i === S.menu && S.regle ? ' regle' : ''}"><div class="libelle">${esc(it.libelle)}<div class="sous" style="font-size:2cqmin;color:var(--ink-muted);font-weight:400">${esc(it.detail)}</div></div><div class="valeur">${S.regle && i === S.menu ? `◂ ${esc(it.valeur)} ▸` : esc(it.valeur)}</div></div>`).join('')}</div>
      ${gestes(S.regle ? [[choisirNav(), t('−5 / +5 ms')], [S.nomsNav.valider, t('valider')]] : [[choisirNav(), t('choisir')], [S.nomsNav.valider, t('régler')], [S.nomsNav.retour, t('revenir')]])}
    </div>`;
  }

  function rend() {
    if (S.ecran === 'accueil') rendAccueil();
    else if (S.ecran === 'choix') rendChoix();
    else if (S.ecran === 'analyse') rendAnalyse();
    else if (S.ecran === 'partie') rendPartie();
    else if (S.ecran === 'pause') {
      rendPartie();
      majPartie(S.partie.tPause);
      rendPause();
    } else if (S.ecran === 'fin') rendFin();
    else if (S.ecran === 'decalage') rendDecalage();
    envoie(true);
  }

  function va(ecran, menu = 0) {
    S.ecran = ecran;
    S.menu = menu;
    S.regle = false;
    if ((ecran === 'accueil' || ecran === 'decalage') && !S.attract) S.attract = attract();
    rend();
  }

  // ---------------------------------------------------------------------------------------------
  // État pour le fronton et le DMD

  let dernierEnvoi = 0;
  function envoie(force) {
    const maintenant = performance.now();
    if (!force && maintenant - dernierEnvoi < 50) return;
    dernierEnvoi = maintenant;
    const m = S.morceau;
    const p = S.partie;
    const tm = p ? (S.ecran === 'pause' ? p.tPause : tempsA(maintenant)) : 0;
    const e = p ? p.moteur.etat(tm) : null;
    const en = p ? energie(tm) : null;
    const choisi = S.ecran === 'choix' ? S.morceaux[S.selection] : m;
    R.pont.etat({
      ecran: S.ecran,
      nom: R.NOM_DU_JEU,
      morceau: choisi ? { titre: choisi.titre, artiste: choisi.artiste, image: choisi.image, duree: choisi.duree, disponible: choisi.disponible !== false } : null,
      video: m?.video || null,
      niveau: R.NIVEAUX[p?.niveau || S.reglages.niveau],
      meilleur: choisi ? S.reglages.meilleurs?.[`${choisi.empreinte}:${S.reglages.niveau}`]?.score ?? null : null,
      score: e?.score ?? 0,
      combo: e?.combo ?? 0,
      mult: e ? e.mult * (e.envolee > 0 ? 2 : 1) : 1,
      jauge: e?.jauge ?? 0,
      envolee: e?.envolee ?? 0,
      precision: e && e.joues ? (e.compte.pile + 0.7 * e.compte.juste + 0.4 * e.compte.limite) / e.joues : 1,
      lancerLibere: e?.lancerLibere ?? false,
      t: tm,
      duree: S.analyse?.duree ?? choisi?.duree ?? 0,
      // Pour caler la vidéo du fronton : l'instant (horloge commune) où le morceau est à 0.
      zero: p && S.horloge !== 'virtuelle' && !p.pause ? performance.timeOrigin + maintenant - tm * 1000 : null,
      decalageImage: S.reglages.decalageImage || 0,
      pause: S.ecran === 'pause',
      bandes: en ? en.bandes : [0, 0, 0, 0],
      intensite: en ? en.intensite : 0.3,
      analyse: S.ecran === 'analyse' ? { fini: !!S.partitions, etape: Object.keys(S.etapes).filter((k) => S.etapes[k].fait).length / ETAPES.length } : null,
      resultats: S.ecran === 'fin' ? { ...S.resultats, record: S.record, debloque: S.debloque ? R.NIVEAUX[S.debloque] : null } : null,
      // Palier ou Ovation en cours d'annonce : le fronton et le DMD la relaient.
      annonce: p && S.ecran === 'partie' ? ambiance.annonceVue() : null,
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Morceau : lecture, décodage, analyse (Web Worker), partitions en cache

  /** Sortie de la borne (identifiant Chromium) ; '' : sortie par défaut de Windows. */
  let sortieSon = '';

  /** Retrouve parmi celles de Chromium la sortie que le front-end nomme (son nom Windows), comme menu-audio.js. */
  async function trouveSortie(nom) {
    if (!nom) return '';
    try {
      const sorties = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
      // Sans l'identifiant USB ni le rang « 2- » que Windows insère dans le nom (« Haut-parleurs (2- Realtek) »).
      const nu = (n) => n.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '').replace(/\(\d+- /, '(');
      const trouvee = sorties.find((d) => d.label === nom || nu(d.label) === nu(nom));
      return trouvee ? trouvee.deviceId : '';
    } catch {
      return '';
    }
  }

  function contexteSon() {
    if (!audio) {
      // Ouvert directement sur la sortie de la borne : jamais un instant sur la sortie par défaut de Windows.
      try {
        audio = new AudioContext(sortieSon ? { latencyHint: 'interactive', sinkId: sortieSon } : { latencyHint: 'interactive' });
      } catch {
        audio = new AudioContext({ latencyHint: 'interactive' });
        if (sortieSon && audio.setSinkId) audio.setSinkId(sortieSon).catch(() => {});
      }
    }
    return audio;
  }

  function etape(id, champs) {
    S.etapes[id] = { ...(S.etapes[id] || {}), ...champs };
    if (S.ecran === 'analyse') rendAnalyse();
  }

  async function prepare(m) {
    S.morceau = { ...m };
    S.analyse = null;
    S.partitions = null;
    S.formeProvisoire = null;
    S.etapes = {};
    S.erreur = '';
    S.tampon = null;
    const jeton = (S.jeton = {});
    va('analyse');
    try {
      const info = await R.pont.morceau(m.cle);
      if (jeton !== S.jeton) return;
      if (!info || info.erreur) throw new Error(info?.erreur || t('Morceau introuvable'));
      Object.assign(S.morceau, info);
      etape('lecture', { encours: true });
      const reponse = await fetch(info.son);
      if (!reponse.ok) throw new Error(t('Lecture impossible (HTTP {code})', { code: reponse.status }));
      const octets = await reponse.arrayBuffer();
      if (jeton !== S.jeton) return;
      etape('lecture', { fait: true, encours: false, valeur: `${(octets.byteLength / 1048576).toFixed(1)} Mo` });
      etape('decodage', { encours: true });
      const son = await contexteSon().decodeAudioData(octets);
      if (jeton !== S.jeton) return;
      S.tampon = son;
      etape('decodage', { fait: true, encours: false, valeur: R.duree(son.duration) });
      const cache = info.partition;
      if (cache && cache.version === A.VERSION && cache.partitions) {
        S.analyse = cache;
        S.partitions = cache.partitions;
        for (const [id] of ETAPES.slice(2)) etape(id, { fait: true, valeur: id === 'tempo' ? `${Math.round(cache.bpm)} BPM` : id === 'partitions' ? t('en mémoire') : '' }); // i18n-ignore : unité
        rendAnalyse();
        return;
      }
      const mono = await enMono(son);
      if (jeton !== S.jeton) return;
      const resultat = await analyse(mono, (fraction, id) => {
        if (jeton !== S.jeton) return;
        const ordre = ETAPES.map(([e]) => e);
        const i = ordre.indexOf(id);
        for (let k = 2; k < i; k++) if (!S.etapes[ordre[k]]?.fait) S.etapes[ordre[k]] = { ...(S.etapes[ordre[k]] || {}), fait: true, encours: false };
        etape(id, { encours: true, fraction: id === 'attaques' ? Math.min(1, (fraction - 0.1) / 0.6) : 1 });
      });
      if (jeton !== S.jeton) return;
      S.analyse = resultat.analyse;
      S.partitions = resultat.partitions;
      etape('attaques', { fait: true, encours: false, valeur: R.nombre(resultat.analyse.attaques.length) });
      etape('tempo', { fait: true, encours: false, valeur: `${Math.round(resultat.analyse.bpm)} BPM` }); // i18n-ignore : unité
      etape('temps', { fait: true, encours: false, valeur: R.nombre(resultat.analyse.temps.length) });
      etape('partitions', { fait: true, encours: false, valeur: t('4 niveaux') });
      const { attaques, ...garde } = resultat.analyse;
      // Les attaques fortes seulement : de quoi faire réagir la scène, sans alourdir le cache.
      R.pont.ecrirePartition(m.cle, { ...garde, attaques: attaques.filter((a) => a.force >= 0.35), partitions: resultat.partitions });
      S.morceaux.forEach((x) => {
        if (x.empreinte === m.empreinte) x.pret = true;
      });
      rendAnalyse();
    } catch (error) {
      if (jeton !== S.jeton) return;
      S.erreur = t('Ce morceau ne se lit pas : {raison}', { raison: error?.message || String(error) });
      rendAnalyse();
    }
  }

  /** Le son en mono à 22 050 Hz (OfflineAudioContext fait le rééchantillonnage). */
  async function enMono(son) {
    const n = Math.ceil(son.duration * A.FREQUENCE);
    const hors = new OfflineAudioContext(1, n, A.FREQUENCE);
    const src = hors.createBufferSource();
    src.buffer = son;
    src.connect(hors.destination);
    src.start();
    const rendu = await hors.startRendering();
    return rendu.getChannelData(0);
  }

  function analyse(mono, progression) {
    // Aperçu tout de suite : la forme d'onde, avant même les attaques.
    const points = 480;
    const par = Math.max(1, Math.floor(mono.length / points));
    S.formeProvisoire = Array.from({ length: points }, (_, p) => {
      let c = 0;
      for (let i = p * par; i < Math.min(mono.length, (p + 1) * par); i += 16) c = Math.max(c, Math.abs(mono[i]));
      return c;
    });
    return new Promise((resolve, reject) => {
      try {
        if (!travailleur) travailleur = new Worker('rythme-worker.js');
      } catch {
        travailleur = null;
      }
      if (!travailleur) {
        // Sans Web Worker : l'analyse dans la page (l'écran se fige une à deux secondes).
        setTimeout(() => {
          try {
            const a = A.analyser(mono, A.FREQUENCE, progression);
            resolve({ analyse: a, partitions: A.partitions(a) });
          } catch (e) {
            reject(e);
          }
        }, 30);
        return;
      }
      travailleur.onmessage = (e) => {
        const d = e.data;
        if (d.erreur) reject(new Error(d.erreur));
        else if (d.fini) resolve(d);
        else progression(d.fraction, d.etape);
      };
      travailleur.onerror = (e) => reject(new Error(e.message || 'Worker'));
      const copie = new Float32Array(mono);
      travailleur.postMessage({ echantillons: copie, frequence: A.FREQUENCE }, [copie.buffer]);
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Partie

  function attract() {
    // Une partition qui tourne en boucle sur l'accueil : des volumes frappés par un joueur fantôme, en sourdine.
    const notes = [];
    const lanes = ['magnaG', 'flipG', 'flipD', 'magnaD'];
    let tt = 1;
    let k = 0;
    while (tt < 3600) {
      const h = Math.sin(k * 91.7) * 43758.5453;
      const r = h - Math.floor(h);
      notes.push({ t: tt, l: [lanes[Math.floor(r * 4)]] });
      tt += [0.4, 0.4, 0.8, 0.6][k % 4];
      k++;
    }
    const partition = { niveau: 'normal', couloirs: lanes, vol: 1.7, notes };
    return { partition, moteur: M.creerPartie(partition), fantome: true, rates: 0, ecartFantome: 0.05 };
  }

  function demarre(niveau = S.reglages.niveau, options = {}) {
    const partition = S.partitions[niveau];
    S.partie = { niveau, partition, moteur: M.creerPartie(partition), debut: 0, pause: false, tPause: 0, fantome: !!options.fantome, rates: options.rates ?? 0.03, ecartFantome: options.ecart ?? 0.09 };
    S.eclats = [];
    S.textes = [];
    S.anneaux = [];
    S.colonnes = [];
    ambiance.reinit();
    coupeTenues();
    S.envolee = 0;
    S.cordes = {};
    S.pressees = new Set();
    if (S.horloge !== 'virtuelle') {
      const a = contexteSon();
      void a.resume();
      const src = a.createBufferSource();
      src.buffer = S.tampon;
      src.connect(a.destination);
      S.partie.debut = a.currentTime + ELAN;
      S.partie.source = src;
      src.start(S.partie.debut);
    }
    va('partie');
  }

  function arreteSon() {
    try {
      S.partie?.source?.stop();
    } catch {
      /* déjà arrêté */
    }
  }

  function termine(t) {
    const p = S.partie;
    if (!p) return;
    arreteSon();
    traite(p.moteur.avance(t + 10));
    coupeTenues();
    S.resultats = p.moteur.resultats();
    const cle = `${S.morceau?.empreinte}:${p.niveau}`;
    const avant = S.reglages.meilleurs?.[cle];
    S.record = !avant || S.resultats.score > avant.score;
    S.debloque = null;
    const rangMax = M.meilleurRang(S.resultats.rang, M.meilleurRang(avant?.rang, avant?.rangMax));
    if (S.morceau?.empreinte && (S.record || rangMax !== (avant.rangMax || avant.rang))) {
      const ouvertsAvant = niveauxOuverts();
      const meilleur = S.record ? { score: S.resultats.score, rang: S.resultats.rang, precision: Math.round(S.resultats.precision * 1000) / 1000 } : { ...avant };
      if (rangMax && rangMax !== meilleur.rang) meilleur.rangMax = rangMax;
      else delete meilleur.rangMax;
      S.reglages.meilleurs = { ...(S.reglages.meilleurs || {}), [cle]: meilleur };
      // Un niveau vient de s'ouvrir : l'écran de fin l'annonce, et il devient le niveau choisi.
      S.debloque = niveauxOuverts().find((n) => !ouvertsAvant.includes(n)) || null;
      if (S.debloque) S.reglages.niveau = S.debloque;
      R.pont.ecrireReglages(S.reglages);
    }
    va('fin');
    // Un beau rang : la foule acclame l'écran de fin.
    const acclame = { virtuose: 1, soliste: 0.8, musicien: 0.6 }[S.resultats.rang];
    if (acclame) bruitages()?.foule(acclame, undefined, 4);
  }

  function abandonner() {
    coupeTenues();
    arreteSon();
    S.partie = null;
    va('choix');
  }

  function pause() {
    const p = S.partie;
    if (!p || p.pause) return;
    p.tPause = tempsA(performance.now());
    p.pause = true;
    if (audio && S.horloge !== 'virtuelle') void audio.suspend();
    va('pause');
  }
  function reprend() {
    const p = S.partie;
    if (!p) return;
    p.pause = false;
    if (audio && S.horloge !== 'virtuelle') void audio.resume();
    S.ecran = 'partie';
    rend();
  }

  // ---------------------------------------------------------------------------------------------
  // Boutons

  function boutonPartie(role, bas, instant, repete) {
    const p = S.partie;
    if (role === 'exit') {
      if (bas && !repete) S.exitDepuis = instant || performance.now();
      else if (!bas && S.exitDepuis) {
        S.exitDepuis = 0;
        pause();
      }
      return;
    }
    if (!bas) {
      S.pressees.delete(role);
      // Une note tenue sur ce couloir s'arrête au lâcher.
      if (p && !p.pause && A.COULOIRS.includes(role)) traite(p.moteur.relache(role, tempsA(instant)));
      return;
    }
    if (repete) return;
    const t = tempsA(instant);
    if (t < -0.3) return;
    let evts;
    if (role === 'nudge') evts = p.moteur.nudge(t);
    else if (role === 'lancer') evts = p.moteur.lancer(t);
    else if (A.COULOIRS.includes(role) && p.partition.couloirs.includes(role)) evts = p.moteur.appui(role, t);
    else return;
    S.pressees.add(role);
    S.recepteurs[role] = 1;
    traite(evts);
  }

  /**
   * Hors partie : les boutons Précédent, Suivant, Valider et Retour de l'interface, comme dans le
   * front-end (05/12/2026 : sur une borne où Valider est un MagnaSave, Start validait ici et pas ailleurs).
   * Précédent et Suivant répètent quand on les tient ; Valider et Retour, jamais.
   */
  function boutonNav(role, bas, repete) {
    if (!bas) return;
    const prec = role === 'precedent';
    const suiv = role === 'suivant';
    const valider = role === 'valider' && !repete;
    const retour = role === 'retour' && !repete;
    if (S.ecran === 'accueil') {
      const n = menuAccueil().length;
      if (prec) S.menu = (S.menu + n - 1) % n;
      else if (suiv) S.menu = (S.menu + 1) % n;
      else if (valider) {
        const id = menuAccueil()[S.menu].id;
        if (id === 'jouer') return va('choix');
        if (id === 'decalage') return va('decalage');
        if (id === 'boutons') return R.pont.boutons();
        return R.pont.quitter();
      } else if (retour) return R.pont.quitter();
      else return;
      rendAccueil();
    } else if (S.ecran === 'choix') {
      const n = S.morceaux.length;
      if (prec && n) S.selection = (S.selection + n - 1) % n;
      else if (suiv && n) S.selection = (S.selection + 1) % n;
      else if (valider && S.morceaux[S.selection]?.disponible) return void prepare(S.morceaux[S.selection]);
      else if (retour) return va('accueil');
      else return;
      majChoix();
      envoie(true);
    } else if (S.ecran === 'analyse') {
      if (retour) {
        S.jeton = null;
        return va('choix');
      }
      if (!S.partitions) return;
      if (prec || suiv) {
        changeNiveau(prec ? -1 : 1);
        rendAnalyse();
        envoie(true);
      } else if (valider) demarre();
    } else if (S.ecran === 'pause') {
      if (prec) S.menu = (S.menu + 2) % 3;
      else if (suiv) S.menu = (S.menu + 1) % 3;
      else if (retour) return reprend();
      else if (valider) {
        if (S.menu === 0) return reprend();
        if (S.menu === 1) {
          arreteSon();
          return demarre(S.partie.niveau);
        }
        return abandonner();
      } else return;
      rend();
    } else if (S.ecran === 'fin') {
      if (valider) demarre(S.partie?.niveau);
      else if (retour) {
        S.partie = null;
        va('choix');
      }
    } else if (S.ecran === 'decalage') {
      const items = menuDecalage();
      if (S.regle) {
        // Réglage d'un décalage : Précédent et Suivant le changent, Valider ou Retour le referment.
        if (prec || suiv) {
          const cle = S.menu === 0 ? 'decalageSon' : 'decalageImage';
          S.reglages[cle] = Math.max(-300, Math.min(300, (S.reglages[cle] || 0) + (prec ? -5 : 5)));
          R.pont.ecrireReglages(S.reglages);
        } else if (valider || retour) S.regle = false;
        else return;
      } else if (prec) S.menu = (S.menu + items.length - 1) % items.length;
      else if (suiv) S.menu = (S.menu + 1) % items.length;
      else if (valider && S.menu < 2) S.regle = true;
      else if (valider && items[S.menu].id === 'frappe') {
        S.reglages.sonsFrappe = S.reglages.sonsFrappe === false;
        R.pont.ecrireReglages(S.reglages);
      } else if (valider || retour) return va('accueil', 1);
      else return;
      rendDecalage();
    }
  }

  /** Niveaux ouverts : Éveil, puis chacun dès qu'un morceau du précédent est fini au rang Musicien. */
  function niveauxOuverts() {
    return M.niveauxOuverts(S.reglages.meilleurs, A.ORDRE_NIVEAUX);
  }

  /** Ramène le niveau choisi au plus haut niveau ouvert s'il est fermé. */
  function niveauPermis() {
    const ouverts = niveauxOuverts();
    if (!ouverts.includes(S.reglages.niveau)) S.reglages.niveau = ouverts[ouverts.length - 1];
  }

  function changeNiveau(sens) {
    const ouverts = niveauxOuverts();
    const i = ouverts.indexOf(S.reglages.niveau);
    S.reglages.niveau = ouverts[Math.max(0, Math.min(ouverts.length - 1, i + sens))];
    R.pont.ecrireReglages(S.reglages);
  }

  /**
   * Une touche (clavier) ou un bouton (joystick) : en partie, son rôle dans le jeu ; ailleurs, son rôle
   * dans l'interface. L'Exit du jeu, qui met en pause, sert aussi de Retour hors partie s'il n'est pas
   * déjà un bouton de l'interface. Rend vrai si la touche a un rôle.
   */
  function touche(code, bas, instant, repete) {
    const jeu = R.BOUTONS[S.boutons[code]];
    if (S.ecran === 'partie' && S.partie) {
      if (!jeu) return false;
      boutonPartie(jeu, bas, instant, repete);
      return true;
    }
    const nav = S.nav[code] || (jeu === 'exit' ? 'retour' : null);
    if (!nav) return false;
    boutonNav(nav, bas, repete);
    return true;
  }

  window.addEventListener('keydown', (e) => {
    if (touche(e.code, true, e.timeStamp, e.repeat)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (touche(e.code, false, e.timeStamp, false)) e.preventDefault();
  });

  // ---------------------------------------------------------------------------------------------
  // Boucle

  let precedent = performance.now();
  function image(maintenant) {
    const dt = Math.min(0.05, (maintenant - precedent) / 1000);
    precedent = maintenant;
    if (S.horloge !== 'virtuelle') {
      const p = S.partie;
      let tm;
      if ((S.ecran === 'partie' || S.ecran === 'pause') && p) {
        tm = S.ecran === 'pause' ? p.tPause : tempsA(maintenant);
        if (S.ecran === 'partie' && tm > (S.analyse?.duree || 0) + 1.5) termine(tm);
      } else tm = maintenant / 1000;
      if (S.ecran !== 'pause') pas(tm + (S.ecran === 'partie' ? (S.reglages.decalageImage || 0) / 1000 : 0), dt);
      dessine(tm + (S.ecran === 'partie' ? (S.reglages.decalageImage || 0) / 1000 : 0));
      if (S.ecran === 'partie') majPartie(tm);
      envoie(false);
    }
    requestAnimationFrame(image);
  }

  // ---------------------------------------------------------------------------------------------
  // Démarrage

  async function demarrage() {
    const init = await R.pont.init();
    sortieSon = await trouveSortie(init.sortie);
    R.tourne(init.rotation);
    if (init.boutons && Object.keys(init.boutons).length) S.boutons = init.boutons;
    R.nomme(init.noms);
    S.boutonsReglables = Boolean(init.boutonsReglables);
    S.reglages = { ...S.reglages, ...(init.reglages || {}) };
    niveauPermis();
    S.morceaux = init.morceaux || [];
    S.selection = Math.max(0, S.morceaux.findIndex((m) => m.disponible));
    if (init.navigation && Object.keys(init.navigation.codes || {}).length) {
      S.nav = init.navigation.codes;
      S.nomsNav = { ...S.nomsNav, ...init.navigation.noms };
    }
    R.pont.surTouche(({ code, bas, repete }) => touche(code, bas, performance.now(), !!repete));
    await document.fonts.load('300 40px Saira').catch(() => {});
    cadre();
    disposer(Infinity);
    va('accueil');
    requestAnimationFrame(image);
  }

  // ---------------------------------------------------------------------------------------------
  // Démonstration : captures et essais hors écran, horloge virtuelle (le son ne joue pas).

  window.rythmeDemo = {
    etat: () => ({ ecran: S.ecran, selection: S.selection, niveau: S.reglages.niveau, pret: !!S.partitions, erreur: S.erreur, etapes: S.etapes, partie: S.partie ? S.partie.moteur.etat(S.tv) : null }),
    /** Un bouton du jeu (leftFlipper, start, exit…), par sa touche. */
    bouton(id, bas = true) {
      const code = Object.keys(S.boutons).find((c) => S.boutons[c] === id);
      return code ? touche(code, bas, performance.now(), false) : false;
    },
    /** Une touche ou un bouton du joystick, par son code. */
    touche: (code, bas = true) => touche(code, bas, performance.now(), false),
    /** Un bouton de l'interface : precedent, suivant, valider, retour. */
    nav(role) {
      boutonNav(role, true, false);
      return window.rythmeDemo.etat();
    },
    /** Passe à l'horloge virtuelle : plus rien ne bouge seul. */
    figer() {
      S.horloge = 'virtuelle';
    },
    /** Avance la scène jusqu'à t (secondes du morceau, ou de l'accueil), image par image, puis la peint. */
    aller(t, dt = 1 / 60) {
      if (S.tv > t) S.tv = t - 2;
      while (S.tv < t) {
        S.tv = Math.min(t, S.tv + dt);
        pas(S.tv, dt);
      }
      dessine(S.tv);
      if (S.ecran === 'partie') majPartie(S.tv);
      envoie(true);
      return window.rythmeDemo.etat();
    },
    /** Une partie jouée par le joueur fantôme (rates : part de notes manquées ; ecart : imprécision en s). */
    jouer(niveau, rates = 0.03, ecart = 0.09) {
      S.reglages.niveau = niveau;
      S.tv = -ELAN;
      demarre(niveau, { fantome: true, rates, ecart });
    },
    /** Une frappe à la main, au temps virtuel. */
    frappe(role) {
      S.recepteurs[role] = 1;
      boutonPartie(role, true, performance.now(), false);
    },
    fin() {
      termine(S.tv);
    },
    redessine() {
      rend();
      dessine(S.tv);
    },
  };

  void demarrage();
})();
