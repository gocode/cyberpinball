// Sons de l'interface : quelques bruits de flipper qui ponctuent le menu, joués par la
// fenêtre du playfield sur la sortie audio du menu (app/renderer/ui-sounds.js). Ce module
// tient le registre (un identifiant, ce qui le déclenche, sa source et sa licence) et la
// règle qui décide s'il joue ; le rendu tient la recette de chaque son, synthétisée par
// WebAudio : aucun extrait de vrai flipper, aucun fichier.
//
// Ajouter un son : son identifiant dans UI_SOUND_IDS, sa fiche dans UI_SOUNDS, sa recette dans le registre
// RECIPES d'app/renderer/ui-sounds.js, puis l'appel playUiSound(id) dans app/src/frontend.ts.
// uisounds.test.ts vérifie que chaque son du registre a sa recette, sa fiche et sa ligne
// dans le manuel.

import { t } from './i18n';
import type { MenuMediaSettings } from './mediaview';
import type { MenuMoment } from './menumoments';
import { playVolume } from './menumoments';

export const UI_SOUND_IDS = ['solenoid', 'coin', 'knocker', 'coil', 'invite', 'news', 'friend', 'intro', 'badge', 'badge-rare', 'level-up', 'profile'] as const;
export type UiSoundId = (typeof UI_SOUND_IDS)[number];

export interface UiSoundSpec {
  /** Nom du son, dans le manuel et les essais. */
  readonly label: string;
  /** Ce qui le déclenche. */
  readonly when: string;
  /** D'où vient le son : ici, la recette WebAudio écrite pour Cyber Pinball. */
  readonly source: string;
  /** Licence du son ; une recette du dépôt suit la licence du code de Cyber Pinball. */
  readonly license: string;
  /**
   * Son du passage de relais : joué à l'instant où VPX prend la main, il a le droit de partir
   * quand la partie vient de commencer, et d'y finir de sonner. Aucun autre son n'y a droit.
   */
  readonly handover?: boolean;
  /**
   * Son d'un appel : une invitation d'un ami, qui attend une réponse. Il sonne aussi pendant la
   * partie, une fois, pour que le joueur choisisse de quitter la sienne ou de l'ignorer.
   */
  readonly call?: boolean;
  /**
   * Son d'une notification qui se montre aussi pendant la partie (notices.ts, NoticeRule.sound) :
   * il sonne avec elle, une fois, sauf réglage « Masquer les notifications pendant les parties »
   * (essai réel du 04/11/2026).
   */
  readonly notice?: boolean;
  /**
   * Musique du moment d'un badge ou d'un niveau (app/renderer/niveau.js) : le processus principal en donne
   * le réglage et le volume (uiSoundCue, dans la vue du moment), la fenêtre la joue à sa place dans l'animation.
   */
  readonly moment?: boolean;
}

const SYNTH_SOURCE = 'synthèse WebAudio, app/renderer/ui-sounds.js'; // i18n-ignore : provenance, citée telle quelle
const OWN_LICENSE = 'celle du code de Cyber Pinball (écrit pour le projet, aucun enregistrement)'; // i18n-ignore : provenance, citée telle quelle

