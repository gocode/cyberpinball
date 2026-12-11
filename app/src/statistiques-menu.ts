// Statistiques d'usage dans le front-end : l'entrée du Menu système (Ma borne > Santé et sauvegardes >
// Statistiques d'usage) qui dit ce qui est compté et laisse le couper, et l'annonce unique faite aux
// joueurs qui avaient déjà une borne avant cette fonction. Le comptage, le fichier local et l'envoi sont
// dans statistiques.ts, ce qui est mesuré dans packages/core/src/statistiques.ts.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { language, newUsageLog, SYSTEM_ITEMS, t, usageDayOf, writeFileAtomic, type Cabinet, type UsageHardware, type UsageOptionName } from '@cyberpinball/core';
import type { createLibrary } from './library';
import { USAGE_FILE, type UsageStats } from './statistiques';

/**
 * L'écran d'annonce et le réglage disent la même chose : le socle (toujours envoyé, sans aucun identifiant)
 * et les options (actives par défaut, à couper une à une).
 */
export function usageSummaryLines(): string[] {
  return [
    t('Cyber Pinball compte, sans te nommer et sans numéro qui te suive, comment les bornes servent. Toujours : le jour, le nombre de lancements et de parties, le nombre de profils actifs, les rubriques et écrans ouverts, la version de Cyber Pinball et, la première fois, "nouvelle installation". Ces chiffres partent peu après le lancement puis toutes les 3 minutes tant que Cyber Pinball tourne : un simple signal "une borne est en ligne" compte les bornes connectées, sans numéro qui les distingue. Le pays est déduit par le service ; ton adresse IP n’est pas gardée. Cette part ne se coupe pas.'),
    t('En option, active par défaut : les tables jouées et leur durée, les mises à jour et les plantages de VPX, le matériel (écrans, borne ou bureau, casque, carte graphique, Windows) et les fonctions utilisées. Tu peux couper chacune dans le Menu système, Ma borne, Santé et sauvegardes, Statistiques d’usage : coupée, elle n’est plus comptée ni envoyée.'),
    t('Rien de personnel ne part dans aucun cas : ni ton nom, ni celui d’un profil, ni un chemin, ni le nom du PC.'),
  ];
}

/** Installation neuve : le fichier naît pendant l'assistant du premier lancement, annoncé par son résumé. */
export function markFreshInstall(dataDir: string, now = Date.now()): void {
  const file = path.join(dataDir, USAGE_FILE);
  if (fs.existsSync(file)) return;
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    writeFileAtomic(file, JSON.stringify({ announced: true, version: '', log: newUsageLog(usageDayOf(now), true) }));
  } catch {
    /* sans effet : la borne sera comptée comme une installation qui existait déjà */
  }
}

/** Ce que la borne est, au moment de l'envoi. */
export function usageHardware(ctx: { cabinet: () => Cabinet | undefined; vr: () => boolean; gpu: () => string | undefined }): UsageHardware {
  const screens = ctx.cabinet()?.screens.length ?? 1;
  const gpu = ctx.gpu();
  return {
    scr: Math.max(1, Math.min(16, screens)),
    mode: screens >= 2 ? 'borne' : 'bureau',
    vr: ctx.vr(),
    ...(gpu ? { gpu: gpu.slice(0, 60) } : {}),
    ...(process.platform === 'win32' && /^\d{1,2}\.\d{1,2}\.\d{4,6}$/.test(os.release()) ? { win: os.release() } : {}),
    lang: language() === 'en' ? 'en' : 'fr',
  };
}

