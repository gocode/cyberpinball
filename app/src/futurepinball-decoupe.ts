// Backbox de Future Pinball réparti sur deux écrans pendant une partie (19/12/2026) : la fenêtre de fronton du
// jeu (translite en haut, panneau PinEvent en bas, mode BAM « Backglass ») reste où le jeu l'a posée, et deux
// miniatures DWM en montrent chacune une zone, en direct, dans nos fenêtres du fronton et du DMD (zones et
// proportions : futurepinball-decoupe.ts du cœur ; binding : thumbnails.ts de win-displays).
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
}

export interface BackboxCut {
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
  const said = new Set<string>();
  const sayOnce = (key: string, line: string) => {
    if (said.has(key)) return;
    said.add(key);
    opts.log(line);
  };
  const drop = (role: CutRole) => {
    const r = registered.get(role);
    if (r) unregisterThumbnail(r.thumbnail);
    registered.delete(role);
  };
  return {
    placed: () => [...registered.keys()],
    sourceOf: (stack) => pick(stack)?.game,
    stop() {
      for (const role of [...registered.keys()]) drop(role);
    },
    tick() {
      const pid = opts.pid();
      if (pid === undefined) return;
      const all = opts.windows();
      const game = pick(all)?.game;
      if (!game) {
        for (const role of [...registered.keys()]) drop(role);
        return;
      }
      const size = { width: game.rect.width, height: game.rect.height };
      if (!backboxWindowFits(size)) {
        sayOnce(`size-${size.width}x${size.height}`, `la fenêtre de fronton du jeu fait ${size.width} × ${size.height} : pas la proportion 16/9 du backbox en mode BAM « Backglass », découpe en attente.`); // i18n-ignore : journal
        for (const role of [...registered.keys()]) drop(role);
        return;
      }
      const screens = { backglass: opts.roleRect('backglass'), dmd: opts.roleRect('dmd') };
      if (!screens.backglass || !screens.dmd) return;
      const pieces = backboxCutPieces(opts.zones, size, screens.backglass, screens.dmd);
      for (const piece of pieces) place(piece, game, all);
    },
  };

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
    if (!ours.topmost || index(ours) > index(game)) setTopmost(ours, true);
  }
}
