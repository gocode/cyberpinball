// Les sorties du mode invité : quitter Cyber Pinball, éteindre la borne, redémarrer la borne. Le Menu système est fermé à
// l'invité ; le profil principal choisit, dans l'écran « Mode invité », celles qui lui restent ouvertes (rapport d'un
// joueur : en mode invité, impossible d'éteindre ni de redémarrer la borne).
//
// Défauts : éteindre et redémarrer permis, quitter refusé. Éteindre ou redémarrer ne donne rien de plus à l'invité (la
// borne revient au même mode invité, gardé dans mode-invite.json) et lui évite de couper le courant. Quitter le pose
// sur le bureau Windows, où tout est ouvert : le profil principal doit le permettre lui-même.
//
// Réglage de la borne (portée machine) : <données>\invite-sorties.json. Seul le profil principal l'écrit.
// Pur, sans Electron : se teste tel quel.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import type { ProfileType } from './profiles';

export type GuestExitAction = 'quit' | 'shutdown' | 'restart';

/** Les sorties dans l'ordre de l'écran : la plus légère d'abord, comme dans Menu système > Quitter ou éteindre. */
export const GUEST_EXIT_ACTIONS: readonly GuestExitAction[] = ['quit', 'restart', 'shutdown'];

export type GuestExits = Readonly<Record<GuestExitAction, boolean>>;

export const GUEST_EXITS_DEFAULT: GuestExits = { quit: false, shutdown: true, restart: true };

export const GUEST_EXITS_FILE = 'invite-sorties.json';

const fileOf = (dataDir: string) => path.join(dataDir, GUEST_EXITS_FILE);

/** Les sorties permises à l'invité ; fichier absent, illisible ou valeur manquante : le défaut de chacune. */
export function loadGuestExits(dataDir: string): GuestExits {
  try {
    const raw = JSON.parse(fs.readFileSync(fileOf(dataDir), 'utf8').replace(/^\p{Cf}/u, '')) as Partial<Record<GuestExitAction, unknown>>;
    const pick = (action: GuestExitAction) => (typeof raw[action] === 'boolean' ? (raw[action] as boolean) : GUEST_EXITS_DEFAULT[action]);
    return { quit: pick('quit'), shutdown: pick('shutdown'), restart: pick('restart') };
  } catch {
    return GUEST_EXITS_DEFAULT;
  }
}

/** Qui règle les sorties de l'invité : le profil principal seul (profils éteints, le joueur unique l'est). */
export function mayChooseGuestExits(role: ProfileType): boolean {
  return role === 'maitre';
}

/** Écrit une sortie ; refusé (false, rien d'écrit) à tout autre rôle que le profil principal. */
export function saveGuestExit(dataDir: string, role: ProfileType, action: GuestExitAction, allowed: boolean): boolean {
  if (!mayChooseGuestExits(role)) return false;
  const next = { ...loadGuestExits(dataDir), [action]: allowed };
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(fileOf(dataDir), JSON.stringify(next, null, 2) + '\n');
  return true;
}

/**
 * Cette sortie est-elle ouverte ? Pour le rôle « invité » (le mode invité activé), c'est le réglage de la borne. Pour un
 * Enfant, seulement éteindre, et seulement si le profil principal l'a permis à cet Enfant (`childMayShutdown`, dans ses
 * restrictions) : jamais quitter ni redémarrer, et le réglage de l'invité n'y change rien. Principal et Adulte ont le
 * Menu système.
 */
export function guestExitAllowed(role: ProfileType, action: GuestExitAction, exits: GuestExits, childMayShutdown = false): boolean {
  if (role === 'enfant') return action === 'shutdown' && childMayShutdown;
  return role === 'invite' && exits[action];
}

/** Cette personne a au moins une sortie : l'écran « Éteindre ou quitter » lui est proposé. */
export function guestHasExit(role: ProfileType, exits: GuestExits, childMayShutdown = false): boolean {
  return GUEST_EXIT_ACTIONS.some((action) => guestExitAllowed(role, action, exits, childMayShutdown));
}
