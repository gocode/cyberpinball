// Vision 3D : la perspective de la table suit la tête du joueur (« head tracking »), comme une
// vraie fenêtre ouverte sur le plateau. Un capteur (webcam, Kinect pour Xbox 360 ou pour Xbox One) repère la
// tête ; Cyber Pinball calcule son déplacement depuis la position de jeu (le « neutre »), le
// lisse, et l'envoie au plugin VPX « Vision3D » (packages/vpx-vision3d) par UDP local, au
// format d'opentrack. Le plugin déplace le point de vue de VPX à chaque image.
//
// Ce module ne lit ni n'écrit rien : réglage, matériel reconnu, géométrie des capteurs,
// filtrage, format des paquets et textes du menu. app/src/vision3d.ts fait le reste.
//
// Repère commun des positions de tête (centimètres) :
//   x : vers la droite du joueur
//   y : vers le haut (verticale réelle, capteur incliné compris quand il le sait)
//   z : horizontal, du capteur vers le joueur
// Le plugin attend le déplacement dans ce repère (packages/vpx-vision3d/src/vue.h).

import type { Vec3 } from './casque-scene';
import { t } from './i18n';
import type { ObservedUsbDevice } from './model';

/** Identifiant du plugin VPX ([Plugin.Vision3D], plugin.cfg). */
export const VISION3D_PLUGIN = 'Vision3D';
/** Port UDP local écouté par le plugin (celui d'opentrack par défaut). */
export const VISION3D_PORT = 4242;

export type Vision3dMode = 'off' | 'on';
export type Vision3dSourceKind = 'kinect1' | 'kinect2' | 'webcam';
const SOURCE_KINDS: readonly unknown[] = ['kinect1', 'kinect2', 'webcam'] satisfies Vision3dSourceKind[];
export type Vision3dSourceChoice = 'auto' | Vision3dSourceKind;

/** Position de jeu de la tête, mesurée par une source, pour une configuration de borne. */
export interface Vision3dNeutral extends Vec3 {
  source: Vision3dSourceKind;
}

export interface Vision3dSetting {
  mode: Vision3dMode;
  /** auto : la Kinect quand elle est prête, sinon une webcam. */
  source: Vision3dSourceChoice;
  /** Position de jeu par configuration de borne (CabinetConfiguration.id) : le capteur n'est pas au même endroit. */
  neutral: Record<string, Vision3dNeutral>;
  /** Champ horizontal de la webcam (degrés), pour estimer la distance de la tête. */
  webcamFovDeg: number;
  /**
   * Intensité de l'effet : le déplacement de la tête multiplié par elle (1 = mouvement réel). Plus
   * bas, la table bouge moins : moins de « mal de mer » (essai sur une borne, 10/11/2026).
   */
  intensity: number;
  /** Réactivité du lissage : doux (calme, un peu de retard), normal, vif (anticipe le mouvement). */
  smoothing: Vision3dSmoothing;
}

export type Vision3dSmoothing = 'doux' | 'normal' | 'vif';

/** Intensités proposées, de la plus discrète à la plus marquée. */
export const VISION3D_INTENSITIES = [0.25, 0.5, 0.75, 1, 1.25, 1.5] as const;

export const DEFAULT_VISION3D: Vision3dSetting = { mode: 'off', source: 'auto', neutral: {}, webcamFovDeg: 70, intensity: 0.75, smoothing: 'normal' };

/** L'intensité suivante (en boucle), pour un bouton qui la fait défiler. */
export function nextIntensity(current: number): number {
  const i = VISION3D_INTENSITIES.findIndex((v) => v > current + 1e-6);
  return i < 0 ? VISION3D_INTENSITIES[0] : VISION3D_INTENSITIES[i]!;
}

export const VISION3D_SMOOTHINGS: readonly Vision3dSmoothing[] = ['doux', 'normal', 'vif'];

export function nextSmoothing(current: Vision3dSmoothing): Vision3dSmoothing {
  return VISION3D_SMOOTHINGS[(VISION3D_SMOOTHINGS.indexOf(current) + 1) % VISION3D_SMOOTHINGS.length]!;
}

