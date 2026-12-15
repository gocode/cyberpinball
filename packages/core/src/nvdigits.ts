// Une valeur de la mémoire d'une ROM, rebâtie octet par octet : demi-octets (mémoire de 4 bits des
// Bally, Stern et Gottlieb anciens, un chiffre par octet) et octets dispersés (« offsets » des cartes
// Pinball Memory Maps, Data East version 3 surtout). VPX lit chaque octet brut, Cyber Pinball fait le
// reste : le décodage des demi-octets hauts par libpinmame prend le mauvais demi-octet.
//
// Mêmes règles que l'outil de référence des cartes (nvram_parser de py-pinmame-nvmaps) : un chiffre
// BCD au-delà de 9 (afficheur éteint) compte pour 0 ; « little » lit les octets du dernier au premier.

export type NvNibble = 'both' | 'low' | 'high';

export interface NvBytes {
  /** Adresse de chaque octet, dans l'ordre de la carte. */
  addresses: number[];
  bcd: boolean;
  little: boolean;
  nibble: NvNibble;
  /**
   * Masque de chaque case : l'octet entier, ou le demi-octet lu (une mémoire de 4 bits range trois
   * lampes dans une case : masques 0x2, 0x4, 0x8 des cartes Bally).
   */
  mask?: number;
}

/** Le demi-octet d'une carte : celui de la valeur, sinon celui de la région, sinon les deux. */
export function nvNibble(v: unknown): NvNibble | undefined {
  if (v === undefined || v === 'both') return 'both';
  if (v === 'low' || v === 'high') return v;
  return undefined;
}

/** La valeur, d'après les octets bruts lus dans l'ordre de `addresses` ; undefined si un octet manque. */
export function nvBytesValue(spec: NvBytes, raw: readonly (number | undefined)[]): number | undefined {
  if (raw.length !== spec.addresses.length || raw.some((b) => b === undefined || !Number.isInteger(b) || b < 0 || b > 255)) return undefined;
  const mask = (n: number) => (spec.mask !== undefined ? n & spec.mask : n);
  const digit = (d: number) => (d > 9 ? 0 : d);
  let v = 0;
  for (const b of (spec.little ? [...raw].reverse() : raw) as number[]) {
    if (spec.nibble === 'both') {
      const m = mask(b);
      v = spec.bcd ? v * 100 + digit(m >> 4) * 10 + digit(m & 0x0f) : v * 256 + m;
    } else {
      const n = mask(spec.nibble === 'high' ? b >> 4 : b & 0x0f);
      v = spec.bcd ? v * 10 + digit(n) : v * 16 + n;
    }
  }
  return Number.isSafeInteger(v) ? v : undefined;
}
