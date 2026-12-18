// Santé de la borne (Menu système > Ma borne) : un bilan qui réunit ce que d'autres écrans
// savent déjà, sans le recalculer autrement. L'espace disque des lecteurs qui comptent
// (tables, téléchargements, données) ; les tables qui ne démarrent pas, d'après le médecin
// (doctor.ts, playable.ts) ; les PuP-Packs que le médecin voit éteints en partie (cause et
// réparation) ; les médias que VPinMediaDB peut fournir, d'après l'index déjà
// téléchargé (mediadb.ts, aucun réseau) ; la configuration de la borne retenue contre les
// écrans branchés (configurations.ts), et le sens des tables en partie (gameorientation.ts) ; la version de VPX installée contre celle que Cyber
// Pinball connaît (manifeste de l'installeur, aucun réseau) ; le PC et Windows, d'après le relevé de la
// fiche technique (techsheet.ts : fréquence des écrans, redémarrage en attente, alimentation, pilote).
//
// L'application relève les faits en tâche de fond et les garde (app/src/health.ts) ; ce
// module en tire les lignes, chacune avec son état (OK, À vérifier, Bloquant) et ce qu'elle
// ouvre pour réparer : une entrée du menu système, le médecin d'une table, l'installation
// de VPX. health.test.ts vérifie chaque état et que chaque ligne mène à un écran réel.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { compareVersions } from './acquisition';
import { vpxAudioSettings } from './audio';
import { twinJoysticks, twinJoysticksAdvice, twinJoysticksInUse } from './buttons';
import { activeConfiguration, chooseConfiguration, chosenId, scoreConfiguration, type CabinetSet } from './configurations';
import type { DefenderHealthFacts } from './defender';
import { firewallLines, type FirewallHealthFacts } from './firewall-health';
import type { HardwareDmdFacts } from './dmd';
import type { Finding } from './doctor';
import { formatSize } from './fileops';
import { orientationFacts, orientationVerdict, type OrientationFacts } from './gameorientation';
import { formatDate, formatList, language, t, tn, type Language } from './i18n';
import type { IconName } from './icons';
import { matchScreens } from './match';
import { ROLES, type Cabinet, type CabinetAudio, type ObservedAudioOutput, type ObservedDisplay, type RoleId } from './model';
import { playBlockers } from './playable';
import { systemPathOf, type SystemItemId } from './systemmenu';
import { taskbarMomentLabel, type TaskbarFacts } from './taskbarguard';
import { remoteNameSummary, type RemoteNameFacts } from './remote-name';
import { pcLines, type PcHealthFacts, type TechBlockId } from './techsheet';
import { vpxDisplayName, type VpxDisplayIdFormat } from './vpx';
import { airLinkOverWifi, type LinkTransport, type PcNetwork } from './vr-reseau';
import { nvidia3dVisionIssues, nvidia3dVisionReadyText, type Nvidia3dVisionFacts } from './nvidia3dvision';

export type HealthState = 'ok' | 'check' | 'blocking';

/** Les contrôles, dans l'ordre de la page. */
export const HEALTH_CHECKS = ['disk', 'pc', 'tables', 'pup', 'media', 'screens', 'sound', 'buttons', 'dmd', 'dof', 'remote', 'vr', 'glasses3d', 'vpx', 'firewall'] as const;
export type HealthCheckId = (typeof HEALTH_CHECKS)[number];

/** Où mène une ligne. */
export type HealthTarget =
  /** Une entrée du menu système (Téléchargements, Médias manquants, Configuration de la borne…). */
  | { kind: 'system'; item: SystemItemId }
  /** Le médecin de cette table. */
  | { kind: 'doctor'; file: string }
  /** Les tables à revoir au-delà de celles que la page montre, chacune vers son médecin. */
  | { kind: 'tables' }
  /** Télécharger et installer la version de VPX que Cyber Pinball connaît. */
  | { kind: 'install-vpx' }
  /** Un bloc de la fiche technique (PC, Windows, Écrans…). */
  | { kind: 'sheet'; block: TechBlockId }
  /** L'écran de Defender : l'état de l'exclusion de VPX, la poser ou la retirer (defender-menu.ts). */
  | { kind: 'defender' }
  /** L'écran « Pare-feu de Windows » : l'état des règles, les autoriser (friends-menu.ts). */
  | { kind: 'firewall' };

/** Chaque sorte de cible : l'application en ouvre une pour chacune (app/src/health.ts). */
export const HEALTH_TARGET_KINDS = ['system', 'doctor', 'tables', 'install-vpx', 'sheet', 'defender', 'firewall'] as const satisfies readonly HealthTarget['kind'][];

export interface HealthLine {
  check: HealthCheckId;
  state: HealthState;
  title: string;
  detail?: string;
  /** Ce que la ligne ouvre, écrit sous le détail (« Médecin de la table »). */
  go: string;
  target: HealthTarget;
}

// ---------- Faits relevés ----------

/** Ce qu'un lecteur porte de Cyber Pinball. */
export type DiskUse = 'tables' | 'downloads' | 'data';

export interface DiskFact {
  /** Racine du lecteur (« D:\ »). */
  root: string;
  uses: DiskUse[];
  /** Octets libres et capacité ; absents si le lecteur ne répond pas (débranché). */
  free?: number;
  total?: number;
}

/** Une table à revoir : ce qui l'empêche de démarrer, ou ce qui mérite un coup d'œil. */
export interface TableHealth {
  file: string;
  title: string;
  /** Le premier constat qui compte, tel que le médecin le dit. */
  reason: string;
  /** Constats du médecin qui empêchent de jouer (playBlockers) ; sinon à vérifier. */
  blocking: boolean;
}

export interface TablesFacts {
  count: number;
  /** Les tables bloquées d'abord. */
  flagged: TableHealth[];
  /** Tables dont le script n'a jamais été lu : la ROM qu'elles demandent n'est pas connue. */
  unanalysed: number;
}

export interface MediaFacts {
  /** Date de l'index de VPinMediaDB gardé ; absente : jamais téléchargé. */
  index?: string;
  /** Tables à qui VPinMediaDB peut ajouter au moins un média, et combien de médias en tout. */
  tables: number;
  medias: number;
}

