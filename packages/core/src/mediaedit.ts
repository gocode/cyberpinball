// Gestionnaire des médias d'un jeu (écran « Médias » de la fiche) : où chaque média s'affiche, ce qui est montré
// aujourd'hui, et le plan des changements demandés. Rien n'est écrit avant que
// l'utilisateur ait validé le plan ; ce qui est remplacé ou retiré part à la
// corbeille (applyOps).
//
// Les changements sont un brouillon : pour chaque type touché, la liste voulue
// des pages (fichiers déjà là, ou fichiers à prendre dans le dossier d'import, sur
// ce PC ou glissés sur la fenêtre), plus les demi-tours et le volume relatif.
// planMediaChanges en déduit les opérations : les fichiers gardés sont renommés
// « (Type) <nom du dossier>[ N].ext » dans l'ordre voulu, les nouveaux y sont
// rangés sous ce nom, et tout autre fichier de ce type pour ce jeu va à la
// corbeille, pour que le menu montre exactement ce qui a été choisi.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FileOp } from './fileops';
import { isInside, samePath } from './fileops';
import { t } from './i18n';
import { type Cabinet } from './model';
import {
  dmdMediaType,
  isAcceptedFormat,
  mediaFileName,
  mediaMemory,
  mediaNames,
  mediaTypeFromFolder,
  mediaTypeFromVpinfe,
  mediaTypeInfo,
  MEDIA_TYPES,
  mediaTurn,
  mediaTurns,
  pageOf,
  parseMediaFileName,
  resolveMedia,
  scanTableMedias,
  setMediaMemory,
  tableMediaDir,
  withMediaTurns,
  type MediaMemory,
  type MediaTurn,
  type MediaOrigin,
  type MediaType,
  type ResolveOptions,
  type ResolvedMedia,
} from './medias';
import { readInfo, type TableEntry } from './tables';

/** Types montrés par l'écran Médias : ceux qui ont un écran ou le son chez Cyber Pinball, dans l'ordre du catalogue. */
export const MANAGED_MEDIA_TYPES: readonly MediaType[] = MEDIA_TYPES.filter((t) => t.target).map((t) => t.type);

/** Volumes relatifs proposés, en pour cent ; 100 : comme les autres jeux. */
export const MEDIA_VOLUME_STEPS: readonly number[] = [0, 25, 50, 75, 100, 125, 150, 200];

// ---------------------------------------------------------------------------
// Où s'affiche chaque média

/**
 * Où et quand le média apparaît, en clair : l'écran de la borne, puis le moment.
 * C'est ce qui manque le plus chez Popper, où l'on voit « Other2 » ou « Menu »
 * sans savoir sur quel écran ni quand.
 */
const WHERE: Record<MediaType, string> = {
  get Wheel() {
    return t('Écran du plateau, dans la liste des tables, et en mode attente');
  },
  get Playfield() {
    return t('Écran du plateau, en fond derrière la liste des tables, et en mode attente');
  },
  get Backglass() {
    return t('Écran du fronton, tant que la table est choisie, au chargement, en mode attente, et en partie si VPX laisse l’écran libre');
  },
  get DMD() {
    return t('Écran de l’afficheur s’il est étroit (4:1), tant que la table est choisie, au chargement, en mode attente, et en partie si VPX laisse l’écran libre');
  },
  get FullDMD() {
    return t('Écran de l’afficheur s’il est large (16:9), tant que la table est choisie, au chargement, en mode attente, et en partie si VPX laisse l’écran libre');
  },
  get Topper() {
    return t('Écran du topper, au-dessus du fronton, tant que la table est choisie, au chargement, en mode attente, et en partie si VPX laisse l’écran libre');
  },
  get Loading() {
    return t('Écran du plateau, pendant que VPX charge la table, sous les commandes de la partie');
  },
  get Audio() {
    return t('Haut-parleurs, tant que la table est choisie dans la liste (si « Musique des jeux » est activée) et en mode attente (si son son est réduit)');
  },
  get AudioLaunch() {
    return t('Haut-parleurs, une fois, au lancement de la partie');
  },
  get GameInfo() {
    return t('Écran du plateau, depuis la fiche de la table, page par page');
  },
  get GameHelp() {
    return t('Écran du plateau, depuis la fiche de la table, page par page');
  },
  get Other() {
    return t('Nulle part : Cyber Pinball n’a pas d’écran « autre »');
  },
  get RealDMD() {
    return t('Nulle part : Cyber Pinball ne pilote pas de DMD physique');
  },
  get RealColorDMD() {
    return t('Nulle part : Cyber Pinball ne pilote pas de DMD physique');
  },
};

