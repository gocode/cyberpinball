// Mise à jour légère sûre (17/12/2026) : le dossier de l'application n'est jamais laissé absent ou
// partiel, quel que soit l'échec ; un échec est mémorisé sur disque ; la preuve de démarrage
// (témoin) et le marqueur de mise en place se lisent comme prévu.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { renameUntil } from '../atomicwrite';
import { AppFolderMissingError, rollbackAppDir, swapAppDir } from '../update';
import {
  activeSwap,
  autoUpdateHeldBack,
  clearUpdateFailures,
  isAppFolder,
  lastSwapLines,
  loadUpdateFailures,
  recordUpdateFailure,
  repairAppDir,
  SWAP_LOG_START,
  SWAP_MAX_MS,
  updateFiles,
  updateRetryDelayMs,
  waitForWitness,
  writeSwapMarker,
  writeWitness,
} from '../update-safe';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-maj-sure-'));
const busy = () => Object.assign(new Error('resource busy'), { code: 'EBUSY' });
const real = (from: string, to: string) => fs.renameSync(from, to);

/** Une application entière (package.json + dist/main.js) dont `version` dit laquelle c'est. */
function makeApp(dir: string, version: string): void {
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ version }));
  fs.writeFileSync(path.join(dir, 'dist', 'main.js'), `// ${version}\n`);
}
const versionOf = (dir: string): string | undefined => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version;
  } catch {
    return undefined;
  }
};

function setup() {
  const dir = temp();
  const appDir = path.join(dir, 'app', 'resources', 'app');
  const staged = path.join(dir, 'downloads', 'application-0.3.0');
  makeApp(appDir, '0.2.0');
  makeApp(staged, '0.3.0');
  return { dir, appDir, staged, previous: `${appDir}.precedente`, fresh: `${appDir}.nouvelle`, broken: `${appDir}.cassee` };
}
/** Délais courts : aucun test n'attend un vrai délai. */
const quick = { retryMs: 40, everyMs: 5, repairDelaysMs: [] as number[] };

