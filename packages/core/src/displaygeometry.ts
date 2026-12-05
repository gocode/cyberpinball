// Géométrie des écrans sur le bureau : taille de l'image après rotation, incohérences détectables,
// réparation des modèles enregistrés avec une largeur et une hauteur échangées.
//
// Cas d'origine (rapports de joueurs, décembre 2026, deux bornes, NVIDIA et AMD) : playfield 4K
// tourné d'un quart de tour dans Windows. QueryDisplayConfig donnait la définition d'avant rotation
// (3840 × 2160) avec des positions d'après rotation (écran voisin en x = 2160) : la fenêtre de
// Pinball FX était reposée en paysage, débordant sur les écrans voisins, celle du playfield « ne
// couvrait pas son écran », et le cadrage de VPX était calculé pour une image en paysage.

import type { CabinetSet } from './configurations';
import { describeDisplay } from './fingerprint';
import { rotatedDisplay, rotationDelta } from './layout';
import { matchScreens } from './match';
import type { ObservedDisplay, PhysicalScreen } from './model';

type Bounds = ObservedDisplay['bounds'];

/**
 * Rectangle d'un écran sur le bureau : la place donnée par la configuration d'affichage, la taille
 * donnée par le mode en cours de Windows (`current`, DEVMODE), qui est celle de l'image après
 * rotation. Sans mode lisible, la taille de la configuration est gardée.
 */
export function desktopBounds(source: Bounds, current: { width: number; height: number } | undefined): Bounds {
  if (!current || current.width <= 0 || current.height <= 0) return { ...source };
  return { ...source, width: current.width, height: current.height };
}

const sameRect = (a: Bounds, b: Bounds) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const intersect = (a: Bounds, b: Bounds) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const shape = (b: Bounds) => `${b.width} × ${b.height} en ${b.x}, ${b.y}`; // i18n-ignore : journal

/**
 * Ce qui ne peut pas être vrai dans une liste d'écrans, une ligne par constat (journal) : deux écrans
 * qui se chevauchent sans être dupliqués (même rectangle), ou un écran tourné d'un quart de tour dont
 * l'image garde le sens de sa dalle (taille physique de l'EDID). Liste vide : rien à signaler.
 */
export function displayGeometryProblems(displays: readonly ObservedDisplay[]): string[] {
  const problems: string[] = [];
  displays.forEach((a, i) => {
    for (const b of displays.slice(i + 1)) {
      if (intersect(a.bounds, b.bounds) && !sameRect(a.bounds, b.bounds)) {
        problems.push(`les écrans ${a.gdiName} (${shape(a.bounds)}) et ${b.gdiName} (${shape(b.bounds)}) se chevauchent`); // i18n-ignore : journal
      }
    }
    const panel = a.edid?.imageMm;
    if (a.rotation % 180 === 0 || !panel || panel.width <= 0 || panel.height <= 0 || panel.width === panel.height) return;
    if (a.bounds.width !== a.bounds.height && panel.width > panel.height === a.bounds.width > a.bounds.height) {
      problems.push(`l'écran ${a.gdiName} est tourné de ${a.rotation}° mais son image (${a.bounds.width} × ${a.bounds.height}) garde le sens de sa dalle (${panel.width} × ${panel.height} mm)`); // i18n-ignore : journal
    }
  });
  return problems;
}

/** L'écran enregistré porte-t-il la taille d'avant rotation, d'après le même écran observé aujourd'hui ? */
function transposed(screen: PhysicalScreen, observed: ObservedDisplay): boolean {
  const saved = screen.lastSeen;
  if (!saved || saved.rotation % 180 === 0) return false;
  const expected = rotatedDisplay(observed, rotationDelta(saved.rotation, observed.rotation)).bounds;
  return expected.width !== expected.height && screen.widthPx === expected.height && screen.heightPx === expected.width;
}

function turnedBack(screen: PhysicalScreen): PhysicalScreen {
  const seen = screen.lastSeen!;
  const lastSeen = { ...seen, bounds: { ...seen.bounds, width: screen.heightPx, height: screen.widthPx } };
  const label = screen.label === describeDisplay(seen) ? describeDisplay(lastSeen) : screen.label;
  return { ...screen, label, widthPx: screen.heightPx, heightPx: screen.widthPx, lastSeen };
}

/**
 * Remet à l'endroit la taille des écrans enregistrés tournés d'un quart de tour avec la définition
 * d'avant rotation (voir l'en-tête), dans toutes les configurations. `observed` doit venir d'une
 * lecture juste (desktopBounds) ; un écran absent, ou dont la définition a changé, reste tel quel.
 * Empreintes, zones (fractions de l'image) et bord des flippers ne changent pas. undefined : rien à
 * réparer.
 */
export function repairScreenGeometry(set: CabinetSet, observed: ObservedDisplay[]): { set: CabinetSet; repaired: string[] } | undefined {
  const repaired: string[] = [];
  const configurations = set.configurations.map((configuration) => {
    const { matched } = matchScreens(configuration.screens, observed);
    let changed = false;
    const screens = configuration.screens.map((screen) => {
      const now = matched.get(screen.fingerprint);
      if (!now || !transposed(screen, now)) return screen;
      changed = true;
      const fixed = turnedBack(screen);
      repaired.push(`« ${configuration.name} » : ${screen.label} → ${fixed.widthPx} × ${fixed.heightPx} (rotation ${screen.lastSeen!.rotation}°)`); // i18n-ignore : journal
      return fixed;
    });
    return changed ? { ...configuration, screens } : configuration;
  });
  return repaired.length ? { set: { ...set, configurations }, repaired } : undefined;
}
