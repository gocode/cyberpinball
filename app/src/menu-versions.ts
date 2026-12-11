// Version et jeu VPS que le menu d'origine (Popper : GAMEVER, WEBGameID, CUSTOM3) notait pour chaque table reprise
// (issue 19) : retenus quand le joueur coche ses tables (installation-import.ts), repris par l'installation
// (library.ts) pour écrire la version déclarée dans le .info (core/table-declared.ts).

import type { InstallationTable } from '@cyberpinball/core';

const known = new Map<string, { version?: string; vpsId?: string }>();

/** Retient ce que le menu dit de ces tables (clé : chemin du .vpx d'origine en minuscules). */
export function rememberMenuFacts(tables: readonly InstallationTable[]): void {
  for (const tb of tables) {
    if (tb.version || tb.vpsId) known.set(tb.vpx.toLowerCase(), { ...(tb.version ? { version: tb.version } : {}), ...(tb.vpsId ? { vpsId: tb.vpsId } : {}) });
  }
}

export function menuFactsFor(from: string): { version?: string; vpsId?: string } | undefined {
  return known.get(from.toLowerCase());
}
