// Point d'entrée de l'application. Premier démarrage (pas encore de borne
// configurée) ou --assistant : assistant (--boutons, --son… : une seule de ses étapes).
// --reglages : écran de réglages de VPX seul. Sinon : menu des tables.

// Premier : en bac à sable, un profil de Chromium à lui (deux essais en même temps ne se gênent plus), sans rien charger de l'application.
import './sandbox-profile';
// Aussitôt : le relais des essais sans opérateur vers le bureau caché, avant de charger le reste (relais-hors-ecran.ts).
import './relais-hors-ecran';
// Ensuite : refuse toute écriture hors du bac à sable pendant un essai sans opérateur.
import './sandbox-guard';
// Puis la garde des liens physiques : aucune écriture sur place dans un fichier partagé avec une autre installation.
import './hardlink-guard';
// Puis le chronomètre des appels bloquants (spawnSync…) jusqu'à la première fenêtre, noté au journal (startup-blocking.ts).
import { stopStartupBlockingWatch } from './startup-blocking';
// Puis, avant le démarrage d'Electron : le mode hors écran des essais sans opérateur.
import { OFFSCREEN } from './offscreen';
// Puis une restauration préparée (Sauvegardes) : ses fichiers posés avant que quoi que ce soit ne les lise.
import './restore-on-start';
// Puis l'orientation des écrans pendant la session : sa sortie (will-quit) passe avant celle de la
// borne dédiée, qui sort avec son propre code.
import { startOrientation } from './display-orientation';
// Puis la borne dédiée (Cyber Pinball lancé par Shell Launcher) : son option retirée des
// arguments, ceux d'une relance repris, avant les modules qui les lisent.
import './dedicated-session';
// Puis la langue de l'interface, avant les modules qui affichent quelque chose.
import './language';
import { app } from 'electron';
import { layoutOf, loadCabinet, scanTables, trialEnvNotice, flushInfoCache, useInfoCache, UPDATE_WITNESS_ENV, wizardStepOf, writeWitness } from '@cyberpinball/core';
import { holdWhileUpdating } from './maj-gate';
import { awaitScreens, startFrontend } from './frontend';
import { locations } from './paths';
import { surveyDisplays } from './medias-releve';
import { otherFrontendsGate } from './frontend-gate';
import { guardScreens, isRelaunching, isRelay } from './screen-guard';
import * as path from 'node:path';
import { configureLifetime, isQuitting } from './app-lifetime';
import { holdSingleInstance } from './single-instance';
import { startIdleCursor } from './idle-cursor';
import { startPointerFallback } from './pointer-fallback';
import { startSettingsAlone } from './settings';
import { beatPulse, superviseCabinet } from './supervisor';
import { noteAppRunning, runRelaunchWatcher } from './start-relaunch';
import { focusSafeLookup, noApplicationMenu } from './app-menu';
import { journalConsole } from './journal';
import { setLoopPhase, watchEventLoop } from './event-loop-watch';
import { startFreezeWatch } from './freeze-watch';
import { profileRepeatedStalls, profileStartup } from './stall-profile';
import { journalIncidents, journalNativeCrashes, journalPolicyViolations, journalProcessesGone, journalUncaught, reviveCrashedWindows } from './uncaught';
import { startWizard } from './wizard';
import { stereoOffAtStart } from './nvidia-3dvision';
import { videoDecodeStartLine } from './video-decode';
import { terminateCurrentProcess } from '@cyberpinball/win-displays/dist/desktop';

delete process.env.PSModulePath; // hérité de PowerShell 7, il prive Windows PowerShell 5.1 de Get-FileHash (powershell-propre.test.ts)

