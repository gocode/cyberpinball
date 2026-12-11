// Bouton « Réparer ces vidéos » du constat « Vidéos du DMD trop grandes » (dmdvideos.ts) : celles que Chromium ne lit pas
// (wmv, avi, mkv, flv, mpg) se ramènent à la taille du DMD avec ffmpeg (ffmpeg-tool.ts), téléchargé une seule fois, ici,
// sur l'accord du joueur : jamais au lancement d'une partie (dmd-video-shrink.ts n'utilise ffmpeg que s'il est déjà là).
// L'écran prévient du poids et de la source, télécharge avec sa progression (annulable), puis répare la table.

import { dmdVideosRepairLabel, formatSize, FFMPEG_DISK_HINT, FFMPEG_SIZE_HINT, t, tn } from '@cyberpinball/core';
import type { Ffmpeg, FfmpegProgress } from './ffmpeg-tool';
import type { Action, Built, Row } from './library';

export interface DmdVideosRepairHost {
  library: { openCustom(build: () => Built, at?: number): void };
  ffmpeg: Ffmpeg;
  /** Ramène les vidéos de la table à la taille du DMD (ffmpeg installé) ; renvoie les noms réparés. */
  repair(tableFile: string): Promise<string[]>;
  /** Une partie est en cours : rien ne s'ouvre. */
  inGame: () => boolean;
}

export interface DmdVideosRepair {
  /** Le texte du bouton du constat : avec ou sans la mention du téléchargement. */
  label(): string;
  /** Le bouton du constat : confirmation, téléchargement, réparation ; `up` ramène à la fiche. */
  open(tableFile: string, up: () => void): void;
}

export function createDmdVideosRepair(host: DmdVideosRepairHost): DmdVideosRepair {
  const open = (build: () => Built, at?: number) => host.library.openCustom(build, at);

  function confirmScreen(tableFile: string, up: () => void): Built {
    const ready = host.ffmpeg.installed();
    const actions: Action[] = [
      { label: t('Plus tard'), icon: 'back', key: 'dmd-repair-later', run: up },
      { label: ready ? t('Réparer ces vidéos') : t('Télécharger ffmpeg et réparer'), icon: 'download', key: 'dmd-repair-go', tone: 'warning', run: () => void go(tableFile, up) },
    ];
    return {
      heading: t('Réparer les vidéos du DMD'),
      icon: 'alert',
      lead: ready
        ? t('Cyber Pinball ramène à 128 × 32 les vidéos wmv, avi, mkv, flv et mpg du DMD avec ffmpeg, déjà installé. Les originaux vont à sa corbeille.')
        : t('Pour lire les vidéos wmv, avi, mkv, flv et mpg du DMD, Cyber Pinball télécharge une fois ffmpeg, puis les ramène à 128 × 32. Les originaux vont à sa corbeille.'),
      sections: ready
        ? []
        : [
            {
              rows: [
                { text: t('Téléchargement : environ {size}', { size: formatSize(FFMPEG_SIZE_HINT) }), detail: t('Depuis GitHub (compilation LGPL de BtbN), vérifié par empreinte SHA-256 ; il prend environ {disk} sur le disque, dans le dossier de données de Cyber Pinball, et ne se refait pas.', { disk: formatSize(FFMPEG_DISK_HINT) }), tone: 'warning', icon: 'download' },
              ],
            },
          ],
      actions,
      back: up,
    };
  }

  /** Téléchargement puis réparation, l'écran suivant la progression ; « Annuler » arrête le téléchargement. */
  async function go(tableFile: string, up: () => void): Promise<void> {
    const abort = new AbortController();
    let line = t('Préparation…');
    let last = 0;
    let working = true;
    const screen = (): Built => ({
      heading: t('Réparer les vidéos du DMD'),
      icon: 'download',
      lead: t('Ne débranche pas la borne.'),
      sections: [{ rows: [{ text: line, tone: 'warning', icon: 'clock' }] }],
      actions: [{ label: t('Annuler'), icon: 'close', key: 'dmd-repair-cancel', run: () => abort.abort() }],
      back: () => abort.abort(),
    });
    const show = (text: string, force = false) => {
      line = text;
      const now = Date.now();
      if (!working || (!force && now - last < 700)) return;
      last = now;
      open(screen, 0);
    };
    const result = (rows: Row[]): Built => ({
      heading: t('Réparer les vidéos du DMD'),
      icon: rows[0]?.tone === 'ok' ? 'check' : 'alert',
      sections: [{ rows }],
      actions: [{ label: t('Retour'), icon: 'back', run: up }],
      back: up,
    });
    show(t('Préparation…'), true);
    let rows: Row[];
    try {
      if (!host.ffmpeg.installed()) {
        await host.ffmpeg.install((p: FfmpegProgress) => {
          if (p.phase === 'extract') show(t('Extraction de ffmpeg…'), true);
          else show(t('Téléchargement de ffmpeg : {percent} % ({received} / {total})', { percent: p.total ? Math.floor((p.received / p.total) * 100) : 0, received: formatSize(p.received), total: formatSize(p.total ?? FFMPEG_SIZE_HINT) }));
        }, abort.signal);
      }
      show(t('Réduction des vidéos…'), true);
      const done = await host.repair(tableFile);
      rows = done.length
        ? [{ text: tn(done.length, '{n} vidéo ramenée à la taille du DMD', '{n} vidéos ramenées à la taille du DMD', { n: done.length }), detail: t('Les originaux sont à la corbeille de Cyber Pinball.'), tone: 'ok', icon: 'check' }]
        : [{ text: t('Aucune vidéo n’a pu être réduite'), detail: t('Le journal de Cyber Pinball dit pourquoi pour chacune ; les originaux n’ont pas bougé.'), tone: 'warning', icon: 'alert' }];
    } catch (error) {
      rows = abort.signal.aborted ? [{ text: t('Réparation arrêtée : rien n’a changé'), detail: t('Le téléchargement reprendra là où il s’est arrêté.'), tone: 'warning', icon: 'alert' }] : [{ text: t('Réparation impossible : {error}', { error: (error as Error).message }), tone: 'error', icon: 'alert' }];
    }
    working = false;
    open(() => result(rows), 0);
  }

  return {
    label: () => dmdVideosRepairLabel(host.ffmpeg.installed()),
    open(tableFile, up) {
      if (host.inGame()) return;
      open(() => confirmScreen(tableFile, up), 0);
    },
  };
}
