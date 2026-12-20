// Cyber Pinball se ferme tout entier avec sa fenêtre (packages/core/src/lifetime.ts) : fermer le
// menu ou l'assistant depuis Windows (bouton de la barre des tâches, Alt+F4) ne laisse aucune de
// ses autres fenêtres ni aucun processus derrière lui.

import { app, BrowserWindow } from 'electron';
import { Worker } from 'node:worker_threads';
import { QUIT_HARD_KILL_MS, QUIT_WATCHDOG_MS, journalLine, quitAfterWindowClosed, quitStepLine } from '@cyberpinball/core';

/** Fenêtres sans bouton dans la barre des tâches (createWindow le note, hors écran compris). Une
 * fenêtre inconnue (créée hors de createWindow, banc d'essai) compte comme en ayant un : elle garde l'application. */
const withoutTaskbar = new WeakSet<BrowserWindow>();
/** Fenêtres principales : fermées depuis Windows, elles ferment l'application. */
const mainWindows = new WeakMap<BrowserWindow, string>();
let quitting = false;
let quitAsked = 0;
let installed = false;
let journalFile: string | undefined;
/** Relève en cours (screen-guard.ts, donné par main.ts : pas d'import circulaire avec createWindow). */
let isRelaunching: () => boolean = () => false;

export function configureLifetime(opts: { relaunching: () => boolean; journalFile?: string }): void {
  isRelaunching = opts.relaunching;
  journalFile = opts.journalFile;
}

/**
 * Étape de la sortie (appel synchrone : Windows, écrans, barres des tâches) : début et fin au
 * journal, écrits avant et après. Un début sans fin désigne ce qui a figé le processus (28/11/2026).
 * Hors sortie en cours (relève, essai), l'étape s'exécute sans rien noter.
 */
export function timedQuitStep<T>(label: string, step: () => T): T {
  if (!quitting && !exiting) return step();
  const t0 = Date.now();
  console.log(quitStepLine(label, 'begin', t0 - (quitAsked || t0)));
  try {
    const result = step();
    console.log(quitStepLine(label, 'end', Date.now() - (quitAsked || t0), Date.now() - t0));
    return result;
  } catch (error) {
    console.warn(quitStepLine(label, 'failed', Date.now() - (quitAsked || t0), Date.now() - t0, (error as Error).message));
    throw error;
  }
}
let exiting = false;
process.once('exit', () => {
  exiting = true;
});

/**
 * Garde-fou hors de la boucle d'événements : la minuterie de installQuitWatch ne se déclenche pas
 * quand le processus principal est figé dans un appel synchrone (« Application Hang », 28/11/2026).
 * Un fil à part tue le processus au bout de QUIT_HARD_KILL_MS. Les barres des tâches et l'orientation
 * des écrans non rendues le sont au démarrage suivant (témoins sur disque).
 */
function armHardKill(): void {
  try {
    const note = journalFile ? journalLine('avertissement', [`Fermeture : le processus principal est figé depuis ${QUIT_HARD_KILL_MS / 1000} s ; processus tué (garde-fou).`]) : ''; // i18n-ignore : journal
    const code = `const fs=require('node:fs');setTimeout(()=>{try{if(${JSON.stringify(journalFile ?? '')}){fs.appendFileSync(${JSON.stringify(journalFile ?? '')},new Date().toISOString()+${JSON.stringify(note.replace(/^\S+/, ''))});}}catch{}try{process.kill(${process.pid},'SIGKILL')}catch{}},${QUIT_HARD_KILL_MS});`;
    new Worker(code, { eval: true }).unref();
  } catch (error) {
    console.warn(`Fermeture : garde-fou du processus indisponible : ${(error as Error).message}`); // i18n-ignore : journal
  }
}

/** createWindow : la fenêtre aura-t-elle un bouton dans la barre des tâches (skipTaskbar demandé, pas celui du hors écran) ? */
export function noteTaskbarButton(win: BrowserWindow, skipTaskbar: boolean | undefined): void {
  if (skipTaskbar) withoutTaskbar.add(win);
  watchClose(win);
}

