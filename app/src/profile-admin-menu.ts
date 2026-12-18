// « Profils de la borne », dans « Communauté » (près de « Mon profil », 10/12/2026) : les joueurs de la borne (créer, modifier,
// mettre en ligne, supprimer, changer de profil), le mode invité, ce qui se passe après le mode attente, le PIN du profil
// principal et le contrôle parental (qui garde aussi sa porte dans « Ma borne »). Les écritures passent par les canaux du pont des profils (profiles-bridge.ts).
//
// Qui peut toucher à quoi, sans restriction d'accès à l'entrée (phase 3 : les rôles) : un profil à PIN
// ne se modifie qu'avec son PIN ou celui du maître, sauf par lui-même ; quand le maître a un PIN, les
// autres le donnent pour ajouter, supprimer ou toucher à un profil qui n'est pas le leur.

import { type CreateMode, avatarHue, mayChooseMasterPin, mayWriteProfile, MAIN_PROFILE_ID, PERMISSION_OF, type ProfileWrite, profileDir, suggestedInitials, t, PROFILE_NAME_MAX, type AvatarImage, type OnlineRefusal, type ProfileRefusal } from '@cyberpinball/core';
import { createAvatarMenu, type AvatarMenuHost } from './avatar-menu';
import type { Action, Built, Row } from './library';
import type { PinEntry } from './pin-entry';
import { profileName, profileTypeLabel } from './profile-picker';
import type { ProfileCard, ProfilesBridge } from './profiles-bridge';
import { onGesture } from './gesture-flash';

export interface ProfileAdminHost {
  dataDir: string;
  bridge: ProfilesBridge;
  pin: PinEntry;
  library: AvatarMenuHost['library'] & {
    openCustom(build: () => Built, at?: number): void;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
    };
  /** Ce que l'écran d'avatar demande en plus de la bibliothèque. */
  avatar: Pick<AvatarMenuHost, 'convert' | 'allowPreview' | 'browse'>;
  /** « Contrôle parental » (parental-menu.ts). */
  parental(): void;
  /** « Retour » : Communauté, ou la roue si cette porte ne s'ouvre pas (jamais une impasse). */
  leave(): void;
  /** Le joueur actif est le profil principal : lui seul crée, supprime, change un rôle ou met en ligne (profile-rights.ts, vérifié aussi côté processus principal). */
  isMain(): boolean;
  /** « Changer de profil » : « Qui joue ? ». */
  switchPlayer(): void;
  /** L'entrée « Mode invité » (guest-menu.ts). */
  guest(): void;
  /** Les restrictions d'un profil Enfant (profile-child-menu.ts). */
  restrictions(profileId: string, name: string, back: () => void): void;
}

interface Draft {
  nom: string;
  type: 'adulte' | 'enfant';
  initiales?: string;
  pin?: string;
}

type Refusal = ProfileRefusal | OnlineRefusal | 'active' | 'busy';
type Answer = { ok: true; id?: string } | { ok: false; reason: Refusal };

function refusalText(reason: Refusal): string {
  switch (reason) {
    case 'network':
      return t('Ce profil Enfant a « Réseau : aucun » : change-le dans Restrictions, puis mets-le en ligne.');
    case 'busy':
      return t('Impossible pour l’instant : termine ce qui est en cours.');
    case 'name':
      return t('Le nom doit faire de 1 à {n} caractères.', { n: PROFILE_NAME_MAX });
    case 'name-taken':
      return t('Un profil porte déjà ce nom.');
    case 'initials':
      return t('Les initiales sont trois lettres.');
    case 'avatar':
      return t('Cette image ne peut pas servir d’avatar.');
    case 'active':
      return t('Impossible : c’est le profil qui joue.');
    default:
      return t('Impossible pour ce profil.');
  }
}

/** Pourquoi une entrée est grisée pour qui n'est pas le profil principal. */
const reservedText = (): string => t('Réservé au profil principal');
const notAllowedText = (): string => t('Le profil principal ne l’a pas autorisé');
/** Une icône par autorisation : l'état (Oui ou Non) se lit en dessous, et deux entrées d'un menu n'ont jamais la même icône. */
const PERMIT_ICONS = { enLigne: 'network', identite: 'frame', pin: 'unlock' } as const;

