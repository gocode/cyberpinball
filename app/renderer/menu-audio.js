// Son du menu : musique du jeu choisi (Audio) ou son de la vidéo de son fronton en boucle,
// son de lancement (AudioLaunch) joué une fois, et volume du son de la vidéo du playfield,
// sur la sortie audio du fronton (setSinkId). Seule la fenêtre du playfield joue. Le
// processus principal décide quoi jouer et à quel volume (menuSound,
// packages/core/src/menumoments.ts) ; ici, on enchaîne en fondu :
//   - changement de table : l'ancienne boucle s'éteint en fondu, la nouvelle ne démarre
//     que si la table reste choisie un instant (pas de cacophonie en faisant défiler) ;
//   - lancement : la musique s'éteint, le son de lancement part ; la partie coupe tout.
// Le son du fronton est la piste audio du fichier vidéo, calée sur l'horloge `since` que
// reçoit aussi la fenêtre qui montre l'image (media.js, followClock).
//
//   CyberMenuAudio.update(son)   // son : { music?, fronton?, launch?, launchId?, video, output? }
//   CyberMenuAudio.route(élément)  // un <audio> ou <video> de la page sur la même sortie (library.js)
//   CyberMenuAudio.attachVideo(couche)  // couche du fond (media.js), dont le son est relevé
//   CyberMenuAudio.status()      // ce qui joue, pour les essais sans opérateur

