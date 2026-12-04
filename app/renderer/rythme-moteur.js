// Jeu de rythme : règles d'une partie.
//
// Pur calcul, sans DOM ni horloge : la page du playfield lui donne le temps du morceau (en secondes,
// décalages déjà appliqués) à chaque appui et à chaque image ; les tests aussi. Chaque appel rend les
// événements à montrer (frappe, raté, palier de combo, Envolée), que la page transforme en lumière.
//
//   const m = creerPartie(partition)
//   m.appui('flipG', t)  m.nudge(t)  m.lancer(t)  m.avance(t)  -> [événements]
//   m.etat()  m.resultats()

(function (racine) {
  'use strict';

  /** Fenêtres de frappe (s) : Pile, Juste, Limite ; au-delà, Raté. Le nudge a la sienne (latence du capteur). */
  const FENETRES = { pile: 0.04, juste: 0.08, limite: 0.125 };
  const FENETRE_NUDGE = 0.15;
  const POINTS = { pile: 300, juste: 200, limite: 100 };
  const PALIERS = [10, 20, 30];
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
    partition.notes.forEach((note, i) => {
      for (const l of note.l) cibles.push({ note: i, t: note.t, l, jugement: null, ecart: 0 });
      if (note.n) cibles.push({ note: i, t: note.t, l: 'nudge', jugement: null, ecart: 0 });
    });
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
      for (const p of PALIERS) if (s.combo >= p) m++;
      return m;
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
      const avant = multiplicateur();
      s.combo++;
      s.plusLong = Math.max(s.plusLong, s.combo);
      const mult = multiplicateur() * (enEnvolee(t) ? 2 : 1);
      const points = POINTS[jugement] * mult;
      s.score += points;
      const pleine = s.jauge >= 1;
      if (!enEnvolee(t)) s.jauge = Math.min(1, s.jauge + JAUGE[jugement]);
      evts.push({ type: 'frappe', l: c.l, note: c.note, jugement, ecart, points, t });
      if (multiplicateur() > avant) evts.push({ type: 'palier', mult: multiplicateur(), combo: s.combo, t });
      if (!pleine && s.jauge >= 1) evts.push({ type: 'jauge', t });
    }

    function rate(c, evts) {
      c.jugement = 'rate';
      s.compte.rate++;
      const perdu = s.combo;
      s.combo = 0;
      evts.push({ type: 'rate', l: c.l, note: c.note, t: c.t, combo: perdu });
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
        score: s.score,
        combo: s.combo,
        plusLong: s.plusLong,
        mult: multiplicateur(),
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

    return { cibles, appui, nudge, lancer, avance, etat, resultats, multiplicateur };
  }

  const api = { FENETRES, FENETRE_NUDGE, POINTS, PALIERS, ENVOLEE_DUREE, RANGS, creerPartie };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else racine.CyberRythmeMoteur = api;
})(typeof self !== 'undefined' ? self : this);
