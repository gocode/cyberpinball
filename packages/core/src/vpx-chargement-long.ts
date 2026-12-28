// Chargement de VPX plus long que le délai normal. Rapport du 20/12/2026 (Fish Tales, disque lent, textures
// de 8192 pixels réduites une à une) : VPX écrivait encore son journal quand Cyber Pinball l'a fermé, à 90 s,
// à chaque essai ; la table n'était donc jamais jouable. Le délai ne vaut plus que pour un VPX muet.

import { vpxLogLineTime } from './vpxshutdown';

/** Silence du journal, le délai normal passé, au-delà duquel VPX est jugé arrêté (le plus long relevé dans un chargement qui avançait : 51 s). */
export const VPX_LOAD_SILENCE_MS = 60_000;
/** Durée de chargement jamais dépassée, même si le journal avance encore. */
export const VPX_LOAD_MAX_MS = 300_000;

/** Depuis combien de temps (ms) VPX n'a rien écrit ; undefined si son journal n'a aucune ligne datée de ce lancement. */
export function vpxLogSilenceMs(tail: string, now: number, since: number): number | undefined {
  const lines = tail.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const at = vpxLogLineTime(lines[i]!);
    if (at === undefined) continue;
    return at >= since - 1000 ? Math.max(0, now - at) : undefined;
  }
  return undefined;
}

/** Le chargement est-il à arrêter ? `silenceMs` : voir vpxLogSilenceMs. */
export function vpxLoadExpired(elapsedMs: number, timeoutMs: number, silenceMs: number | undefined): boolean {
  if (elapsedMs <= timeoutMs) return false;
  if (silenceMs === undefined || silenceMs > VPX_LOAD_SILENCE_MS) return true;
  return elapsedMs > Math.max(timeoutMs, VPX_LOAD_MAX_MS);
}
