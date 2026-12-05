// Onglet « Performances » de la Santé de la borne (packages/core/src/performances.ts) : les tables qui ont ramé et
// pourquoi, Defender, Windows, les écrans et la carte graphique. Ici, seulement les écrans et ce que chaque ligne ouvre :
//  - Defender : son écran (defender-menu.ts), qui pose ou retire l'exclusion ;
//  - un autre antivirus : sa marche à suivre, le chemin de VPX à copier, son dossier à ouvrir (rien n'est posé) ;
//  - le mode d'alimentation, la fréquence d'un écran : le réglage de Windows ouvert et les étapes. Cyber Pinball ne les
//    change pas lui-même (powercfg et SetDisplayConfig n'ont pas leur place, coexistence.ts) ;
//  - la table : son médecin ; la carte graphique : la fiche technique.
// Hors écran, rien ne s'ouvre sur le bureau (refuseOffscreen) et rien n'est copié.

import * as path from 'node:path';
import { clipboard, shell } from 'electron';
import {
  antivirusGuide,
  antivirusGuideNote,
  displaySteps,
  healthStateLabel,
  perfCount,
  perfFacts,
  perfGroupInfo,
  perfLead,
  perfLines,
  PERF_GROUPS,
  powerSteps,
  readCadenceLog,
  t,
  WINDOWS_SETTINGS,
  type AntivirusGuideId,
  type DefenderHealthFacts,
  type PcHealthFacts,
  type PerfFacts,
  type PerfLine,
  type PerfTarget,
  type TableEntry,
} from '@cyberpinball/core';
import type { Action, Built, Row, Section } from './library';
import type { HealthView } from './health';
import { openPathForUser } from './open-path';
import { refuseOffscreen } from './offscreen';

export interface PerformancesContext {
  logsDir: string;
  tables(): readonly Pick<TableEntry, 'file' | 'title'>[];
  pc(): PcHealthFacts | undefined;
  defender?(): DefenderHealthFacts | undefined;
  /** Le programme de VPX lancé par Cyber Pinball (chemin complet) ; undefined : VPX pas installé. */
  vpxExe?(): string | undefined;
  openDefender?(back: () => void): void;
  openDoctor(file: string, back: () => void): void;
  openSheet?(block: 'pc' | 'windows' | 'displays', back: () => void): void;
  openCustom(build: () => Built, at?: number): void;
  /** Essais : ce qui ouvrirait un réglage de Windows, un dossier, ou copierait un texte. */
  system?: { openSettings(url: string): string | undefined; openFolder(dir: string): Promise<string | undefined>; copy(text: string): void };
}

const SYSTEM = {
  openSettings(url: string): string | undefined {
    const refused = refuseOffscreen(t('Les réglages de Windows'));
    if (refused) return refused;
    void shell.openExternal(url);
    return undefined;
  },
  openFolder: (dir: string) => openPathForUser(dir, t('Le dossier de VPX')),
  copy(text: string): void {
    if (refuseOffscreen(t('Le presse-papiers'))) return;
    clipboard.writeText(text);
  },
};

