// Ce qu'un VPinballX.ini ne peut pas emporter d'une version de VPX à l'autre.
//
// Le VPinballX.ini de la version d'essai (10.9) naît d'une copie de celui du VPX de Cyber Pinball (10.8.1) : ses réglages
// de joueur (sons, commandes, cadrage) valent partout, mais deux familles de clés sont propres à une version :
// - les écrans des fenêtres ([Player] PlayfieldDisplay, [Backglass] BackglassDisplay, [ScoreView] ScoreViewDisplay,
//   [Topper] TopperDisplay, [PlayerVR] PreviewDisplay…) : la 10.8.1-5436 les nomme « Nom », la 10.9 « Nom [x, y] »
//   (VpxDisplayIdFormat). Un « Nom » seul lu par la 10.9 ne désigne aucun écran : elle ouvre alors toutes les fenêtres
//   sur l'écran principal (essai de brentgl, issue 29 : fronton, DMD et topper sur l'écran du plateau) ;
// - l'activation des plugins ([Plugin.<nom>] Enable) : chaque version a les siens (la 10.9 retire B2SLegacy, renomme
//   ScoreView en Nixie, ajoute VPMU), et un Enable recopié active ou éteint un plugin que la version ne connaît pas.
// La synchronisation (sync.ts) réécrit ces clés au format et au plugin de la version qui va jouer : rien d'autre ne doit
// donc les lui laisser d'une autre version.
import { IniDocument } from './ini';

/** Un nom de clé d'écran de fenêtre : « Display » ou « …Display » (PlayfieldDisplay, ScoreViewDisplay, PreviewDisplay). */
export function isDisplayKey(key: string): boolean {
  return /(^|[a-z])Display$/.test(key);
}

/** Une clé qui n'a de sens que pour la version de VPX qui l'a écrite : écran d'une fenêtre, ou activation d'un plugin. */
export function isVersionBoundKey(section: string, key: string): boolean {
  return isDisplayKey(key) || (/^Plugin\./i.test(section) && /^Enable$/i.test(key));
}

/** Le texte d'un VPinballX.ini sans les clés propres à sa version de VPX (isVersionBoundKey) ; `removed` : « Section.Clé » retirées. */
export function withoutVersionBoundKeys(text: string): { text: string; removed: string[] } {
  const doc = IniDocument.parse(text);
  const removed: string[] = [];
  for (const e of doc.entries()) {
    if (!isVersionBoundKey(e.section, e.key)) continue;
    if (doc.remove(e.section, e.key)) removed.push(`${e.section}.${e.key}`);
  }
  return { text: removed.length ? doc.toString() : text, removed };
}
