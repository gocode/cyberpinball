// Réglages des PuP-Packs par mode (réalité virtuelle / écrans) : ce que montre l'écran « PuP-Pack » de la fiche (l'option
// retenue pour chaque mode, à l'endroit où les options se choisissent déjà), la reprise d'une installation à PupVideos en
// lien, et le bouton de la fiche qui passe de la VR aux écrans sans descendre dans le Menu système.
// Le cœur est dans packages/core/src/modeconfig.ts ; ici, seulement l'écran.

import {
  activeMode,
  captureMode,
  configFilesOf,
  detectPupLink,
  importLinkedModes,
  modeStoreDir,
  optionTargetsOf,
  pupVideosDir,
  readModeManifest,
  setModeOption,
  t,
  type ConfigMode,
  type PupVariant,
  type TableEntry,
  type TablePupPack,
} from '@cyberpinball/core';
import type { Action, Built, Section, SheetAction } from './library-types';

export interface PlayModeSwitch {
  /** La VR est activée (Menu système > Ma borne > Réalité virtuelle et vision 3D). */
  vr: boolean;
  /** Un runtime OpenXR est là : sans lui, la VR ne s'active pas d'ici. */
  available: boolean;
  /** Passe de l'un à l'autre. */
  toggle(): void;
}

export interface ModeConfigHost {
  dataDir: string;
  openCustom(build: () => Built, at?: number): void;
  /** Applique l'option au pack comme l'écran des options (corbeille, relecture, message). */
  apply(pack: TablePupPack, variant: PupVariant): boolean;
  /** Message de l'écran des options. */
  flash(text: string): void;
  playMode?(): PlayModeSwitch | undefined;
  reloadSheet(table: TableEntry): void;
}

const modeName = (mode: ConfigMode): string => (mode === 'vr' ? t('la VR') : t('les écrans'));

export function createModeConfigMenu(host: ModeConfigHost) {
  const storeOf = (pack: TablePupPack) => modeStoreDir(host.dataDir, pack.root);

  function retained(pack: TablePupPack, mode: ConfigMode): string | undefined {
    const manifest = readModeManifest(storeOf(pack), mode);
    if (!manifest) return undefined;
    return manifest.option ?? t('réglages gardés');
  }

  /** Les lignes « Par mode » de l'écran des options : seulement s'il y a une VR à prévoir ou un instantané déjà pris. */
  function sections(packs: readonly TablePupPack[]): Section[] {
    if (!packs.length) return [];
    return [
      {
        title: t('Par mode de jeu'),
        rows: packs.flatMap((p) =>
          (['vr', 'screens'] as const).map((mode) => {
            const option = retained(p, mode);
            const here = activeMode(storeOf(p)) === mode;
            return {
              text: `${packs.length > 1 ? `${p.pack} : ` : ''}${mode === 'vr' ? t('En VR') : t('Aux écrans')}`,
              detail: [option ?? t('pas encore retenue : la première partie dans ce mode garde les réglages tels quels'), here ? t('en place') : undefined].filter(Boolean).join(' · '),
              tone: here ? ('ok' as const) : undefined,
            };
          }),
        ),
      },
    ];
  }

  function choose(pack: TablePupPack, mode: ConfigMode, variant: PupVariant): string {
    const store = storeOf(pack);
    const files = configFilesOf(pack.root, optionTargetsOf(pack.variants));
    if (activeMode(store) === mode) {
      // Le mode en place : l'option s'applique au pack, et son instantané la suit.
      if (!host.apply(pack, variant)) return t('« {option} » non appliquée : voir le message.', { option: variant.label });
      captureMode(pack.root, store, mode, configFilesOf(pack.root, optionTargetsOf(pack.variants)), variant.label);
      return t('« {option} » appliquée, et retenue pour {mode}.', { option: variant.label, mode: modeName(mode) });
    }
    try {
      setModeOption(pack.root, store, mode, files, variant.copies, variant.label);
    } catch (error) {
      return t('« {option} » non retenue pour {mode} : {message}.', { option: variant.label, mode: modeName(mode), message: (error as Error).message });
    }
    return t('« {option} » retenue pour {mode} : elle se mettra en place à la prochaine partie dans ce mode.', { option: variant.label, mode: modeName(mode) });
  }

  function pick(table: TableEntry, packs: readonly TablePupPack[], mode: ConfigMode, back: () => void): void {
    host.openCustom(() => {
      const actions: Action[] = packs.flatMap((p) =>
        p.variants.map((v): Action => {
          const current = retained(p, mode) === v.label;
          return {
            label: packs.length > 1 ? `${p.pack} : ${v.label}` : v.label,
            detail: current ? t('retenue pour {mode}', { mode: modeName(mode) }) : undefined,
            tone: current ? ('ok' as const) : undefined,
            run: () => {
              host.flash(choose(p, mode, v));
              back();
            },
          };
        }),
      );
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      return {
        heading: mode === 'vr' ? t('Option pour la VR') : t('Option pour les écrans'),
        subheading: table.title,
        lead: t('L’option que le pack aura quand tu joues avec {mode}. Les réglages du pack changent tout seuls au passage d’un mode à l’autre ; aucune vidéo n’est copiée.', { mode: modeName(mode) }),
        sections: [],
        actions,
        back,
      };
    }, 0);
  }

  /** Les actions de l'écran des options : choisir l'option de chaque mode, et reprendre des copies par mode déjà rangées. */
  function actions(table: TableEntry, packs: readonly TablePupPack[], back: () => void): Action[] {
    const out: Action[] = [];
    if (packs.length) {
      out.push(
        { label: t('Option pour la VR'), detail: t('Celle que le pack prend quand tu joues dans le casque'), run: () => pick(table, packs, 'vr', back) },
        { label: t('Option pour les écrans'), detail: t('Celle que le pack prend quand tu joues sur les écrans'), run: () => pick(table, packs, 'screens', back) },
      );
    }
    const pupvideos = pupVideosDir(table.folder);
    const link = pupvideos ? detectPupLink(pupvideos) : undefined;
    if (link && (link.copies.vr || link.copies.screens)) {
      out.push({
        label: t('Reprendre mes copies VR et écrans'),
        detail: t('PupVideos est un lien vers une copie par mode : leurs réglages sont gardés, tes dossiers ne sont pas touchés'),
        opens: false as const,
        run: () => {
          const done = importLinkedModes(link, host.dataDir);
          host.flash(
            done.taken.length
              ? t('Réglages repris pour {packs} ({n} instantanés). Tes copies et le lien n’ont pas changé ; pour que le mode change tout seul, remplace le lien par un vrai dossier.', { packs: done.packs.join(', '), n: done.taken.length })
              : t('Rien à reprendre : aucun fichier de réglage trouvé dans les copies.'),
          );
          back();
        },
      });
    }
    return out;
  }

  /** « Jouer avec : la VR / les écrans » dans les façons de jouer de la fiche : un geste, sans le Menu système. */
  function switchAction(table: TableEntry, here: () => void): SheetAction[] {
    const mode = host.playMode?.();
    if (!mode || (!mode.available && !mode.vr)) return [];
    return [
      {
        label: t('Jouer avec : {mode}', { mode: mode.vr ? t('la VR') : t('les écrans') }),
        detail: mode.vr ? t('Valider : passer aux écrans · les réglages des PuP-Packs suivent') : t('Valider : passer à la VR · les réglages des PuP-Packs suivent'),
        icon: 'vr',
        door: 'sheet.version',
        opens: false as const,
        run: () => {
          mode.toggle();
          host.reloadSheet(table);
          here();
        },
      },
    ];
  }

  return { sections, actions, switchAction };
}
