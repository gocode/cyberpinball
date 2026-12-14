// Décodage vidéo logiciel (video-decode.ts) : un lecteur figé alors que son fichier est déjà en
// mémoire dit que le décodeur matériel s'est bloqué ; la note ne vaut que pour la version de Chromium
// qui l'a faite, et se laisse défaire. Mesure du 14/12/2026 sur une borne (pilote NVIDIA de 2020) :
// arrêts de 5,3 et 5,7 s à 3,5 s du chargement avec 13,5 s en tampon ; aucun en décodage logiciel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DECODER_STALL_MS, softwareDecodeWanted, starvedDecoder } from '../video-decode';

test('le blocage mesuré sur la borne est reconnu', () => {
  const seen = starvedDecoder([{ name: 'video:(Loading) Medieval Madness.mp4', ms: 5304, at: 3600, buffered: 13.5 }]);
  assert.ok(seen);
  assert.equal(seen.ms, 5304);
  assert.equal(seen.at, 3600);
});

test('un arrêt court, du démarrage du lecteur ou sans données reçues n\'est pas le décodeur', () => {
  assert.equal(starvedDecoder([{ ms: DECODER_STALL_MS - 1, at: 3000, buffered: 13 }]), undefined, 'arrêt court');
  assert.equal(starvedDecoder([{ ms: 1197, at: 600, buffered: 9.4 }]), undefined, 'démarrage du lecteur (DMD, 0,6 s)');
  assert.equal(starvedDecoder([{ ms: 4000, at: 3000, buffered: 0.4 }]), undefined, 'le fichier n\'est pas arrivé : disque ou réseau');
  assert.equal(starvedDecoder(undefined), undefined);
  assert.equal(starvedDecoder([null, 'x', { ms: '5000', at: 3000, buffered: 13 }]), undefined, 'valeurs illisibles');
});

test('un lecteur plus loin dans la liste est trouvé', () => {
  assert.equal(starvedDecoder([{ ms: 300, at: 100, buffered: 9 }, { name: 'b', ms: 2500, at: 4000, buffered: 5 }])?.name, 'b');
});

test('la note ne vaut que pour la version de Chromium qui l\'a faite', () => {
  const note = { chrome: '142.0.7444.0', seen: 'x', at: '2026-12-14T13:00:00Z' };
  assert.equal(softwareDecodeWanted(note, '142.0.7444.0'), true);
  assert.equal(softwareDecodeWanted(note, '143.0.0.0'), false, 'nouvelle version : le décodeur matériel est réessayé');
  assert.equal(softwareDecodeWanted(undefined, '142.0.7444.0'), false, 'pas de note : décodeur matériel');
  assert.equal(softwareDecodeWanted({ chrome: '' }, ''), false);
  assert.equal(softwareDecodeWanted(note, '142.0.7444.0', true), false, 'CYBERPINBALL_DECODAGE_MATERIEL=1 rétablit le décodeur matériel');
});