export interface MediaPlacement {
  /** Écran et moment, en une phrase. */
  where: string;
  /** Le média apparaît-il sur cette borne ? (sans modèle de borne : on suppose que oui) */
  shown: boolean;
  /** Pourquoi il n'apparaît pas, ou à quelle condition. */
  note?: string;
}

/** Ce type n'a pas d'écran sur cette borne. */
function noScreenNote(target: string): string {
  if (target === 'backglass') return t('Cette borne n’a pas d’écran fronton : ce média n’est montré nulle part.');
  if (target === 'dmd') return t('Cette borne n’a pas d’écran afficheur : ce média n’est montré nulle part.');
  return t('Cette borne n’a pas d’écran topper : ce média n’est montré nulle part.');
}

/** Où s'affiche ce type de média, et s'il apparaît sur la borne décrite par `cabinet`. */
export function mediaPlacement(type: MediaType, cabinet?: Cabinet): MediaPlacement {
  const info = mediaTypeInfo(type);
  const where = WHERE[info.type];
  if (!info.target) return { where, shown: false };
  if (!cabinet || info.target === 'playfield' || info.target === 'audio') return { where, shown: true };
  if (!cabinet.roles[info.target]) {
    return { where, shown: false, note: noScreenNote(info.target) };
  }
  if (type === 'DMD' || type === 'FullDMD') {
    const used = dmdMediaType(cabinet);
    if (used && used !== type) {
      return {
        where,
        shown: false,
        note:
          used === 'DMD'
            ? t('L’afficheur de cette borne est étroit (4:1) : il montre l’Afficheur, ou celui-ci quand ses proportions le remplissent mieux ou que l’Afficheur manque.')
            : t('L’afficheur de cette borne est large (16:9) : il montre l’Afficheur large, ou celui-ci quand ses proportions le remplissent mieux ou que l’Afficheur large manque.'),
      };
    }
  }
  return { where, shown: true };
}

// ---------------------------------------------------------------------------
// Ce qui est là

/** Pages montrées aujourd'hui pour ce type, trouvées dans medias\ du jeu (étapes 1 à 3 du § 5.3) ; vide sinon. */
export function ownMediaPages(table: TableEntry, root: string, type: MediaType, options: ResolveOptions = {}): string[] {
  const resolved = resolveMedia(table, root, type, options);
  const own = resolved.source === 'vpx-name' || resolved.source === 'folder-name' || resolved.source === 'vpinfe';
  // Un afficheur peut être servi par l'autre type (FullDMD réduit) : ce n'est pas le sien.
  return own && resolved.foundType === mediaTypeInfo(type).type ? resolved.files : [];
}

/**
 * Tous les fichiers de medias\ qui représentent ce type pour ce jeu : noms du .vpx
 * et du dossier (toutes les pages pour le prospectus et les règles, la première
 * sinon), noms de VPinFE, quel que soit le format. Quand le type est modifié, ceux
 * qui ne sont pas gardés vont à la corbeille : sinon l'un d'eux pourrait passer
 * devant le fichier choisi (une vidéo .mp4 passe avant une image .png).
 */
export function mediaCompetitors(table: TableEntry, type: MediaType, scope: MediaScope = 'all'): string[] {
  const info = mediaTypeInfo(type);
  return scanTableMedias(table)
    .filter((f) => f.type === info.type && f.match !== undefined && f.match !== 'other-name' && (info.pages || f.page === 1))
    .filter((f) => scope === 'all' || isVersionMedia(table, f.file))
    .map((f) => f.file);
}

/**
 * Pour qui un média s'enregistre quand le dossier tient plusieurs versions d'un même jeu : « all », au nom du
 * dossier, que toutes les versions montrent (le comportement d'avant) ; « version », au nom du .vpx, que VPX
 * et le front-end cherchent avant celui du dossier (mediaNames) : seule cette version le montre.
 */
export type MediaScope = 'all' | 'version';

