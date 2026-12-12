// garde-depot : relit les sources de tout le dépôt ; passée à chaque vérification de branche, où qu'elle soit rangée (scripts/verifier.mjs)
// Registre de VPX 10 emprunté le temps d'une partie (décembre 2026 : deux joueurs perdent les bruits mécaniques de
// toutes leurs tables PinUP Popper). Cyber Pinball écrivait SoundDevice et SoundDeviceBG dans
// HKCU\Software\Visual Pinball\VP10\Player, la clé de TOUS les VPX 10.6 et 10.7 du PC, et ne les rendait jamais.
// Invariants : la valeur d'origine est notée avant d'écrire ; elle est rendue à la fin de la partie (ou supprimée si
// elle n'existait pas) ; une valeur changée par quelqu'un d'autre entre-temps n'est jamais défaite ; un arrêt brutal
// est rattrapé au démarrage ; aucune autre écriture ne touche cette clé.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { loanWitnessText, parseLoanWitness, planLoanReturn, type LoanWitness } from '../registre-emprunt';
import { REPO_ROOT } from './i18n-scan';

const KEY = 'HKCU\\Software\\Visual Pinball\\VP10\\Player';

test('plan de restitution : l\'origine revient, l\'absent disparaît, ce qu\'un autre a changé reste', () => {
  const witness: LoanWitness = {
    key: KEY,
    entries: [
      { name: 'SoundDevice', before: 0, written: 3 },
      { name: 'SoundDeviceBG', before: 2, written: 3 },
      { name: 'FullScreen', before: undefined, written: 1 },
      { name: 'Display', before: 0, written: 1 },
    ],
  };
  // SoundDevice encore à 3 : rendu. SoundDeviceBG remis à 5 par le joueur (préférences du VPX de Popper) : laissé.
  // FullScreen (casse de la clé indifférente) encore à 1 et absent avant : supprimé. Display disparu : laissé.
  assert.deepEqual(planLoanReturn({ SoundDevice: 3, SoundDeviceBG: 5, fullscreen: 1 }, witness), [
    { name: 'SoundDevice', op: 'set', from: 3, value: 0 },
    { name: 'SoundDeviceBG', op: 'keep', now: 5 },
    { name: 'FullScreen', op: 'delete', from: 1 },
    { name: 'Display', op: 'keep', now: undefined },
  ]);
});

test('témoin : relu tel qu\'écrit, refusé s\'il est d\'une autre forme', () => {
  const witness: LoanWitness = { key: KEY, entries: [{ name: 'SoundDevice', before: undefined, written: 3 }, { name: 'Display', before: 1, written: 0 }] };
  assert.deepEqual(parseLoanWitness(loanWitnessText(witness)), witness);
  for (const bad of ['', '{', '[]', '{"key":1,"entries":[]}', '{"key":"k","entries":[{"name":"A","before":"1","written":2}]}', '{"key":"k","entries":[{"name":"A","before":null}]}']) assert.equal(parseLoanWitness(bad), undefined, bad);
});

interface Loan {
  port: { read: (key: string) => Record<string, number | string>; write: (key: string, name: string, value: number) => void; delete: (key: string, name: string) => void };
  giveBack: () => void;
}
type Registry = Loan['port'];
interface Module {
  openRegistryLoan: (opts: { dataDir: string; label: string; log: (line: string) => void; registry: Registry }) => Loan;
  restoreLeftoverVp10Registry: (dataDir: string, log: (line: string) => void, registry: Registry) => void;
}

function setup() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(path.join(REPO_ROOT, 'app', 'dist', 'registre-emprunt.js')) as Module;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-emprunt-'));
  const witnessFile = path.join(dataDir, 'registre-vp10-avant-jeu.json');
  const values: Record<string, number | string> = { SoundDevice: 0, SoundDeviceBG: 2, Foo: 'texte' };
  const writes: string[] = [];
  const registry: Registry = {
    read: (key) => (key === KEY ? { ...values } : {}),
    write: (key, name, value) => {
      assert.equal(key, KEY);
      // Le témoin est déjà sur le disque quand la valeur change.
      assert.ok(fs.existsSync(witnessFile), `témoin écrit avant ${name}`);
      writes.push(`${name}=${value}`);
      values[name] = value;
    },
    delete: (key, name) => {
      assert.equal(key, KEY);
      writes.push(`-${name}`);
      delete values[name];
    },
  };
  const lines: string[] = [];
  return { mod, dataDir, witnessFile, values, writes, registry, lines, log: (l: string) => lines.push(l) };
}

