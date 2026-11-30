// Étapes de l'assistant de la borne, enchaînées (assistant complet) ou refaites
// seules depuis le menu système, et sortie sans enregistrer, commune à toutes.
//
// Chaque étape seule ne décide que de ses champs du modèle (le reste est gardé tel
// qu'enregistré) et n'écrit que ses clés de VPinballX.ini (SyncOptions.only), y
// compris celles changées à la main ; les autres restent telles quelles.
//
// Sortie sans enregistrer : bouton « Quitter sans enregistrer » à la souris, Ctrl+Q,
// Échap maintenue 2 s, Exit maintenu 2 s ; pendant le relevé des boutons, où l'on ne
// sait pas encore quelle touche est Exit, n'importe quelle touche maintenue 3 s. Le
// relevé se fait au relâchement : une touche maintenue n'est jamais relevée.

import { VPX_AUDIO_OWNED_KEYS } from './audio';
import { BUTTONS, buttonKeys, isInputKey, keyLabel, NAVIGATION, navigationButtons } from './buttons';
import { t } from './i18n';
import type { IconName } from './icons';
import { EDGE_LABELS } from './layout';
import { dmdKindLabel } from './dmdscreen';
import { ROLES, type Cabinet, type RoleId } from './model';
import { analogLines, isAnalogKey, isNudgeAxisKey } from './plunger';
import { isTiltKey, tiltLines } from './tilt';
import { VPX_LAYOUT_KEYS } from './vpx';

/**
 * Étapes de l'assistant (états de wizard.ts) ; « done » : enregistré, résultat affiché.
 * « buttonsChoice » : premier écran d'une borne sans boutons enregistrés, « Vos boutons sont-ils
 * déjà les bons ? » ; ses appuis choisissent, aucun n'est relevé.
 */
export const WIZARD_PHASES = ['buttonsChoice', 'buttons', 'buttonsSummary', 'navigation', 'navigationSummary', 'buttonTest', 'plunger', 'tilt', 'assign', 'orient', 'flip', 'size', 'arrange', 'setups', 'sound', 'channels', 'summary', 'done'] as const;
export type WizardPhase = (typeof WIZARD_PHASES)[number];

/**
 * Phases qu'on ne parcourt qu'en étape seule, jamais dans l'assistant complet (sans place dans sa
 * frise) : l'essai et les noms des boutons, qu'on refait quand on veut vérifier une carte.
 */
export const STANDALONE_PHASES: readonly WizardPhase[] = ['buttonTest'];

/**
 * Relevé des boutons, du jeu (« buttons ») puis de l'interface (« navigation ») : tant
 * qu'il dure, les touches de la borne ne sont pas sûres.
 */
export const CAPTURE_PHASES: readonly WizardPhase[] = ['buttons', 'buttonsSummary', 'navigation', 'navigationSummary'];

export type WizardStepId = 'boutons' | 'interface' | 'essai' | 'lanceur' | 'tilt' | 'ecrans' | 'playfield' | 'disposition' | 'son';

/** Champs du modèle de borne qu'une étape peut décider. */
export type CabinetField = 'buttons' | 'navigation' | 'buttonNames' | 'analog' | 'tilt' | 'screens' | 'roles' | 'zones' | 'dmdKind' | 'playfield' | 'audio';

export interface WizardStep {
  id: WizardStepId;
  /** Option de la ligne de commande, après --assistant. */
  flag: string;
  /** Entrée du sous-menu « Configuration de la borne ». */
  label: string;
  /** Son icône dans ce sous-menu, et en titre de l'étape (registre app/renderer/icons.js). */
  icon: IconName;
  detail: string;
  /** Titre de l'écran final. */
  saved: string;
  /** Étapes parcourues, dans l'ordre ; « done » n'en fait pas partie. */
  phases: readonly WizardPhase[];
  /** Champs du modèle décidés par l'étape ; les autres sont gardés tels qu'enregistrés. */
  fields: readonly CabinetField[];
  /** Clés de VPinballX.ini (« Section.Clé ») que l'étape écrit, et reprend en main si elles ont été changées à la main. */
  owns: (id: string) => boolean;
  /**
   * Obligatoire : l'assistant complet ne la laisse pas passer, et dit pourquoi (`why`). Une étape qui
   * ne l'est pas propose « Passer cette étape » (`skipLabel`) et dit où la refaire (`where`).
   */
  required: boolean;
  /** Obligatoire seulement : la raison, affichée à la place du bouton « Passer ». */
  why?: string;
  /** Chemin du menu système où l'étape se refait seule. */
  where: string;
  /** Facultative seulement : à quoi elle sert, en mots de débutant. */
  explain?: string;
  /** Facultative seulement : ce qui se passe quand on la passe. */
  skipEffect?: string;
}

