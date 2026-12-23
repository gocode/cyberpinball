// Les écrans du profil Enfant : « Restrictions de … » (choisies par le maître, depuis « Modifier un
// profil ») et le refus vu par l'enfant, avec « Ouvrir avec le PIN du profil principal » pour cette fois.

import { parentalTableKey, PARENTAL_TIMEOUTS, t, tn, type ChildFeature, type ChildNetwork, type ChildSettings } from '@cyberpinball/core';
import type { Action, Built } from './library';
import type { ChildPolicy } from './profile-child';

export interface ChildMenuHost {
  policy: ChildPolicy;
  library: { openCustom(build: () => Built, at?: number): void };
  /** Les collections de la borne, avec le nombre de leurs tables. */
  groups(): readonly { id: string; label: string; count: number }[];
  tables(): readonly { id: string; title: string }[];
  /** Le PIN du profil principal, demandé à qui joue ; `then` quand il est juste. */
  askMaster(then: () => void): void;
  /** « Qui joue ? », sans PIN : un chemin vers le choix du joueur reste toujours ouvert. */
  switchPlayer?(): void;
  changed(): void;
}

const NETWORKS: readonly ChildNetwork[] = ['none', 'friends', 'full'];
const networkLabel = (n: ChildNetwork): string => (n === 'none' ? t('Aucun') : n === 'friends' ? t('Amis seulement') : t('Complet'));
const yesNo = (on: boolean): string => (on ? t('Oui') : t('Non'));

