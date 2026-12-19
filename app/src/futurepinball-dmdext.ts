// dmdext pour Future Pinball, posé au besoin (18/12/2026). Le calcul et la décision de licence sont dans
// packages/core/src/futurepinball-dmdext.ts ; ici, le téléchargement du composant « dmdext » (suivi dans la file
// des téléchargements, empreinte vérifiée) et la pose de ce qui manque à côté du jeu, avant la partie.
// Jamais bloquant : sans réseau ou sans place, la partie se lance quand même, et le journal dit pourquoi le DMD
// n'est pas recopié.

import * as path from 'node:path';
import {
  describeFuturePinballDmdStatus,
  DMDEXT_COMPONENT_ID,
  futurePinballDmdStatus,
  FUTURE_PINBALL_NAME,
  layoutOf,
  prepareFuturePinballDmdext,
  tLater,
  type DownloadManager,
  type FuturePinballInstall,
} from '@cyberpinball/core';
import { componentStatus, findComponent, installComponent, type Component, type InstalledComponent } from '@cyberpinball/installer';

export function dmdextComponent(): Component {
  return findComponent(DMDEXT_COMPONENT_ID);
}

/** Dossier de dmdext téléchargé par Cyber Pinball (celui de son exécutable), s'il est installé. */
export function installedDmdextDir(root: string, component: Component = dmdextComponent()): string | undefined {
  const status = componentStatus(root, component);
  return status.installed && status.executable ? path.dirname(status.executable) : undefined;
}

/** Essai sans opérateur : jamais de vrai téléchargement (comme futurepinball-install.ts). */
function refusedInAutopilot(): boolean {
  return Boolean(process.env.CYBERPINBALL_AUTOPILOT) && process.env.CYBERPINBALL_TELECHARGER_FP !== '1';
}

/** Après un échec de téléchargement, on ne réessaie pas à chaque partie : le jeu se lance sans attendre le réseau. */
const RETRY_AFTER_MS = 10 * 60_000;
let lastFailure = 0;

export interface EnsureDmdextOptions {
  /** La borne a un écran DMD : sinon rien n'est téléchargé ni posé (un PC de bureau n'en a pas l'usage). */
  wantsDmd: boolean;
  downloads?: DownloadManager | undefined;
  log: (line: string) => void;
  now?: () => number;
  /** Pour les essais : le téléchargement. */
  install?: (root: string, component: Component, onProgress?: (received: number, total: number) => void) => Promise<Pick<InstalledComponent, 'executable'>>;
}

/**
 * Avant une partie de Future Pinball sur une borne à écran DMD : dmdext téléchargé s'il manque (une fois),
 * puis son DmdDevice.ini et le FP Intercept posés à côté du jeu quand le DMD ne peut pas déjà être recopié.
 * Rend les dossiers de dmdext à chercher (futurePinballDmdMirror).
 */
export async function ensureFuturePinballDmdext(root: string, game: Pick<FuturePinballInstall, 'gameDir'>, opts: EnsureDmdextOptions): Promise<string[]> {
  if (!opts.wantsDmd) return [];
  const now = opts.now ?? Date.now;
  const component = dmdextComponent();
  let dir = installedDmdextDir(root, component);
  // Une installation qui a déjà son dmdext réglé n'est pas touchée.
  if (!dir) {
    const own = futurePinballDmdStatus(game);
    if (own.ok && own.intercept) return [];
    if (refusedInAutopilot()) {
      opts.log(`${FUTURE_PINBALL_NAME} : DMD : dmdext pas téléchargé pendant un essai sans opérateur.`); // i18n-ignore : journal
    } else if (now() - lastFailure < RETRY_AFTER_MS && lastFailure > 0) {
      opts.log(`${FUTURE_PINBALL_NAME} : DMD : dmdext n'a pas pu être téléchargé tout à l'heure ; nouvel essai plus tard.`); // i18n-ignore : journal
    } else {
      const archive = path.join(layoutOf(root).downloads, path.basename(new URL(component.url).pathname));
      const job = opts.downloads?.track({
        id: `dmdext-${component.version}`,
        kind: 'component',
        title: tLater('DMD Extensions (dmdext)'),
        source: { kind: 'http', label: new URL(component.url).hostname },
        files: [{ ref: component.url, name: path.basename(archive), bytes: component.size, dest: archive, part: `${archive}.part` }],
        back: { screen: 'downloads' },
        resumable: true,
      });
      opts.log(`${FUTURE_PINBALL_NAME} : DMD : téléchargement de dmdext ${component.version} (GPL-2.0, ${component.source}), pour recopier le DMD sur l'écran DMD.`); // i18n-ignore : journal
      try {
        const installed = await (opts.install ?? ((r, c, onProgress) => installComponent(r, c, onProgress)))(root, component, (received, total) => job?.progress(received, total));
        job?.done([{ index: 0, file: archive }]);
        dir = path.dirname(installed.executable);
        lastFailure = 0;
      } catch (error) {
        lastFailure = now();
        job?.fail('http', (error as Error).message);
        opts.log(`${FUTURE_PINBALL_NAME} : DMD : dmdext n'a pas pu être téléchargé (${(error as Error).message}) ; la partie se lance sans DMD recopié.`); // i18n-ignore : journal
      }
    }
  }
  const dirs = dir ? [dir] : [];
  if (dir) {
    const prepared = prepareFuturePinballDmdext(dir, game.gameDir);
    if (prepared.ini === 'written' || prepared.intercept === 'written') opts.log(`${FUTURE_PINBALL_NAME} : DMD : dmdext préparé pour ce jeu (DmdDevice.ini ${prepared.ini === 'written' ? 'posé' : 'déjà là'}, OpenGL32.dll ${prepared.intercept === 'written' ? 'posé à côté du jeu' : prepared.intercept === 'present' ? 'déjà là' : 'absent de l\'archive'}).`); // i18n-ignore : journal
    for (const error of prepared.errors) opts.log(`${FUTURE_PINBALL_NAME} : DMD : pas posé (${error}).`); // i18n-ignore : journal
  }
  const problem = describeFuturePinballDmdStatus(futurePinballDmdStatus(game, dirs));
  if (problem) opts.log(`${FUTURE_PINBALL_NAME} : ${problem}`); // i18n-ignore : journal
  return dirs;
}
