// VPX qui ne se ferme pas (PinCab, 28/11/2026, Back to the Future, trois sorties sur cinq) : Exit tenu
// quelques secondes, VPX écrit « Closing player… » puis « PUP Manager stop » et plus rien. Écran figé,
// son de la bille en boucle, front-end qui attend toujours la fin du processus.
// Invariants : une fermeture qui dure plus de VPX_SHUTDOWN_KILL_MS est coupée par Cyber Pinball, jamais
// avant ; une fenêtre qui revient remet le compte à zéro ; le « Closing player » d'une partie précédente
// (journal cumulatif) ne compte pas ; le launcher branche ce guet et lit le journal par la fin seulement.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { vpxClosing, vpxClosingLogged, vpxLogLineTime, vpxPupStopSilenceMs, vpxStuckInPup, VPX_CLOSING_REACT_MS, VPX_CLOSING_SILENCE_KILL_MS, VPX_PUP_STOP_KILL_MS, VPX_SHUTDOWN_KILL_MS, watchVpxShutdown } from '../index';

// Les tests de app/ chargent app/dist.
const { closingMute } = require(path.join(REPO_ROOT, 'app', 'dist', 'vpx-closing-mute.js'));

const local = (h: number, m: number, s: number) => new Date(2026, 10, 28, h, m, s, 0).getTime();

// Fin du journal du PinCab (28/11/2026 01:34), abrégée.
const BLOQUE = [
  '2026-11-28 01:30:12.100 INFO  Game started',
  '2026-11-28 01:34:54.694 INFO  Closing player...',
  '2026-11-28 01:34:54.700 INFO  PUP Manager stop',
].join('\n');

test("l'heure d'une ligne du journal de VPX se lit, sinon elle est ignorée", () => {
  assert.equal(vpxLogLineTime('2026-11-28 01:34:54.694 INFO Closing player...'), new Date(2026, 10, 28, 1, 34, 54, 694).getTime());
  assert.equal(vpxLogLineTime('Closing player...'), undefined);
});

test('« Closing player » compte depuis le lancement, pas celui d\'une partie précédente', () => {
  assert.equal(vpxClosingLogged(BLOQUE, local(1, 30, 0)), true);
  // Lancé après la fermeture du journal : c'est une partie d'avant.
  assert.equal(vpxClosingLogged(BLOQUE, local(2, 0, 0)), false);
  assert.equal(vpxClosingLogged('2026-11-28 01:30:12.100 INFO Game started', local(1, 0, 0)), false);
});

test('VPX arrêté dans le PuP-Pack se reconnaît à la dernière ligne utile du journal', () => {
  assert.equal(vpxStuckInPup(BLOQUE), true);
  assert.equal(vpxStuckInPup(`${BLOQUE}\n2026-11-28 01:34:55.000 INFO Unloading plugins\n\n`), false);
  assert.equal(vpxStuckInPup(''), false);
});

test('la fermeture n\'est coupée qu\'après la limite, et le compte repart si la fenêtre revient', () => {
  let w = watchVpxShutdown(undefined, false, 1000);
  assert.deepEqual(w, { since: undefined, kill: false });
  w = watchVpxShutdown(w.since, true, 2000);
  assert.deepEqual(w, { since: 2000, kill: false });
  w = watchVpxShutdown(w.since, true, 2000 + VPX_SHUTDOWN_KILL_MS);
  assert.equal(w.kill, false);
  w = watchVpxShutdown(w.since, true, 2001 + VPX_SHUTDOWN_KILL_MS);
  assert.equal(w.kill, true);
  // La fenêtre est revenue (menu, pause) : plus de fermeture en cours.
  w = watchVpxShutdown(w.since, false, 20_000);
  assert.deepEqual(w, { since: undefined, kill: false });
});

