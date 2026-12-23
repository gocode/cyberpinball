// LED de la grille du fronton (grille-fronton.ts) : un vrai anneau ou une vraie matrice derrière chaque
// haut-parleur, pilotés comme les bandes de la borne. Partout, la scène propre au haut-parleur
// (retour d'essai, 22/12/2026 : au menu, les barres et les lignes du moteur des bandes « font très vieillot », et
// ses teintes voisines sortaient des couleurs de la table) : au menu, une lueur aux seules couleurs de la
// table choisie, qui s'ouvre en fondu à chaque table ; en partie, la scène (grillefronton-scene.ts : ondes, comètes, balayages, scintillements,
// en dégradés des couleurs de la table), nourrie par l'écoute de la partie (watchTapEvents :
// appels DOF du script, bobines de la ROM, sons, boutons), comme le fond FullDMD (fond-fulldmd-partie.ts).
// Aucune bande n'est nécessaire : ce sont des bandes virtuelles, dont chaque image part vers la fenêtre
// du fronton (app/renderer/grille-fronton.js), qui l'éclaire à travers les trous de la grille.

import { createGrilleMenuScene, createGrilleScene, grilleMenuPalette, grillePalette, type DofEventKind, type FrontGrilleLeds, type GrilleMenuScene, type LedAnimationSettings } from '@cyberpinball/core';
import { watchTapEvents, type DofTapDeps, type DofTapFile } from './dof-evenements-jeu';
import { LED_INTRO_PHASE, type LedAnimationContext } from './led-animations';

/** Une image par 1/30 s, comme les bandes. */
const FRAME_MS = 33;

/** Bandes virtuelles : 96 LED le long de l'anneau, une matrice de 24 × 18 derrière la grille (dégradés fins). */
export const GRILLE_LED_GRIDS: Record<Exclude<FrontGrilleLeds, 'none'>, { width: number; height: number }> = {
  ring: { width: 96, height: 1 },
  matrix: { width: 24, height: 18 },
};

/** Ce que reçoit la fenêtre du fronton : une image par haut-parleur, 3 octets par LED (ligne par ligne). */
export interface GrilleLedFrame {
  leds: Exclude<FrontGrilleLeds, 'none'>;
  width: number;
  height: number;
  left: Uint8Array;
  right: Uint8Array;
}

export interface GrilleLedsDeps {
  /** Réglages des animations des LED de la borne (style, vitesse, couleur) : la grille suit les mêmes. */
  settings(): LedAnimationSettings;
  /** Les LED voulues sur la grille ; undefined : grille masquée, sans LED, ou sans place. */
  wanted(): Exclude<FrontGrilleLeds, 'none'> | undefined;
  send(frame: GrilleLedFrame): void;
  now?: () => number;
  setInterval?: (run: () => void, ms: number) => unknown;
  clearInterval?: (id: unknown) => void;
}

export interface GrilleGameOptions {
  tap: Pick<DofTapFile, 'file'>;
  script: string | undefined;
  color?: string;
  colors?: readonly string[];
  /** La table (ROM ou nom) : chaque évènement y garde sa forme d'une partie à l'autre. */
  table?: string;
  /** Couleurs de la config DOF de la table par sorte d'évènement (#rrggbb, dofSetupKindColors). */
  eventColors?: Partial<Record<DofEventKind, string>>;
  watchButtons?: DofTapDeps['watchButtons'];
  plungerPull?: DofTapDeps['plungerPull'];
}

export interface GrilleLeds {
  /** Ce que montre le front-end (le même contexte que les bandes). */
  update(context: LedAnimationContext): void;
  /** La partie commence : la grille suit ses évènements jusqu'à stop(). */
  startGame(options: GrilleGameOptions): { stop(): void };
  /** Réglage de la grille changé (LED, forme) : relance ou arrête l'envoi. */
  refresh(): void;
  dispose(): void;
}

/** Fondu d'une table à l'autre. */
const MENU_FADE_MS = 700;

/** #rrggbb en couleur de la scène ; undefined si illisible. */
function hexRgb(hex: string): [number, number, number] | undefined {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : undefined;
}

/** Les couleurs DOF par évènement, pour la scène ; le noir (évènement éteint dans la config) ne compte pas. */
function sceneColors(colors: GrilleGameOptions['eventColors']): Partial<Record<DofEventKind, [number, number, number]>> {
  const out: Partial<Record<DofEventKind, [number, number, number]>> = {};
  for (const [kind, hex] of Object.entries(colors ?? {})) {
    const rgb = hex ? hexRgb(hex) : undefined;
    if (rgb && Math.max(...rgb) > 24) out[kind as DofEventKind] = rgb;
  }
  return out;
}

