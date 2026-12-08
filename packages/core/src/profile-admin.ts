// Gestion des profils de la borne (profiles.ts) : créer, renommer, avatar, initiales, PIN, supprimer.
// Les refus sont des codes : les écrans écrivent leurs textes.
//
// Un profil supprimé n'est jamais effacé : son dossier part à la corbeille de la racine, avec sa fiche
// (profil.json) pour le remettre à la main. Le profil principal ne se supprime pas.

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { readAvatarImage } from './avatar';
import { movePath, trashDirFor } from './fileops';
import { loadPlayerProfiles, loadProfilesChoice, MAIN_PROFILE_ID, profileDir, savePlayerProfiles, saveProfilesChoice, type PlayerProfile, type ProfilePin } from './profiles';

export const PROFILE_NAME_MAX = 20;

export type ProfileRefusal = 'unknown' | 'name' | 'name-taken' | 'initials' | 'type' | 'avatar' | 'pin' | 'pin-child' | 'main';
export type ProfileEdit = { ok: true; profile: PlayerProfile } | { ok: false; reason: ProfileRefusal };

/** L'avatar demandé : une teinte pour l'initiale sur sa couleur, ou une image déjà réduite (avatar.ts). */
export type ProfileAvatarChoice = { hue: number } | { image: Buffer };

export interface NewProfile {
  nom: string;
  type: 'adulte' | 'enfant';
  avatar?: ProfileAvatarChoice;
  initiales?: string;
  pin?: string;
}

const refused = (reason: ProfileRefusal): ProfileEdit => ({ ok: false, reason });
const PIN = /^[0-9]{4}$/;
const HUE = /^teinte:([0-9]{1,3})$/;
const PORTRAIT = /^[0-9a-f]{64}\.(jpg|png|webp)$/;

/** La teinte d'un avatar sans image ; undefined : une image, ou rien de choisi. */
export function profileHue(avatar: string | undefined): number | undefined {
  const found = HUE.exec(avatar ?? '');
  return found ? Number(found[1]) % 360 : undefined;
}

/** Le fichier de l'image choisie pour ce profil, s'il en a une. */
export function profilePortraitFile(dataDir: string, profile: PlayerProfile): string | undefined {
  if (!profile.avatar || !PORTRAIT.test(profile.avatar)) return undefined;
  const file = path.join(profileDir(dataDir, profile.id), 'portraits', profile.avatar);
  return fs.existsSync(file) ? file : undefined;
}

export const profilePortraitsDir = (dataDir: string, id: string): string => path.join(profileDir(dataDir, id), 'portraits');

function nameOf(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const name = value.normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim();
  return name && [...name].length <= PROFILE_NAME_MAX ? name : undefined;
}

const nameTaken = (profiles: readonly PlayerProfile[], name: string, but?: string) => profiles.some((p) => p.id !== but && p.nom.toLocaleLowerCase() === name.toLocaleLowerCase());

/** Trois lettres, comme les tables les demandent. */
function initialsOf(value: string): string | undefined {
  const letters = value.normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(letters) ? letters : undefined;
}

/** Proposées d'après le nom, quand le joueur n'en a pas choisi. */
export function suggestedInitials(name: string): string {
  return `${name.normalize('NFD').replace(/[^a-zA-Z]/g, '')}XXX`.slice(0, 3).toUpperCase();
}

function storeAvatar(dir: string, choice: ProfileAvatarChoice): string | undefined {
  if ('hue' in choice) return Number.isInteger(choice.hue) && choice.hue >= 0 && choice.hue < 360 ? `teinte:${choice.hue}` : undefined;
  const image = readAvatarImage(choice.image);
  if (!image) return undefined;
  const name = `${image.hash}.${image.ext}`;
  const folder = path.join(dir, 'portraits');
  fs.mkdirSync(folder, { recursive: true });
  writeFileAtomic(path.join(folder, name), image.bytes);
  return name;
}

const derive = (pin: string, salt: string): Promise<Buffer> =>
  new Promise((resolve, reject) => scrypt(pin, Buffer.from(salt, 'hex'), 32, (error, bytes) => (error ? reject(error) : resolve(bytes))));

async function pinRecord(pin: string): Promise<ProfilePin> {
  const sel = randomBytes(16).toString('hex');
  return { sel, hache: (await derive(pin, sel)).toString('hex') };
}

/** Relit la liste, change ce profil, la réécrit : sans attente entre les deux. */
function change(dataDir: string, id: string, apply: (profile: PlayerProfile, all: PlayerProfile[]) => ProfileEdit): ProfileEdit {
  const all = loadPlayerProfiles(dataDir);
  const at = all.findIndex((p) => p.id === id);
  if (at < 0) return refused('unknown');
  const result = apply(all[at]!, all);
  if (result.ok) savePlayerProfiles(dataDir, all.map((p, i) => (i === at ? result.profile : p)));
  return result;
}

