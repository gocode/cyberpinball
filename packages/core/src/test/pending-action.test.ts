// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// Action validée qui n'a pas fini (app/src/pending-action.ts). 29/11/2026 : dans les réglages, l'assistant
// ou le front-end, une validation qui prenait quelques secondes ne montrait rien : on croyait l'écran figé,
// on réappuyait. Deux gardes : le point unique se comporte comme promis (200 ms, ignorée pendant le travail,
// consignée après 2 s), et aucun gestionnaire de touche ne lance une promesse sans passer par lui.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

interface View {
  label: string;
  since: number;
  target?: string;
}
interface Pending {
  busy(): boolean;
  view(): View | undefined;
  run<T>(name: string, work: () => T, options?: { target?: string; stale?: () => boolean }): T | undefined;
  runDeferred<T>(name: string, work: () => T | Promise<T>, options?: { target?: string; stale?: () => boolean }): Promise<T | undefined>;
}
const { createPending } = require(path.join(REPO_ROOT, 'app', 'dist', 'pending-action.js')) as {
  createPending(deps: Record<string, unknown>): Pending;
};

/** Une horloge et des minuteries que le test fait avancer : aucune attente réelle. */
function harness() {
  let time = 1000;
  let changes = 0;
  const timers: { at: number; run: () => void }[] = [];
  const logs: string[] = [];
  const pending = createPending({
    onChange: () => changes++,
    now: () => time,
    setTimer: (run: () => void, ms: number) => {
      const timer = { at: time + ms, run };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer: unknown) => {
      const at = timers.indexOf(timer as (typeof timers)[number]);
      if (at >= 0) timers.splice(at, 1);
    },
    log: (line: string) => logs.push(line),
  });
  const advance = (ms: number) => {
    time += ms;
    for (const timer of timers.filter((t) => t.at <= time).sort((a, b) => a.at - b.at)) {
      timers.splice(timers.indexOf(timer), 1);
      timer.run();
    }
  };
  return { pending, advance, logs, changes: () => changes, timers };
}

/** Laisse passer les suites des promesses déjà résolues. */
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('un travail synchrone rend son résultat sans rien montrer ni laisser de minuterie', () => {
  const h = harness();
  assert.equal(h.pending.run('Enregistrer', () => 42), 42);
  assert.equal(h.pending.busy(), false);
  assert.equal(h.pending.view(), undefined);
  assert.equal(h.changes(), 0);
  assert.equal(h.timers.length, 0, 'la minuterie des 200 ms est retirée');
});

test('une action asynchrone rapide ne montre rien', async () => {
  const h = harness();
  const work = deferred<string>();
  const result = h.pending.run('Ouvrir', () => work.promise);
  assert.equal(h.pending.busy(), true);
  h.advance(150);
  assert.equal(h.pending.view(), undefined, 'avant 200 ms, rien à l’écran');
  work.resolve('ok');
  assert.equal(await result, 'ok');
  assert.equal(h.pending.busy(), false);
  assert.equal(h.changes(), 0);
  h.advance(500);
  assert.equal(h.changes(), 0, 'la minuterie ne montre pas une action finie');
});

test('au-delà de 200 ms l’état porte l’action en cours ; une nouvelle validation est ignorée jusqu’à sa fin', async () => {
  const h = harness();
  const work = deferred<string>();
  const result = h.pending.run('Supprimer la table', () => work.promise, { target: 'action-3' });
  h.advance(200);
  assert.deepEqual(h.pending.view(), { label: 'Supprimer la table', since: 1000, target: 'action-3' });
  assert.equal(h.changes(), 1);
  let second = 0;
  assert.equal(h.pending.run('Autre', () => ++second), undefined, 'la deuxième validation est ignorée');
  assert.equal(second, 0, 'son travail n’est pas lancé');
  work.resolve('fini');
  assert.equal(await result, 'fini');
  assert.equal(h.pending.view(), undefined);
  assert.equal(h.changes(), 2, 'l’écran est rediffusé à la fin');
  assert.equal(h.pending.run('Autre', () => ++second), 1, 'la suivante passe');
});

test('un rejet est rendu tel quel et libère la place', async () => {
  const h = harness();
  const work = deferred();
  const result = h.pending.run('Écrire', () => work.promise);
  work.reject(new Error('disque plein'));
  await assert.rejects(result as Promise<unknown>, /disque plein/);
  assert.equal(h.pending.busy(), false);
  assert.throws(() => h.pending.run('Écrire', () => { throw new Error('refusé'); }), /refusé/);
  assert.equal(h.pending.busy(), false, 'un travail synchrone qui échoue libère aussi la place');
});

test('une action de plus de 2 s est consignée avec son nom', async () => {
  const h = harness();
  const work = deferred();
  const result = h.pending.run('Relire les ROM', () => work.promise);
  h.advance(2400);
  work.resolve();
  await result;
  assert.equal(h.logs.length, 1);
  assert.match(h.logs[0]!, /Action lente : « Relire les ROM », 2\.4 s/);
  const quick = harness();
  const fast = deferred();
  const done = quick.pending.run('Rapide', () => fast.promise);
  quick.advance(1900);
  fast.resolve();
  await done;
  assert.deepEqual(quick.logs, [], 'sous 2 s, rien au journal');
});

