// Chargement d'une table de Future Pinball (19/12/2026) : le jeu ouvre sa fenêtre bien avant que la table soit
// à l'écran. Il la charge dans le fil de cette fenêtre, qui ne répond plus (Windows la dit « ne répond pas ») ;
// elle est noire sur le playfield et montre l'écran d'accueil du jeu sur l'écran du DMD. Ce module dit quand la
// table est chargée (createBackboxLoadGate, du cœur : la fenêtre répond de nouveau) et, jusque-là, garde
// l'écran de chargement de Cyber Pinball devant la fenêtre noire du jeu, sur le playfield.
//
// Appelé chaque seconde. Il ne déplace, ne redimensionne ni ne réduit aucune fenêtre du jeu, et ne donne le
// focus à rien (setTopmost n'active pas).

import { createBackboxLoadGate, futurePinballOwnWindows } from '@cyberpinball/core';
import { isHung, setTopmost, type WindowInfo } from '@cyberpinball/win-displays';

export interface FuturePinballLoadingOptions {
  /** Processus du jeu (undefined : pas encore là). */
  pid(): number | undefined;
  /** Fenêtres visibles, de la plus haute à la plus basse (EnumWindows). */
  windows(): WindowInfo[];
  /** HWND de notre fenêtre du playfield (celle qui montre l'écran de chargement). */
  playfieldHandle(): bigint | undefined;
  log(line: string): void;
  /** Appelé une fois, quand la table est chargée. */
  onLoaded?(): void;
  /** La fenêtre ne répond plus ? (IsHungAppWindow ; remplaçable pour les essais) */
  isHung?(w: WindowInfo): boolean;
  /** Horloge en ms (remplaçable pour les essais). */
  now?(): number;
}

export interface FuturePinballLoading {
  /** La table est-elle chargée ? */
  loaded(): boolean;
  tick(): void;
  /** Rend le premier plan : à la fin de la partie, si le chargement n'a jamais fini. */
  stop(): void;
}

export function createFuturePinballLoading(opts: FuturePinballLoadingOptions): FuturePinballLoading {
  const gate = createBackboxLoadGate();
  const now = opts.now ?? Date.now;
  const hungOf = opts.isHung ?? isHung;
  let loaded = false;
  /** Notre fenêtre du playfield, quand c'est nous qui l'avons passée au premier plan permanent. */
  let raised: WindowInfo | undefined;
  let saidRaised = false;

  const release = () => {
    if (raised) setTopmost(raised, false);
    raised = undefined;
  };

  return {
    loaded: () => loaded,
    stop: release,
    tick() {
      const pid = opts.pid();
      if (pid === undefined || loaded) return;
      const all = opts.windows();
      const own = futurePinballOwnWindows([...all], pid);
      const wasHung = gate.hungSeen();
      const verdict = gate.step({ windows: own.length > 0, hung: own.some((w) => hungOf(w)), now: now() });
      if (!wasHung && gate.hungSeen()) opts.log('le jeu charge la table (fenêtre qui ne répond plus) : l\'écran de chargement reste sur le playfield, le backbox n\'est pas découpé.'); // i18n-ignore : journal
      if (verdict.ready) {
        loaded = true;
        release();
        opts.log(verdict.reason === 'answers-again' ? 'table chargée (le jeu répond de nouveau) : le jeu prend les écrans, la découpe du backbox peut partir.' : 'table chargée (aucun blocage vu après l\'ouverture du jeu) : le jeu prend les écrans, la découpe du backbox peut partir.'); // i18n-ignore : journal
        opts.onLoaded?.();
        return;
      }
      // Notre fenêtre du playfield reste devant celles du jeu (au premier plan permanent) : sans cela, la fenêtre noire du jeu
      // recouvre l'écran de chargement dès qu'elle s'ouvre.
      const handle = opts.playfieldHandle();
      const ours = handle === undefined ? undefined : all.find((w) => w.handle === handle);
      if (!ours || own.length === 0) return;
      const index = (w: WindowInfo) => all.findIndex((x) => x.handle === w.handle);
      const highestGame = Math.min(...own.map(index));
      if (!ours.topmost || index(ours) > highestGame) {
        if (setTopmost(ours, true)) {
          raised = ours;
          if (!saidRaised) {
            saidRaised = true;
            opts.log('l\'écran de chargement de Cyber Pinball est gardé devant la fenêtre du jeu sur le playfield, jusqu\'à la table chargée.'); // i18n-ignore : journal
          }
        }
      }
    },
  };
}
