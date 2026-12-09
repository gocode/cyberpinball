// Étape « Lanceur » de l'assistant : le plunger à capteur de la borne (potentiomètre ou
// capteur lu par un Pinscape sur KL25Z, ou tout contrôleur en mode joystick) et l'accéléromètre.
//
// Deux temps, sur le même écran :
// - détection : « tirez le lanceur à fond, puis lâchez-le » ; l'axe qui a le plus bougé, de
//   tous les joysticks, devient le lanceur, avec son sens (detectedAxis, core). Une jauge
//   montre l'axe qui bouge en ce moment, pour voir que la borne répond ;
// - réglage : capteur (refaire la détection), sens, zone morte, vitesse mesurée par la carte,
//   accéléromètre ; la jauge montre la position telle que VPX la calculera, et chaque tir
//   (lanceur lâché) sa force : celle que VPX utilisera vraiment (la vitesse de la carte si son axe
//   est réglé, sinon la position). La vitesse de la carte n'est jamais proposée d'office : un tir
//   mesuré en direct doit montrer qu'elle colle à la position (plunger-speed.ts). Aux boutons : précédent / suivant pour choisir, valider pour
//   changer (la zone morte se règle alors aux mêmes boutons, valider pour finir).
//
// Une borne déjà réglée (modèle enregistré, ou capteurs trouvés dans VPinballX.ini, réglés
// dans le menu de VPX) s'ouvre sur le réglage. Tout se fait aussi à la souris.

import {
  analogFromIni,
  axisLabel,
  detectedAxis,
  feedDetection,
  liveAxis,
  MAX_DEAD_ZONE,
  NUDGE_GAIN,
  PINSCAPE_AXES,
  plungerPosition,
  proposedAnalog,
  proposedNudge,
  restProblem,
  currentSpeedShot,
  speedCandidateAxis,
  speedForce,
  SPEED_MIN_APEX,
  startDetection,
  startSpeedWatch,
  t,
  watchShot,
  watchSpeed,
  type AxisReading,
  type CabinetAnalog,
  type PlungerDetection,
  type ShotWatch,
  type SpeedShot,
  type SpeedWatch,
} from '@cyberpinball/core';

/** Lignes du réglage, dans l'ordre de l'écran (certaines selon le joystick). */
export type PlungerRow = 'sensor' | 'direction' | 'deadZone' | 'speed' | 'nudge';
/** Actions sous les lignes. */
export type PlungerAction = 'save' | 'keep' | 'none';

export interface PlungerStep {
  mode: 'detect' | 'settings';
  /** Réglage proposé, enregistré par « Enregistrer » (ou « Continuer » dans l'assistant complet). */
  analog: CabinetAnalog;
  /** Réglage d'arrivée (modèle, ou VPinballX.ini) : « Garder le réglage actuel » y revient. */
  initial?: CabinetAnalog;
  /** D'où vient le réglage d'arrivée. */
  origin: 'saved' | 'vpx' | 'new';
  detection: PlungerDetection;
  /**
   * Choix aux boutons : une ligne ou une action, par son nom. Pas par sa place : la liste
   * s'allonge quand le joystick est lu (vitesse, accéléromètre).
   */
  selected: PlungerRow | PlungerAction;
  /** Zone morte en cours de réglage aux boutons. */
  editing: boolean;
  readings: AxisReading[];
  shot: ShotWatch;
  /** Vitesse de la carte autour de chaque tir : sert à juger si son axe est utilisable, ou à montrer la force qu'il donne. */
  speed: SpeedWatch;
  /** Instant du dernier relevé de la position (plungerSample). */
  sampledAt?: number;
  /** Plus grand recul vu depuis le dernier tir, pour la jauge. */
  peak: number;
  /** Repos de l'axe détecté, s'il vient d'une détection. */
  rest?: number;
  notice?: string;
}

