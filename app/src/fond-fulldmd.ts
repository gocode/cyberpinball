// Fond FullDMD de Cyber Pinball (packages/core/src/fulldmdbackdrop.ts) : la ligne de Menu système >
// Borne > DMD, et ce que l'écran du DMD reçoit pour le dessiner (app/renderer/fond-fulldmd.js).
// frontend.ts ne fait que le brancher : il dit ce que montre l'écran du DMD (FullDMD, média de la
// table, réglage des points en cours) et donne la couleur mesurée de la table.

import {
  FULLDMD_BACKDROP_LABELS,
  FULLDMD_BACKDROP_MODES,
  backdropPalette,
  backdropWorld,
  fullDmdBackdropShown,
  t,
  type FullDmdBackdropCase,
  type FullDmdWorld,
  type MenuMediaSettings,
} from '@cyberpinball/core';
import type { ProvidedSystemItem } from './library';

/**
 * Ce que reçoit l'écran du DMD pour dessiner le fond : le monde de la table, ses couleurs (au plus
 * trois), et pour l'en-tête son nom, fabricant · année et son logo (absents pour une table verrouillée).
 */
export interface FullDmdBackdropView {
  world: FullDmdWorld;
  colors: string[];
  /** Identité de la table : le fond se réveille quand elle change. */
  key: string;
  title?: string;
  maker?: string;
  wheel?: string;
}

/** La table montrée, telle que le fond la présente. */
export interface FullDmdBackdropTable {
  file: string;
  title: string;
  manufacturer?: string;
  year?: string | number;
  /** Adresse du logo de la roue. */
  wheel?: string;
  /** Verrouillée (contrôle parental, profil) : ni nom ni logo. */
  locked?: boolean;
}

export interface FullDmdBackdropHost {
  settings(): MenuMediaSettings;
  /** Enregistre et applique (état renvoyé aux fenêtres). */
  save(next: MenuMediaSettings): void;
  /** Revient au menu système, le curseur sur la ligne. */
  openSystem(): void;
  /** Couleur mesurée de la table montrée (table-tint.ts) ; undefined : rien de mesuré. */
  tint(): { color?: string; leds?: readonly string[] } | undefined;
  /** Thèmes VPS de la table (base déjà téléchargée, sans réseau) ; vide si elle n'est pas reconnue. */
  themes(file: string): readonly string[];
}

export interface FullDmdBackdrop {
  /** Ligne « Fond du FullDMD » de Borne > DMD : Valider passe au choix suivant. */
  item: ProvidedSystemItem;
  /** Le fond à dessiner pour ce que montre l'écran du DMD ; undefined : pas de fond. */
  view(c: FullDmdBackdropCase, table: FullDmdBackdropTable): FullDmdBackdropView | undefined;
  /** Le fond peut servir : la couleur de la table doit alors être mesurée. */
  used(): boolean;
}

export function createFullDmdBackdrop(host: FullDmdBackdropHost): FullDmdBackdrop {
  const mode = () => host.settings().fullDmdBackdrop;
  const item: ProvidedSystemItem = {
    get label() {
      return t('Fond du FullDMD : {mode}', { mode: FULLDMD_BACKDROP_LABELS[mode()] });
    },
    get detail() {
      switch (mode()) {
        case 'missing':
          return t('Une table sans vidéo ni image FullDMD reçoit un fond animé dans ses couleurs, autour des points (Valider : toutes les tables)');
        case 'always':
          return t('Le fond animé remplace aussi la vidéo ou l’image FullDMD des tables qui en ont une (Valider : aucun)');
        case 'off':
          return t('Autour des points : le média FullDMD de la table, sinon du noir (Valider : tables sans média FullDMD)');
      }
    },
    run: () => {
      const at = FULLDMD_BACKDROP_MODES.indexOf(mode());
      host.save({ ...host.settings(), fullDmdBackdrop: FULLDMD_BACKDROP_MODES[(at + 1) % FULLDMD_BACKDROP_MODES.length]! });
      host.openSystem();
    },
  };
  // Monde de chaque table : la base VPS se parcourt une fois par table, pas à chaque état envoyé.
  const worlds = new Map<string, FullDmdWorld>();
  const worldOf = (table: FullDmdBackdropTable) => {
    let world = worlds.get(table.file);
    if (!world) {
      world = backdropWorld(host.themes(table.file), table.title);
      worlds.set(table.file, world);
    }
    return world;
  };
  return {
    item,
    view: (c, table) => {
      if (!fullDmdBackdropShown(mode(), c)) return undefined;
      const view: FullDmdBackdropView = { world: worldOf(table), colors: backdropPalette(host.tint()), key: table.file };
      if (table.locked) return view;
      const maker = [table.manufacturer, table.year].filter(Boolean).join(' · ');
      return { ...view, title: table.title, ...(maker && { maker }), ...(table.wheel && { wheel: table.wheel }) };
    },
    used: () => mode() !== 'off',
  };
}