export function createPerformances(ctx: PerformancesContext) {
  const system = ctx.system ?? SYSTEM;
  /** Le résultat de la dernière action (« Chemin copié »), montré en tête de l'écran qui suit. */
  let flash: Row | undefined;
  const flashSections = (): Section[] => {
    const shown = flash ? [{ rows: [flash] }] : [];
    flash = undefined;
    return shown;
  };

  /** L'écran est redessiné à chaque touche : le relevé des parties est relu au plus toutes les deux secondes. */
  let kept: { at: number; facts: PerfFacts } | undefined;
  function facts(): PerfFacts {
    const now = Date.now();
    if (kept && now - kept.at < 2000) return kept.facts;
    kept = { at: now, facts: readFacts() };
    return kept.facts;
  }

  function readFacts(): PerfFacts {
    const titles = new Map(ctx.tables().map((tb) => [tb.file.toLowerCase(), tb.title]));
    let defender: DefenderHealthFacts | undefined;
    try {
      defender = ctx.defender?.();
    } catch (error) {
      console.error(`Performances, Defender : ${(error as Error).message}`); // i18n-ignore : journal
    }
    const pc = ctx.pc();
    return perfFacts(readCadenceLog(ctx.logsDir), (file) => titles.get(file.toLowerCase()), { ...(defender ? { defender } : {}), ...(pc ? { pc } : {}) });
  }

  /** Ce que fait chaque sorte de cible : performances.test.ts vérifie qu'aucune n'est oubliée. */
  const OPEN: { [K in PerfTarget['kind']]: (target: Extract<PerfTarget, { kind: K }>, back: () => void) => void } = {
    defender: (_target, back) => (ctx.openDefender ? ctx.openDefender(back) : back()),
    guide: (target, back) => openGuide(target.guide, target.table, back),
    doctor: (target, back) => ctx.openDoctor(target.file, back),
    power: (_target, back) => openSteps('power', back),
    display: (_target, back) => openSteps('display', back),
    sheet: (target, back) => (ctx.openSheet ? ctx.openSheet(target.block, back) : back()),
  };

  function go(target: PerfTarget, back: () => void): void {
    (OPEN[target.kind] as (t: PerfTarget, b: () => void) => void)(target, back);
  }

  /**
   * L'onglet dans la page de Santé : les actions des lignes (à ajouter à celles de la page, à partir de `offset`) et la
   * vue au format du bilan (renderHealth). `back` rouvre la page sur l'onglet.
   */
  function page(offset: number, back: () => void): { actions: Action[]; view: HealthView; lead: string; lines: PerfLine[] } {
    const f = facts();
    const lines = perfLines(f);
    const actions: Action[] = lines.map((l) => ({ label: l.go, detail: l.title, run: () => go(l.target, back) }));
    const states = ['blocking', 'check', 'ok'] as const;
    const view: HealthView = {
      counts: states.map((state) => ({ state, n: lines.filter((l) => l.state === state).length, ...healthStateLabel(state) })),
      when: perfLead(f),
      busy: false,
      groups: PERF_GROUPS.flatMap((group) => {
        const own = lines.flatMap((l, i) => (l.group === group ? [{ state: l.state, title: l.title, detail: l.detail, go: l.go, ...healthStateLabel(l.state), action: offset + i }] : []));
        if (!own.length) return [];
        const info = perfGroupInfo(group);
        return [{ title: info.title, icon: info.icon, lines: own }];
      }),
    };
    return { actions, view, lead: perfLead(f), lines };
  }

  /** Les points à voir, pour le décompte sous l'onglet. */
  function count(): number {
    try {
      return perfCount(perfLines(facts()));
    } catch {
      return 0;
    }
  }

  /** La marche à suivre d'un autre antivirus : rien n'est posé, le chemin de VPX se copie. */
  function openGuide(id: AntivirusGuideId, table: string, back: () => void): void {
    const self = () => openGuide(id, table, back);
    const build = (): Built => {
      const guide = antivirusGuide(id);
      const exe = ctx.vpxExe?.();
      const steps: Row[] = guide.steps.map((text, i) => ({ text: `${i + 1}. ${text}` }));
      const actions: Action[] = [];
      if (exe) {
        actions.push({
          label: t('Copier le chemin de VPX'),
          detail: exe,
          icon: 'link',
          key: 'perf-copy-vpx',
          run: () => {
            system.copy(exe);
            flash = { text: t('Chemin de VPX copié : colle-le dans {name}', { name: guide.name }), tone: 'ok', icon: 'check' };
            self();
          },
        });
        actions.push({
          label: t('Ouvrir le dossier de VPX'),
          icon: 'folder',
          key: 'perf-open-vpx',
          run: () =>
            void system.openFolder(path.dirname(exe)).then((error) => {
              if (error) flash = { text: error, tone: 'warning', icon: 'alert' };
              self();
            }),
        });
      }
      actions.push({ label: t('Retour aux performances'), icon: 'back', run: back });
      return {
        heading: t('Exclure VPX de {name}', { name: guide.name }),
        icon: 'lock',
        lead: t('{name} analyse ce que compile le script de {table} pendant la partie : l’image s’arrête. Exclure VPX de son analyse supprime ces à-coups.', { name: guide.name, table }),
        sections: [
          ...flashSections(),
          { title: t('Ce que tu feras'), rows: steps },
          ...(exe ? [{ title: t('Ce qu’il faut exclure'), rows: [{ text: exe }] }] : [{ rows: [{ text: t('VPX n’est pas installé par Cyber Pinball : exclus le programme VPinballX que tu lances.'), tone: 'warning' as const }] }]),
          { rows: [{ text: antivirusGuideNote(guide.name), icon: 'info' }] },
        ],
        actions,
        back,
        hint: t('Flippers : choisir · Valider : confirmer · Retour : revenir'),
      };
    };
    ctx.openCustom(build, 0);
  }

  /** Un réglage de Windows : il s'ouvre, les étapes restent à l'écran. */
  function openSteps(kind: 'power' | 'display', back: () => void): void {
    const self = () => openSteps(kind, back);
    const build = (): Built => {
      const steps = (kind === 'power' ? powerSteps() : displaySteps()).map((text, i): Row => ({ text: `${i + 1}. ${text}` }));
      const label = kind === 'power' ? t('Ouvrir le mode d’alimentation de Windows') : t('Ouvrir les réglages d’affichage de Windows');
      return {
        heading: kind === 'power' ? t('Mode d’alimentation') : t('Fréquence des écrans'),
        icon: kind === 'power' ? 'power' : 'screens',
        lead:
          kind === 'power'
            ? t('En mode économique, Windows bride le processeur et la carte graphique : les tables lourdes rament. Cyber Pinball ne change pas ce réglage lui-même : il ouvre la bonne page de Windows.')
            : t('Un écran sous sa fréquence la plus haute peut caler toute la partie sur lui. Cyber Pinball ne change pas les réglages d’affichage lui-même : il ouvre la bonne page de Windows.'),
        sections: [...flashSections(), { title: t('Ce que tu feras'), rows: steps }],
        actions: [
          {
            label,
            icon: 'gear',
            key: `perf-settings-${kind}`,
            run: () => {
              const refused = system.openSettings(WINDOWS_SETTINGS[kind]);
              if (refused) flash = { text: refused, tone: 'warning', icon: 'alert' };
              self();
            },
          },
          { label: t('Retour aux performances'), icon: 'back', run: back },
        ],
        back,
        hint: t('Flippers : choisir · Valider : confirmer · Retour : revenir'),
      };
    };
    ctx.openCustom(build, 0);
  }

  return { page, count, facts, go, openGuide, openSteps };
}

export type Performances = ReturnType<typeof createPerformances>;
