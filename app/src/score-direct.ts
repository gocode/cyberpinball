// Le score du DMD et le PuP-Pack changés PENDANT la partie (dmdpupscore.ts pour le calcul, dmd-score.ts avant la partie).
//
// VPX ne lit ses priorités de rendu qu'au lancement : le plugin « CyberPinballDmd » passe en tête dans tous les cas et montre
// le pack, le score ou les deux d'après un fichier que Cyber Pinball réécrit ici, relu dix fois par seconde
// (pup-dmd.cpp, relireDirect). VPX est en pause pendant le menu, mais sa fenêtre du DMD reste dessinée : le joueur voit
// l'effet sous le menu. Le plugin s'annonce en démarrant (<fichier>.pret) ; sans cette marque (plugin pas chargé, partie
// simulée), rien n'est promis : le réglage est enregistré et le menu dit « à la prochaine partie ».

import * as fs from 'node:fs';
import * as path from 'node:path';
import { readTextIfExists, SCORE_DIRECT_FILE, SCORE_DIRECT_READY_SUFFIX, scoreDirectReady, scoreDirectText, scoreRect, scoreZoneInWindow, writeFileAtomic, type DmdScoreEffect, type DmdScoreMode, type DmdSpot, type FrameRect, type ScoreShown } from '@cyberpinball/core';
import type { DmdScoreSpot } from './dmd-score';

/** Avant le lancement de VPX : ni réglage ni marque d'une partie d'avant. */
export function prepareScoreDirect(dataDir: string, log: (line: string) => void): void {
  const file = path.join(dataDir, SCORE_DIRECT_FILE);
  try {
    fs.rmSync(file, { force: true });
    fs.rmSync(file + SCORE_DIRECT_READY_SUFFIX, { force: true });
  } catch (error) {
    log(`Score du DMD en direct : ancien réglage pas retiré (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/** L'effet d'un réglage dans cette partie. */
export function scoreEffectOf(mode: DmdScoreMode, spot: Pick<DmdScoreSpot, 'automatic'>): DmdScoreEffect {
  return mode === 'auto' ? spot.automatic : mode;
}

/** Le pack occupe toute la fenêtre du DMD : la place à régler est celle du score, pas celle de la fenêtre. */
export const effectPlacesScore = (effect: DmdScoreEffect): boolean => effect === 'both' || effect === 'pack';

export interface ScoreDirect {
  /** Le plugin de cette partie lit le réglage : un changement se voit tout de suite. */
  readonly live: boolean;
  /** Ce que la partie montre en ce moment. */
  readonly effect: DmdScoreEffect;
  readonly placesScore: boolean;
  /** La place réglée a changé de nature dans cette partie : la fenêtre du DMD n'est plus forcément où VPX l'a ouverte. */
  readonly switched: boolean;
  /** Réglage choisi dans le menu (déjà enregistré). Vrai : il prend effet tout de suite, au prochain `show`. */
  choose(mode: DmdScoreMode): boolean;
  /** Ce que la fenêtre doit montrer ; `score` : la place du score, quand c'est elle que le menu règle. */
  show(score?: Pick<DmdSpot, 'zone' | 'hidden'>): void;
  end(): void;
}

export function startScoreDirect(game: { pid: number | undefined; tableId: string; dataDir: string; spot: DmdScoreSpot }, log: (line: string) => void): ScoreDirect {
  const { spot } = game;
  const file = path.join(game.dataDir, SCORE_DIRECT_FILE);
  let effect = spot.effect;
  let switched = false;
  let shown: ScoreShown = spot.shown;
  let rect: FrameRect = spot.rect;
  const text = () => scoreDirectText(game.pid ?? 0, shown, rect);
  /** Ce que le plugin a déjà : le lancement, puis chaque écriture. */
  let sent = text();
  const live = () => Boolean(game.pid) && scoreDirectReady(readTextIfExists(file + SCORE_DIRECT_READY_SUFFIX), game.pid!);
  return {
    get live() {
      return live();
    },
    get effect() {
      return effect;
    },
    get placesScore() {
      return effectPlacesScore(effect);
    },
    get switched() {
      return switched;
    },
    choose(mode) {
      if (!live()) return false;
      effect = scoreEffectOf(mode, spot);
      if (effectPlacesScore(effect) !== effectPlacesScore(spot.effect)) switched = true;
      return true;
    },
    show(score) {
      if (!live()) return;
      if (score) rect = scoreRect({ place: scoreZoneInWindow(score.zone, spot.window), window: spot.window }).rect;
      shown = effect === 'asIs' ? spot.asIs : effect === 'both' && score?.hidden ? 'pack' : effect;
      const next = text();
      if (next === sent) return;
      try {
        writeFileAtomic(file, next);
        sent = next;
      } catch (error) {
        log(`Score du DMD en direct (${game.tableId}) : réglage non transmis (${(error as Error).message}).`); // i18n-ignore : journal
      }
    },
    end() {
      try {
        fs.rmSync(file, { force: true });
      } catch {
        // La partie suivante le retire avant de lancer VPX (prepareScoreDirect).
      }
    },
  };
}
