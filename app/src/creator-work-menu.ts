// Les créations du Catalogue des créateurs, à la borne. Côté créateur : décrire une création (textes,
// fichiers choisis sur ce PC, adresse et permission de chacun, aperçus), l'envoyer au contrôle, suivre son
// état, la retirer. Côté invité : la fiche d'une création publiée, et son installation après vérification de
// chaque fichier. Aucun fichier n'est envoyé : seules son empreinte et sa taille, calculées ici.
// Vocabulaire : publier, installer, jamais « partager ».
//
// Sans electron à l'exécution : les tests du cœur chargent ce module avec un service en mémoire.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  catalogUrl,
  deduceFileProps,
  formatSize,
  ANIM_MAX,
  GALLERY_MAX,
  galleryShots,
  inspectWorkFile,
  isImageFile,
  isTableKind,
  mediaKind,
  mediaTargetName,
  mediaTypeOfKind,
  mergeDeduced,
  needsBrowser,
  isPagePart,
  partOfFileLink,
  linkIsPage,
  partPreviews,
  partsWithoutAddress,
  rankTables,
  partsWithoutPreview,
  readWorkKind,
  readWorkProps,
  readWorkSheet,
  formatDate,
  suggestWorkKind,
  t,
  tableBaseName,
  tLater,
  tn,
  VIDEO_MAX,
  WORK_LINKS_MAX,
  WORK_PARTS_MAX,
  WORK_PREVIEWS_MAX,
  workKindLabel,
  renameWithRetry,
  writeFileAtomic,
  type CatalogWork,
  type OwnWork,
  type Unpack,
  type VpsDb,
  type WorkKind,
  type WorkImage,
  type WorkPart,
  type WorkProblem,
  type WorkProps,
  type WorkSheet,
  type WorkVideo,
  type WorkTarget,
} from '@cyberpinball/core';
import { buildKindGroups, buildProps, propLabels } from './creator-work-props-menu';
import { createCreatorTargets, fitLabel, fitSubjectOf, otherGameWarning, type InstalledTable } from './creator-work-targets';
import type { CreatorReviews } from './creator-reviews-menu';
import type { CreatorPackMenu } from './creator-pack-menu';
import type { CreatorPackInstall } from './creator-pack-install';
import type { CatalogRefusal, CreatorCatalog } from './creator-catalog';
import type { CreatorInstall, PartResult } from './creator-install';
import type { CreatorRecognition, DownloadsAwaiter, Found } from './creator-recognition';
import type { CreatorPreviews } from './creator-previews';
import type { CreatorGalleryImages } from './creator-gallery-images';
import { GALLERY_PICK_EXTENSIONS, prepareGalleryImage, type GalleryPrepared } from './creator-gallery';
import { ANIMATION_PICK_EXTENSIONS, prepareAnimation, type AnimationDeps, type AnimationPrepared } from './creator-animation';
import type { CreatorVideos, VideoProblem } from './creator-videos';
import type { MediaCard, MediaThumb } from './library-medias';
import type { PickRequest } from './file-picker';
import type { Action, Built, PromptOptions, Row, Section } from './library';

export type { InstalledTable } from './creator-work-targets';

export interface CreatorWorkMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    showing(build: () => Built): boolean;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
    pick(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  };
  catalog: Pick<CreatorCatalog, 'myWorks' | 'deposit' | 'withdraw' | 'readWork' | 'modify'> & Partial<Pick<CreatorCatalog, 'sendImage' | 'removeImage'>>;
  /** Les images de la galerie, lues au service et gardées sur ce PC (creator-gallery-images.ts) ; sans elles, pas de galerie. */
  gallery?: Pick<CreatorGalleryImages, 'thumb' | 'keep'>;
  /** Prépare une image de galerie (creator-gallery.ts) ; essais : une fausse. */
  prepareImage?: (file: string) => GalleryPrepared;
  /** Les images animées de la galerie : leur première image se prend dans une fenêtre cachée (creator-animation.ts) ; essais : une fausse. */
  animation?: AnimationDeps;
  /** Les aperçus vidéo : lus au lien du créateur, vérifiés, gardés sur ce PC (creator-videos.ts) ; sans eux, pas de vidéo. */
  videos?: Pick<CreatorVideos, 'thumb' | 'probe'>;
  /** Votes et commentaires (creator-reviews-menu.ts). */
  reviews?: CreatorReviews;
  /** Publier un pack : beaucoup de fichiers du même genre (creator-pack-menu.ts) ; sans lui, pas d'entrée « Publier un pack… ». */
  packs?: Pick<CreatorPackMenu, 'publish'>;
  /** Installer un pack : seuls les fichiers qui vont avec les tables de ce PC sont téléchargés (creator-pack-install.ts). */
  packInstall?: Pick<CreatorPackInstall, 'openPack'>;
  installer: CreatorInstall;
  /** Reconnaissance des fichiers par leur empreinte : déjà installés, reçus dans Téléchargements (creator-recognition.ts). */
  recognition?: CreatorRecognition;
  /** Images des aperçus (creator-previews.ts). */
  previews: Pick<CreatorPreviews, 'thumb'>;
  /** Les tables de ce PC : celle que vise une partie seule. */
  tables(): InstalledTable[];
  /** La base VPS, téléchargée au besoin ; undefined : hors ligne et jamais reçue (recherche d'une table compatible). */
  vpsGames(): Promise<VpsDb | undefined>;
  /** La base VPS déjà reçue, sans rien télécharger : ce qui dit si la version d'une table est plus récente qu'une autre. */
  vpsCached?(): VpsDb | undefined;
  /** Le plan d'ajout habituel, les fichiers vérifiés déplacés ; `table` : celle qu'ils complètent. */
  install(files: string[], table: string | undefined, back: () => void): void;
  unpack: Unpack;
  dataDir: string;
  /** Une page dans le navigateur : source à ne pas automatiser, aperçus. */
  openExternal(url: string): void;
  redraw(): void;
}

export const DRAFT_FILE = 'catalogue-brouillon.json';

/** Une partie en cours de description : son fichier est lu, son adresse pas forcément donnée. */
interface DraftPart {
  sorte: WorkKind;
  nom: string;
  taille: number;
  sha256: string;
  url: string;
  permission: WorkPart['permission'];
  apercus: string[];
  /** Lignes du script à regarder : le créateur sait qu'elles seront lues. */
  script?: number;
}

interface Draft {
  titre: string;
  texte: string;
  version: string;
  tables?: WorkTarget[];
  proprietes?: WorkProps;
  liens?: string[];
  /** Les images de la galerie, déjà envoyées au service ; la première est la principale. */
  galerie?: WorkImage[];
  /** Les images animées de la galerie, hébergées elles aussi ; seulement avec au moins une image fixe. */
  animes?: WorkImage[];
  /** Les aperçus vidéo : un lien chez le créateur, jamais hébergés. */
  videos?: WorkVideo[];
  parties: DraftPart[];
  /** Identifiant de la création déjà déposée que ce brouillon modifie (absent : une création neuve). */
  modifie?: string;
  /** État de cette création quand on a commencé à la modifier. */
  modifieEtat?: OwnWork['etat'];
}

const empty = (): Draft => ({ titre: '', texte: '', version: '1.0', parties: [] });

type Flash = { text: string; detail?: string; tone: 'ok' | 'error' };

const KIND = (kind: WorkKind): string => workKindLabel(kind);

const PROBLEM: Record<WorkProblem, () => string> = {
  titre: () => t('Il manque le titre : appuie sur « Titre… »'),
  texte: () => t('Description trop longue : raccourcis-la avec « Description… »'),
  version: () => t('Il manque le numéro de version : appuie sur « Version… »'),
  table: () => t('Il manque la table à laquelle va ta création : appuie sur « Tables compatibles… »'),
  lien: () => t('Un lien de page ne convient pas : il doit commencer par https://. Retire-le, puis donne-le de nouveau avec « Lien de la page de présentation… »'),
  parties: () => t('Il manque un fichier : appuie sur « Ajouter un fichier… »'),
  pack: () => t('Le pack ne convient pas : refais-le avec « Publier un pack… »'),
  fichier: () => t('Deux fichiers portent le même nom, ou un nom ne convient pas : ouvre le fichier en cause et appuie sur « Retirer ce fichier »'),
  adresse: () => t('Chaque fichier a besoin de son lien de téléchargement direct, ou de l’adresse de ta page s’il passe par elle, en https : appuie sur « Lien de téléchargement direct de… » ou « Adresse de la page de… »'),
  apercu: () => t('Chaque fichier qui se voit a besoin d’une image d’aperçu : appuie sur « Lien d’une image d’aperçu de… »'),
  taille: () => t('Fiche trop longue : raccourcis-la avec « Description… »'),
  galerie: () => t('La galerie ne convient pas : dix images au plus, et une image fixe au moins pour accompagner une animation ou une vidéo. Ouvre une image et appuie sur « Retirer cette image »'),
  animation: () => t('Une image animée ne convient pas : retire-la, puis ajoute-la de nouveau avec « Ajouter des images… »'),
  video: () => t('Un aperçu vidéo ne convient pas : retire-le, puis donne son lien de nouveau avec « Lien d’une vidéo d’aperçu… »'),
};

const ANIMATION_PROBLEM: Record<Extract<AnimationPrepared, { ok: false }>['why'], () => string> = {
  illisible: () => t('Image animée illisible : choisis un GIF ou un WebP animé'),
  format: () => t('Ce n’est pas un GIF ni un WebP : choisis une image animée de ce genre'),
  metadonnees: () => t('Cette animation porte des commentaires ou des métadonnées : refais-la, par exemple en l’exportant de nouveau'),
  fixe: () => t('Cette image n’est pas animée : ajoute-la comme une image ordinaire'),
  lourde: () => t('Image animée trop lourde : 1 Mo, 1280 px de côté et 150 images au plus'),
  longue: () => t('Image animée trop longue : 15 secondes au plus'),
};

