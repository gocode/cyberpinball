import { contextBridge, ipcRenderer } from 'electron';

// Jeu de rythme (rythme.ts) : le pont des trois écrans (renderer/rythme.html). Le playfield demande la
// liste des morceaux, l'adresse de lecture d'un morceau et sa partition en cache, écrit les partitions
// et les réglages, et envoie son état ; le fronton et le DMD le reçoivent.

contextBridge.exposeInMainWorld('cyberI18n', ipcRenderer.sendSync('i18n') ?? {});

contextBridge.exposeInMainWorld('cyberRythme', {
  init: () => ipcRenderer.invoke('rythme:init'),
  morceau: (cle: string) => ipcRenderer.invoke('rythme:morceau', cle),
  ecrirePartition: (cle: string, donnees: unknown) => ipcRenderer.send('rythme:partition', cle, donnees),
  ecrireReglages: (reglages: unknown) => ipcRenderer.send('rythme:reglages', reglages),
  etat: (etat: unknown) => ipcRenderer.send('rythme:etat', etat),
  surEtat: (callback: (etat: unknown) => void) => {
    ipcRenderer.on('rythme:etat', (_event, etat) => callback(etat));
  },
  surTouche: (callback: (touche: { code: string; bas: boolean; repete: boolean }) => void) => {
    ipcRenderer.on('rythme:touche', (_event, touche) => callback(touche));
  },
  /** Ferme le jeu et ouvre l'écran du front-end qui règle ses boutons. */
  boutons: () => ipcRenderer.send('rythme:boutons'),
  quitter: () => ipcRenderer.send('rythme:quitter'),
});