export function intensityLabel(v: number): string {
  return `${Math.round(v * 100)} %`;
}

export function smoothingLabel(s: Vision3dSmoothing): string {
  return s === 'doux' ? t('douce') : s === 'vif' ? t('vive') : t('normale');
}

/**
 * Lissage de chaque réactivité (filtre « 1 € » et anticipation). minCutoff : calme à l'arrêt (Hz) ;
 * beta : vitesse à laquelle le filtre s'ouvre quand la tête bouge (par cm/s) ; predictMs : avance
 * donnée à la position d'après sa vitesse, pour compenser le retard du capteur (la Kinect mesure
 * 30 fois par seconde et livre la tête avec 60 à 100 ms de retard). Avant le 10/11/2026 : 1 Hz,
 * 0,05 et aucune avance, senti en retard sur une borne.
 */
export const SMOOTHING_PRESETS: Record<Vision3dSmoothing, { minCutoff: number; beta: number; predictMs: number }> = {
  doux: { minCutoff: 0.7, beta: 0.05, predictMs: 0 },
  normal: { minCutoff: 1.0, beta: 0.3, predictMs: 35 },
  vif: { minCutoff: 1.5, beta: 0.8, predictMs: 60 },
};

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Réglage lu sans faire confiance au fichier : toute valeur douteuse reprend sa valeur par défaut. */
export function parseVision3dSetting(raw: unknown): Vision3dSetting {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const neutral: Record<string, Vision3dNeutral> = {};
  if (r.neutral && typeof r.neutral === 'object') {
    for (const [id, n] of Object.entries(r.neutral as Record<string, unknown>)) {
      const v = (n ?? {}) as Record<string, unknown>;
      if (finite(v.x) && finite(v.y) && finite(v.z) && SOURCE_KINDS.includes(v.source)) neutral[id] = { x: v.x, y: v.y, z: v.z, source: v.source as Vision3dSourceKind };
    }
  }
  return {
    mode: r.mode === 'on' ? 'on' : 'off',
    source: SOURCE_KINDS.includes(r.source) ? (r.source as Vision3dSourceKind) : 'auto',
    neutral,
    webcamFovDeg: finite(r.webcamFovDeg) && r.webcamFovDeg >= 30 && r.webcamFovDeg <= 120 ? r.webcamFovDeg : DEFAULT_VISION3D.webcamFovDeg,
    intensity: finite(r.intensity) && r.intensity >= 0.1 && r.intensity <= 2 ? r.intensity : DEFAULT_VISION3D.intensity,
    smoothing: r.smoothing === 'doux' || r.smoothing === 'vif' || r.smoothing === 'normal' ? r.smoothing : DEFAULT_VISION3D.smoothing,
  };
}

// --- Matériel ---------------------------------------------------------------------------------

const MICROSOFT = 0x045e;
/** Kinect pour Xbox 360 et Kinect pour Windows (v1) : caméra, moteur, micros (VID 045E). */
const KINECT1_PIDS = [0x02ae, 0x02ad, 0x02b0, 0x02bf, 0x02be, 0x02c2];
/** La caméra de la Kinect v1 (celle qui voit le squelette) : seulement quand l'adaptateur secteur l'alimente. */
const KINECT1_CAMERA_PIDS = [0x02ae, 0x02bf];
/** Caméra de la Kinect pour Xbox 360 (la Kinect pour Windows a 02BF) : refusée par le pilote sans le SDK. */
const KINECT_XBOX360_CAMERA_PID = 0x02ae;

/** La caméra de la Kinect v1 parmi les périphériques USB : son identifiant d'instance, pour lire l'état de son pilote. */
export function kinectCameraOf(usb: readonly ObservedUsbDevice[]): ObservedUsbDevice | undefined {
  return usb.find((d) => d.vid === MICROSOFT && KINECT1_CAMERA_PIDS.includes(d.pid) && !/&MI_/i.test(d.instanceId));
}

