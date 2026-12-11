// Supprimer mon compte (RGPD, droit à l'effacement), novembre 2026 :
// Menu système > Communauté > Réglages de la communauté > Partage et réseau > « Supprimer mon compte… ». Le compte, c'est la clé du joueur (social.ts) ; ce qu'il en reste
// ailleurs est effacé par l'avis d'oubli (packages/core/src/forget.ts) et par le service des retours.
//
// Dans l'ordre :
//  1. le service des retours efface ses propositions et ses votes (demande signée par la clé, qui doit
//     donc encore exister) ; injoignable, le joueur choisit de réessayer ou de continuer quand même ;
//  2. l'avis d'oubli part vers les bornes reliées, un « unfriend » vers ses amis, le réseau s'arrête ;
//  3. la messagerie s'arrête (elle écrit son fichier en partant) ;
//  4. les fichiers du compte sont effacés, ses copies de secours aussi (une copie laissée là proposerait de
//     reprendre un compte supprimé), puis un niveau neuf à zéro est posé : un compte neuf ne tire plus
//     son niveau de départ de l'historique de la borne ;
//  5. Cyber Pinball redémarre, avec une clé neuve (loadSocial la crée).
// Restent sur la borne : les tables (reçues d'amis comprises), les scores des tables (initiales), les
// réglages, et les sauvegardes déjà faites, que le joueur efface lui-même s'il le veut (il en est prévenu).

import * as fs from 'node:fs';
import { dataPaths, eraseCopiesOf, writeFreshLevels } from '@cyberpinball/core';

/**
 * Les fichiers et dossiers du compte, sous le dossier des données, marqués « erased » au registre
 * (packages/core/src/data-files.ts) : l'identité (clé, nom, pays, amis, annuaire), les images
 * d'avatar, les conversations, salons, cartes et « J'aime », parties et records entre amis, et les
 * classements reçus, qui portent ses scores et se reremplissent au retour sur le réseau.
 * `deleting` : à la suppression, le niveau aussi (« erasedOnDelete ») ; avant la reprise d'un compte,
 * il reste en place pour writeAccountBundle.
 */
export function accountPaths(dataDir: string, deleting = false): string[] {
  return dataPaths(dataDir, (e) => e.erased === true || (deleting && e.erasedOnDelete === true));
}

/** Efface les fichiers du compte ; rend ceux qui n'ont pas pu l'être (verrouillés par Windows). */
export function eraseAccountFiles(dataDir: string, deleting = false): string[] {
  const failed: string[] = [];
  for (const p of accountPaths(dataDir, deleting)) {
    try {
      fs.rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch {
      failed.push(p);
    }
  }
  return failed;
}

export interface AccountDeleteSteps {
  /** Le réseau des bornes : l'avis d'oubli, puis l'arrêt. */
  forgetNetwork(): Promise<{ reached: number }>;
  /** La messagerie, arrêtée avant l'effacement de son fichier. */
  stopChat(): void;
  dataDir: string;
  /**
   * Les copies de secours du compte : le dossier, la clé publique du compte supprimé (lue avant que
   * le réseau ne s'arrête), et `all` pour le dossier d'un profil ajouté, qui n'a que les siennes.
   */
  copies?: { dir: string; key: string; all?: boolean };
  now?: () => Date;
}

export interface AccountDeleteReport {
  /** Le service des retours a effacé ses données ; false : injoignable ou refusé (le joueur a choisi de continuer). */
  feedback: boolean;
  /** Bornes reliées au moment de l'avis. */
  reached: number;
  /** Fichiers que Windows n'a pas laissé effacer. */
  failed: string[];
}

/** Les étapes 2 à 4, une fois le service des retours fait (ou passé avec l'accord du joueur). */
export async function deleteAccount(steps: AccountDeleteSteps, feedback: boolean): Promise<AccountDeleteReport> {
  const { reached } = await steps.forgetNetwork();
  steps.stopChat();
  const failed = eraseAccountFiles(steps.dataDir, true);
  if (steps.copies) failed.push(...eraseCopiesOf(steps.copies.dir, steps.copies.key, steps.copies.all));
  // Après l'effacement : sans ce marqueur, le niveau absent se recalculerait sur les parties passées de la borne.
  try {
    writeFreshLevels(steps.dataDir, steps.now?.());
  } catch {
    failed.push(steps.dataDir);
  }
  return { feedback, reached, failed };
}