/** Arrivée sur l'étape : le réglage enregistré, sinon celui de VPX, sinon la détection. */
export function startPlungerStep(saved: CabinetAnalog | undefined, ini: string): PlungerStep {
  const fromVpx = analogFromIni(ini);
  const initial = saved ?? (fromVpx.plunger || fromVpx.nudge ? fromVpx : undefined);
  const origin = saved ? 'saved' : initial ? 'vpx' : 'new';
  const step: PlungerStep = {
    mode: initial?.plunger ? 'settings' : 'detect',
    analog: structuredClone(initial ?? {}),
    origin,
    detection: startDetection(),
    selected: 'save',
    editing: false,
    readings: [],
    shot: { recent: [] },
    speed: startSpeedWatch(),
    peak: 0,
  };
  if (initial) step.initial = structuredClone(initial);
  step.selected = step.mode === 'settings' ? 'save' : actions(step)[0]!;
  return step;
}

/** Nom d'un joystick pour l'écran : celui du réglage, sinon celui que SDL donne, sinon son identifiant. */
function deviceName(step: PlungerStep, device: string, name?: string): string {
  return name || step.readings.find((r) => r.device === device)?.name || device;
}

/** Joystick du lanceur tel qu'on le lit maintenant ; undefined s'il n'est pas branché. */
function plungerDevice(step: PlungerStep): AxisReading | undefined {
  const device = step.analog.plunger?.device;
  return step.readings.find((r) => r.device === device);
}

/** Sans lanceur analogique : l'accéléromètre seul reste (il ne dépend pas du lanceur). */
export function withoutPlunger(analog: CabinetAnalog): CabinetAnalog {
  return { ...(analog.nudge && { nudge: structuredClone(analog.nudge) }), ...(analog.nudgeOff && { nudgeOff: true }) };
}

/**
 * Accéléromètre que la ligne « Accéléromètre » allume : celui d'un Pinscape lu, quelle que soit
 * la carte du lanceur ; sinon X et Y du joystick du lanceur, si le lanceur n'y est pas.
 */
function nudgeToOffer(step: PlungerStep): CabinetAnalog['nudge'] {
  const pinscape = proposedNudge(step.readings);
  if (pinscape) return pinscape;
  const p = step.analog.plunger;
  const axes = plungerDevice(step)?.values.length ?? 0;
  if (!p || axes <= PINSCAPE_AXES.nudgeY || p.axis <= PINSCAPE_AXES.nudgeY) return undefined;
  return { device: p.device, ...(p.name && { name: p.name }), x: PINSCAPE_AXES.nudgeX, y: PINSCAPE_AXES.nudgeY, gain: NUDGE_GAIN.start };
}

/** Axe de vitesse que la carte du lanceur pourrait offrir (RZ d'une carte à six axes), s'il y en a un. */
function speedCandidate(step: PlungerStep): number | undefined {
  const p = step.analog.plunger;
  return p && speedCandidateAxis(plungerDevice(step)?.values.length ?? 0, p.axis);
}

/** Lignes du réglage : la vitesse pour un joystick à six axes, l'accéléromètre s'il y en a un à proposer. */
export function rows(step: PlungerStep): PlungerRow[] {
  if (step.mode === 'detect' || !step.analog.plunger) return [];
  const p = step.analog.plunger;
  const list: PlungerRow[] = ['sensor', 'direction', 'deadZone'];
  if (p.speedAxis !== undefined || speedCandidate(step) !== undefined) list.push('speed');
  if (step.analog.nudge || nudgeToOffer(step)) list.push('nudge');
  return list;
}

export function actions(step: PlungerStep): PlungerAction[] {
  if (step.mode === 'settings') return ['save', 'none'];
  return step.initial ? ['keep', 'none'] : ['none'];
}

/** Ce qui se choisit aux boutons : les lignes, puis les actions. */
function choices(step: PlungerStep): (PlungerRow | PlungerAction)[] {
  return [...rows(step), ...actions(step)];
}

export type PlungerOutcome = 'stay' | 'save' | 'none' | 'unhandled';

export interface PlungerKeys {
  previous: boolean;
  next: boolean;
  confirm: boolean;
}

