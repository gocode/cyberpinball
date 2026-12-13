// Démarrage : « les boutons ne répondent pas pendant un moment après le lancement » (joueur en 0.2.4, cartes
// DudesCab ; même symptôme sur une autre borne). Windows refuse souvent le premier plan à un processus qui vient de
// naître : le clavier va au bureau (« Program Manager »), Electron n'a aucune fenêtre active, et les appuis du
// joystick, remis à la seule fenêtre active, étaient jetés sans rien dire. Les gardes : le premier plan est
// repris avec insistance (jamais volé à une autre application), le journal dit quand clavier et boutons sont
// arrivés ou perdus, et tout arrêt du processus principal de plus de 500 ms est noté avec sa phase. Les
// appuis eux-mêmes sont essayés dans joystick-menu-game.test.ts. Les modules compilés (app/dist) sont chargés
// seuls, sans Electron ni Windows.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

function load<T>(file: string, modules: Record<string, unknown> = {}, globals: Record<string, unknown> = {}): T {
  const api = {} as T;
  vm.runInNewContext(fs.readFileSync(path.join(REPO_ROOT, 'app', 'dist', `${file}.js`), 'utf8'), {
    exports: api,
    require: (name: string) => { assert.ok(name in modules, `Dépendance inattendue : ${name}`); return modules[name]; },
    process: { pid: 100, uptime: () => 3.2, env: {} }, Date, setInterval, clearInterval, Math,
    ...globals,
  });
  return api;
}

interface Holder { kind: 'ours' | 'desktop' | 'other' | 'unknown'; label: string }
interface State {
  DESKTOP_CLASSES: string[];
  classifyForeground(front: { pid: number; className: string; title: string } | undefined, ownPid: number): Holder;
  foregroundHolder(): Holder;
}
const win = (className: string, pid = 7, title = '') => ({ pid, className, title });

test('le bureau, la barre des tâches (toutes) ou rien au premier plan : un premier plan que personne n\'utilise', () => {
  const s = load<State>('foreground-state', { '@cyberpinball/win-displays': { foregroundWindow: () => undefined } });
  for (const cls of ['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd']) {
    assert.equal(s.classifyForeground(win(cls, 7, 'Program Manager'), 100).kind, 'desktop', cls);
  }
  assert.equal(s.classifyForeground(undefined, 100).kind, 'desktop');
});

test('une fenêtre de Cyber Pinball est à nous ; VPX, un navigateur, l\'Explorateur sont d\'autres applications, à ne rien voler', () => {
  const s = load<State>('foreground-state', { '@cyberpinball/win-displays': { foregroundWindow: () => undefined } });
  assert.equal(s.classifyForeground(win('Chrome_WidgetWin_1', 100, 'Cyber Pinball'), 100).kind, 'ours');
  for (const cls of ['VPinball', 'Chrome_WidgetWin_1', 'CabinetWClass', 'Windows.UI.Core.CoreWindow']) {
    assert.equal(s.classifyForeground(win(cls, 7, 'x'), 100).kind, 'other', cls);
  }
});

test('le premier plan illisible n\'est ni le bureau ni à nous : rien n\'est repris ni remis', () => {
  const s = load<State>('foreground-state', { '@cyberpinball/win-displays': { foregroundWindow: () => { throw new Error('API de Windows indisponible'); } } });
  assert.equal(s.foregroundHolder().kind, 'unknown');
});

interface Claim {
  claimForegroundAtStart(deps: unknown): Promise<string>;
  CLAIM_MAX_MS: number;
}
function claimFixture(script: { take: boolean[]; holder: Holder[] }, overrides: Record<string, unknown> = {}) {
  const log: string[] = [], warn: string[] = [];
  let at = 2, takes = 0, holders = 0;
  const deps = {
    take: async () => script.take[Math.min(takes++, script.take.length - 1)]!,
    holder: () => script.holder[Math.min(holders++, script.holder.length - 1)]!,
    wait: async (ms: number) => { at += ms / 1000; },
    seconds: () => at,
    log: (line: string) => log.push(line),
    warn: (line: string) => warn.push(line),
    offscreen: false,
    ...overrides,
  };
  return { deps, log, warn, claim: load<Claim>('startup-foreground') };
}
const desktop: Holder = { kind: 'desktop', label: '« Program Manager » (Progman)' };

