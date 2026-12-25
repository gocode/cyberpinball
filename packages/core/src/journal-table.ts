// Ce que le journal de Cyber Pinball dit des derniers lancements d'une table : un .vbs périmé refait avant la
// partie, une erreur de script. Le Diagnostic d'une table ne voit que l'état d'aujourd'hui : après une réparation
// faite au lancement, il disait « Aucun problème détecté » alors que la partie venait d'échouer (rapport srCbjKvGFo,
// 20/12/2026 : Star Wars UnSpike, script périmé refait à chaque lancement, erreurs de script en boucle).

export interface LaunchTrouble {
  kind: 'stale' | 'loop' | 'scriptError';
  /** Instant de la ligne (ms). */
  at: number;
  /** La ligne du journal, sans date ni nom de table. */
  text: string;
}

const KINDS: { kind: LaunchTrouble['kind']; prefix: RegExp }[] = [
  { kind: 'loop', prefix: /^Erreur du script répétée en boucle pendant la partie \(/ },
  { kind: 'scriptError', prefix: /^Erreur du script pendant la partie \(/ },
  { kind: 'stale', prefix: /^PuP-Pack \(/ },
];

/** Les lignes du journal depuis `since` (ms) qui concernent cette table (son identifiant), les plus récentes en dernier, au plus `max`. */
export function launchTroubles(journal: string, tableId: string, since: number, max = 6): LaunchTrouble[] {
  const out: LaunchTrouble[] = [];
  const mark = `(${tableId}) : `;
  for (const m of journal.matchAll(/^(\d{4}-\d\d-\d\dT[\d:.]+Z) (.+)$/gm)) {
    const at = Date.parse(m[1]!);
    const line = m[2]!;
    if (!(at >= since) || !line.includes(mark)) continue;
    const found = KINDS.find((k) => k.prefix.test(line));
    if (!found) continue;
    const text = line.slice(line.indexOf(mark) + mark.length).trim();
    // Pour le PuP-Pack, seul le .vbs périmé compte (les autres réparations avant partie sont ordinaires).
    if (found.kind === 'stale' && !/^Script adapté (pour une ancienne version de la table|par une version précédente)/.test(text)) continue;
    out.push({ kind: found.kind, at, text });
  }
  return out.slice(-max);
}
