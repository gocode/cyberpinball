// i18n-ignore-file : lignes de journal
// Couverture du chargement de VPX 10.9 (20/12/2026) : VPX y montre sa fenêtre de jeu dès qu'il charge la table
// et dessine son propre écran (logo « Visual pinball », barre « PREPARING »). Pour que le joueur voie celui de
// Cyber Pinball jusqu'à la table, la fenêtre du playfield de Cyber Pinball passe au premier plan permanent dès
// le lancement, puis se range juste sous VPX quand le journal dit que la table est dessinée (vpxloadhold.ts).
//
// Jamais l'inverse : une première version descendait la fenêtre de VPX sous celle de Cyber Pinball. Rendue à la
// fin du chargement, elle restait sous les fenêtres de Cyber Pinball (SetForegroundWindow sur une fenêtre déjà au
// premier plan ne la remonte pas) : la table tournait derrière le « PARTIE EN COURS », figée aux yeux du joueur
// (borne d'essai, 20/12/2026, journal des écrans). Ici, VPX n'est ni déplacé, ni réactivé, ni redimensionné.

import { coverAbovePlayer, coverReleaseMove, type VpxWindowLike } from '@cyberpinball/core';

/** Reconnaît la fenêtre de jeu de VPX (isVpxPlayWindow) : jamais une liste de titres. */
export type PlayerMatcher = (w: VpxWindowLike) => boolean;
import { listWindows, placeWindowBelow, setTopmost, type WindowInfo } from '@cyberpinball/win-displays';

/** Les appels de Windows de la couverture, remplaçables pour les essais. */
export interface CoverApi {
  /** Les fenêtres de premier niveau demandées, la plus haute d'abord. */
  list(filter: (w: WindowInfo) => boolean): WindowInfo[];
  setTopmost(w: WindowInfo, on: boolean): boolean;
  placeBelow(w: WindowInfo, after: WindowInfo): boolean;
}

export const realCoverApi: CoverApi = {
  list: (filter) => listWindows(filter),
  setTopmost,
  placeBelow: placeWindowBelow,
};

/** Combien de fois la couverture est remise sous VPX si, après coup, VPX n'est pas devant. */
export const COVER_VERIFY_TRIES = 3;
/** Délai entre la libération et la relecture de l'ordre des fenêtres. */
export const COVER_VERIFY_MS = 300;

export interface LoadCover {
  /** Passe la couverture au premier plan permanent. Faux si elle n'est pas à l'écran : rien n'est retenu. */
  start(): boolean;
  /** La couverture est-elle en place (démarrée, pas encore rendue) ? */
  readonly active: boolean;
  /** Instants vus où la couverture n'était pas devant VPX (remise devant à chaque fois). */
  readonly holes: number;
  /** Depuis quand elle est en place (ms epoch), 0 si jamais. */
  readonly since: number;
  /** À chaque tour de l'interrogation : remet la couverture devant si VPX l'a dépassée. */
  keep(isPlayer: PlayerMatcher): void;
  /** Rend la main : la couverture passe sous VPX (jamais l'inverse). */
  release(isPlayer: PlayerMatcher): string;
  /**
   * Relecture de l'ordre après la libération : VPX est-il devant la couverture ? Sinon, la couverture est remise
   * sous lui (jusqu'à COVER_VERIFY_TRIES fois). Renvoie le constat à journaliser, et si VPX doit être ramené au
   * premier plan (dernier recours, seulement si la couverture ne veut pas descendre).
   */
  verify(isPlayer: PlayerMatcher): { above: boolean; note: string; giveUp: boolean };
  /** La partie finit sans avoir été libérée : la couverture quitte le premier plan permanent. */
  cancel(): void;
}

export function createLoadCover(handle: bigint, log: (line: string) => void, api: CoverApi = realCoverApi): LoadCover {
  let active = false;
  let raised = 0;
  let tries = 0;
  let holes = 0;
  let since = 0;

  const find = (isPlayer: PlayerMatcher) => {
    const stack = api.list((w) => w.handle === handle || (w.visible && isPlayer(w)));
    const cover = stack.find((w) => w.handle === handle);
    const player = stack.find((w) => w.handle !== handle);
    return { stack, cover, player };
  };

  return {
    get active() {
      return active;
    },
    get holes() {
      return holes;
    },
    get since() {
      return since;
    },
    start() {
      const cover = api.list((w) => w.handle === handle)[0];
      if (!cover || !cover.visible || cover.minimized) return false;
      if (!api.setTopmost(cover, true)) return false;
      active = true;
      since = Date.now();
      return true;
    },
    keep(isPlayer) {
      if (!active) return;
      const { stack, cover, player } = find(isPlayer);
      if (!cover) {
        active = false;
        return;
      }
      const above = !player || coverAbovePlayer(stack, handle, player.handle);
      if (cover.topmost && above) return;
      api.setTopmost(cover, true);
      holes++;
      if (raised++ === 0) log(`Chargement de VPX : l'écran de Cyber Pinball est repassé devant la fenêtre de VPX (relevé ${raised}).`);
    },
    release(isPlayer) {
      const { cover, player } = find(isPlayer);
      active = false;
      tries = 0;
      if (!cover) return 'couverture disparue';
      const move = coverReleaseMove(player);
      if (move === 'below-player' && player) {
        api.placeBelow(cover, player);
        return 'rangée sous la fenêtre de VPX';
      }
      api.setTopmost(cover, false);
      return move === 'untop' ? 'premier plan permanent retiré (VPX y est aussi)' : 'premier plan permanent retiré';
    },
    verify(isPlayer) {
      const { stack, cover, player } = find(isPlayer);
      if (!cover || !player) return { above: true, note: 'rien à relever', giveUp: false };
      const coverFront = coverAbovePlayer(stack, handle, player.handle);
      if (!coverFront) return { above: true, note: 'la fenêtre de VPX est devant l\'écran de Cyber Pinball', giveUp: false };
      tries++;
      if (tries >= COVER_VERIFY_TRIES) return { above: false, note: `la couverture reste devant VPX après ${tries} essais`, giveUp: true };
      if (player.topmost) api.setTopmost(cover, false);
      else api.placeBelow(cover, player);
      return { above: false, note: `la couverture était encore devant VPX : remise dessous (essai ${tries})`, giveUp: false };
    },
    cancel() {
      if (!active) return;
      active = false;
      const cover = api.list((w) => w.handle === handle)[0];
      if (cover) api.setTopmost(cover, false);
    },
  };
}
