// « Profils et contrôle parental », dans « Ma borne » : les joueurs de la borne (créer, modifier,
// supprimer), le mode invité, ce qui se passe après le mode attente, le PIN du maître et le contrôle
// parental. Les écritures passent par les canaux du pont des profils (profiles-bridge.ts).
//
// Qui peut toucher à quoi, sans restriction d'accès à l'entrée (phase 3 : les rôles) : un profil à PIN
// ne se modifie qu'avec son PIN ou celui du maître, sauf par lui-même ; quand le maître a un PIN, les
// autres le donnent pour ajouter, supprimer ou toucher à un profil qui n'est pas le leur.

import { avatarHue, checkProfilePin, MAIN_PROFILE_ID, profileDir, suggestedInitials, t, PROFILE_NAME_MAX, type AvatarImage, type ProfileRefusal } from '@cyberpinball/core';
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
    openSystemEntry(group: 'borne'): void;
  };
  /** Ce que l'écran d'avatar demande en plus de la bibliothèque. */
  avatar: Pick<AvatarMenuHost, 'convert' | 'allowPreview' | 'browse'>;
  /** « Contrôle parental » (parental-menu.ts). */
  parental(): void;
  /** L'entrée « Mode invité » (guest-menu.ts). */
  guest(): void;
}

interface Draft {
  nom: string;
  type: 'adulte' | 'enfant';
  initiales?: string;
  pin?: string;
}

type Answer = { ok: true; id?: string } | { ok: false; reason: ProfileRefusal | 'active' };

