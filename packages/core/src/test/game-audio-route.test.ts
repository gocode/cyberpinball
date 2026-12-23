// Sortie audio des jeux sans choix de sortie (Pinball FX, FX3, Midnight, Future Pinball), 28/11/2026 : « le son
// ne sort pas par les bonnes enceintes ». L'invariant : la partie joue sur la sortie de l'étape « Son »
// (playfield, sinon fronton), la sortie par défaut d'avant est rendue après, et rien n'est posé si la
// sortie voulue est absente ou déjà la bonne.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  CHROMIUM_STREAM_CLOSE_DELAY_MS,
  GAME_OUTPUT_CHOICES,
  gameAudioRoute,
  gameOutputChoice,
  futurePinballSoundReport,
  audioSinkScript,
  audioTraceSummary,
  menuStreamsLine,
  jukeboxRoutesOnDefault,
  hresultText,
  MENU_AUDIO_FIRST_CHECK_MS,
  MENU_OUTPUT_FREE_WAIT_MS,
  MENU_OUTPUT_PROBE_EVERY_MS,
  MENU_SINK_REPAIR_TRIES,
  MENU_SINK_RESET_MS,
  MENU_SINK_RESETS_MS,
  menuAudioCheck,
  menuAudioMustFollowDefault,
  VPX_DEFAULT_AUDIO_ORDER,
  wantedGameOutput,
  waitMenuOutputFree,
  watchMenuAudio,
  type CabinetAudio,
  type MenuAudioWatch,
  type ObservedAudioOutput,
  type ObservedDisplay,
} from '../index';
import { REPO_ROOT } from './i18n-scan';

interface Deps {
  readDefault: () => string | undefined;
  setDefault: (id: string) => boolean;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { routeGameAudio, restoreLeftoverGameAudio } = require(path.join(REPO_ROOT, 'app', 'dist', 'game-audio-route.js')) as {
  routeGameAudio: (facts: { dataDir: string; label: string; audio: CabinetAudio | undefined; outputs: ObservedAudioOutput[]; displays?: ObservedDisplay[]; log: (line: string) => void; deps: Deps; beforeDefault?: (target: { id: string; name: string }) => Promise<void> }) => Promise<() => void>;
  restoreLeftoverGameAudio: (dataDir: string, log: (line: string) => void, deps: Deps) => void;
};

const HEADSET = '{0.0.0.00000000}.{casque}';
const SPEAKERS = '{0.0.0.00000000}.{realtek}';
const outputs = [
  { endpointId: HEADSET, friendlyName: 'Casque (USB)' },
  { endpointId: SPEAKERS, friendlyName: 'Haut-parleurs (High Definition Audio Device)' },
] as unknown as ObservedAudioOutput[];
const audio = { roles: { playfield: SPEAKERS }, outputs: [] } as unknown as CabinetAudio;

/** Une machine : sa sortie par défaut, ce qu'on y pose. */
function windows(initial: string | undefined, refuse = false) {
  const state = { current: initial, sets: [] as string[] };
  const deps: Deps = {
    readDefault: () => state.current,
    setDefault: (id) => {
      state.sets.push(id);
      if (refuse) return false;
      state.current = id;
      return true;
    },
  };
  return { state, deps };
}
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-gar-'));

test('décision : une sortie par défaut autre que celle de l’étape « Son » est remplacée, quel que soit le jeu', () => {
  const r = gameAudioRoute({ defaultId: HEADSET, outputs, audio });
  assert.equal(r.target?.id, SPEAKERS);
  assert.equal(r.target?.role, 'playfield');
  assert.match(r.line, /Haut-parleurs \(High Definition Audio Device\)/);
});

test('décision : sortie recréée par Windows sous un autre identifiant, retrouvée par son ContainerId (borne, 22/12/2026)', () => {
  const CONTAINER = '{bdb0742f-5179-5401-a77d-9e17ae00f08e}';
  const OLD = '{0.0.0.00000000}.{ecran-ancien}';
  const NEW = '{0.0.0.00000000}.{ecran-recree}';
  const saved = { roles: { playfield: OLD }, outputs: [{ endpointId: OLD, containerId: CONTAINER, label: 'PL4380UH' }] } as unknown as CabinetAudio;
  const now = [{ endpointId: NEW, friendlyName: 'PL4380UH (NVIDIA High Definition Audio)', containerId: CONTAINER }, outputs[0]!] as unknown as ObservedAudioOutput[];
  const r = gameAudioRoute({ defaultId: HEADSET, outputs: now, audio: saved });
  assert.equal(r.target?.id, NEW, r.line);
});

test('décision : déjà la bonne (casse de l’identifiant sans importance), sortie absente ou étape « Son » vide : rien à poser', () => {
  assert.equal(gameAudioRoute({ defaultId: SPEAKERS.toUpperCase(), outputs, audio }).target, undefined);
  assert.equal(gameAudioRoute({ defaultId: HEADSET, outputs: [outputs[0]!], audio }).target, undefined, 'carte débranchée : Windows garde la sienne');
  assert.match(gameAudioRoute({ defaultId: HEADSET, outputs: [outputs[0]!], audio }).line, /introuvable/);
  assert.equal(gameAudioRoute({ defaultId: HEADSET, outputs, audio: undefined }).target, undefined);
  // Sans playfield : le fronton.
  const backglass = { roles: { backglass: SPEAKERS }, outputs: [] } as unknown as CabinetAudio;
  assert.equal(gameAudioRoute({ defaultId: HEADSET, outputs, audio: backglass }).target?.role, 'backglass');
});

test('décision : le haut-parleur d’un écran de la borne ne passe qu’après les enceintes (rapport du 28/11/2026 : le son sortait de l’écran)', () => {
  const SCREEN = '{0.0.0.00000000}.{ecran}';
  const CONTAINER = '{5C5D31D9-DA90-5984-B322-628AD26691C4}';
  const both = [
    { endpointId: SCREEN, friendlyName: 'PL4380UH (NVIDIA High Definition Audio)', containerId: CONTAINER, formFactor: 9 },
    { endpointId: SPEAKERS, friendlyName: 'Haut-parleurs (High Definition Audio Device)', containerId: '{00000000-0000-0000-FFFF-FFFFFFFFFFFF}', formFactor: 1 },
  ] as unknown as ObservedAudioOutput[];
  const displays = [{ containerId: CONTAINER.toLowerCase() }] as unknown as ObservedDisplay[];
  // Plateau sur l'écran, enceintes au fronton : les enceintes.
  const split = { roles: { playfield: SCREEN, backglass: SPEAKERS }, outputs: [] } as unknown as CabinetAudio;
  const r = gameAudioRoute({ defaultId: SCREEN, outputs: both, audio: split, displays });
  assert.equal(r.target?.id, SPEAKERS);
  assert.equal(r.target?.role, 'backglass');
  // Rien d'autre que l'écran : l'écran, faute de mieux.
  const onlyScreen = { roles: { playfield: SCREEN }, outputs: [] } as unknown as CabinetAudio;
  assert.equal(gameAudioRoute({ defaultId: SPEAKERS, outputs: both, audio: onlyScreen, displays }).target?.id, SCREEN);
  // Enceintes débranchées : l'écran qui est là passe avant une sortie absente.
  assert.equal(gameAudioRoute({ defaultId: SPEAKERS, outputs: [both[0]!], audio: split, displays }).target?.id, SCREEN);
});

test('VPX (29/11/2026, Ghostbusters : la musique de la ROM sortait de l’écran du DMD, sortie par défaut de Windows) : le fronton est posé, jamais l’écran s’il y a mieux', () => {
  const DMD = '{0.0.0.00000000}.{dmd}';
  const EXCITERS = '{0.0.0.00000000}.{exciters}';
  const CONTAINER = '{5C5D31D9-DA90-5984-B322-628AD26691C4}';
  const all = [
    { endpointId: DMD, friendlyName: 'TYPEC (Intel Display Audio)', containerId: CONTAINER, formFactor: 9 },
    { endpointId: SPEAKERS, friendlyName: 'Haut-parleurs (High Definition Audio Device)', formFactor: 1 },
    { endpointId: EXCITERS, friendlyName: 'Exciters (USB)', formFactor: 1 },
  ] as unknown as ObservedAudioOutput[];
  const displays = [{ containerId: CONTAINER.toLowerCase() }] as unknown as ObservedDisplay[];
  const cab = { roles: { playfield: EXCITERS, backglass: SPEAKERS }, outputs: [] } as unknown as CabinetAudio;
  // Son de la ROM, du B2S : celui du fronton.
  const r = gameAudioRoute({ defaultId: DMD, outputs: all, audio: cab, displays, order: VPX_DEFAULT_AUDIO_ORDER });
  assert.equal(r.target?.id, SPEAKERS);
  assert.equal(r.target?.role, 'backglass');
  // Pinball FX garde son ordre : tout le son de la table, le playfield d'abord.
  assert.equal(gameAudioRoute({ defaultId: DMD, outputs: all, audio: cab, displays }).target?.id, EXCITERS);
  // Sans fronton : le playfield ; fronton sur l'écran du DMD : le playfield passe avant.
  assert.equal(gameAudioRoute({ defaultId: DMD, outputs: all, audio: { roles: { playfield: EXCITERS }, outputs: [] } as unknown as CabinetAudio, displays, order: VPX_DEFAULT_AUDIO_ORDER }).target?.id, EXCITERS);
  assert.equal(gameAudioRoute({ defaultId: SPEAKERS, outputs: all, audio: { roles: { playfield: EXCITERS, backglass: DMD }, outputs: [] } as unknown as CabinetAudio, displays, order: VPX_DEFAULT_AUDIO_ORDER }).target?.id, EXCITERS);
  // Déjà la bonne : rien n'est touché.
  assert.equal(gameAudioRoute({ defaultId: SPEAKERS, outputs: all, audio: cab, displays, order: VPX_DEFAULT_AUDIO_ORDER }).target, undefined);
  // Le branchement : chaque partie VPX hors casque passe par là, et la sortie est rendue à la fin.
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /routesVpxAudio = simulated === undefined && !vrGame[^\n]*\n[^\n]*\n[^\n]*order: VPX_DEFAULT_AUDIO_ORDER/);
  assert.match(front, /const result = await game\.done;(?:\r?\n\s*[^\r\n]*;){0,8}\r?\n\s*if \(!routesVpxAudio\) giveBackVpxAudio\(\);/);
  assert.match(front, /if \(routesVpxAudio\) void menuAudioReturns\(vpxAudioLabel, giveBackVpxAudio\);/);
});

