// Étape « Tilt » de l'assistant : ce qui fait tilter la borne (tilt.ts, core).
//
// - balancier de la borne : le bouton « Balancier de tilt » relevé à l'étape « Boutons » (une
//   entrée du Pinscape en bouton de joystick, ou la touche T d'un encodeur) ; le balancier
//   simulé de VPX est alors éteint, sinon un même coup compterait deux fois ;
// - balancier simulé par VPX : il suit les secousses de l'accéléromètre (étape « Lanceur ») et
//   les boutons de nudge ; l'angle du contact se règle aux flippers ;
// - pas de tilt (aucun balancier relevé).
//
// L'accéléromètre se choisit ici, sans lien avec le lanceur (lanceur à bouton, ou sur une autre
// carte que le KL25Z) : celui du lanceur s'il a été réglé, sinon le premier Pinscape lu, proposé
// d'office tant qu'il n'a pas été éteint à la main ; la ligne « Accéléromètre » passe d'une carte
// à l'autre, puis à « Aucun ».
//
// Avec un accéléromètre, le test des coups (nudge-setup.ts) règle ce que la carte ne peut pas deviner :
// le joueur tape à gauche, à droite, puis de face ; l'étape en déduit quel axe est le côté et lequel est
// l'avant, leur sens (VPX ne garde, pour un coup de face, que le Y négatif, et n'a plus de rotation), et
// la force des secousses (échelle des axes, NUDGE_GAIN) sur un coup réel : VPX ignore une secousse trop
// faible (plunger.ts). Il démarre seul tant que l'accéléromètre n'a pas été testé.
//
// Essai sur le même écran, deux témoins qui reçoivent la même secousse de la caisse, calculée comme VPX
// la calculera d'après les axes de l'accéléromètre lus par la bibliothèque SDL de VPX :
// - la bille (nudge-ball.ts) montre la FORCE du nudge : ce que le coup fait à une bille ;
// - le balancier vu de dessus montre le SEUIL du tilt : l'anneau s'allume à chaque contact (un tilt).
// Le balancier de la borne s'allume à chaque contact réel. Tout se fait aussi à la souris.

import {
  axisLabel,
  clampNudgeGain,
  clampThreshold,
  feedNudgeTest,
  formatNumber,
  gainLabel,
  hasBob,
  keyLabel,
  NUDGE_GAIN,
  nudgeCandidates,
  nudgeFloor,
  nudgeOn,
  nudgeScale,
  nudgeTestResult,
  plumbOptionsFromIni,
  plumbView,
  proposedNudge,
  proposedTilt,
  setPlumbShape,
  setPlumbThreshold,
  NUDGE_PAIRS,
  nudgeTestProgress,
  startNudgeTest,
  startPlumb,
  stepNudgeGain,
  stepPlumb,
  t,
  THRESHOLD_STEP,
  thresholdLabel,
  tiltFromIni,
  tiltModeLabel,
  tiltModes,
  type AxisReading,
  type CabinetAnalog,
  type CabinetButtons,
  type CabinetTilt,
  type NudgeOrientation,
  type NudgeTest,
  type NudgeTestResult,
  type PlumbSimulation,
  type TapProblem,
  type TiltMode,
} from '@cyberpinball/core';

/** Lignes du réglage. */
export type TiltRow = 'mode' | 'threshold' | 'sensor' | 'gain' | 'test';
export type TiltAction = 'save';

/** Durée pendant laquelle un contact (simulé ou réel) reste allumé à l'écran. */
const FLASH_MS = 800;
/** Plus forte secousse lue : celle des dernières secondes. */
const RAW_PEAK_MS = 3000;