/** Texte du bouton qui passe une étape facultative (souris : aucune touche de la borne n'y est liée). */
export const skipStepLabel = (): string => t('Passer cette étape (je la ferai plus tard)');

/** Ce que dit l'assistant juste après avoir passé une étape : comment y revenir. */
export const skippedNotice = (step: Pick<WizardStep, 'where'>): string => t('Étape passée. Tu pourras la faire plus tard : {where}.', { where: step.where });

/** Étapes de l'assistant complet qu'on peut passer, dans l'ordre. */
export const skippableSteps = (): WizardStep[] => WIZARD_STEPS.filter((s) => !s.required && s.phases.some((p) => FULL_WIZARD_PHASES.includes(p) && !STANDALONE_PHASES.includes(p)));

/**
 * Fenêtres de VPX et cadrage : ce que décident les écrans, leurs zones et la forme du
 * playfield (CabinetAutofitMode : valeur proposée avec la vue borne).
 */
export function isLayoutKey(id: string): boolean {
  return /^(Player\.Playfield|Backglass\.|ScoreView\.|Topper\.)/i.test(id) || [...VPX_LAYOUT_KEYS, 'CabinetAutofitMode'].some((k) => id.toLowerCase() === `player.${k}`.toLowerCase());
}

/** Sorties audio et mixage du plateau ([Player] SoundDevice, SoundDeviceBG, Sound3D). */
export function isAudioKey(id: string): boolean {
  return VPX_AUDIO_OWNED_KEYS.some((k) => id.toLowerCase() === `player.${k}`.toLowerCase());
}

