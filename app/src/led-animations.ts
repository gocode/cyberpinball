import { isDudesCabMx } from './led-dudescab-mx';
// Animations des LED hors partie : relie le moteur du cœur (packages/core/src/led-animations.ts) au
// pilote des LED (led-live.ts) et au front-end.
//
// Règles :
// - Rien ne tourne sans LED : pas de bande décrite, une carte qui porte ses bandes (DudesCab, Pinscape
//   Pico), animations coupées, partie en préparation ou en cours, inactivité : pas de minuterie, pas
//   d'image calculée, pas de port ouvert par nous.
// - Le front-end ne donne que des faits (`update`) : l'écran, la table choisie, la fiche ouverte, la
//   teinte de la table. Le pilote rend le port à DOF dès qu'une partie se prépare (led-live.ts) ; ici,
//   `update` n'allume plus rien dans ces phases et vide la couche d'ambiance.
// - À l'ouverture, les bandes jouent l'animation d'ouverture, calée sur l'horloge des écrans
//   (`introStartedAt`) : une liaison ouverte en retard la prend où elle en est. À la sortie, le moteur
//   fond son image dans l'ambiance des menus. Mêmes garde-fous que l'ambiance (`wanted`).
// - Les images partent au rythme de 25 par seconde au plus, uniquement tant que quelque chose bouge.
// - L'essai des bandes de l'écran de configuration (couche « test », ou une description en cours
//   d'essai) garde la main : tant que le pilote porte une autre description que celle enregistrée,
//   on n'y touche pas.
// - Une carte absente ne déclenche pas de nouvelle tentative à chaque image : une par minute au plus.
// - Des bandes décrites qui restent éteintes disent pourquoi au journal (le rapport d'un joueur doit
//   suffire) : coupées, non pilotables, ou liaison ouverte avec ce qui est envoyé. Une ligne par changement.

import {
  BackboardScreen,
  isLedMatrix,
  LedAmbientEngine,
  LedJukeboxMusic,
  ledProblems,
  ledsOnBoard,
  ledsPerOutput,
  stripLedCount,
  normalizeLedAnimations,
  readLedAnimations,
  writeLedAnimations,
  type BackboardContent,
  type CabinetLeds,
  type FullDmdWorld,
  type LedAnimationSettings,
  type LedGrid,
} from '@cyberpinball/core';
import type { LedService } from './led-live';

/** Écrans où l'ambiance a sa place : la roue, les menus, les messages, le Juke-box. Jamais l'intro ni une partie. */
export const LED_AMBIENT_PHASES: readonly string[] = ['menu', 'library', 'message', 'confirmQuit', 'jukebox'];
/**
 * Écran de l'ouverture : les bandes y jouent l'animation d'ouverture des LED (led-ouverture.ts), calée
 * sur l'instant de départ des animations des écrans (`introStartedAt`) ; rien tant qu'elles n'ont pas démarré.
 */
export const LED_INTRO_PHASE = 'intro';

/** Ce que le front-end sait, à chaque état envoyé. */
export interface LedAnimationContext {
  phase: string;
  /** Table choisie à la roue (ou montrée par le mode attente). */
  tableKey?: string;
  /** Position de cette table dans la roue : donne le sens du balayage. */
  index?: number;
  /** Monde de la table montrée (backdropWorld, comme son fond FullDMD) : l'animation de la grille à la roue. */
  world?: FullDmdWorld;
  /** Table dont la fiche est ouverte dans la bibliothèque. */
  ficheKey?: string;
  /** Teinte de la table montrée (#rrggbb), mesurée et gardée par table-tint.ts. */
  tint?: string;
  /** Couleurs dominantes du visuel de cette table pour les LED (#rrggbb, la plus présente d'abord). */
  palette?: readonly string[];
  /**
   * Ouverture : instant de départ de ses animations (IntroRun.startedAt, Date.now() : la même horloge
   * que `now`) ; absent tant que les fenêtres ne sont pas toutes prêtes.
   */
  introStartedAt?: number;
}

