// Boutons de la borne : ce que l'assistant demande d'appuyer, les touches que
// toute l'interface lit, et leur traduction dans la section [Input] de
// VPinballX.ini.
//
// VPX 10.8.1 (commit af26b2d93, src/input/InputManager.cpp et InputAction.cpp)
// n'enregistre plus de codes DirectInput : chaque action a sa clé
// « Mapping.<action> », une liste d'alternatives séparées par « | », chacune une
// combinaison de touches séparées par « & ». Une touche du clavier s'écrit
// « Key;<scancode SDL> » ; une manette « SDLJoy_<GUID SDL>_<n>;<bouton> ». Une
// valeur vide vaut la touche par défaut de VPX.
//
// Un bouton de la borne est une touche du clavier (encodeur en mode clavier : son
// KeyboardEvent.code) ou un bouton de joystick (Pinscape sur KL25Z, encodeur en mode
// manette : le jeton de VPX lui-même, « SDLJoy_<GUID>_<n>;<bouton> », lu par la
// bibliothèque SDL de VPX, packages/win-displays/src/joystick.ts).

import type { SpikeAction } from './unspike-core';
import { buttonNameOf } from './button-names';
import { formatList, t } from './i18n';
import { IniDocument } from './ini';
import type { ButtonId, Cabinet, CabinetButtons, CabinetTilt, NavigationButtons, NavigationId } from './model';
import type { VpxSetting } from './vpx';

export interface ButtonInfo {
  id: ButtonId;
  label: string;
  /** Obligatoire : l'assistant attend ce bouton. Facultatif : Exit le passe. */
  required: boolean;
  /**
   * Touche émise par défaut par les encodeurs de borne (celle de VPX), en KeyboardEvent.code ;
   * absente : aucun encodeur ne l'envoie d'office (Muet), le bouton n'existe qu'une fois relevé.
   */
  default?: string;
  /** Actions de VPX que ce bouton déclenche (« Mapping.<action> »). */
  vpx: string[];
  /** Question du relevé quand ce n'est pas un bouton qu'on appuie (le balancier). */
  prompt?: string;
  /** Ce qu'est ce bouton sur une borne, rappelé pendant son relevé. */
  how?: string;
  /**
   * Bouton avancé : facultatif, sans touche tant qu'on n'en donne pas, rangé dans la section repliée
   * « Boutons avancés ». Le relevé pas à pas ne le demande pas ; on le relève depuis le récapitulatif.
   */
  advanced?: boolean;
  /**
   * Sans touche (passé dans l'assistant), le bouton n'en garde aucune dans [Input] : une valeur vide rendrait
   * sa touche par défaut à VPX (5 pour Credit1, 4 pour Credit2), alors que la borne n'a pas ce monnayeur.
   */
  noKeyWhenUnset?: boolean;
  /**
   * Sur les écrans, Cyber Pinball s'en charge lui-même (« Afficher les règles », ingamerules.ts) : VPX n'en
   * reçoit ni la touche ni le bouton, sauf dans l'INI d'une partie dans le casque (vpxHeadsetRulesSettings).
   */
  headsetOnly?: boolean;
}

/** Ordre de l'assistant : les boutons qui pilotent l'interface d'abord, Exit avant les facultatifs. */
export const BUTTONS: readonly ButtonInfo[] = [
  // Menu de VPX en partie, comme partout dans Cyber Pinball : les flippers changent de ligne
  // (UIUp : précédente, UIDown : suivante), les MagnaSave règlent et valident ou annulent
  // (UILeft : diminuer, annuler ; UIRight : augmenter, valider), voir vpxActionsOf pour une borne sans
  // MagnaSave. Les flippers tiennent aussi les flippers « en deux temps » des tables qui en ont.
  { id: 'leftFlipper', get label() { return t('Flipper gauche'); }, required: true, default: 'ShiftLeft', vpx: ['LeftFlipper', 'LeftStagedFlipper', 'UIUp'] },
  { id: 'rightFlipper', get label() { return t('Flipper droit'); }, required: true, default: 'ShiftRight', vpx: ['RightFlipper', 'RightStagedFlipper', 'UIDown'] },
  { id: 'start', label: 'Start', required: true, default: 'Digit1', vpx: ['Start'] },
  { id: 'exit', label: 'Exit', required: true, default: 'Escape', vpx: ['ExitGame'] },
  // Le monnayeur principal envoie Credit1 de VPX (AddCreditKey, touche 5 de VPX et de PinUP Popper) : la seule pièce que
  // toutes les tables lisent. Credit2 à 4 sont d'autres monnayeurs, que beaucoup de tables ignorent et que les ROM paient
  // à leur tarif (plusieurs crédits, ou aucun) : ils ne se nomment pas par un prix (credit-reprise.ts, erreur du 30/11/2026).
  // Aucun n'est obligatoire seul (COIN_BUTTONS).
  { id: 'credit', get label() { return t('Crédit'); }, get how() { return t('La pièce que toutes les tables acceptent (la touche 5 de VPX) ; ce qu’elle paie dépend du tarif de la table'); }, required: false, default: 'Digit5', vpx: ['Credit1'], noKeyWhenUnset: true },
  { id: 'plunger', get label() { return t('Lanceur'); }, required: true, default: 'Enter', vpx: ['LaunchBall'] },
  { id: 'leftMagna', get label() { return t('MagnaSave gauche'); }, required: false, default: 'ControlLeft', vpx: ['LeftMagna', 'UILeft'] },
  { id: 'rightMagna', get label() { return t('MagnaSave droit'); }, required: false, default: 'ControlRight', vpx: ['RightMagna', 'UIRight'] },
  { id: 'extraBall', label: 'Extra Ball', required: false, default: 'KeyB', vpx: ['ExtraBall'] },
  // Pause de VPX : la partie s'arrête, le même bouton la reprend.
  { id: 'pause', label: 'Pause', required: false, default: 'KeyP', vpx: ['Pause'] },
  // Balancier mécanique (tilt bob) câblé comme un bouton : le contact du pendule avec son anneau.
  {
    id: 'tilt',
    get label() { return t('Balancier de tilt'); },
    get prompt() { return t('Fais toucher l’anneau au balancier'); },
    get how() { return t('Le pendule contre son anneau, câblé sur une entrée du Pinscape (bouton de joystick) ou de l’encodeur (touche T)'); },
    required: false,
    default: 'KeyT',
    vpx: ['Tilt'],
  },
  // Slam tilt de la porte du monnayeur : la ROM arrête la partie de tous les joueurs.
  {
    id: 'slamTilt',
    label: 'Slam tilt',
    get how() { return t('L’interrupteur à lame lestée de la porte du monnayeur : la ROM arrête la partie de tous les joueurs'); },
    required: false,
    default: 'Home',
    vpx: ['SlamTilt'],
  },
  // Porte du monnayeur et ses boutons − et + (scripts/VPMKeys.vbs : keyCoinDoor, keyDown, keyUp ;
  // WPC.vbs les donne aux interrupteurs de la porte). Porte ouverte, − et + règlent le volume que
  // la ROM garde dans sa NVRAM (WPC, Stern, Data East) : le seul moyen de monter une ROM trop
  // faible sans monter aussi les bruits mécaniques de la table. La porte bascule à chaque appui
  // (toggleKeyCoinDoor). VPX lit 7 et 0 (Service1, Service4 : Échap et Entrée du menu de service)
  // sans bouton à relever ici.
  {
    id: 'coinDoor',
    get label() { return t('Porte du monnayeur'); },
    get how() { return t('Ouvre ou ferme la porte : porte ouverte, ses boutons − et + règlent le volume du jeu'); },
    required: false,
    default: 'End',
    vpx: ['CoinDoor'],
  },
  {
    id: 'serviceDown',
    get label() { return t('Porte : bouton −'); },
    get how() { return t('Porte ouverte, baisse le volume du jeu, gardé par la ROM ; dans le menu de service, recule'); },
    required: false,
    default: 'Digit8',
    vpx: ['Service2'],
  },
  {
    id: 'serviceUp',
    get label() { return t('Porte : bouton +'); },
    get how() { return t('Porte ouverte, monte le volume du jeu, gardé par la ROM ; dans le menu de service, avance'); },
    required: false,
    default: 'Digit9',
    vpx: ['Service3'],
  },
  { id: 'nudgeLeft', get label() { return t('Nudge à gauche'); }, required: false, default: 'KeyZ', vpx: ['LeftNudge'] },
  { id: 'nudgeRight', get label() { return t('Nudge à droite'); }, required: false, default: 'Slash', vpx: ['RightNudge'] },
  { id: 'nudgeCenter', get label() { return t('Nudge vers l’avant'); }, required: false, default: 'Space', vpx: ['CenterNudge'] },
  // Le son de toute la borne, celui de Windows : Cyber Pinball lit ces boutons lui-même, au menu
  // comme en partie (cabinetvolume.ts) ; les actions de volume de VPX n'ont plus de touche.
  {
    id: 'volumeDown',
    label: 'Volume −',
    get how() { return t('Le son de toute la borne baisse de 5 % ; maintenu une seconde, il se coupe (ou revient)'); },
    required: false,
    default: 'Minus',
    vpx: [],
  },
  { id: 'volumeUp', label: 'Volume +', get how() { return t('Le son de toute la borne monte de 5 %'); }, required: false, default: 'Equal', vpx: [] },
  { id: 'volumeMute', get label() { return t('Muet'); }, get how() { return t('Coupe ou rétablit le son de toute la borne'); }, required: false, vpx: [] },
  // Boutons avancés (section repliée « Boutons avancés ») : des actions de VPX 10.8.1 qu'aucun encodeur
  // n'envoie d'office. Sans touche, l'action garde celle de VPX (ou aucune) : rien n'est écrit.
  { id: 'credit2', get label() { return t('Monnayeur 2'); }, get how() { return t('Un deuxième monnayeur, pour les tables qui en ont deux : beaucoup de tables l’ignorent, les autres le paient à leur tarif'); }, required: false, vpx: ['Credit2'], advanced: true, noKeyWhenUnset: true },
  { id: 'credit3', get label() { return t('Monnayeur 3'); }, get how() { return t('Un troisième monnayeur, pour les tables qui en ont trois'); }, required: false, vpx: ['Credit3'], advanced: true },
  { id: 'credit4', get label() { return t('Monnayeur 4'); }, get how() { return t('Un quatrième monnayeur, pour les tables qui en ont quatre'); }, required: false, vpx: ['Credit4'], advanced: true },
  // Lockbar de VPX : le bouton « Fire » des flippers à barre de verrouillage (Alt gauche d'office).
  { id: 'lockbar', get label() { return t('Fire (barre de verrouillage)'); }, get how() { return t('Le bouton de la barre de verrouillage, en bas de la façade : « Fire » sur les tables qui s’en servent (multibille, tir spécial)'); }, required: false, vpx: ['Lockbar'], advanced: true },
  { id: 'showRules', get label() { return t('Afficher les règles'); }, get how() { return t('En partie, affiche les règles de la table (en casque VR, la page de VPX)'); }, required: false, vpx: ['ShowRules'], advanced: true, headsetOnly: true },
  // Le mode debug : les statistiques d'affichage de VPX en partie (PerfOverlay, F11 d'office).
  { id: 'debug', get label() { return t('Mode debug'); }, get how() { return t('Affiche ou masque les statistiques d’affichage de VPX pendant la partie (images par seconde, temps de calcul)'); }, required: false, vpx: ['PerfOverlay'], advanced: true },
  // Le mode nuit (modenuit.ts) : Cyber Pinball lit ce bouton lui-même, au front-end comme en partie
  // (app/src/modenuit-bouton.ts) ; aucune action de VPX. Un appui l'active, le suivant le désactive.
  { id: 'nightMode', get label() { return t('Mode nuit'); }, get how() { return t('Un appui active le mode nuit (écrans, son, LED et toys baissés, selon tes réglages), le suivant le désactive ; au front-end comme pendant une partie'); }, required: false, vpx: [], advanced: true },
];

