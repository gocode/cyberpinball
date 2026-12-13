// Adresses de secours des composants téléchargés. Les auteurs de VPX retirent parfois une version de
// leur page (12/12/2026 : 10.8.1-5436 et 10.9.0-7267, HTTP 404) : l'installation de VPX échouait alors
// chez tous les joueurs, sans recours. Cyber Pinball garde donc une copie inchangée de chaque archive de
// VPX qu'il installe, dans une release à part de son dépôt (scripts/miroir-composants.mjs l'y dépose avant
// chaque publication), essayée quand l'adresse officielle ne répond plus. L'empreinte SHA-256 du manifeste
// est vérifiée quelle que soit l'adresse.
//
// VPX seulement : sa licence permet la redistribution gratuite. Future Pinball et les installateurs de
// Microsoft ne se copient pas ici ; leurs liens sont contrôlés par le même script.

import type { Component } from './manifest';

/** Étiquette de la release des copies : sans « v », elle n'est jamais prise pour une version (update.ts). */
export const MIRROR_TAG = 'composants';
export const MIRROR_PREFIX = `https://github.com/gocode/cyberpinball/releases/download/${MIRROR_TAG}/`;

const MIRRORED_IDS = new Set(['vpx', 'vpx-classique']);

/** Nom de l'archive d'un composant : celui du dossier downloads/ et de la copie de secours. */
export function archiveName(component: Pick<Component, 'url'>): string {
  return decodeURIComponent(new URL(component.url).pathname.split('/').pop()!);
}

/**
 * Copie de l'archive gardée par Cyber Pinball, pour un composant dont la licence le permet. Une adresse sans
 * nom d'archive (compilation d'essai, « …/artifacts/<n>/zip ») n'en a pas : elle ne se télécharge qu'à la main.
 */
export function mirrorUrl(component: Pick<Component, 'id' | 'url'>): string | undefined {
  const name = archiveName(component);
  return MIRRORED_IDS.has(component.id) && name.endsWith('.zip') ? MIRROR_PREFIX + encodeURIComponent(name) : undefined;
}

/** Adresses d'un composant, dans l'ordre où elles s'essaient : l'officielle, puis la copie. */
export function downloadUrls(component: Pick<Component, 'id' | 'url'>): string[] {
  const mirror = mirrorUrl(component);
  return mirror ? [component.url, mirror] : [component.url];
}