/** Portée proposée pour un média : « cette version seulement » si elle a déjà un fichier à son nom, sinon tout le dossier. */
export function defaultMediaScope(table: TableEntry, current: readonly string[]): MediaScope {
  return canScopeToVersion(table) && current.some((file) => isVersionMedia(table, file)) ? 'version' : 'all';
}

/**
 * Cette version peut-elle avoir ses propres médias ? Il faut un dossier à elle et un .vpx qui ne porte pas le
 * nom du dossier : sinon le nom du .vpx est celui du dossier, et ses médias sont ceux des autres versions.
 */
export function canScopeToVersion(table: TableEntry): boolean {
  return mediaNames(table).length > 1;
}

/** Le fichier de medias\ est-il au nom du .vpx de cette version (et pas à celui du dossier, commun aux versions) ? */
export function isVersionMedia(table: TableEntry, file: string): boolean {
  if (!canScopeToVersion(table)) return false;
  const parsed = parseMediaFileName(path.basename(file));
  return parsed !== undefined && pageOf(parsed.stem, mediaNames(table)[0]!) !== undefined;
}

// ---------------------------------------------------------------------------
// Brouillon des changements

/** Une page voulue : un fichier déjà dans medias\, ou un fichier à y ranger. */
export type MediaPageEntry =
  | { file: string }
  /**
   * move : pris dans le dossier d'import ou téléchargé (il le quitte) ; copy : choisi
   * sur ce PC, glissé, ou pris dans le PuP-Pack de la table (l'original reste).
   * `origin` : provenance d'un fichier téléchargé, notée dans le .info à l'enregistrement.
   * `recorded` : enregistrement d'une partie (gamerecording.ts), filmé au standard (plateau en
   * portrait, flippers en bas) : le demi-tour de l'ancien média ne vaut plus.
   */
  | { from: string; mode: 'move' | 'copy'; origin?: MediaOriginDraft; recorded?: boolean };

/** Provenance d'un fichier choisi en ligne ; la date et le nom rangé sont ajoutés à l'enregistrement. */
export type MediaOriginDraft = Omit<MediaOrigin, 'date' | 'file'>;

export interface MediaDraft {
  /** Pages voulues, dans l'ordre, pour chaque type modifié ; liste vide : plus de fichier. */
  pages: Partial<Record<MediaType, MediaPageEntry[]>>;
  /** Rotations voulues (médias orientables : 0, 90, 180, 270), seulement celles qui changent ; 0 retire le réglage. */
  turn: Partial<Record<MediaType, MediaTurn>>;
  /** Volume relatif voulu, en pour cent ; absent : inchangé. */
  volume?: number;
  /** Pour qui s'enregistre chaque type modifié ; absent : « all » (au nom du dossier, toutes les versions). */
  scope?: Partial<Record<MediaType, MediaScope>>;
}

export function emptyMediaDraft(): MediaDraft {
  return { pages: {}, turn: {} };
}

/** Pages voulues pour un type : celles du brouillon, sinon celles d'aujourd'hui. */
export function draftPages(draft: MediaDraft, type: MediaType, current: string[]): MediaPageEntry[] {
  return draft.pages[type] ?? current.map((file) => ({ file }));
}

/** Fichier source d'une page : le fichier gardé, ou celui à ranger. */
export function entrySource(entry: MediaPageEntry): string {
  return 'file' in entry ? entry.file : entry.from;
}

function sameEntries(a: MediaPageEntry[], b: MediaPageEntry[]): boolean {
  return a.length === b.length && a.every((e, i) => 'file' in e && 'file' in b[i]! && samePath(e.file, (b[i] as { file: string }).file));
}

/**
 * Empreinte des pages voulues pour un type : deux empreintes différentes, le choix a changé.
 * Un fichier attendu d'un site n'entre dans le brouillon que si l'empreinte n'a pas bougé
 * depuis qu'on l'a demandé (un autre choix fait entre-temps l'emporte).
 */
export function pagesSignature(pages: readonly MediaPageEntry[]): string {
  return JSON.stringify(pages.map((e) => ('file' in e ? ['file', e.file.toLowerCase()] : ['from', e.from.toLowerCase(), e.origin?.url ?? ''])));
}

/** Le brouillon change-t-il ce type par rapport à aujourd'hui ? */
export function isTypeChanged(draft: MediaDraft, type: MediaType, current: string[]): boolean {
  const wanted = draft.pages[type];
  return wanted !== undefined && !sameEntries(wanted, current.map((file) => ({ file })));
}

