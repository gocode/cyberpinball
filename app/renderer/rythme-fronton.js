// Jeu de rythme : le fronton. Il ne joue rien : il reçoit l'état du playfield (score, combo, jauge,
// énergie de la musique) et l'habille. Clip du morceau au centre s'il en a un (jamais recouvert),
// sinon un visualiseur : six cordes de lumière, les mêmes que sur la piste, que la musique fait vibrer.

/* global t, RYTHME, CyberRythmeAmbiance */

(() => {
  if (RYTHME.role !== 'fronton') return;
  const R = RYTHME;
  const toile = document.getElementById('toile');
  const ctx = toile.getContext('2d');
  const calque = document.getElementById('calque');
  const OR = [255, 226, 160];
  const BLANC = [255, 255, 255];
  const CORDES = ['start', 'magnaG', 'flipG', 'flipD', 'magnaD', 'lancer'];

  let E = { ecran: 'accueil', nom: R.NOM_DU_JEU, bandes: [0, 0, 0, 0], intensite: 0.3 };
  let structure = '';
  let dom = {};
  let video = null;
  let videoSource = '';
  const lisse = { bandes: [0, 0, 0, 0], intensite: 0.3, envolee: 0 };
  let horloge = null;
  /** Dernière annonce de palier montrée : elle ne se rejoue pas à chaque état reçu. */
  let annonceId = '';

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ---------------------------------------------------------------------------------------------
  // Calque HTML

  function centre(html) {
    return `<div class="fronton-centre">${html}</div>`; // i18n-ignore : balisage
  }

  function construit() {
    const e = E;
    const m = e.morceau;
    let cle = e.ecran;
    if (e.ecran === 'pause') cle = 'partie';
    if (cle === 'partie') cle += `|${e.video || ''}|${m?.titre}`;
    else cle += `|${JSON.stringify(m)}|${e.niveau}|${e.meilleur}|${JSON.stringify(e.resultats)}|${e.analyse?.fini}`;
    if (cle === structure) return;
    structure = cle;
    const marque = `<div class="marque">${esc(e.nom)}</div>`;
    if (e.ecran === 'partie' || e.ecran === 'pause') {
      const clip = e.video ? `<div class="cadre-clip"><video muted playsinline preload="auto" src="${esc(e.video)}"></video></div>` : '';
      calque.innerHTML = /* i18n-ignore : balisage */ `<div class="fronton">
        ${clip}
        <div class="colonne gauche">
          <div class="etiquette-hud">${esc(t('Score'))}</div>
          <div class="valeur-hud" data-score>0</div>
          <div class="sous-hud">${esc(t('Précision'))} <b data-precision>100 %</b></div>
          ${e.meilleur ? /* i18n-ignore : balisage */ `<div class="sous-hud">${esc(t('Meilleur'))} <b>${esc(R.nombre(e.meilleur))}</b></div>` : ''}
        </div>
        <div class="colonne droite">
          <div class="etiquette-hud">${esc(t('Combo'))}</div>
          <div class="valeur-hud moyenne" data-combo>0</div>
          <div class="mult" data-mult></div>
          <div class="jauge" data-jauge>
            <div class="etiquette-hud">${esc(t('Résonance'))}</div>
            <div class="barre"><i style="width:0%"></i></div>
            <div class="aide" data-aide></div>
          </div>
        </div>
        <div class="annonce-fronton${e.video ? ' sous-clip' : ''}" data-annonce></div>
        <div class="fil-fronton">
          <div class="noms"><span><b>${esc(m?.titre)}</b>${m?.artiste ? ` · ${esc(m.artiste)}` : ''}</span><span data-temps></span></div>
          <div class="trait"><i style="width:0%"></i></div>
        </div>
      </div>`;
      dom = {
        score: calque.querySelector('[data-score]'),
        precision: calque.querySelector('[data-precision]'),
        combo: calque.querySelector('[data-combo]'),
        mult: calque.querySelector('[data-mult]'),
        jauge: calque.querySelector('[data-jauge]'),
        barre: calque.querySelector('[data-jauge] .barre i'),
        aide: calque.querySelector('[data-aide]'),
        temps: calque.querySelector('[data-temps]'),
        fil: calque.querySelector('.fil-fronton .trait i'), // i18n-ignore : balisage
        annonce: calque.querySelector('[data-annonce]'),
      };
      annonceId = '';
      video = calque.querySelector('video');
      videoSource = e.video || '';
      if (video) video.addEventListener('error', () => calque.querySelector('.cadre-clip')?.remove(), { once: true });
      return;
    }
    video = null;
    dom = {};
    const pochette = m?.image ? `<div class="pochette-fronton" style="background-image:url('${esc(m.image)}')"></div>` : ''; // i18n-ignore : balisage
    if (e.ecran === 'choix' && m) {
      calque.innerHTML = centre(`${pochette}<div class="ligne"><b>${esc(m.titre)}</b>${m.artiste ? ` · ${esc(m.artiste)}` : ''}</div>
        <div class="ligne">${esc(e.niveau)}${e.meilleur ? ` · ${esc(t('meilleur score'))} <b>${esc(R.nombre(e.meilleur))}</b>` : ''}</div>`);
    } else if (e.ecran === 'analyse' && m) {
      calque.innerHTML = centre(`${pochette}<div class="ligne"><b>${esc(m.titre)}</b>${m.artiste ? ` · ${esc(m.artiste)}` : ''}</div>
        <div class="ligne">${esc(e.analyse?.fini ? t('Partition prête') : t('Le morceau s’écoute…'))}</div>`);
    } else if (e.ecran === 'fin' && e.resultats) {
      const r = e.resultats;
      calque.innerHTML = centre(`<div class="grand">${esc(R.RANGS[r.rang])}</div>
        <div class="ligne"><b>${esc(R.nombre(r.score))}</b> · ${esc(R.pourcent(r.precision))}${r.record ? ` · <b style="color:#ffe2a0">${esc(t('Meilleur score'))}</b>` : ''}</div>
        <div class="ligne">${esc(m?.titre)}${m?.artiste ? ` · ${esc(m.artiste)}` : ''}</div>
        ${r.debloque ? /* i18n-ignore : balisage */ `<div class="debloque">${esc(t('Niveau {niveau} débloqué !', { niveau: r.debloque }))}</div>` : ''}`);
    } else {
      calque.innerHTML = centre(`${marque}<div class="ligne">${esc(t('Jeu de rythme du Juke-box'))}</div>`);
    }
  }

  function majHud() {
    const e = E;
    if (!dom.score) return;
    const score = R.nombre(e.score);
    if (dom.score.textContent !== score) dom.score.textContent = score;
    dom.precision.textContent = R.pourcent(e.precision ?? 1);
    dom.combo.textContent = R.nombre(e.combo);
    const mult = e.mult > 1 ? `×${e.mult}` : '';
    if (dom.mult.textContent !== mult) dom.mult.textContent = mult;
    // Le multiplicateur prend la couleur de son palier, l'or pendant l'Envolée.
    const A = CyberRythmeAmbiance;
    const c = (e.envolee > 0 ? OR : A.PALIERS[A.rangCombo(e.combo || 0)].c).join(',');
    dom.mult.style.color = `rgb(${c})`;
    dom.mult.style.textShadow = `0 0 2cqmin rgba(${c},.7)`;
    montreAnnonce(e.annonce);
    dom.barre.style.width = `${Math.round((e.envolee > 0 ? e.envolee / 10 : e.jauge) * 100)}%`;
    const pleine = e.jauge >= 1 && !(e.envolee > 0);
    dom.jauge.classList.toggle('pleine', pleine);
    const aide = e.envolee > 0 ? t('Envolée : points doublés') : pleine ? (e.lancerLibere ? t('Lancer ou nudge : Envolée') : t('Nudge : Envolée')) : t('Pile et Juste la remplissent');
    if (dom.aide.textContent !== aide) dom.aide.textContent = aide;
    const tm = Math.max(0, e.t || 0);
    const temps = `${R.duree(tm) || '0:00'} / ${R.duree(e.duree)}`;
    if (dom.temps.textContent !== temps) dom.temps.textContent = temps;
    dom.fil.style.width = `${Math.max(0, Math.min(100, (tm / (e.duree || 1)) * 100))}%`;
  }

  /** Annonce de palier (×2, ×4, ×8, Ovation) : sous le clip, jamais dessus ; un fondu CSS la fait passer. */
  function montreAnnonce(an) {
    if (!dom.annonce || !an || an.id === annonceId) return;
    annonceId = an.id;
    const c = an.couleur.join(',');
    const el = dom.annonce;
    el.innerHTML = /* i18n-ignore : balisage */ `<div class="grand-annonce" style="color:rgb(${c});text-shadow:0 0 3cqmin rgba(${c},.6)">${esc(an.grand)} <span>${esc(an.nom)}</span></div><div class="sous-annonce">${esc(an.sous)}</div>`;
    el.classList.remove('vue');
    void el.offsetWidth;
    el.style.animationDelay = `-${Math.max(0, an.age || 0)}s`;
    el.classList.add('vue');
  }

  /** Le clip suit l'horloge du playfield : saut au-delà de 80 ms, sinon la vitesse se corrige en douceur. */
  function caleVideo() {
    if (!video || !video.isConnected) return;
    const e = E;
    if (e.pause || e.zero == null) {
      if (!video.paused) video.pause();
      if (horloge === 'virtuelle' && Number.isFinite(e.t) && e.t >= 0 && video.readyState >= 1 && Math.abs(video.currentTime - e.t) > 0.04) video.currentTime = e.t;
      return;
    }
    const cible = (performance.timeOrigin + performance.now() - e.zero) / 1000 + (e.decalageImage || 0) / 1000;
    if (cible < 0) {
      if (!video.paused) video.pause();
      if (video.currentTime !== 0 && video.readyState >= 1) video.currentTime = 0;
      return;
    }
    if (video.readyState < 1) return;
    const ecart = video.currentTime - cible;
    if (Math.abs(ecart) > 0.08) {
      video.currentTime = cible;
      video.playbackRate = 1;
    } else video.playbackRate = 1 - Math.max(-0.05, Math.min(0.05, ecart * 0.8));
    if (video.paused) void video.play().catch(() => {});
  }

  // ---------------------------------------------------------------------------------------------
  // Visualiseur

  function dessine(temps, dt) {
    const { W, H, u } = R.ajuste(toile);
    const e = E;
    const k = 1 - Math.exp(-dt * 6);
    for (let i = 0; i < 4; i++) lisse.bandes[i] += ((e.bandes?.[i] ?? 0) - lisse.bandes[i]) * k;
    lisse.intensite += ((e.intensite ?? 0.3) - lisse.intensite) * k;
    lisse.envolee += ((e.envolee > 0 ? 1 : 0) - lisse.envolee) * (1 - Math.exp(-dt * 3));
    const fond = ctx.createLinearGradient(0, 0, 0, H);
    fond.addColorStop(0, '#020605');
    fond.addColorStop(0.5, '#04100e');
    fond.addColorStop(1, '#020504');
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const enJeu = e.ecran === 'partie' || e.ecran === 'pause';
    const clip = !!(video && video.isConnected);
    const cx = W / 2;
    const cy = H * (clip ? 0.37 : 0.46);
    const teinte = R.melange([54, 201, 180], OR, lisse.envolee * 0.8);
    // Lueur centrale : derrière le clip, elle déborde autour de son cadre ; sans clip, c'est le cœur du visualiseur.
    R.halo(ctx, cx, cy, W * (0.34 + 0.08 * lisse.intensite), teinte, 0.1 + 0.16 * lisse.bandes[0] + 0.06 * lisse.intensite);
    // Six cordes horizontales qui traversent le fronton : elles ondulent (bruit lent) et vibrent avec leur bande.
    const n = CORDES.length;
    for (let i = 0; i < n; i++) {
      const l = CORDES[i];
      const c = R.melange(R.COULEURS[l], OR, lisse.envolee * 0.6);
      const bande = lisse.bandes[[0, 1, 2, 2, 3, 3][i]];
      const y0 = H * (clip ? 0.12 : 0.24) + (i / (n - 1)) * H * (clip ? 0.5 : 0.44);
      const ampl = H * (0.006 + 0.035 * bande * (enJeu ? 1 : 0.4) + 0.01 * lisse.intensite);
      ctx.beginPath();
      for (let s = 0; s <= 90; s++) {
        const x = (s / 90) * W;
        const env = Math.sin((s / 90) * Math.PI);
        const y = y0 + (R.bruit(s * 0.07 + i * 3.1 + temps * 0.18) - 0.5) * H * 0.05 + Math.sin(s * 0.42 - temps * (3 + i * 0.6)) * ampl * env;
        if (s) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = R.rgba(c, 0.05 + 0.1 * bande);
      ctx.lineWidth = 16 * u;
      ctx.stroke();
      ctx.strokeStyle = R.rgba(R.melange(c, BLANC, 0.3), 0.32 + 0.5 * bande);
      ctx.lineWidth = 1.8 * u;
      ctx.stroke();
    }
    // Poussière de lumière qui dérive, plus dense quand le passage est intense.
    for (let i = 0; i < 60; i++) {
      const x = ((R.bruit(i * 13.7) * 1.4 + temps * (0.01 + 0.02 * R.bruit(i * 3.3))) % 1) * W;
      const y = (R.bruit(i * 7.9 + temps * 0.05) * 0.9 + 0.05) * H;
      const c = R.COULEURS[CORDES[i % n]];
      R.halo(ctx, x, y, (4 + 8 * R.bruit(i * 2.1)) * u, c, (0.15 + 0.35 * lisse.intensite) * R.bruit(i * 5.3 + temps * 0.4));
    }
    ctx.globalCompositeOperation = 'source-over';
    // Hors partie, la scène s'efface derrière le texte.
    if (!enJeu) {
      ctx.fillStyle = 'rgba(3,8,7,0.35)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------------------------------------------------------------------------------------------

  function recoit(etat) {
    E = { ...E, ...etat };
    construit();
    majHud();
    if (video && E.video && E.video !== videoSource) structure = '';
  }

  let precedent = performance.now();
  function image(maintenant) {
    const dt = Math.min(0.05, (maintenant - precedent) / 1000);
    precedent = maintenant;
    if (horloge !== 'virtuelle') {
      dessine(maintenant / 1000, dt);
      caleVideo();
    }
    requestAnimationFrame(image);
  }

  async function demarrage() {
    const init = await R.pont.init();
    R.tourne(init.rotation);
    R.pont.surEtat(recoit);
    await document.fonts.load('300 40px Saira').catch(() => {});
    construit();
    requestAnimationFrame(image);
  }

  /** Démonstration (captures hors écran) : l'état arrive à la main, l'horloge est figée. */
  window.rythmeDemo = {
    recoit,
    figer() {
      horloge = 'virtuelle';
    },
    aller(temps, dt = 1 / 30, pas = 30) {
      for (let i = 0; i < pas; i++) dessine(temps - (pas - i) * dt, dt);
      caleVideo();
    },
  };

  void demarrage();
})();
