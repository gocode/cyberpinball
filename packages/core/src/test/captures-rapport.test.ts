// Captures pour un rapport, prises depuis le téléphone (report-captures.ts ; à la borne
// app/src/report-captures.ts, au téléphone app/renderer/telephone/telephone-captures.js) : la
// réduction JPEG qui fait tenir cinq captures dans les pièces jointes d'un rapport, la réserve
// (limite, série d'écrans remplacée, photos les plus anciennes d'abord, expiration, prise pour un
// rapport), les noms de fichiers, et ce que le téléphone peut demander.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPTURE_BYTES_MAX, CAPTURE_JPEG_STEPS, CAPTURES_COUNT_MAX, captureFileName, createCaptureShelf, fitJpeg, fitSize, type NewCapture } from '../report-captures';
import { parsePhoneMessage } from '../remote';
import { createDraftKeeper } from '../report-draft';

/** Pièces jointes d'un rapport (report-attachments.ts) : 5 fichiers, 1,2 Mo. */
const ATTACH_COUNT = 5;
const ATTACH_BYTES = Math.round(1.2 * 1024 * 1024);

const capture = (kind: NewCapture['kind'], label: string, bytes = 1000): NewCapture => ({ kind, label, name: `${label}.jpg`, data: new Uint8Array(bytes), thumb: new Uint8Array(10), width: 1920, height: 1080 });

test('captures : cinq captures à leur plus lourd tiennent toujours dans les pièces jointes d’un rapport', () => {
  assert.ok(CAPTURES_COUNT_MAX <= ATTACH_COUNT);
  assert.ok(CAPTURES_COUNT_MAX * CAPTURE_BYTES_MAX <= ATTACH_BYTES);
});

test('captures : fitJpeg rend le premier encodage sous la cible, sinon rien', () => {
  const tried: string[] = [];
  // Le poids baisse à chaque essai : le troisième tient.
  const sizes = [900, 500, 300, 200];
  const data = fitJpeg((side, quality) => {
    tried.push(`${side}/${quality}`);
    return new Uint8Array(sizes[tried.length - 1] ?? 10);
  }, 300);
  assert.equal(data?.length, 300);
  assert.deepEqual(tried, CAPTURE_JPEG_STEPS.slice(0, 3).map(([s, q]) => `${s}/${q}`));
  // Jamais assez léger : rien, après tous les essais.
  let calls = 0;
  assert.equal(fitJpeg(() => (calls++, new Uint8Array(1000)), 10), undefined);
  assert.equal(calls, CAPTURE_JPEG_STEPS.length);
  // Une image qui ne s'encode pas : rien, sans insister.
  calls = 0;
  assert.equal(fitJpeg(() => (calls++, undefined)), undefined);
  assert.equal(calls, 1);
  // Les essais vont du plus fidèle au plus léger.
  CAPTURE_JPEG_STEPS.forEach(([side], i) => assert.ok(i === 0 || side <= CAPTURE_JPEG_STEPS[i - 1]![0]));
});

test('captures : fitSize réduit le côté le plus long, jamais n’agrandit', () => {
  assert.deepEqual(fitSize(3840, 2160, 1920), { width: 1920, height: 1080 });
  assert.deepEqual(fitSize(1080, 1920, 360), { width: 203, height: 360 });
  assert.deepEqual(fitSize(800, 600, 1920), { width: 800, height: 600 });
  assert.deepEqual(fitSize(0, 0, 360), { width: 1, height: 1 });
});

test('captures : une nouvelle série d’écrans remplace l’ancienne, les photos restent', () => {
  const shelf = createCaptureShelf();
  let changes = 0;
  shelf.onChange(() => changes++);
  shelf.put([capture('screen', 'Playfield'), capture('screen', 'Fronton')]);
  shelf.put([capture('photo', 'Photo')]);
  shelf.put([capture('screen', 'Playfield 2'), capture('screen', 'DMD 2')]);
  assert.deepEqual(shelf.list().map((c) => c.label), ['Photo', 'Playfield 2', 'DMD 2']);
  assert.equal(changes, 3);
  assert.equal(new Set(shelf.list().map((c) => c.id)).size, 3, 'identifiants uniques');
  for (const c of shelf.list()) assert.match(c.id, /^[a-z0-9-]{1,40}$/, 'un identifiant que le téléphone peut renvoyer');
});

