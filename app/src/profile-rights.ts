// Les droits du joueur actif (packages/core/src/profile-rights.ts décide) : `peut(droit)` remplace
// `guest.knock(porte)`, et le PIN du maître se demande ici.
//
// Le profil Invité est le mode invité (guestmode.ts) : quand il joue, c'est le rôle « invité », dont les
// droits sont exactement ses portes. L'Enfant a pour l'instant les mêmes (GuestMode.profileRestricted).
// Le PIN du maître est celui du contrôle parental : donné, il ouvre les réglages de la borne et la
// gestion des profils à un Adulte jusqu'au changement de joueur (`relock`) ou à l'inactivité. Tant qu'aucun PIN
// n'existe, la borne n'est pas verrouillée : l'Adulte entre sans PIN, avec un rappel (`remind`).
// Sans Electron : se teste tel quel.

import {
  entryAccess,
  GUEST_LIKE_ROLES,
  isMachineEntry,
  mayManageProfiles,
  roleAllows,
  t,
  type AvatarView,
  type EntryAccess,
  type PinResult,
  type ProfileType,
  type Right,
  type RightsState,
  type SystemEntryId,
} from '@cyberpinball/core';
import type { PinRequest } from './pin-entry';

export interface RightsHost {
  /** Le mode invité (guestmode.ts) : son indice « Verrouillé » sert aussi à l'Enfant. */
  guest: { readonly engaged: boolean; knock(door: Right | undefined): boolean };
  /** Le type du profil actif ; « maître » quand les profils sont éteints. */
  type(): ProfileType;
  /** Le PIN du maître, celui du contrôle parental. */
  master: {
    has(): boolean;
    /** Le PIN du maître est tenu (donné, pas expiré). */
    granted(): boolean;
    unlock(pin: string): Promise<PinResult>;
    /** Reverrouille : le PIN donné ne vaut plus. */
    lock(): void;
  };
  ask(request: PinRequest): void;
  /** Un Enfant a frappé une porte fermée : de quoi lui dire pourquoi (profile-child-menu.ts). */
  refuse?(door: Right): void;
  /** L'avatar du maître, montré à la saisie du PIN. */
  masterAvatar(): AvatarView | undefined;
  /** Un rappel discret (bandeau) : la borne n'est pas protégée. */
  notice?(text: string): void;
}

export interface Rights {
  /** Le rôle qui joue : « invité » quand le mode invité est activé, sinon le type du profil. */
  role(): ProfileType;
  /** Passer par cette porte : vrai s'il peut ; sinon l'indice « Verrouillé » (invité, enfant) et rien d'autre. */
  peut(door: Right | undefined): boolean;
  /** La porte laisse passer, sans indice : pour dessiner, ou décider avant de proposer. */
  allows(door: Right | undefined): boolean;
  /** L'entrée du Menu système : ouverte, avec le PIN du maître, ou fermée. */
  entry(id: SystemEntryId): EntryAccess;
  /** Demande le PIN du maître ; `then` quand il est juste. */
  askMaster(then: () => void): void;
  /** Gérer les profils : `then` tout de suite (maître, ou PIN déjà donné) ou après le PIN du maître. */
  manage(then: () => void): void;
  /** Le joueur actif peut créer, modifier et supprimer des profils maintenant. */
  mayManage(): boolean;
  /** Un Adulte entre dans les réglages de la borne sans PIN du maître (aucun n'est choisi) : le rappel « non protégée ». */
  remind(id?: SystemEntryId): void;
  /** Changement de joueur : le PIN du maître donné ne vaut plus. */
  relock(): void;
}

export function createRights(host: RightsHost): Rights {
  const role = (): ProfileType => (host.guest.engaged ? 'invite' : host.type());
  const state = (): RightsState => ({ masterGranted: host.master.granted(), masterPin: host.master.has() });

  /** Rappel pour un Adulte qui règle la borne alors que le maître n'a choisi aucun PIN (`id` : l'entrée ouverte, s'il y en a une). */
  function remind(id?: SystemEntryId): void {
    if (role() !== 'adulte' || host.master.has() || (id && !isMachineEntry(id))) return;
    host.notice?.(t('Aucun PIN du maître : la borne n’est pas protégée.'));
  }

  /** Le PIN du maître, demandé à qui joue ; `then` quand il est juste. */
  function askMaster(then: () => void): void {
    const wrong = (result: PinResult): string => (result === 'wait' || result === 'busy' ? t('Trop d’essais. Réessaie dans une minute.') : t('PIN incorrect.'));
    const avatar = host.masterAvatar();
    host.ask({
      title: t('PIN du maître'),
      help: host.master.has() ? t('Le PIN du maître est demandé pour régler la borne et gérer les profils.') : t('Le maître doit d’abord choisir un PIN (Ma borne > Profils et contrôle parental).'),
      ...(avatar ? { avatar } : {}),
      cancelLabel: t('annuler'),
      submit: async (pin) => {
        if (!host.master.has()) return t('Aucun PIN du maître pour l’instant.');
        const result = await host.master.unlock(pin);
        if (result !== 'ok') return wrong(result);
        then();
        return undefined;
      },
    });
  }

  const self: Rights = {
    role,
    allows: (door) => roleAllows(role(), door, state()),
    peut(door) {
      // L'invité et l'enfant : la porte du mode invité, avec son indice « Verrouillé ».
      if (GUEST_LIKE_ROLES.includes(role())) {
        const open = host.guest.knock(door);
        if (!open && role() === 'enfant' && door) host.refuse?.(door);
        return open;
      }
      const open = roleAllows(role(), door, state());
      // Détecter ce genre de refus : un Adulte n'a de porte fermée que celles de la borne, sans le PIN du maître.
      if (!open && role() === 'adulte') console.log(`Profils : porte fermée à l'Adulte (${door ?? 'sans nom'}).`); // i18n-ignore : journal
      return open;
    },
    entry: (id) => entryAccess(role(), id, state()),
    askMaster,
    mayManage: () => mayManageProfiles(role(), state()),
    manage(then) {
      if (mayManageProfiles(role(), state())) {
        remind();
        return then();
      }
      if (role() === 'adulte') askMaster(then);
    },
    remind,
    relock: () => host.master.lock(),
  };
  return self;
}