export interface TiltStep {
  /** Réglage proposé, enregistré par « Enregistrer » (« Continuer » dans l'assistant complet). */
  tilt: CabinetTilt;
  modes: TiltMode[];
  /** Ce que VPX fait aujourd'hui, quand l'étape n'a jamais été faite. */
  vpx?: CabinetTilt;
  /** Balancier de la borne : sa touche ou son bouton de joystick. */
  bob?: string;
  /** Accéléromètre : celui enregistré, celui choisi sur la ligne « Accéléromètre », ou le Pinscape proposé. */
  nudge?: CabinetAnalog['nudge'];
  /** Accéléromètre d'arrivée : il garde ses axes, sa force et ses sens s'il est choisi de nouveau. */
  initialNudge?: CabinetAnalog['nudge'];
  /** Accéléromètre éteint à la main : le Pinscape n'est plus proposé. */
  nudgeOff: boolean;
  /** Force du nudge proposée (accéléromètre seulement), enregistrée avec le tilt. */
  gain?: number;
  /** [Input] Mapping.Nudge0.Strength : le seuil de VPX en dépend aussi. */
  strength: number;
  selected: TiltRow | TiltAction;
  /** Ligne en cours de réglage aux flippers : l'angle ou la force. */
  editing?: 'threshold' | 'gain';
  /** Test des coups en cours (gauche, droite, face) ; undefined s'il n'a pas démarré ou est fini. */
  test?: NudgeTest;
  /** Ce que le dernier test a trouvé, pour le dire au joueur. */
  outcome?: NudgeTestResult;
  /** Les trois coups du dernier test ne donnaient ni un côté ni un avant : il recommence. */
  retry?: boolean;
  /** Secousses lues récemment : [instant, plus grande valeur des deux axes, de 0 à 1]. */
  raw: [number, number][];
  sim: PlumbSimulation;
  readings: AxisReading[];
  last?: number;
  /** Dernier contact simulé vu, pour l'allumer un moment. */
  tiltAt?: number;
  seenTilts: number;
  /** Contacts du balancier de la borne pendant l'essai, et le dernier. */
  bobContacts: number;
  bobAt?: number;
}

/** Arrivée sur l'étape : le réglage enregistré, sinon celui proposé d'après VPX et les boutons relevés. */
export function startTiltStep(saved: CabinetTilt | undefined, ini: string, buttons: CabinetButtons | undefined, analog: CabinetAnalog | undefined): TiltStep {
  const modes = tiltModes(buttons);
  const tilt = structuredClone(saved ?? proposedTilt(ini, buttons));
  // Un mode qui n'est plus possible (balancier retiré à l'étape « Boutons », ou ajouté depuis « Pas de tilt »).
  if (!modes.includes(tilt.mode)) tilt.mode = tilt.mode === 'bob' ? 'simulated' : 'bob';
  tilt.threshold = clampThreshold(tilt.threshold);
  const options = plumbOptionsFromIni(ini, tilt.threshold);
  const nudge = analog?.nudge;
  const step: TiltStep = {
    tilt,
    modes,
    ...(!saved && { vpx: tiltFromIni(ini, buttons) }),
    ...(hasBob(buttons) && { bob: buttons!.tilt }),
    ...(nudge && { nudge: structuredClone(nudge), initialNudge: structuredClone(nudge) }),
    nudgeOff: !nudge && Boolean(analog?.nudgeOff),
    // Force jamais réglée (échelle 1, celle de VPX) : celle d'un Pinscape en « 1G » est proposée.
    ...(nudge && { gain: clampNudgeGain(nudge.gain ?? NUDGE_GAIN.start) }),
    strength: options.strength ?? 1,
    selected: 'save',
    raw: [],
    sim: startPlumb(options),
    readings: [],
    seenTilts: 0,
    bobContacts: 0,
  };
  applyGain(step);
  if (step.nudge && !step.nudge.tested) step.test = newTest(step.nudge);
  return step;
}

/**
 * Les capteurs de la borne avec l'accéléromètre de l'étape et sa force ; inchangés si l'étape
 * n'a ni accéléromètre ni accéléromètre éteint (rien à écrire dans VPX).
 */
