// Écrans du front-end après un plantage du processus GPU de Chromium.
//
// Origine (rapport du 15/12/2026, 0.2.6) : au retour d'une partie, le processus GPU de Chromium s'arrête
// (« crashed, code 34 ») ; Chromium le relance, mais le playfield reste noir et le joueur redémarre son PC.
// Le même arrêt figure dans les rapports de onze bornes (NVIDIA, Intel, AMD). Une page dont le rendu tombe est
// rechargée (uncaught.ts, reviveCrashedWindows) ; un GPU qui tombe n'était que noté au journal.
//
// Après chaque arrêt du GPU, une fois le front-end au repos (ni ouverture, ni chargement, ni partie), chaque
// écran est mesuré deux fois : images dessinées, ce que Chromium a peint, et l'état de ses vidéos. Le journal
// en garde la lecture (le rapport suivant dit où l'image s'est perdue). Seul un écran trouvé en panne aux deux
// mesures est rechargé, au plus une fois par RELOAD_AGAIN_MS ; un écran simplement sombre ne l'est jamais
// (un fond noir ou un DMD éteint sont normaux). La page rechargée redemande son état au processus principal,
// comme à l'ouverture.
//
// Tout est pur : les mesures et le rechargement viennent de app/src/gpu-recover.ts.

import { describeStats, isBlank, type ImageStats } from './paint-probe';

/** Une vidéo de la page, relevée sur une seconde. */
export interface VideoProbe {
  /** Ni en pause ni finie : elle devrait avancer. */
  playing: boolean;
  /** Sa position a avancé pendant le relevé. */
  advanced: boolean;
  /** HTMLMediaElement.readyState. */
  readyState: number;
  /** Message d'erreur du lecteur, s'il y en a une. */
  error?: string;
}

/** Ce qu'on mesure d'un écran ; un champ absent : mesure impossible ou sans réponse. */
export interface ScreenProbe {
  /** Images dessinées pendant une demi-seconde (requestAnimationFrame). */
  frames?: number;
  /** Ce que Chromium a peint de la page (capturePage). */
  page?: ImageStats;
  /** Les vidéos de la page ; absent : la page n'a pas répondu. */
  videos?: VideoProbe[];
  /** Le bureau à l'endroit de l'écran, vu par Windows (diagnostic seulement, jamais une décision). */
  screen?: ImageStats;
  /**
   * Canevas montrés que Chromium a rendus vides (contextrestored) et que leur page ne redessine pas
   * elle-même (sans data-redraws) : une image dessinée une fois, perdue avec le GPU.
   */
  lostCanvases?: number;
}

export type GpuScreenCode = 'ok' | 'dark' | 'no-answer' | 'frames-stopped' | 'video-stuck' | 'blank-under-video' | 'canvas-lost';

/** Codes qui disent la fenêtre en panne ; « dark » ne l'est pas : un écran peut être noir pour de bon. */
const BROKEN: ReadonlySet<GpuScreenCode> = new Set(['no-answer', 'frames-stopped', 'video-stuck', 'blank-under-video', 'canvas-lost']);
export const isBrokenScreen = (code: GpuScreenCode): boolean => BROKEN.has(code);

/** Une vidéo qui devrait avancer et n'avance pas, sans erreur que la page traite elle-même (media.js). */
const stuck = (v: VideoProbe): boolean => v.playing && !v.advanced && !v.error;

/**
 * La lecture d'une mesure, de la couche la plus basse à la plus haute :
 * - la page ne répond pas : son rendu est bloqué ;
 * - aucune image dessinée : le compositeur de la fenêtre ne tourne plus ;
 * - une vidéo en lecture n'avance plus : son décodeur (dans le processus GPU) est perdu ;
 * - une vidéo avance mais Chromium ne peint que du noir : la surface de la fenêtre est perdue ;
 * - tout est noir et un canevas dessiné une fois a été vidé par Chromium : son image est perdue
 *   (DMD de l'ouverture tenu sur PRESS START, noir sur le PinCab le 16/12/2026) ;
 * - tout est noir sans vidéo qui avance : peut-être normal (fond noir), noté sans plus ;
 * - sinon l'écran va bien.
 */
