// Cases « Je ne suis pas un robot » des sites sources dans le navigateur intégré (fenêtre
// « Récupérer ») : reCAPTCHA de Google, hCaptcha, et le défi de Cloudflare (cloudflare.ts).
//
// Rapport -Owwrmu4_s du 19/12/2026 (0.3.0) : « la page vpforum reste sur je ne suis pas un robot ».
// Relevé hors écran (Electron 44.5.1, fenêtre invisible, aucun clic : la case se coche à la main) :
//  - les pages de VPForums vues sans compte (connexion, inscription, recherche) n'embarquent aucun
//    reCAPTCHA : leur « Security Check » est une image du forum ; la seule case qu'on y voit est celle
//    de Cloudflare, dont le texte français (« Vérifiez que vous êtes humain », « pour se protéger
//    contre les bots ») se dit « je ne suis pas un robot » ;
//  - une page qui embarque le widget reCAPTCHA (clé de test de Google, page de vpforums.org servie en
//    local, et d'un site non exempté) affiche la case à l'identique, bloqueur de publicités et
//    préchargement présents ou non : 9 requêtes, case 28 × 28 visible, « Je ne suis pas un robot » lu,
//    aucune requête annulée (cinq variantes + témoin) ;
//  - le veilleur de Cloudflare (cloudflare-watch.ts) se déclenche sur un vrai défi bloqué (30,8 s, ligne
//    de journal et bandeau) : son silence dans le rapport n'est donc pas un défi qui boucle.
// Le clic lui-même (note de risque de Google sur la case) ne s'essaie pas hors écran : le joueur coche
// la case lui-même, rien ici ne la résout, ne la clique ni ne la contourne.
//
// Ce module : reconnaître les adresses des captchas pour qu'aucun filtre ni injection de Cyber Pinball
// ne les touche (comme le défi de Cloudflare), et dire quand la case reste affichée ou revient, pour
// proposer d'ouvrir la page dans le navigateur de l'utilisateur et le noter au journal.

import { t } from './i18n';
import { challengeStuck, isCloudflareChallengeUrl, type ChallengeWatch } from './cloudflare';

/** Le cadre de la case a disparu (page suivante sans case) depuis ce délai : la case est passée. */
export const CAPTCHA_GONE_MS = 10_000;

/** Adresse d'un captcha tiers : reCAPTCHA (google.com, recaptcha.net, gstatic.com) et hCaptcha. */
export function isCaptchaUrl(url: string | undefined): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(parsed.protocol)) return false;
  const host = parsed.hostname.toLowerCase();
  if (host === 'hcaptcha.com' || host.endsWith('.hcaptcha.com')) return true;
  if (!parsed.pathname.startsWith('/recaptcha/')) return false;
  return /^(www\.)?(google\.com|recaptcha\.net|gstatic\.com|gstatic\.cn)$/.test(host);
}

/** Adresse d'un captcha, de Cloudflare ou d'un autre : rien de Cyber Pinball ne la filtre ni n'y injecte. */
export function isHumanCheckUrl(url: string | undefined): boolean {
  return isCloudflareChallengeUrl(url) || isCaptchaUrl(url);
}

/** Cadre qui porte la case visible (pas le reCAPTCHA invisible, ni les cadres de ses images). */
export function isCaptchaWidgetUrl(url: string | undefined): boolean {
  if (!isCaptchaUrl(url) || /size=invisible/i.test(url ?? '')) return false;
  const u = new URL(url!);
  if (u.hostname.toLowerCase().endsWith('hcaptcha.com')) return /frame=checkbox/i.test(u.hash + u.search);
  return /^\/recaptcha\/(api2|enterprise)\/anchor/.test(u.pathname);
}

/** Suivi de la case sur la page visible : en plus du suivi du défi, savoir si la case est sur la page chargée. */
export interface CaptchaWatch extends ChallengeWatch {
  onPage: boolean;
}

/** La case vient de s'afficher sur la page du site `host` : première fois, ou nouvelle page du même site (« revient »). */
export function captchaWidgetSeen(prev: CaptchaWatch | undefined, host: string, now: number): CaptchaWatch {
  if (!prev || prev.host !== host) return { host, count: 1, since: now, onPage: true };
  // Deux cases sur la même page ne comptent qu'une fois.
  return prev.onPage ? prev : { ...prev, count: prev.count + 1, onPage: true };
}

/** Une page principale vient de se charger : un autre site remet tout à zéro, le même garde le compte jusqu'à ce que la case ait disparu (CAPTCHA_GONE_MS). */
export function captchaPageLoaded(prev: CaptchaWatch | undefined, host: string): CaptchaWatch | undefined {
  if (!prev || prev.host !== host) return undefined;
  return { ...prev, onPage: false };
}

/** La case reste affichée depuis CHALLENGE_STUCK_MS, ou revient CHALLENGE_STUCK_COUNT fois : même règle que le défi. */
export function captchaStuck(watch: CaptchaWatch | undefined, now: number): boolean {
  return challengeStuck(watch, now);
}

/** Bandeau : la case reste ou revient, la sortie est le navigateur de l'utilisateur. */
export function captchaStuckText(): string {
  return t('Le site demande de cocher « Je ne suis pas un robot » depuis un moment. Coche la case toi-même ; si elle ne passe pas ou revient, ouvre la page avec « Ouvrir dans mon navigateur » et télécharge le fichier là-bas ; active « Surveiller Téléchargements » pour que Cyber Pinball le retrouve.');
}

/** Ligne du journal (erreurs.txt) à la première case vue sur un site, et quand la sonde de téléchargement la rencontre. */
export function captchaSeenLine(host: string): string {
  return `Navigateur intégré : le site demande un CAPTCHA sur ${host}`; // i18n-ignore : journal
}

/** Ligne du journal quand la case reste ou revient. */
export function captchaLogLine(watch: ChallengeWatch, now: number): string {
  const seconds = Math.round((now - watch.since) / 1000);
  return `Navigateur intégré : la case CAPTCHA ne passe pas sur ${watch.host} (${watch.count} fois en ${seconds} s), ouverture dans le navigateur proposée`; // i18n-ignore : journal
}
