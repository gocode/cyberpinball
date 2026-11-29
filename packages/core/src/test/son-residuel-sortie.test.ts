// Son resté coincé après la fermeture forcée de VPX (PinCab, 29/11/2026, Ghostbusters) : VPX bloqué à
// l'arrêt du PuP-Pack, fermé par Cyber Pinball ; plus aucun VPX, PinUp ni B2S vivant, et un son tournait
// en boucle jusqu'au redémarrage du service Windows « Audio ».
// Invariants : après une fermeture forcée, le journal dit si un flux « actif » n'a plus de processus (ou si
// une sortie est audible sans programme qui y joue) ; un programme vivant qui joue (le front-end, Edge) ne
// compte jamais ; un flux en train de se fermer, disparu à la seconde lecture, ne compte pas ; une lecture
// impossible ne dit rien et ne bloque pas la fin de partie ; le lanceur branche cette vérification sur ses
// trois fermetures de force, et seulement sur elles.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  RESIDUAL_PEAK,
  hasResidualAudio,
  noResidualAudioLine,
  persistentResidualAudio,
  residualAudio,
  residualAudioLine,
  residualAudioNotice,
  type ResidualEndpoint,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

const VPX = 4242;
const CYBER = 111;
const alive = (pid: number) => pid === CYBER;

const endpoint = (sessions: ResidualEndpoint['sessions'], peak = 0, id = 'sortie-1'): ResidualEndpoint => ({ id, peak, sessions });

test("un flux actif dont le processus a disparu est un flux orphelin, même muet", () => {
  const r = residualAudio([endpoint([{ pid: VPX, state: 'active', peak: 0.4 }], 0.4)], alive);
  assert.deepEqual(r.orphans, [{ endpoint: 'sortie-1', pid: VPX, peak: 0.4 }]);
  assert.equal(hasResidualAudio(r), true);
  assert.equal(hasResidualAudio(residualAudio([endpoint([{ pid: VPX, state: 'active', peak: 0 }])], alive)), true);
});

test('le front-end, une application vivante ou les sons du système qui jouent ne sont pas un son coincé', () => {
  const r = residualAudio(
    [endpoint([{ pid: CYBER, state: 'active', peak: 0.3 }, { pid: 0, state: 'active', peak: 0.1 }], 0.3)],
    alive,
  );
  assert.equal(hasResidualAudio(r), false);
});

test("une session fermée, ou en attente, d'un processus disparu n'est pas un son : seule la session active compte", () => {
  const r = residualAudio([endpoint([{ pid: VPX, state: 'expired', peak: 0 }, { pid: VPX, state: 'inactive', peak: 0 }])], alive);
  assert.equal(hasResidualAudio(r), false);
});

test('une sortie audible sans programme vivant qui y joue est signalée, sinon non', () => {
  const heard = residualAudio([endpoint([], RESIDUAL_PEAK * 5)], alive);
  assert.deepEqual(heard.silentOwnerEndpoints, [{ endpoint: 'sortie-1', peak: RESIDUAL_PEAK * 5 }]);
  assert.equal(hasResidualAudio(residualAudio([endpoint([], 0)], alive)), false);
  // Le niveau d'une sortie muette et vide reste sous le seuil.
  assert.equal(hasResidualAudio(residualAudio([endpoint([], RESIDUAL_PEAK / 2)], alive)), false);
  // Un programme vivant joue sur la sortie : il explique ce qu'on y entend.
  assert.equal(hasResidualAudio(residualAudio([endpoint([{ pid: CYBER, state: 'active', peak: 0.2 }], 0.2)], alive)), false);
});

test('un flux orphelin sur une sortie ne la fait pas compter une seconde fois', () => {
  const r = residualAudio([endpoint([{ pid: VPX, state: 'active', peak: 0.4 }], 0.4)], alive);
  assert.equal(r.silentOwnerEndpoints.length, 0);
});

test("la seconde lecture confirme : ce qui a disparu entre les deux n'est pas gardé", () => {
  const first = residualAudio(
    [endpoint([{ pid: VPX, state: 'active', peak: 0.4 }], 0.4, 'a'), endpoint([], 0.2, 'b')],
    alive,
  );
  const second = residualAudio([endpoint([{ pid: VPX, state: 'active', peak: 0.4 }], 0.4, 'a'), endpoint([], 0, 'b')], alive);
  const kept = persistentResidualAudio(first, second);
  assert.deepEqual(kept.orphans.map((o) => o.endpoint), ['a']);
  assert.deepEqual(kept.silentOwnerEndpoints, []);
  assert.equal(hasResidualAudio(persistentResidualAudio(first, residualAudio([endpoint([], 0, 'a')], alive))), false);
});