test('silence après « PUP Manager stop » : seuil court de 3 s, sans toucher une sortie normale', () => {
  const t = new Date(2026, 10, 28, 1, 34, 54, 700).getTime();
  assert.equal(VPX_PUP_STOP_KILL_MS < VPX_SHUTDOWN_KILL_MS, true);
  // Mesure du silence depuis la ligne ; partie précédente, ligne suivante ou journal vide : pas de mesure.
  assert.equal(vpxPupStopSilenceMs(BLOQUE, t + 1500, local(1, 30, 0)), 1500);
  assert.equal(vpxPupStopSilenceMs(BLOQUE, t + 1500, local(2, 0, 0)), undefined);
  assert.equal(vpxPupStopSilenceMs(`${BLOQUE}\n2026-11-28 01:34:55.000 INFO Unloading plugins`, t + 9000, 0), undefined);
  assert.equal(vpxPupStopSilenceMs('', t, 0), undefined);
  // Sortie normale (déchargement qui suit en moins de 3 s) : jamais coupée, même à 2,9 s de silence.
  let w = watchVpxShutdown(undefined, true, 1000, undefined, 2900);
  assert.equal(w.kill, false);
  // Bloqué à « PUP Manager stop » : coupé dès 3 s, bien avant les 10 s.
  w = watchVpxShutdown(w.since, true, 1500, undefined, VPX_PUP_STOP_KILL_MS + 1);
  assert.equal(w.kill, true);
  // Hors fermeture, le silence ne coupe rien.
  assert.equal(watchVpxShutdown(undefined, false, 1000, undefined, 60_000).kill, false);
});

// VPX 10.9.0-7328 (PinCab, 19 et 20/12/2026, cinq parties sur treize, jamais sous 10.8.1) : « Closing player… »
// puis un silence de 15 à 20 s à un endroit qui change (arrêt de DOF, déchargement de plugins), fenêtre
// figée, musique du PuP-Pack qui continue. Une fermeture normale écrit « Player closed. » 0,4 à 0,5 s plus tard.
const dix = (s: number, ms = 0) => new Date(2026, 11, 20, 11, 37, s, ms).getTime();
const NORMALE = [
  '2026-12-20 11:37:43.100 INFO  Closing player...',
  '2026-12-20 11:37:43.250 INFO  CyberPinballPac unloaded',
  '2026-12-20 11:37:43.520 INFO  Player closed.',
].join('\n');
const LENTE = ['2026-12-20 11:37:30.000 INFO  Game started', '2026-12-20 11:37:43.100 INFO  Closing player...', '2026-12-20 11:37:43.300 INFO  Nixie unloaded'].join('\n');

test('la fermeture se lit dans le journal : durée, silence, fin écrite', () => {
  assert.equal(vpxClosing('2026-12-20 11:37:30.000 INFO  Game started', dix(44), dix(0)), undefined);
  const lente = vpxClosing(LENTE, dix(46, 300), dix(0))!;
  assert.deepEqual({ closed: lente.closed, silenceMs: lente.silenceMs, elapsedMs: lente.elapsedMs }, { closed: false, silenceMs: 3000, elapsedMs: 3200 });
  assert.equal(vpxClosing(NORMALE, dix(44), dix(0))!.closed, true);
  // Closing d'une partie précédente (journal cumulé) : pas de mesure.
  assert.equal(vpxClosing(LENTE, dix(50), dix(59)), undefined);
  // Ligne sans heure : rien de mesurable.
  assert.equal(vpxClosing('Closing player...', dix(50), 0), undefined);
});

test('fermeture lente : le joueur est servi après 1 s, VPX fermé après 4 s de silence, jamais une fermeture normale', () => {
  assert.equal(VPX_CLOSING_REACT_MS < VPX_CLOSING_SILENCE_KILL_MS && VPX_CLOSING_SILENCE_KILL_MS < VPX_SHUTDOWN_KILL_MS, true);
  // La plus longue fermeture normale relevée (0,5 s) ne déclenche rien : ni réaction, ni coupure.
  const normale = vpxClosing(NORMALE.split('\n').slice(0, 2).join('\n'), dix(43, 600), dix(0))!;
  assert.equal(normale.elapsedMs > VPX_CLOSING_REACT_MS || normale.silenceMs > VPX_CLOSING_SILENCE_KILL_MS, false);
  // Fermeture bloquée : à 4 s de silence exactement, pas encore ; au-delà, oui, bien avant les 10 s.
  let w = watchVpxShutdown(undefined, true, 1000, undefined, undefined, VPX_CLOSING_SILENCE_KILL_MS);
  assert.equal(w.kill, false);
  w = watchVpxShutdown(w.since, true, 1500, undefined, undefined, VPX_CLOSING_SILENCE_KILL_MS + 1);
  assert.equal(w.kill, true);
  // Sans fermeture en cours, le silence du journal ne coupe rien.
  assert.equal(watchVpxShutdown(undefined, false, 1000, undefined, undefined, 60_000).kill, false);
  // Le blocage relevé le 20/12 (16,8 s) aurait été coupé à 4,2 s de silence au plus.
  assert.equal(vpxClosing(LENTE, dix(47, 400), dix(0))!.silenceMs > VPX_CLOSING_SILENCE_KILL_MS, true);
});

