// Backbox de Future Pinball réparti sur deux écrans pendant une partie (19/12/2026) : la fenêtre de fronton du
// jeu (translite en haut, panneau PinEvent en bas, mode BAM « Backglass ») reste où le jeu l'a posée, et deux
// miniatures DWM en montrent chacune une zone, en direct, dans nos fenêtres du fronton et du DMD (zones et
// proportions : futurepinball-decoupe.ts du cœur ; binding : thumbnails.ts de win-displays).
//
// Rien n'est découpé tant que le jeu charge la table (futurepinball-chargement.ts), mais sa fenêtre de fronton ne se
// montre pas pour autant (écran d'accueil du jeu, puis translite et panneau réunis en attendant la découpe, 20/12/2026) :
// nos fenêtres du fronton et du DMD restent devant elle dès qu'elle s'ouvre, avec leur propre contenu, et la découpe les
// trouve déjà en place : la première image de la table est déjà découpée.
//
// Appelé chaque seconde. Il ne déplace, ne redimensionne ni ne réduit la fenêtre du jeu (DWM ne dessine pas une
// fenêtre réduite) ; il garde nos deux fenêtres devant elle (la fenêtre du jeu est au premier plan permanent) sans
// jamais leur donner le focus. Tout ce qui s'écarte du prévu est dit au journal, une fois.

import { backboxCutPieces, backboxWindowFits, futurePinballOwnWindows, futurePinballPlayfieldWindow, isBackboxCandidate, type BackboxZones, type CutPiece, type Rect } from '@cyberpinball/core';
import { registerThumbnail, setTopmost, unregisterThumbnail, updateThumbnail, type Thumbnail, type WindowInfo } from '@cyberpinball/win-displays';

type CutRole = 'backglass' | 'dmd';

export interface BackboxCutOptions {
  zones: BackboxZones;
  /** Processus du jeu (undefined : pas encore là). */
  pid(): number | undefined;
  /** Écran du rôle tel qu'il est maintenant. */
  roleRect(role: 'playfield' | CutRole): Rect | undefined;
  /** HWND de notre fenêtre qui dessine ce rôle. */
  ownHandle(role: CutRole): bigint | undefined;
  /** Fenêtres visibles, de la plus haute à la plus basse (EnumWindows). */
  windows(): WindowInfo[];
  log(line: string): void;
  /** La table est-elle chargée (futurepinball-chargement.ts) ? Tant que non, rien n'est découpé. */
  loaded(): boolean;
  /** Appelé une fois, quand la découpe démarre (nos fenêtres de fronton et de DMD passent alors à la découpe). */
  onStart?(): void;
}

export interface BackboxCut {
  /** La découpe a-t-elle démarré (table chargée) ? */
  started(): boolean;
  tick(): void;
  /** Désinscrit les miniatures : à la fin de la partie. */
  stop(): void;
  /** Les rôles dont une miniature est posée en ce moment. */
  placed(): CutRole[];
  /** La fenêtre du jeu dont les zones sont montrées par miniature (celle que la découpe lit), d'après la pile : elle n'occupe aucun écran. */
  sourceOf(stack: readonly WindowInfo[]): WindowInfo | undefined;
}

interface Registered {
  thumbnail: Thumbnail;
  destination: bigint;
  source: bigint;
  /** Dernière mise à jour, pour ne rien refaire quand rien n'a changé. */
  key: string;
}

