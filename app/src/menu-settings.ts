// Réglages des médias, du son et du mode attente du menu,
// dans le menu système : musique des jeux, volumes, lancement en cinéma, mode attente et
// horaire de la borne (nuit voilée, arrêt à heure fixe : packages/core/src/arcadehours.ts),
// médias pendant la partie, qualité téléchargée depuis VPinMediaDB. Le DMD du menu (vivant ou classique)
// et sa couleur sont rangés depuis le 16/11/2026 dans Menu système > Ma borne > DMD et LED (tous les réglages
// du DMD ensemble) : ce fichier les fournit encore, comme entrées de cette rubrique (MenuSettingsItems).
// La roue des tables (présentation, ordre, Start, logos animés, couleur, Juke-box) a son propre
// écran depuis le 12/11/2026 : Menu système > Tables > Roue (wheel-settings.ts).
// Tout se règle aux boutons : Start change un choix ou ouvre la liste des valeurs, Exit revient.
// Les réglages s'appliquent tout de suite (on entend le nouveau volume) et sont gardés
// dans <données>\medias.json.

import {
  ATTRACT_DELAY_CHOICES,
  ATTRACT_INTERVAL_CHOICES,
  DMD_COLOR_PRESETS,
  DMD_TABLE_COLOR,
  HOUR_CHOICES,
  NIGHT_DIM_CHOICES,
  NOTICES_MODES,
  GAME_MEDIA_LABELS,
  MENU_DMD_LABELS,
  MEDIADB_4K_ABOVE,
  MEDIADB_QUALITY_LABELS,
  MEDIADB_QUALITY_SETTINGS,
  RECORDING_QUALITIES,
  RECORDING_QUALITY_LABELS,
  RECORDING_QUALITY_SIZES,
  VOLUME_CHOICES,
  arcadeHoursSummary,
  attractDelayLabel,
  dmdColorLabel,
  dmdColorPreset,
  dmdColorReadable,
  durationLabel,
  hourLabel,
  formatNumber,
  nearestChoice,
  nextGameMediaMode,
  nightDimLabel,
  parseDmdColor,
  stopActionLabel,
  stopInNight,
  t,
  volumeLabel,
  type ArcadeHoursSettings,
  type IconName,
  type MenuMediaSettings,
  type RecordingQuality,
  type UiSoundId,
} from '@cyberpinball/core';
import type { Action, Built, ProvidedSystemItem, Row as SectionRow } from './library';
import { opening } from './system-index';

export interface MenuSettingsHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openSystem(): void;
    /** Saisie au clavier à l'écran (couleur libre du DMD) ; undefined : abandonnée. */
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
  };
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres). */
  save(next: MenuMediaSettings): void;
  /** Nom Windows de la sortie audio du menu ; undefined : sortie par défaut. */
  output(): string | undefined;
  /** Fait entendre un son de l'interface (réglage tout juste changé), s'il est permis. */
  preview(id: UiSoundId): void;
  /**
   * Périphériques que Windows autorise à réveiller le PC (boutons, clavier, souris), lus sans
   * rien écrire ; undefined tant que la lecture n'a pas répondu (l'écran se redessine alors),
   * null si Windows n'a pas répondu.
   */
  wakeDevices(): readonly string[] | null | undefined;
  /** La veille est-elle possible sur ce PC (pas de veille moderne seule) ? */
  sleepAllowed(): boolean;
  /** Ouverture au démarrage (intro-menu.ts) : son écran, et ce qu'en dit la ligne. */
  intro: { open(back: () => void): void; screen: () => Built; summary(): string };
  /** Mode nuit (modenuit-menu.ts) : son écran, et ce qu'en dit la ligne. */
  nightMode: { open(back: () => void): void; screen: () => Built; summary(): string };
  /** Mixeur des sorties (mixeur-sorties-menu.ts) : son écran, et ce qu'en dit la ligne. */
  mixer?: { open(back: () => void): void; screen: () => Built; summary(): string };
  /** Définition des parties enregistrées (« Jouer et enregistrer »), gardée dans <données>\enregistrement.json. */
  recording: { quality(): RecordingQuality; setQuality(quality: RecordingQuality): void };
}

const heading = () => t('Médias, son et attente');

/** Libellé d'un choix en tête de ligne : « écrans noirs » devient « Écrans noirs ». */
const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export type VolumeKey = 'musicVolume' | 'videoVolume' | 'launchVolume' | 'uiSoundsVolume';
type ChoiceKey = 'attractDelay' | 'attractInterval';

/**
 * Lignes de l'écran, dans l'ordre : un sous-écran revient sur sa ligne par son rang, tiré
 * d'ici (une ligne ajoutée ne décale plus les retours).
 */
