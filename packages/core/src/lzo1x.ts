/**
 * LZO1X decompressor (format of the "zLZO" blocks of a Future Pinball table: its script). Written after the
 * reference decoder, with a bound check on every read and every write: a damaged or hostile block throws,
 * it never reads or writes outside its buffers.
 */

/** Decompresses `src`; `outLen` is the size announced by the block, the result is never larger. */
export function lzo1xDecompress(src: Uint8Array, outLen: number): Buffer {
  const out = Buffer.alloc(outLen);
  const end = src.length;
  let ip = 0;
  let op = 0;
  const bad = (what: string): never => {
    throw new Error(`unreadable LZO block (${what})`); // i18n-ignore: internal error, always caught
  };
  const next = (): number => {
    if (ip >= end) bad('end of stream'); // i18n-ignore: internal error, always caught
    return src[ip++]!;
  };
  const literals = (n: number): void => {
    if (ip + n > end || op + n > outLen) bad('literal run');
    for (let i = 0; i < n; i++) out[op++] = src[ip++]!;
  };
  const copy = (distance: number, n: number): void => {
    let from = op - distance;
    if (from < 0 || op + n > outLen) bad('copy');
    for (let i = 0; i < n; i++) out[op++] = out[from++]!;
  };
  /** Length extension: each zero byte adds 255, the byte after them adds its value (plus `add`). */
  const extended = (add: number): number => {
    let n = 0;
    while (ip < end && src[ip] === 0) {
      n += 255;
      ip++;
      if (n > outLen + 255) bad('length');
    }
    return n + add + next();
  };

  // Where the decoder is: at the top of a block (the opcode is a run of literals or a match), right after
  // a run of literals (the opcode is a match), or at the opcode of a match.
  let state: 'top' | 'afterLiterals' | 'match' = 'top';
  let t = 0;
  let trail = 0;
  const first = next();
  if (first > 17) {
    t = first - 17;
    literals(t);
    if (t < 4) {
      t = next();
      state = 'match';
    } else state = 'afterLiterals';
  } else ip--;

  for (;;) {
    if (state === 'top') {
      t = next();
      if (t >= 16) state = 'match';
      else {
        literals((t === 0 ? extended(15) : t) + 3);
        state = 'afterLiterals';
      }
    }
    if (state === 'afterLiterals') {
      t = next();
      if (t >= 16) state = 'match';
      else {
        // A match of three bytes, far back, that only follows a run of literals.
        const high = next();
        copy(1 + 0x800 + (t >> 2) + (high << 2), 3);
        trail = t & 3;
        if (trail) {
          literals(trail);
          t = next();
          state = 'match';
        } else state = 'top';
        continue;
      }
    }
    // state === 'match'
    let distance: number;
    let length: number;
    if (t >= 64) {
      const high = next();
      distance = 1 + ((t >> 2) & 7) + (high << 3);
      length = (t >> 5) + 1;
      trail = t & 3;
    } else if (t >= 32) {
      length = ((t & 31) === 0 ? extended(31) : t & 31) + 2;
      const low = next();
      distance = 1 + (low >> 2) + (next() << 6);
      trail = low & 3;
    } else if (t >= 16) {
      length = ((t & 7) === 0 ? extended(7) : t & 7) + 2;
      const low = next();
      const far = ((t & 8) << 11) + (low >> 2) + (next() << 6);
      // End marker: the block is over.
      if (far === 0) return out.subarray(0, op);
      distance = far + 0x4000;
      trail = low & 3;
    } else {
      // A match of two bytes, after a match followed by one to three literals.
      const high = next();
      distance = 1 + (t >> 2) + (high << 2);
      length = 2;
      trail = t & 3;
    }
    copy(distance, length);
    if (trail) {
      literals(trail);
      t = next();
      state = 'match';
    } else state = 'top';
  }
}
