// Écrans des fenêtres de VPX pendant une partie : chaque version de VPX nomme les écrans à sa façon dans ses .ini
// (« TYPEC » pour la 10.8.1, « TYPEC [3840, 0] » pour la 10.9) et rabat sur l'écran principal, celui du playfield, un
// nom qu'elle ne reconnaît pas. Le 22/12/2026 sur la borne, une table réglée sur la 10.9 (borne en 10.8.1) a ouvert
// fronton et DMD derrière la table.
// - Avant la partie : les noms d'écran des .ini que VPX va lire (celui de la configuration, celui de la table) sont
//   repris au format du VPX lancé (checkVpxDisplayIds), et un nom qui ne désigne aucun écran est signalé.
// - Pendant la partie : une fenêtre annexe de VPX vue deux fois de suite hors de l'écran de son rôle est signalée,
//   une fois par fenêtre et par partie (vpxWindowsOffScreen).
import * as fs from 'node:fs';
import { checkVpxDisplayIds, vpxWindowsOffScreen, writeFileAtomic, type ObservedDisplay, type PlacedVpxWindow, type Rect, type RoleId, type VpxDisplayIdFormat } from '@cyberpinball/core';

/** Reprend au format du VPX lancé les noms d'écran des .ini qu'il va lire ; rend les lignes du journal. */
export function repairVpxDisplayIds(files: readonly string[], observed: readonly ObservedDisplay[], format: VpxDisplayIdFormat): string[] {
  const lines: string[] = [];
  for (const file of new Set(files)) {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue; // pas encore de .ini (table jamais réglée) : rien à reprendre
    }
    const check = checkVpxDisplayIds(text, observed, format);
    if (check.content !== undefined) {
      try {
        writeFileAtomic(file, check.content);
        lines.push(`Écrans de VPX : noms repris au format de cette version dans ${file} (${check.fixed.map((f) => `${f.key} « ${f.from} » → « ${f.to} »`).join(', ')}).`); // i18n-ignore : journal
      } catch (error) {
        lines.push(`[avertissement] Écrans de VPX : ${file} pas réparé (${(error as Error).message}) ; VPX ouvrira ${check.fixed.map((f) => f.key).join(', ')} sur l'écran principal.`); // i18n-ignore : journal
      }
    }
    for (const u of check.unknown) lines.push(`[avertissement] Écrans de VPX : ${u.key} « ${u.value} » (${file}) ne désigne aucun écran branché : VPX ouvrira cette fenêtre sur l'écran principal.`); // i18n-ignore : journal
  }
  return lines;
}

/** Guet des fenêtres de VPX hors de l'écran de leur rôle, pour une partie. */
export interface OffScreenWatch {
  /** Début de partie : rien de vu. */
  reset(): void;
  /** Un relevé de la pile des fenêtres ; `screens` : l'écran de chaque rôle, `displays` : les écrans branchés. */
  check(windows: readonly PlacedVpxWindow[], screens: Partial<Record<RoleId, Rect>>, displays: readonly Rect[]): void;
}

export function createOffScreenWatch(opts: { label: (role: RoleId) => string; log: (line: string) => void }): OffScreenWatch {
  let pending = new Set<string>();
  let told = new Set<string>();
  return {
    reset() {
      pending = new Set();
      told = new Set();
    },
    check(windows, screens, displays) {
      const off = vpxWindowsOffScreen(windows, screens, displays);
      const now = new Set(off.map((o) => o.window.title));
      for (const o of off) {
        // Vue deux relevés de suite : une fenêtre que VPX ouvre puis place n'est pas comptée.
        if (told.has(o.window.title) || !pending.has(o.window.title)) continue;
        told.add(o.window.title);
        const where = o.on ? `sur l'écran du rôle ${opts.label(o.on)}` : 'sur un écran sans rôle'; // i18n-ignore : journal
        const why = o.on === 'playfield' ? "VPX n'a pas reconnu l'écran demandé dans ses .ini et s'est rabattu sur l'écran principal" : "VPX ne l'a pas ouverte sur l'écran demandé dans ses .ini"; // i18n-ignore : journal
        opts.log(`[avertissement] Partie : « ${o.window.title} » (${opts.label(o.role)}) est ${where}, pas sur le sien : ${why}.`); // i18n-ignore : journal
      }
      pending = now;
    },
  };
}