export function analogWithGain(step: TiltStep, analog: CabinetAnalog | undefined): CabinetAnalog | undefined {
  if (!step.nudge && !step.nudgeOff) return analog;
  const rest: CabinetAnalog = { ...analog };
  delete rest.nudge;
  delete rest.nudgeOff;
  if (!step.nudge) return { ...rest, nudgeOff: true };
  return { ...rest, nudge: { ...step.nudge, ...(step.gain !== undefined && { gain: step.gain }) } };
}

/** La simulation lit les axes à la force choisie, comme VPX les lira. */
function applyGain(step: TiltStep): void {
  const n = step.nudge;
  if (!n || step.gain === undefined) return;
  const shape = (axis: 'x' | 'y') => ({ deadZone: 0, limit: 1, scale: nudgeScale({ ...n, gain: step.gain }, axis) });
  setPlumbShape(step.sim, shape('x'), shape('y'));
}

/** Nouvel accéléromètre (ou aucun) : sa force, et la simulation qui le lit. */
function setSensor(step: TiltStep, nudge: CabinetAnalog['nudge']): void {
  step.nudge = nudge && structuredClone(nudge);
  step.gain = nudge ? clampNudgeGain(nudge.gain ?? NUDGE_GAIN.start) : undefined;
  if (nudge) applyGain(step);
  else setPlumbShape(step.sim, undefined, undefined);
  // Une carte jamais testée : le test des coups démarre seul (axes, sens et force se règlent sur ses coups).
  step.test = nudge && !nudge.tested ? newTest(nudge) : undefined;
  delete step.outcome;
  delete step.retry;
  if (step.editing === 'gain' && !nudge) step.editing = undefined;
}

/** Cartes que la ligne « Accéléromètre » propose : celles qui ont deux axes, plus celle déjà réglée si elle est débranchée. */
function sensorChoices(step: TiltStep): { device: string; name?: string }[] {
  const seen = nudgeCandidates(step.readings).map((r) => ({ device: r.device, name: r.name }));
  const current = step.nudge;
  return current && !seen.some((c) => c.device === current.device) ? [{ device: current.device, name: current.name }, ...seen] : seen;
}

/** Ligne « Accéléromètre » : la carte suivante, puis « Aucun ». */
function nextSensor(step: TiltStep): void {
  const list = sensorChoices(step);
  const at = step.nudge ? list.findIndex((c) => c.device === step.nudge!.device) : -1;
  const next = list[at + 1];
  step.nudgeOff = !next;
  if (!next) return setSensor(step, undefined);
  // La carte d'arrivée garde ses axes, sa force et ses sens ; une autre prend X et Y.
  setSensor(step, step.initialNudge?.device === next.device ? step.initialNudge : nudgeOn(next));
}

export function rows(step: TiltStep): TiltRow[] {
  const sensor = step.nudge || sensorChoices(step).length > 0;
  // Le nudge (taper sur la borne pour bouger la bille) d'abord : c'est ce que le joueur vient régler ;
  // le tilt (balancier) vient après.
  return [
    ...(step.nudge ? (['test'] as const) : []),
    ...(step.gain !== undefined ? (['gain'] as const) : []),
    ...(sensor ? (['sensor'] as const) : []),
    ...(['mode'] as const),
    ...(step.tilt.mode === 'simulated' ? (['threshold'] as const) : []),
  ];
}

function choices(step: TiltStep): (TiltRow | TiltAction)[] {
  return [...rows(step), 'save'];
}

export type TiltOutcome = 'stay' | 'save' | 'unhandled';

export interface TiltKeys {
  previous: boolean;
  next: boolean;
  confirm: boolean;
}

/**
 * Une touche pendant l'étape. Le balancier de la borne compte d'abord (un contact), puis les
 * boutons de l'interface s'il en est un : `code` est la touche ou le bouton de joystick reçu.
 */
