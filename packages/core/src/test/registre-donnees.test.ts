// Garde du registre des fichiers de données (data-files.ts) : tout nom de fichier ou de dossier
// construit sur le dossier des données, dans app/src et packages/core/src, y est déclaré avec sa
// portée. Le registre dit ce qui est à la borne et ce qui est au joueur : un fichier oublié serait
// partagé, sauvegardé ou effacé à tort quand la borne aura plusieurs profils.
//
// Exception : « // registre-donnees : ignoré — <raison> » sur la ligne ou la précédente.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';
import { readAccountBundle, writeAccountBundle, saveProtection } from '../account';
import { avatarPath } from '../avatar';
import { DATA_ENTRIES, dataEntryOf, MENU_MEDIA_SCOPES } from '../data-files';
import { emptyLevels, levelsDir, saveLevels } from '../levels';
import { DEFAULT_MENU_MEDIA_SETTINGS } from '../mediaview';
import { newSocialState, saveSocial } from '../social';
import { REPO_ROOT } from './i18n-scan';

const MARK = /registre-donnees : ignoré — \S/;
const HOW = 'Déclare ce fichier dans packages/core/src/data-files.ts (DATA_ENTRIES) avec sa portée, « machine » (propre à la borne) ou « profil » (propre à un joueur), et sa partie de sauvegarde. S’il ne s’écrit pas sous le dossier des données : « // registre-donnees : ignoré — <raison> » sur la ligne ou la précédente.';

function sources(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'test' && e.name !== 'i18n') sources(full, out);
    } else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

interface Source {
  name: string;
  tree: ts.SourceFile;
  lines: string[];
  /** Constantes et fonctions du fichier, par nom, à quelque profondeur qu'elles soient. */
  consts: Map<string, ts.VariableDeclaration[]>;
  functions: Map<string, ts.FunctionLikeDeclaration>;
}

function parse(name: string, text: string): Source {
  const tree = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const source: Source = { name, tree, lines: text.split(/\r?\n/), consts: new Map(), functions: new Map() };
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const init = node.initializer;
      if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) source.functions.set(node.name.text, init);
      else source.consts.set(node.name.text, [...(source.consts.get(node.name.text) ?? []), node]);
    }
    if (ts.isFunctionDeclaration(node) && node.name) source.functions.set(node.name.text, node);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return source;
}

/** La déclaration visible depuis `at` : la plus proche dont le bloc contient l'usage. */
function lookup(source: Source, name: string, at: ts.Node): ts.VariableDeclaration | undefined {
  let best: ts.VariableDeclaration | undefined;
  let width = Infinity;
  for (const d of source.consts.get(name) ?? []) {
    let scope: ts.Node = d.parent;
    while (!ts.isBlock(scope) && !ts.isSourceFile(scope) && !ts.isModuleBlock(scope)) scope = scope.parent;
    if (at.pos >= scope.pos && at.end <= scope.end && scope.end - scope.pos < width) {
      best = d;
      width = scope.end - scope.pos;
    }
  }
  return best;
}

const isJoin = (node: ts.Node): node is ts.CallExpression => ts.isCallExpression(node) && /^(path\.)?(win32\.)?join$/.test(node.expression.getText());

