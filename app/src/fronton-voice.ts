// Son de la vidéo du fronton dans le front-end. La fenêtre du playfield reste la seule à
// sonner : elle joue la piste audio du fichier montré au fronton (menu-audio.js), l'image
// restant muette sur son écran. Les deux se calent sur la même horloge (`since`), sans se
// parler. L'ordre des sons est décidé par menuSound (packages/core/src/menumoments.ts) ; ici,
// ce qui dépend des écrans et du fichier.

import { mediaPathFromUrl, mp4Sound, type MediaView, type MenuLayout, type Rotation } from '@cyberpinball/core';

export class FrontonVoice {
  /** Piste audio lisible, par adresse : mediaUrl change avec la date et la taille du fichier. */
  private readonly sounds = new Map<string, boolean>();
  private playing: { url: string; since: number } | undefined;

  constructor(
    private readonly now: () => number = Date.now,
    private readonly probe: (file: string) => boolean = (file) => mp4Sound(file)?.playable === true,
  ) {}

  /** Adresse à faire entendre pour ce média du fronton : une vidéo qui a une piste audio. */
  source(view: MediaView): string | undefined {
    if (view.kind !== 'video' || !view.url) return undefined;
    let sounds = this.sounds.get(view.url);
    if (sounds === undefined) {
      const file = mediaPathFromUrl(view.url);
      sounds = file !== undefined && this.probe(file);
      this.sounds.set(view.url, sounds);
    }
    return sounds ? view.url : undefined;
  }

  /** Début de la boucle de la vidéo entendue ; une autre, ou le silence entre deux, repart de zéro. */
  tune(url: string | undefined): number | undefined {
    if (url === undefined) {
      this.playing = undefined;
      return undefined;
    }
    if (this.playing?.url !== url) this.playing = { url, since: this.now() };
    return this.playing.since;
  }

  /** La vue d'un écran, avec l'horloge si c'est la vidéo qu'on entend. */
  dress(view: MediaView, heard: { url: string; since?: number } | undefined): MediaView {
    return heard && view.url === heard.url ? { ...view, since: heard.since } : view;
  }
}

/**
 * Borne à un seul écran, ou bureau : l'écran des tables y montre-t-il le fronton ? Les
 * habillages le dessinent quand le menu est en largeur (menu-desktop, frontend.js) ; la liste,
 * jamais.
 */
export function deskShowsBackglass(page: { width: number; height: number } | undefined, rotation: Rotation, layout: MenuLayout): boolean {
  if (!page || layout === 'list') return false;
  const turned = rotation === 90 || rotation === 270;
  return turned ? page.height > page.width : page.width > page.height;
}