/** Une touche de l'interface pendant l'étape. */
export function plungerKey(step: PlungerStep, keys: PlungerKeys): PlungerOutcome {
  step.notice = undefined;
  if (step.editing) {
    const p = step.analog.plunger!;
    const percent = Math.round(p.deadZone * 100);
    if (keys.previous) p.deadZone = Math.max(0, percent - 1) / 100;
    else if (keys.next) p.deadZone = Math.min(MAX_DEAD_ZONE * 100, percent + 1) / 100;
    else if (keys.confirm) step.editing = false;
    else return 'unhandled';
    return 'stay';
  }
  const list = choices(step);
  const at = Math.max(0, list.indexOf(step.selected));
  if (keys.previous) step.selected = list[(at - 1 + list.length) % list.length]!;
  else if (keys.next) step.selected = list[(at + 1) % list.length]!;
  else if (keys.confirm) return choose(step, list[at]!);
  else return 'unhandled';
  return 'stay';
}

/** Clic sur une ligne (indice dans rows) ou une action. */
export function plungerClick(step: PlungerStep, what: { row: number } | { action: PlungerAction }): PlungerOutcome {
  step.notice = undefined;
  step.editing = false;
  const choice = 'row' in what ? rows(step)[what.row] : what.action;
  if (!choice) return 'stay';
  step.selected = choice;
  return choose(step, choice);
}

function choose(step: PlungerStep, choice: PlungerRow | PlungerAction): PlungerOutcome {
  const p = step.analog.plunger;
  switch (choice) {
    case 'save':
      return 'save';
    case 'none':
      return 'none';
    case 'keep':
      step.analog = structuredClone(step.initial ?? {});
      step.speed = startSpeedWatch();
      step.mode = step.analog.plunger ? 'settings' : 'detect';
      step.selected = step.mode === 'settings' ? 'save' : 'keep';
      return 'stay';
    case 'sensor':
      redetect(step);
      return 'stay';
    case 'direction':
      if (p) p.reversed = !p.reversed;
      return 'stay';
    case 'deadZone':
      step.editing = true;
      return 'stay';
    case 'speed':
      if (p) {
        if (p.speedAxis !== undefined) {
          delete p.speedAxis;
          delete p.speedReversed;
          step.speed = startSpeedWatch();
        } else {
          // La vitesse de la carte ne se règle que sur un tir mesuré qui la montre cohérente : sinon le tir
          // reste mou (une vitesse trop faible, firmware ancien) sans que rien l'explique.
          const axis = speedCandidate(step);
          const shot = step.speed.last;
          if (axis === undefined) return 'stay';
          if (shot?.verdict !== 'coherent') {
            step.notice = speedAdvice(step)?.text;
            return 'stay';
          }
          p.speedAxis = axis;
          p.speedReversed = shot.reversed;
          step.speed = startSpeedWatch();
        }
      }
      return 'stay';
    case 'nudge': {
      if (step.analog.nudge) {
        delete step.analog.nudge;
        step.analog.nudgeOff = true;
        return 'stay';
      }
      const offer = nudgeToOffer(step);
      if (offer) {
        // Force déjà réglée (étape « Tilt ») sur ce joystick : gardée ; sinon celle d'un Pinscape en « 1G ».
        step.analog.nudge = { ...offer, gain: keptGain(step, offer.device) };
        delete step.analog.nudgeOff;
      }
      return 'stay';
    }
  }
}

/** Ce que la vitesse de la carte a donné au dernier tir, en pourcentages de force (de la carte, de la position). */
function speedFacts(shot: SpeedShot): { speed: number; position: number } {
  return { speed: Math.round(speedForce(shot.raw, shot.reversed) * 100), position: Math.round(shot.apex * 100) };
}

/**
 * Ce que le dernier tir dit de la vitesse de la carte : un conseil pour la ligne (`text`), et si la
 * vitesse est réglée alors qu'elle ne colle pas à la position (`bad`, le tir serait mou ou faux).
 */
