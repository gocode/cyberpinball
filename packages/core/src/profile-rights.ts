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
import type { ProfileType } from './profiles';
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

/** Rubriques et entrées du Menu système qui règlent la borne : tout « Ma borne » (gestion des profils comprise) et l'ajout de tables. */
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
