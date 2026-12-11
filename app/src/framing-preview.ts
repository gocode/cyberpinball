// Aperçus du cadrage (23/11/2026) : la table du joueur rendue par son VPX, dans un cadrage donné, pour qu'il choisisse
// sur une vraie image et jamais à l'aveugle (règle du 24/10/2026). VPX la rend sur le bureau caché de Windows
// (win-displays, startOnHiddenDesktop) : rien n'apparaît sur les écrans, rien ne prend le focus. Une image prise après
// 31 s d'attraction simulées (-CaptureAttract), à la forme de la fenêtre du playfield de la borne.
// Rien du joueur n'est touché : la table est liée (lien physique) dans un dossier de travail, sa ROM aussi, sa mémoire
// (nvram) copiée ; préférences de VPX à part (-PrefPath) ; son, DOF, vrai DMD et fenêtres annexes coupés. Les images
// sont gardées en cache (<données>\cache\cadrage), une seule partie de VPX à la fois.

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { repairMojibake, applyVpxSettings, TABLE_SPAWNED_PROCESSES, decodeQoi, encodePng, IniDocument, linkOrCopy, paintOutside, PINMAME_FAST_BOOT, VPX_PLAY_SETTINGS, vpxAutofitMode, writeFileAtomic, type VpxSetting } from '@cyberpinball/core';
import { processIdsByName, startOnHiddenDesktop, type HiddenRun } from '@cyberpinball/win-displays';

export interface FramingPreviewRequest {
  /** Le .vpx de la table. */
  table: string;
  /** Le .ini de la table pour ce rendu (cadrage d'un style, d'un POV, ou celui de la table) ; '' : aucun. */
  tableIni: string;
  /** VPinballX.ini de la configuration active. */
  globalIni: string;
  /** Fenêtre du playfield de la borne : seule sa forme compte (le cadrage automatique suit le format). */
  window: { width: number; height: number };
  /** ROM du script (première connue), liée dans la mémoire de travail de PinMAME. */
  rom?: string;
  /** Dossier de PinMAME de Cyber Pinball (<racine>\pinmame), dernier endroit où chercher la ROM. */
  pinmame?: string;
}

/** Hauteur de l'image rendue : assez pour juger le cadrage, sans rendre en 4K. */
const RENDER_HEIGHT = 960;
/** Version de l'aspect des images (fond rayé hors de la table) : change quand le traitement de l'image change. */
const RENDER_LOOK = 3;
/** Au-delà, VPX est arrêté : une table qui ne démarre pas ne bloque pas le choix. */
const RENDER_TIMEOUT_MS = 150_000;
/** Plugins coupés pendant un aperçu : toys, vrai DMD, plugins de Cyber Pinball (et PUP, repris si le script l'exige). */
const QUIET_PLUGINS = ['DOF', 'DMDUtil', 'CyberPinball', 'CyberPinballDmd', 'CyberPinballPac', 'PUP'];

/** Erreur d'une demande annulée (écran quitté, partie lancée) : jamais dite au joueur comme un aperçu impossible. */
export class PreviewCancelled extends Error {
  constructor() {
    super('aperçu annulé'); // i18n-ignore : erreur technique
  }
}

export function isPreviewCancelled(error: unknown): boolean {
  return error instanceof PreviewCancelled;
}

export interface FramingPreviews {
  /** L'image déjà rendue pour cette demande, s'il y en a une. */
  cached(req: FramingPreviewRequest): string | undefined;
  /** L'image (PNG) de cette demande, rendue si besoin ; les demandes passent l'une après l'autre. `owner` : l'écran qui la demande. */
  render(req: FramingPreviewRequest, owner?: string): Promise<string>;
  /** L'écran `owner` n'attend plus rien : ses demandes encore en file sont annulées (celle en cours finit, gardée en cache). */
  cancel(owner: string): void;
  /** Plus aucun aperçu : toute la file est annulée et le rendu en cours arrêté (VPX et ce qu'il a lancé fermés) ; rendu une fois cela fait. */
  cancelAll(): Promise<void>;
}

