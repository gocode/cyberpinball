// « Tables de Pinball FX » et « Tables de Pinball FX Midnight » (Ajouter une table) : où est le jeu,
// et le choix de son dossier à la main (11/12/2026), comme pour Pinball FX3 (pinballfx3-folder-ui.ts) :
// une copie hors de sa boutique (Epic, déplacée, sur un autre disque) que les parties lancent par son
// exécutable. Le dossier choisi est vérifié (pinballfx-folder.ts), gardé dans le dossier des données,
// et passe avant la boutique. Aucune copie n'est refusée ; le dossier que Steam a installé lui-même
// reste lancé par Steam. Sans dossier choisi, rien ne change. Branché dans library.ts (buildZen), une
// instance par jeu.

import {
  adminWarningFor,
  checkPinballFxFolder,
  isSteamOwnPinballFx,
  PINBALLFX_GAME,
  pinballFxFolderProblemReason,
  pinballFxFolderProblemText,
  t,
  writePinballFxFolder,
  type PinballFxFolderCheck,
  type ZenUnrealGame,
} from '@cyberpinball/core';
import * as path from 'node:path';
import type { Action, Row } from './library-types';
import { onGesture } from './gesture-flash';
import type { ZenSetup } from './pinballfx-install';

export interface PinballFxFolderUiHost {
  dataDir(): string;
  /** État du jeu sur ce PC, relu (boutique, dossier choisi). */
  setup(): ZenSetup;
  pickFolder(): Promise<string | undefined>;
  /** L'écran des tables du jeu, relu et redessiné ; `stay` : rien n'a changé, le curseur reste où il est. */
  reopen(stay?: boolean): void;
}

const storeName = (store: 'steam' | 'epic') => (store === 'steam' ? 'Steam' : 'Epic');

