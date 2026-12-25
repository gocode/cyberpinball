// Temps d'éveil du poste : l'horloge des échéances de l'outillage (jetons de tests, délai de la réparation du train).
//
// Pourquoi : Date.now(), process.hrtime() et os.uptime() comptent la veille. Le 24/12/2026, le poste a dormi de 18:18 à
// 02:49 ; au réveil, chaque échéance prise la veille était passée : la réparation du train abandonnée, les jetons de
// tests de suites encore vivantes repris par d'autres (plus de processus que de jetons). Relevé du 25/12/2026 : 96 h
// depuis le démarrage de Windows, 49,8 h d'éveil.
//
// QueryUnbiasedInterruptTime (Windows) ne compte pas la veille ni l'hibernation, et c'est la même pour tous les processus
// du poste : une échéance écrite par l'un se juge par un autre. Hors de Windows, ou si koffi manque : undefined, et
// l'appelant garde son échéance en temps du mur.

import { createRequire } from 'node:module';

let lire;

/** Millisecondes d'éveil du poste depuis le démarrage de Windows, hors veille et hibernation ; undefined hors de Windows. */
export function tempsEveilMs() {
  if (lire === undefined) {
    lire = null;
    if (process.platform === 'win32') {
      try {
        const koffi = createRequire(import.meta.url)('koffi');
        const query = koffi.load('kernel32.dll').func('bool __stdcall QueryUnbiasedInterruptTime(_Out_ uint64_t *t)');
        lire = () => {
          const t = [0n];
          return query(t) ? Number(BigInt(t[0]) / 10_000n) : undefined;
        };
      } catch {
        lire = null;
      }
    }
  }
  return lire ? lire() : undefined;
}

/**
 * Une échéance est-elle passée ? En temps d'éveil quand elle en a un et que le poste le donne (`echeanceEveil`, `eveil` ;
 * `eveil: null` pour juger sans lui), sinon en temps du mur (`echeance`, `maintenant`). Sans échéance : jamais.
 */
export function echeancePassee({ echeance, echeanceEveil }, { maintenant = Date.now(), eveil = tempsEveilMs() } = {}) {
  if (Number.isFinite(echeanceEveil) && Number.isFinite(eveil)) return eveil > echeanceEveil;
  return Number.isFinite(echeance) ? maintenant > echeance : false;
}

/** Heure du mur où tombe une échéance d'éveil, pour l'annoncer : la veille passée n'y compte pas. */
export function heureEcheance({ echeance, echeanceEveil }, { maintenant = Date.now(), eveil = tempsEveilMs() } = {}) {
  if (Number.isFinite(echeanceEveil) && Number.isFinite(eveil)) return maintenant + Math.max(0, echeanceEveil - eveil);
  return Number.isFinite(echeance) ? echeance : maintenant;
}