/**
 * Type d'un fichier d'après son nom, pour un dépôt sur l'écran Médias :
 * « (Wheel) n'importe quoi.png », nom de VPinFE (« bg.png »), ou dossier de Popper
 * ou de PinballX qui le contient (« Wheel\T2.png », « Backglass Images\T2.png »).
 * undefined si le nom ne dit rien, ou si le format ne convient pas au type.
 */
export function guessMediaType(file: string): MediaType | undefined {
  const name = path.basename(file);
  const parent = path.basename(path.dirname(file));
  const type = parseMediaFileName(name)?.type ?? mediaTypeFromVpinfe(name) ?? mediaTypeFromFolder('popper', parent) ?? mediaTypeFromFolder('pinballx', parent);
  return type && isAcceptedFormat(type, name) ? type : undefined;
}

// ---------------------------------------------------------------------------
// Plan

export type MediaStepKind = 'add' | 'rename' | 'trash' | 'info';

/** Ligne du plan, à montrer telle quelle avant validation. */
export interface MediaStep {
  kind: MediaStepKind;
  type?: MediaType;
  /** « logo.png → (Wheel) Terminator 2 (Williams 1991).png » */
  text: string;
  detail?: string;
}

export interface MediaPlan {
  ops: FileOp[];
  steps: MediaStep[];
  /** Fichier .info écrit, s'il change. */
  infoFile?: string;
  /** Raisons d'un plan impossible (fichier disparu, format refusé) ; rien n'est appliqué tant qu'il y en a. */
  problems: string[];
}

export interface MediaPlanContext {
  /** Fichier .info de la table (infoFileFor), lu et réécrit avec ses autres champs. */
  infoFile: string;
  /** Pages montrées aujourd'hui, par type (ownMediaPages) ; recalculées sinon. */
  current?: Partial<Record<MediaType, string[]>>;
  root?: string;
  /** Date notée avec la provenance d'un fichier téléchargé. */
  now?: Date;
}

/**
 * Plan d'un seul média, écrit aussitôt après confirmation (recherche libre : écran « Reçu ») :
 * le fichier rangé sous son nom, ou ajouté après les pages d'aujourd'hui, et ce qu'il
 * remplace à la corbeille. `current` : pages de ce média aujourd'hui. Les autres médias
 * et les réglages (demi-tour, volume) ne changent pas.
 */
export function planSingleMedia(table: TableEntry, type: MediaType, entry: MediaPageEntry, current: string[], context: Omit<MediaPlanContext, 'current'>, scope: MediaScope = 'all'): MediaPlan {
  const pages: MediaPageEntry[] = mediaTypeInfo(type).pages ? [...current.map((file) => ({ file })), entry] : [entry];
  return planMediaChanges(table, { ...emptyMediaDraft(), pages: { [type]: pages }, scope: { [type]: scope } }, { ...context, current: { [type]: current } });
}

const extOf = (file: string) => path.extname(file).slice(1).toLowerCase();

/** Nom provisoire dans medias\, le temps de renuméroter les pages sans en écraser une. */
function tempName(dir: string, index: number, file: string): string {
  return path.join(dir, `.cyberpinball-${process.pid}-${index}-${path.basename(file)}`);
}

/**
 * Opérations qui donnent au jeu les médias du brouillon. Dans l'ordre :
 * 1. corbeille des fichiers de ce type qui ne sont pas gardés ;
 * 2. renommage des fichiers gardés, en deux temps (nom provisoire, puis nom final)
 *    pour qu'une page renumérotée ne prenne jamais la place d'une autre ;
 * 3. fichiers nouveaux rangés sous leur nom final ;
 * 4. .info réécrit (demi-tours, volume, provenance des fichiers téléchargés), ses
 *    autres champs conservés.
 */