export const WIZARD_STEPS: readonly WizardStep[] = [
  {
    id: 'boutons',
    flag: '--boutons',
    icon: 'gamepad',
    get label() { return t('Boutons du jeu'); },
    get detail() { return t('Ce que VPX reçoit en partie : flippers, Start, crédit, lanceur…'); },
    get saved() { return t('Boutons du jeu enregistrés'); },
    phases: ['buttons', 'buttonsSummary'],
    fields: ['buttons'],
    owns: isInputKey,
    required: true,
    get why() { return t('Les flippers et Start sont indispensables : sans eux, on ne peut ni choisir une table ni jouer.'); },
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Boutons > Boutons du jeu'); },
  },
  {
    id: 'interface',
    flag: '--interface',
    icon: 'button',
    get label() { return t('Boutons de l’interface'); },
    get detail() { return t('Ce qui pilote Cyber Pinball : précédent, suivant, valider, retour…'); },
    get saved() { return t('Boutons de l’interface enregistrés'); },
    phases: ['navigation', 'navigationSummary'],
    fields: ['navigation'],
    // VPX ne lit pas les boutons de l'interface : aucune clé de VPinballX.ini.
    owns: () => false,
    required: true,
    get why() { return t('Ces boutons pilotent toute la suite de l’assistant et le front-end : sans eux, impossible de naviguer.'); },
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Boutons > Boutons de l’interface'); },
  },
  {
    id: 'essai',
    required: false,
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Boutons > Essai et noms des boutons'); },
    flag: '--essai-boutons',
    icon: 'usb',
    get label() { return t('Essai et noms des boutons'); },
    get detail() { return t('Vérifie que chaque bouton répond, et donne-lui un nom : « Flipper gauche », « Bouton rouge devant »…'); },
    get saved() { return t('Noms des boutons enregistrés'); },
    phases: ['buttonTest'],
    fields: ['buttonNames'],
    // Les noms ne sont que pour Cyber Pinball : aucune clé de VPinballX.ini.
    owns: () => false,
  },
  {
    id: 'lanceur',
    flag: '--lanceur',
    icon: 'plunger',
    get label() { return t('Lanceur analogique'); },
    get detail() { return t('Plunger à capteur (Pinscape…) : axe, sens, zone morte, accéléromètre'); },
    get saved() { return t('Lanceur enregistré'); },
    phases: ['plunger'],
    fields: ['analog'],
    owns: isAnalogKey,
    required: false,
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Boutons > Lanceur analogique'); },
    get explain() { return t('Le lanceur analogique est la tirette de ta borne : un capteur (Pinscape…) mesure jusqu’où tu la tires, et la bille part plus ou moins fort. Pas de capteur ? Choisis « Pas de lanceur analogique ».'); },
    get skipEffect() { return t('Si tu passes, VPX ne lit aucun lanceur analogique : seul le bouton Lanceur envoie la bille, toujours à la même force.'); },
  },
  {
    id: 'tilt',
    flag: '--tilt',
    icon: 'tilt',
    get label() { return t('Nudge et tilt'); },
    get detail() { return t('Tape sur la borne et règle la force du nudge ; balancier de tilt de la borne ou simulé par VPX'); },
    get saved() { return t('Nudge et tilt enregistrés'); },
    phases: ['tilt'],
    // La force des secousses est l'échelle des axes de l'accéléromètre, réglée ici à l'essai.
    fields: ['tilt', 'analog'],
    owns: (id) => isTiltKey(id) || isNudgeAxisKey(id),
    required: false,
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Boutons > Nudge et tilt'); },
    get explain() { return t('Le nudge est la secousse permise pour pousser la bille en tapant sur la borne. Le tilt coupe les flippers quand on secoue trop, comme sur un vrai flipper. Ici tu règles la force du nudge et le balancier de tilt.'); },
    get skipEffect() { return t('Si tu passes, rien n’est réglé : VPX garde son balancier de tilt simulé et le nudge ne vient que des boutons, sans accéléromètre.'); },
  },
  {
    id: 'ecrans',
    flag: '--ecrans',
    icon: 'screens',
    get label() { return t('Écrans et rôles'); },
    get detail() { return t('Quel écran affiche le playfield, le backglass, le DMD, le topper'); },
    get saved() { return t('Écrans enregistrés'); },
    // Le bord des flippers et la diagonale ne sont redemandés que si le playfield change d'écran.
    phases: ['assign', 'arrange', 'orient', 'flip', 'size', 'summary'],
    fields: ['screens', 'roles', 'zones', 'dmdKind'],
    owns: isLayoutKey,
    required: true,
    get why() { return t('Il faut au moins l’écran du playfield : c’est là que VPX affiche la table.'); },
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Écrans > Écrans et rôles'); },
  },
  {
    id: 'playfield',
    flag: '--playfield',
    icon: 'playfield',
    get label() { return t('Orientation et taille du playfield'); },
    get detail() { return t('Bord des flippers, retournement de l’écran, diagonale'); },
    get saved() { return t('Playfield enregistré'); },
    phases: ['orient', 'flip', 'size', 'summary'],
    fields: ['screens', 'playfield'],
    owns: isLayoutKey,
    required: true,
    get why() { return t('VPX doit savoir de quel côté sont les flippers pour afficher les tables à l’endroit.'); },
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Écrans > Orientation et taille du playfield'); },
  },
  {
    id: 'disposition',
    flag: '--disposition',
    icon: 'layout',
    get label() { return t('Disposition des écrans'); },
    get detail() { return t('Place et taille du playfield, du backglass, du DMD et du topper sur chaque écran'); },
    get saved() { return t('Disposition enregistrée'); },
    phases: ['arrange'],
    fields: ['screens', 'roles', 'zones', 'dmdKind'],
    owns: isLayoutKey,
    required: false,
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Écrans > Disposition des écrans'); },
    get explain() { return t('La disposition place et dimensionne le playfield, le backglass, le DMD et le topper sur chaque écran. Les valeurs proposées conviennent à la plupart des bornes.'); },
    get skipEffect() { return t('Si tu passes, chaque écran garde sa disposition actuelle (écran entier pour une borne neuve).'); },
  },
  {
    id: 'son',
    flag: '--son',
    icon: 'sound',
    get label() { return t('Son de la borne'); },
    get detail() { return t('Fronton, plateau, SSF et exciters : sorties audio et test des haut-parleurs'); },
    get saved() { return t('Son enregistré'); },
    phases: ['setups', 'sound', 'channels', 'summary'],
    fields: ['audio'],
    owns: isAudioKey,
    required: false,
    get where() { return t('Menu système > Ma borne > Configuration de la borne > Son de la borne'); },
    get explain() { return t('Le son indique à VPX quelle sortie audio joue le fronton, laquelle joue le plateau, et si ta borne a des exciters ou un SSF.'); },
    get skipEffect() { return t('Si tu passes, VPX garde ses sorties audio actuelles, sans test des haut-parleurs.'); },
  },
];

