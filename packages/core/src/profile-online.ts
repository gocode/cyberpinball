// Mettre un profil en ligne (multiprofil, phase 4) : chaque profil peut avoir sa propre identité réseau.
//
// L'identité d'un joueur, c'est la clé Ed25519 de son social.json (social.ts) : aussi son nodeId
// Hyperswarm, la signature de ses scores et de ses messages, la clé de son coffre. Le profil principal
// garde la sienne, ses amis et son niveau, sans migration : il est en ligne d'office. Un profil ajouté
// est hors ligne tant que le maître ou lui-même ne l'a pas mis en ligne : il ne se connecte à rien,
// ne signe rien, ne publie rien. Le mettre en ligne lui donne une clé neuve, un social.json et un coffre
// à lui, et un niveau à zéro (jamais les parties passées de la borne, qui sont au principal).
//
// Ça se défait : « hors ligne » coupe seulement le réseau du profil (`horsLigne`). Sa clé, ses amis, son coffre
// et son niveau restent là ; le remettre en ligne lui rend la même identité, sans clé neuve. Effacer le compte est
// une autre action (« Supprimer mon compte »).
//
// Un Enfant n'est mis en ligne que si son réglage réseau (profile-child.ts) n'est pas « aucun », et
// reste hors du réseau chaque fois qu'il y revient : le réglage se relit à chaque entrée dans le profil.
//
// Pur, sans Electron : l'application (app/src/frontend.ts) ne fait que demander.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { eraseAccountCopy } from './account';
import { loadChildSettings } from './profile-child';
import { LEVELS_FILE, emptyLevels, levelsDir, saveLevels, startLevels } from './levels';
import { loadPlayerProfiles, MAIN_PROFILE_ID, profileDir, savePlayerProfiles, type PlayerProfile } from './profiles';
import { createPlayerKey } from './sharing';
import { readAvatarImage, writeAvatarFile } from './avatar';
import { profilePortraitFile } from './profile-admin';
import { hasDefaultName, newSocialState, parseSocialState, saveSocial, setName, setOwnAvatar, socialFile, type SocialState } from './social';

/** Ce qu'un profil a le droit de faire sur le réseau : rien, ses amis seulement, ou tout. */
export type PlayerNetwork = 'off' | 'friends' | 'full';

export type OnlineRefusal = 'unknown' | 'type' | 'network';
export type OnlineResult = { ok: true; profile: PlayerProfile; fresh: boolean } | { ok: false; reason: OnlineRefusal };
export type OfflineResult = { ok: true; profile: PlayerProfile } | { ok: false; reason: 'unknown' | 'main' };

/** Ce profil a une identité en ligne (connectée ou mise de côté) : le principal d'office, un autre une fois mis en ligne. */
export function profileIdentity(profile: PlayerProfile): boolean {
  return profile.id === MAIN_PROFILE_ID || typeof profile.enLigne === 'string';
}

/** Ce profil est en ligne maintenant : il a une identité et ne l'a pas mise hors ligne. */
export function profileOnline(profile: PlayerProfile): boolean {
  return profileIdentity(profile) && !profile.horsLigne;
}

/**
 * Le réseau de ce profil au moment de l'entrée. Hors ligne : jamais. Un Enfant suit son réglage
 * (aucun : jamais ; amis seulement : ses amis, sans salon ; complet) ; un adulte, tout.
 */
export function playerNetwork(dataDir: string, profile: PlayerProfile): PlayerNetwork {
  if (!profileOnline(profile)) return 'off';
  if (profile.type !== 'enfant') return 'full';
  const network = loadChildSettings(dataDir, profile.id).network;
  return network === 'none' ? 'off' : network;
}

/** Un niveau neuf, déjà « démarré » à zéro : le niveau de départ ne se tire plus de l'historique de la borne. */
export function writeFreshLevels(dataDir: string, now = new Date()): void {
  const started = startLevels(emptyLevels(), 0, now);
  const { pending: _pending, ...state } = started;
  saveLevels(levelsDir(dataDir), state);
}

