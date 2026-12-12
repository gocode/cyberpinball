// Kinect pour Xbox One et Kinect pour Windows v2 : Kinect20.dll de Microsoft (runtime 2.0), lue par
// koffi. La DLL n'exporte qu'une fonction, GetDefaultKinectSensor ; tout le reste passe par des
// interfaces COM, appelées ici par leur rang dans la table des méthodes (Kinect.h du SDK 2.0 ;
// 0 à 2 : IUnknown). Rangs du capteur, de la source et du lecteur vérifiés sur la DLL de Microsoft
// sans capteur (12/12/2026) ; ceux de l'image et du corps restent à confirmer par un joueur équipé.

import * as koffi from 'koffi';
import { kinect2ErrorReason, kinect2SilentReason, type Vec3 } from '@cyberpinball/core';

const BODY_COUNT = 6;
const JOINT_COUNT = 25;
/** Joint : type (int32), position (3 flottants), état (int32). */
export const KINECT2_JOINT_SIZE = 20;
const JOINT_HEAD = 3;
const NOT_TRACKED = 0;
/** E_PENDING : pas de nouvelle image depuis la dernière lecture. */
const E_PENDING = 0x8000000a;
/** Le capteur envoie 30 images par seconde, avec ou sans joueur : ce silence dit qu'il ne répond pas. */
const SILENCE_MS = 15_000;

const SLOT = {
  release: 2,
  sensor: { open: 6, close: 7, bodyFrameSource: 12 },
  source: { openReader: 8 },
  reader: { acquireLatestFrame: 6 },
  frame: { bodyData: 3, floorClipPlane: 4 },
  body: { joints: 3, isTracked: 15 },
} as const;

type Pointer = unknown;

const PROTO = {
  none: koffi.proto('int32_t __stdcall Kinect2Call(void *self)'),
  release: koffi.proto('uint32_t __stdcall Kinect2Release(void *self)'),
  out: koffi.proto('int32_t __stdcall Kinect2Out(void *self, _Out_ void **result)'),
  bodies: koffi.proto('int32_t __stdcall Kinect2Bodies(void *self, uint32_t capacity, _Inout_ uint8_t *bodies)'),
  floats: koffi.proto('int32_t __stdcall Kinect2Vector(void *self, _Out_ uint8_t *vector)'),
  joints: koffi.proto('int32_t __stdcall Kinect2Joints(void *self, uint32_t capacity, _Out_ uint8_t *joints)'),
  flag: koffi.proto('int32_t __stdcall Kinect2Flag(void *self, _Out_ uint8_t *flag)'),
};

/** La méthode de rang `slot` de l'objet COM. */
function call(object: Pointer, slot: number, proto: koffi.TypeObject, ...args: unknown[]): number {
  const table = koffi.decode(object as never, 'void *') as never;
  const method = koffi.decode(table, slot * 8, 'void *') as never;
  return koffi.call(method, proto, object, ...args) as number;
}

const release = (object: Pointer): void => {
  if (object) call(object, SLOT.release, PROTO.release);
};

/** L'objet rendu par la méthode, ou une erreur en clair. */
function get(object: Pointer, slot: number): Pointer {
  const out: Pointer[] = [null];
  const hr = call(object, slot, PROTO.out, out);
  if (hr < 0 || !out[0]) throw new Error(kinect2ErrorReason(hr));
  return out[0];
}

let entry: ((out: Pointer[]) => number) | undefined;

function defaultSensor(): Pointer {
  // CYBERPINBALL_KINECT2_DLL : une DLL de remplacement pour les essais sans capteur.
  entry ??= koffi.load(process.env.CYBERPINBALL_KINECT2_DLL || 'Kinect20.dll').func('int32_t __stdcall GetDefaultKinectSensor(_Out_ void **sensor)') as never;
  const out: Pointer[] = [null];
  const hr = entry!(out);
  if (hr < 0 || !out[0]) throw new Error(kinect2ErrorReason(hr));
  return out[0];
}

