// Écran d'attente du Catalogue (10/12/2026) : le Catalogue des créateurs n'est pas encore ouvert ; les
// premiers créateurs s'y installent, sur invitation. La nouveauté « Le Catalogue des créateurs » (badge PRÉ-OUVERTURE) mène ici par « Essayer » :
// ce qui arrive, « Me prévenir à l'ouverture » (le souhait est gardé dans <données>\catalogue.json ;
// la version qui ouvrira le Catalogue le lit et prévient la borne), et pour un créateur, comment
// demander son accès. Le portail des créateurs n'a pas encore d'adresse : la demande passe par
// Retours et propositions, lus par l'équipe. Vocabulaire : publier, installer, jamais « partager ».

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as path from 'node:path';
import * as fs from 'node:fs';
import { t, writeFileAtomic } from '@cyberpinball/core';
import type { Action, Built } from './library';

export const CATALOGUE_FILE = 'catalogue.json';

/** Ce que la borne garde du Catalogue avant son ouverture. */
export interface CatalogueWaitState {
  /** Prévenir cette borne le jour de l'ouverture ; la date du souhait (AAAA-MM-JJ). */
  notify?: { since: string };
}

export function loadCatalogueWait(file: string): CatalogueWaitState {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { notify?: { since?: unknown } };
    return typeof raw.notify?.since === 'string' ? { notify: { since: raw.notify.since } } : {};
  } catch {
    return {};
  }
}

export interface CatalogueWaitHost {
  dataDir: string;
  library: { openCustom(build: () => Built, at?: number): void };
  /** Retours et propositions est là sur cette borne (lu à chaque ouverture). */
  writeToTeam(): boolean;
  /** Ouvre Retours et propositions, pour écrire à l'équipe ; son « Retour » appelle `back`. */
  openTeam(back: () => void): void;
  /** L'avant-première des créateurs invités (creator-catalog-menu.ts) : ce PC déjà ouvert y va tout droit. */
  preview?: { invited(): boolean; openHome(back: () => void): void; askKey(back: () => void): void; askRecovery(back: () => void): void };
  now?: () => Date;
  log?(line: string): void;
}

export interface CatalogueWait {
  /** L'écran ; son « Retour » appelle `back`. */
  open(back: () => void): void;
  /** La borne a demandé à être prévenue à l'ouverture. */
  notifyWanted(): boolean;
}

export function createCatalogueWait(host: CatalogueWaitHost): CatalogueWait {
  const file = path.join(host.dataDir, CATALOGUE_FILE);
  let state = loadCatalogueWait(file);
  let leave: () => void = () => undefined;

  function save(): void {
    try {
      writeFileAtomic(file, `${JSON.stringify(state, null, 2)}\n`);
    } catch (error) {
      host.log?.(`Catalogue : souhait non enregistré (${String(error)}).`); // i18n-ignore : journal
    }
  }

  function toggleNotify(): void {
    if (state.notify) state = {};
    else state = { notify: { since: (host.now?.() ?? new Date()).toISOString().slice(0, 10) } };
    save();
    host.library.openCustom(buildHome, 0);
  }

  function buildHome(): Built {
    const actions: Action[] = [
      state.notify
        ? { label: t('Tu seras prévenu à l’ouverture'), detail: t('Une notification sur la borne le jour où le Catalogue ouvre · Valider pour ne plus être prévenu'), icon: 'check', tone: 'ok', run: toggleNotify }
        : { label: t('Me prévenir à l’ouverture'), detail: t('Une notification sur la borne le jour où le Catalogue ouvre'), icon: 'bell', run: toggleNotify },
      { label: t('Tu es créateur ? Demande ton accès'), detail: t('Tables, PuP-Packs, médias : les premiers créateurs s’installent sur invitation'), icon: 'account', opens: false as const, run: () => host.library.openCustom(buildCreator, 0) },
      ...(host.preview ? [{ label: t('J’ai une clé d’invitation…'), detail: t('Donnée par Cyber Pinball aux créateurs qui préparent l’ouverture'), icon: 'lock' as const, tone: 'ok' as const, run: () => host.preview!.askKey(() => (host.preview!.invited() ? leave() : host.library.openCustom(buildHome, 2))) }] : []),
      ...(host.preview ? [{ label: t('Récupérer mon compte de créateur…'), detail: t('Avec un code de récupération, ou la clé que l’équipe t’a rendue'), icon: 'refresh' as const, run: () => host.preview!.askRecovery(() => (host.preview!.invited() ? leave() : host.library.openCustom(buildHome, 3))) }] : []),
      { label: t('Retour'), icon: 'back', run: () => leave() },
    ];
    return {
      heading: t('Le Catalogue des créateurs'),
      icon: 'star',
      subheading: t('Bientôt : en pré-ouverture'),
      lead: t('Les créateurs y publieront eux-mêmes leurs tables, PuP-Packs et médias, prêts à installer en un geste. Les premiers s’installent en ce moment.'),
      sections: [
        {
          title: t('Ce qui arrive'),
          rows: [
            { text: t('Les créations, publiées par leurs auteurs'), detail: t('Leur nom, leurs aperçus, et chaque fichier vérifié avant d’être installé'), icon: 'tables' },
            { text: t('Une partie pour une table que tu as déjà'), detail: t('Le fronton ou le PuP-Pack de l’auteur, sur la bonne version de ta table'), icon: 'table-add' },
            { text: t('Réagir et remercier les créateurs'), detail: t('Réactions, commentaires, et leur lien de soutien quand ils en ont un'), icon: 'thumb-up' },
          ],
        },
      ],
      actions,
      back: () => leave(),
    };
  }

  function buildCreator(): Built {
    const home = () => host.library.openCustom(buildHome, 1);
    const actions: Action[] = [
      host.writeToTeam()
        ? { label: t('Écrire à l’équipe'), detail: t('Retours et propositions : dis ce que tu crées et où le trouver'), icon: 'message', tone: 'ok', opens: false as const, run: () => host.openTeam(() => host.library.openCustom(buildCreator, 0)) }
        : { label: t('Écrire à l’équipe'), detail: t('Retours et propositions est indisponible sur cette borne'), icon: 'message', tone: 'quiet', run: () => undefined },
      { label: t('Retour'), icon: 'back', run: home },
    ];
    return {
      heading: t('Tu es créateur ?'),
      icon: 'account',
      subheading: t('Le Catalogue des créateurs · pré-ouverture'),
      lead: t('Avant l’ouverture, quelques créateurs y publient leurs créations, sur invitation. Écris-nous ce que tu crées : on te répond avec ta clé d’accès.'),
      sections: [
        {
          title: t('Ce que tu garderas'),
          rows: [
            { text: t('Tes fichiers restent chez toi'), detail: t('Le Catalogue garde leur adresse et de quoi vérifier qu’ils n’ont pas changé'), icon: 'folder' },
            { text: t('Tu choisis ce qui s’installe'), detail: t('Partie par partie : téléchargement automatique, ou depuis ta page'), icon: 'check' },
          ],
        },
      ],
      actions,
      back: home,
    };
  }

  return {
    open(back) {
      if (host.preview?.invited()) return host.preview.openHome(back);
      leave = back;
      state = loadCatalogueWait(file);
      host.library.openCustom(buildHome, 0);
    },
    notifyWanted: () => Boolean(state.notify),
  };
}