export function gpuScreenVerdict(p: ScreenProbe): { code: GpuScreenCode; text: string } {
  if (p.frames === undefined || p.videos === undefined) return { code: 'no-answer', text: 'la page ne répond pas' }; // i18n-ignore : journal
  if (p.frames === 0) return { code: 'frames-stopped', text: 'aucune image dessinée' }; // i18n-ignore : journal
  if (p.videos.some(stuck)) return { code: 'video-stuck', text: 'une vidéo en lecture n’avance plus' }; // i18n-ignore : journal
  if (isBlank(p.page)) {
    if (p.videos.some((v) => v.playing && v.advanced)) return { code: 'blank-under-video', text: 'une vidéo avance mais rien n’est peint' }; // i18n-ignore : journal
    if ((p.lostCanvases ?? 0) > 0) return { code: 'canvas-lost', text: 'un canevas vidé par Chromium n’a pas été redessiné' }; // i18n-ignore : journal
    return { code: 'dark', text: 'page noire, sans vidéo qui avance (peut-être normal)' }; // i18n-ignore : journal
  }
  return { code: 'ok', text: 'l’écran se peint' }; // i18n-ignore : journal
}

/** « 1 vidéo : en lecture, avance, prête (4) » pour le journal. */
export function describeVideos(videos: readonly VideoProbe[] | undefined): string {
  if (!videos) return 'vidéos : sans réponse'; // i18n-ignore : journal
  if (!videos.length) return 'aucune vidéo'; // i18n-ignore : journal
  return videos
    .map((v) => `vidéo ${v.playing ? 'en lecture' : 'à l’arrêt'}, ${v.advanced ? 'avance' : 'n’avance pas'}, état ${v.readyState}${v.error ? `, erreur ${v.error}` : ''}`) // i18n-ignore : journal
    .join(' ; ');
}

/** Une mesure en une ligne de journal. */
export function describeScreenProbe(p: ScreenProbe): string {
  const screen = p.screen ? ` ; bureau ${describeStats(p.screen)}` : '';
  const lost = p.lostCanvases ? ` ; ${p.lostCanvases} canevas vidé(s) par Chromium` : ''; // i18n-ignore : journal
  return `${p.frames ?? '?'} images ; page ${describeStats(p.page)} ; ${describeVideos(p.videos)}${lost}${screen}`; // i18n-ignore : journal
}

/** Délai laissé à Chromium pour relancer son GPU et repeindre, avant la première mesure. */
export const GPU_SETTLE_MS = 4000;
/** Écart entre les deux mesures d'un écran : une panne passagère n'est pas une panne. */
export const GPU_RECHECK_MS = 2000;
/** Le front-end occupé (ouverture, chargement, partie) : on attend son retour au repos, par pas de… */
export const GPU_QUIET_POLL_MS = 2000;
/** …au plus ce temps ; au-delà (partie très longue), plus rien n'est fait pour ce plantage. */
export const GPU_QUIET_MAX_MS = 3 * 60 * 60 * 1000;
/** Un même écran n'est pas rechargé deux fois dans cet intervalle (comme une page dont le rendu tombe). */
export const RELOAD_AGAIN_MS = 20_000;

/** Un écran du front-end, vu par la remise en état. */
export interface GpuScreen {
  /** Son nom pour le journal (« playfield »). */
  name: string;
  /** Montré à l'écran : un écran caché ne dessine rien, sa mesure ne dirait rien. */
  shown(): boolean;
  probe(): Promise<ScreenProbe>;
  reload(): void;
}

export interface GpuRecoveryDeps {
  /** Les écrans du front-end, relus à chaque mesure (ils peuvent avoir été recréés). */
  screens(): GpuScreen[];
  /** Ni ouverture, ni chargement, ni partie : on peut mesurer et recharger. */
  quiet(): boolean;
  /** L'application se ferme : plus rien. */
  quitting(): boolean;
  wait(ms: number): Promise<void>;
  now(): number;
  log(line: string, warning?: boolean): void;
}

