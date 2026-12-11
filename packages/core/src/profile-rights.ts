// Les droits d'un profil, décidés par son rôle (profiles.ts : Maître, Adulte, Enfant, Invité).
//
// - Maître : tout. Il détient le PIN (celui du contrôle parental, parental.ts).
// - Adulte : tout, sauf les réglages de la borne (écrans, commandes, VPX, démarrage…) et la gestion des
//   profils, qui demandent le PIN du profil principal ; donné, il vaut jusqu'au changement de joueur ou jusqu'à
//   l'inactivité (idleMinutes du contrôle parental). Tant que le maître n'a choisi aucun PIN, la borne n'est
//   pas verrouillée (comme le contrôle parental, parental.ts) : l'Adulte y entre sans rien demander.
// - Invité : exactement le mode invité (guestmode.ts, GUEST_DOORS) ; son profil est celui du mode invité.
// - Enfant : pour l'instant les mêmes limites que l'Invité ; ses restrictions fines viennent ensuite.
//
// Pur, sans Electron : tout ce qui décide est ici, les écrans (app/src/profile-rights.ts) ne font que demander.

import { GUEST_DOORS, type GuestDoor } from './guestmode';
import type { ProfilePermission, ProfileType } from './profiles';
import { isSystemGroup, SYSTEM_GROUPS, type SystemEntryId } from './systemmenu';

/** Un droit est une porte de l'interface (guestmode.ts), comme avant : `peut(droit)` remplace `knock(porte)`. */
export type Right = GuestDoor;

/** Les rôles dont les droits sont ceux du mode invité. */
export const GUEST_LIKE_ROLES: readonly ProfileType[] = ['invite', 'enfant'];

/** Portes qui règlent la borne elle-même (et non le joueur) : un Adulte y passe avec le PIN du profil principal. */
export const MACHINE_DOORS: readonly Right[] = [
  'menu.vpx-settings', // Réglages de VPX, pour toutes les tables
  'game.settings', // Position du DMD et menu de VPX, en partie
  'message.wizard', // Relancer l'assistant des écrans
  'message.install-vpx',
  'message.manual-edits', // VPinballX.ini changé à la main
  'message.buttons',
  'message.interface',
  'message.orientation',
];

/** Rubriques et entrées du Menu système qui règlent la borne : tout « Ma borne » (le contrôle parental compris ; la gestion des profils, dans Communauté, passe par `manage`) et l'ajout de tables. */
const MACHINE_ROOTS: readonly SystemEntryId[] = ['borne', 'add-table', 'media-import', 'rom-migration'];

const machineEntries = new Set<SystemEntryId>();
function collect(id: SystemEntryId): void {
  if (machineEntries.has(id)) return;
  machineEntries.add(id);
  if (isSystemGroup(id)) for (const entry of SYSTEM_GROUPS[id].entries) collect(entry);
}
for (const id of MACHINE_ROOTS) collect(id);

/** Cette entrée du Menu système règle la borne (ou en gère les profils). */
export function isMachineEntry(id: SystemEntryId): boolean {
  return machineEntries.has(id);
}

export interface RightsState {
  /** Le PIN du profil principal a été donné (ou le profil actif est le maître) : valable jusqu'au reverrouillage. */
  masterGranted: boolean;
  /** Le maître a choisi un PIN. Sans PIN, rien ne verrouille la borne : un Adulte règle la borne et gère les profils. */
  masterPin: boolean;
}

/** Un Adulte passe les portes de la borne : le PIN du profil principal est donné, ou il n'y en a aucun. */
function machineOpen(state: RightsState): boolean {
  return state.masterGranted || !state.masterPin;
}

/** Ce rôle passe-t-il cette porte ? Sans effet de bord : l'indice « Verrouillé » est l'affaire de l'appelant. */
export function roleAllows(role: ProfileType, door: Right | undefined, state: RightsState): boolean {
  if (GUEST_LIKE_ROLES.includes(role)) return door !== undefined && GUEST_DOORS[door];
  if (role === 'maitre') return true;
  // Sans nom de porte (un écran ou une action qui n'en déclare pas : Communauté, Menu système, grilles…), seuls l'Invité et
  // l'Enfant sont refusés (« fermée par défaut ») ; un Adulte passe, puisqu'il ne lui manque que les portes de la borne.
  // Refusé ici, un Adulte neuf n'ouvrait aucun médaillon hors table ni le Menu système (essai du 10/12/2026).
  return door === undefined || !MACHINE_DOORS.includes(door) || machineOpen(state);
}

export type EntryAccess = 'open' | 'master' | 'closed';

