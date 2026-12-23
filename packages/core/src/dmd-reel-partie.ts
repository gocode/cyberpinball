// DMD réel : ce que vpinball.log et le serveur du DMD disent d'une partie.
//
// Deux constats, jusqu'ici muets (rapport d'un joueur de décembre 2026, PIN2DMD noir sur les tables à DMD) :
// - VPX a tenté de joindre le serveur du DMD à une adresse impossible, puis a planté : le journal du front-end
//   ne disait que « A buggy plugin has put VPX in an invalid state » ;
// - une table à DMD s'est jouée sans qu'aucun client VPX ne se connecte au serveur du DMD : le DMD est resté noir.

import { dmdServerAddrValid } from './dmd-reel-ini';
import { t } from './i18n';

/** Une ligne du serveur du DMD (packages/dmdserver/src/serveur-tcp.h) : un client vient de se connecter. */
export function dmdServerClientLine(line: string): boolean {
  return /Serveur du DMD : client \d+ connecte/.test(line);
}

export interface DmdGameFacts {
  /** La table a un DMD : « DMD Source Changed » (plugin DMDUtil). */
  dmdSource: boolean;
  /** Adresses que VPX a tenté de joindre (« Connecting DMDServer on <adresse>:<port> »). */
  serverTargets: string[];
  /** Le plugin CyberPinballDmd est présent mais éteint (« was found but is disabled »). */
  cyberPluginOff: boolean;
  /** DMDUtil a planté dans libserum (exception structurée) après la connexion au serveur. */
  serumCrash: boolean;
}

export function dmdGameFacts(lines: readonly string[]): DmdGameFacts {
  const serverTargets: string[] = [];
  for (const line of lines) {
    const m = /Connecting DMDServer on (.+):(\d+)\s*$/.exec(line);
    if (m) serverTargets.push(m[1]!);
  }
  return {
    dmdSource: lines.some((l) => l.includes('DMD Source Changed')),
    serverTargets,
    cyberPluginOff: lines.some((l) => /Plugin CyberPinballDmd was found but is disabled/.test(l)),
    serumCrash: lines.some((l) => /libserum fatal error/.test(l)),
  };
}

/**
 * Une table à DMD jouée, le serveur du DMD tenait le DMD (VPX avait DMDServer = 1) et n'a vu aucun client
 * pendant la partie : le DMD réel est resté noir. undefined : rien à signaler (pas de DMD, ou un client est venu).
 */
export function dmdNoClientProblem(lines: readonly string[], clientsDuringGame: number): string | undefined {
  const facts = dmdGameFacts(lines);
  if (!facts.dmdSource || clientsDuringGame > 0) return undefined;
  const reason = facts.serverTargets.length
    ? t('VPX a pourtant tenté de joindre le serveur du DMD à {addr}', { addr: facts.serverTargets[facts.serverTargets.length - 1] ?? '' })
    : t('VPX n’a même pas essayé de le joindre (aucune ligne « Connecting DMDServer » dans vpinball.log)');
  const plugin = facts.cyberPluginOff ? t(' ; le plugin CyberPinballDmd est éteint dans VPinballX.ini ([Plugin.CyberPinballDmd] Enable = 0)') : '';
  return t('DMD réel : aucun client VPX ne s’est connecté au serveur du DMD pendant la partie, le DMD est resté noir. {reason}{plugin}.', { reason, plugin });
}

/** La ligne du journal du front-end, après la partie. */
export function dmdNoClientJournal(tableId: string, lines: readonly string[], clientsDuringGame: number): string | undefined {
  const problem = dmdNoClientProblem(lines, clientsDuringGame);
  return problem ? `Partie (${tableId}) : ${problem}` : undefined; // i18n-ignore : journal
}

/**
 * La partie a échoué (« A buggy plugin has put VPX in an invalid state ») alors que vpinball.log montre une connexion
 * au serveur du DMD vers une adresse impossible : la cause, en clair. undefined : pas ce cas.
 */
export function dmdBuggyPluginCause(failureMessage: string | undefined, lines: readonly string[]): string | undefined {
  if (!failureMessage || !/buggy plugin/i.test(failureMessage)) return undefined;
  const bad = dmdGameFacts(lines).serverTargets.filter((a) => !dmdServerAddrValid(a));
  if (!bad.length) return undefined;
  return t(
    'Cause : VPX a tenté de joindre le serveur du DMD à « {addr} », qui n’est ni une adresse IPv4 ni un nom d’hôte valide, et son module DMD a planté. Remets [Plugin.DMDUtil] DMDServerAddr = 127.0.0.1 (Menu système > Ma borne > DMD et LED > « DMD réel » : « Remettre les réglages de VPX pour le DMD »).',
    { addr: bad[bad.length - 1] ?? '' },
  );
}