function analyse(files: Source[]) {
  /** Constantes de premier niveau de tous les fichiers (importées ailleurs sous le même nom). */
  const shared = new Map<string, { source: Source; node: ts.VariableDeclaration }[]>();
  const helpers = new Map<string, { source: Source; fn: ts.FunctionLikeDeclaration }[]>();
  for (const source of files) {
    for (const [name, list] of source.consts)
      for (const node of list) if (ts.isSourceFile(node.parent.parent.parent)) shared.set(name, [...(shared.get(name) ?? []), { source, node }]);
    for (const [name, fn] of source.functions) helpers.set(name, [...(helpers.get(name) ?? []), { source, fn }]);
  }

  /** Le texte d'une expression connue à la lecture, sinon undefined. */
  function text(source: Source, node: ts.Expression, depth = 0): string | undefined {
    if (depth > 6) return undefined;
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) return text(source, node.expression, depth + 1);
    if (ts.isTemplateExpression(node)) {
      let out = node.head.text;
      for (const span of node.templateSpans) {
        const part = text(source, span.expression, depth + 1);
        if (part === undefined) return undefined;
        out += part + span.literal.text;
      }
      return out;
    }
    if (isJoin(node)) {
      const parts = node.arguments.map((a) => text(source, a, depth + 1));
      return parts.every((p) => p !== undefined) ? parts.join('/') : undefined;
    }
    if (ts.isIdentifier(node)) {
      const local = lookup(source, node.text, node);
      if (local) return text(source, local.initializer!, depth + 1);
      // Importée : toutes les définitions de ce nom doivent dire la même chose.
      const found = new Set((shared.get(node.text) ?? []).map((s) => text(s.source, s.node.initializer!, depth + 1)));
      return found.size === 1 ? [...found][0] : undefined;
    }
    return undefined;
  }

  /** Les segments d'un dossier sous le dossier des données ; undefined : pas bâti sur lui. */
  function under(source: Source, node: ts.Expression, depth = 0): (string | undefined)[] | undefined {
    if (depth > 6) return undefined;
    if (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isAsExpression(node)) return under(source, node.expression, depth + 1);
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (op !== ts.SyntaxKind.QuestionQuestionToken && op !== ts.SyntaxKind.BarBarToken) return undefined;
      return under(source, node.right, depth + 1) ?? under(source, node.left, depth + 1);
    }
    if (ts.isPropertyAccessExpression(node)) return /dataDir$/i.test(node.name.text) ? [] : undefined;
    if (ts.isIdentifier(node)) {
      const local = lookup(source, node.text, node);
      const built = local && under(source, local.initializer!, depth + 1);
      return built ?? (/dataDir$/i.test(node.text) ? [] : undefined);
    }
    if (isJoin(node)) {
      const [first, ...rest] = node.arguments;
      const base = first && under(source, first, depth + 1);
      return base && [...base, ...rest.map((a) => text(source, a))];
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
      if (/dataDir$/i.test(name)) return [];
      // Une fonction qui rend un chemin bâti sur le dossier des données (levelsDir, socialFile…).
      const own = source.functions.get(name);
      const all = own ? [{ source, fn: own }] : (helpers.get(name) ?? []);
      if (all.length !== 1) return undefined;
      const { fn, source: where } = all[0]!;
      const body = fn.body;
      if (!body) return undefined;
      const result = !ts.isBlock(body) ? body : body.statements.map((s) => (ts.isReturnStatement(s) ? s.expression : undefined)).find((e) => e !== undefined);
      return result && under(where, result, depth + 1);
    }
    return undefined;
  }

  const declared = new Set(DATA_ENTRIES.map((e) => e.path.replace(/\/$/, '').split('/').pop()!.toLowerCase()));

  function problems(source: Source): string[] {
    const out: string[] = [];
    const report = (node: ts.Node, what: string): void => {
      const line = source.tree.getLineAndCharacterOfPosition(node.getStart()).line;
      if (MARK.test(source.lines[line] ?? '') || MARK.test(source.lines[line - 1] ?? '')) return;
      out.push(`${source.name}:${line + 1} : ${what}`);
    };
    const visit = (node: ts.Node): void => {
      if (isJoin(node)) {
        const segments = under(source, node);
        if (segments?.length) {
          const known: string[] = [];
          for (const s of segments) {
            if (s === undefined || s === '..') break;
            known.push(...s.split(/[\\/]/).filter((p) => p && p !== '.'));
          }
          const rel = known.join('/');
          if (!rel) report(node, `nom construit sur le dossier des données, illisible ici : ${node.getText().slice(0, 120)}`);
          else if (!dataEntryOf(rel)) report(node, `« ${rel} » n’est pas au registre`);
        }
      }
      // Un *_FILE écrit dans un dossier reçu en paramètre : son nom doit être au registre.
      if (ts.isCallExpression(node) && /(^|\.)(writeFileAtomic(Async)?|writeFileSync)$/.test(node.expression.getText())) {
        let target = node.arguments[0];
        if (target && ts.isIdentifier(target)) target = lookup(source, target.text, target)?.initializer ?? target;
        if (target && isJoin(target) && !under(source, target)) {
          const last = target.arguments.at(-1)!;
          if (ts.isIdentifier(last) && /_FILE$|^FILE$/.test(last.text)) {
            const name = text(source, last)?.split('/').pop();
            if (name === undefined || !declared.has(name.toLowerCase())) report(node, `${last.text}${name ? ` (« ${name} »)` : ''} s’écrit sans être au registre`);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source.tree);
    return out;
  }
  return Object.assign(problems, { under });
}

// ---------- Plusieurs profils : un fichier du joueur ne se bâtit plus sur le dossier de la borne ----------

/** Les résolveurs de profil : eux reçoivent le dossier de la borne et choisissent. */
const RESOLVERS = new Set(['profileDir', 'profileFile', 'loadProfileMediaSettings', 'saveProfileMediaSettings', 'loadPlayerProfiles', 'savePlayerProfiles', 'createPlayerServices']);
const HOW_PLAYER = 'Ce fichier est au joueur : passe « player.dir() » (profiles.ts), ou « playerDir » à côté de « dataDir » pour une fabrique qui lit aussi la borne. S’il s’agit vraiment du profil principal ou d’un fichier de la borne : « // registre-donnees : ignoré — <raison> ».';

interface Marked {
  source: Source;
  fn: ts.FunctionLikeDeclaration;
  /** Le fichier du joueur qui fait de cette fonction une fonction « de profil ». */
  why?: string;
}

/** Les fonctions de premier niveau qui, elles-mêmes ou par ce qu'elles appellent, bâtissent un chemin du joueur sur un dataDir reçu. */
function playerFunctions(files: Source[]) {
  const { under } = analyse(files);
  const all = new Map<string, Marked>();
  const local = new Map<Source, Map<string, Marked>>();
  const imported = new Map<Source, Map<string, Marked>>();
  const byName = new Map(files.map((f) => [f.name, f]));
  for (const source of files) {
    const own = new Map<string, Marked>();
    for (const statement of source.tree.statements) {
      if (ts.isFunctionDeclaration(statement) && statement.name) own.set(statement.name.text, { source, fn: statement });
      if (ts.isVariableStatement(statement))
        for (const d of statement.declarationList.declarations)
          if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) own.set(d.name.text, { source, fn: d.initializer });
    }
    local.set(source, own);
    for (const [name, marked] of own) all.set(`${source.name}#${name}`, marked);
  }
  const core = new Map<string, Marked>();
  for (const source of files) if (source.name.startsWith('packages/core/src/')) for (const [name, marked] of local.get(source)!) core.set(name, marked);
  for (const source of files) {
    const names = new Map<string, Marked>();
    for (const statement of source.tree.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
      const from = statement.moduleSpecifier.text;
      const bindings = statement.importClause?.namedBindings;
      if (!bindings || !ts.isNamedImports(bindings)) continue;
      const there = from.startsWith('.') ? byName.get(path.posix.join(path.posix.dirname(source.name), `${from}.ts`)) : undefined;
      for (const e of bindings.elements) {
        const original = (e.propertyName ?? e.name).text;
        const found = there ? local.get(there)!.get(original) : source.name.startsWith('app/') && from === '@cyberpinball/core' ? core.get(original) : undefined;
        // Réexporté du cœur par un autre fichier du cœur : retrouvé par son nom.
        const target = found ?? (source.name.startsWith('packages/core/') && from.startsWith('.') ? core.get(original) : undefined);
        if (target) names.set(e.name.text, target);
      }
    }
    imported.set(source, names);
  }
  const resolve = (source: Source, name: string) => local.get(source)!.get(name) ?? imported.get(source)!.get(name);

  const scopeOf = (source: Source, node: ts.CallExpression): string | undefined => {
    const segments = under(source, node);
    const known: string[] = [];
    for (const s of segments ?? []) {
      if (s === undefined || s === '..') break;
      known.push(...s.split(/[\\/]/).filter((p) => p && p !== '.'));
    }
    const rel = known.join('/');
    const entry = rel ? dataEntryOf(rel) : undefined;
    return entry && entry.scope !== 'machine' ? rel : undefined;
  };

  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, marked] of all) {
      if (marked.why || RESOLVERS.has(key.split('#')[1]!)) continue;
      const visit = (node: ts.Node): void => {
        if (marked.why) return;
        if (isJoin(node)) marked.why = scopeOf(marked.source, node);
        else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
          const called = resolve(marked.source, node.expression.text);
          if (called?.why && node.arguments.some((a) => /datadir/i.test(a.getText()))) marked.why = called.why;
        }
        if (marked.why) changed = true;
        else ts.forEachChild(node, visit);
      };
      visit(marked.fn);
    }
  }
  return { resolve, scopeOf };
}

