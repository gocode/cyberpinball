// Relevé en direct des ROM dont la mémoire est en demi-octets (Bally, Stern et Gottlieb anciens) ou en
// octets dispersés (Data East version 3) : refusées jusqu'au 14/12/2026, soit 478 des 1 622 cartes
// publiques. VPX lit chaque octet brut par l'inspector, Cyber Pinball rebâtit la valeur (nvdigits.ts).
// Octets ci-dessous : ceux de vraies NVRAM (Star Wars Data East, Halloween sur ROM Bally « medusa »).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectorMemMapFiles, nvBytesValue, romLivePlan, soloInspectPlan, type RomMemory } from '../index';

/** Star Wars (stwr_a14), carte publique : chaque score commence par un octet rangé ailleurs. */
const STWR: RomMemory = {
  map: {
    _metadata: { platform: 'dataeast' },
    game_state: {
      scores: [
        ['0x01C2', '0x01B2', '0x01B3', '0x01B4', '0x01B5'],
        ['0x01C3', '0x01B6', '0x01B7', '0x01B8', '0x01B9'],
        ['0x01C4', '0x01BA', '0x01BB', '0x01BC', '0x01BD'],
        ['0x01C5', '0x01BE', '0x01BF', '0x01C0', '0x01C1'],
      ].map((offsets, i) => ({ label: `Player ${i + 1}`, encoding: 'bcd', offsets })),
      player_count: { label: 'Player Count', start: '0x01A6', encoding: 'int' },
      current_player: { label: 'Player', start: '0x01A3', encoding: 'int' },
      current_ball: { label: 'Ball', start: '0x01A4', encoding: 'int' },
      game_over: { label: 'Game Over', start: '0x01A3', encoding: 'bool', invert: true },
    },
  } as RomMemory['map'],
  platform: { endian: 'big', memory_layout: [{ address: '0x0000', size: '0x2000', type: 'nvram' }] },
};

/** ROM Bally « medusa » : mémoire de 4 bits (le chiffre dans le demi-octet haut), chiffres du dernier au premier. */
const MEDUSA: RomMemory = {
  map: {
    _metadata: { platform: 'bally-35-8K' },
    game_state: {
      scores: ['0x021E', '0x0225', '0x022C', '0x0233'].map((start, i) => ({ label: `Player ${i + 1}`, start, encoding: 'bcd', length: 7 })),
      current_ball: { label: 'Current Ball', start: '0x0B', nibble: 'high', encoding: 'bcd' },
      player_count: { label: 'Players', start: '0x0B', nibble: 'low', encoding: 'bcd' },
      current_player: { label: 'Current Player', start: '0x0C', encoding: 'bcd' },
      game_over: { label: 'Game Over', start: '0x20C', encoding: 'bool', mask: '0x4', invert: true },
    },
  } as RomMemory['map'],
  platform: {
    endian: 'little',
    memory_layout: [
      { address: '0x0000', size: '0x80', type: 'ram' },
      { address: '0x200', size: '0x100', type: 'nvram', nibble: 'high' },
    ],
  },
};

/** Ce que l'inspector rendrait : l'octet brut de chaque valeur demandée. */
function read(plan: { states: { name: string; start: number; length: number }[] }, memory: Record<number, number>): Map<string, number> {
  for (const s of plan.states) assert.equal(s.length, 1, `${s.name} : un octet à la fois`);
  return new Map(plan.states.map((s) => [s.name, memory[s.start] ?? 0xff]));
}