/** État du pilote de la caméra de la Kinect, lu dans Windows (deviceStatus de win-displays). */
export interface KinectCameraStatus {
  started: boolean;
  /** Code du Gestionnaire de périphériques : 28 = aucun pilote ; 39, 52 = pilote refusé ou illisible. */
  problem: number;
}
/** Kinect pour Xbox One et Kinect pour Windows v2. */
const KINECT2_PIDS = [0x02c4, 0x02d8, 0x02d9];
/** Le capteur lui-même (02D9 est le concentrateur de son bloc d'alimentation). */
const KINECT2_SENSOR_PIDS = [0x02c4, 0x02d8];

/**
 * Le capteur d'une Kinect v2 parmi les périphériques USB : l'interface que sert le pilote de
 * Microsoft (MI_00) quand Windows la liste, sinon le périphérique composite.
 */
export function kinect2SensorOf(usb: readonly ObservedUsbDevice[]): ObservedUsbDevice | undefined {
  const found = usb.filter((d) => d.vid === MICROSOFT && KINECT2_SENSOR_PIDS.includes(d.pid));
  return found.find((d) => /&MI_00/i.test(d.instanceId)) ?? found[0];
}
/** Classes de pilote d'une caméra pour Windows (Gestionnaire de périphériques : « Caméras », « Périphériques d'images »). */
const CAMERA_CLASSES = ['camera', 'image'];

export interface Vision3dHardware {
  /** Une Kinect v1 est branchée et alimentée (Windows la voit, pilote ou non). */
  kinect1: boolean;
  /** Le pilote de Microsoft (Kinect for Windows Runtime 1.8) est installé. */
  kinect1Driver: boolean;
  kinect2: boolean;
  /** Le runtime de la Kinect v2 (Kinect20.dll) est installé. */
  kinect2Driver?: boolean;
  /** Le capteur de la Kinect v2 : absent (seul son bloc d'alimentation est vu), ou l'état de son pilote. */
  kinect2Camera?: KinectCameraStatus | 'absent';
  /** Webcams présentes (nom du Gestionnaire de périphériques), sans les caméras des Kinect. */
  webcams: string[];
  /**
   * Intégrité de la mémoire de Windows activée : elle refuse le pilote de la Kinect v1 (2013,
   * kinectcamera.sys). Cyber Pinball ne la désactive jamais ; il le dit, et prend une webcam.
   */
  memoryIntegrity?: boolean;
  /**
   * La caméra de la Kinect : absente (adaptateur secteur débranché : seuls le moteur et les micros
   * paraissent), ou l'état de son pilote. Non relevé : undefined.
   */
  kinectCamera?: KinectCameraStatus | 'absent';
  /** Kinect pour Xbox 360 (et non pour Windows) : le pilote l'accepte seulement avec le SDK 1.8. */
  kinectXbox360?: boolean;
  /** SDK 1.8 de Microsoft inscrit (SDKInstallPath, KINECTSDK10_DIR). */
  kinectSdk?: boolean;
}

/** Ce que la Vision 3D peut utiliser, d'après les périphériques USB présents. */
export function vision3dHardware(usb: readonly ObservedUsbDevice[], kinect1Driver: boolean, memoryIntegrity = false, cameraStatus?: KinectCameraStatus, kinectSdk = false, kinect2: { driver?: boolean; status?: KinectCameraStatus } = {}): Vision3dHardware {
  const isMs = (d: ObservedUsbDevice, pids: number[]) => d.vid === MICROSOFT && pids.includes(d.pid);
  const webcams = usb
    .filter((d) => !isMs(d, KINECT1_PIDS) && !isMs(d, KINECT2_PIDS) && CAMERA_CLASSES.includes((d.deviceClass ?? '').toLowerCase()))
    .map((d) => d.name ?? t('Webcam'));
  return {
    kinect1: usb.some((d) => isMs(d, KINECT1_PIDS)),
    kinect1Driver,
    kinect2: usb.some((d) => isMs(d, KINECT2_PIDS)),
    webcams: [...new Set(webcams)],
    ...(usb.some((d) => isMs(d, KINECT2_PIDS)) && { kinect2Driver: kinect2.driver === true, kinect2Camera: kinect2SensorOf(usb) ? (kinect2.status ?? { started: true, problem: 0 }) : ('absent' as const) }),
    ...(memoryIntegrity && { memoryIntegrity: true }),
    ...(usb.some((d) => isMs(d, KINECT1_PIDS)) && { kinectCamera: kinectCameraOf(usb) ? (cameraStatus ?? { started: true, problem: 0 }) : ('absent' as const) }),
    ...(kinectCameraOf(usb)?.pid === KINECT_XBOX360_CAMERA_PID && { kinectXbox360: true }),
    ...(kinectSdk && { kinectSdk: true }),
  };
}