function speedAdvice(step: PlungerStep): { text: string; bad: boolean } | undefined {
  const p = step.analog.plunger;
  const shot = step.speed.last;
  if (!p || (p.speedAxis === undefined && speedCandidate(step) === undefined)) return undefined;
  const inUse = p.speedAxis !== undefined;
  if (!shot) return inUse ? undefined : { text: t('Tire et lâche le lanceur : si la carte mesure une vitesse proche de celle que VPX calcule d’après la position, tu pourras l’utiliser.'), bad: false };
  const f = speedFacts(shot);
  switch (shot.verdict) {
    case 'coherent':
      return inUse ? undefined : { text: t('La carte mesure une vitesse cohérente (force {speed} % pour une position à {position} %) : valide pour l’utiliser.', f), bad: false };
    case 'short':
      return inUse ? undefined : { text: t('Tire le lanceur plus loin pour juger la vitesse de la carte (au moins {n} % de la course).', { n: Math.round(SPEED_MIN_APEX * 100) }), bad: false };
    case 'flat':
      return {
        text: inUse
          ? t('La carte n’envoie aucune vitesse pendant le tir (firmware sans vitesse ?) : le tir serait mou. Coupe cette ligne : VPX la calcule d’après la position.')
          : t('La carte n’envoie aucune vitesse pendant le tir (firmware sans vitesse ?) : VPX la calcule d’après la position.'),
        bad: inUse,
      };
    case 'off':
      return {
        text: inUse
          ? t('La vitesse de la carte donne {speed} % pour une position à {position} % : le tir ne ressemble pas à ce que fait le lanceur. Coupe cette ligne : VPX la calcule d’après la position.', f)
          : t('La vitesse de la carte ne colle pas à la position ({speed} % contre {position} %) : VPX la calcule d’après la position.', f),
        bad: inUse,
      };
  }
}

/** Force du nudge de l'accéléromètre d'arrivée s'il est sur ce joystick ; sinon celle de départ de l'étape. */
function keptGain(step: PlungerStep, device: string): number {
  const before = step.initial?.nudge;
  return before?.device === device && before.gain !== undefined ? before.gain : NUDGE_GAIN.start;
}

/** Nouvelle détection ; « Garder le réglage actuel » ramène celui d'arrivée. */
function redetect(step: PlungerStep): void {
  step.mode = 'detect';
  step.detection = startDetection();
  step.speed = startSpeedWatch();
  step.editing = false;
  step.selected = actions(step)[0]!;
  delete step.rest;
}

/**
 * Lecture des axes (une trentaine de fois par seconde). Vrai si l'écran change : jauge,
 * tir, fin de la détection.
 */
export function plungerTick(step: PlungerStep, readings: AxisReading[], now: number): boolean {
  const before = JSON.stringify(gauge(step));
  step.readings = readings;
  // Réglage repris de VPX : il n'a que l'identifiant du joystick ; son nom vient de SDL.
  for (const sensor of [step.analog.plunger, step.analog.nudge, step.initial?.plunger, step.initial?.nudge]) {
    if (sensor && !sensor.name) {
      const name = readings.find((r) => r.device === sensor.device)?.name;
      if (name) sensor.name = name;
    }
  }
  if (step.mode === 'detect') {
    step.detection = feedDetection(step.detection, readings);
    const axis = detectedAxis(step.detection);
    if (axis?.released) {
      // La détection décide du capteur et de son sens ; le reste vient de proposedAnalog. Un
      // accéléromètre déjà réglé (ou éteint) reste tel quel : il ne dépend pas du lanceur, et peut
      // être sur une autre carte. Sinon, celui d'un Pinscape lu, avec la force déjà réglée.
      const proposed = proposedAnalog(axis);
      const before = step.analog;
      const nudge = before.nudge ?? (before.nudgeOff ? undefined : (proposed.nudge ?? proposedNudge(readings)));
      step.analog = { plunger: proposed.plunger, ...(nudge && { nudge }), ...(!nudge && before.nudgeOff && { nudgeOff: true }) };
      if (nudge && !before.nudge) nudge.gain = keptGain(step, nudge.device);
      step.rest = axis.rest;
      step.mode = 'settings';
      step.shot = { recent: [] };
      step.speed = startSpeedWatch();
      step.peak = 0;
      step.selected = 'save';
      return true;
    }
  } else if (step.sampledAt === undefined || now - step.sampledAt >= TICK_SAMPLE_GAP_MS) {
    // Repli : sans relevé à chaque sondage des joysticks (plungerSample), la lecture de l'écran fait foi.
    plungerSample(step, readings, now);
  }
  return JSON.stringify(gauge(step)) !== before;
}

