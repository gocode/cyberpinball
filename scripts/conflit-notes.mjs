// Conflit « note supprimée d'un côté, modifiée de l'autre » sur changements/*.md : résolu sans personne.
//
// Pourquoi (27/11/2026) : une publication fusionne les notes de changements/ dans le CHANGELOG et les supprime de
// proto/ecrans. Une branche qui retouchait sa note entre-temps entrait alors en conflit avec une suppression, et le
// train la laissait en « conflit » : sa session avait fini, personne ne le lisait, le travail restait bloqué.
// La note existe déjà dans le CHANGELOG ; seuls les points que la branche y a ajoutés ou changés sont encore à dire :
// ils passent dans une nouvelle note changements/<nom>-suite.md, jamais perdus en silence.
//
// Conflit « ajouts des deux côtés au même endroit » d'un document .md : résolu de même (28/12/2026). Chaque correctif
// complète sa fiche de problèmes, le plus souvent par une section en fin de fichier : deux branches qui complètent la
// même fiche entraient en conflit, le train les laissait en « conflit » jusqu'à ce que leur session relance la fusion,
// et un conflit d'ajouts ne disparaît jamais seul (le 28/12 à 11 h 33, deux branches arrêtées ainsi sur la même fiche ;
// 8 des 43 conflits du journal du train). Quand aucun bloc en conflit ne retouche une ligne de la base, garder les
// ajouts des deux côtés, l'un après l'autre, ne perd rien ; dès qu'un bloc change une ligne existante, rien n'est touché.

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const NOTE = /^changements\/[^/\\]+\.md$/;
const DOCUMENT = /\.md$/i;
/** Le journal des versions s'écrit à la publication seulement : jamais fusionné par ajouts. */
const JOURNAL = /^CHANGELOG/i;
const MARQUE = 40;
const NON_FUSIONNES = new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);

const run = (args, cwd) => spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });

/** Les fichiers non fusionnés de l'arbre : [{ code, file }] (code porcelain : DU = supprimé chez nous, UD = chez eux). */
function unmergedFiles(cwd) {
  return run(['status', '--porcelain', '--untracked-files=no'], cwd).stdout
    .split('\n')
    .filter((l) => NON_FUSIONNES.has(l.slice(0, 2)))
    .map((l) => ({ code: l.slice(0, 2), file: l.slice(3).trim() }));
}

/**
 * Les points « - » de `modifiee` absents de `base`, sous leur titre de langue (« ## Français », « ## English »).
 * Rend le texte d'une nouvelle note, ou '' s'il n'y a rien de neuf.
 */
export function nouveauxPoints(base, modifiee) {
  const vus = new Set(base.split(/\r?\n/).map((l) => l.trim()));
  const parTitre = new Map();
  let titre = '';
  for (const brute of modifiee.split(/\r?\n/)) {
    const ligne = brute.trim();
    if (ligne.startsWith('## ')) titre = ligne;
    else if (ligne.startsWith('- ') && !vus.has(ligne)) parTitre.set(titre, [...(parTitre.get(titre) ?? []), ligne]);
  }
  return [...parTitre].map(([t, points]) => `${t ? `${t}\n\n` : ''}${points.join('\n')}\n`).join('\n');
}

/**
 * Fusion à trois de `base`, `nous` et `eux` (textes entiers) quand les deux côtés n'ont fait qu'ajouter des lignes au
 * même endroit : rend le texte avec les ajouts des deux, les nôtres d'abord, ou null si un bloc en conflit retouche une
 * ligne de la base (ou si git ne sait pas fusionner).
 */
