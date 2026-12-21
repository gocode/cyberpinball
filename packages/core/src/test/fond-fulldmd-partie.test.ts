// Fond FullDMD pendant la partie : le DMD de VPX posé dans la bande du fond de Cyber Pinball
// (fullDmdPlan, backdrop), jamais à la place du média d'un joueur sans son choix, et la réaction du
// fond à chaque évènement de la table (backdropEventFor).
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import type { DofEventClass, DofEventKind } from '../dof-evenements-script';
import { backdropEventFor, FULLDMD_BACKDROP_MODES, type BackdropEventKind } from '../fulldmdbackdrop';
import { fullDmdPlan, fullDmdReasonLabel, type FullDmdInput } from '../fulldmdframe';

/** Toutes les sortes d'évènements que la partie sait reconnaître (DofEventKind). */
const ALL_KINDS: readonly DofEventKind[] = [
  'flipper',
  'sling',
  'bumper',
  'launch',
  'ball-start',
  'drain',
  'kicker',
  'target',
  'spinner',
  'ramp',
  'rollover',
  'award',
  'jackpot',
  'multiball',
  'tilt',
  'game-start',
  'game-over',
  'flasher',
  'gi',
  'mech',
  'other',
];

/** Réactions que le fond sait dessiner (app/renderer/fond-fulldmd.js : CODES et moments de la partie). */
const DRAWN: ReadonlySet<BackdropEventKind> = new Set([
  'flipper',
  'sling',
  'bumper',
  'spinner',
  'ramp',
  'target',
  'kicker',
  'launch',
  'award',
  'flasher',
  'jackpot',
  'multiball',
  'drain',
  'gi',
  'tilt',
  'game-start',
]);

const ev = (kind: DofEventKind, side: DofEventClass['side'] = 'center', held?: boolean): DofEventClass => ({ kind, side, ...(held ? { held } : {}) });

test('fond en partie : chaque élément de la table a sa réaction, à l’allumage', () => {
  const expected: Partial<Record<DofEventKind, BackdropEventKind>> = {
    flipper: 'flipper',
    sling: 'sling',
    bumper: 'bumper',
    target: 'target',
    rollover: 'target',
    spinner: 'spinner',
    ramp: 'ramp',
    kicker: 'kicker',
    'ball-start': 'kicker',
    launch: 'launch',
    flasher: 'flasher',
    award: 'award',
    jackpot: 'jackpot',
    multiball: 'multiball',
    tilt: 'tilt',
    drain: 'drain',
    'game-start': 'game-start',
  };
  for (const [kind, reaction] of Object.entries(expected)) {
    assert.deepEqual(backdropEventFor(ev(kind as DofEventKind), true), { kind: reaction, side: 0 }, kind);
    // Un coup déjà montré ne se rejoue pas quand il retombe.
    assert.equal(backdropEventFor(ev(kind as DofEventKind), false), undefined, `${kind} éteint`);
  }
});

test('fond en partie : le côté de la table suit (gauche, centre, droite)', () => {
  assert.deepEqual(backdropEventFor(ev('flipper', 'left'), true), { kind: 'flipper', side: -1 });
  assert.deepEqual(backdropEventFor(ev('sling', 'right'), true), { kind: 'sling', side: 1 });
  assert.deepEqual(backdropEventFor(ev('bumper', 'center'), true), { kind: 'bumper', side: 0 });
});

test('fond en partie : la bille part à l’allumage du lanceur, ou quand un lanceur tenu s’éteint', () => {
  assert.deepEqual(backdropEventFor(ev('launch', 'right'), true), { kind: 'launch', side: 1 });
  assert.equal(backdropEventFor(ev('launch', 'right'), false), undefined);
  // « DOF 208, DOFOn » : la bille posée au lanceur ; « DOFOff » : elle part.
  assert.equal(backdropEventFor(ev('launch', 'right', true), true), undefined);
  assert.deepEqual(backdropEventFor(ev('launch', 'right', true), false), { kind: 'launch', side: 1 });
});

