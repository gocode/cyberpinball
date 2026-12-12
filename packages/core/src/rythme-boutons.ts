// Boutons de Diapason, le jeu de rythme (12/12/2026) : chaque couloir se joue au bouton que le joueur
// choisit, comme les boutons des autres jeux (jeux-commandes.ts). Sans réglage, les couloirs suivent les
// boutons de la borne : MagnaSave, flippers, Start et lanceur.
//
// Un bouton choisi est gardé par son rôle sur la borne (« volumeUp ») quand il en a un, sinon par son
// code : des boutons relevés à nouveau dans l'assistant ne laissent pas un couloir muet.
//
// Exit n'est pas réglable : il met en pause et abandonne, il reste ce qu'il est partout.

import { buttonNameOf } from './button-names';
import { buttonInfo, buttonKeys, BUTTONS, keyLabel, type ButtonsSource } from './buttons';
import { t } from './i18n';
import type { ButtonId } from './model';

/** Rôles réglables, de gauche à droite sur la piste (rythme-analyse.js, COULOIRS), puis le nudge. */
export const RHYTHM_ROLES = ['start', 'magnaG', 'flipG', 'flipD', 'magnaD', 'lancer', 'nudge'] as const;
export type RhythmRole = (typeof RHYTHM_ROLES)[number];

/** Par rôle, le bouton choisi : un bouton de la borne (ButtonId) ou le code d'une touche ; absent : celui prévu. */
export type RhythmButtons = Partial<Record<RhythmRole, string>>;

/** Boutons de la borne prévus pour chaque rôle ; le premier est aussi le nom du rôle pour la page du jeu (rythme-commun.js, BOUTONS). */
export const RHYTHM_DEFAULTS: Readonly<Record<RhythmRole, readonly ButtonId[]>> = {
  start: ['start'],
  magnaG: ['leftMagna'],
  flipG: ['leftFlipper'],
  flipD: ['rightFlipper'],
  magnaD: ['rightMagna'],
  lancer: ['plunger'],
  nudge: ['nudgeLeft', 'nudgeRight', 'nudgeCenter'],
};

/** Nom d'un rôle à l'écran des réglages : la couleur du couloir (rythme-commun.js, COULEURS) et sa place. */
export function rhythmRoleLabel(role: RhythmRole): string {
  switch (role) {
    case 'start':
      return t('Couloir blanc, tout à gauche');
    case 'magnaG':
      return t('Couloir violet, à gauche');
    case 'flipG':
      return t('Couloir vert, au centre');
    case 'flipD':
      return t('Couloir turquoise, au centre');
    case 'magnaD':
      return t('Couloir bleu, à droite');
    case 'lancer':
      return t('Couloir rose, tout à droite');
    case 'nudge':
      return t('Nudge');
  }
}

/** Quand ce rôle sert, s'il ne sert pas à tous les niveaux. */
export function rhythmRoleNote(role: RhythmRole): string | undefined {
  if (role === 'start') return t('En Difficile et Virtuose');
  if (role === 'lancer') return t('En Difficile et Virtuose ; avant, il lance l’Envolée');
  if (role === 'nudge') return t('Lance l’Envolée ; des notes en Virtuose');
  return undefined;
}