test('une action dont l’écran a changé ne retient plus les validations (stale)', () => {
  const h = harness();
  let screen = 'liste';
  const forever = new Promise<void>(() => undefined);
  const before = screen;
  h.pending.run('Ajouter une table', () => forever, { stale: () => screen !== before });
  assert.equal(h.pending.busy(), true);
  screen = 'invite';
  assert.equal(h.pending.busy(), false, 'l’écran a changé : la place est libre');
  assert.equal(h.pending.run('Autre', () => 7), 7);
});

test('runDeferred : « en cours » part tout de suite, le travail commence ensuite, une validation en trop est ignorée', async () => {
  const h = harness();
  let ran = 0;
  const work = deferred<string>();
  const result = h.pending.runDeferred('Enregistrer la configuration', () => {
    ran++;
    return work.promise;
  });
  assert.equal(h.pending.view()?.label, 'Enregistrer la configuration');
  assert.equal(h.changes(), 1, 'l’état « en cours » est déjà parti');
  assert.equal(ran, 0, 'le travail attend que la page ait pu dessiner');
  assert.equal(await h.pending.runDeferred('Autre', () => 1), undefined, 'ignorée pendant le travail');
  h.advance(60);
  await flush();
  assert.equal(ran, 1);
  assert.equal(h.pending.busy(), true);
  work.resolve('écrit');
  assert.equal(await result, 'écrit');
  assert.equal(h.pending.busy(), false);
  assert.equal(h.changes(), 2);
});

// ---------------------------------------------------------------------------
// Aucun gestionnaire de touche ne lance une promesse sans passer par le point unique.

const APP_SRC = path.join(REPO_ROOT, 'app', 'src');

/** Les gestionnaires de touches et de clics des écrans, avec ce qu'ils lancent. */
const HANDLERS: { file: string; signature: string }[] = [
  { file: 'frontend.ts', signature: 'function handleKey(' },
  { file: 'library.ts', signature: 'function handleKey(' },
  { file: 'library.ts', signature: 'function handleAction(' },
  { file: 'settings.ts', signature: 'function handleKey(' },
  { file: 'settings.ts', signature: 'function handleAction(' },
  { file: 'wizard.ts', signature: 'function handleKey(' },
];

/** Le corps d'une fonction : de sa signature à l'accolade fermante de même retrait. */
function bodyOf(source: string, signature: string): string[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((line) => line.includes(signature) && /^\s*(export )?(async )?function /.test(line));
  assert.ok(start >= 0, `${signature} introuvable`);
  const indent = /^\s*/.exec(lines[start]!)![0];
  const end = lines.findIndex((line, i) => i > start && line === `${indent}}`);
  assert.ok(end > start, `fin de ${signature} introuvable`);
  return lines.slice(start, end + 1);
}

/** Une promesse lancée sans être attendue : `void f(...)`, ou une suite `.then(` / `.catch(` sur un appel. */
const LAUNCHES = /\bvoid\s+[\w.$]+\(|^\s*[\w.$]+\([^;]*\)\s*\.(then|catch|finally)\(/;

test('aucun gestionnaire de touche ne lance une promesse sans passer par pending-action (ou le déclarer par « // action-ok : »)', () => {
  const found: string[] = [];
  for (const { file, signature } of HANDLERS) {
    const lines = bodyOf(fs.readFileSync(path.join(APP_SRC, file), 'utf8'), signature);
    lines.forEach((line, i) => {
      if (!LAUNCHES.test(line)) return;
      // Le point unique peut s'étaler sur plusieurs lignes : `void pending` puis `.runDeferred(`.
      if (/\bpending\b/.test(line) || /action-ok\s*:/.test(line)) return;
      found.push(`${file} ${signature.trim()} +${i} : ${line.trim()}`);
    });
  }
  assert.deepEqual(found, [], 'une validation qui lance du travail asynchrone passe par pending.run / pending.runDeferred, ou dit pourquoi elle s’en passe : // action-ok : <raison>');
});

test('les écrans qui valident des actions passent par le point unique', () => {
  for (const file of ['library.ts', 'settings.ts', 'wizard.ts']) {
    const source = fs.readFileSync(path.join(APP_SRC, file), 'utf8');
    assert.match(source, /createPending\(/, `${file} crée son point unique d’actions en cours`);
    assert.match(source, /pending\s*\.(run|runDeferred)\(/, `${file} y fait passer des validations`);
    assert.match(source, /pending: .*pending\.view\(\)|pending\.view\(\)/, `${file} diffuse l’action en cours à ses pages`);
  }
  // Les pages la montrent toutes avec le même module.
  for (const [page, scripts] of [
    ['frontend.html', ['pending-action.js', 'pending-action.css']],
    ['settings.html', ['pending-action.js', 'pending-action.css']],
    ['screen.html', ['pending-action.js', 'pending-action.css']],
  ] as const) {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', page), 'utf8');
    for (const name of scripts) assert.ok(html.includes(name), `${page} charge ${name}`);
  }
});
