// « Santé de la borne » (Menu système > Ma borne) : le relevé en tâche de fond, gardé d'un
// lancement à l'autre (<données>\cache\sante.json), et la page qui le montre. Les lignes et
// leurs états viennent de packages/core/src/health.ts ; chaque ligne ouvre l'écran qui
// répare : une entrée du menu système, le médecin de la table, l'installation de VPX.
//
// Rien de lent à l'ouverture : la page montre le dernier relevé tout de suite, puis le
// rafraîchit en arrière-plan (« Vérification en cours… »). Le relevé ne lance ni VPX ni
// téléchargement : scripts déjà lus, index de VPinMediaDB déjà gardé, manifeste de
// l'installeur. Il cède la main entre deux tables pour que le menu reste fluide.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as fs from 'node:fs';
import {
  diskFacts,
  diskSpace,
  HEALTH_CHECKS,
  healthAge,
  healthAttention,
  healthCheckInfo,
  healthLines,
  healthStateLabel,
  loadCabinetSet,
  loadHealthFacts,
  PUP_PLAY_REPAIRS,
  pupFacts,
  saveHealthFacts,
  screensFacts,
  SYSTEM_ITEMS,
  t,
  tablesFacts,
  tn,
  type ButtonsHealthFacts,
  type SoundHealthFacts,
  type DofFacts,
  type HardwareDmdFacts,
  type VrNetworkFacts,
  type Nvidia3dVisionFacts,
  type Finding,
  type HealthFacts,
  type HealthLine,
  type DefenderHealthFacts,
  type FirewallHealthFacts,
  type HealthState,
  type HealthTarget,
  type Layout,
  type MediaFacts,
  type PcHealthFacts,
  type RemoteNameFacts,
  type TechBlockId,
  type SystemItemId,
  type TableEntry,
} from '@cyberpinball/core';
import { findComponent } from '@cyberpinball/installer';
import type { Action, Built, LibraryHost } from './library';
import { locations, vpxProfile } from './paths';
import { loopTask } from './event-loop-watch';
import type { Performances } from './performances';
import { surveyDoctor, type SurveyResult } from './table-survey';
import { vpxChangedFiles } from './vpx-integrity';
import { taskbarFacts } from './screen-guard';
import { describeVcRuntime, vcRuntimeReady } from './vc-runtime';

export interface HealthContext {
  host: LibraryHost;
  layout(): Layout | undefined;
  /**
   * Médecin d'un relevé, sans lancer VPX : les constats d'une table ; undefined si son script
   * n'a jamais été lu. Ce qu'il partage (modèle de borne, journal de VPX) est lu une fois.
   */
  doctor(): (table: TableEntry) => Finding[] | undefined;
  /** Tables et médias relevés hors du processus principal (table-survey.ts) ; undefined : à faire ici (doctor, media). */
  survey?(): Promise<SurveyResult | undefined>;
  /** Ce que VPinMediaDB ajouterait aux tables, hors ligne (media-download.ts, offlineSurvey). */
  media(pause: () => Promise<void>): Promise<MediaFacts | undefined>;
  /** Son de la borne : les points à vérifier de la synchronisation ; undefined sans son configuré. */
  sound?(): SoundHealthFacts | undefined;
  /** Boutons de la borne : cartes identiques ; undefined tant que les joysticks ne sont pas lus. */
  buttons?(): ButtonsHealthFacts | undefined;
  /** LED et retours (DOF) : contrôleurs et constats ; undefined sans VPX. */
  dof?(): DofFacts | undefined;
  /** DMD réels : reconnus, en wifi, et leurs pilotes ; undefined si l'USB est illisible. */
  hardwareDmd?(): HardwareDmdFacts | undefined;
  /** Le réseau du casque (vr-reseau.ts) : transport de Link et carte réseau du PC ; undefined sans casque. */
  vr?(): VrNetworkFacts | undefined;
  /**
   * Lunettes actives NVIDIA 3D Vision (nvidia-3dvision.ts) ; undefined si elles ne sont pas choisies et
   * activées. Asynchrone : la sonde du pilote prend plusieurs secondes et ne doit pas figer le front-end.
   */
  glasses3d?(): Promise<Nvidia3dVisionFacts | undefined> | Nvidia3dVisionFacts | undefined;
  /** Le PC et Windows, d'après le dernier relevé de la fiche technique ; undefined avant le premier. */
  pc?(): PcHealthFacts | undefined;
  /** Le nom de la borne sur le réseau pour le téléphone gardé (phone-remote.ts) ; undefined hors réseau local. */
  remote?(): RemoteNameFacts | undefined;
  /** Un bloc de la fiche technique ; son « Retour » ramène à `back`. */
  openSheet?(block: TechBlockId, back: () => void): void;
  /** Defender de la partie touchée : l'état de l'exclusion de VPX (defender-menu.ts) ; undefined si le relevé n'en sait rien. */
  defender?(): DefenderHealthFacts | undefined;
  /** L'écran de Defender ; son « Retour » ramène à `back`. */
  openDefender?(back: () => void): void;
  /** Les règles du pare-feu de Windows, relues (firewall-rule.ts) ; undefined en jeu local. Asynchrone : Windows met quelques secondes. */
  firewall?(): Promise<FirewallHealthFacts | undefined>;
  /** L'écran « Pare-feu de Windows » ; son « Retour » ramène à `back`. */
  openFirewall?(back: () => void): void;
  /** L'onglet Performances (performances.ts) ; sans lui, la page n'a pas d'onglets. */
  performances?: Performances;
  openCustom(build: () => Built, at?: number): void;
  openSystem(): void;
  /** Ouvre une entrée du menu système ; son « Retour » ramène à `back`. */
  runSystemItem(id: SystemItemId, back: () => void): void;
  /** Médecin d'une table ; son « Retour » ramène à `back`. */
  openDoctor(file: string, back: () => void): void;
  /** L'écran affiché est celui que décrit `build`. */
  showing(build: () => Built): boolean;
}

