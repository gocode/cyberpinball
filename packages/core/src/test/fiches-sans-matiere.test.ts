// Demandes de fiches sans matière (relevé du 07/12/2026) : une table sans texte de règles ni feuille
// libre occupait à chaque lot une place de la routine, sans fin ; trois en tête l'auraient arrêtée.
// Invariants : le lot se remplit avec les demandes écrivables ; une demande sans matière est notée,
// jusqu'à un nouvel envoi ; un réseau muet ne note rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const FILE = path.join(REPO_ROOT, 'interne', 'fiches', 'atelier.cjs');
const skip = !fs.existsSync(FILE) && 'atelier interne absent';

const request = (vps: string, updated = 1, state = 'demandee') => ({ vps, updated, state });

test('fiches : une demande sans matière ne prend pas de place dans le lot', { skip }, async () => {
  const { atelier, prendreLot } = require(FILE);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fiches-'));
  try {
    const work = atelier(dir);
    const requests = [request('vide0001'), request('vide0002'), request('vide0003'), request('muet0001'), request('pleine01'), request('ecrite01', 1, 'redigee'), request('pleine02')];
    const matiere = async (f: { vps: string }) =>
      f.vps.startsWith('pleine') ? { full: { vps: f.vps, text: 'texte' } } : f.vps.startsWith('muet') ? { horsLigne: true } : {};
    const got = await prendreLot(work, requests, 1, matiere);
    assert.deepEqual(got.lot.map((x: { f: { vps: string } }) => x.f.vps), ['pleine01']);
    assert.deepEqual(got.sans.map((f: { vps: string }) => f.vps), ['vide0001', 'vide0002', 'vide0003']);
    assert.deepEqual(got.horsLigne.map((f: { vps: string }) => f.vps), ['muet0001']);
    assert.ok(work.sansMatiere(request('vide0001')), 'notée');
    assert.ok(!work.sansMatiere(request('vide0001', 2)), 'un nouvel envoi la fait revoir');
    assert.ok(!work.sansMatiere(request('muet0001')), 'réseau muet : on ne sait pas');

    await prendreLot(work, [request('vide0001', 2)], 1, async () => ({ full: { text: 'texte' } }));
    assert.equal(work.read('sans-matiere', 'vide0001'), undefined, 'marque retirée dès que la matière arrive');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
