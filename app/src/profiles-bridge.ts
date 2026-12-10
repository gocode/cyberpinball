// Ce que les écrans des profils lisent et demandent : l'état diffusé aux fenêtres (`profiles`) et les
// IPC « profiles:… ». Interrupteur CYBERPINBALL_PROFILS éteint : ni état ni IPC. Sans Electron : les
// canaux sont posés par le « handle » de l'appelant.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  avatarHue,
  avatarInitials,
  avatarPath,
  checkProfilePin,
  createProfile,
  deleteProfile,
  familyScores,
  isAvatarFileName,
  loadPlayerProfiles,
  loadProfilesChoice,
  MAIN_PROFILE_ID,
  mediaUrl,
  profileHue,
  profilePortraitFile,
  profilePortraitsDir,
  renameProfile,
  saveProfilesChoice,
  setProfileAvatar,
  setProfileInitials,
  setProfilePin,
  setProfileType,
  type AvatarView,
  type MasterPin,
  type NewProfile,
  type PlayerProfile,
  type ProfileAvatarChoice,
  type ProfileEdit,
  type ProfileType,
  type ScorePeriod,
} from '@cyberpinball/core';
import type { PlayerServices, SwitchRefusal } from './profiles';

/** Un profil tel que les écrans le montrent : jamais son PIN. */
export interface ProfileCard {
  id: string;
  /** Vide : le principal qui n'a ni nom de profil ni pseudo. */
  nom: string;
  type: ProfileType;
  initiales?: string;
  hasPin: boolean;
  avatar: AvatarView;
}

export interface ProfilesView {
  active: string;
  list: ProfileCard[];
  /** L'option de la borne : redemander « Qui joue ? » après le mode attente. */
  askAfterAttract: boolean;
  /** « Qui joue ? » est à montrer (démarrage à plusieurs profils, ou retour du mode attente). */
  ask: boolean;
}

export interface FamilyLine {
  profile: ProfileCard;
  rank: number;
  score: number;
  at: string;
  initials?: string;
}

export type SwitchAnswer = { ok: true } | { ok: false; reason: SwitchRefusal | 'pin' | 'wait' };
export type EditAnswer = { ok: true; id: string } | { ok: false; reason: string };

export interface ProfilesBridgeHost {
  dataDir: string;
  /** La corbeille de la racine, lue au moment de supprimer. */
  trashRoot(): string;
  player: PlayerServices;
  /** L'état des fenêtres est à rediffuser. */
  changed(): void;
  /** Le PIN du profil principal et le droit de gérer les profils (profile-rights.ts) ; absent : tout est permis. */
  rights?: { master: MasterPin; mayManage(): boolean };
}

export interface ProfilesBridge {
  /** Le champ `profiles` de l'état des fenêtres ; undefined : interrupteur éteint. */
  view(): ProfilesView | undefined;
  /** Le mode attente vient de finir. */
  attractLeft(): void;
  /** Dossiers d'images que les fenêtres peuvent charger. */
  mediaDirs(): string[];
  /** Les canaux IPC et ce qu'ils font. */
  channels: Record<string, (...args: unknown[]) => unknown>;
}

/**
 * Au départ d'un joueur, tout ce qui joue pour lui s'arrête : mode attente, fiche et ses vidéos,
 * Juke-box. Les téléchargements sont à la borne : rien ici ne les touche.
 */
export function stopPlayback(playing: { attract(): void; library(): void; jukebox: { preview(youtube: undefined): void; close(): void } }): void {
  playing.attract();
  playing.library();
  playing.jukebox.preview(undefined);
  playing.jukebox.close();
}

/** Le pseudo et l'avatar en ligne du principal : sa tuile les prend tant qu'il n'a rien choisi. */
function mainIdentity(dataDir: string): { name: string; file?: string } {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'social.json'), 'utf8')) as { name?: unknown; avatar?: unknown };
    return { name: typeof raw.name === 'string' ? raw.name : '', ...(isAvatarFileName(raw.avatar) ? { file: avatarPath(dataDir, raw.avatar) } : {}) };
  } catch {
    return { name: '' };
  }
}

/** La liste des profils, relue au plus une fois par seconde : le tableau des scores en demande une par table. */
let readProfiles: { dataDir: string; at: number; list: PlayerProfile[] } | undefined;
function profilesNow(dataDir: string): PlayerProfile[] {
  if (!readProfiles || readProfiles.dataDir !== dataDir || Date.now() - readProfiles.at > 1000) readProfiles = { dataDir, at: Date.now(), list: loadPlayerProfiles(dataDir) };
  return readProfiles.list;
}

function familyLines(dataDir: string, table: string, period: ScorePeriod): FamilyLine[] {
  return familyScores(dataDir, table, period, new Date(), profilesNow(dataDir)).map(({ profile, ...line }) => ({ profile: profileCard(dataDir, profile), ...line }));
}

/** « La famille » du tableau des scores (scoreboard-menu.ts). */
export function familyBoard(dataDir: string, active: () => string) {
  return { scores: (table: { id: string }, period: ScorePeriod) => familyLines(dataDir, table.id, period), active };
}

