// Mise à jour légère, second temps (packages/core/src/update.ts) : Cyber Pinball a téléchargé
// et déplié le paquet de l'application, puis lance ce script avant de se fermer, par son propre
// exécutable en mode Node (ELECTRON_RUN_AS_NODE) :
//   CyberPinball.exe <dossier>\maj-legere.js <dossier>\maj-legere.json
// Il attend la fin de Cyber Pinball, remplace app\resources\app par des renommages seulement
// (swapAppDir : l'ancien gardé à côté), relance Cyber Pinball avec ses arguments d'avant et
// attend que la version relancée dise qu'elle tourne (le témoin, UPDATE_WITNESS_ENV) : sinon il la
// ferme, remet l'ancienne et la relance. Au démarrage, data\mise-a-jour.json dit si la nouvelle
// version est là ; « Programmes et fonctionnalités » n'est mis à jour qu'une fois la nouvelle
// version vue en marche.
//
// Il ne reste jamais en vie : tout est borné, et un délai général (HARD_LIMIT_MS) clôt tout. Quoi
// qu'il arrive, il remet app\resources\app en état (repairAppDir) avant de sortir (17/12/2026 :
// une mise en place ratée laissait Cyber Pinball impossible à lancer, deux CyberPinball.exe
// restaient dans le Gestionnaire des tâches). Tant qu'il travaille, un marqueur
// (maj-legere.en-cours.json) dit aux lancements faits entre-temps d'attendre.
//
// C'est le script de la nouvelle version qui tourne (copié du paquet déplié à côté du
// téléchargement) : la mise en place profite de ses corrections. Il ne dépend ni d'Electron ni
// de koffi, et n'écrit que dans la racine de la borne et dans HKCU.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  clearSwapMarker,
  removePreviousAppSoon,
  repairAppDir,
  rollbackAppDir,
  swapAppDir,
  SWAP_LOG_START,
  UPDATE_WITNESS_ENV,
  updateFiles,
  waitForExit,
  waitForWitness,
  writeSwapMarker,
  type LightUpdateJob,
} from '@cyberpinball/core';

/** Clé de « Programmes et fonctionnalités », écrite par l'installeur (scripts/installeur/cyberpinball.nsi). */
const UNINSTALL_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\CyberPinball';
/** Temps laissé à la version relancée pour dire qu'elle tourne (démarrage de Windows, antivirus : large). */
const WITNESS_TIMEOUT_MS = 150_000;
/** Un processus relancé sorti en erreur : on lui laisse ce temps (une relève du menu, un second processus) avant de conclure. */
const CRASH_GRACE_MS = 4_000;
/** Le script tout entier : au-delà, il clôt tout et sort. */
const HARD_LIMIT_MS = 8 * 60_000;
/** Journal : au-delà, on ne garde que la fin. */
const LOG_MAX_BYTES = 200_000;

function trimLog(file: string): void {
  try {
    if (fs.statSync(file).size <= LOG_MAX_BYTES) return;
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, text.slice(text.length - LOG_MAX_BYTES / 2).replace(/^[^\n]*\n/, ''), 'utf8');
  } catch {
    // Pas de journal encore.
  }
}

/** Lance Cyber Pinball comme avant la mise à jour, hors du mode Node de ce script. */
function launch(job: LightUpdateJob, extraEnv: Record<string, string> = {}): ChildProcess {
  const env = { ...process.env, ...extraEnv };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(job.exe, job.args, { detached: true, stdio: 'ignore', cwd: job.cwd, env });
  child.unref();
  return child;
}

/** Ferme le processus lancé et ses fils (le sien seul : jamais un autre CyberPinball.exe par son nom). */
function killTree(pid: number | undefined): void {
  if (!pid) return;
  spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 20_000 });
}

/**
 * Dernier recours avant de remettre l'ancienne version : les CyberPinball.exe de ce dossier (hors ce
 * script) qui tiendraient encore la nouvelle. Une version qui n'a pas su démarrer n'a rien d'une
 * instance à garder.
 */
function stopStrandedInstances(exe: string): number {
  const quoted = exe.replace(/'/g, "''");
  const script = `$n = 0; Get-CimInstance Win32_Process -Filter "Name='CyberPinball.exe'" | Where-Object { $_.ExecutablePath -eq '${quoted}' -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $n++ }; Write-Output $n`; // i18n-ignore : script PowerShell
  const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, timeout: 30_000 });
  return Number.parseInt(run.stdout ?? '', 10) || 0;
}

