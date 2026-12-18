// Écran « Contenu de l'archive » : l'archive d'un créateur (table, PuP-Pack, frontons, variantes
// d'écrans, musique, dossier UltraDMD…) montrée élément par élément, chacun avec son aperçu et sa
// destination déjà remplie (packages/core/src/archivecontent.ts). Start change une destination ;
// « Valider » continue vers le plan d'installation, où rien ne s'installe avant « Installer ».
// Montré à chaque archive qui a plusieurs éléments, d'où qu'elle vienne (Téléchargements,
// « Parties du jeu », catalogue) : décision du 10/12/2026, après le PuP-Pack de Dark Princess
// copié d'un bloc avec toute l'archive autour de lui.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import path from 'node:path';
import { destLabel, formatSize, mediaKind, mediaUrl, pathKey, t, tn, type ArchiveDest, type ArchiveLine } from '@cyberpinball/core';
import { allowPreview } from './media-protocol';
import type { Action, Built, Row } from './library-types';

export interface ArchiveContentContext {
  /** Les lignes du dernier plan (InstallPlanResult.archive). */
  lines(): ArchiveLine[];
  /** Ouvre un écran (openCustom) ; `at` : le rang de l'action sous le curseur. */
  show(build: () => Built, at?: number): void;
  /** Donne une destination à un élément : le plan se refait, puis `then`. */
  choose(line: ArchiveLine, dest: ArchiveDest, then: () => void): void;
  /** « Valider » : la suite de l'ajout (questions en attente, puis le plan). */
  validate(): void;
  /** Exit : le plan d'installation. */
  back(): void;
}

/** Ce que fait chaque destination, sous son nom dans l'écran du choix. */
function destHelp(dest: ArchiveDest): string {
  switch (dest) {
    case 'table':
      return t('Installée sur la roue, avec ce qui l’accompagne');
    case 'pup':
      return t('Rangé dans pupvideos, sous le nom que la table attend');
    case 'backglass':
      return t('L’image du fronton, à côté de la table');
    case 'wheel':
    case 'dmd':
    case 'fulldmd':
    case 'topper':
    case 'playfield':
    case 'media':
      return t('Média du jeu, montré par le front-end');
    case 'music':
      return t('Dossier music de VPX, pour cette table');
    case 'altsound':
      return t('Sons de remplacement de la ROM');
    case 'colors':
      return t('Couleurs du DMD, rangées avec la ROM');
    case 'rom':
      return t('Bibliothèque de ROM');
    case 'pov':
      return t('Réglages de la vue de la table');
    case 'dmdFolder':
      return t('Dossier des animations du DMD, à côté de la table');
    case 'other':
      return t('Copié tel quel dans le dossier de la table');
    case 'ignore':
      return t('Laissé de côté, rien n’est copié');
  }
}

/**
 * Adresses des aperçus, par fichier : mediaUrl lit le disque (sa date, pour le cache), ce qui se
 * fait à l'ouverture de l'écran et après chaque choix (preparePreviews), jamais en le construisant.
 */
type Previews = Map<string, string>;

function preparePreviews(lines: ArchiveLine[], previews: Previews): void {
  for (const line of lines) {
    const file = line.preview?.file;
    if (!file || previews.has(file)) continue;
    allowPreview(file);
    previews.set(file, mediaUrl(file));
  }
}

/** Vignette d'une ligne : l'image ou la vidéo (sa première image), sinon une icône de sa nature. */
function thumbOf(line: ArchiveLine, previews: Previews): { thumb: string; thumbIcon?: string } {
  const url = line.preview && previews.get(line.preview.file);
  if (line.preview && url) return { thumb: url, thumbIcon: line.preview.kind === 'video' ? 'video' : 'image' };
  if (line.isDir) return { thumb: line.dest === 'pup' ? 'pup' : line.dest === 'music' ? 'music' : 'folder' };
  // Par la nature du fichier, pas par sa destination : un fronton ignoré garde son icône.
  if (line.dest === 'table' || /\.vpx$/i.test(line.path)) return { thumb: 'playfield' };
  if (line.dest === 'backglass' || /\.directb2s$/i.test(line.path)) return { thumb: 'dmd' };
  return { thumb: mediaKind(line.path) === 'audio' ? 'music' : 'folder' };
}