export function profileCard(dataDir: string, profile: PlayerProfile, masterHasPin?: boolean): ProfileCard {
  const online = profile.id === MAIN_PROFILE_ID ? mainIdentity(dataDir) : undefined;
  const nom = profile.nom || online?.name || '';
  const hue = profileHue(profile.avatar);
  const file = profilePortraitFile(dataDir, profile) ?? (hue === undefined ? online?.file : undefined);
  return {
    id: profile.id,
    nom,
    type: profile.type,
    ...(profile.initiales ? { initiales: profile.initiales } : {}),
    // Le PIN du profil principal est celui du contrôle parental, pas un champ du profil.
    hasPin: profile.id === MAIN_PROFILE_ID && masterHasPin !== undefined ? masterHasPin : Boolean(profile.pin),
    avatar: { ...(file ? { src: mediaUrl(file) } : {}), initials: avatarInitials(nom), hue: hue ?? avatarHue(profile.id) },
  };
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const pinOf = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** L'avatar demandé par la page : { hue } ou { image: octets }. */
function avatarChoice(v: unknown): ProfileAvatarChoice | undefined {
  const raw = v as { hue?: unknown; image?: unknown } | null | undefined;
  if (typeof raw?.hue === 'number') return { hue: raw.hue };
  return raw?.image instanceof Uint8Array ? { image: Buffer.from(raw.image) } : undefined;
}

export function createProfilesBridge(host: ProfilesBridgeHost): ProfilesBridge {
  const { dataDir, player } = host;
  const enabled = player.enabled;
  let ask = enabled && loadPlayerProfiles(dataDir).length > 1;

  // La liste, relue au plus une fois par seconde : l'état part très souvent.
  let cards: { at: number; list: ProfileCard[] } | undefined;
  const list = (): ProfileCard[] => {
    if (!cards || Date.now() - cards.at > 1000) cards = { at: Date.now(), list: profilesNow(dataDir).map((p) => profileCard(dataDir, p, host.rights?.master.has())) };
    return cards.list;
  };

  const view = (): ProfilesView | undefined => {
    if (!enabled) return undefined;
    return {
      active: player.profile().id,
      list: list(),
      askAfterAttract: loadProfilesChoice(dataDir).redemander,
      ask,
    };
  };

  const answer = (result: ProfileEdit): EditAnswer => {
    if (!result.ok) return result;
    player.refresh();
    cards = undefined;
    readProfiles = undefined;
    host.changed();
    return { ok: true, id: result.profile.id };
  };

  /** Les écritures ne passent que si le joueur peut gérer les profils (maître, ou adulte qui a donné le PIN du profil principal). */
  const gated = (run: (...args: unknown[]) => unknown) => (...args: unknown[]): unknown => (host.rights && !host.rights.mayManage() ? { ok: false, reason: 'rights' } : run(...args));

  const writes: ProfilesBridge['channels'] = {
    'profiles:create': async (input) => {
      const raw = (input ?? {}) as { nom?: unknown; type?: unknown; initiales?: unknown; pin?: unknown; avatar?: unknown };
      const avatar = avatarChoice(raw.avatar);
      if (raw.avatar !== undefined && !avatar) return { ok: false, reason: 'avatar' };
      return answer(
        await createProfile(dataDir, {
          nom: text(raw.nom),
          type: raw.type as NewProfile['type'],
          ...(text(raw.initiales) ? { initiales: text(raw.initiales) } : {}),
          ...(pinOf(raw.pin) ? { pin: pinOf(raw.pin) } : {}),
          ...(avatar ? { avatar } : {}),
        }),
      );
    },
    'profiles:rename': (id, name) => answer(renameProfile(dataDir, text(id), text(name))),
    'profiles:initials': (id, value) => answer(setProfileInitials(dataDir, text(id), text(value))),
    'profiles:avatar': (id, value) => {
      const avatar = avatarChoice(value);
      return avatar ? answer(setProfileAvatar(dataDir, text(id), avatar)) : { ok: false, reason: 'avatar' };
    },
    'profiles:type': (id, type) => answer(setProfileType(dataDir, text(id), text(type))),
    'profiles:pin': async (id, pin) => answer(await setProfilePin(dataDir, text(id), pinOf(pin))),
    'profiles:delete': (id) => {
      // Le joueur en place change d'abord de profil.
      if (id === player.profile().id && id !== MAIN_PROFILE_ID) return { ok: false, reason: 'active' };
      return answer(deleteProfile(dataDir, text(id), host.trashRoot()));
    },
    'profiles:ask-after-attract': (on) => {
      saveProfilesChoice(dataDir, { redemander: on === true });
      host.changed();
      return { ok: true };
    },
  };

  const channels: ProfilesBridge['channels'] = {
    ...Object.fromEntries(Object.entries(writes).map(([name, run]) => [name, gated(run)])),
    'profiles:state': () => view(),
    'profiles:switch': async (id, pin): Promise<SwitchAnswer> => {
      const checked = await checkProfilePin(dataDir, text(id), pinOf(pin), Date.now, host.rights?.master);
      if (checked !== 'ok') return { ok: false, reason: checked === 'wait' ? 'wait' : 'pin' };
      const result = await player.switchProfile(text(id));
      // Après le changement : le départ a pu quitter le mode attente et reposer la question.
      if (result.ok) ask = false;
      host.changed();
      return result;
    },
    // « Qui joue ? » refermé sans changer de joueur.
    'profiles:keep': () => {
      ask = false;
      host.changed();
      return { ok: true };
    },
    'profiles:family': (table, period): FamilyLine[] => {
      const wanted = (['all', 'year', 'week', 'today'] as const).find((p) => p === period) ?? ('all' as ScorePeriod);
      return familyLines(dataDir, text(table), wanted);
    },
  };

  return {
    view,
    attractLeft() {
      if (!enabled || !loadProfilesChoice(dataDir).redemander || loadPlayerProfiles(dataDir).length < 2) return;
      ask = true;
    },
    mediaDirs: () => (enabled ? loadPlayerProfiles(dataDir).flatMap((p) => [profilePortraitsDir(dataDir, p.id), ...(p.id === MAIN_PROFILE_ID ? [path.join(dataDir, 'avatars')] : [])]) : []),
    channels: enabled ? channels : {},
  };
}
