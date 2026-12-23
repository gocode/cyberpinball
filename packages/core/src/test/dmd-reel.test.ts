// DMD réel : [Plugin.DMDUtil] de VPinballX.ini face au serveur du DMD, et ce que vpinball.log dit d'une partie
// (constats qui disent la conséquence, plus de DMD noir ni de plantage muet). Données inventées.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toPhysicalScreen } from '../fingerprint';
import { dmdUtilBlocking, dmdUtilFaultLines, dmdUtilFaults, dmdUtilKeepSplit, dmdUtilManualLines, dmdUtilRestore, dmdServerAddrValid } from '../dmd-reel-ini';
import { dmdBuggyPluginCause, dmdGameFacts, dmdNoClientJournal, dmdNoClientProblem, dmdServerClientLine } from '../dmd-reel-partie';
import { DMDSERVER_ADDR, DMDSERVER_PORT } from '../dmdserver';
import { IniDocument } from '../ini';
import { planVpxSync } from '../sync';
import { devPcDisplays, emptyCabinet } from './fixtures';

const ini = (lines: Record<string, string>) => ['[Plugin.DMDUtil]', ...Object.entries(lines).map(([k, v]) => `${k} = ${v}`)].join('\n');
const GOOD = { Enable: '1', DMDServer: '1', DMDServerAddr: DMDSERVER_ADDR, DMDServerPort: String(DMDSERVER_PORT), PIN2DMD: '0' };

test('adresse du serveur du DMD : IPv4 ou nom d\'hôte valide, rien d\'autre', () => {
  for (const ok of ['127.0.0.1', '192.168.1.20', 'localhost', 'zedmd-wifi.local', 'borne1']) assert.equal(dmdServerAddrValid(ok), true, ok);
  for (const bad of ['', ' ', '1.2.3.4&', '300.1.1.1', '1.2.3', '1.2.3.4.5', 'a b', 'host_name', '-x.local', 'x..local', '1.2.3.4 ']) assert.equal(dmdServerAddrValid(bad), false, JSON.stringify(bad));
});

test('valeurs de Cyber Pinball : aucun constat', () => {
  assert.deepEqual(dmdUtilFaults(ini(GOOD), true), []);
});

test('clés absentes ou vides : aucun constat (la synchronisation les écrit)', () => {
  assert.deepEqual(dmdUtilFaults('[Plugin.DMDUtil]\nDMDServerAddr = \n', true), []);
  assert.deepEqual(dmdUtilFaults('', true), []);
});

test('le serveur du DMD ne tient pas le DMD : rien n\'est signalé', () => {
  assert.deepEqual(dmdUtilFaults(ini({ ...GOOD, DMDServer: '0', PIN2DMD: '1', DMDServerAddr: '1.2.3.4&' }), false), []);
});

test('chaque valeur qui coupe VPX du serveur est un constat qui dit la conséquence', () => {
  const cases: [Record<string, string>, string, string][] = [
    [{ Enable: '0' }, 'Enable', 'noir'],
    [{ DMDServer: '0' }, 'DMDServer', 'noir'],
    [{ DMDServerAddr: '192.168.1.20' }, 'DMDServerAddr', 'noir'],
    [{ DMDServerPort: '7000' }, 'DMDServerPort', 'noir'],
    [{ PIN2DMD: '1' }, 'PIN2DMD', 'noir'],
  ];
  for (const [change, key, word] of cases) {
    const faults = dmdUtilFaults(ini({ ...GOOD, ...change }), true);
    assert.equal(faults.length, 1, key);
    assert.equal(faults[0]!.key, key);
    assert.equal(faults[0]!.blocking, false);
    assert.match(faults[0]!.message, new RegExp(word));
  }
});

test('adresse impossible : bloquante, VPX plantera', () => {
  const faults = dmdUtilFaults(ini({ ...GOOD, DMDServerAddr: '10.0.0.5&' }), true);
  assert.equal(faults.length, 1);
  assert.equal(dmdUtilBlocking(faults).length, 1);
  assert.match(faults[0]!.message, /plantera/);
  assert.match(faults[0]!.message, /A buggy plugin/);
  assert.ok(dmdUtilFaultLines(faults).at(-1)!.includes(`DMDServerAddr = ${DMDSERVER_ADDR}`));
});

test('remettre : seulement les clés en défaut, aux valeurs de Cyber Pinball', () => {
  const faults = dmdUtilFaults(ini({ ...GOOD, DMDServerAddr: '10.0.0.5&', PIN2DMD: '1' }), true);
  const restore = dmdUtilRestore(faults);
  assert.deepEqual(restore.map((s) => `${s.key}=${s.value}`).sort(), [`DMDServerAddr=${DMDSERVER_ADDR}`, 'PIN2DMD=0']);
  const doc = IniDocument.parse(ini({ ...GOOD, DMDServerAddr: '10.0.0.5&', PIN2DMD: '1' }));
  for (const s of restore) doc.set(s.section, s.key, s.value);
  assert.deepEqual(dmdUtilFaults(doc, true), []);
});

test('« garder mes valeurs » ne garde jamais une adresse impossible', () => {
  const faults = dmdUtilFaults(ini({ ...GOOD, DMDServerAddr: '10.0.0.5&', PIN2DMD: '1' }), true);
  const edits = [
    { section: 'Plugin.DMDUtil', key: 'DMDServerAddr' },
    { section: 'Plugin.DMDUtil', key: 'PIN2DMD' },
    { section: 'Player', key: 'ScreenWidth' },
  ];
  const { keepable, forcedIds } = dmdUtilKeepSplit(edits, faults);
  assert.deepEqual(forcedIds, ['Plugin.DMDUtil.DMDServerAddr']);
  assert.equal(keepable.length, 2);
  assert.ok(dmdUtilManualLines(faults).some((l) => l.includes(DMDSERVER_ADDR) && /impossible/.test(l)));
  assert.deepEqual(dmdUtilManualLines([]), []);
});

