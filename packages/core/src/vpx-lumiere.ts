// Lumière des tables (retours de joueurs, décembre 2026 : « les tables sont plus sombres que dans PinUP Popper ou VPX ») :
// Cyber Pinball lance VPX avec -Ini sur son propre VPinballX.ini, parti des valeurs par défaut de VPX. Le niveau de
// lumière que le joueur imposait à toutes ses tables dans son VPX habituel (« Override Table Light Level » et
// « Day/Night », exposition, tonemapper) n'y était jamais : chaque table s'ouvrait avec la lumière prévue par son
// auteur, souvent bien plus sombre. Ni les correctifs de VPX ni les pré-réglages de qualité n'y sont pour rien (écart
// de luminance sous 1 % mesuré entre l'exécutable officiel, le corrigé et chaque mode).
// Ces réglages sont repris une fois par fichier, dans les seules clés que rien n'a encore réglées ici : ce que le
// joueur change ensuite dans Cyber Pinball (ou dans le menu de VPX en partie) reste à lui.

import { IniDocument } from './ini';
import { iniBool, type VpxSetting } from './vpx';

/**
 * Le niveau de lumière imposé à toutes les tables (Renderer::SceneLighting de VPX) : sans OverrideTableEmissionScale,
 * chaque table garde le sien et les autres clés ne comptent pas. Repris ensemble, ou pas du tout.
 */
const LIGHT_LEVEL_KEYS = ['OverrideTableEmissionScale', 'EmissionScale', 'DynamicDayNight', 'Latitude', 'Longitude'] as const;
/**
 * Image de toutes les tables, reprises une par une : exposition et tonemapper communs ([TableOverride], sous le .ini de
 * chaque table), exposition et tonemapper d'un écran HDR.
 */
const SINGLE_KEYS = [
  ['TableOverride', 'Exposure'],
  ['TableOverride', 'ToneMapper'],
  ['Player', 'HDRGlobalExposure'],
  ['Player', 'HDRDisableToneMapper'],
] as const;

/** Toutes les clés de lumière reprises (« Section », « Clé »). */
export const PLAYER_LIGHT_KEYS: readonly (readonly [string, string])[] = [...LIGHT_LEVEL_KEYS.map((key) => ['Player', key] as const), ...SINGLE_KEYS];

/**
 * Entrée de la mémoire des clés écrites (OwnedMemory) qui note la reprise faite pour ce fichier ; sa valeur dit d'où.
 * Jamais une clé du fichier : rien ne l'écrit dans VPinballX.ini.
 */
export const PLAYER_LIGHT_DONE = 'CyberPinball.PlayerLight';

/** Les réglages du VPX que le joueur utilise ailleurs : son VPinballX.ini, ou le registre avant VPX 10.8. */
export interface PlayerVpxSettings {
  /** Le fichier (ou la clé du registre) lu. */
  path: string;
  text: string;
}

export interface PlayerLightPlan {
  /** Ce qui s'écrit dans le VPinballX.ini de Cyber Pinball. */
  settings: VpxSetting[];
  /** La reprise à noter comme faite (sa source) ; undefined : rien n'a été regardé (déjà faite, ou pas de VPX du joueur). */
  done?: string;
}

const valueOf = (doc: IniDocument, section: string, key: string): string | undefined => doc.get(section, key)?.trim() || undefined;

/**
 * La lumière du joueur à reprendre dans `current` (le VPinballX.ini de Cyber Pinball) depuis `player`, une seule fois
 * (`done` : la reprise déjà faite). Une clé qui a une valeur ici n'est jamais touchée ; VPX écrit vide une clé laissée
 * à sa valeur par défaut, une valeur est donc un choix fait ici.
 */
export function planPlayerLight(current: IniDocument, player: PlayerVpxSettings | undefined, done: string | undefined): PlayerLightPlan {
  if (done !== undefined || !player) return { settings: [] };
  const theirs = IniDocument.parse(player.text);
  const settings: VpxSetting[] = [];
  const imposed = iniBool(valueOf(theirs, 'Player', 'OverrideTableEmissionScale')) === true;
  // Le niveau d'ici est déjà un choix : imposé ou non (OverrideTableEmissionScale), un Day/Night, l'heure du soleil.
  const chosenHere =
    valueOf(current, 'Player', 'OverrideTableEmissionScale') !== undefined ||
    valueOf(current, 'Player', 'EmissionScale') !== undefined ||
    iniBool(valueOf(current, 'Player', 'DynamicDayNight')) === true;
  if (imposed && !chosenHere) {
    for (const key of LIGHT_LEVEL_KEYS) {
      const value = valueOf(theirs, 'Player', key);
      if (value !== undefined && valueOf(current, 'Player', key) === undefined) settings.push({ section: 'Player', key, value });
    }
  }
  for (const [section, key] of SINGLE_KEYS) {
    const value = valueOf(theirs, section, key);
    if (value !== undefined && valueOf(current, section, key) === undefined) settings.push({ section, key, value });
  }
  return { settings, done: player.path };
}

/** Le fichier de réglages de VPX le plus récemment écrit parmi `files` (chemin, date d'écriture), hors de `exclude`. */
export function latestVpxSettingsFile(files: readonly { path: string; mtimeMs: number }[], exclude: readonly string[] = []): string | undefined {
  const norm = (p: string) => p.replace(/[\\/]+/g, '/').replace(/\/$/, '').toLowerCase();
  const excluded = exclude.map(norm);
  const kept = files.filter((f) => !excluded.some((dir) => norm(f.path) === dir || norm(f.path).startsWith(`${dir}/`)));
  // À égalité (copie de VPX 10.8.1, qui garde la date de l'original), le premier donné : le plus ancien emplacement.
  return kept.reduce<{ path: string; mtimeMs: number } | undefined>((best, f) => (!best || f.mtimeMs > best.mtimeMs ? f : best), undefined)?.path;
}