export type Vision3dReadiness =
  /** offerKinect2Driver : la webcam sert, et le pilote de la Kinect v2 branchée reste à installer. */
  | { ready: true; source: Vision3dSourceKind; label: string; note?: string; offerKinect2Driver?: true }
  /** kinect2 : le pilote à installer est celui de la Kinect v2. */
  | { ready: false; reason: string; installKinectDriver?: true; kinect2?: true; memoryIntegrity?: true; restart?: true };

type Vision3dUnusable = Extract<Vision3dReadiness, { ready: false }>;

/** Pourquoi la Kinect v2 branchée ne peut pas servir maintenant ; undefined : elle est prête. */
function kinect2Unusable(hw: Vision3dHardware): Vision3dUnusable | undefined {
  const sensor = hw.kinect2Camera;
  if (sensor === 'absent') return { ready: false, reason: t('Kinect pour Xbox One vue sans son capteur : vérifie son alimentation et branche-la sur un port USB 3') };
  if (!hw.kinect2Driver || sensor?.problem === 28) return { ready: false, reason: t('Kinect pour Xbox One détectée, pilote de Microsoft manquant'), installKinectDriver: true, kinect2: true };
  if (!sensor || sensor.started) return undefined;
  // Codes 39 et 52 : pilote refusé. Avec l'intégrité de la mémoire, c'est elle la cause probable.
  if (hw.memoryIntegrity && (sensor.problem === 39 || sensor.problem === 52)) return { ready: false, reason: t('Windows refuse le pilote de la Kinect pour Xbox One (intégrité de la mémoire activée) : désactive-la puis redémarre, ou branche une webcam'), memoryIntegrity: true };
  return { ready: false, reason: t('Windows n’a pas chargé le pilote de la Kinect (code {code}) : redémarre le PC, puis débranche et rebranche la Kinect', { code: sensor.problem }), restart: true };
}