test('captures : au-delà de la limite, les photos les plus anciennes tombent d’abord', () => {
  const shelf = createCaptureShelf({ max: 4 });
  shelf.put([capture('screen', 'Playfield'), capture('screen', 'Fronton'), capture('screen', 'DMD')]);
  shelf.put([capture('photo', 'P1')]);
  shelf.put([capture('photo', 'P2')]);
  assert.deepEqual(shelf.list().map((c) => c.label), ['Playfield', 'Fronton', 'DMD', 'P2']);
  // Que des photos : la plus ancienne part.
  const photos = createCaptureShelf({ max: 2 });
  for (const l of ['A', 'B', 'C']) photos.put([capture('photo', l)]);
  assert.deepEqual(photos.list().map((c) => c.label), ['B', 'C']);
});

test('captures : retirer une capture ou toutes', () => {
  const shelf = createCaptureShelf();
  let changes = 0;
  shelf.onChange(() => changes++);
  shelf.put([capture('screen', 'Playfield'), capture('screen', 'Fronton')]);
  shelf.drop(shelf.list()[0]!.id);
  assert.deepEqual(shelf.list().map((c) => c.label), ['Fronton']);
  shelf.drop('inconnue');
  assert.equal(changes, 2, 'retirer ce qui n’existe pas ne change rien');
  shelf.drop();
  assert.equal(shelf.list().length, 0);
});

test('captures : oubliées au bout du délai', () => {
  let clock = 1_000_000;
  const shelf = createCaptureShelf({ now: () => clock, keepMs: 1000 });
  let changes = 0;
  shelf.onChange(() => changes++);
  shelf.put([capture('screen', 'Playfield')]);
  clock += 500;
  shelf.put([capture('photo', 'Photo')]);
  clock += 600;
  assert.deepEqual(shelf.list().map((c) => c.label), ['Photo']);
  assert.equal(changes, 3, 'l’expiration constatée prévient le téléphone');
  clock += 1000;
  assert.deepEqual(shelf.take(5, 1e9), []);
  assert.equal(changes, 4, 'un rapport qui ne trouve que des expirées prévient aussi');
  assert.equal(shelf.list().length, 0);
});

test('captures : un rapport prend ce qui tient, le reste attend', () => {
  const shelf = createCaptureShelf();
  shelf.put([capture('screen', 'Playfield', 600), capture('screen', 'Fronton', 300), capture('screen', 'DMD', 200)]);
  shelf.put([capture('photo', 'Photo', 100)]);
  // Deux fichiers et 800 octets de place : Playfield (600) puis DMD (200) ; Fronton ne tient plus.
  const taken = shelf.take(2, 800);
  assert.deepEqual(taken.map((c) => c.label), ['Playfield', 'DMD']);
  assert.equal(shelf.joined(), 2);
  assert.deepEqual(shelf.list().map((c) => c.label), ['Fronton', 'Photo']);
  // Rien ne tient : rien ne bouge.
  assert.deepEqual(shelf.take(0, 1e9), []);
  assert.deepEqual(shelf.take(5, 50), []);
  assert.equal(shelf.list().length, 2);
  assert.equal(shelf.joined(), 2);
  // Une nouvelle capture remet le compte à zéro.
  shelf.put([capture('photo', 'Photo 2')]);
  assert.equal(shelf.joined(), 0);
});

test('captures : noms des fichiers joints', () => {
  const at = new Date(2026, 11, 9, 14, 32);
  assert.equal(captureFileName('screen', 'playfield', at), 'capture-playfield-14h32.jpg');
  assert.equal(captureFileName('screen', 'backglass-dmd', at), 'capture-backglass-dmd-14h32.jpg');
  assert.equal(captureFileName('screen', 'Écran 2', new Date(2026, 0, 1, 9, 5)), 'capture-ecran-2-09h05.jpg');
  assert.equal(captureFileName('photo', '', at), 'photo-14h32.jpg');
});

