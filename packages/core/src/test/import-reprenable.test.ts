// Import reprenable (importjournal.ts) : « Installer » copiait tout d'un bloc, sans trace, et une
// coupure (disque plein, fermeture, veille, plantage) laissait des tables à moitié installées après
// une longue attente. Invariants : une interruption à n'importe quelle étape, suivie de la reprise,
// donne exactement ce que donne une copie sans coupure ; aucune table n'est visible à moitié
// (aucun fichier provisoire sous un vrai nom, un .info n'existe que pour une table complète) ;
// reprendre ne refait pas ce qui est fini ; l'installation d'origine d'une copie n'est jamais touchée.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { findPartialCopies } from '../copytree';
import { diagnose, scriptFacts } from '../doctor';
import { applyOps, samePath } from '../fileops';
import { scanTables } from '../tables';
import { discardInstall, InstallPendingError, pendingInstall, resumeInstall, runInstall, type InstallJob, type InstallProgress } from '../importjournal';
import { planImport } from '../tableimport';

const GAMES = ['Addams Family (Bally 1992)', 'Batman Forever (Sega 1995)', 'Ace Of Speed (2021)', 'Iron Man (Stern 2014)'];

function write(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

interface World {
  root: string;
  job: InstallJob;
  journal: string;
  /** Dossiers d'origine : celui des copies, celui des déplacements. */
  copied: string;
  moved: string;
}

/** Une ancienne installation : deux jeux copiés, deux déplacés, chacun avec son fond de scène et sa musique. */
function world(): World {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-reprise-'));
  const copied = path.join(root, 'ancienne', 'Tables');
  const moved = path.join(root, 'archives', 'Tables');
  GAMES.forEach((game, i) => {
    const base = i < 2 ? copied : moved;
    write(path.join(base, `${game}.vpx`), `vpx ${game} `.repeat(200));
    write(path.join(base, `${game}.directb2s`), `backglass ${game}`);
    write(path.join(base, `${game}.vbs`), `script ${game}`);
  });
  const sources = [
    { path: copied, mode: 'copy' as const, label: 'ancienne' },
    { path: moved, mode: 'move' as const, label: 'archives' },
  ];
  const tablesDir = path.join(root, 'bibliotheque', 'Tables');
  const plan = planImport(sources, { tablesDir });
  assert.equal(plan.tables.length, 4);
  const job: InstallJob = {
    tables: plan.tables,
    roms: plan.roms,
    archives: [],
    trashDir: path.join(root, 'bibliotheque', 'trash', 'import'),
    cleanupRoots: [path.join(root, 'archives')],
  };
  return { root, job, journal: path.join(root, 'bibliotheque', 'import-journal'), copied, moved };
}

/** Chaque fichier sous `dir` : chemin relatif et empreinte, sans la corbeille ni le journal. */
function snapshot(dir: string, skip: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  const visit = (current: string) => {
    for (const e of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, e.name);
      if (skip.some((s) => full.toLowerCase().startsWith(s.toLowerCase()))) continue;
      if (e.isDirectory()) visit(full);
      else out[path.relative(dir, full)] = crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex');
    }
  };
  if (fs.existsSync(dir)) visit(dir);
  return out;
}

const libraryOf = (w: World) => snapshot(path.join(w.root, 'bibliotheque'), [w.journal, path.join(w.root, 'bibliotheque', 'trash')]);

/** Le résultat d'une copie sans coupure, et le nombre de morceaux qu'elle compte. */
function reference(): { library: Record<string, string>; origins: Record<string, string>; actions: number } {
  const w = world();
  let actions = 0;
  runInstall(w.journal, w.job, { beforeAction: () => void actions++ });
  const out = { library: libraryOf(w), origins: snapshot(path.join(w.root, 'archives')), actions };
  fs.rmSync(w.root, { recursive: true, force: true });
  return out;
}

class Cut extends Error {}

/** Rien de visible à moitié : pas de nom provisoire, et un .info seulement pour une table complète. */
function assertNothingHalfInstalled(w: World): void {
  const library = path.join(w.root, 'bibliotheque');
  assert.deepEqual(findPartialCopies(library).filter((f) => !f.startsWith(w.journal)), [], 'aucun fichier provisoire ne doit rester sous un vrai nom');
  for (const table of w.job.tables) {
    if (!fs.existsSync(table.infoFile)) continue;
    for (const step of table.steps.filter((s) => s.kind === 'table')) assert.ok(fs.existsSync(step.to), `${table.title} a son .info sans ${step.target}`);
  }
}