test('fond en partie : l’éclairage général qui s’éteint baisse le fond, rien quand il se rallume', () => {
  assert.deepEqual(backdropEventFor(ev('gi', 'center', true), false), { kind: 'gi', side: 0 });
  assert.equal(backdropEventFor(ev('gi', 'center', true), true), undefined);
});

test('fond en partie : fin de partie, mécanismes et évènements sans rôle ne font rien bouger', () => {
  for (const kind of ['game-over', 'mech', 'other'] as const) {
    for (const on of [true, false]) assert.equal(backdropEventFor(ev(kind), on), undefined, `${kind} ${on}`);
  }
});

test('fond en partie : le fond dessine chacune de ces réactions (CODES ou moment de la partie)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'renderer', 'fond-fulldmd.js'), 'utf8');
  const codes = /const CODES = \{([^}]*)\}/.exec(src)?.[1] ?? '';
  for (const kind of DRAWN) {
    const drawn = new RegExp(`(^|[\\s,{])'?${kind}'?:\\s*\\d`).test(codes) || src.includes(`last('${kind}')`);
    assert.ok(drawn, `${kind} : ni dans CODES ni lu par stateAt (fond-fulldmd.js)`);
  }
});

test('fond en partie : toute réaction donnée existe dans le fond (aucune perdue en route)', () => {
  for (const kind of ALL_KINDS) {
    for (const on of [true, false]) {
      for (const held of [false, true]) {
        const r = backdropEventFor(ev(kind, 'left', held), on);
        if (r) assert.ok(DRAWN.has(r.kind), `${kind} donne ${r.kind}, que le fond ne dessine pas`);
      }
    }
  }
});

interface BackdropGameModule {
  startBackdropGame(deps: {
    tap: { file: string };
    script: string | undefined;
    send(event: { kind: string; side: number }): void;
    log(line: string): void;
    watchButtons?: (on: (button: string, down: boolean) => void) => () => void;
    now?: () => number;
  }): { stop(): void };
}

test('fond en partie : les évènements du fichier d’écoute et les boutons arrivent au fond, sans doublon', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(path.resolve(__dirname, '../../../../app/dist/fond-fulldmd-partie.js')) as BackdropGameModule;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fond-partie-'));
  const file = path.join(dir, 'tap.txt');
  const sent: string[] = [];
  const logs: string[] = [];
  let press: ((button: string, down: boolean) => void) | undefined;
  let released = false;
  const game = mod.startBackdropGame({
    tap: { file },
    script: undefined,
    send: (e) => sent.push(`${e.kind}:${e.side}`),
    log: (line) => logs.push(line),
    watchButtons: (on) => {
      press = on;
      return () => void (released = true);
    },
  });
  // Le départ de la partie, tout de suite ; puis sling gauche (deux fois au même instant), sling droit, flipper relâché, inconnu.
  assert.deepEqual(sent, ['game-start:0']);
  fs.writeFileSync(file, 'E,103,1,1.000\nE,103,1,1.001\nE,104,1,1.200\nE,101,0,1.300\nE,999,1,1.400\n', 'latin1');
  await new Promise((resolve) => setTimeout(resolve, 150));
  press?.('plunger', true);
  press?.('plunger', false);
  game.stop();
  assert.deepEqual(sent, ['game-start:0', 'sling:-1', 'sling:1', 'launch:1']);
  assert.equal(released, true, 'les boutons ne sont plus écoutés');
  assert.match(logs.join('\n'), /sling 2/);
  fs.rmSync(dir, { recursive: true, force: true });
});

const BASE: FullDmdInput = {
  dmdKind: 'fulldmd',
  placement: 'screen',
  zone: { x: 0, y: 0, width: 1920, height: 1080 },
  media: undefined,
  frame: undefined,
  drawsDmd: true,
  b2sFullDmd: false,
  pupInDmdWindow: false,
};
const MEDIA: Partial<FullDmdInput> = {
  media: { file: 'x.png', type: 'FullDMD', source: 'folder-name' },
  frame: { frame: { x: 0.05, y: 0.57, width: 0.9, height: 0.38 }, width: 1920, height: 1080 },
};

