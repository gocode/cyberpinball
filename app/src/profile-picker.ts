// « Qui joue ? » : le choix du joueur, aux flippers ou à la souris (app/renderer/profils.js le dessine).
// À montrer au démarrage à plusieurs profils et au retour du mode attente (`ask` du pont des profils),
// ou à la demande (« Changer de joueur », la carte du joueur). Il se cache tant qu'un autre écran est
// ouvert par-dessus l'écran des tables, et revient à sa fermeture. Interrupteur éteint : rien.

import { MAIN_PROFILE_ID, pinRefusalText, t, type AvatarView } from '@cyberpinball/core';
import type { PinEntry, PinKeys } from './pin-entry';
import type { ProfileCard, ProfilesBridge, SwitchAnswer } from './profiles-bridge';

export interface ProfilePickerHost {
  dataDir: string;
  bridge: ProfilesBridge;
  pin: PinEntry;
  keys(): PinKeys;
  changed(): void;
  /** Autre chose que l'écran des tables est montré : « Qui joue ? » attend. */
  covered(): boolean;
  guest(): boolean;
  startGuest(): void;
  /** Un profil est choisi pendant le mode invité : le mode invité prend fin (sans combinaison ; le PIN du profil, lui, reste demandé). */
  endGuest(): void;
  /** Le focus change de tuile : son son. */
  moved(): void;
  /** Menu système > « Quitter ou éteindre » ; en mode invité, l'écran des sorties que le profil principal lui laisse (guest-exits.ts). */
  quitMenu(): void;
  /** Mode invité : le profil principal lui laisse au moins une sortie (quitter, redémarrer, éteindre). */
  guestExits?(): boolean;
  /** L'écran de création d'un profil : réservé au maître, ou à un adulte qui donne le PIN du profil principal (profile-rights.ts). */
  addProfile(): void;
}

export interface PickerTile {
  kind: 'profile' | 'guest' | 'add';
  key: string;
  name: string;
  sub: string;
  avatar?: AvatarView;
  lock?: boolean;
}

export interface PickerView {
  title: string;
  /** Le mot du titre écrit en vert. */
  accent: string;
  tiles: PickerTile[];
  index: number;
  note: string;
  status?: string;
  hints: [string, string?][];
}

export const profileName = (card: ProfileCard): string => card.nom || t('Joueur');

export function profileTypeLabel(card: Pick<ProfileCard, 'type'>): string {
  if (card.type === 'maitre') return t('Principal');
  return card.type === 'enfant' ? t('Enfant') : t('Adulte');
}

