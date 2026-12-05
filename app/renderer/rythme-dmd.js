// Jeu de rythme : l'habillage du DMD. Un écran de 128 × 32 points dessiné en pastilles, comme un vrai
// DMD : nom du jeu sur l'accueil, score et combo en partie, rang à la fin. Il ne fait que recevoir l'état.
// Les paliers de combo (×2, ×4, ×8, Ovation) y passent en grand, dans la couleur du palier.

/* global t, RYTHME */

(() => {
  if (RYTHME.role !== 'dmd') return;
  const R = RYTHME;
  const toile = document.getElementById('toile');
  const ctx = toile.getContext('2d');
  const LW = 128;
  const LH = 32;
  const petit = document.createElement('canvas');
  petit.width = LW;
  petit.height = LH;
  const p = petit.getContext('2d', { willReadFrequently: true });
  const TEINTE = [54, 201, 180];
  const OR = [255, 226, 160];
  let E = { ecran: 'accueil', nom: R.NOM_DU_JEU };
  let horloge = null;
  let eclat = 0;
  /** Annonce de palier reçue mais pas encore datée (elle l'est à l'image suivante, sur l'horloge du dessin). */
  let annonceRecue = null;
  let annonce = null;
  const ANNONCE_DUREE = 1.7;

  function texte(chaine, x, y, taille, poids = 600, aligne = 'center') {
    p.font = `${poids} ${taille}px Saira`;
    p.textAlign = aligne;
    p.textBaseline = 'middle';
    p.fillText(chaine, x, y);
  }

  /** La scène, en clair, à 128 × 32. */
  function compose(temps) {
    const e = E;
    p.fillStyle = '#000';
    p.fillRect(0, 0, LW, LH);
    p.fillStyle = '#fff';
    const an = annonce && temps - annonce.debut < ANNONCE_DUREE && e.ecran === 'partie' && !e.pause ? annonce : null;
    if (an) {
      // Le palier prend tout l'écran : le chiffre et son nom, puis la phrase en petit.
      texte(`${an.grand} ${String(an.nom).toUpperCase()}`, 64, 12, 15, 600);
      p.fillStyle = 'rgba(255,255,255,0.7)';
      texte(String(an.sous).toUpperCase(), 64, 26, 8, 500);
    } else if (e.ecran === 'partie' || e.ecran === 'pause') {
      texte(R.nombre(e.score || 0), 64, 12, 17, 600);
      p.fillStyle = 'rgba(255,255,255,0.55)';
      const combo = e.combo >= 4 ? `${t('COMBO')} ${e.combo}` : '';
      texte(combo, 2, 27, 8, 500, 'left');
      texte(e.mult > 1 ? `×${e.mult}` : '', 126, 27, 9, 600, 'right');
      // Jauge de Résonance : un filet en bas, plein = il clignote doucement.
      const j = e.envolee > 0 ? e.envolee / 10 : e.jauge || 0;
      p.fillStyle = j >= 1 && !(e.envolee > 0) ? `rgba(255,255,255,${0.5 + 0.5 * Math.sin(temps * 6)})` : 'rgba(255,255,255,0.7)';
      p.fillRect(44, 30, Math.round(40 * j), 1);
      if (e.pause) {
        p.fillStyle = '#000';
        p.fillRect(0, 0, LW, LH);
        p.fillStyle = '#fff';
        texte(t('PAUSE'), 64, 16, 14, 600);
      }
    } else if (e.ecran === 'fin' && e.resultats?.debloque && Math.floor(temps / 2.5) % 2 === 1) {
      // Un niveau ouvert alterne avec le rang.
      texte(String(e.resultats.debloque).toUpperCase(), 64, 10, 13, 600);
      p.fillStyle = 'rgba(255,255,255,0.75)';
      texte(t('DÉBLOQUÉ'), 64, 24, 10, 500);
    } else if (e.ecran === 'fin' && e.resultats) {
      texte(R.RANGS[e.resultats.rang].toUpperCase(), 64, 10, 13, 600);
      p.fillStyle = 'rgba(255,255,255,0.75)';
      texte(R.nombre(e.resultats.score), 64, 24, 11, 500);
    } else if ((e.ecran === 'choix' || e.ecran === 'analyse') && e.morceau) {
      const titre = String(e.morceau.titre || '');
      p.font = '600 11px Saira';
      const w = p.measureText(titre).width;
      // Un titre trop long défile, lentement.
      const x = w > 120 ? 4 - ((temps * 18) % (w + 40)) : 64;
      texte(titre, x, 11, 11, 600, w > 120 ? 'left' : 'center');
      if (w > 120) texte(titre, x + w + 40, 11, 11, 600, 'left');
      p.fillStyle = 'rgba(255,255,255,0.6)';
      texte(e.ecran === 'analyse' ? (e.analyse?.fini ? t('PRÊT') : t('ANALYSE…')) : String(e.niveau || '').toUpperCase(), 64, 25, 8, 500);
    } else {
      texte(String(e.nom || '').toUpperCase(), 64, 13, 15, 500);
      // Une corde qui vibre sous le nom.
      p.fillStyle = 'rgba(255,255,255,0.8)';
      for (let x = 10; x < 118; x++) {
        const y = 26 + Math.round(Math.sin(x * 0.35 - temps * 5) * 1.6 * Math.sin(((x - 10) / 108) * Math.PI));
        p.fillRect(x, y, 1, 1);
      }
    }
  }

  function dessine(temps, dt) {
    const e = E;
    if (annonceRecue) {
      annonce = { ...annonceRecue, debut: temps - (annonceRecue.age || 0) };
      annonceRecue = null;
      eclat = 1;
    }
    eclat = Math.max(0, eclat - dt * 0.8);
    compose(temps);
    const { W, H } = R.ajuste(toile);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const pas = Math.min(W / LW, H / LH);
    const ox = (W - pas * LW) / 2;
    const oy = (H - pas * LH) / 2;
    const r = pas * 0.42;
    const pixels = p.getImageData(0, 0, LW, LH).data;
    const couleur = e.envolee > 0 ? R.melange(TEINTE, OR, 0.85) : R.melange(TEINTE, annonce?.couleur || OR, Math.min(1, eclat * 1.4));
    // Points éteints d'abord (la grille se devine), puis les points allumés avec leur halo.
    ctx.fillStyle = 'rgba(54,201,180,0.07)';
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      ctx.beginPath();
      ctx.arc(ox + (x + 0.5) * pas, oy + (y + 0.5) * pas, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const v = pixels[(y * LW + x) * 4] / 255;
      if (v < 0.25) continue;
      const niveau = Math.min(1, Math.round(v * 4) / 4);
      ctx.fillStyle = R.rgba(couleur, 0.25 + 0.75 * niveau);
      ctx.beginPath();
      ctx.arc(ox + (x + 0.5) * pas, oy + (y + 0.5) * pas, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function recoit(etat) {
    E = { ...E, ...etat };
    if (etat.annonce?.id && etat.annonce.id !== (annonceRecue || annonce)?.id) annonceRecue = etat.annonce;
    // La piste fait foi : plus d'annonce chez elle, plus d'annonce ici (pas de reste après un saut).
    else if ('annonce' in etat && !etat.annonce) annonceRecue = annonce = null;
  }

  let precedent = performance.now();
  function image(maintenant) {
    const dt = Math.min(0.05, (maintenant - precedent) / 1000);
    precedent = maintenant;
    if (horloge !== 'virtuelle') dessine(maintenant / 1000, dt);
    requestAnimationFrame(image);
  }

  async function demarrage() {
    await R.pont.init();
    R.pont.surEtat(recoit);
    await document.fonts.load('600 16px Saira').catch(() => {});
    requestAnimationFrame(image);
  }

  window.rythmeDemo = {
    recoit,
    figer() {
      horloge = 'virtuelle';
    },
    aller(temps) {
      dessine(temps, 1 / 30);
    },
  };

  void demarrage();
})();
