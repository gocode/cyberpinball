// DMD virtuel de dmdext (fenêtre « Virtual DMD » de DmdDevice64.dll) pendant une partie de VPX : posé sur l'écran
// DMD de la borne quand la place héritée de DmdDevice.ini (PinUP Popper : l'ancienne disposition des écrans) le
// laisse ailleurs. Cas réel : PinCab du 09/12/2026, Stranger Things avec une copie gérée de VPX 10.7.4,
// [virtualdmd] left = 5828, top = 322 (le DMD de Windows était alors en 5760) ; le DMD s'ouvrait sur le fronton.
// Même classe que Pinball FX (futurepinball-play.ts, placeVirtualDmd), pour tout jeu qui charge dmdext.
//
// Garanties (virtual-dmd-placement.test.ts) :
// - aucun fichier n'est écrit (ni DmdDevice.ini, ni le registre de VPinMAME) : seule la fenêtre bouge ;
// - une fenêtre déjà sur l'écran DMD ne bouge pas (dmdMirrorPlacement) ; sans écran DMD déclaré, rien ne bouge ;
// - une fenêtre déjà ouverte avant la partie n'est jamais touchée ;
// - le choix du joueur l'emporte : place réglée en partie (menu, VPX classique), DMD masqué, table VPinSPA ;
//   avec le VPX de Cyber Pinball, une place enregistrée pour la table laisse la fenêtre de dmdext où elle est ;
// - pas de bataille avec un jeu qui reprendrait sa place : au plus MAX_MOVES déplacements ;
// - le suivi s'arrête à la fin de la partie.

import {
  dmdKindOf,
  dmdMirrorPlacement,
  dmdParkedRect,
  dmdPlaceOf,
  dmdWindowHidden,
  dressRecord,
  matchScreens,
  readDmdPlaces,
  readInfo,
  zoneRect,
  type CabinetConfiguration,
  type DmdPlace,
  type ObservedDisplay,
  type Rect,
  type TableEntry,
} from '@cyberpinball/core';
import { listWindows, setWindowBounds, type WindowInfo } from '@cyberpinball/win-displays';

/** Titre de la fenêtre du DMD virtuel de dmdext. */
export const VIRTUAL_DMD_TITLE = 'Virtual DMD';
/** Déplacements au plus par partie : un jeu qui reprendrait sa place à chaque fois ne se bat pas avec nous. */
export const MAX_MOVES = 40;
/** Écart toléré (pixels) entre la place voulue et celle de la fenêtre. */
const TOLERANCE = 2;

const fmt = (r: Rect) => `${r.width} × ${r.height} en ${r.x}, ${r.y}`; // i18n-ignore : journal

const near = (a: Rect, b: Rect) => Math.abs(a.x - b.x) <= TOLERANCE && Math.abs(a.y - b.y) <= TOLERANCE && Math.abs(a.width - b.width) <= TOLERANCE && Math.abs(a.height - b.height) <= TOLERANCE;

/** Place réglée par le joueur pour la table, en pixels du bureau ; `hidden` : DMD masqué. */
export interface PlayerDmdPlace {
  rect: Rect;
  hidden: boolean;
}

/** Ce que le suivi sait de la partie, relu à chaque relevé (le joueur peut régler sa place en cours de partie). */
export interface VirtualDmdPlan {
  /** Écran du rôle DMD de la borne, tel qu'il est maintenant ; undefined : pas d'écran DMD déclaré. */
  screen: Rect | undefined;
  /** Cadre du DMD dans l'écran FullDMD de la table (relatif à l'écran DMD), s'il y en a un. */
  frame?: Rect;
  /** Place réglée par le joueur dans Cyber Pinball (menu en partie, VPX classique seulement). */
  player?: PlayerDmdPlace;
  /** Écrans du bureau : où ranger un DMD masqué. */
  desktop: Rect[];
  /** Raison de ne toucher à rien (choix du joueur, table VPinSPA). */
  skip?: string;
}

/**
 * Où poser la fenêtre `window` : undefined quand elle reste où elle est. Calcul pur.
 * - place du joueur : masquée, rangée hors des écrans ; sinon à sa place (une fois : la fenêtre se règle ensuite au menu) ;
 * - sinon, hors de l'écran DMD : dans le cadre du FullDMD de la table, ou centrée sur l'écran (dmdMirrorPlacement).
 */
export function virtualDmdTarget(window: Rect, plan: VirtualDmdPlan): { to: Rect; why: 'player' | 'hidden' | 'screen' | 'frame' } | undefined {
  if (plan.skip) return undefined;
  if (plan.player) {
    if (plan.player.hidden) return dmdWindowHidden(plan.desktop, window) ? undefined : { to: dmdParkedRect(plan.desktop, window), why: 'hidden' };
    return near(window, plan.player.rect) ? undefined : { to: plan.player.rect, why: 'player' };
  }
  const to = dmdMirrorPlacement(window, plan.screen);
  if (!to || !plan.screen) return undefined;
  if (plan.frame) {
    const frame = { x: plan.screen.x + plan.frame.x, y: plan.screen.y + plan.frame.y, width: plan.frame.width, height: plan.frame.height };
    const inside = frame.x >= plan.screen.x && frame.y >= plan.screen.y && frame.x + frame.width <= plan.screen.x + plan.screen.width && frame.y + frame.height <= plan.screen.y + plan.screen.height;
    if (inside && frame.width > 0 && frame.height > 0) return { to: frame, why: 'frame' };
  }
  return { to, why: 'screen' };
}