/**
 * Le dossier de la borne : « loc.dataDir », « host.dataDir » là où l'hôte est celui de la bibliothèque
 * (ailleurs, « host » ou « opts » est celui d'une fabrique, qui reçoit déjà le dossier du joueur), ou un
 * nom ou une fonction du fichier qui ne rend que cela.
 */
function isCabinetDir(source: Source, node: ts.Node, depth = 0): boolean {
  if (depth > 4) return false;
  if (ts.isPropertyAccessExpression(node)) return node.getText() === 'loc.dataDir' || (node.getText() === 'host.dataDir' && source.tree.text.includes('LibraryHost'));
  if (ts.isNonNullExpression(node) || ts.isParenthesizedExpression(node)) return isCabinetDir(source, node.expression, depth + 1);
  if (ts.isArrowFunction(node)) return !ts.isBlock(node.body) && isCabinetDir(source, node.body, depth + 1);
  if (ts.isIdentifier(node)) {
    const found = lookup(source, node.text, node);
    return Boolean(found && isCabinetDir(source, found.initializer!, depth + 1));
  }
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && !node.arguments.length) {
    const fn = source.functions.get(node.expression.text);
    return Boolean(fn && ts.isArrowFunction(fn) && isCabinetDir(source, fn, depth + 1));
  }
  return false;
}