interface Job {
  req: FramingPreviewRequest;
  exe: string;
  out: string;
  key: string;
  owners: Set<string>;
  /** Une demande sans écran nommé : seule cancelAll() l'annule. */
  anonymous: boolean;
  cancelled: boolean;
  /** Réveille l'attente de la boucle de rendu (annulation). */
  wake?: () => void;
  promise: Promise<string>;
  resolve(file: string): void;
  reject(error: unknown): void;
}

export function createFramingPreviews(deps: {
  dataDir: string;
  vpxExe(): string | undefined;
  log?(line: string): void;
  /** Lance VPX sur le bureau caché (essais : un faux lanceur). */
  launch?(command: string, directory: string, log: string): Pick<HiddenRun, 'wait' | 'finish'>;
  /** Numéros des processus que les tables lancent hors de VPX (TABLE_SPAWNED_PROCESSES), en cours maintenant. */
  spawnedPids?(): number[];
  /** Ferme un processus par son numéro. */
  kill?(pid: number): void;
  /** Cadence de l'attente de la fin de VPX (essais). */
  pollMs?: number;
  /**
   * Rend une image lisible par les fenêtres (cyber-media://, media-protocol.ts allowPreview) : le cache des aperçus
   * n'est pas un dossier de médias. Appelé sur chaque image donnée (0.2.4-essai.12 : cartes vides sur la borne,
   * « accès refusé hors des dossiers de médias »).
   */
  allow?(file: string): void;
}): FramingPreviews {
  const cacheDir = path.join(deps.dataDir, 'cache', 'cadrage');
  const pending: Job[] = [];
  let current: Job | undefined;
  let pumping = false;
  const running = new Map<string, Job>();
  const launch = deps.launch ?? ((command, directory, log) => startOnHiddenDesktop(command, directory, log));
  const spawnedPids = deps.spawnedPids ?? (() => TABLE_SPAWNED_PROCESSES.flatMap((exe) => processIdsByName(exe)));
  const kill = deps.kill ?? ((pid: number) => process.kill(pid));
  const pollMs = deps.pollMs ?? 500;

  const keyOf = previewKey;

  function cached(req: FramingPreviewRequest): string | undefined {
    const exe = deps.vpxExe();
    if (!exe || !fs.existsSync(req.table)) return undefined;
    const file = path.join(cacheDir, `${keyOf(req, exe)}.png`);
    if (!fs.existsSync(file)) return undefined;
    deps.allow?.(file);
    return file;
  }

  function render(req: FramingPreviewRequest, owner?: string): Promise<string> {
    const exe = deps.vpxExe();
    if (!exe) return Promise.reject(new Error('VPX absent')); // i18n-ignore : erreur technique, dite par l'écran
    const key = keyOf(req, exe);
    const out = path.join(cacheDir, `${key}.png`);
    if (fs.existsSync(out)) {
      deps.allow?.(out);
      return Promise.resolve(out);
    }
    const known = running.get(key);
    if (known) {
      if (owner) known.owners.add(owner);
      else known.anonymous = true;
      return known.promise;
    }
    const job = { req, exe, out, key, owners: new Set(owner ? [owner] : []), anonymous: !owner, cancelled: false } as Job;
    job.promise = new Promise<string>((resolve, reject) => {
      job.resolve = resolve;
      job.reject = reject;
    });
    job.promise.catch(() => undefined);
    running.set(key, job);
    pending.push(job);
    void pump();
    return job.promise;
  }

  /** La file : une partie de VPX à la fois. */
  async function pump(): Promise<void> {
    if (pumping) return;
    pumping = true;
    try {
      for (let job = pending.shift(); job; job = pending.shift()) {
        current = job;
        try {
          const file = await renderNow(job);
          deps.allow?.(file);
          job.resolve(file);
        } catch (error) {
          job.reject(error);
        } finally {
          running.delete(job.key);
          current = undefined;
        }
      }
    } finally {
      pumping = false;
    }
  }

  function drop(job: Job): void {
    const at = pending.indexOf(job);
    if (at >= 0) pending.splice(at, 1);
    running.delete(job.key);
    job.cancelled = true;
    job.reject(new PreviewCancelled());
  }

  function cancel(owner: string): void {
    for (const job of [...pending]) {
      job.owners.delete(owner);
      if (!job.owners.size && !job.anonymous) drop(job);
    }
  }

  async function cancelAll(): Promise<void> {
    for (const job of [...pending]) drop(job);
    const job = current;
    if (!job) return;
    job.cancelled = true;
    job.wake?.();
    await job.promise.catch(() => undefined);
  }

  async function renderNow(job: Job): Promise<string> {
    const { req, exe, out, key } = job;
    if (fs.existsSync(out)) return out;
    const first = await attempt(job, false);
    if (job.cancelled) throw new PreviewCancelled();
    const image = first.image ?? (first.needsPup ? (await attempt(job, true)).image : undefined);
    if (job.cancelled) {
      if (image) fs.rmSync(image, { force: true });
      throw new PreviewCancelled();
    }
    if (!image) throw new Error(first.error ?? 'aucune image'); // i18n-ignore : erreur technique, dite par l'écran
    fs.mkdirSync(cacheDir, { recursive: true });
    try {
      // lecture entière : une image QOI de VPX, à RENDER_HEIGHT de haut (quelques Mo au plus).
      const picture = decodeQoi(fs.readFileSync(image));
      paintOutside(picture);
      writeFileAtomic(out, encodePng(picture));
    } finally {
      // La capture gardée le temps de la conversion : jamais laissée dans le cache.
      fs.rmSync(image, { force: true });
    }
    return out;
  }

  async function attempt(job: Job, pup: boolean): Promise<{ image?: string; needsPup?: boolean; error?: string }> {
    const { req, exe, key } = job;
    const work = path.join(cacheDir, 'travail', key);
    fs.rmSync(work, { recursive: true, force: true });
    const tableDir = path.join(work, 'table');
    const pinmame = path.join(work, 'pinmame');
    const prefs = path.join(work, 'vpx');
    for (const dir of [tableDir, path.join(pinmame, 'roms'), path.join(pinmame, 'nvram'), prefs]) fs.mkdirSync(dir, { recursive: true });
    try {
      const played = path.join(tableDir, path.basename(req.table));
      linkOrCopy(req.table, played);
      // Le script remplacé par Cyber Pinball (<table>.vbs), s'il y en a un : la table démarre comme en partie.
      const vbs = req.table.replace(/\.vpx$/i, '.vbs');
      if (fs.existsSync(vbs)) linkOrCopy(vbs, played.replace(/\.vpx$/i, '.vbs'));
      const tableIni = played.replace(/\.vpx$/i, '.ini');
      if (req.tableIni) fs.writeFileSync(tableIni, req.tableIni);
      if (req.rom) {
        // Où PinMAME trouve la ROM : le dossier de VPinballX.ini, celui de la table, celui de Cyber Pinball.
        const sources = [IniDocument.parse(req.globalIni).get('Plugin.PinMAME', 'PinMAMEPath')?.trim(), path.join(path.dirname(req.table), 'pinmame'), req.pinmame].filter((s): s is string => Boolean(s));
        const rom = sources.map((s) => path.join(s, 'roms', `${req.rom}.zip`)).find((f) => fs.existsSync(f));
        if (rom) linkOrCopy(rom, path.join(pinmame, 'roms', `${req.rom}.zip`));
        // La mémoire de la ROM, copiée : sans elle, « FACTORY SETTINGS RESTORED » ; l'original n'est jamais écrit.
        const nv = sources.map((s) => path.join(s, 'nvram', `${req.rom}.nv`)).find((f) => fs.existsSync(f));
        if (nv) fs.copyFileSync(nv, path.join(pinmame, 'nvram', `${req.rom}.nv`));
      }
      const ini = path.join(work, 'VPinballX.ini');
      fs.writeFileSync(ini, previewIni(req.globalIni, req.window, pinmame, pup));
      const log = path.join(work, 'sortie.txt');
      const quote = (s: string) => `"${s}"`;
      const command = [exe, '-PrefPath', prefs, '-Ini', ini, '-CaptureAttract', '1', '1', played, 'noloop'].map((s) => (/^-|^\d+$|^noloop$/.test(s) ? s : quote(s))).join(' ');
      // Ce qui tournait déjà (PinUP Player du joueur…) n'est jamais touché : seul ce qui apparaît pendant l'essai l'est.
      const before = new Set(safePids());
      const closedPids = new Set<number>();
      const closeSpawned = () => {
        for (const pid of safePids()) {
          if (before.has(pid) || closedPids.has(pid)) continue;
          closedPids.add(pid);
          try {
            kill(pid);
            deps.log?.(`Aperçu du cadrage : programme lancé par la table hors de VPX (PinUP Player, dmdext…), fermé par son numéro (${pid}).`); // i18n-ignore : journal
          } catch {
            // Déjà parti, ou refusé.
          }
        }
      };
      const run = launch(command, path.dirname(exe), log);
      const started = Date.now();
      try {
        while (!job.cancelled && !run.wait(0)) {
          if (Date.now() - started > RENDER_TIMEOUT_MS) break;
          closeSpawned();
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, pollMs);
            job.wake = () => {
              clearTimeout(timer);
              resolve();
            };
          });
          job.wake = undefined;
        }
      } finally {
        // finish() ferme l'objet tâche : VPX et ce qu'il a lancé s'arrêtent avec lui, même au délai ou à l'annulation.
        // Mais pas ce qu'un objet COM a fait lancer par Windows (DCOM) : relevé et fermé ici, par numéro.
        run.finish();
        closeSpawned();
      }
      if (job.cancelled) return { error: 'annulé' }; // i18n-ignore : erreur technique
      const capture = path.join(tableDir, 'Capture');
      const image = fs.existsSync(capture) ? fs.readdirSync(capture).find((f) => /^Playfield_\d+.*\.qoi$/i.test(f)) : undefined;
      if (image) {
        const kept = path.join(cacheDir, 'travail', `${key}.qoi`);
        fs.copyFileSync(path.join(capture, image), kept);
        return { image: kept };
      }
      const vpxLog = [path.join(prefs, 'vpinball.log'), path.join(prefs, '10.8', 'vpinball.log')].find((f) => fs.existsSync(f));
      const lines = vpxLog ? repairMojibake(fs.readFileSync(vpxLog, 'utf8')).split(/\r?\n/).filter((l) => / (ERROR|FATAL) /.test(l)) : [];
      deps.log?.(`Aperçu du cadrage : aucune image de ${path.basename(req.table)} (${lines.slice(0, 3).join(' | ') || 'journal vide'}).`); // i18n-ignore : journal
      return { needsPup: !pup && lines.some((l) => /PinUpPlayer/i.test(l)), error: lines[0] };
    } finally {
      // Seulement des liens physiques et des copies : les retirer ne touche jamais aux originaux.
      fs.rmSync(work, { recursive: true, force: true });
    }
  }

  /** Les processus de TABLE_SPAWNED_PROCESSES en cours ; la liste des processus illisible vaut « aucun ». */
  function safePids(): number[] {
    try {
      return spawnedPids();
    } catch {
      return [];
    }
  }

  return { cached, render, cancel, cancelAll };
}

