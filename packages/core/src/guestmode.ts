// Mode invité (Menu système > Communauté > Profils de la borne > Mode invité) : une soirée, des enfants. On choisit une
// table, on ouvre sa fiche, on joue, on lit le prospectus, les règles et les commandes ; rien
// d'autre ne se modifie, ne se supprime ni ne se dérègle.
//
// Chaque porte d'entrée de l'interface (touche, bouton, clic, fichiers glissés, fermeture d'une
// fenêtre, action d'un écran) porte un nom de GUEST_DOORS. En mode invité, seules les portes
// ouvertes laissent passer ; une action d'écran sans porte est fermée. Une action nouvelle reste
// donc interdite à l'invité tant qu'on ne l'a pas déclarée ici, et guestmode.test.ts fige la
// liste des portes ouvertes et relève, dans app/src, toute source d'entrées qui n'y passerait pas.
//
// Sortie, profils allumés : Retour depuis la roue ouvre « Qui joue ? », et choisir son profil termine le
// mode invité (son PIN est demandé s'il en a un ; app/src/profile-screens.ts). C'est elle qu'on annonce.
//
// Déverrouillage, seule sortie quand les profils sont éteints : les deux flippers et les deux MagnaSave tenus ensemble 3 s, depuis le menu
// (jamais pendant une partie : VPX a alors les boutons). Chaque main tient son flipper et la
// MagnaSave d'à côté, le geste même de la MagnaSave : faisable seul, sans lâcher la borne ;
// quatre boutons tenus à la fois n'arrivent jamais par hasard dans un menu qui se pilote un
// bouton à la fois. Le réglage est gardé dans <données>\mode-invite.json.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeFileAtomic } from './atomicwrite';
import { BUTTONS, buttonKeys, keyLabel } from './buttons';
import { t, tn } from './i18n';
import type { ButtonId, CabinetButtons } from './model';