/** Boutons avancés, dans l'ordre de leur section. */
export const ADVANCED_BUTTONS: readonly ButtonInfo[] = BUTTONS.filter((b) => b.advanced);

/** Les monnayeurs : une borne en a au moins un. */
export const COIN_BUTTONS: readonly ButtonId[] = ['credit', 'credit2', 'credit3', 'credit4'];

/** Le premier monnayeur qui a une touche (« Crédit » si aucun : une borne valide en a un). */
export function coinButton(keys: CabinetButtons): ButtonId {
  return COIN_BUTTONS.find((id) => keys[id]) ?? 'credit';
}

export function buttonInfo(id: ButtonId): ButtonInfo {
  return BUTTONS.find((b) => b.id === id)!;
}

/** Touches par défaut des encodeurs : celles d'une borne dont l'étape « Boutons » n'a pas été faite. */
export const DEFAULT_BUTTONS: Readonly<CabinetButtons> = Object.fromEntries(BUTTONS.filter((b) => b.default).map((b) => [b.id, b.default])) as CabinetButtons;

/**
 * Touche de chaque bouton : celles de l'étape « Boutons » ; sans elle, ou si le relevé
 * est incohérent (buttonProblems), les touches par défaut : un mauvais relevé ne doit
 * jamais rendre l'interface impossible à piloter. Un bouton facultatif passé dans
 * l'assistant n'a pas de touche.
 */
export function buttonKeys(buttons: CabinetButtons | undefined): CabinetButtons {
  return { ...(buttons && buttonProblems(buttons).length === 0 ? buttons : DEFAULT_BUTTONS) };
}

/**
 * Ce qui rend un relevé inutilisable : un bouton obligatoire sans touche, une touche
 * que VPX ne sait pas lire, la même touche pour deux boutons. Vide : relevé valable.
 */
export function buttonProblems(buttons: CabinetButtons): string[] {
  return keyProblems(GAME_KEYS, buttons);
}

/** Ce que devient le relevé quand le bouton demandé envoie une touche (recordKey). */
export interface ButtonRecord<K = SetKeys> {
  keys: K;
  /** Exit (Retour pour l'interface), déjà relevé, sur un bouton facultatif : la borne n'a pas ce bouton. */
  skipped?: boolean;
  /** Touche refusée et pourquoi ; le relevé est inchangé. */
  refused?: string;
  /**
   * Bouton du même jeu qui avait déjà cette touche : il la perd, vidé, et le relevé le dit (jamais
   * de refus : une borne dont tous les boutons sont pris doit pouvoir en échanger). Un bouton
   * obligatoire ainsi vidé est redemandé avant l'enregistrement.
   */
  taken?: { id: string; label: string; required: boolean };
}

/** Le bouton de jeu `id` vient d'envoyer `code` (recordKey sur les boutons du jeu). */
export function recordButton(keys: CabinetButtons, id: ButtonId, code: string): ButtonRecord<CabinetButtons> {
  return recordKey(GAME_KEYS, keys, id, code) as ButtonRecord<CabinetButtons>;
}

/** Boutons de jeu à essayer au récapitulatif de leur relevé : flippers, Start, Exit. */
export const MAIN_GAME_BUTTONS: readonly ButtonId[] = ['leftFlipper', 'rightFlipper', 'start', 'exit'];

/**
 * Boutons de jeu à essayer sur la borne avant de valider ces touches : ceux dont la
 * touche n'est pas celle de référence (les touches en vigueur à l'arrivée sur l'étape, ou
 * celles des encodeurs quand on les a choisies). L'essai ne sert qu'à surprendre un
 * mauvais relevé : une touche qu'on n'a pas relevée n'est pas à essayer.
 */
export function buttonsToTry(keys: CabinetButtons, reference: CabinetButtons): ButtonId[] {
  return keysToTry(GAME_KEYS, keys, reference) as ButtonId[];
}

// ---------------------------------------------------------------------------
// Deux jeux de boutons, relevés de la même façon
//
// Les boutons du jeu (ce que VPX reçoit pendant une partie, [Input] Mapping.*) et ceux de
// l'interface (ce qui pilote Cyber Pinball : menu, fiches, réglages, assistant) se relèvent,
// se récapitulent et s'essaient chacun de leur côté, par les mêmes fonctions.

/** Touches d'un jeu de boutons : identifiant du bouton -> touche ou bouton de joystick. */
export type SetKeys = Partial<Record<string, string>>;

export interface KeySet {
  kind: 'game' | 'interface';
  items: readonly { id: string; label: string; required: boolean; advanced?: boolean }[];
  /** Bouton qui, une fois relevé, passe un bouton facultatif : Exit, ou Retour. */
  skip: string;
  /** Au récapitulatif : choisir (précédent, suivant), lancer le choix, sortir. */
  move: { previous: string; next: string; confirm: string; exit: string };
  /** Boutons à essayer au récapitulatif quand leur touche a changé. */
  tried: readonly string[];
  /** Pourquoi ce bouton ne peut pas avoir cette touche ; undefined : accepté. */
  refused(id: string, code: string): string | undefined;
  /** Au moins un de ces boutons doit avoir une touche (les monnayeurs du jeu) ; sinon `problem` est dit. */
  needsOne?: { ids: readonly string[]; problem: () => string };
}

export const GAME_KEYS: KeySet = {
  kind: 'game',
  items: BUTTONS,
  skip: 'exit',
  move: { previous: 'leftFlipper', next: 'rightFlipper', confirm: 'start', exit: 'exit' },
  tried: MAIN_GAME_BUTTONS,
  refused: (_id, code) => refusedKey(code),
  // Au moins un monnayeur, pas forcément le premier.
  needsOne: { ids: COIN_BUTTONS, problem: () => t('Aucun monnayeur : relève le bouton Crédit, ou Monnayeur 2, 3 ou 4 dans les boutons avancés') },
};

/**
 * Le bouton `id` vient d'envoyer `code`, touche du clavier ou bouton du joystick : les deux
 * se relèvent de la même façon, et se mélangent librement d'un bouton à l'autre. Refusé
 * seulement si `set.refused` le refuse ; un autre bouton du même jeu qui l'avait déjà la perd
 * (`taken`, demande du 13 novembre 2026 : refuser bloquait une borne dont tous les boutons sont
 * pris). Le bouton qui passe (`set.skip`), une fois relevé, passe un bouton facultatif.
 */
export function recordKey(set: KeySet, keys: SetKeys, id: string, code: string): ButtonRecord {
  const item = set.items.find((b) => b.id === id)!;
  const skip = keys[set.skip];
  if (!item.required && skip && code === skip) {
    const next = { ...keys };
    delete next[id];
    return { keys: next, skipped: true };
  }
  const refused = set.refused(id, code);
  if (refused) return { keys, refused };
  const next: SetKeys = { ...keys, [id]: code };
  const holder = set.items.find((b) => b.id !== id && keys[b.id] === code);
  if (!holder) return { keys: next };
  delete next[holder.id];
  return { keys: next, taken: { id: holder.id, label: holder.label, required: holder.required } };
}

/** Ce que le relevé dit d'un bouton vidé parce qu'un autre a pris sa touche (recordKey, `taken`). */
export function takenNotice(taken: { label: string; required: boolean }, code: string): string {
  return taken.required
    ? t('{key} était le bouton {button} : {button} est à relever de nouveau.', { key: keyLabel(code), button: taken.label })
    : t('{key} était le bouton {button} : {button} n’a plus de touche.', { key: keyLabel(code), button: taken.label });
}

/** Ce qui rend un relevé de ce jeu inutilisable (buttonProblems, navigationProblems). Vide : valable. */
export function keyProblems(set: KeySet, keys: SetKeys): string[] {
  const problems: string[] = [];
  const holders = new Map<string, string>();
  for (const b of set.items) {
    const code = keys[b.id];
    if (!code) {
      if (b.required) problems.push(t('{button} : aucune touche', { button: b.label }));
      continue;
    }
    const refused = set.refused(b.id, code);
    if (refused) problems.push(t('{button} : {problem}', { button: b.label, problem: refused }));
    const other = holders.get(code);
    if (other) problems.push(t('{first} et {second} : même touche ({key})', { first: other, second: b.label, key: keyLabel(code) }));
    else holders.set(code, b.label);
  }
  if (set.needsOne && !set.needsOne.ids.some((id) => keys[id])) problems.push(set.needsOne.problem());
  return problems;
}

/** Boutons de ce jeu à essayer avant de valider : ceux de `set.tried` dont la touche a changé. */
export function keysToTry(set: KeySet, keys: SetKeys, reference: SetKeys): string[] {
  return set.tried.filter((id) => !keys[id] || keys[id] !== reference[id]);
}

/**
 * Clé gérée de [Input] (« Input.Mapping.LeftFlipper ») : celles que l'étape « Boutons » reprend
 * en main. Les capteurs (lanceur, accéléromètre) sont à l'étape « Lanceur » (plunger.ts).
 */
export function isInputKey(id: string): boolean {
  return id.toLowerCase().startsWith('input.') && !isSensorKey(id);
}

/** Clé d'un capteur analogique de [Input] : « Input.PlungerSensorCount », « Input.Mapping.Nudge0.X »… */
export function isSensorKey(id: string): boolean {
  return /^input\.(plungersensorcount|nudgesensorcount|mapping\.(plunger|nudge)\d+\.)/i.test(id);
}

/**
 * Remise aux touches par défaut des encodeurs, des deux jeux de boutons : le relevé du jeu
 * devient celui des encodeurs, l'interface leurs flippers, Start et Exit
 * (écrit dans [Input] à la synchronisation suivante, qui rend aussi leur touche aux
 * actions de VPX qui l'avaient perdue), et les touches gardées à la main sont reprises.
 */
export function withDefaultButtons(cabinet: Cabinet): Cabinet {
  const vpxManual = cabinet.vpxManual?.filter((id) => !isInputKey(id));
  // Les deux jeux : l'interface revient sur les flippers, Start et Exit des encodeurs.
  const next: Cabinet = { ...cabinet, buttons: { ...DEFAULT_BUTTONS }, navigation: defaultNavigation(DEFAULT_BUTTONS) };
  if (vpxManual?.length) next.vpxManual = vpxManual;
  else delete next.vpxManual;
  return next;
}

// ---------------------------------------------------------------------------
// Touches du clavier

/**
 * KeyboardEvent.code -> scancode SDL (SDL_scancode.h, valeurs des usages HID USB),
 * celui que VPX écrit après « Key; ». Un code absent de la table n'est pas lisible
 * par VPX : l'assistant le refuse.
 */
export const SDL_SCANCODES: Readonly<Record<string, number>> = {
  ...Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c, i) => [`Key${c}`, 4 + i])),
  ...Object.fromEntries([...'123456789'].map((c, i) => [`Digit${c}`, 30 + i])),
  Digit0: 39,
  Enter: 40,
  Escape: 41,
  Backspace: 42,
  Tab: 43,
  Space: 44,
  Minus: 45,
  Equal: 46,
  BracketLeft: 47,
  BracketRight: 48,
  // Sous Windows, la touche # des claviers ISO arrive aussi en « Backslash » (même scancode).
  Backslash: 49,
  Semicolon: 51,
  Quote: 52,
  Backquote: 53,
  Comma: 54,
  Period: 55,
  Slash: 56,
  CapsLock: 57,
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 58 + i])),
  PrintScreen: 70,
  ScrollLock: 71,
  Pause: 72,
  Insert: 73,
  Home: 74,
  PageUp: 75,
  Delete: 76,
  End: 77,
  PageDown: 78,
  ArrowRight: 79,
  ArrowLeft: 80,
  ArrowDown: 81,
  ArrowUp: 82,
  NumLock: 83,
  NumpadDivide: 84,
  NumpadMultiply: 85,
  NumpadSubtract: 86,
  NumpadAdd: 87,
  NumpadEnter: 88,
  ...Object.fromEntries([...'123456789'].map((c, i) => [`Numpad${c}`, 89 + i])),
  Numpad0: 98,
  NumpadDecimal: 99,
  IntlBackslash: 100,
  ContextMenu: 101,
  NumpadEqual: 103,
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`F${i + 13}`, 104 + i])),
  AudioVolumeMute: 127,
  AudioVolumeUp: 128,
  AudioVolumeDown: 129,
  NumpadComma: 133,
  IntlRo: 135,
  KanaMode: 136,
  IntlYen: 137,
  Convert: 138,
  NonConvert: 139,
  Lang1: 144,
  Lang2: 145,
  ControlLeft: 224,
  ShiftLeft: 225,
  AltLeft: 226,
  MetaLeft: 227,
  ControlRight: 228,
  ShiftRight: 229,
  AltRight: 230,
  MetaRight: 231,
};

