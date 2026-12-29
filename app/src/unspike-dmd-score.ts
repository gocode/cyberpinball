// Score d'une partie sur une table UnSpike (flipper Stern SPIKE 2), lu sur l'IMAGE de l'écran du jeu (la machine
// n'écrit aucun score de partie dans ses fichiers). Une fois toutes les 1,5 s : la bande des scores de la fenêtre du jeu
// (SPIKE2_SCORE_ROWS, le reste n'est pas copié) est copiée en mémoire (aucun affichage, rien n'est écrit dans UnSpike ni
// lu dans sa mémoire), l'image est préparée, puis la
// reconnaissance de texte de Windows (Windows.Media.Ocr, comprise dans Windows, lancée une fois par partie dans un
// PowerShell à basse priorité) rend les mots. Le calcul (nombre retenu, confirmation, partie) est pur :
// packages/core/src/unspike-dmd-score.ts.
//
// Diagnostic : quelques images (reçues par la reconnaissance, plus ce qu'elle a lu) sont gardées dans
// <données>\tmp\unspike-dmd\, jamais commitées, pour valider la lecture sur la vraie police Stern.
//
// Aucune lecture n'est un échec : sans score sûr, la fiche garde les records de la machine (unspike-records.ts).

import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { DmdScoreTracker, powershellExe, powershellFileArgs, writeTempPowershellScript, encodeGrayPng, prepareForOcr, readBandScore, scoreBand, SPIKE2_SCORE_ROWS, uncoveredSpikeWindow, windowsCoveringSpike, type DmdReading, type OcrLine, type OcrVariant, type Rect, type WindowSlice } from '@cyberpinball/core';
import { captureScreen, listWindows, type CapturedFrame, type WindowInfo } from '@cyberpinball/win-displays';

import type { SoloScoreWatch } from './solo-score-watch';

export const DMD_POLL_MS = 1500;
/** Images de diagnostic gardées par partie, et dossiers d'avant conservés. */
const DIAG_MAX_PER_GAME = 14;
const DIAG_KEEP_FILES = 120;
const OCR_TIMEOUT_MS = 8000;
/** Une image de diagnostic toutes les N lectures sans score, et à chaque nouveau nombre confirmé. */
const DIAG_EVERY = 12;
/** Les premiers diagnostics d'une partie gardent aussi l'écran entier. */
const DIAG_FULL_FRAMES = 3;

/** Le script de reconnaissance : un chemin d'image par ligne sur l'entrée, des lignes « W » (mots) et « END » en retour. */
export const OCR_SCRIPT = String.raw`# i18n-ignore : script PowerShell, pas un texte d'interface
$ErrorActionPreference = 'Stop'
$tab = [string][char]9
$tick = [string][char]96
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $asyncName = 'IAsyncOperation' + $tick + '1'
  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq $asyncName })[0]
  function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US')) }
  if (-not $engine) { [Console]::Out.WriteLine('ERR' + $tab + 'pas de langue de reconnaissance de texte dans Windows'); [Console]::Out.Flush(); exit 2 }
  [Console]::Out.WriteLine('READY'); [Console]::Out.Flush()
} catch {
  [Console]::Out.WriteLine('ERR' + $tab + $_.Exception.Message); [Console]::Out.Flush(); exit 3
}
while (($path = [Console]::In.ReadLine()) -ne $null) {
  try {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
    $bitmap.Dispose()
    $stream.Dispose()
    foreach ($line in $result.Lines) {
      foreach ($w in $line.Words) {
        $r = $w.BoundingRect
        $text = $w.Text.Replace($tab, ' ')
        [Console]::Out.WriteLine(('W' + $tab + $text + $tab + [int]$r.X + $tab + [int]$r.Y + $tab + [int]$r.Width + $tab + [int]$r.Height))
      }
      [Console]::Out.WriteLine('N')
    }
    [Console]::Out.WriteLine('END'); [Console]::Out.Flush()
  } catch {
    [Console]::Out.WriteLine('ERR' + $tab + $_.Exception.Message); [Console]::Out.WriteLine('END'); [Console]::Out.Flush()
  }
}
`;

export interface Recognizer {
  /** Les lignes lues dans l'image PNG ; undefined : reconnaissance indisponible ou en échec. */
  recognize(png: string): Promise<OcrLine[] | undefined>;
  /** Pourquoi la reconnaissance n'a pas démarré, quand elle ne l'a pas fait. */
  failure(): string | undefined;
  stop(): void;
}