/** Le capteur que prendra la prochaine partie, ou pourquoi aucun ne peut servir. */
export function vision3dReadiness(hw: Vision3dHardware, choice: Vision3dSourceChoice = 'auto'): Vision3dReadiness {
  const webcam = hw.webcams[0];
  const kinectReady = hw.kinect1 && hw.kinect1Driver;
  // Kinect branchée, mais son pilote refusé par l'intégrité de la mémoire : une webcam la remplace.
  const blocked = hw.kinect1 && hw.memoryIntegrity;
  const camera = hw.kinectCamera;
  // La Kinect ne peut pas servir maintenant, et pourquoi : sans courant, sans pilote, pilote pas chargé.
  const unusable: Vision3dUnusable | undefined = !hw.kinect1
    ? undefined
    : blocked
      ? { ready: false, reason: kinectBlockedReason(), memoryIntegrity: true }
      : camera === 'absent'
        ? { ready: false, reason: t('Kinect sans courant : branche son adaptateur secteur (seuls son moteur et ses micros sont vus)') }
        : !hw.kinect1Driver || camera?.problem === 28
          ? { ready: false, reason: t('Kinect détectée, pilote de Microsoft manquant'), installKinectDriver: true }
          : hw.kinectXbox360 && !hw.kinectSdk
            ? { ready: false, reason: t('Kinect pour Xbox 360 : le pilote seul la refuse, il faut aussi le kit de Microsoft (SDK 1.8)'), installKinectDriver: true }
          : camera && !camera.started
            ? { ready: false, reason: t('Windows n’a pas chargé le pilote de la Kinect (code {code}) : redémarre le PC, puis débranche et rebranche la Kinect', { code: camera.problem }), restart: true }
            : undefined;
  const unusable2 = hw.kinect2 ? kinect2Unusable(hw) : undefined;
  // La Kinect pour Xbox 360 d'abord quand les deux sont là ; un capteur choisi écarte l'autre.
  const first = choice === 'auto' || choice === 'kinect1';
  const second = choice === 'auto' || choice === 'kinect2';
  if (first && hw.kinect1 && !unusable) return { ready: true, source: 'kinect1', label: t('Kinect pour Xbox 360') };
  if (second && hw.kinect2 && !unusable2) return { ready: true, source: 'kinect2', label: t('Kinect pour Xbox One') };
  // Le pilote à installer passe avant la webcam : le joueur a branché sa Kinect pour s'en servir.
  if (first && unusable?.installKinectDriver) return unusable;
  // Kinect v2 : la webcam d'un joueur qui jouait déjà avec elle n'est pas arrêtée par son pilote à installer.
  const failed = (first ? unusable : undefined) ?? (second ? unusable2 : undefined);
  if (failed && !webcam) return failed;
  if (choice === 'kinect1' && !hw.kinect1) return { ready: false, reason: t('Kinect pour Xbox 360 introuvable : branche-la avec son adaptateur secteur') };
  if (choice === 'kinect2' && !hw.kinect2) return { ready: false, reason: t('Kinect pour Xbox One introuvable : branche-la avec son adaptateur, sur un port USB 3') };
  if (choice === 'kinect2' && unusable2) return unusable2;
  if (webcam) {
    const note = !failed ? undefined : failed === unusable && blocked ? t('Kinect refusée par l’intégrité de la mémoire de Windows : webcam utilisée') : t('Kinect pas prête ({reason}) : webcam utilisée', { reason: failed.reason });
    return { ready: true, source: 'webcam', label: webcam, ...(note && { note }), ...(second && unusable2?.installKinectDriver && { offerKinect2Driver: true as const }) };
  }
  return { ready: false, reason: t('Aucune caméra : branche une webcam ou une Kinect') };
}

/** Échec d'un appel à Kinect20.dll, avec son code. */
export function kinect2ErrorReason(hr: number): string {
  return t('erreur du pilote de la Kinect ({code})', { code: `0x${(hr >>> 0).toString(16).toUpperCase().padStart(8, '0')}` });
}

/** La Kinect v2 allumée n'envoie aucune image. */
export function kinect2SilentReason(): string {
  return t('la Kinect pour Xbox One n’envoie rien : vérifie son alimentation, son port USB 3, puis redémarre le PC');
}

/** Codes d'erreur du pilote de la Kinect v1 (NuiApi.h du SDK 1.8, FACILITY_NUI = 0x301). */
const NUI_ERRORS: Record<number, () => string> = {
  0x83010006: () => t('le pilote ne reconnaît pas cette Kinect comme authentique'),
  0x83010007: () => t('pas assez de débit USB : branche la Kinect seule sur un port, sans concentrateur'),
  0x83010008: () => t('le pilote refuse cette Kinect pour Xbox 360 sans le kit de Microsoft (SDK 1.8) : réinstalle le pilote depuis l’écran Vision 3D'),
  0x83010009: () => t('la Kinect est déjà utilisée par un autre logiciel'),
  0x83010014: () => t('aucune Kinect branchée'),
  0x83010015: () => t('la Kinect n’est pas prête : débranche-la, attends cinq secondes, rebranche-la'),
  0x8301027f: () => t('la Kinect n’a pas de courant : branche son adaptateur secteur'),
  0x83010585: () => t('aucune Kinect trouvée'),
};

/** La raison en clair d'un échec du pilote de la Kinect, avec son code. */
export function nuiErrorReason(hr: number): string {
  const code = hr >>> 0;
  const reason = NUI_ERRORS[code]?.() ?? t('erreur du pilote de la Kinect');
  return `${reason} (0x${code.toString(16).toUpperCase().padStart(8, '0')})`;
}

/** La Kinect v1 et l'intégrité de la mémoire de Windows : pourquoi, et les deux issues. */
export function kinectBlockedReason(): string {
  return t('Windows refuse le pilote de la Kinect pour Xbox 360 (intégrité de la mémoire activée) : désactive-la puis redémarre, ou branche une webcam');
}

