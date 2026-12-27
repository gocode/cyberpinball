// Les écrans des profils locaux, réunis : « Qui joue ? » (profile-picker.ts), la saisie d'un PIN
// (pin-entry.ts) et la gestion (profile-admin-menu.ts). frontend.ts n'y fait que ses branchements.
// Profils éteints (pont sans vue) : rien ne s'affiche, aucune touche n'est prise, aucun menu ne change.

import { MAIN_PROFILE_ID, t, type AvatarView, type CreateMode, type GuestExit } from '@cyberpinball/core';
import { createPinEntry, type PinKeys, type PinRequest } from './pin-entry';
import { createProfileAdminMenu, type ProfileAdminHost } from './profile-admin-menu';
import { createProfilePicker, profileName } from './profile-picker';
import type { ProfilesBridge } from './profiles-bridge';
import type { createLibrary, ProvidedSystemItem } from './library';

export interface ProfileScreensHost {
  dataDir: string;
  enabled: boolean;
  bridge: ProfilesBridge;
  library: ReturnType<typeof createLibrary>;
  avatar: ProfileAdminHost['avatar'];
  keys(): PinKeys;
  changed(): void;
  covered(): boolean;
  guest: { readonly active: boolean; set(on: boolean): void; remindExit(): void };
  parental(): void;
  moved(): void;
  /** Gérer les profils : tout de suite pour le maître, après son PIN pour un adulte, jamais pour les autres. */
  manage(then: () => void): void;
  /** Ajouter un profil : `then` avec ce qui est permis (tout, ou un Enfant), après le PIN du profil principal si besoin. */
  create(then: (mode: CreateMode) => void): void;
  /** Le joueur actif est le profil principal. */
  isMain(): boolean;
  /** « Restrictions » d'un profil Enfant (profile-child-menu.ts). */
  restrictions(profileId: string, name: string, back: () => void): void;
  /** Les sorties que le profil principal laisse à l'invité (guest-exits.ts) : Retour dans « Qui joue ? » les ouvre. */
  guestExits?: { available(): boolean; open(): boolean };
}

/** D'où le contrôle parental a été ouvert : son « Retour » y ramène. */
type ParentalOrigin = 'borne' | 'profils';

