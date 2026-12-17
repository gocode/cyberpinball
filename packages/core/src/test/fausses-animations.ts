// Des images animées et des vidéos minuscules, fabriquées octet par octet pour les essais du Catalogue (aucun fichier
// d'auteur, rien de décodé : seuls les en-têtes comptent pour le contrôle).

/** Un GIF de `frames` images de `side` × `side` pixels, deux couleurs, compressé au plus simple (code d'effacement tous les trois pixels). */
export function fauxGif(opts: { frames?: number; side?: number; delay?: number; comment?: boolean; xmp?: boolean } = {}): Buffer {
  const { frames = 2, side = 24, delay = 10 } = opts;
  const out: number[] = [...Buffer.from('GIF89a', 'latin1'), side & 255, side >> 8, side & 255, side >> 8, 0x80, 0, 0, 0, 0, 0, 255, 255, 255];
  out.push(0x21, 0xff, 11, ...Buffer.from('NETSCAPE2.0', 'latin1'), 3, 1, 0, 0, 0);
  if (opts.xmp) out.push(0x21, 0xff, 11, ...Buffer.from('XMP DataXMP', 'latin1'), 2, 65, 66, 0);
  if (opts.comment) out.push(0x21, 0xfe, 2, 104, 105, 0);
  for (let f = 0; f < frames; f++) {
    out.push(0x21, 0xf9, 4, 0, delay & 255, delay >> 8, 0, 0);
    out.push(0x2c, 0, 0, 0, 0, side & 255, side >> 8, side & 255, side >> 8, 0, 2);
    // LZW : code d'effacement (4) puis trois pixels, en codes de 3 bits, sans jamais agrandir la table.
    const bits: number[] = [];
    const push = (code: number) => {
      for (let i = 0; i < 3; i++) bits.push((code >> i) & 1);
    };
    const total = side * side;
    for (let n = 0; n < total; n += 3) {
      push(4);
      for (let k = 0; k < 3 && n + k < total; k++) push(f % 2 === 0 ? ((n + k) % side < side / 2 ? 0 : 1) : ((n + k) % side < side / 2 ? 1 : 0));
    }
    push(5);
    const bytes: number[] = [];
    for (let i = 0; i < bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((v, bit, k) => v | (bit << k), 0));
    for (let i = 0; i < bytes.length; i += 255) {
      const part = bytes.slice(i, i + 255);
      out.push(part.length, ...part);
    }
    out.push(0);
  }
  out.push(0x3b);
  return Buffer.from(out);
}

const le32 = (n: number) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]);
const chunk = (name: string, body: Buffer) => Buffer.concat([Buffer.from(name, 'latin1'), le32(body.length), body, body.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);

/** Un WebP animé (RIFF, VP8X, ANIM, ANMF) dont les images ne sont pas décodables : seul l'en-tête est vrai. */
export function fauxWebp(opts: { frames?: number; side?: number; durationMs?: number; animated?: boolean; exif?: boolean } = {}): Buffer {
  const { frames = 2, side = 32, durationMs = 100, animated = true } = opts;
  const dim = (n: number) => Buffer.from([(n - 1) & 255, ((n - 1) >> 8) & 255, ((n - 1) >> 16) & 255]);
  const flags = (animated ? 0x02 : 0) | (opts.exif ? 0x08 : 0);
  const parts = [chunk('VP8X', Buffer.concat([Buffer.from([flags, 0, 0, 0]), dim(side), dim(side)])), chunk('ANIM', Buffer.alloc(6))];
  for (let i = 0; i < frames; i++) parts.push(chunk('ANMF', Buffer.concat([Buffer.alloc(12), Buffer.from([durationMs & 255, (durationMs >> 8) & 255, 0, 0]), Buffer.alloc(8)])));
  if (opts.exif) parts.push(chunk('EXIF', Buffer.from('Exif')));
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...parts]);
  return Buffer.concat([Buffer.from('RIFF', 'latin1'), le32(body.length), body]);
}

const be32 = (n: number) => Buffer.from([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
const box = (name: string, body: Buffer) => Buffer.concat([be32(body.length + 8), Buffer.from(name, 'latin1'), body]);

/** Un mp4 qui n'a que l'en-tête (ftyp, moov/mvhd) et une charge quelconque : de quoi lire le conteneur et la durée. */
export function fauxMp4(seconds: number, extra = 0): Buffer {
  const mvhd = Buffer.concat([Buffer.alloc(4), Buffer.alloc(8), be32(1000), be32(Math.round(seconds * 1000)), Buffer.alloc(80)]);
  return Buffer.concat([box('ftyp', Buffer.concat([Buffer.from('isom', 'latin1'), be32(512), Buffer.from('isomiso2avc1mp41', 'latin1')])), box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(extra, 7))]);
}

const ebml = (id: number[], body: Buffer) => {
  // Taille sur 4 octets, marqueur 0x10.
  const n = body.length;
  return Buffer.concat([Buffer.from(id), Buffer.from([0x10 | ((n >> 24) & 0x0f), (n >> 16) & 255, (n >> 8) & 255, n & 255]), body]);
};

/** Un webm qui n'a que l'en-tête EBML et le segment d'informations (échelle et durée). */
export function fauxWebm(seconds: number, extra = 0): Buffer {
  const duration = Buffer.alloc(8);
  duration.writeDoubleBE(seconds * 1000);
  const info = ebml([0x15, 0x49, 0xa9, 0x66], Buffer.concat([ebml([0x2a, 0xd7, 0xb1], Buffer.from([0x0f, 0x42, 0x40])), ebml([0x44, 0x89], duration)]));
  return Buffer.concat([ebml([0x1a, 0x45, 0xdf, 0xa3], Buffer.from([0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d])), ebml([0x18, 0x53, 0x80, 0x67], Buffer.concat([info, Buffer.alloc(extra, 9)]))]);
}