/** Ce que la page montre du relevé (app/renderer/library.js, renderHealth). */
export interface HealthView {
  counts: { state: HealthState; n: number; word: string; sign: string; tone: string }[];
  when: string;
  busy: boolean;
  groups: { title: string; icon: string; meta?: string; lines: (HealthLineView & { action: number })[] }[];
}

interface HealthLineView {
  state: HealthState;
  title: string;
  detail?: string;
  go: string;
  word: string;
  sign: string;
  tone: string;
}

/** Premier relevé après le démarrage : le menu d'abord. */
const FIRST_DELAY_MS = 15_000;
/** Puis un relevé toutes les 30 minutes, et à chaque ouverture de la page. */
const EVERY_MS = 30 * 60_000;

export function createHealth(ctx: HealthContext) {
  const { host } = ctx;
  let facts: HealthFacts | undefined = loadHealthFacts(host.dataDir);
  let running: Promise<void> | undefined;
  /** Page ouverte avant le premier relevé : à son arrivée, la sélection va au premier point à régler. */
  let awaitingFirst = false;
  /** L'onglet ouvert : la vue d'ensemble à chaque entrée dans la page depuis le menu système. */
  let tab: 'overview' | 'perf' = 'overview';

  /** Cède la main au menu (touches, rendu) entre deux tables. */
  const pause = () => new Promise<void>((resolve) => setImmediate(resolve));

  /** Version de VPX que Cyber Pinball installe (manifeste livré avec l'application). */
  function knownVpx(): string | undefined {
    try {
      return findComponent('vpx').version;
    } catch {
      return undefined;
    }
  }

  /** Runtime Visual C++ de Windows : sans lui, VPX ne démarre pas. */
  function runtimeFacts(): { ok: boolean; detail?: string } {
    try {
      const status = vcRuntimeReady();
      return status.ok ? { ok: true } : { ok: false, detail: describeVcRuntime(status) };
    } catch {
      return { ok: true }; // Manifeste illisible : rien d'affirmé.
    }
  }

  async function collect(): Promise<HealthFacts> {
    const layout = ctx.layout();
    const disks = diskFacts({ tables: layout?.tables, downloads: layout?.downloads, data: host.dataDir }, host.diskSpace ?? diskSpace);
    const installed = host.vpxVersion?.();
    // Fichiers de VPX remplacés hors de Cyber Pinball (vpx-integrity.ts) : un simple stat de chacun.
    const changedFiles = installed ? vpxChangedFiles(locations()) : [];
    const vpx = { installed, known: knownVpx(), ...(installed && { runtime: runtimeFacts() }), ...(changedFiles.length && { changedFiles }) };
    // Barres des tâches que le gardien des écrans a remises derrière le menu depuis le démarrage.
    const screens = host.displays ? { ...screensFacts(loadCabinetSet(host.dataDir), host.displays(), vpxProfile(locations()).profile.displayIdFormat), taskbars: taskbarFacts() } : undefined;
    let tables: HealthFacts['tables'];
    let surveyed: SurveyResult | undefined;
    let pup: HealthFacts['pup'];
    if (layout) {
      // Dans un fil à part (table-survey.ts) : le processus principal reste libre pour les boutons.
      surveyed = await ctx.survey?.();
      const seen = surveyed?.tables ?? (await surveyDoctor(host.tables(), ctx.doctor(), pause));
      tables = tablesFacts(seen);
      pup = pupFacts(seen, PUP_PLAY_REPAIRS);
    }
    const media = layout ? (surveyed ? surveyed.media : await ctx.media(pause)) : undefined;
    let dof: DofFacts | undefined;
    try {
      dof = ctx.dof?.();
    } catch (error) {
      console.error(`Santé de la borne, DOF : ${(error as Error).message}`); // i18n-ignore : journal
    }
    let sound: SoundHealthFacts | undefined;
    try {
      sound = ctx.sound?.();
    } catch (error) {
      console.error(`Santé de la borne, son : ${(error as Error).message}`); // i18n-ignore : journal
    }
    let buttons: ButtonsHealthFacts | undefined;
    try {
      buttons = ctx.buttons?.();
    } catch (error) {
      console.error(`Santé de la borne, boutons : ${(error as Error).message}`); // i18n-ignore : journal
    }
    let hardwareDmd: HardwareDmdFacts | undefined;
    try {
      hardwareDmd = ctx.hardwareDmd?.();
    } catch (error) {
      console.error(`Santé de la borne, DMD réel : ${(error as Error).message}`); // i18n-ignore : journal
    }
    const vr = ctx.vr?.();
    let glasses3d: Nvidia3dVisionFacts | undefined;
    try {
      glasses3d = await ctx.glasses3d?.();
    } catch (error) {
      console.error(`Santé de la borne, lunettes 3D : ${(error as Error).message}`); // i18n-ignore : journal
    }
    const remote = ctx.remote?.();
    const pc = ctx.pc?.();
    let defender: DefenderHealthFacts | undefined;
    try {
      defender = ctx.defender?.();
    } catch (error) {
      console.error(`Santé de la borne, Defender : ${(error as Error).message}`); // i18n-ignore : journal
    }
    let firewall: FirewallHealthFacts | undefined;
    try {
      firewall = await ctx.firewall?.();
    } catch (error) {
      console.error(`Santé de la borne, pare-feu : ${(error as Error).message}`); // i18n-ignore : journal
    }
    return { at: new Date().toISOString(), disks, ...(pc ? { pc } : {}), ...(defender ? { defender } : {}), ...(firewall ? { firewall } : {}), tables, pup, media, screens, ...(sound ? { sound } : {}), ...(buttons ? { buttons } : {}), ...(hardwareDmd ? { hardwareDmd } : {}), ...(dof ? { dof } : {}), ...(vr ? { vr } : {}), ...(glasses3d ? { glasses3d } : {}), ...(remote ? { remote } : {}), vpx };
  }

  /** Relève tout en arrière-plan ; un relevé en cours n'est pas doublé. */
  function refresh(): Promise<void> {
    if (running) return running;
    const done = loopTask('santé de la borne'); // i18n-ignore : journal
    running = collect()
      .finally(done)
      .then((next) => {
        facts = next;
        try {
          saveHealthFacts(host.dataDir, next);
        } catch {
          // Données en lecture seule : le relevé reste en mémoire.
        }
      })
      .catch((error: Error) => console.error(`Santé de la borne : ${error.message}`)) // i18n-ignore : journal
      .finally(() => {
        running = undefined;
        if (awaitingFirst && facts && ctx.showing(build)) open(false);
        awaitingFirst = false;
        host.broadcast();
      });
    host.broadcast();
    return running;
  }

  /**
   * Premier relevé peu après le démarrage, puis régulièrement : la pastille suit sans qu'on ouvre
   * la page. `quiet` : pendant une partie (ou son chargement), le relevé attend le suivant.
   */
  function watch(quiet: () => boolean = () => false): void {
    const tick = () => {
      if (!quiet()) void refresh();
    };
    setTimeout(tick, FIRST_DELAY_MS).unref?.();
    setInterval(tick, EVERY_MS).unref?.();
  }

  // ---------- Cibles ----------

  /** Ce que fait chaque sorte de cible : health.test.ts vérifie qu'aucune n'est oubliée. */
  const OPEN: { [K in HealthTarget['kind']]: (target: Extract<HealthTarget, { kind: K }>) => void } = {
    system: (target) => ctx.runSystemItem(target.item, () => open()),
    doctor: (target) => ctx.openDoctor(target.file, () => open()),
    tables: () => openTables(),
    'install-vpx': () => {
      if (host.installVpx) host.installVpx();
      else ctx.runSystemItem('cabinet', () => open());
    },
    defender: () => (ctx.openDefender ? ctx.openDefender(() => open()) : ctx.runSystemItem('cabinet', () => open())),
    firewall: () => (ctx.openFirewall ? ctx.openFirewall(() => open()) : ctx.runSystemItem('sharing', () => open())),
    sheet: (target) => (ctx.openSheet ? ctx.openSheet(target.block, () => open()) : ctx.runSystemItem('tech-sheet', () => open())),
  };

  function go(target: HealthTarget): void {
    (OPEN[target.kind] as (t: HealthTarget) => void)(target);
  }

  /** Toutes les tables à revoir, au-delà de celles que la page montre : chacune vers son médecin. */
  function openTables(): void {
    ctx.openCustom(() => {
      const flagged = facts?.tables?.flagged ?? [];
      const back = () => open();
      const actions: Action[] = flagged.map((f) => ({
        label: f.title,
        detail: f.reason,
        tone: f.blocking ? 'error' : 'warning',
        icon: f.blocking ? 'close' : 'alert',
        opens: false as const, run: () => ctx.openDoctor(f.file, () => openTables()),
      }));
      return {
        heading: t('Tables à revoir'),
        icon: 'tables',
        lead: tn(flagged.length, '{n} table à revoir : son diagnostic dit quoi faire.', '{n} tables à revoir : le diagnostic de chacune dit quoi faire.'),
        sections: [],
        actions: [...actions, { label: t('Retour'), icon: 'back', run: back }],
        back,
      };
    });
  }

  // ---------- Page ----------

  /** Ouvre la page sur le dernier relevé, la sélection sur la première ligne qui pose problème, et relève à nouveau. */
  function open(check = true): void {
    awaitingFirst = !facts;
    const offset = ctx.performances ? 2 : 0;
    const lines: { state: HealthState }[] = tab === 'perf' && ctx.performances ? ctx.performances.page(offset, () => {}).lines : facts ? healthLines(facts) : [];
    const worst = lines.findIndex((l) => l.state === 'blocking');
    const first = worst >= 0 ? worst : lines.findIndex((l) => l.state === 'check');
    ctx.openCustom(build, first >= 0 ? first + offset : offset ? (tab === 'perf' ? 1 : 0) : 0);
    if (check && !running) void refresh();
  }

  /** Ouvre la page sur un onglet (Retour des écrans ouverts depuis l'onglet Performances). */
  function openTab(next: 'overview' | 'perf'): void {
    tab = next;
    open(false);
  }

  /** Les onglets en tête du bilan : chacun est une action, aux deux premières places. */
  function tabsOf(actions: Action[], overview: number): Built['tabs'] {
    const perf = ctx.performances;
    if (!perf) return undefined;
    actions.push({ label: t('Vue d’ensemble'), key: 'health-tab:overview', opens: false as const, run: () => openTab('overview') });
    actions.push({ label: t('Performances'), key: 'health-tab:perf', opens: false as const, run: () => openTab('perf') });
    return [
      { label: t('Vue d’ensemble'), count: String(overview), current: tab === 'overview', action: 0 },
      { label: t('Performances'), count: String(perf.count()), current: tab === 'perf', action: 1 },
    ];
  }

  function build(): Built {
    const back = () => {
      tab = 'overview';
      ctx.openSystem();
    };
    const lines = facts ? healthLines(facts) : [];
    const actions: Action[] = [];
    const tabs = tabsOf(actions, lines.filter((l) => l.state !== 'ok').length);
    const hint = t('Flippers : choisir · Valider : ouvrir · Retour : revenir');
    if (tab === 'perf' && ctx.performances) {
      const page = ctx.performances.page(actions.length, () => openTab('perf'));
      actions.push(...page.actions, { label: t('Retour'), icon: 'back', run: back });
      return { heading: SYSTEM_ITEMS.health.label, icon: SYSTEM_ITEMS.health.icon, sections: [], actions, back, tabs, health: page.view, hint };
    }
    const offset = actions.length;
    actions.push(...lines.map((l) => ({ label: l.go, detail: l.title, run: () => go(l.target) })));
    actions.push({ label: t('Vérifier maintenant'), icon: 'refresh', run: () => void refresh() });
    actions.push({ label: t('Retour'), icon: 'back', run: back });
    return {
      heading: SYSTEM_ITEMS.health.label,
      icon: SYSTEM_ITEMS.health.icon,
      lead: facts ? undefined : t('Premier relevé en cours : espace disque, tables, PuP-Packs, médias, écrans et VPX.'),
      sections: [],
      actions,
      back,
      tabs,
      health: facts ? view(lines, offset) : undefined,
      hint,
    };
  }

  function view(lines: HealthLine[], offset = 0): HealthView {
    const states: HealthState[] = ['blocking', 'check', 'ok'];
    return {
      counts: states.map((state) => ({ state, n: lines.filter((l) => l.state === state).length, ...healthStateLabel(state) })),
      when: running ? t('{age} · nouvelle vérification en cours…', { age: healthAge(facts!.at) }) : healthAge(facts!.at),
      busy: Boolean(running),
      groups: HEALTH_CHECKS.flatMap((check) => {
        const own = lines.flatMap((l, i) => (l.check === check ? [{ ...l, ...healthStateLabel(l.state), action: offset + i }] : []));
        if (!own.length) return [];
        const info = healthCheckInfo(check);
        return [{ title: info.title, icon: info.icon, meta: groupMeta(check), lines: own.map(({ state, title, detail, go, word, sign, tone, action }) => ({ state, title, detail, go, word, sign, tone, action })) }];
      }),
    };
  }

  /** Décompte à droite d'un intertitre : lecteurs, tables. */
  function groupMeta(check: (typeof HEALTH_CHECKS)[number]): string | undefined {
    if (check === 'disk') return tn(facts!.disks.length, '{n} lecteur', '{n} lecteurs');
    if (check === 'tables' && facts!.tables?.count) {
      const blocked = facts!.tables.flagged.filter((f) => f.blocking).length;
      const count = tn(facts!.tables.count, '{n} table', '{n} tables');
      return blocked ? t('{count} · {blocked}', { count, blocked: tn(blocked, '{n} ne démarre pas', '{n} ne démarrent pas') }) : count;
    }
    return undefined;
  }

  /** Sous l'entrée du menu : ce que dit le dernier relevé. */
  function summary(): string {
    if (!facts) return t('Espace disque, tables, médias, écrans et VPX en un coup d’œil');
    const lines = healthLines(facts);
    const blocking = lines.filter((l) => l.state === 'blocking').length;
    const check = lines.filter((l) => l.state === 'check').length;
    const parts = [blocking && tn(blocking, '{n} point bloquant', '{n} points bloquants'), check && tn(check, '{n} point à vérifier', '{n} points à vérifier')].filter(Boolean);
    return parts.length ? parts.join(' · ') : t('Tout est en ordre');
  }

  /**
   * Nouveau relevé de la fiche technique : le groupe « PC et Windows » suit aussitôt, sans refaire
   * tout le relevé (les tables, les médias).
   */
  function updatePc(pc: PcHealthFacts): void {
    if (!facts || running) return;
    facts = { ...facts, pc };
    try {
      saveHealthFacts(host.dataDir, facts);
    } catch {
      // Données en lecture seule : le relevé reste en mémoire.
    }
    host.broadcast();
  }

  return {
    open,
    /** La construction de la page, stable : l'entrée du Menu système la déclare (screen) pour la recherche. */
    build,
    refresh,
    summary,
    watch,
    updatePc,
    /** Un point bloquant dans le dernier relevé : pastille rouge sur l'entrée, jusqu'à la roue dentée. */
    attention: () => healthAttention(facts),
    /** Dernier relevé (essais). */
    facts: () => facts,
    /** Un relevé est en cours (essais). */
    running: () => Boolean(running),
  };
}
