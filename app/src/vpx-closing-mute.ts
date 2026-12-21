// Son de VPX coupé pendant une fermeture qui traîne (VPX 10.9.0-7328, 20/12/2026 : 15 à 20 s de fermeture,
// la musique du PuP-Pack continue, le joueur croit que Exit n'a pas été pris). Le curseur de la session
// audio de VPX dans le mélangeur de Windows passe à 0 sans toucher au volume de Windows ni à celui des
// autres programmes ; le PuP-Pack de VPX 10.9 est un plugin du même processus, donc le même curseur.
//
// Windows RETIENT le curseur d'un programme d'une session à l'autre (playfield-volume.ts le remet à 100 %
// en fin de partie pour cette raison) : le curseur est remis à 1 avant que VPX soit fermé de force, dès que
// son journal dit « Player closed. », et au début de la partie suivante si une coupure n'a pas pu être
// rendue (`reset`).
//
// Sans electron à l'exécution : les tests le chargent tel quel.

import { audioSnapshot, setProcessSessionVolume } from '@cyberpinball/win-displays';

export interface ClosingMuteHost {
  /** Les sorties où VPX (ce processus) a une session audio. */
  endpoints(pid: number): string[];
  set(pid: number, endpoint: string, level: number): void;
}

export function closingMuteHost(): ClosingMuteHost {
  return {
    endpoints: (pid) => audioSnapshot().filter((e) => e.sessions.some((s) => s.pid === pid)).map((e) => e.id),
    set: (pid, endpoint, level) => void setProcessSessionVolume(pid, endpoint, level),
  };
}

export interface ClosingMute {
  /** Coupe le son de VPX ; renvoie le nombre de sorties touchées (0 : aucune session, ou erreur). */
  mute(): number;
  /** Remet le curseur à 1 sur les sorties coupées ; renvoie false si une sortie n'a pas pu être remise. */
  restore(): boolean;
  /** Curseur à 1 sur toutes les sorties où ce processus joue : le début d'une partie après une coupure jamais rendue. */
  reset(): void;
  readonly muted: boolean;
}

export function closingMute(pid: number, host: ClosingMuteHost = closingMuteHost()): ClosingMute {
  let touched: string[] = [];
  const guarded = (work: () => void): void => {
    try {
      work();
    } catch {
      // le son n'est qu'un confort : jamais un échec de la fermeture
    }
  };
  return {
    mute() {
      let count = 0;
      guarded(() => {
        const ids = host.endpoints(pid);
        for (const id of ids) {
          host.set(pid, id, 0);
          count++;
        }
        touched = ids;
      });
      return count;
    },
    restore() {
      let all = true;
      for (const id of touched) {
        try {
          host.set(pid, id, 1);
        } catch {
          all = false;
        }
      }
      touched = [];
      return all;
    },
    reset() {
      guarded(() => {
        for (const id of host.endpoints(pid)) host.set(pid, id, 1);
      });
    },
    get muted() {
      return touched.length > 0;
    },
  };
}
