// Les restrictions du profil Enfant en cours (packages/core/src/profile-child.ts décide) : ce que le
// maître a réglé pour lui, relu à chaque changement de joueur, et le PIN du profil principal donné « pour cette
// fois ». Sans Electron : se teste tel quel.
//
// Un Invité (mode invité) a les limites d'un Enfant sans liste blanche : toutes les tables, comme le
// mode invité d'avant, et réseau, juke-box et applications fermés. Interrupteur des profils éteint,
// rien d'un Enfant n'existe : le mode invité se comporte exactement comme avant.

import {
  childFeatureOpen,
  childRefusalReason,
  childStillOpen,
  childTableAllowed,
  loadChildSettings,
  normalizeChildSettings,
  saveChildSettings,
  type ChildFeature,
  type ChildSettings,
} from '@cyberpinball/core';
import type { PlayerServices } from './profiles';

export interface ChildHost {
  dataDir: string;
  player: Pick<PlayerServices, 'enabled' | 'profile' | 'value'>;
  /** Les collections et leurs tables, comme le contrôle parental les voit. */
  groups(): readonly { id: string; tables: readonly { id: string }[] }[];
  /** Les limites de l'invité s'appliquent (mode invité activé, ou profil restreint). */
  guestActive(): boolean;
  /** Le nom donné au maître dans les refus : « Max », ou « Le maître ». */
  masterName(): string;
  now?(): number;
}

export type ChildPolicy = ReturnType<typeof createChildPolicy>;

/** Les médaillons de la roue que le réglage du maître peut fermer, et la fonction qui les ferme. */
const LEAD_FEATURE: Readonly<Record<string, ChildFeature | undefined>> = { jukebox: 'jukebox', applications: 'edge', community: 'friends' };

export function createChildPolicy(host: ChildHost) {
  let settings = normalizeChildSettings(undefined);
  /** Le PIN du profil principal a ouvert ce qui est fermé, jusqu'au changement de joueur ou à l'inactivité. */
  let opened: { touched: number } | undefined;
  const now = () => host.now?.() ?? Date.now();

  const load = () => {
    opened = undefined;
    settings = host.player.enabled && host.player.profile().type === 'enfant' ? loadChildSettings(host.dataDir, host.player.profile().id) : normalizeChildSettings(undefined);
  };
  host.player.value('restrictions-enfant', load);

  /** Le profil qui joue est un Enfant (interrupteur mis). */
  const child = (): boolean => host.player.enabled && host.player.profile().type === 'enfant';

  function expire(): void {
    if (opened && now() - opened.touched >= settings.idleMinutes * 60_000) opened = undefined;
  }

  const self = {
    child,
    settings: (): ChildSettings => settings,
    /** Le PIN du profil principal est donné pour cette fois. */
    opened(): boolean {
      expire();
      return Boolean(opened);
    },
    /** « Ouvrir avec le PIN du profil principal » : jusqu'au changement de joueur. */
    openOnce(): void {
      opened = { touched: now() };
    },
    /** Quelqu'un touche la borne : le délai d'inactivité repart. */
    touch(): void {
      expire();
      if (opened) opened.touched = now();
    },
    /** Au changement de joueur (et à la relance du contrôle) : tout se referme. */
    relock(): boolean {
      const was = Boolean(opened);
      opened = undefined;
      return was;
    },
    /** La table est dans la liste blanche (ou rien ne la restreint). Jamais une table hors liste ne s'affiche, ne se cherche ni ne montre ses médias. */
    tableAllowed(id: string): boolean {
      if (!child()) return true;
      expire();
      return Boolean(opened) || childTableAllowed(settings, id, host.groups());
    },
    /** Cette fonction est ouverte à qui joue : tout le monde hors limites de l'invité ; sinon le réglage du maître. */
    feature(feature: ChildFeature): boolean {
      if (!host.guestActive()) return true;
      if (!child()) return false;
      expire();
      return childFeatureOpen(settings, feature, Boolean(opened));
    },
    /**
     * Cette fonction est fermée à qui joue : l'Invité (mode invité) la ferme toujours ; un Enfant, selon le
     * réglage du maître (« Réseau », Juke-box, applications) ; le PIN donné « pour cette fois » l'ouvre.
     */
    shut(feature: ChildFeature): boolean {
      return host.guestActive() && !(child() && self.feature(feature));
    },
    /** Niveau et XP des parties : locaux, donc ouverts à un Enfant quel que soit son réseau ; fermés à l'Invité. */
    levelsShut(): boolean {
      return host.guestActive() && !child();
    },
    /**
     * Un médaillon de la roue que le réglage ferme à l'Enfant (`enabled` : la borne le met dans la roue) :
     * la fonction qui le ferme. Il reste dans la roue, grisé, avec un cadenas ; Valider dit pourquoi.
     */
    leadShut(lead: string, enabled: boolean): ChildFeature | undefined {
      const feature = LEAD_FEATURE[lead];
      return feature && enabled && child() && !self.feature(feature) ? feature : undefined;
    },
    /** Pourquoi c'est fermé, et ce qui reste ouvert (écran de refus). */
    refusal(feature: ChildFeature | 'system'): { reason: string; open: string[]; canAsk: boolean } {
      return {
        reason: childRefusalReason(settings, feature, host.masterName()),
        open: childStillOpen(settings),
        // Le Menu système ne s'ouvre jamais à un Enfant, même avec le PIN.
        canAsk: feature !== 'system',
      };
    },
    /** Écriture par le maître : le profil réglé, celui qui joue ou non. */
    save(profileId: string, next: ChildSettings): void {
      saveChildSettings(host.dataDir, profileId, next);
      if (host.player.profile().id === profileId) load();
    },
    read: (profileId: string): ChildSettings => loadChildSettings(host.dataDir, profileId),
  };
  return self;
}
