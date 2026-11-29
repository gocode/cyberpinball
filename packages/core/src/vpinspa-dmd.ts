// DMD des tables Stern Spike (VPinSPA.Controller) : un clone de VPinMAME qui ouvre sa propre fenêtre
// DMD, en dehors de VPX. Le plugin ScoreView de VPX et le .ini de la table (dmdplace.ts) ne la
// touchent pas : elle lit sa place dans le registre, HKCU\Software\Freeware\Visual PinMame\<rom>
// (dmd_pos_x, dmd_pos_y, dmd_width, dmd_height en pixels du bureau virtuel, dmd_only, dmd_title,
// dmd_border, dmd_doublesize). Ghostbusters LE se montrait au milieu du backglass quel que soit le réglage
// (28/11/2026). Même place que celle des autres tables, écrite ici avant le lancement.

import { dmdParkedRect, type DmdPlace } from './dmdplace';
import type { Cabinet, ObservedDisplay } from './model';
import { roleZone, zoneRect } from './zones';

/** Racine des réglages de VPinMAME et de ses clones, sous HKCU. */
export const PINMAME_REGISTRY = 'Software\\Freeware\\Visual PinMame';

/** Valeurs DWORD de la fenêtre DMD d'une ROM. */
export type SpaDmdValues = Record<'dmd_pos_x' | 'dmd_pos_y' | 'dmd_width' | 'dmd_height' | 'dmd_only' | 'dmd_title' | 'dmd_border' | 'dmd_doublesize', number>;

/** Clé de registre des réglages d'une ROM (sans HKCU). */
export function spaRegistryKey(rom: string): string {
  return `${PINMAME_REGISTRY}\\${rom}`;
}

/** Un nom de ROM sûr pour une clé de registre (pas de séparateur, pas de caractère de contrôle). */
export function validRomName(rom: string | undefined): rom is string {
  return !!rom && /^[A-Za-z0-9_.-]{1,64}$/.test(rom);
}

/**
 * La place du DMD pour la fenêtre de VPinSPA : celle enregistrée pour la table, sinon celle de la
 * zone DMD de la configuration (disposition générale), comme les tables VPX ordinaires.
 * Masqué : la fenêtre est rangée hors des écrans (dmdParkedRect), elle existe quand même.
 * undefined : aucun écran pour le DMD, le registre reste tel quel.
 */
export function spaDmdValues(
  place: DmdPlace | undefined,
  cabinet: Pick<Cabinet, 'roles' | 'zones'>,
  displays: { fingerprint: string; display: ObservedDisplay }[],
): SpaDmdValues | undefined {
  const target = place ?? (cabinet.roles.dmd ? { screen: cabinet.roles.dmd, zone: roleZone(cabinet as Cabinet, 'dmd'), hidden: false } : undefined);
  if (!target) return undefined;
  const screen = displays.find((d) => d.fingerprint === target.screen)?.display;
  if (!screen) return undefined;
  const rect = zoneRect(target.zone, screen.bounds);
  const desktop = { x: screen.bounds.x + rect.x, y: screen.bounds.y + rect.y, width: rect.width, height: rect.height };
  const at = target.hidden ? dmdParkedRect(displays.map((d) => d.display.bounds), desktop) : desktop;
  // dmd_doublesize=1 (réglage laissé par un autre front-end ou par VPinMAME) double la fenêtre : la
  // largeur et la hauteur écrites ici ne seraient plus respectées et le DMD déborderait de son écran.
  return { dmd_pos_x: at.x, dmd_pos_y: at.y, dmd_width: at.width, dmd_height: at.height, dmd_only: 1, dmd_title: 0, dmd_border: 0, dmd_doublesize: 0 };
}

/** Fenêtre de VPX qui dessine son DMD (plugin ScoreView, VPX 10.8). */
export const VPX_SCORE_VIEW_TITLE = 'Visual Pinball Score View';
/** Fenêtre du DMD virtuel de dmdext (DmdDevice.dll, chargé aussi par VPinSPA). */
export const DMDEXT_VIRTUAL_DMD_TITLE = 'Virtual DMD';

/**
 * Un seul DMD pour une table VPinSPA : la fenêtre du contrôleur (classe MAME), placée par le registre
 * (spaDmdValues), est le DMD. Les autres fenêtres qui en montrent un sont de trop : le ScoreView de
 * VPX (ce processus `vpxPid`) et le DMD virtuel de dmdext, que VPinSPA ouvre là où DmdDevice.ini le
 * place. Ghostbusters LE, borne réelle le 29/11/2026 : trois DMD à l'écran, dont un sur le fronton.
 * Rend celles encore visibles sur un écran, à ranger hors des écrans (rangées : plus rien à faire).
 */
export function spaExtraDmdWindows<W extends { pid: number; title: string; visible: boolean; rect: { x: number; y: number; width: number; height: number } }>(
  windows: readonly W[],
  vpxPid: number,
  desktop: readonly { x: number; y: number; width: number; height: number }[],
): W[] {
  const onScreen = (r: W['rect']) => r.width > 0 && r.height > 0 && desktop.some((d) => r.x < d.x + d.width && r.x + r.width > d.x && r.y < d.y + d.height && r.y + r.height > d.y);
  return windows.filter((w) => w.visible && onScreen(w.rect) && ((w.pid === vpxPid && w.title === VPX_SCORE_VIEW_TITLE) || w.title === DMDEXT_VIRTUAL_DMD_TITLE));
}