export function planMediaChanges(table: TableEntry, draft: MediaDraft, context: MediaPlanContext): MediaPlan {
  const dir = tableMediaDir(table);
  const trash: FileOp[] = [];
  const toTemp: FileOp[] = [];
  const fromTemp: FileOp[] = [];
  const incoming: FileOp[] = [];
  const steps: MediaStep[] = [];
  const problems: string[] = [];
  /** Types changés : pages voulues et leur nom final, pour la provenance notée dans le .info. */
  const placed = new Map<MediaType, { entry: MediaPageEntry; target: string }[]>();
  let temp = 0;
  const current = (type: MediaType) => context.current?.[type] ?? (context.root ? ownMediaPages(table, context.root, type) : []);

  for (const type of MANAGED_MEDIA_TYPES) {
    // Un fichier choisi qui est déjà dans medias\ (mal nommé) est renommé, pas copié.
    const wanted = draft.pages[type]?.map((e): MediaPageEntry => ('from' in e && isInside(e.from, dir) ? { file: e.from } : e));
    if (!wanted) continue;
    const now = current(type);
    if (sameEntries(wanted, now.map((file) => ({ file })))) continue;
    const info = mediaTypeInfo(type);
    const scope: MediaScope = draft.scope?.[type] === 'version' && canScopeToVersion(table) ? 'version' : 'all';
    if (!info.pages && wanted.length > 1) problems.push(t('{label} : une seule image ou vidéo possible.', { label: info.label }));
    const kept = wanted.filter((e): e is { file: string } => 'file' in e).map((e) => e.file);

    // 1. Ce qui n'est pas gardé : la page d'aujourd'hui et ses concurrents.
    // « Cette version seulement » : les fichiers au nom du dossier servent aux autres versions, ils restent.
    const leaving = [...new Map([...now.filter((f) => scope === 'all' || isVersionMedia(table, f)), ...mediaCompetitors(table, type, scope)].map((f) => [f.toLowerCase(), f])).values()];
    for (const file of leaving) {
      if (kept.some((k) => samePath(k, file))) continue;
      trash.push({ op: 'trash', path: file });
      steps.push({ kind: 'trash', type, text: t('{name} → corbeille', { name: path.basename(file) }), detail: now.some((n) => samePath(n, file)) ? t('montré aujourd’hui') : t('même type, au nom de ce jeu') });
    }

    // 2 et 3. Pages dans l'ordre voulu, sous le nom « (Type) <dossier>[ N].ext ».
    // Provenance et demi-tour sont ceux du jeu : un média propre à une version n'y touche pas.
    if (scope === 'all') placed.set(type, []);
    wanted.forEach((entry, i) => {
      const source = entrySource(entry);
      const page = info.pages ? i + 1 : 1;
      const target = path.join(dir, mediaFileName(table, type, extOf(source), page, scope));
      placed.get(type)?.push({ entry, target });
      if (!isAcceptedFormat(type, source)) {
        problems.push(t('{name} : format .{ext} non lu pour {label} ({formats}).', { name: path.basename(source), ext: extOf(source), label: info.label, formats: info.formats.join(', ') }));
        return;
      }
      if ('file' in entry) {
        // Un fichier commun gardé pour cette version seulement : copié à son nom, l'original reste aux autres.
        if (scope === 'version' && !isVersionMedia(table, entry.file)) {
          if (!fs.existsSync(entry.file)) problems.push(t('{name} a disparu de medias\\.', { name: path.basename(entry.file) }));
          incoming.push({ op: 'copy', from: entry.file, to: target });
          steps.push({ kind: 'add', type, text: `${path.basename(entry.file)} → ${path.basename(target)}`, detail: info.pages ? t('page {page}, copié pour cette version seulement', { page }) : t('copié pour cette version seulement') });
          return;
        }
        if (path.basename(entry.file) === path.basename(target) && samePath(entry.file, target)) return;
        if (!fs.existsSync(entry.file)) problems.push(t('{name} a disparu de medias\\.', { name: path.basename(entry.file) }));
        const tmp = tempName(dir, temp++, entry.file);
        toTemp.push({ op: 'move', from: entry.file, to: tmp });
        fromTemp.push({ op: 'move', from: tmp, to: target });
        const was = now.findIndex((n) => samePath(n, entry.file));
        steps.push({
          kind: 'rename',
          type,
          text: `${path.basename(entry.file)} → ${path.basename(target)}`,
          detail: info.pages && was >= 0 && was !== i ? t('la page {from} devient la page {to}', { from: was + 1, to: page }) : scope === 'version' ? t('renommé au nom de cette version') : t('renommé au nom du dossier'),
        });
        return;
      }
      if (!fs.existsSync(entry.from)) problems.push(t('{name} a disparu ({dir}).', { name: path.basename(entry.from), dir: path.dirname(entry.from) }));
      incoming.push({ op: entry.mode, from: entry.from, to: target });
      const how = scope === 'version' ? t('pour cette version seulement') : entry.origin
        ? t('téléchargé depuis {origin}', { origin: entry.origin.origin })
        : entry.recorded
          ? entry.mode === 'move'
            ? t('enregistré en partie')
            : t('enregistré en partie, l’original reste de côté')
          : entry.mode === 'move'
            ? t('déplacé depuis le dossier d’import')
            : t('copié, l’original reste en place');
      steps.push({
        kind: 'add',
        type,
        text: `${entry.origin ? [entry.origin.origin, entry.origin.vpsId, entry.origin.key].filter(Boolean).join(' ') : path.basename(entry.from)} → ${path.basename(target)}`,
        detail: info.pages ? t('page {page}, {how}', { page, how }) : how,
      });
    });
  }

  // 4. Mémoire de Cyber Pinball dans le .info.
  const info = readInfo(context.infoFile);
  const before = mediaMemory(info);
  const after = nextMemory(before, draft);
  const infoSteps: MediaStep[] = [];
  // Provenance : notée pour un fichier téléchargé, suivie quand le fichier est renommé,
  // retirée quand il est remplacé ou mis à la corbeille (elle ne vaudrait plus).
  const sources = { ...before.sources };
  const turns = mediaTurns(after);
  for (const [type, pages] of placed) {
    const old = sources[type];
    const first = pages[0];
    if (pages.length === 1 && first && 'from' in first.entry && first.entry.origin) {
      sources[type] = { ...first.entry.origin, date: (context.now ?? new Date()).toISOString(), file: path.basename(first.target) };
      infoSteps.push({ kind: 'info', type, text: t('Provenance notée : {origin}', { origin: first.entry.origin.origin }), detail: first.entry.origin.url });
      // Fichier téléchargé : au standard (paysage, flippers à droite), la rotation de l'ancien ne vaut plus.
      if (mediaTypeInfo(type).orientable && draft.turn[type] === undefined) delete turns[type];
      continue;
    }
    // Enregistrement d'une partie : au standard lui aussi, la rotation de l'ancien ne vaut plus.
    if (pages.length === 1 && first && 'from' in first.entry && first.entry.recorded && mediaTypeInfo(type).orientable && draft.turn[type] === undefined) delete turns[type];
    const kept = old?.file ? pages.find((p) => 'file' in p.entry && path.basename(p.entry.file).toLowerCase() === old.file!.toLowerCase()) : undefined;
    if (kept) sources[type] = { ...old!, file: path.basename(kept.target) };
    else delete sources[type];
  }
  if (Object.keys(sources).length) after.sources = sources;
  else delete after.sources;
  const memoryAfter = withMediaTurns(after, turns);
  for (const [type, want] of Object.entries(draft.turn) as [MediaType, MediaTurn][]) {
    if (mediaTurn(before, type) === want) continue;
    infoSteps.push({
      kind: 'info',
      type,
      text: want ? t('Rotation ajoutée : {degrees}°', { degrees: want }) : t('Rotation retirée'),
      detail: want ? t('le front-end tourne ce média de {degrees}° de plus', { degrees: want }) : t('le front-end tourne ce média d’après ses proportions seulement'),
    });
  }
  if (draft.volume !== undefined && (before.volume ?? 100) !== draft.volume) {
    infoSteps.push({
      kind: 'info',
      text: t('Volume de ce jeu : {before} % → {after} %', { before: before.volume ?? 100, after: draft.volume }),
      detail: draft.volume === 100 ? t('comme les autres jeux') : t('vidéos et musique de ce jeu dans le front-end, par rapport au réglage général'),
    });
  }
  const ops = [...trash, ...toTemp, ...fromTemp, ...incoming];
  let infoFile: string | undefined;
  if (infoSteps.length || JSON.stringify(memoryAfter) !== JSON.stringify(withMediaTurns(before, mediaTurns(before)))) {
    infoFile = context.infoFile;
    ops.push({ op: 'write', path: context.infoFile, content: JSON.stringify(setMediaMemory(info, memoryAfter), null, 2) + '\n' });
    steps.push(...infoSteps);
  }
  return { ops, steps, infoFile, problems };
}