/** Ce que dit le journal de VPX (vpinball.log, depuis le lancement) du plugin Vision3D. */
export type Vision3dPluginLog = 'loaded' | 'disabled' | 'failed' | 'absent';

/** Lignes de MsgPluginManager et de Player::Player (VPX 10.8.1) sur le plugin. */
export function vision3dPluginLog(log: string): Vision3dPluginLog {
  if (new RegExp(`Plugin ${VISION3D_PLUGIN} loaded\\b`).test(log)) return 'loaded';
  if (new RegExp(`Plugin ${VISION3D_PLUGIN} was found but is disabled`).test(log)) return 'disabled';
  if (new RegExp(`Plugin ${VISION3D_PLUGIN} (failed to load|invalid library|has an invalid library)`).test(log)) return 'failed';
  return 'absent';
}

/** Bilan d'une partie avec Vision 3D : ce qui a marché, ou où ça a coincé, en clair. */
/**
 * Bilan de la dernière partie. `trackedAfterMs` : délai entre la table à l'écran et la première tête
 * suivie (0 : déjà suivie, le capteur allumé au Start l'avait repérée pendant le chargement).
 */
export function vision3dGameReport(plugin: Vision3dPluginLog, sent: number, failure?: string, trackedAfterMs?: number): { ok: boolean; text: string } {
  if (failure) return { ok: false, text: t('Dernière partie : le capteur ne répondait pas ({reason})', { reason: failure }) };
  if (plugin === 'disabled') return { ok: false, text: t('Dernière partie : VPX avait le module Vision 3D éteint ([Plugin.Vision3D] Enable)') };
  if (plugin === 'failed') return { ok: false, text: t('Dernière partie : VPX n’a pas pu charger le module Vision 3D (voir vpinball.log)') };
  if (plugin === 'absent') return { ok: false, text: t('Dernière partie : VPX n’a pas trouvé le module Vision 3D dans son dossier plugins') };
  if (!sent) return { ok: false, text: t('Dernière partie : module chargé par VPX, mais aucune tête vue par le capteur') };
  if (trackedAfterMs === undefined) return { ok: true, text: t('Dernière partie : module chargé par VPX, {n} positions de la tête envoyées', { n: sent }) };
  // Moins d'une demi-seconde : la tête était suivie dès l'arrivée de la table.
  if (trackedAfterMs < 500) return { ok: true, text: t('Dernière partie : tête suivie dès le début, {n} positions envoyées', { n: sent }) };
  return { ok: true, text: t('Dernière partie : tête suivie {s} s après le début, {n} positions envoyées', { s: Math.round(trackedAfterMs / 1000), n: sent }) };
}

/** Taille annoncée du pilote de Microsoft (manifeste des composants), pour le dire avant de télécharger. */
export function megabytes(bytes: number): number {
  return Math.round(bytes / 1_000_000);
}

