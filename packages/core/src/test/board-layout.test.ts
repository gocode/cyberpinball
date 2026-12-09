import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boardKind, hasKnownLayout, isMotionBoard, joystickVidPid } from '../board-layout';
import { nudgeCandidates, proposedAnalog, proposedNudge, detectedAxis, feedDetection, startDetection, type AxisReading } from '../plunger';

// GUID SDL : VID aux octets 4-5, PID aux octets 8-9 (petit boutisme).
const DUDESCAB = 'SDLJoy_030000008a2e00006f10000000000000_1';
const PINSCAPE = 'SDLJoy_03000000fa190000ed00000000000000_1';
const OTHER_SIX = 'SDLJoy_03000000111100002222000000000000_2';
const GAMEPAD = 'SDLJoy_030000005e0400008e02000000000000_3';
const STICK = 'SDLJoy_03000000333300004444000000000000_4';

const reading = (device: string, name: string, axes: number, values: number[] = Array<number>(axes).fill(0)): AxisReading => ({ device, name, values: values.slice(0, axes).concat(Array<number>(Math.max(0, axes - values.length)).fill(0)) });

test('cartes de borne : la DudesCab, comme le Pinscape, par son nom ou par son VID:PID', () => {
  assert.deepEqual(joystickVidPid(DUDESCAB), { vid: 0x2e8a, pid: 0x106f });
  assert.equal(joystickVidPid('SDLJoy_00000000000000000000000000000000_1'), undefined);
  // Sans le nom : le VID:PID suffit ; sans le VID:PID : le nom suffit.
  assert.equal(boardKind({ device: DUDESCAB, axes: 6 }), 'dudescab');
  assert.equal(boardKind({ name: 'L’atelier d’Arnoz DudesCab Gamepad', axes: 6 }), 'dudescab');
  assert.equal(boardKind({ name: 'mjrnet Pinscape Controller', axes: 6 }), 'pinscape');
  assert.ok(hasKnownLayout({ device: DUDESCAB, axes: 6 }));
  assert.ok(hasKnownLayout({ name: 'mjrnet Pinscape Controller' }));
});

test('cartes de borne : toute carte à six axes est proposée, mais pas une manette ni un joystick à trois axes', () => {
  assert.equal(boardKind({ device: OTHER_SIX, name: 'Carte de borne maison', axes: 6 }), 'six-axes');
  assert.ok(isMotionBoard({ device: OTHER_SIX, name: 'Carte de borne maison', axes: 6 }));
  // Une autre carte à six axes n'a pas de disposition connue : le test des coups la relève.
  assert.ok(!hasKnownLayout({ device: OTHER_SIX, name: 'Carte de borne maison', axes: 6 }));
  for (const name of ['Xbox 360 Controller', 'Wireless Controller', 'Steam Deck Controller', 'PS4 DualShock 4']) assert.equal(boardKind({ name, axes: 6 }), 'other', name);
  assert.equal(boardKind({ device: STICK, name: 'Encodeur USB', axes: 3 }), 'other');
  assert.equal(boardKind({}), 'other');
});

test('accéléromètre proposé : la DudesCab sans le Pinscape, les cartes de borne avant le reste, jamais une manette', () => {
  const dudes = reading(DUDESCAB, 'DudesCab Gamepad', 6);
  const pad = reading(GAMEPAD, 'Xbox 360 Controller', 6);
  const stick = reading(STICK, 'Encodeur USB', 3);
  const six = reading(OTHER_SIX, 'Carte de borne maison', 6);
  assert.equal(proposedNudge([dudes])?.device, DUDESCAB);
  assert.equal(proposedNudge([pad, stick]), undefined, 'aucune carte de borne : rien d’office');
  assert.equal(proposedNudge([stick, pad, six])?.device, OTHER_SIX);
  // Ordre : disposition connue, puis autre carte à six axes, puis le reste (dans l’ordre de lecture).
  assert.deepEqual(nudgeCandidates([stick, pad, six, dudes]).map((r) => r.device), [DUDESCAB, OTHER_SIX, STICK, GAMEPAD]);
});

test('lanceur sur une DudesCab : accéléromètre proposé aussi, vitesse jamais', () => {
  let d = startDetection();
  const at = (z: number): AxisReading => reading(DUDESCAB, 'DudesCab Gamepad', 6, [0, 0, z]);
  for (let i = 0; i < 10; i++) d = feedDetection(d, [at(0)]);
  for (const z of [0.3, 0.6, 0.9]) d = feedDetection(d, [at(z)]);
  d = feedDetection(d, [at(0)]);
  const axis = detectedAxis(d)!;
  assert.equal(axis.axis, 2);
  const proposed = proposedAnalog(axis);
  assert.equal(proposed.nudge?.device, DUDESCAB, 'accéléromètre proposé sur la carte');
  assert.equal(proposed.plunger?.speedAxis, undefined);
});
