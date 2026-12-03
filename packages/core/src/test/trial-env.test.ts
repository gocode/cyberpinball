// Relance propre après un essai : le 29/11/2026, le veilleur de la relance par Start lancé par un essai
// de Ghostbusters (CYBERPINBALL_STRESS, CYBERPINBALL_TABLE…) rouvrait Cyber Pinball en essai à chaque
// appui long sur Start. Invariants : la relance ne transmet aucune variable d'essai (casse ignorée,
// comme Windows), un essai ne lance pas le veilleur, et un démarrage hors essai qui en voit le dit.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { relaunchProcessRole } from '../start-relaunch';
import { appLaunchEnv, SET_BY_APP, trialEnvNotice, trialEnvVars, trialLaunch } from '../trial-env';
import { REPO_ROOT } from './i18n-scan';

const source = (file: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', file), 'utf8').replace(/\r\n/g, '\n');

// Environnement relevé sur la borne : celui du veilleur lancé par l'essai.
const leftover = {
  Path: 'C:\\Windows\\system32',
  USERPROFILE: 'D:\\Borne',
  CYBERPINBALL_STRESS: '1',
  CYBERPINBALL_TABLE: 'Ghostbusters LE',
  CYBERPINBALL_AUTOPILOT: '1',
  CYBERPINBALL_PARTIE_MS: '60000',
  CYBERPINBALL_A_L_ECRAN: '1',
  Cyberpinball_Capture: 'C:\\temp\\gb',
  ELECTRON_RUN_AS_NODE: '1',
  NODE_TEST_CONTEXT: 'child',
};

test('Relance : aucune variable d\'essai transmise, quelle que soit la casse ; le reste de Windows gardé', () => {
  const env = appLaunchEnv(leftover);
  assert.deepEqual(env, { Path: 'C:\\Windows\\system32', USERPROFILE: 'D:\\Borne' });
  assert.deepEqual(trialEnvVars(env), []);
  assert.equal(trialLaunch(env), false);
});

test('Essai reconnu par ses variables pilotes, casse ignorée', () => {
  assert.ok(trialLaunch({ cyberpinball_stress: '1' }));
  assert.ok(trialLaunch({ CYBERPINBALL_HOME: 'D:\\bac' }));
  assert.ok(!trialLaunch({ CYBERPINBALL_TABLE: 'Ghostbusters LE' }), 'une table imposée seule ne fait pas un essai');
  assert.ok(!trialLaunch({ CYBERPINBALL_STRESS: '' }), 'variable vide : absente');
});

test('Journal au démarrage : avertissement hors essai, simple note en essai, rien sans variable', () => {
  const stray = trialEnvNotice({ CYBERPINBALL_TABLE: 'Ghostbusters LE', CYBERPINBALL_PARTIE_MS: '60000' })!;
  assert.equal(stray.warn, true);
  assert.match(stray.text, /CYBERPINBALL_PARTIE_MS, CYBERPINBALL_TABLE/);
  assert.equal(trialEnvNotice(leftover)!.warn, false);
  assert.equal(trialEnvNotice({ Path: 'x' }), undefined);
  assert.equal(trialEnvNotice({ ELECTRON_RUN_AS_NODE: '1' }), undefined, 'le mode Node du veilleur n\'est pas un essai');
});

// Rapport d'une borne (02/12/2026) : mode débogage en partie, chaque démarrage avertissait d'un
// « processus d'essai » à cause de la variable que Cyber Pinball venait de poser lui-même.
// Invariant : toute variable CYBERPINBALL_* que l'application pose d'elle-même est connue de la note.
test('Journal au démarrage : rien pour les variables que Cyber Pinball pose lui-même', () => {
  const own = Object.fromEntries(SET_BY_APP.map((name) => [name, '1']));
  assert.equal(trialEnvNotice(own), undefined);
  assert.equal(trialEnvNotice({ ...own, CYBERPINBALL_TABLE: 'Essai' })!.text.includes('CADENCE'), false);
  const dir = path.join(REPO_ROOT, 'app', 'src');
  const code = fs.readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => source(f)).join('\n');
  const core = path.join(REPO_ROOT, 'packages', 'core', 'src');
  const constants = fs.readdirSync(core).filter((f) => f.endsWith('.ts')).map((f) => fs.readFileSync(path.join(core, f), 'utf8')).join('\n') + code;
  const posed = [...code.matchAll(/process\.env\[(\w+)\]\s*=(?!=)/g)].map((m) => constants.match(new RegExp(`const ${m[1]} = '(\\w+)'`))?.[1] ?? m[1]!);
  assert.ok(posed.includes('CYBERPINBALL_CADENCE_DIRECTE'), `affectations relevées : ${posed.join(', ')}`);
  // La langue n'est réécrite que si un essai l'avait déjà posée (language.ts).
  assert.deepEqual(posed.filter((name) => !SET_BY_APP.includes(name) && name !== 'CYBERPINBALL_LANGUE'), []);
});

test('Veilleur : la relance par Start part d\'un environnement nettoyé', () => {
  const veilleur = source('veilleur.ts');
  assert.match(veilleur, /const env = appLaunchEnv\(process\.env\)/);
  assert.doesNotMatch(veilleur, /\{ \.\.\.process\.env \}/);
});

test('Veilleur : un essai ne le lance pas, et il part lui aussi d\'un environnement nettoyé', () => {
  const relaunch = source('start-relaunch.ts');
  assert.match(relaunch, /function startWatcher\(\)[\s\S]{0,400}trialLaunch\(process\.env\)[\s\S]{0,300}appLaunchEnv\(process\.env\)/);
});

test('Pid noté : le rôle se lit dans la ligne de commande, un sous-processus de Chromium n\'est ni veilleur ni application', () => {
  const exe = '"D:\\Borne\\CyberPinball\\CyberPinball.exe"';
  // Relevé de la borne le 29/11/2026 : le pid 10848 du veilleur repris par le service audio.
  assert.equal(relaunchProcessRole(`${exe} --type=utility --utility-sub-type=audio.mojom.AudioService --lang=fr`), 'child');
  assert.equal(relaunchProcessRole(`${exe} --type=renderer --app-path="C:\\x\\veilleur.js"`), 'child');
  assert.equal(relaunchProcessRole(`${exe} D:\\Borne\\CyberPinball\\resources\\app\\dist\\veilleur.js`), 'watcher');
  assert.equal(relaunchProcessRole(`${exe} --veilleur`), 'watcher');
  assert.equal(relaunchProcessRole(exe), 'app');
  assert.equal(relaunchProcessRole(`${exe} --borne-dediee`), 'app');
});

test('Pid noté : chaque vérification demande le rôle attendu', () => {
  const calls = [...source('veilleur.ts').matchAll(/cyberPinballAlive\([^\n]*/g), ...source('start-relaunch.ts').matchAll(/cyberPinballAlive\([^\n]*/g)];
  assert.ok(calls.length >= 5, `${calls.length} appels`);
  for (const call of calls) assert.match(call[0], /'(watcher|app)'/, call[0]);
  assert.match(source('start-relaunch-process.ts'), /relaunchProcessRole\(commandLine\) === role/);
});

test('Démarrage : les variables d\'essai vues sont notées au journal', () => {
  assert.match(source('main.ts'), /trialEnvNotice\(process\.env\)/);
});
