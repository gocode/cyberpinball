// Le profil actif et les services du joueur qu'on reconstruit quand il change (packages/core/src/
// profiles.ts dit où sont ses fichiers). Sans Electron : se teste tel quel.
//
// Un service du joueur lit ses fichiers à sa construction et garde en mémoire ce qu'il a lu. Il se
// déclare ici par service() : ce qui en sort est un relais, toujours le même objet, vers l'instance du
// profil actif. Ceux qui le reçoivent (menus, autres services) n'ont rien à savoir du changement.
// L'ordre de déclaration est l'ordre de construction ; l'arrêt se fait dans l'ordre inverse.
//
// Un abonnement pris sur le relais (méthode « onXxx ») et jamais défait est repris sur la nouvelle
// instance : un écran abonné une fois au réseau le reste.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { loadPlayerProfiles, loadProfilesChoice, MAIN_PROFILE_ID, profileDir, profilesEnabled, saveProfilesChoice, type PlayerProfile } from '@cyberpinball/core';

export interface ProfileContext {
  profile(): PlayerProfile;
  /** Le dossier des fichiers du joueur actif ; le dossier des données pour le profil principal. */
  dir(): string;
}

export interface ServiceHooks<T> {
  /** Arrête l'instance et écrit ce qu'elle gardait, avant que le profil change. */
  dispose?(service: T): void | Promise<void>;
}

export type SwitchRefusal = 'disabled' | 'unknown' | 'busy';
export type SwitchResult = { ok: true } | { ok: false; reason: SwitchRefusal };

export interface PlayerHost {
  dataDir: string;
  /** « state.phase » du front-end : on ne change de joueur qu'au front-end ou dans ses écrans. */
  phase(): string;
  /** Autre chose qui interdit le changement (une partie entre amis en cours). */
  busy?(): boolean;
  /** Avant l'arrêt : fermer ce qui montre les données du joueur. */
  leaving?(): void;
  /** Après la reconstruction : reverrouiller, relancer le réseau, redessiner. */
  entered?(profile: PlayerProfile): void | Promise<void>;
  log?(line: string): void;
  env?: Readonly<Record<string, string | undefined>>;
}

export interface PlayerServices extends ProfileContext {
  /** L'interrupteur CYBERPINBALL_PROFILS est mis. */
  enabled: boolean;
  /** La fiche du profil actif relue (nom, avatar… changés). */
  refresh(): void;
  service<T extends object>(name: string, build: () => T, hooks?: ServiceHooks<T>): T;
  /** Un état lu une fois chez le joueur (réglages d'apparence…) : relu à chaque changement, à son rang. */
  value(name: string, load: () => void): void;
  switchProfile(id: string): Promise<SwitchResult>;
}

/** Les copies de secours du compte, hors du dossier des données : un sous-dossier par profil ajouté. */
export function playerCopiesDir(copies: string, id: string): string {
  return id === MAIN_PROFILE_ID ? copies : path.join(copies, 'profils', id);
}

interface Subscription {
  method: PropertyKey;
  listener: unknown;
  off: () => void;
}

const isNested = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype && Object.values(Object.getOwnPropertyDescriptors(value)).some((d) => typeof d.value === 'function');

/** Le relais vers l'instance du moment : méthodes, sous-objets à méthodes et valeurs. */
export function forwarding<T extends object>(current: () => T, subscriptions?: Set<Subscription>): T {
  const kept = new Map<PropertyKey, unknown>();
  const at = (): Record<PropertyKey, unknown> => current() as Record<PropertyKey, unknown>;
  const invoke = (method: PropertyKey, args: unknown[]): unknown => {
    const target = at();
    return Reflect.apply(target[method] as (...a: unknown[]) => unknown, target, args);
  };
  const forwarder = (method: PropertyKey) => (...args: unknown[]): unknown => {
    const result = invoke(method, args);
    if (!subscriptions || typeof method !== 'string' || !/^on[A-Z]/.test(method) || args.length !== 1 || typeof args[0] !== 'function' || typeof result !== 'function') return result;
    const subscription: Subscription = { method, listener: args[0], off: result as () => void };
    subscriptions.add(subscription);
    return () => {
      subscriptions.delete(subscription);
      subscription.off();
    };
  };
  return new Proxy({} as T, {
    get(_, prop) {
      const value = at()[prop];
      if (typeof value === 'function') {
        if (!kept.has(prop)) kept.set(prop, forwarder(prop));
        return kept.get(prop);
      }
      if (isNested(value)) {
        if (!kept.has(prop)) kept.set(prop, forwarding(() => at()[prop] as object));
        return kept.get(prop);
      }
      return value;
    },
    set: (_, prop, value) => Reflect.set(current(), prop, value),
    has: (_, prop) => Reflect.has(current(), prop),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor(_, prop) {
      const found = Reflect.getOwnPropertyDescriptor(current(), prop);
      return found && { ...found, configurable: true };
    },
  });
}

