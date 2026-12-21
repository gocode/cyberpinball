// VPX d'une table : le VPX de Cyber Pinball (10.8.1) ou le VPX d'essai (10.9 bêta), choisi pour chaque table
// (CyberPinball.vpx du .info : « cyberpinball » ou « essai », autres-vpx.ts). Une table sans choix suit le mode de la
// borne (vpx-essai.ts), sauf les tables UnSpike : la 10.9 ne crée pas UnSpike.Controller et la table ne finit jamais de
// charger (Guardians, sur la borne, les 19 et 21/12/2026), la 10.8.1 oui. Elles restent sur le VPX de Cyber Pinball
// même quand la table a choisi l'essai (vpxStartsUnspike) : un choix du VPX ne donne jamais une table qui ne charge pas.

import { vpxStartsUnspike } from '@cyberpinball/core';

import type { GameVpx } from './vpx-essai';

export interface TableVpxDecision {
  /** Le VPX de la partie ; undefined : le mode de la borne, tel quel. */
  game: GameVpx | undefined;
  /** Une ligne pour le journal quand la décision n'est pas celle du mode de la borne ou du choix tel quel. */
  note?: string;
  /** Table UnSpike gardée sur le VPX de Cyber Pinball malgré le choix ou le mode de la borne : la fiche le dit. */
  unspikeKept?: true;
}

export function decideTableVpx(o: {
  choice: 'own' | 'trial' | undefined;
  /** Le mode d'essai de la borne est actif (vpx-essai.json) et sa version installée. */
  globalTrial: boolean;
  /** Version d'essai installée (celle du mode de la borne, sinon la plus récente) ; undefined : aucune. */
  trialVersion: string | undefined;
  /** Table UnSpike (machine Stern SPIKE 2). */
  unspike: boolean;
  /** Table VPMU (vpmu.ts) : le plugin n'existe que pour VPX 10.9, elle part avec le VPX d'essai quel que soit le choix. */
  vpmu?: boolean;
}): TableVpxDecision {
  if (o.vpmu) {
    if (!o.trialVersion) return { game: { kind: 'own' }, note: "Table VPMU sans VPX d'essai 10.9 installé : elle ne peut pas démarrer." }; // i18n-ignore : journal
    return { game: { kind: 'trial', version: o.trialVersion }, ...(o.choice === 'own' && { note: `Table VPMU : VPX d'essai ${o.trialVersion} malgré le choix du VPX de Cyber Pinball (VPMU n'existe que pour VPX 10.9).` }) }; // i18n-ignore : journal
  }
  if (o.choice === 'own') return { game: { kind: 'own' } };
  // Le VPX d'essai jouerait la table (son choix, ou le mode de la borne) : jamais s'il ne démarre pas UnSpike.
  const wantsTrial = o.choice === 'trial' || (!o.choice && o.globalTrial);
  // Version d'essai inconnue en mode d'essai de la borne : on ne sait pas qu'elle démarre UnSpike, donc non.
  const trialStartsUnspike = o.trialVersion !== undefined && vpxStartsUnspike(o.trialVersion);
  if (wantsTrial && o.unspike && !trialStartsUnspike && (o.trialVersion !== undefined || o.globalTrial)) {
    const why = o.choice === 'trial' ? "malgré le choix du VPX d'essai" : "mode d'essai de la borne actif"; // i18n-ignore : journal
    return { game: { kind: 'own' }, unspikeKept: true, note: `Table UnSpike : VPX de Cyber Pinball, ${why} (le VPX d'essai${o.trialVersion ? ` ${o.trialVersion}` : ''} ne crée pas UnSpike.Controller, la table ne chargerait jamais).` }; // i18n-ignore : journal
  }
  if (o.choice === 'trial') {
    if (!o.trialVersion) return { game: { kind: 'own' }, note: "VPX d'essai choisi pour cette table mais pas installé : VPX de Cyber Pinball." }; // i18n-ignore : journal
    return { game: { kind: 'trial', version: o.trialVersion } };
  }
  return { game: undefined };
}

/**
 * Le VPX réellement lancé pour une table, et donc celui que les textes annoncent (bouton Jouer, fiche, plan) : la
 * décision de la table, sinon le mode de la borne. Une seule règle pour la partie et pour ce qui l'annonce.
 */
export function launchedVpxKind(decision: TableVpxDecision, globalTrial: boolean): 'own' | 'trial' {
  return decision.game ? decision.game.kind : globalTrial ? 'trial' : 'own';
}