/** Libellé et détail de l'entrée « Vision 3D » du menu système. */
export function vision3dMenuText(
  setting: Pick<Vision3dSetting, 'mode'>,
  readiness: Vision3dReadiness,
  options: { driverMb?: number; pluginMissing?: boolean } = {},
): { label: string; detail: string; unavailable: boolean } {
  if (options.pluginMissing) {
    return { label: t('Vision 3D : indisponible'), detail: t('Plugin Vision 3D absent de cette version de Cyber Pinball'), unavailable: true };
  }
  if (!readiness.ready) {
    if (readiness.installKinectDriver) {
      return {
        label: t('Vision 3D : pilote Kinect à installer'),
        detail: options.driverMb
          ? t('{reason} · choisir pour l’installer ({mb} Mo, téléchargé chez Microsoft ; l’installer vaut acceptation de sa licence)', { reason: readiness.reason, mb: options.driverMb })
          : t('{reason} · choisir pour l’installer (téléchargé chez Microsoft ; l’installer vaut acceptation de sa licence)', { reason: readiness.reason }),
        unavailable: false,
      };
    }
    if (readiness.memoryIntegrity) {
      // Choisissable : ouvre la page de Sécurité Windows, où le joueur décide lui-même.
      return { label: t('Vision 3D : Kinect bloquée par Windows'), detail: t('{reason} · choisir pour ouvrir « Isolation du noyau » dans Sécurité Windows', { reason: readiness.reason }), unavailable: false };
    }
    if (readiness.restart) {
      // Choisissable : l'écran dit quoi faire et permet de réinstaller le pilote.
      return { label: t('Vision 3D : Kinect pas prête'), detail: readiness.reason, unavailable: false };
    }
    return { label: t('Vision 3D : indisponible'), detail: readiness.reason, unavailable: true };
  }
  return setting.mode === 'on'
    ? {
        label: t('Vision 3D : activée'),
        detail: [t('{sensor} · la perspective des tables suit ta tête ; recentrer : réglages en partie · choisir pour désactiver', { sensor: readiness.label }), ...(readiness.note ? [readiness.note] : [])].join(' · '),
        unavailable: false,
      }
    : {
        label: t('Vision 3D : désactivée'),
        detail: [t('{sensor} prête · choisir pour que la perspective des tables suive ta tête', { sensor: readiness.label }), ...(readiness.note ? [readiness.note] : [])].join(' · '),
        unavailable: false,
      };
}

// --- Géométrie des capteurs -----------------------------------------------------------------

/** Écart moyen des pupilles d'un adulte (cm) : l'échelle de la webcam. */
export const EYE_DISTANCE_CM = 6.3;

/** Yeux repérés sur une image de webcam, en coordonnées normalisées (0 à 1, image non retournée). */
export interface WebcamEyes {
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
}

/**
 * Position de la tête vue par une webcam. La distance vient de l'écart des yeux à l'image
 * (EYE_DISTANCE_CM) et de la focale déduite du champ horizontal ; le déplacement latéral et
 * vertical en découle. L'image n'est pas retournée : la droite du joueur est à gauche de l'image.
 * undefined : yeux confondus (visage de profil, détection ratée).
 */
export function webcamHead(eyes: WebcamEyes, size: { width: number; height: number }, fovDeg: number): Vec3 | undefined {
  const dx = (eyes.rightX - eyes.leftX) * size.width;
  const dy = (eyes.rightY - eyes.leftY) * size.height;
  const gap = Math.hypot(dx, dy);
  if (!(gap > 2)) return undefined;
  const focal = size.width / 2 / Math.tan(((fovDeg * Math.PI) / 180) / 2);
  const distance = (focal * EYE_DISTANCE_CM) / gap;
  const cx = ((eyes.leftX + eyes.rightX) / 2) * size.width - size.width / 2;
  const cy = ((eyes.leftY + eyes.rightY) / 2) * size.height - size.height / 2;
  return { x: -(cx / focal) * distance, y: -(cy / focal) * distance, z: distance };
}

/**
 * Position de la tête vue par une Kinect v1 : articulation « tête » du squelette (mètres, repère
 * du capteur : x vers la gauche du capteur, donc la droite du joueur qui lui fait face, y en haut,
 * z vers le joueur), redressée d'après le sol vu par le capteur (vFloorClipPlane, normale A, B, C)
 * quand il le voit : un capteur penché vers le joueur ne fait pas croire qu'il se baisse.
 */
export function kinectHead(headM: Vec3, floorNormal?: Vec3): Vec3 {
  let angle = 0;
  if (floorNormal && Math.hypot(floorNormal.x, floorNormal.y, floorNormal.z) > 0.5 && floorNormal.y > 0.3) angle = Math.atan2(floorNormal.z, floorNormal.y);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: headM.x * 100, y: (headM.y * c + headM.z * s) * 100, z: (-headM.y * s + headM.z * c) * 100 };
}

/**
 * Inclinaison à donner au moteur de la Kinect (degrés, -27 à 27) pour que la tête soit au milieu
 * de son champ ; undefined : déjà bien visée (moins de 6° d'écart). Le moteur s'use : réglé une
 * fois au début de la partie, jamais en continu.
 */