// Aucun menu d'application : les raccourcis du menu par défaut d'Electron faisaient tomber la borne (app-menu.ts).
noApplicationMenu();
// Un clic dans un menu natif cherche la page qui a le focus : jamais parmi les pages hors écran (app-menu.ts).
focusSafeLookup();
const loc = locations();
// Tout ce que l'application écrit dans sa console, aussi dans <données>\logs\journal.txt : un essai sur la borne s'explique après coup.
journalConsole(loc.dataDir);
// Tout arrêt du processus principal de plus de 500 ms, avec sa phase : les touches passent toutes par lui (event-loop-watch.ts).
watchEventLoop();
// La première minute, quel code occupait le processus principal pendant chacun (stall-profile.ts).
const stopStartupProfile = profileStartup({ stateFile: path.join(loc.dataDir, 'releve-demarrage.json') });
// Un blocage sans fin pendant une partie (journal figé, 20/12/2026) : un fil à part l'écrit au journal (freeze-watch.ts).
if (!OFFSCREEN) startFreezeWatch({ file: path.join(loc.dataDir, 'logs', 'journal.txt') });
// Banc de fluidité hors écran (CYBERPINBALL_ARRET_MS) : les piles des arrêts sont notées à la sortie, pas après 75 s.
if (process.env.CYBERPINBALL_ARRET_MS) app.once('before-quit', stopStartupProfile);
// Contenu des .info des tables gardé d'un lancement à l'autre (infocache.ts) : l'inventaire n'ouvre plus 1 400 fichiers.
useInfoCache(path.join(loc.dataDir, 'cache-info-tables.json'));
app.once('before-quit', flushInfoCache);
// Ensuite, seulement si des arrêts se répètent hors partie.
profileRepeatedStalls();
// Variables d'essai vues au démarrage : notées ; hors essai, un avertissement (un veilleur resté d'un
// essai rouvrait Cyber Pinball en essai, 29/11/2026).
const trialNotice = trialEnvNotice(process.env);
if (trialNotice) (trialNotice.warn ? console.warn : console.log)(trialNotice.text);
// À l'écran, une erreur non rattrapée est notée dans <données>\logs\erreurs.txt et
// l'application continue, sans boîte modale (hors écran : l'essai s'arrête, offscreen.ts).
if (!OFFSCREEN) journalUncaught(loc.dataDir);
// Incidents rattrapés (page tombée, geste du téléphone non transmis, demande refusée) : erreurs.txt aussi.
journalIncidents(loc.dataDir);
// Plantages natifs, que Node ne voit pas : Crashpad en garde le rapport (rien n'est envoyé), relevé
// dans erreurs.txt au démarrage suivant. Pas pendant un essai : ses processus survivraient au relevé.
if (!OFFSCREEN) journalNativeCrashes(loc.dataDir);
// Un rendu ou le GPU de Chromium qui s'arrête : noté dans le journal (menu resté invisible, 06/11/2026).
journalProcessesGone();
journalPolicyViolations();
// Une fenêtre dont le rendu tombe ou se fige est rechargée : jamais d'écran noir sans issue.
reviveCrashedWindows();
const wantsSettings = process.argv.includes('--reglages');
const wantsWizard = !wantsSettings && (process.argv.includes('--assistant') || wizardStepOf(process.argv) !== undefined || !loadCabinet(loc.dataDir));