/** Un relevé de l'écran plus proche que ça d'un relevé du sondage n'est pas pris : la même lecture compterait deux fois. */
const TICK_SAMPLE_GAP_MS = 20;

/**
 * Relevé de la position du lanceur, à chaque sondage des joysticks (toutes les 10 ms) et non
 * plus à chaque lecture de l'écran (30 ms) : un lâcher dure une cinquantaine de millisecondes et
 * le recul maximal, qui fait la force du tir comme dans VPX, ne tient parfois que quelques
 * millisecondes. À 30 ms, la force affichée dépendait de la chance du relevé (novembre 2026,
 * rapports d'un joueur : « tiré à fond, 40 % »). Rend vrai si la jauge change.
 */
export function plungerSample(step: PlungerStep, readings: AxisReading[], now: number): boolean {
  const p = step.mode === 'settings' ? step.analog.plunger : undefined;
  const raw = p && readings.find((r) => r.device === p.device)?.values[p.axis];
  if (!p || raw === undefined) return false;
  const before = JSON.stringify(gauge(step));
  step.sampledAt = now;
  const position = plungerPosition(raw, p);
  const last = step.shot.last;
  const until = step.shot.bounceUntil;
  const recent = step.shot.recent;
  step.shot = watchShot(step.shot, position, now);
  step.peak = step.shot.last !== last ? 0 : Math.max(step.peak, position);
  // Vitesse de la carte, relevée au même rythme : l'axe réglé, sinon celui qu'on pourrait régler.
  const speedAxis = p.speedAxis ?? speedCandidate(step);
  const speedBefore = step.speed.last;
  const newShot = step.shot.last !== last && step.shot.last ? { apex: step.shot.last.strength } : undefined;
  step.speed = watchSpeed(step.speed, speedAxis === undefined ? undefined : plungerDevice(step)?.values[speedAxis], now, newShot);
  if (step.speed.last !== speedBefore && step.speed.last) {
    const s = step.speed.last;
    console.log(`Lanceur : vitesse de la carte ${s.raw.toFixed(3)} (axe ${speedAxis === undefined ? '-' : axisLabel(speedAxis)}), recul ${Math.round(s.apex * 100)} %, force ${speedFacts(s).speed} % : ${s.verdict}`); // i18n-ignore : journal
  }
  // Journal (joint aux rapports) : de quoi voir ce que le lanceur a envoyé quand un joueur se plaint de sa force.
  if (step.shot.last !== last) {
    const trace = [...recent, [now, position] as [number, number]].map(([at, v]) => `${Math.round(at - now)} ms ${Math.round(v * 100)} %`).join(', ');
    console.log(`Lanceur : tir à ${Math.round(step.shot.last!.strength * 100)} % (axe lu ${Math.round(raw * 100)} %) ; relevés : ${trace}`); // i18n-ignore : journal
  } else if (step.shot.bounceUntil !== until && until !== undefined) console.log(`Lanceur : rebond écarté, le tir reste à ${Math.round(step.shot.last!.strength * 100)} %`); // i18n-ignore : journal
  return JSON.stringify(gauge(step)) !== before;
}

