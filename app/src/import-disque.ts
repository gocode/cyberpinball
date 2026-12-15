// Annonce du disque avant l'analyse d'une installation reprise (importdisque.ts, @cyberpinball/core) :
// lignes de « Depuis une autre installation », tant que des tables sont cochées. Estimation dite
// « environ » ; le plan d'ajout, après l'analyse, garde le calcul exact (import-space-menu.ts).

import { formatSize, IMPORT_SPACE_MARGIN, t, tn, type ImportDiskEstimate } from '@cyberpinball/core';
import type { Row } from './library-types';

export function importDiskRows(e: ImportDiskEstimate): Row[] {
  if (e.sameDisk) {
    return [
      {
        text: t('Même disque que Cyber Pinball ({disk}) : liens physiques NTFS, presque aucune place en plus', { disk: e.to }),
        detail: t('Environ {size} repris pour {tables} sans les dupliquer. Les petits fichiers que VPX, PinMAME ou le PuP-Pack réécrivent (.pup, .ini, .cfg, scripts…) restent copiés : le plan d’ajout en donne la place exacte.', { size: formatSize(e.total), tables: tn(e.tables, '{n} table', '{n} tables') }),
        tone: 'ok',
        icon: 'check',
      },
    ];
  }
  if (e.noLinks) {
    const after = e.free === undefined ? t('Place libre inconnue sur {to}', { to: e.to }) : t('{to} passera d’environ {free} libres à {after}', { to: e.to, free: formatSize(e.free), after: formatSize(e.after ?? 0) });
    return [
      {
        text: t('Même disque que Cyber Pinball ({disk}), mais ce disque ne permet pas les liens physiques : les fichiers seront dupliqués, environ {size}', { disk: e.to, size: formatSize(e.need) }),
        detail: [
          e.partial ? t('Estimation en cours : le chiffre complet remplacera celui-ci dès que la mesure sera finie') : undefined,
          after,
          e.short ? t('Il faut aussi garder {margin} libres pour Windows : libère de la place sur {to}, ou coche moins de tables.', { margin: formatSize(IMPORT_SPACE_MARGIN), to: e.to }) : undefined,
          t('Les liens physiques demandent un disque NTFS (exFAT, FAT32 et certains dossiers réseau n’en ont pas). Le plan d’ajout donne la place exacte.'),
        ]
          .filter(Boolean)
          .join(' · '),
        tone: e.short ? 'error' : 'warning',
      },
    ];
  }
  const after =
    e.free === undefined
      ? t('Place libre inconnue sur {to}', { to: e.to })
      : t('{to} passera d’environ {free} libres à {after}', { to: e.to, free: formatSize(e.free), after: formatSize(e.after ?? 0) });
  return [
    {
      text: t('Autre disque que Cyber Pinball ({from}, {to}) : les fichiers seront dupliqués, environ {size}', { from: e.from, to: e.to, size: formatSize(e.need) }),
      detail: [
        e.partial ? t('Estimation en cours : le chiffre complet remplacera celui-ci dès que la mesure sera finie') : undefined,
        after,
        e.short ? t('Il faut aussi garder {margin} libres pour Windows : libère de la place sur {to}, ou coche moins de tables.', { margin: formatSize(IMPORT_SPACE_MARGIN), to: e.to }) : undefined,
        e.destNoLinks
          ? t('{to} ne permet pas les liens physiques (exFAT, FAT32 ou dossier réseau) : la copie est inévitable. Le plan d’ajout donne la place exacte.', { to: e.to })
          : t('Pour éviter la copie : Cyber Pinball installé sur {from} (dossier choisi à l’installation, ou /D= pour une installation silencieuse) lierait ces tables sans les dupliquer. Le plan d’ajout donne la place exacte.', { from: e.from }),
      ]
        .filter(Boolean)
        .join(' · '),
      tone: e.short ? 'error' : 'warning',
    },
  ];
}

/** Une ligne pour l'action « Reprendre les tables cochées », sous les yeux au moment de valider. */
export function importDiskSummary(e: ImportDiskEstimate): string {
  return e.partial ? t('Estimation en cours… {line}', { line: summaryLine(e) }) : summaryLine(e);
}

function summaryLine(e: ImportDiskEstimate): string {
  if (e.sameDisk) return t('Même disque : liens physiques, presque aucune place en plus');
  if (e.noLinks) return t('Même disque sans liens physiques : environ {size} dupliqués sur {to}', { size: formatSize(e.need), to: e.to });
  return e.free === undefined
    ? t('Autre disque : environ {size} dupliqués sur {to}', { size: formatSize(e.need), to: e.to })
    : t('Autre disque : environ {size} dupliqués, {to} passera de {free} libres à {after}', { size: formatSize(e.need), to: e.to, free: formatSize(e.free), after: formatSize(e.after ?? 0) });
}