test('captures : ce que le téléphone peut demander', () => {
  assert.deepEqual(parsePhoneMessage({ t: 'shots', s: 4 }), { t: 'shots', s: 4 });
  assert.deepEqual(parsePhoneMessage({ t: 'shots-report', s: 5 }), { t: 'shots-report', s: 5 });
  assert.deepEqual(parsePhoneMessage({ t: 'shots-drop', s: 6 }), { t: 'shots-drop', s: 6 });
  assert.deepEqual(parsePhoneMessage({ t: 'shots-drop', s: 6, id: 'c1a' }), { t: 'shots-drop', s: 6, id: 'c1a' });
  // Un identifiant qui n'en est pas un : refusé.
  for (const id of ['', '../x', 'C1', 'x'.repeat(41), 12]) assert.equal(parsePhoneMessage({ t: 'shots-drop', s: 6, id }), undefined, String(id));
  // Une photo pour un rapport : l'envoi de fichier, marqué.
  assert.deepEqual(parsePhoneMessage({ t: 'up', s: 7, name: 'photo.jpg', size: 1200, to: 'shot' }), { t: 'up', s: 7, name: 'photo.jpg', size: 1200, to: 'shot' });
  // Une destination inconnue : refusée, plutôt qu'un fichier rangé au mauvais endroit.
  assert.equal(parsePhoneMessage({ t: 'up', s: 7, name: 'table.zip', size: 12, to: 'ailleurs' }), undefined);
});

test('captures : la table jouée reste sur la capture, et touch prévient sans rien changer', () => {
  const shelf = createCaptureShelf();
  let changes = 0;
  shelf.onChange(() => changes++);
  shelf.put([{ ...capture('screen', 'Playfield'), table: 'Glass Lagoon' }]);
  assert.equal(shelf.list()[0]!.table, 'Glass Lagoon');
  shelf.touch();
  assert.equal(changes, 2);
  assert.equal(shelf.list().length, 1);
  assert.equal(shelf.take(5, 1e9)[0]!.table, 'Glass Lagoon', 'le rapport la reçoit');
});

interface Form {
  title: string;
  files: number;
}

test('brouillon : gardé tant qu’il est commencé et pas trop ancien, puis oublié', () => {
  let clock = 1_000_000;
  const keeper = createDraftKeeper<Form>({ started: (f) => Boolean(f.title || f.files), now: () => clock, keepMs: 1000 });
  const form: Form = { title: '', files: 0 };
  keeper.keep(form);
  assert.equal(keeper.get(), undefined, 'vierge : rien à reprendre');
  assert.equal(keeper.until(), undefined);
  form.title = 'Le DMD reste noir';
  assert.equal(keeper.get(), form, 'commencé après coup : à reprendre');
  assert.equal(keeper.until(), 1_001_000);
  clock += 800;
  keeper.keep(form);
  assert.equal(keeper.until(), 1_001_800, 'rouvert : le délai repart');
  clock += 999;
  assert.equal(keeper.get(), form);
  clock += 1;
  assert.equal(keeper.get(), undefined, 'trop ancien : oublié');
  keeper.keep(form);
  assert.equal(keeper.get(), form);
  keeper.clear();
  assert.equal(keeper.get(), undefined, 'envoyé ou effacé');
});

test('brouillon : un formulaire vierge ne remplace pas un brouillon commencé, un autre commencé si', () => {
  const keeper = createDraftKeeper<Form>({ started: (f) => Boolean(f.title || f.files) });
  const report: Form = { title: 'Le DMD reste noir', files: 2 };
  keeper.keep(report);
  const blank: Form = { title: '', files: 0 };
  keeper.keep(blank);
  assert.equal(keeper.get(), report, 'ouvrir une idée vierge ne perd pas le rapport');
  blank.title = 'Trier par fabricant';
  keeper.keep(blank);
  assert.equal(keeper.get(), blank, 'commencée à son tour : elle le remplace');
});