export interface GaugeView {
  /** Position de -1/3 (poussé vers l'avant) à 1 (tiré à fond), 0 au repos. */
  position: number;
  /** Plus grand recul depuis le dernier tir. */
  peak: number;
  /** Force du dernier tir, en pourcentage : celle que VPX utilisera. */
  shot?: number;
  /** D'où vient cette force : la vitesse de la carte (axe réglé), ou la position (calcul de VPX). */
  source?: 'speed' | 'position';
  /** Ce que la jauge montre : l'axe du lanceur, ou celui qui bouge pendant la détection. */
  label: string;
  /** Joystick du lanceur absent. */
  missing?: boolean;
}

const pct = (v: number) => Math.round(v * 100) / 100;

export function gauge(step: PlungerStep): GaugeView | undefined {
  if (step.mode === 'detect') {
    const live = liveAxis(step.detection);
    if (!live) return undefined;
    return { position: pct(Math.min(1, Math.abs(live.offset))), peak: 0, label: Math.abs(live.offset) >= 0.05 ? t('Axe {axis} de {device}', { axis: axisLabel(live.axis), device: live.name || live.device }) : '' };
  }
  const p = step.analog.plunger;
  if (!p) return undefined;
  const raw = plungerDevice(step)?.values[p.axis];
  const label = t('Axe {axis} de {device}', { axis: axisLabel(p.axis), device: deviceName(step, p.device, p.name) });
  if (raw === undefined) return { position: 0, peak: 0, label, missing: true };
  // La force du tir est celle que VPX en tirera : la vitesse de la carte si son axe est réglé, sinon la position.
  const speed = p.speedAxis === undefined ? undefined : currentSpeedShot(step.speed);
  const shot = p.speedAxis === undefined ? step.shot.last && Math.round(step.shot.last.strength * 100) : speed && Math.round(speedForce(speed.raw, p.speedReversed ?? p.reversed) * 100);
  return { position: pct(Math.max(-1 / 3, plungerPosition(raw, p))), peak: pct(step.peak), ...(shot !== undefined && { shot, source: p.speedAxis === undefined ? 'position' : 'speed' }), label };
}

const ROW_LABELS: Record<PlungerRow, () => string> = {
  sensor: () => t('Capteur'),
  direction: () => t('Sens'),
  deadZone: () => t('Zone morte'),
  speed: () => t('Vitesse mesurée par la carte'),
  nudge: () => t('Accéléromètre (nudge)'),
};

function rowValue(step: PlungerStep, row: PlungerRow): string {
  const p = step.analog.plunger!;
  switch (row) {
    case 'sensor':
      return t('Axe {axis} · {device}', { axis: axisLabel(p.axis), device: deviceName(step, p.device, p.name) });
    case 'direction':
      return p.reversed ? t('Inversé') : t('Normal');
    case 'deadZone':
      return step.editing ? `◀ ${Math.round(p.deadZone * 100)} % ▶` : `${Math.round(p.deadZone * 100)} %`;
    case 'speed':
      return p.speedAxis === undefined ? t('Non, calculée par VPX d’après la position') : t('Oui, axe {axis}', { axis: axisLabel(p.speedAxis) });
    case 'nudge': {
      const n = step.analog.nudge;
      if (!n) return t('Non');
      const axes = { x: axisLabel(n.x), y: axisLabel(n.y) };
      // Sur une autre carte que le lanceur : laquelle.
      return n.device === p.device ? t('Oui, axes {x} et {y}', axes) : t('Axes {x} et {y} · {device}', { ...axes, device: deviceName(step, n.device, n.name) });
    }
  }
}

/** Ligne qui explique la ligne choisie, sous la liste. */
function rowHelp(step: PlungerStep, choice: PlungerRow | PlungerAction | undefined): string {
  switch (choice) {
    case 'sensor':
      return t('Valider : refaire la détection (tirer et lâcher le lanceur).');
    case 'direction':
      return t('La jauge doit monter quand on tire le lanceur.');
    case 'deadZone':
      return step.editing ? t('Juste assez pour que la jauge reste à 0 quand le lanceur est au repos.') : t('Part de la course ignorée au repos, contre le bruit du capteur.');
    case 'speed':
      return speedAdvice(step)?.text ?? t('La carte mesure elle-même la vitesse du lanceur, mais seulement si son firmware sait le faire : vérifie-le d’abord par un tir.');
    case 'nudge':
      return t('L’accéléromètre de la carte détecte les nudges. Le sens des axes et la force se règlent par le test des coups, à l’étape « Nudge et tilt ».');
    case 'none':
      return t('VPX ne lira aucun lanceur analogique : le bouton Lanceur seul.');
    default:
      return '';
  }
}