export interface LedAnimationsOptions {
  service: LedService;
  /** Bandes décrites dans Cabinet.xml ; undefined : aucune. */
  leds: () => CabinetLeds | undefined;
  dataDir: string;
  mx?: import('./led-mx').MxPlayer;
  /** Millisecondes sans que personne n'ait touché à rien (AttractMode.idleFor). */
  idleFor: () => number;
  /**
   * Un écran qui joue sa propre lumière (Root Access) : tant qu'il rend un dessinateur, les bandes montrent
   * ses images à la place de l'ambiance, quel que soit l'écran de la roue et sans extinction pour inactivité.
   */
  takeover?: () => ((grid: LedGrid, now: number) => Uint8Array) | undefined;
  /**
   * Ce que la matrice de LED derrière le plateau montre d'une table (logo ou image de roue décodé, titre) ;
   * undefined : rien à montrer, l'ambiance reste. Absent : la matrice n'a que l'ambiance.
   */
  backboard?: (tableKey: string) => Promise<Omit<BackboardContent, 'key'> | undefined>;
  now?: () => number;
  /** Remplaçables par les essais. */
  /** Graine du Florilège (par défaut : tirée au lancement). */
  seed?: number;
  setInterval?: (run: () => void, ms: number) => unknown;
  clearInterval?: (id: unknown) => void;
  /** Échecs et bandes qu'on ne peut pas piloter. */
  log?: (line: string) => void;
  /** Ce qui se passe normalement (liaison ouverte). */
  info?: (line: string) => void;
}

export interface LedAnimations {
  update(context: LedAnimationContext): void;
  settings(): LedAnimationSettings;
  /** Niveaux du spectre du Juke-box (0 à 1, par bande) et couleurs de la pochette (#rrggbb) : les bandes suivent la musique. */
  feedMusic(levels: readonly number[], palette?: readonly string[]): void;
  /** Change des réglages, les enregistre, et les montre aussitôt. */
  change(patch: Partial<LedAnimationSettings>): void;
  /** Il y a des bandes que les animations peuvent piloter (sert à l'écran de réglage). */
  available(): boolean;
  /** L'une des bandes pilotables est une matrice (largeur et hauteur de plus d'une LED) : le logo de la table y a sa place. */
  matrix(): boolean;
  /** Des bandes sont décrites mais refusées : ce qui les empêche (premiers problèmes, en clair) ; rien si aucune bande n'est décrite ou si tout va bien. */
  unavailable(): string | undefined;
  /** La minuterie des images tourne. */
  readonly running: boolean;
  /** À la fermeture : plus aucune image, plus de réouverture du port. */
  dispose(): void;
}

const FRAME_MS = 40;
const RETRY_AFTER_ERROR_MS = 60_000;
const REGAIN_MS = 1500;
/** Fondu entre l'ambiance et le logo de la table. */
const LOGO_BLEND_MS = 450;
/** Contenus de table déjà préparés (images décodées), pour ne pas relire un fichier à chaque passage de la roue. */
const LOGO_CACHE = 8;
/** Sans réglage d'extinction, le logo cède la place à l'ambiance après ce temps sans toucher à rien. */
const LOGO_HOLD_DEFAULT_MS = 120_000;