/**
 * Une entrée du Menu système : ouverte, ouverte avec le PIN du profil principal (Adulte), ou fermée. Le Menu système
 * lui-même reste une porte (`menu.system`) : fermé à l'Invité et à l'Enfant, il n'est jamais ici.
 */
export function entryAccess(role: ProfileType, id: SystemEntryId, state: RightsState): EntryAccess {
  if (GUEST_LIKE_ROLES.includes(role)) return 'closed';
  if (role === 'maitre' || !isMachineEntry(id)) return 'open';
  return machineOpen(state) ? 'open' : 'master';
}

/**
 * Créer, changer ou retirer le PIN du profil principal : seul ce profil le fait, jamais un Adulte, même avec le PIN
 * donné (changé par un autre, il enfermerait le principal dehors) ni sans PIN (« la borne n'est pas verrouillée » ouvre
 * les réglages, pas la clé). Le rôle principal ne se donne ni ne se retire : il n'y en a qu'un (profiles.ts).
 */
export function mayChooseMasterPin(role: ProfileType): boolean {
  return role === 'maitre';
}

/** Qui peut créer, modifier et supprimer des profils, et changer leur type : le Maître, ou un Adulte avec le PIN du profil principal (ou sans PIN choisi). */
export function mayManageProfiles(role: ProfileType, state: RightsState): boolean {
  return role === 'maitre' || (role === 'adulte' && machineOpen(state));
}

/** Les écritures sur les profils (profiles-bridge.ts) : chacune est une porte du processus principal, jamais seulement de l'écran. */
export type ProfileWrite = 'create' | 'creation' | 'delete' | 'type' | 'online' | 'offline' | 'ask-after-attract' | 'rename' | 'initials' | 'avatar' | 'pin' | 'permit';

/**
 * Ce que le joueur actif peut créer : tout (le principal, ou le PIN du profil principal donné), un profil Enfant seulement
 * (le principal a autorisé la création par les autres : jamais un Adulte, que seul le principal accorde), ou rien. Sans
 * le principal, une personne, un enfant par exemple, ne peut donc jamais se créer un profil aux accès d'adulte (retour d'essai du 11/12/2026).
 */
export type CreateMode = 'any' | 'child' | 'none';

export function profileCreateMode(role: ProfileType, state: RightsState, othersMayCreate: boolean): CreateMode {
  if (role === 'maitre' || (state.masterPin && state.masterGranted)) return 'any';
  return othersMayCreate ? 'child' : 'none';
}

/** Ce que chaque profil créé peut faire de lui-même, si le profil principal l'autorise (ProfilePermission). */
export type ProfilePermits = Record<ProfilePermission, boolean>;

/** L'écriture sur soi qui demande chaque autorisation : mise en ligne ou hors ligne, nom et portrait (pseudo et avatar en ligne), PIN. */
export const PERMISSION_OF: Partial<Record<ProfileWrite, ProfilePermission>> = {
  online: 'enLigne',
  offline: 'enLigne',
  rename: 'identite',
  initials: 'identite',
  avatar: 'identite',
  pin: 'pin',
};

/**
 * Les autorisations d'un profil : celles que le principal a réglées, sinon les défauts de son type (choix provisoires,
 * à corriger) : un Adulte a les trois ; un Enfant aucune, la mise en ligne surtout ; le principal a tout.
 */
export function profilePermits(profile: { type: ProfileType; autorise?: Partial<Record<ProfilePermission, boolean>> }): ProfilePermits {
  const base = profile.type === 'adulte' || profile.type === 'maitre';
  return { enLigne: profile.autorise?.enLigne ?? base, identite: profile.autorise?.identite ?? base, pin: profile.autorise?.pin ?? base };
}

/**
 * Qui écrit quoi : créer, supprimer, changer le rôle, régler les autorisations, mettre en ligne un autre, régler la borne :
 * le profil principal seul (retour d'essai du 10/12/2026). Un autre profil n'écrit que sur le sien, et seulement ce que le
 * principal lui a autorisé (`permits`, ceux du profil qui joue) ; l'Invité n'écrit rien. `actingId` : le profil qui joue ;
 * `targetId` : celui visé. Ne remplace pas `mayManageProfiles` (l'entrée de la gestion) : s'y ajoute.
 */
export function mayWriteProfile(role: ProfileType, write: ProfileWrite, actingId: string, targetId: string | undefined, permits?: ProfilePermits): boolean {
  if (role === 'maitre') return true;
  const needed = PERMISSION_OF[write];
  if (role === 'invite' || !needed || !permits) return false;
  return targetId !== undefined && targetId === actingId && permits[needed];
}
