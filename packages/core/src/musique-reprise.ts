// Musique de fond d'une table reprise sans geste depuis une ancienne installation. VPX cherche la musique
// (PlayMusic) dans le dossier « music » de la table, puis dans celui de VPX ; une table installée avec un
// autre Visual Pinball l'a souvent laissée dans le dossier Music de celui-ci. Lancée depuis Cyber Pinball,
// elle restait muette alors qu'elle jouait dans l'ancien VPX (29/11/2026, Champions League - Season 2023 :
// le Diagnostic proposait seulement une copie à la main). Désormais, avant la partie, les pistes que le
// script nomme et qui manquent sont cherchées dans les anciennes installations (legacy-assets.ts) et
// liées (lien physique, aucune place prise) ou copiées dans <dossier de la table>\music ; après la partie,
// celles que VPX dit introuvables (vpinball.log) le sont aussi, pour la partie suivante.
// Invariants : rien n'est jamais remplacé ni effacé ; la recherche n'a lieu que s'il manque une piste.
// Lignes de journal : en français seulement, comme celles du reste du journal.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { planLegacyMusic, resolveCI } from './legacy-assets';

const split = (name: string) => name.split(/[\\/]+/).filter(Boolean);

/** Vrai si la piste (ou le dossier, « Akira\ ») est dans un des dossiers « music » où VPX la cherche. */
function present(name: string, musicDirs: readonly string[]): boolean {
  const parts = split(name);
  if (!parts.length) return true;
  return musicDirs.some((dir) => resolveCI(dir, parts) !== undefined);
}

/**
 * Les pistes que le script joue (`tracks`, ScriptFacts.music) et que VPX ne trouvera ni dans le dossier
 * « music » de la table, ni dans celui de VPX (`vpxDir` : dossier de son exécutable).
 */
export function missingMusic(tracks: readonly string[], tableFolder: string, vpxDir: string | undefined): string[] {
  const dirs = [resolveCI(tableFolder, ['music']), vpxDir ? resolveCI(vpxDir, ['music']) : undefined].filter((d): d is string => !!d);
  return tracks.filter((t) => !present(t, dirs));
}

function linkOrCopy(source: string, target: string): void {
  try {
    fs.linkSync(source, target);
  } catch {
    fs.copyFileSync(source, target);
  }
}

/** Ajoute à `to` ce qui manque de `from` (fichier ou dossier), sans rien remplacer ; rend le nombre de fichiers ajoutés. */
function addMissing(from: string, to: string): number {
  let st: fs.Stats;
  try {
    st = fs.statSync(from);
  } catch {
    return 0;
  }
  if (st.isFile()) {
    if (fs.existsSync(to)) return 0;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    linkOrCopy(from, to);
    return 1;
  }
  if (!st.isDirectory()) return 0;
  let count = 0;
  let names: string[];
  try {
    names = fs.readdirSync(from);
  } catch {
    return 0;
  }
  // Un dossier déjà là sous une autre casse : on le complète, sans en créer un second.
  const existing = fs.existsSync(path.dirname(to)) ? (resolveCI(path.dirname(to), [path.basename(to)]) ?? to) : to;
  for (const name of names) {
    try {
      const target = resolveCI(existing, [name]) ?? path.join(existing, name);
      count += addMissing(path.join(from, name), target);
    } catch {
      // un fichier illisible n'arrête pas les autres
    }
  }
  return count;
}

export interface MusicRecovery {
  /** Pistes ou dossiers repris, avec leur origine. */
  recovered: { name: string; from: string; files: number }[];
  /** Introuvables sur ce PC. */
  notFound: string[];
  /** La ligne du journal ; undefined quand il n'y avait rien à reprendre. */
  line?: string;
}

/**
 * Reprend les pistes `missing` (noms tels que le script ou vpinball.log les donnent) depuis les anciennes
 * installations (`bases`, legacyBaseDirs) dans <tableFolder>\music. `when` : « avant la partie » ou « après la partie ».
 */
export function recoverMusic(missing: readonly string[], tableFolder: string, bases: readonly string[], label: string, when: 'avant' | 'après'): MusicRecovery { // i18n-ignore : journal
  if (!missing.length) return { recovered: [], notFound: [] };
  const plan = planLegacyMusic(missing, tableFolder, bases);
  const recovered: MusicRecovery['recovered'] = [];
  for (const f of plan.found) {
    try {
      const files = addMissing(f.from, f.to);
      recovered.push({ name: f.name, from: f.from, files });
    } catch {
      plan.notFound.push({ name: f.name, to: f.to, isFolder: f.isFolder });
    }
  }
  const notFound = plan.notFound.map((n) => n.name);
  const parts: string[] = [];
  if (recovered.length) {
    const list = recovered.map((r) => `« ${r.name} » depuis « ${path.dirname(r.from)} » (${r.files} fichier${r.files > 1 ? 's' : ''})`).join(', '); // i18n-ignore : journal
    parts.push(`reprise dans « ${path.join(tableFolder, 'music')} » : ${list}${when === 'après' ? ', jouée dès la prochaine partie' : ''}`); // i18n-ignore : journal
  }
  if (notFound.length) parts.push(`introuvable sur ce PC : ${notFound.map((n) => `« ${n} »`).join(', ')}`); // i18n-ignore : journal
  return { recovered, notFound, line: `Musique de la table (${label}, ${when} la partie) : ${parts.join(' ; ')}.` }; // i18n-ignore : journal
}
