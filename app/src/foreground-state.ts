// Qui tient le premier plan de Windows, vu des boutons du joystick et du démarrage.
//
// Au lancement (ouverture de session, relance par le bouton Start), Windows refuse souvent le
// premier plan à Cyber Pinball (verrou de premier plan) : il reste au bureau (« Program Manager »)
// ou à la barre des tâches. Electron n'a alors aucune fenêtre active, le clavier va au bureau, et
// un appui du joystick, remis seulement à la fenêtre active, était jeté sans rien dire
// (joystick-input.ts). Ce module dit à qui est le premier plan : à nous, au bureau (rien n'y est
// à voler), ou à une autre application (VPX, un navigateur : à laisser tranquille).
// Aucun import d'electron : testé seul (premier-plan-demarrage.test.ts).

import { foregroundWindow } from '@cyberpinball/win-displays';

/** Classes de fenêtre du bureau et de la barre des tâches : un premier plan que personne n'utilise. */
export const DESKTOP_CLASSES: readonly string[] = ['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd'];

/** Un premier plan relevé dans les mêmes délais : une seule lecture (les boutons tenus se répètent 30 fois par seconde). */
const CACHE_MS = 200;

export interface ForegroundHolder {
  /** `ours` : une fenêtre de Cyber Pinball ; `desktop` : bureau, barre des tâches ou rien ; `other` : une autre application ; `unknown` : lecture impossible. */
  kind: 'ours' | 'desktop' | 'other' | 'unknown';
  /** Pour le journal. */
  label: string;
}

/** Ce qu'il faut savoir d'une fenêtre pour la classer (WindowInfo de win-displays). */
export interface ForegroundWindowLike {
  pid: number;
  className: string;
  title: string;
}

/** À qui est le premier plan, d'après la fenêtre que Windows y tient (undefined : aucune). */
export function classifyForeground(front: ForegroundWindowLike | undefined, ownPid: number): ForegroundHolder {
  if (!front) return { kind: 'desktop', label: 'aucune fenêtre' }; // i18n-ignore : journal
  const label = `« ${front.title || front.className} » (${front.className}, ${front.pid})`;
  if (front.pid === ownPid) return { kind: 'ours', label };
  if (DESKTOP_CLASSES.includes(front.className)) return { kind: 'desktop', label };
  return { kind: 'other', label };
}

let cached: { at: number; holder: ForegroundHolder } | undefined;

/** Le premier plan de Windows en ce moment (`unknown` si l'API de Windows n'est pas lisible : rien n'est alors repris). */
export function foregroundHolder(): ForegroundHolder {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_MS) return cached.holder;
  let holder: ForegroundHolder;
  try {
    holder = classifyForeground(foregroundWindow(), process.pid);
  } catch {
    holder = { kind: 'unknown', label: 'illisible' }; // i18n-ignore : journal
  }
  cached = { at: now, holder };
  return holder;
}