/** Étapes de l'assistant complet, dans l'ordre. */
export const FULL_WIZARD_PHASES: readonly WizardPhase[] = WIZARD_PHASES.filter((p) => p !== 'done' && !STANDALONE_PHASES.includes(p));

/** Options de la ligne de commande propres à l'assistant (retirées pour revenir au menu). */
export const WIZARD_FLAGS: readonly string[] = ['--assistant', '--nouvelle-configuration', ...WIZARD_STEPS.map((s) => s.flag)];

/** Étape seule demandée sur la ligne de commande ; la première si plusieurs. */
export function wizardStepOf(argv: readonly string[]): WizardStep | undefined {
  return WIZARD_STEPS.find((s) => argv.includes(s.flag));
}

export function wizardStepInfo(id: WizardStepId): WizardStep {
  return WIZARD_STEPS.find((s) => s.id === id)!;
}

/**
 * Modèle enregistré après une étape seule : seuls ses champs viennent de `built` ;
 * les écrans s'ajoutent à ceux connus (un écran débranché reste dans le modèle).
 * Les clés que l'étape reprend en main sortent de vpxManual.
 */
export function stepCabinet(previous: Cabinet, built: Cabinet, step: Pick<WizardStep, 'fields' | 'owns'>, extra: readonly CabinetField[] = []): Cabinet {
  const next: Cabinet = { ...previous, vpx: built.vpx, updatedAt: built.updatedAt };
  for (const field of new Set([...step.fields, ...extra])) {
    if (field === 'screens') {
      const fresh = new Map(built.screens.map((s) => [s.fingerprint, s]));
      const known = new Set(previous.screens.map((s) => s.fingerprint));
      next.screens = [...previous.screens.map((s) => fresh.get(s.fingerprint) ?? s), ...built.screens.filter((s) => !known.has(s.fingerprint))];
    } else if (built[field] === undefined) delete next[field];
    else (next as unknown as Record<string, unknown>)[field] = built[field];
  }
  const vpxManual = previous.vpxManual?.filter((id) => !step.owns(id));
  if (vpxManual?.length) next.vpxManual = vpxManual;
  else delete next.vpxManual;
  return next;
}

// ---------------------------------------------------------------------------
// Quitter sans enregistrer

/** Durées de maintien qui ouvrent « Quitter sans enregistrer ? ». */
export const QUIT_HOLD_MS = {
  /** Échap d'un clavier, ou le bouton Exit de la borne une fois relevé. */
  exit: 2000,
  /** Pendant le relevé : n'importe quelle touche, puisqu'aucune n'est encore sûre. */
  capture: 3000,
} as const;

/** Sans réponse à « Quitter sans enregistrer ? », l'assistant reprend là où il en était. */
export const QUIT_DIALOG_TIMEOUT_MS = 20_000;

/**
 * Durée de maintien de cette touche qui ouvre la question, ou undefined : la touche
 * maintenue garde son effet (flippers qui accélèrent un réglage, par exemple).
 */
export function quitHoldMs(phase: WizardPhase, code: string, exitKeys: readonly string[]): number | undefined {
  if (phase === 'done') return undefined;
  if (code === 'Escape' || exitKeys.includes(code)) return QUIT_HOLD_MS.exit;
  if (CAPTURE_PHASES.includes(phase)) return QUIT_HOLD_MS.capture;
  return undefined;
}

/**
 * Bouton « Quitter sans enregistrer » de la borne (facultatif, étape « Boutons de l'interface ») :
 * comme Ctrl+Q, un appui ouvre la question et un second y répond oui, à toute étape de la
 * configuration, assistant complet ou étape seule. Sauf là où ce même bouton physique a déjà un
 * rôle : pendant le relevé d'un bouton, il se relève comme n'importe quel autre (maintenu 3 s, il
 * ouvre la question, comme toute touche) ; et quand l'étape le lit pour autre chose (`stepKeys` :
 * boutons essayés au récapitulatif des boutons, balancier du tilt).
 */
export function quitButtonActs(phase: WizardPhase, code: string, quitKeys: readonly string[], stepKeys: readonly string[] = []): boolean {
  if (phase === 'done' || !quitKeys.includes(code)) return false;
  if (CAPTURE_PHASES.includes(phase) && !SUMMARY_PHASES.includes(phase)) return false;
  return !stepKeys.includes(code);
}