test('interruption à chaque étape, puis reprise : le même résultat qu’une copie sans coupure', () => {
  const ref = reference();
  assert.ok(ref.actions >= 8, `assez de morceaux pour que l'essai compte (${ref.actions})`);
  for (let cut = 0; cut < ref.actions; cut++) {
    const w = world();
    let seen = 0;
    assert.throws(() => runInstall(w.journal, w.job, { beforeAction: () => { if (seen++ === cut) throw new Cut(`coupure ${cut}`); } }), Cut);
    const pending = pendingInstall(w.journal);
    assert.ok(pending, `coupure ${cut} : l'import inachevé est proposé`);
    assert.equal(pending.error, `coupure ${cut}`);
    assertNothingHalfInstalled(w);
    // Un autre lancement : il lit le journal, rien d'autre.
    assert.equal(resumeInstall(w.journal), true);
    assert.equal(pendingInstall(w.journal), undefined, 'fini : le journal part');
    assert.deepEqual(libraryOf(w), ref.library, `coupure ${cut} : la bibliothèque diffère d'une copie sans coupure`);
    assert.deepEqual(snapshot(path.join(w.root, 'archives')), ref.origins, `coupure ${cut} : l'origine déplacée diffère`);
    assertNothingHalfInstalled(w);
    fs.rmSync(w.root, { recursive: true, force: true });
  }
});