const greyAction = (a: Action, detail: string): Action => ({ label: a.label, detail, icon: a.icon, tone: 'quiet', run: () => undefined, ...(a.key ? { key: a.key } : {}) });

/** Les entrées de l'écran « Modifier » et ce qu'elles écrivent : la règle du pont (mayWriteProfile) décide seule de ce qui est grisé. */
const WRITE_OF_LABEL = (): Map<string, ProfileWrite | 'restrictions'> =>
  new Map<string, ProfileWrite | 'restrictions'>([
    [t('Avatar'), 'avatar'],
    [t('Nom'), 'rename'],
    [t('Initiales'), 'initials'],
    [t('Type'), 'type'],
    [t('Restrictions'), 'restrictions'],
    [t('PIN'), 'pin'],
    [t('Mettre hors ligne'), 'offline'],
    [t('Remettre en ligne'), 'online'],
    [t('Mettre en ligne'), 'online'],
    [t('Supprimer ce profil'), 'delete'],
  ]);

export function createProfileAdminMenu(host: ProfileAdminHost) {
  let flash: Row | undefined;
  onGesture(() => (flash = undefined));
  /** Le profil de l'écran « Modifier ». */
  let editing = MAIN_PROFILE_ID;
  let draft: Draft = { nom: '', type: 'adulte' };
  /** Où mènent le retour de la création et de la modification. */
  let exit: () => void = () => openHome();

  const state = () => host.bridge.view()!;
  /** Ce que le joueur actif peut créer (la même règle que le pont : profileCreateMode). */
  const createMode = (): CreateMode => state().createMode;
  const card = (id: string): ProfileCard | undefined => state().list.find((p) => p.id === id);
  /** La même règle que le pont (profiles-bridge.ts) : ce que le joueur actif peut écrire, sur ce profil. */
  const may = (write: ProfileWrite, target?: string): boolean => {
    const view = state();
    const acting = view.list.find((c) => c.id === view.active);
    if (write === 'create') return view.createMode !== 'none';
    return mayWriteProfile(host.isMain() ? 'maitre' : 'adulte', write, view.active, target, acting?.permits);
  };
  /** Pourquoi une écriture est refusée au joueur actif : sa propre autorisation retirée, ou le profil principal seul. */
  const whyNot = (write: ProfileWrite, target?: string): string | undefined =>
    may(write, target) ? undefined : PERMISSION_OF[write] && target === state().active ? notAllowedText() : reservedText();
  const call = async (name: string, ...args: unknown[]): Promise<Answer> => (await host.bridge.channels[`profiles:${name}`]!(...args)) as Answer;

  /** L'écriture, puis le résultat en tête de l'écran `then`. */
  async function apply(name: string, args: unknown[], done: string, then: () => void): Promise<void> {
    const answer = await call(name, ...args);
    flash = answer.ok ? { text: done, tone: 'ok' } : { text: refusalText(answer.reason), tone: 'error' };
    then();
  }

  /** Un nouveau PIN, saisi deux fois. */
  function newPin(title: string, done: (pin: string) => void): void {
    host.pin.ask({
      title,
      cancelLabel: t('annuler'),
      submit: async (first) => {
        host.pin.ask({
          title: t('Confirme le PIN'),
          cancelLabel: t('annuler'),
          submit: async (second) => {
            if (second !== first) return t('Les deux PIN diffèrent. Retour : recommencer.');
            done(second);
            return undefined;
          },
        });
        return undefined;
      },
    });
  }

  // ---------- Les profils de la borne ----------

  function openHome(at?: number): void {
    exit = () => openHome();
    host.library.openCustom(buildHome, at);
  }

  function buildHome(): Built {
    const view = state();
    const master = card(MAIN_PROFILE_ID)!;
    const actions: Action[] = view.list.map((p) => ({
      label: profileName(p),
      key: `profil-${p.id}`,
      opens: false, // une ligne par profil : donnée
      run: () => openEdit(p.id),
    }));
    const profiles: Row[] = view.list.map((p, i) => ({
      text: profileName(p),
      detail: [p.initiales, p.hasPin ? t('protégé par un PIN') : undefined, p.id === view.active ? t('joue en ce moment') : undefined].filter(Boolean).join(' · '),
      avatar: p.avatar,
      badges: [profileTypeLabel(p)],
      action: i,
      pick: true,
    }));
    const addProfile: Action = { label: t('Ajouter un profil'), detail: t('Reprend l’apparence de la borne, démarre au niveau 1'), icon: 'plus', opens: false /* formulaire de création : un geste, pas un réglage */, run: () => openCreate(() => openHome()) };
    actions.push(
      { label: t('Changer de profil'), detail: t('Retour à « Qui joue ? »'), icon: 'account', key: 'switch-player', run: () => host.switchPlayer() },
      addProfile,
      { label: t('Mode invité'), detail: t('Jouer sans rien garder'), icon: 'guest', run: () => host.guest() },
      {
        label: t('Création de profils par les autres'),
        detail: view.othersMayCreate ? t('Oui : un profil Enfant, sans le profil principal') : t('Non : le PIN du profil principal est demandé'),
        icon: 'friend-add',
        key: 'others-create',
        run: () => void call('creation', !view.othersMayCreate).then(() => openHome()),
      },
      {
        label: t('Après le mode attente'),
        detail: view.askAfterAttract ? t('Redemander « Qui joue ? »') : t('Garder le dernier joueur'),
        icon: 'refresh',
        key: 'ask-after-attract',
        run: () => void call('ask-after-attract', !view.askAfterAttract).then(() => openHome()),
      },
      { label: t('PIN du profil principal et contrôle parental'), detail: master.hasPin ? t('PIN choisi ; tables et fonctions réservées') : t('Aucun PIN : à choisir pour protéger la borne'), icon: 'lock', key: 'master-pin', run: () => host.parental() },
      { label: t('Retour'), icon: 'back', run: () => host.leave() },
    );
    // Grisé pour qui n'a pas le droit, par la règle du pont : l'écran ne peut pas diverger de ce que le pont accepte.
    const homeWrite = new Map<string, string | undefined>([
      [addProfile.label, whyNot('create')],
      [t('Après le mode attente'), whyNot('ask-after-attract')],
      [t('Création de profils par les autres'), whyNot('creation')],
      [t('PIN du profil principal et contrôle parental'), mayChooseMasterPin(host.isMain() ? 'maitre' : 'adulte') ? undefined : reservedText()],
    ]);
    for (let i = 0; i < actions.length; i++) {
      const why = homeWrite.get(actions[i]!.label);
      if (why) actions[i] = greyAction(actions[i]!, why);
    }
    return {
      heading: t('Profils de la borne'),
      icon: 'account',
      lead: t('Chaque joueur a sa roue, ses scores et son niveau.'),
      sections: [...(flash ? [{ rows: [flash] }] : []), { title: t('Les joueurs de la borne'), rows: profiles }],
      actions,
      back: () => host.leave(),
    };
  }

  // ---------- PIN d'un profil ----------

  function pinScreen(id: string, back: () => void): void {
    const p = card(id);
    if (!p) return back();
    const choose = () =>
      newPin(id === MAIN_PROFILE_ID ? t('Nouveau PIN du profil principal') : t('Nouveau PIN de {name}', { name: profileName(p) }), (pin) => void apply('pin', [id, pin], t('PIN enregistré.'), back));
    if (!p.hasPin) return choose();
    host.library.openCustom(() => ({
      heading: id === MAIN_PROFILE_ID ? t('PIN du profil principal') : t('PIN de {name}', { name: profileName(p) }),
      icon: 'lock',
      avatar: p.avatar,
      sections: [{ rows: [{ text: t('Un PIN protège ce profil.'), tone: 'info' }] }],
      actions: [
        { label: t('Changer le PIN'), icon: 'edit', run: choose },
        { label: t('Retirer le PIN'), detail: t('Le profil s’ouvre alors sans rien demander'), icon: 'unlock', run: () => void apply('pin', [id], t('PIN retiré.'), back) },
        { label: t('Retour'), icon: 'back', run: back },
      ],
      back,
    }));
  }

  // ---------- Modifier ----------

  function openEdit(id: string, at?: number): void {
    editing = id;
    host.library.openCustom(buildEdit, at);
  }

  function buildEdit(): Built {
    const p = card(editing);
    if (!p) return { heading: t('Profil'), icon: 'account', sections: [], actions: [{ label: t('Retour'), icon: 'back', run: exit }], back: exit };
    const id = p.id;
    const main = id === MAIN_PROFILE_ID;
    const here = () => openEdit(id);
    const active = state().active === id;
    const actions: Action[] = [
      { label: t('Avatar'), detail: t('Une image, ou une couleur et son initiale'), icon: 'avatar', run: () => avatarMenu(id).open(here) },
      {
        label: t('Nom'),
        detail: profileName(p),
        icon: 'edit',
        run: () =>
          host.library.openPrompt(t('Nom du profil'), t('Nom'), p.nom, (value) => (value === undefined ? here() : void apply('rename', [id, value], t('Nom enregistré.'), here)), t('Montré sur « Qui joue ? », les scores et aux amis')),
      },
      {
        label: t('Initiales'),
        detail: p.initiales ?? suggestedInitials(profileName(p)),
        icon: 'keyboard',
        run: () =>
          host.library.openPrompt(t('Initiales'), t('Trois lettres'), p.initiales ?? '', (value) => (value === undefined ? here() : void apply('initials', [id, value], t('Initiales enregistrées.'), here)), t('Écrites dans les tables qui les demandent')),
      },
      main
        ? { label: t('Type'), detail: t('Principal : ce profil le reste'), icon: 'account', tone: 'quiet', run: () => undefined }
        : { label: t('Type'), detail: profileTypeLabel(p), icon: 'account', run: () => void apply('type', [id, p.type === 'enfant' ? 'adulte' : 'enfant'], p.type === 'enfant' ? t('Profil Adulte.') : t('Profil Enfant : sans PIN.'), here) },
      ...(p.type === 'enfant' && !main ? [{ label: t('Restrictions'), detail: t('Tables permises, réseau, Juke-box, applications'), icon: 'sliders' as const, run: () => host.restrictions(id, profileName(p), here) }] : []),
      main
        ? { label: t('PIN'), detail: p.hasPin ? t('Le PIN du profil principal : choisi') : t('Le PIN du profil principal : à choisir'), icon: 'lock', run: () => host.parental() }
        : p.type === 'enfant'
        ? { label: t('PIN'), detail: t('Indisponible : jamais pour un profil Enfant'), icon: 'lock', tone: 'quiet', run: () => undefined }
        : { label: t('PIN'), detail: p.hasPin ? t('Choisi') : t('Facultatif'), icon: 'lock', run: () => pinScreen(id, here) },
      main
        ? { label: t('Identité en ligne'), detail: t('Celle de la borne : le profil principal la garde'), icon: 'globe', tone: 'quiet', run: () => undefined }
        : p.online
        ? { label: t('Mettre hors ligne'), detail: t('En ligne : sa clé, ses amis et son niveau sont à lui. Rien ne s’efface'), icon: 'globe', key: 'offline', run: () => confirmOffline(id) }
        : p.identity
        ? { label: t('Remettre en ligne'), detail: t('Hors ligne : sa clé, ses amis et son niveau sont gardés'), icon: 'globe', key: 'online', run: () => void apply('online', [id], t('Profil de nouveau en ligne : il retrouve son identité.'), () => openEdit(id)) }
        : { label: t('Mettre en ligne'), detail: t('Hors ligne : ne se connecte à rien. Une identité à lui, niveau 0'), icon: 'globe', key: 'online', run: () => confirmOnline(id) },
      main
        ? { label: t('Supprimer ce profil'), detail: t('Indisponible : le profil principal ne se supprime pas'), icon: 'trash', tone: 'quiet', run: () => undefined }
        : active
          ? { label: t('Supprimer ce profil'), detail: t('Indisponible : c’est le profil qui joue'), icon: 'trash', tone: 'quiet', run: () => undefined }
          : { label: t('Supprimer ce profil'), detail: t('Ses scores restent dans les tables, sous ses initiales'), icon: 'trash', run: () => confirmDelete(id) },
      { label: t('Retour'), icon: 'back', run: exit },
    ];
    // Le profil principal règle ce que chaque profil créé peut faire de lui-même ; lui seul crée, supprime et change un type.
    // Un autre profil ne fait que ce qui lui est autorisé, et seulement pour lui-même.
    const writes = WRITE_OF_LABEL();
    const denied = (a: Action): string | undefined => {
      const write = writes.get(a.label);
      if (a.tone === 'quiet' || !write) return undefined;
      if (write === 'restrictions') return host.isMain() ? undefined : reservedText();
      return whyNot(write, id);
    };
    const permit = (key: 'enLigne' | 'identite' | 'pin', label: string): Action => ({
      label,
      detail: p.permits[key] ? t('Oui') : t('Non'),
      icon: PERMIT_ICONS[key],
      run: () => void apply('permit', [id, key, !p.permits[key]], p.permits[key] ? t('Retiré.') : t('Autorisé.'), here),
    });
    const shown: Action[] = host.isMain()
      ? main
        ? actions
        : [
            ...actions.slice(0, -1),
            permit('enLigne', t('Peut se mettre en ligne ou hors ligne lui-même')),
            permit('identite', t('Peut changer son nom et son portrait')),
            // Un Enfant n'a jamais de PIN : régler un Oui n'aurait aucun effet.
            p.type === 'enfant'
              ? { label: t('Peut choisir son propre PIN'), detail: t('Jamais pour un profil Enfant'), icon: PERMIT_ICONS.pin, tone: 'quiet' as const, run: () => undefined }
              : permit('pin', t('Peut choisir son propre PIN')),
            ...actions.slice(-1),
          ]
      : actions.map((a) => {
          const why = denied(a);
          return why ? greyAction(a, why) : a;
        });
    return {
      heading: profileName(p),
      icon: 'account',
      avatar: p.avatar,
      subheading: profileTypeLabel(p),
      sections: flash ? [{ rows: [flash] }] : [],
      actions: shown,
      back: exit,
    };
  }

  /** Hors ligne : le réseau s'arrête, rien ne s'efface ; le remettre en ligne rend la même identité. */
  function confirmOffline(id: string, back?: () => void): void {
    const p = card(id)!;
    const cancel = back ?? (() => openEdit(id));
    host.library.openCustom(
      () => ({
        heading: t('Mettre {name} hors ligne ?', { name: profileName(p) }),
        icon: 'account',
        avatar: p.avatar,
        sections: [
          {
            rows: [
              { text: t('Le réseau ne part plus pour ce profil : ni connexion, ni amis en ligne, ni messages, ni classements.'), tone: 'info' },
              { text: t('Rien ne s’efface : sa clé, ses amis et son niveau sont gardés. Le remettre en ligne lui rend la même identité.'), tone: 'info' },
            ],
          },
        ],
        actions: [
          { label: t('Mettre hors ligne'), icon: 'check', tone: 'ok', run: () => void apply('offline', [id], t('Profil hors ligne : son identité est gardée.'), cancel) },
          { label: t('Annuler'), icon: 'back', run: cancel },
        ],
        back: cancel,
      }),
      1,
    );
  }

  function confirmOnline(id: string, back?: () => void): void {
    const p = card(id)!;
    const cancel = back ?? (() => openEdit(id));
    host.library.openCustom(
      () => ({
        heading: t('Mettre {name} en ligne ?', { name: profileName(p) }),
        icon: 'account',
        avatar: p.avatar,
        sections: [
          {
            rows: [
              { text: t('Ce profil reçoit sa propre identité : ses amis, ses messages, son niveau et ses classements sont à lui, à part de ceux des autres joueurs de la borne.'), tone: 'info' },
              { text: t('Il part de zéro : aucune partie passée de la borne ne compte pour lui.'), tone: 'info' },
              ...(p.type === 'enfant' ? [{ text: t('Son réglage « Réseau » dans Restrictions décide de ce qu’il peut ouvrir.'), tone: 'info' as const }] : []),
            ],
          },
        ],
        actions: [
          { label: t('Mettre en ligne'), icon: 'check', tone: 'ok', run: () => void apply('online', [id], t('Profil en ligne : il a sa propre identité.'), cancel) },
          { label: t('Annuler'), icon: 'back', run: cancel },
        ],
        back: cancel,
      }),
      1,
    );
  }

  function confirmDelete(id: string): void {
    const p = card(id)!;
    const cancel = () => openEdit(id);
    host.library.openCustom(
      () => ({
        heading: t('Supprimer le profil de {name} ?', { name: profileName(p) }),
        icon: 'alert',
        avatar: p.avatar,
        sections: [{ rows: [{ text: t('Sa roue, ses favoris et son niveau partent à la corbeille de la borne.'), detail: t('Ses scores restent dans les tables, sous ses initiales'), tone: 'warning' }] }],
        actions: [
          { label: t('Supprimer'), icon: 'trash', tone: 'warning', run: () => void apply('delete', [id], t('Profil supprimé.'), () => openHome()) },
          { label: t('Annuler'), icon: 'back', run: cancel },
        ],
        back: cancel,
      }),
      1,
    );
  }

  /** L'écran d'avatar du profil (avatar-menu.ts), avec ses propres images de travail. Un seul par profil : il écoute les gestes. */
  const avatarMenus = new Map<string, ReturnType<typeof createAvatarMenu>>();
  function avatarMenu(id: string) {
    let menu = avatarMenus.get(id);
    if (menu) return menu;
    const view = () => card(id)!.avatar;
    menu = createAvatarMenu({
      library: host.library,
      ...host.avatar,
      dataDir: profileDir(host.dataDir, id),
      net: {
        state: () => ({ key: { publicKey: id }, name: profileName(card(id)!), ...(view().src ? { avatar: id } : {}) }),
        setAvatar: (image: AvatarImage | undefined) => {
          if (image) void call('avatar', id, { image: image.bytes });
        },
        avatarFile: () => undefined,
      },
      local: {
        view,
        // Une couleur de plus à chaque appui, loin de la précédente.
        nextColour: () => void call('avatar', id, { hue: (view().src ? avatarHue(id) : view().hue + 47) % 360 }),
      },
    });
    avatarMenus.set(id, menu);
    return menu;
  }

  // ---------- Créer ----------

  function openCreate(from: () => void): void {
    exit = from;
    // Sans le principal (réglage « Création de profils par les autres »), le profil créé est toujours un Enfant.
    draft = { nom: '', type: createMode() === 'child' ? 'enfant' : 'adulte' };
    host.library.openCustom(buildCreate, 0);
  }

  const showCreate = () => host.library.openCustom(buildCreate);

  async function create(): Promise<void> {
    const answer = await call('create', draft);
    if (!answer.ok) {
      flash = { text: refusalText(answer.reason), tone: 'error' };
      return showCreate();
    }
    flash = { text: t('Profil créé : choisis son avatar.'), tone: 'ok' };
    openEdit(answer.id!, 0);
  }

  function buildCreate(): Built {
    const child = draft.type === 'enfant';
    const actions: Action[] = [
      {
        label: t('Nom'),
        detail: draft.nom || t('À choisir'),
        icon: 'edit',
        run: () =>
          host.library.openPrompt(t('Nom du profil'), t('Nom'), draft.nom, (value) => {
            if (value !== undefined) draft.nom = value.trim();
            showCreate();
          }),
      },
      createMode() === 'child'
        ? { label: t('Type'), detail: t('Enfant : seul le profil principal choisit un autre type'), icon: 'account', tone: 'quiet', run: () => undefined }
        : {
        label: t('Type'),
        detail: child ? t('Enfant') : t('Adulte'),
        icon: 'account',
        key: 'type',
        run: () => {
          draft.type = child ? 'adulte' : 'enfant';
          if (draft.type === 'enfant') delete draft.pin;
          showCreate();
        },
      },
      {
        label: t('Initiales'),
        detail: draft.initiales ?? (draft.nom ? suggestedInitials(draft.nom) : t('D’après le nom')),
        icon: 'keyboard',
        run: () =>
          host.library.openPrompt(t('Initiales'), t('Trois lettres'), draft.initiales ?? '', (value) => {
            if (value !== undefined) draft.initiales = value.trim() || undefined;
            showCreate();
          }),
      },
      child
        ? { label: t('PIN'), detail: t('Indisponible : jamais pour un profil Enfant'), icon: 'lock', tone: 'quiet', run: () => undefined }
        : {
            label: t('PIN'),
            detail: draft.pin ? t('Choisi · Valider : le retirer') : t('Facultatif'),
            icon: 'lock',
            key: 'pin',
            run: () => {
              if (draft.pin) {
                delete draft.pin;
                return showCreate();
              }
              newPin(t('PIN du nouveau profil'), (pin) => {
                draft.pin = pin;
                showCreate();
              });
            },
          },
      draft.nom
        ? { label: t('Créer le profil'), icon: 'check', tone: 'ok', run: () => void create() }
        : { label: t('Créer le profil'), detail: t('Indisponible : choisis d’abord un nom'), icon: 'check', tone: 'quiet', run: () => undefined },
      { label: t('Retour'), icon: 'back', run: exit },
    ];
    return {
      heading: t('Ajouter un profil'),
      icon: 'plus',
      lead: t('Reprend l’apparence de la borne, démarre au niveau 1'),
      sections: flash ? [{ rows: [flash] }] : [],
      actions,
      back: exit,
    };
  }

  /**
   * « Mon profil » (Communauté) : ce que le profil qui joue règle lui-même, sans le PIN du principal. Rien pour le profil
   * principal (ses réglages sont ceux de la borne : pseudo et avatar en ligne, PIN du contrôle parental), ni pour l'Invité.
   * Ce que le principal n'a pas autorisé est grisé, avec la même mention que la fiche du profil ; le pont le refuse de toute façon.
   */
  function personal(kind: 'name' | 'avatar' | 'pin' | 'online', back: () => void): { detail: string; tone?: 'quiet'; opens?: false; run: () => void } | undefined {
    const view = host.bridge.view();
    const p = view?.list.find((c) => c.id === view.active);
    if (!p || p.id === MAIN_PROFILE_ID) return undefined;
    const needed = kind === 'online' ? 'enLigne' : kind === 'pin' ? 'pin' : 'identite';
    const none = (detail: string) => ({ detail, tone: 'quiet' as const, run: () => undefined });
    if (!p.permits[needed]) return none(notAllowedText());
    const id = p.id;
    switch (kind) {
      case 'name':
        return {
          detail: profileName(p),
          opens: false, // invite de saisie du pseudo : un geste
          run: () => host.library.openPrompt(t('Mon pseudo'), t('Pseudo'), p.nom, (value) => (value === undefined ? back() : void apply('rename', [id, value], t('Nom enregistré.'), back)), t('Il sert aussi de pseudo en ligne, si ton profil est en ligne.')),
        };
      case 'avatar':
        return { detail: t('Une image, ou une couleur et son initiale'), run: () => avatarMenu(id).open(back) };
      case 'pin':
        if (p.type === 'enfant') return none(t('Indisponible : jamais pour un profil Enfant'));
        return { detail: p.hasPin ? t('Choisi') : t('Facultatif'), run: () => pinScreen(id, back) };
      default:
        return {
          detail: p.online ? t('En ligne : sa clé, ses amis et son niveau sont à lui') : t('Hors ligne : ne se connecte à rien'),
          run: () =>
            p.online
              ? confirmOffline(id, back)
              : p.identity
                ? void apply('online', [id], t('Profil de nouveau en ligne : il retrouve son identité.'), back)
                : confirmOnline(id, back),
        };
    }
  }

  return { open: () => openHome(), create: openCreate, personal };
}
