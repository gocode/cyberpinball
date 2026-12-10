// Les écrans des profils locaux, réunis : « Qui joue ? » (profile-picker.ts), la saisie d'un PIN
// (pin-entry.ts) et la gestion (profile-admin-menu.ts). frontend.ts n'y fait que ses branchements.
// Interrupteur éteint (pont sans vue) : rien ne s'affiche, aucune touche n'est prise, aucun menu ne change.

import { t, type AvatarView } from '@cyberpinball/core';
import { createPinEntry, type PinKeys, type PinRequest } from './pin-entry';
import { createProfileAdminMenu, type ProfileAdminHost } from './profile-admin-menu';
import { createProfilePicker, profileName } from './profile-picker';
import type { ProfilesBridge } from './profiles-bridge';
import type { createLibrary } from './library';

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
  /** « Restrictions » d'un profil Enfant (profile-child-menu.ts). */
  restrictions(profileId: string, name: string, back: () => void): void;
}

export function createProfileScreens(host: ProfileScreensHost) {
  const { library, bridge } = host;
  const pin = createPinEntry({ keys: host.keys, changed: host.changed });
  const admin = createProfileAdminMenu({
    dataDir: host.dataDir,
    bridge,
    pin,
    library,
    avatar: host.avatar,
    parental: host.parental,
    guest: () => library.runSystemItem('guest-mode', () => admin.open()),
    restrictions: host.restrictions,
  });
  const picker = createProfilePicker({
    dataDir: host.dataDir,
    bridge,
    pin,
    keys: host.keys,
    changed: host.changed,
    covered: () => library.isActive() || host.covered(),
    guest: () => host.guest.active,
    startGuest: () => {
      host.guest.set(true);
      host.guest.remindExit();
    },
    moved: host.moved,
    quitMenu: () => library.openSystemGroupFrom('quitter', () => library.leave()),
    addProfile: () => host.manage(() => admin.create(() => library.leave())),
  });

  return {
    /** Menu système : les entrées des profils, interrupteur allumé seulement. */
    install(): void {
      if (!host.enabled) return;
      library.provideSystemItem('parental', { label: t('Profils et contrôle parental'), run: () => host.manage(() => admin.open()) });
      library.provideSystemItem('switch-player', {
        get detail() {
          return t('Retour à « Qui joue ? »');
        },
        run: () => {
          library.leave();
          picker.open();
        },
      });
    },
    /** « Retour » du contrôle parental. */
    parentalBack(): void {
      if (host.enabled) admin.open();
      else library.openSystemEntry('borne');
    },
    open: () => picker.open(),
    /** « Qui joue ? » à montrer maintenant. */
    view: () => picker.view(),
    /** Le joueur n'a pas encore choisi son profil : les écrans ne montrent aucune table. */
    choosing: () => picker.pending(),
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
    /** Une touche : true si « Qui joue ? » la prend. */
    key: (code: string, repeated: boolean) => picker.key(code, repeated),
    channels: (host.enabled ? { 'profiles:pick': (at: unknown) => picker.pick(at) } : {}) as ProfilesBridge['channels'],
    /** La carte du joueur du coin d'état : celle du profil qui joue, et elle mène à « Qui joue ? ». */
    card<T extends { name: string; avatar: AvatarView; title: string; guest?: true }>(base: T): T & { who?: true } {
      const view = bridge.view();
      const active = view?.list.find((p) => p.id === view.active);
      if (!active || base.guest) return base;
      const level = (base.avatar as { level?: number }).level;
      return { ...base, name: profileName(active), avatar: { ...active.avatar, ...(level ? { level } : {}) }, title: t('Changer de joueur'), who: true };
    },
  };
}