/** Réglage lu d'un fichier : les rôles connus, avec une valeur utilisable. */
export function parseRhythmButtons(raw: unknown): RhythmButtons | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: RhythmButtons = {};
  for (const role of RHYTHM_ROLES) {
    const value = r[role];
    if (typeof value === 'string' && value && value.length <= 100) out[role] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

const isButtonId = (value: string): value is ButtonId => BUTTONS.some((b) => b.id === value);

/** Codes (touches ou boutons de joystick) de chaque rôle sur la borne `source`. Un code ne sert qu'à un rôle, celui d'Exit à aucun. */
export function rhythmLayout(source: ButtonsSource, chosen: RhythmButtons = {}): Record<RhythmRole, string[]> {
  const cabinet = buttonKeys(source?.buttons);
  const used = new Set<string>(cabinet.exit ? [cabinet.exit] : []);
  const take = (code: string | undefined): string[] => {
    if (!code || used.has(code)) return [];
    used.add(code);
    return [code];
  };
  const own = {} as Record<RhythmRole, string[]>;
  for (const role of RHYTHM_ROLES) {
    const value = chosen[role];
    own[role] = value ? take(isButtonId(value) ? cabinet[value] : value) : [];
  }
  for (const role of RHYTHM_ROLES) if (!own[role].length) own[role] = RHYTHM_DEFAULTS[role].flatMap((id) => take(cabinet[id]));
  return own;
}

/**
 * Donne le bouton `code` à `role`. Un bouton qui servait à un autre rôle n'est jamais refusé : les deux
 * échangent, comme dans les autres jeux (assignGameKey) ; sans rien à échanger, l'autre rôle reprend son
 * bouton prévu s'il est libre, sinon il n'en a plus. `undefined` : plus rien de réglé.
 */
export function assignRhythmButton(source: ButtonsSource, chosen: RhythmButtons | undefined, role: RhythmRole, code: string): RhythmButtons | undefined {
  const cabinet = buttonKeys(source?.buttons);
  const layout = rhythmLayout(source, chosen);
  if (layout[role].includes(code)) return chosen;
  const stored = (c: string): string => BUTTONS.find((b) => cabinet[b.id] === c)?.id ?? c;
  const next: RhythmButtons = { ...chosen, [role]: stored(code) };
  const holder = RHYTHM_ROLES.find((r) => r !== role && layout[r].includes(code));
  if (holder && layout[holder].length === 1) {
    const given = layout[role][0];
    if (given) next[holder] = stored(given);
    else delete next[holder];
  }
  // Revenu aux boutons prévus : rien n'est gardé, l'écran le dit.
  return RHYTHM_ROLES.every((r) => rhythmLayout(source, next)[r].join() === rhythmLayout(source)[r].join()) ? undefined : next;
}

/** Nom d'un bouton : celui que le joueur lui a donné, son rôle sur la borne, sinon son numéro ou sa touche. */
export function rhythmCodeLabel(source: ButtonsSource, code: string): string {
  const cabinet = buttonKeys(source?.buttons);
  const id = BUTTONS.find((b) => cabinet[b.id] === code)?.id;
  return buttonNameOf(code) ?? (id ? buttonInfo(id).label : keyLabel(code));
}

/** Les boutons d'un rôle, pour l'écran des réglages ; vide : aucun. */
export function rhythmButtonText(source: ButtonsSource, codes: readonly string[]): string {
  return codes.map((code) => rhythmCodeLabel(source, code)).join(', ');
}

/** Ce que la page du jeu reçoit : code → bouton (RHYTHM_DEFAULTS), et le nom des boutons qui ne sont plus ceux prévus. */
export function rhythmPageButtons(source: ButtonsSource, chosen?: RhythmButtons): { boutons: Record<string, ButtonId>; noms: Partial<Record<RhythmRole, string>> } {
  const cabinet = buttonKeys(source?.buttons);
  const layout = rhythmLayout(source, chosen);
  const planned = rhythmLayout(source);
  const boutons: Record<string, ButtonId> = {};
  const noms: Partial<Record<RhythmRole, string>> = {};
  for (const role of RHYTHM_ROLES) {
    const same = layout[role].join() === planned[role].join();
    layout[role].forEach((code, i) => (boutons[code] = (same ? RHYTHM_DEFAULTS[role].find((id) => cabinet[id] === code) : undefined) ?? RHYTHM_DEFAULTS[role][i] ?? RHYTHM_DEFAULTS[role][0]!));
    if (!same && layout[role][0]) noms[role] = rhythmCodeLabel(source, layout[role][0]);
  }
  if (cabinet.exit) boutons[cabinet.exit] = 'exit';
  return { boutons, noms };
}