export function createChildMenu(host: ChildMenuHost) {
  const { policy } = host;

  // ---------- Restrictions (le maître) ----------

  function openRestrictions(profileId: string, name: string, back: () => void, at?: number): void {
    const change = (patch: Partial<ChildSettings>, row: number) => {
      policy.save(profileId, { ...policy.read(profileId), ...patch });
      openRestrictions(profileId, name, back, row);
    };
    const toggle = (list: readonly string[], key: string): string[] => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
    host.library.openCustom(() => {
      const s = policy.read(profileId);
      const actions: Action[] = [
        {
          label: t('Tables'),
          detail: tn(s.collections.length + s.tables.length, '{n} permise (liste blanche)', '{n} permises (liste blanche)') + t(' · aucune autre n’apparaît'),
          icon: 'edit',
          opens: false, // liste des tables permises : données
          run: () => openTables(profileId, name, () => openRestrictions(profileId, name, back, 0)),
        },
        {
          label: t('Réseau'),
          detail: networkLabel(s.network),
          icon: 'account',
          run: () => change({ network: NETWORKS[(NETWORKS.indexOf(s.network) + 1) % NETWORKS.length]! }, 1),
        },
        { label: t('Juke-box'), detail: yesNo(s.jukebox), icon: 'play', run: () => change({ jukebox: !s.jukebox, ...(s.jukebox ? { youtube: false } : {}) }, 2) },
        s.jukebox
          ? { label: t('YouTube dans le Juke-box'), detail: yesNo(s.youtube), icon: 'play', run: () => change({ youtube: !s.youtube }, 3) }
          : { label: t('YouTube dans le Juke-box'), detail: t('Non : le Juke-box est fermé'), icon: 'lock', tone: 'quiet', run: () => undefined },
        { label: t('Applications'), detail: s.edge ? t('Edge, YouTube et les autres') : t('Aucune'), icon: 'edit', run: () => change({ edge: !s.edge }, 4) },
        {
          label: t('Éteindre la borne'),
          detail: s.shutdown ? t('Oui : après une confirmation · jamais quitter ni redémarrer') : t('Non : fermé pour ce profil'),
          icon: 'power',
          run: () => change({ shutdown: !s.shutdown }, 5),
        },
        {
          label: t('Délai du PIN « pour cette fois »'),
          detail: t('{minutes} min sans rien toucher', { minutes: s.idleMinutes }),
          icon: 'refresh',
          run: () => change({ idleMinutes: PARENTAL_TIMEOUTS[(PARENTAL_TIMEOUTS.indexOf(s.idleMinutes as 2) + 1) % PARENTAL_TIMEOUTS.length]! }, 6),
        },
        { label: t('Menu système'), detail: t('Toujours fermé pour un profil Enfant'), icon: 'lock', tone: 'quiet', run: () => undefined },
        { label: t('Retour'), icon: 'back', run: back },
      ];
      return {
        heading: t('Restrictions de {name}', { name }),
        icon: 'lock',
        lead: t('Pas de PIN pour un Enfant, pas de score publié en ligne. Une table hors liste n’apparaît nulle part.'),
        sections: [],
        actions,
        back,
      };
    }, at);
  }

  /** Collections puis tables permises : cocher ou décocher. */
  function openTables(profileId: string, name: string, back: () => void, at?: number): void {
    const flip = (kind: 'collections' | 'tables', key: string, row: number) => {
      const s = policy.read(profileId);
      const list = s[kind];
      policy.save(profileId, { ...s, [kind]: list.includes(key) ? list.filter((k) => k !== key) : [...list, key] });
      openTables(profileId, name, back, row);
    };
    host.library.openCustom(() => {
      const s = policy.read(profileId);
      const actions: Action[] = [];
      for (const g of host.groups()) {
        const key = g.id.toLowerCase();
        const row = actions.length;
        actions.push({
          label: g.label,
          detail: tn(g.count, '{n} table', '{n} tables') + (s.collections.includes(key) ? t(' · permise') : ''),
          icon: s.collections.includes(key) ? 'check' : undefined,
          key: `col-${g.id}`,
          run: () => flip('collections', key, row),
        });
      }
      for (const table of host.tables()) {
        const key = parentalTableKey(table.id);
        const row = actions.length;
        actions.push({
          label: table.title,
          detail: s.tables.includes(key) ? t('Permise') : t('Fermée'),
          icon: s.tables.includes(key) ? 'check' : undefined,
          key: `tab-${table.id}`,
          run: () => flip('tables', key, row),
        });
      }
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      return {
        heading: t('Tables permises à {name}', { name }),
        icon: 'lock',
        lead: t('Une collection permise donne toutes ses tables, celles qui s’y ajouteront plus tard comprises.'),
        sections: [],
        actions,
        back,
      };
    }, at);
  }

  // ---------- Refus (l'enfant) ----------

  /** Une fonction fermée : la raison, ce qui reste ouvert, le PIN du profil principal pour cette fois. */
  function openRefusal(feature: ChildFeature | 'system', title: string, back: () => void): void {
    host.library.openCustom(() => {
      const { reason, open, canAsk } = policy.refusal(feature);
      const actions: Action[] = [
        ...(canAsk
          ? [
              {
                label: t('Ouvrir avec le PIN du profil principal'),
                detail: t('Pour cette fois ; se referme au changement de joueur'),
                icon: 'unlock' as const,
                run: () =>
                  host.askMaster(() => {
                    policy.openOnce();
                    host.changed();
                    back();
                  }),
              },
            ]
          : []),
        ...(host.switchPlayer ? [{ label: t('Changer de joueur'), detail: t('Choisir un autre profil, sans PIN du profil principal'), icon: 'account' as const, run: () => host.switchPlayer!() }] : []),
        { label: t('Retour à la roue'), icon: 'back', run: back },
      ];
      return {
        guestOpen: true,
        heading: title,
        subheading: t('Fermée pour toi'),
        icon: 'lock',
        lead: reason,
        sections: [{ title: t('Ce qui reste ouvert'), rows: open.map((text) => ({ text, tone: 'ok' as const })) }],
        actions,
        back,
      };
    });
  }

  /** La rubrique fermée de la roue (Juke-box, Applications, Communauté) : même écran, titre de la rubrique. */
  function openFeatureRefusal(feature: ChildFeature, back: () => void): void {
    const title = feature === 'jukebox' ? t('Juke-box') : feature === 'edge' ? t('Applications') : feature === 'youtube' ? t('YouTube') : t('Communauté');
    openRefusal(feature, title, back);
  }

  return { openRestrictions, openRefusal, openFeatureRefusal };
}
