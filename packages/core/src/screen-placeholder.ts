// Tailles de remplissage : certains écrans annoncent dans leur EDID une taille qui n'est pas la leur.
// Les téléviseurs LG donnent 160 × 90 cm (72 pouces) quel que soit le modèle : les proportions
// collent à la définition, la diagonale reste dans les tailles courantes, et VPX cadrait les tables
// pour un écran de 72 pouces (rapports de joueurs, 12/2026). Elle compte comme « taille inconnue » :
// l'assistant demande la diagonale, et la synchronisation reprend ce qu'elle avait écrit d'après elle.

import type { EdidInfo } from './model';

export interface DeclaredSize {
  width: number;
  height: number;
}

/** Tailles de remplissage connues, en centimètres, côté le plus long en premier. */
const PLACEHOLDER_SIZES_CM: readonly DeclaredSize[] = [{ width: 160, height: 90 }];

/** Écart toléré, en centimètres : seule la valeur exacte est factice, un écran de 71,5 pouces reste le sien. */
const TOLERANCE_CM = 0.05;

export function isPlaceholderSize(size: DeclaredSize): boolean {
  const long = Math.max(size.width, size.height);
  const short = Math.min(size.width, size.height);
  return PLACEHOLDER_SIZES_CM.some((p) => Math.abs(long - p.width) < TOLERANCE_CM && Math.abs(short - p.height) < TOLERANCE_CM);
}

/** La taille de remplissage que cet EDID annonce (image en millimètres ou taille en centimètres), s'il en annonce une. */
export function edidPlaceholder(edid: EdidInfo | undefined): DeclaredSize | undefined {
  if (!edid) return undefined;
  const declared = [edid.imageMm && { width: edid.imageMm.width / 10, height: edid.imageMm.height / 10 }, { width: edid.widthCm, height: edid.heightCm }];
  return declared.find((size): size is DeclaredSize => Boolean(size) && isPlaceholderSize(size!));
}
