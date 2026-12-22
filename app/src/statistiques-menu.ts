// Statistiques d'usage dans le front-end : l'entrée du Menu système (Ma borne > Santé et sauvegardes >
// Statistiques d'usage) qui dit ce qui est compté et laisse le couper, et l'annonce unique faite aux
// joueurs qui avaient déjà une borne avant cette fonction. Le comptage, le fichier local et l'envoi sont
// dans statistiques.ts, ce qui est mesuré dans packages/core/src/statistiques.ts.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { language, newUsageLog, stripLedCount, SYSTEM_ITEMS, t, usageCardOf, usageDayOf, usagePlayfield, writeFileAtomic, type Cabinet, type CabinetLeds, type TechDisplay, type UsageHardware, type UsageOptionName } from '@cyberpinball/core';
import type { Built, createLibrary } from './library';
import { createAnnouncer } from './annonces';
import { USAGE_FILE, type UsageStats } from './statistiques';
import type { SheetSurvey } from './rules-releve';

/**
 * L'écran d'annonce et le réglage disent la même chose : le socle (toujours envoyé, sans aucun identifiant)
 * et les options (actives par défaut, à couper une à une).
 */
export function usageSummaryLines(): string[] {
  return [
    t('Cyber Pinball compte, sans te nommer et sans numéro qui te suive, comment les bornes servent. Toujours : le jour, le nombre de lancements et de parties, le nombre de profils actifs, les rubriques et écrans ouverts, la version de Cyber Pinball et, la première fois, "nouvelle installation". Ces chiffres partent peu après le lancement puis toutes les 15 minutes tant que Cyber Pinball tourne : un simple signal "une borne est en ligne" compte les bornes connectées, sans numéro qui les distingue. Le pays est déduit par le service ; ton adresse IP n’est pas gardée. Cette part ne se coupe pas.'),
    t('En option, active par défaut : les tables jouées et leur durée (avec le type de jeu, comme VPX ou Pinball FX, et la version de VPX lancée), les mises à jour et les plantages de VPX, le matériel (écrans, avec pour le plateau sa fréquence en tranche, sa définition, sa connexion et sa marque ; borne ou bureau, casque, carte graphique, Windows, cartes, LED, boutons, lanceur, son) et les fonctions utilisées. Tu peux couper chacune dans le Menu système, Ma borne, Santé et sauvegardes, Statistiques d’usage : coupée, elle n’est plus comptée ni envoyée.'),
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
export function usageHardware(ctx: {
  cabinet: () => Cabinet | undefined;
  vr: () => boolean;
  gpu: () => string | undefined;
  /** Étiquettes des contrôleurs DOF reconnus (fiche technique) ; undefined : fiche pas encore relevée. */
  cards?: () => string[] | undefined;
  /** LED adressables de la borne : undefined si la configuration DOF est inconnue, null si elle n'en décrit aucune. */
  leds?: () => CabinetLeds | null | undefined;
  /** Écrans de la fiche technique (fréquences, définition, connexion, fabricant) ; undefined : fiche pas encore relevée. */
  displays?: () => TechDisplay[] | undefined;
}): UsageHardware {
  const cabinet = ctx.cabinet();
  const screens = cabinet?.screens.length ?? 1;
  const gpu = ctx.gpu();
  const labels = ctx.cards?.();
  const leds = ctx.leds?.();
  // L'écran du plateau : des tranches et des classes seulement (packages/core/src/statistiques-ecran.ts), jamais le modèle ni le numéro de série.
  const pf = usagePlayfield(ctx.displays?.());
  return {
    scr: Math.max(1, Math.min(16, screens)),
    mode: screens >= 2 ? 'borne' : 'bureau',
    vr: ctx.vr(),
    ...(gpu ? { gpu: gpu.slice(0, 60) } : {}),
    ...(process.platform === 'win32' && /^\d{1,2}\.\d{1,2}\.\d{4,6}$/.test(os.release()) ? { win: os.release() } : {}),
    lang: language() === 'en' ? 'en' : 'fr',
    // Le complété : des catégories d'une liste fermée et des nombres ; un champ qu'on ne sait pas lire reste absent (inconnu).
    ...(labels ? { brd: labels.map(usageCardOf) } : {}),
    ...(leds === null ? { led: { c: 'none', st: 0, n: 0 } } : leds ? { led: { c: leds.controller, st: leds.strips.length, n: leds.strips.reduce((n, s) => n + stripLedCount(s), 0) } } : {}),
    ...(cabinet?.buttons ? { btn: Object.keys(cabinet.buttons).length } : {}),
    ...(cabinet?.analog ? { plg: Boolean(cabinet.analog.plunger), nud: Boolean(cabinet.analog.nudge) } : {}),
    ...(cabinet?.audio ? { snd: { m: cabinet.audio.playfieldMode, o: cabinet.audio.outputs.length } } : {}),
    ...(cabinet?.tilt ? { tilt: cabinet.tilt.mode } : {}),
    ...(pf ? { pf } : {}),
  };
}

export function createUsageMenu(ctx: {
  library: ReturnType<typeof createLibrary>;
  stats: UsageStats;
  /** Relevé automatique des tables pour les fiches de règles (rules-releve.ts) ; absent sans service. */
  survey?: SheetSurvey;
  /** Montre l'annonce à la place du menu ; rend faux si le front-end n'est pas sur la roue. */
  showNotice: (title: string, lines: string[]) => boolean;
  /** Millisecondes sans aucune entrée (AttractMode.idleFor). */
  idleFor: () => number;
}) {
  const { library, stats } = ctx;

  const OPTIONS: { name: UsageOptionName; label: () => string; detail: () => string }[] = [
    { name: 'tables', label: () => t('Tables jouées et durées'), detail: () => t('Quelles tables, combien de parties et de minutes, de quel type de jeu, avec quelle version de VPX') },
    { name: 'technique', label: () => t('Mises à jour et plantages'), detail: () => t('Le nombre de mises à jour et de parties finies par un plantage de VPX') },
    { name: 'materiel', label: () => t('Matériel'), detail: () => t('Écrans (pour le plateau : fréquence en tranche, définition, connexion, marque), borne ou bureau, casque, carte graphique, Windows, cartes, LED, boutons, lanceur, son') },
    { name: 'fonctions', label: () => t('Fonctions utilisées'), detail: () => t('Juke-box, amis, VR… : au moins une fois dans la semaine') },
  ];

  library.provideSystemItem('usage-stats', {
    get detail() {
      const on = OPTIONS.filter((o) => stats.options()[o.name]).length;
      return on === OPTIONS.length ? t('Socle seul et options actives') : on === 0 ? t('Socle seul · options coupées') : t('Socle et {n} option(s) sur 4', { n: on });
    },
    screen: buildScreen,
    run: () => openScreen(),
  });

  /** Le relevé des tables : à part des statistiques (il envoie les règles écrites dans tes tables, pas un comptage). */
  const surveySentence = () => t('À part, et actif par défaut : quand ta borne est au repos, Cyber Pinball envoie au service les règles écrites dans tes tables (texte de règles, extraits utiles du script, nom et place des éléments du plateau) pour que leur fiche soit rédigée pour tous les joueurs. Jamais ton nom, un chemin, une image ni le script entier, et jamais pendant une partie.');
  function surveyAction() {
    const survey = ctx.survey!;
    return {
      label: `${t('Relevé des tables pour les fiches de règles')} : ${survey.enabled() ? t('activé') : t('coupé')}`,
      detail: survey.enabled() ? t('Valider pour couper : plus rien ne part') : t('Valider pour réactiver le relevé'),
      icon: 'pulse' as const,
      run: () => {
        survey.setEnabled(!survey.enabled());
        openScreen(library.cursor());
      },
    };
  }

  const back = () => library.openSystem();

  function openScreen(at = 0): void {
    library.openCustom(buildScreen, at);
  }

  /** La construction de l'écran, toujours la même : la recherche du Menu système la parcourt (ProvidedSystemItem.screen). */
  function buildScreen(): Built {
    return (
      {
        heading: SYSTEM_ITEMS['usage-stats'].label,
        icon: SYSTEM_ITEMS['usage-stats'].icon,
        lead: [...usageSummaryLines(), ...(ctx.survey ? [surveySentence()] : [])].join('\n\n'),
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
          ...(ctx.survey ? [surveyAction()] : []),
          { label: t('Retour'), icon: 'back' as const, run: back },
        ],
        back,
      }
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

// L'annonceur vit dans annonces.ts (la porte unique des annonces différées) ; réexporté pour les tests.
export { ANNOUNCE_QUIET_MS, createAnnouncer } from './annonces';