/** Fenêtre principale (menu, assistant) : fermée autrement que par Cyber Pinball, toute l'application se ferme. */
export function quitWithWindow(win: BrowserWindow, label: string): void {
  mainWindows.set(win, label);
}

/** Cette fenêtre est-elle une fenêtre principale (celle dont la fermeture ferme toute l'application) ? */
export function isMainWindow(win: BrowserWindow): boolean {
  return mainWindows.has(win);
}

/** Fenêtres fermées par Cyber Pinball lui-même (au lancement d'une partie) : leur fermeture ne ferme jamais l'application. */
const closedByUs = new WeakSet<BrowserWindow>();

/**
 * Ferme une fenêtre annexe sans que cette fermeture puisse fermer l'application (même si elle était la dernière
 * à avoir un bouton dans la barre des tâches). Jamais une fenêtre principale : elle ne se ferme que sur
 * la demande de Windows ou de l'utilisateur, jamais par un nettoyage (essais du 19 et 20/12/2026 : le menu
 * se fermait entièrement au lancement d'une partie).
 */
export function closeWindowWithoutQuitting(win: BrowserWindow): boolean {
  if (win.isDestroyed() || mainWindows.has(win)) return false;
  closedByUs.add(win);
  win.close();
  return true;
}

/** Vrai une fois la fermeture de l'application commencée (before-quit hors relève). */
export function isQuitting(): boolean {
  return quitting;
}

function watchClose(win: BrowserWindow): void {
  installQuitWatch();
  const title = win.getTitle();
  win.on('closed', () => {
    if (closedByUs.has(win)) return;
    const left = BrowserWindow.getAllWindows().filter((w) => w !== win && !w.isDestroyed() && !withoutTaskbar.has(w)).length;
    const main = mainWindows.get(win);
    const reason = quitAfterWindowClosed({ quitting, relaunching: isRelaunching(), main: main !== undefined, hadTaskbarButton: !withoutTaskbar.has(win), taskbarWindowsLeft: left });
    if (!reason) return;
    console.log(
      reason === 'main'
        ? `Fermeture : fenêtre « ${main} » fermée depuis Windows, Cyber Pinball se ferme entièrement.`
        : `Fermeture : « ${title} » était la dernière fenêtre avec un bouton dans la barre des tâches, Cyber Pinball se ferme entièrement.`,
    );
    app.quit();
  });
}

/**
 * Une fermeture demandée qui n'aboutit pas (une fenêtre la refuse, une sortie bloque) laissait le
 * processus vivre sans fenêtre : notée au journal avec ce qui reste ouvert, puis forcée.
 */
function installQuitWatch(): void {
  if (installed) return;
  installed = true;
  app.on('before-quit', () => {
    // Relève : l'ancien processus garde ses fenêtres jusqu'à ce que le nouveau peigne les siennes.
    if (isRelaunching() || quitting) return;
    quitting = true;
    const asked = Date.now();
    quitAsked = asked;
    console.log(quitStepLine(`demandée, ${BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed()).length} fenêtre(s) ouverte(s)`, 'begin', 0)); // i18n-ignore : journal
    armHardKill();
    app.once('will-quit', () => console.log(quitStepLine('fermeture des fenêtres', 'end', Date.now() - asked, Date.now() - asked))); // i18n-ignore : journal
    process.once('exit', () => console.log(quitStepLine('processus terminé', 'end', Date.now() - asked, 0))); // i18n-ignore : journal
    setTimeout(() => {
      const open = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
      const titles = open.map((w) => `« ${w.getTitle()} »`).join(', ');
      console.warn(`Fermeture : Cyber Pinball tourne encore ${Math.round((Date.now() - asked) / 1000)} s après la demande (${open.length} fenêtre(s) ouverte(s)${titles ? ` : ${titles}` : ''}) ; sortie forcée.`);
      app.exit(0);
    }, QUIT_WATCHDOG_MS).unref();
  });
}