export function createProfileScreens(host: ProfileScreensHost) {
  const { library, bridge } = host;
  const pin = createPinEntry({ keys: host.keys, changed: host.changed });
  let parentalFrom: ParentalOrigin = 'borne';
  /** Une porte qui ne s'ouvre pas ne laisse jamais le joueur sans issue : à défaut, la roue. */
  const openOrLeave = (id: 'borne' | 'amis') => {
    if (!library.openSystemEntry(id)) library.leave();
  };
  const admin = createProfileAdminMenu({
    dataDir: host.dataDir,
    bridge,
    pin,
    library,
    avatar: host.avatar,
    parental: () => {
      parentalFrom = 'profils';
      host.parental();
    },
    switchPlayer: () => {
      library.leave();
      picker.open();
    },
    leave: () => openOrLeave('amis'),
    guest: () => library.runSystemItem('guest-mode', () => admin.open()),
    restrictions: host.restrictions,
    isMain: () => host.isMain(),
  });
  const picker = createProfilePicker({
    dataDir: host.dataDir,
    bridge,
    pin,
    keys: host.keys,
    changed: host.changed,
    covered: () => library.isActive() || host.covered(),
    guest: () => host.guest.active,
    endGuest: () => host.guest.set(false),
    startGuest: () => {
      host.guest.set(true);
      host.guest.remindExit();
    },
    moved: host.moved,
    quitMenu: () => {
      if (host.guest.active && host.guestExits?.open()) return;
      library.openSystemGroupFrom('quitter', () => library.leave());
    },
    guestExits: () => host.guestExits?.available() === true,
    addProfile: () => host.create(() => admin.create(() => library.leave())),
  });

  return {
    /** Menu système : les entrées des profils, sauf profils éteints. */
    install(): void {
      if (!host.enabled) return;
      // Communauté, près de « Mon profil » : créer, modifier, mettre en ligne et changer de profil (retour d'essai, 10/12/2026).
      library.provideSystemItem('profils-borne', {
        get detail() {
          return t('Créer, modifier, mettre en ligne, changer de profil');
        },
        run: () => host.manage(() => admin.open()),
      });
      // Ma borne garde le contrôle parental : le PIN du profil principal et ce qui est réservé.
      library.provideSystemItem('parental', {
        label: t('Contrôle parental'),
        run: () => {
          parentalFrom = 'borne';
          host.parental();
        },
      });
      // En tête de Communauté (« Changer de profil ») et dans Quitter (« Changer de joueur ») : le profil qui joue, et le chemin
      // pour en changer (retour d'essai, 10/12/2026).
      const switchItem = {
        get detail() {
          const view = bridge.view();
          const active = view?.list.find((p) => p.id === view.active);
          return active ? t('{name} joue. Retour à « Qui joue ? »', { name: profileName(active) }) : t('Retour à « Qui joue ? »');
        },
        run: () => {
          library.leave();
          picker.open();
        },
      };
      library.provideSystemItem('switch-profile', switchItem);
      // Hors profil principal seulement : le principal règle son PIN dans le contrôle parental et reste en ligne d'office.
      library.provideSystemItem('profil-pin', this.mine('pin', { detail: t('Le PIN du principal : contrôle parental'), tone: 'quiet', run: () => undefined }));
      library.provideSystemItem('profil-en-ligne', this.mine('online', { detail: t('Celle de la borne : le profil principal la garde'), tone: 'quiet', run: () => undefined }));
      library.provideSystemItem('switch-player', switchItem);
    },
    /**
     * « Modifier mon profil » : pseudo, avatar, PIN et mise en ligne du profil qui joue, réglés par lui-même sans le PIN du
     * principal, s'il y est autorisé (sinon grisé). Pseudo et avatar gardent l'écran du réseau pour le profil principal et
     * quand les profils sont éteints : `fallback`. PIN et mise en ligne n'existent qu'avec les profils, hors profil principal.
     */
    mine(kind: 'name' | 'avatar' | 'pin' | 'online', fallback?: ProvidedSystemItem): ProvidedSystemItem {
      const back = () => {
        if (!library.openSystemEntry('modifier-profil')) library.leave();
      };
      const now = () => (host.enabled && !host.isMain() ? admin.personal(kind, back) : undefined);
      const quiet = { detail: '', tone: 'quiet' as const, run: () => undefined };
      return {
        get label() {
          return fallback?.label;
        },
        get detail() {
          return now()?.detail ?? (fallback ? fallback.detail : quiet.detail);
        },
        get tone() {
          return now() ? now()!.tone : fallback ? fallback.tone : quiet.tone;
        },
        run: () => (now() ?? fallback ?? quiet).run(),
      };
    },
    /** « Retour » du contrôle parental. */
    parentalBack(): void {
      if (host.enabled && parentalFrom === 'profils') admin.open();
      else openOrLeave('borne');
    },
    open: () => picker.open(),
    /** « Qui joue ? » à montrer maintenant. */
    view: () => picker.view(),
    /** Le joueur n'a pas encore choisi son profil : les écrans ne montrent aucune table. */
    choosing: () => picker.pending(),
    /** Essai sans opérateur : valide le dernier joueur à « Qui joue ? » (profile-picker.ts). */
    validateActive: () => picker.validateActive(),
    pinView: () => pin.view(),
    /** Demande un PIN à l'écran (celui du maître, par exemple). */
    askPin: (request: PinRequest) => pin.ask(request),
    get pinActive() {
      return pin.active;
    },
    /** Une touche : true si la saisie du PIN la prend (rien du téléphone n'y entre). */
    pinKey(code: string, repeated: boolean, fromPhone: boolean): boolean {
      if (!pin.active) return false;
      if (!fromPhone) pin.input(code, repeated);
      return true;
    },
    release: (code: string) => pin.release(code),
    /**
     * Mode invité : le menu système est fermé, mais « Qui joue ? » reste ouvert, sans PIN, aux flippers (Retour, Tab), à la souris
     * (cadenas, carte du joueur). Vrai si les profils sont allumés et que « Qui joue ? » s'ouvre.
     */
    available(): boolean {
      return host.enabled && host.guest.active && Boolean(bridge.view());
    },
    /** Comment sortir du mode invité : par « Qui joue ? », où le profil principal demande son PIN s'il en a un ; undefined, profils éteints. */
    guestExit(): GuestExit | undefined {
      const view = host.enabled ? bridge.view() : undefined;
      return view && { pin: Boolean(view.list.find((p) => p.id === MAIN_PROFILE_ID)?.hasPin) };
    },
    openFromGuest(): boolean {
      if (!host.enabled || !host.guest.active || !bridge.view()) return false;
      picker.open();
      return true;
    },
    /** Une touche : true si « Qui joue ? » la prend. */
    key: (code: string, repeated: boolean) => picker.key(code, repeated),
    channels: (host.enabled ? { 'profiles:pick': (at: unknown) => picker.pick(at) } : {}) as ProfilesBridge['channels'],
    /**
     * La carte du joueur du coin d'état : celle du profil qui joue, et elle mène à « Qui joue ? » dès le deuxième profil.
     * Avec un seul, personne d'autre à choisir : elle ouvre son niveau, comme avant les profils.
     */
    card<T extends { name: string; avatar: AvatarView; title: string; guest?: true }>(base: T): T & { who?: true } {
      const view = bridge.view();
      const active = view?.list.find((p) => p.id === view.active);
      // L'Invité garde sa carte (« Invité », « Parties sans XP »), mais elle aussi mène à « Qui joue ? » : jamais d'impasse.
      if (base.guest) return view ? { ...base, title: t('Changer de joueur'), who: true } : base;
      if (!active) return base;
      const level = (base.avatar as { level?: number }).level;
      const own = { ...base, name: profileName(active), avatar: { ...active.avatar, ...(level ? { level } : {}) } };
      return view!.list.length > 1 ? { ...own, title: t('Changer de joueur'), who: true } : own;
    },
  };
}
