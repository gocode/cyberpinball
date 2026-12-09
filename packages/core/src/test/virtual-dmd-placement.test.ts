// DMD virtuel de dmdext pendant une partie de VPX (app/src/virtual-dmd-placement.ts). Une garantie, un test :
// aucun fichier modifié ; fenêtre déjà sur l'écran DMD jamais déplacée ; borne sans écran DMD : rien ; choix du
// joueur (DMD masqué, place réglée, VPinSPA, menu ouvert) ; déplacements plafonnés ; fenêtres d'avant la partie
// intactes ; le suivi s'arrête. Cas réel : PinCab du 09/12/2026, DmdDevice.ini en (5828, 322) hérité de Popper.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { Rect } from '../index';
import { REPO_ROOT } from './i18n-scan';

interface Win { hwnd: number; handle: bigint; pid: number; threadId: number; title: string; className: string; visible: boolean; minimized: boolean; topmost: boolean; rect: Rect }
type Mod = {
  virtualDmdPlacement(o: Record<string, unknown>): () => void;
  virtualDmdTarget(w: Rect, plan: Record<string, unknown>): { to: Rect; why: string } | undefined;
  MAX_MOVES: number;
};
const mod = (): Mod => require(path.join(REPO_ROOT, 'app', 'dist', 'virtual-dmd-placement.js')) as Mod;

const DMD_SCREEN: Rect = { x: 3840, y: 0, width: 1920, height: 1080 };
const BACKGLASS: Rect = { x: 5760, y: 0, width: 1920, height: 1080 };
const INHERITED: Rect = { x: 5828, y: 322, width: 1788, height: 436 };

const win = (handle: number, rect: Rect, title = 'Virtual DMD'): Win => ({ hwnd: handle, handle: BigInt(handle), pid: 9, threadId: 1, title, className: 'SDL_app', visible: true, minimized: false, topmost: false, rect });

/** Cabinet minimal : un écran DMD de 1920 × 1080 (fingerprint « dmd »), un fronton. */
const cabinet = (kind: 'dmd' | 'fulldmd' = 'dmd') => ({
  id: 'borne',
  name: 'Borne',
  screens: [
    { fingerprint: 'dmd', width: 1920, height: 1080 },
    { fingerprint: 'bg', width: 1920, height: 1080 },
  ],
  roles: { dmd: 'dmd', backglass: 'bg' },
  dmdKind: kind,
});

/** Place enregistrée -> bureau, comme playerDmdPlace avec de vrais écrans : « bg » est le fronton, « dmd » l'écran DMD. */
const playerOf = (place?: { screen: string; zone: { x: number; y: number; width: number; height: number }; hidden?: boolean }) => {
  if (!place) return undefined;
  const b = place.screen === 'bg' ? BACKGLASS : DMD_SCREEN;
  return { rect: { x: b.x + place.zone.x * b.width, y: b.y + place.zone.y * b.height, width: place.zone.width * b.width, height: place.zone.height * b.height }, hidden: Boolean(place.hidden) };
};

function setup(over: Record<string, unknown> = {}, initial: Win[] = []) {
  const windows: Win[] = [...initial];
  const moves: [string, Rect][] = [];
  const log: string[] = [];
  const tick = mod().virtualDmdPlacement({
    label: 'VPX (essai)',
    table: { id: 't1', infoFile: path.join(os.tmpdir(), 'inexistant.info') },
    cabinet: cabinet(),
    dataDir: os.tmpdir(),
    displays: () => [{ bounds: DMD_SCREEN }, { bounds: BACKGLASS }],
    dmdScreen: () => DMD_SCREEN,
    classic: true,
    place: () => undefined,
    playerOf,
    frame: () => undefined,
    log: (l: string) => log.push(l),
    windows: () => windows,
    setBounds: (w: Win, r: Rect) => (moves.push([w.title, r]), (w.rect = r), true),
    ...over,
  });
  return { windows, moves, log, tick };
}

test('DMD hérité du fronton : posé sur l’écran DMD, 4:1, centré, et dit au journal', () => {
  const t = setup();
  t.windows.push(win(1, INHERITED));
  t.tick();
  assert.equal(t.moves.length, 1);
  assert.deepEqual(t.moves[0]![1], { x: 3840, y: 300, width: 1920, height: 480 });
  assert.ok(t.log[0]!.includes('DmdDevice.ini n\'est pas modifié'), t.log.join('\n'));
  t.tick();
  assert.equal(t.moves.length, 1, 'une fois sur l’écran DMD, plus de déplacement');
});

test('cadre du FullDMD de la table : le DMD y va (relatif à l’écran DMD)', () => {
  const t = setup({ cabinet: cabinet('fulldmd'), frame: () => ({ x: 100, y: 200, width: 800, height: 200 }) });
  t.windows.push(win(1, INHERITED));
  t.tick();
  assert.deepEqual(t.moves[0]![1], { x: 3940, y: 200, width: 800, height: 200 });
});

