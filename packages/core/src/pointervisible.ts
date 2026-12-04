// Pointeur visible pendant un pilotage à distance (téléphone, boutons de la borne). Sur une borne
// sans souris, Windows ne dessine pas le curseur : le pointeur bouge, les survols s'allument, mais on
// ne le voit pas. Le déplacement passe donc par une vraie entrée souris (win-displays) ; et si
// Windows ne le dessine toujours pas, Cyber Pinball dessine le sien (app/src/pointer-fallback.ts).
// Ici : la règle, sans Electron ni Windows.

/** État du curseur de Windows (GetCursorInfo) et présence d'une souris (SM_MOUSEPRESENT). */
export interface CursorStatus {
  /** « suppressed » : entrée au doigt ou au stylet ; « hidden » : compteur d'affichage négatif, curseur vide. */
  state: 'showing' | 'hidden' | 'suppressed';
  mousePresent: boolean;
  x: number;
  y: number;
}

/** Le curseur de Windows ne se voit pas : Cyber Pinball dessine le sien. */
export function needsDrawnPointer(status: Pick<CursorStatus, 'state' | 'mousePresent'>): boolean {
  return status.state !== 'showing' || !status.mousePresent;
}

/** Temps laissé à Windows pour traiter l'entrée souris avant le premier relevé. */
export const POINTER_SETTLE_MS = 150;
/** Cadence du suivi : le pointeur dessiné suit sans retard sensible. */
export const POINTER_FOLLOW_MS = 33;
/** Sans mouvement depuis ce délai, le suivi s'arrête et le pointeur dessiné s'efface. */
export const POINTER_REST_MS = 15_000;

export interface PointerFollow {
  x: number;
  y: number;
  movedAt: number;
  /** Dernière raison journalisée, pour n'écrire qu'aux changements. */
  reported?: string;
}

export function pointerFollowStart(x: number, y: number, now: number): PointerFollow {
  return { x, y, movedAt: now };
}

export interface PointerFollowResult {
  follow: PointerFollow;
  /** Où dessiner notre pointeur (pixels physiques) ; absent : rien à dessiner. */
  draw?: { x: number; y: number };
  /** Suivi terminé. */
  done: boolean;
  /** Ligne pour le journal, quand ce que fait Windows change. */
  log?: string;
}

export function pointerFollowStep(follow: PointerFollow, status: CursorStatus, now: number): PointerFollowResult {
  const moved = status.x !== follow.x || status.y !== follow.y;
  const next: PointerFollow = { ...follow, x: status.x, y: status.y, movedAt: moved ? now : follow.movedAt };
  const needed = needsDrawnPointer(status);
  const reason = needed ? `${status.state}, ${status.mousePresent ? 'souris détectée' : 'aucune souris détectée'}` : undefined; // i18n-ignore : journal
  let log: string | undefined;
  if (reason !== follow.reported) {
    if (reason) log = `Pointeur : Windows ne dessine pas le curseur (${reason}), pointeur de Cyber Pinball affiché`; // i18n-ignore : journal
    else log = 'Pointeur : le curseur de Windows est de nouveau dessiné'; // i18n-ignore : journal
    next.reported = reason;
  }
  const done = now - next.movedAt >= POINTER_REST_MS;
  return { follow: next, done, ...(needed && !done ? { draw: { x: status.x, y: status.y } } : {}), ...(log ? { log } : {}) };
}