export function tiltKey(step: TiltStep, keys: TiltKeys, code: string, now: number): TiltOutcome {
  const bob = step.bob !== undefined && code === step.bob;
  if (bob) {
    step.bobContacts++;
    step.bobAt = now;
  }
  if (step.editing) {
    const delta = keys.previous ? -1 : keys.next ? 1 : 0;
    if (delta && step.editing === 'threshold') setThreshold(step, (Math.round(step.tilt.threshold / THRESHOLD_STEP) + delta) * THRESHOLD_STEP);
    else if (delta) setGain(step, stepNudgeGain(step.gain!, delta));
    else if (keys.confirm) step.editing = undefined;
    else return bob ? 'stay' : 'unhandled';
    return 'stay';
  }
  const list = choices(step);
  const at = Math.max(0, list.indexOf(step.selected));
  if (keys.previous) step.selected = list[(at - 1 + list.length) % list.length]!;
  else if (keys.next) step.selected = list[(at + 1) % list.length]!;
  else if (keys.confirm) return choose(step, list[at]!);
  else return bob ? 'stay' : 'unhandled';
  return 'stay';
}

/** Clic sur une ligne (indice dans rows) ou une action. */
export function tiltClick(step: TiltStep, what: { row: number } | { action: TiltAction }): TiltOutcome {
  step.editing = undefined;
  const choice = 'row' in what ? rows(step)[what.row] : what.action;
  if (!choice) return 'stay';
  step.selected = choice;
  return choose(step, choice);
}

function choose(step: TiltStep, choice: TiltRow | TiltAction): TiltOutcome {
  switch (choice) {
    case 'save':
      return 'save';
    case 'mode': {
      const i = step.modes.indexOf(step.tilt.mode);
      step.tilt.mode = step.modes[(i + 1) % step.modes.length]!;
      return 'stay';
    }
    case 'threshold':
    case 'gain':
      step.editing = choice;
      return 'stay';
    case 'sensor':
      nextSensor(step);
      return 'stay';
    case 'test':
      // En cours : valider l'arrête ; sinon il recommence (de nouveaux coups, une nouvelle mesure).
      if (step.test) delete step.test;
      else if (step.nudge) step.test = newTest(step.nudge);
      delete step.retry;
      return 'stay';
  }
}

function setGain(step: TiltStep, value: number): void {
  step.gain = clampNudgeGain(value);
  applyGain(step);
}

function setThreshold(step: TiltStep, value: number): void {
  step.tilt.threshold = clampThreshold(value);
  setPlumbThreshold(step.sim, step.tilt.threshold);
}

/** Accéléromètre tel qu'on le lit maintenant ; undefined s'il n'est pas réglé ou pas branché. */
/** Test des coups neuf : la paire réglée, et les autres paires d'axes de la carte (RX/RY) surveillées en même temps. */
function newTest(sensor: { x: number; y: number }): NudgeTest {
  return startNudgeTest(NUDGE_PAIRS.filter(([x, y]) => x !== sensor.x || y !== sensor.y));
}

function nudgeAxes(step: TiltStep): { x: number; y: number } | undefined {
  const n = step.nudge;
  const values = n && step.readings.find((r) => r.device === n.device)?.values;
  const x = values?.[n!.x];
  const y = values?.[n!.y];
  return x === undefined || y === undefined ? undefined : { x, y };
}

/**
 * Test des coups : une lecture des axes bruts de la carte (sans échange ni inversion). À la fin, les axes
 * de l'accéléromètre, leur sens, la force et « testé » sont réglés d'après les trois coups.
 */
