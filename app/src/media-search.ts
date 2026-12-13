// Recherche des médias d'un jeu, partagée par « Chercher les médias » (plan automatique,
// media-download.ts) et par les propositions de chaque média (library-medias.ts) :
// index de VPinMediaDB en cache, indices que la table donne d'elle-même (nom écrit
// dans le .vpx, ROM, PuP-Pack, dossier du DMD, .directb2s), recherche approfondie
// dans la base VPS, aperçus reçus et vérifiés. Cœur : packages/core/src/mediasearch.ts,
// mediachoices.ts et mediadb.ts.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  mediaDbStagedFile,
  MediaDbDownloadError,
  MEDIADB_NAME,
  type DownloadManager,
  type DownloadReturn,
  deepSearchGames,
  inventory,
  loadCabinet,
  loadMediaDb,
  loadMenuMediaSettings,
  mediaDbLeads,
  mediaDbQuality,
  mediaDbSizes,
  mediaDbStagingDir,
  readVpxScreenshot,
  readVpxImages,
  readVpxTableInfo,
  b2sCacheDir,
  refreshMediaDb,
  samePath,
  stageMediaDbFile,
  t,
  type GameLead,
  type Layout,
  type MediaDb,
  type MediaDbCandidate,
  type MediaDbFile,
  type MediaDbQualityChoice,
  type MediaDbRefresh,
  type TableEntry,
  type TableEvidence,
  type VpsDb,
  type VpxTableInfo,
  type VpxImage,
  type MediaType,
} from '@cyberpinball/core';
import type { LibraryHost } from './library';
import { allowPreview } from './media-protocol';
import { cachedScript, readScript } from './vbs';

export interface MediaSearchContext {
  host: LibraryHost;
  layout(): Layout | undefined;
  tablesDir(): string;
  /** Change le message de l'opération en cours. */
  progress(message: string): void;
  /** Base VPS (cache, sinon premier téléchargement). */
  vps(): Promise<VpsDb | undefined>;
  /** Gestionnaire de téléchargements : un média demandé (stage avec `job`) y est suivi. */
  downloads?(): DownloadManager | undefined;
}

/** Résultat d'une recherche approfondie pour une table. */
export interface DeepResult {
  vps?: VpsDb;
  /** Jeux possibles, avec ou sans médias sur VPinMediaDB, le plus probable d'abord. */
  leads: GameLead[];
  /** Ceux qui ont des médias sur VPinMediaDB, dans le même ordre. */
  candidates: (MediaDbCandidate & { lead: GameLead })[];
}

