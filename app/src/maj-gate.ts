// Lancement pendant une mise à jour légère : maj-legere.ts remplace les fichiers de l'application
// puis relance Cyber Pinball tout seul. Un joueur qui croit à un plantage et relance lui-même
// pendant ce temps tiendrait les fichiers (la mise en place échouerait) ou s'approprierait
// l'instance unique avant la relance de la mise à jour. Ce lancement-là ne démarre donc rien : il le dit,
// attend la fin de la mise en place (marqueur maj-legere.en-cours.json), puis se relance proprement
// (la version en place, ou l'ancienne remise après un échec), ou se retire si l'application tourne déjà.
// La relance faite par maj-legere.ts porte CYBERPINBALL_MAJ_TEMOIN : elle ne passe jamais ici.

import * as path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { activeSwap, layoutOf, t, updateDownloadsDir, updateFiles, UPDATE_WITNESS_ENV } from '@cyberpinball/core';
import { coverDisplay } from './cover-display';
import { createWindow, primaryRect, whenReadyToShow } from './offscreen';
import { relaunchCovered } from './screen-guard';

const CHECK_MS = 1000;

/**
 * Vrai si une mise à jour légère est en cours de mise en place : ce lancement attend alors qu'elle
 * finisse (écran d'attente), puis se relance. Faux : démarrage ordinaire.
 */
export function holdWhileUpdating(root: string | undefined): boolean {
  if (!root || process.env[UPDATE_WITNESS_ENV]) return false;
  const marker = activeSwap(updateFiles(updateDownloadsDir(layoutOf(root).downloads)).inProgress);
  if (!marker) return false;
  console.log(`Mise à jour vers ${marker.version} en cours de mise en place : ce lancement attend sa fin, puis se relance.`); // i18n-ignore : journal
  const file = updateFiles(updateDownloadsDir(layoutOf(root).downloads)).inProgress;
  void app.whenReady().then(() => {
    const win = createWindow({
      frame: false,
      show: false,
      skipTaskbar: true,
      backgroundColor: '#030807',
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
    });
    coverDisplay(win, primaryRect());
    win.webContents.ipc.on('ready', () => win.webContents.send('state', waitingView(marker.version)));
    void win.loadFile(path.join(__dirname, '..', 'renderer', 'screen.html'));
    whenReadyToShow(win, () => win.show());
    let timer: NodeJS.Timeout | undefined = setInterval(() => {
      if (activeSwap(file)) return;
      finish(true);
    }, CHECK_MS);
    const finish = (relaunch: boolean) => {
      if (timer === undefined) return;
      clearInterval(timer);
      timer = undefined;
      console.log(relaunch ? 'Mise en place terminée : ce lancement redémarre.' : 'Lancement abandonné pendant la mise en place.'); // i18n-ignore : journal
      // L'écran d'attente reste jusqu'à ce que le nouveau processus ait peint ses fenêtres : relaunchCovered ferme ensuite celui-ci.
      if (relaunch) return relaunchCovered(process.argv.slice(1));
      for (const w of BrowserWindow.getAllWindows()) w.destroy();
      app.exit(0);
    };
    win.on('closed', () => finish(false));
  });
  return true;
}

function waitingView(version: string) {
  return {
    phase: 'gate',
    highlight: true,
    color: '#36c9b4',
    rotation: 0,
    prompt: t('Mise à jour vers la {version} en cours', { version }),
    name: '',
    details: t('Cyber Pinball remplace ses fichiers puis redémarre tout seul dans quelques secondes. Rien à faire : ne le relance pas.'),
    step: '',
    hint: '',
    actions: [],
  };
}