/** `game` : Pinball FX sans autre précision ; `key` : préfixe des actions de l'écran. */
export function createPinballFxFolderUi(host: PinballFxFolderUiHost, opts: { game?: ZenUnrealGame; key?: string } = {}) {
  const game = opts.game ?? PINBALLFX_GAME;
  const key = opts.key ?? 'pinballfx';
  const GAME = game.name;
  /** Midnight ne se trouve que dans Steam ; Pinball FX aussi dans Epic. */
  const withEpic = game === PINBALLFX_GAME;
  /** Ce que le dernier choix a donné ; effacé au geste suivant. */
  let notice: string | undefined;
  onGesture(() => (notice = undefined));

  /** Section du jeu sur son écran : où est le jeu, et le dossier choisi s'il ne convient plus. */
  function rows(setup: ZenSetup): Row[] {
    const out: Row[] = [];
    const install = setup.install;
    const chosen = setup.fxChosen;
    const found = setup.fxFound;
    if (install?.store === 'folder')
      out.push({
        text: install.gameDir ?? chosen?.dir ?? '',
        detail: chosen?.copy === 'epic' ? t('Dossier choisi à la main, copie d’Epic · les parties se lancent par son exécutable') : t('Dossier choisi à la main · les parties se lancent par son exécutable, sans passer par Steam'),
        tone: 'ok',
      });
    else if (install && found)
      out.push({
        text: found.gameDir,
        detail:
          found.store === 'steam'
            ? chosen?.install
              ? t('Installé par Steam (c’est aussi le dossier choisi) · les parties passent par Steam')
              : t('Installé par Steam · les parties passent par Steam')
            : t('Installé par Epic · les parties se lancent par son exécutable'),
        tone: 'ok',
      });
    else if (!install)
      out.push({
        text: t('Introuvable'),
        detail: setup.downloading
          ? t('Téléchargement en cours dans Steam : ses tables se lancent une fois le jeu installé')
          : withEpic
            ? t('Ni dans Steam, ni dans Epic, ni dans un dossier choisi : l’installer, ou choisir le dossier du jeu.')
            : t('Ni dans Steam, ni dans un dossier choisi : l’installer avec Steam, ou choisir le dossier du jeu.'),
        tone: 'warning',
      });
    if (chosen?.problem) out.push({ text: chosen.dir, detail: `${t('Dossier choisi, pas utilisé :')} ${pinballFxFolderProblemReason(chosen.problem, game)}`, tone: 'warning' });
    return out;
  }

  /** « Choisir le dossier du jeu… », et « Oublier ce dossier » quand il y en a un. */
  function actions(setup: ZenSetup): Action[] {
    const chosen = setup.fxChosen;
    const out: Action[] = [
      {
        label: chosen ? t('Changer le dossier du jeu…') : t('Choisir le dossier du jeu…'),
        detail: t('Celui de « {exe} », pour lancer une copie hors de Steam (Epic, autre disque) par son exécutable', { exe: game.exe }),
        icon: 'folder',
        key: `${key}:folder`,
        run: () => void choose(),
      },
    ];
    if (chosen)
      out.push({
        label: t('Oublier ce dossier'),
        detail: setup.fxFound ? t('Revenir au jeu installé par {store}', { store: storeName(setup.fxFound.store) }) : t('Cyber Pinball ne lancera plus le jeu depuis ce dossier'),
        icon: 'refresh',
        key: `${key}:forget`,
        run: () => {
          writePinballFxFolder(host.dataDir(), undefined, game);
          console.log(`${GAME} : dossier choisi oublié (${chosen.dir}).`); // i18n-ignore : journal
          notice = setup.fxFound ? t('Dossier oublié : les parties passent de nouveau par {store}.', { store: storeName(setup.fxFound.store) }) : t('Dossier oublié.');
          host.reopen();
        },
      });
    return out;
  }

  async function choose(): Promise<void> {
    const dir = await host.pickFolder();
    if (!dir) return host.reopen(true);
    use(checkPinballFxFolder(dir, { game }));
  }

  /**
   * Garde ce jeu comme dossier choisi et ouvre son écran, ou dit pourquoi il ne convient pas (rien
   * n'est gardé : le dossier précédent, ou la boutique, restent en place). Aussi depuis l'ajout général
   * (« Choisir un dossier… », glisser-déposer) : `via` : il vient de là ; `show: false` : l'écran du jeu
   * ne s'ouvre pas (d'autres fichiers à ajouter).
   */
  function use(check: PinballFxFolderCheck, opts: { via?: 'import'; show?: boolean } = {}): void {
    const setup = host.setup();
    const recognized = opts.via === 'import' ? `${t('Dossier de {game} reconnu dans ta sélection : ses tables ne s’installent pas comme des tables VPX, elles se choisissent ici.', { game: GAME })} ` : '';
    if (!check.ok) {
      notice = `${recognized}${pinballFxFolderProblemText(check.problem, check.dir, game)}`;
      console.log(`${GAME} : dossier refusé, ${check.dir} (${check.problem}).`); // i18n-ignore : journal
      if (opts.show !== false) host.reopen(opts.via !== 'import');
      return;
    }
    const install = check.install;
    if (isSteamOwnPinballFx(setup.fxFound, install.gameDir)) {
      // Le dossier de Steam lancé directement : le jeu demanderait à Steam de le relancer, sans la table.
      writePinballFxFolder(host.dataDir(), undefined, game);
      notice = `${recognized}${t('C’est le dossier du jeu de Steam : rien à changer, les parties passent par Steam.')}`;
      if (opts.show !== false) host.reopen(opts.via !== 'import');
      return;
    }
    writePinballFxFolder(host.dataDir(), install.gameDir, game);
    console.log(`${GAME} : dossier ${opts.via === 'import' ? 'reconnu dans l’ajout' : 'choisi'} ${install.gameDir} (copie ${check.copy}), lancé par ${install.launcher}.`); // i18n-ignore : journal
    notice = `${recognized}${t('Dossier gardé : {dir}.', { dir: install.gameDir })} ${t('Les parties se lancent par « {exe} », sans passer par Steam ; si le jeu exige sa boutique, c’est lui qui refusera de s’ouvrir.', { exe: path.basename(install.launcher) })}${adminWarningFor(install.launcher, GAME)}`;
    if (opts.show !== false) host.reopen();
  }

  return { rows, actions, use, notice: () => notice };
}
