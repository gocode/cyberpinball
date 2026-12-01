// Exclusion de VPX de l'analyse de Defender (defender.ts) : rapport du 29/11/2026, des tables ramaient parce que
// l'antivirus analysait le code compilé par leur script pendant la partie (le fil des images attendait dans MPCLIENT.DLL).
// Invariants : le constat vient de la mesure seule (≥ 3 à-coups, plus de la moitié des relevés dans l'antivirus) ; un autre
// antivirus est expliqué, rien n'est posé ; jamais de proposition pendant la partie ; « Plus tard » attend 3 parties
// touchées ; « Ne plus proposer » ne laisse que le constat ; les chemins exclus sont complets ; la partie suivante
// confirme ou dément l'exclusion ; une autre version de VPX se remplace en une autorisation ; le désinstalleur la retire.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  answerDefender,
  antivirusFinding,
  antivirusHit,
  defenderExclusionScript,
  defenderHealthFacts,
  defenderOffer,
  defenderPrograms,
  noteDefenderGame,
  noteExclusionPosed,
  noteExclusionRemoved,
  readDefenderState,
} from '../defender';
import { HEALTH_CHECK_FINDINGS, healthLines } from '../health';
import { perfFacts, perfLines } from '../performances';
import { parseVpxCadence, recordGameCadence, stallAntivirus, stallAntivirusOf, tableCadence, type TableCadenceEntry } from '../vpxcadence';

const TABLE = 'C:\\Tables\\Funhouse.vpx';
const SLOW = 'Cadence end: frames=1013 duration=65.9s fps=15.4 p50=37ms p95=186ms p99=1358ms max=2178ms late=6.4% stalls=60 worst10s=0.7fps';
const FEW = 'Cadence end: frames=3000 duration=50.0s fps=60.0 p50=17ms p95=17ms p99=25ms max=130ms late=0.1% stalls=2 worst10s=58.0fps';
const FINE = 'Cadence end: frames=3000 duration=50.0s fps=60.0 p50=17ms p95=17ms p99=25ms max=26ms late=0.1% stalls=0 worst10s=60.0fps';

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'defender-'));

/** Une partie enregistrée : `av` = module et part des relevés des à-coups. */
function game(logs: string, line: string, av?: { kind: 'defender' | 'other'; name?: string; module: string; share: number }): TableCadenceEntry {
  recordGameCadence(logs, TABLE, parseVpxCadence(line)!, 60, new Date(), false, [], undefined, av);
  return tableCadence(logs, TABLE)[0]!;
}
const MPCLIENT = { kind: 'defender' as const, module: 'MPCLIENT.DLL', share: 0.8 };
const VPX = ['C:\\CyberPinball\\emulators\\vpx\\10.8.1-5436\\VPinballX_BGFX64.exe', 'C:\\CyberPinball\\emulators\\vpx\\current\\VPinballX_BGFX64.exe'];

test('le module nommé dans le relevé dit quel antivirus : Defender, un autre nommé, ou un antivirus tiers inconnu', () => {
  assert.deepEqual(stallAntivirus('MPCLIENT.DLL'), { kind: 'defender' });
  assert.deepEqual(stallAntivirus('amsi.dll'), { kind: 'defender' });
  assert.equal(stallAntivirus('aswhook.dll')?.kind, 'other');
  assert.equal(stallAntivirus('d3d11.dll'), undefined);
});

test('stallAntivirusOf : le module le plus relevé pendant les à-coups, avec sa part', () => {
  const lines = [
    'Cadence: stall of 400 ms at 10.0 s; main thread 10 samples: 8 under MPCLIENT.DLL, 2 under vpinball.exe',
    'Cadence: stall of 300 ms at 20.0 s; main thread 10 samples: 9 under MPCLIENT.DLL, 1 under vpinball.exe',
  ];
  const av = stallAntivirusOf(lines);
  if (av) {
    assert.equal(av.kind, 'defender');
    assert.ok(av.share > 0.5);
  }
});

test('seuils : au moins 3 à-coups, partie ramée ou saccadée, plus de la moitié des relevés dans l’antivirus', () => {
  const logs = dir();
  assert.equal(antivirusHit(game(logs, SLOW, MPCLIENT)), 'defender');
  assert.equal(antivirusHit(game(logs, SLOW, { ...MPCLIENT, share: 0.5 })), undefined, 'la moitié exactement ne suffit pas');
  assert.equal(antivirusHit(game(logs, FEW, MPCLIENT)), undefined, 'moins de 3 à-coups');
  assert.equal(antivirusHit(game(logs, FINE, MPCLIENT)), undefined, 'partie tenue');
  assert.equal(antivirusHit(game(logs, SLOW)), undefined, 'aucun antivirus relevé : jamais deviné');
  assert.equal(antivirusHit(game(logs, SLOW, { kind: 'other', name: 'Avast', module: 'aswhook.dll', share: 0.9 })), 'other');
});