function runTest(step: TiltStep, axes: { x: number; y: number } | undefined, now: number): void {
  const n = step.nudge;
  if (!step.test || !n) return;
  step.test = feedNudgeTest(step.test, axes, now, step.readings.find((r) => r.device === n.device)?.values);
  if (nudgeTestProgress(step.test).step !== 'done') return;
  const result = nudgeTestResult(step.test, step.strength);
  if (!result) {
    // Trois coups qui ne dessinent pas un côté et un avant : on recommence, sans rien changer.
    step.test = newTest(n);
    step.retry = true;
    return;
  }
  const o = result.orientation;
  // Les coups ont bougé d'autres axes que ceux réglés (RX/RY) : l'accéléromètre est là.
  if (result.pair) [n.x, n.y] = result.pair;
  [n.x, n.y] = o.swap ? [n.y, n.x] : [n.x, n.y];
  if (o.invertX) n.invertX = true;
  else delete n.invertX;
  if (o.invertY) n.invertY = true;
  else delete n.invertY;
  n.tested = true;
  step.gain = result.gain.gain;
  applyGain(step);
  step.outcome = result;
  delete step.test;
  delete step.retry;
}

/** Nom des axes d'une paire : « X/Y », « RX/RY »… */
function pairName(pair: [number, number]): string {
  const names = ['X', 'Y', 'Z', 'RX', 'RY', 'RZ'];
  return pair.map((i) => names[i] ?? String(i + 1)).join('/');
}

/** Ce que le test fait changer, pour l'écran : « côté et avant échangés », « sens du côté inversé »… */
function orientationText(o: NudgeOrientation, pair?: [number, number]): string {
  const parts = [...(pair ? [t('accéléromètre trouvé sur les axes {axes}, que les coups ont fait bouger à la place de ceux réglés', { axes: pairName(pair) })] : []), ...(o.swap ? [t('côté et avant échangés')] : []), ...(o.invertX ? [t('sens du côté inversé')] : []), ...(o.invertY ? [t('sens de l’avant inversé')] : [])];
  return parts.length ? parts.join(', ') : t('sens des axes déjà corrects');
}

/** Coup attendu et défaut du précédent, pour la consigne. */
function testPrompt(test: NudgeTest): string {
  switch (nudgeTestProgress(test).step) {
    case 'left':
      return t('Test 1 sur 3 : tape sur le côté gauche de la caisse, un coup franc.');
    case 'right':
      return t('Test 2 sur 3 : maintenant sur le côté droit.');
    default:
      return t('Test 3 sur 3 : maintenant de face, sur le devant de la caisse, côté joueur.');
  }
}

const PROBLEM_TEXT: Record<TapProblem, () => string> = {
  weak: () => t('Coup trop doux pour être mesuré : recommence, plus franc.'),
  diagonal: () => t('Coup en diagonale : tape bien droit, sur le côté ou de face.'),
  'wrong-side': () => t('C’est le même côté que le coup d’avant : tape sur le côté opposé.'),
  'wrong-axis': () => t('C’est un coup de côté : tape de face, sur le devant de la caisse.'),
};

/** Lecture des axes : la simulation avance du temps écoulé. Vrai si l'écran change. */
export function tiltTick(step: TiltStep, readings: AxisReading[], now: number): boolean {
  // L'écran change avec le balancier, la bille, la plus forte secousse lue (au pour cent près) ou le test.
  const shown = () => JSON.stringify([plumb(step, now), Math.round(rawPeak(step) * 100), step.test && nudgeTestProgress(step.test), step.retry, Boolean(step.outcome), step.nudge?.tested]);
  const before = shown();
  step.readings = readings;
  // Pas d'accéléromètre réglé, ni éteint à la main : celui du premier Pinscape lu, même sans lanceur analogique.
  if (!step.nudge && !step.nudgeOff) {
    const proposed = proposedNudge(readings);
    if (proposed) setSensor(step, proposed);
  }
  // Accéléromètre repris de VPX : il n'a que l'identifiant du joystick ; son nom vient de SDL.
  const sensor = step.nudge;
  if (sensor && !sensor.name) {
    const name = readings.find((r) => r.device === sensor.device)?.name;
    if (name) sensor.name = name;
  }
  const axes = nudgeAxes(step);
  runTest(step, axes, now);
  stepPlumb(step.sim, nudgeAxes(step), step.last === undefined ? 0 : now - step.last);
  step.last = now;
  step.raw = [...step.raw.filter(([at]) => now - at < RAW_PEAK_MS), ...(axes ? [[now, Math.max(Math.abs(axes.x), Math.abs(axes.y))] as [number, number]] : [])];
  if (step.sim.tilts !== step.seenTilts) {
    step.seenTilts = step.sim.tilts;
    step.tiltAt = now;
  }
  return shown() !== before;
}

