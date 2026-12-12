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
import { loadPlayerProfiles, loadProfilesChoice, MAIN_PROFILE_ID, profileDir, profilesEnabled, repairProfileIdentities, saveProfilesChoice, type PlayerProfile } from '@cyberpinball/core';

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
/** Ce qui tient le changement de joueur occupé : un changement déjà en cours, un autre écran que le front-end, une partie entre amis ou une application. */
export type SwitchBusy = 'switching' | 'phase' | 'host';
export type SwitchResult = { ok: true } | { ok: false; reason: SwitchRefusal; why?: SwitchBusy };

export interface PlayerHost {
  dataDir: string;
  /** « state.phase » du front-end : on ne change de joueur qu'au front-end ou dans ses écrans. */
  phase(): string;
  /** Autre chose qui interdit le changement (une partie entre amis en cours). */
  busy?(): boolean;
  /** Avant l'arrêt : fermer ce qui montre les données du joueur. */
  leaving?(): void;
  /**
   * Après la reconstruction : relancer le réseau, redessiner, et reverrouiller si le joueur a changé (`before` : celui d'avant ;
   * le même profil relu, mis en ligne par exemple, garde ce que son joueur vient de débloquer).
   */
  entered?(profile: PlayerProfile, before: PlayerProfile): void | Promise<void>;
  log?(line: string): void;
  env?: Readonly<Record<string, string | undefined>>;
}

export interface PlayerServices extends ProfileContext {
  /** Les profils sont allumés : toujours, sauf CYBERPINBALL_PROFILS=0. */
  enabled: boolean;
  /** La fiche du profil actif relue (nom, avatar… changés). */
  refresh(): void;
  service<T extends object>(name: string, build: () => T, hooks?: ServiceHooks<T>): T;
  /** Un état lu une fois chez le joueur (réglages d'apparence…) : relu à chaque changement, à son rang. */
  value(name: string, load: () => void): void;
  switchProfile(id: string): Promise<SwitchResult>;
  /**
   * Refait les services du profil actif, relu de profils.json, comme un changement de profil vers
   * lui-même : le réseau s'arrête puis repart (le profil vient d'être mis en ligne). `change` s'exécute
   * entre l'arrêt et la reconstruction : plus rien ne tourne alors, et rien ne réécrit les fichiers qu'il change.
   */
  reload(change?: () => void): Promise<SwitchResult>;
  /** Ce qui interdit de changer de joueur ou de refaire ses services maintenant ; undefined : possible. */
  busy(): SwitchRefusal | undefined;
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
  // Au démarrage, le dernier profil choisi ; profils éteints, toujours le principal.
  const startId = enabled ? loadProfilesChoice(host.dataDir).dernier : MAIN_PROFILE_ID;
  let active: PlayerProfile = loadPlayerProfiles(host.dataDir).find((p) => p.id === startId) ?? loadPlayerProfiles(host.dataDir)[0]!;
  if (active.id !== MAIN_PROFILE_ID) fs.mkdirSync(profileDir(host.dataDir, active.id), { recursive: true });
  let switching = false;
  const slots: Slot[] = [];
  // Un profil déjà mis en ligne sous « Joueur A1B2 » ou sans avatar reprend son nom et son portrait, avant que le réseau ne le lise.
  if (enabled) for (const id of repairProfileIdentities(host.dataDir)) log(`Profils : identité en ligne de « ${id} » remise au nom du profil.`); // i18n-ignore : journal

  const busyWhy = (): SwitchBusy | undefined =>
    switching ? 'switching' : !['menu', 'library'].includes(host.phase()) ? 'phase' : host.busy?.() ? 'host' : undefined;
  const refusal = (): SwitchRefusal | undefined => {
    if (!enabled) return 'disabled';
    return busyWhy() ? 'busy' : undefined;
  };
  /** Le refus d'un changement demandé, écrit au journal avec sa cause : un PIN juste suivi d'un refus se reconnaît. */
  const refused = (id: string, reason: SwitchRefusal): SwitchResult => {
    const why = reason === 'busy' ? busyWhy() : undefined;
    log(`Profils : changement vers « ${id} » refusé (${reason}${why ? `, ${why}${why === 'phase' ? ` « ${host.phase()} »` : ''}` : ''}).`); // i18n-ignore : journal
    return { ok: false, reason, ...(why ? { why } : {}) };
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
      if (reason) return refused(id, reason);
      const next = loadPlayerProfiles(host.dataDir).find((p) => p.id === id);
      if (!next) return refused(id, 'unknown');
      if (next.id === active.id) return { ok: true };
      return enter(next);
    },
    async reload(change) {
      const reason = refusal();
      if (reason) return { ok: false, reason };
      return enter(active, change);
    },
    busy: refusal,
  };

  /** Arrête les services du profil actif, passe à `next` (le même, relu, pour reload) et les reconstruit. */
  async function enter(target: PlayerProfile, change?: () => void): Promise<SwitchResult> {
    switching = true;
    const before = active;
    try {
      host.leaving?.();
      for (const slot of [...slots].reverse()) {
        try {
          await slot.dispose();
        } catch (error) {
          log(`Profils : arrêt de « ${slot.name} » en échec : ${(error as Error).message}`); // i18n-ignore : journal
        }
      }
      change?.();
      if (enabled) repairProfileIdentities(host.dataDir);
      const next = change ? (loadPlayerProfiles(host.dataDir).find((p) => p.id === target.id) ?? target) : target;
      active = next;
      if (next.id !== MAIN_PROFILE_ID) fs.mkdirSync(profileDir(host.dataDir, next.id), { recursive: true });
      for (const slot of slots) slot.build();
      try {
        saveProfilesChoice(host.dataDir, { dernier: next.id });
      } catch (error) {
        log(`Profils : dernier choix non enregistré : ${(error as Error).message}`); // i18n-ignore : journal
      }
      await host.entered?.(next, before);
      log(`Profils : profil « ${next.id} » actif.`); // i18n-ignore : journal
      return { ok: true };
    } finally {
      switching = false;
    }
  }
  return context;
}
