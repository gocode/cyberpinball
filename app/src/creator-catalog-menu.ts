// Les écrans de l'avant-première du Catalogue, pour un créateur invité : saisir sa clé, voir le Catalogue
// avant l'ouverture, créer son compte de créateur (nom, conditions, clé d'accès, codes de récupération).
// On y entre par l'écran d'attente (catalogue-attente.ts) ; le réseau et l'état : creator-catalog.ts.
// Vocabulaire : publier, installer, jamais « partager ».
//
// Sans electron à l'exécution : les tests du cœur chargent ce module avec un service en mémoire.

import { cleanCreatorName, formatDate, t, tn, type PasskeyRegistration } from '@cyberpinball/core';
import type { CatalogRefusal, CreatorCatalog, PasskeyRequest } from './creator-catalog';
import type { Action, Built, PromptOptions, Row, Section } from './library';

export interface CreatorCatalogMenuHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
  };
  catalog: CreatorCatalog;
  /** Demande la clé d'accès à Windows (creator-passkey.ts). */
  passkey(request: PasskeyRequest): Promise<PasskeyRegistration | undefined>;
  /** Redessine l'écran affiché, quel qu'il soit. */
  redraw(): void;
  copy(text: string): void;
  /** Écrit les codes de ce compte dans un nouveau fichier du dossier Documents ; rend son chemin. */
  saveCodes(text: string, nom: string): string;
}

type Flash = { text: string; detail?: string; tone: 'ok' | 'error' };

const REFUSED: Record<CatalogRefusal, () => string> = {
  offline: () => t('Service du Catalogue injoignable : réessaie dans un moment'),
  key: () => t('Clé inconnue : vérifie chaque groupe de 4 caractères'),
  revoked: () => t('Cette clé a été retirée : écris à l’équipe pour en recevoir une autre'),
  expired: () => t('Cette clé n’est plus valable : écris à l’équipe pour en recevoir une autre'),
  pcs: () => t('Cette clé est déjà utilisée sur tous les PC qu’elle permet'),
  name: () => t('Ce nom de créateur est déjà pris : choisis-en un autre'),
  account: () => t('Un compte de créateur existe déjà pour cette invitation'),
  passkey: () => t('Clé d’accès refusée par le service : recommence'),
  refused: () => t('Demande refusée par le service : recommence dans un moment'),
};

