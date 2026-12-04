// Jeu de rythme : l'analyse d'un morceau hors du fil de la page (l'écran d'analyse reste fluide).
// Reçoit le son en mono à 22 050 Hz, rend l'analyse et les partitions des quatre niveaux.

/* global importScripts, CyberRythmeAnalyse */

importScripts('rythme-analyse.js');

self.onmessage = (e) => {
  const { echantillons, frequence } = e.data;
  try {
    const A = CyberRythmeAnalyse;
    const analyse = A.analyser(echantillons, frequence, (fraction, etape) => self.postMessage({ fraction, etape }));
    const partitions = A.partitions(analyse);
    self.postMessage({ fini: true, analyse, partitions });
  } catch (error) {
    self.postMessage({ erreur: error && error.message ? error.message : String(error) });
  }
};