export const UI_SOUNDS: Readonly<Record<UiSoundId, UiSoundSpec>> = {
  solenoid: {
    get label() {
      return t('Clic de solénoïde');
    },
    get when() {
      return t('Changement de table dans le front-end');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
  },
  coin: {
    get label() {
      return t('Pièce qui tombe');
    },
    get when() {
      return t('Lancement d’une partie');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
  },
  knocker: {
    get label() {
      return t('Knocker');
    },
    get when() {
      return t('Record battu, au retour de la partie');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
  },
  coil: {
    get label() {
      return t('Coup de bobine');
    },
    get when() {
      return t('Lancement en cinéma : VPX prend la main');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    handover: true,
  },
  invite: {
    get label() {
      return t('Carillon d’invitation');
    },
    get when() {
      return t('Invitation d’un ami à une partie en direct, même pendant une partie');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    call: true,
  },
  news: {
    get label() {
      return t('Tintement de la partie entre amis');
    },
    get when() {
      return t('Une nouvelle de la partie entre amis, dans le front-end comme pendant une partie : un invité accepte ou décline, la partie est finie');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    notice: true,
  },
  friend: {
    get label() {
      return t('Signal d’un ami');
    },
    get when() {
      return t('Un ami vient de se connecter, dans le front-end comme pendant une partie ; une fois par ami en un quart d’heure');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    notice: true,
  },
  intro: {
    get label() {
      return t('Souffle de l’ouverture');
    },
    get when() {
      return t('Ouverture au démarrage, quand les fils s’allument ; pas avec une musique d’ouverture choisie');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
  },
  badge: {
    get label() {
      return t('Tintement d’un badge');
    },
    get when() {
      return t('Badge commun reçu, au retour sur l’écran des tables');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    moment: true,
  },
  'badge-rare': {
    get label() {
      return t('Fanfare d’un badge');
    },
    get when() {
      return t('Badge rare, épique ou légendaire reçu, au retour sur l’écran des tables');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    moment: true,
  },
  'level-up': {
    get label() {
      return t('Passage de niveau');
    },
    get when() {
      return t('Le niveau monte, au retour sur l’écran des tables');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
    moment: true,
  },
  profile: {
    get label() {
      return t('Glissement d’un joueur à l’autre');
    },
    get when() {
      return t('Changement de joueur sur « Qui joue ? »');
    },
    source: SYNTH_SOURCE,
    license: OWN_LICENSE,
  },
};

/** Son à jouer : identifiant et volume de lecture (0 à 1). */
export interface UiSoundCue {
  id: UiSoundId;
  volume: number;
  /** Son du passage de relais : la fenêtre le laisse partir et sonner au début de la partie. */
  handover?: true;
  /** Son d'un appel, ou d'une notification qui se montre pendant la partie : la fenêtre le laisse y sonner. */
  call?: true;
  /**
   * Son calé sur une animation : l'instant (Date.now(), même horloge que les fenêtres) où son
   * accent doit s'entendre. La fenêtre en déduit le départ du son (ui-sounds.js, HIT), au lieu
   * de le jouer à l'arrivée du message : le souffle de l'ouverture ouvre son accord à l'ignition
   * du plateau (INTRO_TIMELINE.ignition), quels que soient le délai du message et celui de la sortie.
   */
  hitAt?: number;
  /**
   * Roue qui défile (frontend.ts, wheelClick) : écart en ms avec le claquement précédent. Un claquement
   * par table, en rythme avec les images : plus l'écart est court, plus il est bref et discret
   * (ui-sounds.js), sans jamais en sauter un.
   */
  pace?: number;
}

/**
 * Le son `id` joue-t-il maintenant, et à quel volume ? Jamais pendant une partie (VPX a la
 * parole : rien ne doit s'ajouter à sa musique), sauf le son du passage de relais (le coup de
 * bobine, à l'instant où VPX prend la main) et le son d'un appel (une invitation d'un ami, qui
 * attend une réponse) ; jamais en mode attente, jamais quand les sons de l'interface sont coupés
 * ou à 0 %. Le chargement est permis : la pièce tombe au Start, avant que VPX ne prenne les écrans.
 * `hitAt` : son calé sur une animation (UiSoundCue.hitAt) ; `pace` : cadence de la roue (UiSoundCue.pace).
 */
export function uiSoundCue(id: UiSoundId, settings: Pick<MenuMediaSettings, 'uiSounds' | 'uiSoundsVolume'>, moment: MenuMoment, hitAt?: number, pace?: number): UiSoundCue | undefined {
  const handover = UI_SOUNDS[id].handover === true;
  // Un appel, ou le son d'une notification qui se montre aussi pendant la partie : la fenêtre les laisse sonner.
  const call = UI_SOUNDS[id].call === true || UI_SOUNDS[id].notice === true;
  if (!settings.uiSounds || (moment === 'game' && !handover && !call) || moment === 'attract') return undefined;
  const volume = playVolume(settings.uiSoundsVolume);
  if (!(volume > 0)) return undefined;
  return { id, volume, ...(handover ? { handover } : {}), ...(call ? { call } : {}), ...(typeof hitAt === 'number' ? { hitAt } : {}), ...(typeof pace === 'number' && pace > 0 ? { pace } : {}) };
}
