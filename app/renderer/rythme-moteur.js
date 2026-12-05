// Jeu de rythme : règles d'une partie.
//
// Pur calcul, sans DOM ni horloge : la page du playfield lui donne le temps du morceau (en secondes,
// décalages déjà appliqués) à chaque appui et à chaque image ; les tests aussi. Chaque appel rend les
// événements à montrer (frappe, raté, palier de combo, Envolée), que la page transforme en lumière.
//
//   const m = creerPartie(partition)
//   m.appui('flipG', t)  m.relache('flipG', t)  m.nudge(t)  m.lancer(t)  m.avance(t)  -> [événements]
//   m.etat()  m.resultats()
//
// Une note peut être tenue (note.d, en s) : frappée, puis gardée enfoncée jusqu'au bout, elle rapporte
// des points tant qu'on la tient ; la lâcher trop tôt arrête les points, sans casser le combo. Une note
// peut appartenir à un solo (note.s, numéro) : toutes ses cibles frappées, le solo paie un bonus et
// remplit la Résonance d'un quart ; une seule ratée, le solo est perdu.

(function (racine) {
  'use strict';

  /** Fenêtres de frappe (s) : Pile, Juste, Limite ; au-delà, Raté. Le nudge a la sienne (latence du capteur). */
  const FENETRES = { pile: 0.04, juste: 0.08, limite: 0.125 };
  const FENETRE_NUDGE = 0.15;
  const POINTS = { pile: 300, juste: 200, limite: 100 };
  /** Paliers de combo : chacun double le multiplicateur (×2, ×4, ×8). */
  const PALIERS = [10, 25, 50];
  /** Ovation : à chaque centaine de combo, la foule se lève (sans changer le multiplicateur). */
  const OVATION = 100;
  /** Note tenue : points par seconde tenue (multipliés), et tolérance d'un lâcher juste avant la fin (s). */
  const POINTS_TENUE = 200;
  const TENUE_TOLERANCE = 0.12;
  /** Solo réussi : bonus (multiplié) et part de Résonance gagnée. */
  const SOLO_BONUS = 1000;
  const SOLO_JAUGE = 0.25;
  const ENVOLEE_DUREE = 10;
  const JAUGE = { pile: 0.02, juste: 0.01, limite: 0 };
  /** Rangs, du meilleur au moins bon : précision minimale (0 à 1). */
  const RANGS = [
    { id: 'virtuose', min: 0.97, etoiles: 5 },
    { id: 'soliste', min: 0.9, etoiles: 4 },
    { id: 'musicien', min: 0.8, etoiles: 3 },
    { id: 'apprenti', min: 0.65, etoiles: 2 },
    { id: 'auditeur', min: 0, etoiles: 1 },
  ];

  function creerPartie(partition) {
    // Une cible par bouton de chaque note (un accord en a deux), plus le nudge.
    const cibles = [];
    // Solos : nombre de cibles de chacun.
    const solos = new Map();
    partition.notes.forEach((note, i) => {
      const extra = {};
      if (note.d > 0 && note.l.length === 1) extra.d = note.d;
      if (note.s) extra.solo = note.s;
      for (const l of note.l) cibles.push({ note: i, t: note.t, l, jugement: null, ecart: 0, ...extra });
      if (note.n) cibles.push({ note: i, t: note.t, l: 'nudge', jugement: null, ecart: 0, ...(note.s ? { solo: note.s } : {}) });
    });
    for (const c of cibles) {
      if (!c.solo) continue;
      if (!solos.has(c.solo)) solos.set(c.solo, { id: c.solo, total: 0, faites: 0, perdu: false, debut: c.t, fin: c.t });
      const so = solos.get(c.solo);
      so.total++;
      so.fin = Math.max(so.fin, c.t);
    }
    // Notes tenues en cours, par couloir : { cible, fin, credite (jusqu'où les points sont comptés), points }.
    const tenues = new Map();
    const parCouloir = new Map();
    for (const c of cibles) {
      if (!parCouloir.has(c.l)) parCouloir.set(c.l, []);
      parCouloir.get(c.l).push(c);
    }
    const lancerLibere = !partition.couloirs.includes('lancer');
    const s = {
      score: 0,
      combo: 0,
      plusLong: 0,
      jauge: 0,
      envolee: -1,
      compte: { pile: 0, juste: 0, limite: 0, rate: 0 },
      ecarts: [],
      // Premier indice non jugé de chaque couloir : les cibles passées ne sont plus parcourues.
      debut: new Map(),
      temps: 0,
    };

    function multiplicateur() {
      let m = 1;
      for (const p of PALIERS) if (s.combo >= p) m *= 2;
      return m;
    }

    /** Rang du palier atteint : 0 (aucun) à PALIERS.length. */
    function rangPalier() {
      return PALIERS.filter((p) => s.combo >= p).length;
    }

    function ajouteJauge(part, t, evts) {
      if (enEnvolee(t)) return;
      const pleine = s.jauge >= 1;
      s.jauge = Math.min(1, s.jauge + part);
      if (!pleine && s.jauge >= 1) evts.push({ type: 'jauge', t });
    }

    /** Points d'une note tenue, jusqu'à t (au plus sa fin). */
    function credite(te, t) {
      const jusque = Math.min(t, te.fin);
      if (jusque <= te.credite) return;
      const gain = POINTS_TENUE * (jusque - te.credite) * multiplicateur() * (enEnvolee(jusque) ? 2 : 1);
      te.credite = jusque;
      te.points += gain;
      s.score += gain;
    }

    function finTenue(l, t, evts) {
      const te = tenues.get(l);
      if (!te) return;
      credite(te, t);
      tenues.delete(l);
      const tenue = t >= te.fin - TENUE_TOLERANCE;
      evts.push({ type: tenue ? 'tenueFin' : 'tenueLachee', l, note: te.cible.note, points: Math.round(te.points), t });
    }

    function soloAvance(c, reussi, t, evts) {
      const so = c.solo && solos.get(c.solo);
      if (!so || so.perdu) return;
      if (!reussi) {
        so.perdu = true;
        evts.push({ type: 'soloRate', solo: so.id, faites: so.faites, total: so.total, t });
        return;
      }
      so.faites++;
      if (so.faites === 1) evts.push({ type: 'soloDebut', solo: so.id, total: so.total, t });
      if (so.faites === so.total) {
        const bonus = SOLO_BONUS * multiplicateur();
        s.score += bonus;
        evts.push({ type: 'solo', solo: so.id, bonus, total: so.total, t });
        ajouteJauge(SOLO_JAUGE, t, evts);
      }
    }

    function enEnvolee(t) {
      return s.envolee >= 0 && t < s.envolee + ENVOLEE_DUREE;
    }

    function juge(c, t, evts) {
      const ecart = t - c.t;
      const a = Math.abs(ecart);
      const jugement = c.l === 'nudge' ? (a <= FENETRE_NUDGE * 0.5 ? 'pile' : 'juste') : a <= FENETRES.pile ? 'pile' : a <= FENETRES.juste ? 'juste' : 'limite';
      c.jugement = jugement;
      c.ecart = ecart;
      s.compte[jugement]++;
      if (c.l !== 'nudge') s.ecarts.push(ecart);
      const avant = rangPalier();
      s.combo++;
      s.plusLong = Math.max(s.plusLong, s.combo);
      const mult = multiplicateur() * (enEnvolee(t) ? 2 : 1);
      const points = POINTS[jugement] * mult;
      s.score += points;
      evts.push({ type: 'frappe', l: c.l, note: c.note, jugement, ecart, points, t, ...(c.d ? { d: c.d } : {}) });
      if (rangPalier() > avant) evts.push({ type: 'palier', rang: rangPalier(), mult: multiplicateur(), combo: s.combo, t });
      if (s.combo % OVATION === 0) evts.push({ type: 'ovation', combo: s.combo, t });
      ajouteJauge(JAUGE[jugement], t, evts);
      // Note tenue : les points courent depuis l'instant de la note jusqu'au lâcher (ou à sa fin).
      if (c.d) {
        finTenue(c.l, t, evts);
        tenues.set(c.l, { cible: c, fin: c.t + c.d, credite: Math.max(c.t, Math.min(t, c.t + c.d)), points: 0 });
        evts.push({ type: 'tenueDebut', l: c.l, note: c.note, fin: c.t + c.d, t });
      }
      soloAvance(c, true, t, evts);
    }

    function rate(c, evts) {
      c.jugement = 'rate';
      s.compte.rate++;
      const perdu = s.combo;
      s.combo = 0;
      evts.push({ type: 'rate', l: c.l, note: c.note, t: c.t, combo: perdu });
      soloAvance(c, false, c.t, evts);
    }

    function suivantes(l) {
      const liste = parCouloir.get(l) || [];
      let i = s.debut.get(l) || 0;
      while (i < liste.length && liste[i].jugement) i++;
      s.debut.set(l, i);
      return { liste, i };
    }

    /** Les cibles passées sans appui deviennent des ratés. */
    function avance(t) {
      const evts = [];
      s.temps = Math.max(s.temps, t);
      for (const l of parCouloir.keys()) {
        const { liste } = suivantes(l);
        let i = s.debut.get(l);
        const fen = l === 'nudge' ? FENETRE_NUDGE : FENETRES.limite;
        for (; i < liste.length && liste[i].t + fen < t; i++) if (!liste[i].jugement) rate(liste[i], evts);
        s.debut.set(l, i);
      }
      // Notes tenues : les points courent ; tenues jusqu'au bout, elles s'achèvent seules.
      for (const [l, te] of [...tenues]) {
        if (t >= te.fin) finTenue(l, te.fin, evts);
        else credite(te, t);
      }
      if (s.envolee >= 0 && t >= s.envolee + ENVOLEE_DUREE && !s.finEnvoleeDite) {
        s.finEnvoleeDite = true;
        evts.push({ type: 'finEnvolee', t });
      }
      return evts;
    }

    /** Un appui sur un couloir : la cible la plus proche dans la fenêtre ; sinon, un appui dans le vide (sans pénalité). */
    function appui(l, t) {
      const evts = avance(t);
      const { liste, i } = suivantes(l);
      const fen = l === 'nudge' ? FENETRE_NUDGE : FENETRES.limite;
      let meilleure = null;
      for (let k = i; k < liste.length && liste[k].t <= t + fen; k++) {
        if (liste[k].jugement) continue;
        if (Math.abs(liste[k].t - t) <= fen && (!meilleure || Math.abs(liste[k].t - t) < Math.abs(meilleure.t - t))) meilleure = liste[k];
      }
      if (meilleure) juge(meilleure, t, evts);
      else evts.push({ type: 'vide', l, t });
      return evts;
    }

    /** Un bouton relâché : la note tenue sur ce couloir s'arrête là (réussie si c'est à sa fin). */
    function relache(l, t) {
      const evts = avance(t);
      finTenue(l, t, evts);
      return evts;
    }

    function liberer(t, evts) {
      if (s.jauge < 1 || enEnvolee(t)) return false;
      s.jauge = 0;
      s.envolee = t;
      s.finEnvoleeDite = false;
      evts.push({ type: 'envolee', t, fin: t + ENVOLEE_DUREE });
      return true;
    }

    /** Le nudge : une cible de nudge si une est à portée, sinon il libère la jauge pleine. */
    function nudge(t) {
      const evts = avance(t);
      const { liste, i } = suivantes('nudge');
      const proche = liste.slice(i).find((c) => !c.jugement && Math.abs(c.t - t) <= FENETRE_NUDGE);
      if (proche) juge(proche, t, evts);
      else if (!liberer(t, evts)) evts.push({ type: 'vide', l: 'nudge', t });
      return evts;
    }

    /** Lancer : un couloir aux niveaux Difficile et Virtuose ; sinon, il libère la jauge. */
    function lancer(t) {
      if (!lancerLibere) return appui('lancer', t);
      const evts = avance(t);
      if (!liberer(t, evts)) evts.push({ type: 'vide', l: 'lancer', t });
      return evts;
    }

    function precision() {
      const total = cibles.length;
      if (!total) return 1;
      return (s.compte.pile + 0.7 * s.compte.juste + 0.4 * s.compte.limite) / total;
    }

    function etat(t = s.temps) {
      return {
        score: Math.round(s.score),
        combo: s.combo,
        plusLong: s.plusLong,
        mult: multiplicateur(),
        palier: rangPalier(),
        tenues: [...tenues].map(([l, te]) => ({ l, note: te.cible.note, fin: te.fin, points: Math.round(te.points) })),
        envolee: enEnvolee(t) ? Math.max(0, s.envolee + ENVOLEE_DUREE - t) : 0,
        jauge: s.jauge,
        compte: { ...s.compte },
        joues: s.compte.pile + s.compte.juste + s.compte.limite + s.compte.rate,
        total: cibles.length,
        precision: precision(),
        lancerLibere,
      };
    }

    function resultats() {
      const p = precision();
      const rang = RANGS.find((r) => p >= r.min);
      const moyenne = s.ecarts.length ? s.ecarts.reduce((a, b) => a + b, 0) / s.ecarts.length : 0;
      return { ...etat(), rang: rang.id, etoiles: rang.etoiles, ecartMoyen: Math.round(moyenne * 1000) };
    }

    return { cibles, solos, appui, relache, nudge, lancer, avance, etat, resultats, multiplicateur };
  }

  /** Rang qui ouvre le niveau suivant : un morceau fini au moins à ce rang. */
  const RANG_POUR_OUVRIR = 'musicien';

  /**
   * Niveaux ouverts, d'après les meilleurs scores (`empreinte:niveau` -> { rang }) : le premier l'est
   * toujours ; un niveau s'ouvre quand un morceau du niveau d'avant a été fini au rang Musicien ou mieux.
   * Un niveau déjà joué reste ouvert (rien ne se referme après une mise à jour). Le rang retenu est le
   * meilleur des deux : celui du meilleur score (`rang`) et le meilleur rang obtenu (`rangMax`), car un
   * rang Musicien peut tomber sur une partie qui ne bat pas le score.
   */
  function niveauxOuverts(meilleurs, ordre) {
    const seuil = RANGS.findIndex((r) => r.id === RANG_POUR_OUVRIR);
    const indice = (id) => {
      const i = RANGS.findIndex((r) => r.id === id);
      return i < 0 ? RANGS.length : i;
    };
    const joues = new Set();
    const reussis = new Set();
    for (const [cle, v] of Object.entries(meilleurs || {})) {
      const niveau = cle.slice(cle.lastIndexOf(':') + 1);
      joues.add(niveau);
      if (Math.min(indice(v?.rang), indice(v?.rangMax)) <= seuil) reussis.add(niveau);
    }
    // Le plus haut niveau joué ouvre aussi tous ceux d'en dessous.
    const plusHautJoue = Math.max(0, ...ordre.map((n, i) => (joues.has(n) ? i : 0)));
    return ordre.filter((niveau, i) => i <= plusHautJoue || reussis.has(ordre[i - 1]) || i === 0);
  }

  /** Le meilleur de deux rangs (ids), le premier connu si l'autre ne l'est pas. */
  function meilleurRang(a, b) {
    const ia = RANGS.findIndex((r) => r.id === a);
    const ib = RANGS.findIndex((r) => r.id === b);
    if (ia < 0) return ib < 0 ? undefined : b;
    return ib < 0 || ia <= ib ? a : b;
  }

  const api = { RANG_POUR_OUVRIR, niveauxOuverts, meilleurRang, FENETRES, FENETRE_NUDGE, POINTS, PALIERS, OVATION, POINTS_TENUE, TENUE_TOLERANCE, SOLO_BONUS, SOLO_JAUGE, ENVOLEE_DUREE, RANGS, creerPartie };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.CyberRythmeMoteur = api;
})(typeof self !== 'undefined' ? self : this);