/** Lit la sortie du script : lignes « W\ttexte\tx\ty\tl\th », « N » en fin de ligne, « END » en fin d'image. */
export function parseOcrOutput(text: string): { lines: OcrLine[]; error?: string } {
  const lines: OcrLine[] = [];
  let current: OcrLine = { words: [] };
  let error: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const f = raw.split('\t');
    if (f[0] === 'W' && f.length >= 6) current.words.push({ text: f[1]!, left: Number(f[2]), top: Number(f[3]), width: Number(f[4]), height: Number(f[5]) });
    else if (f[0] === 'N') {
      if (current.words.length) lines.push(current);
      current = { words: [] };
    } else if (f[0] === 'ERR') error = f.slice(1).join(' ');
  }
  if (current.words.length) lines.push(current);
  return { lines, ...(error && { error }) };
}

export function windowsRecognizer(scriptDir: string, log: (line: string) => void): Recognizer {
  let child: ChildProcessWithoutNullStreams | undefined;
  let failed: string | undefined;
  let buffer = '';
  let waiting: ((text: string | undefined) => void) | undefined;
  let ready: Promise<boolean> | undefined;
  let attempts = 0;
  let readyDone: ((ok: boolean) => void) | undefined;

  /** Arrête le processus ; `again` : le prochain appel en relance un. */
  const retire = (again: boolean): void => {
    try {
      child?.kill();
    } catch { /* déjà arrêté */ }
    child = undefined;
    buffer = '';
    if (again) {
      ready = undefined;
      failed = undefined;
    }
  };

  const start = (): Promise<boolean> =>
    (ready ??= new Promise<boolean>((resolve) => {
      readyDone = resolve;
      attempts++;
      try {
        fs.mkdirSync(scriptDir, { recursive: true });
        const script = writeTempPowershellScript('unspike-ocr', OCR_SCRIPT, scriptDir);
        const mine = spawn(powershellExe(), powershellFileArgs(script), { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
        // Le programme s'est arrêté pendant une écriture (EPIPE) : l'erreur arrive hors du try, sa fin est traitée par « exit ».
        mine.stdin.on('error', () => {});
        child = mine;
        try {
          if (mine.pid) os.setPriority(mine.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
        } catch { /* priorité laissée */ }
        mine.stdout.setEncoding('utf8');
        mine.stdout.on('data', (chunk: string) => {
          if (child !== mine) return;
          buffer += chunk;
          if (readyDone && /^READY\r?$/m.test(buffer)) {
            buffer = buffer.replace(/^READY\r?\n?/m, '');
            readyDone(true);
            readyDone = undefined;
          }
          const err = /^ERR\t(.*)$/m.exec(buffer);
          if (readyDone && err) {
            failed = err[1]!.trim();
            readyDone(false);
            readyDone = undefined;
          }
          if (waiting && /^END\r?$/m.test(buffer)) {
            const text = buffer;
            buffer = '';
            const w = waiting;
            waiting = undefined;
            w(text);
          }
        });
        mine.on('error', (error) => {
          if (child !== mine) return;
          failed ??= error.message;
          readyDone?.(false);
          waiting?.(undefined);
        });
        mine.on('exit', () => {
          if (child !== mine) return;
          failed ??= 'reconnaissance de texte arrêtée'; // i18n-ignore : journal
          readyDone?.(false);
          waiting?.(undefined);
          child = undefined;
        });
        setTimeout(() => {
          if (readyDone) {
            // Machine chargée : PowerShell peut mettre plus d'une minute ; on laisse deux autres essais.
            failed = 'reconnaissance de texte pas prête après 60 s'; // i18n-ignore : journal
            readyDone(false);
            readyDone = undefined;
            retire(attempts < 3);
          }
        }, 60_000).unref();
      } catch (error) {
        failed = (error as Error).message;
        resolve(false);
      }
    }));

  return {
    failure: () => failed,
    async recognize(png) {
      if (!(await start()) || !child) return undefined;
      const text = await new Promise<string | undefined>((resolve) => {
        const timer = setTimeout(() => {
          waiting = undefined;
          resolve(undefined);
        }, OCR_TIMEOUT_MS);
        waiting = (t) => {
          clearTimeout(timer);
          resolve(t);
        };
        child!.stdin.write(`${png}\n`);
      });
      if (text === undefined) return undefined;
      const parsed = parseOcrOutput(text);
      if (parsed.error) {
        log(`UnSpike : lecture du score de l'écran : ${parsed.error}.`); // i18n-ignore : journal
        return undefined;
      }
      return parsed.lines;
    },
    stop() {
      try {
        child?.stdin.end();
        child?.kill();
      } catch { /* déjà arrêté */ }
      child = undefined;
    },
  };
}

/** Une copie de la fenêtre du jeu ; `slice` : seulement cette bande de ses lignes (sinon la fenêtre entière). */
export type DmdFrame = CapturedFrame & { slice?: WindowSlice };

export interface DmdSource {
  /**
   * La copie en mémoire de la fenêtre du jeu Stern ; undefined : fenêtre pas encore là, ou rien de lisible. `rows` :
   * seulement ces lignes (fractions de sa hauteur), le reste n'est pas copié.
   */
  capture(rows?: { y0: number; y1: number }): DmdFrame | undefined;
  /** Ce qui recouvre la fenêtre, pour le journal. */
  why?(): string;
}

/**
 * La fenêtre du jeu Stern (classe « unspike-display »), copiée à l'écran, jamais par PrintWindow : cette fenêtre GL
 * redessine seule, et lui envoyer un message de peinture toutes les 1,5 s la ferait scintiller (cause probable). Recouverte, l'image de l'écran serait celle d'une autre fenêtre : pas de
 * lecture (keepSternOnTop la remet devant en une seconde).
 */
export function spikeWindowSource(isGame?: (w: WindowInfo) => boolean): DmdSource {
  return {
    capture(rows) {
      const win = uncoveredSpikeWindow(listWindows((w) => w.visible), isGame);
      if (!win) return undefined;
      const r = win.rect as Rect;
      if (!rows) return captureScreen(r);
      const top = Math.floor(rows.y0 * r.height);
      const bottom = Math.ceil(rows.y1 * r.height);
      const frame = captureScreen({ x: r.x, y: r.y + top, width: r.width, height: bottom - top });
      return frame && { ...frame, slice: { top, height: Math.round(r.height) } };
    },
    why() {
      return windowsCoveringSpike(listWindows((w) => w.visible), isGame)
        .map((w) => `${w.className} "${w.title}" (processus ${w.pid}, ${w.rect.width}x${w.rect.height} en ${w.rect.x},${w.rect.y})`)
        .join(', ');
    },
  };
}

export interface SpikeDmdScoreOptions {
  dataDir: string;
  /** Pour les journaux et les noms de fichiers de diagnostic. */
  table: string;
  /** Moteur nommé au journal : UnSpike par défaut, VPMU (fenêtre Score View de VPX, vpmuScoreWindow). */
  engine?: string;
  log(line: string): void;
  source?: DmdSource;
  recognizer?: Recognizer;
  now?(): number;
  everyMs?: number;
}

/** Même forme que le relevé en direct de VPX (solo-score-watch.ts) : games() / readable() / stop(). */
export function watchSpikeDmdScore(o: SpikeDmdScoreOptions): SoloScoreWatch {
  const now = o.now ?? Date.now;
  const source = o.source ?? spikeWindowSource();
  const tmp = path.join(o.dataDir, 'tmp', 'unspike-dmd');
  const recognizer = o.recognizer ?? windowsRecognizer(tmp, o.log);
  const tracker = new DmdScoreTracker();
  const engine = o.engine ?? 'UnSpike';
  let stopped = false;
  let busy = false;
  let reads = 0;
  let frames = 0;
  let noWindowSince: number | undefined;
  let said = new Set<string>();
  let diagCount = 0;
  let quiet = 0;
  let lastValue: number | undefined;
  let method: string | undefined;
  let readable = false;
  let variantIndex = 0;
  const variants: OcrVariant[] = ['binaire', 'gris'];

  const once = (key: string, line: string) => {
    if (said.has(key)) return;
    said.add(key);
    o.log(line);
  };

  function diagnose(png: Buffer, variant: OcrVariant, lines: OcrLine[] | undefined, reading: DmdReading | undefined, why: string): void {
    if (diagCount >= DIAG_MAX_PER_GAME) return;
    try {
      fs.mkdirSync(tmp, { recursive: true });
      const stem = `${o.table.replace(/[^\w.-]+/g, '_')}-${new Date(now()).toISOString().replace(/[-:T]/g, '').slice(0, 14)}-${String(++diagCount).padStart(2, '0')}`;
      fs.writeFileSync(path.join(tmp, `${stem}.png`), png);
      // Les premières fois, l'écran entier en niveaux de gris (seule copie de toute la fenêtre, trois fois par partie) :
      // de quoi recaler les cadres sur un autre jeu SPIKE 2.
      const full = diagCount <= DIAG_FULL_FRAMES ? source.capture() : undefined;
      if (full) fs.writeFileSync(path.join(tmp, `${stem}-ecran.png`), encodeGrayPng(prepareForOcr(full, 'gris')));
      fs.writeFileSync(
        path.join(tmp, `${stem}.txt`),
        `${why}\nvariante : ${variant}\nméthode de copie : ${method ?? '?'}\nlecture : ${JSON.stringify(reading)}\nmots :\n${(lines ?? []).map((l) => l.words.map((w) => `${w.text} [${w.left},${w.top} ${w.width}x${w.height}]`).join('  ')).join('\n')}\n`, // i18n-ignore : fichier de diagnostic
      );
      const old = fs.readdirSync(tmp).filter((f) => /\.(png|txt)$/.test(f));
      if (old.length > DIAG_KEEP_FILES) {
        const byAge = old.map((f) => ({ f, t: fs.statSync(path.join(tmp, f)).mtimeMs })).sort((a, b) => a.t - b.t);
        for (const e of byAge.slice(0, old.length - DIAG_KEEP_FILES)) fs.rmSync(path.join(tmp, e.f), { force: true });
      }
    } catch { /* le diagnostic ne gêne jamais la partie */ }
  }

  async function poll(): Promise<void> {
    if (stopped || busy) return;
    busy = true;
    try {
      // La bande des cadres seulement : la copie de l'écran se fait pendant que le jeu tourne.
      const frame = source.capture(SPIKE2_SCORE_ROWS);
      const at = now();
      if (!frame) {
        noWindowSince ??= at;
        if (at - noWindowSince > 60_000) {
          const why = source.why?.();
          once('fenetre', `${engine} (${o.table}) : lecture du score de l'écran : fenêtre du jeu Stern introuvable ou illisible depuis une minute${why ? `, recouverte par ${why}` : ''}.`); // i18n-ignore : journal
        }
        return;
      }
      noWindowSince = undefined;
      frames++;
      method = frame.method;
      const fullHeight = frame.slice?.height ?? frame.height;
      if (frames === 1) o.log(`${engine} (${o.table}) : lecture du score sur l'image du jeu Stern (${frame.width}x${fullHeight}, ${frame.slice ? `bande des scores de ${frame.height} lignes` : 'fenêtre entière'} copiée par ${frame.method === 'fenetre' ? 'la fenêtre' : "l'écran"}).`); // i18n-ignore : journal
      const variant = variants[variantIndex % variants.length]!;
      const image = { width: frame.width, height: frame.height, data: frame.data };
      // Seuls les cadres de score (en bas de l'écran) sont lus : l'image entière, avec son décor et son logo, fait rater la ligne.
      const band = scoreBand(image, variant, frame.slice);
      if (!band) {
        once('forme', `${engine} (${o.table}) : lecture du score de l'écran : la fenêtre du jeu Stern (${frame.width}x${fullHeight}) n'a pas la forme d'un écran de jeu.`); // i18n-ignore : journal
        return;
      }
      const png = encodeGrayPng(band.image);
      // Un nom neuf à chaque image : un verrou tardif sur la précédente (antivirus, flux pas encore libéré) ne bloque jamais l'écriture.
      const file = path.join(tmp, `courante-${frames % 4}.png`);
      fs.mkdirSync(tmp, { recursive: true });
      try {
        fs.writeFileSync(file, png);
      } catch {
        return; // fichier encore verrouillé : on reprend à la lecture suivante
      }
      const lines = await recognizer.recognize(file);
      if (stopped) return;
      if (!lines) {
        const why = recognizer.failure();
        if (why) once('ocr', `${engine} (${o.table}) : lecture du score de l'écran impossible : ${why}.`); // i18n-ignore : journal
        return;
      }
      readable = true;
      reads++;
      const reading = readBandScore(lines, band.rows, band.image);
      const misread = reading.kind === 'ambiguous' && !reading.values.length;
      // Rien de lisible, ou un nombre mal lu, avec cette préparation : l'autre à la lecture suivante.
      if (reading.kind === 'none' || misread) variantIndex++;
      tracker.feed(at, reading);
      for (const note of tracker.drainNotes()) o.log(`${engine} (${o.table}) : lecture du score : ${note}.`); // i18n-ignore : journal
      if (reading.kind === 'score' && reading.value !== lastValue) {
        lastValue = reading.value;
        quiet = 0;
        diagnose(png, variant, lines, reading, 'nouveau nombre lu'); // i18n-ignore : journal
      } else if (reading.kind !== 'score' && ++quiet % DIAG_EVERY === 1) {
        diagnose(png, variant, lines, reading, misread ? 'nombre mal lu en partie' : reading.kind === 'ambiguous' ? 'plusieurs nombres' : 'aucun nombre de score'); // i18n-ignore : journal
      }
    } catch (error) {
      once('erreur', `${engine} (${o.table}) : lecture du score de l'écran en échec (${(error as Error).message}).`); // i18n-ignore : journal
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(() => void poll(), o.everyMs ?? DMD_POLL_MS);
  void poll();
  return {
    games: () => tracker.games(),
    readable: () => readable,
    stop() {
      if (!stopped) {
        stopped = true;
        clearInterval(timer);
        recognizer.stop();
        const games = tracker.stop(now());
        o.log(`${engine} (${o.table}) : lecture du score de l'écran finie, ${frames} image(s) copiée(s), ${reads} lue(s), ${games.length} partie(s) avec un score sûr${games.length ? ` (${games.map((g) => g.scores[0]).join(', ')})` : ''}.`); // i18n-ignore : journal
        said = new Set();
        return games;
      }
      return tracker.games();
    },
  };
}