/** Portes d'entrée de l'interface, ouvertes (true) ou non à l'invité : choisir, lire, jouer ; tout le reste est fermé. */
export const GUEST_DOORS = {
  // Menu des tables (app/src/frontend.ts, handleKey et clics)
  'menu.choose': true, // Choisir une table : flippers, flèches, roue, clic
  'menu.sheet': true, // Ouvrir la fiche de la table : Start, clic
  'menu.commands': true, // Aide-mémoire des commandes : bouton Aide, H, F1
  'menu.system': false, // Menu système : Exit, Tab, roue dentée
  'menu.vpx-settings': false, // Réglages de VPX : bouton Réglages, R
  'menu.collections': true, // Changer de collection (Toutes, Favoris, un fabricant…) : MagnaSave, clic sur le repère
  'menu.collection-locked': false, // Changer de collection quand le mode invité en impose une (collections.ts)
  'wheel.add-table': false, // Entrée « Ajouter une table » de la roue, sur une borne sans aucune table
  'shortcut.desktop': false, // Bureau Windows : Ctrl+Maj+D
  'shortcut.quit': false, // Quitter Cyber Pinball : Ctrl+Q
  'window.close': false, // Fermer une fenêtre de Cyber Pinball : Alt+F4
  'files.drop': false, // Fichiers glissés sur la fenêtre : ajout d’une table, d’un média
  'phone.files': false, // Fichier envoyé du téléphone vers le dossier d’import (télécommande, phone-remote.ts)
  'game.force-stop': true, // Arrêter une partie bloquée : Ctrl+Maj+K, pendant la partie
  'game.settings': false, // Réglages en partie (position du DMD, menu de VPX) : les deux MagnaSave, pendant la partie
  // Messages du menu (frontend.ts, Message.action) : Start fait leur action ; Exit les ferme toujours, sans rien faire d'autre.
  'message.other-frontend': true, // Jouer quand même, un autre menu de borne ouvert
  'message.zen-first-run': true, // Ouvrir quand même Pinball FX3, jamais ouvert sur ce PC (mode borne à activer dans le jeu)
  'message.power': true, // Extinction, veille ou redémarrage en cours (une action programmée peut arriver en mode invité) : l'écran noir reste, Start et Exit n'y font rien
  'message.wizard': false, // Relancer l’assistant des écrans
  'message.install-vpx': false, // Installer VPX
  'message.manual-edits': false, // Garder ou remettre les valeurs de VPinballX.ini changées à la main
  'message.buttons': false, // Refaire l’étape « Boutons »
  'message.interface': false, // Refaire l’étape « Boutons de l’interface »
  'message.journey': false, // Ce qu’il manque pour jouer, après une partie échouée
  'message.replay': true, // Rejouer la table, après un arrêt de VPX dû au script de la table (rien ne manque)
  'message.live': false, // Ouvrir la partie entre amis, après un arrêt de VPX pendant celle-ci
  'message.no-pup': false, // Ranger le PuP-Pack à part et rejouer, après un arrêt de VPX au démarrage du PuP-Pack
  'message.orientation': false, // Rendre à Windows l’orientation du bureau qu’une version précédente avait changée
  // Fiche d'une table (app/src/library.ts, buildSheet)
  'sheet.play': true, // Jouer
  'sheet.friends': false, // Jouer avec un ami (les amis du propriétaire de la borne)
  'sheet.instant': false, // Partie en direct, ouverte à tous (au nom du propriétaire de la borne)
  'sheet.favorite': false, // Ajouter aux favoris, retirer des favoris
  'sheet.collections': false, // Ajouter à une collection personnelle, l'en retirer, en créer une
  'sheet.read': true, // Prospectus, règles et crédits, page par page
  'sheet.credits': true, // Crédits de la table : qui a fait la table, son habillage, ses médias (lecture seule)
  'sheet.credits-web': false, // Page d'une ligne des crédits ouverte dans le navigateur intégré (on peut s'y connecter, y télécharger) ; l'invité a le QR code
  'sheet.scores': true, // Tableau des scores (quatre périodes), le lire
  'sheet.back': true, // Retour au menu
  'sheet.missing': false, // Ce qu’il manque pour jouer (téléchargements)
  'sheet.further': false, // Pour aller plus loin (téléchargements)
  'sheet.edit': false, // Modifier les informations
  'sheet.medias': false, // Médias du jeu
  'sheet.parts': false, // Parties du jeu (ajouter, remplacer, retirer)
  'sheet.files': false, // Fichiers de la table
  'sheet.pup': false, // Options du PuP-Pack
  'sheet.display': false, // Régler l’affichage en partie
  'sheet.pov': false, // Point de vue de la table (cadrage de la borne, POV fourni, import d'un POV)
  'sheet.menu-dmd': false, // DMD sur la roue (affiché ou masqué, sa place)
  'sheet.vpx-preset': false, // Pré-réglage de VPX de cette table
  'sheet.record': false, // Jouer et enregistrer (vidéo de présentation de la table sur la roue)
  'sheet.table-settings': false, // Réglages de cette table
  'sheet.version': false, // Version : lancer une autre version du jeu, changer celle de la roue
  'sheet.vpx': false, // VPX de la table (celui de Cyber Pinball ou une autre version installée sur le PC)
  'sheet.rom': false, // ROM de la table (celle du script ou une autre de la bibliothèque)
  'sheet.doctor': false, // Diagnostiquer et réparer
  'sheet.remove': false, // Supprimer la table
  'sheet.manage': false, // Gérer la table… (médias, parties du jeu, fichiers, réglages, diagnostic, modifier, supprimer)
} as const satisfies Record<string, boolean>;

export type GuestDoor = keyof typeof GUEST_DOORS;

/** Portes ouvertes à l'invité. */
export function openGuestDoors(): GuestDoor[] {
  return (Object.keys(GUEST_DOORS) as GuestDoor[]).filter((door) => GUEST_DOORS[door]);
}

