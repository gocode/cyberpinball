// Réglages de VPinballX.ini posés pour une seule partie, puis remis comme avant : seules les clés posées
// reprennent leur valeur d'avant (ou disparaissent si elles n'y étaient pas) ; le reste de ce que VPX a écrit
// pendant la partie (fenêtres, volumes…) est gardé. Utilisé pour les tables VPMU (plugin VPMU, PinMAME de VPX
// coupé) et pour le plugin DOF de VPX quand Cyber Pinball tient lui-même les contrôleurs (app/src/partie-ini.ts).

import { compareVersions } from './acquisition';
import { IniDocument } from './ini';

export interface GameIniSetting {
  section: string;
  key: string;
  value: string;
  /** Une valeur par défaut : posée seulement si la clé est absente ou vide, la valeur du joueur reste sinon. */
  unlessSet?: boolean;
}

/** Une clé posée pour la partie et sa valeur d'avant (null : la clé n'y était pas). */
export interface GameIniSaved {
  section: string;
  key: string;
  before: string | null;
}

/** L'ini de la partie et ce qu'il faudra remettre. Une clé posée deux fois garde sa première valeur d'avant. */
export function gameIniApplied(text: string, settings: readonly GameIniSetting[]): { text: string; saved: GameIniSaved[] } {
  const doc = IniDocument.parse(text);
  const saved: GameIniSaved[] = [];
  for (const s of settings) {
    if (s.unlessSet && (doc.get(s.section, s.key) ?? '').trim() !== '') continue;
    if (!saved.some((x) => sameKey(x, s))) saved.push({ section: s.section, key: s.key, before: doc.get(s.section, s.key) ?? null });
    doc.set(s.section, s.key, s.value);
  }
  return { text: doc.toString(), saved };
}

/** L'ini que VPX a laissé, les clés de la partie remises comme avant. */
export function gameIniRestored(text: string, saved: readonly GameIniSaved[]): string {
  const doc = IniDocument.parse(text);
  for (const s of saved) {
    if (s.before === null) doc.remove(s.section, s.key);
    else doc.set(s.section, s.key, s.before);
  }
  return doc.toString();
}

const sameKey = (a: { section: string; key: string }, b: { section: string; key: string }) =>
  a.section.toLowerCase() === b.section.toLowerCase() && a.key.toLowerCase() === b.key.toLowerCase();

/**
 * VPX 10.9 et plus : le plugin DOF démarre aussi pour le contrôleur B2S d'une table sans ROM (« New game started:
 * gameId=b2s::<nom> », The Matrix et Guardians VPMU sur la borne, 19-20/12/2026) et ouvre les contrôleurs de la borne,
 * sans pour autant recevoir les appels DOF du script. VPX 10.8 ne le démarre que pour une ROM PinMAME.
 */
export function vpxDofStartsWithoutRom(vpxVersion: string): boolean {
  return compareVersions(vpxVersion, '10.9') >= 0;
}

/**
 * Faut-il couper le plugin DOF de VPX pour cette partie ? Oui quand Cyber Pinball tient lui-même les contrôleurs
 * d'une table sans ROM (relais des appels DOF du script, ou effets sans ROM) sur un VPX dont le plugin démarrerait
 * quand même : deux libdof ouvriraient les mêmes ports (Teensy en COM : un seul à la fois), au premier arrivé.
 * Jamais pour une table à ROM : c'est alors le plugin qui pilote les LED d'après la ROM.
 */
export function dofPluginCut(o: { vpxVersion: string; hasRom: boolean; engineHoldsLeds: boolean }): boolean {
  return o.engineHoldsLeds && !o.hasRom && vpxDofStartsWithoutRom(o.vpxVersion);
}

export const DOF_PLUGIN_OFF: GameIniSetting = { section: 'Plugin.DOF', key: 'Enable', value: '0' };
