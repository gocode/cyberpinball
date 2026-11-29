// Écran DMD d'un PuP-Pack sur le DMD réel (bêta, 29 novembre 2026).
//
// Sous PinUP Popper, PinUP Player recopiait l'écran DMD du pack vers le PIN2DMD. Le plugin PUP de VPX 10.8.1
// le dessine dans une fenêtre et ne le publie pas : le plugin CyberPinballDmd (packages/vpx-vision3d/src/pup-dmd.cpp)
// rejoue ses DrawImage vers un tampon à la taille du DMD réel et l'envoie au dmdserver (superposition PuP,
// packages/dmdserver/src/arbitrage.h), qui lui garde l'afficheur tant qu'elle envoie et le rend à la table ensuite.
//
// Ce module décide et écrit les clés de VPinballX.ini : un réglage (Automatique, Toujours, Jamais), la taille du DMD
// réel, et les priorités de la fenêtre ScoreView (le rendu « CyberPinballDmd.Pup » prend la place de PUP, qu'il appelle
// lui-même : jamais deux appels de son Render). Sans dmdserver (VPX ouvre le DMD lui-même), la fonction est inactive :
// le plugin n'envoie qu'au serveur, qui arbitre.

import { detectHardwareDmds, hardwareDmdChoice, pin2dmdProduct, pin2dmdSize, type HardwareDmdSetup } from './dmd';
import { DMDSERVER_PORT } from './dmdserver';
import { t } from './i18n';
import type { ObservedUsbDevice } from './model';
import type { PupWindows } from './puppack';
import type { VpxSetting } from './vpx';

export type PupDmdMode = 'auto' | 'on' | 'off';

export const PUP_DMD_MODES: readonly PupDmdMode[] = ['auto', 'on', 'off'];

/** Le réglage de la configuration de la borne ; Automatique par défaut (bêta). */
export function pupDmdMode(setup: HardwareDmdSetup | undefined): PupDmdMode {
  return setup?.pupDmd ?? 'auto';
}

export function nextPupDmdMode(mode: PupDmdMode): PupDmdMode {
  return PUP_DMD_MODES[(PUP_DMD_MODES.indexOf(mode) + 1) % PUP_DMD_MODES.length]!;
}

export function pupDmdModeWord(mode: PupDmdMode): string {
  return { auto: t('automatique'), on: t('toujours'), off: t('jamais') }[mode];
}

/** Taille du DMD réel que le serveur alimente ; ZeDMD : 128 × 32 (le plus courant, 256 × 64 non détecté en USB). */
export function pupDmdTarget(devices: ObservedUsbDevice[], setup: HardwareDmdSetup | undefined): { width: number; height: number } | undefined {
  const lit = detectHardwareDmds(devices).filter((d) => hardwareDmdChoice(setup, d.model) !== 'off');
  const pin2dmd = lit.find((d) => d.model === 'PIN2DMD');
  if (pin2dmd) {
    const size = pin2dmdSize(pin2dmdProduct(pin2dmd.device));
    return size ? { width: size.width, height: size.height } : { width: 128, height: 32 };
  }
  if (lit.length || setup?.zedmdWifi?.enabled) return { width: 128, height: 32 };
  return undefined;
}

export interface PupDmdPlan {
  /** L'écran DMD d'un pack est envoyé au DMD réel pendant les parties. */
  active: boolean;
  /** Clés de VPinballX.ini : toutes, actives ou non (PupDmd = 0 coupe la fonction). */
  settings: VpxSetting[];
  /** Pourquoi inactive, pour la santé et l'écran « DMD réel » ; absent quand active ou réglée sur « Jamais ». */
  reason?: string;
}

const PLUGIN = 'Plugin.CyberPinballDmd';

/** Clés écrites ; avec les priorités de la fenêtre ScoreView, elles sont gérées par Cyber Pinball. */
export const PUP_DMD_OWNED_KEYS: readonly [section: string, key: string][] = [
  [PLUGIN, 'PupDmd'],
  [PLUGIN, 'PupDmdWidth'],
  [PLUGIN, 'PupDmdHeight'],
  [PLUGIN, 'PupDmdRoot'],
  [PLUGIN, 'PupDmdFit'],
  [PLUGIN, 'PupDmdPort'],
  ['ScoreView', 'Priority.CyberPinballDmd.Pup'],
];

/**
 * Fenêtre ScoreView : le rendu « CyberPinballDmd.Pup » prend la priorité de PUP (100) et PUP est coupé de la fenêtre
 * (-1, négatif = jamais appelé par VPX) : le rendu du plugin l'appelle lui-même et transmet à la vraie fenêtre.
 */
const TEE_PRIORITIES: VpxSetting[] = [
  { section: 'ScoreView', key: 'Priority.CyberPinballDmd.Pup', value: '100' },
  { section: 'ScoreView', key: 'Priority.PUP', value: '-1' },
];

/** Priorité de PUP dans ScoreView, reprise par le rendu du plugin quand la fonction est active (sync.ts). */
export function isPupDmdPriority(s: VpxSetting): boolean {
  return s.section === 'ScoreView' && s.key === 'Priority.PUP';
}

/**
 * Les clés d'après le réglage et le matériel. `server` : dmdserver tient le DMD (dmdServerForVpx) ; sans lui, VPX
 * ouvre le DMD lui-même et le plugin n'a personne à qui envoyer.
 * `pupEnabled` : le plugin PUP est activé ([Plugin.PUP] Enable) ; sans lui, rien à envoyer.
 */
export function pupDmdPlan(devices: ObservedUsbDevice[], setup: HardwareDmdSetup | undefined, server: boolean, pupEnabled = true): PupDmdPlan {
  const off = (reason?: string): PupDmdPlan => ({ active: false, settings: [{ section: PLUGIN, key: 'PupDmd', value: '0' }], reason });
  const mode = pupDmdMode(setup);
  if (mode === 'off') return off();
  const target = pupDmdTarget(devices, setup);
  if (!target) return off(mode === 'on' ? t('aucun DMD réel allumé') : undefined);
  if (!server) return off(t('le serveur du DMD ne tient pas l’afficheur (« Image du front-end : oui » le démarre ; un PIN2DMD le démarre d’office)'));
  if (!pupEnabled) return off(t('le plugin PUP est coupé'));
  const s = (key: string, value: string): VpxSetting => ({ section: PLUGIN, key, value });
  return {
    active: true,
    settings: [
      s('PupDmd', '1'),
      s('PupDmdWidth', String(target.width)),
      s('PupDmdHeight', String(target.height)),
      // La racine (écran 1, DMD, 4:1 ; écran 5, FullDMD, 16:9) se suit sur la surface que PUP demande à dessiner :
      // 1 par défaut, le plugin prend la taille de la fenêtre quand elle existe.
      s('PupDmdRoot', '1'),
      s('PupDmdFit', '0'),
      s('PupDmdPort', String(DMDSERVER_PORT)),
      ...TEE_PRIORITIES,
    ],
  };
}

/** La fiche d'une table : l'écran DMD de son pack est-il montré sur le DMD réel ? (pack qui le dessine, fonction active) */
export function pupDmdShownOnRealDmd(plan: Pick<PupDmdPlan, 'active'> | undefined, places: PupWindows | undefined): boolean {
  return Boolean(plan?.active && places?.dmd);
}
