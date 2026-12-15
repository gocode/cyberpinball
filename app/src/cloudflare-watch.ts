// Vérification de Cloudflare dans la fenêtre « Récupérer » (packages/core/src/cloudflare.ts dit la
// cause démontrée le 15/12/2026 et la règle). Ici : chaque page principale de la vue visible est
// relue à sa réponse (en-tête cf-mitigated, quelle que soit la langue de la page) ; quand le défi
// revient CHALLENGE_STUCK_COUNT fois ou reste CHALLENGE_STUCK_MS sans passer, le bandeau propose
// d'ouvrir la page dans le navigateur de l'utilisateur, et le journal le note pour les rapports.
// Rien n'est cliqué ni résolu : le joueur coche la case lui-même.

import type { Session } from 'electron';
import { CHALLENGE_STUCK_MS, challengeLogLine, challengeStep, challengeStuck, isChallengeResponse, type ChallengeWatch } from '@cyberpinball/core';

export interface CloudflareWatchOptions {
  /** Identifiant de la page visible de la fenêtre ; undefined : fenêtre fermée. */
  visibleId(): number | undefined;
  /** Le défi boucle : le bandeau le dit (une fois par série). */
  stuck(): void;
  /** Le défi signalé a fini par passer. */
  passed(): void;
  log(line: string): void;
  now?(): number;
}

export function watchCloudflareChallenge(s: Session, opts: CloudflareWatchOptions) {
  const now = opts.now ?? Date.now;
  let watch: ChallengeWatch | undefined;
  let timer: NodeJS.Timeout | undefined;

  function check(): void {
    const at = now();
    if (!watch || watch.reported || opts.visibleId() === undefined || !challengeStuck(watch, at)) return;
    watch.reported = true;
    opts.log(challengeLogLine(watch, at));
    opts.stuck();
  }

  // Seul écouteur onCompleted de la session (Electron n'en garde qu'un par évènement) ; le bloqueur
  // de publicités tient onBeforeRequest et onHeadersReceived.
  s.webRequest.onCompleted({ urls: ['*://*/*'], types: ['mainFrame'] }, (details) => {
    const visible = opts.visibleId();
    if (visible === undefined || details.webContentsId !== visible) return;
    let host: string;
    try {
      host = new URL(details.url).hostname.replace(/^www\./i, '');
    } catch {
      return;
    }
    const before = watch;
    watch = challengeStep(watch, host, isChallengeResponse(details.responseHeaders), now());
    clearTimeout(timer);
    if (!watch) {
      if (before?.reported && before.host === host) {
        opts.log(`Navigateur intégré : la vérification de Cloudflare est finalement passée sur ${host}`); // i18n-ignore : journal
        opts.passed();
      }
      return;
    }
    check();
    if (!watch.reported) timer = setTimeout(check, Math.max(0, watch.since + CHALLENGE_STUCK_MS - now()));
  });

  return {
    /** Un défi est affiché sur la page visible (rien n'est injecté dans la page pendant ce temps). */
    pending: () => watch !== undefined,
    /** Fenêtre ouverte ou fermée : le suivi repart de zéro. */
    reset(): void {
      watch = undefined;
      clearTimeout(timer);
    },
  };
}
