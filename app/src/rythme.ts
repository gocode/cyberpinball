// Jeu de rythme du Juke-box (prototype).
//
// Trois fenêtres à part, une par écran de la borne (renderer/rythme.html ?role=piste|fronton|dmd),
// posées par-dessus le front-end. Le playfield mène tout : il lit le morceau (par le serveur des
// médias du Juke-box : les octets ne passent jamais par ce processus), l'analyse dans un Web Worker et
// joue la partie ; il envoie son état ici, qui le relaie au fronton et au DMD.
//
// Ce processus fournit : la liste des morceaux (seuls ceux présents sur la borne se jouent ; un
// morceau en ligne seulement reste visible, grisé, « Télécharge-le d'abord »), les adresses de
// lecture, le cache des partitions (un fichier JSON par morceau, écrit d'un bloc) et les réglages
// (décalages, niveau, meilleurs scores).

import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { app, ipcMain, type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent, type Input, type Rectangle } from 'electron';
import { keyLabel, rhythmLayout, rhythmPageButtons, t, writeFileAtomic, type ButtonsSource, type NavigationKeys, type RhythmButtons, type Rotation } from '@cyberpinball/core';
import type { JukeboxLibrary, JukeboxPlayback } from './jukebox-library';
import { onJoystickInput } from './joystick-input';
import { keepOverlayOnScreen } from './cover-display';
import { createWindow, OFFSCREEN, whenReadyToShow } from './offscreen';

/** Niveaux (rythme-analyse.js, ORDRE_NIVEAUX). La version des partitions en cache se vérifie dans la page. */
const NIVEAUX = ['eveil', 'normal', 'difficile', 'virtuose'] as const;
/** Une partition en cache ne dépasse jamais cette taille (garde contre une page déréglée). */
const PARTITION_MAX = 8 * 1024 * 1024;
const DECALAGE_MAX = 300;

export interface RhythmScreens {
  /** Rectangles des fenêtres (coordonnées des fenêtres, déjà converties) ; seul le playfield est obligatoire. */
  piste: Rectangle;
  fronton?: Rectangle;
  dmd?: Rectangle;
}

export interface RhythmOpenOptions {
  /** Boutons choisis pour les couloirs (rubrique Jeux). */
  lanes?: RhythmButtons;
  /** Ferme le jeu et ouvre l'écran qui règle ses boutons. */
  configure?(): void;
}

export interface RhythmHost {
  screens(): RhythmScreens | undefined;
  rotation(): Rotation;
  buttons(): ButtonsSource;
  /**
   * Boutons de l'interface du front-end (interfaceKeys : Précédent, Suivant, Valider, Retour, avec les
   * touches du clavier) : les menus du jeu se pilotent comme le front-end, les couloirs aux boutons du jeu.
   * 05/12/2026 : sur une borne où Valider est un MagnaSave, Start validait dans le jeu et pas dans le menu.
   */
  navigation(): NavigationKeys;
  library(): JukeboxLibrary;
  /** Dossier des morceaux livrés avec le jeu (app/ressources/rythme, MORCEAUX_LIVRES). */
  bundled: string;
  /** Adresse de lecture d'un fichier par le serveur des médias du Juke-box (jukebox-media-server.ts). */
  streamUrl(file: string): string | undefined;
  /** Sortie du son du menu (nom Windows) : le jeu joue sur la même ; undefined : sortie par défaut. */
  output(): string | undefined;
  /** Dossier du cache des partitions (`Rythme/partitions` y est créé). */
  cacheDir(): string;
  /** Dossier des données : `rythme.json` (réglages et meilleurs scores). */
  dataDir(): string;
  preload: string;
  page: string;
  log(line: string): void;
  /** Le jeu s'est fermé : le front-end reprend la main. */
  closed(): void;
}

interface Reglages {
  decalageSon: number;
  decalageImage: number;
  niveau: (typeof NIVEAUX)[number];
  /** Par `empreinte:niveau` : le meilleur score, son rang et sa précision ; `rangMax`, le meilleur rang obtenu (il ouvre le niveau suivant). */
  meilleurs: Record<string, { score: number; rang: string; precision: number; rangMax?: string }>;
  /** Bruitages de frappe (discrets) ; la foule et les annonces restent. */
  sonsFrappe: boolean;
}

interface Morceau {
  cle: string;
  liste: string;
  titre: string;
  artiste?: string;
  duree?: number;
  image?: string;
  disponible: boolean;
  raison?: string;
  empreinte?: string;
  pret?: boolean;
}