/** Ce que dessine screen.js : l'anneau du contact et le balancier vu de dessus. */
export interface PlumbDrawing {
  /** Balancier simulé (point mobile) ; sinon le balancier de la borne, qui ne s'allume qu'au contact. */
  simulated: boolean;
  x: number;
  y: number;
  /** Contact en ce moment, ou il y a moins de FLASH_MS. */
  contact: boolean;
  /** Texte au centre de l'anneau quand il n'y a pas de point à montrer. */
  label: string;
  /** Accéléromètre absent : l'anneau est éteint. */
  missing?: boolean;
  /** Bille posée sur le plateau, secouée par la même caisse (la zone montrée a pour rayon 1) ; absente sans accéléromètre. */
  ball?: { x: number; y: number };
}

function plumb(step: TiltStep, now: number): PlumbDrawing {
  const recent = (at: number | undefined) => at !== undefined && now - at < FLASH_MS;
  if (step.tilt.mode === 'simulated') {
    const v = plumbView(step.sim);
    const r = (n: number) => Math.round(n * 100) / 100;
    return { simulated: true, x: r(v.x), y: r(v.y), contact: v.tilted || recent(step.tiltAt), label: '', ...(step.nudge && { ball: { x: r(v.ball.x), y: r(v.ball.y) } }), ...(!nudgeAxes(step) && { missing: true }) };
  }
  // Le nudge (le point qui suit les secousses) ne dépend pas du mode du tilt : avec un accéléromètre,
  // le point bouge toujours, pour qu'on voie la borne le lire ; seul le contact dépend du mode
  // (le balancier de la borne en mode « borne », aucun sinon : le simulé est éteint).
  if (step.nudge) {
    const v = plumbView(step.sim);
    const r = (n: number) => Math.round(n * 100) / 100;
    const bob = step.tilt.mode === 'bob';
    return { simulated: true, x: r(v.x), y: r(v.y), contact: bob && recent(step.bobAt), label: '', ball: { x: r(v.ball.x), y: r(v.ball.y) }, ...(!nudgeAxes(step) && { missing: true }) };
  }
  if (step.tilt.mode === 'bob') return { simulated: false, x: 0, y: 0, contact: recent(step.bobAt), label: keyLabel(step.bob) };
  return { simulated: false, x: 0, y: 0, contact: false, label: t('Pas de tilt'), missing: true };
}

const ROW_LABELS: Record<TiltRow, () => string> = {
  mode: () => 'Tilt',
  threshold: () => t('Seuil du tilt (balancier simulé)'),
  sensor: () => t('Accéléromètre'),
  gain: () => t('Force du nudge'),
  test: () => t('Test des coups'),
};

function rowValue(step: TiltStep, row: TiltRow): string {
  switch (row) {
    case 'mode':
      return step.tilt.mode === 'bob' ? t('{mode} · {key}', { mode: tiltModeLabel('bob'), key: keyLabel(step.bob) }) : tiltModeLabel(step.tilt.mode);
    case 'threshold': {
      const angle = thresholdLabel(step.tilt.threshold);
      return step.editing === 'threshold' ? `◀ ${angle} ▶` : angle;
    }
    case 'gain': {
      const gain = gainLabel(step.gain!);
      return step.editing === 'gain' ? `◀ ${gain} ▶` : gain;
    }
    case 'test':
      if (step.test) return nudgeTestProgress(step.test).step === 'done' ? t('Fait') : t('En cours : {n} sur 3', { n: ['left', 'right', 'front'].indexOf(nudgeTestProgress(step.test).step) + 1 });
      return step.nudge?.tested ? t('Fait · refaire') : t('À faire');
    case 'sensor': {
      const n = step.nudge;
      if (!n) return t('Aucun');
      const device = n.name || step.readings.find((r) => r.device === n.device)?.name || n.device;
      return t('Axes {x} et {y} · {device}', { x: axisLabel(n.x), y: axisLabel(n.y), device });
    }
  }
}