export interface ScreensFacts {
  /** Configurations enregistrées. */
  configurations: number;
  /** Configuration retenue (active) ; absente : aucune configuration enregistrée. */
  active?: { name: string; total: number; found: number; missing: string[]; extra: number; playfieldFound: boolean };
  /** Une autre configuration correspondrait mieux aux écrans branchés. */
  better?: string;
  /** Écrans branchés. */
  plugged: number;
  /** Sens des tables en partie sur le playfield branché ; absent sans playfield reconnu ni bord du joueur. */
  orientation?: OrientationFacts;
  /**
   * Rôles dont les écrans portent le même nom pour une version de VPX qui ne repère les écrans
   * que par leur nom (10.8.1) : elle ouvre leurs fenêtres sur le premier de ces écrans.
   */
  homonyms?: { name: string; roles: RoleId[] }[];
  /** Barres des tâches de Windows passées devant les écrans pendant la session (taskbarguard.ts). */
  taskbars?: TaskbarFacts;
}

/** Une table dont le PuP-Pack ne se verra pas en partie, d'après son médecin. */
export interface PupHealth {
  file: string;
  title: string;
  /** Le constat, tel que le médecin le dit (« PuP-Pack coupé par le script de la table »). */
  reason: string;
  /** Réparé de lui-même avant la prochaine partie (PUP_PLAY_REPAIRS), sinon à faire dans le médecin. */
  auto: boolean;
}

export interface PupFacts {
  /** Tables qui ont un dossier pupvideos. */
  packs: number;
  flagged: PupHealth[];
}

export interface VpxFacts {
  /** Version installée et active ; absente : VPX n'est pas installé. */
  installed?: string;
  /** Version que Cyber Pinball installe (manifeste), sans réseau. */
  known?: string;
  /** Runtime Visual C++ de Windows (vc-runtime.ts) : absent ou trop ancien, VPX ne démarre pas. */
  runtime?: { ok: boolean; detail?: string };
  /**
   * Fichiers de VPX qui ne sont plus ceux de son archive (un autre VPX copié par-dessus), décrits :
   * « SDL364.dll 3.2.18.0 ». VPX peut alors s'arrêter dès son démarrage, sur toutes les tables.
   */
  changedFiles?: string[];
}

/**
 * Boutons de la borne (buttons.ts) : cartes identiques dont la borne se sert, que VPX ne distingue
 * que par leur ordre de branchement. Absent tant que les joysticks n'ont pas été lus.
 */
export interface ButtonsHealthFacts {
  /** Joysticks branchés, lus par la bibliothèque SDL de VPX. */
  joysticks: number;
  twins: { name: string; count: number }[];
}

/** Ce que la Santé retient des joysticks branchés et du relevé de la borne. */
export function buttonsHealthFacts(devices: readonly { id: string; name: string }[], cabinet: Pick<Cabinet, 'buttons' | 'navigation' | 'analog'> | undefined): ButtonsHealthFacts {
  return { joysticks: devices.length, twins: twinJoysticksInUse(twinJoysticks(devices), cabinet).map((g) => ({ name: g.name, count: g.devices.length })) };
}

/** LED et retours de la borne (dof.ts) : ce que DOF trouve, et ce qui l'empêchera d'allumer. */
export interface DofFacts {
  /** Contrôleurs branchés ou déclarés dans Cabinet.xml, en clair (« Pinscape (KL25Z) · 51 »). */
  controllers: string[];
  /** Fichiers directoutputconfig*.ini trouvés. */
  ini: number;
  /** Constats « à vérifier » (dofFindings, sévérité warning), tels quels. */
  problems: string[];
}

/**
 * Son de la borne : les points « à vérifier » que la synchronisation de VPinballX.ini trouve
 * (vpxAudioSettings, sévérité warning), qu'elle ne fait sinon qu'écrire au journal au démarrage.
 * Ainsi un surround en 7.1, qui coupe les sons sans place, se voit aussi d'une ancienne configuration.
 */
export interface SoundHealthFacts {
  problems: string[];
}

/** Les points du son à vérifier, d'après le plan de synchronisation de la borne ; undefined sans son configuré. */
export function soundHealthFacts(audio: CabinetAudio | undefined, observed: ObservedAudioOutput[] | undefined, frontRear = false): SoundHealthFacts | undefined {
  if (!audio || !observed) return undefined;
  return { problems: vpxAudioSettings(audio, observed, frontRear).findings.filter((f) => f.severity === 'warning').map((f) => f.message) };
}

export interface HealthFacts {
  /** Fin du relevé (ISO). */
  at: string;
  /**
   * Langue de ses textes (constats du médecin, DOF, runtime) : un relevé d'une autre langue est
   * oublié à la lecture, le suivant le refait (15 s après le démarrage, ou à l'ouverture de la page).
   */
  language?: Language;
  disks: DiskFact[];
  tables?: TablesFacts;
  /** PuP-Packs des tables ; absent d'un relevé plus ancien. */
  pup?: PupFacts;
  media?: MediaFacts;
  screens?: ScreensFacts;
  /** Son de la borne ; absent d'un relevé plus ancien ou sans son configuré. */
  sound?: SoundHealthFacts;
  /** Boutons de la borne : cartes identiques ; absent tant que les joysticks n'ont pas été lus. */
  buttons?: ButtonsHealthFacts;
  /** DMD réels (dmd.ts) : reconnus ou en wifi, et leurs pilotes ; absent sans DMD réel. */
  hardwareDmd?: HardwareDmdFacts;
  /** Absent d'un relevé plus ancien, ou sans dossier de DOF lisible. */
  dof?: DofFacts;
  /** Le réseau du casque (vr-reseau.ts) ; absent sans casque relevé. */
  vr?: VrNetworkFacts;
  /** Lunettes actives NVIDIA 3D Vision (nvidia3dvision.ts) ; absent tant qu'elles ne sont pas choisies dans Lunettes 3D. */
  glasses3d?: Nvidia3dVisionFacts;
  /** Le nom de la borne sur le réseau pour le téléphone gardé (remote-name.ts) ; absent hors réseau local. */
  remote?: RemoteNameFacts;
  /** Le PC et Windows, d'après le relevé de la fiche technique ; absent avant le premier. */
  pc?: PcHealthFacts;
  vpx: VpxFacts;
  /** Defender a ralenti une partie, ou une exclusion de VPX est posée (defender.ts) ; absent sinon. */
  defender?: DefenderHealthFacts;
  /** Les règles du pare-feu de Windows (firewall-health.ts) ; absent en jeu local, où le réseau des bornes est arrêté. */
  firewall?: FirewallHealthFacts;
}