export const MENU_SETTINGS_ROWS = [
  'music',
  'musicVolume',
  'videoVolume',
  'launchVolume',
  'cinema',
  'intro',
  'uiSounds',
  'uiSoundsVolume',
  'mixer',
  'notices',
  'attract',
  'nightMode',
  'game',
  'downloadQuality',
  'recordQuality',
] as const;
type Row = (typeof MENU_SETTINGS_ROWS)[number];
const row = (key: Row) => MENU_SETTINGS_ROWS.indexOf(key);

/**
 * Écran « Mode attente » (12/11/2026 : tous ses réglages au même endroit), dans l'ordre : délai,
 * table suivante, son, crédits de la table montrée, horaire (la nuit, l'attente se tait).
 */
export const ATTRACT_ROWS = ['attractDelay', 'attractInterval', 'attractSound', 'attractCredits', 'hours'] as const;
type AttractRow = (typeof ATTRACT_ROWS)[number];
const attractRow = (key: AttractRow) => ATTRACT_ROWS.indexOf(key);

/** L'entrée « Médias, son et attente » (rubrique Médias) ; les deux réglages du DMD du menu, entrées de Borne > DMD. */
export interface MenuSettingsItems {
  item: ProvidedSystemItem;
  menuDmd: ProvidedSystemItem;
  dmdColor: ProvidedSystemItem;
}

/** Nom, icône et texte d'en-tête de chaque volume : son écran ici, et sa ligne dans les réglages rapides de la roue (wheel-quick.ts). */
export function volumeTitles(key: VolumeKey): { heading: string; icon: IconName; lead: string } {
  switch (key) {
    case 'musicVolume':
      return { heading: t('Volume de la musique'), icon: 'volume', lead: t('Musique du jeu choisi pendant la navigation, avant le volume propre à chaque jeu.') };
    case 'videoVolume':
      return { heading: t('Son des vidéos du front-end'), icon: 'video', lead: t('Son de la vidéo du fronton, sinon de celle du plateau, quand le jeu n’a pas de fichier de musique ou qu’elle est coupée. 0 % : vidéos muettes.') };
    case 'launchVolume':
      return { heading: t('Volume du lancement'), icon: 'rocket', lead: t('Son joué au lancement d’une table, ou son de sa vidéo de chargement. Rien pendant la partie : VPX a la parole.') };
    case 'uiSoundsVolume':
      return { heading: t('Volume des sons de l’interface'), icon: 'sound', lead: t('Clic de solénoïde, pièce, knocker et coup de bobine, sur la sortie du son du front-end. Rien pendant la partie : VPX a la parole.') };
  }
}

/** Le détail de la ligne d'un volume, partagé avec les réglages rapides de la roue (wheel-quick.ts). */
export function volumeRowDetail(key: VolumeKey, v: MenuMediaSettings): string | undefined {
  switch (key) {
    case 'musicVolume':
      return v.music ? undefined : t('Musique coupée pour l’instant');
    case 'videoVolume':
      return t('Vidéo du fronton, sinon du plateau, quand le jeu n’a pas de fichier de musique ou qu’elle est coupée');
    case 'launchVolume':
      return t('Son de lancement du jeu, sinon son de sa vidéo de chargement');
    case 'uiSoundsVolume':
      return undefined;
  }
}