/** Durée de la combinaison de déverrouillage. */
export const GUEST_UNLOCK_MS = 3000;
/** Durée de l'indice « Verrouillé » après une porte fermée. */
export const GUEST_HINT_MS = 3000;
/** Durée du rappel de la sortie, à l'activation : le seul moment où le propriétaire est devant la borne. */
export const GUEST_REMINDER_MS = 10000;
/** Durée du constat « Mode invité désactivé », à la place du cadenas, après le déverrouillage. */
export const GUEST_UNLOCKED_MS = 4000;

/** Boutons de la combinaison de déverrouillage, main gauche puis main droite. */
export const GUEST_UNLOCK_BUTTONS: readonly ButtonId[] = ['leftFlipper', 'leftMagna', 'rightFlipper', 'rightMagna'];

export interface UnlockSlot {
  button: ButtonId;
  /** Touches qui tiennent ce bouton : celle de la borne, et celle d'un clavier si aucun autre bouton ne l'a prise. */
  codes: string[];
}

/**
 * Les quatre boutons de la combinaison, avec les touches de cette borne. Un bouton sans touche
 * (MagnaSave passée à l'étape « Boutons ») est tenu par sa touche par défaut d'un clavier (Ctrl
 * gauche, Ctrl droit) ; la touche par défaut sert aussi, en plus de celle de la borne, tant
 * qu'aucun autre bouton ne l'a prise : un clavier branché déverrouille toujours.
 */
export function guestUnlockSlots(buttons: CabinetButtons | undefined): UnlockSlot[] {
  const keys = buttonKeys(buttons);
  const taken = (code: string, id: ButtonId) => Object.entries(keys).some(([other, c]) => other !== id && c === code);
  return GUEST_UNLOCK_BUTTONS.map((id) => {
    const fallback = BUTTONS.find((b) => b.id === id)!.default!;
    const own = keys[id];
    return { button: id, codes: [...new Set([...(own ? [own] : []), ...(taken(fallback, id) ? [] : [fallback])])] };
  });
}

/** La combinaison en clair, main par main, avec les boutons de cette borne : « Flipper gauche + MagnaSave gauche ». */
export function guestUnlockHands(buttons: CabinetButtons | undefined): { left: string; right: string } {
  const keys = buttonKeys(buttons);
  // MagnaSave sans touche relevée : celle d'un clavier, nommée.
  const magna = (id: ButtonId, label: string) => (keys[id] ? label : t('{button} ({key} d’un clavier)', { button: label, key: keyLabel(BUTTONS.find((b) => b.id === id)!.default!) }));
  return {
    left: t('Flipper gauche + {magna}', { magna: magna('leftMagna', t('MagnaSave gauche')) }),
    right: t('Flipper droit + {magna}', { magna: magna('rightMagna', t('MagnaSave droit')) }),
  };
}

const settingsFile = (dataDir: string) => path.join(dataDir, 'mode-invite.json');

/** Mode invité enregistré ; un fichier absent ou illisible : désactivé. */
export function loadGuestMode(dataDir: string): boolean {
  return readGuestSettings(dataDir).active;
}

/**
 * Collection imposée à l'invité (collections.ts : « favorites », « maker:… ») ; absente : les
 * MagnaSave passent d'une collection à l'autre comme d'habitude.
 */
export function loadGuestCollection(dataDir: string): string | undefined {
  return readGuestSettings(dataDir).collection;
}

function readGuestSettings(dataDir: string): { active: boolean; collection?: string } {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(dataDir), 'utf8').replace(/^\uFEFF/, '')) as { active?: unknown; collection?: unknown };
    return { active: raw.active === true, ...(typeof raw.collection === 'string' && raw.collection ? { collection: raw.collection } : {}) };
  } catch {
    return { active: false };
  }
}

export function saveGuestMode(dataDir: string, active: boolean, collection?: string): void {
  const file = settingsFile(dataDir);
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(file, JSON.stringify({ active, ...(collection ? { collection } : {}) }, null, 2) + '\n');
}

/**
 * Ce que le playfield montre du mode invité, dans le coin de la roue dentée : le cadenas, l'indice,
 * l'anneau du déverrouillage ; inactif, le constat « Mode invité désactivé » juste après le déverrouillage.
 */