export function createBackboxCut(opts: BackboxCutOptions): BackboxCut {
  const registered = new Map<CutRole, Registered>();
  let started = false;
  const said = new Set<string>();
  const sayOnce = (key: string, line: string) => {
    if (said.has(key)) return;
    said.add(key);
    opts.log(line);
  };
  /** Nos fenêtres que la découpe a passées au premier plan permanent : rendues à la fin de la partie, quelle que soit la sortie. */
  const raised = new Map<bigint, WindowInfo>();
  const drop = (role: CutRole) => {
    const r = registered.get(role);
    if (r) unregisterThumbnail(r.thumbnail);
    registered.delete(role);
  };
  return {
    placed: () => [...registered.keys()],
    // Avant le départ de la découpe, la fenêtre du jeu occupe l'écran du DMD comme avant (écran d'accueil du jeu entier).
    sourceOf: (stack) => (opts.loaded() ? pick(stack)?.game : undefined),
    started: () => started,
    stop() {
      for (const role of [...registered.keys()]) drop(role);
      // Le premier plan posé devant la fenêtre du jeu est rendu : sans cela, nos fenêtres du fronton et du DMD
      // restent au premier plan jusqu'à la partie suivante (que closeTopmostWindows nettoie alors).
      release();
    },
    tick() {
      const pid = opts.pid();
      if (pid === undefined) return;
      const all = opts.windows();
      if (!opts.loaded()) {
        hold(all, pid);
        return;
      }
      if (!started) {
        started = true;
        opts.log('découpe du backbox lancée.'); // i18n-ignore : journal
        opts.onStart?.();
      }
      const game = pick(all)?.game;
      if (!game) {
        for (const role of [...registered.keys()]) drop(role);
        release();
        return;
      }
      const size = { width: game.rect.width, height: game.rect.height };
      if (!backboxWindowFits(size)) {
        sayOnce(`size-${size.width}x${size.height}`, `la fenêtre de fronton du jeu fait ${size.width} × ${size.height} : pas la proportion 16/9 du backbox en mode BAM « Backglass », découpe en attente.`); // i18n-ignore : journal
        for (const role of [...registered.keys()]) drop(role);
        release(); // sans miniature, la fenêtre du jeu se montre comme avant la découpe
        return;
      }
      const screens = { backglass: opts.roleRect('backglass'), dmd: opts.roleRect('dmd') };
      if (!screens.backglass || !screens.dmd) return;
      const pieces = backboxCutPieces(opts.zones, size, screens.backglass, screens.dmd);
      for (const piece of pieces) place(piece, game, all);
    },
  };

  /** Rend le premier plan posé devant la fenêtre du jeu (nos fenêtres du fronton et du DMD, sans retenue ni miniature). */
  function release(): void {
    for (const w of raised.values()) setTopmost(w, false);
    raised.clear();
  }

  /**
   * Pendant le chargement : celles de nos fenêtres du fronton et du DMD que le jeu recouvre (sa fenêtre secondaire est
   * posée sur l'écran du DMD, au premier plan permanent) passent devant elle, pour que ni son écran d'accueil ni son
   * backbox entier ne se voient avant la découpe. Rien n'est passé devant tant que le jeu n'a pas de fenêtre.
   */
  function hold(all: readonly WindowInfo[], pid: number): void {
    const own = futurePinballOwnWindows([...all], pid);
    if (own.length === 0) return;
    const index = (w: WindowInfo) => all.findIndex((x) => x.handle === w.handle);
    for (const role of ['backglass', 'dmd'] as const) {
      const handle = opts.ownHandle(role);
      const ours = handle === undefined ? undefined : all.find((w) => w.handle === handle);
      if (!ours) continue;
      const covering = own.filter((g) => overlaps(g.rect, ours.rect));
      if (covering.length === 0) continue;
      const highest = Math.min(...covering.map(index));
      if ((!ours.topmost || index(ours) > highest) && setTopmost(ours, true)) {
        raised.set(ours.handle, ours);
        sayOnce(`hold-${role}`, `la fenêtre du jeu recouvre l'écran ${role === 'backglass' ? 'du fronton' : 'du DMD'} pendant le chargement : la nôtre reste devant, la découpe s'y posera dès la table chargée.`); // i18n-ignore : journal
      }
    }
  }

  /** La fenêtre de fronton du jeu : la plus grande des autres fenêtres du jeu qui peuvent l'être (sa fenêtre principale est exclue). */
  function pick(all: readonly WindowInfo[]): { game: WindowInfo } | undefined {
    const pid = opts.pid();
    if (pid === undefined) return undefined;
    const own = futurePinballOwnWindows([...all], pid);
    const main = futurePinballPlayfieldWindow(own, opts.roleRect('playfield'));
    const game = own.filter((w) => w !== main && isBackboxCandidate(w)).sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height)[0];
    return game ? { game } : undefined;
  }

  function place(piece: CutPiece, game: WindowInfo, all: WindowInfo[]): void {
    const role = piece.role;
    const handle = opts.ownHandle(role);
    const ours = handle === undefined ? undefined : all.find((w) => w.handle === handle);
    const screen = opts.roleRect(role);
    if (!ours || !screen) return;
    const previous = registered.get(role);
    if (previous && (previous.destination !== ours.handle || previous.source !== game.handle)) drop(role);
    let entry = registered.get(role);
    if (!entry) {
      const result = registerThumbnail(ours, game);
      if (!('thumbnail' in result)) {
        sayOnce(`register-${role}-${result.hresult}`, `miniature du jeu refusée pour ${role} (code 0x${result.hresult.toString(16)}).`); // i18n-ignore : journal
        return;
      }
      entry = { thumbnail: result.thumbnail, destination: ours.handle, source: game.handle, key: '' };
      registered.set(role, entry);
    }
    // Place dans la zone utile de notre fenêtre : l'écran du rôle, décalé de la fenêtre quand elle en couvre plusieurs.
    const dest: Rect = { x: piece.dest.x + screen.x - ours.rect.x, y: piece.dest.y + screen.y - ours.rect.y, width: piece.dest.width, height: piece.dest.height };
    const key = JSON.stringify([dest, piece.source]);
    if (key !== entry.key) {
      if (!updateThumbnail(entry.thumbnail, dest, piece.source)) {
        sayOnce(`update-${role}`, `miniature du jeu non réglée pour ${role}.`); // i18n-ignore : journal
        return;
      }
      entry.key = key;
      opts.log(`${role === 'backglass' ? 'translite' : 'panneau'} du jeu (${piece.source.x}, ${piece.source.y}, ${piece.source.width} × ${piece.source.height}) montré sur l'écran ${role === 'backglass' ? 'du fronton' : 'du DMD'} en (${dest.x}, ${dest.y}, ${dest.width} × ${dest.height}).`); // i18n-ignore : journal
    }
    // Devant la fenêtre du jeu (premier plan permanent) : la liste est du plus haut au plus bas.
    const index = (w: WindowInfo) => all.findIndex((x) => x.handle === w.handle);
    if ((!ours.topmost || index(ours) > index(game)) && setTopmost(ours, true)) raised.set(ours.handle, ours);
  }
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