/** Nom de l'image en cache : la table et son état, le VPX, le cadrage effectif (empreinte), la taille. */
export function previewKey(req: FramingPreviewRequest, exe: string): string {
  const stat = fs.statSync(req.table);
  const exeStat = fs.statSync(exe);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([path.resolve(req.table).toLowerCase(), stat.size, stat.mtimeMs, exe.toLowerCase(), exeStat.mtimeMs, framingFingerprint(req.tableIni, req.globalIni), renderSize(req.window), RENDER_LOOK]))
    .digest('hex')
    .slice(0, 32);
}

/** Taille de l'image rendue : la forme de la fenêtre du playfield, RENDER_HEIGHT de haut (pair, pour l'encodeur de VPX). */
export function renderSize(window: { width: number; height: number }): { width: number; height: number } {
  const ratio = window.width > 0 && window.height > 0 ? window.width / window.height : 9 / 16;
  return { width: Math.max(2, Math.round((RENDER_HEIGHT * ratio) / 2) * 2), height: RENDER_HEIGHT };
}

/** Les clés [Player] qui changent le cadrage : celles du .ini de la table l'emportent sur celles de VPinballX.ini. */
const FRAMING_KEYS = ['CabinetAutofitMode', 'CabinetAutofitKeepTop', 'CabinetAutofitMaxStretch', 'CabinetAutofitPos', 'ScreenWidth', 'ScreenHeight', 'ScreenInclination', 'LockbarWidth', 'ScreenPlayerX', 'ScreenPlayerY', 'ScreenPlayerZ'];

