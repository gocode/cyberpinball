// Les sorties du mode invité (packages/core/src/guest-exits.ts décide) : l'écran « Éteindre ou quitter » de l'invité et
// les trois réglages du profil principal, dans l'écran « Mode invité » (guest-menu.ts).
//
// L'invité y arrive par Retour : depuis « Qui joue ? » (profils allumés : Retour depuis la roue l'ouvre, Retour encore
// mène ici), ou depuis la roue (profils éteints). Sans aucune sortie permise, rien ne change : Retour annule.
// Chaque sortie est revérifiée au moment d'agir, dans ce processus : un écran resté ouvert ne passe pas outre le réglage.

import {
  GUEST_EXIT_ACTIONS,
  guestExitAllowed,
  loadGuestExits,
  mayChooseGuestExits,
  saveGuestExit,
  t,
  type GuestExitAction,
  type IconName,
  type ProfileType,
} from '@cyberpinball/core';
import type { Action, Built } from './library-types';

export interface GuestExitsHost {
  dataDir: string;
  /** Le rôle qui joue (profile-rights.ts) : « invite » en mode invité. */
  role(): ProfileType;
  /**
   * Le profil Enfant qui joue a reçu « Éteindre la borne » dans ses restrictions (profile-child.ts) : relu depuis le fichier
   * à chaque appel, pour qu'un réglage retiré juste avant d'agir ferme la porte. Absent : jamais.
   */
  childMayShutdown?(): boolean;
  library: { openCustom(build: () => Built, at?: number): void; leave(): void };
  /** Profils allumés : « Qui joue ? » s'ouvre ; undefined, profils éteints. */
  switchPlayer?(): boolean;
  /** L'écran de confirmation d'arrêt ou de redémarrage (power.ts), ouvert à l'invité. */
  power(action: 'shutdown' | 'restart', from: { back: () => void; guestOpen: true; may: () => boolean }): void;
  quit(): void;
  log(line: string): void;
}

const ICONS: Readonly<Record<GuestExitAction, IconName>> = { quit: 'pinball-app', restart: 'restart', shutdown: 'power' };

/** Le libellé de la sortie, le même que dans Menu système > Quitter ou éteindre. */
function exitLabel(action: GuestExitAction): string {
  if (action === 'quit') return t('Quitter Cyber Pinball');
  return action === 'restart' ? t('Redémarrer la borne') : t('Éteindre la borne');
}

export function createGuestExits(host: GuestExitsHost) {
  const exits = () => loadGuestExits(host.dataDir);
  /** Revérifié à chaque geste : le réglage du profil principal (invité, ou restrictions de l'Enfant) et le rôle du moment. */
  const allows = (action: GuestExitAction) => {
    const role = host.role();
    return guestExitAllowed(role, action, exits(), role === 'enfant' && host.childMayShutdown?.() === true);
  };
  const hasExit = () => GUEST_EXIT_ACTIONS.some(allows);

  function refuse(action: GuestExitAction): void {
    host.log(`Mode invité : sortie « ${action} » refusée (réglage du profil principal).`); // i18n-ignore : journal
  }

  function run(action: GuestExitAction, back: () => void): void {
    if (!allows(action)) return refuse(action), back();
    host.log(`Mode invité : sortie « ${action} » demandée.`); // i18n-ignore : journal
    if (action === 'quit') return host.quit();
    host.power(action, { back, guestOpen: true, may: () => allows(action) });
  }

  /** L'écran de l'invité : changer de joueur, puis chaque sortie permise ; Retour ramène à la roue. */
  function open(): boolean {
    if (!hasExit()) return false;
    const back = () => host.library.leave();
    const reopen = () => open() || back();
    host.library.openCustom(() => {
      const actions: Action[] = [];
      if (host.switchPlayer)
        actions.push({ label: t('Changer de joueur'), detail: t('Retour à « Qui joue ? »'), icon: 'account', key: 'switch-player', run: () => void (back(), host.switchPlayer?.()) });
      for (const action of GUEST_EXIT_ACTIONS)
        if (allows(action)) actions.push({ label: exitLabel(action), icon: ICONS[action], key: action, run: () => run(action, reopen) });
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      return {
        heading: t('Éteindre ou quitter'),
        icon: 'power',
        lead: host.role() === 'enfant' ? t('Le profil principal a choisi ce qui reste ouvert ici.') : t('Mode invité : le profil principal a choisi ce qui reste ouvert ici.'),
        sections: [],
        actions,
        back,
        guestOpen: true,
      };
    });
    return true;
  }

  /**
   * Les trois réglages, pour l'écran « Mode invité » : chacun bascule entre Oui et Non. Réservés au profil principal :
   * grisés pour tout autre rôle, et l'écriture refusée (saveGuestExit) même si l'action était appelée quand même.
   */
  function settings(): Action[] {
    const chooser = mayChooseGuestExits(host.role());
    const now = exits();
    return GUEST_EXIT_ACTIONS.map(
      (action): Action => ({
        label: now[action] ? t('{exit} : permis', { exit: exitLabel(action) }) : t('{exit} : refusé', { exit: exitLabel(action) }),
        detail: chooser ? (action === 'quit' ? t('Valider : changer · quitter mène au bureau Windows, où tout est ouvert') : t('Valider : changer')) : t('Réservé au profil principal'),
        group: t('Ce que l’invité peut faire'),
        icon: ICONS[action],
        key: `guest-exit-${action}`,
        ...(chooser ? {} : { tone: 'quiet' as const }),
        run: () => {
          if (!saveGuestExit(host.dataDir, host.role(), action, !exits()[action])) host.log(`Mode invité : réglage « ${action} » refusé au rôle ${host.role()}.`); // i18n-ignore : journal
        },
      }),
    );
  }

  return {
    /** L'invité a au moins une sortie permise (l'indice « Retour : éteindre ou quitter »). */
    available: hasExit,
    allows,
    open,
    settings,
    /** Ctrl+Q et la question « Quitter Cyber Pinball ? » : seulement si le profil principal le permet à l'invité. */
    mayQuit: () => allows('quit'),
  };
}
