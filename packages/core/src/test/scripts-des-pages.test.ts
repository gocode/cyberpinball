// Scripts des pages : une page (app/renderer/**/*.html) charge le script de chaque fonction que ses
// scripts appellent. Les scripts du rendu partagent leurs fonctions par le global de la fenêtre :
// une page qui reprend un script sans ceux dont il dépend ne le découvre qu'à l'exécution, par une
// ReferenceError qui laisse l'écran vide. Le 10/12/2026, les règles en partie (in-game-menu.html)
// chargeaient guide.js sans guide-calage.js : sur une table qui a une vidéo « Plateau » (Retour vers
// le futur), la première page du guide restait vierge.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

const REPO = path.join(__dirname, '..', '..', '..', '..');
const RENDERER = path.join(REPO, 'app', 'renderer');

function walk(dir: string, ext: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(full, ext);
    return e.name.endsWith(ext) ? [full] : [];
  });
}

/**
 * Le code sans ses commentaires ni le texte de ses chaînes (une phrase « voir foo() », un shader GLSL
 * ne sont pas des appels) ; d'un gabarit `…`, seules ses expressions ${…} restent.
 */
function code(file: string): string {
  return fs
    .readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''")
    .replace(/`(?:[^`\\]|\\.)*`/g, (tpl) => ` ${[...tpl.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]).join(' ; ')} `);
}

/** Fonctions déclarées au premier niveau d'un script (celles que la fenêtre partage). */
function declared(source: string): Set<string> {
  return new Set([...source.matchAll(/^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/gm)].map((m) => m[1]!));
}

const scripts = walk(RENDERER, '.js');
const defs = new Map<string, string[]>();
const sources = new Map<string, string>();
for (const file of scripts) {
  const source = code(file);
  sources.set(file, source);
  for (const name of declared(source)) defs.set(name, [...(defs.get(name) ?? []), file]);
}

function boundLocally(source: string, name: string): boolean {
  const n = name.replace(/\$/g, '\\$');
  return [
    `(?:function\\s+|(?:const|let|var|class)\\s+)${n}\\b`, // fonction interne, variable
    `^\\s*(?:async\\s+|static\\s+|get\\s+|set\\s+)*${n}\\s*\\([^)]*\\)\\s*\\{`, // méthode d'une classe ou d'un objet
    `[(,]\\s*${n}\\s*(?:[,)=]|\\)\\s*=>)`, // paramètre
    `[{,]\\s*${n}\\s*[,}]`, // déstructuration
  ].some((re) => new RegExp(re, 'm').test(source));
}

/** Les scripts locaux d'une page, dans l'ordre (la page du téléphone reçoit les scripts communs du rendu à côté d'elle). */
function pageScripts(html: string): string[] {
  const text = fs.readFileSync(html, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  return [...text.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)]
    .map((m) => m[1]!)
    .filter((src) => !/^[a-z]+:/i.test(src))
    .map((src) => {
      const file = path.resolve(path.dirname(html), src.split(/[?#]/)[0]!);
      const shared = path.join(RENDERER, path.basename(file));
      return fs.existsSync(file) || !fs.existsSync(shared) ? file : shared;
    })
    .filter((file) => file.startsWith(RENDERER) && fs.existsSync(file));
}

test('chaque page charge le script des fonctions que ses scripts appellent', () => {
  const missing: string[] = [];
  for (const html of walk(RENDERER, '.html')) {
    const loaded = pageScripts(html);
    if (!loaded.length) continue;
    const available = new Set(loaded.flatMap((file) => [...declared(sources.get(file) ?? '')]));
    for (const file of loaded) {
      const source = sources.get(file) ?? '';
      const called = new Set([...source.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]!));
      for (const name of called) {
        const where = defs.get(name);
        if (!where || available.has(name)) continue;
        // Appel gardé (« typeof foo === 'function' ») : le script prévoit la page qui ne l'a pas.
        if (new RegExp(`typeof\\s+${name.replace(/\$/g, '\\$')}\\b`).test(source)) continue;
        // Un nom lié dans le script même (fonction interne, variable, paramètre, méthode d'une classe)
        // n'est pas la fonction d'un autre script.
        if (boundLocally(source, name)) continue;
        const rel = (f: string) => path.relative(RENDERER, f).replace(/\\/g, '/');
        missing.push(`${rel(html)} : ${rel(file)} appelle ${name}(), défini dans ${where.map(rel).join(', ')}, que la page ne charge pas`);
      }
    }
  }
  assert.deepEqual(missing, [], `Scripts manquants :\n${missing.join('\n')}`);
});

test('le banc voit le défaut du 10/12/2026 : guide.js sans guide-calage.js', () => {
  const guide = path.join(RENDERER, 'guide.js');
  const called = [...(sources.get(guide) ?? '').matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]!);
  assert.ok(called.includes('gcBackdrop'), 'guide.js appelle gcBackdrop');
  assert.deepEqual(defs.get('gcBackdrop')?.map((f) => path.basename(f)), ['guide-calage.js']);
});