export async function createProfile(dataDir: string, input: NewProfile, now = new Date()): Promise<ProfileEdit> {
  const nom = nameOf(input.nom);
  if (!nom) return refused('name');
  if (input.type !== 'adulte' && input.type !== 'enfant') return refused('type');
  const initiales = input.initiales ? initialsOf(input.initiales) : suggestedInitials(nom);
  if (!initiales) return refused('initials');
  if (input.pin !== undefined) {
    if (input.type === 'enfant') return refused('pin-child');
    if (!PIN.test(input.pin)) return refused('pin');
  }
  const pin = input.pin === undefined ? undefined : await pinRecord(input.pin);
  const all = loadPlayerProfiles(dataDir);
  if (nameTaken(all, nom)) return refused('name-taken');
  let id: string;
  do id = `j${randomBytes(4).toString('hex')}`;
  while (all.some((p) => p.id === id) || fs.existsSync(profileDir(dataDir, id)));
  const dir = profileDir(dataDir, id);
  fs.mkdirSync(dir, { recursive: true });
  const avatar = input.avatar ? storeAvatar(dir, input.avatar) : undefined;
  if (input.avatar && !avatar) {
    fs.rmdirSync(dir);
    return refused('avatar');
  }
  // L'apparence de la borne vient avec : sans medias.json à lui, un profil lit celle-ci (profiles.ts).
  const profile: PlayerProfile = { id, nom, type: input.type, ...(avatar ? { avatar } : {}), initiales, ...(pin ? { pin } : {}), creeLe: now.toISOString() };
  savePlayerProfiles(dataDir, [...all, profile]);
  return { ok: true, profile };
}

export function renameProfile(dataDir: string, id: string, name: string): ProfileEdit {
  return change(dataDir, id, (profile, all) => {
    const nom = nameOf(name);
    if (!nom) return refused('name');
    return nameTaken(all, nom, id) ? refused('name-taken') : { ok: true, profile: { ...profile, nom } };
  });
}

export function setProfileInitials(dataDir: string, id: string, value: string): ProfileEdit {
  return change(dataDir, id, (profile) => {
    const initiales = initialsOf(value);
    return initiales ? { ok: true, profile: { ...profile, initiales } } : refused('initials');
  });
}

export function setProfileAvatar(dataDir: string, id: string, choice: ProfileAvatarChoice): ProfileEdit {
  return change(dataDir, id, (profile) => {
    const avatar = storeAvatar(profileDir(dataDir, id), choice);
    return avatar ? { ok: true, profile: { ...profile, avatar } } : refused('avatar');
  });
}

/** Pose, change ou retire (`pin` absent) le PIN d'un adulte ; jamais pour un enfant. */
export async function setProfilePin(dataDir: string, id: string, pin: string | undefined): Promise<ProfileEdit> {
  if (pin !== undefined && !PIN.test(pin)) return refused('pin');
  const record = pin === undefined ? undefined : await pinRecord(pin);
  return change(dataDir, id, (profile) => {
    if (profile.type === 'enfant' && record) return refused('pin-child');
    const { pin: _old, ...rest } = profile;
    return { ok: true, profile: { ...rest, ...(record ? { pin: record } : {}) } };
  });
}

// ---------------------------------------------------------------------------
// Vérifier un PIN

export type ProfilePinResult = 'ok' | 'incorrect' | 'wait';

const PIN_TRIES = 5;
export const PIN_WAIT_MS = 60_000;
const attempts = new Map<string, { failures: number; until: number }>();

/** Le PIN de ce profil, ou celui du maître. Après cinq erreurs, une minute d'attente à chaque essai. */
export async function checkProfilePin(dataDir: string, id: string, pin: string | undefined, now: () => number = Date.now): Promise<ProfilePinResult> {
  const all = loadPlayerProfiles(dataDir);
  const wanted = all.find((p) => p.id === id);
  if (!wanted?.pin) return 'ok';
  const key = `${path.resolve(dataDir)}|${id}`;
  const seen = attempts.get(key) ?? { failures: 0, until: 0 };
  if (now() < seen.until) return 'wait';
  if (pin !== undefined && PIN.test(pin)) {
    for (const record of [wanted.pin, all[0]!.pin]) {
      if (record && timingSafeEqual(await derive(pin, record.sel), Buffer.from(record.hache, 'hex'))) {
        attempts.delete(key);
        return 'ok';
      }
    }
  }
  const failures = seen.failures + 1;
  attempts.set(key, { failures, until: failures >= PIN_TRIES ? now() + PIN_WAIT_MS : 0 });
  return 'incorrect';
}

// ---------------------------------------------------------------------------
// Supprimer

/** Le dossier du profil part à la corbeille ; la liste ne le porte plus. Rien des autres ne bouge. */
export function deleteProfile(dataDir: string, id: string, trashRoot: string, now = new Date()): ProfileEdit {
  if (id === MAIN_PROFILE_ID) return refused('main');
  const all = loadPlayerProfiles(dataDir);
  const profile = all.find((p) => p.id === id);
  if (!profile) return refused('unknown');
  const dir = profileDir(dataDir, id);
  if (fs.existsSync(dir)) {
    writeFileAtomic(path.join(dir, 'profil.json'), JSON.stringify(profile, null, 2) + '\n'); // registre-donnees : ignoré — fiche emportée à la corbeille
    movePath(dir, trashDirFor(trashRoot, `profil ${profile.nom || id} ${id}`, now));
  }
  if (loadProfilesChoice(dataDir).dernier === id) saveProfilesChoice(dataDir, { dernier: MAIN_PROFILE_ID });
  savePlayerProfiles(dataDir, all.filter((p) => p.id !== id));
  return { ok: true, profile };
}