export function createMediaSearch(ctx: MediaSearchContext) {
  const { host } = ctx;
  let db: MediaDb | undefined;
  let loaded = false;
  let refreshing: Promise<MediaDbRefresh> | undefined;
  /** Informations écrites dans les .vpx, gardées tant que le fichier ne change pas. */
  const vpxInfos = new Map<string, { size: number; mtimeMs: number; info: VpxTableInfo | undefined }>();

  const downloads = () => ctx.layout()!.downloads;
  const staging = () => mediaDbStagingDir(downloads());

  function refresh(): Promise<MediaDbRefresh> {
    refreshing ??= refreshMediaDb(downloads())
      .then((r) => {
        if (r.status === 'updated') loaded = false;
        return r;
      })
      .finally(() => (refreshing = undefined));
    return refreshing;
  }

  /**
   * L'index en cache tout de suite (mis à jour en arrière-plan, au plus toutes les 12 h), sinon le
   * premier téléchargement. `quiet` : sans message d'attente (appel en arrière-plan, hors d'une
   * opération qui l'effacerait ensuite).
   */
  async function index(opts: { quiet?: boolean } = {}): Promise<{ db?: MediaDb; problem?: string }> {
    const load = () => {
      if (!loaded) {
        db = loadMediaDb(downloads());
        loaded = true;
      }
      return db;
    };
    if (load()) {
      void refresh();
      return { db };
    }
    if (!opts.quiet) ctx.progress(t('Téléchargement de l’index de VPinMediaDB (environ 2 Mo, une seule fois)…'));
    const r = await refresh();
    loaded = false;
    return load() ? { db } : { problem: r.message };
  }

  function vpxInfo(file: string): VpxTableInfo | undefined {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(file);
    } catch {
      return undefined;
    }
    const known = vpxInfos.get(file.toLowerCase());
    if (known && known.size === stat.size && known.mtimeMs === stat.mtimeMs) return known.info;
    const info = readVpxTableInfo(file);
    vpxInfos.set(file.toLowerCase(), { size: stat.size, mtimeMs: stat.mtimeMs, info });
    return info;
  }

  /**
   * Ce que la table dit d'elle-même : nom écrit dans le .vpx, script (ROM, PuP-Pack,
   * dossier du DMD), .directb2s, PuP-Packs. Un script jamais lu l'est ici si `read`
   * (dans le .vpx ; VPX seulement pour un script protégé ; le résultat est gardé).
   */
  async function evidence(table: TableEntry, read = true): Promise<TableEvidence> {
    const own = !samePath(table.folder, ctx.tablesDir());
    const inv = inventory(table.file, own);
    let script = cachedScript(table.file, host.dataDir);
    const exe = host.vpxExe();
    if (!script && read && exe) {
      ctx.progress(t('Lecture du script de la table…'));
      const r = await readScript(exe, table.file, host.dataDir);
      if (!('error' in r)) script = r;
    }
    return { vpxInfo: vpxInfo(table.file), script, backglass: inv.backglass, pupDirs: inv.pup };
  }

  /**
   * Jeux possibles pour la table, et ceux qui ont des médias ; `query` : texte saisi
   * par l'utilisateur ; `readScripts` : lire le script s'il ne l'a jamais été.
   */
  async function deep(table: TableEntry, found: MediaDb | undefined, query?: string, readScripts = true): Promise<DeepResult> {
    const vps = await ctx.vps();
    if (!vps) {
      // Sans base VPS, seul l'identifiant du .info mène à VPinMediaDB.
      const id = table.info.Info?.VPSId?.trim();
      const entry = id ? found?.entries.get(id) : undefined;
      return { leads: [], candidates: entry ? [{ entry, lead: { game: { id: entry.id, name: table.title }, score: 1, reasons: [t('identifiant VPS du .info')] } }] : [] };
    }
    const leads = deepSearchGames(vps, table, await evidence(table, readScripts), { vpsId: table.info.Info?.VPSId?.trim() || undefined, query });
    return { vps, leads, candidates: found ? mediaDbLeads(found, leads) : [] };
  }

  /**
   * Capture rangée dans le .vpx par son auteur, écrite une fois dans le cache des
   * médias (<données>\cache\medias) ; undefined si la table n'en a pas.
   */
  function screenshot(table: TableEntry): string | undefined {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(table.file);
    } catch {
      return undefined;
    }
    const dir = b2sCacheDir(host.dataDir);
    const key = crypto.createHash('md5').update(`${table.file.toLowerCase()}|${stat.size}|${stat.mtimeMs}`).digest('hex').slice(0, 16);
    const known = ['png', 'jpg', 'gif', 'webp'].map((ext) => path.join(dir, `vpx-${key}.${ext}`)).find((f) => fs.existsSync(f));
    if (known) return known;
    const none = path.join(dir, `vpx-${key}.none`);
    if (fs.existsSync(none)) return undefined;
    const shot = readVpxScreenshot(table.file);
    fs.mkdirSync(dir, { recursive: true });
    if (!shot) {
      // Pas de capture : on s'en souvient, pour ne pas relire la table à chaque visite.
      fs.writeFileSync(none, '');
      return undefined;
    }
    const file = path.join(dir, `vpx-${key}.${shot.ext}`);
    fs.writeFileSync(file, shot.data);
    return file;
  }

  /**
   * Images rangées dans le .vpx qui peuvent servir de médias (readVpxImages) : plateau à
   * plat, carte de règles, fronton et logo de la pièce VR. Écrites une fois dans le
   * cache des médias, avec un sommaire (vpx-<clé>-images2.json) pour ne pas relire la table.
   * Le sommaire garde d'où vient chaque image, pas son libellé : celui-ci suit la langue.
   */
  function vpxImages(table: TableEntry): { type: MediaType; file: string; label: string }[] {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(table.file);
    } catch {
      return [];
    }
    const dir = b2sCacheDir(host.dataDir);
    const key = crypto.createHash('md5').update(`${table.file.toLowerCase()}|${stat.size}|${stat.mtimeMs}`).digest('hex').slice(0, 16);
    // Sommaire 2 : d'où vient l'image et ses dimensions, au lieu d'un libellé figé dans la langue du moment.
    const summary = path.join(dir, `vpx-${key}-images2.json`);
    try {
      const known = JSON.parse(fs.readFileSync(summary, 'utf8')) as VpxImageEntry[];
      if (known.every((k) => VPX_IMAGE_FROM.includes(k.from) && fs.existsSync(k.file))) return owned(table, known);
    } catch {
      // Jamais lu, ou fichiers effacés : on relit la table.
    }
    const images = readVpxImages(table.file, vpxInfo(table.file)?.rules);
    if (!images) return [];
    fs.mkdirSync(dir, { recursive: true });
    const out: VpxImageEntry[] = [];
    const write = (type: MediaType, img: VpxImage, n: number, from: VpxImageFrom) => {
      const file = path.join(dir, `vpx-${key}-${type.toLowerCase()}${n}.${img.ext}`);
      fs.writeFileSync(file, img.data);
      out.push({ type, file, from, name: img.name, width: img.width, height: img.height });
    };
    if (images.playfield) write('Playfield', images.playfield, 0, 'playfield');
    if (images.rules) write('GameHelp', images.rules, 0, 'rules');
    images.backglass.forEach((img, i) => write('Backglass', img, i, 'vr-backglass'));
    images.logos.forEach((img, i) => write('Wheel', img, i, 'vr-logo'));
    fs.writeFileSync(summary, JSON.stringify(out, null, 2) + '\n');
    return owned(table, out);
  }

  /** Les images tirées de la table, déclarées à elle pour le contrôle parental. */
  function owned(table: TableEntry, images: VpxImageEntry[]) {
    for (const img of images) host.ownMedia?.(table, img.file);
    return images.map(withLabel);
  }

  function quality(): MediaDbQualityChoice {
    // registre-donnees : ignoré — « downloadQuality » est un réglage de la borne
    return mediaDbQuality(loadMenuMediaSettings(host.dataDir).downloadQuality, loadCabinet(host.dataDir));
  }

  /**
   * Aperçus reçus et vérifiés dans downloads\vpinmediadb ; ceux qui manquent (réseau) sont absents.
   * `quiet` : sans message d'attente (il occuperait l'écran et bloquerait les touches), pour des
   * vignettes chargées pendant qu'on navigue ; `atOnce` : téléchargements menés ensemble (4 par
   * défaut : sur une connexion lente, l'attente de chaque requête domine, et menées à la suite
   * elles s'additionnent : l'index de 1,7 Mo mettait 26 à 44 s sur un PinCab, 5 à 18 s avant le
   * premier octet, mesuré le 27/11/2026) ; `stop` : consulté avant chaque fichier (l'écran a changé,
   * la suite n'est plus utile) ; `onEach` : après chaque fichier, reçu ou non (redessiner l'écran).
   */
  async function stagePreviews(files: MediaDbFile[], into: Map<string, string>, label = t('Aperçus'), opts: { quiet?: boolean; atOnce?: number; stop?(): boolean; onEach?(url: string): void } = {}): Promise<void> {
    const wanted = [...new Map(files.map((f) => [f.url, f])).values()]
      // Un aperçu déjà reçu peut avoir été rangé dans medias\ entre-temps (même fichier que le téléchargement) : on le reprend.
      .filter((f) => !into.has(f.url) || !fs.existsSync(into.get(f.url)!));
    let n = 0;
    let next = 0;
    const worker = async () => {
      while (next < wanted.length && !opts.stop?.()) {
        const file = wanted[next++]!;
        if (!opts.quiet) ctx.progress(t('{label} : {n} sur {total}…', { label, n: ++n, total: wanted.length }));
        try {
          // Un même aperçu demandé par deux écrans à la fois (on change de média pendant la réception) :
          // un seul téléchargement, sinon deux écritures du même .part.
          let job = previewJobs.get(file.url);
          if (!job) {
            job = stageMediaDbFile(staging(), file)
              .then((got) => got.path)
              .finally(() => previewJobs.delete(file.url));
            previewJobs.set(file.url, job);
          }
          const staged = await job;
          // Lisible avant d'entrer dans la table : un écran redessiné entre-temps (touche, notification)
          // demandait l'image avant son autorisation, refusée, et le rendu gardait ce refus (302 vignettes
          // de VPinMediaDB refusées au journal d'un PinCab, liste des tables de Zen, 19-20/11/2026).
          allowPreview(staged);
          into.set(file.url, staged);
        } catch {
          // Aperçu indisponible (réseau) : la carte le dit.
        }
        opts.onEach?.(file.url);
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.atOnce ?? 4, wanted.length)) }, worker));
  }

  /** Aperçus en cours de réception, par adresse. */
  const previewJobs = new Map<string, Promise<string>>();

  /** `quiet` : sans message d'attente (appel en arrière-plan, hors d'une opération qui l'effacerait ensuite). */
  async function sizes(files: MediaDbFile[], opts: { quiet?: boolean } = {}): Promise<Map<string, number>> {
    return mediaDbSizes(files, { downloadsDir: downloads(), ...(opts.quiet ? {} : { onProgress: (done: number, total: number) => ctx.progress(t('Poids des fichiers : {done} sur {total}…', { done, total })) }) });
  }

  /**
   * Télécharge un fichier dans le dossier de réception, vérifié par MD5 ; renvoie son chemin.
   * `job` : un média demandé par l'utilisateur, suivi dans le gestionnaire de téléchargements
   * (son nom, l'écran où il ramène) ; une coupure garde son partiel, le même choix le reprend.
   */
  async function stage(file: MediaDbFile, onData?: (received: number, total: number | undefined) => void, job?: { title: string; back: DownloadReturn }): Promise<string> {
    const dest = mediaDbStagedFile(staging(), file);
    const tracked = job
      ? ctx.downloads?.()?.track({ id: `mediadb-${path.basename(dest).replace(/\.[^.]+$/, '')}`, kind: 'mediadb', title: job.title, source: { kind: 'http', label: MEDIADB_NAME }, files: [{ ref: file.url, name: path.basename(dest), dest, part: `${dest}.part` }], back: job.back, resumable: true })
      : undefined;
    try {
      const got = await stageMediaDbFile(staging(), file, { onData: (received, total) => (tracked?.progress(received, total), onData?.(received, total)) });
      tracked?.done([{ index: 0, file: got.path }]);
      return got.path;
    } catch (error) {
      tracked?.fail(error instanceof MediaDbDownloadError && error.reason === 'network' ? 'network' : 'http', (error as Error).message);
      throw error;
    }
  }

  return { index, vps: () => ctx.vps(), evidence, deep, screenshot, vpxImages, vpxInfo, quality, stagePreviews, sizes, stage, staging, downloads };
}