const VIDEO_PROBLEM: Record<VideoProblem, () => string> = {
  adresse: () => t('Le lien de la vidéo ne convient pas : il doit être en https et mener droit au fichier'),
  reseau: () => t('La vidéo n’a pas pu être lue : vérifie le lien, puis réessaie dans un moment'),
  lourde: () => t('Vidéo trop lourde : 12 Mo au plus'),
  format: () => t('Cette vidéo n’est pas un MP4 ni un WebM lisible : donne le lien direct du fichier'),
  longue: () => t('Vidéo trop longue : 20 secondes au plus'),
  empreinte: () => t('La vidéo a changé pendant sa lecture : réessaie'),
};

const IMAGE_PROBLEM: Record<Extract<GalleryPrepared, { ok: false }>['why'], () => string> = {
  illisible: () => t('Image illisible : choisis un fichier JPEG ou PNG'),
  petite: () => t('Image trop petite'),
  lourde: () => t('Image trop lourde : même réduite, elle dépasse le poids permis'),
};

const REFUSED_FILE: Record<'executable' | 'rom' | 'illisible', () => string> = {
  executable: () => t('Un programme ou un script Windows n’entre jamais au Catalogue'),
  rom: () => t('Une ROM n’entre jamais au Catalogue'),
  illisible: () => t('Archive illisible : vide, abîmée ou protégée par un mot de passe'),
};

function refusedService(why: CatalogRefusal): string {
  if (why === 'offline') return t('Service du Catalogue injoignable : réessaie dans un moment');
  if (why === 'device') return t('Publie depuis le PC où ton compte a été créé ou retrouvé');
  if (why === 'full') return t('Trop de créations en attente de contrôle : attends la réponse de l’équipe');
  if (why === 'gone') return t('Cette création n’existe plus');
  if (why === 'revoked') return t('Cette clé a été retirée : écris à l’équipe pour en recevoir une autre');
  if (why === 'image') return t('Image refusée ou disparue du service : ouvre-la dans la galerie et appuie sur « Retirer cette image », puis ajoute-la de nouveau avec « Ajouter des images… » (JPEG, PNG, ou GIF et WebP animés)');
  if (why === 'quota') return t('Tu as atteint le nombre d’images que ton compte peut garder : ouvre une image et appuie sur « Retirer cette image » pour en libérer');
  if (why === 'pack') return t('Le service a refusé la liste des fichiers du pack, ou ton compte a atteint le nombre de packs qu’il peut garder : refais le pack, ou retire un pack déposé');
  return t('Demande refusée par le service : recommence dans un moment');
}

const stateBadge = (etat: OwnWork['etat'], pending = false): string => (pending ? t('Modification à contrôler') : etat === 'publiee' ? t('Publiée') : etat === 'refusee' ? t('Refusée') : etat === 'retiree' ? t('Retirée') : t('À contrôler'));

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