export function createProfilePicker(host: ProfilePickerHost) {
  /** Ouvert à la demande : Retour le referme sans rien changer. */
  let manual = false;
  let index = 0;
  /** Le curseur est posé à chaque nouvelle apparition. */
  let placed = false;
  let status: string | undefined;

  const profiles = () => host.bridge.view();
  const call = <T>(name: string, ...args: unknown[]): T => host.bridge.channels[`profiles:${name}`]!(...args) as T;

  const wanted = () => {
    const view = profiles();
    // Même en mode invité, « Changer de joueur » reste ouvert : l'Invité n'est jamais bloqué (retour d'essai, 11/12/2026).
    return Boolean(view && (manual || (!host.guest() && view.ask)));
  };

  function tiles(): PickerTile[] {
    const view = profiles()!;
    const master = view.list.find((p) => p.id === MAIN_PROFILE_ID);
    return [
      ...view.list.map((p): PickerTile => ({ kind: 'profile', key: p.id, name: profileName(p), sub: profileTypeLabel(p), avatar: p.avatar, lock: p.hasPin })),
      { kind: 'guest', key: 'invite', name: t('Invité'), sub: t('Rien n’est gardé') },
      { kind: 'add', key: 'ajouter', name: t('Ajouter'), sub: master?.hasPin ? t('PIN du profil principal') : t('Un nouveau profil'), lock: master?.hasPin },
    ];
  }

  /** Visible maintenant ; pose le curseur sur le dernier joueur à chaque apparition. */
  function shown(): boolean {
    if (!wanted()) {
      placed = false;
      return false;
    }
    if (host.covered()) return false;
    if (!placed) {
      placed = true;
      status = undefined;
      const view = profiles()!;
      index = Math.max(0, view.list.findIndex((p) => p.id === view.active));
    }
    return true;
  }

  /**
   * Retour referme « Qui joue ? » sans rien choisir. En mode invité, toujours : on revient à la roue, verrouillée. Sinon, seulement
   * s'il a été ouvert à la demande : sans réponse au démarrage, le dernier joueur ne passe pas.
   */
  const cancellable = () => manual && (host.guest() || !profiles()!.ask);
  /** L'invité a des sorties permises : Retour les ouvre au lieu d'annuler (leur écran ramène à la roue, toujours verrouillée). */
  const guestExits = () => host.guest() && host.guestExits?.() === true;

  function done(keepGuest = false): void {
    if (!keepGuest && host.guest()) host.endGuest();
    manual = false;
    placed = false;
    status = undefined;
    // Le choix est fait : le réseau du joueur peut démarrer (frontend.ts, playerNetwork_).
    host.changed();
  }

  /** Toujours la raison : celle du PIN (pin-refusal.ts, la même qu'au Menu système), ou ce qui tient le changement. */
  function refusal(answer: SwitchAnswer): string | undefined {
    if (answer.ok) return undefined;
    if (answer.reason === 'pin') return pinRefusalText(answer.pin, answer.seconds);
    const why = 'why' in answer ? answer.why : undefined;
    if (why === 'switching') return t('Un changement de joueur est déjà en cours : réessaie dans un instant.');
    if (why === 'phase') return t('Le changement de joueur se fait depuis l’écran des tables : reviens-y, puis réessaie.');
    if (why === 'host') return t('Impossible de changer de joueur pendant une partie entre amis ou une application ouverte.');
    if (answer.reason === 'unknown') return t('Ce profil n’existe plus.');
    return t('Impossible de changer de joueur maintenant.');
  }

  async function switchTo(id: string, pin?: string): Promise<string | undefined> {
    const answer = await call<Promise<SwitchAnswer>>('switch', id, pin);
    if (answer.ok) done();
    return refusal(answer);
  }

  function choose(tile: PickerTile): void {
    status = undefined;
    const view = profiles()!;
    if (tile.kind === 'guest') {
      call('keep');
      done(true);
      if (!host.guest()) host.startGuest();
      return;
    }
    if (tile.kind === 'add') return host.addProfile();
    const card = view.list.find((p) => p.id === tile.key)!;
    if (card.hasPin) {
      host.pin.ask({
        title: t('PIN de {name}', { name: profileName(card) }),
        help: card.id === MAIN_PROFILE_ID ? t('Le profil principal est protégé par son PIN.') : t('{name} a choisi un PIN pour son profil. Oublié ? Le PIN du profil principal l’ouvre aussi.', { name: profileName(card) }),
        avatar: card.avatar,
        cancelLabel: t('« Qui joue ? »'),
        submit: (pin) => switchTo(card.id, pin),
      });
      return;
    }
    if (card.id === view.active) {
      call('keep');
      done();
      return;
    }
    void switchTo(card.id).then((error) => {
      status = error;
      host.changed();
    });
  }

  function view(): PickerView | undefined {
    if (!shown()) return undefined;
    const all = tiles();
    index = Math.min(index, all.length - 1);
    const tile = all[index]!;
    const active = profiles()!.active;
    return {
      title: t('Qui joue ?'),
      accent: t('joue'),
      tiles: all,
      index,
      note:
        tile.kind === 'profile' && tile.key === active
          ? t('{name} est le dernier à avoir joué. Tes scores, ta roue et tes amis te suivent.', { name: tile.name })
          : t('Tes scores, ta roue et tes amis te suivent.'),
      ...(status ? { status } : {}),
      hints: [
        [t('Flippers : choisir')],
        [tile.kind === 'profile' ? t('Valider : jouer avec {name}', { name: tile.name }) : t('Valider : choisir'), host.keys().confirm[0]],
        [cancellable() && !guestExits() ? t('Retour : annuler') : t('Retour : éteindre ou quitter'), host.keys().exit[0]],
      ],
    };
  }

  return {
    view,
    /**
     * Le choix du joueur est à faire (« Qui joue ? » demandé, ou « Changer de joueur » ouvert), même si un autre écran
     * le recouvre pour l'instant : tant qu'il dure, aucune table n'est montrée nulle part (frontend.ts, profileChoosing).
     */
    pending: wanted,
    /**
     * Sans opérateur (autopilote d'un essai sur la borne) : « Qui joue ? » est demandé au démarrage d'une borne à
     * plusieurs profils, et personne ne répond. Valide le dernier joueur, celui que l'écran propose déjà : rien n'est écrit sur
     * le disque (la demande n'est qu'en mémoire), le VPX et les réglages de table sont ceux de ses parties. Jamais l'Invité : le
     * mode invité est gardé d'un démarrage à l'autre et fermerait les réglages du joueur de la borne. 'pin' : ce profil a un PIN,
     * qu'un essai sans opérateur ne saisit pas ; 'none' : le choix n'était pas à faire.
     */
    validateActive(): 'none' | 'ok' | 'pin' {
      if (!wanted()) return 'none';
      const view = profiles()!;
      const card = view.list.find((p) => p.id === view.active);
      if (!card || card.hasPin) return 'pin';
      call('keep');
      done();
      return 'ok';
    },
    /** « Changer de joueur ». */
    open(): void {
      if (!profiles()) return;
      manual = true;
      placed = false;
      host.changed();
    },
    /** Une touche pendant que « Qui joue ? » est montré ; false : il ne l'est pas. */
    key(code: string, repeated: boolean): boolean {
      if (!shown()) return false;
      const keys = host.keys();
      const step = keys.previous.includes(code) ? -1 : keys.next.includes(code) ? 1 : 0;
      if (step) {
        const n = tiles().length;
        index = (index + step + n) % n;
        status = undefined;
        host.moved();
      } else if (!repeated && keys.confirm.includes(code)) choose(tiles()[index]!);
      else if (!repeated && keys.exit.includes(code)) {
        // Sans réponse à « Qui joue ? », le dernier joueur ne passe pas : on ne peut qu'éteindre ou quitter.
        // Annuler ne choisit personne : le mode invité reste (il s'arrêtait, et Retour deux fois contournait le PIN ; 12/12/2026).
        // L'invité : « Qui joue ? » se referme d'abord (sinon il reviendrait sur l'écran des sorties), le mode invité reste.
        if (guestExits()) {
          done(true);
          host.quitMenu();
        } else if (cancellable()) done(true);
        else host.quitMenu();
      }
      host.changed();
      return true;
    },
    /** Clic sur une tuile. */
    pick(at: unknown): void {
      if (!shown() || host.pin.active) return;
      const tile = typeof at === 'number' ? tiles()[at] : undefined;
      if (!tile) return;
      index = at as number;
      choose(tile);
      host.changed();
    },
  };
}
