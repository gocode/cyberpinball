// VPX d'une table : le VPX de Cyber Pinball (10.8.1) ou le VPX d'essai (10.9 bêta), choisi pour chaque table
// (CyberPinball.vpx du .info : « cyberpinball » ou « essai », autres-vpx.ts). Une table sans choix suit le mode de la
// borne (vpx-essai.ts), sauf les tables UnSpike : la 10.9 bêta ne démarre pas la machine Stern (Guardians, sur la borne,
// le 19/12/2026, chargement sans fin), la 10.8.1 oui ; elles restent en 10.8.1 tant que personne n'a choisi.

import type { GameVpx } from './vpx-essai';

export interface TableVpxDecision {
  /** Le VPX de la partie ; undefined : le mode de la borne, tel quel. */
  game: GameVpx | undefined;
  /** Une ligne pour le journal quand la décision n'est pas celle du mode de la borne ou du choix tel quel. */
  note?: string;
}

export function decideTableVpx(o: {
  choice: 'own' | 'trial' | undefined;
  /** Le mode d'essai de la borne est actif (vpx-essai.json) et sa version installée. */
  globalTrial: boolean;
  /** Version d'essai installée (celle du mode de la borne, sinon la plus récente) ; undefined : aucune. */
  trialVersion: string | undefined;
  /** Table UnSpike (machine Stern SPIKE 2). */
  unspike: boolean;
}): TableVpxDecision {
  if (o.choice === 'own') return { game: { kind: 'own' } };
  if (o.choice === 'trial') {
    if (!o.trialVersion) return { game: { kind: 'own' }, note: "VPX d'essai choisi pour cette table mais pas installé : VPX de Cyber Pinball." }; // i18n-ignore : journal
    return {
      game: { kind: 'trial', version: o.trialVersion },
      ...(o.unspike && { note: `Table UnSpike jouée avec le VPX d'essai ${o.trialVersion} sur le choix de la table : la machine Stern peut ne pas démarrer.` }), // i18n-ignore : journal
    };
  }
  if (o.globalTrial && o.unspike) return { game: { kind: 'own' }, note: "Table UnSpike sans choix de VPX, mode d'essai de la borne actif : VPX de Cyber Pinball (la machine Stern ne démarre pas en 10.9 bêta)." }; // i18n-ignore : journal
  return { game: undefined };
}

/**
 * Le VPX réellement lancé pour une table, et donc celui que les textes annoncent (bouton Jouer, fiche, plan) : la
 * décision de la table, sinon le mode de la borne. Une seule règle pour la partie et pour ce qui l'annonce.
 */
export function launchedVpxKind(decision: TableVpxDecision, globalTrial: boolean): 'own' | 'trial' {
  return decision.game ? decision.game.kind : globalTrial ? 'trial' : 'own';
}