test('le journal dit le processus, la sortie et le niveau, sans chemin ni nom du joueur', () => {
  const line = residualAudioLine(residualAudio([endpoint([{ pid: VPX, state: 'active', peak: 0.4 }], 0.4)], alive));
  assert.match(line, /processus 4242 \(disparu\) sur sortie-1/);
  assert.match(line, /crête 0\.400/);
  assert.match(line, /Son résiduel après la fermeture forcée de VPX/);
  assert.match(noResidualAudioLine(), /aucun flux audio resté actif/);
  assert.match(residualAudioNotice(), /Audio Windows/);
});

// Le vrai module (app/dist/audio-residual.js), compilé, avec un Windows simulé.
/* eslint-disable @typescript-eslint/no-require-imports */
const { checkResidualAudio } = require(path.join(REPO_ROOT, 'app', 'dist', 'audio-residual.js')) as {
  checkResidualAudio(host: { snapshot(): ResidualEndpoint[]; isAlive(pid: number): boolean; wait(ms: number): Promise<void> }): Promise<string[]>;
};

function host(reads: Array<ResidualEndpoint[] | Error>) {
  const waits: number[] = [];
  let i = 0;
  return {
    waits,
    snapshot: () => {
      const read = reads[Math.min(i++, reads.length - 1)]!;
      if (read instanceof Error) throw read;
      return read;
    },
    isAlive: alive,
    wait: async (ms: number) => void waits.push(ms),
  };
}

const STUCK = [endpoint([{ pid: VPX, state: 'active', peak: 0.4 }], 0.4)];
const CLEAN = [endpoint([{ pid: CYBER, state: 'active', peak: 0.2 }], 0.2)];

test('après la fermeture forcée : un flux coincé aux deux lectures est écrit au journal avec la manière de le couper', async () => {
  const h = host([STUCK, STUCK]);
  const lines = await checkResidualAudio(h);
  assert.equal(lines.length, 2);
  assert.match(lines[0]!, /Son résiduel/);
  assert.match(lines[1]!, /Audio Windows/);
  assert.equal(h.waits.length, 2, 'deux attentes : après la fermeture, puis avant la seconde lecture');
});

test("rien ne reste : une ligne dit que la vérification a eu lieu, après une seule attente", async () => {
  const h = host([CLEAN]);
  const lines = await checkResidualAudio(h);
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /aucun flux audio resté actif/);
  assert.equal(h.waits.length, 1);
});

test('un flux vu une fois, disparu à la seconde lecture, ne fait pas dire que le son est coincé', async () => {
  const lines = await checkResidualAudio(host([STUCK, CLEAN]));
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /aucun flux audio resté actif/);
});

test('Windows qui ne répond pas : rien à dire, la fin de partie continue', async () => {
  assert.deepEqual(await checkResidualAudio(host([new Error('Core Audio indisponible')])), []);
});

test('le lanceur vérifie le son après chacune de ses fermetures de force, et seulement après elles', () => {
  const launcher = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'launcher.ts'), 'utf8');
  assert.match(launcher, /import \{ checkResidualAudio \} from '\.\/audio-residual'/);
  assert.match(launcher, /if \(!\(shutdownKilled \|\| hungKilled \|\| stopKilled\)\) return resolveResult\(result\)/);
  assert.match(launcher, /checkResidualAudio\(\)\.then\(/);
  // Les trois fermetures de force lèvent leur drapeau juste avant child.kill().
  assert.match(launcher, /stopKilled = true;\s*child\.kill\(\)/);
  assert.match(launcher, /hungKilled = true;[\s\S]{0,200}child\.kill\(\)/);
  assert.match(launcher, /shutdownKilled = true;[\s\S]{0,1200}child\.kill\(\)/);
  // La fin de partie normale (sortie sans fermeture de force) ne passe pas par la vérification.
  assert.equal((launcher.match(/checkResidualAudio\(/g) ?? []).length, 1);
});
