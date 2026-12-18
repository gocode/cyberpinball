// Les écrans de l'avant-première du Catalogue, pour un créateur invité : saisir sa clé, voir le Catalogue
// avant l'ouverture, créer son compte de créateur (nom, conditions, clé d'accès, codes de récupération).
// La clé d'accès se crée d'abord au téléphone (une borne n'a ni clavier ni souris) : la borne montre un QR
// code, suit le téléphone, puis le joueur compare un nombre et valide. Windows Hello reste en second choix.
// On y entre par l'écran d'attente (catalogue-attente.ts) ; le réseau et l'état : creator-catalog.ts.
// Vocabulaire : publier, installer, jamais « partager ».
//
// Sans electron à l'exécution : les tests du cœur chargent ce module avec un service en mémoire.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { cleanCreatorName, cleanSupportLink, formatDate, t, tn, workFileCount, type CatalogWork, type PasskeyRegistration } from '@cyberpinball/core';
import type { CatalogRefusal, CreatorCatalog, PasskeyRequest, PhoneSignup, PhoneStep, RecoveryWay } from './creator-catalog';
import type { Action, Built, PromptOptions, Row, Section } from './library';
import type { MediaCard } from './library-medias';
import type { MedallionPosterView } from './community-menu';
import { qrRows } from './remote-qr';
import { createCreatorFilters } from './creator-filters-menu';
import { createCreatorSearch } from './creator-search-menu';

export interface CreatorCatalogMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    /** L'écran affiché est-il celui-ci ? Le QR code ne vit que pendant qu'on le regarde. */
    showing(build: () => Built): boolean;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
  };
  catalog: CreatorCatalog;
  /** Demande la clé d'accès à Windows (creator-passkey.ts). */
  passkey(request: PasskeyRequest): Promise<PasskeyRegistration | undefined>;
  /** Publier et installer une création (creator-work-menu.ts). */
  works?: {
    entries(back: () => void): Action[];
    openWork(work: CatalogWork, creator: string, back: () => void): void;
    cover(work: CatalogWork): MediaCard['thumb'];
    rating?(id: string): string | undefined;
    refreshRatings?(): void;
  };
  /** Redessine l'écran affiché, quel qu'il soit. */
  redraw(): void;
  /** Le joueur est occupé sur son téléphone : le mode attente ne doit pas recouvrir l'écran. */
  stayAwake?(): void;
  copy(text: string): void;
  /** Écrit les codes de ce compte dans un nouveau fichier du dossier Documents ; rend son chemin. */
  saveCodes(text: string, nom: string): string;
}

/** Rythme du suivi : le service accepte vingt relevés par minute. */
const FOLLOW_MS = 3500;
/** Le nombre vient d'apparaître : un appui parti pour l'écran d'avant ne doit pas créer le compte. */
const SETTLE_MS = 700;

type Flash = { text: string; detail?: string; tone: 'ok' | 'error' };

const REFUSED: Record<CatalogRefusal, () => string> = {
  who: () => t('Choisis d’abord ton pseudo en ligne'),
  pace: () => t('Cinq commentaires par heure : réessaie un peu plus tard'),
  offline: () => t('Service du Catalogue injoignable : réessaie dans un moment'),
  key: () => t('Clé inconnue : vérifie chaque groupe de 4 caractères'),
  revoked: () => t('Cette clé a été retirée : écris à l’équipe pour en recevoir une autre'),
  expired: () => t('Cette clé n’est plus valable : écris à l’équipe pour en recevoir une autre'),
  pcs: () => t('Cette clé est déjà utilisée sur tous les PC qu’elle permet'),
  name: () => t('Ce nom de créateur est déjà pris : choisis-en un autre'),
  account: () => t('Un compte de créateur existe déjà pour cette invitation'),
  passkey: () => t('Clé d’accès refusée par le service : recommence'),
  stale: () => t('Ce QR code n’est plus valable'),
  code: () => t('Code inconnu : vérifie chaque groupe de 4 caractères'),
  used: () => t('Ce code a déjà servi : prends-en un autre'),
  tries: () => t('Trop d’essais : réessaie dans une heure'),
  device: () => t('Publie depuis le PC où ton compte a été créé ou retrouvé'),
  full: () => t('Trop de créations en attente de contrôle : attends la réponse de l’équipe'),
  gone: () => t('Cette création n’existe plus'),
  image: () => t('Image refusée ou disparue du service : retire-la de la galerie, puis ajoute-la de nouveau (JPEG ou PNG)'),
  quota: () => t('Tu as atteint le nombre d’images que ton compte peut garder : retire des images de tes créations'),
  pack: () => t('Le service a refusé la liste des fichiers du pack, ou ton compte a atteint le nombre de packs qu’il peut garder : refais le pack, ou retire un pack déposé'),
  refused: () => t('Demande refusée par le service : recommence dans un moment'),
};

