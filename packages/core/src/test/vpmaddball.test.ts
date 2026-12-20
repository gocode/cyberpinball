import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { closeCanal, openCanal } from '../canal-vbs';
import { addAddBallGuard, addBallNotice, addPinmameTap, findCoreVbs, installAddBallGuard, removeAddBallGuard, removePinmameTap } from '../index';

// Rapports du 24/11 au 02/12/2026 : sur trois bornes, la question « Click YES to Add a ball to the Trough »
// (Sub vpmAddBall de core.vbs) s'ouvrait en partie, sur la touche B du réglage par défaut ou sur Extra Ball lié à
// la MagnaSave droite. Pendant une partie de Cyber Pinball, elle ne s'ouvre plus.
// La fausse Sub écrit « BOITE » au lieu d'ouvrir une MsgBox : rien ne peut apparaître à l'écran.
const CORE = [
  "' core.vbs",
  'Sub vpmAddBall',
  '\tWScript.Echo "BOITE"',
  'End Sub',
  '',
  'Sub vpmChange',
  '\tFor ii = 0 To UBound(ChgSol)',
  '\tNext',
  'End Sub',
  '',
].join('\r\n');

test('la garde entre dans Sub vpmAddBall, idempotente, et se retire', () => {
  const patched = addAddBallGuard(CORE)!;
  assert.match(patched, /End Function\r\n' CyberPinball-addball fin\r\nSub vpmAddBall\r\n\tIf CyberPinball_SkipAddBall Then Exit Sub/);
  assert.equal(addAddBallGuard(patched), patched, 'idempotente');
  assert.equal(removeAddBallGuard(patched), CORE, 'retirée, core.vbs revient à l’identique');
  assert.equal(patched.replace(/\r\n/g, '').includes('\n'), false, 'fins de ligne gardées');
  assert.equal(addAddBallGuard('Sub AutreChose\r\nEnd Sub\r\n'), undefined, 'sans vpmAddBall, on ne touche à rien');
});

test("la garde et l'écoute des bobines cohabitent dans le même core.vbs, dans les deux ordres", () => {
  const both = addPinmameTap(addAddBallGuard(CORE)!)!;
  assert.equal(removePinmameTap(both), addAddBallGuard(CORE), "retirer l'écoute garde la garde");
  const other = addAddBallGuard(addPinmameTap(CORE)!)!;
  assert.equal(removeAddBallGuard(other), addPinmameTap(CORE));
  assert.match(removePinmameTap(other), /CyberPinball_SkipAddBall Then Exit Sub/);
});

function folder(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cp-addball-'));
}

test('core.vbs retouché sur le disque : copie gardée, date inchangée, dans l’ordre de recherche de VPX', () => {
  const dir = folder();
  try {
    const exe = path.join(dir, 'vpx', 'VPinballX.exe');
    const core = path.join(dir, 'vpx', 'scripts', 'core.vbs');
    const table = path.join(dir, 'tables', 'a.vpx');
    fs.mkdirSync(path.dirname(core), { recursive: true });
    fs.mkdirSync(path.dirname(table), { recursive: true });
    fs.writeFileSync(core, CORE, 'latin1');
    const old = new Date('2020-01-01T00:00:00Z');
    fs.utimesSync(core, old, old);
    assert.equal(findCoreVbs(table, exe, path.join(dir, 'pref')), core);
    assert.equal(installAddBallGuard(core), true);
    assert.equal(fs.readFileSync(core, 'latin1'), addAddBallGuard(CORE));
    assert.equal(fs.readFileSync(`${core}.cyberpinball-avant`, 'latin1'), CORE);
    assert.equal(fs.statSync(core).mtimeMs, old.getTime(), 'une version plus récente de VPX pourra toujours le remplacer');
    // Un core.vbs posé à côté de la table passe devant celui de VPX.
    const beside = path.join(path.dirname(table), 'core.vbs');
    fs.writeFileSync(beside, CORE, 'latin1');
    assert.equal(findCoreVbs(table, exe, path.join(dir, 'pref')), beside);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// L'antivirus du poste peut refuser ce script à cscript (comme dans dof-sub-propre.test.ts) ; VPX, qui l'exécute
// lui-même, est vérifié par scripts/banc-aide-debogage.ps1.
test('exécuté (cscript) : boîte fermée avec la variable, appuis notés ; ouverte sans elle', { skip: process.platform !== 'win32' }, (tc) => {
  const dir = folder();
  try {
    const script = path.join(dir, 'essai.vbs');
    const log = path.join(dir, 'appuis.log');
    process.env.CYBERPINBALL_CANAL_DIR = path.join(dir, 'canal');
    fs.writeFileSync(script, `${addAddBallGuard(CORE.split('\r\nSub vpmChange')[0]!)!}\r\nvpmAddBall\r\nvpmAddBall\r\nWScript.Echo "FIN"\r\n`, 'latin1');
    const run = (guard?: string) => {
      if (guard) {
        fs.writeFileSync(guard, '');
        openCanal('addball', guard);
      } else closeCanal('addball', log);
      return spawnSync('cscript', ['//NoLogo', '//E:vbscript', script], { windowsHide: true, encoding: 'latin1', timeout: 60_000 });
    };
    const lines = (r: ReturnType<typeof run>) => String(r.stdout).trim().split(/\r?\n/);
    const guarded = run(log);
    if ((guarded.error as NodeJS.ErrnoException | undefined)?.code === 'EPERM') return tc.skip('cscript refusé par l’antivirus du poste');
    assert.deepEqual(lines(guarded), ['FIN'], String(guarded.stderr));
    const presses = fs.readFileSync(log, 'latin1').trim().split(/\r?\n/);
    assert.equal(presses.length, 2);
    for (const p of presses) assert.match(p, /^\d+(\.\d)?$/);
    assert.deepEqual(lines(run()), ['BOITE', 'BOITE', 'FIN']);
  } finally {
    delete process.env.CYBERPINBALL_CANAL_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le journal dit combien de fois, à quels moments et sur quelle liaison', () => {
  const since = new Date(2026, 11, 2, 23, 59, 0).getTime();
  const notice = addBallNotice('86350.4\r\n30\r\n', since, 'SDLJoy_x_1;8 | Key;5')!;
  assert.match(notice, /2 /);
  assert.match(notice, /0:10, 1:30/, 'la partie peut passer minuit');
  assert.match(notice, /SDLJoy_x_1;8 \| Key;5/);
  assert.match(addBallNotice('86339.8\r\n', since, undefined)!, /0:00/);
  assert.equal(addBallNotice('', since, 'Key;5'), undefined);
});
