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

  return function problems(source: Source): string[] {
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
  };
}

test('tout fichier construit sur le dossier des données est au registre', () => {
  const files = [path.join(REPO_ROOT, 'app', 'src'), path.join(REPO_ROOT, 'packages', 'core', 'src')]
    .flatMap((dir) => sources(dir))
    .map((file) => parse(path.relative(REPO_ROOT, file).split(path.sep).join('/'), fs.readFileSync(file, 'utf8')));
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
    if (e.erased || e.inBundle) assert.equal(e.scope, 'profil', e.path);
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
