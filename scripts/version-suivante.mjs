// Numéro de version et nouveautés. Une branche n'y touche jamais : elle écrit ses nouveautés dans
// changements/<branche>.md (« ## Français » puis « ## English », une ligne « - » par point, autant
// dans les deux langues : npm test le vérifie). La publication (scripts/publier.mjs --essai…) pose
// le numéro, rassemble ces fichiers dans CHANGELOG.md et CHANGELOG.en.md, les retire et enregistre
// le commit « Version … ». Ce script fait la même chose sans publier :
//   node scripts/version-suivante.mjs            -> 0.1.1 devient 0.1.2
//   node scripts/version-suivante.mjs mineure    -> 0.1.1 devient 0.2.0
//   node scripts/version-suivante.mjs majeure    -> 0.1.1 devient 1.0.0
//   node scripts/version-suivante.mjs essai      -> préversion d'essai : 0.1.1 devient 0.1.2-essai.1,
//                                                   0.1.2-essai.1 devient 0.1.2-essai.2 ; ses nouveautés
//                                                   vont sous « ## 0.1.2 » (la version finale)
//   (depuis une préversion, le correctif est sa version finale : 0.1.2-essai.2 devient 0.1.2)
//   (depuis une préversion 0.2.7-essai.N, mineure ou majeure renomme « ## 0.2.7 » en « ## 0.3.0 », avec news.ts)
//   --racine <dossier> : autre dépôt (essais)
//   node scripts/version-suivante.mjs --verifier -> les nouveautés de la version (ou en attente) sont-elles écrites ?
// Rien n'est enregistré dans git ici : le lanceur (action « version ») le fait une fois les
// nouveautés relues.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAGMENTS_DIR, changelogSections, fragmentFiles, fragmentNotes, fragmentProblems } from './traductions.mjs';

export { FRAGMENTS_DIR };

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHANGELOGS = { fr: 'CHANGELOG.md', en: 'CHANGELOG.en.md' };

/** Une préversion (0.1.2-essai.1) écrit ses nouveautés sous sa version finale (## 0.1.2). */
export const notesVersion = (version) => version.replace(/-.*$/, '');

/**
 * Section de nouveautés à renommer quand une version finale suit une préversion d'un autre numéro
 * (0.2.7-essai.158 -> mineure 0.3.0 : « ## 0.2.7 » devient « ## 0.3.0 »), sinon undefined.
 */
export function sectionToRename(current, next) {
  if (!current.includes('-') || next.includes('-')) return undefined;
  const from = notesVersion(current);
  return from === next ? undefined : from;
}

/** Version suivante d'une version : `kind` = correctif (par défaut), mineure, majeure ou essai. */
export function nextVersion(current, kind = 'correctif') {
  const parts = current.split(/[.-]/).slice(0, 3).map(Number);
  if (parts.some((n) => !Number.isInteger(n))) throw new Error(`Version illisible : ${current}`);
  const [major, minor, patch] = parts;
  const essai = /-essai\.(\d+)$/.exec(current);
  const isPre = current.includes('-');
  if (kind === 'majeure') return `${major + 1}.0.0`;
  if (kind === 'mineure') return `${major}.${minor + 1}.0`;
  if (kind === 'essai') return essai ? `${major}.${minor}.${patch}-essai.${Number(essai[1]) + 1}` : `${major}.${minor}.${isPre ? patch : patch + 1}-essai.1`;
  if (kind === 'correctif' || kind === undefined) return `${major}.${minor}.${isPre ? patch : patch + 1}`;
  throw new Error(`Sorte de version inconnue : ${kind} (correctif, mineure, majeure ou essai)`);
}

/** Version de package.json. */
export function currentVersion(root = repo) {
  return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
}