test('aucun fichier modifié : la partie ne crée ni ne change rien dans le dossier de la table ni des données', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vdmd-'));
  try {
    fs.writeFileSync(path.join(dir, 'DmdDevice.ini'), '[virtualdmd]\nleft = 5828\ntop = 322\n');
    const before = fs.readFileSync(path.join(dir, 'DmdDevice.ini'), 'utf8');
    const t = setup({ dataDir: dir, place: undefined, table: { id: 't1', infoFile: path.join(dir, 't1.info') } });
    t.windows.push(win(1, INHERITED));
    t.tick();
    assert.equal(t.moves.length, 1);
    assert.deepEqual(fs.readdirSync(dir), ['DmdDevice.ini'], 'aucun fichier créé');
    assert.equal(fs.readFileSync(path.join(dir, 'DmdDevice.ini'), 'utf8'), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fenêtre déjà sur l’écran DMD (réglage juste d’un joueur) : jamais déplacée', () => {
  for (const rect of [{ x: 3900, y: 100, width: 800, height: 200 }, DMD_SCREEN]) {
    const t = setup();
    t.windows.push(win(1, rect));
    t.tick();
    t.tick();
    assert.deepEqual(t.moves, []);
    assert.deepEqual(t.log, []);
  }
});

test('borne sans écran DMD déclaré (ou non reconnue) : rien ne bouge', () => {
  const none = setup({ dmdScreen: () => undefined });
  none.windows.push(win(1, INHERITED));
  none.tick();
  assert.deepEqual(none.moves, []);
  const unknown = setup({ cabinet: undefined });
  unknown.windows.push(win(1, INHERITED));
  unknown.tick();
  assert.deepEqual(unknown.moves, []);
});

test('fenêtre déjà ouverte avant la partie, ou autre fenêtre : jamais touchée', () => {
  const t = setup({}, [win(1, INHERITED)]);
  t.tick();
  t.windows.push(win(2, INHERITED, 'Autre fenêtre'));
  t.tick();
  assert.deepEqual(t.moves, []);
});

test('choix du joueur : place réglée en partie (VPX classique) appliquée une fois, puis laissée au menu', () => {
  // Place enregistrée : toute la moitié haute de l’écran fronton (fingerprint « bg »).
  const place = { screen: 'bg', zone: { x: 0, y: 0, width: 0.5, height: 0.25 }, at: 'x' };
  const t = setup({ place: () => place, classic: true });
  t.windows.push(win(1, INHERITED));
  t.tick();
  assert.equal(t.moves.length, 1);
  assert.deepEqual(t.moves[0]![1], { x: 5760, y: 0, width: 960, height: 270 });
  // Le joueur la règle ailleurs au menu : le suivi ne la reprend pas.
  t.windows[0]!.rect = { x: 100, y: 100, width: 500, height: 100 };
  t.tick();
  assert.equal(t.moves.length, 1);
});

test('choix du joueur : DMD masqué pour la table, rangé hors des écrans, une fois', () => {
  const place = { screen: 'dmd', zone: { x: 0, y: 0, width: 0.5, height: 0.25 }, hidden: true, at: 'x' };
  const t = setup({ place: () => place });
  t.windows.push(win(1, { x: 3840, y: 0, width: 960, height: 270 }));
  t.tick();
  assert.equal(t.moves.length, 1);
  assert.ok(t.moves[0]![1].x + t.moves[0]![1].width < 3840, 'hors de tout écran');
  t.tick();
  assert.equal(t.moves.length, 1);
});

test('choix du joueur : VPX de Cyber Pinball avec place enregistrée, table VPinSPA, menu ouvert : rien ne bouge', () => {
  const place = { screen: 'dmd', zone: { x: 0, y: 0, width: 0.5, height: 0.25 }, at: 'x' };
  for (const over of [{ classic: false, place: () => place }, { spa: true }, { paused: () => true }]) {
    const t = setup(over);
    t.windows.push(win(1, INHERITED));
    t.tick();
    assert.deepEqual(t.moves, [], JSON.stringify(Object.keys(over)));
  }
});

test('DMD voulu dans le fronton (borne sans écran DMD, PuP-Pack) : aucune fenêtre déplacée', () => {
  const t = setup({ dmdScreen: () => undefined, place: () => undefined });
  t.windows.push(win(1, BACKGLASS));
  t.tick();
  assert.deepEqual(t.moves, []);
});

test('un jeu qui reprend sa place : au plus MAX_MOVES déplacements, une ligne de renoncement', () => {
  const t = setup();
  const w = win(1, INHERITED);
  t.windows.push(w);
  for (let i = 0; i < mod().MAX_MOVES + 20; i++) {
    w.rect = INHERITED; // le jeu la remet à sa place
    t.tick();
  }
  assert.equal(t.moves.length, mod().MAX_MOVES);
  assert.equal(t.log.filter((l) => l.includes('je ne le déplace plus')).length, 1);
});

test('le suivi s’arrête : plus aucun relevé après l’arrêt', () => {
  const { watchVirtualDmdPlacement } = require(path.join(REPO_ROOT, 'app', 'dist', 'virtual-dmd-placement.js')) as { watchVirtualDmdPlacement(o: Record<string, unknown>): () => void };
  let reads = 0;
  const stop = watchVirtualDmdPlacement({
    label: 'x', table: { id: 't', infoFile: 'x' }, cabinet: cabinet(), dataDir: os.tmpdir(), displays: () => [], dmdScreen: () => DMD_SCREEN, classic: true, log: () => undefined,
    windows: () => (reads++, []), setBounds: () => true,
  });
  const atStart = reads;
  stop();
  return new Promise<void>((resolve) => setTimeout(() => { assert.equal(reads, atStart); resolve(); }, 1300));
});