/**
 * Efface les copies de secours d'un compte : celle de la clé donnée, ou toutes celles du dossier d'un profil
 * ajouté (`all`). Rend les fichiers que Windows n'a pas laissé effacer.
 */
export function eraseCopiesOf(copiesDir: string, publicKey: string | undefined, all = false): string[] {
  if (all) {
    try {
      fs.rmSync(copiesDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      return [];
    } catch {
      return [copiesDir];
    }
  }
  return publicKey ? eraseAccountCopy(copiesDir, publicKey) : [];
}

/** Ce qui empêche de mettre ce profil en ligne ; undefined : il peut l'être (ou il l'est déjà). */
export function onlineRefusal(dataDir: string, id: string): OnlineRefusal | undefined {
  const profile = loadPlayerProfiles(dataDir).find((p) => p.id === id);
  if (!profile) return 'unknown';
  if (profile.type === 'invite') return 'type';
  if (profileOnline(profile)) return undefined;
  return profile.type === 'enfant' && loadChildSettings(dataDir, id).network === 'none' ? 'network' : undefined;
}

/**
 * Met le profil en ligne : s'il a déjà une identité mise hors ligne, il la retrouve telle quelle (clé, amis, niveau) ;
 * sinon une clé neuve (jamais connectée : la précédente, créée hors ligne, n'a servi
 * à personne), les amis, demandes et badges à vide, le pseudo et les réglages gardés, un niveau à zéro.
 * Rien ne change pour le profil principal, ni pour un profil déjà en ligne.
 */
export function goOnline(dataDir: string, id: string, opts: { now?: Date; copiesDir?: string } = {}): OnlineResult {
  const now = opts.now ?? new Date();
  const reason = onlineRefusal(dataDir, id);
  if (reason) return { ok: false, reason };
  const all = loadPlayerProfiles(dataDir);
  const at = all.findIndex((p) => p.id === id);
  const profile = all[at]!;
  if (profileOnline(profile)) return { ok: true, profile, fresh: false };
  if (profileIdentity(profile)) {
    // Remis en ligne : la même identité, rien ne se refait.
    const { horsLigne: _off, ...resumed } = profile;
    savePlayerProfiles(dataDir, all.map((p, i) => (i === at ? resumed : p)));
    return { ok: true, profile: resumed, fresh: false };
  }
  const dir = profileDir(dataDir, id);
  fs.mkdirSync(dir, { recursive: true });
  // Le compte d'avant (une clé hors ligne) : ses copies de secours partent avec elle.
  let before: SocialState | undefined;
  try {
    before = parseSocialState(JSON.parse(fs.readFileSync(socialFile(dir), 'utf8')));
  } catch {
    before = undefined;
  }
  const key = createPlayerKey();
  const fresh = newSocialState(now, key);
  // Les réglages et le pseudo restent ; tout ce qui tient à l'ancienne clé (amis, demandes, annuaire, badges) repart de zéro.
  const { peerAvatars: _peers, badgesSeries: _series, ...kept } = before ?? fresh;
  const state: SocialState = {
    ...kept,
    key,
    // Un pseudo donné d'office suit la clé ; un pseudo choisi reste.
    ...(before && !hasDefaultName(before) ? {} : { name: fresh.name, nameAt: fresh.nameAt }),
    friends: [],
    incoming: [],
    outgoing: [],
    blocked: [],
    declined: [],
    directory: [],
    directorySeenChecked: true,
    events: [],
    badges: [],
    badgesChecked: false,
  };
  saveSocial(dir, state);
  if (before && opts.copiesDir) eraseAccountCopy(opts.copiesDir, before.key.publicKey);
  // Le niveau d'un compte neuf : zéro, sans l'historique de la borne ; l'ancien emplacement aussi se vide.
  fs.rmSync(path.join(dir, LEVELS_FILE), { force: true });
  writeFreshLevels(dir, now);
  const online: PlayerProfile = { ...profile, enLigne: now.toISOString() };
  savePlayerProfiles(dataDir, all.map((p, i) => (i === at ? online : p)));
  // Le pseudo réseau reprend le nom du profil (et son portrait), au lieu de « Joueur XXXX » donné d'office à la clé.
  syncProfileIdentity(dataDir, id, { name: 'default', avatar: 'missing', now });
  return { ok: true, profile: online, fresh: true };
}

/**
 * Met le profil hors ligne : le réseau ne part plus pour lui (playerNetwork), mais sa clé, ses amis, son coffre et
 * son niveau sont gardés pour qu'il retrouve son identité en le remettant en ligne (goOnline). Rien ne s'efface ici.
 * Le profil principal reste en ligne ; un profil jamais mis en ligne est déjà hors ligne.
 */
export function goOffline(dataDir: string, id: string): OfflineResult {
  const all = loadPlayerProfiles(dataDir);
  const at = all.findIndex((p) => p.id === id);
  if (at < 0) return { ok: false, reason: 'unknown' };
  const profile = all[at]!;
  if (profile.id === MAIN_PROFILE_ID) return { ok: false, reason: 'main' };
  if (!profileOnline(profile)) return { ok: true, profile };
  const off: PlayerProfile = { ...profile, horsLigne: true };
  savePlayerProfiles(dataDir, all.map((p, i) => (i === at ? off : p)));
  return { ok: true, profile: off };
}

/**
 * Le pseudo et l'avatar réseau d'un profil ajouté suivent ce que le joueur a choisi pour le profil (nom, portrait) :
 * sans cela, un profil mis en ligne s'annonçait « Joueur A1B2 », sans son nom ni son image.
 * `name` : 'default' ne remplace que le pseudo donné d'office, 'always' remplace toujours (le profil a été renommé).
 * `avatar` : 'missing' ne pose que s'il n'y en a pas encore, 'always' remplace (le portrait du profil a changé).
 * Le principal n'est pas touché : son pseudo est celui de son compte. Rend vrai si social.json a changé.
 */
export function syncProfileIdentity(dataDir: string, id: string, opts: { name?: 'default' | 'always'; avatar?: 'missing' | 'always'; now?: Date } = {}): boolean {
  const profile = loadPlayerProfiles(dataDir).find((p) => p.id === id);
  if (!profile || profile.id === MAIN_PROFILE_ID || !profileIdentity(profile)) return false;
  const dir = profileDir(dataDir, id);
  let state: SocialState | undefined;
  try {
    state = parseSocialState(JSON.parse(fs.readFileSync(socialFile(dir), 'utf8')));
  } catch {
    return false;
  }
  if (!state) return false;
  let next = state;
  if (profile.nom && opts.name && (opts.name === 'always' || hasDefaultName(state))) next = setName(next, profile.nom, opts.now ?? new Date()) ?? next;
  const portrait = profilePortraitFile(dataDir, profile);
  if (portrait && opts.avatar && (opts.avatar === 'always' || !next.avatar)) {
    try {
      // lecture entière : portrait que l'application a elle-même écrit (256 x 256), toujours petit
      const image = readAvatarImage(fs.readFileSync(portrait));
      if (image) next = setOwnAvatar(next, writeAvatarFile(dir, image));
    } catch {
      // portrait illisible : l'avatar réseau reste ce qu'il est
    }
  }
  if (next === state) return false;
  saveSocial(dir, next);
  return true;
}

/** Répare les profils déjà mis en ligne sous un pseudo d'office ou sans avatar : à chaque entrée dans un profil. */
export function repairProfileIdentities(dataDir: string): string[] {
  return loadPlayerProfiles(dataDir)
    .filter((p) => p.id !== MAIN_PROFILE_ID && profileIdentity(p))
    .filter((p) => syncProfileIdentity(dataDir, p.id, { name: 'default', avatar: 'missing' }))
    .map((p) => p.id);
}
