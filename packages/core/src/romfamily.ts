// Familles de ROM : un clone (xsandosa, tz_94h, mm_109c, jd_l1, hook_501…) ne contient que les
// puces qui le distinguent de son parent ; PinMAME cherche le reste dans le zip du parent (et
// du parent du parent, jusqu'aux BIOS). Sans la parente à côté, il refuse de démarrer
// (rapport de brentgl, 10/12/2026 : 29 tables reprises de PinUP Popper). La table des parentés
// (romclones.ts) vient de libpinmame ; ce module la lit.

import { PINMAME_FAMILIES } from './romclones';

let parents: Map<string, string> | undefined;

function parentTable(): Map<string, string> {
  if (!parents) {
    parents = new Map();
    for (const [parent, clones] of Object.entries(PINMAME_FAMILIES)) for (const clone of clones.split(',')) parents.set(clone.toLowerCase(), parent.toLowerCase());
  }
  return parents;
}

/** Parent direct de ce jeu de PinMAME ; undefined s'il n'est pas un clone (ou n'est pas connu). */
export function parentRomOf(rom: string): string | undefined {
  return parentTable().get(rom.toLowerCase());
}

/** Parent, puis parent du parent… (les noms en minuscules) ; vide si le jeu n'est pas un clone. */
export function romAncestors(rom: string): string[] {
  const chain: string[] = [];
  for (let next = parentRomOf(rom); next && !chain.includes(next) && chain.length < 8; next = parentRomOf(next)) chain.push(next);
  return chain;
}

/** Ancêtres de ce jeu dont `has` dit qu'ils manquent. */
export function missingAncestors(rom: string, has: (ancestor: string) => boolean): string[] {
  return romAncestors(rom).filter((a) => !has(a));
}
