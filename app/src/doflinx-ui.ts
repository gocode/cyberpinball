// Écran « DOFLinx » (12/12/2026) : les LED et retours de la borne avec Pinball FX, Midnight et FX3. Ouvert
// depuis les tables de ces jeux et depuis « LED et retours (DOF) » ; proposé dès que DOFLinx est installé, ou
// que la borne a de quoi s'en servir (un contrôleur reconnu, ou une configuration DOF). Il installe DOFLinx
// (doflinx-tool.ts), dit où en est chaque jeu, et met ou retire DOFLinxTrigger.dll du dossier d'un jeu, jamais
// sans l'appui du joueur. DOFLinx installé par le joueur : montré tel quel, seulement conseillé.

import {
  DOFLINX_DISK_HINT,
  DOFLINX_HOME,
  DOFLINX_SIZE_HINT,
  DOFLINX_TRIGGER_DLL,
  dofLinxGameSetting,
  dofLinxProblemText,
  dofLinxTriggerState,
  dofReadyForDofLinx,
  formatSize,
  t,
  turnOffDofLinx,
  turnOnDofLinx,
  type DofLinxGame,
  type DofSetup,
} from '@cyberpinball/core';
import { dofLinxState, type DofLinxState } from './doflinx-run';
import type { DofLinxProgress, DofLinxTool } from './doflinx-tool';
import type { Action, Built, Row } from './library-types';

export interface DofLinxUiHost {
  openCustom(build: () => Built, at?: number): void;
  /** Lecture gardée tant que l'écran reste ouvert (library.ts, kept). */
  kept<T>(key: string, read: () => T): T;
  tool: DofLinxTool;
  /** Les jeux de Zen installés sur ce PC. */
  games(): { game: DofLinxGame; name: string; dir: string }[];
  /** LED et retours de la borne ; undefined sans VPX, ou illisibles. */
  setup(): DofSetup | undefined;
  /** Noms des contrôleurs de retours reconnus (Pinscape, Teensy…). */
  controllers(): string[];
  /** Relevé de DOFLinx sur ce PC (tests) ; par défaut, le vrai. */
  state?: typeof dofLinxState;
}

type InstalledGame = ReturnType<DofLinxUiHost['games']>[number];