/** La tête d'après les 25 articulations d'un corps ; undefined : elle n'est pas suivie. */
export function readKinect2Head(joints: Buffer): Vec3 | undefined {
  const at = JOINT_HEAD * KINECT2_JOINT_SIZE;
  if (joints.readInt32LE(at + 16) === NOT_TRACKED) return undefined;
  return { x: joints.readFloatLE(at + 4), y: joints.readFloatLE(at + 8), z: joints.readFloatLE(at + 12) };
}

export interface Kinect2Frame {
  head: Vec3;
  floor?: Vec3;
}

/**
 * Allume le capteur et rend la tête du premier corps suivi, dans le repère de la caméra (mètres, le
 * même que la Kinect pour Xbox 360), avec le sol qu'il voit. Pas de moteur : le capteur ne vise pas.
 */
export function startKinect2(onFrame: (frame: Kinect2Frame) => void, onFailure: (reason: string) => void, log: (line: string) => void): { stop(): void } {
  let sensor: Pointer = null;
  let source: Pointer = null;
  let reader: Pointer = null;
  let timer: NodeJS.Timeout | undefined;
  // Les corps : créés par le premier GetAndRefreshBodyData, puis rafraîchis, relâchés à l'arrêt.
  const bodies = Buffer.alloc(BODY_COUNT * 8);
  const joints = Buffer.alloc(JOINT_COUNT * KINECT2_JOINT_SIZE);
  const plane = Buffer.alloc(16);
  const flag = Buffer.alloc(1);
  const body = (i: number): Pointer => (bodies.readBigUInt64LE(i * 8) ? koffi.decode(bodies, i * 8, 'void *') : null);

  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    for (let i = 0; i < BODY_COUNT; i++) release(body(i));
    bodies.fill(0);
    release(reader);
    release(source);
    reader = source = null;
    if (sensor) {
      call(sensor, SLOT.sensor.close, PROTO.none);
      release(sensor);
      sensor = null;
    }
  };

  try {
    sensor = defaultSensor();
    const opened = call(sensor, SLOT.sensor.open, PROTO.none);
    if (opened < 0) throw new Error(kinect2ErrorReason(opened));
    source = get(sensor, SLOT.sensor.bodyFrameSource);
    reader = get(source, SLOT.source.openReader);
  } catch (error) {
    stop();
    throw error;
  }

  const startedAt = Date.now();
  let lastFrame = startedAt;
  let ready = false;

  const read = (frame: Pointer): Kinect2Frame | undefined => {
    if (call(frame, SLOT.frame.bodyData, PROTO.bodies, BODY_COUNT, bodies) < 0) return undefined;
    for (let i = 0; i < BODY_COUNT; i++) {
      const b = body(i);
      if (!b || call(b, SLOT.body.isTracked, PROTO.flag, flag) < 0 || !flag[0]) continue;
      if (call(b, SLOT.body.joints, PROTO.joints, JOINT_COUNT, joints) < 0) continue;
      const head = readKinect2Head(joints);
      if (!head) continue;
      const seen = call(frame, SLOT.frame.floorClipPlane, PROTO.floats, plane) >= 0;
      return { head, ...(seen && { floor: { x: plane.readFloatLE(0), y: plane.readFloatLE(4), z: plane.readFloatLE(8) } }) };
    }
    return undefined;
  };

  timer = setInterval(() => {
    const out: Pointer[] = [null];
    const hr = call(reader, SLOT.reader.acquireLatestFrame, PROTO.out, out);
    if (hr < 0 || !out[0]) {
      if (Date.now() - lastFrame > SILENCE_MS) {
        clearInterval(timer);
        if (hr >>> 0 !== E_PENDING) log(`Vision 3D (Kinect 2) : erreur 0x${(hr >>> 0).toString(16)}.`); // i18n-ignore : journal
        onFailure(kinect2SilentReason());
      }
      return;
    }
    lastFrame = Date.now();
    if (!ready) {
      ready = true;
      log(`Vision 3D (Kinect 2) : prête en ${lastFrame - startedAt} ms.`); // i18n-ignore : journal
    }
    let seen: Kinect2Frame | undefined;
    try {
      seen = read(out[0]);
    } finally {
      // Une image gardée bloque les suivantes.
      release(out[0]);
    }
    if (seen) onFrame(seen);
  }, 10);

  return { stop };
}
