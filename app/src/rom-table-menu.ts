// « ROM de la table » (Gérer la table > Au lancement) : la ROM que charge la table, et le choix d'une autre de la
// bibliothèque. Ce qu'il écrit est dans rom-table.ts (alias propre à la table).

import { t, tn, type TableRomChoice } from '@cyberpinball/core';
import type { Action, Built } from './library-types';

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Au-delà, la liste de toutes les ROM se range par première lettre : elle se parcourt aux flippers. */
const FLAT_LIST = 30;

/** Détail de l'entrée : la ROM jouée, et celle du script si c'en est une autre. */
export function tableRomDetail(choice: TableRomChoice): string {
  return same(choice.current, choice.own) || same(choice.current, choice.asked) ? t('{rom}, celle que demande la table', { rom: choice.current }) : t('{rom}, à la place de {asked}', { rom: choice.current, asked: choice.asked });
}

export interface TableRomScreen {
  subheading: string;
  choice: TableRomChoice;
  /** Nom du jeu de cette ROM (base VPS), s'il est connu. */
  gameOf(rom: string): string | undefined;
  /** ROM choisie ; undefined : celle du script. */
  choose(rom: string | undefined): void;
  /** Ouvre un écran suivant, le curseur au rang donné. */
  open(build: () => Built, at?: number): void;
  back(): void;
}

/** La ROM du script, celles du même jeu, puis l'accès à toutes les autres. */
export function openTableRomChoice(o: TableRomScreen): void {
  const { choice } = o;
  const chosen = !same(choice.current, choice.own) && !same(choice.current, choice.asked);
  const elsewhere = chosen && !choice.sameGame.some((r) => same(r, choice.current));
  const again = () => openTableRomChoice(o);
  const romAction = (rom: string): Action => {
    const current = same(rom, choice.current);
    return { label: rom, detail: [o.gameOf(rom), current ? t('choix actuel') : undefined].filter(Boolean).join(' · ') || undefined, tone: current ? 'ok' : undefined, key: `rom:${rom.toLowerCase()}`, run: () => o.choose(rom) };
  };
  const listed = [...(elsewhere ? [choice.current] : []), ...choice.sameGame];
  const build = (): Built => ({
    heading: t('ROM de la table'),
    icon: 'chip',
    subheading: o.subheading,
    lead: t('Le script demande {rom}. Choisis-en une autre, et la table la charge à sa place. Chaque ROM garde ses records et ses réglages. Une ROM d’un autre jeu peut empêcher la table de démarrer.', { rom: choice.asked }),
    sections: [],
    actions: [
      {
        label: t('{rom} (ROM du script)', { rom: choice.own }),
        detail: [choice.ownReady ? o.gameOf(choice.own) : t('Absente : la table ne démarre pas sans elle'), chosen ? undefined : t('choix actuel')].filter(Boolean).join(' · ') || undefined,
        tone: chosen ? undefined : 'ok',
        icon: 'chip',
        run: () => o.choose(undefined),
      },
      ...listed.map(romAction),
      ...(choice.others.length ? [{ label: t('Toutes les autres ROM'), detail: tn(choice.others.length, '{n} ROM dans la bibliothèque', '{n} ROM dans la bibliothèque'), icon: 'list' as const, opens: false as const, run: () => openAll(o, romAction, again) }] : []),
      { label: t('Retour'), icon: 'back', run: () => o.back() },
    ],
    back: () => o.back(),
  });
  o.open(build, chosen ? 1 + listed.findIndex((r) => same(r, choice.current)) : 0);
}

function openAll(o: TableRomScreen, romAction: (rom: string) => Action, back: () => void): void {
  const list = (roms: string[], subheading: string, up: () => void) => {
    o.open(() => ({ heading: t('Toutes les autres ROM'), icon: 'list', subheading, sections: [], actions: [...roms.map(romAction), { label: t('Retour'), icon: 'back', run: up }], back: up }), 0);
  };
  const { others } = o.choice;
  if (others.length <= FLAT_LIST) return list(others, o.subheading, back);
  const byLetter = new Map<string, string[]>();
  for (const rom of others) {
    const first = rom[0]!.toUpperCase();
    const letter = /[A-Z]/.test(first) ? first : '0-9';
    byLetter.set(letter, [...(byLetter.get(letter) ?? []), rom]);
  }
  const letters = [...byLetter].sort(([a], [b]) => a.localeCompare(b));
  const open = (at: number) =>
    o.open(
      () => ({
        heading: t('Toutes les autres ROM'),
        icon: 'list',
        place: 'rom-lettres',
        subheading: o.subheading,
        sections: [],
        actions: [
          ...letters.map(([letter, roms], i): Action => ({ label: letter, detail: tn(roms.length, '{n} ROM', '{n} ROM'), key: `lettre:${letter}`, opens: false, run: () => list(roms, letter, () => open(i)) })),
          { label: t('Retour'), icon: 'back', run: back },
        ],
        back,
      }),
      at,
    );
  open(0);
}
