// Ce que les écrans des profils lisent et demandent : l'état diffusé aux fenêtres (`profiles`) et les
// IPC « profiles:… ». Profils éteints (CYBERPINBALL_PROFILS=0) : ni état ni IPC. Sans Electron : les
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
  goOffline,
  goOnline,
  isAvatarFileName,
  loadPlayerProfiles,
  loadProfilesChoice,
  MAIN_PROFILE_ID,
  mediaUrl,
  onlineRefusal,
  profileHue,
  profileIdentity,
  profileOnline,
  profilePortraitFile,
  profilePortraitsDir,
  readAvatarImage,
  renameProfile,
  saveProfilesChoice,
  setProfileAvatar,
  setProfileInitials,
  setProfilePin,
  setProfileType,
  syncProfileIdentity,
  type AvatarImage,
  type AvatarView,
  type MasterPin,
  type NewProfile,
  type PinRefusal,
  pinLogLine,
  profilePinDetail,
  profilePinWaitSeconds,
  type PlayerProfile,
  type ProfileAvatarChoice,
  type ProfileEdit,
  type ProfileType,
  type ProfileWrite,
  mayWriteProfile,
  type CreateMode,
  profilePermits,
  setProfilePermit,
  type ProfilePermits,
  type ScorePeriod,
} from '@cyberpinball/core';
import type { PlayerServices, SwitchBusy, SwitchRefusal } from './profiles';

/** Un profil tel que les écrans le montrent : jamais son PIN. */
export interface ProfileCard {
  id: string;
  /** Vide : le principal qui n'a ni nom de profil ni pseudo. */
  nom: string;
  type: ProfileType;
  initiales?: string;
  hasPin: boolean;
  avatar: AvatarView;
  /** Le profil est en ligne avec sa propre identité (profile-online.ts) ; le principal, d'office. */
  online: boolean;
  /** Le profil a une identité en ligne, même mise hors ligne : il peut y revenir sans clé neuve. */
  identity: boolean;
  /** Ce que ce profil peut faire de lui-même (le profil principal le règle) ; le principal peut tout. */
  permits: ProfilePermits;
}

export interface ProfilesView {
  active: string;
  list: ProfileCard[];
  /** L'option de la borne : redemander « Qui joue ? » après le mode attente. */
  askAfterAttract: boolean;
  /** Le réglage du principal : les autres profils peuvent créer un profil (Enfant seulement). */
  othersMayCreate: boolean;
  /** Ce que le joueur actif peut créer maintenant (profileCreateMode) : l'écran ne fait que le montrer, le pont le vérifie. */
  createMode: CreateMode;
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

/** Refus du PIN (`pin` : sa raison exacte, `seconds` : l'attente qui reste) ou du changement lui-même (`why`). */
export type SwitchAnswer =
  | { ok: true }
  | { ok: false; reason: 'pin'; pin: PinRefusal; seconds: number }
  | { ok: false; reason: SwitchRefusal; why?: SwitchBusy };
export type EditAnswer = { ok: true; id: string } | { ok: false; reason: string };

export interface ProfilesBridgeHost {
  dataDir: string;
  /** La corbeille de la racine, lue au moment de supprimer. */
  trashRoot(): string;
  /** Le dossier des copies de secours du compte de ce profil (profiles.ts, playerCopiesDir). */
  copies(id: string): string;
  player: PlayerServices;
  /** L'état des fenêtres est à rediffuser. */
  changed(): void;
  /** Le PIN du profil principal et le droit de gérer les profils (profile-rights.ts) ; absent : tout est permis. */
  rights?: { master: MasterPin; mayManage(): boolean; role(): ProfileType; createMode(): CreateMode };
  /** Le réseau du profil qui joue (social-net.ts) : son pseudo et son avatar en ligne suivent le nom et le portrait du profil. */
  network?: { rename(name: string): void; setAvatar(image: AvatarImage | undefined): void };
  /** Le journal ; absent : la console (le journal de Cyber Pinball). */
  log?(line: string): void;
}

export interface ProfilesBridge {
  /** Le champ `profiles` de l'état des fenêtres ; undefined : profils éteints. */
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

/** Le pseudo, l'avatar et la teinte en ligne du principal : sa tuile les prend tant qu'il n'a rien choisi. */
function mainIdentity(dataDir: string): { name: string; file?: string; hue?: number } {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'social.json'), 'utf8')) as { name?: unknown; avatar?: unknown; key?: { publicKey?: unknown } };
    const key = raw.key?.publicKey;
    return { name: typeof raw.name === 'string' ? raw.name : '', ...(typeof key === 'string' ? { hue: avatarHue(key) } : {}), ...(isAvatarFileName(raw.avatar) ? { file: avatarPath(dataDir, raw.avatar) } : {}) };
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