export interface GuestView {
  active: boolean;
  hint?: string;
  unlocking?: { since: number; ms: number };
}

export interface GuestModeOptions {
  dataDir: string;
  /** Boutons de la borne en vigueur : la combinaison suit leurs touches. */
  buttons(): CabinetButtons | undefined;
  /** Le profil actif a les limites de l'invité (Enfant, profil Invité) : tout se passe comme en mode invité, sans l'avoir activé. */
  profileRestricted?(): boolean;
  /** L'affichage a changé (indice, anneau, verrou) : à redessiner. */
  onChange(): void;
  /** Profils allumés : on sort par « Qui joue ? » (Retour) ; `pin` : le profil principal demande le sien. Absent : la combinaison. */
  exitByProfile?(): GuestExit | undefined;
  /** Combinaison tenue jusqu'au bout : le mode invité vient de s'arrêter. */
  onUnlock(): void;
  now?(): number;
}

/** La sortie par « Qui joue ? » : `pin`, le profil principal est protégé par le sien. */
export interface GuestExit {
  pin: boolean;
}

/** Le rappel de l'activation : la sortie qui marche sur cette borne, sans cacher le PIN du profil principal. */
function guestExitText(exit: GuestExit | undefined): string {
  if (!exit) return tn(GUEST_UNLOCK_MS / 1000, 'Pour sortir : flippers + MagnaSave tenus {n} seconde', 'Pour sortir : flippers + MagnaSave tenus {n} secondes');
  return exit.pin ? t('Pour sortir : Retour, puis choisis ton profil. Le principal demande son PIN.') : t('Pour sortir : Retour, puis choisis ton profil');
}

/**
 * État du mode invité : actif ou non (gardé d'un démarrage à l'autre), portes, indice
 * « Verrouillé », et combinaison de déverrouillage (touches tenues, minuterie).
 */
export class GuestMode {
  private on: boolean;
  private only: string | undefined;
  private hintUntil = 0;
  /** Le rappel de la sortie est affiché (jusqu'à hintUntil) : une porte fermée ne le remplace pas. */
  private reminding = false;
  private hintTimer: NodeJS.Timeout | undefined;
  private unlockedUntil = 0;
  /** Touches de la combinaison tenues en ce moment. */
  private held = new Set<string>();
  private unlockSince: number | undefined;
  private unlockTimer: NodeJS.Timeout | undefined;

  constructor(private readonly options: GuestModeOptions) {
    this.on = loadGuestMode(options.dataDir);
    this.only = this.on ? loadGuestCollection(options.dataDir) : undefined;
  }

  /** Les limites de l'invité s'appliquent : le mode invité est activé, ou le profil actif est restreint (profile-rights.ts). */
  get active(): boolean {
    return this.on || Boolean(this.options.profileRestricted?.());
  }

  /** Le mode invité lui-même est activé (son profil Invité intégré joue), à la différence d'un profil restreint. */
  get engaged(): boolean {
    return this.on;
  }

  /** Collection imposée à l'invité, tant que le mode invité est actif. */
  get collection(): string | undefined {
    return this.on ? this.only : undefined;
  }

  private now(): number {
    return this.options.now?.() ?? Date.now();
  }

  /**
   * Active ou arrête le mode invité, et le garde pour le démarrage suivant ; `collection` : celle
   * qu'il impose (les MagnaSave n'en changent plus). Arrêté, la collection d'avant revient.
   */
  set(active: boolean, collection?: string): void {
    this.on = active;
    this.only = active ? collection : undefined;
    if (active) this.unlockedUntil = 0;
    this.releaseAll();
    this.hintUntil = 0;
    this.reminding = false;
    try {
      saveGuestMode(this.options.dataDir, active, this.only);
    } catch (error) {
      console.log(`Mode invité : réglage non enregistré (${(error as Error).message}).`);
    }
    this.options.onChange();
  }

  /** La porte laisse passer : hors mode invité toujours, en mode invité seulement si elle est ouverte. */
  allows(door: GuestDoor | undefined): boolean {
    return !this.active || (door !== undefined && GUEST_DOORS[door]);
  }

