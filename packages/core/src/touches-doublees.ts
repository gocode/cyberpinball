// Un logiciel qui transforme les manettes en clavier (Xpadder, JoyToKey…) ouvert pendant la partie : Cyber
// Pinball envoie déjà les boutons de la borne aux tables comme des touches, chaque appui peut donc arriver deux
// fois (flipper qui reste levé). Il n'est pas fermé d'office, le joueur peut en avoir besoin ailleurs.

import { formatList, t } from './i18n';

export const KEY_MAPPERS: { name: string; processes: string[] }[] = [
  { name: 'Xpadder', processes: ['Xpadder.exe'] },
  { name: 'JoyToKey', processes: ['JoyToKey.exe'] },
  { name: 'AntiMicroX', processes: ['antimicrox.exe', 'antimicro.exe'] },
];

/** Ceux qui tournent, d'après les noms des processus (noms affichés). */
export function runningKeyMappers(processNames: string[]): string[] {
  const open = new Set(processNames.map((n) => n.toLowerCase()));
  return KEY_MAPPERS.filter((m) => m.processes.some((p) => open.has(p.toLowerCase()))).map((m) => m.name);
}

/** Choisis « Jouer quand même » : plus redemandés avant le prochain démarrage de Cyber Pinball. */
const accepted = new Set<string>();

export function unacceptedKeyMappers(processNames: string[]): string[] {
  return runningKeyMappers(processNames).filter((n) => !accepted.has(n));
}

export function acceptKeyMappers(names: string[]): void {
  for (const n of names) accepted.add(n);
}

/** L'écran dit avant la partie. */
export function keyMapperMessage(names: string[]): { title: string; lines: string[] } {
  const list = formatList(names);
  return {
    title: names.length > 1 ? t('{names} sont ouverts', { names: list }) : t('{names} est ouvert', { names: list }),
    lines: [
      t('Cyber Pinball envoie déjà les boutons de la borne à la table. Avec {names} en plus, chaque appui peut arriver deux fois : un flipper peut rester levé.', { names: list }),
      t('Ferme {names} (et retire-le du démarrage de Windows), puis relance la partie.', { names: list }),
      t('Valider : jouer quand même · Retour : revenir au front-end'),
    ],
  };
}
