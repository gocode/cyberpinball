// Jeu de rythme : ce que partagent les trois écrans (rythme.html?role=piste|fronton|dmd).
// Le playfield mène la partie (son, partition,
// frappes) ; le fronton et le DMD reçoivent son état par le processus principal (rythme.ts).

/* global t */

const RYTHME = (() => {
  const params = new URLSearchParams(location.search);
  const role = params.get('role') || 'piste';
  document.documentElement.dataset.role = role;

  /** Couloirs, de gauche à droite : couleur et nom du bouton (gestes toujours écrits avec le vrai bouton). */
  const COULEURS = {
    start: [232, 241, 242],
    magnaG: [167, 123, 255],
    flipG: [139, 226, 58],
    flipD: [54, 201, 180],
    magnaD: [79, 141, 255],
    lancer: [255, 95, 200],
    nudge: [255, 226, 160],
  };
  const NOMS = {
    get start() { return 'Start'; }, // i18n-ignore : nom du bouton, le même partout
    get magnaG() { return t('MagnaSave G'); },
    get flipG() { return t('Flipper G'); },
    get flipD() { return t('Flipper D'); },
    get magnaD() { return t('MagnaSave D'); },
    get lancer() { return t('Lancer'); },
    get nudge() { return t('Nudge'); },
  };
  /** Boutons choisis par le joueur (rythme-boutons.ts) : leur nom remplace celui du bouton prévu. */
  const choisis = {};
  const nomme = (noms) => void Object.assign(choisis, noms || {});
  const nom = (bouton) => choisis[bouton] || NOMS[bouton];
  /** Ce qui lance l'Envolée, avec les vrais boutons. */
  function gesteEnvolee(lancerLibere) {
    if (choisis.nudge || (lancerLibere && choisis.lancer)) return lancerLibere ? t('{lancer} ou {nudge} : Envolée', { lancer: nom('lancer'), nudge: nom('nudge') }) : t('{nudge} : Envolée', { nudge: nom('nudge') });
    return lancerLibere ? t('Lancer ou nudge : Envolée') : t('Nudge : Envolée');
  }
  /** Boutons de la borne (buttons.ts) → rôle dans le jeu. */
  const BOUTONS = {
    leftFlipper: 'flipG',
    rightFlipper: 'flipD',
    leftMagna: 'magnaG',
    rightMagna: 'magnaD',
    start: 'start',
    plunger: 'lancer',
    exit: 'exit',
    nudgeLeft: 'nudge',
    nudgeRight: 'nudge',
    nudgeCenter: 'nudge',
  };
  /** Touches par défaut (buttons.ts), quand la page tourne seule (démonstration). */
  const TOUCHES_DEFAUT = {
    ShiftLeft: 'leftFlipper',
    ShiftRight: 'rightFlipper',
    ControlLeft: 'leftMagna',
    ControlRight: 'rightMagna',
    Digit1: 'start',
    Enter: 'plunger',
    Escape: 'exit',
    KeyZ: 'nudgeLeft',
    Slash: 'nudgeRight',
    Space: 'nudgeCenter',
  };
  const NIVEAUX = {
    get eveil() { return t('Éveil'); },
    get normal() { return t('Normal'); },
    get difficile() { return t('Difficile'); },
    get virtuose() { return t('Virtuose'); },
  };
  const JUGEMENTS = {
    get pile() { return t('Pile'); },
    get juste() { return t('Juste'); },
    get limite() { return t('Limite'); },
    get rate() { return t('Raté'); },
  };
  const RANGS = {
    get virtuose() { return t('Virtuose'); },
    get soliste() { return t('Soliste'); },
    get musicien() { return t('Musicien'); },
    get apprenti() { return t('Apprenti'); },
    get auditeur() { return t('Auditeur'); },
  };
  const NOM_DU_JEU = 'Diapason'; // i18n-ignore : nom propre du jeu

  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const melange = (a, b, x) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * x));

  /** Score lisible : espaces fines entre les milliers. */
  function nombre(n) {
    return Math.round(n).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR');
  }
  function duree(s) {
    if (!Number.isFinite(s) || s <= 0) return '';
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }
  function pourcent(x) {
    return `${(Math.round(x * 1000) / 10).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR')} %`;
  }

  /**
   * Canevas à la taille de son conteneur, en pixels de l'écran (plafonné : un écran 4K n'a pas besoin de
   * 4K de particules). Rend l'échelle : 1 unité = 1/1000 du petit côté.
   */
  function ajuste(canvas, plafond = 2400) {
    const r = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    // Le conteneur peut être tourné (data-rotation) : sa taille propre, pas sa boîte à l'écran.
    const w = canvas.parentElement.clientWidth || r.width;
    const h = canvas.parentElement.clientHeight || r.height;
    let k = dpr;
    if (Math.max(w, h) * k > plafond) k = plafond / Math.max(w, h);
    const W = Math.max(1, Math.round(w * k));
    const H = Math.max(1, Math.round(h * k));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    return { W, H, u: Math.min(W, H) / 1000 };
  }

  /** Pont vers le processus principal (rythme-preload.ts) ; sans lui (page seule), une démonstration muette. */
  const pont = window.cyberRythme || {
    init: async () => ({ rotation: 0, boutons: TOUCHES_DEFAUT, reglages: {}, morceaux: [] }),
    morceau: async () => ({ erreur: t('Morceau introuvable') }),
    ecrirePartition: () => {},
    ecrireReglages: () => {},
    etat: () => {},
    surEtat: () => {},
    surTouche: () => {},
    boutons: () => {},
    quitter: () => {},
  };

  /** Rotation du playfield couché (comme le front-end) : la scène pivote dans les dimensions du joueur. */
  function tourne(rotation) {
    document.documentElement.dataset.rotation = String(rotation || 0);
  }

  // Bruit de valeur lissé, pour les fils qui ondulent sans jamais battre la mesure.
  function bruit(x) {
    const i = Math.floor(x);
    const f = x - i;
    const h = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const u = f * f * (3 - 2 * f);
    return h(i) * (1 - u) + h(i + 1) * u;
  }

  /** Halo additif : un disque flou de couleur (sprite mis en cache par couleur). */
  const sprites = new Map();
  function halo(ctx, x, y, r, c, a) {
    if (r <= 0 || a <= 0) return;
    const cle = c.join(',');
    let s = sprites.get(cle);
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = 128;
      const g = s.getContext('2d');
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, rgba(c, 1));
      grad.addColorStop(0.18, rgba(c, 0.55));
      grad.addColorStop(0.45, rgba(c, 0.16));
      grad.addColorStop(1, rgba(c, 0));
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      sprites.set(cle, s);
    }
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(s, x - r, y - r, 2 * r, 2 * r);
    ctx.globalAlpha = 1;
  }

  return { role, params, COULEURS, NOMS, nomme, nom, gesteEnvolee, BOUTONS, TOUCHES_DEFAUT, NIVEAUX, JUGEMENTS, RANGS, NOM_DU_JEU, rgba, melange, nombre, duree, pourcent, ajuste, pont, tourne, bruit, halo };
})();