test('une partie : les valeurs sont écrites, puis rendues comme avant, même celles qui étaient absentes', () => {
  const s = setup();
  const before = { ...s.values };
  const loan = s.mod.openRegistryLoan({ dataDir: s.dataDir, label: 'VPX 10.7.4', log: s.log, registry: s.registry });
  loan.port.write(KEY, 'SoundDevice', 3);
  loan.port.write(KEY, 'SoundDeviceBG', 3);
  loan.port.write(KEY, 'FullScreen', 1); // absent avant
  loan.port.write(KEY, 'SoundDevice', 4); // réécrit : l'origine reste 0
  loan.port.write(KEY, 'SoundDeviceBG', 3); // déjà la valeur : rien
  assert.deepEqual({ ...s.values }, { SoundDevice: 4, SoundDeviceBG: 3, Foo: 'texte', FullScreen: 1 });
  assert.ok(fs.existsSync(s.witnessFile));
  loan.giveBack();
  assert.deepEqual(s.values, before, 'registre exactement comme avant la partie');
  assert.equal(fs.existsSync(s.witnessFile), false, 'témoin effacé une fois tout rendu');
  assert.ok(s.lines.some((l) => /SoundDevice rendu \(4 → 0\)/.test(l)), s.lines.join('\n'));
  assert.ok(s.lines.some((l) => /FullScreen retiré/.test(l)));
});

test('une valeur changée pendant la partie n\'est pas défaite ; rien n\'est écrit quand rien n\'a été emprunté', () => {
  const s = setup();
  const loan = s.mod.openRegistryLoan({ dataDir: s.dataDir, label: 'VPX 10.7.4', log: s.log, registry: s.registry });
  loan.port.write(KEY, 'SoundDevice', 3);
  s.values.SoundDevice = 7; // le joueur règle le VPX d'une autre installation pendant la partie
  loan.giveBack();
  assert.equal(s.values.SoundDevice, 7);
  assert.ok(s.lines.some((l) => /SoundDevice a changé pendant la partie \(7\)/.test(l)));
  const s2 = setup();
  s2.mod.openRegistryLoan({ dataDir: s2.dataDir, label: 'x', log: s2.log, registry: s2.registry }).giveBack();
  assert.deepEqual(s2.writes, []);
  assert.equal(fs.existsSync(s2.witnessFile), false);
});

test('le port n\'écrit que la clé de VPX 10, ne retire rien et ne touche pas une valeur qu\'il ne saurait pas rendre', () => {
  const s = setup();
  const loan = s.mod.openRegistryLoan({ dataDir: s.dataDir, label: 'x', log: s.log, registry: s.registry });
  assert.throws(() => loan.port.write('HKCU\\Software\\Autre', 'SoundDevice', 1), /clé non empruntée/);
  assert.throws(() => loan.port.delete(KEY, 'SoundDevice'), /ne retire rien/);
  assert.throws(() => loan.port.write(KEY, 'Foo', 1), /n'est pas un nombre/);
  assert.equal(s.values.Foo, 'texte');
  assert.deepEqual(s.writes, []);
});

test('arrêt brutal en pleine partie : le démarrage suivant (ou la partie suivante) rend le registre', () => {
  const s = setup();
  const before = { ...s.values };
  const loan = s.mod.openRegistryLoan({ dataDir: s.dataDir, label: 'x', log: s.log, registry: s.registry });
  loan.port.write(KEY, 'SoundDevice', 3);
  loan.port.write(KEY, 'FullScreen', 1);
  // Cyber Pinball s'arrête sans giveBack : le témoin reste.
  assert.ok(fs.existsSync(s.witnessFile));
  s.mod.restoreLeftoverVp10Registry(s.dataDir, s.log, s.registry);
  assert.deepEqual(s.values, before);
  assert.equal(fs.existsSync(s.witnessFile), false);
  assert.ok(s.lines.some((l) => /^Partie précédente interrompue : Registre VP10 : SoundDevice rendu/.test(l)));
  // Une nouvelle partie rattrape aussi ce qu'une précédente a laissé.
  const again = setup();
  const crashed = again.mod.openRegistryLoan({ dataDir: again.dataDir, label: 'x', log: again.log, registry: again.registry });
  crashed.port.write(KEY, 'SoundDeviceBG', 6);
  const next = again.mod.openRegistryLoan({ dataDir: again.dataDir, label: 'x', log: again.log, registry: again.registry });
  assert.equal(again.values.SoundDeviceBG, 2);
  next.giveBack();
  // Témoin illisible : effacé, rien n'est touché.
  fs.writeFileSync(s.witnessFile, '{');
  s.mod.restoreLeftoverVp10Registry(s.dataDir, s.log, s.registry);
  assert.equal(fs.existsSync(s.witnessFile), false);
});

test('une restitution qui échoue garde le témoin : la partie suivante réessaie', () => {
  const s = setup();
  const loan = s.mod.openRegistryLoan({ dataDir: s.dataDir, label: 'x', log: s.log, registry: s.registry });
  loan.port.write(KEY, 'SoundDevice', 3);
  const refusing: Registry = { ...s.registry, write: () => { throw new Error('refus'); } };
  s.mod.restoreLeftoverVp10Registry(s.dataDir, s.log, refusing);
  assert.ok(fs.existsSync(s.witnessFile));
  assert.ok(s.lines.some((l) => /SoundDevice pas rendu \(refus\)/.test(l)));
  s.mod.restoreLeftoverVp10Registry(s.dataDir, s.log, s.registry);
  assert.equal(s.values.SoundDevice, 0);
  assert.equal(fs.existsSync(s.witnessFile), false);
});

function appSources(): { file: string; text: string }[] {
  const dir = path.join(REPO_ROOT, 'app', 'src');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => ({ file: f, text: fs.readFileSync(path.join(dir, f), 'utf8') }));
}