/**
 * Le cadrage que VPX appliquerait, tel quel pour la clé du cache : les clés de cadrage effectives (table sinon borne,
 * une valeur vide valant « absent »), la vue réglée de la table ([TableOverride]) et ses autres réglages [Player].
 * Le reste du .ini (ScoreView, plugins…) n'y est pas : changer de cadrage ne refait plus les aperçus des autres
 * (0.2.4, 24/11/2026 : choisir un point de vue relançait VPX pour des images identiques, parce que le texte du .ini des
 * autres propositions avait changé sans que leur rendu change).
 */
export function framingFingerprint(tableIni: string, globalIni: string): string {
  const table = IniDocument.parse(tableIni);
  const global = IniDocument.parse(globalIni);
  const value = (section: string, key: string) => {
    const own = table.get(section, key)?.trim();
    return own ? own : (global.get(section, key)?.trim() ?? '');
  };
  const lines = new Map<string, string>();
  lines.set('player.bgset', global.get('Player', 'BGSet')?.trim() ?? '');
  for (const k of FRAMING_KEYS) lines.set(`Player.${k}`.toLowerCase(), value('Player', k));
  // Sous un cadrage automatique, VPX recalcule échelles, décalages et fenêtre : les ViewCab… laissés dans le .ini (vue
  // personnalisée gardée, POV repris) ne changent pas l'image (banc du 24/11/2026 : fenêtre abaissée sans effet en autofit).
  // Seule la rotation reste comptée. Sans cadrage automatique, toute la vue du .ini compte.
  const automatic = vpxAutofitMode(value('Player', 'CabinetAutofitMode')) !== 0;
  for (const e of table.entries()) {
    const section = e.section.toLowerCase();
    const name = `${section}.${e.key}`.toLowerCase();
    if (automatic && name !== 'tableoverride.viewcabrotation') continue;
    if ((section === 'player' || section === 'tableoverride') && e.value.trim() !== '' && !lines.has(name)) lines.set(name, e.value.trim());
  }
  return [...lines].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join(';');
}

