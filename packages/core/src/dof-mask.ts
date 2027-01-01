/** Masque sur une copie d'un export configtool identifié par l'appelant.
 * Numérotation à partir de 1, hors ROM. Pour un masque partiel, vérifier
 * le mapping et l'absence de variables multi-colonnes avant cet appel.
 * 'all' remplace toute la charge, même sur les lignes MX de largeur variable.
 * Aucun accès aux fichiers ni changement de contrôleur. Refus si ambigu. */
export function maskDofIni(text: string, mask: 'all' | { width: number; ports: readonly number[] }): string | undefined {
  if (mask !== 'all' && (!Number.isSafeInteger(mask.width) || mask.width < 1 ||
    mask.ports.some(n => !Number.isSafeInteger(n) || n < 1 || n > mask.width))) return;
  let active = false;
  let seen = false;
  let rows = 0;
  const lines = text.split(/(\r\n|\n|\r)/);
  for (let i = 0; i < lines.length; i += 2) {
    const raw = lines[i]!;
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('[')) {
      if (!/^\[[^\]]+\]$/.test(line)) return;
      active = /^\[\s*config (dof|outs)\s*\]$/i.test(line);
      if (active && seen) return;
      if (active) seen = true;
      continue;
    }
    if (!active) continue;
    const comma = raw.indexOf(',');
    if (comma < 1 || !raw.slice(0, comma).trim() || /["@()]/.test(raw.slice(0, comma))) return;
    if (mask === 'all') {
      lines[i] = raw.slice(0, comma) + ',0';
    } else {
      if (raw.includes('"') || /\([^)]*,/.test(raw)) return;
      const fields = raw.split(',');
      if (fields.length !== mask.width + 1) return;
      for (const n of mask.ports) fields[n] = '0';
      lines[i] = fields.join(',');
    }
    rows++;
  }
  return rows ? lines.join('') : undefined;
}

/** Combine les restrictions au lancement. Chaque bit décrit un groupe dont le
 * producteur connaît l'affectation. Un groupe demandé mais hors de sa portée
 * doit suspendre le lancement au lieu de perdre silencieusement la restriction.
 * Un masque nul ne réarme jamais les groupes déjà interdits par une autre couche. */
export function combineDofBlocks(scope: number, ...blocks: number[]): number | undefined {
  const valid = (bits: number) => Number.isSafeInteger(bits) && bits >= 0 && bits <= 0x7fffffff;
  if (!valid(scope)) return;
  let result = 0;
  for (const bits of blocks) {
    if (!valid(bits) || (bits & scope) !== bits) return;
    result |= bits;
  }
  return result;
}