/** Comment Link passe (dernière minute relevée par Oculus) et la carte réseau du PC. */
export interface VrNetworkFacts {
  transport?: LinkTransport;
  network?: PcNetwork;
  /** Tables sans source de fronton ou de DMD dans le casque (vr-sources.ts), « Titre (fronton, DMD) ». */
  noSource?: string[];
  /** Tables dont un cadre était mal rempli à la dernière partie (vr-ecrans.ts), « Titre (fronton 62 %) ». */
  poorFill?: string[];
}

// ---------- Seuils ----------

/** Sous 2 Go libres, un téléchargement de table avec son PuP-Pack ne passe plus : bloquant. */
export const DISK_BLOCKING_BYTES = 2 * 1024 ** 3;
/** Sous 10 Go, à vérifier avant la prochaine table. */
export const DISK_CHECK_BYTES = 10 * 1024 ** 3;
/** Tables montrées une par une ; au-delà, une ligne mène à la liste complète. */
export const HEALTH_TABLE_LINES = 5;

// ---------- Relevé de l'espace disque ----------

/** Lecteurs des dossiers qui comptent, un par racine, avec ce qu'ils portent. */
export function diskFacts(dirs: Partial<Record<DiskUse, string>>, measure: (dir: string) => { free: number; total: number } | undefined = diskSpace): DiskFact[] {
  const disks: DiskFact[] = [];
  for (const use of ['tables', 'downloads', 'data'] as const) {
    const dir = dirs[use];
    if (!dir) continue;
    const root = path.parse(path.resolve(dir)).root.toUpperCase();
    const known = disks.find((d) => d.root === root);
    if (known) {
      known.uses.push(use);
      continue;
    }
    disks.push({ root, uses: [use], ...measure(dir) });
  }
  return disks;
}