test('mise en place : renommages seulement, l’ancienne gardée à côté jusqu’à la preuve du démarrage', async () => {
  const s = setup();
  try {
    const gone = await swapAppDir(s.appDir, s.staged, { ...quick, keepPrevious: true });
    assert.equal(gone, false, 'l’ancienne version est gardée');
    assert.equal(versionOf(s.appDir), '0.3.0');
    assert.equal(versionOf(s.previous), '0.2.0');
    assert.ok(!fs.existsSync(s.fresh) && !fs.existsSync(s.staged));
    assert.ok(isAppFolder(s.appDir));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('mise en place : l’ancienne est refusée au renommage, rien ne bouge et le paquet revient', async () => {
  const s = setup();
  try {
    const rename = (from: string, to: string) => {
      if (to === s.previous) throw busy();
      real(from, to);
    };
    await assert.rejects(swapAppDir(s.appDir, s.staged, { ...quick, rename }), /reste utilisé/);
    assert.equal(versionOf(s.appDir), '0.2.0', 'l’application n’a pas changé');
    assert.ok(isAppFolder(s.appDir));
    assert.equal(versionOf(s.staged), '0.3.0', 'le paquet est revenu où il était');
    assert.ok(!fs.existsSync(s.fresh) && !fs.existsSync(s.previous));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('mise en place : la nouvelle ne prend pas la place, l’ancienne est remise', async () => {
  const s = setup();
  try {
    const rename = (from: string, to: string) => {
      if (from === s.fresh && to === s.appDir) throw busy();
      real(from, to);
    };
    await assert.rejects(swapAppDir(s.appDir, s.staged, { ...quick, rename }), (error: Error) => error.message.includes('EBUSY') || /busy/.test(error.message));
    assert.equal(versionOf(s.appDir), '0.2.0', 'l’ancienne version est remise en place');
    assert.ok(!fs.existsSync(s.previous));
    assert.equal(versionOf(s.staged), '0.3.0');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('mise en place : ni la nouvelle ni la remise ne passent, la réparation suivante remet l’ancienne', async () => {
  const s = setup();
  try {
    const rename = (from: string, to: string) => {
      if (to === s.appDir) throw busy();
      real(from, to);
    };
    await assert.rejects(swapAppDir(s.appDir, s.staged, { ...quick, rename }), (error: unknown) => error instanceof AppFolderMissingError && error.appMissing);
    // L'état laissé : app absente, ancienne à côté. C'est ce que le processus suivant trouve.
    assert.ok(!fs.existsSync(s.appDir));
    assert.equal(versionOf(s.previous), '0.2.0');
    const repaired = repairAppDir(s.appDir, { delaysMs: [] });
    assert.equal(repaired.restored, true);
    assert.equal(versionOf(s.appDir), '0.2.0');
    assert.ok(!fs.existsSync(s.previous));
    assert.ok(!fs.existsSync(s.fresh), 'le dossier .nouvelle est effacé');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('mise en place : un paquet sur un autre disque (EXDEV) est copié, le paquet effacé ensuite', async () => {
  const s = setup();
  try {
    const rename = (from: string, to: string) => {
      if (from === s.staged) throw Object.assign(new Error('cross-device'), { code: 'EXDEV' });
      real(from, to);
    };
    await swapAppDir(s.appDir, s.staged, { ...quick, rename, keepPrevious: true });
    assert.equal(versionOf(s.appDir), '0.3.0');
    assert.equal(versionOf(s.previous), '0.2.0');
    assert.ok(!fs.existsSync(s.staged));
    assert.ok(!fs.existsSync(s.fresh));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('mise en place : un reste d’une mise en place interrompue est réparé avant la suivante', async () => {
  const s = setup();
  try {
    // Le processus a été tué après le premier renommage : app absente, ancienne et nouvelle à côté.
    real(s.appDir, s.previous);
    makeApp(s.fresh, '0.3.0');
    await swapAppDir(s.appDir, s.staged, { ...quick });
    assert.equal(versionOf(s.appDir), '0.3.0');
    assert.ok(!fs.existsSync(s.previous) && !fs.existsSync(s.fresh));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('réparation : chaque état intermédiaire d’une mise en place tuée ramène une application entière', () => {
  // 1. Tué entre « app → précédente » et « nouvelle → app » : l'ancienne revient.
  let s = setup();
  try {
    real(s.appDir, s.previous);
    makeApp(s.fresh, '0.3.0');
    const r = repairAppDir(s.appDir, { delaysMs: [] });
    assert.equal(r.restored, true);
    assert.equal(versionOf(s.appDir), '0.2.0');
    assert.deepEqual(r.removed, [s.fresh]);
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
  // 2. Seule la nouvelle est entière à côté : elle prend la place.
  s = setup();
  try {
    fs.rmSync(s.appDir, { recursive: true, force: true });
    makeApp(s.fresh, '0.3.0');
    assert.equal(repairAppDir(s.appDir, { delaysMs: [] }).restored, true);
    assert.equal(versionOf(s.appDir), '0.3.0');
    assert.ok(!fs.existsSync(s.fresh));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
  // 3. Une application partielle (sans dist\main.js) avec l'ancienne entière à côté : l'ancienne revient.
  s = setup();
  try {
    real(s.appDir, s.previous);
    fs.mkdirSync(s.appDir, { recursive: true });
    fs.writeFileSync(path.join(s.appDir, 'package.json'), JSON.stringify({ version: '0.3.0' }));
    const r = repairAppDir(s.appDir, { delaysMs: [] });
    assert.equal(r.restored, true);
    assert.equal(versionOf(s.appDir), '0.2.0');
    assert.ok(isAppFolder(s.appDir));
    assert.ok(!fs.existsSync(s.broken));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
  // 4. Application entière en place : rien ne change, la précédente reste (retirée seulement après la preuve du démarrage).
  s = setup();
  try {
    makeApp(s.previous, '0.1.9');
    makeApp(s.fresh, '0.3.0');
    const r = repairAppDir(s.appDir, { delaysMs: [] });
    assert.equal(r.restored, false);
    assert.equal(versionOf(s.appDir), '0.2.0');
    assert.ok(fs.existsSync(s.previous), 'la précédente est gardée');
    assert.ok(!fs.existsSync(s.fresh));
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
  // 5. Rien à réparer, rien d'absent : sans erreur.
  s = setup();
  try {
    assert.deepEqual(repairAppDir(s.appDir, { delaysMs: [] }), { restored: false, removed: [] });
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('réparation : un renommage refusé est dit, jamais lancé', () => {
  const s = setup();
  try {
    real(s.appDir, s.previous);
    const r = repairAppDir(s.appDir, {
      delaysMs: [],
      rename: () => {
        throw busy();
      },
    });
    assert.equal(r.restored, false);
    assert.match(r.error ?? '', /busy/);
    assert.equal(versionOf(s.previous), '0.2.0', 'l’ancienne reste à côté pour la fois suivante');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('retour arrière : l’ancienne version remplace celle qui ne démarre pas', async () => {
  const s = setup();
  try {
    await swapAppDir(s.appDir, s.staged, { ...quick, keepPrevious: true });
    assert.equal(versionOf(s.appDir), '0.3.0');
    assert.equal(await rollbackAppDir(s.appDir, { retryMs: 40, everyMs: 5 }), true);
    assert.equal(versionOf(s.appDir), '0.2.0');
    assert.ok(!fs.existsSync(s.previous) && !fs.existsSync(s.broken));
    // Plus d'ancienne version entière : rien à remettre.
    assert.equal(await rollbackAppDir(s.appDir, { retryMs: 40, everyMs: 5 }), false);
    assert.equal(versionOf(s.appDir), '0.2.0');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('retour arrière : l’ancienne tenue, la nouvelle (même cassée) reste en place', async () => {
  const s = setup();
  try {
    await swapAppDir(s.appDir, s.staged, { ...quick, keepPrevious: true });
    const rename = (from: string, to: string) => {
      if (from === s.previous) throw busy();
      real(from, to);
    };
    await assert.rejects(rollbackAppDir(s.appDir, { retryMs: 30, everyMs: 5, rename }));
    assert.ok(isAppFolder(s.appDir), 'jamais d’application absente');
    assert.equal(versionOf(s.appDir), '0.3.0');
    assert.equal(versionOf(s.previous), '0.2.0');
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true });
  }
});

test('renommage : réessayé tant que Windows le tient, jusqu’à l’échéance ; une autre erreur est lancée tout de suite', async () => {
  let calls = 0;
  await renameUntil('a', 'b', {
    untilMs: 1_000,
    everyMs: 1,
    rename: () => {
      if (++calls < 4) throw busy();
    },
  });
  assert.equal(calls, 4);

  calls = 0;
  await assert.rejects(
    renameUntil('a', 'b', {
      untilMs: 1_000,
      everyMs: 1,
      rename: () => {
        calls++;
        throw Object.assign(new Error('absent'), { code: 'ENOENT' });
      },
    }),
    /absent/,
  );
  assert.equal(calls, 1);

  calls = 0;
  const start = Date.now();
  await assert.rejects(
    renameUntil('a', 'b', {
      untilMs: 60,
      everyMs: 10,
      rename: () => {
        calls++;
        throw busy();
      },
    }),
    /busy/,
  );
  assert.ok(calls > 1 && Date.now() - start < 2_000);
});

test('échecs mémorisés : attente 6 h, 24 h puis 72 h, levée par une mise à jour réussie', () => {
  const dir = temp();
  try {
    assert.equal(autoUpdateHeldBack(dir), undefined, 'aucun échec : rien de retenu');
    const t0 = new Date('2026-12-17T10:00:00.000Z');
    const first = recordUpdateFailure(dir, '0.2.7-essai.141', t0);
    assert.equal(first.failures, 1);
    assert.equal(updateRetryDelayMs(1), 6 * 3_600_000);
    assert.equal(updateRetryDelayMs(2), 24 * 3_600_000);
    assert.equal(updateRetryDelayMs(3), 72 * 3_600_000);
    assert.equal(updateRetryDelayMs(9), 72 * 3_600_000);
    // Le lancement suivant, une heure après : retenu.
    assert.ok(autoUpdateHeldBack(dir, t0.getTime() + 3_600_000));
    // Au-delà de l'attente : permis de nouveau.
    assert.equal(autoUpdateHeldBack(dir, t0.getTime() + 6 * 3_600_000 + 1), undefined);
    // Un deuxième échec rallonge.
    const t1 = new Date(t0.getTime() + 7 * 3_600_000);
    assert.equal(recordUpdateFailure(dir, '0.2.7-essai.142', t1).failures, 2);
    const held = autoUpdateHeldBack(dir, t1.getTime() + 23 * 3_600_000);
    assert.equal(held?.failures, 2);
    assert.equal(held?.to, '0.2.7-essai.142');
    assert.equal(autoUpdateHeldBack(dir, t1.getTime() + 24 * 3_600_000 + 1), undefined);
    recordUpdateFailure(dir, '0.2.7-essai.143', new Date(t1.getTime() + 25 * 3_600_000));
    assert.equal(loadUpdateFailures(dir)?.failures, 3);
    // Réussie : tout est levé.
    clearUpdateFailures(dir);
    assert.equal(loadUpdateFailures(dir), undefined);
    assert.equal(autoUpdateHeldBack(dir), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('échecs mémorisés : un fichier illisible ou incomplet ne retient rien', () => {
  const dir = temp();
  try {
    fs.writeFileSync(path.join(dir, 'mise-a-jour-echecs.json'), '{pas du json');
    assert.equal(autoUpdateHeldBack(dir), undefined);
    fs.writeFileSync(path.join(dir, 'mise-a-jour-echecs.json'), JSON.stringify({ failures: 2 }));
    assert.equal(autoUpdateHeldBack(dir), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('marqueur de mise en place : valable seulement si le processus vit et si la mise en place est récente', () => {
  const dir = temp();
  try {
    const file = updateFiles(dir).inProgress;
    const now = Date.now();
    writeSwapMarker(file, { pid: 4242, version: '0.3.0', started: new Date(now - 30_000).toISOString() });
    assert.equal(activeSwap(file, now, () => true)?.version, '0.3.0');
    // Le processus n'existe plus : un reste, effacé.
    assert.equal(activeSwap(file, now, () => false), undefined);
    assert.ok(!fs.existsSync(file));
    // Trop ancien, même si un autre processus a repris ce numéro.
    writeSwapMarker(file, { pid: 4242, version: '0.3.0', started: new Date(now - SWAP_MAX_MS - 1_000).toISOString() });
    assert.equal(activeSwap(file, now, () => true), undefined);
    assert.ok(!fs.existsSync(file));
    // Absent ou illisible.
    assert.equal(activeSwap(file, now, () => true), undefined);
    fs.writeFileSync(file, 'x');
    assert.equal(activeSwap(file, now, () => true), undefined);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('témoin de démarrage : vu, absent à la sortie du processus, ou trop tard', async () => {
  const dir = temp();
  try {
    const file = updateFiles(dir).witness;
    // Celui d'une autre version ne compte pas.
    writeWitness(file, '0.2.0');
    assert.equal(await waitForWitness(file, '0.3.0', { timeoutMs: 40, pollMs: 5 }), 'late');
    assert.equal(await waitForWitness(file, '0.3.0', { timeoutMs: 1_000, pollMs: 5, gone: () => true }), 'gone');
    // Écrit pendant l'attente.
    setTimeout(() => writeWitness(file, '0.3.0'), 30);
    assert.equal(await waitForWitness(file, '0.3.0', { timeoutMs: 2_000, pollMs: 5 }), 'seen');
    // Sorti, mais le témoin est là : la relève a fait son travail.
    assert.equal(await waitForWitness(file, '0.3.0', { timeoutMs: 2_000, pollMs: 5, gone: () => true }), 'seen');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('compte rendu : les lignes de la dernière tentative vers la version, pas celles des précédentes', () => {
  const line = (n: number, text: string) => `2026-12-17T10:00:${String(n).padStart(2, '0')}.000Z ${text}`;
  const text = [
    line(1, `${SWAP_LOG_START}0.2.7-essai.140 : attente.`),
    line(2, 'ancienne tentative'),
    line(10, `${SWAP_LOG_START}0.2.7-essai.141 : attente.`),
    line(11, 'première tentative vers la 141'),
    line(20, `${SWAP_LOG_START}0.2.7-essai.141 : attente.`),
    line(21, 'dernière tentative vers la 141'),
    line(22, 'fin'),
  ].join('\r\n');
  const lines = lastSwapLines(text, '0.2.7-essai.141');
  assert.equal(lines.length, 3);
  assert.match(lines[1]!, /dernière tentative/);
  assert.deepEqual(lastSwapLines(text, '9.9.9'), []);
  assert.equal(lastSwapLines(text, '0.2.7-essai.141', 2).length, 2);
});