export interface PlungerViewKeys {
  previous: string;
  next: string;
  confirm: string;
  exit: string;
}

/** Ce que screen.js affiche : question, jauge, lignes et actions (cliquables), aide. */
export function plungerView(step: PlungerStep, saveLabel: string, keys: PlungerViewKeys) {
  const selected = choices(step).includes(step.selected) ? step.selected : undefined;
  const g = gauge(step);
  const actionLabels: Record<PlungerAction, string> = {
    save: saveLabel,
    keep: t('Garder le réglage actuel'),
    none: t('Pas de lanceur analogique'),
  };
  const common = {
    gauge: g ?? { position: 0, peak: 0, label: '' },
    buttons: rows(step).map((row) => ({ label: ROW_LABELS[row](), key: rowValue(step, row), state: 'done', selected: selected === row })),
    actions: actions(step).map((id) => ({ id, label: actionLabels[id], selected: selected === id })),
  };
  if (step.mode === 'detect') {
    const devices = step.readings.length;
    return {
      ...common,
      prompt: t('Tire le lanceur à fond, puis lâche-le'),
      measure: t('Lanceur'),
      name: devices ? t('Axes lus : {names}', { names: step.readings.map((r) => r.name || r.device).join(', ') }) : t('Aucun joystick à axes branché'),
      details: step.initial ? t('Réglage actuel : {what}', { what: initialLine(step) }) : t('Plunger à capteur (potentiomètre…) lu par un Pinscape ou un contrôleur en mode joystick.'),
      notice: step.notice ?? (devices ? undefined : t('Branche le Pinscape, ou choisis « Pas de lanceur analogique » si le lanceur est un simple bouton.')),
      step: t('L’axe qui bouge le plus devient le lanceur.'),
      hint: t('{previous} / {next} : choisir · {confirm} : valider · {exit} : revenir', { previous: keys.previous, next: keys.next, confirm: keys.confirm, exit: keys.exit }),
    };
  }
  const shot = g?.shot;
  const advice = speedAdvice(step);
  return {
    ...common,
    prompt: t('Lanceur analogique'),
    measure: undefined,
    name: step.origin === 'vpx' && JSON.stringify(step.analog) === JSON.stringify(step.initial) ? t('Réglage trouvé dans VPX') : t('Essaie le lanceur : la jauge suit ce que VPX lira'),
    details: rowHelp(step, selected),
    notice: step.notice ?? (g?.missing ? t('Joystick du lanceur introuvable : est-il branché ?') : advice?.bad ? advice.text : step.rest !== undefined ? restProblem(step.rest) : undefined),
    step: shot === undefined ? t('Tire et lâche le lanceur pour l’essayer') : g?.source === 'speed' ? t('Dernier tir : force {n} % (vitesse mesurée par la carte)', { n: shot }) : t('Dernier tir : force {n} %', { n: shot }),
    hint: step.editing
      ? t('{previous} / {next} : moins / plus · {confirm} : terminer', { previous: keys.previous, next: keys.next, confirm: keys.confirm })
      : t('{previous} / {next} : choisir · {confirm} : changer ou valider · {exit} : revenir · Clic sur une ligne : la changer', { previous: keys.previous, next: keys.next, confirm: keys.confirm, exit: keys.exit }),
  };
}

function initialLine(step: PlungerStep): string {
  const p = step.initial?.plunger;
  if (!p) return t('pas de lanceur analogique');
  return t('axe {axis} de {device}', { axis: axisLabel(p.axis), device: deviceName(step, p.device, p.name) });
}