/** Octets libres et capacité du lecteur d'un dossier (le premier parent qui existe) ; undefined s'il ne répond pas. */
export function diskSpace(dir: string): { free: number; total: number } | undefined {
  let at = path.resolve(dir);
  while (!fs.existsSync(at)) {
    const up = path.dirname(at);
    if (up === at) return undefined;
    at = up;
  }
  try {
    const s = fs.statfsSync(at);
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch {
    return undefined;
  }
}

// ---------- Relevé des tables et des écrans ----------

/**
 * Constats du médecin qui, sans empêcher de jouer, demandent un coup d'œil : la table a planté, son script est
 * illisible, sa ROM joue trop bas, elle rame, un écran annexe plus lent bride ses parties, ses vidéos du DMD la
 * figent, elle a été enregistrée par un VPX plus récent que celui qui la joue (la partie est refusée avant de lancer
 * VPX, avec le moyen d'en choisir un autre).
 */
export const HEALTH_CHECK_FINDINGS = ['crashReport', 'scriptUnreadable', 'lowRomVolume', 'slowTable', 'screenCap', 'antivirusSlow', 'dmdVideosHeavy', 'tableTooNew', 'spikeVpx32', 'spikeVbsMissing', 'spikeNotRegistered', 'spikeEngineMissing', 'spikeCardMissing'] as const satisfies readonly Finding['code'][];

/**
 * Tables à revoir d'après les constats du médecin (`findings` undefined : script jamais lu).
 * Bloquée : un constat qui empêche de jouer (playBlockers) ; à vérifier : HEALTH_CHECK_FINDINGS.
 */
export function tablesFacts(tables: { file: string; title: string; findings?: readonly Pick<Finding, 'code' | 'severity' | 'title'>[] }[]): TablesFacts {
  const flagged: TableHealth[] = [];
  let unanalysed = 0;
  for (const table of tables) {
    if (!table.findings) {
      unanalysed++;
      continue;
    }
    const blocker = playBlockers(table.findings)[0];
    const check = table.findings.find((f) => (HEALTH_CHECK_FINDINGS as readonly string[]).includes(f.code));
    const reason = blocker ?? check;
    if (reason) flagged.push({ file: table.file, title: table.title, reason: reason.title, blocking: Boolean(blocker) });
  }
  flagged.sort((a, b) => Number(b.blocking) - Number(a.blocking) || a.title.localeCompare(b.title));
  return { count: tables.length, flagged, unanalysed };
}

/**
 * Constats du médecin qui empêchent un PuP-Pack de se voir en partie : pack introuvable ou mal
 * rangé, script qui le coupe, option absente ou faite pour une autre borne, pack qui cache le DMD,
 * journal de VPX qui ne l'a pas vu chargé. Ceux de simple information ne comptent pas.
 */
export const PUP_HEALTH_FINDINGS = [
  'pupMissing',
  'pupNotLoaded',
  'pupNested',
  'pupDisabledByScript',
  'scriptPatchStale',
  'pupOptionNotApplied',
  'pupOptionMismatch',
  'pupOptionUnsuited',
  'pupNoScreens',
  'pupDmdFrontUndo',
  'pupDmdInBackglass',
  'pupDmdBackToBackglass',
  'pupLayerOrder',
  'pupFileNames',
  'pupCaptureUnseen',
  'pupLog',
] as const satisfies readonly Finding['code'][];

/**
 * PuP-Packs à revoir : pour chaque table qui en a un (`hasPack`), le premier constat de
 * PUP_HEALTH_FINDINGS ; `autoRepairs` : ceux que le menu répare seul avant chaque partie.
 */
export function pupFacts(
  tables: { file: string; title: string; hasPack: boolean; findings?: readonly Pick<Finding, 'code' | 'severity' | 'title'>[] }[],
  autoRepairs: readonly string[] = [],
): PupFacts {
  const flagged: PupHealth[] = [];
  let packs = 0;
  for (const table of tables) {
    if (!table.hasPack) continue;
    packs++;
    const found = table.findings?.find((f) => f.severity !== 'info' && (PUP_HEALTH_FINDINGS as readonly string[]).includes(f.code));
    if (found) flagged.push({ file: table.file, title: table.title, reason: found.title, auto: autoRepairs.includes(found.code) });
  }
  flagged.sort((a, b) => a.title.localeCompare(b.title));
  return { packs, flagged };
}

/**
 * Écrans affectés à des rôles différents qui portent le même nom pour VPX (vpxDisplayName) :
 * une version qui ne les repère que par leur nom (`format` « name », VPX 10.8.1,
 * Window::GetDisplayConfig) prend le premier, et y ouvre les fenêtres des deux rôles. Le fronton
 * et le DMD se superposent alors sur un écran, l'autre reste au menu : les vidéos d'un PuP-Pack
 * faites pour le DMD se perdent derrière le fronton (poste à deux PL2294H, 27 octobre 2026).
 */
export function homonymousRoles(
  roles: Partial<Record<RoleId, string>>,
  saved: Parameters<typeof matchScreens>[0],
  observed: ObservedDisplay[],
  format: VpxDisplayIdFormat | undefined,
): { name: string; roles: RoleId[] }[] {
  if (format !== 'name') return [];
  const match = matchScreens(saved, observed);
  const byName = new Map<string, { displays: ObservedDisplay[]; roles: RoleId[] }>();
  for (const role of ROLES) {
    const fp = roles[role.id];
    const display = fp ? match.matched.get(fp) : undefined;
    if (!display) continue;
    const name = vpxDisplayName(display);
    const entry = byName.get(name) ?? { displays: [], roles: [] };
    if (!entry.displays.includes(display)) entry.displays.push(display);
    entry.roles.push(role.id);
    byName.set(name, entry);
  }
  // Deux rôles sur un même écran (zones) sont voulus : seuls comptent des écrans distincts.
  return [...byName].filter(([, e]) => e.displays.length > 1).map(([name, e]) => ({ name, roles: e.roles }));
}

/** Configuration retenue (active) contre les écrans branchés, et celle que la reconnaissance choisirait aujourd'hui. */
export function screensFacts(set: CabinetSet | undefined, observed: ObservedDisplay[], format?: VpxDisplayIdFormat): ScreensFacts {
  const configurations = set?.configurations.length ?? 0;
  const active = set && activeConfiguration(set);
  if (!set || !active) return { configurations, plugged: observed.length };
  const score = scoreConfiguration(active, observed);
  const chosen = chosenId(chooseConfiguration(set, observed));
  const orientation = orientationFacts(active, observed);
  const homonyms = homonymousRoles(active.roles, active.screens, observed, format);
  return {
    configurations,
    plugged: observed.length,
    active: {
      name: active.name,
      total: score.total,
      found: score.serial + score.port + score.model,
      missing: score.missing.map((s) => s.label),
      extra: score.extra.length,
      playfieldFound: score.playfieldFound,
    },
    better: chosen && chosen !== active.id ? set.configurations.find((c) => c.id === chosen)?.name : undefined,
    ...(orientation && { orientation }),
    ...(homonyms.length && { homonyms }),
  };
}

// ---------- Lignes ----------

const SYSTEM = (item: SystemItemId): HealthTarget => ({ kind: 'system', item });

function useLabel(use: DiskUse): string {
  switch (use) {
    case 'tables':
      return t('tables');
    case 'downloads':
      return t('téléchargements');
    case 'data':
      return t('données de Cyber Pinball');
  }
}

/** Lettre du lecteur (« D: »), ou sa racine telle quelle (partage réseau). */
function driveName(root: string): string {
  return /^[A-Z]:\\$/.test(root) ? root.slice(0, 2) : root;
}

export function diskLines(disks: DiskFact[]): HealthLine[] {
  return disks.map((d) => {
    const title = t('{drive} — {uses}', { drive: driveName(d.root), uses: d.uses.map(useLabel).join(t(', ')) });
    if (d.free === undefined) {
      // Le lecteur des tables ne répond plus (disque externe débranché) : rien ne démarre.
      const blocking = d.uses.includes('tables');
      return {
        check: 'disk',
        state: blocking ? 'blocking' : 'check',
        title,
        detail: t('Le lecteur ne répond pas : débranché, ou plus accessible'),
        go: t('Faire de la place — Téléchargements'),
        target: SYSTEM('downloads'),
      };
    }
    const space = d.total ? t('{free} libres sur {total}', { free: formatSize(d.free), total: formatSize(d.total) }) : t('{free} libres', { free: formatSize(d.free) });
    const state: HealthState = d.free < DISK_BLOCKING_BYTES ? 'blocking' : d.free < DISK_CHECK_BYTES ? 'check' : 'ok';
    return {
      check: 'disk',
      state,
      title,
      detail: state === 'ok' ? space : t('{space} : moins de {limit}', { space, limit: formatSize(state === 'blocking' ? DISK_BLOCKING_BYTES : DISK_CHECK_BYTES) }),
      go: state === 'ok' ? t('Téléchargements') : t('Faire de la place — Téléchargements'),
      target: SYSTEM('downloads'),
    };
  });
}

export function tableLines(facts: TablesFacts): HealthLine[] {
  if (!facts.count) return [{ check: 'tables', state: 'check', title: t('Aucune table'), detail: t('Rien à jouer pour l’instant'), go: t('Ajouter une table'), target: SYSTEM('add-table') }];
  const lines: HealthLine[] = facts.flagged.slice(0, HEALTH_TABLE_LINES).map((f) => ({
    check: 'tables',
    state: f.blocking ? 'blocking' : 'check',
    title: f.title,
    detail: f.reason,
    go: t('Ouvrir le diagnostic de la table'),
    target: { kind: 'doctor', file: f.file },
  }));
  const more = facts.flagged.slice(HEALTH_TABLE_LINES);
  if (more.length) {
    lines.push({
      check: 'tables',
      state: more.some((f) => f.blocking) ? 'blocking' : 'check',
      title: tn(more.length, '… et {n} autre table', '… et {n} autres tables'),
      detail: more.slice(0, 3).map((f) => f.title).join(t(', ')) + (more.length > 3 ? '…' : ''),
      go: t('Voir toutes les tables à revoir'),
      target: { kind: 'tables' },
    });
  }
  if (facts.unanalysed) {
    lines.push({
      check: 'tables',
      state: 'check',
      title: tn(facts.unanalysed, '{n} table jamais analysée', '{n} tables jamais analysées'),
      detail: t('Leur script n’a pas encore été lu : la ROM qu’elles demandent n’est pas connue'),
      go: t('Lire les scripts — Bibliothèque de ROM'),
      target: SYSTEM('roms'),
    });
  }
  if (!lines.length) {
    lines.push({
      check: 'tables',
      state: 'ok',
      title: t('Aucune ROM demandée ne manque'),
      detail: tn(facts.count, '{n} table, selon les scripts analysés', '{n} tables, selon les scripts analysés'),
      go: t('Bibliothèque de ROM'),
      target: SYSTEM('roms'),
    });
  }
  return lines;
}

/**
 * PuP-Packs : une ligne par table dont le pack ne se verra pas, vers son médecin (la cause et la
 * réparation en un geste) ; une ligne OK quand tous sont prêts ; rien sans aucun pack.
 */
export function pupLines(facts: PupFacts): HealthLine[] {
  if (!facts.packs) return [];
  const go = t('Ouvrir le diagnostic de la table');
  const lines: HealthLine[] = facts.flagged.map((f) => ({
    check: 'pup',
    state: 'check',
    title: f.title,
    detail: f.auto ? t('{reason} — réparé de lui-même avant la prochaine partie', { reason: f.reason }) : f.reason,
    go,
    target: { kind: 'doctor', file: f.file },
  }));
  if (!lines.length) {
    lines.push({
      check: 'pup',
      state: 'ok',
      title: tn(facts.packs, '{n} PuP-Pack prêt', '{n} PuP-Packs prêts'),
      detail: t('Rangés sous le nom que cherche la table, option faite pour la borne, allumés par le script'),
      go: t('Ajouter une table'),
      target: SYSTEM('add-table'),
    });
  }
  return lines;
}

export function mediaLines(facts: MediaFacts): HealthLine[] {
  const go = t('Voir les médias manquants');
  const target = SYSTEM('missing-media');
  if (!facts.index) {
    return [{ check: 'media', state: 'check', title: t('Jamais cherché sur VPinMediaDB'), detail: t('« Trouver les médias manquants » télécharge son index (environ 2 Mo) et propose ce qui manque à chaque table'), go, target }];
  }
  const day = formatDate(facts.index);
  if (!facts.tables) return [{ check: 'media', state: 'ok', title: t('Rien à compléter depuis VPinMediaDB'), detail: t('Selon l’index gardé, du {day}', { day }), go, target }];
  return [
    {
      check: 'media',
      state: 'check',
      title: tn(facts.tables, 'VPinMediaDB a des médias pour {n} table', 'VPinMediaDB a des médias pour {n} tables'),
      detail: tn(facts.medias, '{n} média qui leur manque (index du {day})', '{n} médias qui leur manquent (index du {day})', { day }),
      go,
      target,
    },
  ];
}

export function screensLines(facts: ScreensFacts): HealthLine[] {
  return [...configurationLines(facts), ...(facts.taskbars ? taskbarLines(facts.taskbars) : [])];
}

/**
 * Barres des tâches que le gardien a dû remettre derrière le menu (taskbarguard.ts) : rien sans
 * incident ; à vérifier si Windows en remettait une devant sans cesse (masquée pour la session).
 */
function taskbarLines(facts: TaskbarFacts): HealthLine[] {
  if (!facts.repaired) return [];
  const go = t('Ouvrir la configuration de la borne');
  const target = SYSTEM('cabinet');
  const journal = t('le journal logs\\ecrans.txt dit, à chaque bascule, quelle fenêtre était devant chaque écran');
  if (facts.hidden.length) {
    const screens = formatList(facts.hidden.map((name) => t('« {name} »', { name })), 'and');
    return [
      {
        check: 'screens',
        state: 'check',
        title: t('Windows remettait la barre des tâches devant {screens}', { screens }),
        detail: t('Remise derrière plusieurs fois en quelques secondes, elle est masquée jusqu’au bureau Windows ou à la fermeture de Cyber Pinball ; {journal}', { journal }),
        go,
        target,
      },
    ];
  }
  const last = facts.last ? t('la dernière sur « {screen} » ({moment})', { screen: facts.last.screen, moment: taskbarMomentLabel(facts.last.moment) }) : '';
  return [
    {
      check: 'screens',
      state: 'ok',
      title: tn(facts.repaired, 'Barre des tâches remise derrière le front-end une fois', 'Barre des tâches remise derrière le front-end {n} fois'),
      detail: [t('Windows l’avait fait passer devant un écran, le gardien des écrans l’a remise derrière'), last, journal].filter(Boolean).join(t(' ; ')),
      go,
      target,
    },
  ];
}

function configurationLines(facts: ScreensFacts): HealthLine[] {
  const go = t('Ouvrir la configuration de la borne');
  const target = SYSTEM('cabinet');
  const line = (state: HealthState, title: string, detail: string): HealthLine[] => [{ check: 'screens', state, title, detail, go, target }];
  const plugged = tn(facts.plugged, '{n} écran branché', '{n} écrans branchés');
  const a = facts.active;
  if (!a) return line('blocking', t('Aucune configuration de la borne'), t('{plugged} ; l’assistant les décrit une fois pour toutes', { plugged }));
  const name = t('« {name} »', { name: a.name });
  const found = tn(a.found, '{n} écran sur {total} retrouvé', '{n} écrans sur {total} retrouvés', { total: a.total });
  const missing = a.missing.length ? tn(a.missing.length, 'introuvable : {names}', 'introuvables : {names}', { names: a.missing.map((m) => t('« {name} »', { name: m })).join(t(', ')) }) : '';
  const better = facts.better ? t('« {better} » correspondrait aux écrans branchés', { better: facts.better }) : '';
  const parts = [found, missing, a.extra ? tn(a.extra, '{n} écran branché en plus', '{n} écrans branchés en plus') : '', a.found ? '' : better].filter(Boolean).join(t(' ; '));
  if (!a.found) return line('blocking', t('{name} : aucun de ses écrans n’est branché', { name }), parts);
  if (!a.playfieldFound) return line('blocking', t('{name} : l’écran du playfield est introuvable', { name }), parts);
  const sense = [...(facts.orientation ? orientationLines(facts.orientation) : []), ...homonymLines(facts.homonyms ?? [])];
  if (facts.better) return [...line('check', t('{name} retenue, « {better} » correspondrait mieux', { name, better: facts.better }), parts), ...sense];
  if (a.missing.length) return [...line('check', t('{name} retrouvée en partie', { name }), parts), ...sense];
  return [...line('ok', t('{name} reconnue', { name }), parts), ...sense];
}

/**
 * Écrans que VPX confond (homonymousRoles) : ses fenêtres de ces rôles s'ouvrent toutes sur le
 * premier. Le menu les ramène sur l'écran de leur rôle à chaque partie (vpxWindowMoves), sauf
 * celle du playfield, la fenêtre du rendu, jamais déplacée : la ligne dit lequel reste en jeu.
 */
function homonymLines(homonyms: { name: string; roles: RoleId[] }[]): HealthLine[] {
  return homonyms.map((h) => {
    const roles = formatList(h.roles.map((id) => ROLES.find((r) => r.id === id)?.label ?? id), 'and');
    return {
      check: 'screens',
      state: 'check',
      title: t('VPX confond deux écrans « {name} »', { name: h.name }),
      detail: h.roles.includes('playfield')
        ? t('Il repère les écrans par leur seul nom et ouvre {roles} sur le premier : le fronton, le DMD et le topper sont recalés à chaque partie, pas le playfield, qui peut s’ouvrir sur l’écran d’un autre rôle', { roles })
        : t('Il repère les écrans par leur seul nom et ouvre {roles} sur le premier : recalé à chaque partie, chaque fenêtre est ramenée sur l’écran de son rôle', { roles }),
      go: t('Ouvrir la configuration de la borne'),
      target: SYSTEM('cabinet'),
    };
  });
}

/** Sens des tables en partie : « Orientation et taille du playfield » le règle de nouveau. */
function orientationLines(facts: OrientationFacts): HealthLine[] {
  const verdict = orientationVerdict(facts);
  return [{ check: 'screens', state: verdict.state, title: verdict.title, detail: verdict.detail, go: t('Ouvrir la configuration de la borne'), target: SYSTEM('cabinet') }];
}

/** DMD réels : un pilote manquant empêche VPX de les ouvrir (écran noir en partie). Prise en charge en bêta. */
export function hardwareDmdLines(facts: HardwareDmdFacts): HealthLine[] {
  if (!facts.devices.length && !facts.problems.length) return [];
  const go = t('Ouvrir DMD réel');
  const target = SYSTEM('hardware-dmd');
  if (facts.problems.length) return facts.problems.map((title) => ({ check: 'dmd', state: 'check', title, go, target }));
  return [
    {
      check: 'dmd',
      state: 'ok',
      title: t('DMD réel prêt : {devices}', { devices: facts.devices.join(', ') }),
      // Sans « Image du front-end », la Santé dit où l'allumer : un joueur équipé n'a pas à le deviner.
      detail: facts.menu
        ? t('VPX l’alimente pendant les parties, le front-end entre elles (prise en charge en bêta)')
        : t('VPX l’alimente pendant les parties ; « Image du front-end » lui fait aussi montrer le front-end (prise en charge en bêta)'),
      go,
      target,
    },
  ];
}

/**
 * Boutons de la borne : une ligne « à vérifier » par modèle de carte branché en plusieurs
 * exemplaires dont viennent des boutons ou le lanceur ; sinon une ligne « prêt » avec les joysticks lus.
 */
export function buttonsLines(facts: ButtonsHealthFacts): HealthLine[] {
  const go = t('Ouvrir Commandes de la borne');
  const target = SYSTEM('controls');
  if (!facts.twins.length) {
    const title = facts.joysticks ? tn(facts.joysticks, '{n} joystick lu', '{n} joysticks lus') : t('Aucun joystick branché : boutons du clavier');
    return [{ check: 'buttons', state: 'ok', title, go, target }];
  }
  return facts.twins.map((twin) => ({
    check: 'buttons',
    state: 'check',
    title: t('Cartes de boutons identiques : {name}', { name: twin.name || t('joystick') }),
    detail: twinJoysticksAdvice({ name: twin.name, devices: new Array<string>(twin.count).fill('') }),
    go,
    target,
  }));
}

/**
 * LED et retours (DOF) : rien sur une borne sans contrôleur ni configuration (DOF est facultatif) ;
 * sinon une ligne par point à vérifier, ou une ligne « prêt ». Chacune ouvre « LED et retours (DOF) ».
 */
export function dofLines(facts: DofFacts): HealthLine[] {
  if (!facts.controllers.length && !facts.ini && !facts.problems.length) return [];
  const go = t('Ouvrir LED et retours (DOF)');
  const target = SYSTEM('dof');
  if (facts.problems.length) return facts.problems.map((title) => ({ check: 'dof', state: 'check', title, go, target }));
  return [
    {
      check: 'dof',
      state: 'ok',
      title: t('DOF prêt : {controllers}', { controllers: facts.controllers.join(', ') || t('aucun contrôleur branché') }),
      detail: tn(facts.ini, '{n} fichier de configuration du configtool', '{n} fichiers de configuration du configtool'),
      go,
      target,
    },
  ];
}

/** Son de la borne : une ligne par point à vérifier, chacune vers la configuration de la borne (étape Son) ; rien sinon. */
export function soundLines(facts: SoundHealthFacts): HealthLine[] {
  const go = t('Ouvrir la configuration de la borne');
  const target = SYSTEM('cabinet');
  return facts.problems.map((title) => ({ check: 'sound', state: 'check', title, go, target }));
}

/**
 * Casque : Air Link alors que le PC est lui-même en Wi-Fi (deux sauts sans fil : le casque perd des images,
 * diagnostic du 11 novembre 2026), à vérifier ; sinon une ligne « prêt » ; rien tant que Link n'a rien relevé.
 */
export function vrLines(facts: VrNetworkFacts): HealthLine[] {
  const sources: HealthLine[] = facts.noSource?.length
    ? [
        {
          check: 'vr',
          state: 'check',
          title: tn(facts.noSource.length, 'VR : pas de source DMD ou fronton pour {n} table', 'VR : pas de source DMD ou fronton pour {n} tables'),
          detail: formatList(facts.noSource.slice(0, 4)),
          go: t('Ouvrir Médias manquants'),
          target: SYSTEM('missing-media'),
        },
      ]
    : [];
  const fill: HealthLine[] = facts.poorFill?.length
    ? [
        {
          check: 'vr',
          state: 'check',
          title: tn(facts.poorFill.length, 'VR : écran mal rempli pour {n} table', 'VR : écrans mal remplis pour {n} tables'),
          detail: t('{list} ; en partie : Pause, « Ajuster les écrans »', { list: formatList(facts.poorFill.slice(0, 4)) }),
          go: t('Ouvrir Réalité virtuelle'),
          target: SYSTEM('vr'),
        },
      ]
    : [];
  return [...sources, ...fill, ...vrLinkLines(facts)];
}

function vrLinkLines(facts: VrNetworkFacts): HealthLine[] {
  if (!facts.transport) return [];
  const go = t('Ouvrir Réalité virtuelle');
  const target = SYSTEM('vr');
  if (airLinkOverWifi(facts.transport, facts.network))
    return [
      {
        check: 'vr',
        state: 'check',
        title: t('Air Link sur un PC en Wi-Fi'),
        detail: t('Le casque perd des images : relie le PC au routeur par un câble Ethernet, ou passe au câble USB Link ({adapter})', { adapter: facts.network!.adapter }),
        go,
        target,
      },
    ];
  const title = facts.transport === 'cable' ? t('Link par câble USB') : facts.network ? t('Air Link, PC relié par câble') : t('Air Link');
  return [{ check: 'vr', state: 'ok', title, ...(facts.network ? { detail: facts.network.adapter } : {}), go, target }];
}

/**
 * Lunettes actives NVIDIA 3D Vision, choisies dans Lunettes 3D : une ligne « à vérifier » par manque
 * (pilote, stéréo, émetteur, écran principal), avec sa marche à suivre ; sinon une ligne « prêt ».
 */
export function glasses3dLines(facts: Nvidia3dVisionFacts): HealthLine[] {
  const go = t('Ouvrir Lunettes 3D');
  const target = SYSTEM('anaglyph');
  const issues = nvidia3dVisionIssues(facts);
  if (issues.length) return issues.map((issue) => ({ check: 'glasses3d', state: 'check', title: issue.title, detail: issue.steps.join(t(' ; ')), go, target }));
  // Rien ne manque : « prête » seulement si tout a été vérifié, sinon ce qui ne l'a pas été (à vérifier).
  const ready = nvidia3dVisionReadyText(facts);
  return [{ check: 'glasses3d', state: ready.complete ? 'ok' : 'check', title: ready.text, detail: ready.detail, go, target }];
}

/**
 * Télécommande du téléphone : le nom de la borne sur le réseau (remote-name.ts). Un cas qui le fait
 * tomber, ou un téléphone qui ne le trouve pas, est à vérifier ; tout mène à l'écran de la
 * télécommande, qui porte la correction possible (« Rouvrir le nom dans le pare-feu »).
 */
export function remoteLines(facts: RemoteNameFacts): HealthLine[] {
  const s = remoteNameSummary(facts);
  return [{ check: 'remote', state: s.state, title: s.title, detail: s.detail, go: t('Ouvrir Télécommande du téléphone'), target: SYSTEM('phone-remote') }];
}

export function vpxLines(facts: VpxFacts): HealthLine[] {
  const install = (version: string | undefined) => (version ? t('Installer VPX {version}', { version }) : t('Installer VPX'));
  if (!facts.installed) {
    return [{ check: 'vpx', state: 'blocking', title: t('Visual Pinball X n’est pas installé'), detail: t('Aucune table ne peut démarrer'), go: install(facts.known), target: { kind: 'install-vpx' } }];
  }
  const title = t('VPX {version} installé', { version: facts.installed });
  if (facts.runtime && !facts.runtime.ok) {
    return [
      {
        check: 'vpx',
        state: 'blocking',
        title: t('Il manque le runtime Visual C++ : VPX ne démarre pas'),
        detail: facts.runtime.detail ? t('Runtime de Microsoft : {detail}', { detail: facts.runtime.detail }) : t('Runtime de Microsoft absent de Windows'),
        go: t('Installer le runtime Visual C++'),
        target: { kind: 'install-vpx' },
      },
    ];
  }
  if (facts.changedFiles?.length) {
    const files = facts.changedFiles.slice(0, 3).join(', ') + (facts.changedFiles.length > 3 ? '…' : '');
    return [
      {
        check: 'vpx',
        state: 'check',
        title: tn(facts.changedFiles.length, 'VPX {version} : un fichier modifié hors de Cyber Pinball', 'VPX {version} : {n} fichiers modifiés hors de Cyber Pinball', { version: facts.installed }),
        detail: t('{files} : VPX peut s’arrêter dès son démarrage, sur toutes les tables', { files }),
        go: t('Remettre les fichiers d’origine'),
        target: { kind: 'install-vpx' },
      },
    ];
  }
  if (facts.known && compareVersions(facts.installed, facts.known) < 0) {
    return [
      {
        check: 'vpx',
        state: 'check',
        title,
        detail: t('Cyber Pinball connaît {version} : l’installer garde l’ancienne version à côté', { version: facts.known }),
        go: install(facts.known),
        target: { kind: 'install-vpx' },
      },
    ];
  }
  return [{ check: 'vpx', state: 'ok', title, detail: t('La plus récente que Cyber Pinball connaisse, sans chercher en ligne'), go: t('Ouvrir les réglages de VPX'), target: SYSTEM('vpx-settings') }];
}

/**
 * Defender (defender.ts) : une partie ralentie par l'antivirus de Windows, l'exclusion de VPX posée et ce que la
 * partie suivante en a dit, ou (rien de mesuré) l'exclusion non posée, toujours atteignable. Une seule ligne, dans le
 * groupe de VPX ; elle mène à l'écran de Defender.
 */
export function defenderLines(facts: DefenderHealthFacts): HealthLine[] {
  const go = (kind: DefenderHealthFacts['status']) => (kind === 'ok' || kind === 'unchecked' ? t('Voir l’exclusion de VPX') : t('Exclure VPX de l’analyse de Defender'));
  const hit = facts.lastHit ? tn(facts.lastHit.stalls, '{table} : {n} à-coup à la dernière partie touchée', '{table} : {n} à-coups à la dernière partie touchée', { table: facts.lastHit.table, n: facts.lastHit.stalls }) : undefined;
  const base = { check: 'vpx', go: go(facts.status), target: { kind: 'defender' } } as const;
  switch (facts.status) {
    case 'ok':
      return [{ ...base, state: 'ok', title: t('VPX est exclu de l’analyse de Defender'), detail: t('La partie suivante a confirmé que ça marche') }];
    case 'unchecked':
      return [{ ...base, state: 'ok', title: t('VPX est exclu de l’analyse de Defender'), detail: t('La prochaine partie mesurée le confirmera') }];
    case 'failed':
      return [{ ...base, state: 'check', title: t('L’exclusion de VPX ne sert à rien ici'), detail: t('Defender a encore ralenti une partie : retire-la') }];
    case 'stale':
      return [{ ...base, state: 'check', title: t('L’exclusion de VPX vise une autre version'), detail: t('Une seule autorisation la remplace par celle de la version installée') }];
    case 'none':
      // Sans partie touchée : un point neutre (jamais de pastille), pour que l'exclusion reste atteignable d'avance.
      if (!hit) return [{ ...base, state: 'ok', title: t('VPX n’est pas exclu de l’analyse de Defender'), detail: t('À poser si Defender ralentit des tables : Cyber Pinball le mesure à chaque partie') }];
      return [{ ...base, state: 'check', title: t('Defender ralentit des tables'), detail: hit }];
  }
}

/** Toutes les lignes, contrôle par contrôle ; un contrôle sans fait relevé (pas de racine, pas de modèle de borne) est omis. */
export function healthLines(facts: HealthFacts): HealthLine[] {
  return [
    ...diskLines(facts.disks),
    ...(facts.pc ? pcLines(facts.pc) : []),
    ...(facts.tables ? tableLines(facts.tables) : []),
    ...(facts.pup ? pupLines(facts.pup) : []),
    ...(facts.media ? mediaLines(facts.media) : []),
    ...(facts.screens ? screensLines(facts.screens) : []),
    ...(facts.sound ? soundLines(facts.sound) : []),
    ...(facts.buttons ? buttonsLines(facts.buttons) : []),
    ...(facts.hardwareDmd ? hardwareDmdLines(facts.hardwareDmd) : []),
    ...(facts.dof ? dofLines(facts.dof) : []),
    ...(facts.remote ? remoteLines(facts.remote) : []),
    ...(facts.vr ? vrLines(facts.vr) : []),
    ...(facts.glasses3d ? glasses3dLines(facts.glasses3d) : []),
    ...vpxLines(facts.vpx),
    ...(facts.defender ? defenderLines(facts.defender) : []),
    ...(facts.firewall ? firewallLines(facts.firewall) : []),
  ];
}

/** Un point bloquant : pastille rouge sur l'entrée, jusqu'à la roue dentée. */
export function healthAttention(facts: HealthFacts | undefined): boolean {
  return Boolean(facts && healthLines(facts).some((l) => l.state === 'blocking'));
}

/** Intertitre et icône de chaque contrôle. */
export function healthCheckInfo(check: HealthCheckId): { title: string; icon: IconName } {
  switch (check) {
    case 'disk':
      return { title: t('Espace disque'), icon: 'drive' };
    case 'tables':
      return { title: t('Tables'), icon: 'tables' };
    case 'pup':
      return { title: t('PuP-Packs'), icon: 'video' };
    case 'media':
      return { title: t('Médias'), icon: 'image' };
    case 'screens':
      return { title: t('Écrans'), icon: 'screens' };
    case 'sound':
      return { title: t('Son de la borne'), icon: 'sound' };
    case 'buttons':
      return { title: t('Boutons de la borne'), icon: 'gamepad' };
    case 'dmd':
      return { title: t('DMD réel'), icon: 'dmd' };
    case 'dof':
      return { title: t('LED et retours (DOF)'), icon: 'bulb' };
    case 'remote':
      return { title: t('Télécommande du téléphone'), icon: 'phone' };
    case 'vr':
      return { title: t('Casque'), icon: 'vr' };
    case 'glasses3d':
      return { title: t('Lunettes 3D'), icon: 'glasses' };
    case 'vpx':
      return { title: 'Visual Pinball X', icon: 'play' }; // i18n-ignore : nom du logiciel
    case 'pc':
      return { title: t('PC et Windows'), icon: 'chip' };
    case 'firewall':
      return { title: t('Pare-feu de Windows'), icon: 'lock' };
  }
}

/** Signe et mot d'un état, jamais la couleur seule. */
export function healthStateLabel(state: HealthState): { word: string; sign: string; tone: 'ok' | 'warning' | 'error' } {
  switch (state) {
    case 'ok':
      return { word: t('OK'), sign: '✓', tone: 'ok' };
    case 'check':
      return { word: t('À vérifier'), sign: '!', tone: 'warning' };
    case 'blocking':
      return { word: t('Bloquant'), sign: '✕', tone: 'error' };
  }
}

/** Une cible mène à un écran réel : une entrée du menu système doit être dans l'arbre des rubriques. */
export function targetReachable(target: HealthTarget): boolean {
  return target.kind !== 'system' || systemPathOf(target.item) !== undefined;
}

// ---------- Cache ----------

/** Dernier relevé, gardé d'un lancement à l'autre : la page et la pastille sont là dès le démarrage. */
export function healthCacheFile(dataDir: string): string {
  return path.join(dataDir, 'cache', 'sante.json');
}

export function loadHealthFacts(dataDir: string): HealthFacts | undefined {
  try {
    const raw = JSON.parse(fs.readFileSync(healthCacheFile(dataDir), 'utf8')) as Partial<HealthFacts>;
    // Relevé dans une autre langue (ou d'avant que la langue y soit notée) : ses textes la garderaient.
    if (raw.language !== language()) return undefined;
    return typeof raw.at === 'string' && Array.isArray(raw.disks) && raw.vpx && typeof raw.vpx === 'object' ? (raw as HealthFacts) : undefined;
  } catch {
    return undefined;
  }
}

export function saveHealthFacts(dataDir: string, facts: HealthFacts): void {
  const file = healthCacheFile(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...facts, language: language() }, null, 2));
}

/** « Vérifié il y a 3 min », « à l'instant », « il y a 2 h », sinon la date. */
export function healthAge(at: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(at)) / 60_000);
  if (minutes < 1) return t('Vérifié à l’instant');
  if (minutes < 60) return t('Vérifié il y a {n} min', { n: minutes });
  if (minutes < 24 * 60) return t('Vérifié il y a {n} h', { n: Math.floor(minutes / 60) });
  return t('Vérifié le {day}', { day: formatDate(at) });
}