const CODE_BY_SCANCODE = new Map(Object.entries(SDL_SCANCODES).map(([code, scancode]) => [scancode, code]));

export function sdlScancode(code: string): number | undefined {
  return SDL_SCANCODES[code];
}

export function codeOfScancode(scancode: number): string | undefined {
  return CODE_BY_SCANCODE.get(scancode);
}

const KEY_LABELS: Record<string, string> = {
  get ShiftLeft() { return t('Maj gauche'); },
  get ShiftRight() { return t('Maj droite'); },
  get ControlLeft() { return t('Ctrl gauche'); },
  get ControlRight() { return t('Ctrl droit'); },
  AltLeft: 'Alt',
  AltRight: 'Alt Gr',
  get MetaLeft() { return t('Windows gauche'); },
  get MetaRight() { return t('Windows droite'); },
  get Enter() { return t('Entrée'); },
  get NumpadEnter() { return t('Entrée du pavé'); },
  get Escape() { return t('Échap'); },
  get Backspace() { return t('Retour arrière'); },
  Tab: 'Tab',
  get Space() { return t('Espace'); },
  get CapsLock() { return t('Verr. Maj'); },
  get ArrowLeft() { return t('Flèche gauche'); },
  get ArrowRight() { return t('Flèche droite'); },
  get ArrowUp() { return t('Flèche haut'); },
  get ArrowDown() { return t('Flèche bas'); },
  get PageUp() { return t('Page haut'); },
  get PageDown() { return t('Page bas'); },
  get Home() { return t('Origine'); },
  get End() { return t('Fin'); },
  get Insert() { return t('Inser'); },
  get Delete() { return t('Suppr'); },
  get PrintScreen() { return t('Impr écran'); },
  get ScrollLock() { return t('Arrêt défil'); },
  Pause: 'Pause',
  get NumLock() { return t('Verr. Num'); },
  ContextMenu: 'Menu',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: '\'',
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
  IntlBackslash: '< >',
  get NumpadDivide() { return t('/ du pavé'); },
  get NumpadMultiply() { return t('* du pavé'); },
  get NumpadSubtract() { return t('- du pavé'); },
  get NumpadAdd() { return t('+ du pavé'); },
  get NumpadDecimal() { return t('. du pavé'); },
  get NumpadEqual() { return t('= du pavé'); },
  get NumpadComma() { return t(', du pavé'); },
  get AudioVolumeMute() { return t('Muet'); },
  get AudioVolumeUp() { return t('Volume + (multimédia)'); },
  get AudioVolumeDown() { return t('Volume − (multimédia)'); },
};

/**
 * Nom d'une touche pour l'écran, d'après sa position (celle d'un clavier QWERTY,
 * comme dans VPX) : « Maj gauche », « 1 », « A », « Échap ».
 */
export function keyLabel(code: string | undefined): string {
  if (!code) return t('aucune');
  // Le nom que le joueur a donné à ce bouton (button-names.ts) passe devant son numéro ou sa touche.
  return buttonNameOf(code) ?? defaultKeyLabel(code);
}

/** Nom d'une touche ou d'un bouton sans le nom du joueur : « Bouton 7 du joystick », « Maj gauche ». */
export function defaultKeyLabel(code: string): string {
  const joy = joystickButton(code);
  // Numéroté à partir de 1, comme le panneau « Contrôleurs de jeu » de Windows et l'outil de configuration du Pinscape.
  if (joy) {
    if (joy.axis) return t('Axe {n} du joystick ({direction})', { n: joy.button - 0x200 + 1, direction: joy.axis.reversed ? '−' : '+' });
    const hat = joystickHat(joy.button);
    if (!hat) return t('Bouton {n} du joystick', { n: joy.button + 1 });
    const arrow = HAT_ARROWS[hat.direction];
    return hat.hat ? t('Croix {n} {arrow} du joystick', { n: hat.hat + 1, arrow }) : t('Croix {arrow} du joystick', { arrow });
  }
  if (KEY_LABELS[code]) return KEY_LABELS[code]!;
  const m = /^(?:Key|Digit)(.)$/.exec(code) ?? /^(F\d+)$/.exec(code);
  if (m) return m[1]!;
  const pad = /^Numpad(\d)$/.exec(code);
  if (pad) return t('{n} du pavé', { n: pad[1]! });
  return code;
}

/**
 * Touche du clavier qui ouvre toujours le menu et la configuration, et s'y déplace,
 * quels que soient les boutons relevés : un mauvais relevé ne peut pas en priver.
 */
export const CONFIG_KEY = 'Tab';

/** Touche du clavier qui revient au bouton précédent pendant le relevé des boutons. */
export const PREVIOUS_KEY = 'Backspace';

/**
 * Touches que l'assistant refuse pour un bouton : inconnues de VPX, que Windows
 * garde pour lui (la touche Windows ouvre le menu Démarrer), ou réservées par
 * Cyber Pinball (Tab pour la configuration, Retour arrière pour corriger un relevé).
 */
export function refusedKey(code: string): string | undefined {
  if (joystickButton(code)) return undefined;
  if (code === 'MetaLeft' || code === 'MetaRight') return t('La touche Windows ouvre le menu Démarrer : règle ce bouton de l’encodeur sur une autre touche.');
  if (code === CONFIG_KEY) return t('Tab est réservée à l’accès à la configuration : règle ce bouton de l’encodeur sur une autre touche.');
  if (code === PREVIOUS_KEY) return t('Retour arrière est réservée pour corriger un relevé : règle ce bouton de l’encodeur sur une autre touche.');
  if (sdlScancode(code) === undefined) return t('Touche « {code} » inconnue de VPX : règle ce bouton de l’encodeur sur une autre touche.', { code });
  return undefined;
}

/**
 * Délai sous lequel un Ctrl gauche suivi d'Alt droit est l'AltGr d'un seul bouton : Windows, avec
 * une disposition de clavier européenne, envoie un Ctrl gauche fantôme juste avant Alt droit.
 */
export const ALTGR_PHANTOM_MS = 50;

/**
 * Vrai quand l'appui `code` à l'instant `at` montre que le Ctrl gauche appuyé juste avant
 * (`previous`) était le fantôme d'AltGr : le relevé ne doit voir qu'Alt droit, pas deux boutons.
 */
export function altGrPhantomControl(previous: { code: string; at: number } | undefined, code: string, at: number): boolean {
  return code === 'AltRight' && previous?.code === 'ControlLeft' && at - previous.at <= ALTGR_PHANTOM_MS;
}

// ---------------------------------------------------------------------------
// Boutons de joystick

/** Jeton de VPX d'un bouton de joystick : « SDLJoy_<GUID SDL en 32 chiffres hexadécimaux>_<rang>;<bouton> ». */
const JOYSTICK_TOKEN = /^(SDLJoy_[0-9a-f]{32}_\d+);(\d+)(?:;([ox]);(-?(?:\d+(?:\.\d+)?|\.\d+)))?$/i;

export interface JoystickAxisButton {
  threshold: number;
  reversed: boolean;
}

/** Joystick et numéro SDL (à partir de 0) d'un bouton de joystick ; undefined pour une touche du clavier. */
export function joystickButton(code: string): { device: string; button: number; axis?: JoystickAxisButton } | undefined {
  const m = JOYSTICK_TOKEN.exec(code);
  if (!m || (m[3] && (Number(m[2]) < 0x200 || Math.abs(Number(m[4])) > 1))) return undefined;
  return { device: m[1]!, button: Number(m[2]), ...(m[3] && { axis: { threshold: Number(m[4]), reversed: m[3].toLowerCase() === 'x' } }) };
}

/** Code d'un bouton de joystick, tel que VPX l'écrit dans [Input]. */
export function joystickCode(device: string, button: number, axis?: JoystickAxisButton): string {
  return `${device};${button}${axis ? `;${axis.reversed ? 'x' : 'o'};${axis.threshold}` : ''}`;
}

// Croix (chapeaux SDL) : VPX 10.8.1 en fait quatre boutons par croix, numérotés
// 0x100 + 4 × croix + direction, gauche, droite, haut, bas (SDLInputHandler.h,
// SDL_EVENT_JOYSTICK_HAT_MOTION, commit af26b2d93). C'est la croix d'une manette en mode
// XInput (I-PAC, Pinscape Pico, cartes à Raspberry Pico) ou les entrées « POV » d'un
// encodeur : relevée comme un bouton, elle s'écrit dans [Input] comme VPX la lit.

/** Directions d'une croix, dans l'ordre de VPX. */
export const HAT_DIRECTIONS = ['left', 'right', 'up', 'down'] as const;
export type HatDirection = (typeof HAT_DIRECTIONS)[number];

/** Premier numéro de bouton de croix (VPX) ; les axes commencent à 0x200. */
export const JOYSTICK_HAT_FIRST = 0x100;
const JOYSTICK_AXIS_FIRST = 0x200;

/** Bits de chaque direction dans la valeur d'une croix SDL (SDL_HAT_UP 1, RIGHT 2, DOWN 4, LEFT 8). */
const HAT_MASKS: Record<HatDirection, number> = { left: 8, right: 2, up: 1, down: 4 };

/** Numéro de VPX de la direction `direction` de la croix `hat` (à partir de 0). */
export function hatButton(hat: number, direction: HatDirection): number {
  return JOYSTICK_HAT_FIRST + hat * 4 + HAT_DIRECTIONS.indexOf(direction);
}

/** Croix et direction d'un numéro de bouton de VPX ; undefined pour un vrai bouton. */
export function joystickHat(button: number): { hat: number; direction: HatDirection } | undefined {
  if (button < JOYSTICK_HAT_FIRST || button >= JOYSTICK_AXIS_FIRST) return undefined;
  const n = button - JOYSTICK_HAT_FIRST;
  return { hat: Math.floor(n / 4), direction: HAT_DIRECTIONS[n % 4]! };
}

/**
 * Directions appuyées ou relâchées quand la croix `hat` passe de `before` à `now` (valeurs SDL) :
 * une diagonale tient deux directions, comme dans VPX.
 */
export function hatChanges(hat: number, before: number, now: number): { button: number; down: boolean }[] {
  return HAT_DIRECTIONS.filter((d) => (before & HAT_MASKS[d]) !== (now & HAT_MASKS[d])).map((d) => ({ button: hatButton(hat, d), down: (now & HAT_MASKS[d]) !== 0 }));
}

/** Valeur SDL d'une croix dont les directions `directions` sont tenues (essais au joystick virtuel). */
export function hatValue(directions: readonly HatDirection[]): number {
  return directions.reduce((value, d) => value | HAT_MASKS[d], 0);
}

const HAT_ARROWS: Record<HatDirection, string> = { left: '←', right: '→', up: '↑', down: '↓' };

/**
 * Cartes identiques (même GUID SDL : deux Zero Delay, deux I-PAC en mode manette, deux Pinscape au
 * même numéro d'unité) : VPX ne les distingue que par leur rang, l'ordre où SDL les voit. Ce rang
 * peut s'inverser après un débranchement ou un redémarrage (VPX le dit lui-même, SDLInputHandler.h,
 * OnJoystickAdded) : les boutons et le lanceur relevés passent alors à l'autre carte.
 */
export interface TwinJoysticks {
  /** Nom donné par SDL (« Generic USB Joystick »). */
  name: string;
  /** Identifiants de VPX des cartes de ce modèle, par rang. */
  devices: string[];
}