test('planVpxSync : le constat est dans le plan, le journal (avertissement) et jamais bloquant', () => {
  const cabinet = emptyCabinet();
  cabinet.screens = devPcDisplays().map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  // Une première synchronisation écrit les valeurs de Cyber Pinball et les retient ; le joueur change ensuite l'adresse.
  const first = planVpxSync(cabinet, devPcDisplays(), '', undefined, { usb: [], dmdServer: true });
  assert.deepEqual(first.dmdReel, []);
  const text = IniDocument.parse(first.nextIni!);
  text.set('Plugin.DMDUtil', 'DMDServerAddr', '10.0.0.5&');
  const plan = planVpxSync(cabinet, devPcDisplays(), text.toString(), undefined, { usb: [], dmdServer: true, memory: first.memory });
  assert.equal(plan.dmdReel.length, 1);
  assert.equal(plan.dmdReel[0]!.blocking, true);
  const finding = plan.findings.find((f) => f.message.includes('DMDServerAddr = 10.0.0.5&'));
  assert.ok(finding);
  assert.equal(finding.severity, 'warning');
  // Sans serveur du DMD, la synchronisation ne dit rien du DMD réel.
  const without = planVpxSync(cabinet, devPcDisplays(), text.toString(), undefined, { usb: [], dmdServer: false, memory: first.memory });
  assert.deepEqual(without.dmdReel, []);
});

test('planVpxSync : une valeur gardée (vpxManual) reste signalée', () => {
  const cabinet = emptyCabinet();
  cabinet.screens = devPcDisplays().map(toPhysicalScreen);
  cabinet.roles = { playfield: cabinet.screens[3]!.fingerprint };
  cabinet.vpxManual = ['Plugin.DMDUtil.PIN2DMD'];
  const first = planVpxSync(cabinet, devPcDisplays(), '', undefined, { usb: [], dmdServer: true });
  const text = IniDocument.parse(first.nextIni!);
  text.set('Plugin.DMDUtil', 'PIN2DMD', '1');
  const plan = planVpxSync(cabinet, devPcDisplays(), text.toString(), undefined, { usb: [], dmdServer: true, memory: first.memory });
  assert.deepEqual(plan.dmdReel.map((f) => f.key), ['PIN2DMD']);
});

// --- Après la partie ---

const GAME_OK = ['Plugin DMDUtil loaded', 'Connecting DMDServer on 127.0.0.1:6789', 'DMD Source Changed'];
const GAME_NO_CLIENT = ['Plugin CyberPinballDmd was found but is disabled', 'DMD Source Changed'];

test('ligne du serveur du DMD : un client se connecte', () => {
  assert.equal(dmdServerClientLine('dmdserver : Serveur du DMD : client 3 connecte.'), true);
  assert.equal(dmdServerClientLine('dmdserver : Serveur du DMD : client 3 parti.'), false);
});

test('table à DMD sans client VPX : une ligne claire, avec le plugin éteint si c\'est le cas', () => {
  const problem = dmdNoClientProblem(GAME_NO_CLIENT, 0)!;
  assert.match(problem, /aucun client VPX/);
  assert.match(problem, /noir/);
  assert.match(problem, /CyberPinballDmd est éteint/);
  assert.match(problem, /aucune ligne « Connecting DMDServer »/);
  assert.ok(dmdNoClientJournal('table-1', GAME_NO_CLIENT, 0)!.startsWith('Partie (table-1) : '));
});

test('table à DMD avec tentative de connexion mais sans client : l\'adresse visée est dite', () => {
  assert.match(dmdNoClientProblem(GAME_OK, 0)!, /127\.0\.0\.1/);
});

test('un client vu, ou une table sans DMD : rien à dire', () => {
  assert.equal(dmdNoClientProblem(GAME_OK, 1), undefined);
  assert.equal(dmdNoClientProblem(['Plugin DMDUtil loaded'], 0), undefined);
  assert.equal(dmdNoClientJournal('t', [], 0), undefined);
});

test('faits d\'une partie : tentatives de connexion et plantage de libserum', () => {
  const facts = dmdGameFacts(['Connecting DMDServer on 10.0.0.5&:6789', 'libserum fatal error in unhandled Windows exception: structured exception (0xe06d7363)']);
  assert.deepEqual(facts.serverTargets, ['10.0.0.5&']);
  assert.equal(facts.serumCrash, true);
});

test('« A buggy plugin » : relié à l\'adresse impossible, seulement dans ce cas', () => {
  const failure = 'Visual Pinball Error : A buggy plugin has put VPX in an invalid state';
  const bad = ['Connecting DMDServer on 10.0.0.5&:6789', 'libserum fatal error'];
  const cause = dmdBuggyPluginCause(failure, bad)!;
  assert.match(cause, /10\.0\.0\.5&/);
  assert.match(cause, /DMDServerAddr = 127\.0\.0\.1/);
  assert.equal(dmdBuggyPluginCause(failure, ['Connecting DMDServer on 127.0.0.1:6789']), undefined);
  assert.equal(dmdBuggyPluginCause('Autre erreur', bad), undefined);
  assert.equal(dmdBuggyPluginCause(undefined, bad), undefined);
});