  /**
   * Quelqu'un passe par cette porte : vrai s'il peut entrer. Sinon, l'indice « Verrouillé »
   * paraît quelques secondes près du cadenas, et rien d'autre ne se passe. Sans nom de porte
   * (une action ou un écran qui n'en déclare pas) : fermée.
   */
  knock(door: GuestDoor | undefined): boolean {
    if (this.allows(door)) return true;
    console.log(`Mode invité : porte fermée (${door ?? 'sans nom'}).`);
    // Pendant le rappel de la sortie, la pastille reste : elle dit déjà que c'est verrouillé.
    if (!(this.reminding && this.hintUntil > this.now())) {
      this.reminding = false;
      this.hintUntil = this.now() + GUEST_HINT_MS;
      clearTimeout(this.hintTimer);
      this.hintTimer = setTimeout(() => this.options.onChange(), GUEST_HINT_MS + 50);
    }
    this.options.onChange();
    return false;
  }

  /**
   * Rappelle comment sortir du mode invité, quelques secondes, à l'activation (l'invité n'a plus
   * d'autre endroit où le lire : l'écran de l'entrée du menu système lui est fermé). À appeler
   * juste après `set(true)`.
   */
  remindExit(): void {
    if (!this.on) return;
    this.reminding = true;
    this.hintUntil = this.now() + GUEST_REMINDER_MS;
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => this.options.onChange(), GUEST_REMINDER_MS + 50);
    this.options.onChange();
  }

  /**
   * Touche appuyée ou relâchée, en mode invité : suit la combinaison de déverrouillage.
   * `listening` : faux pendant une partie ou son chargement (rien n'est alors compté). Vrai
   * quand l'appui ne doit rien faire d'autre : un bouton de la combinaison appuyé alors qu'un
   * autre est déjà tenu (les flippers ne font pas défiler le menu pendant qu'on déverrouille).
   */
  input(code: string, down: boolean, listening: boolean): boolean {
    if (!this.on) return false;
    if (!listening) {
      this.releaseAll();
      return false;
    }
    const slots = guestUnlockSlots(this.options.buttons());
    if (!slots.some((s) => s.codes.includes(code))) return false;
    if (!down) {
      this.held.delete(code);
      this.stopUnlock();
      return false;
    }
    const others = [...this.held].some((c) => c !== code);
    this.held.add(code);
    if (!this.unlockSince && slots.every((s) => s.codes.some((c) => this.held.has(c)))) this.startUnlock();
    return others;
  }

  /** Oublie les touches tenues (fenêtre quittée, partie lancée). */
  releaseAll(): void {
    this.held.clear();
    this.stopUnlock();
  }

  view(): GuestView | undefined {
    if (!this.active) return this.unlockedUntil > this.now() ? { active: false } : undefined;
    return {
      active: true,
      ...(this.hintUntil > this.now() && {
        hint: this.reminding ? guestExitText(this.options.exitByProfile?.()) : t('Verrouillé · mode invité'),
      }),
      ...(this.unlockSince !== undefined && { unlocking: { since: this.unlockSince, ms: GUEST_UNLOCK_MS } }),
    };
  }

  dispose(): void {
    clearTimeout(this.hintTimer);
    clearTimeout(this.unlockTimer);
  }

  private startUnlock(): void {
    this.unlockSince = this.now();
    this.hintUntil = 0;
    this.unlockTimer = setTimeout(() => {
      this.unlockSince = undefined;
      this.held.clear();
      this.unlockedUntil = this.now() + GUEST_UNLOCKED_MS;
      clearTimeout(this.hintTimer);
      this.hintTimer = setTimeout(() => this.options.onChange(), GUEST_UNLOCKED_MS + 50);
      this.set(false);
      this.options.onUnlock();
    }, GUEST_UNLOCK_MS);
    this.options.onChange();
  }

  private stopUnlock(): void {
    if (this.unlockSince === undefined) return;
    clearTimeout(this.unlockTimer);
    this.unlockSince = undefined;
    this.options.onChange();
  }
}