export function createCreatorCatalogMenu(host: CreatorCatalogMenuHost) {
  const { library, catalog } = host;
  let leave: () => void = () => undefined;
  let flash: Flash | undefined;
  /** Où revenir si la récupération est abandonnée ; « leave » reste la sortie du Catalogue. */
  let cancelRecovery: () => void = () => undefined;

  const flashSection = (): Section[] => (flash ? [{ rows: [{ text: flash.text, detail: flash.detail, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : 'alert' }] }] : []);
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);
  const filters = createCreatorFilters({ library });
  /** La recherche : titres, descriptions, créateurs, tables, noms de fichiers et noms des fichiers des packs (creator-search-menu.ts). */
  const search = host.works ? createCreatorSearch({ library, catalog, works: host.works }) : undefined;

  /** Écran d'attente d'une réponse : rien à y choisir. */
  function waiting(heading: string, text: string, detail: string): void {
    open(() => ({ heading, icon: 'star', sections: [{ rows: [{ text, detail, icon: 'clock' }] }], actions: [{ label: t('Patiente…'), tone: 'quiet', run: () => undefined }], back: () => undefined }));
  }

  // ---------- La clé d'invitation ----------

  function askKey(back: () => void): void {
    leave = back;
    flash = undefined;
    library.openPrompt(
      t('Le Catalogue des créateurs'),
      t('Ta clé d’invitation'),
      '',
      (typed) => {
        if (typed === undefined) return back();
        waiting(t('Le Catalogue des créateurs'), t('Vérification de ta clé…'), t('Elle ne quitte pas ta borne : seule son empreinte est comparée'));
        void catalog.activate(typed).then((r) => {
          if (r.ok) return open(buildHome);
          flash = { text: REFUSED[r.why](), tone: 'error' };
          open(buildRefused);
        });
      },
      t('Les premiers créateurs s’installent sur invitation, avant l’ouverture à tous.'),
      { code: true },
    );
  }

  function buildRefused(): Built {
    return {
      heading: t('Clé refusée'),
      icon: 'lock',
      subheading: t('Avant-première sur invitation'),
      sections: flashSection(),
      actions: [
        { label: t('Saisir ma clé à nouveau…'), icon: 'lock', tone: 'ok', run: () => askKey(leave) },
        { label: t('Récupérer mon compte de créateur…'), detail: t('Avec un code de récupération, ou la clé que l’équipe t’a rendue'), icon: 'refresh', run: () => askRecovery(leave) },
        { label: t('Retour'), icon: 'back', run: () => leave() },
      ],
      back: () => leave(),
    };
  }

  // ---------- Retrouver son compte ----------

  function askRecovery(back: () => void): void {
    leave = back;
    startRecovery(back);
  }

  function startRecovery(cancel: () => void): void {
    cancelRecovery = cancel;
    flash = undefined;
    // Arrêté avant la fin : la demande prête repart, ou les codes pas encore notés reviennent.
    const state = catalog.recovering() ? catalog.pending() : undefined;
    if (state === 'send') return resume();
    const codes = state === 'codes' ? catalog.pendingCodes() : undefined;
    if (codes) return open(() => buildCodes(codes));
    typeRecovery();
  }

  function typeRecovery(): void {
    library.openPrompt(
      t('Récupérer mon compte de créateur'),
      t('Un code de récupération, ou la clé reçue de l’équipe'),
      '',
      (typed) => {
        if (typed === undefined) return cancelRecovery();
        waiting(t('Récupérer mon compte de créateur'), t('Vérification…'), t('Le code ne quitte pas ta borne : seule son empreinte est comparée'));
        void catalog.recover(typed).then((r) => (r.ok ? open(() => buildFound(r.nom, r.way)) : notRecovered(r.why)));
      },
      t('Un de tes dix codes, ou la clé que Cyber Pinball t’a envoyée.'),
      { code: 'recovery' },
    );
  }

  /** Compte pas retrouvé : l'écran dit pourquoi, et permet de ressaisir. */
  function notRecovered(why: CatalogRefusal | 'windows'): void {
    flash =
      why === 'windows'
        ? { text: t('Compte pas retrouvé : Windows n’a pas confirmé'), detail: t('Windows Hello s’active dans Paramètres › Comptes › Options de connexion'), tone: 'error' }
        : { text: why === 'stale' ? t('La demande a expiré : saisis à nouveau ton code') : REFUSED[why](), detail: t('Plus de code ni de clé ? Écris à l’équipe : elle te rend ton compte'), tone: 'error' };
    open(() => ({
      heading: t('Récupérer mon compte de créateur'),
      icon: 'lock',
      sections: flashSection(),
      actions: [
        { label: t('Saisir à nouveau…'), icon: 'lock', tone: 'ok', run: () => startRecovery(cancelRecovery) },
        { label: t('Retour'), icon: 'back', run: () => cancelRecovery() },
      ],
      back: () => cancelRecovery(),
    }));
  }

  function buildFound(nom: string, way: RecoveryWay): Built {
    const back = () => cancelRecovery();
    return {
      heading: t('Compte retrouvé : {name}', { name: nom }),
      icon: 'account',
      subheading: t('Il lui faut une clé d’accès neuve'),
      sections: [
        {
          title: t('Ce qui change'),
          rows: [
            { text: t('L’ancienne clé d’accès ne l’ouvrira plus'), detail: t('Ton nom et tes créations restent les mêmes'), icon: 'lock' },
            way === 'code'
              ? { text: t('Ce code aura servi'), detail: t('Tes autres codes restent bons'), icon: 'check' }
              : { text: t('Dix codes de récupération neufs'), detail: t('Les anciens ne serviront plus'), icon: 'download' },
          ],
        },
      ],
      actions: [
        { label: t('Continuer avec mon téléphone'), detail: t('Un QR code à viser · aucun clavier, aucun mot de passe'), icon: 'phone', tone: 'ok', run: () => startRecoveryPhone() },
        { label: t('Utiliser Windows Hello sur ce PC'), detail: t('Visage, empreinte ou code PIN · le code PIN demande un clavier'), icon: 'monitor', run: () => recoverHere() },
        { label: t('Annuler'), icon: 'back', run: back },
      ],
      back,
    };
  }

  function startRecoveryPhone(): void {
    flash = undefined;
    waiting(t('Continue sur ton téléphone'), t('Préparation du QR code…'), t('Un instant'));
    void catalog.recoverPhone().then((r) => (r.ok ? followPhone(r.signup) : notRecovered(r.why)));
  }

  function recoverHere(): void {
    waiting(t('Récupérer mon compte de créateur'), t('Windows te demande de confirmer'), t('Visage, empreinte ou code PIN · la clé d’accès reste dans ce PC'));
    settle('', catalog.recoverAccount((request) => host.passkey(request)), true);
  }

  const recovered = (): Flash => ({ text: t('Ton compte de créateur est retrouvé'), tone: 'ok' });

  // ---------- L'accueil de l'invité ----------

  function openHome(back: () => void): void {
    leave = back;
    flash = undefined;
    // Catalogue ouvert à tous : pas d'invitation à montrer, on arrive sur les créations.
    if (!catalog.access() && catalog.open()) {
      open(buildPreview);
      void catalog.checkOpening().then(() => host.redraw());
      return;
    }
    // Codes pas encore notés (Cyber Pinball s'est arrêté avant) : ils reviennent d'abord.
    const codes = catalog.pending() === 'codes' ? catalog.pendingCodes() : undefined;
    if (codes) return open(() => buildCodes(codes));
    open(buildHome);
    // L'invitation et le sommaire se relisent en fond : révoquée, l'écran le dit.
    void catalog.refresh().then((r) => {
      if (!r.ok && r.why !== 'revoked') return;
      // Redessiné, pas rouvert : le joueur a pu passer à un autre écran. buildHome dit le retrait.
      host.redraw();
    });
  }

  function previewDetail(): string {
    const index = catalog.index();
    if (!index?.createurs.length) return t('Aucune création publiée pour l’instant');
    return `${tn(index.createurs.length, '{n} créateur', '{n} créateurs')} · ${index.oeuvres.length ? tn(index.oeuvres.length, '{n} création publiée', '{n} créations publiées') : t('aucune création pour l’instant')}`;
  }

  function keyPlace(): string {
    const place = catalog.keyPlace();
    return place === 'phone' ? t('Ta clé d’accès est dans ton téléphone') : place === 'pc' ? t('Sur ce PC, ta clé d’accès l’ouvre : visage, empreinte ou code PIN') : t('Ta clé d’accès l’ouvre, sans mot de passe');
  }

  function buildHome(): Built {
    const access = catalog.access();
    if (!access) {
      flash = { text: REFUSED.revoked(), tone: 'error' };
      return buildRefused();
    }
    const { invitation, compte, pc } = access;
    const late = invitation.expire <= Date.now();
    const rows: Row[] = compte
      ? [
          { text: t('Compte de créateur : {name}', { name: compte.nom }), detail: keyPlace(), tone: 'ok', badges: [t('Créé')], icon: 'account' },
          ...(catalog.ownAccount()?.here ? [] : [{ text: t('Publication depuis le PC de ton compte'), detail: t('Celui où tu l’as créé ou retrouvé'), icon: 'info' as const }]),
        ]
      : [
          { text: t('Invitation pour {name}', { name: invitation.nom }), detail: t('Signée par Cyber Pinball'), tone: late ? undefined : 'ok', badges: [late ? t('Périmée') : t('Valable')], icon: 'lock' },
          { text: late ? t('Valable jusqu’au {date}, date passée', { date: formatDate(invitation.expire) }) : t('Valable jusqu’au {date}', { date: formatDate(invitation.expire) }), detail: t('PC ouverts : {used} sur {n}', { used: pc, n: invitation.pc }), icon: 'clock' },
        ];
    const actions: Action[] = [
      ...(catalog.pending() === 'send'
        ? [{ label: t('Reprendre la création de mon compte'), detail: t('Le service n’a pas répondu : ta clé d’accès et tes codes sont prêts'), icon: 'refresh' as const, tone: 'ok' as const, run: resume }]
        : compte
        ? []
        : late
          ? [{ label: t('Créer mon compte de créateur…'), detail: t('Ton invitation est périmée : écris à l’équipe pour en recevoir une autre'), icon: 'account' as const, tone: 'quiet' as const, run: () => undefined }]
          : [{ label: t('Créer mon compte de créateur…'), detail: t('Avec ton téléphone, ou Windows Hello sur ce PC · aucun mot de passe'), icon: 'account' as const, tone: 'ok' as const, run: () => askName(invitation.nom) }]),
      ...(publisher()),
      ...(compte && catalog.ownAccount()?.here && catalog.pending() !== 'send'
        ? [{ label: t('Mon lien de soutien…'), detail: t('Facultatif : un lien https (don, boutique) montré dans les crédits, à côté de ton nom'), icon: 'link' as const, run: askSupport }]
        : []),
      { label: t('Voir le Catalogue en avant-première'), detail: previewDetail(), icon: 'tables', run: () => {
        open(buildPreview);
        host.works?.refreshRatings?.();
      } },
      { label: t('Ce que je peux publier'), detail: t('Tables, frontons, PuP-Packs, médias, DMD, POV, DOF : les fichiers restent chez toi'), icon: 'info', opens: false as const, run: () => open(buildWhat) },
      ...(compte && catalog.pending() !== 'send'
        ? [{ label: t('J’ai perdu ma clé d’accès…'), detail: t('Avec un code de récupération, ou la clé que l’équipe t’a rendue'), icon: 'refresh' as const, run: () => startRecovery(home(publisher().length + 2)) }]
        : []),
      { label: t('Retour'), icon: 'back', run: () => leave() },
    ];
    return {
      heading: t('Bienvenue dans le Catalogue, {name}', { name: compte?.nom ?? invitation.nom }),
      icon: 'star',
      subheading: t('Avant-première sur invitation'),
      lead: compte
        ? t('Ce PC voit le Catalogue avant tout le monde. Tes créations resteront visibles des seuls invités jusqu’à l’ouverture.')
        : t('Ta clé est valable : ce PC voit le Catalogue avant tout le monde. Crée ton compte de créateur pour y publier tes créations ; elles restent visibles des seuls invités jusqu’à l’ouverture.'),
      sections: [...flashSection(), { title: compte ? t('Ton compte') : t('Ta clé'), rows }],
      actions,
      back: () => leave(),
    };
  }

  const home = (focus: number) => () => open(buildHome, focus);

  /** Publier et suivre ses créations : seulement sur le PC où le compte a été créé ou retrouvé. */
  const publisher = (): Action[] => (catalog.ownAccount()?.here && catalog.pending() !== 'send' ? (host.works?.entries(home(0)) ?? []) : []);

  function buildPreview(): Built {
    const index = catalog.index();
    const actions: Action[] = [];
    const cards: MediaCard[] = [];
    const sections: Section[] = (index?.createurs ?? []).flatMap((c): Section[] => {
      const works = filters.visible(index!.oeuvres).filter((o) => o.createur === c.id);
      if (!works.length && filters.active()) return [];
      // Les créations en cartes, avec leur aperçu ; il ne reste en lignes que les créateurs qui n'en ont pas.
      if (works.length && host.works) {
        for (const o of works) {
          const at = actions.push({ label: o.titre, key: o.id, run: () => host.works!.openWork(o, c.nom, () => open(buildPreview, at)) }) - 1;
          cards.push({ action: at, group: c.nom, title: o.titre, thumb: host.works.cover(o), ...(o.fiche ? { facts: [t('Version {version}', { version: o.fiche.version }), tn(workFileCount(o.fiche), '{n} fichier', '{n} fichiers'), host.works.rating?.(o.id)].filter(Boolean).join(' · ') } : {}) });
        }
        return [];
      }
      return [{
        title: c.nom,
        rows: works.length ? works.map((o) => ({ text: o.titre, icon: 'tables' as const })) : [{ text: t('Aucune création publiée pour l’instant'), tone: 'quiet' as const }],
      }];
    });
    const all = index?.oeuvres ?? [];
    // Les catégories d'abord : on se repère par la sorte de fichier avant les autres critères.
    const shelf = all.length ? filters.shelf(all, actions.length, (build) => open(build), () => open(buildPreview)) : undefined;
    if (shelf) actions.push(...shelf.actions);
    if (all.length && search) actions.push({ label: t('Rechercher…'), detail: t('Un titre, un créateur, une table, un nom de fichier'), icon: 'search', run: () => search.ask(() => open(buildPreview)) });
    if (all.length) actions.push({ label: t('Filtrer…'), detail: filters.active() ? t('{n} sur {total}', { n: filters.visible(all).length, total: all.length }) : t('Simulateur, usage, langue, écrans, format, jeu VPS'), icon: 'filter', opens: false as const, run: () => open(() => filters.build(all, () => open(buildPreview))) });
    const toHome = (): void => (catalog.access() ? home(publisher().length)() : leave());
    actions.push({ label: t('Retour'), icon: 'back', run: toHome });
    return {
      heading: catalog.open() ? t('Le Catalogue') : t('Le Catalogue en avant-première'),
      icon: 'tables',
      subheading: filters.active() ? t('{n} sur {total}', { n: filters.visible(all).length, total: all.length }) : previewDetail(),
      lead: catalog.open() ? t('Ouvert à tous : les créations des créateurs, installables en un geste.') : t('Visible des seuls créateurs invités, jusqu’à l’ouverture.'),
      ...(cards.length ? { media: { cards } } : {}),
      sections: shelf && (sections.length || cards.length || filters.active()) ? [{ rows: shelf.rows }, ...sections, ...(!sections.length && !cards.length ? [{ rows: [{ text: t('Aucune création ne répond à ces filtres'), detail: t('Règle-les ou efface-les avec Filtrer…'), icon: 'filter' as const }] }] : [])] : sections.length || cards.length ? sections : filters.active() ? [{ rows: [{ text: t('Aucune création ne répond à ces filtres'), detail: t('Règle-les ou efface-les avec Filtrer…'), icon: 'filter' }] }] : [{ rows: [{ text: t('Le Catalogue se remplit'), detail: t('Les créateurs invités y apparaîtront dès que leur compte sera créé'), icon: 'clock' }] }],
      actions,
      back: toHome,
    };
  }

  /** Le lien de soutien du créateur : lu au service, puis saisi ; un champ vide l'ôte. */
  function askSupport(): void {
    flash = undefined;
    waiting(t('Mon lien de soutien'), t('Lecture de ton lien…'), t('Un instant'));
    void catalog.mySupport().then((r) => {
      if (!r.ok) {
        flash = { text: REFUSED[r.why](), tone: 'error' };
        return open(buildHome);
      }
      library.openPrompt(
        t('Mon lien de soutien'),
        t('Lien https (vide : pas de lien)'),
        r.lien ?? '',
        (typed) => {
          if (typed === undefined) return open(buildHome);
          const lien = typed.trim();
          if (lien && cleanSupportLink(lien) === undefined) {
            flash = { text: t('Lien refusé : une adresse https complète, sans identifiant, de 200 caractères au plus'), tone: 'error' };
            return open(buildHome);
          }
          waiting(t('Mon lien de soutien'), t('Enregistrement…'), t('Un instant'));
          void catalog.setSupport(lien || null).then((done) => {
            flash = done.ok ? { text: done.lien ? t('Lien enregistré : il rejoint les crédits à la prochaine publication du Catalogue') : t('Lien retiré'), tone: 'ok' } : { text: REFUSED[done.why](), tone: 'error' };
            open(buildHome);
          });
        },
        t('Montré dans la page des crédits, à côté de ton nom. Tu peux le retirer à tout moment.'),
      );
    });
  }

  function buildWhat(): Built {
    return {
      heading: t('Ce que je peux publier'),
      icon: 'info',
      subheading: t('Avant-première sur invitation'),
      sections: [
        {
          title: t('Ce qui entre au Catalogue'),
          rows: [
            { text: t('Tables, frontons, PuP-Packs, médias, DMD, POV, DOF'), detail: t('Une création complète, ou une seule partie pour la table d’un autre'), icon: 'tables' },
            { text: t('Les fichiers restent chez toi'), detail: t('Le Catalogue garde leur adresse et de quoi vérifier qu’ils n’ont pas changé'), icon: 'folder' },
          ],
        },
        {
          title: t('Ce qui n’y entre pas'),
          rows: [{ text: t('Ni ROM, ni programme, ni contenu payant'), detail: t('Ni le travail d’un autre sans son accord'), icon: 'alert' }],
        },
      ],
      actions: [{ label: t('Retour'), icon: 'back', run: home(catalog.access()?.compte ? publisher().length + 1 : 2) }],
      back: home(catalog.access()?.compte ? publisher().length + 1 : 2),
    };
  }

  // ---------- Le compte de créateur ----------

  function askName(proposed: string): void {
    flash = undefined;
    library.openPrompt(
      t('Créer mon compte de créateur'),
      t('Ton nom public de créateur'),
      proposed,
      (typed) => {
        if (typed === undefined) return open(buildHome);
        const nom = cleanCreatorName(typed);
        if (nom) return open(() => buildTerms(nom));
        flash = { text: t('Nom refusé : de 2 à 40 caractères, avec au moins une lettre ou un chiffre'), tone: 'error' };
        open(buildHome);
      },
      t('Celui de tes crédits : il accompagnera chacune de tes créations.'),
    );
  }

  function buildTerms(nom: string): Built {
    const back = () => askName(nom);
    return {
      heading: t('Avant de créer ton compte'),
      icon: 'account',
      subheading: t('Nom public : {name}', { name: nom }),
      sections: [
        {
          title: t('Tu confirmes'),
          rows: [
            { text: t('Être l’auteur de ce que tu publies, ou avoir son accord'), icon: 'check' },
            { text: t('Ne publier ni ROM, ni programme, ni contenu payant ou malveillant'), icon: 'alert' },
            { text: t('Autoriser Cyber Pinball à présenter tes créations'), detail: t('Et à relayer les parties que tu marques « Téléchargement autorisé »'), icon: 'tables' },
          ],
        },
        {
          title: t('Tu gardes'),
          rows: [
            { text: t('Tous tes droits sur tes créations'), icon: 'lock' },
            { text: t('La liberté de les retirer à tout moment'), detail: t('Les copies déjà installées restent chez les joueurs'), icon: 'back' },
          ],
        },
      ],
      actions: [
        { label: t('J’accepte : continuer avec mon téléphone'), detail: t('Un QR code à viser · aucun clavier, aucun mot de passe'), icon: 'phone', tone: 'ok', run: () => startPhone(nom) },
        { label: t('J’accepte : utiliser Windows Hello sur ce PC'), detail: t('Visage, empreinte ou code PIN · le code PIN demande un clavier'), icon: 'monitor', run: () => create(nom) },
        { label: t('Changer de nom'), icon: 'account', run: back },
        { label: t('Annuler'), icon: 'back', run: home(0) },
      ],
      back,
    };
  }

  // ---------- Avec le téléphone ----------

  function startPhone(nom: string): void {
    flash = undefined;
    waiting(t('Continue sur ton téléphone'), t('Préparation du QR code…'), t('Un instant'));
    void catalog.phoneStart(nom).then((r) => (r.ok ? followPhone(r.signup) : failed(nom, r.why)));
  }

  /** Compte pas créé : l'écran qui le dit, et permet de reprendre. */
  function failed(nom: string, why: CatalogRefusal): void {
    flash = { text: REFUSED[why](), tone: 'error' };
    if (why === 'name') return askNameAgain(nom);
    open(buildHome);
  }

  /** Un seul écran, qui suit le téléphone du QR code jusqu'au nombre à comparer. */
  function followPhone(signup: PhoneSignup): void {
    const back = Boolean(signup.reprise);
    /** Retrouvé avec un code : les autres restent bons, le téléphone n'en donne pas de neufs. */
    const withCodes = signup.reprise !== 'code';
    // Une récupération n'a pas forcément d'accueil où revenir : ce PC n'est peut-être pas encore invité.
    const exit = back ? () => cancelRecovery() : home(0);
    let step: PhoneStep | 'perime' = 'attente';
    let { until } = signup;
    let number = '';
    let opened = false;
    let changedAt = 0;
    let asked = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const ended = () => step === 'perime' || step === 'refus';
    const build = (): Built => buildPhone();

    function stop(): void {
      clearInterval(timer);
      timer = undefined;
    }
    /** L'écran est quitté : ce QR code ne doit plus servir. */
    function abandon(): void {
      stop();
      if (!ended()) void catalog.phoneCancel(signup);
    }
    const leaveTo = (next: () => void) => () => {
      abandon();
      flash = undefined;
      next();
    };

    function become(next: typeof step): void {
      step = next;
      opened ||= next === 'ouvert';
      changedAt = Date.now();
      if (ended()) stop();
      // Chaque étape a ses actions : le curseur repart de la première.
      open(build);
    }

    function watch(): void {
      stop();
      timer = setInterval(() => {
        if (!library.showing(build)) return abandon();
        host.stayAwake?.();
        if (Date.now() >= until) {
          abandon();
          return become('perime');
        }
        if (step === 'attente') host.redraw();
        if (Date.now() - asked < FOLLOW_MS) return;
        asked = Date.now();
        void catalog.phoneState(signup).then((r) => {
          // Réponse arrivée après la fin, ou après un autre choix du joueur.
          if (!timer || !library.showing(build)) return;
          if (!r.ok) return r.why === 'stale' || r.why === 'revoked' ? become('perime') : undefined;
          until = r.until;
          if (r.number) number = r.number;
          if (r.step === 'fini') return confirm();
          if (r.step !== step) become(r.step);
        });
      }, 1000);
      timer.unref?.();
    }

    function confirm(): void {
      stop();
      flash = undefined;
      if (back) waiting(t('Récupérer mon compte de créateur'), t('Récupération de ton compte…'), t('Ta nouvelle clé d’accès est dans ton téléphone'));
      else waiting(t('Créer mon compte de créateur'), t('Création de ton compte…'), t('Ta clé d’accès et tes codes sont dans ton téléphone'));
      void catalog.phoneConfirm(signup, number).then((r) => {
        if (r.ok) {
          flash = back ? recovered() : { text: t('Ton compte de créateur est créé'), tone: 'ok' };
          return open(buildHome);
        }
        if (r.why === 'stale') return become('perime');
        if (r.why !== 'offline') {
          void catalog.phoneCancel(signup);
          return back ? notRecovered(r.why) : failed(signup.nom, r.why);
        }
        flash = { text: REFUSED.offline(), detail: back ? t('Choisis « Oui, retrouver mon compte » pour réessayer') : t('Choisis « Oui, créer mon compte » pour réessayer'), tone: 'error' };
        become('gardes');
        watch();
      });
    }

    const restart = leaveTo(() => (back ? startRecoveryPhone() : startPhone(signup.nom)));
    const cancel: Action = { label: t('Annuler'), icon: 'back', run: leaveTo(exit) };
    const hello: Action = { label: t('Utiliser Windows Hello sur ce PC'), detail: t('Visage, empreinte ou code PIN · le code PIN demande un clavier'), icon: 'monitor', run: leaveTo(() => (back ? recoverHere() : create(signup.nom))) };
    const qr = qrRows(signup.url);

    function left(): string {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      return s >= 60 ? t('Valable encore {m} min {s} s, une seule fois.', { m: Math.floor(s / 60), s: String(s % 60).padStart(2, '0') }) : t('Valable encore {s} s, une seule fois.', { s });
    }

    function buildPhone(): Built {
      const screen = { heading: t('Continue sur ton téléphone'), icon: 'account' as const, subheading: t('Nom public : {name}', { name: signup.nom }), back: leaveTo(exit) };
      switch (step) {
        case 'attente':
          return {
            ...screen,
            remoteView: { phase: 'offer', qr, title: t('Vise ce code avec ton téléphone'), lines: [t('Ton téléphone crée ta clé d’accès, avec ton visage, ton empreinte ou son code.'), left()] },
            sections: [
              {
                title: t('Sur ton téléphone'),
                rows: [
                  { text: t('Crée ta clé d’accès'), detail: t('En Wi-Fi ou en réseau mobile, sans rien installer'), icon: 'lock' },
                  ...(withCodes ? [{ text: t('Garde tes dix codes de récupération'), detail: t('Ils te rendent ton compte si tu perds ton téléphone'), icon: 'download' as const }] : []),
                  { text: t('Compare le nombre avec celui de la borne'), detail: t('Puis valide ici, aux flippers'), icon: 'check' },
                ],
              },
            ],
            actions: [cancel, hello],
          };
        case 'gardes':
          return {
            ...screen,
            heading: t('Ton téléphone affiche-t-il ce nombre ?'),
            remoteView: { phase: 'pending', code: `${number.slice(0, 2)} ${number.slice(2)}`, title: t('Le même sur ton téléphone'), lines: [t('Il prouve que la clé d’accès vient bien de ton téléphone, et pas de celui d’un autre.')] },
            sections: [...flashSection(), { rows: [back ? { text: t('Rien n’a encore changé'), detail: t('Ta nouvelle clé d’accès remplace l’ancienne quand tu valides ici'), icon: 'info' } : { text: t('Rien n’est encore créé'), detail: t('Ton compte se crée quand tu valides ici'), icon: 'info' }] }],
            actions: [
              { label: back ? t('Oui, retrouver mon compte') : t('Oui, créer mon compte'), icon: 'check', tone: 'ok', run: () => (Date.now() - changedAt < SETTLE_MS ? undefined : confirm()) },
              { label: t('Non, recommencer'), detail: t('La clé d’accès reçue est oubliée, un nouveau QR code s’affiche'), icon: 'refresh', run: restart },
              cancel,
            ],
          };
        case 'perime':
        case 'refus':
          return {
            ...screen,
            remoteView: step === 'refus' ? { phase: 'off', title: t('Refusé sur le téléphone'), lines: [t('« Ce n’est pas moi » y a été choisi.')] } : { phase: 'off', title: t('Ce QR code n’est plus valable'), lines: [opened ? t('Ton téléphone n’a pas terminé à temps.') : t('Il dure cinq minutes.')] },
            sections: [{ rows: [back ? { text: t('Rien n’a changé'), detail: t('Un nouveau QR code suffit pour reprendre'), icon: 'info' } : { text: t('Rien n’a été créé'), detail: t('Ton nom est gardé : un nouveau QR code suffit pour reprendre'), icon: 'info' }] }],
            actions: [{ label: t('Afficher un nouveau QR code'), icon: 'refresh', tone: 'ok', run: restart }, hello, cancel],
          };
        default:
          return {
            ...screen,
            remoteView: { phase: 'paired', title: t('Ton téléphone a ouvert la page'), lines: [withCodes ? t('Crée ta clé d’accès, puis garde tes codes de récupération.') : t('Crée ta clé d’accès.'), t('La suite s’affiche ici toute seule.')] },
            sections: [
              {
                title: t('Où en est ton téléphone'),
                rows: [
                  { text: t('Page ouverte'), tone: 'ok', icon: 'check' },
                  ...(step === 'cle'
                    ? [
                        { text: t('Clé d’accès créée'), tone: 'ok' as const, icon: 'check' as const },
                        { text: t('Codes de récupération : à garder'), detail: t('Sur ton téléphone, touche « Je les ai gardés »'), icon: 'clock' as const },
                      ]
                    : [{ text: t('Clé d’accès : à créer'), detail: t('Sur ton téléphone, touche « Créer ma clé d’accès »'), icon: 'clock' as const }]),
                ],
              },
            ],
            actions: [cancel, { label: t('Recommencer avec un nouveau QR code'), detail: t('Si ce n’est pas ton téléphone, ou si la page s’est fermée'), icon: 'refresh', run: restart }],
          };
      }
    }

    become('attente');
    watch();
  }

  // ---------- Avec Windows Hello ----------

  function create(nom: string): void {
    waiting(t('Créer mon compte de créateur'), t('Windows te demande de confirmer'), t('Visage, empreinte ou code PIN · la clé d’accès reste dans ce PC'));
    settle(nom, catalog.createAccount(nom, (request) => host.passkey(request)));
  }

  /** Réponse jamais reçue : la même demande repart. */
  function resume(): void {
    const back = catalog.recovering();
    waiting(back ? t('Récupérer mon compte de créateur') : t('Créer mon compte de créateur'), t('Envoi au serveur…'), back ? t('Ta nouvelle clé d’accès est prête') : t('Ta clé d’accès et tes codes sont prêts'));
    settle(catalog.access()?.invitation.nom ?? '', catalog.resumeAccount(), back);
  }

  function settle(nom: string, result: ReturnType<CreatorCatalog['createAccount']>, back = false): void {
    void result.then((r) => {
      if (r.ok) {
        flash = back && !r.codes.length ? recovered() : undefined;
        return r.codes.length ? open(() => buildCodes(r.codes)) : open(buildHome);
      }
      if (back) return notRecovered(r.why === 'cancelled' ? 'windows' : r.why);
      if (r.why !== 'cancelled') return failed(nom, r.why);
      flash = { text: t('Compte pas créé : Windows n’a pas confirmé'), detail: t('Windows Hello s’active dans Paramètres › Comptes › Options de connexion'), tone: 'error' };
      open(buildHome);
    });
  }

  /** Nom déjà pris : l'écran le dit, et ramène à la saisie du nom. */
  function askNameAgain(nom: string): void {
    open(() => ({
      heading: t('Créer mon compte de créateur'),
      icon: 'account',
      sections: flashSection(),
      actions: [
        { label: t('Changer de nom'), icon: 'account', tone: 'ok', run: () => askName(nom) },
        { label: t('Retour'), icon: 'back', run: home(0) },
      ],
      back: home(0),
    }));
  }

  function buildCodes(codes: readonly string[]): Built {
    const text = [t('Cyber Pinball : codes de récupération de ton compte de créateur'), t('Chaque code sert une seule fois. Ne les montre à personne.'), '', ...codes].join('\r\n');
    const back = catalog.recovering();
    const done = () => {
      catalog.codesKept();
      flash = back ? recovered() : { text: t('Ton compte de créateur est créé'), tone: 'ok' };
      open(buildHome);
    };
    return {
      heading: t('Garde tes codes de récupération'),
      icon: 'lock',
      subheading: back ? t('Ton compte de créateur est retrouvé') : t('Ton compte de créateur est créé'),
      lead: t('Si tu perds ce PC, un de ces codes te rendra ton compte. Ils ne seront plus montrés : le service n’en garde que l’empreinte.'),
      sections: [...flashSection(), { title: t('Chaque code sert une seule fois'), rows: codes.map((code) => ({ text: code })) }],
      actions: [
        {
          label: t('Enregistrer dans Documents'),
          detail: t('Un fichier texte, à garder ailleurs que sur ce PC'),
          icon: 'download',
          tone: 'ok',
          run: () => {
            try {
              flash = { text: t('Codes enregistrés'), detail: host.saveCodes(text, catalog.access()?.compte?.nom ?? ''), tone: 'ok' };
            } catch (error) {
              flash = { text: t('Codes pas enregistrés : note-les'), detail: (error as Error).message, tone: 'error' };
            }
            open(() => buildCodes(codes), 2);
          },
        },
        { label: t('Copier les codes'), icon: 'layers', run: () => { host.copy(text); flash = { text: t('Codes copiés'), tone: 'ok' }; open(() => buildCodes(codes), 2); } },
        { label: t('Je les ai gardés'), icon: 'check', run: done },
      ],
      // Retour ne ferme pas cet écran : les codes ne reviennent pas.
      back: () => undefined,
    };
  }

  /** Ce que dit le médaillon du Catalogue dans la roue : ce que l'avant-première contient. */
  function summary(): string {
    return previewDetail();
  }

  /** L'affiche du médaillon Catalogue (même mise en page que celle des Collections, community.js). */
  function poster(): MedallionPosterView {
    const access = catalog.access();
    const compte = access?.compte;
    return {
      edition: catalog.open() && !access ? t('Ouvert à tous') : t('Avant-première'),
      label: t('Le rayon des créateurs'),
      title: t('CATALOGUE'),
      stats: previewDetail(),
      empty: false,
      eyebrow: catalog.open() && !access ? t('Ouvert à tous') : t('Invité à l’avant-première'),
      heading: compte ? t('Compte de créateur : {name}', { name: compte.nom }) : access ? t('Invitation pour {name}', { name: access.invitation.nom }) : t('Catalogue des créateurs'),
      tagline: t('Des tables, des disques et des images, faits par des créateurs.'),
      start: t('Valider'),
      open: t('Ouvrir le Catalogue'),
    };
  }

  return { askKey, askRecovery, openHome, summary, poster, invited: () => Boolean(catalog.access()) || catalog.open() };
}

export type CreatorCatalogMenu = ReturnType<typeof createCreatorCatalogMenu>;
