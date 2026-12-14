// Fluidité de l'écran des tables, relevée sur la borne elle-même (21/11/2026). Les mesures de la roue
// avaient été faites sur un PC de développement ; ce relevé donne celles de chaque borne, dans son
// journal. Rien ne tourne au repos : seulement pendant le défilement (frontend.js, wheelMoved appelle
// watch), le rythme des images du plateau est compté par requestAnimationFrame. Au plus une fois par
// minute d'activité, et en quittant l'écran des tables (flush), un résumé part au processus principal
// (window.cyber.screenPace), qui l'écrit au journal (screen-pace.ts).
//
//   CyberCadence.watch()   // un appui vient de faire glisser la roue : relève pendant WATCH_MS
//   CyberCadence.flush()   // l'écran des tables est quitté : le résumé en attente part

(() => {
  'use strict';
  if (window.CyberCadence) return;

  /** Relevé après chaque appui : le glissement (320 ms), l'arrêt et ses effets (souffle, éclat). */
  const WATCH_MS = 1500;
  /** Une image plus longue est « lente » (60 Hz : 16,7 ms ; une image sautée : 33 ms). */
  const SLOW_MS = 25;
  /** Au plus un résumé par minute. */
  const REPORT_EVERY_MS = 60_000;

  let until = 0;
  let last = 0;
  let frame = 0;
  let lastReport = performance.now();
  let sum = fresh();

  function fresh() {
    return { frames: 0, slow: 0, worst: 0, ms: 0, hist: new Map() };
  }

  function tick(t) {
    frame = 0;
    if (document.hidden) {
      last = 0;
      return;
    }
    if (last) {
      const d = t - last;
      sum.frames++;
      sum.ms += d;
      if (d > SLOW_MS) sum.slow++;
      if (d > sum.worst) sum.worst = d;
      // Rythme habituel de l'écran : l'intervalle le plus fréquent, au dixième de milliseconde.
      const k = Math.round(d * 10) / 10;
      sum.hist.set(k, (sum.hist.get(k) ?? 0) + 1);
    }
    last = t;
    if (t < until) frame = requestAnimationFrame(tick);
    else {
      last = 0;
      report(false);
    }
  }

  function watch() {
    until = performance.now() + WATCH_MS;
    if (!frame && typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(tick);
  }

  function report(force) {
    if (!sum.frames) return;
    const now = performance.now();
    if (!force && now - lastReport < REPORT_EVERY_MS) return;
    lastReport = now;
    let usual = 0;
    let most = 0;
    for (const [k, n] of sum.hist) {
      if (n > most) {
        most = n;
        usual = k;
      }
    }
    window.cyber?.screenPace?.({
      frames: sum.frames,
      slow: sum.slow,
      worst: Math.round(sum.worst),
      seconds: Math.round(sum.ms / 100) / 10,
      usual,
      width: Math.round(innerWidth * devicePixelRatio),
      height: Math.round(innerHeight * devicePixelRatio),
    });
    sum = fresh();
  }

  // ---------- Chargement d'une table (13/12/2026) ----------
  // La vidéo et la musique du chargement s'arrêtaient quelques secondes quand VPX ouvrait ses fenêtres
  // (page crue recouverte, donc mise en pause). Pendant le chargement, chaque fenêtre compte ses
  // images, ses arrêts de plus de STALL_MS et le temps où elle s'est crue cachée ; un relevé part
  // au journal quand la partie commence (loadingPace), pour que cela se voie sur chaque borne.
  const STALL_MS = 100;
  const MAX_LISTED = 8;
  let load;

  function loadTick(t) {
    if (!load) return;
    load.frame = 0;
    if (load.last) {
      const d = t - load.last;
      load.frames++;
      if (d > load.worst) load.worst = d;
      if (d >= STALL_MS) {
        load.stallCount++;
        if (load.stalls.length < MAX_LISTED) load.stalls.push({ at: Math.round(load.last - load.start), ms: Math.round(d) });
      }
    }
    load.last = t;
    load.frame = requestAnimationFrame(loadTick);
  }

  function noteVisibility() {
    if (!load) return;
    const now = performance.now();
    if (document.hidden) load.hiddenSince = now;
    else if (load.hiddenSince !== undefined) {
      load.hiddenCount++;
      load.hiddenMs += now - load.hiddenSince;
      if (load.hidden.length < MAX_LISTED) load.hidden.push({ at: Math.round(load.hiddenSince - load.start), ms: Math.round(now - load.hiddenSince) });
      load.hiddenSince = undefined;
    }
  }
  document.addEventListener('visibilitychange', noteVisibility);

  // Médias (14/12/2026) : la page dessine (images régulières) alors que la vidéo et la musique du
  // chargement s'arrêtent 3 à 4 s. Toutes les MEDIA_POLL_MS, chaque lecteur vidéo ou audio qui devrait jouer
  // (ni en pause ni fini) et dont le temps n'avance plus depuis MEDIA_STALL_MS est relevé : à quelle
  // seconde, combien de temps, l'état de lecture (readyState, networkState) et les derniers
  // événements du lecteur (waiting, stalled, suspend, error). Dit si c'est le lecteur qui attend
  // des données (fichier lu trop lentement) ou s'il a simplement cessé d'avancer.
  const MEDIA_POLL_MS = 100;
  const MEDIA_STALL_MS = 300;
  const MEDIA_EVENTS = ['waiting', 'stalled', 'suspend', 'error', 'emptied', 'abort', 'pause', 'playing'];
  const watched = new WeakMap();
  let mediaTimer;

  function mediaName(el) {
    const src = String(el.currentSrc || el.src || '');
    let last = '';
    try {
      last = decodeURIComponent(src.split('?')[0]).split(/[\\/]/).pop() || '';
    } catch {
      last = src.split(/[\\/]/).pop() || '';
    }
    last = last.slice(-40);
    return `${el.tagName.toLowerCase()}:${last || '?'}`;
  }

  function pollMedia() {
    if (!load) return;
    const now = performance.now();
    for (const el of document.querySelectorAll('video,audio')) {
      let w = watched.get(el);
      if (!w) {
        w = { time: -1, since: now, run: undefined, events: [] };
        watched.set(el, w);
        for (const name of MEDIA_EVENTS) {
          el.addEventListener(name, () => {
            const l = load;
            if (!l) return;
            w.events.push(`${name}@${Math.round(performance.now() - l.start)}`);
            if (w.events.length > 12) w.events.shift();
          });
        }
      }
      const playing = !el.paused && !el.ended && el.readyState > 0 && el.currentSrc;
      if (!playing || el.currentTime !== w.time) {
        w.run = undefined;
        w.time = el.currentTime;
        w.since = now;
        continue;
      }
      if (now - w.since >= MEDIA_STALL_MS) {
        if (!w.run) {
          w.run = { name: mediaName(el), at: Math.round(w.since - load.start), ms: 0, ready: el.readyState, net: el.networkState, buffered: el.buffered.length ? Math.round((el.buffered.end(el.buffered.length - 1) - el.currentTime) * 10) / 10 : 0, events: w.events.slice(-6).join(' ') };
          load.media.push(w.run);
        }
        w.run.ms = Math.round(now - w.since);
      }
    }
  }

  /** Appelé à chaque état : `on` tant que la table se charge ; le relevé part quand `on` redevient faux. */
  function loading(on, role) {
    if (on && !load && typeof requestAnimationFrame === 'function') {
      const now = performance.now();
      load = { start: now, last: 0, frame: 0, frames: 0, worst: 0, stalls: [], stallCount: 0, hidden: [], hiddenCount: 0, hiddenMs: 0, hiddenSince: document.hidden ? now : undefined, role, media: [] };
      load.frame = requestAnimationFrame(loadTick);
      mediaTimer = setInterval(pollMedia, MEDIA_POLL_MS);
    } else if (!on && load) {
      const done = load;
      pollMedia();
      load = undefined;
      clearInterval(mediaTimer);
      if (done.frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(done.frame);
      const now = performance.now();
      if (done.hiddenSince !== undefined) {
        done.hiddenCount++;
        done.hiddenMs += now - done.hiddenSince;
        if (done.hidden.length < MAX_LISTED) done.hidden.push({ at: Math.round(done.hiddenSince - done.start), ms: Math.round(now - done.hiddenSince) });
      }
      window.cyber?.loadingPace?.({
        role: done.role,
        seconds: Math.round((now - done.start) / 100) / 10,
        frames: done.frames,
        worst: Math.round(done.worst),
        stallCount: done.stallCount,
        stalls: done.stalls,
        hiddenCount: done.hiddenCount,
        hiddenMs: Math.round(done.hiddenMs),
        hidden: done.hidden,
        media: done.media.slice(0, MAX_LISTED),
        mediaCount: done.media.length,
        width: Math.round(innerWidth * devicePixelRatio),
        height: Math.round(innerHeight * devicePixelRatio),
      });
    }
  }

  window.CyberCadence = { watch, flush: () => report(true), loading };
})();