test('partie : la sortie de l’étape « Son » est posée, puis l’ancienne rendue, témoin effacé', async () => {
  const dir = tmp();
  const w = windows(HEADSET);
  const lines: string[] = [];
  const give = await routeGameAudio({ dataDir: dir, label: 'Pinball FX (t)', audio, outputs, log: (l) => lines.push(l), deps: w.deps });
  assert.equal(w.state.current, SPEAKERS);
  assert.ok(fs.existsSync(path.join(dir, 'audio-defaut-avant-jeu.json')), 'témoin posé pendant la partie');
  give();
  assert.equal(w.state.current, HEADSET);
  assert.ok(!fs.existsSync(path.join(dir, 'audio-defaut-avant-jeu.json')));
  assert.deepEqual(w.state.sets, [SPEAKERS, HEADSET]);
  assert.match(lines.join('\n'), /Pinball FX \(t\) : Son : .*posée.*rendue/s);
});

test('partie : le joueur change de sortie pendant la partie : on ne défait pas ce qu’on n’a pas fait', async () => {
  const dir = tmp();
  const w = windows(HEADSET);
  const give = await routeGameAudio({ dataDir: dir, label: 'x', audio, outputs, log: () => undefined, deps: w.deps });
  w.state.current = HEADSET.toUpperCase();
  give();
  assert.equal(w.state.current, HEADSET.toUpperCase());
  assert.equal(w.state.sets.length, 1);
});

test('partie : déjà la bonne sortie ou Windows qui refuse : aucun témoin, aucun changement, la partie se lance', async () => {
  const dir = tmp();
  const same = windows(SPEAKERS);
  (await routeGameAudio({ dataDir: dir, label: 'x', audio, outputs, log: () => undefined, deps: same.deps }))();
  assert.deepEqual(same.state.sets, []);
  const refuse = windows(HEADSET, true);
  const lines: string[] = [];
  (await routeGameAudio({ dataDir: dir, label: 'x', audio, outputs, log: (l) => lines.push(l), deps: refuse.deps }))();
  assert.equal(refuse.state.current, HEADSET);
  assert.ok(!fs.existsSync(path.join(dir, 'audio-defaut-avant-jeu.json')));
  assert.match(lines.join('\n'), /Windows a refusé/);
});

test('plantage en pleine partie : au démarrage suivant, la sortie d’avant est rendue', async () => {
  const dir = tmp();
  const w = windows(HEADSET);
  await routeGameAudio({ dataDir: dir, label: 'x', audio, outputs, log: () => undefined, deps: w.deps }); // jamais rendue : plantage
  assert.equal(w.state.current, SPEAKERS);
  restoreLeftoverGameAudio(dir, () => undefined, w.deps);
  assert.equal(w.state.current, HEADSET);
  assert.ok(!fs.existsSync(path.join(dir, 'audio-defaut-avant-jeu.json')));
  // Rien à rendre : rien n'est touché.
  restoreLeftoverGameAudio(dir, () => undefined, w.deps);
  assert.equal(w.state.sets.length, 2);
});

// 29/11/2026, PinCab : après une partie de Pinball FX, la roue jouait sur l'écran du DMD au lieu des enceintes
// du fronton. Chromium perd la sortie nommée d'un flux qui jouait dessus quand elle est devenue la sortie par
// défaut de Windows, puis s'est arrêté avant qu'elle soit rendue (banc hors écran). L'invariant : le menu a
// quitté la sortie nommée AVANT qu'elle devienne la sortie par défaut, pour tout jeu sans choix de sortie.

