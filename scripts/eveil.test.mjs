// Temps d'éveil du poste (eveil.mjs) : l'horloge des échéances de l'outillage, qui ne compte pas la veille.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as os from 'node:os';
import { echeancePassee, heureEcheance, tempsEveilMs } from './eveil.mjs';

test('temps d éveil : lu sous Windows, croissant, jamais plus que le temps depuis le démarrage (la veille n y est pas)', { skip: process.platform !== 'win32' && 'Windows seulement' }, () => {
  const a = tempsEveilMs();
  assert.ok(Number.isFinite(a) && a > 0, String(a));
  assert.ok(a <= os.uptime() * 1000 + 1000, `${a} ms d'éveil pour ${os.uptime()} s depuis le démarrage`);
  const b = tempsEveilMs();
  assert.ok(b >= a);
});

test('échéance : en temps d éveil quand elle en a un, sinon en temps du mur ; l heure annoncée saute la veille', () => {
  const maintenant = Date.parse('2026-12-25T03:00:00Z');
  const eveil = 50 * 3600_000;
  // Prise la veille à 18 h pour 2 h, poste endormi jusqu'à 3 h : le mur est passé, l'éveil non.
  const jeton = { echeance: maintenant - 7 * 3600_000, echeanceEveil: eveil + 3600_000 };
  assert.equal(echeancePassee(jeton, { maintenant, eveil }), false);
  assert.equal(echeancePassee(jeton, { maintenant, eveil: eveil + 2 * 3600_000 }), true);
  assert.equal(heureEcheance(jeton, { maintenant, eveil }), maintenant + 3600_000);
  // Sans temps d'éveil (jeton d'une version antérieure, ou hors de Windows) : le mur.
  assert.equal(echeancePassee(jeton, { maintenant, eveil: null }), true);
  assert.equal(echeancePassee({ echeance: maintenant + 1 }, { maintenant, eveil }), false);
  assert.equal(heureEcheance({ echeance: maintenant + 5 }, { maintenant, eveil }), maintenant + 5);
  assert.equal(echeancePassee({}, { maintenant, eveil }), false, 'sans échéance : jamais');
});
