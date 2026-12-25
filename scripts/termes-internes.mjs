// Termes d'outils internes et de gestion du projet qui ne doivent figurer dans aucun texte public :
// CHANGELOG.md, CHANGELOG.en.md, changements/*.md, nouveautés de packages/core/src/news.ts et notes de
// version que fabrique scripts/publier.mjs (règle du mainteneur, 23/12/2026).
//
// La liste est dans le fichier termes-internes.txt du dossier des documents internes (jamais publié, avec ses exemples) : la nommer ici
// publierait ce qu'elle cache. Ce module ne contient que la lecture de la liste et le contrôle ; il est
// lancé par scripts/audit-publication.mjs (npm run controles, envoyer) et par la publication.
// Sans le fichier (clone public), la liste est vide et rien n'est refusé.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TERMS_FILE = path.join(repo, 'interne', 'termes-internes.txt');

/** Lit la liste : { terms: RegExp[], examples: [{ kind, value }] }. Une ligne illisible lève une erreur. */
export function internalTermList(file = TERMS_FILE) {
  const list = { terms: [], examples: [] };
  if (!fs.existsSync(file)) return list;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^([a-z-]+):\s?(.*)$/.exec(line);
    if (!m) throw new Error(`termes-internes.txt : ligne illisible (${line})`);
    const [, kind, value] = m;
    if (kind === 'terme') list.terms.push(new RegExp(value, 'i'));
    else if (kind === 'terme-casse') list.terms.push(new RegExp(value));
    else if (kind === 'notes' || kind === 'notes-casse') list.terms.push(Object.assign(new RegExp(value, kind === 'notes' ? 'i' : ''), { notesOnly: true }));
    else if (kind === 'refuse' || kind === 'accepte') list.examples.push({ kind, value });
    else throw new Error(`termes-internes.txt : sorte de ligne inconnue (${kind})`);
  }
  return list;
}

/** Constats d'un texte : [{ line, what, excerpt }], numéros de ligne à partir de 1. */
export function internalTerms(text, list = internalTermList(), { manual = false } = {}) {
  const found = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const re of list.terms) {
      if (manual && re.notesOnly) continue;
      const m = re.exec(line);
      if (m) found.push({ line: i + 1, what: 'terme d\'outil interne ou de gestion du projet, à retirer du texte public (liste : termes-internes.txt)', excerpt: m[0] });
    }
  });
  return found;
}

/** Les exemples de la liste : chaque terme refuse et laisse passer ce qu'il doit. */
export function termExamplesProblems(list = internalTermList()) {
  const problems = [];
  for (const { kind, value } of list.examples) {
    const hit = internalTerms(value, list).length > 0;
    if (hit !== (kind === 'refuse')) problems.push(`termes-internes.txt : l'exemple « ${kind}: ${value} » n'est pas ${kind === 'refuse' ? 'refusé' : 'accepté'}`);
  }
  return problems;
}

/** Manuels publiés (FR et EN) : techniques, ils ont le droit à npm run, aux scripts et à la console du jeu, pas aux outils internes. */

/** Fichiers de notes publiques (le LISEZMOI de changements/ décrit le processus et n'est pas une note). */
const PUBLIC_NOTES = /^(?:CHANGELOG(?:\.en)?\.md|changements\/(?!LISEZMOI\.md$)[^/]+\.md|packages\/core\/src\/news\.ts)$/;
export const isPublicManual = (file) => /^docs\/(?:manuel|manual)(?:\/[^/]+)?\.md$/.test(file.replace(/\\/g, '/'));
export const isPublicNote = (file) => PUBLIC_NOTES.test(file.replace(/\\/g, '/'));

/**
 * Constats d'un fichier de notes publiques. Le préambule d'un CHANGELOG (avant la première section « ## »)
 * décrit le format du fichier, pas une version : il n'est pas contrôlé.
 */
export function publicNoteTerms(file, text, list = internalTermList()) {
  const first = /^CHANGELOG/.test(file.replace(/\\/g, '/')) ? text.split(/\r?\n/).findIndex((l) => l.startsWith('## ')) : -1;
  return internalTerms(text, list, { manual: isPublicManual(file) }).filter((f) => f.line > Math.max(first, 0));
}

/**
 * Notes d'une version à publier (français, anglais, versions précédentes du flux) : toutes les chaînes d'une
 * structure, en refusant celles qui contiennent un terme interne. Renvoie des messages prêts à afficher.
 */
export function releaseNoteProblems(value, list = internalTermList()) {
  const strings = [];
  (function walk(v) {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  })(value);
  return strings.flatMap((s) => internalTerms(s, list).map((f) => `« ${f.excerpt} » dans « ${s.slice(0, 90)} »`));
}