test('le constat : Defender porte le bouton, un autre antivirus est expliqué sans rien poser, la Santé le remonte', () => {
  const logs = dir();
  game(logs, SLOW, MPCLIENT);
  const finding = antivirusFinding(logs, TABLE)!;
  assert.equal(finding.code, 'antivirusSlow');
  assert.equal(finding.title, 'L’antivirus de Windows ralentit cette table');
  assert.equal(finding.command?.id, 'defenderExclude');
  game(logs, SLOW, { kind: 'other', name: 'Avast', module: 'aswhook.dll', share: 0.9 });
  const other = antivirusFinding(logs, TABLE)!;
  assert.match(other.title, /Avast/);
  assert.equal(other.command, undefined, 'rien à poser pour un autre antivirus');
  assert.equal(other.fix, undefined);
  assert.ok((HEALTH_CHECK_FINDINGS as readonly string[]).includes('antivirusSlow'));
  game(logs, FINE);
  assert.equal(antivirusFinding(logs, TABLE), undefined, 'une partie tenue efface le constat');
});

test('jamais de proposition pendant la partie ; elle attend le retour', () => {
  const logs = dir();
  const state = noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  assert.ok(state.pending);
  assert.equal(defenderOffer(state, { inGame: true, programs: VPX }), undefined);
  assert.equal(defenderOffer(state, { inGame: false, programs: VPX })?.table, 'Funhouse');
  assert.equal(defenderOffer(state, { inGame: false, programs: VPX })?.stalls, 60);
});

test('« Plus tard » : la proposition revient après 3 parties touchées, pas avant', () => {
  const logs = dir();
  noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  answerDefender(logs, 'later');
  assert.equal(defenderOffer(readDefenderState(logs), { inGame: false, programs: VPX }), undefined);
  for (let i = 1; i <= 2; i++) {
    const s = noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
    assert.equal(defenderOffer(s, { inGame: false, programs: VPX }), undefined, `partie touchée ${i} : trop tôt`);
  }
  const third = noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  assert.ok(defenderOffer(third, { inGame: false, programs: VPX }), '3e partie touchée : la proposition revient');
});

test('« Ne plus proposer » : plus de proposition, le constat reste', () => {
  const logs = dir();
  noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  answerDefender(logs, 'never');
  for (let i = 0; i < 5; i++) noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  assert.equal(defenderOffer(readDefenderState(logs), { inGame: false, programs: VPX }), undefined);
  assert.ok(antivirusFinding(logs, TABLE), 'le constat reste dans Santé et sur la fiche');
});

test('un autre antivirus ne propose rien', () => {
  const logs = dir();
  const s = noteDefenderGame(logs, game(logs, SLOW, { kind: 'other', name: 'Avast', module: 'aswhook.dll', share: 0.9 }), 'Funhouse', VPX);
  assert.equal(s.pending, undefined);
});

test('la partie suivante de la table confirme l’exclusion (plus d’antivirus) ou la dément (encore là)', () => {
  const logs = dir();
  noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  noteExclusionPosed(logs, VPX, undefined);
  assert.equal(readDefenderState(logs).pending, undefined, 'la proposition est oubliée une fois l’exclusion posée');
  assert.equal(defenderOffer(readDefenderState(logs), { inGame: false, programs: VPX }), undefined);
  assert.equal(noteDefenderGame(logs, game(logs, FINE), 'Funhouse', VPX).exclusion?.check, 'ok');
  assert.equal(noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX).exclusion?.check, 'failed');
  const finding = antivirusFinding(logs, TABLE)!;
  assert.equal(finding.command?.id, 'defenderRemove', 'exclusion inutile : le retrait est proposé');
  assert.equal(healthLines({ at: '', disks: [], vpx: { installed: '10.8.1' }, defender: { status: 'failed' } }).some((l) => l.target.kind === 'defender'), true);
});