export function createLedAnimations(options: LedAnimationsOptions): LedAnimations {
  const { service } = options;
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setInterval ?? ((run, ms) => setInterval(run, ms));
  const clearTimer = options.clearInterval ?? ((id) => clearInterval(id as ReturnType<typeof setInterval>));
  let settings = readLedAnimations(options.dataDir);
  const engine = new LedAmbientEngine(settings, { seed: options.seed });
  const music = new LedJukeboxMusic();
  let context: LedAnimationContext = { phase: 'menu' };
  let seen: LedAnimationContext | undefined;
  let timer: unknown;
  let disposed = false;
  let errorAt = -Infinity;
  let idle = false;
  let shown = false;
  // Matrice : logo de la table choisie à la roue (led-backboard.ts), seulement hors partie.
  const screen = new BackboardScreen();
  const logos = new Map<string, Omit<BackboardContent, 'key'> | null>();
  let logoAsked: string | undefined;
  let logoMix = 0;
  let logoMixAt = 0;

  /** Dernier état des bandes écrit au journal : une ligne par changement, jamais à chaque état envoyé. */
  let noted = '';
  const note = (line: string, write: ((line: string) => void) | undefined): void => {
    if (line === noted) return;
    noted = line;
    write?.(line);
  };

  /** Des bandes décrites qui resteront éteintes : pourquoi. */
  function explain(): void {
    const leds = options.leds();
    if (!leds) return;
    if (!settings.enabled) return note('Animations des LED : coupées dans les réglages.', options.info); // i18n-ignore : journal
    if (usable()) return;
    const problems = ledProblems(leds, { dofOutputs: false });
    const why = problems.length ? problems.slice(0, 3).join(' ') : 'aucune bande décrite.'; // i18n-ignore : journal
    note(`Animations des LED : bandes non pilotées (${leds.controller}) : ${why}`, options.log); // i18n-ignore : journal
  }

  /** La liaison est ouverte : sur quoi, et ce qui y part (des LED restées noires se comprennent avec ça). */
  function linked(leds: CabinetLeds): void {
    const strips = leds.strips.map((s) => `${s.name} : sortie ${s.output}, ${stripLedCount(s)} LED, DOF ${s.dofOutput}`).join(' ; '); // i18n-ignore : journal
    const outputs = isDudesCabMx(leds) ? '' : ` ; LED par sortie ${ledsPerOutput(leds).join(', ')}`; // i18n-ignore : journal
    note(`Animations des LED : liaison ouverte (${[leds.controller, leds.port].filter(Boolean).join(' ')})${outputs} ; ${strips}`, options.info); // i18n-ignore : journal
  }

  /** Bandes que l'on peut piloter : décrites, sur un port, sans problème. */
  const usable = (): CabinetLeds | undefined => {
    const leds = options.leds();
    return leds && leds.strips.length && (isDudesCabMx(leds) || (!ledsOnBoard(leds.controller) && !ledProblems(leds, { dofOutputs: false }).length)) ? leds : undefined;
  };

  /** L'ouverture a démarré : ses animations LED ont leur instant de départ. */
  const introOn = (): boolean => context.phase === LED_INTRO_PHASE && context.introStartedAt !== undefined && Number.isFinite(context.introStartedAt);
  const wanted = (): boolean => settings.enabled && Boolean(usable()) && (Boolean(options.takeover?.()) || ((LED_AMBIENT_PHASES.includes(context.phase) || introOn()) && !idle));

  let mxIndex = -1;
  const hasMatrix = (): boolean => Boolean(usable()?.strips.some((x) => isLedMatrix(x)));

  /** Le logo reste tant qu'on navigue ; sans geste depuis la moitié du délai d'extinction (2 min sans réglage), l'ambiance revient. */
  const logoHold = (): number => (settings.idleMinutes > 0 ? settings.idleMinutes * 30_000 : LOGO_HOLD_DEFAULT_MS);

  /** Table choisie à la roue : son logo (ou son titre) s'affiche, après lecture de l'image. */
  function followLogo(next: LedAnimationContext, t: number): void {
    if (options.mx) {
      const strips = usable()?.strips ?? [];
      mxIndex = strips.findIndex(x => isLedMatrix(x) && /backboard/i.test(x.name));
      if (mxIndex < 0) {
        let area = 0;
        strips.forEach((s,i) => {
          if (isLedMatrix(s) && s.width*s.height > area) { mxIndex = i; area = s.width*s.height; }
        });
      }
      const matrix = strips[mxIndex];
      options.mx.select(next.phase === 'menu' && settings.enabled && matrix && service.status().state !== 'paused-by-game' ? next.tableKey : undefined, matrix);
    }
    const key = next.phase === 'menu' && settings.backboardLogo && options.backboard && service.status().state !== 'paused-by-game' && hasMatrix() ? next.tableKey : undefined;
    if (!key) {
      logoAsked = undefined;
      screen.show(undefined, t);
      return;
    }
    if (key === logoAsked) return;
    logoAsked = key;
    const apply = (content: Omit<BackboardContent, 'key'> | null | undefined): void => {
      if (disposed || logoAsked !== key || !content) return;
      screen.show({ ...content, key, color: content.color ?? next.palette?.[0] ?? next.tint }, now());
    };
    if (logos.has(key)) return apply(logos.get(key));
    options
      .backboard!(key)
      .then((content) => {
        logos.set(key, content ?? null);
        if (logos.size > LOGO_CACHE) logos.delete(logos.keys().next().value!);
        apply(content);
      })
      .catch((error: unknown) => options.log?.(`Animations des LED : logo de la table illisible (${(error as Error).message}).`)); // i18n-ignore : journal
  }

  function stopTimer(): void {
    if (timer !== undefined) clearTimer(timer);
    timer = undefined;
  }

  /** Vide notre couche : les LED s'éteignent à la prochaine image, rien d'autre n'est touché. */
  function clear(): void {
    stopTimer();
    if (shown) service.clearLayer('ambient');
    shown = false;
    logoMix = 0;
    logoMixAt = 0;
  }

  /** Le pilote porte-t-il une description d'essai (écran de configuration) plutôt que celle enregistrée ? */
  function testing(saved: CabinetLeds): boolean {
    const status = service.status();
    return (status.state === 'running' || status.state === 'connecting') && JSON.stringify(service.leds) !== JSON.stringify(saved);
  }

  function tick(): void {
    const leds = service.leds;
    if (!leds || disposed || service.status().state !== 'running') return stopTimer();
    const saved = usable();
    if (!saved || testing(saved)) return clear();
    const taken = options.takeover?.();
    const minutes = settings.idleMinutes;
    if (!taken && minutes > 0 && options.idleFor() >= minutes * 60_000) {
      idle = true;
      return clear();
    }
    const t = now();
    // Juke-box : tant que le morceau joue (ou que sa dernière lumière s'éteint), les bandes suivent le son.
    const follow = !taken && settings.jukeboxMusic && context.phase === 'jukebox' && music.active(t);
    if (follow) music.step(t);
    // Logo de la table : fondu entrant tant qu'on navigue, sortant dès l'inactivité ou un autre écran.
    const logo = !taken && !follow && screen.active && options.idleFor() < logoHold();
    // Un trou entre deux images (liaison fermée, écran éteint) ne compte pas comme du temps de fondu.
    const dt = logoMixAt ? Math.min(Math.max(0, t - logoMixAt), 2 * FRAME_MS) : 0;
    logoMix = screen.active ? Math.max(0, Math.min(1, logoMix + ((logo ? 1 : -1) * dt) / LOGO_BLEND_MS)) : 0;
    logoMixAt = t;
    leds.strips.forEach((strip, i) => {
      const grid = { width: strip.width, height: strip.height, arrangement: strip.arrangement };
      let frame = taken ? taken(grid, t) : follow ? music.render(grid, settings.brightness) : engine.render(grid, t);
      const mx = i === mxIndex && !taken && !follow && context.phase === 'menu' && isLedMatrix(grid) ? options.mx?.frame(grid,t) : undefined;
      if (mx) frame = screen.render(grid,t,settings.brightness,mx);
      else if (mx === undefined && logoMix > 0 && !taken && !follow && isLedMatrix(grid)) {
        const image = screen.render(grid, t, settings.brightness);
        if (logoMix >= 1) frame = image;
        else frame = frame.map((v, j) => Math.round(v + (image[j]! - v) * logoMix));
      }
      service.setFrame('#' + i, frame, 'ambient');
    });
    shown = true;
  }

  /** Ouvre la liaison si elle ne l'est pas, puis lance la minuterie. */
  function engage(): void {
    const saved = usable();
    if (!saved || disposed) return;
    if (testing(saved)) return clear();
    const status = service.status();
    if (status.state === 'running') {
      if (timer === undefined) timer = setTimer(tick, FRAME_MS);
      return;
    }
    if (status.state === 'connecting' || status.state === 'paused-by-game') return;
    if (status.state === 'error' && now() - errorAt < RETRY_AFTER_ERROR_MS) return;
    service.configure(saved);
    service
      .start()
      .then(() => {
        linked(saved);
        if (!disposed && wanted() && timer === undefined) timer = setTimer(tick, FRAME_MS);
      })
      .catch((error: unknown) => {
        errorAt = now();
        // La prochaine liaison réussie se redit.
        noted = '';
        options.log?.(`Animations des LED : ${(error as Error).message}`); // i18n-ignore : journal
      });
  }

  function update(next: LedAnimationContext): void {
    if (disposed) return;
    const previous = seen;
    context = next;
    seen = next;
    const t = now();
    // Activité : un changement de ce que montre l'écran réveille les LED éteintes pour inactivité.
    if (idle && (settings.idleMinutes === 0 || options.idleFor() < settings.idleMinutes * 60_000)) idle = false;
    // Sortie de l'ouverture : son image se fond dans l'ambiance, sans passer par le noir (rien si elle ne jouait pas).
    if (next.phase !== LED_INTRO_PHASE) engine.endIntro(t);
    explain();
    followLogo(next, t);
    if (!wanted()) return clear();
    engine.configure(settings);
    if (introOn()) {
      engine.playIntro(next.introStartedAt!);
      // Les couleurs de la table sont prêtes pour l'ambiance qui suivra.
      engine.setTint(next.tint, t, true, next.palette);
      engage();
      return;
    }
    const first = !previous || !LED_AMBIENT_PHASES.includes(previous.phase);
    engine.setTint(next.tint, t, first, next.palette);
    if (!first) {
      // Florilège : un autre écran, un autre effet (de la variété sans attendre la fin de l'effet montré).
      if (next.phase !== previous.phase) engine.shuffle(t);
      if (next.phase === 'menu' && next.tableKey !== previous.tableKey && next.tableKey !== undefined) {
        engine.sweep(t, next.index !== undefined && previous.index !== undefined && next.index < previous.index ? -1 : 1);
      } else if (next.ficheKey !== previous.ficheKey && next.ficheKey !== undefined) {
        engine.arrive(t);
      }
    }
    engage();
  }

  // Liaison ouverte sans nous (retour d'une partie : le pilote rouvre le port) ou fermée par l'essai des
  // bandes : on reprend la main, après un court délai quand elle vient de se fermer (l'essai en rouvre
  // une aussitôt avec sa description, et ne doit pas nous trouver en travers).
  let regain: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = service.onStatus((status) => {
    if (disposed) return;
    if (status.state === 'running') {
      if (wanted()) engage();
    } else if (status.state === 'closed') {
      clearTimeout(regain);
      regain = setTimeout(() => {
        regain = undefined;
        if (!disposed && wanted()) engage();
      }, REGAIN_MS);
      regain.unref?.();
    }
  });

  return {
    update,
    feedMusic(levels, palette) {
      if (!disposed) music.feed(levels, now(), palette);
    },
    settings: () => settings,
    change(patch) {
      settings = normalizeLedAnimations({ ...settings, ...patch });
      try {
        writeLedAnimations(options.dataDir, settings);
      } catch (error) {
        options.log?.(`Animations des LED : réglages non enregistrés (${(error as Error).message}).`); // i18n-ignore : journal
      }
      engine.configure(settings);
      logoAsked = undefined;
      // Réglage changé : le style, la couleur ou la luminosité se voient tout de suite.
      engine.setTint(context.tint, now(), false, context.palette);
      idle = false;
      if (!settings.enabled) {
        clear();
        // Notre liaison n'a plus de raison d'être : le port est rendu (sauf si l'essai des bandes l'utilise).
        const saved = options.leds();
        if (service.status().state === 'running' && saved && !testing(saved)) void service.stop();
        return;
      }
      update(context);
    },
    available: () => Boolean(usable()),
    matrix: hasMatrix,
    unavailable: () => {
      const leds = options.leds();
      if (!leds || !leds.strips.length || usable()) return undefined;
      return ledProblems(leds, { dofOutputs: false }).slice(0, 2).join(' ') || undefined;
    },
    get running() {
      return timer !== undefined;
    },
    dispose() {
      disposed = true;
      stopTimer();
      options.mx?.select();
      screen.show(undefined, 0);
      clearTimeout(regain);
      unsubscribe();
    },
  };
}