export function createMenuSettings(host: MenuSettingsHost): MenuSettingsItems {
  const s = () => host.settings();
  const set = (patch: Partial<MenuMediaSettings>) => host.save({ ...s(), ...patch });

  function gameDetail(): string {
    const mode = s().game;
    return mode === 'still'
      ? t('Première image du jeu sur les écrans que VPX n’occupe pas (Valider : changer)')
      : mode === 'animated'
        ? t('Vidéos du jeu sur les écrans que VPX n’occupe pas ; plus de travail pour la carte graphique (Valider : changer)')
        : t('Écrans que VPX n’occupe pas laissés noirs (Valider : changer)');
  }

  function actions(): Action[] {
    const v = s();
    const rows: Record<Row, Action | undefined> = {
      music: {
        label: v.music ? t('Musique des jeux : jouée') : t('Musique des jeux : coupée'),
        detail: v.music ? t('Musique du jeu choisi pendant la navigation (Valider : couper)') : t('Borne silencieuse dans le front-end (Valider : jouer la musique de chaque jeu)'),
        icon: 'music',
        run: () => set({ music: !v.music }),
      },
      musicVolume: {
        label: t('Volume de la musique : {volume}', { volume: volumeLabel(v.musicVolume) }),
        detail: volumeRowDetail('musicVolume', v),
        icon: volumeTitles('musicVolume').icon,
        ...openVolumeRow('musicVolume'),
      },
      videoVolume: {
        label: t('Son des vidéos du front-end : {volume}', { volume: volumeLabel(v.videoVolume) }),
        detail: volumeRowDetail('videoVolume', v),
        icon: volumeTitles('videoVolume').icon,
        ...openVolumeRow('videoVolume'),
      },
      launchVolume: {
        label: t('Volume du lancement : {volume}', { volume: volumeLabel(v.launchVolume) }),
        detail: volumeRowDetail('launchVolume', v),
        icon: volumeTitles('launchVolume').icon,
        ...openVolumeRow('launchVolume'),
      },
      cinema: {
        label: v.cinema ? t('Lancement en cinéma : joué') : t('Lancement en cinéma : coupé'),
        detail: v.cinema
          ? t('Au lancement, le logo du jeu s’envole du plateau vers le fronton, le DMD charge, un coup de bobine quand VPX prend la main ; VPX n’attend jamais (Valider : couper)')
          : t('Le chargement seul, sans logo ni coup de bobine (Valider : jouer le lancement en cinéma)'),
        icon: 'plunger',
        run: () => {
          set({ cinema: !v.cinema });
          // Rétabli : le coup de bobine se fait entendre (s'il est permis : sons de l'interface joués).
          if (!v.cinema) host.preview('coil');
        },
      },
      intro: {
        label: t('Ouverture au démarrage : {summary}', { summary: host.intro.summary() }),
        detail: t('Une animation sur chaque écran, gardée sur sa dernière image jusqu’au premier bouton ; tes images, vidéos et musique de fond (Valider : régler)'),
        icon: 'play',
        // L'écran de l'ouverture se construit sans effet (intro-menu.ts) ; `introBack` stable, comme son écran.
        opens: host.intro.screen,
        run: () => host.intro.open(introBack),
      },
      uiSounds: {
        label: v.uiSounds ? t('Sons de l’interface : joués') : t('Sons de l’interface : coupés'),
        detail: v.uiSounds
          ? t('Clic de solénoïde au changement de table, pièce au lancement, knocker sur un record, coup de bobine au lancement en cinéma ; rien pendant la partie (Valider : couper)')
          : t('Aucun bruit de flipper dans le front-end (Valider : les jouer)'),
        icon: 'flipper',
        run: () => {
          set({ uiSounds: !v.uiSounds });
          host.preview('solenoid');
        },
      },
      uiSoundsVolume: {
        label: t('Volume des sons de l’interface : {volume}', { volume: volumeLabel(v.uiSoundsVolume) }),
        detail: v.uiSounds ? undefined : t('Sons de l’interface coupés pour l’instant'),
        icon: 'sound',
        ...openVolumeRow('uiSoundsVolume'),
      },
      notices: {
        label: v.notices === 'all' ? t('Notifications du front-end : affichées') : v.notices === 'count' ? t('Notifications du front-end : compteur seul') : t('Notifications du front-end : coupées'),
        detail:
          v.notices === 'all'
            ? t('Nombre d’amis en ligne et un message discret, sur chaque écran, quand un ami se connecte, une demande arrive, un téléchargement finit ; pendant une partie, seulement une invitation, un ami qui se connecte et la partie entre amis (Valider : compteur seul)')
            : v.notices === 'count'
              ? t('Le nombre d’amis en ligne ; seulement les nouvelles d’une partie entre amis (Valider : rien)')
              : t('Ni compteur ni message, sauf les nouvelles d’une partie entre amis ; la pastille des téléchargements reste (Valider : tout afficher)'),
        icon: 'bell',
        run: () => set({ notices: NOTICES_MODES[(NOTICES_MODES.indexOf(v.notices) + 1) % NOTICES_MODES.length]! }),
      },
      attract: {
        label: t('Mode attente : {delay}', { delay: attractDelayLabel(v.attractDelay) }),
        detail: t('{summary} (Valider : régler)', { summary: attractSummary() }),
        icon: 'attract',
        ...opening(show, buildAttract, () => 0),
      },
      mixer: host.mixer
        ? {
            label: t('Mixeur des sorties : {summary}', { summary: host.mixer.summary() }),
            detail: t('Un volume par sortie audio de la borne, réglé dans Windows à l’ouverture de Cyber Pinball et rendu à sa fermeture ; écoute et test en direct (Valider : régler)'),
            icon: 'spectrum',
            opens: host.mixer.screen,
            run: () => host.mixer!.open(mixerBack),
          }
        : undefined,
      nightMode: {
        label: t('Mode nuit : {summary}', { summary: host.nightMode.summary() }),
        detail: t('Baisse les écrans, le son, les LED et les toys pour jouer sans déranger (Valider : régler)'),
        icon: 'moon',
        opens: host.nightMode.screen,
        run: () => host.nightMode.open(nightBack),
      },
      game: { label: t('Médias pendant la partie : {mode}', { mode: GAME_MEDIA_LABELS[v.game] }), detail: gameDetail(), icon: 'film', run: () => set({ game: nextGameMediaMode(v.game) }) },
      downloadQuality: {
        label: t('Qualité téléchargée (VPinMediaDB) : {quality}', { quality: MEDIADB_QUALITY_LABELS[v.downloadQuality] }),
        icon: 'quality',
        detail:
          v.downloadQuality === 'auto'
            ? t('4k si l’écran du plateau dépasse {pixels} points, 1k sinon ; seule l’image du plateau existe en 4k (Valider : changer)', { pixels: formatNumber(MEDIADB_4K_ABOVE) })
            : v.downloadQuality === '4k'
              ? t('Image du plateau en 4k, environ 4 fois plus lourde (Valider : changer)')
              : t('Image du plateau en 1k, la plus légère (Valider : changer)'),
        run: () => set({ downloadQuality: MEDIADB_QUALITY_SETTINGS[(MEDIADB_QUALITY_SETTINGS.indexOf(v.downloadQuality) + 1) % MEDIADB_QUALITY_SETTINGS.length]! }),
      },
      recordQuality: (() => {
        const q = host.recording.quality();
        const size = RECORDING_QUALITY_SIZES[q];
        return {
          label: t('Qualité des parties enregistrées : {quality}', { quality: RECORDING_QUALITY_LABELS[q] }),
          detail: t('Vidéo du plateau filmée par « Jouer et enregistrer » pour la roue : {width} × {height} au plus, jamais au-delà de l’écran (Valider : changer)', { width: formatNumber(size.short), height: formatNumber(size.long) }),
          icon: 'record',
          // Basculé sur place, comme la qualité téléchargée : l'hôte redessine l'écran.
          run: () => host.recording.setQuality(RECORDING_QUALITIES[(RECORDING_QUALITIES.indexOf(q) + 1) % RECORDING_QUALITIES.length]!),
        } satisfies Action;
      })(),
    };
    return MENU_SETTINGS_ROWS.map((key) => rows[key]).filter((a): a is Action => a !== undefined);
  }

  // ---------- Mode attente ----------

  /** « une table toutes les 20 s · son coupé · crédits affichés · horaire activé » : la ligne de l'écran principal. */
  function attractSummary(): string {
    const v = s();
    if (!v.attractDelay) return t('Désactivé : la borne reste sur le front-end');
    return [
      t('une table toutes les {duration}', { duration: durationLabel(v.attractInterval) }),
      v.attractSound === 'reduced' ? t('son réduit') : t('son coupé'),
      v.attractCredits ? t('crédits affichés') : t('crédits masqués'),
      ...(v.hours.on ? [t('horaire activé')] : []),
    ].join(' · ');
  }

  function attractActions(): Action[] {
    const v = s();
    const rows: Record<AttractRow, Action> = {
      attractDelay: {
        label: t('Mode attente : {delay}', { delay: attractDelayLabel(v.attractDelay) }),
        detail: t('Tables tirées au hasard avec leurs médias ; n’importe quel bouton revient au front-end'),
        icon: 'attract',
        ...openChoiceRow('attractDelay'),
      },
      attractInterval: {
        label: t('Table suivante en attente : toutes les {duration}', { duration: durationLabel(v.attractInterval) }),
        icon: 'shuffle',
        ...openChoiceRow('attractInterval'),
      },
      attractSound: {
        label: v.attractSound === 'reduced' ? t('Son en attente : réduit') : t('Son en attente : coupé'),
        detail: v.attractSound === 'reduced' ? t('Musique et vidéos à 30 % de leur volume (Valider : couper)') : t('Rien ne joue en attente (Valider : son réduit)'),
        icon: 'volume-low',
        run: () => set({ attractSound: v.attractSound === 'reduced' ? 'muted' : 'reduced' }),
      },
      attractCredits: {
        label: v.attractCredits ? t('Crédits de la table : affichés') : t('Crédits de la table : masqués'),
        detail: v.attractCredits ? t('Une ligne discrète en bas : table, fronton, couleurs du DMD (Valider : masquer)') : t('Rien sous le logo de la table montrée (Valider : afficher)'),
        icon: 'credits',
        run: () => set({ attractCredits: !v.attractCredits }),
      },
      hours: {
        label: t('Horaire de la borne : {summary}', { summary: arcadeHoursSummary(v.hours) }),
        detail:
          v.hours.on && v.attractDelay === 0
            ? t('Mode attente réglé sur « jamais » : pas de voile la nuit ; l’arrêt attend {minutes} min sans bouton (Valider : régler)', { minutes: 5 })
            : t('Attente muette et écrans assombris la nuit, arrêt automatique (Valider : régler)'),
        icon: 'clock',
        ...opening(show, buildHours, () => 0),
      },
    };
    return ATTRACT_ROWS.map((key) => rows[key]);
  }

  /** L'écran « Mode attente », toujours la même construction : la recherche du Menu système la parcourt (Action.opens). */
  function buildAttract(): Built {
    return {
      heading: t('Mode attente'),
      icon: 'attract',
      lead: t('Quand personne ne joue, la borne présente ses tables au hasard. N’importe quel bouton revient au front-end.'),
      sections: [],
      actions: [...attractActions(), { label: t('Retour'), icon: 'back', run: () => open(row('attract')) }],
      back: () => open(row('attract')),
    };
  }

  function openAttract(at = 0): void {
    host.library.openCustom(buildAttract, at);
  }

  /** back de l ouverture au démarrage et du mode nuit : toujours le même, pour que leur écran se reconnaisse. */
  const introBack = () => open(row('intro'));
  const nightBack = () => open(row('nightMode'));
  const mixerBack = () => open(row('mixer'));
  const show = (build: () => Built, at?: number) => host.library.openCustom(build, at);

  function build(): Built {
    const output = host.output();
    return {
      heading: heading(),
      icon: 'music',
      lead: t('Sortie du son : {output}. Volume propre à un jeu : sa fiche, « Médias du jeu ». Le DMD du front-end et sa couleur : Ma borne > DMD et LED.', {
        output: output ?? t('sortie par défaut de Windows (aucune sortie affectée au fronton par l’assistant)'),
      }),
      sections: [],
      actions: [...actions(), { label: t('Retour'), icon: 'back', run: () => host.library.openSystem() }],
      back: () => host.library.openSystem(),
    };
  }

  function open(at = 0): void {
    host.library.openCustom(build, at);
  }

  /** La liste des volumes d'une ligne, toujours la même construction (Action.opens). */
  const volumeScreens = new Map<VolumeKey, () => Built>();
  function volumeScreen(key: VolumeKey): () => Built {
    const known = volumeScreens.get(key);
    if (known) return known;
    const back = row(key);
    const built = (): Built => ({
      ...volumeTitles(key),
      sections: [],
      actions: [
        ...VOLUME_CHOICES.map((value) => ({
          label: volumeLabel(value),
          detail: value === s()[key] ? t('choix actuel') : undefined,
          tone: value === s()[key] ? ('ok' as const) : undefined,
          run: () => {
            set({ [key]: value });
            if (key === 'uiSoundsVolume') host.preview('coin');
            open(back);
          },
        })),
        { label: t('Retour'), run: () => open(back) },
      ],
      back: () => open(back),
    });
    volumeScreens.set(key, built);
    return built;
  }
  const volumeAt = (key: VolumeKey) => Math.max(0, VOLUME_CHOICES.indexOf(nearestChoice(VOLUME_CHOICES, s()[key])));
  const openVolumeRow = (key: VolumeKey) => opening(show, volumeScreen(key), () => volumeAt(key));

  function choiceTitles(key: ChoiceKey): { heading: string; icon: IconName; lead: string } {
    return key === 'attractDelay'
      ? { heading: t('Mode attente'), icon: 'attract', lead: t('Après ce temps sans bouton sur l’écran des tables, la borne présente des tables au hasard. Le premier bouton revient au front-end, sans rien lancer.') }
      : { heading: t('Table suivante en attente'), icon: 'shuffle', lead: t('Temps passé sur chaque table tirée au hasard.') };
  }

  const CHOICES: Record<ChoiceKey, { values: readonly number[]; label: (value: number) => string }> = {
    attractDelay: { values: ATTRACT_DELAY_CHOICES, label: (x) => (x ? t('Après {duration} sans bouton', { duration: durationLabel(x) }) : t('Jamais')) },
    attractInterval: { values: ATTRACT_INTERVAL_CHOICES, label: (x) => t('Toutes les {duration}', { duration: durationLabel(x) }) },
  };

  /** La liste des valeurs d'un réglage du mode attente, toujours la même construction (Action.opens). */
  const choiceScreens = new Map<ChoiceKey, () => Built>();
  function choiceScreen(key: ChoiceKey): () => Built {
    const known = choiceScreens.get(key);
    if (known) return known;
    const back = attractRow(key);
    const { values, label } = CHOICES[key];
    const built = (): Built => ({
      ...choiceTitles(key),
      sections: [],
      actions: [
        ...values.map((value) => ({
          label: label(value),
          detail: value === s()[key] ? t('choix actuel') : undefined,
          tone: value === s()[key] ? ('ok' as const) : undefined,
          run: () => {
            set({ [key]: value });
            openAttract(back);
          },
        })),
        { label: t('Retour'), run: () => openAttract(back) },
      ],
      back: () => openAttract(back),
    });
    choiceScreens.set(key, built);
    return built;
  }
  const choiceAt = (key: ChoiceKey) => Math.max(0, CHOICES[key].values.indexOf(nearestChoice(CHOICES[key].values, s()[key])));
  const openChoiceRow = (key: ChoiceKey) => opening(show, choiceScreen(key), () => choiceAt(key));

  // ---------- Couleur du DMD ----------

  /**
   * Préréglages, puis la couleur libre. Le DMD du menu montre la marque dans le menu système
   * (aucune table) : la couleur choisie s'y voit dès le retour sur la ligne.
   */
  const dmdCurrent = () => s().dmdColor;
  const dmdIsTable = () => dmdCurrent() === DMD_TABLE_COLOR;
  const dmdIsFree = () => !dmdIsTable() && !dmdColorPreset(dmdCurrent());
  const dmdColorAt = () => (dmdIsTable() ? DMD_COLOR_PRESETS.length : dmdIsFree() ? DMD_COLOR_PRESETS.length + 1 : Math.max(0, DMD_COLOR_PRESETS.findIndex((p) => p.hex === dmdCurrent())));

  function openDmdColor(at?: number): void {
    host.library.openCustom(buildDmdColor, at ?? dmdColorAt());
  }

  /** L'écran de la couleur du DMD, toujours la même construction : la recherche du Menu système la parcourt. */
  function buildDmdColor(): Built {
    // Retour à la rubrique Borne > DMD, sur la ligne « Couleur du DMD ».
    const done = () => host.library.openSystem();
    const current = dmdCurrent;
    const table = dmdIsTable;
    const free = dmdIsFree;
    return (
      {
        heading: t('Couleur du DMD'),
        icon: 'palette',
        lead: t('Couleur des points du DMD du front-end et des DMD que Cyber Pinball dessine pour un jeu sans média. Le DMD de VPX, en partie, garde la couleur de la table.'),
        sections: [],
        actions: [
          ...DMD_COLOR_PRESETS.map((preset) => ({
            label: preset.label,
            detail: preset.hex === current() ? t('{detail} · choix actuel', { detail: preset.detail }) : preset.detail,
            tone: preset.hex === current() ? ('ok' as const) : undefined,
            run: () => {
              set({ dmdColor: preset.hex });
              done();
            },
          })),
          {
            label: t('Couleur de la table'),
            detail: table()
              ? t('Les points prennent la couleur du fronton de chaque table, plus vive que celle du front-end ; vert signal pour une table sans couleur · choix actuel')
              : t('Les points prennent la couleur du fronton de chaque table, plus vive que celle du front-end ; vert signal pour une table sans couleur'),
            tone: table() ? ('ok' as const) : undefined,
            run: () => {
              set({ dmdColor: DMD_TABLE_COLOR });
              done();
            },
          },
          {
            label: free() ? t('Couleur libre : {hex}', { hex: current().toUpperCase() }) : t('Couleur libre…'),
            detail: free() ? t('Choix actuel · Valider : en écrire une autre') : t('Une couleur écrite en hexadécimal, comme #8BE23A'),
            tone: free() ? ('ok' as const) : undefined,
            icon: 'edit',
            opens: false as const, // saisie au clavier à l'écran : rien à y chercher
            run: () => openFreeDmdColor(),
          },
          { label: t('Retour'), icon: 'back', run: done },
        ],
        back: done,
      }
    );
  }

  /** Couleur libre, au clavier à l'écran ; une couleur trop sombre pour l'afficheur est refusée. */
  function openFreeDmdColor(error?: string): void {
    // Après les préréglages et « Couleur de la table ».
    const at = DMD_COLOR_PRESETS.length + 1;
    host.library.openPrompt(
      t('Couleur libre du DMD'),
      t('Couleur (hexadécimal)'),
      (s().dmdColor === DMD_TABLE_COLOR ? DMD_COLOR_PRESETS[0]!.hex : s().dmdColor).toUpperCase(),
      (value) => {
        if (!value?.trim()) return openDmdColor(at);
        const color = parseDmdColor(value);
        if (!color) return openFreeDmdColor(t('« {value} » n’est pas une couleur : six chiffres hexadécimaux (0 à 9, A à F), comme #8BE23A.', { value }));
        if (!dmdColorReadable(color)) return openFreeDmdColor(t('{hex} est trop sombre : les points ne se verraient pas sur le noir de l’afficheur.', { hex: color.toUpperCase() }));
        set({ dmdColor: color });
        host.library.openSystem();
      },
      error ?? t('Six chiffres hexadécimaux, rouge puis vert puis bleu : #8BE23A est le vert signal, #FF8A1F l’orange plasma.'),
    );
  }

  // ---------- Horaire de la borne ----------

  const HOURS_ROWS = ['on', 'nightFrom', 'nightTo', 'nightDim', 'stopAt', 'stopBy'] as const;
  type HoursRow = (typeof HOURS_ROWS)[number];
  type HourKey = 'nightFrom' | 'nightTo' | 'stopAt';
  const h = () => s().hours;
  const setHours = (patch: Partial<ArcadeHoursSettings>) => set({ hours: { ...h(), ...patch } });

  /** Ce que dit le bloc « Réveil depuis la veille » : lu dans Windows, rien n'y est écrit. */
  function wakeRows(): SectionRow[] {
    const v = h();
    const devices = host.wakeDevices();
    const allowed =
      devices === undefined
        ? t('Recherche des périphériques autorisés…')
        : devices === null
          ? t('Liste des périphériques indisponible')
          : devices.length
            ? t('Périphériques autorisés par Windows : {devices}', { devices: devices.join(', ') })
            : t('Aucun périphérique autorisé détecté');
    return [
      ...(v.stopBy === 'shutdown' ? [{ text: t('Après extinction, rallume la borne avec le bouton d’alimentation du PC. Les autorisations ci-dessous concernent uniquement la veille.') }] : []),
      { text: t('Bouton d’alimentation du PC') },
      { text: allowed, tone: devices === null ? ('warning' as const) : undefined },
      { text: t('Informations lues dans Windows ; aucun réglage modifié ici.'), tone: 'quiet' as const },
    ];
  }

  function hoursActions(): Action[] {
    const v = h();
    const outside = !stopInNight(v);
    const rows: Record<HoursRow, Action> = {
      on: {
        label: v.on ? t('Horaire de la borne : activé') : t('Horaire de la borne : désactivé'),
        detail: v.on ? t('Règle l’attente la nuit et l’arrêt automatique (Valider : désactiver)') : t('Réglages conservés ; aucun effet tant que l’horaire est désactivé (Valider : activer)'),
        icon: 'auto',
        run: () => setHours({ on: !v.on }),
      },
      nightFrom: { label: t('Début de la nuit : {hour}', { hour: hourLabel(v.nightFrom) }), icon: 'attract', ...openHourRow('nightFrom') },
      nightTo: { label: t('Fin de la nuit : {hour}', { hour: hourLabel(v.nightTo) }), icon: 'sun', ...openHourRow('nightTo') },
      nightDim: {
        label: t('Écrans pendant l’attente nocturne : {dim}', { dim: nightDimLabel(v.nightDim) }),
        detail: t('L’attente est muette la nuit, quel que soit ce choix'),
        icon: 'bulb',
        ...opening(show, buildNightDim),
      },
      stopAt: {
        label: v.stopAt === null ? t('Arrêt automatique : jamais') : t('Arrêt automatique : {hour}', { hour: hourLabel(v.stopAt) }),
        detail:
          v.stopAt === null
            ? undefined
            : outside
              ? t('Hors de la nuit ({from}–{to}) : arrêt à cette heure si la borne est libre, sinon dans l’heure qui suit', { from: hourLabel(v.nightFrom), to: hourLabel(v.nightTo) })
              : t('30 s de préavis ; si une partie est en cours, arrêt reporté jusqu’à ce que la borne soit libre, avant {hour}', { hour: hourLabel(v.nightTo) }),
        tone: outside ? 'warning' : undefined,
        icon: 'clock',
        ...openHourRow('stopAt'),
      },
      stopBy: {
        label: t('Mode d’arrêt : {action}', { action: stopActionLabel(v.stopBy) }),
        detail:
          v.stopBy === 'sleep' && !host.sleepAllowed()
            ? t('Ce PC n’a que la veille moderne : la borne ne pourra pas se mettre en veille (Valider : extinction)')
            : v.stopAt === null
              ? t('Utilisé si une heure d’arrêt est choisie (Valider : changer)')
              : v.stopBy === 'sleep'
                ? t('Le front-end revient au réveil (Valider : extinction)')
                : t('Cyber Pinball se ferme, puis Windows éteint le PC (Valider : mise en veille)'),
        tone: v.stopBy === 'sleep' && !host.sleepAllowed() ? 'warning' : undefined,
        icon: v.stopBy === 'sleep' ? 'moon' : 'power',
        run: () => setHours({ stopBy: v.stopBy === 'sleep' ? 'shutdown' : 'sleep' }),
      },
    };
    return HOURS_ROWS.map((key) => rows[key]);
  }

  /** L'écran « Horaire de la borne », toujours la même construction (Action.opens). */
  function buildHours(): Built {
    return {
      heading: t('Horaire de la borne'),
      icon: 'clock',
      lead: t('La nuit, l’attente devient muette et les écrans peuvent s’assombrir. Un arrêt automatique laisse 30 s pour garder la borne allumée.'),
      sections: [{ title: t('Réveil depuis la veille'), rows: wakeRows() }],
      actions: [...hoursActions(), { label: t('Retour'), icon: 'back', run: () => openAttract(attractRow('hours')) }],
      back: () => openAttract(attractRow('hours')),
    };
  }

  function openHours(at = 0): void {
    host.library.openCustom(buildHours, at);
  }

  function hourTitles(key: HourKey): { heading: string; icon: IconName; lead: string } {
    switch (key) {
      case 'nightFrom':
        return { heading: t('Début de la nuit'), icon: 'attract', lead: t('À partir de cette heure, la borne en attente baisse ses écrans et se tait.') };
      case 'nightTo':
        return { heading: t('Fin de la nuit'), icon: 'sun', lead: t('À cette heure, les écrans retrouvent leur lumière ; un arrêt retenu par une partie n’est plus fait.') };
      case 'stopAt':
        return {
          heading: t('Arrêt automatique'),
          icon: 'clock',
          lead: t('Heure à laquelle la borne s’arrête, si personne ne joue. Une partie en cours la retient : elle s’arrête dès que la borne est libre, jusqu’à la fin de la nuit.'),
        };
    }
  }

  const hourValues = (key: HourKey): (number | null)[] => (key === 'stopAt' ? [null, ...HOUR_CHOICES] : [...HOUR_CHOICES]);
  const hourAt = (key: HourKey) => {
    const now = h()[key];
    return Math.max(0, now === null ? 0 : hourValues(key).indexOf(nearestChoice(HOUR_CHOICES, now)));
  };

  /** La liste des heures d'une ligne, toujours la même construction (Action.opens). */
  const hourScreens = new Map<HourKey, () => Built>();
  function hourScreen(key: HourKey): () => Built {
    const known = hourScreens.get(key);
    if (known) return known;
    const back = HOURS_ROWS.indexOf(key);
    const values = hourValues(key);
    const built = (): Built => (
      {
        ...hourTitles(key),
        sections: [],
        actions: [
          ...values.map((value) => {
            const v = h();
            const current = value === v[key];
            // Début et fin de la nuit égaux : pas de nuit du tout. Refusé, plutôt qu'une nuit de 24 h inventée.
            const clash = (key === 'nightFrom' && value === v.nightTo) || (key === 'nightTo' && value === v.nightFrom);
            const outside = key === 'stopAt' && value !== null && !stopInNight({ ...v, stopAt: value });
            return {
              label: value === null ? t('Jamais') : hourLabel(value),
              detail: current
                ? t('choix actuel')
                : clash
                  ? key === 'nightFrom'
                    ? t('Heure de la fin de la nuit : choisis deux heures différentes')
                    : t('Heure du début de la nuit : choisis deux heures différentes')
                  : outside
                    ? t('hors de la nuit')
                    : undefined,
              tone: current ? ('ok' as const) : clash ? ('quiet' as const) : undefined,
              run: () => {
                if (clash) return;
                setHours({ [key]: value });
                openHours(back);
              },
            };
          }),
          { label: t('Retour'), run: () => openHours(back) },
        ],
        back: () => openHours(back),
      }
    );
    hourScreens.set(key, built);
    return built;
  }
  const openHourRow = (key: HourKey) => opening(show, hourScreen(key), () => hourAt(key));

  /** L'écran des écrans pendant l'attente nocturne, toujours la même construction (Action.opens). */
  function buildNightDim(): Built {
    const back = HOURS_ROWS.indexOf('nightDim');
    return (
      {
        heading: t('Écrans pendant l’attente nocturne'),
        icon: 'bulb',
        lead: t('Voile noir posé sur chaque écran la nuit, quand la borne est en attente. Il descend lentement et se lève au premier bouton. Écrans noirs : les vidéos s’arrêtent dessous.'),
        sections: [],
        actions: [
          ...NIGHT_DIM_CHOICES.map((value) => ({
            label: capitalized(nightDimLabel(value)),
            detail: value === h().nightDim ? t('choix actuel') : undefined,
            tone: value === h().nightDim ? ('ok' as const) : undefined,
            run: () => {
              setHours({ nightDim: value });
              openHours(back);
            },
          })),
          { label: t('Retour'), run: () => openHours(back) },
        ],
        back: () => openHours(back),
      }
    );
  }

  const item: ProvidedSystemItem = {
    get detail() {
      const v = s();
      const params = { delay: attractDelayLabel(v.attractDelay), mode: GAME_MEDIA_LABELS[v.game] };
      return v.music
        ? t('Musique jouée ({volume} %) · attente : {delay} · médias pendant la partie : {mode}', { ...params, volume: v.musicVolume })
        : t('Musique coupée · attente : {delay} · médias pendant la partie : {mode}', params);
    },
    screen: build,
    run: () => open(),
  };

  // ---------- Rubrique Borne > DMD ----------

  // Basculé sur place, comme « Recopie sur le playfield » : le menu système se redessine, le curseur reste dessus.
  const menuDmd: ProvidedSystemItem = {
    get label() {
      return t('DMD du front-end : {mode}', { mode: MENU_DMD_LABELS[s().dmd] });
    },
    get detail() {
      return s().dmd === 'live'
        ? t('Cyber Pinball dessine l’afficheur en continu : titre, records, PRESS START, horloge, crédits (Valider : média seul)')
        : t('Le média DMD du jeu, sinon son titre qui défile (Valider : DMD vivant)');
    },
    run: () => {
      set({ dmd: s().dmd === 'live' ? 'classic' : 'live' });
      host.library.openSystem();
    },
  };
  const dmdColor: ProvidedSystemItem = {
    get label() {
      return t('Couleur du DMD : {color}', { color: dmdColorLabel(s().dmdColor) });
    },
    detail: t('Les points de l’afficheur que Cyber Pinball dessine : DMD du front-end, DMD d’un jeu sans média ; pas celui de VPX en partie (Valider : choisir)'),
    screen: buildDmdColor,
    run: () => openDmdColor(),
  };
  return { item, menuDmd, dmdColor };
}