test('démarrage : Windows refuse le premier plan quelques secondes, il est repris et le journal dit au bout de combien de temps', async () => {
  const f = claimFixture({ take: [false, false, false, true], holder: [desktop] });
  assert.equal(await f.claim.claimForegroundAtStart(f.deps), 'taken');
  assert.equal(f.warn.length, 0);
  assert.equal(f.log.length, 1);
  assert.match(f.log[0]!, /premier plan de Windows pris 3\.\d s après le lancement \(4 série/);
});

test('démarrage : le premier plan reste au bureau 30 s, le journal dit qu\'il n\'est jamais arrivé', async () => {
  const f = claimFixture({ take: [false], holder: [desktop] });
  assert.equal(await f.claim.claimForegroundAtStart(f.deps), 'never');
  assert.equal(f.log.length, 0);
  assert.match(f.warn.join('\n'), /jamais arrivé en 3\d\.\d s, resté à « Program Manager »/);
});

test('démarrage : une autre application a le premier plan (VPX, un navigateur) : Cyber Pinball ne le lui prend pas, une seule série d\'essais', async () => {
  let takes = 0;
  const f = claimFixture({ take: [false], holder: [{ kind: 'other', label: '« Visual Pinball Player » (VPinball, 7)' }] }, { take: async () => (takes++, false) });
  assert.equal(await f.claim.claimForegroundAtStart(f.deps), 'elsewhere');
  assert.equal(takes, 1);
  assert.match(f.warn.join('\n'), /resté à « Visual Pinball Player »[^]*ne le lui prend pas/);
});

test('démarrage : une partie lancée entre-temps, ou un essai hors écran, n\'insistent pas ; le compte rendu ne se fait qu\'une fois par lancement', async () => {
  const off = claimFixture({ take: [true], holder: [desktop] }, { offscreen: true });
  assert.equal(await off.claim.claimForegroundAtStart(off.deps), 'offscreen');
  const f = claimFixture({ take: [false], holder: [desktop] }, { cancelled: () => true });
  assert.equal(await f.claim.claimForegroundAtStart(f.deps), 'cancelled');
  const again = claimFixture({ take: [true], holder: [desktop] });
  assert.equal(await again.claim.claimForegroundAtStart(again.deps), 'taken');
  assert.equal(await again.claim.claimForegroundAtStart(again.deps), 'cancelled', 'une fenêtre rouverte plus tard ne refait pas le compte rendu');
  assert.equal(again.log.length, 1);
});

interface Watch {
  loopTask(name: string): () => void;
  watchEventLoop(options: unknown): () => void;
  setLoopPhase(phase: string | (() => string)): void;
}
function watchFixture() {
  let clock = 0, beat: () => void = () => undefined;
  const warn: string[] = [];
  const mod = load<Watch>('event-loop-watch');
  const stop = mod.watchEventLoop({
    now: () => clock,
    every: (fn: () => void) => { beat = fn; return { unref: () => undefined }; },
    stopEvery: () => undefined,
    seconds: () => 4,
    warn: (line: string) => warn.push(line),
  });
  return { mod, stop, warn, tick: (ms: number) => { clock += ms; beat(); } };
}

test('un processus principal qui s\'arrête plus de 500 ms est noté avec sa phase ; un battement normal ne l\'est pas', () => {
  const w = watchFixture();
  w.tick(100); w.tick(110); w.tick(450); // 100 ms attendus : un retard de 350 ms n'est pas un arrêt
  assert.equal(w.warn.length, 0);
  w.mod.setLoopPhase(() => 'menu');
  w.tick(1300); // retard de 1200 ms
  assert.equal(w.warn.length, 1);
  assert.match(w.warn[0]!, /bloqué 1200 ms \(phase : menu, à 4\.0 s du lancement\)/);
  w.mod.setLoopPhase('assistant');
  w.tick(100);
  w.tick(700);
  assert.match(w.warn[1]!, /bloqué 600 ms \(phase : assistant/);
});

test('un arrêt cite les tâches annoncées pendant lui, même finies avant le battement, et plus ensuite', () => {
  const w = watchFixture();
  const done = w.mod.loopTask('santé de la borne');
  w.tick(1300);
  assert.match(w.warn[0]!, /à 4\.0 s du lancement, pendant : santé de la borne\)/);
  w.tick(100);
  done();
  w.tick(1300); // finie pendant l'intervalle : encore citée
  assert.match(w.warn[1]!, /pendant : santé de la borne\)/);
  w.tick(1300);
  assert.doesNotMatch(w.warn[2]!, /pendant/);
});

test('les arrêts notés sont bornés : un processus qui se fige sans cesse n\'inonde pas le journal', () => {
  const w = watchFixture();
  for (let i = 0; i < 80; i++) w.tick(1000);
  assert.ok(w.warn.length <= 41, `${w.warn.length} lignes`);
  assert.match(w.warn.at(-1)!, /plus notés/);
});

interface Arrival {
  keyboardArrived(log: (line: string) => void): void;
  buttonDelivered(recoveredFrom: string | undefined, log: (line: string) => void): void;
  buttonLost(holder: string, log: (line: string) => void): void;
  arrivalCounts(): { lost: number; recovered: number };
}

test('le journal dit une fois quand le clavier et les boutons arrivent, et une fois par tenant du premier plan quand un appui est perdu', () => {
  const a = load<Arrival>('input-arrival');
  const lines: string[] = [];
  const log = (line: string) => lines.push(line);
  for (let i = 0; i < 5; i++) a.buttonLost('« Visual Pinball Player »', log);
  a.buttonLost('« Chrome »', log);
  assert.equal(lines.length, 2, 'une ligne par tenant, jamais une par appui');
  assert.match(lines[0]!, /appui du joystick perdu : aucune fenêtre de Cyber Pinball active, premier plan à « Visual Pinball Player »/);
  assert.equal(a.arrivalCounts().lost, 6);
  assert.equal(a.arrivalCounts().recovered, 0);
  a.buttonDelivered('« Program Manager »', log);
  a.buttonDelivered('« Program Manager »', log);
  assert.equal(lines.length, 4, 'le retour d\'un appui au bureau, puis le premier appui arrivé : deux lignes, pas plus');
  assert.match(lines[3]!, /premier appui du joystick remis à une fenêtre 3\.2 s après le lancement \(6 appui\(s\) perdu\(s\) avant\)/);
  a.keyboardArrived(log); a.keyboardArrived(log);
  assert.equal(lines.length, 5);
  assert.match(lines[4]!, /premier appui du clavier reçu 3\.2 s/);
});

test('branchements : le playfield insiste pour le premier plan, le journal écoute le processus principal, le clavier signale son arrivée', () => {
  const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', file), 'utf8');
  assert.match(read('frontend.ts'), /claimForegroundAtStart\(\{\s*take: takeForeground,/);
  assert.match(read('main.ts'), /watchEventLoop\(\);/);
  assert.match(read('key-input.ts'), /keyboardArrived\(\);/);
  assert.match(read('joystick-input.ts'), /foregroundHolder\(\)/);
});
