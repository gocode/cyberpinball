// Fichier média endommagé d'un PuP-Pack, vu dans vpinball.log. Le plugin PuP du VPX corrigé (série 27) abandonne un
// fichier dont le décodeur refuse la plupart des paquets et le dit une fois :
//   « Damaged media file, playback abandoned: file=<nom>, <n> of <m> video packets rejected (ret=<code>). The file is skipped. »
// Cas qui a motivé la série 27 (13/12/2026) : BackToGlass01.mp4 de Back to the Future avait 704 Ko de zéros en
// plein milieu (téléchargement abîmé) ; sans cette ligne, la partie ne montrait qu'un fond fixe, sans explication.
// Décision du 15/12/2026 : aucun message au joueur ; le plugin saute le fichier seul, la trace reste au journal.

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

/** La ligne du journal de la borne après la partie ; undefined si aucun fichier n'a été abandonné. */
export function damagedPupMediaJournal(table: string, lines: readonly string[]): string | undefined {
  const files = damagedPupMedia(lines);
  if (!files.length) return undefined;
  return `PuP-Pack de la partie (${table}) : fichier média endommagé, abandonné par le lecteur : ${files.join(', ')}.`; // i18n-ignore : journal
}