export function createCreatorCatalogMenu(host: CreatorCatalogMenuHost) {
  const { library, catalog } = host;
  let leave: () => void = () => undefined;
  let flash: Flash | undefined;

  const flashSection = (): Section[] => (flash ? [{ rows: [{ text: flash.text, detail: flash.detail, tone: flash.tone, icon: flash.tone === 'ok' ? 'check' : 'alert' }] }] : []);
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);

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
        { label: t('Retour'), icon: 'back', run: () => leave() },
      ],
      back: () => leave(),
    };
  }

  // ---------- L'accueil de l'invité ----------

  function openHome(back: () => void): void {
    leave = back;
    flash = undefined;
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
          { text: t('Compte de créateur : {name}', { name: compte.nom }), detail: t('Sur ce PC, ta clé d’accès l’ouvre : visage, empreinte ou code PIN'), tone: 'ok', badges: [t('Créé')], icon: 'account' },
          { text: t('Reste à prouver que c’est bien toi'), detail: t('L’équipe te contacte là où elle t’a écrit, avant ta première publication'), icon: 'message' },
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
          : [{ label: t('Créer mon compte de créateur…'), detail: t('Ta clé d’accès : Windows Hello (visage, empreinte ou code PIN) · aucun mot de passe'), icon: 'account' as const, tone: 'ok' as const, run: () => askName(invitation.nom) }]),
      { label: t('Voir le Catalogue en avant-première'), detail: previewDetail(), icon: 'tables', run: () => open(buildPreview) },
      { label: t('Ce que je peux publier'), detail: t('Tables, frontons, PuP-Packs, médias, DMD : les fichiers restent chez toi'), icon: 'info', run: () => open(buildWhat) },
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

  function buildPreview(): Built {
    const index = catalog.index();
    const sections: Section[] = (index?.createurs ?? []).map((c) => {
      const works = index!.oeuvres.filter((o) => o.createur === c.id);
      return { title: c.nom, rows: works.length ? works.map((o) => ({ text: o.titre, icon: 'tables' as const })) : [{ text: t('Aucune création publiée pour l’instant'), tone: 'quiet' as const }] };
    });
    return {
      heading: t('Le Catalogue en avant-première'),
      icon: 'tables',
      subheading: previewDetail(),
      lead: t('Visible des seuls créateurs invités, jusqu’à l’ouverture.'),
      sections: sections.length ? sections : [{ rows: [{ text: t('Le Catalogue se remplit'), detail: t('Les créateurs invités y apparaîtront dès que leur compte sera créé'), icon: 'clock' }] }],
      actions: [{ label: t('Retour'), icon: 'back', run: home(0) }],
      back: home(0),
    };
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
            { text: t('Tables, frontons, PuP-Packs, médias, DMD'), detail: t('Une création complète, ou une seule partie pour la table d’un autre'), icon: 'tables' },
            { text: t('Les fichiers restent chez toi'), detail: t('Le Catalogue garde leur adresse et de quoi vérifier qu’ils n’ont pas changé'), icon: 'folder' },
          ],
        },
        {
          title: t('Ce qui n’y entre pas'),
          rows: [{ text: t('Ni ROM, ni programme, ni contenu payant'), detail: t('Ni le travail d’un autre sans son accord'), icon: 'alert' }],
        },
      ],
      actions: [{ label: t('Retour'), icon: 'back', run: home(catalog.access()?.compte ? 1 : 2) }],
      back: home(catalog.access()?.compte ? 1 : 2),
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
        if (nom) return open(() => buildTerms(nom), 1);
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
        { label: t('J’accepte : créer ma clé d’accès'), detail: t('Windows te demande ton visage, ton empreinte ou ton code PIN'), icon: 'unlock', tone: 'ok', run: () => create(nom) },
        { label: t('Changer de nom'), icon: 'account', run: back },
        { label: t('Annuler'), icon: 'back', run: home(0) },
      ],
      back,
    };
  }

  function create(nom: string): void {
    waiting(t('Créer mon compte de créateur'), t('Windows te demande de confirmer'), t('Visage, empreinte ou code PIN · la clé d’accès reste dans ce PC'));
    settle(nom, catalog.createAccount(nom, (request) => host.passkey(request)));
  }

  /** Réponse jamais reçue : la même demande repart. */
  function resume(): void {
    waiting(t('Créer mon compte de créateur'), t('Envoi au serveur…'), t('Ta clé d’accès et tes codes sont prêts'));
    settle(catalog.access()?.invitation.nom ?? '', catalog.resumeAccount());
  }

  function settle(nom: string, result: ReturnType<CreatorCatalog['createAccount']>): void {
    void result.then((r) => {
      if (r.ok) {
        flash = undefined;
        return open(() => buildCodes(r.codes));
      }
      flash = r.why === 'cancelled' ? { text: t('Compte pas créé : Windows n’a pas confirmé'), detail: t('Windows Hello s’active dans Paramètres › Comptes › Options de connexion'), tone: 'error' } : { text: REFUSED[r.why](), tone: 'error' };
      if (r.why === 'name') return askNameAgain(nom);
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
    const done = () => {
      catalog.codesKept();
      flash = { text: t('Ton compte de créateur est créé'), tone: 'ok' };
      open(buildHome);
    };
    return {
      heading: t('Garde tes codes de récupération'),
      icon: 'lock',
      subheading: t('Ton compte de créateur est créé'),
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

  return { askKey, openHome, invited: () => Boolean(catalog.access()) };
}

export type CreatorCatalogMenu = ReturnType<typeof createCreatorCatalogMenu>;
