// Fausse clé d'accès des essais (WebAuthn) : ce que rendrait navigator.credentials.create avec Windows
// Hello, fabriqué sans appareil. Attestation « none », comme la demande Cyber Pinball.

import * as crypto from 'node:crypto';
import type { PasskeyRegistration } from '../creator-catalog';

/** Petit encodeur CBOR : entiers, octets, textes, Map et objets vides. */
function cbor(value: unknown): Buffer {
  const head = (major: number, n: number): Buffer => {
    if (n < 24) return Buffer.from([(major << 5) | n]);
    if (n < 256) return Buffer.from([(major << 5) | 24, n]);
    return Buffer.from([(major << 5) | 25, n >> 8, n & 255]);
  };
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (typeof value === 'string') return Buffer.concat([head(3, Buffer.byteLength(value)), Buffer.from(value)]);
  if (value instanceof Uint8Array) return Buffer.concat([head(2, value.length), value]);
  if (value instanceof Map) return Buffer.concat([head(5, value.size), ...[...value].flatMap(([k, v]) => [cbor(k), cbor(v)])]);
  throw new TypeError('cbor');
}

export type FakeAlgorithm = 'ES256' | 'Ed25519' | 'RS256';

function coseKey(alg: FakeAlgorithm): Map<number, unknown> {
  const part = (v: string | undefined) => Buffer.from(v!, 'base64url');
  if (alg === 'ES256') {
    const jwk = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' });
    return new Map<number, unknown>([[1, 2], [3, -7], [-1, 1], [-2, part(jwk.x)], [-3, part(jwk.y)]]);
  }
  if (alg === 'Ed25519') {
    const jwk = crypto.generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
    return new Map<number, unknown>([[1, 1], [3, -8], [-1, 6], [-2, part(jwk.x)]]);
  }
  const jwk = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ format: 'jwk' });
  return new Map<number, unknown>([[1, 3], [3, -257], [-1, part(jwk.n)], [-2, part(jwk.e)]]);
}

export interface FakePasskeyOptions {
  alg?: FakeAlgorithm;
  origin?: string;
  rpId?: string;
  type?: string;
  /** Présence 1, vérification 4, clé jointe 64. */
  flags?: number;
}

export function fakePasskey(challenge: string, o: FakePasskeyOptions = {}): PasskeyRegistration {
  const credId = crypto.randomBytes(32);
  const client = JSON.stringify({ type: o.type ?? 'webauthn.create', challenge, origin: o.origin ?? 'https://t.cyberpinball.com', crossOrigin: false });
  const auth = Buffer.concat([
    crypto.createHash('sha256').update(o.rpId ?? 'cyberpinball.com').digest(),
    Buffer.from([o.flags ?? 0x45, 0, 0, 0, 0]),
    Buffer.alloc(16),
    Buffer.from([credId.length >> 8, credId.length & 255]),
    credId,
    cbor(coseKey(o.alg ?? 'ES256')),
  ]);
  const attestation = cbor(new Map<string, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', auth]]));
  return { id: credId.toString('base64url'), client: Buffer.from(client).toString('base64url'), attestation: attestation.toString('base64url') };
}