/** Pose la version dans package.json et package-lock.json. */
export function applyVersion(version, root = repo) {
  const pkgFile = path.join(root, 'package.json');
  const lockFile = path.join(root, 'package-lock.json');
  const keepEol = (file, text) => (fs.readFileSync(file, 'utf8').includes('\r\n') ? text.replace(/\n/g, '\r\n') : text);
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  pkg.version = version;
  fs.writeFileSync(pkgFile, keepEol(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`));
  if (fs.existsSync(lockFile)) {
    const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
    lock.version = version;
    if (lock.packages?.['']) lock.packages[''].version = version;
    fs.writeFileSync(lockFile, keepEol(lockFile, `${JSON.stringify(lock, null, 2)}\n`));
  }
}

export const NEWS_FILE = 'packages/core/src/news.ts';
export const REVISED_FILE = 'scripts/manuels-revises.json';
const esc = (v) => v.replace(/\./g, '\\.');

/**
 * Les nouveautés des préversions de `from` passent sous le numéro final `to` : titre « ## from » des deux
 * CHANGELOG (les sous-titres d'essai restent), lignes `version: 'from'` de news.ts, étiquette de section de
 * scripts/manuels-revises.json (les empreintes ne changent pas, les manuels relus le restent). Si `to`
 * existe déjà à la place de `from` (publication relancée), rien à faire ; si les deux existent : refus,
 * on ne mélange pas. Rend { changelogs, news } : CHANGELOG renommés et lignes de news.ts changées.
 */
export function renameVersionNotes(from, to, root = repo) {
  const result = { changelogs: [], news: 0 };
  if (!from || from === to) return result;
  const heading = (v) => new RegExp(`^## ${esc(v)}[ \\t]*$`, 'm');
  const entry = (v) => new RegExp(`^([ \\t]+version: ')${esc(v)}(')`, 'gm');
  const files = Object.values(CHANGELOGS).map((name) => ({ name, file: path.join(root, name) })).filter((c) => fs.existsSync(c.file));
  const newsFile = path.join(root, NEWS_FILE);
  const newsText = fs.existsSync(newsFile) ? fs.readFileSync(newsFile, 'utf8') : '';
  for (const { name, file } of files) {
    const text = fs.readFileSync(file, 'utf8');
    if (heading(from).test(text) && heading(to).test(text)) throw new Error(`${name} a déjà une section « ## ${to} » en plus de « ## ${from} » : fusionnez-les à la main avant de publier.`);
  }
  if (entry(from).test(newsText) && entry(to).test(newsText)) throw new Error(`${NEWS_FILE} a déjà des lignes de la ${to} en plus de celles de la ${from} : corrigez-les à la main avant de publier.`);
  for (const { name, file } of files) {
    const text = fs.readFileSync(file, 'utf8');
    if (!heading(from).test(text)) continue;
    fs.writeFileSync(file, text.replace(heading(from), () => `## ${to}`));
    result.changelogs.push(name);
  }
  if (newsText) {
    const changed = newsText.replace(entry(from), (_all, a, b) => {
      result.news++;
      return `${a}${to}${b}`;
    });
    if (result.news) fs.writeFileSync(newsFile, changed);
  }
  const revised = path.join(root, REVISED_FILE);
  if (fs.existsSync(revised)) {
    const raw = fs.readFileSync(revised, 'utf8');
    let json;
    try {
      json = JSON.parse(raw);
    } catch {
      json = undefined; // relevé illisible : le contrôle des manuels le dira
    }
    if (json?.section === from) {
      json.section = to;
      const out = `${JSON.stringify(json, null, 2)}\n`;
      fs.writeFileSync(revised, raw.includes('\r\n') ? out.replace(/\n/g, '\r\n') : out);
    }
  }
  return result;
}

/** Texte d'un fichier de nouveautés en attente. */
export function fragmentText(fr, en) {
  return ['## Français', '', ...fr.map((n) => `- ${n}`), '', '## English', '', ...en.map((n) => `- ${n}`), ''].join('\n');
}

/**
 * Rassemble les nouveautés en attente (changements/*.md) dans la section de la version des deux
 * CHANGELOG (créée au besoin, avant la plus récente), et retire leurs fichiers. Une version finale
 * les prend en tête de sa section « ## <version> » ; une préversion d'essai sous son propre titre
 * « ### <version>-essai.<n> · <jour> », avant ceux des essais précédents.
 * Rend { files, fr, en } : fichiers rassemblés et nombre de points par langue.
 */
export function foldFragments(version, root = repo, day = today()) {
  const section = notesVersion(version);
  const essai = /-essai\.\d+$/.test(version) ? version : undefined;
  const problems = fragmentProblems(root);
  if (problems.length) throw new Error(`nouveautés en attente à corriger d'abord :\n  ${problems.join('\n  ')}`);
  const files = fragmentFiles(root);
  const notes = { fr: [], en: [] };
  for (const file of files) {
    const { fr, en } = fragmentNotes(fs.readFileSync(path.join(root, file), 'utf8'));
    notes.fr.push(...fr);
    notes.en.push(...en);
  }
  for (const [lang, name] of Object.entries(CHANGELOGS)) {
    const file = path.join(root, name);
    const raw = fs.readFileSync(file, 'utf8');
    const crlf = raw.includes('\r\n');
    const lines = raw.replace(/\r\n/g, '\n').split('\n');
    let at = lines.findIndex((l) => new RegExp(`^## ${section.replace(/\./g, '\\.')}\\s*$`).test(l));
    if (at < 0) {
      // Section neuve, juste avant la plus récente (ou en fin de fichier s'il n'y en a pas).
      const first = lines.findIndex((l) => /^## /.test(l));
      const insert = first >= 0 ? first : lines.length;
      lines.splice(insert, 0, `## ${section}`, '');
      at = insert;
    }
    if (notes[lang].length) {
      const points = notes[lang].map((n) => `- ${n}`);
      if (essai) addToEssai(lines, at, essai, day, points);
      else addAtHead(lines, at, points);
    }
    const text = lines.join('\n');
    fs.writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text);
  }
  for (const file of files) fs.rmSync(path.join(root, file));
  return { files, fr: notes.fr.length, en: notes.en.length };
}

/** Jour de la publication (AAAA-MM-JJ), à l'heure du poste. */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Points ajoutés juste sous le titre de la ligne `at` : la plus récente d'abord, comme les points déjà écrits. */
function addAtHead(lines, at, points) {
  let start = at + 1;
  while (start < lines.length && !lines[start].trim()) start++;
  if (start >= lines.length || /^###? /.test(lines[start])) lines.splice(at + 1, start - at - 1, '', ...points, '');
  else lines.splice(start, 0, ...points);
}

/** Points d'une préversion d'essai, sous son titre dans la section qui commence à la ligne `at`. */
function addToEssai(lines, at, essai, day, points) {
  let end = at + 1;
  while (end < lines.length && !/^## /.test(lines[end])) end++;
  const inside = (test) => lines.findIndex((l, i) => i > at && i < end && test(l));
  // Un numéro repris après une publication interrompue : son titre est déjà là.
  const own = inside((l) => l === `### ${essai}` || l.startsWith(`### ${essai} `));
  if (own >= 0) return addAtHead(lines, own, points);
  const first = inside((l) => /^### /.test(l));
  const before = first >= 0 ? first : end;
  let from = before;
  while (from > at + 1 && !lines[from - 1].trim()) from--;
  lines.splice(from, before - from, '', `### ${essai} · ${day}`, '', ...points, '');
}

/** Points de la version (ou, pour une préversion, de sa version finale) dans un CHANGELOG. */
function notesOf(name, version, root = repo) {
  const sections = changelogSections(fs.readFileSync(path.join(root, name), 'utf8'));
  return sections.get(version)?.length ? sections.get(version) : sections.get(notesVersion(version)) ?? [];
}

/** Les nouveautés de la version actuelle, ou en attente, sont écrites dans les deux langues. */
export function verify(root = repo) {
  const version = currentVersion(root);
  const pending = fragmentFiles(root);
  const fragments = fragmentProblems(root);
  if (fragments.length) return { ok: false, message: `Nouveautés en attente : ${fragments.join(' ; ')}.` };
  if (pending.length) return { ok: true, message: `${pending.length} fichier(s) de nouveautés en attente (${FRAGMENTS_DIR}/), rassemblés dans les CHANGELOG à la publication.` };
  const fr = notesOf(CHANGELOGS.fr, version, root);
  const en = notesOf(CHANGELOGS.en, version, root);
  if (version.includes('-') && !fr.length && !en.length) return { ok: true, message: `Préversion ${version} sans nouveautés : la release dira « Préversion d'essai de la ${notesVersion(version)} ».` };
  const problems = [];
  if (!fr.length) problems.push(`aucune nouveauté pour ${version} dans CHANGELOG.md ni dans ${FRAGMENTS_DIR}/`);
  if (fr.length !== en.length) problems.push(`${fr.length} point(s) en français, ${en.length} en anglais (CHANGELOG.en.md)`);
  if (problems.length) return { ok: false, message: `Version ${version} : ${problems.join(' ; ')}.` };
  return { ok: true, message: `Version ${version} : ${fr.length} nouveauté(s), en français et en anglais.` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  // --racine <dossier> : autre dépôt (essais)
  const at = args.indexOf('--racine');
  const root = at >= 0 ? path.resolve(args[at + 1]) : repo;
  if (at >= 0) args.splice(at, 2);
  const arg = args[0];
  try {
    if (arg === '--verifier') {
      const { ok, message } = verify(root);
      (ok ? console.log : console.error)(message);
      process.exit(ok ? 0 : 1);
    }
    const next = nextVersion(currentVersion(root), arg);
    const section = notesVersion(next);
    const from = sectionToRename(currentVersion(root), next);
    const renamed = renameVersionNotes(from, next, root);
    if (from) console.log(`Nouveautés de la ${from} passées sous « ## ${next} » (${renamed.changelogs.join(', ') || 'aucun CHANGELOG'} ; ${renamed.news} ligne(s) de news.ts).`);
    applyVersion(next, root);
    const folded = foldFragments(next, root);
    console.log(`Version ${next} : ${folded.files.length ? `${folded.fr} nouveauté(s) de ${folded.files.length} fichier(s) de ${FRAGMENTS_DIR}/ rassemblée(s)` : 'aucune nouveauté en attente'} sous « ## ${section} » de CHANGELOG.md et CHANGELOG.en.md (à relire).`);
  } catch (error) {
    console.error(`Version suivante : ${error.message}`);
    process.exit(1);
  }
}