test('garde : le registre de VPX 10 ne s\'écrit que par l\'emprunt d\'une partie, rendu à la fin', () => {
  const sources = appSources();
  const code = (text: string) => text.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  // Le registre de Windows, en direct, n'est connu que de vpx-gere.ts (sa définition) et de l'emprunt, qui l'enveloppe.
  const direct = sources.filter((s) => /\bwindowsRegistry\b/.test(code(s.text))).map((s) => s.file).sort();
  assert.deepEqual(direct, ['registre-emprunt.ts', 'vpx-gere.ts'], 'windowsRegistry : seulement la définition et l\'emprunt');
  // Aucune écriture dans un registre ailleurs que dans le port de l'emprunt et sa définition, et l'écriture de vpx-gere.ts reste la seule `reg add`.
  const writers = sources.filter((s) => /\b(?:registry|reg)\.(?:write|delete)\(/.test(code(s.text))).map((s) => s.file).sort();
  assert.deepEqual(writers, ['registre-emprunt.ts', 'vp10-son.ts', 'vpx-gere.ts'], 'écritures du registre : l\'emprunt et ceux qui lui écrivent par son port');
  // Les autres `reg add` (Future Pinball, version de la désinstallation) écrivent d'autres clés : aucun ne nomme celle de VPX 10.
  const regSources = sources.filter((s) => /spawnSync\(\s*'reg'\s*,\s*\[\s*'(?:add|delete)'/.test(code(s.text)));
  assert.deepEqual(regSources.map((s) => s.file), ['futurepinball-registry.ts', 'maj-legere.ts', 'vpx-gere.ts'], 'reg add / reg delete : la définition de windowsRegistry, et deux autres clés');
  for (const s of regSources.filter((x) => x.file !== 'vpx-gere.ts')) assert.doesNotMatch(code(s.text), /Visual Pinball|VP10/, `${s.file} ne touche pas au registre de VPX 10`);
  // Ceux qui écrivent reçoivent le port de l'emprunt : jamais un registre par défaut.
  const vp10Son = sources.find((s) => s.file === 'vp10-son.ts')!.text;
  assert.doesNotMatch(code(vp10Son), /windowsRegistry/);
  assert.match(vp10Son, /registry: RegistryPort;/, 'registre obligatoire, sans valeur par défaut');
  // La partie : emprunt ouvert avant le lancement, écritures par son port, rendu juste après la fin de VPX, relevé au démarrage.
  const frontend = sources.find((s) => s.file === 'frontend.ts')!.text;
  const open = frontend.indexOf('openRegistryLoan({');
  const completes = frontend.indexOf('completeVp10Registry(managedHost, otherVpx.id, vp10Loan.port)');
  const aligns = frontend.indexOf('alignVp10Sound({');
  const launch = frontend.indexOf(': launchVpx({');
  assert.ok(open > 0 && open < completes && completes < launch && aligns > open && aligns < launch, 'emprunt ouvert, puis écritures, avant le lancement de VPX');
  assert.match(frontend, /alignVp10Sound\(\{[^\n]*registry: vp10Loan\.port \}\)/);
  assert.match(frontend, /const vp10Loan = otherVpx\?\.managed && simulated === undefined && !simulatedDisplays\(\) && process\.platform === 'win32'/, 'seulement la copie gérée, jamais en simulation');
  const waited = frontend.indexOf('const result = await game.done;', launch);
  const done = frontend.indexOf('vp10Loan?.giveBack();', launch);
  assert.ok(waited > 0 && done > waited, 'registre rendu dès que VPX est parti');
  assert.ok(done - waited < 800, 'rendu au début de la fin de partie, pas plus loin');
  assert.equal(frontend.split('vp10Loan?.giveBack()').length, 2, 'un seul rendu');
  assert.match(frontend, /restoreLeftoverVp10Registry\(loc\.dataDir/, 'démarrage : un témoin resté est rendu');
  // Le registre n'est plus complété à l'installation de la copie (il resterait chez l'autre VPX).
  const gere = sources.find((s) => s.file === 'vpx-gere.ts')!.text;
  assert.doesNotMatch(code(gere), /completeVp10Registry\(host, m\.version\)/);
});