/** GUID d'un identifiant de joystick de VPX (« SDLJoy_<GUID>_<rang> »), en minuscules. */
export function joystickGuid(device: string): string | undefined {
  return /^SDLJoy_([0-9a-f]{32})_\d+$/i.exec(device)?.[1]?.toLowerCase();
}

/** Joysticks branchés qui partagent leur GUID avec un autre, groupés par modèle. */
export function twinJoysticks(devices: readonly { id: string; name: string }[]): TwinJoysticks[] {
  const groups = new Map<string, TwinJoysticks>();
  for (const d of devices) {
    const guid = joystickGuid(d.id);
    if (!guid) continue;
    const group = groups.get(guid) ?? { name: d.name, devices: [] };
    group.devices.push(d.id);
    groups.set(guid, group);
  }
  return [...groups.values()].filter((g) => g.devices.length > 1);
}

/**
 * Cartes identiques dont la borne se sert : un bouton du jeu ou de l'interface, le lanceur ou
 * l'accéléromètre y sont relevés. Une carte identique dont rien ne vient est sans risque.
 */
export function twinJoysticksInUse(twins: readonly TwinJoysticks[], cabinet: Pick<Cabinet, 'buttons' | 'navigation' | 'analog'> | undefined): TwinJoysticks[] {
  if (!cabinet) return [];
  const codes = [...Object.values(cabinet.buttons ?? {}), ...Object.values(cabinet.navigation ?? {})];
  const used = new Set(codes.flatMap((code) => (code ? [joystickButton(code)?.device.toLowerCase()] : [])));
  for (const sensor of [cabinet.analog?.plunger, cabinet.analog?.nudge]) if (sensor) used.add(sensor.device.toLowerCase());
  return twins.filter((g) => g.devices.some((d) => used.has(d.toLowerCase())));
}

/** Ce qu'il faut dire de cartes identiques, en une phrase, avec le remède. */
export function twinJoysticksAdvice(twin: TwinJoysticks): string {
  return t('{n} cartes identiques ({name}) : VPX les distingue par leur ordre de branchement, qui peut s’inverser. Donne-leur un identifiant USB différent si leur outil le permet, sinon relève tous les boutons sur une seule.', { n: twin.devices.length, name: twin.name || t('joystick') });
}

/**
 * Identifiants que VPX donne aux joysticks, d'après leurs GUID SDL dans l'ordre de SDL :
 * « SDLJoy_<GUID>_<rang> », le rang distinguant les joysticks de même GUID (deux Pinscape),
 * comme SDLInputHandler::OnJoystickAdded.
 */
export function joystickDeviceIds(guids: string[]): string[] {
  return guids.map((guid, i) => `SDLJoy_${guid}_${1 + guids.slice(0, i).filter((g) => g === guid).length}`);
}

/**
 * Joysticks que VPX a vus à sa dernière partie (vpinball.log, « Joystick connected: <nom>
 * (… VPX UID: <identifiant>) ») : de quoi vérifier que Cyber Pinball les nomme comme lui.
 */
export function joysticksInVpxLog(log: string): { name: string; id: string }[] {
  const found = new Map<string, string>();
  for (const m of log.matchAll(/Joystick connected: (.*?) \(SDL ID:.*?VPX UID: (SDLJoy_[0-9a-f]{32}_\d+)\)/gi)) found.set(m[2]!, m[1]!);
  return [...found].map(([id, name]) => ({ id, name }));
}

/**
 * Joysticks des boutons de la borne que VPX n'a pas vus à sa dernière partie alors qu'il en
 * voyait d'autres : leurs boutons ne répondent pas en jeu (identifiant calculé autrement,
 * ou joystick débranché). Vide : rien à signaler, ou VPX n'a vu aucun joystick.
 */
export function joysticksUnseenByVpx(buttons: CabinetButtons | undefined, seen: { id: string }[]): string[] {
  if (!buttons || seen.length === 0) return [];
  const known = new Set(seen.map((j) => j.id.toLowerCase()));
  const wanted = new Set(Object.values(buttons).flatMap((code) => (code ? [joystickButton(code)?.device] : [])).filter((d): d is string => Boolean(d)));
  return [...wanted].filter((d) => !known.has(d.toLowerCase()));
}

/** Élément de [Input] d'un bouton de la borne : « Key;225 », ou le jeton du joystick. */
function mappingToken(code: string): string {
  return joystickButton(code) ? code : `Key;${sdlScancode(code)}`;
}

// ---------------------------------------------------------------------------
// Navigation dans l'interface

/** Ce que l'interface lit d'une borne : ses deux jeux de boutons (un Cabinet convient). */
export type ButtonsSource = Pick<Cabinet, 'buttons' | 'navigation'> | undefined;

export interface NavigationInfo {
  id: NavigationId;
  label: string;
  /** Obligatoire : l'assistant attend ce bouton. Facultatif : Retour le passe. */
  required: boolean;
  /** Ce qu'est ce bouton, rappelé pendant son relevé. */
  how?: string;
  /** Bouton de jeu qui tient ce rôle par défaut (borne d'avant les boutons de l'interface, touches par défaut). */
  game?: ButtonId;
  /** Touches de secours du clavier, toujours actives pour ce rôle et pour lui seul. */
  fallback: readonly string[];
  /**
   * Lu aussi pendant une partie (mode nuit) : il ne partage jamais sa touche avec un bouton du jeu,
   * sinon un appui fait les deux (inGameClashes).
   */
  inGame?: boolean;
}

/** Boutons de l'interface, dans l'ordre de l'assistant. */
export const NAVIGATION: readonly NavigationInfo[] = [
  { id: 'previous', get label() { return t('Précédent'); }, required: true, game: 'leftFlipper', fallback: ['ArrowLeft', 'ArrowUp'] },
  { id: 'next', get label() { return t('Suivant'); }, required: true, game: 'rightFlipper', fallback: ['ArrowRight', 'ArrowDown'] },
  { id: 'confirm', get label() { return t('Valider'); }, required: true, game: 'start', fallback: ['Enter', 'NumpadEnter'] },
  { id: 'back', get label() { return t('Retour et menu'); }, required: true, game: 'exit', fallback: ['Escape'] },
  { id: 'help', get label() { return t('Aide-mémoire'); }, required: false, fallback: [] },
  { id: 'settings', get label() { return t('Réglages de VPX'); }, required: false, fallback: [] },
  // Bureau Windows d'un appui, de n'importe quel écran du menu ; au bureau, le même bouton (de joystick) ramène le menu.
  // Un seul bouton : il quitte vers Windows, et un bouton de joystick ramène aussi le front-end (watchDesktopButton).
  // Une touche du clavier ne le ramène pas (un raccourci global sans Ctrl la prendrait à tout Windows) : Ctrl+Maj+D, Start maintenu ou la barre des tâches.
  {
    id: 'desktop',
    get label() { return t('Bureau Windows'); },
    get how() { return t('Ouvre le bureau de Windows ; seul un bouton de joystick ramène au front-end'); },
    required: false,
    fallback: [],
  },
  // Mode nuit (26/11/2026) : active ou retire le mode d'un appui, au front-end et en partie ; s'ajoute au bouton avancé du
  // même nom des boutons du jeu (les deux peuvent servir). Lu par Cyber Pinball, jamais par VPX (modenuit-bouton.ts).
  {
    id: 'nightMode',
    get label() { return t('Mode nuit'); },
    get how() { return t('Un appui active le mode nuit, le suivant le désactive ; au front-end et en partie'); },
    required: false,
    fallback: [],
    inGame: true,
  },
];

/** Les quatre boutons de navigation : ceux qui pilotent le front-end et tout l'assistant. */
export type NavigationRole = 'previous' | 'next' | 'confirm' | 'back';
export const NAVIGATION_ROLES: readonly NavigationRole[] = ['previous', 'next', 'confirm', 'back'];

/**
 * Nom d'un bouton dans une consigne : « Précédent », « Suivant », « Valider », « Retour ». Un bouton
 * de joystick n'a que son nom (son numéro ne dit rien au joueur, qui l'a relevé sous ce nom) ; une
 * touche du clavier ajoute la touche : « Précédent (Maj gauche) ». Même nom partout : textes de
 * l'assistant, boutons à l'écran, test d'invariant (assistant-nav-boutons.test.ts).
 */
export function navigationName(role: NavigationRole, code?: string): string {
  const name = { previous: t('Précédent'), next: t('Suivant'), confirm: t('Valider'), back: t('Retour') }[role];
  return code && !joystickButton(code) ? t('{name} ({key})', { name, key: keyLabel(code) }) : name;
}

/**
 * Nom du bouton qui joue ce rôle de déplacement dans un jeu de boutons : « Précédent » pour
 * l'interface, « Flipper gauche » pour le jeu (ses flippers, Start et Exit servent aussi à se
 * déplacer au récapitulatif des boutons du jeu), sans jamais dire « Bouton 7 du joystick ».
 */
export function moveName(set: KeySet, role: keyof KeySet['move'], code?: string): string {
  if (set.kind === 'interface') return navigationName(set.move[role] as NavigationRole, code);
  const label = set.items.find((b) => b.id === set.move[role])?.label ?? set.move[role];
  return code && !joystickButton(code) ? t('{name} ({key})', { name: label, key: keyLabel(code) }) : label;
}

/**
 * Touches qu'un bouton de l'interface refuse : celles que refuse un bouton de jeu (touche
 * Windows, Tab, Retour arrière…), et les touches de secours d'un autre rôle (flèches, Entrée,
 * Échap), qui gardent toujours le leur.
 */
export function refusedNavigationKey(id: string, code: string): string | undefined {
  const refused = refusedKey(code);
  if (refused) return refused;
  const owner = NAVIGATION.find((n) => n.id !== id && n.fallback.includes(code));
  return owner ? t('{key} reste la touche de secours « {action} » : choisis un autre bouton.', { key: keyLabel(code), action: owner.label }) : undefined;
}

export const INTERFACE_KEYS: KeySet = {
  kind: 'interface',
  items: NAVIGATION,
  skip: 'back',
  move: { previous: 'previous', next: 'next', confirm: 'confirm', exit: 'back' },
  tried: ['previous', 'next', 'confirm', 'back'],
  refused: refusedNavigationKey,
};

/**
 * Boutons de l'interface par défaut : les mêmes boutons physiques que flippers, Start et
 * Exit du jeu (ceux des encodeurs tant que le jeu n'a pas été relevé).
 */
export function defaultNavigation(buttons: CabinetButtons | undefined): NavigationButtons {
  const keys = buttonKeys(buttons);
  const nav: NavigationButtons = {};
  for (const n of NAVIGATION) if (n.game && keys[n.game]) nav[n.id] = keys[n.game];
  return nav;
}

/**
 * Boutons du jeu proposés sur ceux de l'interface, relevés en premier dans l'assistant complet
 * (16/11/2026) : flippers sur précédent et suivant, Start sur valider, Exit sur retour ; les autres
 * gardent la touche par défaut des encodeurs, sauf celle que l'un de ces quatre vient de prendre
 * (deux boutons du jeu sur la même touche : le bouton reste alors sans touche, et sa ligne dit lequel
 * l'a reprise, gameKeysTakenByNavigation).
 *
 * Les boutons de l'interface sans bouton du jeu (aide-mémoire, réglages, bureau, quitter) ne retirent
 * rien : les deux jeux sont indépendants, un même bouton physique sert dans les deux. 19/11/2026 : un
 * joueur d'une PinOne (MagnaSave sur Ctrl) qui avait mis un MagnaSave sur l'aide-mémoire le voyait
 * vide aux boutons du jeu, et sans effet en partie.
 */
export function gameFromNavigation(navigation: NavigationButtons | undefined): CabinetButtons {
  const keys: CabinetButtons = { ...DEFAULT_BUTTONS };
  for (const id of Object.keys(gameKeysTakenByNavigation(navigation)) as ButtonId[]) delete keys[id];
  for (const n of NAVIGATION) {
    const code = navigation?.[n.id];
    if (n.game && code) keys[n.game] = code;
  }
  return keys;
}