/**
 * « La famille » du tableau des scores (scoreboard-menu.ts), dès le deuxième profil. Avec le seul profil principal, le
 * tableau reste « Cette borne », avec les scores de tous ceux qui ont joué : une mise à jour n'en cache aucun.
 */
export function familyBoard(dataDir: string, active: () => string) {
  return { scores: (table: { id: string }, period: ScorePeriod) => familyLines(dataDir, table.id, period), active, several: () => profilesNow(dataDir).length > 1 };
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
    avatar: { ...(file ? { src: mediaUrl(file) } : {}), initials: avatarInitials(nom), hue: hue ?? online?.hue ?? avatarHue(profile.id) },
    online: profileOnline(profile),
    identity: profileIdentity(profile),
    permits: profilePermits(profile),
  };
}

/** Chaque canal d'écriture et ce qu'il écrit : un canal absent d'ici n'est pas montable (le test le vérifie). */
export const WRITE_OF: Record<string, ProfileWrite> = {
  'profiles:create': 'create',
  'profiles:creation': 'creation',
  'profiles:rename': 'rename',
  'profiles:initials': 'initials',
  'profiles:avatar': 'avatar',
  'profiles:type': 'type',
  'profiles:pin': 'pin',
  'profiles:delete': 'delete',
  'profiles:online': 'online',
  'profiles:offline': 'offline',
  'profiles:ask-after-attract': 'ask-after-attract',
  'profiles:permit': 'permit',
};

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
  const log = host.log ?? ((line: string) => console.log(line));
  const enabled = player.enabled;
  let ask = enabled && loadPlayerProfiles(dataDir).length > 1;

  // La liste, relue au plus une fois par seconde : l'état part très souvent.
  let cards: { at: number; list: ProfileCard[] } | undefined;
  const list = (): ProfileCard[] => {
    if (!cards || Date.now() - cards.at > 1000) cards = { at: Date.now(), list: profilesNow(dataDir).map((p) => profileCard(dataDir, p, host.rights?.master.has())) };
    return cards.list;
  };

  // Ses réglages aussi : l'état part à chaque table de la roue, et chaque lecture ouvre le fichier des profils.
  let choice: { at: number; value: ReturnType<typeof loadProfilesChoice> } | undefined;
  const choiceNow = () => {
    if (!choice || Date.now() - choice.at > 1000) choice = { at: Date.now(), value: loadProfilesChoice(dataDir) };
    return choice.value;
  };

  const view = (): ProfilesView | undefined => {
    if (!enabled) return undefined;
    return {
      active: player.profile().id,
      list: list(),
      askAfterAttract: choiceNow().redemander,
      othersMayCreate: choiceNow().creationLibre,
      createMode: host.rights ? host.rights.createMode() : 'any',
      ask,
    };
  };

  const answer = (result: ProfileEdit): EditAnswer => {
    if (!result.ok) return result;
    player.refresh();
    cards = undefined;
    readProfiles = undefined;
    choice = undefined;
    host.changed();
    return { ok: true, id: result.profile.id };
  };

  /**
   * Un profil ayant une identité en ligne (connectée ou non) garde pour pseudo son nom et pour avatar son portrait :
   * le joueur en place passe par son réseau vivant (les amis l'apprennent), un autre par son social.json.
   */
  function followProfile(id: string, what: 'name' | 'avatar'): void {
    const profile = loadPlayerProfiles(dataDir).find((p) => p.id === id);
    if (!profile || profile.id === MAIN_PROFILE_ID || !profileIdentity(profile)) return;
    if (id !== player.profile().id || !host.network) {
      syncProfileIdentity(dataDir, id, what === 'name' ? { name: 'always' } : { avatar: 'always' });
      return;
    }
    if (what === 'name') {
      if (profile.nom) host.network.rename(profile.nom);
      return;
    }
    const portrait = profilePortraitFile(dataDir, profile);
    // lecture entière : portrait que l'application a elle-même écrit (256 x 256), toujours petit
    const image = portrait ? readAvatarImage(fs.readFileSync(portrait)) : undefined;
    if (image) host.network.setAvatar(image);
  }

  /**
   * Les écritures ne passent que si le joueur peut gérer les profils (maître, ou adulte qui a donné le PIN du profil principal),
   * et seulement celles que son rôle permet (mayWriteProfile) : créer, supprimer, changer un rôle, mettre en ligne ou hors ligne
   * sont au profil principal seul ; un Adulte garde le nom, les initiales, le portrait et le PIN du sien. Vérifié ici, dans le
   * processus principal : l'écran ne fait que montrer (retour d'essai du 10/12/2026).
   */
  const gated = (write: ProfileWrite, run: (...args: unknown[]) => unknown) => (...args: unknown[]): unknown => {
    if (!host.rights) return run(...args);
    const target = write === 'create' || write === 'creation' || write === 'ask-after-attract' ? undefined : text(args[0]);
    const role = host.rights.role();
    const acting = player.profile().id;
    // Le profil principal gère ; un autre profil n'écrit que sur le sien, ce que le principal lui a autorisé (relu à chaque appel : jamais d'une copie vieille).
    if (role === 'maitre' ? !host.rights.mayManage() : false) return { ok: false, reason: 'rights' };
    // Créer : le principal, le PIN du principal donné, ou (réglage du principal) un profil Enfant par n'importe quel joueur.
    if (write === 'create' && role !== 'maitre') return host.rights.createMode() === 'none' ? { ok: false, reason: 'rights' } : run(...args);
    const permits = role === 'maitre' ? undefined : profilePermits(loadPlayerProfiles(dataDir).find((p) => p.id === acting) ?? { type: role });
    if (!mayWriteProfile(role, write, acting, target, permits)) return { ok: false, reason: 'rights' };
    return run(...args);
  };

  const writes: ProfilesBridge['channels'] = {
    'profiles:create': async (input) => {
      const raw = (input ?? {}) as { nom?: unknown; type?: unknown; initiales?: unknown; pin?: unknown; avatar?: unknown };
      // Sans le principal, jamais autre chose qu'un Enfant, sans PIN : aucun moyen de se créer un profil Adulte.
      const childOnly = host.rights?.createMode() === 'child';
      const avatar = avatarChoice(raw.avatar);
      if (raw.avatar !== undefined && !avatar) return { ok: false, reason: 'avatar' };
      return answer(
        await createProfile(dataDir, {
          nom: text(raw.nom),
          type: childOnly ? 'enfant' : (raw.type as NewProfile['type']),
          ...(text(raw.initiales) ? { initiales: text(raw.initiales) } : {}),
          ...(!childOnly && pinOf(raw.pin) ? { pin: pinOf(raw.pin) } : {}),
          ...(avatar ? { avatar } : {}),
        }),
      );
    },
    'profiles:rename': (id, name) => {
      const done = answer(renameProfile(dataDir, text(id), text(name)));
      if (done.ok) followProfile(text(id), 'name');
      return done;
    },
    'profiles:initials': (id, value) => answer(setProfileInitials(dataDir, text(id), text(value))),
    'profiles:avatar': (id, value) => {
      const avatar = avatarChoice(value);
      if (!avatar) return { ok: false, reason: 'avatar' };
      const done = answer(setProfileAvatar(dataDir, text(id), avatar));
      if (done.ok) followProfile(text(id), 'avatar');
      return done;
    },
    'profiles:type': (id, type) => answer(setProfileType(dataDir, text(id), text(type))),
    'profiles:pin': async (id, pin) => answer(await setProfilePin(dataDir, text(id), pinOf(pin))),
    'profiles:delete': (id) => {
      // Le joueur en place change d'abord de profil.
      if (id === player.profile().id && id !== MAIN_PROFILE_ID) return { ok: false, reason: 'active' };
      return answer(deleteProfile(dataDir, text(id), host.trashRoot()));
    },
    // Une identité en ligne pour ce profil : clé neuve, social.json, coffre et niveau à lui. Le joueur en
    // place voit son réseau s'arrêter, puis repartir avec la nouvelle clé ; rien ne tourne pendant le changement.
    'profiles:online': async (id) => {
      const target = text(id);
      const reason = onlineRefusal(dataDir, target);
      if (reason) return { ok: false, reason };
      const copiesDir = host.copies(target);
      let made: ReturnType<typeof goOnline> | undefined;
      const run = () => {
        made = goOnline(dataDir, target, { copiesDir });
      };
      if (target === player.profile().id) {
        const moved = await player.reload(run);
        if (!moved.ok) return moved;
      } else {
        run();
      }
      return made?.ok ? answer({ ok: true, profile: made.profile }) : { ok: false, reason: made?.reason ?? 'unknown' };
    },
    // Hors ligne : le réseau s'arrête pour ce profil, sa clé et son niveau sont gardés (goOnline les lui rend).
    'profiles:offline': async (id) => {
      const target = text(id);
      let made: ReturnType<typeof goOffline> | undefined;
      const run = () => {
        made = goOffline(dataDir, target);
      };
      if (target === player.profile().id && target !== MAIN_PROFILE_ID) {
        const moved = await player.reload(run);
        if (!moved.ok) return moved;
      } else {
        run();
      }
      return made?.ok ? answer({ ok: true, profile: made.profile }) : { ok: false, reason: made?.reason ?? 'unknown' };
    },
    'profiles:permit': (id, key, value) => answer(setProfilePermit(dataDir, text(id), text(key), value === true)),
    'profiles:creation': (on) => {
      saveProfilesChoice(dataDir, { creationLibre: on === true });
      choice = undefined;
      host.changed();
      return { ok: true };
    },
    'profiles:ask-after-attract': (on) => {
      saveProfilesChoice(dataDir, { redemander: on === true });
      choice = undefined;
      host.changed();
      return { ok: true };
    },
  };

  const channels: ProfilesBridge['channels'] = {
    ...Object.fromEntries(Object.entries(writes).map(([name, run]) => [name, gated(WRITE_OF[name]!, run)])),
    'profiles:state': () => view(),
    'profiles:switch': async (id, pin): Promise<SwitchAnswer> => {
      const target = text(id);
      const given = pinOf(pin);
      const master = host.rights?.master;
      const checked = await checkProfilePin(dataDir, target, given, Date.now, master);
      const seconds = checked === 'wait' ? profilePinWaitSeconds(dataDir, target, Date.now, master) : 0;
      // Chaque PIN donné, juste ou refusé, au journal avec sa raison ; jamais le PIN lui-même.
      if (given !== undefined) log(pinLogLine('« Qui joue ? »', target, checked, profilePinDetail(checked, seconds, master))); // i18n-ignore : journal
      if (checked !== 'ok') return { ok: false, reason: 'pin', pin: checked, seconds };
      const result = await player.switchProfile(target);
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
    mediaDirs: () => (enabled ? profilesNow(dataDir).flatMap((p) => [profilePortraitsDir(dataDir, p.id), ...(p.id === MAIN_PROFILE_ID ? [path.join(dataDir, 'avatars')] : [])]) : []),
    channels: enabled ? channels : {},
  };
}
