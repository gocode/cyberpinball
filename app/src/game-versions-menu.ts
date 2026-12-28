// « Version » sur la fiche d'un jeu qui a plusieurs versions rangées dans le même dossier (gameversions.ts) :
// la roue n'en montre qu'une (la version par défaut) ; ici on lance une autre version ou on change la
// version par défaut. Le choix se garde dans le .info du dossier (CyberPinball.defaultVersion).

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as path from 'node:path';
import { gameGroupOf, setDefaultVersion, setVrVersion, t, tn, vrVersionOf, type TableEntry } from '@cyberpinball/core';
import type { Action, Built, SheetAction } from './library-types';

export interface GameVersionsHost {
  tables(): readonly TableEntry[];
  /** Lance cette version (comme « Jouer »). */
  play(table: TableEntry): void;
  /** Relit les tables, la sélection sur ce fichier. */
  reload(file: string): void;
  openSheet(table: TableEntry): void;
  openCustom(build: () => Built, at?: number): void;
  find(file: string): TableEntry | undefined;
}

/** Nom d'une version à l'écran : son numéro, sinon son fichier. */
export function versionLabel(table: Pick<TableEntry, 'file' | 'version'>): string {
  return table.version?.trim() || path.basename(table.file, path.extname(table.file));
}

export function createGameVersionsMenu(host: GameVersionsHost) {
  /** La ligne de « Autres façons de jouer… » : seulement pour un jeu à plusieurs versions ; `back` : l'écran qui la montre. */
  function action(table: TableEntry, back: () => void = () => host.openSheet(table)): SheetAction[] {
    const group = gameGroupOf(table, host.tables());
    if (!group) return [];
    const standing = group.members[0]!;
    return [
      {
        label: t('Version : {version}', { version: versionLabel(table) }),
        detail: tn(group.members.length, '{n} version de ce jeu (Valider : lancer ou choisir celle de la roue)', '{n} versions de ce jeu (Valider : lancer ou choisir celle de la roue)') + (standing.file === table.file ? '' : ` · ${t('la roue montre {version}', { version: versionLabel(standing) })}`),
        icon: 'layers',
        door: 'sheet.version',
        opens: false as const, run: () => openList(table, back),
      },
    ];
  }

  function openList(table: TableEntry, back: () => void): void {
    host.openCustom(() => buildList(table, back), 0);
  }

  function buildList(table: TableEntry, back: () => void): Built {
    const group = gameGroupOf(table, host.tables());
    const members = group?.members ?? [table];
    return {
      heading: t('Versions du jeu'),
      icon: 'layers',
      subheading: table.title,
      lead: group?.chosen
        ? t('La roue montre la version que tu as choisie. Scores, favoris et statistiques restent propres à chaque version.')
        : t('La roue montre la version la plus récente (le plus grand numéro de version). Scores, favoris et statistiques restent propres à chaque version.'),
      sections: [],
      actions: [
        ...members.map(
          (m, i): Action => ({
            label: versionLabel(m),
            detail: [path.basename(m.file), i === 0 ? t('sur la roue') : '', vrVersionOf(table, host.tables())?.file === m.file ? t('pour la VR') : '', m.file === table.file ? t('cette fiche') : ''].filter(Boolean).join(' · '),
            tone: i === 0 ? 'ok' : undefined,
            opens: false as const, run: () => openOne(m, table, back),
          }),
        ),
        { label: t('Retour'), icon: 'back', run: back },
      ],
      back,
    };
  }

  function openOne(version: TableEntry, from: TableEntry, back: () => void): void {
    host.openCustom(() => buildOne(version, from, back), 0);
  }

  function buildOne(version: TableEntry, from: TableEntry, back: () => void): Built {
    const group = gameGroupOf(version, host.tables());
    const standing = group?.members[0];
    const onWheel = !!standing && standing.file === version.file;
    const toList = () => openList(from, back);
    const actions: Action[] = [
      { label: t('Lancer cette version'), detail: t('Une partie avec {version}', { version: versionLabel(version) }), icon: 'play', tone: 'ok', run: () => host.play(version) },
    ];
    if (!onWheel) {
      actions.push({
        label: t('En faire la version de la roue'),
        detail: t('La roue la montre à la place de {version} ; celle-ci reste jouable d’ici', { version: standing ? versionLabel(standing) : '' }),
        run: () => {
          setDefaultVersion(version.folder, version.file);
          console.log(`Version par défaut de ${path.basename(version.folder)} : ${path.basename(version.file)}.`); // i18n-ignore : journal
          host.reload(version.file);
          host.openSheet(host.find(version.file) ?? version);
        },
      });
    }
    if (group?.chosen) {
      actions.push({
        label: t('Laisser la roue choisir'),
        detail: t('La version la plus récente (le plus grand numéro de version)'),
        run: () => {
          setDefaultVersion(version.folder, undefined);
          console.log(`Version par défaut de ${path.basename(version.folder)} : laissée à la règle.`); // i18n-ignore : journal
          host.reload(version.file);
          host.openSheet(host.find(version.file) ?? version);
        },
      });
    }
    // Une version pour la VR (une table VR seule, et la même en 2D) : la roue garde la sienne, la partie en VR prend celle-ci (modeversions.ts).
    const forVr = vrVersionOf(version, host.tables());
    if (forVr?.file !== version.file) {
      actions.push({
        label: t('En faire la version de la VR'),
        detail: t('Une partie dans le casque la lance à la place de la version de la roue'),
        run: () => {
          setVrVersion(version.folder, version.file);
          console.log(`Version de la VR de ${path.basename(version.folder)} : ${path.basename(version.file)}.`); // i18n-ignore : journal
          host.reload(version.file);
          host.openSheet(host.find(version.file) ?? version);
        },
      });
    }
    if (forVr) {
      actions.push({
        label: t('Plus de version propre à la VR'),
        detail: t('La VR joue la version de la roue, comme les écrans'),
        run: () => {
          setVrVersion(version.folder, undefined);
          console.log(`Version de la VR de ${path.basename(version.folder)} : retirée.`); // i18n-ignore : journal
          host.reload(version.file);
          host.openSheet(host.find(version.file) ?? version);
        },
      });
    }
    actions.push({ label: t('Retour'), icon: 'back', run: toList });
    return { heading: versionLabel(version), icon: 'layers', subheading: version.title, lead: onWheel ? t('La version que la roue montre.') : path.basename(version.file), sections: [], actions, back: toList };
  }

  return { action };
}