/**
 * Boutons du jeu que gameFromNavigation laisse sans touche, et le bouton du jeu qui a repris leur
 * touche par défaut (un flipper, Start ou Exit posé dessus par l'interface) : identifiant -> nom.
 */
export function gameKeysTakenByNavigation(navigation: NavigationButtons | undefined): Partial<Record<ButtonId, string>> {
  const taken: Partial<Record<ButtonId, string>> = {};
  for (const n of NAVIGATION) {
    const code = navigation?.[n.id];
    if (!n.game || !code) continue;
    for (const b of BUTTONS) if (b.id !== n.game && b.default === code && !NAVIGATION.some((m) => m.game === b.id && navigation?.[m.id])) taken[b.id] = buttonInfo(n.game).label;
  }
  return taken;
}

/** Ce qui rend un relevé des boutons de l'interface inutilisable. Vide : relevé valable. */
export function navigationProblems(navigation: NavigationButtons): string[] {
  return keyProblems(INTERFACE_KEYS, navigation);
}

/**
 * Boutons de l'interface en vigueur : ceux de l'étape « Boutons de l'interface » ; sans
 * elle (borne d'avant, migration douce), ou si leur relevé est incohérent, les flippers,
 * Start et Exit du jeu (defaultNavigation) : l'interface reste toujours pilotable.
 */
export function navigationButtons(source: ButtonsSource): NavigationButtons {
  const nav = source?.navigation;
  return nav && navigationProblems(nav).length === 0 ? withoutInGameClashes(nav, source?.buttons) : defaultNavigation(source?.buttons);
}

/** Bouton de l'interface lu en partie qui partage sa touche avec un bouton du jeu. */
export interface InGameClash {
  id: NavigationId;
  label: string;
  /** Le bouton du jeu qui a la même touche. */
  game: ButtonId;
  gameLabel: string;
  code: string;
}

/**
 * Boutons de l'interface lus aussi en partie (`inGame` : le mode nuit) dont la touche est celle d'un
 * bouton du jeu : un appui ferait les deux. 13/12/2026 : un joueur avait le mode nuit de l'interface
 * sur son bouton Exit ; chaque sortie de partie allumait ou éteignait le mode nuit. Le bouton avancé
 * « Mode nuit » du jeu sur la même touche ne compte pas : il fait la même chose.
 */
export function inGameClashes(navigation: NavigationButtons | undefined, buttons: CabinetButtons | undefined): InGameClash[] {
  if (!navigation) return [];
  const keys = buttonKeys(buttons);
  const clashes: InGameClash[] = [];
  for (const n of NAVIGATION) {
    const code = navigation[n.id];
    if (!n.inGame || !code) continue;
    const game = BUTTONS.find((b) => b.id !== n.id && keys[b.id] === code);
    if (game) clashes.push({ id: n.id, label: n.label, game: game.id, gameLabel: game.label, code });
  }
  return clashes;
}

/** Les boutons de l'interface sans ceux que inGameClashes écarte : ce qui est en vigueur et ce qui s'enregistre. */
export function withoutInGameClashes(navigation: NavigationButtons, buttons: CabinetButtons | undefined): NavigationButtons {
  const next = { ...navigation };
  for (const c of inGameClashes(navigation, buttons)) delete next[c.id];
  return next;
}

/**
 * Pourquoi le bouton `id` de l'interface ne peut pas prendre `code` à cause des boutons du jeu
 * (relevé de l'assistant) ; undefined : accepté.
 */
export function refusedInGameKey(id: string, code: string, buttons: CabinetButtons | undefined): string | undefined {
  const clash = inGameClashes({ [id]: code } as NavigationButtons, buttons)[0];
  return clash && t('{key} est déjà le bouton {game} en jeu, et {button} sert aussi pendant une partie : choisis un autre bouton.', { key: keyLabel(code), game: clash.gameLabel, button: clash.label });
}

export interface NavigationKeys {
  previous: string[];
  next: string[];
  confirm: string[];
  exit: string[];
}

/**
 * Touches qui pilotent l'interface : ses boutons Précédent / Suivant pour se déplacer,
 * Valider, Retour pour revenir (par défaut flippers, Start, Exit) ; plus les touches de
 * secours d'un clavier branché, flèches, Entrée et Échap, sauf quand l'une d'elles est
 * déjà un autre bouton de l'interface (relevé d'avant les boutons de l'interface, déduit
 * du jeu). Les boutons du jeu n'en prennent aucune. `vertical` ajoute les flèches haut et
 * bas (listes du menu).
 */
export function navigationKeys(source: ButtonsSource, vertical = true): NavigationKeys {
  const nav = navigationButtons(source);
  const fallback = (id: NavigationId) => NAVIGATION.find((n) => n.id === id)!.fallback.filter((k) => vertical || (k !== 'ArrowUp' && k !== 'ArrowDown'));
  const groups: [keyof NavigationKeys, string | undefined, readonly string[]][] = [
    ['previous', nav.previous, fallback('previous')],
    ['next', nav.next, fallback('next')],
    ['confirm', nav.confirm, fallback('confirm')],
    ['exit', nav.back, fallback('back')],
  ];
  const cabinet = new Set(groups.map(([, key]) => key).filter((k): k is string => Boolean(k)));
  const result = {} as NavigationKeys;
  for (const [group, key, keyboard] of groups) {
    result[group] = [...new Set([...(key ? [key] : []), ...keyboard.filter((k) => k === key || !cabinet.has(k))])];
  }
  return result;
}

/**
 * Touches du sélecteur des joueurs de Pinball FX (pinballfx-modes.ts) : flippers, Start et Exit du
 * jeu, plus les boutons Précédent, Suivant, Valider et Retour de l'interface quand ils sont ailleurs.
 * 27/11/2026, sur un PinCab dont Valider et Retour sont les MagnaSave : seul Start validait le choix.
 * Un bouton qui a déjà un rôle du jeu dans ce sélecteur le garde (jamais deux rôles pour une touche).
 */
export function playerPickerKeys(source: ButtonsSource): NavigationKeys {
  const game = navigationKeys({ buttons: source?.buttons });
  const ui = navigationKeys(source);
  const groups = Object.keys(game) as (keyof NavigationKeys)[];
  const taken = new Set(groups.flatMap((g) => game[g]));
  const result = {} as NavigationKeys;
  for (const g of groups) result[g] = [...game[g], ...ui[g].filter((k) => !taken.has(k))];
  return result;
}

/**
 * Touches de toute l'interface : navigation, puis aide-mémoire (H, F1), réglages de VPX (R) et
 * Bureau Windows (son seul bouton : Ctrl+Maj+D, raccourci du clavier, se lit à part, SHORTCUTS).
 */
export interface InterfaceKeys extends NavigationKeys {
  help: string[];
  settings: string[];
  desktop: string[];
}

/**
 * navigationKeys, plus les boutons Aide et Réglages de l'interface s'ils ont été relevés,
 * et les raccourcis H, F1 et R d'un clavier tant qu'aucun bouton de la borne ne les envoie.
 */
export function interfaceKeys(source: ButtonsSource, vertical = true): InterfaceKeys {
  const nav = navigationButtons(source);
  const own = (id: NavigationId, keyboard: string[]) => [...new Set([...(nav[id] ? [nav[id]!] : []), ...withoutButtonKeys(keyboard, source)])];
  return { ...navigationKeys(source, vertical), help: own('help', ['KeyH', 'F1']), settings: own('settings', ['KeyR']), desktop: own('desktop', []) };
}

/**
 * Touches qui changent de collection sur la roue (et de playlist dans le Juke-box) : le MagnaSave relevé,
 * s'il n'est pas déjà un bouton de l'interface ; sans MagnaSave relevé (bouton facultatif passé à l'étape
 * « Boutons »), sa touche par défaut d'un clavier (Ctrl gauche, Ctrl droit), si aucun bouton ne l'a prise.
 * Un MagnaSave relevé comme Valider ou Retour de l'interface n'en donne aucune : il reste Start ou Exit.
 */
export function collectionKeys(source: ButtonsSource, keys: InterfaceKeys = interfaceKeys(source)): { previous: string[]; next: string[] } {
  const game = buttonKeys(source?.buttons);
  const ui = [...keys.previous, ...keys.next, ...keys.confirm, ...keys.exit, ...keys.help, ...keys.settings, ...keys.desktop];
  const taken = new Set([...ui, ...Object.values(game).filter(Boolean)]);
  const own = (recorded: string | undefined, fallback: string) => (recorded && !ui.includes(recorded) ? [recorded] : !recorded && !taken.has(fallback) ? [fallback] : []);
  return { previous: own(game.leftMagna, 'ControlLeft'), next: own(game.rightMagna, 'ControlRight') };
}

/** Rôle d'un appui dans le menu des tables (la roue) et le Juke-box. */
export type MenuButton = 'help' | 'previous' | 'next' | 'confirm' | 'settings' | 'exit' | 'collection-previous' | 'collection-next';

/**
 * Le rôle d'une touche ou d'un bouton de joystick dans le menu : une seule résolution, pour la roue et
 * le Juke-box (un bouton qui fait Exit sur la roue fait Exit dans le Juke-box), dans cet ordre.
 */
export function menuButton(code: string, keys: InterfaceKeys, collections: { previous: string[]; next: string[] }): MenuButton | undefined {
  const order: [MenuButton, string[]][] = [
    ['help', keys.help],
    ['previous', keys.previous],
    ['next', keys.next],
    ['confirm', keys.confirm],
    ['settings', keys.settings],
    ['exit', keys.exit],
    ['collection-previous', collections.previous],
    ['collection-next', collections.next],
  ];
  return order.find(([, codes]) => codes.includes(code))?.[0];
}

/** Touche du clavier qui bascule entre la liste et les actions d'un écran, comme MagnaSave (convention de Windows : F6 passe d'un volet à l'autre). */
export const ZONE_KEY = 'F6';

/**
 * Touches qui basculent entre la liste de contenu d'un écran et ses actions (listzones.ts) : les
 * deux MagnaSave de la borne (relevés par l'étape « Boutons », sinon leurs touches par défaut) et
 * F6 d'un clavier, sauf celles qui sont déjà un bouton de l'interface (un flipper, Start…).
 */
export function zoneSwitchKeys(source: ButtonsSource): string[] {
  const ui = interfaceKeys(source);
  const taken = new Set([...ui.previous, ...ui.next, ...ui.confirm, ...ui.exit, ...ui.help, ...ui.settings, ...ui.desktop]);
  // Les MagnaSave tels que la roue les lit (collectionKeys) : relevés, sinon Ctrl gauche et Ctrl droit.
  // Novembre 2026 : sur une borne aux MagnaSave non relevés (Ctrl envoyés par la carte), la roue les
  // lisait, mais pas les écrans de gestion ni la pré-écoute du Juke-box.
  const magna = collectionKeys(source, ui);
  return [...new Set([...magna.previous, ...magna.next, ZONE_KEY])].filter((k) => !taken.has(k));
}

/** Cette borne a-t-elle au moins un MagnaSave libre pour la bascule des zones (autre que F6) ? Sans liste (hôte de test), oui. */
export function hasZoneMagna(zoneKeys: readonly string[] | undefined): boolean {
  return zoneKeys === undefined || zoneKeys.some((k) => k !== ZONE_KEY);
}

/**
 * Un texte d'aide en segments (« Flippers : choisir · Valider ou MagnaSave : portée suivante »), dit juste
 * pour cette borne : quand les deux MagnaSave sont Valider et Retour de l'interface (étape « Boutons de
 * l'interface »), il ne reste que F6, inutile sur un pincab (6/12/2026 : « MagnaSave : onglet suivant »
 * sur une borne dont les MagnaSave quittent l'écran). Les segments qui ne promettent que MagnaSave ou F6
 * disparaissent, et « Valider ou MagnaSave » redevient « Valider ».
 */
