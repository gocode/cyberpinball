// Registre de VPX 10 emprunté le temps d'une partie (HKCU\Software\Visual Pinball\VP10\Player).
//
// VPX 10.6 et 10.7 gardent leurs réglages (écran de jeu, sorties du son) dans le registre, une clé par compte
// Windows : celle de la copie gérée par Cyber Pinball est aussi celle de tous les VPX 10 du PC, dont celui d'une
// autre installation (PinUP Popper, PinballX). 29/11/2026 : les numéros de sortie du son y étaient écrits avant
// chaque partie et jamais rendus ; le VPX de Popper jouait ses bruits mécaniques sur la sortie de la borne (deux
// joueurs, début décembre). Règle : ce registre s'emprunte, il ne se change pas.
//   1. avant d'écrire une valeur, sa valeur d'origine (ou son absence) est notée dans un témoin ;
//   2. à la fin de la partie, chaque valeur est rendue, mais seulement si elle est encore celle qu'on a écrite
//      (le joueur l'a peut-être changée entre-temps : on ne défait que ce qu'on a fait) ;
//   3. au démarrage suivant, un témoin resté (arrêt brutal, coupure) est rendu de la même façon.
// Ici, seulement la partie pure : le témoin et le plan de restitution. app/src/registre-emprunt.ts touche au registre.

import type { RegistryValues } from './vpx-gere';

/** Une valeur empruntée : ce qu'elle valait (undefined : absente) et ce qu'on y a écrit. */
export interface LoanEntry {
  name: string;
  before: number | undefined;
  written: number;
}

export interface LoanWitness {
  key: string;
  entries: LoanEntry[];
}

/** Ce qu'il faut faire d'une valeur empruntée à la fin de la partie. */
export type LoanReturn =
  | { name: string; op: 'set'; from: number; value: number }
  | { name: string; op: 'delete'; from: number }
  | { name: string; op: 'keep'; now: number | string | undefined };

const valueOf = (values: RegistryValues, name: string): number | string | undefined => values[Object.keys(values).find((k) => k.toLowerCase() === name.toLowerCase()) ?? ''];

/**
 * La restitution : une valeur encore égale à celle écrite retrouve son origine (ou disparaît si elle était absente) ;
 * toute autre valeur a été changée par quelqu'un d'autre pendant la partie et reste telle quelle.
 */
export function planLoanReturn(current: RegistryValues, witness: LoanWitness): LoanReturn[] {
  return witness.entries.map((entry): LoanReturn => {
    const now = valueOf(current, entry.name);
    if (now !== entry.written) return { name: entry.name, op: 'keep', now };
    return entry.before === undefined ? { name: entry.name, op: 'delete', from: entry.written } : { name: entry.name, op: 'set', from: entry.written, value: entry.before };
  });
}

/** Le témoin tel qu'il s'écrit (`before` absent = null). */
export function loanWitnessText(witness: LoanWitness): string {
  return JSON.stringify({ key: witness.key, entries: witness.entries.map((e) => ({ name: e.name, before: e.before ?? null, written: e.written })) }, null, 2);
}

/** Le témoin relu ; undefined s'il est illisible ou d'une autre forme (il n'est alors pas rendu). */
export function parseLoanWitness(text: string): LoanWitness | undefined {
  try {
    const raw = JSON.parse(text) as { key?: unknown; entries?: unknown };
    if (typeof raw.key !== 'string' || !Array.isArray(raw.entries)) return undefined;
    const entries: LoanEntry[] = [];
    for (const e of raw.entries as { name?: unknown; before?: unknown; written?: unknown }[]) {
      if (typeof e?.name !== 'string' || typeof e.written !== 'number' || !(e.before === null || typeof e.before === 'number')) return undefined;
      entries.push({ name: e.name, before: e.before ?? undefined, written: e.written });
    }
    return { key: raw.key, entries };
  } catch {
    return undefined;
  }
}
