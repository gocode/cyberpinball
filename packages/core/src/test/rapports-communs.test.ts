// Erreurs revenues dans les rapports de plusieurs bornes (28/12/2026). Invariants : un effet LED déclenché
// après l'heure de l'image ne la fait pas tomber ; un type koffi ne se déclare qu'une fois ; un programme
// lancé avec une entrée a son écouteur d'erreur (EPIPE) ; un écran qui s'éteint ne fait pas tomber la
// lecture des écrans ; un dossier de travail tenu par Windows ne fait pas échouer le travail.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { createDofScene, createGrilleScene, dofScenePalette, readTextWithRetry, removeWorkFolder } from '../index';
import { REPO_ROOT } from './i18n-scan';

const { readSettling } = require(path.join(REPO_ROOT, 'packages', 'win-displays', 'dist', 'lecture-stable.js')) as { readSettling<T>(read: (strict: boolean) => T): T };

const KINDS = ['flipper', 'sling', 'bumper', 'launch', 'ball-start', 'drain', 'kicker', 'target', 'spinner', 'ramp', 'rollover', 'award', 'jackpot', 'multiball', 'tilt', 'game-start', 'game-over', 'flasher', 'other'] as const;
const palette = dofScenePalette('#ff2080', ['#ff2080', '#20c0ff', '#ffe040']);
type Strip = Parameters<ReturnType<typeof createDofScene>['render']>[0];
const strip = { name: 'Bande', width: 4, height: 30 } as Strip;
/** L'erreur ne sortait que d'une bande d'une LED de haut : les autres formes la cachaient. */
const strips = [strip, { name: 'Ligne', width: 60, height: 1 } as Strip, { name: 'Matrice', width: 32, height: 8 } as Strip];

test('LED : un effet né juste après l’heure de l’image la laisse entière', () => {
  for (const kind of KINDS) {
    for (const ahead of [1, 15, 500]) {
      const scene = createDofScene(palette, 1);
      scene.trigger(kind, 'center', 10_000 + ahead);
      for (const st of strips) assert.equal(scene.render(st, 10_000).length, st.width * st.height * 3, `${kind}, ${ahead} ms, ${st.name}`);
      const grille = createGrilleScene(palette);
      grille.trigger(kind, 'center', 10_000 + ahead);
      assert.ok(grille.render('left', { width: 1, height: 16 }, 10_000).every((v) => Number.isFinite(v)), `${kind}, grille`);
    }
  }
});

test('LED : horloge reculée d’une heure, l’effet s’efface au lieu de rester allumé', () => {
  const scene = createDofScene(palette, 1);
  scene.trigger('jackpot', 'center', 3_600_000);
  assert.equal(scene.busy(0), false);
  assert.ok(scene.render(strip, 0).every((v) => v === 0));
});

/** Tous les fichiers TypeScript livrés (sans les tests). */
function sources(): { rel: string; text: string }[] {
  const out: { rel: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'test' || e.name === 'node_modules' || e.name === 'dist') continue;
      const file = path.join(dir, e.name);
      if (e.isDirectory()) walk(file);
      else if (e.name.endsWith('.ts')) out.push({ rel: path.relative(REPO_ROOT, file), text: fs.readFileSync(file, 'utf8') });
    }
  };
  walk(path.join(REPO_ROOT, 'app', 'src'));
  for (const p of fs.readdirSync(path.join(REPO_ROOT, 'packages'))) {
    const src = path.join(REPO_ROOT, 'packages', p, 'src');
    if (fs.existsSync(src)) walk(src);
  }
  return out;
}

