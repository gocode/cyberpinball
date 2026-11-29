// Écrans de l'exclusion de VPX de l'analyse de Defender (packages/core/src/defender.ts) :
//  - la proposition, ouverte UNIQUEMENT au retour sur la roue après une partie touchée (jamais pendant la partie) :
//    « Defender a ralenti <table> (<n> à-coups). Exclure VPX de son analyse ? » Oui / Plus tard / Ne plus proposer ;
//  - l'écran de Santé et le bouton de la fiche de la table : l'état de l'exclusion, la poser, la retirer.
// La pose passe par l'avertissement de l'autorisation de Windows (uac-confirm.ts) : sur une borne sans souris, il dit
// quelles touches du clavier répondent. Aucune logique ici : tout vient de defender.ts et de defender-exclusion.ts.

import {
  answerDefender,
  defenderHealthFacts,
  defenderOffer,
  defenderQuestion,
  defenderRisk,
  defenderUacHint,
  exclusionStatus,
  readDefenderState,
  t,
  tn,
  type DefenderHealthFacts,
  type DefenderPending,
} from '@cyberpinball/core';
import type { DefenderExclusion } from './defender-exclusion';
import type { Action, Built, Row, Section } from './library';
import { askElevation } from './uac-confirm';

export interface DefenderMenuHost {
  library: { openCustom(build: () => Built, at?: number): void };
  exclusion: DefenderExclusion;
  logsDir: string;
  /** Une partie est en cours : rien ne s'ouvre. */
  inGame: () => boolean;
}

export interface DefenderMenu {
  /** Au retour sur la roue : ouvre la proposition en attente, s'il y en a une. Vrai si elle s'ouvre (`up` y mène au retour). */
  offerAfterGame(up: () => void): boolean;
  /** L'écran de Santé : l'état, « Exclure VPX de l'analyse de Defender », « Retirer l'exclusion ». */
  openStatus(up: () => void): void;
  /** Le bouton de la fiche de la table (Finding.command) : même parcours que l'écran de Santé, retour à `up`. */
  command(id: 'defenderExclude' | 'defenderRemove', up: () => void): void;
  /** Ce que la Santé relève (Defender a ralenti une partie, ou l'exclusion posée). */
  facts(): DefenderHealthFacts | undefined;
}

export function createDefenderMenu(host: DefenderMenuHost): DefenderMenu {
  let flash: Row | undefined;
  const flashSections = (): Section[] => (flash ? [{ rows: [flash] }] : []);
  const open = (build: () => Built, at?: number) => host.library.openCustom(build, at);

  /** Demande l'autorisation de Windows (avertissement d'abord), pose ou retire, puis `after`. */
  function authorize(kind: 'exclude' | 'remove', table: string | undefined, after: () => void): void {
    askElevation(open, {
      title: kind === 'exclude' ? t('Exclure VPX de l’analyse de Defender') : t('Retirer l’exclusion de VPX'),
      what: kind === 'exclude' ? `${defenderRisk()} ${defenderUacHint()}` : t('Defender analysera de nouveau VPX et les scripts des tables. {hint}', { hint: defenderUacHint() }),
      later: after,
      go: async () => {
        const r = kind === 'exclude' ? await host.exclusion.exclude(table) : await host.exclusion.remove();
        flash =
          'ok' in r
            ? { text: kind === 'exclude' ? t('VPX est exclu de l’analyse de Defender') : t('L’exclusion est retirée'), detail: kind === 'exclude' ? t('La prochaine partie mesurée dira si Defender ralentissait bien la table.') : undefined, tone: 'ok' }
            : 'cancelled' in r
              ? { text: t('Autorisation refusée : rien n’a changé'), tone: 'warning' }
              : { text: t('Defender : {error}', { error: r.error }), tone: 'error' };
        after();
      },
    });
  }

  function statusScreen(up: () => void): Built {
    const state = readDefenderState(host.logsDir);
    const programs = host.exclusion.programs();
    const status = exclusionStatus(state, programs);
    const rows: Row[] = [];
    if (state.lastHit) rows.push({ text: t('Defender a ralenti {table}', { table: state.lastHit.table }), detail: tn(state.lastHit.stalls, '{n} à-coup à la dernière partie touchée', '{n} à-coups à la dernière partie touchée', { n: state.lastHit.stalls }), tone: 'warning', icon: 'alert' });
    rows.push({ text: status.text, tone: status.kind === 'ok' ? 'ok' : status.kind === 'failed' || status.kind === 'stale' ? 'warning' : undefined, icon: 'lock' });
    const actions: Action[] = [];
    if (programs && status.kind !== 'ok' && status.kind !== 'unchecked') actions.push({ label: t('Exclure VPX de l’analyse de Defender'), detail: defenderRisk(), icon: 'lock', key: 'defender-exclude', run: () => authorize('exclude', undefined, () => open(() => statusScreen(up), 0)) });
    if (state.exclusion) actions.push({ label: t('Retirer l’exclusion'), icon: 'unlock', key: 'defender-remove', run: () => authorize('remove', undefined, () => open(() => statusScreen(up), 0)) });
    actions.push({ label: t('Retour'), icon: 'back', run: up });
    const shown = flashSections();
    flash = undefined;
    return {
      heading: t('Defender'),
      icon: 'lock',
      lead: t('Quand le script d’une table compile du code pendant la partie, l’antivirus de Windows l’analyse et peut arrêter l’image. Cyber Pinball le mesure : il ne regarde jamais quels antivirus sont installés.'),
      sections: [...shown, { rows }],
      actions,
      back: up,
    };
  }

  function proposalScreen(p: DefenderPending, up: () => void): Built {
    const leave = () => {
      flash = undefined;
      up();
    };
    const actions: Action[] = [
      { label: t('Oui, exclure VPX'), icon: 'lock', key: 'defender-yes', tone: 'warning', run: () => authorize('exclude', p.file, () => (host.exclusion.current() ? leave() : open(() => proposalScreen(p, up), 0))) },
      { label: t('Plus tard'), detail: t('Je te le reproposerai après quelques parties touchées'), icon: 'clock', key: 'defender-later', run: () => { answerDefender(host.logsDir, 'later'); leave(); } },
      { label: t('Ne plus proposer'), detail: t('Seul le constat reste dans Santé'), icon: 'close', key: 'defender-never', run: () => { answerDefender(host.logsDir, 'never'); leave(); } },
    ];
    return {
      heading: t('L’antivirus de Windows ralentit la table'),
      icon: 'alert',
      lead: defenderQuestion(p),
      sections: [...flashSections(), { rows: [{ text: t('Ce que ça change'), detail: defenderRisk(), tone: 'warning', icon: 'lock' }] }],
      actions,
      back: () => { answerDefender(host.logsDir, 'later'); leave(); },
    };
  }

  return {
    offerAfterGame(up) {
      const pending = defenderOffer(readDefenderState(host.logsDir), { inGame: host.inGame(), programs: host.exclusion.programs() });
      if (!pending) return false;
      open(() => proposalScreen(pending, up), 0);
      return true;
    },
    openStatus(up) {
      open(() => statusScreen(up), 0);
    },
    facts: () => defenderHealthFacts(readDefenderState(host.logsDir), host.exclusion.programs()),
    command(id, up) {
      authorize(id === 'defenderExclude' ? 'exclude' : 'remove', undefined, up);
    },
  };
}