/** Mémoire du .info après le brouillon : rotations et volume ; les champs vides disparaissent. */
export function nextMemory(before: MediaMemory, draft: MediaDraft): MediaMemory {
  const turns = mediaTurns(before);
  for (const [type, want] of Object.entries(draft.turn) as [MediaType, MediaTurn][]) {
    if (want) turns[type] = want;
    else delete turns[type];
  }
  const next = withMediaTurns(before, turns);
  if (draft.volume !== undefined) {
    if (draft.volume === 100) delete next.volume;
    else next.volume = draft.volume;
  }
  return next;
}

/** Nombre de changements du brouillon (un par type modifié, rotation ou volume). */
export function draftChangeCount(draft: MediaDraft, current: (type: MediaType) => string[], memory: MediaMemory): number {
  let n = 0;
  for (const type of MANAGED_MEDIA_TYPES) if (isTypeChanged(draft, type, current(type))) n++;
  for (const [type, want] of Object.entries(draft.turn) as [MediaType, MediaTurn][]) if (mediaTurn(memory, type) !== want) n++;
  if (draft.volume !== undefined && (memory.volume ?? 100) !== draft.volume) n++;
  return n;
}

// ---------------------------------------------------------------------------
// État d'un type, pour l'écran

/** Première lettre en minuscule, pour un libellé repris dans une phrase (« Afficheur large » → « afficheur large ») ; un sigle (« DMD ») reste tel quel. */
export function lowerFirst(text: string): string {
  return /^\p{Lu}\p{Lu}/u.test(text) ? text : text.charAt(0).toLocaleLowerCase() + text.slice(1);
}