/** Les appels qui donnent le dossier de la borne à du code qui lit ou écrit un fichier du joueur. */
function cabinetLeaks(files: Source[], wanted: (source: Source) => boolean): string[] {
  const { resolve, scopeOf } = playerFunctions(files);
  const out: string[] = [];
  for (const source of files.filter(wanted)) {
    const report = (node: ts.Node, what: string): void => {
      const line = source.tree.getLineAndCharacterOfPosition(node.getStart()).line;
      if (MARK.test(source.lines[line] ?? '') || MARK.test(source.lines[line - 1] ?? '')) return;
      out.push(`${source.name}:${line + 1} : ${what}`);
    };
    const visit = (node: ts.Node): void => {
      if (isJoin(node) && node.arguments[0] && isCabinetDir(source, node.arguments[0])) {
        const rel = scopeOf(source, node);
        if (rel) report(node, `« ${rel} » bâti sur le dossier de la borne`);
      }
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const called = resolve(source, node.expression.text);
        if (called?.why) {
          const leaks = node.arguments.some((a) => {
            if (!ts.isObjectLiteralExpression(a)) return isCabinetDir(source, a);
            const named = a.properties.map((p) => p.name?.getText() ?? '');
            if (named.includes('playerDir') || named.includes('player')) return false;
            return a.properties.some((p) => ts.isPropertyAssignment(p) && /datadir/i.test(p.name.getText()) && isCabinetDir(source, p.initializer));
          });
          if (leaks) report(node, `${node.expression.text} reçoit le dossier de la borne (${called.why})`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source.tree);
  }
  return out;
}

/** Fabriques du joueur qu'on ne reconstruit pas : elles relisent le dossier à chaque usage, ou restent à la borne. */
const NOT_REBUILT: Record<string, string> = {
  createLibrary: 'reconstruit lui-même ses services du joueur (ofPlayer)',
  createCatalog: 'relit les filtres quand le dossier du joueur change',
  createRhythmGame: 'reçoit « dataDir » en fonction, relu à chaque partie',
  createBackupsMenu: 'sauvegarde la borne',
  createDebug: 'réglages de débogage de la borne',
  createMediaSearch: 'ne lit que des réglages de la borne',
  createPlayerServices: 'le registre des services lui-même',
  createProfilesBridge: 'à la borne : la liste des profils, relue à chaque usage',
  createProfileScreens: 'à la borne : « Qui joue ? » et la gestion, relus à chaque usage',
};

/** Dans frontend.ts et library.ts, une fabrique du joueur se construit dans « player.service » ou « ofPlayer ». */
function builtOnce(files: Source[], wanted: (source: Source) => boolean): string[] {
  const { resolve } = playerFunctions(files);
  const out: string[] = [];
  for (const source of files.filter(wanted)) {
    const visit = (node: ts.Node, rebuilt: boolean): void => {
      let inside = rebuilt;
      if (ts.isCallExpression(node)) {
        const callee = node.expression.getText();
        if (callee === 'ofPlayer' || callee === 'player.service') inside = true;
        if (!inside && ts.isIdentifier(node.expression) && /^create[A-Z]/.test(callee) && !(callee in NOT_REBUILT) && resolve(source, callee)?.why)
          out.push(`${source.name}:${source.tree.getLineAndCharacterOfPosition(node.getStart()).line + 1} : ${callee} n’est pas reconstruit au changement de profil`);
      }
      ts.forEachChild(node, (child) => visit(child, inside));
    };
    visit(source.tree, false);
  }
  return out;
}

const repository = () =>
  [path.join(REPO_ROOT, 'app', 'src'), path.join(REPO_ROOT, 'packages', 'core', 'src')]
    .flatMap((dir) => sources(dir))
    .map((file) => parse(path.relative(REPO_ROOT, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8')));

test('aucun fichier du joueur ne se bâtit sur le dossier de la borne', () => {
  const found = cabinetLeaks(repository(), (s) => s.name.startsWith('app/src/'));
  assert.deepEqual(found, [], `\n${found.join('\n')}\n\n${HOW_PLAYER}\n`);
});

test('chaque service du joueur est reconstruit au changement de profil', () => {
  const found = builtOnce(repository(), (s) => s.name === 'app/src/frontend.ts' || s.name === 'app/src/library.ts');
  assert.deepEqual(found, [], `\n${found.join('\n')}\n\nConstruis-le par « player.service » (frontend.ts) ou « ofPlayer » (library.ts) : app/src/profiles.ts.\n`);
});

test('la garde des profils voit une fuite et un service construit une fois', () => {
  const store = parse('app/src/magasin.ts', ["export const noteFile = (dataDir: string) => path.join(dataDir, 'amis', 'records.json');", 'export function createNotes(opts: { dataDir: string }) { return noteFile(opts.dataDir); }'].join('\n'));
  const user = parse(
    'app/src/usage.ts',
    [
      "import { createNotes, noteFile as file } from './magasin';  // hôte : LibraryHost",
      'createNotes({ dataDir: loc.dataDir });',
      'file(host.dataDir);',
      'const here = () => host.dataDir;',
      'file(here());',
      'createNotes({ dataDir: loc.dataDir, playerDir: player.dir() });',
      "player.service('notes', () => createNotes({ dataDir: player.dir() }));",
      'file(player.dir());',
    ].join('\n'),
  );
  const lines = (found: string[]) => found.map((p) => Number(p.split(':')[1]!.trim()));
  assert.deepEqual(lines(cabinetLeaks([store, user], (s) => s === user)), [2, 3, 5]);
  assert.deepEqual(lines(builtOnce([store, user], (s) => s === user)), [2, 6]);
});

test('tout fichier construit sur le dossier des données est au registre', () => {
  const files = repository();
  assert.ok(files.length > 200, 'les sources sont bien lues');
  const found = files.flatMap(analyse(files));
  assert.deepEqual(found, [], `\n${found.join('\n')}\n\n${HOW}\n`);
});

test('la garde voit un fichier non déclaré, sous toutes ses formes', () => {
  const sample = parse(
    'exemple.ts',
    [
      "const NEW_FILE = 'inconnu.json';",
      "const folder = (dataDir: string) => path.join(dataDir, 'amis');",
      "path.join(loc.dataDir, 'invente.json');",
      'path.join(host.dataDir(), NEW_FILE);',
      "const dir = path.join(opts.dataDir, 'retours');",
      "path.join(dir, 'autre.json');",
      "path.join(folder(d), 'secret.json');",
      'writeFileAtomic(path.join(ailleurs, NEW_FILE), x);',
      'path.join(dataDir, name);',
      '// registre-donnees : ignoré — essai',
      "path.join(dataDir, 'marque.json');",
      "path.join(dataDir, 'cache', name);",
    ].join('\n'),
  );
  const found = analyse([sample])(sample).map((p) => Number(p.split(':')[1]!.trim()));
  assert.deepEqual(found, [3, 4, 6, 7, 8, 9]);
});

test('registre : chemins uniques, dossiers marqués, rien d’effacé ni d’emporté qui ne soit au joueur', () => {
  const paths = DATA_ENTRIES.map((e) => e.path.replace(/\/$/, '').toLowerCase());
  assert.deepEqual(paths.filter((p, i) => paths.indexOf(p) !== i), []);
  for (const e of DATA_ENTRIES) {
    if (e.strict) assert.ok(e.path.endsWith('/'), e.path);
    if (e.erased || e.erasedOnDelete || e.inBundle) assert.equal(e.scope, 'profil', e.path);
  }
  assert.equal(dataEntryOf('amis/niveau.json')?.scope, 'profil');
  assert.equal(dataEntryOf('amis/pas-declare.json'), undefined);
  assert.equal(dataEntryOf('cache/images/a.png')?.scope, 'machine');
});

test('le paquet du compte n’écrit que des fichiers marqués « inBundle »', () => {
  const tmp = (p: string) => fs.mkdtempSync(path.join(os.tmpdir(), p));
  const a = tmp('cp-registre-a-');
  const avatar = `${'d'.repeat(64)}.png`;
  saveSocial(a, { ...newSocialState(new Date('2026-12-01T10:00:00Z')), avatar });
  fs.mkdirSync(path.dirname(avatarPath(a, avatar)), { recursive: true });
  fs.writeFileSync(avatarPath(a, avatar), 'image');
  saveLevels(levelsDir(a), { ...emptyLevels(), xp: 10 });
  saveProtection(a, { v: 1 });
  const b = tmp('cp-registre-b-');
  writeAccountBundle(b, readAccountBundle(a)!);
  const written = (fs.readdirSync(b, { recursive: true }) as string[])
    .filter((f) => fs.statSync(path.join(b, f)).isFile())
    .map((f) => f.split(path.sep).join('/'));
  assert.equal(written.length, 4);
  for (const rel of written) assert.equal(dataEntryOf(rel)?.inBundle, true, rel);
});

test('chaque réglage de medias.json a sa portée', () => {
  for (const key of Object.keys(DEFAULT_MENU_MEDIA_SETTINGS)) assert.ok(key in MENU_MEDIA_SCOPES, `medias.json : classe « ${key} » dans MENU_MEDIA_SCOPES (data-files.ts)`);
});