/** Récapitulatifs des deux jeux de boutons : l'étape « Boutons » n'y relève plus rien, elle essaie. */
const SUMMARY_PHASES: readonly WizardPhase[] = ['buttonsSummary', 'navigationSummary'];

/** Ctrl+Q : la question, sur toutes les étapes ; Ctrl+Q de nouveau : oui. */
export function isQuitShortcut(input: { code: string; control?: boolean }): boolean {
  return Boolean(input.control) && input.code === 'KeyQ';
}

/** Où mène « Quitter sans enregistrer » : le menu, ou la fermeture quand aucune borne n'est configurée. */
export function quitDestination(hasModel: boolean): { action: 'menu' | 'close'; text: string } {
  return hasModel
    ? { action: 'menu', text: t('Retour à l’écran des tables, configuration enregistrée inchangée.') }
    : { action: 'close', text: t('Aucune borne n’est encore configurée : Cyber Pinball se ferme, l’assistant reprendra au prochain démarrage.') };
}

const roleLabel = (role: RoleId) => ROLES.find((r) => r.id === role)!.label;

/**
 * Ce qui serait perdu en quittant : différences entre le modèle enregistré et ce que
 * l'assistant a déjà répondu, en clair. Vide : rien n'a changé.
 */
export function cabinetChanges(before: Cabinet | undefined, after: Partial<Cabinet>): string[] {
  const lines: string[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (after.buttons) {
    // Sans relevé enregistré, les touches en vigueur sont celles des encodeurs.
    const was = buttonKeys(before?.buttons);
    const now = after.buttons;
    const changed = BUTTONS.filter((b) => was[b.id] !== now[b.id]);
    if (changed.length) {
      const list = changed.map((b) => (now[b.id] ? t('{button} sur {key}', { button: b.label, key: keyLabel(now[b.id]) }) : t('{button} sans touche', { button: b.label }))).join(', ');
      lines.push(t('Boutons : {list}', { list }));
    }
  }
  if (after.navigation) {
    // Sans boutons de l'interface enregistrés, ceux en vigueur sont déduits du jeu.
    const was = navigationButtons(before);
    const now = after.navigation;
    const changed = NAVIGATION.filter((n) => was[n.id] !== now[n.id]);
    if (changed.length) {
      const list = changed.map((n) => (now[n.id] ? t('{button} sur {key}', { button: n.label, key: keyLabel(now[n.id]) }) : t('{button} sans touche', { button: n.label }))).join(', ');
      lines.push(t('Interface : {list}', { list }));
    }
  }
  if (after.roles) {
    const screenLabel = (fp: string | undefined) =>
      fp === undefined ? t('aucun écran') : ([...(after.screens ?? []), ...(before?.screens ?? [])].find((s) => s.fingerprint === fp)?.label ?? t('un autre écran'));
    for (const { id } of ROLES) {
      if (before?.roles[id] === after.roles[id] && same(before?.zones?.[id], after.zones?.[id])) continue;
      const where = screenLabel(after.roles[id]);
      lines.push(before?.roles[id] === after.roles[id] ? t('{role} : nouvelle place sur {screen}', { role: roleLabel(id), screen: where }) : t('{role} : {screen}', { role: roleLabel(id), screen: where }));
    }
  }
  if ('dmdKind' in after && after.roles?.dmd && before?.dmdKind !== after.dmdKind && after.dmdKind) {
    lines.push(t('Écran du DMD : {kind}', { kind: dmdKindLabel(after.dmdKind) }));
  }
  if (after.playfield) {
    if (before?.playfield?.flipperEdge !== after.playfield.flipperEdge) lines.push(t('Flippers {edge} de l’image', { edge: EDGE_LABELS[after.playfield.flipperEdge] }));
    if (!same(before?.playfield?.manualSizeCm, after.playfield.manualSizeCm)) lines.push(t('Diagonale du playfield'));
  }
  if (after.audio && !same(before?.audio, after.audio)) lines.push(t('Son : sorties du fronton et du plateau, mixage'));
  if (after.analog && !same(before?.analog, after.analog)) lines.push(...analogLines(after.analog));
  if (after.tilt && !same(before?.tilt, after.tilt)) lines.push(...tiltLines(after.tilt, after.buttons ?? before?.buttons));
  return lines;
}