export function kinectAim(headM: Vec3, elevationDeg: number): number | undefined {
  const off = (Math.atan2(headM.y, headM.z) * 180) / Math.PI;
  if (Math.abs(off) < 6) return undefined;
  return Math.max(-27, Math.min(27, Math.round(elevationDeg + off)));
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

// --- Lissage et position de jeu --------------------------------------------------------------

/**
 * Filtre « 1 € » (Casiez, Roussel, Vogel, 2012) : très lissé à l'arrêt (pas de tremblement de
 * l'image), presque sans retard quand la tête bouge vite. Une instance par axe.
 */
export class OneEuroFilter {
  private last?: { t: number; x: number; dx: number };
  constructor(
    private readonly minCutoff = 1.0,
    private readonly beta = 0.05,
    private readonly dCutoff = 1.0,
  ) {}

  private static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  /** Vitesse lissée de la dernière mesure (unités par seconde), pour anticiper. */
  get speed(): number {
    return this.last?.dx ?? 0;
  }

  filter(x: number, tSec: number): number {
    if (!this.last || tSec <= this.last.t) {
      this.last = { t: tSec, x, dx: 0 };
      return x;
    }
    const dt = tSec - this.last.t;
    const rawDx = (x - this.last.x) / dt;
    const dx = this.last.dx + OneEuroFilter.alpha(this.dCutoff, dt) * (rawDx - this.last.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(dx);
    const filtered = this.last.x + OneEuroFilter.alpha(cutoff, dt) * (x - this.last.x);
    this.last = { t: tSec, x: filtered, dx };
    return filtered;
  }

  reset(): void {
    this.last = undefined;
  }
}

/** Avance maximale donnée par l'anticipation (cm) : un faux mouvement ne projette pas la vue. */
export const MAX_PREDICTION_CM = 4;

export class HeadFilter {
  private readonly axes: readonly [OneEuroFilter, OneEuroFilter, OneEuroFilter];
  private readonly predictSec: number;
  constructor(smoothing: Vision3dSmoothing = 'normal') {
    const p = SMOOTHING_PRESETS[smoothing];
    this.axes = [new OneEuroFilter(p.minCutoff, p.beta), new OneEuroFilter(p.minCutoff, p.beta), new OneEuroFilter(p.minCutoff, p.beta)];
    this.predictSec = p.predictMs / 1000;
  }
  filter(p: Vec3, tSec: number): Vec3 {
    const ahead = (a: OneEuroFilter, v: number) => {
      const f = a.filter(v, tSec);
      const lead = Math.max(-MAX_PREDICTION_CM, Math.min(MAX_PREDICTION_CM, a.speed * this.predictSec));
      return f + lead;
    };
    return { x: ahead(this.axes[0], p.x), y: ahead(this.axes[1], p.y), z: ahead(this.axes[2], p.z) };
  }
  reset(): void {
    for (const a of this.axes) a.reset();
  }
}

/** Médiane par axe : la position de jeu, insensible à une détection ratée parmi les autres. */
export function medianHead(samples: readonly Vec3[]): Vec3 | undefined {
  if (!samples.length) return undefined;
  const med = (vals: number[]) => {
    const s = [...vals].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
  };
  return { x: med(samples.map((p) => p.x)), y: med(samples.map((p) => p.y)), z: med(samples.map((p) => p.z)) };
}

/** Déplacement plafonné (cm) : une détection aberrante ne projette jamais la vue hors de la pièce. */
export const MAX_HEAD_SHIFT_CM = 60;

export function clampShift(d: Vec3): Vec3 {
  const c = (v: number) => Math.max(-MAX_HEAD_SHIFT_CM, Math.min(MAX_HEAD_SHIFT_CM, v));
  return { x: c(d.x), y: c(d.y), z: c(d.z) };
}

/** Paquet UDP au format d'opentrack : x, y, z (cm), lacet, tangage, roulis (degrés), doubles petit-boutistes. */
export function opentrackPacket(d: Vec3): Buffer {
  const b = Buffer.alloc(48);
  b.writeDoubleLE(d.x, 0);
  b.writeDoubleLE(d.y, 8);
  b.writeDoubleLE(d.z, 16);
  return b;
}
