// Fichier média endommagé d'un PuP-Pack, vu dans vpinball.log. Le plugin PuP du VPX corrigé (série 27) abandonne un
// fichier dont le décodeur refuse la plupart des paquets et le dit une fois :
//   « Damaged media file, playback abandoned: file=<nom>, <n> of <m> video packets rejected (ret=<code>). The file is skipped. »
// Cas qui a motivé la série 27 (13/12/2026) : BackToGlass01.mp4 de Back to the Future avait 704 Ko de zéros en
// plein milieu (téléchargement abîmé) ; sans cette ligne, la partie ne montrait qu'un fond fixe, sans explication.

import { formatList, t, tn } from './i18n';

const DAMAGED = /\bDamaged media file, playback abandoned: file=(.+?), \d+ of \d+ (?:video|audio) packets rejected/;

/** Les fichiers média abandonnés comme endommagés dans ces lignes (chacun une fois, dans l'ordre du journal). */
export function damagedPupMedia(lines: readonly string[]): string[] {
  const files: string[] = [];
  for (const line of lines) {
    const file = DAMAGED.exec(line)?.[1]?.trim();
    if (file && !files.includes(file)) files.push(file);
  }
  return files;
}

/** Titre et explication : le fichier, puis quoi faire. */
export function damagedPupMediaText(files: readonly string[]): { title: string; lines: string[] } {
  const shown = files.slice(0, 4);
  const list = formatList(files.length > shown.length ? [...shown, '…'] : [...shown], 'and');
  return {
    title: tn(files.length, 'Un fichier vidéo du PuP-Pack est endommagé', 'Des fichiers vidéo du PuP-Pack sont endommagés'),
    lines: [
      tn(files.length, 'Le fichier {list} est abîmé (illisible au milieu) : Cyber Pinball l’a sauté, et l’écran qui devait le montrer est resté sur une autre image.', 'Les fichiers {list} sont abîmés (illisibles au milieu) : Cyber Pinball les a sautés, et l’écran qui devait les montrer est resté sur une autre image.', { list }),
      t('Un nouveau téléchargement du PuP-Pack ne change rien si le pack distribué contient déjà ce fichier abîmé : signale-le à son auteur.'),
    ],
  };
}

/** La ligne du journal de la borne après la partie ; undefined si aucun fichier n'a été abandonné. */
export function damagedPupMediaJournal(table: string, lines: readonly string[]): string | undefined {
  const files = damagedPupMedia(lines);
  if (!files.length) return undefined;
  return `PuP-Pack de la partie (${table}) : fichier média endommagé, abandonné par le lecteur : ${files.join(', ')}.`; // i18n-ignore : journal
}
