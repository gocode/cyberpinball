// Chargement d'une table de Future Pinball (19/12/2026) : le jeu ouvre sa fenêtre bien avant que la table soit
// à l'écran. Il la charge dans le fil de cette fenêtre, qui ne répond plus (Windows la dit « ne répond pas ») ;
// elle est noire sur le playfield et montre l'écran d'accueil du jeu sur l'écran du DMD. Ce module dit quand la
// table est chargée (createBackboxLoadGate, du cœur : la fenêtre répond de nouveau) et, jusque-là, garde
// l'écran de chargement de Cyber Pinball devant la fenêtre noire du jeu, sur le playfield. Quand Cyber Pup joue le
// PuP-Pack de la table, la table n'est tenue pour chargée qu'une fois ses écrans ouverts (createPackScreensWait, du
// cœur) : il les ouvre quelques secondes après la fin du chargement, le plateau montrait entre-temps la table à
// moitié allumée. Le fronton, lui, montre encore le cadre du jeu jusqu'au pack.
//
// Appelé chaque seconde. Il ne déplace, ne redimensionne ni ne réduit aucune fenêtre du jeu, et ne donne le
// focus à rien (setTopmost n'active pas).

import { createBackboxLoadGate, createPackScreensWait, futurePinballOwnWindows } from '@cyberpinball/core';
import { isHung, setTopmost, type WindowInfo } from '@cyberpinball/win-displays';

export interface FuturePinballLoadingOptions {
  /** Processus du jeu (undefined : pas encore là). */
  pid(): number | undefined;
  /** Fenêtres visibles, de la plus haute à la plus basse (EnumWindows). */
  windows(): WindowInfo[];
  /** HWND de notre fenêtre du playfield (celle qui montre l'écran de chargement). */
  playfieldHandle(): bigint | undefined;
  log(line: string): void;
  /** Ce que notre fenêtre du playfield dessine (page seule, sans ce qui la recouvre) : une phrase pour le journal, undefined si rien à dire. */
  paint?(): Promise<string | undefined>;
  /** Appelé une fois, quand la table est chargée (et les écrans du pack ouverts, s'il y en a). */
  onLoaded?(): void;
  /** Les écrans du PuP-Pack sont-ils ouverts ? (cyberPupScreensOpen ; undefined : rien à attendre) */
  packScreensOpen?(): boolean | undefined;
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
  const packWait = createPackScreensWait();
  let saidPackWait = false;
  const now = opts.now ?? Date.now;
  const hungOf = opts.isHung ?? isHung;
  let loaded = false;
  /** Notre fenêtre du playfield, quand c'est nous qui l'avons passée au premier plan permanent. */
  let raised: WindowInfo | undefined;
  let saidRaised = false;
  /** Combien de fois la fenêtre du jeu a repassé devant la nôtre (le jeu reprend le premier plan) et que nous l'avons relevée. */
  let raises = 0;
  /** Sonde de l'écran de chargement : toutes les 8 s, au plus 6 fois (de quoi trancher « noir » entre fenêtre recouverte et page vide). */
  let probes = 0;
  let nextProbe = 0;
  let probing = false;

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
        const table = verdict.reason === 'answers-again' ? 'table chargée (le jeu répond de nouveau)' : 'table chargée (aucun blocage vu après l\'ouverture du jeu)'; // i18n-ignore : journal
        const pack = packWait.step(opts.packScreensOpen?.(), now());
        if (pack.wait) {
          if (!saidPackWait) {
            saidPackWait = true;
            opts.log(`${table} ; les écrans du PuP-Pack (Cyber Pup) ne sont pas encore ouverts : l'écran de chargement reste jusqu'à eux.`); // i18n-ignore : journal
          }
        } else {
          loaded = true;
          release();
          if (raises) opts.log(`l'écran de chargement de Cyber Pinball a été relevé ${raises} fois devant la fenêtre du jeu pendant le chargement.`); // i18n-ignore : journal
          const seconds = (pack.waitedMs / 1000).toFixed(1).replace('.', ',');
          let start = table;
          if (saidPackWait && pack.reason === 'timeout') start = `écrans du PuP-Pack toujours fermés ${seconds} s après la table chargée, la partie ne les attend plus`; // i18n-ignore : journal
          else if (saidPackWait) start = `écrans du PuP-Pack ouverts ${seconds} s après la table chargée`; // i18n-ignore : journal
          opts.log(`${start} : le jeu prend les écrans, la découpe du backbox peut partir.`); // i18n-ignore : journal
          opts.onLoaded?.();
          return;
        }
      }
      // Notre fenêtre du playfield reste devant celles du jeu (au premier plan permanent) : sans cela, la fenêtre noire du jeu
      // recouvre l'écran de chargement dès qu'elle s'ouvre.
      const handle = opts.playfieldHandle();
      const ours = handle === undefined ? undefined : all.find((w) => w.handle === handle);
      if (!ours || own.length === 0) return;
      const index = (w: WindowInfo) => all.findIndex((x) => x.handle === w.handle);
      const highestGame = Math.min(...own.map(index));
      if (probes < 6 && !probing && now() >= nextProbe) {
        probes++;
        nextProbe = now() + 8000;
        probing = true;
        const rank = `notre fenêtre au rang ${index(ours) + 1} sur ${all.length} (${ours.topmost ? 'premier plan permanent' : 'ordinaire'}), celle du jeu au rang ${highestGame + 1}`; // i18n-ignore : journal
        void (opts.paint?.() ?? Promise.resolve(undefined))
          .catch(() => 'capture impossible') // i18n-ignore : journal
          .then((drawn) => opts.log(`sonde de l'écran de chargement : ${rank}${drawn ? ` ; page dessinée : ${drawn}` : ''}.`)) // i18n-ignore : journal
          .finally(() => {
            probing = false;
          });
      }
      if (!ours.topmost || index(ours) > highestGame) {
        if (setTopmost(ours, true)) {
          raised = ours;
          raises++;
          if (!saidRaised) {
            saidRaised = true;
            opts.log('l\'écran de chargement de Cyber Pinball est gardé devant la fenêtre du jeu sur le playfield, jusqu\'à la table chargée.'); // i18n-ignore : journal
          }
        }
      }
    },
  };
}