function refusalText(reason: ProfileRefusal | 'active'): string {
  switch (reason) {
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

export function createProfileAdminMenu(host: ProfileAdminHost) {
  let flash: Row | undefined;
  onGesture(() => (flash = undefined));
  /** Le profil de l'écran « Modifier ». */
  let editing = MAIN_PROFILE_ID;
  let draft: Draft = { nom: '', type: 'adulte' };
  /** Où mènent le retour de la création et de la modification. */
  let exit: () => void = () => openHome();

  const state = () => host.bridge.view()!;
  const card = (id: string): ProfileCard | undefined => state().list.find((p) => p.id === id);
  const call = async (name: string, ...args: unknown[]): Promise<Answer> => (await host.bridge.channels[`profiles:${name}`]!(...args)) as Answer;

  /** L'écriture, puis le résultat en tête de l'écran `then`. */
  async function apply(name: string, args: unknown[], done: string, then: () => void): Promise<void> {
    const answer = await call(name, ...args);
    flash = answer.ok ? { text: done, tone: 'ok' } : { text: refusalText(answer.reason), tone: 'error' };
    then();
  }

  const wrong = (checked: 'incorrect' | 'wait') => (checked === 'wait' ? t('Trop d’essais. Réessaie dans une minute.') : t('PIN incorrect.'));

  /** Demande le PIN qui protège `target` (ou le droit d'ajouter), puis `then`. */
  function guard(target: string | undefined, then: () => void): void {
    const active = state().active;
    const master = card(MAIN_PROFILE_ID)!;
    if (active === MAIN_PROFILE_ID || (target !== undefined && target === active)) return then();
    const wanted = master.hasPin ? master : target !== undefined && card(target)?.hasPin ? card(target)! : undefined;
    if (!wanted) return then();
    // Un profil qui a son PIN accepte le sien ou celui du maître.
    const asked = target !== undefined && card(target)?.hasPin ? card(target)! : wanted;
    host.pin.ask({
      title: asked.id === MAIN_PROFILE_ID ? t('PIN du maître') : t('PIN de {name}', { name: profileName(asked) }),
      avatar: asked.avatar,
      cancelLabel: t('annuler'),
      submit: async (pin) => {
        const checked = await checkProfilePin(host.dataDir, asked.id, pin);
        if (checked !== 'ok') return wrong(checked);
        then();
        return undefined;
      },
    });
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
      run: () => guard(p.id, () => openEdit(p.id)),
    }));
    const profiles: Row[] = view.list.map((p, i) => ({
      text: profileName(p),
      detail: [p.initiales, p.hasPin ? t('protégé par un PIN') : undefined, p.id === view.active ? t('joue en ce moment') : undefined].filter(Boolean).join(' · '),
      avatar: p.avatar,
      badges: [profileTypeLabel(p)],
      action: i,
      pick: true,
    }));
    actions.push(
      { label: t('Ajouter un profil'), detail: t('Reprend l’apparence de la borne, démarre au niveau 1'), icon: 'plus', run: () => guard(undefined, () => openCreate(() => openHome())) },
      { label: t('Mode invité'), detail: t('Jouer sans rien garder'), icon: 'guest', run: () => host.guest() },
      {
        label: t('Après le mode attente'),
        detail: view.askAfterAttract ? t('Redemander « Qui joue ? »') : t('Garder le dernier joueur'),
        icon: 'refresh',
        key: 'ask-after-attract',
        run: () => void call('ask-after-attract', !view.askAfterAttract).then(() => openHome()),
      },
      {
        label: t('PIN du maître'),
        detail: master.hasPin ? t('Choisi ; il ouvre aussi chaque profil') : t('Aucun : ouvre tout profil, une fois choisi'),
        icon: 'unlock',
        key: 'master-pin',
        run: () => guard(undefined, () => pinScreen(MAIN_PROFILE_ID, () => openHome())),
      },
      { label: t('Contrôle parental'), detail: t('Tables et fonctions réservées, PIN parental'), icon: 'lock', run: () => host.parental() },
      { label: t('Retour'), icon: 'back', run: () => host.library.openSystemEntry('borne') },
    );
    return {
      heading: t('Profils et contrôle parental'),
      icon: 'lock',
      lead: t('Chaque joueur a sa roue, ses scores et son niveau.'),
      sections: [...(flash ? [{ rows: [flash] }] : []), { title: t('Les joueurs de la borne'), rows: profiles }],
      actions,
      back: () => host.library.openSystemEntry('borne'),
    };
  }

  // ---------- PIN d'un profil ----------

  function pinScreen(id: string, back: () => void): void {
    const p = card(id);
    if (!p) return back();
    const choose = () =>
      newPin(id === MAIN_PROFILE_ID ? t('Nouveau PIN du maître') : t('Nouveau PIN de {name}', { name: profileName(p) }), (pin) => void apply('pin', [id, pin], t('PIN enregistré.'), back));
    if (!p.hasPin) return choose();
    host.library.openCustom(() => ({
      heading: id === MAIN_PROFILE_ID ? t('PIN du maître') : t('PIN de {name}', { name: profileName(p) }),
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
        ? { label: t('Type'), detail: t('Maître : le profil principal le reste'), icon: 'account', tone: 'quiet', run: () => undefined }
        : { label: t('Type'), detail: profileTypeLabel(p), icon: 'account', run: () => void apply('type', [id, p.type === 'enfant' ? 'adulte' : 'enfant'], p.type === 'enfant' ? t('Profil Adulte.') : t('Profil Enfant : sans PIN.'), here) },
      p.type === 'enfant'
        ? { label: t('PIN'), detail: t('Indisponible : jamais pour un profil Enfant'), icon: 'lock', tone: 'quiet', run: () => undefined }
        : { label: t('PIN'), detail: p.hasPin ? t('Choisi') : t('Facultatif'), icon: 'lock', run: () => pinScreen(id, here) },
      main
        ? { label: t('Supprimer ce profil'), detail: t('Indisponible : le profil principal ne se supprime pas'), icon: 'trash', tone: 'quiet', run: () => undefined }
        : active
          ? { label: t('Supprimer ce profil'), detail: t('Indisponible : c’est le profil qui joue'), icon: 'trash', tone: 'quiet', run: () => undefined }
          : { label: t('Supprimer ce profil'), detail: t('Ses scores restent dans les tables, sous ses initiales'), icon: 'trash', run: () => guard(undefined, () => confirmDelete(id)) },
      { label: t('Retour'), icon: 'back', run: exit },
    ];
    return {
      heading: profileName(p),
      icon: 'account',
      avatar: p.avatar,
      subheading: profileTypeLabel(p),
      sections: flash ? [{ rows: [flash] }] : [],
      actions,
      back: exit,
    };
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
    draft = { nom: '', type: 'adulte' };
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
      {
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

  return { open: () => openHome(), create: openCreate };
}
