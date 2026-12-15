// Vérification de Cloudflare (« Un instant… », case « Vérifie que tu es humain ») dans le navigateur
// intégré (fenêtre « Récupérer »).
//
// Cause démontrée le 15/12/2026 (un joueur bloqué sur VPForums et VPUniverse, la case revenait à
// chaque clic) : la session réécrivait son agent utilisateur pour en ôter « Electron ». Cloudflare
// reconnaît Electron à bien d'autres traits que cette chaîne ; un « Chrome » qui n'en a pas les
// autres traits est un navigateur qui ment, et le défi ne passe jamais. Relevé hors écran sur
// VPForums, deux séries : agent d'origine (avec ou sans « cyberpinball/… ») passé seul en 7 à
// 11 s ; agent réécrit bloqué 40 s sur « Un instant… », quels que soient les autres réglages.
// Règle : le navigateur intégré se présente tel qu'il est, sans déguisement (cloudflare.test.ts).
//
// Ce module : reconnaître les adresses et réponses du défi (jamais bloquées ni touchées par le
// bloqueur de publicités), et dire quand le défi revient sans fin, pour proposer d'ouvrir la page
// dans le navigateur de l'utilisateur. Le joueur coche toujours la case lui-même : rien ici ne la
// résout, ne la clique ni ne la contourne.

import { t } from './i18n';

/** Le défi est revenu ce nombre de fois sur un même site sans passer : il boucle. */
export const CHALLENGE_STUCK_COUNT = 3;
/** Le défi est affiché depuis ce délai sans passer : il est bloqué. */
export const CHALLENGE_STUCK_MS = 30_000;

/** Adresse du défi de Cloudflare : ses scripts, son cadre (challenges.cloudflare.com) et ses appels (/cdn-cgi/challenge-platform/). */
export function isCloudflareChallengeUrl(url: string | undefined): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(parsed.protocol)) return false;
  const host = parsed.hostname.toLowerCase();
  return host === 'challenges.cloudflare.com' || host.endsWith('.challenges.cloudflare.com') || parsed.pathname.startsWith('/cdn-cgi/challenge-platform/');
}

/** Réponse d'une page remplacée par le défi : en-tête `cf-mitigated: challenge` (quelle que soit la langue de la page). */
export function isChallengeResponse(headers: Record<string, string[] | string | undefined> | undefined): boolean {
  if (!headers) return false;
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() !== 'cf-mitigated') continue;
    const values = Array.isArray(value) ? value : [value ?? ''];
    if (values.some((v) => /^\s*challenge\s*$/i.test(v))) return true;
  }
  return false;
}

/** Suivi du défi sur la page visible : le site, combien de fois il est revenu, depuis quand. */
export interface ChallengeWatch {
  host: string;
  count: number;
  since: number;
  /** Déjà signalé (bandeau, journal) : une fois par série. */
  reported?: boolean;
}

/**
 * Une page principale chargée dans la vue visible : `challenge` dit si c'est le défi. Le défi passé
 * (une page ordinaire du même site) ou une page d'un autre site sans défi remet le suivi à zéro.
 */
export function challengeStep(prev: ChallengeWatch | undefined, host: string, challenge: boolean, now: number): ChallengeWatch | undefined {
  if (!challenge) return undefined;
  if (!prev || prev.host !== host) return { host, count: 1, since: now };
  return { ...prev, count: prev.count + 1 };
}

/** Le défi boucle (revenu CHALLENGE_STUCK_COUNT fois) ou reste affiché depuis CHALLENGE_STUCK_MS. */
export function challengeStuck(watch: ChallengeWatch | undefined, now: number): boolean {
  return Boolean(watch && (watch.count >= CHALLENGE_STUCK_COUNT || now - watch.since >= CHALLENGE_STUCK_MS));
}

/** Bandeau : le défi revient sans fin, la sortie est le navigateur de l'utilisateur. */
export function challengeStuckText(): string {
  return t('Cloudflare redemande sa vérification sans fin. Ouvre la page avec « Ouvrir dans mon navigateur » et télécharge le fichier là-bas ; active « Surveiller Téléchargements » pour que Cyber Pinball le retrouve.');
}

/** Ligne du journal (erreurs.txt), pour qu'un rapport le montre. */
export function challengeLogLine(watch: ChallengeWatch, now: number): string {
  const seconds = Math.round((now - watch.since) / 1000);
  return `Navigateur intégré : la vérification de Cloudflare ne passe pas sur ${watch.host} (${watch.count} fois en ${seconds} s), ouverture dans le navigateur proposée`; // i18n-ignore : journal
}