/**
 * La remise en état, avec sa mémoire : `gpuGone(label)` à chaque arrêt du GPU. Un arrêt pendant qu'une
 * remise en état attend ou mesure la relance depuis le début (une seule à la fois) ; la promesse rendue
 * se résout quand celle-ci est finie ou abandonnée, avec les noms des écrans rechargés.
 */
export function gpuRecovery(deps: GpuRecoveryDeps): { gpuGone(label: string): Promise<string[]> } {
  const reloadedAt = new Map<string, number>();
  let run = 0;

  async function recover(id: number, label: string): Promise<string[]> {
    const alive = () => id === run && !deps.quitting();
    await deps.wait(GPU_SETTLE_MS);
    const since = deps.now();
    let waited = false;
    while (alive() && !deps.quiet()) {
      if (deps.now() - since >= GPU_QUIET_MAX_MS) {
        deps.log(`${label} : le front-end n’est pas revenu au repos, écrans pas vérifiés.`); // i18n-ignore : journal
        return [];
      }
      waited = true;
      await deps.wait(GPU_QUIET_POLL_MS);
    }
    if (!alive()) return [];
    // Retour d'une partie : le front-end remontre ses écrans, on lui laisse le temps de repeindre.
    if (waited) {
      await deps.wait(GPU_SETTLE_MS);
      if (!alive() || !deps.quiet()) return recover(id, label);
    }

    const measure = async () => {
      const out = new Map<string, { screen: GpuScreen; probe: ScreenProbe; code: GpuScreenCode; text: string }>();
      for (const screen of deps.screens()) {
        if (!screen.shown()) continue;
        const probe = await screen.probe().catch((): ScreenProbe => ({}));
        out.set(screen.name, { screen, probe, ...gpuScreenVerdict(probe) });
      }
      return out;
    };

    const first = await measure();
    if (!alive() || !deps.quiet()) return alive() ? recover(id, label) : [];
    const suspects = [...first.values()].filter((m) => isBrokenScreen(m.code));
    for (const m of first.values()) deps.log(`${label} : écran ${m.screen.name} : ${describeScreenProbe(m.probe)} → ${m.code} : ${m.text}.`, isBrokenScreen(m.code)); // i18n-ignore : journal
    if (!suspects.length) {
      deps.log(`${label} : ${first.size ? 'tous les écrans se peignent, rien à recharger' : 'aucun écran montré à vérifier'}.`); // i18n-ignore : journal
      return [];
    }

    await deps.wait(GPU_RECHECK_MS);
    if (!alive() || !deps.quiet()) return alive() ? recover(id, label) : [];
    const second = await measure();
    if (!alive() || !deps.quiet()) return alive() ? recover(id, label) : [];
    const reloaded: string[] = [];
    for (const s of suspects) {
      const again = second.get(s.screen.name);
      if (!again) continue;
      deps.log(`${label} : écran ${s.screen.name}, seconde mesure : ${describeScreenProbe(again.probe)} → ${again.code} : ${again.text}.`, isBrokenScreen(again.code)); // i18n-ignore : journal
      if (!isBrokenScreen(again.code)) continue;
      const last = reloadedAt.get(s.screen.name);
      if (last !== undefined && deps.now() - last < RELOAD_AGAIN_MS) {
        deps.log(`${label} : écran ${s.screen.name} déjà rechargé il y a moins de ${RELOAD_AGAIN_MS / 1000} s : laissé tel quel.`, true); // i18n-ignore : journal
        continue;
      }
      reloadedAt.set(s.screen.name, deps.now());
      again.screen.reload();
      reloaded.push(s.screen.name);
    }
    if (reloaded.length) deps.log(`${label} : écran(s) rechargé(s) : ${reloaded.join(', ')}.`, true); // i18n-ignore : journal
    return reloaded;
  }

  return {
    gpuGone(label: string) {
      const id = ++run;
      return recover(id, label);
    },
  };
}