export type MediaSearch = ReturnType<typeof createMediaSearch>;

/** D'où vient une image rangée dans le .vpx. */
type VpxImageFrom = 'playfield' | 'rules' | 'vr-backglass' | 'vr-logo';
const VPX_IMAGE_FROM: readonly VpxImageFrom[] = ['playfield', 'rules', 'vr-backglass', 'vr-logo'];

/** Image du .vpx telle que le sommaire du cache la garde. */
interface VpxImageEntry {
  type: MediaType;
  file: string;
  from: VpxImageFrom;
  name: string;
  width: number;
  height: number;
}

/** Libellé d'une image du .vpx, dans la langue de l'interface. */
function withLabel(img: VpxImageEntry): { type: MediaType; file: string; label: string } {
  const params = { name: img.name, width: img.width, height: img.height };
  const label =
    img.from === 'playfield'
      ? t('Plateau à plat, rangé dans la table : « {name} », {width} × {height}', params)
      : img.from === 'rules'
        ? t('Carte de règles rangée dans la table : « {name} », {width} × {height}', params)
        : img.from === 'vr-backglass'
          ? t('Fronton de la pièce VR de la table : « {name} », {width} × {height}', params)
          : t('Logo de la pièce VR de la table : « {name} », {width} × {height}', params);
  return { type: img.type, file: img.file, label };
}