interface Slot {
  name: string;
  build(): void;
  dispose(): void | Promise<void>;
}

export function createPlayerServices(host: PlayerHost): PlayerServices {
  const enabled = profilesEnabled(host.env ?? process.env);
  const log = host.log ?? (() => {});
  // Au démarrage, le dernier profil choisi ; interrupteur éteint, toujours le principal.
  const startId = enabled ? loadProfilesChoice(host.dataDir).dernier : MAIN_PROFILE_ID;
  let active: PlayerProfile = loadPlayerProfiles(host.dataDir).find((p) => p.id === startId) ?? loadPlayerProfiles(host.dataDir)[0]!;
  if (active.id !== MAIN_PROFILE_ID) fs.mkdirSync(profileDir(host.dataDir, active.id), { recursive: true });
  let switching = false;
  const slots: Slot[] = [];

  const refusal = (): SwitchRefusal | undefined => {
    if (!enabled) return 'disabled';
    if (switching || !['menu', 'library'].includes(host.phase()) || host.busy?.()) return 'busy';
    return undefined;
  };

  const context: PlayerServices = {
    enabled,
    refresh() {
      active = loadPlayerProfiles(host.dataDir).find((p) => p.id === active.id) ?? active;
    },
    profile: () => active,
    dir: () => profileDir(host.dataDir, active.id),
    service<T extends object>(name: string, build: () => T, hooks: ServiceHooks<T> = {}): T {
      let instance = build();
      // Éteint : l'instance elle-même, rien entre elle et ceux qui l'utilisent.
      if (!enabled) return instance;
      const subscriptions = new Set<Subscription>();
      slots.push({
        name,
        build() {
          instance = build();
          const next = instance as Record<PropertyKey, (listener: unknown) => () => void>;
          for (const s of subscriptions) s.off = next[s.method]!.call(next, s.listener);
        },
        dispose: () => hooks.dispose?.(instance),
      });
      return forwarding(() => instance, subscriptions);
    },
    value(name, load) {
      load();
      if (enabled) slots.push({ name, build: load, dispose: () => {} });
    },
    async switchProfile(id) {
      const reason = refusal();
      if (reason) return { ok: false, reason };
      const next = loadPlayerProfiles(host.dataDir).find((p) => p.id === id);
      if (!next) return { ok: false, reason: 'unknown' };
      if (next.id === active.id) return { ok: true };
      switching = true;
      try {
        host.leaving?.();
        for (const slot of [...slots].reverse()) {
          try {
            await slot.dispose();
          } catch (error) {
            log(`Profils : arrêt de « ${slot.name} » en échec : ${(error as Error).message}`); // i18n-ignore : journal
          }
        }
        active = next;
        if (next.id !== MAIN_PROFILE_ID) fs.mkdirSync(profileDir(host.dataDir, next.id), { recursive: true });
        for (const slot of slots) slot.build();
        try {
          saveProfilesChoice(host.dataDir, { dernier: next.id });
        } catch (error) {
          log(`Profils : dernier choix non enregistré : ${(error as Error).message}`); // i18n-ignore : journal
        }
        await host.entered?.(next);
        log(`Profils : profil « ${next.id} » actif.`); // i18n-ignore : journal
        return { ok: true };
      } finally {
        switching = false;
      }
    },
  };
  return context;
}