export function createUsageMenu(ctx: {
  library: ReturnType<typeof createLibrary>;
  stats: UsageStats;
  /** Montre l'annonce à la place du menu ; rend faux si le front-end n'est pas sur la roue. */
  showNotice: (title: string, lines: string[]) => boolean;
  /** Millisecondes sans aucune entrée (AttractMode.idleFor). */
  idleFor: () => number;
}) {
  const { library, stats } = ctx;

  const OPTIONS: { name: UsageOptionName; label: () => string; detail: () => string }[] = [
    { name: 'tables', label: () => t('Tables jouées et durées'), detail: () => t('Quelles tables, combien de parties, combien de minutes') },
    { name: 'technique', label: () => t('Mises à jour et plantages'), detail: () => t('Le nombre de mises à jour et de parties finies par un plantage de VPX') },
    { name: 'materiel', label: () => t('Matériel'), detail: () => t('Écrans, borne ou bureau, casque, carte graphique, version de Windows') },
    { name: 'fonctions', label: () => t('Fonctions utilisées'), detail: () => t('Juke-box, amis, VR… : au moins une fois dans la semaine') },
  ];

  library.provideSystemItem('usage-stats', {
    get detail() {
      const on = OPTIONS.filter((o) => stats.options()[o.name]).length;
      return on === OPTIONS.length ? t('Socle seul et options actives') : on === 0 ? t('Socle seul · options coupées') : t('Socle et {n} option(s) sur 4', { n: on });
    },
    run: () => openScreen(),
  });

  function openScreen(at = 0): void {
    const back = () => library.openSystem();
    library.openCustom(
      () => ({
        heading: SYSTEM_ITEMS['usage-stats'].label,
        icon: SYSTEM_ITEMS['usage-stats'].icon,
        lead: usageSummaryLines().join('\n\n'),
        sections: [],
        actions: [
          ...OPTIONS.map((o) => ({
            label: `${o.label()} : ${stats.options()[o.name] ? t('activé') : t('coupé')}`,
            detail: stats.options()[o.name] ? t('Valider pour couper : ce qui était compté est effacé') : o.detail(),
            icon: 'pulse' as const,
            run: () => {
              stats.setOption(o.name, !stats.options()[o.name]);
              openScreen(library.cursor());
            },
          })),
          { label: t('Retour'), icon: 'back' as const, run: back },
        ],
        back,
      }),
      at,
    );
  }

  const announcer = createAnnouncer({
    announced: () => stats.announced(),
    markAnnounced: () => stats.markAnnounced(),
    showNotice: ctx.showNotice,
    idleFor: ctx.idleFor,
    title: () => t('Statistiques d’usage anonymes'),
    lines: usageSummaryLines,
  });
  return {
    /**
     * Une borne qui existait avant cette fonction n'a pas vu l'assistant : l'annonce se fait une fois, à l'écran,
     * dès que la roue est là et au repos. Un joueur qui a déjà coupé n'en a pas besoin.
     */
    announceOnce: () => announcer.start(),
    dispose: () => announcer.stop(),
  };
}

/** Temps sans aucune entrée avant que l'annonce ose s'afficher : jamais par-dessus une navigation ou une combinaison de flips. */
export const ANNOUNCE_QUIET_MS = 8_000;

/**
 * L'annonce unique : elle attend 20 s après le départ puis que la roue soit au repos (showNotice refuse hors de la
 * roue, idleFor dit depuis combien de temps personne n'a touché à rien), et réessaie toutes les 15 s, 40 fois au plus.
 */
export function createAnnouncer(ctx: {
  announced: () => boolean;
  markAnnounced: () => void;
  showNotice: (title: string, lines: string[]) => boolean;
  idleFor: () => number;
  title: () => string;
  lines: () => string[];
  /** Pour les tests : planificateur et délais. */
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
  firstDelayMs?: number;
  retryMs?: number;
}) {
  const schedule = ctx.schedule ?? ((fn, ms) => { const h = setTimeout(fn, ms); h.unref?.(); return h; });
  const cancel = ctx.cancel ?? ((h) => clearTimeout(h as NodeJS.Timeout));
  let handle: unknown;
  return {
    start(): void {
      if (ctx.announced()) return;
      let tries = 0;
      const attempt = () => {
        tries += 1;
        if (ctx.idleFor() >= ANNOUNCE_QUIET_MS && ctx.showNotice(ctx.title(), ctx.lines())) return void ctx.markAnnounced();
        if (tries < 40) handle = schedule(attempt, ctx.retryMs ?? 15_000);
      };
      handle = schedule(attempt, ctx.firstDelayMs ?? 20_000);
    },
    stop(): void {
      if (handle !== undefined) cancel(handle);
    },
  };
}