/** Le haut-parleur droit, en miroir du gauche : un balayage part du centre ou y revient des deux côtés. */

export function createGrilleLeds(deps: GrilleLedsDeps): GrilleLeds {
  const now = deps.now ?? (() => Date.now());
  const setTimer = deps.setInterval ?? ((run, ms) => setInterval(run, ms));
  const clearTimer = deps.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>));
  // Toujours allumée, à pleine luminosité : la grille n'a ni bande à ménager ni inactivité à respecter, et
  // la fenêtre du fronton règle elle-même l'éclat de ses LED.
  let seen: LedAnimationContext | undefined;
  /** Scène du menu, et la précédente le temps du fondu. */
  let menu: { scene: GrilleMenuScene; key: string; at: number } | undefined;
  let leaving: GrilleMenuScene | undefined;
  function menuScene(next: LedAnimationContext, t: number): boolean {
    const colors = next.palette ?? [];
    const key = `${next.phase === LED_INTRO_PHASE ? 'intro' : next.tableKey ?? ''}|${next.tint ?? ''}|${colors.join(',')}|${next.world ?? ''}`;
    if (menu?.key === key) return false;
    leaving = menu?.scene;
    // À la roue : la teinte de la table et ses nuances, l'animation de son monde (grillefronton-menu.ts).
    const scene = createGrilleMenuScene(grilleMenuPalette(next.tint, colors), { table: next.tableKey ?? 'menu', ...(next.world && next.phase !== LED_INTRO_PHASE ? { world: next.world } : {}) });
    menu = { scene, key, at: t };
    return true;
  }
  let game: { pull(t: number): void; render(side: 'left' | 'right', width: number, height: number, t: number): Uint8Array } | undefined;
  let timer: unknown;
  let disposed = false;

  function tick(): void {
    const leds = deps.wanted();
    if (!leds || disposed) return stop();
    const { width, height } = GRILLE_LED_GRIDS[leds];
    const t = now();
    if (game) {
      game.pull(t);
      deps.send({ leds, width, height, left: game.render('left', width, height, t), right: game.render('right', width, height, t) });
      return;
    }
    if (!menu) return;
    const grid = { width, height };
    const fade = Math.min(1, (t - menu.at) / MENU_FADE_MS);
    if (fade >= 1) leaving = undefined;
    const side = (s: 'left' | 'right'): Uint8Array => {
      const now = menu!.scene.render(s, grid, t);
      if (!leaving) return now;
      const before = leaving.render(s, grid, t);
      for (let i = 0; i < now.length; i++) now[i] = Math.round(before[i]! + (now[i]! - before[i]!) * fade);
      return now;
    };
    deps.send({ leds, width, height, left: side('left'), right: side('right') });
  }

  function stop(): void {
    if (timer === undefined) return;
    clearTimer(timer);
    timer = undefined;
  }

  function refresh(): void {
    if (disposed) return;
    if (!deps.wanted()) return stop();
    if (timer === undefined) timer = setTimer(tick, FRAME_MS);
  }

  return {
    update(next) {
      if (disposed) return;
      const previous = seen;
      seen = next;
      const t = now();
      const fresh = menuScene(next, t);
      if (next.phase === LED_INTRO_PHASE) {
        if (fresh || previous?.phase !== LED_INTRO_PHASE) menu!.scene.gesture('intro', t);
      } else if (fresh) {
        // Une autre table (ou le retour au menu) : sa lueur s'ouvre en fondu depuis le centre.
        menu!.scene.gesture('arrive', t);
      } else if (next.ficheKey !== previous?.ficheKey && next.ficheKey !== undefined) {
        menu!.scene.gesture('fiche', t);
      }
      refresh();
    },
    startGame(options) {
      const scene = createGrilleScene(grillePalette(options.color, options.colors), { table: options.table, colors: sceneColors(options.eventColors) });
      const events = watchTapEvents(options.tap, options.script, { fromEnd: false, watchButtons: options.watchButtons, plungerPull: options.plungerPull }, (c, on) =>
        on ? scene.trigger(c.kind, c.side, now()) : scene.release(c.kind, c.side, now()),
      );
      scene.trigger('game-start', 'center', now());
      const mine = {
        pull: (t: number) => events.pull(t),
        render: (side: 'left' | 'right', width: number, height: number, t: number) => scene.render(side, { width, height }, t),
      };
      game = mine;
      refresh();
      let stopped = false;
      return {
        stop() {
          if (stopped) return;
          stopped = true;
          events.stop();
          if (game === mine) game = undefined;
          refresh();
        },
      };
    },
    refresh,
    dispose() {
      disposed = true;
      stop();
    },
  };
}