/**
 * Morceaux livrés avec le jeu (app/ressources/rythme, copiés par scripts/fabriquer.mjs) : on peut jouer
 * dès l'installation, sans rien dans le Juke-box. Droits : morceau de l'auteur du projet, publié sur sa
 * chaîne. Le fichier est livré sans balises (ni ID3, ni manifeste) ; son empreinte ne dépend que de son
 * nom et de sa taille, pour que ses meilleurs scores survivent aux mises à jour.
 */
export const MORCEAUX_LIVRES = [{ id: 'i-love-it', titre: 'I love it', artiste: 'Alex6Music', duree: 189.5, son: 'i-love-it.mp3', image: 'i-love-it.jpg' }] as const;
const LIVRE = 'livre/';

/** Fichier son d'un morceau présent sur la borne, et sa vidéo s'il en a une. */
export function rhythmFiles(pb: JukeboxPlayback | undefined): { son: string; video?: string; image?: string } | undefined {
  if (!pb) return undefined;
  if (pb.kind === 'local') return { son: pb.audio, ...(pb.video ? { video: pb.video } : {}), ...(pb.image ? { image: pb.image } : {}) };
  if (pb.kind === 'file') return { son: pb.path, ...(pb.media === 'video' ? { video: pb.path } : {}), ...(pb.image ? { image: pb.image } : {}) };
  return undefined;
}

/** Empreinte d'un fichier : chemin, taille et date. Un fichier remplacé est analysé à nouveau. */
export function rhythmFingerprint(file: string): string | undefined {
  try {
    const st = fs.statSync(file);
    return crypto.createHash('sha1').update(`${path.resolve(file).toLowerCase()}|${st.size}|${Math.round(st.mtimeMs)}`).digest('hex');
  } catch {
    return undefined;
  }
}

export function sanitizeRhythmSettings(raw: unknown): Reglages {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const decalage = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-DECALAGE_MAX, Math.min(DECALAGE_MAX, Math.round(v))) : 0);
  const niveau = NIVEAUX.includes(r.niveau as Reglages['niveau']) ? (r.niveau as Reglages['niveau']) : 'normal';
  const meilleurs: Reglages['meilleurs'] = {};
  if (r.meilleurs && typeof r.meilleurs === 'object') {
    for (const [cle, v] of Object.entries(r.meilleurs as Record<string, unknown>).slice(0, 5000)) {
      if (!/^[0-9a-f]{40}:(eveil|normal|difficile|virtuose)$/.test(cle) || !v || typeof v !== 'object') continue;
      const { score, rang, precision, rangMax } = v as Record<string, unknown>;
      if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) continue;
      const id = (x: unknown) => (typeof x === 'string' && /^[a-z]{1,20}$/.test(x) ? x : undefined);
      meilleurs[cle] = {
        score: Math.round(score),
        rang: id(rang) ?? 'auditeur',
        precision: typeof precision === 'number' && Number.isFinite(precision) ? Math.max(0, Math.min(1, precision)) : 0,
        ...(id(rangMax) ? { rangMax: id(rangMax)! } : {}),
      };
    }
  }
  return { decalageSon: decalage(r.decalageSon), decalageImage: decalage(r.decalageImage), niveau, meilleurs, sonsFrappe: r.sonsFrappe !== false };
}

