// Sortie audio des jeux sans choix de sortie (Pinball FX, FX3, Midnight, Future Pinball), 28/11/2026 : « le son
// ne sort pas par les bonnes enceintes ». L'invariant : la partie joue sur la sortie de l'étape « Son »
// (playfield, sinon fronton), la sortie par défaut d'avant est rendue après, et rien n'est posé si la
// sortie voulue est absente ou déjà la bonne.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { gameAudioRoute, menuAudioCheck, menuAudioMustFollowDefault, VPX_DEFAULT_AUDIO_ORDER, type CabinetAudio, type ObservedAudioOutput, type ObservedDisplay } from '../index';
import { REPO_ROOT } from './i18n-scan';

interface Deps {
  readDefault: () => string | undefined;
  setDefault: (id: string) => boolean;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { routeGameAudio, restoreLeftoverGameAudio } = require(path.join(REPO_ROOT, 'app', 'dist', 'game-audio-route.js')) as {
  routeGameAudio: (facts: { dataDir: string; label: string; audio: CabinetAudio | undefined; outputs: ObservedAudioOutput[]; log: (line: string) => void; deps: Deps; beforeDefault?: (target: { id: string; name: string }) => Promise<void> }) => Promise<() => void>;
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
  assert.match(front, /const result = await game\.done;(?:\r?\n\s*[^\r\n]*;){0,8}\r?\n\s*giveBackVpxAudio\(\);/);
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
  assert.equal(menuAudioCheck({ menuOutput, pids, outputs, endpoints: [] })?.wrong, false, 'rien ne joue : rien à conclure');
  assert.equal(menuAudioCheck({ menuOutput: undefined, pids, outputs, endpoints: [] }), undefined);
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
  assert.match(menuAudio, /await Promise\.all\(moves\)[\s\S]*menuAudioSink/);
});
