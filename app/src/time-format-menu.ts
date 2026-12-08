// Format de l'heure (Menu système > Ma borne > Configuration de la borne, juste après la langue) :
// automatique (l'usage de la langue de l'interface, par défaut), 12 h ou 24 h. Demandé par un
// joueur anglophone le 07/12/2026. Le choix est gardé dans <données>\format-heure.json et vaut
// sur-le-champ, sans relance : toute heure affichée passe par formatTime ou formatDateTime (i18n.ts,
// cœur), qui le relisent à chaque appel.

import { TIME_FORMATS, formatTime, saveTimeFormatSetting, setTimeFormat, t, timeFormat, type TimeFormat } from '@cyberpinball/core';
import type { Built, SystemItem } from './library';

export interface TimeFormatMenuHost {
  dataDir: string;
  library: {
    openCustom(build: () => Built, at?: number): void;
    /** Revient à l'écran d'où l'on vient (la configuration de la borne, sur cette ligne). */
    openSystem(): void;
  };
}

/** Nom d'un format, tel que la ligne et ses choix le disent. */
export function timeFormatName(format: TimeFormat): string {
  if (format === '12') return t('12 h');
  if (format === '24') return t('24 h');
  return t('Automatique');
}

/** L'heure qu'il est, écrite dans un format donné (l'exemple de chaque choix). */
export function timeIn(format: TimeFormat, at: Date | number = Date.now()): string {
  const kept = timeFormat();
  setTimeFormat(format);
  try {
    return formatTime(at);
  } finally {
    setTimeFormat(kept);
  }
}

export function createTimeFormatMenu(host: TimeFormatMenuHost): SystemItem {
  function choose(format: TimeFormat): void {
    if (format !== timeFormat()) {
      saveTimeFormatSetting(host.dataDir, format);
      setTimeFormat(format);
    }
    host.library.openSystem();
  }

  function detailOf(format: TimeFormat): string {
    const example = timeIn(format);
    if (format === timeFormat()) return t('Choix actuel · {detail}', { detail: example });
    return format === 'auto' ? t('Selon la langue de l’interface · {time}', { time: example }) : t('Exemple : {time}', { time: example });
  }

  function open(): void {
    host.library.openCustom(
      () => ({
        heading: t('Format de l’heure'),
        icon: 'clock',
        lead: t('Pour toutes les heures affichées : messages, parties, sauvegardes, horaire de la borne, horloge du DMD.'),
        sections: [],
        actions: [
          ...TIME_FORMATS.map((format) => ({ label: timeFormatName(format), detail: detailOf(format), run: () => choose(format) })),
          { label: t('Retour'), icon: 'back' as const, run: () => host.library.openSystem() },
        ],
        back: () => host.library.openSystem(),
      }),
      TIME_FORMATS.indexOf(timeFormat()),
    );
  }

  return {
    icon: 'clock',
    get label() {
      return t('Format de l’heure : {name}', { name: timeFormatName(timeFormat()) });
    },
    get detail() {
      return t('12 h ou 24 h, pour toutes les heures affichées · {time}', { time: formatTime(Date.now()) });
    },
    run: open,
  };
}