async function main(): Promise<void> {
  const jobFile = process.argv[2];
  if (!jobFile) throw new Error('Usage : CyberPinball.exe maj-legere.js <maj-legere.json> (ELECTRON_RUN_AS_NODE=1)'); // i18n-ignore : usage
  const job = JSON.parse(fs.readFileSync(jobFile, 'utf8')) as LightUpdateJob;
  const files = updateFiles(path.dirname(job.log));
  trimLog(job.log);
  const log = (text: string) => {
    try {
      fs.appendFileSync(job.log, `${new Date().toISOString()} ${text}\n`, 'utf8');
    } catch {
      // Journal inaccessible : la mise à jour continue.
    }
  };
  let launched = false;
  const done = (code: number): never => {
    clearSwapMarker(files.inProgress);
    process.exit(code);
  };
  // Jamais en vie indéfiniment : au pire, l'application est remise en état et relancée.
  setTimeout(() => {
    log(`Délai général dépassé (${HARD_LIMIT_MS / 60_000} min) : application remise en état, script arrêté.`); // i18n-ignore : journal
    const repaired = repairAppDir(job.appDir);
    if (repaired.restored) log('Ancienne version remise en place.'); // i18n-ignore : journal
    if (!launched) launch(job);
    done(1);
  }, HARD_LIMIT_MS);

  writeSwapMarker(files.inProgress, { pid: process.pid, version: job.version, started: new Date().toISOString() });
  log(`${SWAP_LOG_START}${job.version} : attente de la fermeture de Cyber Pinball (${job.pid}).`); // i18n-ignore : journal
  const leftover = repairAppDir(job.appDir);
  if (leftover.restored || leftover.removed.length || leftover.error) log(`Reste d'une mise en place interrompue : ${leftover.restored ? 'application remise en place' : 'rien à remettre'}${leftover.removed.length ? `, ${leftover.removed.length} dossier(s) retiré(s)` : ''}${leftover.error ? `, erreur : ${leftover.error}` : ''}.`); // i18n-ignore : journal
  if (!(await waitForExit(job.pid, 60_000))) log('Cyber Pinball tourne encore après 60 s : remplacement tenté quand même.'); // i18n-ignore : journal

  let swapped = false;
  try {
    const cleaned = await swapAppDir(job.appDir, job.staged, { keepPrevious: true });
    swapped = true;
    log(`${job.appDir} remplacé${cleaned ? '' : ' (ancienne version gardée à côté jusqu\'à la preuve du démarrage)'}.`); // i18n-ignore : journal
  } catch (error) {
    log(`Échec, version précédente gardée : ${(error as Error).message}`); // i18n-ignore : journal
    if ((error as { appMissing?: boolean }).appMissing) {
      // Le dossier n'a pu être remis : on insiste jusqu'à ce que l'ancienne version y soit, jamais sans fin.
      const end = Date.now() + 90_000;
      for (;;) {
        const repaired = repairAppDir(job.appDir);
        if (fs.existsSync(job.appDir) || Date.now() > end) break;
        log(`Application toujours absente${repaired.error ? ` (${repaired.error})` : ''} : nouvel essai.`); // i18n-ignore : journal
        await new Promise((r) => setTimeout(r, 2_000));
      }
      log(fs.existsSync(job.appDir) ? 'Ancienne version remise en place.' : 'Application absente : remise en place au prochain passage de la mise à jour ou de l\'installeur.'); // i18n-ignore : journal
    }
  }

  if (!swapped) {
    clearSwapMarker(files.inProgress);
    launch(job);
    launched = true;
    log(`Relance (ancienne version) : ${job.exe} ${job.args.join(' ')}`); // i18n-ignore : journal
    return done(0);
  }

  // Relance de la nouvelle version, puis preuve qu'elle tourne.
  fs.rmSync(files.witness, { force: true });
  const child = launch(job, { [UPDATE_WITNESS_ENV]: files.witness });
  launched = true;
  let crashedAt = 0;
  child.on('error', (error) => {
    log(`Relance impossible : ${error.message}`); // i18n-ignore : journal
    crashedAt = Date.now() - CRASH_GRACE_MS;
  });
  child.on('exit', (code, signal) => {
    if (code !== 0) crashedAt = Date.now();
    log(`Le processus relancé est sorti (code ${code ?? signal}).`); // i18n-ignore : journal
  });
  log(`Relance : ${job.exe} ${job.args.join(' ')} (pid ${child.pid ?? '?'})`); // i18n-ignore : journal
  const verdict = await waitForWitness(files.witness, job.version, { timeoutMs: WITNESS_TIMEOUT_MS, gone: () => crashedAt > 0 && Date.now() - crashedAt >= CRASH_GRACE_MS });
  if (verdict === 'seen') {
    log(`La version ${job.version} tourne.`); // i18n-ignore : journal
    if (job.registry) updateRegistry(job, log);
    clearSwapMarker(files.inProgress);
    const removed = await removePreviousAppSoon(job.appDir, { retryMs: 10_000, delayMs: 500 });
    log(removed ? 'Ancienne version retirée.' : 'Ancienne version encore tenue : retirée au prochain démarrage.'); // i18n-ignore : journal
    return done(0);
  }

  // La nouvelle version ne démarre pas : on la ferme, on remet l'ancienne et on la relance.
  log(`La version ${job.version} n'a pas démarré (${verdict === 'late' ? `aucun signe de vie après ${WITNESS_TIMEOUT_MS / 1000} s` : 'processus sorti en erreur'}) : retour à la version précédente.`); // i18n-ignore : journal
  killTree(child.pid);
  await waitForExit(child.pid ?? 0, 10_000);
  let rolledBack = false;
  for (let attempt = 1; attempt <= 2 && !rolledBack; attempt++) {
    try {
      rolledBack = await rollbackAppDir(job.appDir, { retryMs: attempt === 1 ? 8_000 : 30_000 });
      if (!rolledBack) log('Pas d\'ancienne version complète à remettre.'); // i18n-ignore : journal
      else log('Ancienne version remise en place.'); // i18n-ignore : journal
      if (!rolledBack) break;
    } catch (error) {
      log(`Retour en arrière refusé (${(error as Error).message}).`); // i18n-ignore : journal
      if (attempt === 1) log(`${stopStrandedInstances(job.exe)} processus de Cyber Pinball fermé(s) : il(s) tenai(en)t la nouvelle version.`); // i18n-ignore : journal
    }
  }
  clearSwapMarker(files.inProgress);
  // L'état de l'application est le meilleur possible : elle est relancée quoi qu'il arrive.
  repairAppDir(job.appDir);
  launch(job);
  log(`Relance (${rolledBack ? 'ancienne version' : 'application telle qu\'elle est'}) : ${job.exe} ${job.args.join(' ')}`); // i18n-ignore : journal
  return done(0);
}

