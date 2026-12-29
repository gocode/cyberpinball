// 3D stéréo restée allumée dans VPinballX.ini (ou dans le .ini de la table) : [Player] Stereo3D <> 0.
// Rapport du 20/12/2026 (VPX 10.9.0-7328) : Stereo3D = 1 (haut / bas) et Stereo3DEnabled vide, rendu en
// « render target 1920x540 » dans une fenêtre de 1920x1080 : la table s'affiche en deux bandeaux, et
// F10 ne l'éteint que pour la partie en cours. Ce n'est pas Cyber Pinball qui l'a posé : ses modes 3D
// (anaglyph.ts, nvidia3dvision.ts) passent leurs réglages à chaque partie, sans les laisser dans l'ini.
//
// VPX lit le mode dans Stereo3D seul (player.cpp : GetPlayer_Stereo3D) ; Stereo3DEnabled n'est qu'un
// interrupteur de séance (« currently unused », vpx-settings/10.9.0-7328.json). Les deux sont donc posés à
// 0 pour la partie, par la copie du .ini de la table (-TableIni), sans réécrire l'ini du joueur.

import { IniDocument } from './ini';
import type { VpxSetting } from './vpx';

/** Le mode stéréo que VPX lirait : celui du .ini de la table s'il en a un, sinon celui de VPinballX.ini. 0 : à plat. */
export function effectiveStereoMode(table: string, global: string): number {
  const read = (text: string) => {
    const raw = IniDocument.parse(text).get('Player', 'Stereo3D')?.trim();
    return raw ? Number(raw) : undefined;
  };
  const mode = read(table) ?? read(global);
  return mode !== undefined && Number.isFinite(mode) ? Math.trunc(mode) : 0;
}

/** Réglages qui mettent la partie à plat ; vide quand rien n'est allumé (aucune copie à faire). */
export function flatStereoGameSettings(table: string, global: string): VpxSetting[] {
  if (!effectiveStereoMode(table, global)) return [];
  return [
    { section: 'Player', key: 'Stereo3D', value: '0' },
    { section: 'Player', key: 'Stereo3DEnabled', value: '0' },
  ];
}