test('koffi : aucun type nommé n’est déclaré deux fois (« Duplicate type name »)', () => {
  const seen = new Map<string, string>();
  let count = 0;
  for (const { rel, text } of sources()) {
    const names = [
      ...[...text.matchAll(/koffi\.proto\(\s*['"`]([^'"`]+)['"`]/g)].map((m) => /(\w+)\s*\(/.exec(m[1]!)?.[1]),
      ...[...text.matchAll(/koffi\.(?:struct|opaque|union|alias)\(\s*['"`](\w+)['"`]/g)].map((m) => m[1]),
      ...[...text.matchAll(/koffi\.pointer\(\s*['"`](\w+)['"`]\s*,\s*koffi\./g)].map((m) => m[1]),
    ];
    for (const name of names) {
      if (!name) continue;
      count++;
      assert.equal(seen.get(name), undefined, `${name} déclaré dans ${seen.get(name)} et dans ${rel}`);
      seen.set(name, rel);
    }
  }
  assert.ok(count > 20, 'les déclarations sont bien relevées');
});

test('page fermée : une vue n’a plus de webContents, sa garde ne tombe pas (« reading isDestroyed »)', () => {
  for (const { rel, text } of sources()) {
    assert.doesNotMatch(text, /(?:\b\w+\.view|\bview|\bv)\.webContents\.isDestroyed\(\)/, `${rel} : écrire view.webContents?.isDestroyed()`);
  }
});

test('programme lancé avec une entrée : un écouteur d’erreur par lancement', () => {
  let count = 0;
  for (const { rel, text } of sources()) {
    const piped = (text.match(/stdio:\s*\[\s*'pipe'/g) ?? []).length;
    const writes = /\.stdin!?\??\.(write|end)\(/.test(text);
    if (!writes) continue;
    count++;
    const guarded = (text.match(/stdin!?\??\.on\('error'/g) ?? []).length;
    assert.ok(guarded >= Math.max(1, piped), `${rel} : ${piped} lancement(s) avec une entrée, ${guarded} écouteur(s) « error »`);
  }
  assert.ok(count >= 5, 'les fichiers qui écrivent à un programme sont bien relevés');
});

test('écrans : une lecture qui échoue se refait, la dernière tolère un écran sans nom', () => {
  const calls: boolean[] = [];
  assert.equal(readSettling((strict) => (calls.push(strict), 'lu')), 'lu');
  assert.deepEqual(calls, [true], 'sans erreur, une seule lecture');
  calls.length = 0;
  const vanishing = (strict: boolean) => {
    calls.push(strict);
    if (strict) throw new Error('code Win32 31');
    return 'sans nom';
  };
  assert.equal(readSettling(vanishing), 'sans nom');
  assert.deepEqual(calls, [true, true, false]);
  assert.throws(() => readSettling(() => { throw new Error('refus'); }), /refus/, 'une vraie panne remonte');
});

test('dossier de travail : effacé, absent ou tenu par Windows, jamais d’exception', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-travail-'));
  fs.writeFileSync(path.join(dir, 'a.txt'), 'a');
  assert.equal(await removeWorkFolder(dir), true);
  assert.equal(fs.existsSync(dir), false);
  assert.equal(await removeWorkFolder(dir), true, 'déjà absent');
  assert.equal(await removeWorkFolder(dir, () => Promise.reject(new Error('ENOTEMPTY'))), false);
  for (const rel of ['app/src/media-sites.ts', 'app/src/rom-music.ts']) {
    assert.doesNotMatch(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'), /rmSync\([^\n]*recursive: true/, `${rel} passe par removeWorkFolder`);
  }
});

test('lecture : une erreur passagère de Windows se relit, un fichier absent se dit aussitôt', () => {
  const fail = (code: string) => Object.assign(new Error(code), { code });
  let left = 2;
  const read = () => {
    if (left-- > 0) throw fail('UNKNOWN');
    return 'ok';
  };
  assert.equal(readTextWithRetry('x', { read, sleep: () => {} }), 'ok');
  let calls = 0;
  assert.throws(() => readTextWithRetry('x', { read: () => { calls++; throw fail('ENOENT'); }, sleep: () => {} }), /ENOENT/);
  assert.equal(calls, 1);
  assert.throws(() => readTextWithRetry('x', { read: () => { throw fail('UNKNOWN'); }, sleep: () => {} }), /UNKNOWN/);
});
