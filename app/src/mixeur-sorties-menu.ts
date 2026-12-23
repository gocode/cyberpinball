// Écran « Mixeur des sorties » (Réglages > Son) : une barre verticale par sortie audio de la borne (fronton, plateau,
// exciters, paires de haut-parleurs d'une carte multicanal), comme les potentiomètres d'une table de mixage. Chaque
// barre règle en direct le volume de Windows de sa sortie (mixeur-volumes.ts) : Cyber Pinball pose ces volumes à son
// ouverture et rend ceux de Windows à sa fermeture.
//
// Les lignes n'ont pas d'icône : une paire de lignes par barre, la même icône deux fois dans un menu est refusée
// (layout-check.ts).
//
// Aux flippers : les arrêts sont les cartes elles-mêmes, de gauche à droite : la carte d'une barre, son bouton « Écouter »,
// la carte suivante…, puis « Test en direct » et « Retour » (la liste ne répète pas les cartes). Valider sur une carte met
// la barre en réglage : les flippers en changent le niveau de 2 % (maintenir pour aller vite), Valider ou Retour termine. À la souris : glisser sur une barre, cliquer, molette.
//
// Deux essais, joués par app/renderer/mixer-test.js sur la sortie réelle, au niveau où Windows la tient :
//   - « Écouter » : trois bips sur la seule sortie (action asynchrone : l'écran montre qu'elle tourne,
//     pending-action.ts) ;
//   - « Test en direct » : une démo mixte en boucle (bruits mécaniques sur le plateau ; musique, voix et
//     habillage PuP sur le fronton), qu'on écoute en bougeant les barres. Ce sont des sons de synthèse :
//     ils servent à régler l'équilibre, pas à reproduire ceux d'une table.

import { t, type CabinetAudio, type MixerBar, type NavigationKeys } from '@cyberpinball/core';
import type { Input } from 'electron';
import type { Action, Built } from './library';
import { opening } from './system-index';

/** Une piste d'essai : une sortie Windows (ou une paire de canaux de sa carte) et ce qu'on y joue. */
export interface MixerTestTrack {
  key: string;
  friendlyName: string;
  channels?: [number, number];
  /** `mech` : bruits mécaniques ; `back` : musique, voix et habillage PuP. */
  role: 'mech' | 'back';
  /** 0 à 1. */
  gain: number;
}

export type MixerTestCommand =
  | { kind: 'stop' }
  | { kind: 'listen'; outputs: MixerTestTrack[] }
  | { kind: 'live'; outputs: MixerTestTrack[] }
  | { kind: 'gain'; gains: Record<string, number> };

export interface MixerMenuHost {
  library: { openCustom(build: () => Built, at?: number): void };
  audio(): CabinetAudio | undefined;
  keys(): NavigationKeys;
  /** Les barres de la configuration (une par sortie, ou par paire de canaux quand le pilote les respecte). */
  bars(): MixerBar[];
  /** Niveau de Windows d'une barre, 0 à 100 ; undefined : sortie absente. */
  percent(bar: MixerBar): number | undefined;
  /** Volumes mémorisés (0 à 100 par clé de barre). */
  levels(): Record<string, number>;
  /** Règle la barre : Windows aussitôt, et mémorisé. */
  set(bar: MixerBar, percent: number): void;
  /** Envoie la commande à la page qui joue les sons. */
  play(command: MixerTestCommand): void;
  /** Pourquoi le dernier essai n'a rien joué (sortie introuvable…), pour le dire à l'écran. */
  failure(): string | undefined;
  /** Durées des essais en millisecondes ; réduites par les tests. */
  durations?: { listen: number; live: number };
}

/** Pas d'un appui de flipper, et d'un appui maintenu. */
const STEP = 2;
const STEP_HELD = 5;