/** VPinballX.ini d'un aperçu : celui de la borne, fenêtré à la forme du playfield, sans son ni toys ni fenêtres annexes. */
export function previewIni(globalIni: string, window: { width: number; height: number }, pinmame: string, pup: boolean): string {
  const doc = IniDocument.parse(globalIni);
  const size = renderSize(window);
  const settings: VpxSetting[] = [
    ...VPX_PLAY_SETTINGS,
    { section: 'Player', key: 'MusicVolume', value: '0' },
    { section: 'Player', key: 'SoundVolume', value: '0' },
    { section: 'Player', key: 'PlayfieldFullScreen', value: '0' },
    { section: 'Player', key: 'PlayfieldWndX', value: '0' },
    { section: 'Player', key: 'PlayfieldWndY', value: '0' },
    { section: 'Player', key: 'PlayfieldWidth', value: String(size.width) },
    { section: 'Player', key: 'PlayfieldHeight', value: String(size.height) },
    { section: 'Backglass', key: 'BackglassOutput', value: '0' },
    { section: 'ScoreView', key: 'ScoreViewOutput', value: '0' },
    { section: 'Topper', key: 'TopperOutput', value: '0' },
    { section: 'Plugin.PinMAME', key: 'Enable', value: '1' },
    { section: 'Plugin.PinMAME', key: 'PinMAMEPath', value: pinmame },
    PINMAME_FAST_BOOT,
    ...QUIET_PLUGINS.map((id) => ({ section: `Plugin.${id}`, key: 'Enable', value: id === 'PUP' && pup ? '1' : '0' })),
  ];
  applyVpxSettings(doc, settings);
  return doc.toString();
}