export function zoneGestureText(text: string, zoneKeys: readonly string[] | undefined): string {
  if (hasZoneMagna(zoneKeys)) return text;
  const own = /^(?:MagnaSave(?: (?:gauche|droit|left|right))?|F6)$/;
  return text
    .split(' · ')
    .flatMap((segment) => {
      const colon = /^(.*?)\s?:(?:\s|$)/.exec(segment);
      if (!colon) return [segment];
      const label = colon[1]!;
      const words = label.split(/\s+(ou|or)\s+/);
      const sep = words[1] ?? 'ou';
      const kept = words.filter((w, i) => i % 2 === 0 && !own.test(w));
      if (!kept.length) return [];
      return [kept.join(` ${sep} `) + segment.slice(label.length)];
    })
    .join(' · ');
}

/**
 * Touche de la pré-écoute (import du Juke-box) : le MagnaSave droit, lu comme sur la roue, tant que le
 * gauche reste là pour changer de zone. Sinon aucune : le droit garde la bascule des zones.
 */
export function listenKeys(source: ButtonsSource): string[] {
  const magna = collectionKeys(source);
  return magna.previous.length && magna.next.length ? magna.next : [];
}

/** Retire d'une liste de raccourcis (H, R…) les touches prises par un bouton de la borne, du jeu ou de l'interface. */
export function withoutButtonKeys(codes: string[], source: ButtonsSource): string[] {
  const taken = new Set([...Object.values(buttonKeys(source?.buttons)), ...Object.values(navigationButtons(source))]);
  return codes.filter((c) => !taken.has(c));
}

/**
 * Aide-mémoire « Pendant une partie » : chaque bouton affecté et sa touche. Le tilt dit aussi
 * le balancier simulé par VPX quand l'étape « Tilt » l'a choisi (`tilt`, tilt.ts).
 */
export function gameKeys(buttons: CabinetButtons | undefined, tilt?: CabinetTilt, action?: SpikeAction): [string, string][] {
  const keys = buttonKeys(buttons);
  const label = (id: ButtonId) => keyLabel(keys[id]);
  // « Z / / / Espace » ne se lit pas : avec la touche « / », les touches sont séparées par « · ».
  const list = (ids: ButtonId[]) => {
    const labels = ids.map(label);
    return labels.join(labels.some((l) => l.includes('/')) ? ' · ' : ' / ');
  };
  // VPX 10.8.1 quitte la partie dès qu'Exit est appuyé (ExitGame, InputManager.cpp). La combinaison
  // de inGameMenuButtons ouvre les réglages en partie de Cyber Pinball (dmdplace.ts) : position du
  // DMD, puis le menu de VPX.
  const rows: [string, string][] = [
    ['Flippers', list(['leftFlipper', 'rightFlipper'])],
    [t('Lanceur'), label('plunger')],
    [t('Crédit'), list(COIN_BUTTONS.filter((id) => keys[id]).length ? COIN_BUTTONS.filter((id) => keys[id]) : ['credit'])],
    ['Start', label('start')],
    [t('Quitter la partie'), label('exit')],
    [t('Position du DMD, menu de VPX'), inGameMenuButtons(keys).map(label).join(' + ')],
  ];
  // Table UnSpike : quel bouton fait le bouton d'action Stern (unspike-core.ts).
  if (action === 'magna') rows.push([t('Bouton d’action'), buttonInfo('leftMagna').label]);
  else if (action === 'lockbar' && keys.lockbar) rows.push([t('Bouton d’action'), label('lockbar')]);
  const optional = (title: string, ids: ButtonId[]) => {
    const present = ids.filter((id) => keys[id]);
    if (present.length) rows.push([title, list(present)]);
  };
  optional('MagnaSave', ['leftMagna', 'rightMagna']);
  optional('Extra Ball', ['extraBall']);
  optional('Pause', ['pause']);
  // Une seule ligne (l'aide-mémoire remplit l'écran) : le balancier (ou la touche T), la
  // nudge trop fort s'il est simulé, le slam tilt.
  const tiltWays = [
    ...(keys.tilt ? [label('tilt')] : []),
    ...(tilt?.mode === 'simulated' ? [t('nudge trop fort')] : []),
    ...(keys.slamTilt ? [t('slam tilt {key}', { key: label('slamTilt') })] : []),
  ];
  if (tiltWays.length) rows.push(['Tilt', tiltWays.join(' · ')]);
  optional(t('Nudge'), ['nudgeLeft', 'nudgeRight', 'nudgeCenter']);
  optional('Volume', ['volumeDown', 'volumeUp', 'volumeMute']);
  optional(t('Volume du jeu : porte, −, +'), ['coinDoor', 'serviceDown', 'serviceUp']);
  return rows;
}

/**
 * Les deux MagnaSave sont sur la borne : le menu de VPX suit alors la navigation de Cyber Pinball
 * (flippers : changer de ligne ; MagnaSave : régler, valider, annuler). Sans eux, les flippers
 * gardent le réglage (UILeft, UIRight) : il n'y a pas d'autre bouton pour augmenter ou valider, et
 * la ligne ne change pas.
 */
export function menuByFlippers(buttons: CabinetButtons | undefined): boolean {
  return Boolean(buttons?.leftMagna && buttons.rightMagna);
}

/** Actions de VPX d'un bouton : `vpx`, sauf les quatre du menu de VPX sur une borne sans MagnaSave. */
export function vpxActionsOf(button: ButtonInfo, buttons: CabinetButtons | undefined): readonly string[] {
  if (menuByFlippers(buttons)) return button.vpx;
  const bare: Partial<Record<ButtonId, string>> = { leftFlipper: 'UILeft', rightFlipper: 'UIRight', leftMagna: 'UIUp', rightMagna: 'UIDown' };
  const own = bare[button.id];
  if (!own) return button.vpx;
  return [...button.vpx.filter((a) => !a.startsWith('UI')), own];
}

/**
 * Aide-mémoire du réglage de l'affichage en partie (fiche > « Régler l'affichage en
 * partie ») : les boutons du menu de VPX, d'après InputManager.cpp (actions UIUp, UIDown,
 * UILeft, UIRight, puis Start, Credit1 et LaunchBall quand le menu est ouvert).
 *
 * `frontEndMenu` : le VPX corrigé de la série 14 ou plus sera en place (vpx-corrige.ts). Son menu se règle
 * alors avec les boutons du front-end (29/11/2026) : flippers pour changer de ligne, Start pour
 * valider (ouvrir une valeur, que les flippers règlent, puis la garder), Exit pour annuler ou revenir.
 * Les correspondances de VPinballX.ini ne changent pas : un VPX officiel garde le menu d'origine.
 */
export function displayKeys(buttons: CabinetButtons | undefined, frontEndMenu = false): [string, string][] {
  const keys = buttonKeys(buttons);
  const label = (id: ButtonId) => keyLabel(keys[id]);
  if (frontEndMenu) {
    return [
      [t('Changer de ligne, régler la valeur ouverte'), `${label('leftFlipper')} / ${label('rightFlipper')}`],
      [t('Valider : ouvrir la ligne, puis garder la valeur'), label('start')],
      [t('Annuler la valeur ouverte, sinon page précédente, puis fermer'), label('exit')],
      ...(menuByFlippers(keys) ? [[t('Régler directement'), `${label('leftMagna')} / ${label('rightMagna')}`] as [string, string]] : []),
      [t('Enregistrer : la disquette en haut, puis cette table ou toutes'), label('start')],
      // VPX n'allume « Enregistrer » qu'après un changement (InGameUIPage::IsModified), comme ci-dessous.
      [t('Enregistrer grisé : rien n’a changé ; Lancer le rallume'), label('plunger')],
      [t('Annuler les changements'), label(coinButton(keys))],
      [t('Valeur par défaut'), label('plunger')],
      [t('Réglages en partie, menu de VPX'), inGameMenuButtons(keys).map(label).join(' + ')],
      [t('Quitter, menu fermé'), label('exit')],
    ];
  }
  const head: [string, string][] = menuByFlippers(keys)
    ? [
        [t('Changer de ligne'), `${label('leftFlipper')} / ${label('rightFlipper')}`],
        [t('Régler, valider ou annuler'), `${label('leftMagna')} / ${label('rightMagna')}`],
      ]
    : [[t('Régler'), `${label('leftFlipper')} / ${label('rightFlipper')}`]];
  return [
    ...head,
    [t('Enregistrer : cette table ou toutes'), label('start')],
    // VPX n'allume « Enregistrer » qu'après un changement (InGameUIPage::IsModified) : après Annuler, il reste gris, et
    // Lancer (valeur par défaut) suffit à le rallumer (geste trouvé par un joueur, 17/11/2026).
    [t('Enregistrer grisé : rien n’a changé ; Lancer le rallume'), label('plunger')],
    [t('Annuler les changements'), label(coinButton(keys))],
    [t('Valeur par défaut'), label('plunger')],
    [t('Page précédente, puis fermer'), label('exit')],
    [t('Réglages en partie, menu de VPX'), inGameMenuButtons(keys).map(label).join(' + ')],
    [t('Quitter, menu fermé'), label('exit')],
  ];
}

/**
 * Boutons qui, appuyés ensemble pendant une partie, ouvrent les réglages en partie de Cyber
 * Pinball (dmdplace.ts, app/src/in-game-menu.ts) : les deux MagnaSave ; sans eux, Crédit et
 * Start. « Position du DMD » y vient en tête (place et taille du DMD, sur n'importe quel écran,
 * enregistrées pour la table) ; « Tous les réglages de VPX » ouvre ensuite le menu de VPX (action
 * InGameUI, F12 au clavier), où « Display Settings » place le fronton et le topper. Cyber
 * Pinball lit la combinaison lui-même : elle n'est plus écrite dans [Input] Mapping.InGameUI
 * (01/11/2026). Exit seul quitterait la partie : il n'entre dans aucune combinaison.
 */
export function inGameMenuButtons(keys: CabinetButtons): ButtonId[] {
  return inGameMenuChords(keys)[0]!;
}

/**
 * La combinaison des réglages en partie de cette borne, telle qu'une phrase la nomme. Écrite en dur
 * dans un texte, elle est fausse sur une partie des bornes : Crédit et Start n'ouvrent rien quand les
 * MagnaSave sont câblées, et la borne qui n'en a pas ne peut pas les presser.
 */
export function inGameMenuPhrase(buttons: CabinetButtons | undefined): string {
  return inGameMenuButtons(buttonKeys(buttons))[0] === 'leftMagna' ? t('les deux MagnaSave') : t('Crédit + Start');
}

/**
 * Toutes les combinaisons qui ouvrent les réglages en partie ; la première est celle qu'on annonce.
 * Quand les MagnaSave sont douteuses (magnasInDoubt), les deux sont acceptées et Crédit et Start
 * passe devant : annoncer des boutons que la borne n'a pas laissait le joueur sans aucun accès au
 * menu (Start et Coin « n'affichent aucune option », rapport d'un joueur, 3/12/2026).
 */
export function inGameMenuChords(keys: CabinetButtons): ButtonId[][] {
  // Sans MagnaSave : un monnayeur (le premier renseigné : Crédit 1 n'est plus obligatoire) et Start.
  const coinStart: ButtonId[] = [coinButton(keys), 'start'];
  if (!menuByFlippers(keys)) return [coinStart];
  const magnas: ButtonId[] = ['leftMagna', 'rightMagna'];
  return magnasInDoubt(keys) ? [coinStart, magnas] : [magnas];
}

/**
 * La borne n'a sans doute pas ses MagnaSave : les flippers sont sur la manette, mais une MagnaSave
 * est restée sur une touche du clavier (défaut jamais relevé, ou touche tapée au clavier pendant le
 * relevé, faute de bouton sur la borne).
 */
export function magnasInDoubt(keys: CabinetButtons): boolean {
  const joystick = (code: string | undefined) => Boolean(code?.startsWith('SDLJoy_'));
  return menuByFlippers(keys) && joystick(keys.leftFlipper) && joystick(keys.rightFlipper) && !(joystick(keys.leftMagna) && joystick(keys.rightMagna));
}

