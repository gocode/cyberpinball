// Vérification de Cloudflare et cases CAPTCHA dans la fenêtre « Récupérer » (packages/core/src/cloudflare.ts
// dit la cause démontrée le 15/12/2026 et la règle ; captcha.ts, celle du 19/12/2026).
//
// Cloudflare : chaque page principale de la vue visible est relue à sa réponse (en-tête cf-mitigated,
// quelle que soit la langue de la page) ; quand le défi revient CHALLENGE_STUCK_COUNT fois ou reste
// CHALLENGE_STUCK_MS sans passer, le bandeau propose d'ouvrir la page dans le navigateur de
// l'utilisateur, et le journal le note pour les rapports.
// reCAPTCHA et hCaptcha : le cadre de la case s'affiche dans une page du site ; la première case vue sur un
// site est notée au journal, et une case qui reste ou revient (même règle) fait proposer la même sortie.
// Rien n'est cliqué ni résolu : le joueur coche la case lui-même.

import type { Session } from 'electron';
import {
  CAPTCHA_GONE_MS,
  CHALLENGE_STUCK_MS,
  captchaLogLine,
  captchaPageLoaded,
  captchaSeenLine,
  captchaStuck,
  captchaStuckText,
  captchaWidgetSeen,
  challengeLogLine,
  challengeStep,
  challengeStuck,
  challengeStuckText,
  isCaptchaWidgetUrl,
  isChallengeResponse,
  type CaptchaWatch,
  type ChallengeWatch,
} from '@cyberpinball/core';

export interface CloudflareWatchOptions {
  /** Identifiant de la page visible de la fenêtre ; undefined : fenêtre fermée. */
  visibleId(): number | undefined;
  /** Le défi ou la case boucle : le bandeau le dit (`text`), une fois par série. */
  stuck(text: string): void;
  /** Le défi ou la case signalé a fini par passer : le bandeau `text` peut s'effacer. */
  passed(text: string): void;
  log(line: string): void;
  now?(): number;
}

export function watchCloudflareChallenge(s: Session, opts: CloudflareWatchOptions) {
  const now = opts.now ?? Date.now;
  let watch: ChallengeWatch | undefined;
  let timer: NodeJS.Timeout | undefined;
  let captcha: CaptchaWatch | undefined;
  let captchaTimer: NodeJS.Timeout | undefined;
  let captchaGone: NodeJS.Timeout | undefined;
  /** Sites dont la première case a déjà été notée au journal. */
  const noted = new Set<string>();

  function check(): void {
    const at = now();
    if (!watch || watch.reported || opts.visibleId() === undefined || !challengeStuck(watch, at)) return;
    watch.reported = true;
    opts.log(challengeLogLine(watch, at));
    opts.stuck(challengeStuckText());
  }

  function checkCaptcha(): void {
    const at = now();
    if (!captcha || captcha.reported || opts.visibleId() === undefined || !captchaStuck(captcha, at)) return;
    captcha.reported = true;
    opts.log(captchaLogLine(captcha, at));
    opts.stuck(captchaStuckText());
  }

  function hostOf(url: string | undefined): string | undefined {
    try {
      return url ? new URL(url).hostname.replace(/^www\./i, '') : undefined;
    } catch {
      return undefined;
    }
  }

  // Seul écouteur onCompleted de la session (Electron n'en garde qu'un par évènement) ; le bloqueur
  // de publicités tient onBeforeRequest et onHeadersReceived.
  s.webRequest.onCompleted({ urls: ['*://*/*'], types: ['mainFrame', 'subFrame'] }, (details) => {
    const visible = opts.visibleId();
    if (visible === undefined || details.webContentsId !== visible) return;

    if (details.resourceType === 'subFrame') {
      // Cadre de la case d'un captcha tiers, dans la page visible du site `host`.
      if (!isCaptchaWidgetUrl(details.url)) return;
      let top: string | undefined;
      try {
        top = details.frame?.top?.url || details.webContents?.getURL();
      } catch {
        top = undefined;
      }
      const host = hostOf(top);
      if (!host) return;
      clearTimeout(captchaGone);
      captcha = captchaWidgetSeen(captcha, host, now());
      if (!noted.has(host)) {
        noted.add(host);
        opts.log(captchaSeenLine(host));
      }
      clearTimeout(captchaTimer);
      checkCaptcha();
      if (!captcha.reported) captchaTimer = setTimeout(checkCaptcha, Math.max(0, captcha.since + CHALLENGE_STUCK_MS - now()));
      return;
    }

    const host = hostOf(details.url);
    if (!host) return;

    // Page principale : la case de la page d'avant est partie ou va revenir (CAPTCHA_GONE_MS pour le dire).
    if (captcha) {
      captcha = captchaPageLoaded(captcha, host);
      clearTimeout(captchaGone);
      if (!captcha) clearTimeout(captchaTimer);
      else
        captchaGone = setTimeout(() => {
          if (!captcha || captcha.onPage) return;
          if (captcha.reported) {
            opts.log(`Navigateur intégré : la case CAPTCHA est finalement passée sur ${captcha.host}`); // i18n-ignore : journal
            opts.passed(captchaStuckText());
          }
          captcha = undefined;
          clearTimeout(captchaTimer);
        }, CAPTCHA_GONE_MS);
    }

    const before = watch;
    watch = challengeStep(watch, host, isChallengeResponse(details.responseHeaders), now());
    clearTimeout(timer);
    if (!watch) {
      if (before?.reported && before.host === host) {
        opts.log(`Navigateur intégré : la vérification de Cloudflare est finalement passée sur ${host}`); // i18n-ignore : journal
        opts.passed(challengeStuckText());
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
      captcha = undefined;
      clearTimeout(timer);
      clearTimeout(captchaTimer);
      clearTimeout(captchaGone);
    },
  };
}