/** Version affichée par « Programmes et fonctionnalités », si l'installation est bien celle de cette clé. */
function updateRegistry(job: LightUpdateJob, log: (text: string) => void): void {
  const query = spawnSync('reg', ['query', UNINSTALL_KEY, '/v', 'InstallLocation'], { encoding: 'utf8', windowsHide: true, timeout: 15_000 });
  const location = /InstallLocation\s+REG_\w+\s+(.+)/.exec(query.stdout ?? '')?.[1]?.trim();
  if (!location || path.resolve(location).toLowerCase() !== path.dirname(job.exe).toLowerCase()) return;
  const set = spawnSync('reg', ['add', UNINSTALL_KEY, '/v', 'DisplayVersion', '/t', 'REG_SZ', '/d', job.version, '/f'], { windowsHide: true, timeout: 15_000 });
  log(set.status === 0 ? `Programmes et fonctionnalités : version ${job.version}.` : 'Programmes et fonctionnalités : version non écrite.'); // i18n-ignore : journal
}

main().catch((error) => {
  // Dernier filet : l'application remise en état et relancée, rien d'autre ne reste ouvert.
  try {
    const job = JSON.parse(fs.readFileSync(process.argv[2] ?? '', 'utf8')) as LightUpdateJob;
    fs.appendFileSync(job.log, `${new Date().toISOString()} Erreur imprévue : ${(error as Error).message}\n`, 'utf8'); // i18n-ignore : journal
    repairAppDir(job.appDir);
    clearSwapMarker(updateFiles(path.dirname(job.log)).inProgress);
    launch(job);
  } catch {
    // Rien de plus à faire.
  }
  process.exit(1);
});
