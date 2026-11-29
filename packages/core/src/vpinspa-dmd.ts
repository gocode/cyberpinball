// DMD des tables Stern Spike (VPinSPA.Controller) : un clone de VPinMAME qui ouvre sa propre fenêtre
// DMD, en dehors de VPX. Le plugin ScoreView de VPX et le .ini de la table (dmdplace.ts) ne la
// touchent pas : elle lit sa place dans le registre, HKCU\Software\Freeware\Visual PinMame\<rom>
// (dmd_pos_x, dmd_pos_y, dmd_width, dmd_height en pixels du bureau virtuel, dmd_only, dmd_title,
// dmd_border). Ghostbusters LE se montrait au milieu du backglass quel que soit le réglage
// (28/11/2026). Même place que celle des autres tables, écrite ici avant le lancement.

import { dmdParkedRect, type DmdPlace } from './dmdplace';
import type { Cabinet, ObservedDisplay } from './model';
import { roleZone, zoneRect } from './zones';

/** Racine des réglages de VPinMAME et de ses clones, sous HKCU. */
export const PINMAME_REGISTRY = 'Software\\Freeware\\Visual PinMame';

/** Valeurs DWORD de la fenêtre DMD d'une ROM. */
export type SpaDmdValues = Record<'dmd_pos_x' | 'dmd_pos_y' | 'dmd_width' | 'dmd_height' | 'dmd_only' | 'dmd_title' | 'dmd_border', number>;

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
  return { dmd_pos_x: at.x, dmd_pos_y: at.y, dmd_width: at.width, dmd_height: at.height, dmd_only: 1, dmd_title: 0, dmd_border: 0 };
}
