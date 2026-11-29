// Navigation sans plantage. loadURL rejette sa promesse quand la page ne charge pas (pas de réseau,
// nom introuvable, navigation interrompue par une autre) et lève « Object has been destroyed »
// quand la vue a été fermée entre-temps. Laissées sans traitement, ces erreurs remontaient comme
// des plantages de l'application dans les rapports des joueurs (navigateur intégré, 28/11/2026).
// Toute navigation de app/src passe par ici ou traite elle-même l'échec (load-quietly.test.ts).

import { hostForLog } from './uncaught';

interface Loadable {
  isDestroyed(): boolean;
  loadURL(url: string, options?: Electron.LoadURLOptions): Promise<void>;
}

/** Charge l'adresse si la vue existe encore ; un échec est noté au journal, jamais levé. */
export function loadQuietly(target: Loadable, url: string, options?: Electron.LoadURLOptions): void {
  if (target.isDestroyed()) return;
  let pending: Promise<void>;
  try {
    pending = target.loadURL(url, options);
  } catch (error) {
    noteFailure(url, error);
    return;
  }
  pending.catch((error: unknown) => noteFailure(url, error));
}

function noteFailure(url: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  // Une navigation remplacée par une autre (clic, redirection, téléchargement) : normal.
  if (/ERR_ABORTED/.test(message)) return;
  // Electron cite l'adresse entière (« … loading 'https://…' ») : seul l'hôte va au journal.
  const reason = message.split('\n')[0]!.replace(/ loading '.*$/, '');
  console.warn(`Page non chargée (${hostForLog(url)}) : ${reason}`); // i18n-ignore : journal
}