/** Plus forte secousse lue ces dernières secondes, de 0 à 1 (pleine échelle de l'axe). */
function rawPeak(step: TiltStep): number {
  return Math.max(0, ...step.raw.map(([, v]) => v));
}

function rowHelp(step: TiltStep, choice: TiltRow | TiltAction | undefined): string {
  switch (choice) {
    case 'mode':
      if (step.tilt.mode === 'bob') return t('Le vrai balancier de ta borne (le pendule) fait tilter ; le balancier simulé par le logiciel est éteint, sinon un même coup compterait deux fois. La bille suit tes secousses, mais seul le balancier de la borne allume l’anneau.');
      if (step.tilt.mode === 'simulated') return step.bob ? t('Le logiciel simule un balancier d’après tes secousses ; le vrai balancier de la borne compte aussi : un même coup peut compter deux fois.') : t('Pour une borne sans vrai balancier : le logiciel en simule un d’après tes secousses (l’accéléromètre) et les boutons de nudge. Si la bille bouge trop peu, refais le test des coups ou change la force du nudge.');
      return t('Ni vrai balancier ni balancier simulé : la borne ne tilte pas (la touche T reste celle du tilt). La bille à l’écran montre quand même tes secousses.');
    case 'threshold':
      return step.editing === 'threshold'
        ? t('Plus petit : tilt plus facile. VPX va de {min} à {max}, {def} par défaut.', { min: thresholdLabel(0.15), max: thresholdLabel(4), def: thresholdLabel(1) })
        : t('Angle auquel le balancier simulé touche son anneau : plus petit, tilt plus facile.');
    case 'sensor':
      return t('Carte dont l’accéléromètre détecte les nudges quand tu tapes sur la borne (un Pinscape : axes X et Y), quelle que soit la carte du lanceur. Valider : la carte suivante, puis « Aucun ».');
    case 'test':
      return t('Tape à gauche, à droite, puis de face : l’assistant en déduit le sens des axes de la carte et règle la force du nudge sur tes coups. Valider : refaire le test.');
    case 'gain':
      return t('Plus grand : la bille bouge davantage pour le même coup. C’est la force du nudge, pas le seuil du tilt : le test des coups la règle d’après tes coups, ici tu l’affines.');
    default:
      // « Enregistrer » : ce qu'il reste à faire, et ce que VPX fait aujourd'hui quand l'étape n'a jamais été faite.
      return step.vpx ? t('Réglage actuel de VPX : {what}', { what: vpxLine(step.vpx) }) : '';
  }
}

/** Ce que VPX fait aujourd'hui, pour l'écran. */
function vpxLine(tilt: CabinetTilt): string {
  return tilt.mode === 'simulated' ? t('{mode}, contact à {angle}', { mode: tiltModeLabel('simulated'), angle: thresholdLabel(tilt.threshold) }) : t('balancier simulé éteint');
}

export interface TiltViewKeys {
  previous: string;
  next: string;
  confirm: string;
  exit: string;
}

