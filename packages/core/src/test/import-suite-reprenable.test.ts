// La suite d'un import (app/src/import-suite.ts) : ce que fait install() après la copie des fichiers (lectures de
// scripts, version du menu d'origine, cadrage d'origine, réparations des PuP-Packs, provenance, médias, collections
// de Popper). Invariant : un import coupé à N'IMPORTE QUEL geste de cette suite, puis repris, donne exactement le
// résultat d'un import sans coupure (.info, cadrage, collections, médias), sans refaire une table finie ; la suite
// reste sur le disque tant qu'elle n'est pas finie, et s'efface ensuite.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

// Le module de l'application se charge par require (jamais par import : le cœur ne compile pas les sources de l'app).
/* eslint-disable @typescript-eslint/no-explicit-any */
type Suite = any;
type Deps = Record<string, (...args: any[]) => any>;
const suiteModule = require(path.join(REPO_ROOT, 'app', 'dist', 'import-suite.js')) as Record<string, any>;
const { clearSuite, finishInstall, loadSuite, pendingSuite, saveSuite } = suiteModule as { [k: string]: any };

const TABLES = 4;

function workspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-suite-'));
  const files: string[] = [];
  for (let i = 1; i <= TABLES; i++) {
    const folder = path.join(root, `Table ${i}`);
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, `table${i}.vpx`);
    fs.writeFileSync(file, `vpx ${i}`);
    files.push(file);
  }
  const suite: Suite = {
    v: 1,
    startedAt: '2026-12-14T10:00:00.000Z',
    scripts: files.map((f, i): [string, never] => [`origine/table${i + 1}.vpx`, { rom: `rom${i + 1}` } as never]),
    tables: files.map((f, i) => ({ folder: path.dirname(f), files: [{ from: `origine/table${i + 1}.vpx`, to: f }] })),
    linkedFolders: [path.join(root, 'Table 1'), path.join(root, 'Table ROM seule')],
    origins: [[path.resolve(files[1]!).toLowerCase(), { vpx: 'origine/table2.vpx', exe: 'vpx-10.7.exe' }]],
    copied: files.map((f) => path.resolve(f).toLowerCase()),
    menuFacts: [[files[0]!, { version: '1.2', vpsId: 'abc' }]],
    medias: 3,
    confirm: [{ id: 'vps:table1' } as never],
    acquisition: { gameId: 'game', items: [] },
    collect: { layout: { root: 'C:\\vPinball', lists: ['Favoris', 'Années 90'] } as never, vpx: files },
    staging: path.join(root, 'staging'),
  };
  fs.mkdirSync(suite.staging!, { recursive: true });
  fs.mkdirSync(path.join(root, 'Table ROM seule'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Table ROM seule', 'rom-seule.vpx'), 'vpx');
  return { root, files, suite, dir: path.join(root, 'import-suite') };
}

/** Des gestes qui écrivent dans des fichiers : de quoi comparer deux imports octet pour octet. */
function deps(root: string, hook: (name: string) => void, calls: string[]): Deps {
  const put = (file: string, content: string) => fs.writeFileSync(file, content);
  const note = (name: string) => {
    calls.push(name);
    hook(name);
  };
  return {
    firstIn: (folder) => fs.readdirSync(folder).filter((f) => f.endsWith('.vpx')).map((f) => path.join(folder, f))[0],
    reload: () => note('reload'),
    rememberScript: (file: string, facts: unknown) => (note('script'), put(`${file}.script`, JSON.stringify(facts))),
    writeMenuFacts: (file: string, facts: unknown) => (note('menu'), put(`${file}.menu`, JSON.stringify(facts)), true),
    frame: (file, origin, copied) => (note(`frame:${path.basename(file)}`), put(`${file}.frame`, JSON.stringify({ origin, copied })), Boolean(origin)),
    repair: (file) => (note(`repair:${path.basename(file)}`), put(`${file}.pup`, 'ok')),
    noteSource: (acquisition, files) => (note('source'), put(path.join(root, 'source.json'), JSON.stringify({ acquisition, files: files.length }))),
    fillMedias: async (files) => {
      note('medias');
      for (const f of files) put(path.join(path.dirname(f), 'logo.png'), 'png');
      return [{ text: 'médias', tone: 'ok' }];
    },
    collect: (c) => {
      note('collect');
      put(path.join(root, 'collections.json'), JSON.stringify(c.vpx.map((v: string) => path.basename(v))));
      return [{ text: 'collection', tone: 'ok' }];
    },
    cleanupStaging: (staging) => (note('staging'), fs.rmSync(staging, { recursive: true, force: true })),
    noteConfirm: (entries: unknown[]) => (note('confirm'), put(path.join(root, 'a-confirmer.json'), JSON.stringify(entries)), { text: 'confirmer', tone: 'warning' }),
    noteToVerify: (files: string[]) => (note('verify'), put(path.join(root, 'a-verifier.json'), JSON.stringify(files.map((f) => path.basename(f))))),
    breathe: async () => undefined,
    hold: (run) => run(),
  };
}

/** Tous les fichiers du dossier de l'import (sauf le dossier de la suite), avec leur contenu. */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rel of (fs.readdirSync(root, { recursive: true }) as string[]).sort()) {
    if (rel.split(path.sep)[0] === 'import-suite') continue;
    const file = path.join(root, rel);
    if (fs.statSync(file).isFile()) out[rel] = fs.readFileSync(file, 'utf8');
  }
  return out;
}

class Cut extends Error {}