// ---------------------------------------------------------------------------
// [Input] de VPinballX.ini

export const VPX_INPUT_SECTION = 'Input';

/**
 * Actions de VPX qui ont une touche par défaut, et cette touche (scancode SDL),
 * relevées dans InputManager::CreateInputActions au commit af26b2d93. Les actions
 * sans touche (ShowRules, Custom1-4…) et les combinaisons (GenTournament = Alt & 1)
 * n'y sont pas : Cyber Pinball n'y touche jamais.
 */
export const VPX_INPUT_DEFAULTS: Readonly<Record<string, number>> = {
  LeftFlipper: 225,
  RightFlipper: 229,
  LeftStagedFlipper: 225,
  RightStagedFlipper: 229,
  LeftMagna: 224,
  RightMagna: 228,
  UIUp: 224,
  UIDown: 228,
  UILeft: 225,
  UIRight: 229,
  LaunchBall: 40,
  LeftNudge: 29,
  RightNudge: 56,
  CenterNudge: 44,
  Tilt: 23,
  Credit1: 34,
  Credit2: 33,
  Credit3: 32,
  Credit4: 35,
  Start: 30,
  ExtraBall: 5,
  Lockbar: 226,
  Pause: 19,
  PerfOverlay: 68,
  ExitGame: 41,
  InGameUI: 69,
  VolumeDown: 45,
  VolumeUp: 46,
  SlamTilt: 74,
  CoinDoor: 77,
  Reset: 60,
  Service1: 36,
  Service2: 37,
  Service3: 38,
  Service4: 39,
  Service5: 35,
  Service6: 75,
  Service7: 45,
  VRCenter: 93,
  VRUp: 96,
  VRDown: 90,
  DebugBalls: 18,
  Debugger: 7,
  ToggleStereo: 67,
};

/**
 * Actions de VPX sans touche par défaut qu'un bouton avancé peut recevoir (ShowRules) : rendues à VPX,
 * c'est-à-dire vidées, quand le bouton n'a plus de touche (vpxInputSettings, `released`).
 */
export const VPX_ACTIONS_WITHOUT_KEY: readonly string[] = ['ShowRules'];

/** Libellés de VPX des actions qu'une touche de bouton peut faire taire. */
const VPX_ACTION_LABELS: Record<string, string> = {
  get LeftStagedFlipper() { return t('Flipper gauche en deux temps'); },
  get RightStagedFlipper() { return t('Flipper droit en deux temps'); },
  get UIUp() { return t('Menu de VPX : ligne précédente'); },
  get UIDown() { return t('Menu de VPX : ligne suivante'); },
  get UILeft() { return t('Menu de VPX : diminuer ou annuler'); },
  get UIRight() { return t('Menu de VPX : augmenter ou valider'); },
  get Credit1() { return t('Crédit'); },
  get Credit2() { return t('Monnayeur 2'); },
  get Credit3() { return t('Monnayeur 3'); },
  get Credit4() { return t('Monnayeur 4'); },
  get Lockbar() { return t('Bouton de la lockbar'); },
  get PerfOverlay() { return t('Statistiques d’affichage'); },
  get InGameUI() { return t('Menu de VPX'); },
  SlamTilt: 'Slam Tilt',
  get CoinDoor() { return t('Porte du monnayeur'); },
  Reset: 'Reset',
  get VRCenter() { return t('Recentrer la VR'); },
  get VRUp() { return t('Monter la vue VR'); },
  get VRDown() { return t('Descendre la vue VR'); },
  get DebugBalls() { return t('Billes de débogage'); },
  get Debugger() { return t('Débogueur'); },
  get ToggleStereo() { return t('Mode stéréo'); },
};

export function vpxActionLabel(action: string): string {
  const service = /^Service(\d)$/.exec(action);
  if (service) return `Service ${service[1]}`;
  return VPX_ACTION_LABELS[action] ?? BUTTONS.find((b) => b.vpx[0] === action)?.label ?? action;
}

export function mappingKey(action: string): string {
  return `Mapping.${action}`;
}

/** Une alternative d'une valeur Mapping.* : une ou plusieurs entrées « périphérique;élément[;seuil] ». */
type Alternative = string[];

/** Découpe une valeur Mapping.* comme InputAction::SetMapping : « | » puis « & ». */
export function parseMapping(value: string): Alternative[] {
  return value
    .split('|')
    .map((alt) => alt.split('&').map((part) => part.trim()).filter(Boolean))
    .filter((alt) => alt.length > 0);
}

/** Écrit une valeur comme InputAction::GetMappingString : « a | b », « a & b ». */
export function formatMapping(alternatives: Alternative[]): string {
  return alternatives.map((alt) => alt.join(' & ')).join(' | ');
}

const KEY_TOKEN = /^Key;(\d+)$/;

/** Scancode d'une alternative faite d'une seule touche du clavier ; undefined sinon (manette, combinaison). */
function singleKey(alt: Alternative): number | undefined {
  const m = alt.length === 1 ? KEY_TOKEN.exec(alt[0]!) : null;
  return m ? Number(m[1]) : undefined;
}

/** Touche qui ne correspond à aucune touche réelle : VPX n'a pas d'autre moyen de « ne rien affecter ». */
export const NO_KEY = 0;

/**
 * Remplace les touches seules du clavier d'une valeur Mapping.* par `keys`, à la
 * place de la première, en gardant le reste : boutons de manette et combinaisons
 * affectés dans VPX. Une valeur qui resterait vide reçoit NO_KEY, puisque VPX
 * lirait une valeur vide comme sa touche par défaut.
 */
export function withKeyboardKeys(current: string, keys: number[]): string {
  const alternatives = parseMapping(current);
  const result: Alternative[] = [];
  let placed = false;
  const place = () => {
    if (placed) return;
    placed = true;
    for (const k of keys) result.push([`Key;${k}`]);
  };
  for (const alt of alternatives) {
    if (singleKey(alt) !== undefined) place();
    else result.push(alt);
  }
  if (!placed) {
    const others = result.splice(0);
    place();
    result.push(...others);
  }
  return formatMapping(result.length ? result : [[`Key;${NO_KEY}`]]);
}

/** Une entrée « périphérique;élément » comparable : VPX réécrit les seuils avec six décimales. */
function comparableEntry(token: string): string {
  const joy = joystickButton(token);
  if (!joy) return token;
  // Un seuil nul, dans le sens normal, est entièrement omis par VPX.
  const axis = joy.button >= 0x200 ? (joy.axis ?? { threshold: 0, reversed: false }) : undefined;
  return joystickCode(joy.device, joy.button, axis);
}

/** La valeur Mapping.* donne-t-elle à l'action ce bouton de la borne (touche ou joystick), seul ? */
export function mappingHasButton(value: string | undefined, code: string): boolean {
  const scancode = sdlScancode(code);
  const wanted = joystickButton(code) ? comparableEntry(code) : scancode === undefined ? undefined : `Key;${scancode}`;
  return wanted !== undefined && parseMapping(value ?? '').some((alt) => alt.length === 1 && comparableEntry(alt[0]!) === wanted);
}

/**
 * Valeur Mapping.* d'une action d'un bouton de la borne : les touches seules du clavier
 * remplacées par `keys` (withKeyboardKeys), le bouton de joystick `joystick` en tête. Les
 * boutons de joystick écrits la dernière fois (`before`) sont retirés, pour qu'un relevé
 * changé ne laisse pas l'ancien ; ceux ajoutés dans VPX sont gardés.
 */
export function withButtonMapping(current: string, keys: number[], joystick?: string, before?: string): string {
  const identity = comparableEntry;
  const stale = new Set(parseMapping(before ?? '').filter((alt) => alt.length === 1 && joystickButton(alt[0]!)).map((alt) => identity(alt[0]!)));
  if (joystick) stale.add(identity(joystick));
  const kept = parseMapping(current).filter((alt) => !(alt.length === 1 && stale.has(identity(alt[0]!))));
  if (!joystick) return withKeyboardKeys(formatMapping(kept), keys);
  // Le joystick suffit : pas de « Key;0 » quand aucune touche du clavier ne reste.
  const rest = keys.length ? parseMapping(withKeyboardKeys(formatMapping(kept), keys)) : kept.filter((alt) => singleKey(alt) === undefined);
  return formatMapping([[joystick], ...rest]);
}

/** Touches seules du clavier d'une valeur Mapping.* (la touche par défaut de VPX si la valeur est vide). */
export function keyboardKeys(value: string | undefined, action: string): number[] {
  const text = value?.trim() ? value : VPX_INPUT_DEFAULTS[action] !== undefined ? `Key;${VPX_INPUT_DEFAULTS[action]}` : '';
  return parseMapping(text)
    .map(singleKey)
    .filter((k): k is number => k !== undefined && k !== NO_KEY);
}

/** Une action de VPX dont la touche est désormais celle d'un bouton de la borne. */
export interface SilencedAction {
  action: string;
  label: string;
  scancode: number;
  button: ButtonId;
}

export interface VpxInputPlan {
  /** Clés [Input] gérées et leur valeur. */
  settings: VpxSetting[];
  /** Actions de VPX privées d'une touche reprise par un bouton. */
  silenced: SilencedAction[];
  /**
   * Clés écrites la dernière fois mais qui ne sont plus gérées (une touche rendue
   * à l'action), laissées telles quelles par l'utilisateur : remises à la valeur
   * par défaut de VPX.
   */
  released: VpxSetting[];
}

/**
 * Section [Input] pour les boutons de la borne :
 * - chaque action d'un bouton reçoit sa touche (la touche par défaut de VPX pour
 *   un bouton facultatif passé), à la place des touches du clavier de la valeur
 *   actuelle ; les boutons de manette affectés dans VPX sont gardés ;
 * - une autre action de VPX dont la touche est celle d'un bouton la perd : sinon,
 *   un bouton Extra Ball sur D ouvrirait aussi le débogueur. Les doublons voulus
 *   par VPX restent (Volume − et Service 7 partagent - par défaut) ;
 * - `written` (mémoire des valeurs écrites, « Input.Mapping.X » -> valeur) rend
 *   leur touche par défaut aux actions qui n'ont plus de conflit.
 */