/** Le menu tel que Chromium le voit : la sortie de ses flux, et ce qui arrive quand la sortie par défaut change. */
function menuModel(w: ReturnType<typeof windows>, menuSink: string) {
  const menu = { sink: menuSink as string | 'default', broken: false };
  const set = w.deps.setDefault;
  w.deps.setDefault = (id) => {
    // Un flux posé sur cette sortie par son nom au moment où elle devient la sortie par défaut : c'est le défaut.
    if (menu.sink !== 'default' && menu.sink.toLowerCase() === id.toLowerCase()) menu.broken = true;
    return set(id);
  };
  return menu;
}

test('jeu sans choix de sortie : le menu quitte la sortie du fronton avant qu’elle devienne la sortie par défaut, et la retrouve après', async () => {
  const dir = tmp();
  const w = windows(HEADSET);
  const menu = menuModel(w, SPEAKERS);
  const order: string[] = [];
  const give = await routeGameAudio({
    dataDir: dir,
    label: 'Pinball FX (t)',
    audio,
    outputs,
    log: () => undefined,
    deps: w.deps,
    beforeDefault: async (target) => {
      order.push(`menu quitte ${target.name}`);
      if (menuAudioMustFollowDefault('Haut-parleurs (High Definition Audio Device)', target.id, outputs)) menu.sink = 'default';
      await new Promise((r) => setTimeout(r, 1));
    },
  });
  assert.equal(w.state.current, SPEAKERS);
  assert.equal(menu.broken, false, 'aucun flux du menu nommé sur la sortie qui devient celle de Windows');
  assert.deepEqual(order, ['menu quitte Haut-parleurs (High Definition Audio Device)']);
  give();
  assert.equal(w.state.current, HEADSET);
});