test('fond en partie : table sans média FullDMD, le DMD de VPX dans la bande 4:1 centrée', () => {
  const plan = fullDmdPlan({ ...BASE, backdrop: 'missing' });
  assert.ok(plan.dressed && plan.backdrop);
  // 1920 × 480 au milieu d'un écran 1920 × 1080 : la bande des points du front-end.
  assert.deepEqual(plan.window, { x: 0, y: 300, width: 1920, height: 480 });
  assert.deepEqual(plan.frame, { x: 0, y: 300 / 1080, width: 1, height: 480 / 1080 });
  // Zone fenêtrée (FullDMD sous le fronton) : la bande en pixels de l'écran.
  const shared = fullDmdPlan({ ...BASE, placement: 'window', zone: { x: 0, y: 720, width: 640, height: 360 }, backdrop: 'missing' });
  assert.ok(shared.dressed && shared.backdrop);
  assert.deepEqual(shared.window, { x: 0, y: 820, width: 640, height: 160 });
});

test('fond en partie : jamais à la place du média FullDMD d’un joueur sans son choix', () => {
  for (const mode of FULLDMD_BACKDROP_MODES) {
    const plan = fullDmdPlan({ ...BASE, ...MEDIA, backdrop: mode });
    assert.ok(plan.dressed, mode);
    // Seul « toutes les tables » passe le média du joueur au fond ; sinon son cadre habille le DMD comme avant.
    assert.equal(Boolean(plan.backdrop), mode === 'always', mode);
  }
  // Sans réglage passé (Zen, FX3, médecin) : jamais le fond.
  const none = fullDmdPlan({ ...BASE, ...MEDIA });
  assert.ok(none.dressed && !none.backdrop);
  assert.equal(fullDmdPlan(BASE).dressed, false);
  // Éteint : la table sans média reste comme avant.
  assert.equal(fullDmdPlan({ ...BASE, backdrop: 'off' }).dressed, false);
});

test('fond en partie : l’image du .directb2s et un repli ne sont pas un média du joueur', () => {
  const fallback = fullDmdPlan({ ...BASE, media: { file: 'repli.mp4', type: 'FullDMD', source: 'fallback' }, backdrop: 'missing' });
  assert.ok(fallback.dressed && fallback.backdrop);
});

test('fond en partie : pas quand le .directb2s, un PuP-Pack ou l’absence de DMD tiennent la fenêtre', () => {
  const reason = (input: Partial<FullDmdInput>) => {
    const plan = fullDmdPlan({ ...BASE, backdrop: 'missing', ...input });
    return plan.dressed ? (plan.backdrop ? 'fond' : 'habillé') : plan.reason;
  };
  assert.equal(reason({}), 'fond');
  assert.equal(reason({ b2sFullDmd: true }), 'b2s');
  assert.equal(reason({ pupInDmdWindow: true }), 'pup');
  assert.equal(reason({ drawsDmd: false }), 'noDmd');
  assert.equal(reason({ drawsDmd: undefined }), 'fond');
  assert.equal(reason({ placement: 'embedded' }), 'embedded');
  assert.equal(reason({ dmdKind: 'dmd' }), 'notFullDmd');
});

test('écran LCD d’une Stern SPIKE 2 : tout l’écran du FullDMD, ni bande ni cadre, quel que soit le réglage du fond', () => {
  // Guardians VPMU posé dans la bande 1920 × 480 (borne, 20/12/2026) : un LCD 16:9 rapetissé au quart de l'écran.
  for (const backdrop of [undefined, ...FULLDMD_BACKDROP_MODES]) {
    assert.deepEqual(fullDmdPlan({ ...BASE, lcd: true, ...(backdrop && { backdrop }) }), { dressed: false, reason: 'lcd' }, `sans média, fond ${backdrop}`);
    assert.deepEqual(fullDmdPlan({ ...BASE, ...MEDIA, lcd: true, ...(backdrop && { backdrop }) }), { dressed: false, reason: 'lcd' }, `média à cadre, fond ${backdrop}`);
  }
  assert.match(fullDmdReasonLabel('lcd'), /LCD/);
});