/**
 * Le média montré à la place du fichier du jeu, sans « À la place : », à reprendre dans une
 * phrase (« ensuite : image du .directb2s ») ; undefined si le jeu a son fichier, ou
 * pour l'affichage par défaut (fallbackLabel du type).
 */
export function mediaFallbackName(resolved: ResolvedMedia): string | undefined {
  const partner = resolved.foundType && resolved.foundType !== resolved.type ? mediaTypeInfo(resolved.foundType) : undefined;
  switch (resolved.source) {
    case 'vpx-name':
    case 'folder-name':
    case 'vpinfe':
      return partner?.label;
    case 'b2s':
      return resolved.type === 'Backglass' ? t('image du .directb2s') : t('afficheur du .directb2s');
    case 'rom':
      return t('musique de la ROM');
    case 'made':
      return t('image fabriquée par Cyber Pinball');
    case 'default':
      return partner ? t('média commun de la borne ({label})', { label: partner.label }) : t('média commun de la borne');
    case 'fallback':
      return undefined;
  }
}

/** « Présent », ou ce qui est montré à la place, en clair. */
export function mediaStateLabel(resolved: ResolvedMedia, root?: string): { label: string; detail: string; present: boolean } {
  const info = mediaTypeInfo(resolved.type);
  const what = mediaFallbackName(resolved);
  const name = resolved.file ? path.basename(resolved.file) : '';
  switch (resolved.source) {
    case 'vpx-name':
    case 'folder-name':
    case 'vpinfe':
      if (what) return { label: t('À la place : {what}', { what }), detail: t('{name}, adapté à cet écran', { name }), present: false };
      return {
        label: t('Présent'),
        detail: resolved.source === 'vpinfe' ? t('{name} (nom de VPinFE)', { name }) : resolved.source === 'vpx-name' ? t('{name} (nom de ce .vpx)', { name }) : name,
        present: true,
      };
    case 'b2s':
      return { label: t('À la place : {what}', { what: what! }), detail: t('Image tirée du fichier du backglass de la table'), present: false };
    case 'rom':
      return { label: t('À la place : {what}', { what: what! }), detail: t('Enregistrée en faisant tourner la ROM de la table ({name})', { name }), present: false };
    case 'made':
      return { label: t('À la place : {what}', { what: what! }), detail: t('Logo de la table sur son plateau assombri, en attendant un vrai média : le premier trouvé le remplace'), present: false };
    case 'default':
      return { label: t('À la place : {what}', { what: what! }), detail: root ? path.relative(root, resolved.file!) : name, present: false };
    case 'fallback':
      return { label: info.fallback === 'none' ? t('Absent') : t('Affichage par défaut'), detail: info.fallbackLabel, present: false };
  }
}
