// Le pare-feu de Windows dans « Santé de la borne », à côté de l'exclusion de Defender (12/12/2026) :
// une seule ligne, l'état des règles et de la réparation automatique, qui mène à l'écran « Pare-feu de
// Windows » (app/src/friends-menu.ts) où l'autorisation se donne. Les états et leurs raisons viennent de
// firewall.ts ; l'application les relit à chaque relevé.

import { firewallProblems, type FirewallState, type VpxFirewallState } from './firewall';
import type { HealthLine } from './health';
import { t } from './i18n';

/** Ce que la page Santé sait du pare-feu : le dernier état lu de chaque règle et de la tâche de réparation. */
export interface FirewallHealthFacts {
  app: FirewallState;
  /** Absent sans VPX installé. */
  vpx?: VpxFirewallState;
  /** La réparation automatique est-elle autorisée, et pour cette copie de Cyber Pinball ? Absent : pas lu. */
  task?: boolean;
}

/** Jamais bloquant : les tables se lancent sans réseau. Ce qui gêne le plus l'emporte sur le reste. */
export function firewallLines(facts: FirewallHealthFacts): HealthLine[] {
  const base = { check: 'firewall', target: { kind: 'firewall' } } as const;
  const allow = t('Autoriser dans le pare-feu de Windows');
  const see = t('Voir le pare-feu de Windows');
  const problem = firewallProblems(facts.app, facts.vpx)[0];
  if (problem?.rule === 'app') return [{ ...base, state: 'check', title: t('Cyber Pinball n’est pas autorisé dans le pare-feu de Windows'), detail: problem.reason, go: allow }];
  if (facts.app === 'unknown') return [{ ...base, state: 'check', title: t('Pare-feu de Windows : état illisible'), detail: t('Windows n’a pas donné ses règles : nouvel essai à la prochaine vérification'), go: see }];
  if (problem) return [{ ...base, state: 'check', title: t('Une règle du pare-feu de Windows est à reposer'), detail: problem.reason, go: allow }];
  if (facts.task === false) return [{ ...base, state: 'check', title: t('Windows peut redemander l’accès au réseau'), detail: t('La réparation automatique du pare-feu n’est pas autorisée pour cette copie de Cyber Pinball : une seule autorisation suffit'), go: allow }];
  return [{ ...base, state: 'ok', title: t('Cyber Pinball est autorisé dans le pare-feu de Windows'), detail: t('Une règle qui disparaît est reposée au démarrage, sans rien à valider'), go: see }];
}