test('le launcher réagit à la fermeture lente : roue au premier plan, son coupé puis rendu avant la fermeture forcée', () => {
  const launcher = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.match(launcher, /vpxClosing\(tail, Date\.now\(\), t0\)/);
  assert.match(launcher, /closing\.elapsedMs > VPX_CLOSING_REACT_MS && !closingReacted[\s\S]*?mute\.mute\(\)[\s\S]*?opts\.onClosing\?\.\(\)/);
  // Le curseur audio revient à 1 avant child.kill() de la fermeture forcée, et dès « Player closed. ».
  assert.match(launcher, /if \(watch\.kill\) \{\s*shutdownKilled = true;[\s\S]*?mute\.restore\(\)[\s\S]*?child\.kill\(\)/);
  assert.match(launcher, /closing\?\.closed && mute\.muted/);
  // Une coupure jamais rendue est réparée au départ de la partie suivante.
  assert.match(launcher, /if \(muteUnsettled\) \{[\s\S]*?mute\.reset\(\)/);
  // Aucun tube jamais lu : stdout et stderr de VPX ne bloquent personne.
  assert.match(launcher, /spawn\(opts\.exe, args, \{[^}]*stdio: 'ignore'/);
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /const onClosing = \(\) => \{[\s\S]*?void showMenuAgain\(\)/);
  assert.match(front, /launchVpx\(\{[^}]*onClosing, onVr, onPlaying, onForeground, onWindows \}\)/);
});

test('le son de VPX coupé est rendu : curseur à 0 puis à 1 sur les mêmes sorties, jamais une erreur', () => {
  const calls: string[] = [];
  const host = { endpoints: () => ['a', 'b'], set: (pid: number, id: string, level: number) => void calls.push(`${pid}|${id}|${level}`) };
  const mute = closingMute(42, host);
  assert.equal(mute.muted, false);
  assert.equal(mute.mute(), 2);
  assert.equal(mute.muted, true);
  assert.equal(mute.restore(), true);
  assert.equal(mute.muted, false);
  assert.deepEqual(calls, ['42|a|0', '42|b|0', '42|a|1', '42|b|1']);
  // Sans coupure en cours, restore ne touche rien ; reset remet toutes les sorties à 1.
  calls.length = 0;
  mute.restore();
  assert.deepEqual(calls, []);
  mute.reset();
  assert.deepEqual(calls, ['42|a|1', '42|b|1']);
  // Une sortie qui refuse n'interrompt rien et restore le dit.
  const broken = closingMute(1, { endpoints: () => ['x'], set: () => { throw new Error('session partie'); } });
  assert.equal(broken.mute(), 0);
  broken.reset();
});

test('le launcher ferme VPX bloqué à la fermeture, avec une notice, et lit le journal par la fin', () => {
  const launcher = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.match(launcher, /watchVpxShutdown\(shutdownSince, ending, Date\.now\(\), undefined, pupSilence, closingSilence\)/);
  assert.match(launcher, /vpxPupStopSilenceMs\(tail, Date\.now\(\), t0\)/);
  assert.match(launcher, /if \(watch\.kill\) \{[\s\S]*?notices\.push\([\s\S]*?child\.kill\(\)/);
  assert.match(launcher, /vpxClosingLogged\(tail, t0\)/);
  assert.match(launcher, /function readLogEnd\(/);
});
