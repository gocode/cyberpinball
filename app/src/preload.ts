import { contextBridge, ipcRenderer, webUtils } from 'electron';

// Langue de l'interface et son catalogue (language.ts), lus par renderer/i18n.js ; en français
// quand le processus principal ne les fournit pas (démonstrations qui chargent la page seule).
// Sans réponse, sendSync rend {} : renderer/i18n.js prend alors le français.
contextBridge.exposeInMainWorld('cyberI18n', ipcRenderer.sendSync('i18n') ?? {});

// Touche traitée par le processus principal (key-input.ts) : la page ne s'en sert pas
// (défilement, focus, bouton activé). Elle n'est pas annulée là-bas, pour que son
// relâchement y arrive : Chromium l'aurait sinon jeté.
window.addEventListener(
  'keydown',
  (event) => {
    if (ipcRenderer.sendSync('key-handled', event.code)) event.preventDefault();
  },
  true,
);

// Chaque fenêtre d'écran reçoit son propre état ; les touches sont captées côté
// processus principal (before-input-event). Le rendu n'envoie que les clics de
// souris et les fichiers glissés sur la fenêtre.
contextBridge.exposeInMainWorld('cyber', {
  onState: (callback: (state: unknown) => void) => {
    ipcRenderer.on('state', (_event, state) => {
      try {
        callback(state);
      } finally {
        // Autopilote de l'assistant (wizard.ts, runAutopilot) : l'écran dit quel état il vient d'afficher.
        const seq = (state as { autopilotSeq?: unknown } | undefined)?.autopilotSeq;
        if (typeof seq === 'number') ipcRenderer.send('state-shown', seq);
      }
    });
  },
  ready: () => ipcRenderer.send('ready'),
  // Les profils de la borne (profiles-bridge.ts) : « profiles:<nom> » ; l'état est aussi dans `profiles`.
  profiles: (name: string, ...args: unknown[]) => ipcRenderer.invoke(`profiles:${name}`, ...args),
  // DMD du menu vivant (live-dmd.ts) : chaque image changée de l'afficheur, ou le média de la table.
  onDmd: (callback: (shot: unknown) => void) => {
    ipcRenderer.on('dmd', (_event, shot) => callback(shot));
  },
  // Fond FullDMD en partie (fond-fulldmd-partie.ts) : chaque évènement de la table, sa réaction et son côté.
  onBackdropEvent: (callback: (event: unknown) => void) => {
    ipcRenderer.on('fond-event', (_event, ev) => callback(ev));
  },
  // LED de la grille du fronton (grille-fronton-leds.ts) : une image par haut-parleur, 30 fois par seconde.
  onGrilleLeds: (callback: (frame: unknown) => void) => {
    ipcRenderer.on('grille-leds', (_event, frame) => callback(frame));
  },
  // Souris : clics et fichiers glissés sur la fenêtre (gestion des tables).
  act: (action: unknown) => ipcRenderer.send('action', action),
  pathOf: (file: File) => webUtils.getPathForFile(file),
  // Médias des jeux : erreur de lecture d'une image ou d'une vidéo (journal du médecin).
  mediaError: (error: unknown) => ipcRenderer.send('media-error', error),
  // Fluidité de l'écran des tables pendant le défilement (renderer/cadence-ecran.js, journal).
  screenPace: (pace: unknown) => ipcRenderer.send('screen-pace', pace),
  // Fluidité de chaque fenêtre pendant le chargement d'une table (renderer/cadence-ecran.js, journal).
  loadingPace: (pace: unknown) => ipcRenderer.send('loading-pace', pace),
  // Son du menu (renderer/menu-audio.js) : sortie où chaque flux vient d'être posé (journal, jeux sans choix de sortie).
  menuAudioSink: (sink: unknown) => ipcRenderer.send('menu-audio-sink', sink),
  // Mode débogage (renderer/debogage-cadence.js) : la page compte ses images quand le processus principal le demande,
  // et dit au bout de combien de temps un média de la roue est prêt.
  onDebugPace: (callback: (on: boolean) => void) => {
    ipcRenderer.on('debug-pace', (_event, on) => callback(Boolean(on)));
  },
  debugPace: (pace: unknown) => ipcRenderer.send('debug-pace', pace),
  debugMedia: (media: unknown) => ipcRenderer.send('debug-media', media),
  // Assistant : sons de test joués par cette fenêtre sur la sortie audio demandée,
  // et compte rendu (sortie trouvée ou non, canaux disponibles).
  onSound: (callback: (command: unknown) => void) => {
    ipcRenderer.on('sound', (_event, command) => callback(command));
  },
  soundStatus: (status: unknown) => ipcRenderer.send('sound-status', status),
  // Menu : sons de l'interface (clic de solénoïde, pièce, knocker), joués par renderer/ui-sounds.js.
  onUiSound: (callback: (cue: unknown) => void) => {
    ipcRenderer.on('ui-sound', (_event, cue) => callback(cue));
  },
  // Juke-box (jukebox-player.ts) : temps du morceau en cours, et ce que la fenêtre du clip en dit
  // (temps, fin, erreur, niveaux du son pour le DMD, place du clip pour le lecteur YouTube).
  onJukeboxTime: (callback: (time: unknown) => void) => {
    ipcRenderer.on('jukebox-time', (_event, time) => callback(time));
  },
  jukebox: (message: unknown) => ipcRenderer.send('jukebox', message),
  // Réglages du Juke-box : « Écouter cette sortie », joué par renderer/audio-routes.js.
  onJukeboxAudioTest: (callback: (route: unknown) => void) => {
    ipcRenderer.on('jukebox-audio-test', (_event, route) => callback(route));
  },
  // Mixeur des sorties : sons d'essai joués par renderer/mixer-test.js, et son compte rendu.
  onMixerTest: (callback: (command: unknown) => void) => {
    ipcRenderer.on('mixer-test', (_event, command) => callback(command));
  },
  mixerTestStatus: (status: unknown) => ipcRenderer.send('mixer-test-status', status),
  // Pouls du son du Juke-box (0 à 1 : graves, médiums, aigus), une quinzaine de fois par seconde :
  // l'ambiance du plateau et du fronton suit la musique (jukebox-player.ts).
  onJukeboxPulse: (callback: (pulse: unknown) => void) => {
    ipcRenderer.on('jukebox-pulse', (_event, pulse) => callback(pulse));
  },
});