export function createRhythmGame(host: RhythmHost) {
  let fenetres: { piste: BrowserWindow; fronton?: BrowserWindow; dmd?: BrowserWindow } | undefined;
  let morceaux: Morceau[] = [];
  const reglagesFichier = () => path.join(host.dataDir(), 'rythme.json');
  const partitionsDir = () => path.join(host.cacheDir(), 'Rythme', 'partitions');
  const partitionFichier = (empreinte: string) => path.join(partitionsDir(), `${empreinte}.json`);

  function lisReglages(): Reglages {
    try {
      return sanitizeRhythmSettings(JSON.parse(fs.readFileSync(reglagesFichier(), 'utf8')));
    } catch {
      return sanitizeRhythmSettings({});
    }
  }

  function adresseImage(image: string | undefined): string | undefined {
    if (!image || !path.isAbsolute(image) || !fs.existsSync(image)) return undefined;
    return host.streamUrl(image);
  }

  /** Fichiers d'un morceau livré, et son empreinte ; undefined : absent de l'installation. */
  function livre(id: string): { son: string; image?: string; empreinte: string } | undefined {
    const m = MORCEAUX_LIVRES.find((x) => x.id === id);
    if (!m) return undefined;
    const son = path.join(host.bundled, m.son);
    try {
      const taille = fs.statSync(son).size;
      const image = path.join(host.bundled, m.image);
      return { son, ...(fs.existsSync(image) ? { image } : {}), empreinte: crypto.createHash('sha1').update(`livre|${m.id}|${taille}`).digest('hex') };
    } catch {
      return undefined;
    }
  }

  /** Fichiers d'un morceau (livré ou du Juke-box) et son empreinte, s'il est sur la borne. */
  function fichiersDe(cle: string): { son: string; video?: string; image?: string; empreinte?: string } | undefined {
    if (cle.startsWith(LIVRE)) return livre(cle.slice(LIVRE.length));
    const separateur = cle.indexOf('/');
    const fichiers = rhythmFiles(host.library().playback(cle.slice(0, separateur), cle.slice(separateur + 1)));
    return fichiers && { ...fichiers, empreinte: rhythmFingerprint(fichiers.son) };
  }

  function listeMorceaux(): Morceau[] {
    const l = host.library();
    const sortie: Morceau[] = [];
    for (const m of MORCEAUX_LIVRES) {
      const f = livre(m.id);
      if (!f) continue;
      const image = adresseImage(f.image);
      sortie.push({ cle: LIVRE + m.id, liste: 'Diapason', titre: m.titre, artiste: m.artiste, duree: m.duree, ...(image ? { image } : {}), disponible: true, empreinte: f.empreinte, pret: fs.existsSync(partitionFichier(f.empreinte)) }); // i18n-ignore : nom du jeu
    }
    for (const pl of l.store().playlists) {
      for (const v of l.views(pl.id)) {
        const cle = `${pl.id}/${v.track.key}`;
        const surLaBorne = v.status.playable && (v.status.play === 'local' || v.status.play === 'file');
        const fichiers = surLaBorne ? rhythmFiles(l.playback(pl.id, v.track.key)) : undefined;
        const empreinte = fichiers ? rhythmFingerprint(fichiers.son) : undefined;
        const disponible = Boolean(fichiers && empreinte);
        const image = adresseImage(fichiers?.image ?? v.image);
        sortie.push({
          cle,
          liste: pl.name,
          titre: v.info.title,
          ...(v.info.artist ? { artiste: v.info.artist } : {}),
          ...(v.track.duration !== undefined ? { duree: v.track.duration } : {}),
          ...(image ? { image } : {}),
          disponible,
          ...(disponible ? {} : { raison: v.status.play === 'online' || !v.status.playable ? t('Télécharge-le d’abord') : t('Fichier introuvable') }),
          ...(empreinte ? { empreinte, pret: fs.existsSync(partitionFichier(empreinte)) } : {}),
        });
      }
    }
    return sortie;
  }

  /** Ce que la rubrique Jeux a réglé pour cette ouverture ; sans elle, les boutons prévus. */
  let reglage: RhythmOpenOptions = {};
  /** Un morceau se joue : les boutons des couloirs ne font que ça (volume et mode nuit compris). */
  let enPartie = false;

  /** Touche ou bouton → rôle dans les menus du jeu, et le nom de chaque rôle (celui que le joueur a donné au bouton). */
  function navigation() {
    const keys = host.navigation();
    const roles = { precedent: keys.previous, suivant: keys.next, valider: keys.confirm, retour: keys.exit };
    const codes: Record<string, keyof typeof roles> = {};
    const noms = {} as Record<keyof typeof roles, string>;
    for (const [role, liste] of Object.entries(roles) as [keyof typeof roles, string[]][]) {
      for (const code of liste) codes[code] ??= role;
      noms[role] = keyLabel(liste[0]);
    }
    return { codes, noms };
  }

  const depuisNous = (e: IpcMainEvent | IpcMainInvokeEvent) => Boolean(fenetres && e.sender === fenetres.piste.webContents);
  const depuisUneDesNotres = (e: IpcMainEvent | IpcMainInvokeEvent) => Boolean(fenetres && [fenetres.piste, fenetres.fronton, fenetres.dmd].some((w) => w && !w.isDestroyed() && e.sender === w.webContents));

  function init(e: IpcMainInvokeEvent) {
    if (!depuisUneDesNotres(e)) return undefined;
    const piste = depuisNous(e);
    if (piste) morceaux = listeMorceaux();
    return { rotation: piste ? host.rotation() : 0, ...rhythmPageButtons(host.buttons(), reglage.lanes), boutonsReglables: Boolean(reglage.configure), navigation: navigation(), reglages: lisReglages(), morceaux: piste ? morceaux : [], sortie: piste ? (host.output() ?? '') : '' };
  }

  function morceau(e: IpcMainInvokeEvent, cle: unknown) {
    if (!depuisNous(e) || typeof cle !== 'string') return undefined;
    const m = morceaux.find((x) => x.cle === cle);
    if (!m || !m.disponible) return { erreur: t('Télécharge-le d’abord') };
    const fichiers = fichiersDe(cle);
    const son = fichiers && host.streamUrl(fichiers.son);
    if (!fichiers || !son) return { erreur: t('Fichier introuvable') };
    const empreinte = fichiers.empreinte;
    let partition: unknown = null;
    if (empreinte) {
      try {
        partition = JSON.parse(fs.readFileSync(partitionFichier(empreinte), 'utf8'));
      } catch {
        partition = null;
      }
    }
    const video = fichiers.video ? host.streamUrl(fichiers.video) : undefined;
    return { son, ...(video ? { video } : {}), empreinte, partition };
  }

  function ecrisPartition(e: IpcMainEvent, cle: unknown, donnees: unknown) {
    if (!depuisNous(e) || typeof cle !== 'string' || !donnees || typeof donnees !== 'object') return;
    const m = morceaux.find((x) => x.cle === cle);
    if (!m?.empreinte) return;
    const texte = JSON.stringify(donnees);
    if (texte.length > PARTITION_MAX) return host.log(`Rythme : partition trop grande pour ${cle} (${texte.length} octets), pas gardée.`); // i18n-ignore : journal
    try {
      writeFileAtomic(partitionFichier(m.empreinte), texte);
      m.pret = true;
    } catch (error) {
      host.log(`Rythme : partition de ${cle} non écrite (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }

  function ecrisReglages(e: IpcMainEvent, donnees: unknown) {
    if (!depuisNous(e)) return;
    try {
      writeFileAtomic(reglagesFichier(), `${JSON.stringify(sanitizeRhythmSettings(donnees), null, 2)}\n`);
    } catch (error) {
      host.log(`Rythme : réglages non écrits (${(error as Error).message}).`); // i18n-ignore : journal
    }
  }

  function relaie(e: IpcMainEvent, etat: unknown) {
    if (!depuisNous(e) || !fenetres) return;
    enPartie = (etat as { ecran?: unknown } | undefined)?.ecran === 'partie';
    for (const w of [fenetres.fronton, fenetres.dmd]) if (w && !w.isDestroyed()) w.webContents.send('rythme:etat', etat);
  }

  const quitte = (e: IpcMainEvent) => {
    if (depuisNous(e)) close();
  };

  /** « Boutons » à l'accueil du jeu : il se ferme, et l'écran du front-end qui les règle s'ouvre. */
  const regleBoutons = (e: IpcMainEvent) => {
    if (depuisNous(e)) reglage.configure?.();
  };

  function brancheIpc() {
    ipcMain.handle('rythme:init', init);
    ipcMain.handle('rythme:morceau', morceau);
    ipcMain.on('rythme:partition', ecrisPartition);
    ipcMain.on('rythme:reglages', ecrisReglages);
    ipcMain.on('rythme:etat', relaie);
    ipcMain.on('rythme:quitter', quitte);
    ipcMain.on('rythme:boutons', regleBoutons);
  }
  function debrancheIpc() {
    ipcMain.removeHandler('rythme:init');
    ipcMain.removeHandler('rythme:morceau');
    ipcMain.off('rythme:partition', ecrisPartition);
    ipcMain.off('rythme:reglages', ecrisReglages);
    ipcMain.off('rythme:etat', relaie);
    ipcMain.off('rythme:quitter', quitte);
    ipcMain.off('rythme:boutons', regleBoutons);
  }

  /**
   * Une autre fenêtre de l'application prend le focus pendant la partie (un écran du menu cliqué) : le
   * playfield du jeu le reprend et repasse devant, comme « Récupérer » (acquire-window.ts) ; sans lui,
   * les boutons de la borne iraient au menu caché dessous.
   */
  function keepInFront(win: BrowserWindow): void {
    const raise = () => {
      if (win.isDestroyed() || OFFSCREEN) return;
      win.moveTop();
      if (!win.isFocused()) win.focus();
    };
    const otherFocused = (_e: Electron.Event, other: BrowserWindow) => {
      if (other !== win) setImmediate(raise);
    };
    app.on('browser-window-focus', otherFocused);
    win.once('closed', () => app.off('browser-window-focus', otherFocused));
  }

  /**
   * Une fenêtre par écran, posée sur la zone de son rôle (qui peut ne couvrir qu'une partie d'un écran
   * partagé) sans plein écran, comme Root Access ; reposée à sa place si elle en est amputée
   * (keepOverlayOnScreen). Au premier plan : une partie qui se lance les ferme toutes
   * (closeTopmostWindows, frontend.ts), et le jeu avec.
   */
  function fenetre(role: 'piste' | 'fronton' | 'dmd', bornes: Rectangle): BrowserWindow {
    const win = createWindow({
      title: 'Cyber Pinball', // i18n-ignore : titre de fenêtre
      frame: false,
      show: false,
      resizable: false,
      movable: false,
      skipTaskbar: role !== 'piste',
      focusable: role === 'piste',
      alwaysOnTop: true,
      hasShadow: false,
      backgroundColor: '#030807',
      ...bornes,
      // Toujours dessinée, même si Chromium la croit recouverte (premier-plan-dessine.test.ts).
      webPreferences: { preload: host.preload, contextIsolation: true, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    if (role === 'piste') keepInFront(win);
    win.on('page-title-updated', (ev) => ev.preventDefault());
    void win.loadFile(host.page, { query: { role } });
    whenReadyToShow(win, () => {
      if (win.isDestroyed()) return;
      if (role === 'piste' && !OFFSCREEN) {
        win.show();
        win.focus();
      } else win.showInactive();
      const ecart = keepOverlayOnScreen(win, bornes);
      if (ecart) host.log(`Rythme : fenêtre ${role} : ${ecart}.`); // i18n-ignore : journal
    });
    return win;
  }

  /** Où revenir quand le jeu se ferme : dit par l'écran qui l'a ouvert (rubrique Jeux). */
  let retour: (() => void) | undefined;

  /** Ouvre le jeu, ou le ramène devant s'il l'est déjà ; faux : aucun écran. */
  function open(ferme?: () => void, options?: RhythmOpenOptions): boolean {
    if (fenetres) {
      if (ferme) retour = ferme;
      fenetres.piste.focus();
      return true;
    }
    const ecrans = host.screens();
    if (!ecrans) return false;
    retour = ferme;
    reglage = options ?? {};
    enPartie = false;
    brancheIpc();
    const piste = fenetre('piste', ecrans.piste);
    fenetres = { piste, ...(ecrans.fronton ? { fronton: fenetre('fronton', ecrans.fronton) } : {}), ...(ecrans.dmd ? { dmd: fenetre('dmd', ecrans.dmd) } : {}) };
    // Les boutons du joystick arrivent à la fenêtre qui a le focus : le playfield les reçoit tels quels.
    onJoystickInput(piste, (input: Input) => {
      if (!piste.isDestroyed()) piste.webContents.send('rythme:touche', { code: input.code, bas: input.type === 'keyDown', repete: Boolean(input.isAutoRepeat) });
    });
    piste.on('closed', () => close());
    host.log('Rythme : jeu ouvert.'); // i18n-ignore : journal
    return true;
  }

  function close(): void {
    const f = fenetres;
    if (!f) return;
    fenetres = undefined;
    enPartie = false;
    debrancheIpc();
    for (const w of [f.piste, f.fronton, f.dmd]) if (w && !w.isDestroyed()) w.destroy();
    host.log('Rythme : jeu fermé.'); // i18n-ignore : journal
    host.closed();
    const suite = retour;
    retour = undefined;
    suite?.();
  }

  /** Les fenêtres ouvertes, par écran (captures des essais hors écran). */
  const windows = (): [string, BrowserWindow][] => Object.entries(fenetres ?? {}).filter(([, w]) => !w.isDestroyed());

  /** Ce bouton joue un couloir du morceau en cours : il ne doit rien faire d'autre sur la borne. */
  const uses = (code: string): boolean => enPartie && Object.values(rhythmLayout(host.buttons(), reglage.lanes)).some((codes) => codes.includes(code));

  return { open, close, isOpen: () => Boolean(fenetres), uses, windows };
}