test('l’exclusion est atteignable d’avance dès que VPX est installé : Santé et Performances ont leur ligne, sans pastille', () => {
  const logs = dir();
  // Rapport du 01/12/2026 : sur la borne, aucune partie touchée, donc ni ligne ni écran : l’exclusion n’était atteignable nulle part.
  const facts = defenderHealthFacts(readDefenderState(logs), VPX);
  assert.deepEqual(facts, { status: 'none' });
  const own = healthLines({ at: '', disks: [], vpx: { installed: '10.8.1' }, defender: facts }).filter((l) => l.target.kind === 'defender');
  assert.equal(own.length, 1);
  assert.equal(own[0]!.state, 'ok', 'rien de mesuré : aucun point à revoir');
  const perf = perfLines(perfFacts([], () => undefined, { defender: facts }));
  assert.equal(perf.filter((l) => l.group === 'windows' && l.target.kind === 'defender').length, 1);
  assert.equal(perf.filter((l) => l.state !== 'ok').length, 0);
  // Sans VPX il n’y a rien à exclure ; une partie touchée garde son constat.
  assert.equal(defenderHealthFacts(readDefenderState(logs), undefined), undefined);
  noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', VPX);
  assert.equal(defenderHealthFacts(readDefenderState(logs), undefined)?.lastHit?.table, 'Funhouse');
  assert.equal(healthLines({ at: '', disks: [], vpx: {}, defender: defenderHealthFacts(readDefenderState(logs), VPX) }).find((l) => l.target.kind === 'defender')?.state, 'check');
});

test('une autre version de VPX : l’exclusion est périmée, la proposition revient', () => {
  const logs = dir();
  noteExclusionPosed(logs, VPX, 'x');
  const next = ['C:\\CyberPinball\\emulators\\vpx\\10.9.0\\VPinballX_BGFX64.exe', VPX[1]!];
  const s = noteDefenderGame(logs, game(logs, SLOW, MPCLIENT), 'Funhouse', next);
  assert.ok(defenderOffer(s, { inGame: false, programs: next }));
  noteExclusionRemoved(logs);
  assert.equal(readDefenderState(logs).exclusion, undefined);
});

test('les programmes exclus sont des chemins complets, jamais le nom seul', () => {
  const real = 'C:\\CyberPinball\\emulators\\vpx\\10.8.1-5436\\VPinballX_BGFX64.exe';
  const current = 'C:\\CyberPinball\\emulators\\vpx\\current\\VPinballX_BGFX64.exe';
  assert.deepEqual(defenderPrograms(real, current), [real, current]);
  assert.deepEqual(defenderPrograms('VPinballX_BGFX64.exe', 'VPinballX_BGFX64.exe'), []);
  const script = defenderExclusionScript({ add: [real, current] });
  assert.match(script, /Add-MpPreference -ExclusionProcess 'C:\\CyberPinball\\emulators\\vpx\\10\.8\.1-5436\\VPinballX_BGFX64\.exe', /);
  assert.doesNotMatch(script, /-ExclusionProcess 'VPinballX_BGFX64\.exe'/);
});

test('l’autre version est retirée dans le même script que la nouvelle (une seule autorisation), puis relue', () => {
  const script = defenderExclusionScript({ add: [VPX[0]!], remove: ['C:\\ancien\\VPinballX_BGFX64.exe'] });
  assert.ok(script.indexOf('Remove-MpPreference') < script.indexOf('Add-MpPreference'));
  assert.match(script, /Get-MpPreference/);
  assert.match(script, /exit 3/);
  assert.match(defenderExclusionScript({ add: [], remove: [VPX[0]!] }), /Remove-MpPreference/);
});

test('le désinstalleur retire l’exclusion de VPX sous la même autorisation que le pare-feu', () => {
  const nsi = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'scripts', 'installeur', 'cyberpinball.nsi'), 'utf8');
  assert.match(nsi, /Remove-MpPreference/);
  assert.match(nsi, /logs\\defender\.json/, 'seulement si l’application a posé une exclusion (son état la note)');
  assert.match(nsi, /\$Racine\\emulators\\vpx\\\*/, 'les chemins sous le dossier de VPX de cette installation');
  const guard = nsi.indexOf('$BacASable == ""');
  assert.ok(guard > 0 && guard < nsi.indexOf('Remove-MpPreference'), 'dans le bloc gardé (pas de bac à sable, pas d’installation silencieuse)');
  assert.ok(nsi.indexOf('Remove-MpPreference') < nsi.indexOf('ExecShellWait "runas"'), 'avant l’élévation unique');
});