export function createCreatorWorkMenu(host: CreatorWorkMenuHost) {
  const { library, catalog, installer } = host;
  const draftFile = path.join(host.dataDir, DRAFT_FILE);
  let flash: Flash | undefined;
  /** Retour à l'accueil de l'invité (creator-catalog-menu.ts). */
  let home: () => void = () => undefined;

  const flashSection = (): Section[] => (flash ? [{ rows: [{ text: flash.text, detail: flash.detail, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : 'alert' }] }] : []);
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);
  const say = (text: string, tone: Flash['tone'] = 'error', detail?: string) => (flash = { text, tone, detail });

  /** Une attente : rien à y choisir, sauf abandonner quand c'est possible. */
  function waiting(heading: string, text: () => string, cancel?: () => void): () => Built {
    const build = (): Built => ({ heading, icon: 'star', sections: [{ rows: [{ text: text(), icon: 'clock' }] }], actions: [cancel ? { label: t('Abandonner'), icon: 'back', run: cancel } : { label: t('Patiente…'), tone: 'quiet', run: () => undefined }], back: cancel ?? (() => undefined) });
    open(build);
    return build;
  }

  function ask(heading: string, label: string, value: string, done: (typed: string) => void, back: () => void, lead?: string): void {
    library.openPrompt(heading, label, value, (typed) => (typed === undefined ? back() : done(typed.trim())), lead);
  }

  // ---------- Le brouillon ----------

  function loadDraft(): Draft {
    try {
      const d = JSON.parse(fs.readFileSync(draftFile, 'utf8')) as Draft;
      if (!d || !Array.isArray(d.parties) || typeof d.titre !== 'string') return empty();
      // Un brouillon d'avant les catégories fines : « table » devient « Table VPX », « médias » devient « Autre ».
      for (const p of d.parties) p.sorte = readWorkKind(p.sorte, true) ?? 'media-other';
      return d;
    } catch {
      return empty();
    }
  }

  let draft: Draft = loadDraft();

  function keepDraft(): void {
    try {
      writeFileAtomic(draftFile, `${JSON.stringify(draft, null, 2)}\n`);
    } catch {
      say(t('Brouillon pas enregistré : ne quitte pas Cyber Pinball avant l’envoi'));
    }
  }

  function dropDraft(): void {
    draft = empty();
    fs.rmSync(draftFile, { force: true });
  }

  const sheetOfDraft = () => readWorkSheet({ ...draft, parties: draft.parties.map(({ script, ...p }) => ({ ...p, apercus: partPreviews(p) })) });

  const showDraft = (at = 0) => open(buildDraft, at);

  function edit(change: () => void, after: () => void = showDraft): void {
    change();
    flash = undefined;
    keepDraft();
    after();
  }

  /** Une image de galerie montre la création : ses fichiers n'ont plus besoin de leur propre aperçu. */
  const withGallery = () => Boolean(draft.galerie?.length);
  const hasOwnTable = () => draft.parties.some((p) => isTableKind(p.sorte));

  const targets = createCreatorTargets({ library, tables: () => host.tables(), vpsGames: () => host.vpsGames() });
  const targetsEditor = (): Parameters<typeof targets.build>[0] => ({
    own: hasOwnTable(),
    get: () => draft.tables ?? [],
    put: (list) => {
      draft.tables = list.length ? list : undefined;
      flash = undefined;
      keepDraft();
    },
    done: () => showDraft(),
  });
  const openTargets = () => open(() => targets.build(targetsEditor()));

  /** Les noms des fichiers qui n'ont pas d'adresse de téléchargement : ils s'affichent dans l'alerte. */
  const withoutAddress = () => partsWithoutAddress(draft.parties);

  function openProps(at = 0): void {
    const props: WorkProps = { ...draft.proprietes };
    const editor = {
      props,
      kinds: draft.parties.map((p) => p.sorte),
      change: (apply: (p: WorkProps) => void, to: number) => {
        apply(props);
        edit(() => (draft.proprietes = readWorkProps(props)), () => openProps(to));
      },
      askOrigin: () => ask(t('Propriétés de la création'), t('Auteur d’origine'), props.origine ?? '', (v) => {
        props.origine = v || undefined;
        edit(() => (draft.proprietes = readWorkProps(props)), () => openProps());
      }, () => openProps(), t('Le nom de l’auteur de la table dont ton mod est tiré.')),
      back: () => showDraft(),
    };
    open(() => buildProps(editor), at);
  }

  function partDetail(p: DraftPart): string {
    const page = isPagePart(p);
    const missing = !p.url ? (page ? t('+ Adresse de ta page') : t('+ Lien de téléchargement direct')) : partsWithoutPreview([p], withGallery()).length ? t('+ Lien d’une image d’aperçu') : hostOf(p.url);
    return `${KIND(p.sorte)} · ${formatSize(p.taille)} · ${page ? `${t('Par ma page')} · ` : ''}${missing}`;
  }

  function buildDraft(): Built {
    const actions: Action[] = [];
    const canGallery = Boolean(host.gallery && catalog.sendImage);
    const images = draft.galerie ?? [];
    const animes = draft.animes ?? [];
    const videos = draft.videos ?? [];
    const canMotion = Boolean(canGallery && host.videos && images.length);
    const parts: Row[] = draft.parties.map((p, i) => {
      actions.push({ label: p.nom, key: `partie-${i}`, opens: false as const, run: () => open(() => buildPart(i)) });
      return { text: p.nom, detail: partDetail(p), icon: 'folder' as const, action: i, pick: true, ...(p.script ? { note: { text: t('Script : des lignes seront relues par l’équipe'), sign: '!', tone: 'quiet' as const } } : {}) };
    });
    // Une création peut réunir plusieurs fichiers : l'ajout se voit dans la liste elle-même.
    const addDetail = draft.parties.length ? t('Une création peut réunir jusqu’à {n} fichiers (table, médias…) : chacun reste sur ton PC, seules son empreinte et sa taille partent', { n: WORK_PARTS_MAX }) : t('Il reste sur ton PC : seules son empreinte et sa taille partent');
    const canAdd = draft.parties.length < WORK_PARTS_MAX;
    if (canAdd) parts.push({ text: t('Ajouter un fichier…'), detail: addDetail, icon: 'plus', action: actions.length, pick: true });
    actions.push(
      ...(canAdd ? [{ label: t('Ajouter un fichier…'), detail: addDetail, icon: 'plus' as const, run: () => void addFiles() }] : []),
      { label: t('Titre…'), detail: draft.titre || t('À donner'), icon: 'edit', run: () => ask(t('Publier une création'), t('Titre'), draft.titre, (v) => edit(() => (draft.titre = v)), () => showDraft()) },
      { label: t('Description…'), detail: draft.texte || t('Facultative'), icon: 'info', run: () => ask(t('Publier une création'), t('Description'), draft.texte, (v) => edit(() => (draft.texte = v)), () => showDraft()) },
      { label: t('Version…'), detail: draft.version || t('À donner'), icon: 'history', run: () => ask(t('Publier une création'), t('Version'), draft.version, (v) => edit(() => (draft.version = v)), () => showDraft()) },
      ...(draft.parties.length
        ? [{ label: hasOwnTable() ? t('Jeu de ta table…') : t('Tables compatibles…'), detail: draft.tables?.map((x) => x.titre).join(' · ') || (hasOwnTable() ? t('Facultatif : le jeu de la base VPS') : t('À choisir parmi tes tables ou la base VPS')), icon: 'tables' as const, run: openTargets }]
        : []),
      ...(draft.parties.length ? [{ label: t('Propriétés…'), detail: propLabels(draft.proprietes).join(' · ') || t('Simulateur, usage, écrans, format : servent de filtres'), icon: 'sliders' as const, opens: false as const, run: () => openProps() }] : []),
      ...(canGallery && images.length < GALLERY_MAX ? [{ label: t('Ajouter des images…'), detail: t('Les images de présentation de ta création, hébergées par Cyber Pinball : jusqu’à {n}, réduites sur ton PC ; la première est l’image principale', { n: GALLERY_MAX }), icon: 'image' as const, run: () => void addImages() }] : []),
      ...(canMotion && videos.length < VIDEO_MAX ? [{ label: t('Lien d’une vidéo d’aperçu…'), detail: t('Une courte vidéo (MP4 ou WebM, 20 s et 12 Mo au plus) qui reste chez toi : le lien direct en https. Elle se lit en boucle, sans le son'), icon: 'video' as const, run: () => askVideo() }] : []),
      ...draft.parties.flatMap((p, i) => (partsWithoutAddress([p]).length ? [{ label: isPagePart(p) ? t('Adresse de la page de {file}…', { file: p.nom }) : t('Lien de téléchargement direct de {file}…', { file: p.nom }), detail: isPagePart(p) ? t('La page où le joueur prend le fichier, en https') : t('Télécharge le fichier lui-même : lien direct, en https. Le fichier doit déjà être en ligne'), key: `adresse-${i}`, run: () => askAddress(i) }] : [])),
      ...draft.parties.flatMap((p, i) => (partsWithoutPreview([p], withGallery()).length ? [{ label: t('Lien d’une image d’aperçu de {file}…', { file: p.nom }), detail: t('Une image qui montre ce fichier, hors de la galerie : son lien en https ; elle reste chez toi, comme le fichier'), key: `apercu-${i}`, run: () => askPreview(i) }] : [])),
      ...((draft.liens?.length ?? 0) < WORK_LINKS_MAX ? [{ label: t('Lien de la page de présentation…'), detail: t('Mène à la page qui présente ta création : ta page, un fil de forum, au choix. Ce n’est pas le fichier'), icon: 'link' as const, run: () => addLink() }] : []),
      ...(draft.liens?.length ? [{ label: t('Retirer le lien de page {host}', { host: hostOf(draft.liens.at(-1) ?? '') }), icon: 'eye-off' as const, run: () => edit(() => draft.liens!.pop()) }] : []),
      { label: draft.modifie ? t('Envoyer la modification') : t('Envoyer au contrôle'), detail: draft.modifie ? (draft.modifieEtat === 'publiee' ? t('Ta version publiée reste en ligne jusqu’à ce que l’équipe ait contrôlé ta modification') : t('Remplace la version que l’équipe est en train de contrôler')) : t('L’équipe vérifie tes fichiers avant de publier'), icon: 'upload', tone: 'ok', sends: true, run: () => send() },
      { label: draft.modifie ? t('Abandonner la modification…') : t('Effacer ce brouillon…'), icon: 'close', opens: false as const, run: () => open(buildDrop) },
      { label: t('Retour'), icon: 'back', run: () => home() },
    );
    const motionCards: MediaCard[] = canGallery
      ? [
          ...animes.map((image, i) => ({
            title: t('Animation {n}', { n: i + 1 }),
            thumb: { ...host.gallery!.thumb(image.id, 'm'), animated: true },
            action: actions.push({ label: t('Animation {n}', { n: i + 1 }), key: 'animation-' + i, opens: false as const, run: () => open(() => buildMotion('anime', i)) }) - 1,
          })),
          ...videos.map((video, i) => ({
            title: t('Vidéo {n}', { n: i + 1 }),
            thumb: { ...host.gallery!.thumb(video.affiche, 'm'), animated: true },
            facts: formatSize(video.taille) + ' · ' + hostOf(video.url),
            action: actions.push({ label: t('Vidéo {n}', { n: i + 1 }), key: 'video-' + i, opens: false as const, run: () => open(() => buildMotion('video', i)) }) - 1,
          })),
        ]
      : [];
    const cards: MediaCard[] = canGallery
      ? images.map((image, i) => ({
          title: t('Image {n}', { n: i + 1 }),
          thumb: host.gallery!.thumb(image.id, 'm'),
          ...(i === 0 ? { state: { label: t('Principale'), tone: 'ok' as const } } : {}),
          action: actions.push({ label: t('Image {n}', { n: i + 1 }), key: `image-${i}`, opens: false as const, run: () => open(() => buildImage(i)) }) - 1,
        }))
      : [];
    return {
      heading: draft.modifie ? t('Modifier une création') : t('Publier une création'),
      icon: 'upload',
      subheading: draft.titre || t('Nouvelle création'),
      lead: t('Une création réunit un ou plusieurs fichiers, jusqu’à {n} : une table et ses médias, par exemple. Tous tes fichiers, images comprises (logo, roue, fronton…), restent chez toi, chacun avec son lien de téléchargement direct : le Catalogue ne garde que ce lien et de quoi vérifier que le fichier n’a pas changé. Cyber Pinball n’héberge que les images de présentation de la galerie.', { n: WORK_PARTS_MAX }),
      sections: [
        ...flashSection(),
        { title: tn(draft.parties.length, '{n} fichier', '{n} fichiers'), rows: parts.length ? parts : [{ text: t('Aucun fichier pour l’instant'), tone: 'quiet' }] },
        ...(canGallery
          ? [{ title: t('Galerie'), rows: images.length ? [{ text: tn(images.length, '{n} image', '{n} images') + (animes.length ? ' · ' + tn(animes.length, '{n} animation', '{n} animations') : '') + (videos.length ? ' · ' + tn(videos.length, '{n} vidéo', '{n} vidéos') : ''), detail: t('La première est l’image principale : la miniature de ta création dans la liste'), icon: 'image' as const }] : [{ text: t('Aucune image pour l’instant'), detail: t('Facultative, mais fortement recommandée : une création avec des images est bien plus regardée'), icon: 'image' as const, tone: 'info' as const }] }]
          : []),
        ...(draft.liens?.length ? [{ title: t('Liens'), rows: draft.liens.map((url) => ({ text: hostOf(url), detail: url, icon: 'link' as const })) }] : []),
      ],
      ...(cards.length || motionCards.length ? { media: { cards: [...cards, ...motionCards] } } : {}),
      actions,
      back: () => home(),
    };
  }

  function buildDrop(): Built {
    return {
      heading: draft.modifie ? t('Abandonner la modification ?') : t('Effacer ce brouillon ?'),
      icon: 'close',
      sections: [{ rows: [{ text: t('Ce que tu as saisi est perdu'), detail: draft.modifie ? t('Ta création reste telle qu’elle est au Catalogue') : t('Tes fichiers ne sont pas touchés'), icon: 'info' }] }],
      actions: [
        { label: t('Garder le brouillon'), icon: 'back', opens: false as const, run: () => showDraft() },
        { label: draft.modifie ? t('Abandonner la modification') : t('Effacer le brouillon'), icon: 'close', run: () => edit(() => (releaseGallery(), dropDraft()), () => home()) },
      ],
      back: () => showDraft(),
    };
  }

  /** Lit les fichiers choisis : empreinte et taille, et ce qui les interdit. */
  async function addFiles(): Promise<void> {
    const picked = await library.pick({ title: t('Publier une création : choisir les fichiers'), icon: 'upload', purpose: tLater('Publier une création'), mode: 'files' });
    if (!picked?.length) return showDraft();
    let name = '';
    const screen = waiting(t('Publier une création'), () => t('Lecture de {file}…', { file: name }));
    const refused: string[] = [];
    const added: string[] = [];
    let why = '';
    for (const file of picked) {
      if (draft.parties.length >= WORK_PARTS_MAX) break;
      name = path.basename(file);
      host.redraw();
      try {
        const found = await inspectWorkFile(file, host.unpack, path.join(host.dataDir, 'catalogue-recu', 'controle'));
        if (found.refus) {
          refused.push(found.refus.file);
          why = REFUSED_FILE[found.refus.why]();
          continue;
        }
        const part: DraftPart = { sorte: suggestWorkKind(file), nom: name, taille: found.taille, sha256: found.sha256, url: '', permission: 'telechargement', apercus: [], ...(found.script.length ? { script: found.script.length } : {}) };
        const at = draft.parties.findIndex((p) => p.nom.toLowerCase() === name.toLowerCase());
        // Le même nom choisi à nouveau : le fichier neuf, l'adresse et les aperçus gardés.
        if (at < 0) draft.parties.push(part);
        else draft.parties[at] = { ...draft.parties[at]!, taille: part.taille, sha256: part.sha256, script: part.script };
        if (!draft.titre && isTableKind(part.sorte)) draft.titre = name.replace(/\.[^.]+$/, '');
        // Ce que le fichier dit de lui-même (version de VPX, format du média) : coché sans rien demander.
        draft.proprietes = readWorkProps(mergeDeduced(draft.proprietes, deduceFileProps(file, part.sorte)));
        added.push(name);
      } catch (error) {
        refused.push(name);
        why = (error as Error).message;
      }
    }
    flash = refused.length ? { text: why, detail: refused.join(' · '), tone: 'error' } : undefined;
    keepDraft();
    // Parti ailleurs entre-temps : le brouillon est à jour, l'écran ne revient pas de force.
    // Le fichier est ajouté : l'étape suivante demande tout de suite son lien de téléchargement direct (on peut la passer).
    if (library.showing(screen)) (refused.length ? showDraft : () => askLinks(added))();
  }

  /** Demande, un fichier après l'autre, le lien de téléchargement direct des fichiers qui viennent d'être ajoutés. */
  function askLinks(names: string[]): void {
    const at = draft.parties.findIndex((p) => names.includes(p.nom) && partsWithoutAddress([p]).length);
    if (at < 0) return showDraft();
    askAddress(at, () => showDraft(), () => askLinks(names), true);
  }

  /** Retire du service les images d'un brouillon abandonné (sans attendre le ménage du service). */
  function releaseGallery(): void {
    for (const image of [...(draft.galerie ?? []), ...(draft.animes ?? [])]) void catalog.removeImage?.(image.id);
  }

  /** Sans image fixe, plus d'animation ni de vidéo (la fiche ne les montrerait pas) ; une vidéo dont l'affiche est partie prend la première image fixe. */
  function settleGallery(): void {
    const stills = draft.galerie ?? [];
    if (!stills.length) {
      for (const image of draft.animes ?? []) void catalog.removeImage?.(image.id);
      draft.animes = undefined;
      draft.videos = undefined;
      return;
    }
    if (draft.videos) draft.videos = draft.videos.map((v) => (stills.some((i) => i.id === v.affiche) ? v : { ...v, affiche: stills[0]!.id }));
  }

  /** Prépare les images choisies (réduites, sans métadonnées) et les envoie : le service rend leur identifiant. */
  async function addImages(): Promise<void> {
    const gallery = host.gallery;
    if (!gallery || !catalog.sendImage) return showDraft();
    const picked = await library.pick({ title: t('Galerie : choisir des images'), icon: 'image', purpose: tLater('Galerie d’une création'), mode: 'files', filter: { label: t('Images'), extensions: [...GALLERY_PICK_EXTENSIONS, ...ANIMATION_PICK_EXTENSIONS] }, start: 'desktop' });
    if (!picked?.length) return showDraft();
    let name = '';
    let sending = false;
    const screen = waiting(t('Publier une création'), () => (sending ? t('Envoi de {file}…', { file: name }) : t('Préparation de {file}…', { file: name })));
    const refused: string[] = [];
    let why = '';
    for (const file of picked) {
      name = path.basename(file);
      sending = false;
      host.redraw();
      // Laisse l'écran se dessiner avant la lecture de l'image.
      await new Promise((resolve) => setImmediate(resolve));
      if (/\.(gif|webp)$/i.test(file)) {
        // Une animation accompagne une image fixe : sans elle, une ancienne borne ne verrait pas la fiche.
        if (!draft.galerie?.length) {
          refused.push(name);
          why = t('Ajoute d’abord une image ordinaire (JPEG ou PNG) : l’animation vient en plus, jamais seule');
          continue;
        }
        if ((draft.animes?.length ?? 0) >= ANIM_MAX) {
          refused.push(name);
          why = t('Trois images animées au plus');
          continue;
        }
        let motion: AnimationPrepared;
        try {
          motion = await prepareAnimation(file, host.animation);
        } catch {
          motion = { ok: false, why: 'illisible' };
        }
        if (!motion.ok) {
          refused.push(name);
          why = ANIMATION_PROBLEM[motion.why]();
          continue;
        }
        sending = true;
        host.redraw();
        const done = await catalog.sendImage(motion.image, motion.mini);
        if (!done.ok) {
          refused.push(name);
          why = refusedService(done.why);
          if (done.why !== 'image') break;
          continue;
        }
        if (draft.animes?.some((i) => i.id === done.id)) continue;
        gallery.keep(done.id, 'g', motion.image.data, motion.image.type);
        gallery.keep(done.id, 'm', motion.mini.data, motion.mini.type);
        draft.animes = [...(draft.animes ?? []), { id: done.id, sha256: motion.image.sha256, mini: motion.mini.sha256 }];
        keepDraft();
        continue;
      }
      if ((draft.galerie?.length ?? 0) >= GALLERY_MAX) break;
      let prepared: GalleryPrepared;
      try {
        prepared = (host.prepareImage ?? ((f: string) => prepareGalleryImage(f)))(file);
      } catch {
        prepared = { ok: false, why: 'illisible' };
      }
      if (!prepared.ok) {
        refused.push(name);
        why = IMAGE_PROBLEM[prepared.why]();
        continue;
      }
      sending = true;
      host.redraw();
      const sent = await catalog.sendImage(prepared.image, prepared.mini);
      if (!sent.ok) {
        refused.push(name);
        why = refusedService(sent.why);
        // Hors ligne, accès refusé, quota atteint : les images suivantes seraient refusées de même.
        if (sent.why !== 'image') break;
        continue;
      }
      if (draft.galerie?.some((i) => i.id === sent.id)) continue;
      gallery.keep(sent.id, 'g', prepared.image.data, prepared.image.type);
      gallery.keep(sent.id, 'm', prepared.mini.data, prepared.mini.type);
      draft.galerie = [...(draft.galerie ?? []), { id: sent.id, sha256: prepared.image.sha256, mini: prepared.mini.sha256 }];
      keepDraft();
    }
    flash = refused.length ? { text: why, detail: refused.join(' · '), tone: 'error' } : undefined;
    keepDraft();
    if (library.showing(screen)) showDraft();
  }

  /** Une image de la galerie : la mettre en tête, la déplacer, la retirer. */
  function buildImage(i: number): Built {
    const list = draft.galerie ?? [];
    const image = list[i];
    if (!image || !host.gallery) return buildDraft();
    const here = (to: number) => () => open(() => buildImage(to));
    const move = (to: number) => edit(() => list.splice(to, 0, list.splice(i, 1)[0]!), here(to));
    return {
      heading: t('Image {n}', { n: i + 1 }),
      icon: 'image',
      subheading: i === 0 ? t('Image principale') : t('Image {n} sur {count}', { n: i + 1, count: list.length }),
      sections: [...flashSection()],
      media: { cards: [{ title: t('Image {n}', { n: i + 1 }), thumb: host.gallery.thumb(image.id, 'g') }], large: true },
      actions: [
        ...(i > 0 ? [{ label: t('En faire l’image principale'), detail: t('Sa miniature représente la création dans la liste'), icon: 'star' as const, run: () => move(0) }] : []),
        ...(i > 0 ? [{ label: t('Déplacer avant'), run: () => move(i - 1) }] : []),
        ...(i < list.length - 1 ? [{ label: t('Déplacer après'), run: () => move(i + 1) }] : []),
        { label: t('Retirer cette image'), icon: 'close', run: () => edit(() => (list.splice(i, 1), (draft.galerie = list.length ? list : undefined), void catalog.removeImage?.(image.id), settleGallery())) },
        { label: t('Retour'), icon: 'back', run: () => showDraft() },
      ],
      back: () => showDraft(),
    };
  }

  /** Une animation ou une vidéo du brouillon : la voir, la retirer. */
  function buildMotion(kind: 'anime' | 'video', i: number): Built {
    const list = kind === 'anime' ? draft.animes : draft.videos;
    const item = list?.[i];
    if (!item || !host.gallery) return buildDraft();
    const id = kind === 'anime' ? (item as WorkImage).id : (item as WorkVideo).affiche;
    const title = kind === 'anime' ? t('Animation {n}', { n: i + 1 }) : t('Vidéo {n}', { n: i + 1 });
    const remove = () => {
      list!.splice(i, 1);
      if (kind === 'anime') {
        draft.animes = list!.length ? (list as WorkImage[]) : undefined;
        void catalog.removeImage?.((item as WorkImage).id);
      } else draft.videos = list!.length ? (list as WorkVideo[]) : undefined;
    };
    const poster = host.gallery.thumb(id, 'g');
    return {
      heading: title,
      icon: 'image',
      subheading: kind === 'video' ? formatSize((item as WorkVideo).taille) + ' · ' + hostOf((item as WorkVideo).url) : t('Hébergée par Cyber Pinball'),
      sections: [...flashSection()],
      media: { cards: [{ title, thumb: kind === 'anime' ? poster : { ...poster, animated: true } }], large: true },
      actions: [
        { label: kind === 'anime' ? t('Retirer cette animation') : t('Retirer cette vidéo'), icon: 'close', run: () => edit(remove) },
        { label: t('Retour'), icon: 'back', run: () => showDraft() },
      ],
      back: () => showDraft(),
    };
  }

  /** Le lien d'une vidéo d'aperçu : la borne la lit, la vérifie (taille, type, durée) et n'en garde que le lien, l'empreinte et la durée. */
  function askVideo(): void {
    const stills = draft.galerie ?? [];
    const videos = host.videos;
    if (!videos || !stills.length) return showDraft();
    ask(t('Publier une création'), t('Lien de la vidéo'), '', (typed) => {
      const url = catalogUrl(typed);
      if (!url) {
        say(t('Lien refusé : il doit commencer par https://'));
        return showDraft();
      }
      const screen = waiting(t('Publier une création'), () => t('Lecture de la vidéo…'));
      void videos.probe(url).then((r) => {
        if (!r.ok) say(VIDEO_PROBLEM[r.why]());
        else {
          draft.videos = [...(draft.videos ?? []), { url: r.url, taille: r.taille, sha256: r.sha256, duree: r.duree, affiche: stills[0]!.id }];
          flash = undefined;
          keepDraft();
        }
        if (library.showing(screen)) showDraft();
      });
    }, () => showDraft(), t('Le lien direct d’une courte vidéo (MP4 ou WebM, 20 secondes et 12 Mo au plus) : elle reste chez toi. La borne la lit une fois pour en noter l’empreinte, puis la montre en boucle, sans le son, avec la première image fixe de ta galerie en attendant.'));
  }

  function addLink(): void {
    ask(t('Publier une création'), t('Lien de la page de présentation'), '', (typed) => {
      const url = catalogUrl(typed);
      if (!url) {
        say(t('Lien refusé : il doit commencer par https://'));
        return showDraft();
      }
      // Une adresse qui finit par le nom d'un fichier de la liste : c'est sans doute son adresse de téléchargement.
      const at = partOfFileLink(url, draft.parties);
      if (at !== undefined) return open(() => buildLinkIsFile(url, at));
      edit(() => (draft.liens = [...new Set([...(draft.liens ?? []), url])]));
    }, () => showDraft(), t('La page qui présente ta création : ta page, un fil de forum, au choix. Le lien d’un fichier se donne avec « Lien de téléchargement direct de… ».'));
  }

  /** Le lien collé ressemble à un fichier de la liste : l'utiliser pour son adresse, ou le garder comme page. */
  function buildLinkIsFile(url: string, at: number): Built {
    const part = draft.parties[at]!;
    const back = () => showDraft();
    return {
      heading: t('Publier une création'),
      icon: 'link',
      subheading: hostOf(url),
      lead: t('Ce lien se termine comme {file} : c’est peut-être son lien de téléchargement direct.', { file: part.nom }),
      sections: [{ rows: [{ text: url, icon: 'link' }] }],
      actions: [
        { label: t('L’utiliser comme lien de téléchargement direct de {file}', { file: part.nom }), tone: 'ok', run: () => edit(() => (part.url = url)) },
        { label: t('La garder comme lien de page'), run: () => edit(() => (draft.liens = [...new Set([...(draft.liens ?? []), url])])) },
        { label: t('Annuler'), icon: 'back', run: back },
      ],
      back,
    };
  }

  /** Le lien de téléchargement direct d'un fichier de la liste : le fichier est déjà en ligne, on colle le lien qui le télécharge. */
  function askAddress(i: number, back: () => void = () => showDraft(), done: () => void = () => showDraft(), later = false): void {
    const part = draft.parties[i];
    if (!part) return showDraft();
    if (isPagePart(part)) return askPage(i, back, done, later);
    const lead = t('Le fichier doit déjà être en ligne : ta page VPUniverse, une release GitHub, Google Drive ou Dropbox. Colle ici le lien direct qui télécharge le fichier lui-même, en https, par exemple https://exemple.com/{file}. Ce n’est pas la page qui présente ta création : elle se donne à part, avec « Lien de la page de présentation… ». Le Catalogue ne garde que ce lien.', { file: part.nom });
    ask(part.nom, t('Lien de téléchargement direct'), part.url, (typed) => {
      const url = catalogUrl(typed);
      if (url && linkIsPage(url)) {
        say(t('Ce lien mène à une page, pas au fichier : colle le lien qui télécharge le fichier lui-même.'));
        return back();
      }
      if (url) return edit(() => (part.url = url), done);
      say(t('Lien refusé : il doit commencer par https://'));
      back();
    }, back, later ? `${lead} ${t('Pour le donner plus tard, reviens en arrière : la ligne du fichier garde « + Lien de téléchargement direct ».')}` : lead);
  }

  /** Mode « par ma page » : l'adresse de la page où le joueur prend le fichier. Une page est attendue : aucun refus de lien de page. */
  function askPage(i: number, back: () => void, done: () => void, later: boolean): void {
    const part = draft.parties[i];
    if (!part) return showDraft();
    const lead = t('Colle ici l’adresse, en https, de la page où le joueur prend {file} : ta page VPUniverse, ton site, ta page de dons… Cyber Pinball l’ouvre dans son navigateur, puis installe le fichier dès qu’il arrive dans Téléchargements, après l’avoir vérifié (taille et empreinte relevées sur ton PC). Le joueur ne l’installe pas en un geste.', { file: part.nom });
    ask(part.nom, t('Adresse de ta page'), part.url, (typed) => {
      const url = catalogUrl(typed);
      if (url) return edit(() => (part.url = url), done);
      say(t('Lien refusé : il doit commencer par https://'));
      back();
    }, back, later ? `${lead} ${t('Pour la donner plus tard, reviens en arrière : la ligne du fichier garde « + Adresse de ta page ».')}` : lead);
  }

  /**
   * Comment le joueur reçoit ce fichier : par un lien direct (la borne le télécharge et l'installe en un geste), ou par ta
   * page uniquement (visites, dons, compte chez toi). Un changement de mode efface l'adresse : elle ne désigne plus la même chose.
   */
  function buildMode(i: number): Built {
    const part = draft.parties[i];
    if (!part) return buildDraft();
    const here = () => open(() => buildPart(i));
    const page = isPagePart(part);
    const choose = (to: WorkPart['permission']) => (): void => {
      if (part.permission === to) return here();
      edit(() => {
        part.permission = to;
        part.url = '';
      }, () => askAddress(i, here, here));
    };
    return {
      heading: part.nom,
      icon: 'lock',
      subheading: t('Comment le joueur reçoit ce fichier'),
      lead: t('Dans les deux cas, ton fichier reste chez toi : Cyber Pinball relève seulement sa taille et son empreinte, et vérifie que le joueur reçoit bien le même.'),
      sections: [
        {
          rows: [
            { text: t('Lien de téléchargement direct'), detail: t('Le joueur installe en un geste : la borne télécharge ton fichier, le vérifie et le range. Le fichier doit déjà être en ligne'), icon: 'import', ...(page ? {} : { tone: 'ok' as const, badges: [t('Choisi')] }), action: 0, pick: true },
            { text: t('Par ma page uniquement'), detail: t('Le joueur passe par ta page (visites, dons, compte chez toi) : pas d’installation en un geste. La borne ouvre ta page ; dès que le fichier arrive dans Téléchargements, elle le vérifie et l’installe'), icon: 'globe', ...(page ? { tone: 'ok' as const, badges: [t('Choisi')] } : {}), action: 1, pick: true },
          ],
        },
      ],
      actions: [
        { label: t('Lien de téléchargement direct'), detail: t('Installation en un geste pour le joueur'), icon: 'import', run: choose('telechargement') },
        { label: t('Par ma page uniquement'), detail: t('Le joueur télécharge sur ta page, la borne l’installe à l’arrivée'), icon: 'globe', run: choose('reference') },
        { label: t('Retour'), icon: 'back', run: here },
      ],
      back: here,
    };
  }

  /** Le lien d'une image qui montre un fichier (hors galerie) : elle reste chez le créateur, comme le fichier. */
  function askPreview(i: number, back: () => void = () => showDraft()): void {
    const part = draft.parties[i];
    if (!part) return showDraft();
    ask(part.nom, t('Lien d’une image d’aperçu'), '', (typed) => {
      const url = catalogUrl(typed);
      if (url) return edit(() => part.apercus.push(url), back);
      say(t('Lien refusé : il doit commencer par https://'));
      back();
    }, back, t('Le lien (en https) d’une image qui montre ce fichier : elle reste chez toi, comme le fichier. Les images de la galerie se donnent à part, avec « Ajouter des images… ».'));
  }

  // ---------- Une partie du brouillon ----------

  function buildPart(i: number): Built {
    const part = draft.parties[i];
    if (!part) return buildDraft();
    const here = () => open(() => buildPart(i));
    const own = isImageFile(part.nom);
    const previews = partPreviews(part);
    return {
      heading: part.nom,
      icon: 'folder',
      subheading: `${KIND(part.sorte)} · ${formatSize(part.taille)}`,
      sections: [
        ...flashSection(),
        {
          rows: [
            isPagePart(part)
              ? { text: part.url || t('Adresse de ta page à donner'), detail: t('La page où le joueur prend le fichier'), icon: 'globe' as const }
              : { text: part.url || t('Lien de téléchargement direct à donner'), detail: t('Où le fichier se télécharge'), icon: 'link' as const },
            ...(own && part.url ? [{ text: t('Aperçu : le fichier lui-même'), detail: t('Un fichier image est son propre aperçu : rien à ajouter'), icon: 'check' as const }] : []),
            ...(partsWithoutPreview([part], withGallery()).length ? [{ text: t('Image d’aperçu à donner'), detail: t('Une image qui montre ce fichier'), icon: 'image' as const }] : []),
            { text: isPagePart(part) ? t('Par ma page uniquement') : t('Lien de téléchargement direct'), detail: isPagePart(part) ? t('Pas d’installation en un geste : le joueur prend le fichier sur ta page, la borne le vérifie à son arrivée') : t('Cyber Pinball peut le télécharger pour le joueur, qui l’installe en un geste'), icon: 'check' },
          ],
        },
      ],
      ...(previews.length ? { media: { cards: previews.map((url, n) => ({ title: own ? t('Le fichier lui-même') : t('Aperçu {n}', { n: n + 1 }), thumb: host.previews.thumb(url), facts: hostOf(url) })) } } : {}),
      actions: [
        isPagePart(part)
          ? { label: t('Adresse de ta page…'), detail: t('La page où le joueur prend le fichier, en https'), icon: 'globe', run: () => askAddress(i, here, here) }
          : { label: t('Lien de téléchargement direct…'), detail: t('Télécharge le fichier lui-même : lien direct, en https. Le fichier doit déjà être en ligne'), icon: 'link', run: () => askAddress(i, here, here) },
        { label: t('Mode de téléchargement…'), detail: isPagePart(part) ? t('Par ma page uniquement : le joueur passe par ta page') : t('Lien de téléchargement direct : le joueur installe en un geste'), icon: 'lock', opens: false as const, run: () => open(() => buildMode(i)) },
        { label: t('Changer de catégorie…'), detail: KIND(part.sorte), icon: 'layers', opens: false as const, run: () => open(() => buildKindGroups(part.sorte, part.nom, (kind) => edit(() => (part.sorte = kind), here), here, open)) },
        ...(!own && part.apercus.length < WORK_PREVIEWS_MAX ? [{ label: t('Lien d’une image d’aperçu…'), detail: t('Une image qui montre ce fichier, hors de la galerie : son lien en https ; elle reste chez toi'), icon: 'image' as const, run: () => askPreview(i, here) }] : []),
        ...(!own && part.apercus.length ? [{ label: t('Retirer l’aperçu {n} ({host})', { n: part.apercus.length, host: hostOf(part.apercus.at(-1) ?? '') }), icon: 'eye-off' as const, run: () => edit(() => part.apercus.pop(), here) }] : []),
        { label: t('Retirer ce fichier'), icon: 'close', run: () => edit(() => draft.parties.splice(i, 1)) },
        { label: t('Retour'), icon: 'back', run: () => edit(() => undefined) },
      ],
      back: () => edit(() => undefined),
    };
  }

  function send(): void {
    const read = sheetOfDraft();
    if ('problem' in read) {
      // Les liens d'abord : un aperçu manquant ne cache pas un fichier sans lien. Chaque avertissement nomme les fichiers en cause et le geste réel.
      const missing = read.problem === 'adresse' || read.problem === 'apercu' ? withoutAddress() : [];
      const unseen = read.problem === 'apercu' ? partsWithoutPreview(draft.parties, withGallery()) : [];
      if (!missing.length && unseen.length) {
        say(t('Il manque l’image d’aperçu de : {files}', { files: unseen.map((p) => p.nom).join(' · ') }), 'error', t('Appuie sur « Lien d’une image d’aperçu de… » dans les actions : donne le lien en https d’une image qui montre le fichier ; elle reste chez toi, comme le fichier. Un fichier image (png, jpg, webp…) est son propre aperçu : il n’en demande pas.') + (host.gallery && catalog.sendImage ? ' ' + t('Une image dans la galerie (« Ajouter des images… ») en tient lieu pour tous tes fichiers.') : ''));
        return showDraft(Math.max(0, buildDraft().actions.findIndex((a) => a.key?.startsWith('apercu-'))));
      }
      if (missing.length) {
        const files = missing.map((p) => p.nom).join(' · ');
        if (missing.some((p) => isPagePart(p))) {
          say(t('L’adresse de la page manque pour : {files}', { files }), 'error', t('Appuie sur « Adresse de la page de… » dans les actions : la page où le joueur prend le fichier. Les fichiers qui passent par un lien direct demandent « Lien de téléchargement direct de… ».'));
        } else {
          say(t('Il manque le lien de téléchargement direct de : {files}', { files }), 'error', t('Appuie sur « Lien de téléchargement direct de… » dans les actions : il télécharge le fichier lui-même (la page de présentation se donne à part). Le fichier doit déjà être en ligne : ta page VPUniverse, une release GitHub, Google Drive ou Dropbox.'));
        }
        return showDraft(Math.max(0, buildDraft().actions.findIndex((a) => a.key?.startsWith('adresse-'))));
      }
      const names = draft.parties.map((p) => p.nom.toLowerCase());
      const twins = read.problem === 'fichier' ? draft.parties.filter((p) => names.filter((n) => n === p.nom.toLowerCase()).length > 1).map((p) => p.nom) : [];
      say(PROBLEM[read.problem](), 'error', twins.length ? twins.join(' · ') : undefined);
      return showDraft();
    }
    const screen = waiting(t('Publier une création'), () => t('Envoi de la fiche…'));
    const editing = draft.modifie;
    const wasPublished = draft.modifieEtat === 'publiee';
    void (editing ? catalog.modify(editing, read.sheet) : catalog.deposit(read.sheet)).then((r) => {
      if (!r.ok) say(refusedService(r.why));
      else {
        dropDraft();
        say(editing ? (wasPublished ? t('Modification envoyée : ta version publiée reste en ligne jusqu’à son contrôle') : t('Modification envoyée : l’équipe la contrôle avant de publier')) : t('Envoyée : l’équipe la contrôle avant de la publier'), 'ok');
      }
      if (!library.showing(screen)) return;
      if (r.ok) showMine(r.works);
      else showDraft();
    });
  }

  // ---------- Mes créations ----------

  /** Charge la fiche déposée dans le brouillon pour la modifier : un seul brouillon à la fois. */
  async function startEdit(work: OwnWork, works: OwnWork[], at: number): Promise<void> {
    if (draft.modifie !== work.id && (draft.parties.length || draft.titre)) {
      say(t('Termine d’abord ton brouillon en cours (ou efface-le) avant de modifier une création'));
      return showMine(works, at);
    }
    if (draft.modifie === work.id) return showDraft();
    const screen = waiting(work.titre, () => t('Lecture de ta création…'), () => showMine(works, at));
    const r = await catalog.readWork(work.id);
    if (!library.showing(screen)) return;
    if (!r.ok) {
      say(refusedService(r.why));
      return showMine(works, at);
    }
    if (r.fiche.pack) {
      say(t('Un pack ne se modifie pas ici : refais-le avec « Publier un pack… »'));
      return showMine(works, at);
    }
    flash = undefined;
    draft = {
      titre: r.fiche.titre,
      texte: r.fiche.texte,
      version: r.fiche.version,
      ...(r.fiche.tables ? { tables: r.fiche.tables } : {}),
      ...(r.fiche.proprietes ? { proprietes: r.fiche.proprietes } : {}),
      ...(r.fiche.liens ? { liens: r.fiche.liens } : {}),
      // Une création refusée a perdu ses images au service : la galerie est à renvoyer.
      ...(r.fiche.galerie && r.etat !== 'refusee' ? { galerie: r.fiche.galerie } : {}),
      parties: r.fiche.parties.map((p) => ({ ...p, apercus: [...p.apercus] })),
      modifie: work.id,
      modifieEtat: r.etat,
    };
    keepDraft();
    showDraft();
  }

  const showMine = (works: OwnWork[], at = 0) => open(() => buildMine(works), at);

  function openMine(): void {
    flash = undefined;
    const screen = waiting(t('Mes créations'), () => t('Lecture de tes créations…'), () => home());
    void catalog.myWorks().then((r) => {
      if (!library.showing(screen)) return;
      if (r.ok) return showMine(r.works);
      say(refusedService(r.why));
      open(() => buildMine([]));
    });
  }

  function buildMine(works: OwnWork[]): Built {
    const listed = works.filter((w) => w.etat !== 'retiree');
    const back = () => home();
    return {
      heading: t('Mes créations'),
      icon: 'star',
      sections: [
        ...flashSection(),
        {
          rows: listed.length
            ? listed.map((w, i) => ({ text: w.titre, detail: w.etat === 'refusee' && w.motif ? t('Motif : {reason}', { reason: w.motif }) : w.equipe ? t('Version {version} · modifiée par l’équipe le {date}', { version: w.version, date: formatDate(w.equipe, { dateStyle: 'medium' }) }) : t('Version {version}', { version: w.version }), badges: [stateBadge(w.etat, w.modification === true)], icon: 'folder' as const, action: i, pick: true }))
            : flash?.tone === 'error'
              ? []
              : [{ text: t('Aucune création pour l’instant'), tone: 'quiet' as const }],
        },
      ],
      actions: [...listed.map((w, i) => ({ label: w.titre, key: w.id, run: () => open(() => buildWithdraw(w, works, i)) })), { label: t('Retour'), icon: 'back' as const, run: back }],
      back,
    };
  }

  function buildWithdraw(work: OwnWork, works: OwnWork[], at: number): Built {
    const back = () => showMine(works, at);
    return {
      heading: work.titre,
      icon: 'folder',
      subheading: stateBadge(work.etat, work.modification === true),
      sections: [{ rows: [...(work.equipe ? [{ text: t('L’équipe a modifié ta création le {date}', { date: formatDate(work.equipe, { dateStyle: 'medium' }) }), detail: t('Rien n’est public : tu vois ici ce qui a changé, ouvre « Modifier cette création » pour le relire'), icon: 'info' as const }] : []), ...(work.motifModification ? [{ text: t('Modification refusée : {reason}', { reason: work.motifModification }), detail: t('Ta version publiée est restée en ligne'), icon: 'alert' as const }] : []), { text: t('La retirer du Catalogue'), detail: t('Les copies déjà installées restent chez les joueurs'), icon: 'info' }, ...(work.motif ? [{ text: t('Motif : {reason}', { reason: work.motif }), icon: 'alert' as const }] : [])] }],
      actions: [
        { label: t('Retour'), icon: 'back', run: back },
        ...(work.etat !== 'retiree' ? [{ label: t('Modifier cette création'), detail: work.etat === 'publiee' ? t('Ta version publiée reste en ligne jusqu’au contrôle de la modification') : t('Change la fiche déposée : fichiers, liens, tables, images'), icon: 'edit' as const, run: () => void startEdit(work, works, at) }] : []),
        {
          label: t('Retirer cette création'),
          icon: 'close',
          sends: 'confirmation',
          run: () => {
            const screen = waiting(work.titre, () => t('Retrait…'));
            void catalog.withdraw(work.id).then((r) => {
              if (r.ok) say(t('Création retirée'), 'ok');
              else say(refusedService(r.why));
              if (library.showing(screen)) showMine(r.ok ? r.works : works);
            });
          },
        },
      ],
      back,
    };
  }

  // ---------- Une création publiée, et son installation ----------

  /** La table de ce PC qui répond à une table compatible ; son jeu de la VPS d'abord, sinon son titre. */
  function targetTable(target: WorkTarget): InstalledTable | undefined {
    const tables = host.tables();
    const title = target.titre.toLowerCase();
    return (target.vps ? tables.find((x) => x.vps === target.vps) : undefined) ?? tables.find((x) => x.title.toLowerCase() === title);
  }

  /** Le nom d'une table compatible : son titre, et l'auteur et la version quand la création ne va qu'avec elle. */
  const targetLabel = (x: WorkTarget): string => (x.vpsVersion && (x.auteur || x.version) ? `${x.titre} (${[x.auteur, x.version].filter(Boolean).join(' · ')})` : x.titre);

  /**
   * Un média va dans le dossier de sa table sous le nom qu'elle attend (« (Backglass) <table>.png ») : le joueur
   * n'a rien à ranger. Les autres fichiers gardent leur nom ; le plan d'ajout les range.
   */
  function placeMedias(s: WorkSheet, files: string[], table: string | undefined): string[] {
    if (!table) return files;
    const used = new Set<string>();
    return files.map((file, i) => {
      const type = mediaTypeOfKind(s.parties[i]!.sorte);
      if (!type || !mediaKind(file)) return file;
      const dest = path.join(path.dirname(file), mediaTargetName(tableBaseName(table), type, path.extname(file)));
      if (used.has(dest.toLowerCase()) || fs.existsSync(dest)) return file;
      try {
        renameWithRetry(file, dest);
        used.add(dest.toLowerCase());
        return dest;
      } catch {
        return file;
      }
    });
  }

  /** `opts.table` : la table à laquelle la création est destinée, choisie avant (fiche d'une table : « Va avec »). */
  function openWork(work: CatalogWork, creator: string, exit: () => void, opts: { table?: InstalledTable } = {}): void {
    flash = undefined;
    if (work.fiche?.pack && host.packInstall) return host.packInstall.openPack(work, creator, exit, { ...(opts.table ? { table: opts.table } : {}), refused: refusedService });
    let forced = opts.table;
    const sheet = work.fiche;
    const ready = new Map<number, string>();
    // Ce qui est déjà chez le joueur (creator-recognition.ts), et l'attente dans Téléchargements des fichiers pris sur leur page.
    const present = new Map<number, Found>();
    let receiving: DownloadsAwaiter | undefined;
    const back = (): void => {
      receiving?.stop();
      receiving = undefined;
      exit();
    };
    const view = (at = 0) => open(build, at);
    const build = (): Built => (sheet ? buildSheet(sheet) : { heading: work.titre, icon: 'folder', subheading: creator, sections: [{ rows: [{ text: t('Cette création n’a pas encore de fichiers'), tone: 'quiet' }] }], actions: [{ label: t('Retour'), icon: 'back', run: back }], back });

    function outcome(r: PartResult, name: string): boolean {
      if (r.ok) return true;
      if (r.why === 'cancelled') return false;
      say(r.why === 'network' ? t('Téléchargement interrompu : relance, il reprendra là') : r.why === 'hash' ? t('Ce n’est pas le fichier publié : il a changé, ou il est incomplet') : REFUSED_FILE[r.why](), 'error', name);
      return false;
    }

    /** Les parties à adresse directe, une à une ; puis celles du navigateur, ou le plan d'ajout. */
    async function fetchAll(s: WorkSheet): Promise<void> {
      flash = undefined;
      const stop = new AbortController();
      let text = '';
      const screen = waiting(work.titre, () => text, () => {
        stop.abort();
        view();
      });
      for (const [i, part] of s.parties.entries()) {
        if (ready.has(i) || needsBrowser(part) || identical(i)) continue;
        let shown = -1;
        const progress = (got: number) => {
          const percent = Math.floor((got / part.taille) * 100);
          if (percent === shown) return;
          shown = percent;
          text = t('Téléchargement de {file} : {percent} %', { file: part.nom, percent });
          host.redraw();
        };
        progress(0);
        const r = await installer.download(work.id, part, progress, stop.signal);
        if (stop.signal.aborted) return;
        if (outcome(r, part.nom) && r.ok) ready.set(i, r.file);
        else break;
      }
      if (!library.showing(screen)) return;
      if (complete(s)) return finish(s);
      view();
    }

    async function chooseFile(s: WorkSheet, i: number): Promise<void> {
      const part = s.parties[i]!;
      const picked = await library.pick({ title: t('Installer : choisir {file}', { file: part.nom }), icon: 'import', purpose: tLater('Installer une création du Catalogue'), mode: 'file' });
      if (!picked?.[0]) return view();
      const screen = waiting(work.titre, () => t('Vérification de {file}…', { file: part.nom }));
      flash = undefined;
      const r = await installer.take(work.id, part, picked[0]);
      if (outcome(r, part.nom) && r.ok) ready.set(i, r.file);
      if (library.showing(screen)) view();
    }

    /** Cette partie est déjà chez le joueur, à l'identique : rien à télécharger ni à ranger. */
    const identical = (i: number): boolean => present.get(i)?.presence === 'same';
    /** Tout ce qui manque est reçu. */
    const complete = (s: WorkSheet): boolean => s.parties.every((_, i) => ready.has(i) || identical(i));

    /** Compare les fichiers de la fiche à ceux déjà rangés chez le joueur (empreintes mémorisées). */
    function recognize(s: WorkSheet): void {
      void host.recognition?.installed(s, host.tables().map((x) => x.file), matches(s).map((x) => x.file)).then((found) => {
        present.clear();
        for (const [i, f] of found) present.set(i, f);
        if (library.showing(build)) host.redraw();
      });
    }

    /** Les parties prises sur leur page arrivent dans Téléchargements : reconnues à leur empreinte, l'installation reprend seule. */
    function receive(s: WorkSheet): void {
      if (receiving || !host.recognition) return;
      receiving = host.recognition.receive(
        () => s.parties.flatMap((part, i) => (needsBrowser(part) && !ready.has(i) && !identical(i) ? [{ key: i, part }] : [])),
        (i, file) => void arrived(s, i, file),
        // Ce qui arrive sous le nom ou à la taille du fichier, sans en être : refusé en clair, jamais installé.
        (i) => {
          say(t('Ce n’est pas le fichier publié : le fichier reçu n’a pas la bonne empreinte, il n’est pas installé'), 'error', s.parties[i]?.nom);
          if (library.showing(build)) host.redraw();
        },
      );
    }

    async function arrived(s: WorkSheet, i: number, file: string): Promise<void> {
      const part = s.parties[i]!;
      const r = await installer.take(work.id, part, file);
      if (!outcome(r, part.nom) || !r.ok) return;
      ready.set(i, r.file);
      if (!library.showing(build)) return;
      flash = undefined;
      if (complete(s)) {
        receiving?.stop();
        receiving = undefined;
        return finish(s);
      }
      host.redraw();
    }

    /** Les tables de ce PC compatibles avec la création ; vide pour une création qui apporte sa table. */
    const matches = (s: WorkSheet): InstalledTable[] => (s.parties.some((p) => isTableKind(p.sorte)) ? [] : forced ? [forced] : [...new Map((s.tables ?? []).flatMap((x) => targetTable(x) ?? []).map((x) => [x.file, x])).values()]);

    function finish(s: WorkSheet): void {
      const found = matches(s);
      if (found.length > 1) return chooseTable(s, found);
      install(s, found[0]?.file);
    }

    /**
     * Les tables de ce PC pour cette création : celles qui lui conviennent d'abord (même version, plus récentes, plus anciennes),
     * puis celles d'autres jeux, marquées « Autre jeu » avec leur avertissement. Choisir n'installe rien : la fiche se réaffiche.
     */
    function chooseMine(s: WorkSheet): void {
      const db = host.vpsCached?.();
      const mine = new Map(host.tables().map((x) => [x.file, x]));
      const ranked = rankTables(s, host.tables().map((x) => ({ ...fitSubjectOf(x, db), file: x.file })));
      const fits = ranked.filter((r) => r.fit.level !== 'autre-jeu');
      const others = ranked.filter((r) => r.fit.level === 'autre-jeu');
      const pick = (file: string): void => {
        forced = mine.get(file);
        recognize(s);
        view();
      };
      const actions: Action[] = [];
      const rows = (list: typeof ranked): Row[] =>
        list.map((r) => {
          const label = fitLabel(r.fit.level);
          const at = actions.push({ label: r.table.title, key: `table-${actions.length}`, run: () => pick(r.table.file) }) - 1;
          return { text: r.table.title, detail: r.fit.level === 'autre-jeu' ? otherGameWarning() : label.label, icon: 'tables' as const, tone: label.tone === 'warning' ? ('warning' as const) : label.tone === 'ok' ? ('ok' as const) : undefined, badges: [label.label], action: at, pick: true, ...(forced?.file === r.table.file ? { tone: 'info' as const } : {}) };
        });
      open(() => {
        actions.length = 0;
        const sections: Section[] = [];
        if (fits.length) sections.push({ title: t('Conviennent'), rows: rows(fits) });
        if (others.length) sections.push({ title: t('Tes tables d’autres jeux'), rows: rows(others) });
        if (!sections.length) sections.push({ rows: [{ text: t('Aucune table sur ce PC'), tone: 'quiet' }] });
        return { heading: t('Ajouter à une de mes tables'), icon: 'tables', subheading: work.titre, lead: others.length ? t('Une table d’un autre jeu reçoit la création, mais l’écran risque de ne pas suivre la partie.') : undefined, sections, actions: [...actions, { label: t('Retour'), icon: 'back', run: () => view() }], back: () => view() };
      });
    }

    function chooseTable(s: WorkSheet, found: InstalledTable[]): void {
      open(() => ({
        heading: t('Pour quelle table ?'),
        icon: 'tables',
        subheading: work.titre,
        sections: [{ rows: found.map((x, i) => ({ text: x.title, icon: 'tables' as const, action: i, pick: true })) }],
        actions: [...found.map((x, i) => ({ label: x.title, key: `pour-${i}`, run: () => install(s, x.file) })), { label: t('Retour'), icon: 'back' as const, run: () => view() }],
        back: () => view(),
      }));
    }

    function install(s: WorkSheet, table: string | undefined): void {
      const missing = s.parties.flatMap((part, i) => (identical(i) ? [] : [{ part, file: ready.get(i)! }]));
      if (!missing.length) {
        say(t('Tout est déjà installé'), 'ok');
        return view();
      }
      const files = placeMedias({ ...s, parties: missing.map((m) => m.part) }, missing.map((m) => m.file), table);
      // Le plan d'ajout déplace les fichiers reçus : une nouvelle installation les redemande.
      ready.clear();
      flash = undefined;
      host.install(files, table, () => {
        recognize(s);
        view();
      });
    }

    function buildSheet(s: WorkSheet): Built {
      const complement = !s.parties.some((p) => isTableKind(p.sorte));
      const missingTable = Boolean(s.tables?.length) && complement && !matches(s).length;
      const toOpen = s.parties.map((part, i) => ({ part, i })).filter(({ part, i }) => needsBrowser(part) && !ready.has(i) && !identical(i));
      const direct = s.parties.some((p, i) => !needsBrowser(p) && !ready.has(i) && !identical(i));
      const reviews = host.reviews?.sheetPart(work.id, work.titre, () => view(actions.findIndex((a) => a.label === reviews!.actions[0]!.label)));
      const actions: Action[] = [
        ...(direct || (complete(s) && s.parties.some((_, i) => !identical(i))) ? [missingTable
          ? { label: t('Installer'), detail: t('Installe d’abord : {tables}', { tables: (s.tables ?? []).map(targetLabel).join(' · ') }), icon: 'import' as const, tone: 'quiet' as const, run: (): void => undefined }
          : { label: t('Installer'), detail: forced ? t('Sur {table} · chaque fichier est vérifié avant d’être rangé', { table: forced.title }) : t('Chaque fichier est vérifié avant d’être rangé'), icon: 'import' as const, tone: 'ok' as const, run: () => fetchAll(s) }] : []),
        // Une création qui complète une table : au joueur de dire laquelle de ses tables (les siennes d'abord, les autres jeux en dernier).
        ...(complement && host.tables().length ? [{ label: t('Ajouter à une de mes tables…'), detail: forced ? t('Choisie : {table}', { table: forced.title }) : t('Celle de ton choix : les tables qui conviennent d’abord'), icon: 'tables' as const, key: 'mes-tables', run: (): void => chooseMine(s) }] : []),
        ...toOpen.flatMap(({ part, i }) => [
          { label: isPagePart(part) ? t('Ouvrir la page du créateur') : t('Ouvrir la page de {file}', { file: part.nom }), detail: isPagePart(part) ? t('Télécharge {file} sur sa page : il s’installe dès qu’il arrive dans Téléchargements', { file: part.nom }) : hostOf(part.url), ...(toOpen.length === 1 ? { icon: 'globe' as const } : {}), key: `page-${i}`, link: part.url, run: (): void => {
            host.openExternal(part.url);
            receive(s);
          } },
          { label: t('Choisir {file} téléchargé…', { file: part.nom }), ...(toOpen.length === 1 ? { icon: 'folder' as const } : {}), key: `choix-${i}`, run: (): void => void chooseFile(s, i) },
        ]),
        ...(s.liens ?? []).map((url, i) => ({ label: t('Ouvrir {site}', { site: hostOf(url) }), detail: url, ...(i === 0 ? { icon: 'link' as const } : {}), key: `lien-${i}`, link: url, run: (): void => host.openExternal(url) })),
        ...(reviews?.actions ?? []),
        { label: t('Retour'), icon: 'back', run: back },
      ];
      // La galerie d'abord : les images de la création, puis les aperçus des fichiers.
      const shots = host.gallery && s.galerie?.length ? galleryShots(s) : [];
      const galleryCards: MediaCard[] = shots.map((shot, n) => {
        const card: MediaCard = { title: shotTitle(shot, n), thumb: shotThumb(shot, 'm') };
        card.action = actions.push({ label: shotTitle(shot, n), key: `image-${n}`, opens: false as const, run: () => showGallery(shots, n, () => view(card.action)) }) - 1;
        return card;
      });
      const cards: MediaCard[] = s.parties.map((p, i) => {
        const card: MediaCard = {
          title: p.nom,
          code: KIND(p.sorte),
          thumb: p.apercus.length ? host.previews.thumb(p.apercus[0]!) : noPreview(p),
          facts: `${formatSize(p.taille)} · ${hostOf(p.url)}`,
          ...(ready.has(i) ? { state: { label: t('Vérifié'), tone: 'ok' as const } } : present.has(i) ? { state: identical(i) ? { label: t('Déjà installé'), tone: 'ok' as const } : { label: t('Version différente installée'), tone: 'info' as const } } : isPagePart(p) ? { state: { label: t('Par la page du créateur'), tone: 'info' as const } } : needsBrowser(p) ? { state: { label: t('À prendre sur sa page'), tone: 'info' as const } } : {}),
        };
        if (p.apercus.length) card.action = actions.push({ label: p.nom, key: `apercu-${i}`, opens: false as const, run: () => showPreviews(p, 0, () => view(card.action)) }) - 1;
        return card;
      });
      return {
        heading: work.titre,
        icon: 'tables',
        subheading: `${creator} · ${t('Version {version}', { version: s.version })}`,
        ...(s.texte ? { lead: s.texte } : {}),
        sections: [
          ...flashSection(),
          ...(reviews ? [reviews.section] : []),
          ...(s.tables?.length && !s.parties.some((p) => isTableKind(p.sorte))
            ? [{ title: t('Tables compatibles'), rows: s.tables.map((x) => (targetTable(x) ? { text: targetLabel(x), detail: t('Présente sur ce PC'), tone: 'ok' as const, icon: 'tables' as const } : { text: targetLabel(x), detail: t('Absente de ce PC : installe-la d’abord'), tone: 'quiet' as const, icon: 'tables' as const })) }]
            : []),
          ...(propLabels(s.proprietes).length ? [{ title: t('Propriétés'), rows: [{ text: propLabels(s.proprietes).join(' · '), icon: 'sliders' as const }] }] : []),
        ],
        media: { cards: [...galleryCards, ...cards] },
        actions,
        back,
      };
    }

    // Une installation impossible reste grisée : le curseur part sur ce qui se choisit.
    view(Math.max(0, build().actions.findIndex((a) => a.tone !== 'quiet')));
    void host.reviews?.load(work.id);
    if (sheet) recognize(sheet);
  }

  type Shot = ReturnType<typeof galleryShots>[number];
  const shotTitle = (shot: Shot, n: number): string => (shot.video !== undefined ? t('Vidéo {n}', { n: n + 1 }) : shot.anime ? t('Animation {n}', { n: n + 1 }) : t('Image {n}', { n: n + 1 }));
  /** La vignette d'une image de la galerie : en carte, l'image fixe (marquée animée pour une animation ou une vidéo) ; en grand, l'animation, ou la vidéo qui se télécharge alors. */
  function shotThumb(shot: Shot, view: 'm' | 'g'): MediaThumb {
    if (shot.url !== undefined) return host.previews.thumb(shot.url);
    if (shot.video !== undefined) {
      const still = host.gallery!.thumb(shot.video.affiche, view);
      return view === 'g' && host.videos ? host.videos.thumb(shot.video, still) : { ...still, animated: true };
    }
    const thumb = host.gallery!.thumb(shot.id!, view);
    return shot.anime && view === 'm' ? { ...thumb, animated: true } : thumb;
  }

  const noPreview = (part: WorkPart): MediaThumb => ({ kind: 'fallback', rotation: 0, text: KIND(part.sorte) });

  /** La vignette d'une création dans la liste : son premier aperçu. */
  function cover(work: CatalogWork): MediaThumb {
    const parts = work.fiche?.parties ?? [];
    const first = work.fiche?.galerie?.[0];
    if (first && host.gallery) return host.gallery.thumb(first.id, 'm');
    const url = parts.flatMap((p) => p.apercus)[0];
    return url ? host.previews.thumb(url) : parts[0] ? noPreview(parts[0]) : { kind: 'fallback', rotation: 0, text: work.titre };
  }

  /** Les images de la galerie d'une création (puis les aperçus de ses fichiers), une à une, en grand. */
  function showGallery(shots: ReturnType<typeof galleryShots>, at: number, back: () => void): void {
    const count = shots.length;
    const shot = shots[at]!;
    open(() => ({
      heading: t('Galerie'),
      icon: 'image',
      subheading: t('Image {n} sur {count}', { n: at + 1, count }),
      sections: [],
      media: { cards: [{ title: shotTitle(shot, at), thumb: shotThumb(shot, 'g') }], large: true },
      actions: [
        ...(count > 1 ? [{ label: t('Image suivante'), icon: 'image' as const, opens: false as const, run: () => showGallery(shots, (at + 1) % count, back) }, { label: t('Image précédente'), run: () => showGallery(shots, (at + count - 1) % count, back) }] : []),
        { label: t('Retour'), icon: 'back', run: back },
      ],
      back,
    }));
  }

  /** Les images d'un fichier, une à une, en grand. */
  function showPreviews(part: WorkPart, at: number, back: () => void): void {
    const count = part.apercus.length;
    open(() => ({
      heading: part.nom,
      icon: 'image',
      subheading: t('Aperçu {n} sur {count}', { n: at + 1, count }),
      sections: [],
      media: { cards: [{ title: part.nom, code: KIND(part.sorte), thumb: host.previews.thumb(part.apercus[at]!) }], large: true },
      actions: [
        ...(count > 1 ? [{ label: t('Aperçu suivant'), icon: 'image' as const, opens: false as const, run: () => showPreviews(part, (at + 1) % count, back) }] : []),
        { label: t('Retour'), icon: 'back', run: back },
      ],
      back,
    }));
  }

  /** Les entrées de l'accueil d'un créateur, sur le PC de son compte. */
  function entries(back: () => void): Action[] {
    const enter = (next: () => void) => () => {
      home = back;
      flash = undefined;
      next();
    };
    return [
      { label: t('Publier une création…'), detail: draft.parties.length || draft.titre ? t('Ton brouillon t’attend') : t('Tes fichiers restent chez toi'), icon: 'upload', tone: 'ok', sends: true, run: enter(() => showDraft()) },
      ...(host.packs
        ? [{ label: t('Publier un pack…'), detail: t('Beaucoup de fichiers du même genre : un fichier par table'), icon: 'layers' as const, tone: 'ok' as const, sends: true as const, run: enter(() => host.packs!.publish({ back: () => home(), sent: (works) => { say(t('Envoyé : l’équipe le contrôle avant de le publier'), 'ok'); showMine(works); }, refused: refusedService })) }]
        : []),
      { label: t('Mes créations'), detail: t('À contrôler, publiées, refusées'), icon: 'star', run: enter(openMine) },
    ];
  }

  /** Les avis à montrer sur la liste, relus à son ouverture. */
  const rating = (id: string) => host.reviews?.summary(id);
  const refreshRatings = () => void host.reviews?.load();

  return { entries, openWork, cover, rating, refreshRatings };
}

export type CreatorWorkMenu = ReturnType<typeof createCreatorWorkMenu>;