test('sans coupure : tout est fait, et la suite s’efface', async () => {
  const w = workspace();
  try {
    saveSuite(w.dir, w.suite);
    assert.equal(pendingSuite(w.dir)?.tables, TABLES);
    const calls: string[] = [];
    const { checked, added } = await finishInstall(w.dir, loadSuite(w.dir)!, deps(w.root, () => undefined, calls));
    assert.equal(checked.length, TABLES + 1, 'les quatre tables copiées, plus celle que seule une ROM relie');
    assert.equal(added.length, 3, 'médias, collections et choix à confirmer dits');
    assert.ok(fs.existsSync(path.join(w.root, 'a-confirmer.json')) && fs.existsSync(path.join(w.root, 'a-verifier.json')), 'choix à confirmer et tables à vérifier gardés, même après une reprise');
    assert.equal(fs.existsSync(w.dir), false);
    assert.equal(pendingSuite(w.dir), undefined);
    assert.ok(fs.existsSync(`${w.files[1]}.frame`) && fs.readFileSync(`${w.files[1]}.frame`, 'utf8').includes('vpx-10.7.exe'), 'le cadrage d’origine est figé d’après l’indice');
    assert.ok(fs.existsSync(path.join(w.root, 'collections.json')));
    assert.ok(fs.existsSync(path.join(w.root, 'Table 1', 'logo.png')));
  } finally {
    fs.rmSync(w.root, { recursive: true, force: true });
  }
});

test('coupé à chaque geste, puis repris : le même résultat qu’un import sans coupure', async () => {
  const reference = workspace();
  let total = 0;
  let expected: Record<string, string>;
  try {
    saveSuite(reference.dir, reference.suite);
    const calls: string[] = [];
    await finishInstall(reference.dir, loadSuite(reference.dir)!, deps(reference.root, () => undefined, calls));
    total = calls.length;
    expected = snapshot(reference.root);
  } finally {
    fs.rmSync(reference.root, { recursive: true, force: true });
  }
  assert.ok(total > 15, 'assez de gestes pour que le test coupe vraiment partout');
  const redone: Record<string, number> = {};
  for (let cutAt = 1; cutAt <= total; cutAt++) {
    const w = workspace();
    try {
      saveSuite(w.dir, w.suite);
      let n = 0;
      const first: string[] = [];
      await assert.rejects(
        finishInstall(w.dir, loadSuite(w.dir)!, deps(w.root, () => { if (++n === cutAt) throw new Cut(`coupure au geste ${cutAt}`); }, first)),
        Cut,
      );
      // Le geste coupé n'a peut-être rien écrit : la suite reste, prête à reprendre.
      assert.ok(pendingSuite(w.dir), `coupure ${cutAt} : la suite reste sur le disque`);
      const second: string[] = [];
      await finishInstall(w.dir, loadSuite(w.dir)!, deps(w.root, () => undefined, second));
      assert.deepEqual(snapshot(w.root), expected, `coupure au geste ${cutAt} : résultat différent d’un import sans coupure`);
      assert.equal(fs.existsSync(w.dir), false, `coupure ${cutAt} : la suite s’efface à la fin`);
      // Rien de fini n'est refait : seul le geste coupé (et son étape) repasse.
      for (const name of first.filter((c) => c.startsWith('frame:') || c.startsWith('repair:'))) {
        if (second.includes(name)) redone[name] = (redone[name] ?? 0) + 1;
      }
      const framed = first.filter((c) => c.startsWith('frame:')).length;
      assert.ok(second.filter((c) => c.startsWith('frame:')).length <= TABLES + 1 - framed + 1, `coupure ${cutAt} : une table finie a été refaite`);
    } finally {
      fs.rmSync(w.root, { recursive: true, force: true });
    }
  }
});

test('coupures répétées : chaque reprise avance, jusqu’au bout', async () => {
  const reference = workspace();
  let expected: Record<string, string>;
  try {
    saveSuite(reference.dir, reference.suite);
    await finishInstall(reference.dir, loadSuite(reference.dir)!, deps(reference.root, () => undefined, []));
    expected = snapshot(reference.root);
  } finally {
    fs.rmSync(reference.root, { recursive: true, force: true });
  }
  const w = workspace();
  try {
    saveSuite(w.dir, w.suite);
    let rounds = 0;
    for (;;) {
      const loaded = loadSuite(w.dir);
      if (!loaded) break;
      assert.ok(++rounds < 100, 'les reprises n’avancent pas');
      let n = 0;
      try {
        // Coupé à chaque 7e geste : sans progrès noté entre deux reprises, la boucle ne finirait jamais.
        await finishInstall(w.dir, loaded, deps(w.root, () => { if (++n % 7 === 0) throw new Cut('coupure'); }, []));
      } catch (error) {
        if (!(error instanceof Cut)) throw error;
      }
    }
    assert.deepEqual(snapshot(w.root), expected);
    assert.ok(rounds > 1, 'le test a bien coupé');
  } finally {
    fs.rmSync(w.root, { recursive: true, force: true });
  }
});

test('une suite illisible ou d’une autre version n’est pas reprise ; clearSuite l’efface', () => {
  const w = workspace();
  try {
    fs.mkdirSync(w.dir, { recursive: true });
    fs.writeFileSync(path.join(w.dir, 'suite.json'), '{ pas du json');
    assert.equal(loadSuite(w.dir), undefined);
    fs.writeFileSync(path.join(w.dir, 'suite.json'), JSON.stringify({ v: 99 }));
    assert.equal(pendingSuite(w.dir), undefined);
    clearSuite(w.dir);
    assert.equal(fs.existsSync(w.dir), false);
  } finally {
    fs.rmSync(w.root, { recursive: true, force: true });
  }
});