test('octets rebâtis : BCD dispersé, demi-octets, ordre inverse, chiffre éteint, masque du demi-octet', () => {
  const bcd = { bcd: true, little: false, nibble: 'both' as const };
  assert.equal(nvBytesValue({ ...bcd, addresses: [0x1c2, 0x1b2, 0x1b3, 0x1b4, 0x1b5] }, [0x00, 0x62, 0x23, 0x73, 0x60]), 62_237_360, 'Star Wars');
  const bally = { addresses: [0, 1, 2, 3, 4, 5, 6], bcd: true, little: true, nibble: 'high' as const };
  assert.equal(nvBytesValue(bally, [0x0f, 0x6f, 0x0f, 0x5f, 0x2f, 0xff, 0xff]), 25_060, 'Halloween : chiffres éteints en tête, le dernier octet est le premier chiffre');
  assert.equal(nvBytesValue({ ...bally, addresses: [0, 1, 2], nibble: 'low', little: false }, [0xf1, 0xf2, 0xf3]), 123, 'demi-octet bas');
  assert.equal(nvBytesValue({ addresses: [0], bcd: false, little: false, nibble: 'high', mask: 0x4 }, [0x4f]), 4, 'masque appliqué au demi-octet lu, pas à l’octet');
  assert.equal(nvBytesValue({ addresses: [0], bcd: false, little: false, nibble: 'high', mask: 0x4 }, [0x0f]), 0);
  assert.equal(nvBytesValue({ addresses: [0, 1], bcd: false, little: true, nibble: 'both' }, [0x34, 0x12]), 0x1234, 'entier dans l’ordre inverse');
  assert.equal(nvBytesValue({ ...bcd, addresses: [0, 1] }, [0x12, undefined]), undefined, 'octet manquant : pas de valeur');
  assert.equal(nvBytesValue({ ...bcd, addresses: [0] }, [0x12, 0x34]), undefined, 'autant d’octets que d’adresses');
  assert.equal(nvBytesValue({ ...bcd, addresses: [0] }, [256]), undefined);
});

test('Data East version 3 : score aux octets dispersés relevé en partie seul, octet par octet', () => {
  const made = soloInspectPlan(STWR);
  assert.ok(made.ok, made.ok ? '' : made.reason);
  const p1 = made.plan.states.filter((s) => s.name.startsWith('cyberpinball_score1_')).map((s) => s.start);
  assert.deepEqual(p1, [0x1c2, 0x1b2, 0x1b3, 0x1b4, 0x1b5], 'les octets du score, dans l’ordre de la carte');
  const memory: Record<number, number> = { 0x1c2: 0x00, 0x1b2: 0x62, 0x1b3: 0x23, 0x1b4: 0x73, 0x1b5: 0x60, 0x1a3: 1, 0x1a4: 2, 0x1a6: 1 };
  for (let a = 0x1b6; a <= 0x1c5; a++) if (a !== 0x1c2) memory[a] = 0;
  memory[0x1c3] = memory[0x1c4] = memory[0x1c5] = 0;
  const playing = made.plan.decode(read(made.plan, memory));
  assert.deepEqual([playing?.inGame, playing?.ball, playing?.player, playing?.scores], [true, 2, 1, [62_237_360, 0, 0, 0]]);
  assert.equal(made.plan.decode(read(made.plan, { ...memory, 0x1a3: 0 }))?.inGame, false, 'joueur 0 : partie finie');
  // La carte posée pour VPX : des octets bruts, décodés par Cyber Pinball (pas par libpinmame).
  const nodes = Object.values((JSON.parse(inspectorMemMapFiles(made.plan.states, ['stwr_a14'])[1]!.text) as { cyberpinball: Record<string, { length: number; encoding: string; nibble: string }> }).cyberpinball);
  assert.ok(nodes.length > 20 && nodes.every((n) => n.length === 1 && n.encoding === 'int' && n.nibble === 'both'));
});

test('Bally : mémoire de 4 bits relevée en partie seul (score, bille, fin de partie par la lampe)', () => {
  const made = soloInspectPlan(MEDUSA);
  assert.ok(made.ok, made.ok ? '' : made.reason);
  const p1 = [0x0f, 0x6f, 0x0f, 0x5f, 0x2f, 0xff, 0xff];
  const memory: Record<number, number> = { 0x0b: 0x21, 0x0c: 0x01, 0x20c: 0x4f };
  p1.forEach((b, i) => (memory[0x21e + i] = b));
  for (let a = 0x225; a < 0x23a; a++) memory[a] = 0xff;
  const lit = made.plan.decode(read(made.plan, memory));
  assert.deepEqual([lit?.inGame, lit?.ball, lit?.players, lit?.player, lit?.scores[0]], [true, 2, 1, 1, 25_060]);
  assert.equal(made.plan.decode(read(made.plan, { ...memory, 0x20c: 0x0f }))?.inGame, false, 'lampe « game over » allumée (bit à 0) : partie finie');
});

test('partie entre amis (script du double, NVRAM lue par VBScript) : demi-octets et octets dispersés toujours refusés', () => {
  assert.equal(romLivePlan(STWR).ok, false);
  assert.equal(romLivePlan(MEDUSA).ok, false);
  assert.equal(romLivePlan(STWR, { inspector: true }).ok, false, 'sans « all », pas d’octet par octet');
});