// Shell du compte (« Borne dédiée » sans Shell Launcher) : ce processus n'est que le surveillant
// qui lance et relance Cyber Pinball.
// Veilleur de la relance par Start (start-relaunch.ts) : aucune fenêtre, il lance Cyber Pinball
// fermé sur un appui long du bouton Start.
// Relevé à blanc des médias en partie (medias-releve.ts) : la décision de chaque table, rien d'écrit, puis la sortie.
const displaySurvey = process.argv.find((a) => a.startsWith('--releve-medias='))?.slice('--releve-medias='.length);
if (displaySurvey) {
  void app
    .whenReady()
    .then(() => surveyDisplays(loc, displaySurvey))
    .then(
      (n) => console.log(`Relevé des médias : ${n} tables, ${displaySurvey}.`), // i18n-ignore : journal
      (error) => console.log(`Relevé des médias impossible (${(error as Error).message}).`), // i18n-ignore : journal
    )
    .finally(() => app.exit(0));
} else if (!superviseCabinet(loc.dataDir) && !runRelaunchWatcher() && !holdWhileUpdating(loc.root)) {
  // Lancé par le surveillant de la borne dédiée : le pouls qui lui dit que ce processus vit.
  beatPulse();
  // Fermer le menu ou l'assistant depuis Windows ferme toute l'application ; une relève n'en est pas une fermeture.
  configureLifetime({ relaunching: isRelaunching, journalFile: path.join(loc.dataDir, 'logs', 'journal.txt') });
  // Une seule instance : un second lancement ramène celle qui est ouverte (single-instance.ts).
  const single = holdSingleInstance({ relaying: isRelay(), ignore: () => isRelaunching() || isQuitting() });
  // Les appels bloquants faits avant la première fenêtre, au journal (startup-blocking.ts).
  app.once('browser-window-created', () => stopStartupBlockingWatch());
  // Avant toute fenêtre : la 3D stéréoscopique globale du pilote NVIDIA coupée, sinon l'ouverture reste
  // figée (nvidia-3dvision.ts). Sonde lancée dès que ce lancement est sûr de démarrer (jamais par un
  // second lancement, qui couperait le relief d'une partie en cours), pendant qu'Electron démarre ;
  // attendue avant la première fenêtre, sans jamais bloquer le processus principal.
  const stereoOff = single.then((go) => (go ? stereoOffAtStart() : undefined));
  app.whenReady().then(async () => {
    if (!(await single)) return app.exit(0);
    await stereoOff;
    const decodeLine = videoDecodeStartLine();
    if (decodeLine) console.log(decodeLine);
    // Le veilleur de la relance par Start sait que Cyber Pinball est ouvert : il ne relance rien.
    noteAppRunning(loc.dataDir);
    // Relancé par maj-legere.ts : la preuve que cette version démarre, sinon l'ancienne est remise.
    const witness = process.env[UPDATE_WITNESS_ENV];
    if (witness) {
      try {
        writeWitness(witness, app.getVersion());
      } catch (error) {
        console.log(`Témoin de mise à jour non écrit (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }
    // Un autre menu de borne ouvert (PinUP Popper…) : aucun écran n'est pris avant qu'il soit
    // fermé, ou que l'utilisateur choisisse de continuer quand même.
    const gate = await otherFrontendsGate();
    if (!gate.proceed) return app.quit();
    // Avant toute autre fenêtre : chaque écran de la borne est couvert dès maintenant.
    guardScreens({ wizard: wantsWizard });
    // Puis l'écran du playfield dans son orientation de jeu, pour la session seulement, avant que
    // le menu ou l'assistant ne lisent les écrans.
    await startOrientation();
    // Le pointeur de la souris se masque quand on ne s'en sert plus, sur toutes les pages.
    startIdleCursor();
    // Pointeur dessiné quand Windows ne montre pas le sien (borne sans souris pilotée au téléphone).
    startPointerFallback();
    if (wantsSettings) void startSettingsAlone(loc.root ? scanTables(layoutOf(loc.root).tables) : []);
    else if (wantsWizard) {
      setLoopPhase('assistant'); // i18n-ignore : journal
      startWizard();
    } else {
      // Démarrage de Windows : un écran peut se présenter après nous (screens-arrival.ts).
      await awaitScreens();
      startFrontend();
    }
    gate.close();
    // Hors écran (sur le bureau caché, sous le job du relais) : à la sortie, pas d'attente de l'arrêt d'Electron ni de Chromium (desktop.ts).
    // Posé en dernier, après les autres écouteurs de 'exit' : ils ont déjà écrit leur journal.
    if (OFFSCREEN && process.platform === 'win32') {
      process.on('exit', (code) => terminateCurrentProcess(code));
      // Fermeture normale : l'arrêt d'Electron entre will-quit et 'exit' (fils, processus de Chromium) a duré 20 à 70 s sous
      // charge, sans rien noter (11/12/2026). Ici, 'exit' est émis tout de suite : les écouteurs écrivent leur journal, le dernier tue le processus.
      app.once('will-quit', () => process.emit('exit', 0));
    }
  });
  app.on('window-all-closed', () => app.quit());
}
