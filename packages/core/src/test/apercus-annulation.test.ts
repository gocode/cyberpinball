// Aperçus du cadrage (app/src/framing-preview.ts) : rien de ce qu'un aperçu lance ne lui survit, et plus aucun aperçu
// quand on n'en a plus besoin (11/12/2026 : PinUP Player, lancé par DCOM par le script d'une table à PuP-Pack rendue en
// aperçu, jouait son pack pendant la partie suivante ; douze rendus continuaient après la sortie de l'écran).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';

type Req = { table: string; tableIni: string; globalIni: string; window: { width: number; height: number } };
type Previews = { render(req: Req, owner?: string): Promise<string>; cancel(owner: string): void; cancelAll(): Promise<void> };
interface Mod {
  createFramingPreviews(deps: Record<string, unknown>): Previews;
  isPreviewCancelled(error: unknown): boolean;
}
const mod = require(path.resolve(__dirname, '../../../../app/dist/framing-preview.js')) as Mod;

function setup(names: string[]) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-apercus-annulation-'));
  const exe = path.join(dataDir, 'VPinballX_BGFX64.exe');
  fs.writeFileSync(exe, 'x');
  const requests = names.map((n): Req => {
    const table = path.join(dataDir, `${n}.vpx`);
    fs.writeFileSync(table, n);
    return { table, tableIni: '', globalIni: '[Player]\nBGSet = 1\n', window: { width: 1080, height: 1920 } };
  });
  return { dataDir, exe, requests };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('aperçu : un processus PinUP apparu pendant l’essai est fermé par son numéro, celui du joueur jamais', async () => {
  const { dataDir, exe, requests } = setup(['A']);
  const killed: number[] = [];
  const logs: string[] = [];
  let polls = 0;
  let finished = 0;
  let pids = [100]; // le PinUP Player du joueur, déjà là
  const previews = mod.createFramingPreviews({
    dataDir,
    vpxExe: () => exe,
    pollMs: 5,
    log: (line: string) => logs.push(line),
    spawnedPids: () => pids,
    kill: (pid: number) => killed.push(pid),
    launch: () => ({
      wait: () => {
        polls++;
        if (polls === 2) pids = [100, 4242]; // lancé par DCOM, hors de l'objet tâche de VPX
        return polls > 4;
      },
      finish: () => ++finished,
    }),
  });
  await assert.rejects(previews.render(requests[0]!)); // faux VPX : aucune image
  assert.deepEqual(killed, [4242], 'fermé une seule fois, par son numéro');
  assert.equal(finished, 1);
  assert.ok(logs.some((l) => l.includes('4242')), 'dit au journal');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('aperçu : un processus apparu juste avant la fin de VPX est fermé après finish()', async () => {
  const { dataDir, exe, requests } = setup(['A']);
  const killed: number[] = [];
  let pids: number[] = [];
  const previews = mod.createFramingPreviews({
    dataDir,
    vpxExe: () => exe,
    pollMs: 5,
    spawnedPids: () => pids,
    kill: (pid: number) => killed.push(pid),
    launch: () => ({ wait: () => true, finish: () => ((pids = [7]), 0) }),
  });
  await assert.rejects(previews.render(requests[0]!));
  assert.deepEqual(killed, [7]);
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('aperçu : annulation par écran, puis de tout ; le rendu en cours est arrêté et plus aucune partie de VPX ne démarre', async () => {
  const { dataDir, exe, requests } = setup(['A', 'B', 'C', 'D']);
  let launches = 0;
  let finished = 0;
  const previews = mod.createFramingPreviews({
    dataDir,
    vpxExe: () => exe,
    pollMs: 5,
    spawnedPids: () => [],
    launch: () => {
      launches++;
      return { wait: () => false, finish: () => ++finished }; // VPX ne s'arrête que si on l'arrête
    },
  });
  const [a, b, c, d] = requests as [Req, Req, Req, Req];
  const outcome = (p: Promise<string>) => p.then(() => 'ok', (e) => (mod.isPreviewCancelled(e) ? 'annulé' : 'erreur'));
  const ra = outcome(previews.render(a, 'pov'));
  const rb = outcome(previews.render(b, 'pov'));
  const rc = outcome(previews.render(c, 'autre'));
  const rd = outcome(previews.render(d));
  await sleep(30);
  assert.equal(launches, 1, 'une partie de VPX à la fois');
  // Quitter l'écran « pov » : sa demande en file est annulée, celle d'un autre écran et celle sans écran restent.
  previews.cancel('pov');
  assert.equal(await rb, 'annulé');
  assert.equal(finished, 0, 'le rendu en cours finit');
  // Lancer une partie : tout est annulé, le rendu en cours arrêté, rendu seulement une fois VPX fermé.
  await previews.cancelAll();
  assert.equal(finished, 1, 'VPX d’aperçu arrêté');
  assert.deepEqual(await Promise.all([ra, rc, rd]), ['annulé', 'annulé', 'annulé']);
  await sleep(30);
  assert.equal(launches, 1, 'aucune nouvelle partie de VPX d’aperçu après l’annulation');
  fs.rmSync(dataDir, { recursive: true, force: true });
});
