// Touches que Cyber Pinball appuie pour VPX (menu de VPX, page Point Of View, recentrage VR) : ce qui
// en est vraiment parti, et ce que le journal en dit. Le 21/12/2026, le journal de la borne disait
// « menu de VPX ouvert » alors que VPX 10.9 n'avait rien vu (touche sans code de balayage) : il ne dit
// plus que ce qui est parti, et pourquoi rien ne l'est.

/**
 * Sort d'une touche pour VPX : partie (`sent`), refusée par Windows (`refused`), pas envoyée parce que
 * VPX n'avait pas le premier plan (`not-front`), parce que sa fenêtre de jeu est introuvable
 * (`no-window`) ou parce qu'aucune touche du clavier ne fait l'action (`no-key`).
 */
export type VpxKeyOutcome = 'sent' | 'refused' | 'not-front' | 'no-window' | 'no-key';

/**
 * Fin de la ligne du journal pour une touche appuyée pour VPX : `action` dit ce qu'elle demande
 * (« ouvrir son menu »), `key` la touche (KeyboardEvent.code). Une touche partie ne prouve pas que
 * VPX l'a prise : la ligne dit « appuyée », jamais « ouvert ».
 */
export function vpxKeyLog(action: string, key: string | undefined, outcome: VpxKeyOutcome): string {
  const named = key ? ` ${key}` : '';
  switch (outcome) {
    case 'sent':
      return `touche${named} appuyée pour VPX (${action})`; // i18n-ignore : journal
    case 'refused':
      return `touche${named} refusée par Windows, rien d'envoyé à VPX (${action})`; // i18n-ignore : journal
    case 'not-front':
      return `VPX n'avait pas le premier plan, touche${named} pas appuyée (${action})`; // i18n-ignore : journal
    case 'no-window':
      return `fenêtre de jeu de VPX introuvable, aucune touche appuyée (${action})`; // i18n-ignore : journal
    case 'no-key':
      return `aucune touche du clavier ne le fait dans les réglages de VPX, rien d'appuyé (${action})`; // i18n-ignore : journal
  }
}
