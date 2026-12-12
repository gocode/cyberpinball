// Saisie d'une clé d'invitation (Catalogue des créateurs) au clavier à l'écran : ses touches sont les
// seuls signes d'une clé, sans O, 0, I ni 1 ; « CPCAT » et les tirets se posent tout seuls. Le clavier
// du PC, le collage et le téléphone passent par le même nettoyage (inviteKeySigns). Une clé incomplète
// ne se valide pas : l'écran dit ce qu'il manque.

import { CATALOG_ALPHABET, INVITE_LENGTH, inviteKeySigns, inviteKeyText, t, tn } from '@cyberpinball/core';

/** Touches du clavier à l'écran ; celles de commande sont des identifiants, affichés par codeKeyLabel. */
export const CODE_KEYS = [...CATALOG_ALPHABET, 'Effacer', 'OK', 'Annuler']; // i18n-ignore : identifiants des touches
/** Au-delà, un texte collé sans « CPCAT » n'est pas une clé : il est laissé de côté. */
const PASTE_MAX = 30;

/** `value` : les signes tapés, sans « CPCAT » ni tirets ; `missing` : validée trop tôt. */
export interface CodeEditor {
  kind: 'code';
  label: string;
  value: string;
  cursor: number;
  typed: boolean;
  missing?: boolean;
  /** Récupération d'un compte : un code (sans « CPCAT ») ou la clé rendue, les mêmes seize signes. */
  recovery?: boolean;
}

export function newCodeEditor(label: string, value = '', recovery = false): CodeEditor {
  return { kind: 'code', label, value: inviteKeySigns(value), cursor: 0, typed: false, ...(recovery ? { recovery } : {}) };
}

/** La saisie telle qu'elle s'affiche : avec « CPCAT » pour une clé d'invitation, les groupes seuls pour une récupération. */
export const codeText = (e: CodeEditor, signs = e.value): string => (e.recovery ? (signs.match(/.{1,4}/g)?.join('-') ?? '') : inviteKeyText(signs));

export const codeComplete = (e: CodeEditor): boolean => e.value.length === INVITE_LENGTH;

/** Clé complète, d'où qu'elle vienne : le curseur va sur OK, il ne reste qu'à valider. */
function aimAtOk(e: CodeEditor): void {
  if (codeComplete(e)) e.cursor = CODE_KEYS.indexOf('OK');
}

/** Ce caractère du clavier est un signe de clé ; le 1 de Start, jamais, reste donc un bouton. */
export const isCodeSign = (char: string | undefined): char is string => char !== undefined && char.length === 1 && inviteKeySigns(char).length === 1;

/** Un signe tapé, ou un texte collé : une clé entière remplace ce qui est là, un morceau s'y ajoute. */
export function codeInsert(e: CodeEditor, text: string): void {
  if (text.length > PASTE_MAX && !/CPCAT/i.test(text)) return;
  const signs = inviteKeySigns(text);
  e.value = signs.length === INVITE_LENGTH ? signs : inviteKeySigns(e.value + signs);
  e.missing = false;
  aimAtOk(e);
}

export function codeErase(e: CodeEditor): void {
  e.value = e.value.slice(0, -1);
  e.missing = false;
}

/** Le téléphone renvoie tout son champ : il remplace la saisie. */
export function codeSet(e: CodeEditor, text: string): void {
  e.value = inviteKeySigns(text);
  e.missing = false;
  aimAtOk(e);
}

/** Touche du clavier à l'écran ; rend ce qu'il reste à faire à la saisie. */
export function codePress(e: CodeEditor, index: number): 'ok' | 'cancel' | undefined {
  const key = CODE_KEYS[index];
  if (key === undefined) return undefined;
  e.cursor = index;
  if (key === 'OK') return 'ok';
  if (key === 'Annuler') return 'cancel'; // i18n-ignore : identifiant de touche
  if (key === 'Effacer') codeErase(e);
  else codeInsert(e, key);
  return undefined;
}

export function viewCodeEditor(e: CodeEditor, keyLabel: (key: string) => string) {
  const shown = codeText(e);
  const left = INVITE_LENGTH - e.value.length;
  // Les places à remplir, en points, après le point d'insertion : la longueur attendue se voit.
  const after = codeText(e, '·'.repeat(INVITE_LENGTH)).slice(shown.length);
  return {
    kind: e.kind,
    label: e.label,
    keys: CODE_KEYS.map((k) => (k.length === 1 ? k : keyLabel(k))),
    cursor: e.cursor,
    value: shown,
    after,
    /** L'aide, en gris ; l'orange est réservé à ce qui manque. */
    hint: !(e.missing && left),
    warning: e.missing && left ? tn(left, 'Il manque {n} caractère', 'Il manque {n} caractères') : e.recovery ? t('4 groupes de 4 caractères, sans O ni 0, sans I ni 1') : t('Elle t’a été envoyée par Cyber Pinball · 4 groupes de 4 caractères, sans O ni 0, sans I ni 1'),
  };
}