(() => {
  'use strict';

  /** Fondu de la musique au changement de table et à l'arrêt, en ms. */
  const FADE_MS = 700;
  /** Une table doit rester choisie ce temps avant que sa musique démarre. */
  const SETTLE_MS = 350;
  /** Fondu de sortie du son de lancement quand la partie commence. */
  const LAUNCH_FADE_MS = 300;
  const STEP_MS = 30;
  /** Son du fronton : écart toléré avec son horloge, en s, et rythme du contrôle, en ms. */
  const CLOCK_TOLERANCE = 0.35;
  const CLOCK_EVERY_MS = 2000;

  // Chromium ajoute « (vid:pid) » au nom Windows des périphériques USB (comme sound.js,
  // l'étape « Son » de l'assistant) : « Haut-parleurs (USB Audio Device) (0711:5640) ».
  const USB_IDS = / \([0-9a-f]{4}:[0-9a-f]{4}\)$/i;
  // Le rang « 2- » que Windows insère dans le nom (« Haut-parleurs (2- Realtek) ») change sans que la sortie bouge.
  const withoutIds = (name) => name.replace(USB_IDS, '').replace(/\(\d+- /, '(');

  /** Sortie demandée (nom Windows) et identifiant Chromium trouvé ; '' : sortie par défaut. */
  let wantedOutput;
  let sinkId = '';
  let sinkLabel = 'sortie par défaut'; // i18n-ignore : état lu par les essais (status), jamais affiché
  let sinkProblem;

  /** Pistes en cours : { el, url, kind, target, timer, settle, since?, clock? }. */
  let music;
  let fronton;
  let launch;
  let lastLaunchId;
  const fading = new Set();

  function rampTo(track, to, ms, done) {
    clearInterval(track.timer);
    const el = track.el;
    const from = el.volume;
    const steps = Math.max(1, Math.round(ms / STEP_MS));
    let i = 0;
    track.target = to;
    track.timer = setInterval(() => {
      i++;
      el.volume = Math.min(1, Math.max(0, from + ((to - from) * i) / steps));
      if (i >= steps) {
        clearInterval(track.timer);
        track.timer = undefined;
        done?.();
      }
    }, STEP_MS);
  }

  function create(url, kind, loop) {
    const el = new Audio();
    el.preload = 'auto';
    el.loop = loop;
    el.volume = 0;
    el.src = url;
    route(el);
    el.addEventListener('error', () => {
      try {
        const e = el.error;
        // Message montré par le médecin (constat de la table).
        const message = e?.message ? t('Son illisible ({message})', { message: e.message }) : t('Son illisible');
        window.cyber?.mediaError?.({ url, role: 'audio', type: kind, code: e?.code, message });
      } catch {
        // Hors de l'application : rien à remonter.
      }
    });
    return { el, url, kind, target: 0 };
  }

  /** Éteint une piste en fondu, puis la libère. */
  function stop(track, ms = FADE_MS) {
    if (!track) return;
    clearTimeout(track.settle);
    clearInterval(track.clock);
    fading.add(track);
    rampTo(track, 0, ms, () => {
      track.el.pause();
      track.el.removeAttribute('src');
      track.el.load();
      fading.delete(track);
    });
  }

  function start(track, volume) {
    follow(track, 0);
    track.el.play().catch(() => {});
    rampTo(track, volume, FADE_MS);
  }

  /** Remet une piste calée (son du fronton) à sa place dans la boucle. */
  function follow(track, tolerance = CLOCK_TOLERANCE) {
    if (track.since !== undefined) window.CyberMedia?.followClock?.(track.el, track.since, tolerance);
  }

  /** La piste suit l'horloge `since` tant qu'elle joue. */
  function keepTime(track, since) {
    if (track.since === since) return;
    track.since = since;
    clearInterval(track.clock);
    if (since === undefined) return;
    track.el.addEventListener('loadedmetadata', () => follow(track, 0));
    track.clock = setInterval(() => {
      if (!track.settle && !track.el.paused) follow(track);
    }, CLOCK_EVERY_MS);
  }

  /**
   * Boucle en cours (musique du jeu, son du fronton) mise à ce qui est voulu ; rend la piste.
   * `still` : la piste est-elle encore la bonne quand son attente s'achève.
   */
  function updateLoop(playing, wanted, kind, still) {
    if (playing && wanted && playing.url === wanted.url) {
      // Même piste : seul le volume change (réglage, mode attente).
      keepTime(playing, wanted.since);
      if (playing.target !== wanted.volume && !playing.settle) rampTo(playing, wanted.volume, FADE_MS);
      else playing.target = wanted.volume;
      return playing;
    }
    stop(playing);
    if (!wanted) return undefined;
    const track = create(wanted.url, kind, true);
    track.target = wanted.volume;
    keepTime(track, wanted.since);
    track.settle = setTimeout(() => {
      track.settle = undefined;
      if (still(track)) start(track, track.target);
    }, SETTLE_MS);
    return track;
  }

  function updateLaunch(wanted, id) {
    if (wanted && id !== undefined && id !== lastLaunchId) {
      lastLaunchId = id;
      stop(launch, LAUNCH_FADE_MS);
      launch = create(wanted.url, 'AudioLaunch', false);
      launch.el.volume = wanted.volume;
      launch.target = wanted.volume;
      launch.el.play().catch(() => {});
      return;
    }
    if (!wanted && launch) {
      stop(launch, LAUNCH_FADE_MS);
      launch = undefined;
    }
  }

  /** Retrouve la sortie du fronton parmi celles de Chromium, et y envoie tout le son du menu. */
  async function useOutput(name) {
    if (name === wantedOutput) return;
    wantedOutput = name;
    let id = '';
    sinkProblem = undefined;
    if (name) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
        const hit = outputs.find((d) => d.label === name || withoutIds(d.label) === withoutIds(name));
        if (hit) id = hit.deviceId;
        else sinkProblem = `sortie « ${name} » introuvable : sortie par défaut`; // i18n-ignore : état lu par les essais (status), jamais affiché
      } catch (error) {
        sinkProblem = `sorties illisibles (${error.message}) : sortie par défaut`; // i18n-ignore : état lu par les essais (status), jamais affiché
      }
    }
    if (wantedOutput !== name) return;
    sinkId = id;
    sinkLabel = id ? name : 'sortie par défaut'; // i18n-ignore : état lu par les essais (status), jamais affiché
    // Le processus principal attend ce constat avant de faire de la sortie du fronton la sortie par
    // défaut de Windows pour un jeu, et avant de la rendre (game-audio-route.ts) : chaque flux doit
    // être sur sa sortie. Un déplacement refusé (setSinkId rejeté) laissait ce flux sur la sortie par
    // défaut, qu'il suivait ensuite sur les haut-parleurs du DMD au retour d'une partie (30/11/2026) :
    // il est réessayé, et le refus remonte au journal.
    let failures = await moveAll();
    const first = failures;
    let retries = 0;
    while (failures.length && retries < MOVE_RETRIES && wantedOutput === name) {
      await new Promise((resolve) => setTimeout(resolve, MOVE_RETRY_MS));
      retries++;
      failures = await moveAll();
    }
    if (wantedOutput !== name) return;
    window.cyber?.menuAudioSink?.({
      sortie: name || '',
      routee: Boolean(id),
      probleme: sinkProblem,
      echecs: first.length ? [...new Set(first)].slice(0, 4) : undefined,
      reessais: retries || undefined,
      restants: failures.length || undefined,
    });
  }

  /** Réessais d'un flux qui refuse sa sortie (setSinkId rejeté), en ms et en nombre. */
  const MOVE_RETRY_MS = 250;
  const MOVE_RETRIES = 6;

  /**
   * Pose chaque flux de la fenêtre sur la sortie du menu ; ceux qui y sont déjà sont laissés.
   * Résout sur la liste des refus (message de chacun).
   */
  async function moveAll() {
    const moves = [];
    for (const track of [music, fronton, launch, ...fading]) moves.push(route(track?.el));
    for (const el of document.querySelectorAll('audio, video')) moves.push(route(el));
    // Les éléments hors du document (new Audio() : musique du Juke-box…) passés par route avant que
    // la sortie soit trouvée : ni querySelectorAll ni l'écouteur de play ne les voient (13/11/2026,
    // premier morceau du Juke-box sur les haut-parleurs du playfield, sortie par défaut de Windows).
    for (const el of [...routed]) moves.push(route(el));
    moves.push(window.CyberMedia?.setSink?.(sinkId));
    moves.push(window.CyberUiSounds?.setSink?.(sinkId));
    const results = await Promise.all(moves);
    return results.flat().filter((r) => typeof r === 'string');
  }

  /** Message court d'un refus de sortie, pour le journal. */
  const refusal = (what) => (error) => `${what} : ${error?.name || 'Error'} ${error?.message || ''}`.trim();

  /**
   * Flux de la fenêtre qui s'entendent ou ne sont pas sur sa sortie, pour le journal quand le son du
   * menu est entendu ailleurs (frontend.ts, avant de redémarrer le son de Chromium). Les fenêtres autres
   * que le playfield restent sur la sortie par défaut : un son qui y joue la suit.
   */
  function report() {
    const lines = [];
    const seen = new Set();
    for (const el of [...document.querySelectorAll('audio, video'), ...routed]) {
      if (seen.has(el) || typeof el.setSinkId !== 'function') continue;
      seen.add(el);
      const heard = !el.paused && !el.muted && el.volume > 0;
      if (el.sinkId === sinkId && !heard) continue;
      const where = el.sinkId === sinkId ? 'sur la sortie de la fenêtre' : el.sinkId ? 'sur une autre sortie' : 'sur la sortie par défaut'; // i18n-ignore : journal
      lines.push(`${el.tagName.toLowerCase()} ${where}${el.paused ? ', en pause' : el.muted ? ', muet' : ', entendu'}`); // i18n-ignore : journal
    }
    return {
      sortie: sinkLabel,
      flux: lines.slice(0, 8),
      sonsUi: window.CyberUiSounds?.sinkState?.(sinkId),
      medias: window.CyberMedia?.sinkState?.(sinkId),
      jukebox: window.CyberAudioRoutes?.sinks?.(),
    };
  }

  /**
   * Envoie un élément audio ou vidéo sur la sortie du menu. Tout le son de la fenêtre y va
   * (aperçus de la bibliothèque compris) : la sortie par défaut de Windows n'est pas
   * forcément branchée à la borne.
   */
  function route(el) {
    if (typeof el?.setSinkId !== 'function') return undefined;
    remember(el);
    if (el.sinkId === sinkId) return undefined;
    return el.setSinkId(sinkId).then(() => undefined, refusal(el.tagName.toLowerCase()));
  }

  /**
   * Éléments déjà routés : rerouté quand la sortie change ou est enfin trouvée, même hors du
   * document. Un élément vidé (src retiré : morceau ou musique arrêtés) est oublié.
   */
  const routed = new Set();
  const hasSource = (el) => Boolean(el.currentSrc || el.src || el.getAttribute?.('src') || el.srcObject);
  function remember(el) {
    for (const old of routed) if (!hasSource(old)) routed.delete(old);
    routed.add(el);
  }

  // Filet : un élément du document qui se met à jouer sans être passé par route.
  document.addEventListener('play', (e) => route(e.target), true);

  function update(sound) {
    const s = sound ?? { video: 0 };
    void useOutput(s.output);
    music = updateLoop(music, s.music, 'Audio', (track) => music === track);
    fronton = updateLoop(fronton, s.fronton, 'Backglass', (track) => fronton === track);
    updateLaunch(s.launch, s.launchId);
  }

  // Bureau Windows (fenêtres réduites) : la musique et le son du fronton se taisent, puis reprennent.
  document.addEventListener('visibilitychange', () => {
    for (const track of [music, fronton]) {
      if (!track || track.settle) continue;
      if (document.hidden) track.el.pause();
      else {
        follow(track, 0);
        track.el.play().catch(() => {});
      }
    }
  });

  const describe = (track) =>
    track && {
      fichier: decodeURIComponent(track.url).replace(/^.*[\\/]/, '').replace(/\?v=.*$/, ''),
      volume: Math.round(track.target * 1000) / 1000,
      lecture: track.settle ? 'en attente' : track.el.paused ? 'en pause' : 'en lecture', // i18n-ignore : état lu par les essais (status), jamais affiché
    };

  let videoLayer;

  window.CyberMenuAudio = {
    update,
    route,
    report,
    attachVideo: (layer) => (videoLayer = layer),
    status: () => ({ sortie: sinkLabel, probleme: sinkProblem, musique: describe(music), fronton: describe(fronton), lancement: describe(launch), enFondu: fading.size, video: videoLayer?.sound() }),
  };
})();
