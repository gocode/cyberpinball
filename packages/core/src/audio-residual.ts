// Son resté coincé dans Windows après la fermeture forcée de VPX (PinCab, 29/11/2026, Ghostbusters) :
// VPX bloqué à l'arrêt du PuP-Pack, fermé par Cyber Pinball (vpxshutdown.ts) ; plus aucun VPX, PinUp ni
// B2S vivant, et pourtant un son tournait en boucle jusqu'au redémarrage du service Windows « Audio » (le
// 28/11, le même blocage avait laissé la borne à redémarrer). Hypothèse : le flux audio du processus tué
// reste ouvert dans le moteur audio de Windows (audiodg) et rejoue son dernier tampon.
//
// Ce module décide, à partir d'une photo de Core Audio (win-displays, audioSnapshot), si un son est resté
// après la fermeture : une session « active » dont le processus n'existe plus (flux orphelin), ou une
// sortie dont le niveau crête est audible sans qu'aucun programme vivant joue dessus. Il ne règle rien : le
// journal dit ce qui reste, de quoi confirmer ou écarter l'hypothèse à la prochaine fois, et le joueur sait
// comment couper le son.

import { t } from './i18n';

/** Niveau crête (0 à 1) au-delà duquel une sortie est jugée audible : le bruit de fond d'une sortie muette est à 0. */
export const RESIDUAL_PEAK = 0.002;
/** Attente après la fin du processus avant la première lecture : Windows ferme ses flux. */
export const RESIDUAL_SETTLE_MS = 1500;
/** Délai de la seconde lecture, qui confirme que le son reste (un flux en cours de fermeture disparaît seul). */
export const RESIDUAL_RECHECK_MS = 2000;

export interface ResidualSession {
  /** Processus propriétaire ; 0 : sons du système. */
  pid: number;
  state: 'active' | 'inactive' | 'expired';
  peak: number;
}

export interface ResidualEndpoint {
  id: string;
  peak: number;
  sessions: ResidualSession[];
}

export interface ResidualAudio {
  /** Flux actifs dont le processus n'existe plus : ce que laisse une fermeture forcée en plein son. */
  orphans: Array<{ endpoint: string; pid: number; peak: number }>;
  /** Sorties audibles où aucun programme vivant ne joue. */
  silentOwnerEndpoints: Array<{ endpoint: string; peak: number }>;
}

/**
 * Ce qui reste après la fermeture. `isAlive(pid)` : le processus existe-t-il encore ? Un programme vivant qui
 * joue (le front-end lui-même, Edge, une application) explique le son : rien à signaler. Les sons du
 * système (pid 0) comptent comme vivants.
 */
export function residualAudio(snapshot: readonly ResidualEndpoint[], isAlive: (pid: number) => boolean): ResidualAudio {
  const orphans: ResidualAudio['orphans'] = [];
  const silentOwnerEndpoints: ResidualAudio['silentOwnerEndpoints'] = [];
  for (const endpoint of snapshot) {
    let explained = false;
    for (const s of endpoint.sessions) {
      if (s.state !== 'active') continue;
      if (s.pid > 0 && !isAlive(s.pid)) orphans.push({ endpoint: endpoint.id, pid: s.pid, peak: s.peak });
      else if (s.peak >= RESIDUAL_PEAK) explained = true;
    }
    if (endpoint.peak >= RESIDUAL_PEAK && !explained && !orphans.some((o) => o.endpoint === endpoint.id)) {
      silentOwnerEndpoints.push({ endpoint: endpoint.id, peak: endpoint.peak });
    }
  }
  return { orphans, silentOwnerEndpoints };
}

/** Reste-t-il quelque chose à signaler ? */
export function hasResidualAudio(r: ResidualAudio): boolean {
  return r.orphans.length > 0 || r.silentOwnerEndpoints.length > 0;
}

/**
 * Les deux lectures concordent-elles ? Le son n'est dit coincé que s'il reste à la seconde lecture : un flux
 * encore en train de se fermer disparaît entre les deux. Rend ce qui reste aux deux lectures.
 */
export function persistentResidualAudio(first: ResidualAudio, second: ResidualAudio): ResidualAudio {
  return {
    orphans: second.orphans.filter((o) => first.orphans.some((f) => f.endpoint === o.endpoint && f.pid === o.pid)),
    silentOwnerEndpoints: second.silentOwnerEndpoints.filter((o) => first.silentOwnerEndpoints.some((f) => f.endpoint === o.endpoint)),
  };
}

/** Ligne du journal : ce qui reste, par sortie et processus. */
export function residualAudioLine(r: ResidualAudio): string {
  const parts: string[] = [];
  for (const o of r.orphans) parts.push(`flux actif du processus ${o.pid} (disparu) sur ${o.endpoint}, crête ${o.peak.toFixed(3)}`); // i18n-ignore : journal technique
  for (const o of r.silentOwnerEndpoints) parts.push(`sortie ${o.endpoint} audible (crête ${o.peak.toFixed(3)}) sans programme vivant qui y joue`); // i18n-ignore : journal technique
  return `Son résiduel après la fermeture forcée de VPX : ${parts.join(' ; ')}. Hypothèse : flux audio de VPX resté ouvert dans le moteur audio de Windows.`; // i18n-ignore : journal technique
}

/** Pour le journal (lu par le joueur qui cherche, ou par le support) : ce qui reste, et comment le couper. */
export function residualAudioNotice(): string {
  return t('Un son reste coincé dans Windows après la fermeture forcée de VPX. Pour le couper : redémarre le service « Audio Windows » (Services de Windows), ou la borne.');
}

/** Rien ne reste : une ligne de journal, pour savoir que la vérification a eu lieu. */
export function noResidualAudioLine(): string {
  return `Son après la fermeture forcée de VPX : aucun flux audio resté actif, aucun son sans programme.`; // i18n-ignore : journal technique
}