/** Place du joueur pour la table dans cette configuration, en pixels du bureau ; undefined : aucune (ou son écran absent). */
export function playerDmdPlace(place: DmdPlace | undefined, cabinet: CabinetConfiguration, displays: ObservedDisplay[]): PlayerDmdPlace | undefined {
  if (!place) return undefined;
  const display = matchScreens(cabinet.screens, displays).matched.get(place.screen);
  if (!display) return undefined;
  const r = zoneRect(place.zone, display.bounds);
  return { rect: { x: display.bounds.x + r.x, y: display.bounds.y + r.y, width: r.width, height: r.height }, hidden: Boolean(place.hidden) };
}

export interface VirtualDmdOptions {
  label: string;
  table: Pick<TableEntry, 'id' | 'infoFile'>;
  /** Configuration de la borne ; undefined : rien ne bouge (borne non reconnue). */
  cabinet: CabinetConfiguration | undefined;
  dataDir: string;
  displays: () => ObservedDisplay[];
  /** Écran du rôle DMD (rect du bureau), relu à chaque relevé. */
  dmdScreen: () => Rect | undefined;
  /** VPX classique (copie gérée de 10.6 ou 10.7) : le menu en partie règle la fenêtre de dmdext, la place du joueur s'y applique. */
  classic: boolean;
  /** Table Stern Spike (VPinSPA) : un seul DMD, celui du contrôleur ; dmdext est rangé ailleurs (in-game-menu.ts). */
  spa?: boolean;
  /** Le menu en partie est ouvert : le joueur règle la fenêtre, on n'y touche pas. */
  paused?: () => boolean;
  log: (line: string) => void;
  /** Essais : fenêtres, déplacement et fichiers simulés. */
  windows?: () => WindowInfo[];
  setBounds?: (w: WindowInfo, r: Rect) => boolean;
  place?: () => DmdPlace | undefined;
  playerOf?: (place: DmdPlace | undefined) => PlayerDmdPlace | undefined;
  frame?: () => Rect | undefined;
  maxMoves?: number;
}

/** Un relevé du suivi : rend le tick à appeler à chaque seconde. Les fenêtres présentes à l'appel ne sont jamais touchées. */
export function virtualDmdPlacement(options: VirtualDmdOptions): () => void {
  const windows = options.windows ?? (() => listWindows((w) => w.visible));
  const setBounds = options.setBounds ?? setWindowBounds;
  const max = options.maxMoves ?? MAX_MOVES;
  const before = new Set(windows().filter((w) => w.title === VIRTUAL_DMD_TITLE).map((w) => w.handle));
  /** Fenêtres déjà posées à la place du joueur : réglée ensuite au menu, elle n'est plus reprise. */
  const applied = new Set<bigint>();
  let moves = 0;
  let gaveUp = false;

  return () => {
    if (!options.cabinet || options.paused?.()) return;
    const found = windows().find((w) => w.visible && w.title === VIRTUAL_DMD_TITLE && w.rect.width > 0 && w.rect.height > 0 && !before.has(w.handle));
    if (!found) return;
    if (moves >= max) {
      if (!gaveUp) options.log(`${options.label} : le DMD virtuel de dmdext est remis ailleurs par le jeu ; je ne le déplace plus (${max} déplacements).`); // i18n-ignore : journal
      gaveUp = true;
      return;
    }
    const placeOf = options.place ?? (() => dmdPlaceOf(readDmdPlaces(options.dataDir), options.cabinet!.id, options.table.id));
    const chosen = placeOf();
    const player = options.classic ? (options.playerOf ?? ((p: DmdPlace | undefined) => playerDmdPlace(p, options.cabinet!, options.displays())))(chosen) : undefined;
    // Avec le VPX de Cyber Pinball, la place enregistrée est celle de la fenêtre ScoreView de VPX : le DMD de dmdext y reste (choix du joueur).
    const skip = options.spa ? 'VPinSPA' : !options.classic && chosen ? 'place enregistrée' : player && applied.has(found.handle) ? 'déjà posé' : undefined; // i18n-ignore : journal
    const screen = options.dmdScreen();
    const frameRelative = options.cabinet && dmdKindOf(options.cabinet) === 'fulldmd' ? (options.frame ?? (() => dressRecord(readInfo(options.table.infoFile))))() : undefined;
    const move = virtualDmdTarget(found.rect, { screen, ...(frameRelative && { frame: frameRelative }), ...(player && { player }), desktop: options.displays().map((d) => d.bounds), ...(skip && { skip }) });
    if (player) applied.add(found.handle);
    if (!move) return;
    if (!setBounds(found, move.to)) return;
    moves++;
    const what = { player: 'à la place réglée pour la table', hidden: 'rangé hors des écrans (DMD masqué pour la table)', frame: "dans le cadre du FullDMD de la table, sur l'écran DMD", screen: "sur l'écran DMD" }[move.why]; // i18n-ignore : journal
    options.log(`${options.label} : DMD virtuel de dmdext ${what} (${fmt(move.to)}), il s'ouvrait en ${fmt(found.rect)} ; DmdDevice.ini n'est pas modifié.`); // i18n-ignore : journal
  };
}

/** À lancer au début d'une partie : un relevé par seconde. Rend l'arrêt du suivi. */
export function watchVirtualDmdPlacement(options: VirtualDmdOptions): () => void {
  const tick = virtualDmdPlacement(options);
  const timer = setInterval(tick, 1000);
  timer.unref?.();
  return () => clearInterval(timer);
}