export function ajoutsDesDeuxCotes(base, nous, eux) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-ajouts-'));
  try {
    const f = (nom, texte) => { const p = path.join(dir, nom); fs.writeFileSync(p, texte); return p; };
    const args = ['merge-file', '-p', '--diff3', `--marker-size=${MARQUE}`, '-L', 'nous', '-L', 'base', '-L', 'eux', f('nous', nous), f('base', base), f('eux', eux)];
    const r = spawnSync('git', args, { encoding: 'utf8', windowsHide: true });
    if (r.status === null || r.status < 0 || r.status > 127) return null;
    const eol = nous.includes('\r\n') ? '\r\n' : '\n';
    const debut = '<'.repeat(MARQUE), milieuBase = '|'.repeat(MARQUE), separateur = '='.repeat(MARQUE), fin = '>'.repeat(MARQUE);
    const sortie = [];
    let etat = 'hors', ajoutsNous = [], ajoutsEux = [];
    for (const ligne of r.stdout.split(/\r?\n/)) {
      if (etat === 'hors' && ligne.startsWith(debut)) { etat = 'nous'; ajoutsNous = []; ajoutsEux = []; }
      else if (etat === 'nous' && ligne.startsWith(milieuBase)) etat = 'base';
      else if (etat === 'base' && ligne === separateur) etat = 'eux';
      else if (etat === 'base') return null; // une ligne de la base changée par l'un des côtés : à trancher par une session
      else if (etat === 'eux' && ligne.startsWith(fin)) {
        // Deux sections ajoutées l'une derrière l'autre restent séparées par une ligne vide.
        const colle = ajoutsNous.length && ajoutsNous.at(-1).trim() && ajoutsEux.length && /^#/.test(ajoutsEux[0]);
        sortie.push(...ajoutsNous, ...(colle ? [''] : []), ...ajoutsEux);
        etat = 'hors';
      } else if (etat === 'nous') ajoutsNous.push(ligne);
      else if (etat === 'eux') ajoutsEux.push(ligne);
      else sortie.push(ligne);
    }
    return etat === 'hors' ? sortie.join(eol) : null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Pendant une fusion en conflit dans `cwd`, si chaque fichier en conflit est de l'une de ces sortes :
 * - une note changements/*.md supprimée d'un côté et modifiée de l'autre : supprimée, les points que la branche y avait
 *   mis de neuf passent dans une note « -suite » ;
 * - un document .md où les deux côtés n'ont fait qu'ajouter des lignes au même endroit : les ajouts des deux sont gardés ;
 * le résout et termine la fusion. Rend { resolu, fichiers, notes } ; resolu: false si un autre conflit existe (rien touché).
 */
export function resoudreConflitsSimples(cwd, { say = () => {} } = {}) {
  const conflits = unmergedFiles(cwd);
  const rien = { resolu: false, fichiers: [], notes: [] };
  if (!conflits.length) return rien;
  const ajouts = new Map();
  for (const { code, file } of conflits) {
    if ((code === 'DU' || code === 'UD') && NOTE.test(file)) continue;
    if (code !== 'UU' || !DOCUMENT.test(file) || JOURNAL.test(path.basename(file))) return rien;
    const [base, nous, eux] = [1, 2, 3].map((n) => run(['show', `:${n}:${file}`], cwd));
    if (base.status !== 0 || nous.status !== 0 || eux.status !== 0) return rien;
    const texte = ajoutsDesDeuxCotes(base.stdout, nous.stdout, eux.stdout);
    if (texte === null) return rien;
    ajouts.set(file, texte);
  }
  for (const [file, texte] of ajouts) {
    fs.writeFileSync(path.join(cwd, file), texte);
    run(['add', '--', file], cwd);
  }
  const notes = [];
  for (const { code, file } of conflits.filter((c) => !ajouts.has(c.file))) {
    const base = run(['show', `:1:${file}`], cwd);
    const modifiee = run(['show', `:${code === 'DU' ? 3 : 2}:${file}`], cwd);
    const suite = base.status === 0 && modifiee.status === 0 ? nouveauxPoints(base.stdout, modifiee.stdout) : '';
    run(['rm', '-q', '--', file], cwd);
    if (!suite) continue;
    let cible = file.replace(/\.md$/, '-suite.md');
    for (let n = 2; fs.existsSync(path.join(cwd, cible)); n++) cible = file.replace(/\.md$/, `-suite-${n}.md`);
    // git rm a pu retirer le dossier avec sa dernière note.
    fs.mkdirSync(path.dirname(path.join(cwd, cible)), { recursive: true });
    fs.writeFileSync(path.join(cwd, cible), suite);
    run(['add', '--', cible], cwd);
    notes.push(cible);
  }
  const fin = run(['commit', '--no-edit', '-q'], cwd);
  if (fin.status !== 0) return { resolu: false, fichiers: [], notes: [], message: `${fin.stdout}${fin.stderr}`.trim().slice(0, 400) };
  const fichiers = conflits.map((c) => c.file);
  const supprimees = fichiers.filter((f) => !ajouts.has(f));
  const dits = [
    ...(supprimees.length ? [`${supprimees.join(', ')} supprimé de la base par une publication (la note est dans le CHANGELOG)${notes.length ? `, points nouveaux de la branche gardés dans ${notes.join(', ')}` : ''}`] : []),
    ...(ajouts.size ? [`${[...ajouts.keys()].join(', ')} complété des deux côtés au même endroit, les ajouts des deux gardés`] : []),
  ];
  say(`Conflit résolu seul : ${dits.join(' ; ')}.`);
  return { resolu: true, fichiers, notes };
}

/** Nom d'origine, quand seules les notes supprimées étaient résolues. */
export const resoudreNotesSupprimees = resoudreConflitsSimples;