export function vpxInputSettings(buttons: CabinetButtons, doc: IniDocument, written: Record<string, string> = {}): VpxInputPlan {
  const settings: VpxSetting[] = [];
  const silenced: SilencedAction[] = [];
  const released: VpxSetting[] = [];
  // `drop` : un bouton de joystick à retirer, en plus de ceux écrits la dernière fois.
  const put = (action: string, keys: number[], joystick?: string, drop?: string) => {
    // Une valeur vide vaut la touche par défaut de VPX : elle est remplacée, rien à garder.
    const key = mappingKey(action);
    const current = doc.get(VPX_INPUT_SECTION, key) ?? '';
    const before = [written[`${VPX_INPUT_SECTION}.${key}`], drop].filter(Boolean).join(' | ');
    settings.push({ section: VPX_INPUT_SECTION, key, value: withButtonMapping(current, keys, joystick, before) });
  };

  // Scancode -> bouton qui le tient.
  const taken = new Map<number, ButtonInfo>();
  for (const b of BUTTONS) {
    const code = buttons[b.id];
    const scancode = code === undefined ? undefined : sdlScancode(code);
    if (scancode !== undefined) taken.set(scancode, b);
  }
  // Doublon voulu par VPX : la même touche par défaut, laissée par défaut sur le bouton.
  const intended = (action: string, scancode: number) => {
    const holder = taken.get(scancode)!;
    return VPX_INPUT_DEFAULTS[action] === scancode && holder.default !== undefined && sdlScancode(holder.default) === scancode;
  };
  const free = (action: string, keys: number[], owner?: ButtonId) => {
    const kept: number[] = [];
    for (const k of keys) {
      const holder = taken.get(k);
      if (!holder || holder.id === owner || intended(action, k)) kept.push(k);
      else silenced.push({ action, label: vpxActionLabel(action), scancode: k, button: holder.id });
    }
    return kept;
  };

  const driven = new Set<string>();
  for (const b of BUTTONS) {
    const code = buttons[b.id];
    const scancode = code === undefined ? undefined : sdlScancode(code);
    // Bouton de joystick : la touche du clavier de VPX reste aussi, sauf si un autre bouton l'a prise.
    const joystick = code !== undefined && joystickButton(code) ? code : undefined;
    // Bouton avancé sans touche : son action reste telle quelle (la touche de VPX, ou aucune), traitée plus bas.
    if (b.advanced && code === undefined && !b.noKeyWhenUnset) continue;
    for (const action of vpxActionsOf(b, buttons)) {
      driven.add(action);
      if (b.headsetOnly) {
        put(action, [], undefined, joystick);
        continue;
      }
      // Touche de secours au clavier : celle du bouton par défaut (le flipper reste sur Maj, même pour
      // UIUp), pas celle de VPX pour l'action, qui croise flippers et MagnaSave dans son menu.
      const fallback = b.noKeyWhenUnset && code === undefined ? undefined : (b.default ? sdlScancode(b.default) : undefined) ?? VPX_INPUT_DEFAULTS[action];
      put(action, scancode !== undefined ? [scancode] : fallback === undefined ? [] : free(action, [fallback]), joystick);
    }
  }

  // Volume − et Volume + de VPX : sans touche, les boutons de la borne règlent le son de Windows.
  settings.push(...vpxVolumeSettings(doc, written));
  for (const action of VPX_VOLUME_ACTIONS) driven.add(action);

  for (const action of [...Object.keys(VPX_INPUT_DEFAULTS), ...VPX_ACTIONS_WITHOUT_KEY]) {
    if (driven.has(action)) continue;
    const key = mappingKey(action);
    const current = doc.get(VPX_INPUT_SECTION, key);
    // Une valeur écrite par Cyber Pinball et restée telle quelle part de la touche de VPX.
    const before = written[`${VPX_INPUT_SECTION}.${key}`];
    const ours = before !== undefined && current === before;
    const keys = keyboardKeys(ours ? undefined : current, action);
    const kept = free(action, keys);
    if (action === IN_GAME_MENU) {
      settings.push(inGameMenuSetting(buttons, doc, written, kept));
      continue;
    }
    if (kept.length < keys.length) put(action, kept);
    // Plus de conflit : la touche de VPX revient.
    else if (ours) released.push({ section: VPX_INPUT_SECTION, key, value: '' });
  }
  return { settings, silenced, released };
}

/** Action de VPX qui ouvre son menu pendant une partie. */
const IN_GAME_MENU = 'InGameUI';

/**
 * Actions de VPX que Cyber Pinball tient lui-même : VolumeDown et VolumeUp ne bougent que le mixage
 * de VPX, de 1 % par appui (InputManager.cpp, 10.8.1), sans effet audible ; les boutons de volume de
 * la borne règlent le son de Windows (cabinetvolume.ts). Elles n'ont plus de touche du clavier
 * (sinon - et = régleraient aussi VPX, qui montrerait un autre volume), avec ou sans étape « Boutons ».
 */
export const VPX_VOLUME_ACTIONS: readonly string[] = ['VolumeDown', 'VolumeUp'];

/**
 * [Input] Mapping.VolumeDown et Mapping.VolumeUp : ni touche seule du clavier, ni bouton de joystick
 * écrit la dernière fois (`written`) ; manettes et combinaisons ajoutées dans VPX sont gardées.
 */
export function vpxVolumeSettings(doc: IniDocument, written: Record<string, string> = {}): VpxSetting[] {
  return VPX_VOLUME_ACTIONS.map((action) => {
    const key = mappingKey(action);
    return { section: VPX_INPUT_SECTION, key, value: withButtonMapping(doc.get(VPX_INPUT_SECTION, key) ?? '', [], undefined, written[`${VPX_INPUT_SECTION}.${key}`]) };
  });
}

/**
 * Valeur de [Input] Mapping.InGameUI : ses touches seules du clavier (F12, sauf si un
 * bouton l'a prise). La combinaison des boutons de inGameMenuButtons n'y est plus : Cyber
 * Pinball la lit lui-même et ouvre ses réglages en partie, d'où « Tous les réglages de VPX »
 * mène au menu de VPX par sa touche. Celle des boutons d'aujourd'hui, et toute combinaison
 * écrite la dernière fois (`before`), sont retirées ; manettes et combinaisons ajoutées dans
 * VPX sont gardées.
 */
function inGameMenuMapping(buttons: CabinetButtons, current: string, before: string | undefined, keys: number[]): string {
  const combos = inGameMenuChords(buttons).map((ids) => formatMapping([ids.map((id) => mappingToken(buttons[id]!))]));
  const stale = new Set([...combos, ...parseMapping(before ?? '').filter((alt) => alt.length > 1).map((alt) => formatMapping([alt]))]);
  const others = parseMapping(current).filter((alt) => !stale.has(formatMapping([alt])));
  const base = parseMapping(withKeyboardKeys(formatMapping(others), keys)).filter((alt) => singleKey(alt) !== NO_KEY);
  return formatMapping(base);
}

/**
 * Touches du clavier (KeyboardEvent.code) qui ouvrent le menu de VPX d'après [Input]
 * Mapping.InGameUI (F12 quand la clé est vide) : « Tous les réglages de VPX » en appuie une
 * pour VPX. Vide : aucune touche seule ne l'ouvre.
 */
export function vpxMenuKeys(doc: IniDocument): string[] {
  return keyboardKeys(doc.get(VPX_INPUT_SECTION, mappingKey(IN_GAME_MENU)), IN_GAME_MENU)
    .map(codeOfScancode)
    .filter((c): c is string => Boolean(c));
}

/** Action du VPX corrigé (série 21) qui ouvre directement la page Point Of View. */
export const VPX_POV_ACTION = 'ShowPOV';

/** Touche de cette action quand [Input] n'en dit rien : aucun clavier ni encodeur de borne ne l'a. */
export const VPX_POV_DEFAULT_KEY = 'F24';

/**
 * Touches du clavier (KeyboardEvent.code) qui ouvrent la page Point Of View du VPX corrigé d'après
 * [Input] Mapping.ShowPOV (F24 quand la clé est vide) : « Cadrage de cette table » en appuie une
 * pour VPX. Vide : la clé a été vidée ou n'a que des boutons de manette.
 */
export function vpxPovKeys(doc: IniDocument): string[] {
  const value = doc.get(VPX_INPUT_SECTION, mappingKey(VPX_POV_ACTION));
  if (!value?.trim()) return [VPX_POV_DEFAULT_KEY];
  return parseMapping(value)
    .map(singleKey)
    .filter((k): k is number => k !== undefined && k !== NO_KEY)
    .map(codeOfScancode)
    .filter((c): c is string => Boolean(c));
}

/**
 * Code de touche virtuelle de Windows d'une touche (KeyboardEvent.code), pour la lire pendant une
 * partie (GetAsyncKeyState) ou l'appuyer pour VPX (keybd_event). Les lettres et la ponctuation
 * suivent la disposition du clavier (une borne a des encodeurs : Maj, Ctrl, chiffres, F1-F24
 * ne changent pas). undefined : touche sans code connu.
 */
export function windowsVk(code: string): number | undefined {
  const letter = /^Key([A-Z])$/.exec(code)?.[1];
  if (letter) return letter.charCodeAt(0);
  const digit = /^Digit(\d)$/.exec(code)?.[1];
  if (digit) return 0x30 + Number(digit);
  const pad = /^Numpad(\d)$/.exec(code)?.[1];
  if (pad) return 0x60 + Number(pad);
  const fn = /^F(\d{1,2})$/.exec(code)?.[1];
  if (fn && Number(fn) >= 1 && Number(fn) <= 24) return 0x6f + Number(fn);
  return WINDOWS_VK[code];
}

const WINDOWS_VK: Readonly<Record<string, number>> = {
  Backspace: 0x08,
  Tab: 0x09,
  Enter: 0x0d,
  NumpadEnter: 0x0d,
  Pause: 0x13,
  CapsLock: 0x14,
  Escape: 0x1b,
  Space: 0x20,
  PageUp: 0x21,
  PageDown: 0x22,
  End: 0x23,
  Home: 0x24,
  ArrowLeft: 0x25,
  ArrowUp: 0x26,
  ArrowRight: 0x27,
  ArrowDown: 0x28,
  Insert: 0x2d,
  Delete: 0x2e,
  MetaLeft: 0x5b,
  MetaRight: 0x5c,
  ContextMenu: 0x5d,
  NumpadMultiply: 0x6a,
  NumpadAdd: 0x6b,
  NumpadSubtract: 0x6d,
  NumpadDecimal: 0x6e,
  NumpadDivide: 0x6f,
  NumLock: 0x90,
  ScrollLock: 0x91,
  ShiftLeft: 0xa0,
  ShiftRight: 0xa1,
  ControlLeft: 0xa2,
  ControlRight: 0xa3,
  AltLeft: 0xa4,
  AltRight: 0xa5,
  AudioVolumeMute: 0xad,
  AudioVolumeDown: 0xae,
  AudioVolumeUp: 0xaf,
  Semicolon: 0xba,
  Equal: 0xbb,
  Comma: 0xbc,
  Minus: 0xbd,
  Period: 0xbe,
  Slash: 0xbf,
  Backquote: 0xc0,
  BracketLeft: 0xdb,
  Backslash: 0xdc,
  BracketRight: 0xdd,
  Quote: 0xde,
  IntlBackslash: 0xe2,
};

/**
 * [Input] Mapping.InGameUI pour ces boutons. Sans étape « Boutons », c'est la seule clé de
 * [Input] que Cyber Pinball écrit, avec les touches par défaut des encodeurs : régler
 * l'affichage en partie ne doit pas attendre le relevé des boutons (octobre 2026, borne
 * sans relevé : la combinaison n'était jamais écrite). `keys` : touches seules du clavier
 * gardées (F12, sauf si un bouton l'a prise) ; par défaut, celles de la valeur actuelle.
 */
export function inGameMenuSetting(buttons: CabinetButtons, doc: IniDocument, written: Record<string, string> = {}, keys?: number[]): VpxSetting {
  const key = mappingKey(IN_GAME_MENU);
  const current = doc.get(VPX_INPUT_SECTION, key);
  const before = written[`${VPX_INPUT_SECTION}.${key}`];
  const ours = before !== undefined && current === before;
  const kept = keys ?? keyboardKeys(ours ? undefined : current, IN_GAME_MENU);
  return { section: VPX_INPUT_SECTION, key, value: inGameMenuMapping(buttons, current ?? '', before, kept) };
}

/** Clés [Input] que Cyber Pinball écrit pour ces boutons, hors actions privées de leur touche (qui varient avec le fichier). */
export function vpxInputOwnedKeys(): string[] {
  return [...BUTTONS.flatMap((b) => b.vpx.map(mappingKey)), ...VPX_VOLUME_ACTIONS.map(mappingKey), mappingKey(IN_GAME_MENU)];
}

/** Texte d'une valeur Mapping.* pour l'écran : « Maj gauche », « Maj gauche ou bouton de manette ». */
export function describeMapping(value: string | undefined, action: string): string {
  const text = value?.trim() ? value : VPX_INPUT_DEFAULTS[action] !== undefined ? `Key;${VPX_INPUT_DEFAULTS[action]}` : '';
  const parts = parseMapping(text).map((alt) => {
    const key = singleKey(alt);
    if (key === NO_KEY) return t('aucune touche');
    if (key !== undefined) return keyLabel(codeOfScancode(key) ?? `scancode ${key}`);
    if (alt.length === 1 && joystickButton(alt[0]!)) return keyLabel(alt[0]);
    if (alt.every((p) => KEY_TOKEN.test(p))) return alt.map((p) => keyLabel(codeOfScancode(Number(KEY_TOKEN.exec(p)![1])))).join(' + ');
    return alt.some((p) => p.startsWith('SDLJoy_')) ? t('bouton de manette') : alt.join(' + ');
  });
  return parts.length ? formatList(parts, 'or') : t('aucune touche');
}