/** Ce que pèse un élément : « 12 fichiers · 340 Mo », ou sa taille seule. */
function sizeOf(line: ArchiveLine): string {
  const size = formatSize(line.bytes);
  return line.isDir ? `${tn(line.files, '{n} fichier', '{n} fichiers')} · ${size}` : size;
}

function rowOf(line: ArchiveLine, previews: Previews, action?: number): Row {
  return {
    text: line.name,
    ...(line.reason ? { detail: line.reason } : {}),
    badges: [destLabel(line.dest, line.media)],
    aside: sizeOf(line),
    ...thumbOf(line, previews),
    ...(line.dest === 'ignore' ? { tone: 'quiet' as const } : {}),
    ...(action !== undefined ? { action, pick: true } : {}),
  };
}

const keyOf = (line: ArchiveLine) => `element:${pathKey(line.path)}`;

export function createArchiveContent(ctx: ArchiveContentContext) {
  const previews: Previews = new Map();
  const prepare = () => preparePreviews(ctx.lines(), previews);

  /** L'écran de la liste : la même fonction d'un bout à l'autre, pour que le curseur y soit retrouvé. */
  function list(): Built {
    const lines = ctx.lines();
    const actions: Action[] = [
      {
        key: 'validate',
        icon: 'check',
        label: t('Valider'),
        detail: t('Vers le plan d’installation : rien n’est installé avant « Installer »'),
        run: () => ctx.validate(),
      },
    ];
    const rows = lines.map((line) => {
      const at = actions.push({
        key: keyOf(line),
        label: line.name,
        detail: t('Valider : changer sa destination'),
        opens: false as const, run: () => ctx.show(picker(line)),
      }) - 1;
      return rowOf(line, previews, at);
    });
    const kept = lines.filter((l) => l.dest !== 'ignore').length;
    return {
      heading: t('Contenu de l’archive'),
      subheading: tn(lines.length, '{n} élément', '{n} éléments'),
      lead: t('Chaque élément a déjà sa place. Choisis une ligne pour la changer, puis « Valider ». {kept} sur {n} seront installés.', { kept: String(kept), n: String(lines.length) }),
      variant: 'archive',
      sections: [{ kind: 'archive', rows }],
      actions,
      back: () => ctx.back(),
    };
  }

  /** Les destinations possibles d'un élément ; la sienne est marquée. */
  function picker(line: ArchiveLine): () => Built {
    return () => {
      // L'élément tel que le dernier plan le voit (un autre choix a pu le changer).
      const now = ctx.lines().find((l) => l.path === line.path) ?? line;
      const backToList = () => ctx.show(list, Math.max(0, 1 + ctx.lines().findIndex((l) => l.path === now.path)));
      const actions: Action[] = now.choices.map((dest) => ({
        key: `dest:${dest}`,
        label: destLabel(dest, now.media),
        detail: dest === now.dest ? `${destHelp(dest)} · ${t('choix actuel')}` : destHelp(dest),
        ...(dest === now.dest ? { tone: 'ok' as const } : {}),
        run: () =>
          dest === now.dest
            ? backToList()
            : ctx.choose(now, dest, () => {
                prepare();
                backToList();
              }),
      }));
      return {
        heading: t('Où va cet élément ?'),
        subheading: path.basename(now.path),
        sections: [{ rows: [rowOf(now, previews)] }],
        actions,
        back: backToList,
      };
    };
  }

  return {
    /** L'écran de la liste, à poser à la fin de l'analyse, après `prepare`. */
    build: list,
    /** Lit les aperçus des lignes du dernier plan : avant de poser `build` soi-même. */
    prepare,
    /** Ouvre la liste, le curseur sur « Valider ». */
    open: () => {
      prepare();
      ctx.show(list, 0);
    },
  };
}