const outputName = (audio: CabinetAudio | undefined, bar: MixerBar): string | undefined => {
  const output = audio?.outputs.find((o) => o.endpointId.toLowerCase() === bar.endpointId.toLowerCase());
  return output?.lastSeen?.friendlyName ?? output?.label;
};

/** Ce qu'on joue sur la sortie : le fronton (et l'arrière d'une carte multicanal) porte la musique, le reste le plateau. */
const roleOf = (key: string): 'mech' | 'back' => (key === 'fronton' || key === 'paire:arriere' ? 'back' : 'mech');

export function createMixerMenu(host: MixerMenuHost) {
  const durations = host.durations ?? { listen: 3500, live: 90_000 };
  let back: () => void = () => undefined;
  let live = false;
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  let listening: string | undefined;
  /** Barre en réglage aux flippers. */
  let adjusting: string | undefined;
  /** Niveau montré par barre : lu dans Windows à l'ouverture, puis ce que le joueur règle. */
  const shown = new Map<string, number>();
  const bars = (): MixerBar[] => host.bars();

  function refresh(): void {
    shown.clear();
    const stored = host.levels();
    for (const bar of bars()) shown.set(bar.key, host.percent(bar) ?? stored[bar.key] ?? 100);
  }

  const levelOf = (bar: MixerBar): number => shown.get(bar.key) ?? host.percent(bar) ?? 100;

  const track = (bar: MixerBar): MixerTestTrack => ({
    key: bar.key,
    friendlyName: outputName(host.audio(), bar) ?? bar.label,
    ...(bar.channels?.length === 2 && { channels: [bar.channels[0]!, bar.channels[1]!] as [number, number] }),
    role: roleOf(bar.key),
    // Windows tient déjà la sortie au niveau de la barre : l'essai joue à pleine échelle.
    gain: 1,
  });

  function stopLive(): void {
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = undefined;
    if (live) host.play({ kind: 'stop' });
    live = false;
  }

  function startLive(): void {
    stopLive();
    live = true;
    host.play({ kind: 'live', outputs: bars().map(track) });
    liveTimer = setTimeout(() => {
      live = false;
      liveTimer = undefined;
      host.play({ kind: 'stop' });
    }, durations.live);
  }

  /** Trois bips sur la sortie : la promesse dure autant que le son, l'écran montre l'attente (pending-action.ts). */
  function listen(bar: MixerBar): Promise<void> {
    stopLive();
    listening = bar.key;
    host.play({ kind: 'listen', outputs: [track(bar)] });
    return new Promise((resolve) =>
      setTimeout(() => {
        listening = undefined;
        resolve();
      }, durations.listen),
    );
  }

  function setLevel(bar: MixerBar, percent: number): void {
    const value = Math.min(100, Math.max(0, Math.round(percent)));
    shown.set(bar.key, value);
    host.set(bar, value);
  }

  const adjustingBar = (): MixerBar | undefined => (adjusting ? bars().find((b) => b.key === adjusting) : undefined);

  /** Les arrêts des flippers, dans l'ordre de l'écran : carte, « Écouter », carte, « Écouter »… puis le test. */
  function actions(): Action[] {
    const out: Action[] = [];
    for (const bar of bars()) {
      const on = adjusting === bar.key;
      // La carte de la barre : Valider ouvre (puis ferme) le réglage aux flippers. Elle n'est pas répétée dans la liste.
      out.push({
        label: on ? t('{output} : {level} %, flippers pour régler', { output: bar.label, level: levelOf(bar) }) : t('Régler : {output} ({level} %)', { output: bar.label, level: levelOf(bar) }),
        detail: bar.unnamed
          ? t('Paire de haut-parleurs sans emplacement connu : refais le test des canaux dans l’assistant pour la nommer')
          : on
            ? t('Valider ou Retour : terminer le réglage')
            : t('Valider : régler avec les flippers (ou glisse la barre à la souris)'),
        tone: on ? 'ok' : undefined,
        run: () => {
          adjusting = on ? undefined : bar.key;
        },
      });
      out.push({
        label: t('Écouter : {output}', { output: bar.label }),
        detail: listening === bar.key ? t('Écoute en cours…') : t('Trois bips sur cette seule sortie (Valider : écouter)'),
        run: () => (listening ? undefined : listen(bar)),
      });
    }
    const failure = host.failure();
    out.push({
      label: live ? t('Test en direct : en cours') : t('Test en direct'),
      detail: failure
        ? t('Le dernier essai n’a rien joué : {reason}', { reason: failure })
        : live
          ? t('Bruits mécaniques, musique, voix et habillage PuP de démonstration ; règle une barre pour l’entendre aussitôt (Valider : arrêter)')
          : t('Joue une démonstration mixte : bruits mécaniques sur le plateau, musique, voix et habillage PuP sur le fronton (Valider : lancer)'),
      tone: failure ? 'warning' : undefined,
      run: () => (live ? stopLive() : startLive()),
    });
    return out;
  }

  function build(): Built {
    const list = bars();
    const none = list.length === 0;
    const k = host.keys();
    const stop = () => {
      adjusting = undefined;
      stopLive();
      back();
    };
    return {
      heading: t('Mixeur des sorties'),
      icon: 'spectrum',
      lead: none
        ? t('La borne n’a aucune sortie de son connue : choisis les sorties dans l’assistant de la borne (étape Son), puis reviens ici.')
        : t('Règle le volume de chaque sortie audio de ta borne. Cyber Pinball pose ces volumes à son ouverture et rend ceux de Windows à sa fermeture.'),
      sections: [],
      ...(adjusting ? { hint: t('Flippers : − / + · Valider : terminer') } : {}),
      ...(none
        ? {}
        : {
            mixer: {
              bars: list.map((bar, i) => ({
                label: bar.label,
                detail: outputName(host.audio(), bar),
                percent: levelOf(bar),
                adjusting: adjusting === bar.key,
                listening: listening === bar.key,
                cardAction: i * 2,
                listenAction: i * 2 + 1,
              })),
              input: (index: number, percent: number) => {
                const bar = list[index];
                if (bar) setLevel(bar, percent);
              },
            },
          }),
      actions: [...(none ? [] : actions()), { label: t('Retour'), run: stop }],
      // Les flippers règlent la barre mise en réglage ; tout le reste (Valider, Exit) suit son cours.
      keys: (input: Input) => {
        const bar = adjustingBar();
        if (!bar || input.type !== 'keyDown') return false;
        const dir = k.previous.includes(input.code) || input.code === 'ArrowLeft' ? -1 : k.next.includes(input.code) || input.code === 'ArrowRight' ? 1 : 0;
        if (!dir) return false;
        setLevel(bar, levelOf(bar) + dir * (input.isAutoRepeat ? STEP_HELD : STEP));
        return true;
      },
      back: () => {
        if (adjusting) adjusting = undefined;
        else stop();
      },
    };
  }

  function open(at = 0): void {
    host.library.openCustom(build, at);
  }

  return {
    /** La construction de l'écran, toujours la même : la recherche du Menu système la parcourt (menu-settings.ts). */
    screen: build,
    open(onBack: () => void, at = 0): void {
      back = onBack;
      adjusting = undefined;
      refresh();
      open(at);
    },
    /** Pour la ligne de Réglages : les volumes posés en une phrase. */
    summary(): string {
      const levels = host.levels();
      const set = bars().filter((b) => levels[b.key] !== undefined);
      return set.length === 0 ? t('volumes de Windows') : set.map((b) => `${b.label} ${levels[b.key]} %`).join(', ');
    },
    /** Y a-t-il quelque chose à mixer ? (la ligne de Réglages se masque sinon). */
    available: () => bars().length > 0,
    stop: stopLive,
  };
}

export type MixerMenu = ReturnType<typeof createMixerMenu>;