export function createDofLinxUi(host: DofLinxUiHost) {
  const { tool } = host;
  let flash: Row | undefined;

  const stateOf = (game: DofLinxGame, dir: string | undefined): DofLinxState | undefined => host.kept(`doflinx:${game}:${dir ?? ''}`, () => (host.state ?? dofLinxState)(game, dir, tool.dir()));
  const setup = () => host.kept('doflinx:dof', () => host.setup());
  const controllers = () => host.kept('doflinx:controleurs', () => host.controllers());

  /** À proposer : DOFLinx est là, ou la borne a des LED ou des retours à lui confier. */
  function offered(): boolean {
    if (stateOf('pinballfx', undefined)) return true;
    const s = setup();
    return controllers().length > 0 || dofReadyForDofLinx(s) || Boolean(s?.cabinet);
  }

  /** Résumé d'une ligne pour l'écran d'un jeu et pour « LED et retours (DOF) ». */
  function summary(game?: DofLinxGame, dir?: string): { text: string; tone: 'ok' | 'warning' | 'quiet' } {
    const state = stateOf(game ?? 'pinballfx', dir);
    if (!state) return { text: t('Pas installé : sans lui, ces jeux n’allument ni LED, ni solénoïdes, ni moteurs'), tone: 'quiet' };
    if (state.problems.length && (game || state.problems[0] === 'wrong-bits')) return { text: dofLinxProblemText(state.problems[0]!, state), tone: 'warning' };
    return { text: state.running ? t('Déjà lancé : Cyber Pinball le laisse tourner') : t('Lancé avant chaque partie, fermé après'), tone: 'ok' };
  }

  /** Section et action de l'écran des tables d'un jeu ; rien sur une borne sans LED ni retours. */
  function rows(game: DofLinxGame, dir: string | undefined): Row[] {
    if (!offered()) return [];
    const s = summary(game, dir);
    return [{ text: 'DOFLinx', detail: s.text, tone: s.tone, icon: 'bulb' }]; // i18n-ignore : nom du programme
  }

  function action(back: () => void): Action | undefined {
    if (!offered()) return undefined;
    return {
      label: t('DOFLinx : LED et retours de Pinball FX…'),
      detail: stateOf('pinballfx', undefined) ? t('Jeux activés, mise à jour, configuration') : t('L’installer et l’activer pour Pinball FX, Midnight et FX3'),
      icon: 'flipper',
      key: 'doflinx',
      // opens: false : sa construction relève les processus (DOFLinx lancé ?) et le disque, et dépend du retour : pas pure.
      opens: false,
      run: () => open(back),
    };
  }

  function open(back: () => void, message?: Row): void {
    flash = message;
    host.openCustom(() => build(back), 0);
  }

  function build(back: () => void): Built {
    const games = host.kept('doflinx:jeux', () => host.games());
    const state = stateOf('pinballfx', undefined);
    const ours = host.kept('doflinx:installe', () => tool.installed());
    const managed = Boolean(ours && state && state.dir === tool.dir());
    const s = setup();
    const ready = dofReadyForDofLinx(s);
    const names = controllers();
    const actions: Action[] = [];
    const main: Row[] = [];
    if (flash) main.push(flash);
    if (!state) {
      main.push({ text: t('DOFLinx n’est pas installé'), detail: t('Environ {size} à télécharger depuis {site}, vérifiés par empreinte SHA-256 ; {disk} sur le disque.', { size: formatSize(DOFLINX_SIZE_HINT), site: DOFLINX_HOME, disk: formatSize(DOFLINX_DISK_HINT) }), tone: 'quiet', icon: 'download' });
      actions.push({ label: t('Installer DOFLinx'), detail: t('Programme gratuit, pris chez ses auteurs ; Cyber Pinball le règle avec les LED et retours de la borne'), icon: 'download', key: 'doflinx:install', run: () => void install(back) });
    } else {
      const { text, tone } = summary();
      main.push({
        text: managed ? `DOFLinx ${ours!.version}` : 'DOFLinx', // i18n-ignore : nom du programme
        detail: [state.dir, managed ? t('installé et réglé par Cyber Pinball') : t('installé par toi : Cyber Pinball n’y change rien'), text].join(' · '),
        tone: tone === 'warning' ? 'warning' : 'ok',
        icon: tone === 'warning' ? 'alert' : 'check',
      });
    }

    const cabinet: Row[] = [
      names.length
        ? { text: names.join(', '), detail: state?.problems.includes('wrong-bits') ? t('Le DOF inscrit dans Windows ne convient pas à DOFLinx : voir plus haut') : t('DOFLinx a sa propre copie de DOF : rien d’autre à installer'), icon: 'chip' }
        : { text: t('Aucun contrôleur de retours reconnu'), detail: t('Branche la carte des LED ou des solénoïdes, puis rouvre cet écran.'), tone: 'warning', icon: 'chip' },
      ready
        ? { text: t('Configuration de « LED et retours (DOF) »'), detail: managed || !state ? t('DOFLinx s’en sert telle quelle, relue avant chaque partie') : t('À indiquer toi-même à ton DOFLinx (DIRECTOUTPUTGLOBAL=)'), icon: 'bulb' }
        : { text: t('Pas encore de configuration du configtool'), detail: t('Sans elle, DOFLinx n’allume rien : Menu système > Ma borne > DMD et LED > « LED et retours (DOF) », puis « Importer la configuration du configtool… ».'), tone: 'warning', icon: 'alert' },
    ];

    const gameRows: Row[] = [];
    for (const g of games) gameRows.push(gameRow(g, state, back, actions));
    if (!games.length) gameRows.push({ text: t('Aucun des trois jeux sur ce PC'), detail: t('Pinball FX, Pinball FX Midnight et Pinball FX3 : « Ajouter une table » les installe ou prend leur dossier.'), tone: 'quiet', icon: 'info' });

    if (managed) {
      actions.push({ label: t('Mettre DOFLinx à jour'), detail: t('À faire quand une mise à jour du jeu éteint les LED : DOFLinx suit chaque nouvelle version'), icon: 'refresh', key: 'doflinx:update', run: () => void install(back) });
      actions.push({ label: t('Désinstaller DOFLinx…'), detail: t('Et retirer son fichier des jeux'), icon: 'trash', key: 'doflinx:uninstall', opens: false /* confirmation */, run: () => host.openCustom(() => confirmUninstall(back), 0) });
    }
    actions.push({ label: t('Retour'), icon: 'back', key: 'back', run: back });
    return {
      heading: 'DOFLinx', // i18n-ignore : nom du programme
      icon: 'bulb',
      lead: t('Pinball FX, Midnight et FX3 n’allument les LED, les solénoïdes et les moteurs de la borne qu’avec DOFLinx. Cyber Pinball le lance avant la partie et le ferme après.'),
      sections: [{ rows: main }, { title: t('La borne'), rows: cabinet }, { title: t('Les jeux'), rows: gameRows }],
      actions,
      back,
    };
  }

  /** La ligne d'un jeu, et son action quand il y a quelque chose à mettre ou à retirer. */
  function gameRow(g: InstalledGame, state: DofLinxState | undefined, back: () => void, actions: Action[]): Row {
    if (!state) return { text: g.name, detail: t('À activer une fois DOFLinx installé'), tone: 'quiet', icon: 'flipper' };
    const trigger = host.kept(`doflinx:dll:${g.game}`, () => dofLinxTriggerState(state.dir, g.game, g.dir));
    const check = stateOf(g.game, g.dir);
    const config = check?.problems.find((p) => p === 'wrong-bits' || p === 'no-ini' || p === 'no-process');
    if (trigger === undefined) {
      if (config && check) return { text: g.name, detail: dofLinxProblemText(config, check), tone: 'warning', icon: 'flipper' };
      return { text: g.name, detail: t('Rien à copier dans le jeu : DOFLinx le suit tout seul'), tone: 'ok', icon: 'flipper' };
    }
    const setting = host.kept(`doflinx:reglage:${g.game}`, () => dofLinxGameSetting(g.game, g.dir));
    if (trigger === 'absent' || trigger === 'other' || setting === 'off')
      actions.push({
        label: t('Activer pour {game}', { game: g.name }),
        detail:
          setting !== 'off'
            ? t('Copie un seul fichier de DOFLinx, {dll}, dans le dossier du jeu', { dll: DOFLINX_TRIGGER_DLL })
            : trigger === 'same'
              ? t('Rallume DOFLinx dans les réglages du jeu')
              : t('Copie {dll} dans le dossier du jeu et y rallume son réglage DOFLinx', { dll: DOFLINX_TRIGGER_DLL }),
        icon: g.game === 'pinballfx' ? 'check' : 'plus',
        key: `doflinx:on:${g.game}`,
        run: () => void activate(g, state.dir, back),
      });
    if (trigger === 'same')
      actions.push({
        label: t('Désactiver pour {game}', { game: g.name }),
        detail: t('Retire {dll} du dossier du jeu', { dll: DOFLINX_TRIGGER_DLL }),
        icon: g.game === 'pinballfx' ? 'close' : 'eye-off',
        key: `doflinx:off:${g.game}`,
        run: () => deactivate(g, state.dir, back),
      });
    if (trigger === 'absent') return { text: g.name, detail: t('Pas activé'), tone: 'warning', icon: 'flipper' };
    if (trigger === 'other') return { text: g.name, detail: t('Activé avec une autre version de DOFLinx : à activer de nouveau'), tone: 'warning', icon: 'flipper' };
    if (config && check) return { text: g.name, detail: dofLinxProblemText(config, check), tone: 'warning', icon: 'flipper' };
    if (setting === 'off') return { text: g.name, detail: t('DOFLinx est coupé dans les réglages du jeu : « Activer » le rallume'), tone: 'warning', icon: 'flipper' };
    if (setting === 'on') return { text: g.name, detail: t('Activé, dans le jeu aussi'), tone: 'ok', icon: 'flipper' };
    return { text: g.name, detail: t('Activé · une fois dans le jeu : Réglages > Cabinet, mets DOFLinx sur activé'), tone: 'ok', icon: 'flipper' };
  }

  function activate(g: InstalledGame, dir: string, back: () => void): void {
    let row: Row;
    try {
      const file = turnOnDofLinx(dir, g.game, g.dir);
      console.log(`${g.name} : DOFLinx activé par le joueur, ${file}.`); // i18n-ignore : journal
      row = { text: t('{game} : activé', { game: g.name }), detail: dofLinxGameSetting(g.game, g.dir) === 'on' ? t('Rien d’autre à faire : lance une table.') : t('Reste à faire une fois, dans le jeu : Réglages > Cabinet, mets DOFLinx sur activé.'), tone: 'ok', icon: 'check' };
    } catch (error) {
      row = failed(g, error);
    }
    open(back, row);
  }

  function deactivate(g: InstalledGame, dir: string, back: () => void): void {
    let row: Row;
    try {
      const done = turnOffDofLinx(dir, g.game, g.dir);
      console.log(`${g.name} : DOFLinx désactivé par le joueur${done ? '' : ' (fichier déjà parti ou différent, laissé)'}.`); // i18n-ignore : journal
      row = { text: t('{game} : désactivé, son dossier est comme avant', { game: g.name }), tone: 'ok', icon: 'check' };
    } catch (error) {
      row = failed(g, error);
    }
    open(back, row);
  }

  function failed(g: InstalledGame, error: unknown): Row {
    const code = (error as NodeJS.ErrnoException).code;
    console.log(`${g.name} : ${DOFLINX_TRIGGER_DLL}, ${(error as Error).message}.`); // i18n-ignore : journal
    return {
      text: t('{game} : rien n’a changé', { game: g.name }),
      detail:
        code === 'EBUSY'
          ? t('Le jeu ou DOFLinx tient le fichier : ferme-les, puis recommence.')
          : code === 'EPERM' || code === 'EACCES'
            ? t('Windows refuse l’écriture dans ce dossier, ou le jeu est lancé : ferme-le, ou copie le fichier toi-même dans {dir}.', { dir: g.dir })
            : (error as Error).message,
      tone: 'error',
      icon: 'alert',
    };
  }

  function confirmUninstall(back: () => void): Built {
    const cancel = () => open(back);
    return {
      heading: t('Désinstaller DOFLinx'),
      icon: 'trash',
      lead: t('Le dossier {dir} est effacé, avec ce que tu y as ajouté, et {dll} est retiré des jeux. Les LED de la borne ne s’allumeront plus avec Pinball FX, Midnight et FX3 ; VPX n’est pas touché.', { dir: tool.dir() ?? '', dll: DOFLINX_TRIGGER_DLL }),
      sections: [],
      actions: [
        { label: t('Annuler'), icon: 'back', key: 'doflinx:keep', run: cancel },
        {
          label: t('Désinstaller DOFLinx'),
          icon: 'trash',
          key: 'doflinx:uninstall-go',
          tone: 'warning',
          run: () => {
            try {
              tool.uninstall(host.games());
              console.log('DOFLinx : désinstallé par le joueur.'); // i18n-ignore : journal
              open(back, { text: t('DOFLinx est désinstallé'), tone: 'ok', icon: 'check' });
            } catch (error) {
              open(back, { text: t('Désinstallation impossible : {error}', { error: (error as Error).message }), tone: 'error', icon: 'alert' });
            }
          },
        },
      ],
      back: cancel,
    };
  }

  /** Installation ou mise à jour, l'écran suivant la progression ; « Annuler » arrête le téléchargement. */
  async function install(back: () => void): Promise<void> {
    const abort = new AbortController();
    let line = t('Préparation…');
    let value: number | undefined;
    let last = 0;
    let working = true;
    const screen = (): Built => ({
      heading: 'DOFLinx', // i18n-ignore : nom du programme
      icon: 'download',
      lead: t('Ne débranche pas la borne.'),
      sections: [{ rows: [{ text: line, icon: 'clock', progress: { ...(value === undefined ? { busy: true } : { value }) } }] }],
      actions: [{ label: t('Annuler'), icon: 'close', key: 'doflinx:cancel', run: () => abort.abort() }],
      back: () => abort.abort(),
    });
    const show = (text: string, part?: number, force = false) => {
      line = text;
      value = part;
      const now = Date.now();
      if (!working || (!force && now - last < 700)) return;
      last = now;
      host.openCustom(screen, 0);
    };
    show(t('Préparation…'), undefined, true);
    const updating = Boolean(tool.installed());
    let row: Row;
    try {
      const done = await tool.install((p: DofLinxProgress) => {
        if (p.phase === 'extract') show(t('Installation de DOFLinx…'), undefined, true);
        else show(t('Téléchargement de DOFLinx : {received} / {total}', { received: formatSize(p.received), total: formatSize(p.total) }), p.total ? Math.min(1, p.received / p.total) : undefined);
      }, abort.signal);
      const version = tool.installed()?.version ?? '';
      console.log(`DOFLinx ${version} : ${done === 'current' ? 'déjà à jour' : updating ? 'mis à jour' : 'installé'} par le joueur dans ${tool.dir()}.`); // i18n-ignore : journal
      row =
        done === 'current'
          ? { text: t('DOFLinx {version} est la dernière version', { version }), tone: 'ok', icon: 'check' }
          : { text: t('DOFLinx {version} est installé', { version }), detail: updating ? t('Active-le de nouveau pour les jeux marqués « autre version ».') : t('Il reste à l’activer pour tes jeux.'), tone: 'ok', icon: 'check' };
    } catch (error) {
      if (!abort.signal.aborted) console.log(`DOFLinx : pas installé, ${(error as Error).message}.`); // i18n-ignore : journal
      row = abort.signal.aborted
        ? { text: t('Téléchargement arrêté : rien n’a changé'), detail: t('Il reprendra là où il s’est arrêté.'), tone: 'warning', icon: 'alert' }
        : { text: t('Installation impossible : {error}', { error: (error as Error).message }), tone: 'error', icon: 'alert' };
    }
    working = false;
    open(back, row);
  }

  return { offered, rows, action, open };
}

export type DofLinxUi = ReturnType<typeof createDofLinxUi>;
