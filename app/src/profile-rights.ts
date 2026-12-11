// Les droits du joueur actif (packages/core/src/profile-rights.ts décide) : `peut(droit)` remplace
// `guest.knock(porte)`, et le PIN du profil principal se demande ici.
//
// Le profil Invité est le mode invité (guestmode.ts) : quand il joue, c'est le rôle « invité », dont les
// droits sont exactement ses portes. L'Enfant a pour l'instant les mêmes (GuestMode.profileRestricted).
// Le PIN du profil principal est celui du contrôle parental : donné, il ouvre les réglages de la borne et la
// gestion des profils à un Adulte jusqu'au changement de joueur (`relock`) ou à l'inactivité. Tant qu'aucun PIN
// n'existe, la borne n'est pas verrouillée : l'Adulte entre sans PIN, avec un rappel (`remind`).
// Sans Electron : se teste tel quel.

import {
  entryAccess,
  GUEST_LIKE_ROLES,
  isMachineEntry,
  MAIN_PROFILE_ID,
  mayChooseMasterPin,
  pinLogLine,
  pinRefusalText,
  profilePinDetail,
  mayManageProfiles,
  profileCreateMode,
  type CreateMode,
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
  /** Le PIN du profil principal, celui du contrôle parental. */
  master: {
    has(): boolean;
    /** Le PIN du profil principal est tenu (donné, pas expiré). */
    granted(): boolean;
    unlock(pin: string): Promise<PinResult>;
    /** Reverrouille : le PIN donné ne vaut plus. */
    lock(): void;
    /** Ce qui reste de l'attente après cinq erreurs, en secondes. */
    waitingSeconds?(): number;
    /** Pourquoi le PIN ne peut pas être vérifié du tout : pour le journal. */
    unavailable?(): string | undefined;
  };
  ask(request: PinRequest): void;
  /** Un Enfant a frappé une porte fermée : de quoi lui dire pourquoi (profile-child-menu.ts). */
  refuse?(door: Right): void;
  /** L'avatar du maître, montré à la saisie du PIN. */
  masterAvatar(): AvatarView | undefined;
  /** Le principal a autorisé les autres profils à créer un profil (Enfant) : le réglage « Création de profils par les autres ». */
  othersMayCreate?(): boolean;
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
  /** L'entrée du Menu système : ouverte, avec le PIN du profil principal, ou fermée. */
  entry(id: SystemEntryId): EntryAccess;
  /** Demande le PIN du profil principal ; `then` quand il est juste. */
  askMaster(then: () => void): void;
  /** Gérer les profils : `then` tout de suite (maître, ou PIN déjà donné) ou après le PIN du profil principal. */
  manage(then: () => void): void;
  /** Le joueur actif peut créer, modifier et supprimer des profils maintenant. */
  mayManage(): boolean;
  /** Ce que le joueur actif peut créer maintenant : tout, un profil Enfant, ou rien (profileCreateMode). */
  createMode(): CreateMode;
  /** Ajouter un profil : `then` tout de suite avec ce qui est permis, ou après le PIN du profil principal (alors tout). */
  create(then: (mode: CreateMode) => void): void;
  /** Le joueur actif peut créer ou changer le PIN du profil principal : seulement le profil principal lui-même. */
  mayChooseMasterPin(): boolean;
  /** Un Adulte entre dans les réglages de la borne sans PIN du profil principal (aucun n'est choisi) : le rappel « non protégée ». */
  remind(id?: SystemEntryId): void;
  /** Changement de joueur : le PIN du profil principal donné ne vaut plus. */
  relock(): void;
}

export function createRights(host: RightsHost): Rights {
  const role = (): ProfileType => (host.guest.engaged ? 'invite' : host.type());
  const state = (): RightsState => ({ masterGranted: host.master.granted(), masterPin: host.master.has() });

  /** Rappel pour un Adulte qui règle la borne alors que le maître n'a choisi aucun PIN (`id` : l'entrée ouverte, s'il y en a une). */
  function remind(id?: SystemEntryId): void {
    if (role() !== 'adulte' || host.master.has() || (id && !isMachineEntry(id))) return;
    host.notice?.(t('Aucun PIN du profil principal : la borne n’est pas protégée.'));
  }

  /** Le PIN du profil principal, demandé à qui joue ; `then` quand il est juste. */
  function askMaster(then: () => void): void {
    const avatar = host.masterAvatar();
    host.ask({
      title: t('PIN du profil principal'),
      help: host.master.has() ? t('Le PIN du profil principal est demandé pour régler la borne et gérer les profils.') : t('Le profil principal doit d’abord choisir un PIN (Ma borne > Contrôle parental).'),
      ...(avatar ? { avatar } : {}),
      cancelLabel: t('annuler'),
      submit: async (pin) => {
        if (!host.master.has()) return t('Aucun PIN du profil principal pour l’instant.');
        const result = await host.master.unlock(pin);
        const seconds = result === 'wait' ? (host.master.waitingSeconds?.() ?? 0) : 0;
        // Même journal et même texte qu'à « Qui joue ? » (pin-refusal.ts) : jamais un refus ramené à « PIN incorrect ».
        console.log(pinLogLine(`Menu système (rôle ${role()})`, MAIN_PROFILE_ID, result, profilePinDetail(result, seconds, host.master))); // i18n-ignore : journal
        if (result !== 'ok') return pinRefusalText(result, seconds);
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
      // Détecter ce genre de refus : un Adulte n'a de porte fermée que celles de la borne, sans le PIN du profil principal.
      if (!open && role() === 'adulte') console.log(`Profils : porte fermée à l'Adulte (${door ?? 'sans nom'}).`); // i18n-ignore : journal
      return open;
    },
    entry: (id) => entryAccess(role(), id, state()),
    askMaster,
    mayManage: () => mayManageProfiles(role(), state()),
    createMode: () => profileCreateMode(role(), state(), host.othersMayCreate?.() === true),
    create(then) {
      const mode = profileCreateMode(role(), state(), host.othersMayCreate?.() === true);
      if (mode !== 'none') return then(mode);
      // Le PIN du profil principal vaut sa présence : une fois juste, tout est permis.
      askMaster(() => then('any'));
    },
    mayChooseMasterPin: () => mayChooseMasterPin(role()),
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