test('jeu sans choix de sortie : rien à poser, le menu garde sa sortie ; un échec du menu ne bloque pas la partie', async () => {
  const dir = tmp();
  const calls: string[] = [];
  (await routeGameAudio({ dataDir: dir, label: 'x', audio, outputs, log: () => undefined, deps: windows(SPEAKERS).deps, beforeDefault: async (t) => void calls.push(t.id) }))();
  assert.deepEqual(calls, [], 'sortie déjà la bonne : le menu ne bouge pas');
  const w = windows(HEADSET);
  const lines: string[] = [];
  const give = await routeGameAudio({ dataDir: dir, label: 'x', audio, outputs, log: (l) => lines.push(l), deps: w.deps, beforeDefault: () => Promise.reject(new Error('fenêtre fermée')) });
  assert.equal(w.state.current, SPEAKERS, 'la partie a quand même sa sortie');
  assert.match(lines.join('\n'), /le menu n'a pas quitté .*fenêtre fermée/);
  give();
});

test('décision : le menu ne quitte sa sortie que si c’est elle qui devient la sortie par défaut', () => {
  assert.equal(menuAudioMustFollowDefault('Haut-parleurs (High Definition Audio Device)', SPEAKERS.toUpperCase(), outputs), true);
  assert.equal(menuAudioMustFollowDefault('Casque (USB)', SPEAKERS, outputs), false, 'jeu sur le playfield, menu au fronton : rien à faire');
  assert.equal(menuAudioMustFollowDefault(undefined, SPEAKERS, outputs), false);
  assert.equal(menuAudioMustFollowDefault('Haut-parleurs (High Definition Audio Device)', undefined, outputs), false);
});

test('diagnostic après la partie : la sortie où Cyber Pinball joue vraiment, d’après Windows, face à celle du menu', () => {
  const pids = new Set([10, 11]);
  const menuOutput = 'Haut-parleurs (High Definition Audio Device)';
  const onSpeakers = menuAudioCheck({ menuOutput, pids, outputs, endpoints: [{ id: SPEAKERS, sessions: [{ pid: 11, state: 'active' }] }, { id: HEADSET, sessions: [{ pid: 99, state: 'active' }] }] });
  assert.equal(onSpeakers?.wrong, false);
  const lost = menuAudioCheck({ menuOutput, pids, outputs, endpoints: [{ id: SPEAKERS, sessions: [{ pid: 11, state: 'inactive' }] }, { id: HEADSET, sessions: [{ pid: 10, state: 'active' }] }] });
  assert.equal(lost?.wrong, true);
  assert.match(lost!.line, /« Casque \(USB\) ».*pas sur « Haut-parleurs/);
  // Banc du 30/11/2026 : le menu réparé, le Juke-box resté replié ; le son joue sur les deux sorties.
  const both = [{ id: SPEAKERS, sessions: [{ pid: 11, state: 'active' }] }, { id: HEADSET, sessions: [{ pid: 10, state: 'active' }] }];
  const half = menuAudioCheck({ menuOutput, pids, outputs, endpoints: both });
  assert.equal(half?.wrong, true, 'une partie du son ailleurs que sur les sorties voulues : à réparer');
  assert.match(half!.line, /« Casque \(USB\) » n'est pas voulue/);
  assert.equal(menuAudioCheck({ menuOutput, others: ['Casque (USB)'], pids, outputs, endpoints: both })?.wrong, false, 'le Juke-box joue aussi sur le casque : voulu');
  assert.equal(menuAudioCheck({ menuOutput, pids, outputs, endpoints: [] })?.wrong, false, 'rien ne joue : rien à conclure');
  assert.equal(menuAudioCheck({ menuOutput: undefined, pids, outputs, endpoints: [] }), undefined);
});

// 30/11/2026, PinCab : après Ghostbusters (VPX et VPinSPA fermés de force), la roue jouait sur l'écran du DMD ;
// après Halloween, non. Chromium (audio_output_resampler.cc) replie sur la sortie par défaut un groupe de flux
// dont la première ouverture a échoué, et ne le remet sur sa sortie qu'après 5 s sans aucun flux dans le groupe.
// L'invariant : un menu constaté ailleurs que sur sa sortie la quitte plus longtemps que ce délai, puis y revient.

/** Chromium vu du menu : replié sur la sortie par défaut tant qu'un flux reste dans le groupe. */
function chromiumFallback(clock: { now: number }) {
  const c = { onNamedSink: true, folded: true, leftAt: undefined as number | undefined, leaves: 0 };
  return {
    c,
    leave: () => {
      c.onNamedSink = false;
      c.leftAt = clock.now;
      c.leaves++;
    },
    back: () => {
      if (c.leftAt !== undefined && clock.now - c.leftAt >= CHROMIUM_STREAM_CLOSE_DELAY_MS) c.folded = false;
      c.onNamedSink = true;
      c.leftAt = undefined;
    },
    check: () => ({ line: c.onNamedSink && !c.folded ? 'sur la sortie du menu' : 'ailleurs', wrong: !(c.onNamedSink && !c.folded) }),
  };
}

function watch(clock: { now: number }, model: ReturnType<typeof chromiumFallback>, over: Partial<MenuAudioWatch> = {}) {
  const lines: { line: string; warning: boolean }[] = [];
  const w: MenuAudioWatch = {
    label: 'VPX (Ghostbusters)',
    check: model.check,
    leave: model.leave,
    back: model.back,
    wait: async (ms) => void (clock.now += ms),
    alive: () => true,
    log: (line, warning) => void lines.push({ line, warning: Boolean(warning) }),
    ...over,
  };
  return { w, lines };
}

test('son du menu replié par Chromium après une partie : le menu quitte sa sortie plus de 5 s, y revient, et c’est réparé', async () => {
  assert.ok(MENU_SINK_RESET_MS > CHROMIUM_STREAM_CLOSE_DELAY_MS, 'le menu reste parti plus longtemps que le délai de Chromium');
  const clock = { now: 0 };
  const model = chromiumFallback(clock);
  const { w, lines } = watch(clock, model);
  assert.equal(await watchMenuAudio(w), 'repaired');
  assert.equal(model.c.leaves, 1);
  assert.equal(model.c.onNamedSink, true, 'le menu est revenu sur sa sortie');
  assert.ok(lines.some((l) => l.warning && /ailleurs/.test(l.line)), 'le constat reste au journal, en avertissement');
  assert.match(lines.map((l) => l.line).join('\n'), /quitte sa sortie 6\.5 s[\s\S]*Réparé\./);
});

test('son du menu : bon dès le premier constat, rien ne bouge ; jamais réparé, le journal le dit sans boucler', async () => {
  const clock = { now: 0 };
  const good = chromiumFallback(clock);
  good.c.folded = false;
  assert.equal(await watchMenuAudio(watch(clock, good).w), 'ok');
  assert.equal(good.c.leaves, 0);

  const stuck = chromiumFallback(clock);
  const { w, lines } = watch(clock, stuck, { back: () => void (stuck.c.onNamedSink = true) }); // le repli ne cède pas
  assert.equal(await watchMenuAudio(w), 'lost');
  assert.equal(stuck.c.leaves, MENU_SINK_REPAIR_TRIES, 'trois réparations, pas plus');
  assert.ok(MENU_SINK_RESETS_MS.every((ms, i) => ms > CHROMIUM_STREAM_CLOSE_DELAY_MS && (i === 0 || ms > MENU_SINK_RESETS_MS[i - 1]!)), 'chaque réparation dure plus que la précédente');
  assert.match(lines.at(-1)!.line, /redémarrer Cyber Pinball la rend/);
  assert.equal(stuck.c.onNamedSink, true, 'le menu finit sur sa sortie');
});

test('son du menu ailleurs au retour sur la roue : Cyber Pinball redémarre son son tout de suite, une fois, puis revérifie', async () => {
  // Réussi : le service audio repart à neuf, plus aucun repli ; aucune réparation avant (PinCab, 30/11/2026 :
  // six réparations sans effet, 85 s sur la mauvaise sortie).
  const clock = { now: 0 };
  const stuck = chromiumFallback(clock);
  let restarts = 0;
  let restartedAt = -1;
  const fixed = watch(clock, stuck, { back: () => void (stuck.c.onNamedSink = true), restart: async () => ((restarts++, (restartedAt = clock.now), (stuck.c.folded = false)), 'service audio arrêté') });
  assert.equal(await watchMenuAudio(fixed.w), 'restarted');
  assert.equal(restarts, 1);
  assert.equal(stuck.c.leaves, 0, 'aucune réparation avant le redémarrage');
  assert.equal(restartedAt, MENU_AUDIO_FIRST_CHECK_MS, 'redémarré dès le premier constat');
  assert.ok(MENU_AUDIO_FIRST_CHECK_MS <= 4000, 'premier constat en 4 s au plus');
  const text = fixed.lines.map((l) => l.line).join('\n');
  assert.match(text, /Cyber Pinball redémarre son son[\s\S]*service audio arrêté\.[\s\S]*Réparé\./);
  assert.ok(fixed.lines.some((l) => l.warning && /redémarre son son/.test(l.line)), 'le redémarrage est un avertissement au journal');

  // Échoué : une seule fois, puis le constat, sans boucler ni réparer.
  const worse = chromiumFallback(clock);
  let tries = 0;
  const failed = watch(clock, worse, { back: () => void (worse.c.onNamedSink = true), restart: async () => (tries++, 'service audio arrêté') });
  assert.equal(await watchMenuAudio(failed.w), 'lost');
  assert.equal(tries, 1, 'un seul redémarrage du son');
  assert.equal(worse.c.leaves, 0);
  assert.match(failed.lines.at(-1)!.line, /après le redémarrage du son ; redémarrer Cyber Pinball la rend/);

  // Impossible (pas de service audio trouvé, ou erreur) : les réparations, puis le constat, sans planter.
  for (const restart of [async () => undefined, async () => { throw new Error('accès refusé'); }]) {
    const none = chromiumFallback(clock);
    const r = watch(clock, none, { back: () => void (none.c.onNamedSink = true), restart });
    assert.equal(await watchMenuAudio(r.w), 'lost');
    assert.equal(none.c.leaves, MENU_SINK_REPAIR_TRIES);
    assert.match(r.lines.at(-1)!.line, /après 3 réparation\(s\) ; redémarrer Cyber Pinball la rend/);
  }
});

test('redémarrage du son du menu, côté application : service audio de Chromium arrêté, puis fenêtres de la roue rechargées', () => {
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /restart: async \(\) => \{[^}]*return restartFrontAudio\(\);/, 'watchMenuAudio reçoit le redémarrage du son');
  const body = front.slice(front.indexOf('async function restartFrontAudio'), front.indexOf('async function restartFrontAudio') + 1200);
  assert.match(body, /serviceName === 'audio\.mojom\.AudioService'/);
  assert.match(body, /process\.kill\(service\.pid\)[\s\S]*setTimeout[\s\S]*for \(const win of windows\.values\(\)\)[\s\S]*webContents\.reload\(\)/, 'le service est arrêté avant le rechargement, pas après');
});

test('son du menu : une partie qui commence arrête la surveillance, et le menu n’est jamais laissé hors de sa sortie', async () => {
  const clock = { now: 0 };
  const model = chromiumFallback(clock);
  let playing = false;
  const { w } = watch(clock, model, { alive: () => !playing, wait: async (ms) => void ((clock.now += ms), ms === MENU_SINK_RESET_MS && (playing = true)) });
  assert.equal(await watchMenuAudio(w), 'stopped');
  assert.equal(model.c.onNamedSink, true);
  assert.equal(await watchMenuAudio({ ...w, check: () => undefined, alive: () => true }), 'unchecked', 'pas de sortie de menu : rien à conclure');
  assert.equal(await watchMenuAudio({ ...w, check: () => { throw new Error('Core Audio'); }, alive: () => true }), 'unchecked');
});

test('après chaque partie qui touche à la sortie par défaut, le menu est surveillé et réparé ; VPX : après l’arrêt de ses contrôleurs', () => {
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const back = front.slice(front.indexOf('function menuAudioBack('), front.indexOf('function jukeboxAudioRoutes('));
  assert.match(back, /watchMenuAudio\(/);
  assert.match(front, /menuAudioFollowsDefault \|\| menuAudioResetting \? undefined/, 'pendant la réparation, les sons du front-end quittent la sortie nommée');
  const end = front.indexOf('giveBackVpxAudio();\n') >= 0 ? front.indexOf('giveBackVpxAudio();\n') : front.indexOf('giveBackVpxAudio();\r\n');
  const tail = front.slice(end, end + 1500);
  assert.ok(tail.indexOf("logGameComSurrogates('after')") >= 0 && tail.indexOf("logGameComSurrogates('after')") < tail.indexOf('menuAudioReturns(vpxAudioLabel'), 'VPX : le menu rouvre sa sortie après l’arrêt des contrôleurs restés vivants');
});

// 30/11/2026, essai.37 sur la borne : bonne sortie rendue par le redémarrage du son, mais 5 s sur la mauvaise
// et les écrans rechargés. Le menu ne revient sur sa sortie qu'une fois qu'elle accepte un son, et l'ancienne
// sortie par défaut n'est rendue qu'après : il ne joue jamais ailleurs.

test('retour sur la roue : le menu attend que sa sortie accepte un son, au plus quelques secondes', async () => {
  const run = async (answers: (number | undefined)[], alive = () => true) => {
    let probes = 0;
    const waits: number[] = [];
    const r = await waitMenuOutputFree({ probe: () => answers[Math.min(probes++, answers.length - 1)], wait: async (ms) => void waits.push(ms), alive });
    return { ...r, probes, waits };
  };
  assert.deepEqual(await run([0]), { refused: undefined, waitedMs: 0, free: true, probes: 1, waits: [] });
  const busy = 0x8889000a | 0;
  const late = await run([busy, busy, busy, 0]);
  assert.equal(late.free, true);
  assert.equal(late.refused, busy);
  assert.equal(late.waitedMs, 3 * MENU_OUTPUT_PROBE_EVERY_MS);
  const never = await run([busy]);
  assert.equal(never.free, false);
  assert.equal(never.waitedMs, MENU_OUTPUT_FREE_WAIT_MS);
  assert.equal((await run([undefined])).free, true, 'Windows muet : rien à attendre');
  assert.equal((await run([busy], () => false)).probes, 1, 'une nouvelle partie arrête l’attente');
  assert.equal(hresultText(busy), '0x8889000A : tenue en exclusif par un programme');
  assert.equal(hresultText(0x80004005 | 0), '0x80004005');
});

test('fin de partie : sortie du menu sondée, menu revenu dessus, puis seulement l’ancienne sortie par défaut rendue', () => {
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const fn = front.slice(front.indexOf('async function menuAudioReturns('), front.indexOf('function menuAudioBack('));
  const order = ['waitMenuOutputFree(', 'probeSharedOutput(', 'menuAudioFollowsDefault = false', 'await menuSinkMoved(output)', 'giveBack();', 'menuAudioBack(label)'].map((s) => fn.indexOf(s));
  assert.ok(order.every((i) => i >= 0), `menuAudioReturns : ${order.join(', ')}`);
  assert.ok(order[0]! < order[2]! && order[2]! < order[3]! && order[3]! < order[4]! && order[4]! < order[5]!, 'sonde, retour du menu, puis sortie par défaut rendue');
  assert.match(front, /if \(routesGameAudio\) void menuAudioReturns\(gameAudioLabel, giveBackGameAudio\);\r?\n\s*else giveBackGameAudio\(\);/);
  assert.doesNotMatch(front, /^\s*giveBackGameAudio\(\);\r?\n\s*if \(routesGameAudio\) menuAudioBack/m, 'plus de sortie par défaut rendue avant le retour du menu');
});

// 30/11/2026, même borne, après la première version de la réparation : toujours sur l'écran du DMD. Un seul flux
// resté sur la sortie nommée garde le groupe replié : le Juke-box (routes, contextes Web Audio, page YouTube)
// doit la quitter avec le reste du menu.

test('pendant la partie et la réparation, le Juke-box quitte aussi la sortie du menu ; ses autres sorties restent', () => {
  const route = (output: string) => ({ output, gain: 1, filters: [], delay: 0 });
  assert.deepEqual(jukeboxRoutesOnDefault([route('Haut-parleurs'), route('Caisson')], 'Haut-parleurs'), [route(''), route('Caisson')]);
  assert.deepEqual(jukeboxRoutesOnDefault([route('Caisson')], undefined), [route('Caisson')]);
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const routes = front.slice(front.indexOf('function jukeboxAudioRoutes('), front.indexOf('function jukeboxAudioRoutes(') + 600);
  assert.match(routes, /heardMenuOutput\(\)[\s\S]*jukeboxRoutesOnDefault\(/, 'les routes du Juke-box suivent la sortie entendue du menu');
  const back = front.slice(front.indexOf('function menuAudioBack('), front.indexOf('function jukeboxAudioRoutes('));
  assert.match(back, /leave: async[\s\S]*await menuLeavesItsOutput\(\)/, 'la réparation attend que le rendu ait quitté la sortie');
  assert.match(back, /menuAudioCheck\(\{[^}]*others: jukeboxAudioRoutes\(\)/, 'les sorties du Juke-box comptent comme voulues');
});

test('un contexte Web Audio du Juke-box renvoyé sur la sortie par défaut quitte vraiment la sortie nommée', () => {
  const js = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'audio-routes.js'), 'utf8');
  const place = js.slice(js.indexOf('function place('), js.indexOf('function place(') + 900);
  assert.match(place, /\(id \|\| out\.ctx\.sinkId\)[^\n]*setSinkId\(id\)/, "setSinkId('') posé quand le contexte était sur une sortie nommée");
});

test('page web (lecteur YouTube) : la sortie vide ramène tous ses éléments sur la sortie par défaut, et le lecteur suit chaque changement', async () => {
  const el = { sinkId: 'id-haut-parleurs', setSinkId(id: string) { this.sinkId = id; return Promise.resolve(); } };
  const win: Record<string, unknown> = { __cyberpinballSink: { id: 'id-haut-parleurs', name: 'Haut-parleurs', listening: true } };
  const doc = { querySelectorAll: () => [el], addEventListener: () => undefined };
  const nav = { mediaDevices: { enumerateDevices: () => Promise.resolve([]) } };
  const run = new Function('window', 'document', 'navigator', `return ${audioSinkScript('')}`) as (w: unknown, d: unknown, n: unknown) => unknown;
  assert.equal(await run(win, doc, nav), '');
  assert.equal(el.sinkId, '', 'l’élément a quitté la sortie nommée');
  const player = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'jukebox-player.ts'), 'utf8');
  for (const probe of ['async function probeOnline(', 'async function probePreview(']) {
    const body = player.slice(player.indexOf(probe), player.indexOf(probe) + 400);
    assert.match(body, /followSink\(/, `${probe} : la page suit la sortie du menu`);
  }
});

test('chaque partie qui pose la sortie par défaut de Windows fait d’abord quitter au menu sa sortie nommée', () => {
  // Tout appel de routeGameAudio dans l'appli passe beforeDefault : un nouveau jeu sans choix de sortie ne peut pas l'oublier.
  const src = path.join(REPO_ROOT, 'app', 'src');
  const calls: string[] = [];
  for (const file of fs.readdirSync(src).filter((f) => f.endsWith('.ts') && f !== 'game-audio-route.ts')) {
    const text = fs.readFileSync(path.join(src, file), 'utf8');
    for (const m of text.matchAll(/routeGameAudio\(\{[^;]*/g)) calls.push(`${file}: ${m[0]}`);
  }
  assert.ok(calls.length > 0, 'au moins un appel (frontend.ts)');
  for (const call of calls) assert.match(call, /beforeDefault/, call.slice(0, 120));
  // Le rendu dit au processus principal quand ses flux ont quitté la sortie (accusé attendu avant le changement).
  const menuAudio = fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', 'menu-audio.js'), 'utf8');
  assert.match(menuAudio, /await moveAll\(\)[\s\S]*menuAudioSink/);
});

test('un flux qui refuse sa sortie n’est plus avalé : réessayé, et le refus remonte au journal (30/11/2026, essai.40)', () => {
  const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, 'app', 'renderer', file), 'utf8');
  const menuAudio = read('menu-audio.js');
  const media = read('media.js');
  const ui = read('ui-sounds.js');
  // Aucun déplacement des sons du menu ne jette son refus (hors création d'un son, posé d'emblée sur la sortie).
  for (const [name, text] of [['menu-audio.js', menuAudio], ['media.js', media], ['ui-sounds.js', ui]] as const) {
    const swallowed = /setSinkId\(sinkId\)\.catch\(\(\) => \{\}\)/.test(text.replace(/^.*if \(sinkId.*setSinkId.*$/gm, ''));
    assert.equal(swallowed, false, `${name} : refus de setSinkId avalé`);
  }
  // Réessais bornés, puis l'accusé dit les refus, les réessais et ce qui reste ailleurs.
  assert.match(menuAudio, /while \(failures\.length && retries < MOVE_RETRIES/);
  assert.match(menuAudio, /echecs:[\s\S]*reessais:[\s\S]*restants:/);
  // Plus de raccourci « même sortie » dans media.js : une vidéo restée ailleurs est reprise au réessai.
  assert.doesNotMatch(media, /if \(id === sinkId\) return Promise\.resolve\(\)/);
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /sink\?\.echecs/);
});

test('journal du retour sur la roue : trace audio de Chromium résumée par rapport à la sortie par défaut rendue', () => {
  const mark = 5_000_000_000;
  const events = [
    { name: 'PCMWaveOutAudioOutputStream::BufferCallback', cat: 'audio', ph: 'X', ts: mark - 1_000_000 },
    { name: 'PCMWaveOutAudioOutputStream::BufferCallback', cat: 'audio', ph: 'X', ts: mark + 2_000_000 },
    { name: 'OutputController::RecreateStream', cat: 'audio', ph: 'X', ts: mark + 100_000, args: { reason: 'DEVICE_CHANGE' } },
    { name: 'OutputController::RecreateStream_Open', cat: 'audio', ph: 'X', ts: mark + 100_000 },
    { name: 'AudioOutputDevice::Render', cat: 'audio', ph: 'X', ts: mark + 50_000 },
    { name: 'process_name', ph: 'M', ts: 0 },
  ];
  const line = audioTraceSummary(events, mark);
  assert.match(line, /waveOut \(repli sur la sortie par défaut\) ×2 \(-1\.00 s → \+2\.00 s\)/);
  assert.match(line, /flux recréés ×1 \(\+0\.10 s → \+0\.10 s\) \[reason=DEVICE_CHANGE\]/);
  assert.match(line, /autres : OutputController::RecreateStream_Open ×1, AudioOutputDevice::Render ×1/);
  assert.match(line, /par rapport à la sortie par défaut rendue/);
  // Horloge sans rapport (repère hors de la trace) : temps depuis le début de la trace, et le journal le dit.
  assert.match(audioTraceSummary(events, 1), /depuis le début de la trace/);
  assert.equal(audioTraceSummary([]), 'trace audio de Chromium : aucun événement.');
});

test('journal du retour sur la roue : relevé des flux de chaque fenêtre, rien quand rien ne joue ni n’est ailleurs', () => {
  assert.equal(menuStreamsLine('backglass', { sortie: 'sortie par défaut', flux: [] }), undefined);
  assert.equal(menuStreamsLine('dmd', undefined), undefined);
  assert.equal(
    menuStreamsLine('playfield', { sortie: 'Haut-parleurs', flux: ['audio sur la sortie par défaut, entendu'], sonsUi: 'contexte sur la sortie par défaut (running)', medias: '1 vidéo(s) hors de la sortie, 1 en lecture', jukebox: ['Haut-parleurs → défaut (running)'] }),
    'playfield (sortie « Haut-parleurs ») : audio sur la sortie par défaut, entendu ; sons de l’interface : contexte sur la sortie par défaut (running) ; 1 vidéo(s) hors de la sortie, 1 en lecture ; Juke-box Haut-parleurs → défaut (running)'.replace('l’interface', "l'interface"),
  );
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  // Le relevé précède le redémarrage du son (qui recharge les fenêtres et efface tout).
  assert.match(front, /restart: async \(\) => \{\s*await logMenuStreams\(label\);\s*return restartFrontAudio\(\);/);
  // La trace s'arrête avant le premier constat (4 s), donc avant un éventuel redémarrage du service audio.
  assert.ok(MENU_AUDIO_FIRST_CHECK_MS > 3500);
  assert.match(front, /setTimeout\(\(\) => void stopAudioTrace\(label, givenBackUs\), 3500\)/);
});

// ---------------------------------------------------------------------------------------------------------
// 20/12/2026 : la sortie des jeux sans choix de sortie suit la configuration (stéréo, SSF, exciters, ampli
// HDMI…), avec un réglage manuel de secours. La table de décision par profil est ci-dessous.

const SCR = '{0.0.0.00000000}.{ecran-4k}';
const CARD = '{0.0.0.00000000}.{carte-plateau}';
const AMP = '{0.0.0.00000000}.{ampli-hdmi}';
const SCREEN_CONTAINER = '{5C5D31D9-DA90-5984-B322-628AD26691C4}';
const AMP_CONTAINER = '{11111111-2222-3333-4444-555555555555}';
const present = {
  [SCR]: { endpointId: SCR, friendlyName: 'PL4380UH (NVIDIA High Definition Audio)', containerId: SCREEN_CONTAINER, formFactor: 9, channels: 2 },
  [SPEAKERS]: { endpointId: SPEAKERS, friendlyName: 'Haut-parleurs (High Definition Audio Device)', containerId: '{00000000-0000-0000-FFFF-FFFFFFFFFFFF}', formFactor: 1, channels: 8 },
  [CARD]: { endpointId: CARD, friendlyName: 'Exciters (USB Audio)', formFactor: 1, channels: 8 },
  [AMP]: { endpointId: AMP, friendlyName: 'Ampli (NVIDIA High Definition Audio)', containerId: AMP_CONTAINER, formFactor: 9, channels: 2 },
} as unknown as Record<string, ObservedAudioOutput>;
const everything = Object.values(present);
const screens = [{ containerId: SCREEN_CONTAINER.toLowerCase() }] as unknown as ObservedDisplay[];
const cabinet = (roles: CabinetAudio['roles'], playfieldMode: CabinetAudio['playfieldMode'], gameOutput?: 'playfield' | 'backglass') =>
  ({ roles, playfieldMode, outputs: [], ...(gameOutput && { gameOutput }) }) as unknown as CabinetAudio;

interface Want {
  id: string;
  reason: string;
  silentFront?: boolean;
}
const PROFILES: { name: string; roles: CabinetAudio['roles']; mode: CabinetAudio['playfieldMode']; auto: Want; playfield: Want; backglass: Want }[] = [
  {
    name: 'stéréo, plateau sur le haut-parleur d’un écran, autre carte au fronton (borne du 20/12/2026)',
    roles: { playfield: SCR, backglass: SPEAKERS },
    mode: 'stereo',
    auto: { id: SPEAKERS, reason: 'screen-speaker' },
    playfield: { id: SCR, reason: 'manual' },
    backglass: { id: SPEAKERS, reason: 'manual' },
  },
  {
    name: 'stéréo, plateau sur une carte dédiée',
    roles: { playfield: CARD, backglass: SPEAKERS },
    mode: 'stereo',
    auto: { id: CARD, reason: 'playfield' },
    playfield: { id: CARD, reason: 'manual' },
    backglass: { id: SPEAKERS, reason: 'manual' },
  },
  {
    name: 'exciters sur une carte à part, surround',
    roles: { playfield: CARD, backglass: SPEAKERS },
    mode: 'surround',
    auto: { id: CARD, reason: 'playfield' },
    playfield: { id: CARD, reason: 'manual' },
    backglass: { id: SPEAKERS, reason: 'manual' },
  },
  {
    name: 'haut-parleurs d’un écran en avant-arrière, fronton sur une carte',
    roles: { playfield: SCR, backglass: SPEAKERS },
    mode: 'frontrear',
    auto: { id: SPEAKERS, reason: 'screen-speaker' },
    playfield: { id: SCR, reason: 'manual' },
    backglass: { id: SPEAKERS, reason: 'manual' },
  },
  {
    name: 'SSF, plateau sur une carte et fronton sur une autre : l’avant du plateau n’alimente rien',
    roles: { playfield: CARD, backglass: SPEAKERS },
    mode: 'ssf',
    auto: { id: SPEAKERS, reason: 'ssf-front' },
    playfield: { id: CARD, reason: 'manual', silentFront: true },
    backglass: { id: SPEAKERS, reason: 'manual' },
  },
  {
    name: 'SSF, fronton sur le haut-parleur d’un écran, exciters sur une carte',
    roles: { playfield: CARD, backglass: SCR },
    mode: 'ssf',
    auto: { id: SCR, reason: 'ssf-front' },
    playfield: { id: CARD, reason: 'manual', silentFront: true },
    backglass: { id: SCR, reason: 'manual' },
  },
  {
    name: 'SSF 5.1 ou 7.1 sur une seule carte : le stéréo sort sur l’avant, le fronton',
    roles: { playfield: SPEAKERS, backglass: SPEAKERS },
    mode: 'ssf',
    auto: { id: SPEAKERS, reason: 'ssf-shared' },
    playfield: { id: SPEAKERS, reason: 'ssf-shared' },
    backglass: { id: SPEAKERS, reason: 'ssf-shared' },
  },
  {
    name: 'une seule sortie en tout',
    roles: { playfield: SPEAKERS },
    mode: 'stereo',
    auto: { id: SPEAKERS, reason: 'single' },
    playfield: { id: SPEAKERS, reason: 'single' },
    backglass: { id: SPEAKERS, reason: 'single' },
  },
  {
    name: 'ampli HDMI au plateau (traité comme une carte, pas comme un écran), carte au fronton',
    roles: { playfield: AMP, backglass: SPEAKERS },
    mode: 'stereo',
    auto: { id: AMP, reason: 'playfield' },
    playfield: { id: AMP, reason: 'manual' },
    backglass: { id: SPEAKERS, reason: 'manual' },
  },
];

test('décision par profil : sortie voulue et pourquoi, pour chaque choix (automatique, plateau, fronton)', () => {
  for (const p of PROFILES) {
    for (const choice of ['auto', 'playfield', 'backglass'] as const) {
      const where = `${p.name} / ${choice}`;
      const model = cabinet(p.roles, p.mode, choice === 'auto' ? undefined : choice);
      const got = wantedGameOutput(model, everything, screens);
      const want = p[choice];
      assert.equal(got?.id, want.id, where);
      assert.equal(got?.reason, want.reason, where);
      assert.equal(Boolean(got?.silentFront), Boolean(want.silentFront), `${where} : avertissement SSF`);
      // La route pose cette sortie, et le journal dit pourquoi et dans quel mixage.
      const route = gameAudioRoute({ defaultId: undefined, outputs: everything, audio: model, displays: screens });
      assert.equal(route.target?.id, want.id, where);
      assert.match(route.line, /parce que /, where);
      assert.ok(route.line.includes(`mixage « ${p.mode} »`), `${where} : ${route.line}`);
      if (want.silentFront) assert.match(route.line, /attention : en SSF/, where);
    }
  }
});

test('décision par profil : une sortie absente ne reçoit jamais la partie, et la présente passe avant (sauf SSF automatique)', () => {
  for (const p of PROFILES) {
    const ids = [...new Set([p.roles.playfield, p.roles.backglass].filter((id): id is string => !!id))];
    // Chaque combinaison de sorties branchées : toutes, chacune seule, aucune des deux.
    const combos: string[][] = [ids, ...ids.map((id) => [id]), []];
    for (const choice of ['auto', 'playfield', 'backglass'] as const) {
      for (const here of combos) {
        const where = `${p.name} / ${choice} / branchées : ${here.length ? here.join(' ') : 'aucune'}`;
        const outputs = everything.filter((o) => !ids.includes(o.endpointId) || here.includes(o.endpointId));
        const model = cabinet(p.roles, p.mode, choice === 'auto' ? undefined : choice);
        const r = gameAudioRoute({ defaultId: undefined, outputs, audio: model, displays: screens });
        if (r.target) assert.ok(here.includes(r.target.id), `${where} : une sortie absente est posée`);
        if (here.length === 0) {
          assert.equal(r.target, undefined, where);
          assert.match(r.line, /introuvable/, where);
        } else if (!(choice === 'auto' && p.mode === 'ssf' && p.roles.playfield !== p.roles.backglass && !here.includes(p.roles.backglass!))) {
          assert.ok(r.target, `${where} : la sortie qui est là doit recevoir la partie`);
        }
      }
    }
  }
});

test('décision : SSF automatique et fronton débranché : rien n’est posé (le plateau n’a pas l’avant, il serait muet), Windows garde sa sortie', () => {
  const model = cabinet({ playfield: CARD, backglass: SPEAKERS }, 'ssf');
  const r = gameAudioRoute({ defaultId: SCR, outputs: [present[CARD]!, present[SCR]!], audio: model, displays: screens });
  assert.equal(r.target, undefined);
  assert.match(r.line, /introuvable/);
  // Le choix manuel du plateau, lui, est suivi.
  assert.equal(gameAudioRoute({ defaultId: SCR, outputs: [present[CARD]!, present[SCR]!], audio: cabinet({ playfield: CARD, backglass: SPEAKERS }, 'ssf', 'playfield'), displays: screens }).target?.id, CARD);
});

test('décision : le choix manuel suit la sortie choisie, à défaut l’autre qui est là', () => {
  const split = (choice: 'playfield' | 'backglass') => cabinet({ playfield: SCR, backglass: SPEAKERS }, 'stereo', choice);
  // Borne du 20/12/2026 : « plateau » donne l’écran PL4380UH ; la ligne du journal le dit.
  const asked = gameAudioRoute({ defaultId: SPEAKERS, outputs: [present[SCR]!, present[SPEAKERS]!], audio: split('playfield'), displays: screens });
  assert.equal(asked.target?.id, SCR);
  assert.match(asked.line, /ton choix dans l’étape « Son »/);
  // Écran éteint : les enceintes du fronton reçoivent la partie, et le journal le dit.
  const off = gameAudioRoute({ defaultId: SCR, outputs: [present[SPEAKERS]!], audio: split('playfield'), displays: screens });
  assert.equal(off.target?.id, SPEAKERS);
  assert.match(off.line, /absente, l’autre la remplace/);
  // Un choix qui ne dit rien de net (valeur inconnue dans le fichier) vaut automatique.
  assert.equal(gameOutputChoice({ gameOutput: 'nimporte' } as unknown as CabinetAudio), 'auto');
  assert.deepEqual([...GAME_OUTPUT_CHOICES], ['auto', 'playfield', 'backglass']);
});

test('invariant : Future Pinball, Pinball FX, FX3 et Midnight prennent la même décision pour la même configuration', async () => {
  const games = ['Future Pinball (t)', 'Pinball FX (t)', 'Pinball FX3 (t)', 'Pinball FX Midnight (t)'];
  for (const p of PROFILES) {
    for (const choice of ['auto', 'playfield', 'backglass'] as const) {
      const model = cabinet(p.roles, p.mode, choice === 'auto' ? undefined : choice);
      const seen: { sets: string[]; line: string }[] = [];
      for (const label of games) {
        const w = windows(HEADSET);
        const lines: string[] = [];
        const give = await routeGameAudio({ dataDir: tmp(), label, audio: model, outputs: everything, displays: screens, log: (l) => lines.push(l), deps: w.deps });
        give();
        seen.push({ sets: w.state.sets.slice(0, 1), line: lines.join('\n').replaceAll(label, 'JEU') });
      }
      for (const s of seen) assert.deepEqual(s, seen[0], `${p.name} / ${choice}`);
      // Future Pinball : son rapport de diagnostic vise la même sortie que la route.
      const wanted = wantedGameOutput(model, everything, screens);
      assert.equal(seen[0]!.sets[0] ?? HEADSET, wanted && present[wanted.id] ? wanted.id : HEADSET, `${p.name} / ${choice}`);
      const report = futurePinballSoundReport({ defaultOutput: { id: HEADSET, level: 0.5, muted: false }, outputs: everything, audio: model, displays: screens });
      assert.equal(report.elsewhere, Boolean(wanted && wanted.id.toLowerCase() !== HEADSET.toLowerCase()), `${p.name} / ${choice}`);
    }
  }
  // Une seule porte dans le front-end : Future Pinball et les trois autres passent par le même appel, sans ordre propre.
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(front, /const zenName = fp \? fp\.name : ZEN_GAMES\[zenKey!\]\.name;/);
  const calls = front.match(/routeGameAudio\(\{[^\r\n]*label: gameAudioLabel[^\r\n]*\}\)/g) ?? [];
  assert.equal(calls.length, 1);
  assert.ok(!/order:/.test(calls[0]!), 'ces jeux suivent la règle automatique, pas l’ordre de VPX');
  assert.ok(/displays: observedDisplays\(\)/.test(calls[0]!), 'les écrans sont donnés : sans eux, le haut-parleur d’un écran ne serait pas reconnu');
});

test('rapport du 28/11/2026 (Pinball FX) : plateau sur l’écran, enceintes au fronton, la musique ne sort pas de l’écran, et on peut la vouloir là', async () => {
  const model = cabinet({ playfield: SCR, backglass: SPEAKERS }, 'stereo');
  const w = windows(SCR);
  const lines: string[] = [];
  const give = await routeGameAudio({ dataDir: tmp(), label: 'Pinball FX (t)', audio: model, outputs: everything, displays: screens, log: (l) => lines.push(l), deps: w.deps });
  assert.equal(w.state.current, SPEAKERS);
  assert.match(lines.join('\n'), /haut-parleur d’un écran de la borne ne sert qu’à défaut d’autre sortie/);
  give();
  assert.equal(w.state.current, SCR);
  // Le joueur veut les bruits mécaniques au plateau, quitte à y avoir la musique : son choix manuel l’emporte.
  const manual = windows(SPEAKERS);
  (await routeGameAudio({ dataDir: tmp(), label: 'Pinball FX (t)', audio: { ...model, gameOutput: 'playfield' }, outputs: everything, displays: screens, log: () => undefined, deps: manual.deps }))();
  assert.deepEqual(manual.state.sets, [SCR, SPEAKERS]);
});

test('étape « Son » : la question et le réglage sont dans l’assistant, enregistrés dans le modèle, et la règle ne dépend d’aucune borne en particulier', () => {
  const wizard = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'wizard.ts'), 'utf8');
  assert.match(wizard, /function askingGameOutput\(\)/);
  assert.match(wizard, /GAME_OUTPUT_ANSWERS/);
  assert.match(wizard, /gameOutput: sound\.gameOutput/);
  const rule = fs.readFileSync(path.join(REPO_ROOT, 'packages', 'core', 'src', 'game-audio-route.ts'), 'utf8');
  assert.ok(!/PL4380|iiyama|TYPEC/i.test(rule), 'la règle ne cite aucun matériel : elle suit les rôles, le mixage et les sorties branchées');
});