test('coupures répétées : chaque reprise avance, la dernière finit', () => {
  const ref = reference();
  const w = world();
  let attempts = 0;
  // Une coupure tous les trois morceaux : le journal doit avancer d'une reprise à l'autre.
  const cutEvery = (n: number) => {
    let seen = 0;
    return { beforeAction: () => { if (++seen % n === 0) throw new Cut('coupure'); } };
  };
  try {
    runInstall(w.journal, w.job, cutEvery(3));
  } catch (error) {
    assert.ok(error instanceof Cut);
  }
  let last = pendingInstall(w.journal)!.done;
  while (pendingInstall(w.journal) && attempts++ < 50) {
    try {
      resumeInstall(w.journal, cutEvery(3));
    } catch (error) {
      assert.ok(error instanceof Cut);
    }
    const now = pendingInstall(w.journal);
    if (now) {
      assert.ok(now.done >= last, 'le journal ne recule jamais');
      last = now.done;
    }
  }
  assert.equal(pendingInstall(w.journal), undefined);
  assert.deepEqual(libraryOf(w), ref.library);
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('disque plein au milieu d’un fichier : aucun fichier tronqué sous son nom, la reprise le refait en entier', () => {
  const ref = reference();
  const w = world();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const real: typeof fs = require('node:fs');
  const original = real.copyFileSync;
  let calls = 0;
  // La 5e copie écrit la moitié du fichier puis échoue : ce que fait un disque plein.
  real.copyFileSync = ((from: fs.PathLike, to: fs.PathLike, mode?: number) => {
    if (++calls === 5) {
      fs.writeFileSync(to, fs.readFileSync(from).subarray(0, 7));
      throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
    }
    return original(from, to, mode);
  }) as typeof fs.copyFileSync;
  try {
    assert.throws(() => runInstall(w.journal, w.job), /ENOSPC/);
  } finally {
    real.copyFileSync = original;
  }
  const pending = pendingInstall(w.journal);
  assert.ok(pending);
  assert.match(pending.error ?? '', /ENOSPC/);
  assertNothingHalfInstalled(w);
  resumeInstall(w.journal);
  assert.deepEqual(libraryOf(w), ref.library);
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('plantage net (aucune erreur rattrapée) : un nom provisoire resté dans la table est balayé à la reprise', () => {
  const ref = reference();
  const w = world();
  assert.throws(() => runInstall(w.journal, w.job, { beforeAction: (unit, key) => { if (unit === 1 && key === 'w') throw new Cut('x'); } }), Cut);
  // La coupure a laissé, dans la table en cours, un morceau de copie que personne n'a pu défaire.
  const folder = w.job.tables[1]!.folder;
  write(path.join(folder, 'music', 'theme.mp3.partiel-4242'), 'moitié');
  write(path.join(folder, `${path.basename(folder)}.info.tmp-4242`), '{');
  assert.equal(resumeInstall(w.journal), true);
  assert.deepEqual(libraryOf(w), ref.library);
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('reprendre ne refait pas ce qui est fini', () => {
  const w = world();
  let seen = 0;
  assert.throws(() => runInstall(w.journal, w.job, { beforeAction: (unit) => { if (unit === 2 && seen++ === 0) throw new Cut('x'); } }), Cut);
  const before = path.join(w.job.tables[0]!.folder, fs.readdirSync(w.job.tables[0]!.folder).find((f) => f.endsWith('.vpx'))!);
  const time = fs.statSync(before).mtimeMs;
  const units: number[] = [];
  resumeInstall(w.journal, { beforeAction: (unit) => void (units.includes(unit) || units.push(unit)) });
  assert.deepEqual(units, [2, 3], 'seuls la table interrompue et la suivante sont refaites');
  assert.equal(fs.statSync(before).mtimeMs, time, 'une table finie n’est pas retouchée');
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('l’installation d’origine d’une copie n’est jamais modifiée, coupures comprises', () => {
  const w = world();
  const before = snapshot(w.copied);
  let seen = 0;
  assert.throws(() => runInstall(w.journal, w.job, { beforeAction: () => { if (seen++ === 4) throw new Cut('x'); } }), Cut);
  assert.deepEqual(snapshot(w.copied), before);
  resumeInstall(w.journal);
  assert.deepEqual(snapshot(w.copied), before);
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('progression : table N sur M, taille traitée qui ne recule pas, reprise signalée', () => {
  const w = world();
  const events: InstallProgress[] = [];
  let seen = 0;
  assert.throws(() => runInstall(w.journal, w.job, { onProgress: (p) => events.push(p), beforeAction: (unit) => { if (unit === 2 && seen++ === 0) throw new Cut('x'); } }), Cut);
  assert.deepEqual(events.map((e) => [e.index, e.phase]), [[1, 'start'], [1, 'done'], [2, 'start'], [2, 'done'], [3, 'start']]);
  const pending = pendingInstall(w.journal)!;
  assert.equal(pending.tables, 4);
  assert.equal(pending.tablesDone, 2);
  assert.equal(pending.interrupted, w.job.tables[2]!.title);
  assert.ok(pending.bytes > 0);
  resumeInstall(w.journal, { onProgress: (p) => events.push(p) });
  const bytes = events.map((e) => e.bytes);
  assert.deepEqual(bytes, [...bytes].sort((a, b) => a - b));
  assert.ok(events.every((e) => e.total === 4 && e.tables === 4));
  assert.equal(events.at(-1)!.phase, 'done');
  assert.equal(events.at(-1)!.index, 4);
  assert.ok(events.slice(5).every((e) => e.resumed));
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('un import inachevé ne se laisse pas écraser par un autre ; l’abandonner le laisse installé tel quel', () => {
  const w = world();
  let seen = 0;
  assert.throws(() => runInstall(w.journal, w.job, { beforeAction: () => { if (seen++ === 6) throw new Cut('x'); } }), Cut);
  assert.throws(() => runInstall(w.journal, w.job), InstallPendingError);
  assert.ok(pendingInstall(w.journal), 'le refus laisse le journal intact');
  const folder = w.job.tables.find((t) => !fs.existsSync(t.infoFile))!.folder;
  write(path.join(folder, 'x.mp4.partiel-1'), 'moitié');
  discardInstall(w.journal);
  assert.equal(pendingInstall(w.journal), undefined);
  assert.equal(fs.existsSync(w.journal), false);
  assert.deepEqual(findPartialCopies(path.join(w.root, 'bibliotheque')), []);
  assert.equal(resumeInstall(w.journal), false, 'rien à reprendre');
  fs.rmSync(w.root, { recursive: true, force: true });
});

test('une table déjà abîmée par une copie coupée : le médecin la repère et la répare', () => {
  const w = world();
  runInstall(w.journal, w.job);
  const table = w.job.tables[0]!;
  write(path.join(table.folder, 'intro.mp4.partiel-77'), 'x'.repeat(100));
  assert.equal(findPartialCopies(table.folder).length, 1);
  const tablesDir = path.join(w.root, 'bibliotheque', 'Tables');
  const entry = scanTables(tablesDir).find((e) => samePath(e.folder, table.folder))!;
  const finding = diagnose(entry, { tablesDir, script: scriptFacts('') }).find((f) => f.code === 'copyInterrupted');
  assert.ok(finding, 'le médecin signale le fichier d’une copie coupée');
  assert.deepEqual(finding.fix?.ops.map((o) => o.op), ['delete']);
  applyOps(finding.fix!.ops, { trashDir: w.job.trashDir });
  assert.deepEqual(findPartialCopies(table.folder), []);
  fs.rmSync(w.root, { recursive: true, force: true });
});