/** Ce que screen.js affiche : question, balancier, lignes et actions (cliquables), aide. */
export function tiltView(step: TiltStep, saveLabel: string, keys: TiltViewKeys, now = Date.now()) {
  const selected = choices(step).includes(step.selected) ? step.selected : undefined;
  const drawing = plumb(step, now);
  const simulated = step.tilt.mode === 'simulated';
  const v = plumbView(step.sim);
  const n = step.nudge;
  // Ce que lit l'accéléromètre, et sous quoi VPX l'ignore : de quoi régler la force à l'essai.
  const accelerometer =
    n && step.gain !== undefined
      ? t('Axes {x} et {y} de {device} : nudge lu {pct} %, VPX l’ignore sous {floor} %', {
          x: axisLabel(n.x),
          y: axisLabel(n.y),
          device: n.name || n.device,
          pct: Math.round(rawPeak(step) * 100),
          floor: Math.round(nudgeFloor(step.gain, step.strength) * 100),
        })
      : undefined;
  let line: string;
  if (simulated) {
    line = v.tilts
      ? t('Contacts avec l’anneau : {n} · depuis le dernier, {pct} % du contact, nudge de {g} g', { n: v.tilts, pct: Math.round(v.peak * 100), g: formatNumber(v.accel, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })
      : t('Tape sur la borne : {pct} % du contact au plus, nudge de {g} g', { pct: Math.round(v.peak * 100), g: formatNumber(v.accel, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
  } else if (step.tilt.mode === 'bob') {
    line = step.bobContacts ? t('Contacts du balancier : {n}', { n: step.bobContacts }) : t('Fais toucher l’anneau au balancier pour l’essayer');
  } else line = t('La borne ne tiltera pas.');
  return {
    prompt: t('Nudge et tilt'),
    measure: undefined,
    // La consigne : quoi faire sur la borne, et quoi régler si ça ne va pas.
    name: step.test
      ? testPrompt(step.test)
      : step.nudge
        ? step.outcome
          ? t('Test fait : {what}. Tape encore sur la borne pour voir la bille bouger, puis enregistre.', { what: orientationText(step.outcome.orientation, step.outcome.pair) })
          : t('Tape sur la borne : la bille montre la force de ton nudge, l’anneau le seuil du tilt.')
        : step.tilt.mode === 'bob'
        ? t('Fais toucher l’anneau au balancier de la borne pour l’essayer, puis enregistre.')
        : t('Choisis le tilt, puis enregistre.'),
    details: rowHelp(step, selected),
    notice: step.test && nudgeTestProgress(step.test).problem
      ? PROBLEM_TEXT[nudgeTestProgress(step.test).problem!]()
      : step.retry
        ? t('Les trois coups ne donnent pas un côté et un avant clairs : recommence, bien droit, à gauche, à droite puis de face.')
        : step.outcome?.gain.weak
          ? t('Même à la force maximale, tes coups restent faibles pour VPX : tape plus franchement et refais le test.')
          : simulated && !step.nudge
            ? t('Pas d’accéléromètre : seuls les boutons de nudge feront bouger le balancier simulé, et cet essai ne le montre pas.')
            : step.nudge && drawing.missing
              ? t('Accéléromètre introuvable : est-il branché ?')
              : undefined,
    plumb: drawing.ball
      ? { ...drawing, caption: '', ringTitle: t('Seuil du tilt : le pendule'), ballTitle: t('Force du nudge : la bille'), ballCaption: accelerometer ?? '' }
      : { ...drawing, caption: accelerometer ?? '' },
    step: line,
    buttons: rows(step).map((row) => ({ label: ROW_LABELS[row](), key: rowValue(step, row), state: 'done', selected: selected === row })),
    actions: [{ id: 'save', label: saveLabel, selected: selected === 'save' }],
    hint: step.editing
      ? t('{previous} / {next} : moins / plus · {confirm} : terminer', { previous: keys.previous, next: keys.next, confirm: keys.confirm })
      : t('{previous} / {next} : choisir · {confirm} : changer ou valider · {exit} : revenir · Clic sur une ligne : la changer', { previous: keys.previous, next: keys.next, confirm: keys.confirm, exit: keys.exit }),
  };
}
