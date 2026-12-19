// Les réglages rapides de la roue (demande du 19/12/2026) : le geste (packages/core/src/wheel-chord.ts),
// le panneau (app/src/wheel-quick.ts) et leur branchement (app/src/frontend.ts, app/renderer/wheel-quick.js).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { DEFAULT_MENU_MEDIA_SETTINGS, MENU_LAYOUTS, WHEEL_SCORES, type MenuMediaSettings } from '../mediaview';
import { TABLE_ORDERS } from '../tableorder';
import { DEFAULT_BUTTONS } from '../buttons';
import { CHORD_HOLD_MS } from '../modifier-chords';
import { createWheelChord, wheelChordPairs, WHEEL_CHORD_MAX_MS, WHEEL_CHORD_WAIT_MS, type WheelChordPair } from '../wheel-chord';
import type { CabinetButtons } from '../model';

// ---------------------------------------------------------------------------
// Le geste

interface Key {
  code: string;
  isAutoRepeat?: boolean;
}

/** Un filtre branché sur une horloge simulée ; `log` reçoit ce qui passe à la roue. */
function rig(pairs: WheelChordPair[] = [[['ControlLeft'], ['ControlRight']]], listening = () => true) {
  let now = 0;
  let timers: { at: number; run: () => void; id: number }[] = [];
  let next = 1;
  const log: string[] = [];
  let chords = 0;
  const chord = createWheelChord<Key>({
    pairs: () => pairs,
    listening,
    down: (input) => (log.push(`down ${input.code}${input.isAutoRepeat ? ' (répété)' : ''}`), true),
    up: (input) => void log.push(`up ${input.code}`),
    chord: () => void chords++,
    now: () => now,
    setTimer: (run, ms) => {
      const id = next++;
      timers.push({ at: now + ms, run, id });
      return id;
    },
    clearTimer: (id) => (timers = timers.filter((x) => x.id !== id)),
  });
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      timers = timers.filter((x) => x !== due);
      now = due.at;
      due.run();
    }
    now = end;
  };
  return { chord, log, advance, chords: () => chords };
}

test('geste : attente d’un bouton seul égale à celle de Ctrl et Maj, combinaison ouverte en moins d’une seconde', () => {
  assert.equal(WHEEL_CHORD_WAIT_MS, CHORD_HOLD_MS);
  assert.equal(WHEEL_CHORD_WAIT_MS, 300);
  assert.equal(WHEEL_CHORD_MAX_MS, 1000);
});

test('geste : les combinaisons sont celles des réglages en partie (les deux MagnaSave, sinon Crédit + Start)', () => {
  const keys = DEFAULT_BUTTONS as CabinetButtons;
  const [magnas] = wheelChordPairs(keys);
  assert.ok(magnas, 'une borne par défaut a sa combinaison');
  assert.ok(magnas[0].includes(keys.leftMagna!) && magnas[1].includes(keys.rightMagna!), 'les deux MagnaSave');
  // Flippers sur la manette, MagnaSave restées au clavier : les deux combinaisons, Crédit + Start d'abord.
  const joy = (n: number) => `SDLJoy_0300000000000000000000000000000a_3;${n}`;
  const doubt: CabinetButtons = { leftFlipper: joy(7), rightFlipper: joy(8), plunger: joy(4), start: joy(0), credit: joy(5), exit: joy(6), leftMagna: 'KeyG', rightMagna: 'ControlRight' };
  const pairs = wheelChordPairs(doubt);
  assert.equal(pairs.length, 2);
  assert.ok(pairs[0]![1].includes(doubt.start!), 'Crédit + Start passe devant');
  // Les flippers n'en font jamais partie : chacun fait tourner la roue dès son appui.
  for (const pair of [...wheelChordPairs(keys), ...pairs]) for (const side of pair) assert.ok(!side.includes(keys.leftFlipper!) && !side.includes(keys.rightFlipper!));
});

test('geste : un MagnaSave seul et bref agit à son relâchement, appui puis relâchement', () => {
  const r = rig();
  assert.equal(r.chord.down({ code: 'ControlLeft' }), true);
  assert.deepEqual(r.log, [], 'rien ne passe pendant l’attente');
  r.advance(120);
  r.chord.up({ code: 'ControlLeft' });
  assert.deepEqual(r.log, ['down ControlLeft', 'up ControlLeft']);
  assert.equal(r.chords(), 0);
});

test('geste : un MagnaSave tenu agit au bout de l’attente, ses répétitions suivent', () => {
  const r = rig();
  r.chord.down({ code: 'ControlRight' });
  r.chord.down({ code: 'ControlRight', isAutoRepeat: true });
  assert.deepEqual(r.log, [], 'une répétition pendant l’attente est ignorée');
  r.advance(WHEEL_CHORD_WAIT_MS);
  assert.deepEqual(r.log, ['down ControlRight']);
  r.chord.down({ code: 'ControlRight', isAutoRepeat: true });
  r.chord.up({ code: 'ControlRight' });
  assert.deepEqual(r.log, ['down ControlRight', 'down ControlRight (répété)', 'up ControlRight']);
});

test('geste : les deux MagnaSave ensemble, relâchés en moins d’une seconde, ouvrent le panneau sans agir seuls', () => {
  const r = rig();
  r.chord.down({ code: 'ControlLeft' });
  r.advance(80);
  r.chord.down({ code: 'ControlRight' });
  r.advance(WHEEL_CHORD_WAIT_MS * 2);
  assert.deepEqual(r.log, [], 'aucun des deux n’agit seul, même après l’attente');
  r.chord.up({ code: 'ControlRight' });
  assert.equal(r.chords(), 0, 'le panneau attend le second relâchement');
  r.chord.up({ code: 'ControlLeft' });
  assert.equal(r.chords(), 1);
  assert.deepEqual(r.log, []);
});

test('geste : les deux MagnaSave tenus une seconde ou plus n’ouvrent rien', () => {
  const r = rig();
  r.chord.down({ code: 'ControlLeft' });
  r.chord.down({ code: 'ControlRight' });
  r.advance(WHEEL_CHORD_MAX_MS);
  r.chord.up({ code: 'ControlLeft' });
  r.chord.up({ code: 'ControlRight' });
  assert.equal(r.chords(), 0);
  assert.deepEqual(r.log, []);
});

test('geste : un flip pendant la combinaison l’annule et passe ; les MagnaSave n’agissent plus', () => {
  const r = rig();
  r.chord.down({ code: 'ControlLeft' });
  r.chord.down({ code: 'ControlRight' });
  r.chord.down({ code: 'ShiftLeft' });
  r.chord.up({ code: 'ShiftLeft' });
  r.chord.up({ code: 'ControlLeft' });
  r.chord.up({ code: 'ControlRight' });
  assert.equal(r.chords(), 0);
  assert.deepEqual(r.log, ['down ShiftLeft', 'up ShiftLeft']);
});

test('geste : une autre touche pendant l’attente d’un MagnaSave le laisse agir d’abord, dans l’ordre', () => {
  const r = rig();
  r.chord.down({ code: 'ControlLeft' });
  r.chord.down({ code: 'ShiftRight' });
  r.chord.up({ code: 'ShiftRight' });
  r.chord.up({ code: 'ControlLeft' });
  assert.deepEqual(r.log, ['down ControlLeft', 'down ShiftRight', 'up ShiftRight', 'up ControlLeft']);
});

test('geste : hors de la roue (partie, mode invité, autre écran), tout passe tout de suite', () => {
  let listening = false;
  const r = rig(undefined, () => listening);
  r.chord.down({ code: 'ControlLeft' });
  r.chord.down({ code: 'ControlRight' });
  r.chord.up({ code: 'ControlLeft' });
  r.chord.up({ code: 'ControlRight' });
  assert.equal(r.chords(), 0);
  assert.deepEqual(r.log, ['down ControlLeft', 'down ControlRight', 'up ControlLeft', 'up ControlRight']);
  // Un bouton appuyé pendant l'écoute garde son sort jusqu'à son relâchement.
  listening = true;
  r.chord.down({ code: 'ControlLeft' });
  listening = false;
  r.chord.up({ code: 'ControlLeft' });
  assert.deepEqual(r.log.slice(-2), ['down ControlLeft', 'up ControlLeft']);
});

test('geste : refait deux fois de suite, il ouvre puis ferme', () => {
  const r = rig();
  for (let i = 0; i < 2; i++) {
    r.chord.down({ code: 'ControlRight' });
    r.chord.down({ code: 'ControlLeft' });
    r.advance(200);
    r.chord.up({ code: 'ControlLeft' });
    r.chord.up({ code: 'ControlRight' });
    r.advance(500);
  }
  assert.equal(r.chords(), 2);
  assert.deepEqual(r.log, []);
});

// ---------------------------------------------------------------------------
// Le panneau

interface QuickView {
  heading: string;
  lines: { key: string; icon: string; name: string; value: string; opens?: boolean; section?: string; adjusting?: boolean; level?: number }[];
  cursor: number;
  detail: string;
  hint: string;
}
interface Quick {
  isOpen(): boolean;
  open(at?: string): void;
  close(): void;
  toggle(): void;
  key(button: string | undefined, repeat: boolean): boolean;
  view(): QuickView | undefined;
}

const dist = (name: string) => require(path.join(REPO_ROOT, 'app', 'dist', name));

function panel(magnaValues = true, launchSound = true) {
  const { createWheelQuick } = dist('wheel-quick.js') as { createWheelQuick(host: unknown): Quick };
  let settings: MenuMediaSettings = { ...DEFAULT_MENU_MEDIA_SETTINGS };
  const saved: MenuMediaSettings[] = [];
  const medallions: (() => void)[] = [];
  let previews = 0;
  const quick = createWheelQuick({
    settings: () => settings,
    save: (next: MenuMediaSettings) => {
      settings = next;
      saved.push(next);
    },
    openMedallions: (back: () => void) => medallions.push(back),
    magnaValues: () => magnaValues,
    launchSound: () => launchSound,
    previewLaunch: () => previews++,
  });
  return { quick, settings: () => settings, saved, medallions, previews: () => previews };
}

test('panneau : les mêmes réglages que l’écran Roue, dans l’ordre où l’on voit leur effet, puis les volumes des médias', () => {
  const { WHEEL_QUICK_ROWS, WHEEL_QUICK_VOLUMES } = dist('wheel-quick.js') as { WHEEL_QUICK_ROWS: readonly string[]; WHEEL_QUICK_VOLUMES: readonly string[] };
  const { WHEEL_SETTINGS_ROWS } = dist('wheel-settings.js') as { WHEEL_SETTINGS_ROWS: readonly string[] };
  const { MENU_SETTINGS_ROWS } = dist('menu-settings.js') as { MENU_SETTINGS_ROWS: readonly string[] };
  assert.deepEqual([...WHEEL_QUICK_ROWS], ['menuLayout', 'wheelScores', 'tableOrder', 'wheelMotion', 'tableColor', 'wheelStart', 'startTable', 'videoVolume', 'musicVolume', 'launchVolume', 'medallions']);
  assert.deepEqual([...WHEEL_QUICK_VOLUMES], ['videoVolume', 'musicVolume', 'launchVolume']);
  assert.deepEqual(
    WHEEL_QUICK_ROWS.filter((row) => !WHEEL_QUICK_VOLUMES.includes(row)).sort(),
    [...WHEEL_SETTINGS_ROWS].sort(),
    'un réglage ajouté à l’écran Roue doit l’être ici aussi',
  );
  for (const row of WHEEL_QUICK_VOLUMES) assert.ok(MENU_SETTINGS_ROWS.includes(row), `${row} : un volume de Médias, son et attente`);
});

test('panneau : les volumes portent le nom, l’icône et le détail de Médias, son et attente (un seul texte)', () => {
  const { WHEEL_QUICK_VOLUMES } = dist('wheel-quick.js') as { WHEEL_QUICK_VOLUMES: readonly string[] };
  const { volumeTitles, volumeRowDetail } = dist('menu-settings.js') as {
    volumeTitles(key: string): { heading: string; icon: string; lead: string };
    volumeRowDetail(key: string, v: MenuMediaSettings): string | undefined;
  };
  const { quick } = panel();
  quick.open('videoVolume');
  const lines = quick.view()!.lines;
  for (const key of WHEEL_QUICK_VOLUMES) {
    const l = lines.find((x) => x.key === key)!;
    assert.equal(l.name, volumeTitles(key).heading, `${key} : le nom de son écran`);
    assert.equal(l.icon, volumeTitles(key).icon, `${key} : l’icône de sa ligne`);
    assert.equal(l.level, DEFAULT_MENU_MEDIA_SETTINGS[key as keyof MenuMediaSettings], `${key} : la jauge suit la valeur`);
  }
  assert.deepEqual(lines.filter((l) => l.section).map((l) => [l.key, l.section]), [['videoVolume', 'Son']], 'un intertitre « Son » au-dessus des volumes');
  assert.equal(quick.view()!.detail, volumeRowDetail('videoVolume', DEFAULT_MENU_MEDIA_SETTINGS));
  // Le menu lui-même tire ses icônes et ses détails des mêmes fonctions.
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'menu-settings.ts'), 'utf8');
  for (const key of WHEEL_QUICK_VOLUMES) {
    assert.match(source, new RegExp(`icon: volumeTitles\\('${key}'\\)\\.icon`), `${key} : icône partagée`);
    assert.match(source, new RegExp(`detail: volumeRowDetail\\('${key}', v\\)`), `${key} : détail partagé`);
  }
});

test('panneau : chaque ligne a son icône, son nom et sa valeur ; la ligne choisie dit ce que fait sa valeur', () => {
  const { quick } = panel();
  assert.equal(quick.view(), undefined, 'fermé, rien n’est dessiné');
  quick.open();
  const view = quick.view()!;
  assert.equal(view.cursor, 0);
  assert.equal(new Set(view.lines.map((l) => l.icon)).size, view.lines.length, 'icônes distinctes');
  for (const l of view.lines) assert.ok(l.name && l.value, `${l.key} : nom et valeur`);
  assert.ok(view.detail.length > 10);
  assert.deepEqual(
    view.lines.filter((l) => l.opens).map((l) => l.key),
    ['medallions'],
  );
  assert.match(view.hint, /Flippers : choisir/);
  assert.match(view.hint, /Valider : changer/);
  assert.match(view.hint, /Retour : fermer/);
  assert.match(view.hint, /MagnaSave/);
  const plain = panel(false).quick;
  plain.open();
  assert.doesNotMatch(plain.view()!.hint, /MagnaSave/, 'des MagnaSave qui sont Valider et Retour ne sont pas annoncés pour les valeurs');
});

test('panneau : flippers de ligne en ligne, arrêtés aux bouts ; Valider change la valeur et le curseur reste', () => {
  const { quick, settings, saved } = panel();
  quick.open();
  assert.equal(quick.key('previous', false), false, 'déjà en haut');
  assert.equal(quick.key('confirm', false), true);
  assert.equal(settings().menuLayout, MENU_LAYOUTS[1], 'présentation suivante');
  assert.equal(saved.length, 1, 'enregistré aussitôt');
  assert.equal(quick.view()!.cursor, 0, 'le curseur reste sur la ligne');
  assert.equal(quick.key('confirm', true), false, 'une répétition de Valider ne change rien');
  assert.equal(quick.key('collection-previous', false), true);
  assert.equal(settings().menuLayout, MENU_LAYOUTS[0], 'le MagnaSave gauche revient en arrière');
  quick.key('collection-previous', false);
  assert.equal(settings().menuLayout, MENU_LAYOUTS[MENU_LAYOUTS.length - 1], 'en boucle');
  quick.key('next', false);
  assert.equal(quick.view()!.lines[quick.view()!.cursor]!.key, 'wheelScores');
  quick.key('collection-next', false);
  assert.equal(settings().wheelScores, WHEEL_SCORES[(WHEEL_SCORES.indexOf(DEFAULT_MENU_MEDIA_SETTINGS.wheelScores) + 1) % WHEEL_SCORES.length]);
  quick.key('next', false);
  quick.key('confirm', false);
  assert.equal(settings().tableOrder, TABLE_ORDERS[(TABLE_ORDERS.indexOf(DEFAULT_MENU_MEDIA_SETTINGS.tableOrder) + 1) % TABLE_ORDERS.length]);
  for (let i = 0; i < 20; i++) quick.key('next', true);
  assert.equal(quick.view()!.cursor, quick.view()!.lines.length - 1, 'arrêté en bas, sans repartir en haut');
});

test('panneau : chaque réglage fait le tour de ses valeurs et revient au départ', () => {
  const { WHEEL_QUICK_ROWS, wheelQuickStep } = dist('wheel-quick.js') as {
    WHEEL_QUICK_ROWS: readonly string[];
    wheelQuickStep(row: string, v: MenuMediaSettings, by: 1 | -1): Partial<MenuMediaSettings> | undefined;
  };
  for (const row of WHEEL_QUICK_ROWS) {
    if (row.endsWith('Volume')) continue; // bornés, sans tour : test suivant
    if (row === 'medallions') {
      assert.equal(wheelQuickStep(row, DEFAULT_MENU_MEDIA_SETTINGS, 1), undefined, 'les médaillons ouvrent leur écran');
      continue;
    }
    const start = DEFAULT_MENU_MEDIA_SETTINGS;
    let v = { ...start };
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      v = { ...v, ...wheelQuickStep(row, v, 1) };
      seen.add(JSON.stringify(v[row as keyof MenuMediaSettings]));
      if (v[row as keyof MenuMediaSettings] === start[row as keyof MenuMediaSettings]) break;
    }
    assert.equal(v[row as keyof MenuMediaSettings], start[row as keyof MenuMediaSettings], `${row} : revient au départ`);
    assert.ok(seen.size >= 2, `${row} : au moins deux valeurs`);
    const back = { ...start, ...wheelQuickStep(row, { ...start, ...wheelQuickStep(row, start, 1) }, -1) };
    assert.equal(back[row as keyof MenuMediaSettings], start[row as keyof MenuMediaSettings], `${row} : un pas en arrière annule un pas en avant`);
  }
});

test('panneau : un volume va par pas de 10 % et s’arrête à 0 % et à 100 %, sans repasser de l’un à l’autre', () => {
  const { WHEEL_QUICK_VOLUMES, wheelQuickStep } = dist('wheel-quick.js') as {
    WHEEL_QUICK_VOLUMES: readonly ('videoVolume' | 'musicVolume' | 'launchVolume')[];
    wheelQuickStep(row: string, v: MenuMediaSettings, by: 1 | -1): Partial<MenuMediaSettings> | undefined;
  };
  for (const row of WHEEL_QUICK_VOLUMES) {
    let v: MenuMediaSettings = { ...DEFAULT_MENU_MEDIA_SETTINGS, [row]: 0 };
    assert.equal(wheelQuickStep(row, v, -1), undefined, `${row} : rien sous 0 %`);
    const seen: number[] = [];
    for (let i = 0; i < 15; i++) {
      const patch = wheelQuickStep(row, v, 1);
      if (!patch) break;
      v = { ...v, ...patch };
      seen.push(v[row]);
    }
    assert.deepEqual(seen, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], `${row} : de 10 en 10 jusqu’à 100 %, puis plus rien`);
    assert.deepEqual(wheelQuickStep(row, { ...v, [row]: 47 }, 1), { [row]: 60 }, `${row} : une valeur hors pas repart du pas le plus proche`);
  }
});

test('panneau : MagnaSave libres, ils baissent et montent le volume ; sinon Valider entre en réglage, flippers −/+, Valider ou Retour en sortent', () => {
  const free = panel(true);
  free.quick.open('musicVolume');
  const music = DEFAULT_MENU_MEDIA_SETTINGS.musicVolume;
  assert.match(free.quick.view()!.hint, /MagnaSave : baisser ou monter/);
  free.quick.key('collection-next', false);
  free.quick.key('collection-next', true);
  assert.equal(free.settings().musicVolume, Math.min(100, music + 20), 'un MagnaSave tenu continue de monter');
  free.quick.key('collection-previous', false);
  assert.equal(free.settings().musicVolume, Math.min(100, music + 10));

  const cab = panel(false);
  cab.quick.open('videoVolume');
  const video = DEFAULT_MENU_MEDIA_SETTINGS.videoVolume;
  assert.match(cab.quick.view()!.hint, /Valider : régler/);
  assert.equal(cab.quick.key('confirm', false), true);
  assert.equal(cab.settings().videoVolume, video, 'Valider entre en réglage sans changer la valeur');
  assert.equal(cab.quick.view()!.lines[cab.quick.view()!.cursor]!.adjusting, true);
  assert.match(cab.quick.view()!.hint, /Flippers : baisser ou monter/);
  cab.quick.key('previous', false);
  assert.equal(cab.settings().videoVolume, Math.max(0, video - 10), 'le flip gauche baisse');
  assert.equal(cab.quick.view()!.lines[cab.quick.view()!.cursor]!.key, 'videoVolume', 'le curseur ne bouge pas');
  cab.quick.key('next', false);
  cab.quick.key('next', true);
  assert.equal(cab.settings().videoVolume, Math.min(100, video + 10), 'un flip tenu continue');
  cab.quick.key('exit', false);
  assert.equal(cab.quick.isOpen(), true, 'Retour quitte le réglage, pas le panneau');
  assert.equal(cab.quick.view()!.lines[cab.quick.view()!.cursor]!.adjusting, undefined);
  cab.quick.key('next', false);
  assert.equal(cab.quick.view()!.lines[cab.quick.view()!.cursor]!.key, 'musicVolume', 'les flippers choisissent de nouveau la ligne');
  cab.quick.key('confirm', false);
  cab.quick.key('confirm', false);
  assert.equal(cab.quick.view()!.lines[cab.quick.view()!.cursor]!.adjusting, undefined, 'Valider en sort aussi');
});

test('panneau : le volume du lancement fait entendre le son de lancement de la table, ou dit qu’elle n’en a pas', () => {
  const { quick, previews } = panel();
  quick.open('launchVolume');
  quick.key('collection-previous', false);
  quick.key('collection-next', false);
  assert.equal(previews(), 2, 'chaque pas relance l’écoute');
  const silent = panel(true, false);
  silent.quick.open('launchVolume');
  assert.match(silent.quick.view()!.detail, /pas de son de lancement/);
  silent.quick.open('musicVolume');
  silent.quick.key('collection-next', false);
  assert.equal(silent.previews(), 0, 'les autres volumes s’entendent sur la roue, sans écoute à part');
});

test('panneau : la ligne des médaillons ouvre leur écran, dont le Retour rouvre le panneau sur elle ; Retour ferme', () => {
  const { quick, medallions, saved } = panel();
  quick.open('medallions');
  assert.equal(quick.view()!.lines[quick.view()!.cursor]!.key, 'medallions');
  quick.key('confirm', false);
  assert.equal(medallions.length, 1, 'l’écran des médaillons est ouvert');
  assert.equal(quick.isOpen(), false, 'le panneau laisse la place');
  assert.equal(saved.length, 0);
  medallions[0]!();
  assert.equal(quick.isOpen(), true);
  assert.equal(quick.view()!.lines[quick.view()!.cursor]!.key, 'medallions', 'de retour sur sa ligne');
  quick.key('exit', false);
  assert.equal(quick.isOpen(), false);
  quick.toggle();
  assert.equal(quick.isOpen(), true);
  quick.toggle();
  assert.equal(quick.isOpen(), false);
});

// ---------------------------------------------------------------------------
// Le branchement

const read = (...parts: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...parts), 'utf8');

test('branchement : clavier et joystick passent par le geste ; flips de la table surprise et de Root Access écartés pendant le panneau', () => {
  const src = read('app', 'src', 'frontend.ts');
  assert.match(src, /createModifierChords<Input>\(\{ down: \(input\) => wheelChord\.down\(input\), up: \(input\) => wheelChord\.up\(input\)/);
  assert.match(src, /onJoystickInput\(win, \(input\) => \(input\.type === 'keyDown' \? wheelChord\.down\(input\) : wheelChord\.up\(input\)\)/);
  assert.match(src, /pairs: \(\) => wheelChordPairs\(buttons\)/);
  // Inactif en mode invité et dès qu'un autre écran couvre la roue.
  const listening = src.slice(src.indexOf('function wheelQuickListening'), src.indexOf('function toggleWheelQuick'));
  for (const guard of ["state.phase === 'menu'", '!guest.active', '!state.help', '!desktop.active', '!attract.active', '!rootAccess.isOpen()', '!gameReturnShowing()']) assert.ok(listening.includes(guard), guard);
  // Les mêmes droits que la rubrique Roue du Menu système.
  assert.match(src, /!wheelQuick\.isOpen\(\) && !rights\.peut\('menu\.system'\)/);
  // Deux flips tenus ou la suite de Root Access ne partent pas pendant qu'on parcourt les lignes.
  assert.match(src, /state\.help \|\| wheelQuick\.isOpen\(\) \|\| closing/);
  assert.match(src, /!rootAccess\.isOpen\(\) && !wheelQuick\.isOpen\(\)/);
  // Le panneau prend les touches de la roue tant qu'il est ouvert, et les scores se taisent.
  assert.match(src, /if \(wheelQuick\.isOpen\(\)\) \{\s*wheelQuick\.key\(button, Boolean\(input\.isAutoRepeat\)\);/);
  assert.match(src, /gameReturn\.showing\(\) \|\| wheelQuick\.isOpen\(\) \}\), wheelQuick: wheelQuickView\(\)/);
});

test('branchement : le geste est dit avec les boutons de la borne (aide, pied du menu, écran Roue, Nouveautés)', () => {
  const src = read('app', 'src', 'frontend.ts');
  assert.match(src, /t\('Réglages de la roue \(présentation, scores, ordre des tables…\)'\), t\('Appui court sur \{chord\} ensemble', \{ chord: inGameMenuPhrase\(buttons\) \}\)/);
  assert.match(src, /t\('\{chord\} : réglages', \{ chord: capitalizedFirst\(inGameMenuPhrase\(buttons\)\) \}\), undefined, 'desk'\]/);
  assert.match(read('app', 'renderer', 'frontend.css'), /html\.menu-cab \.footer \.hint\.desk-only \{\s*display: none;/, 'au pied du menu, au bureau seulement');
  assert.match(src, /chordPhrase: \(\) => inGameMenuPhrase\(buttons\)/);
  const { createWheelSettings } = dist('wheel-settings.js') as { createWheelSettings(host: unknown): { screen(): { lead: string } } };
  const host = {
    library: { openCustom() {}, openSystem() {} },
    settings: () => DEFAULT_MENU_MEDIA_SETTINGS,
    save() {},
    keys: () => ({ previous: [], next: [], confirm: [] }),
    blocked: () => undefined,
    chordPhrase: () => 'les deux MagnaSave',
  };
  assert.match(createWheelSettings(host).screen().lead, /Sur la roue, les deux MagnaSave appuyés ensemble un court instant ouvrent ces réglages/);
  const news = read('packages', 'core', 'src', 'news.ts');
  assert.match(news, /id: 'roue-reglages-rapides'/);
});

test('branchement : l’écoute du lancement passe par menu-audio.js, au volume du lancement et de la table', () => {
  const source = read('app', 'src', 'frontend.ts');
  assert.match(source, /previewLaunch: \(\) => \{/);
  assert.match(source, /launchSound: \(\) => \{[\s\S]{0,160}AudioLaunch/);
  assert.match(source, /if \(launchPreview && wheelQuick\.isOpen\(\) && table && medias\) \{[\s\S]{0,200}menuSound\('loading', mediaSettings, \{ launch: medias\.sound\(table, 'AudioLaunch'\) \}, tableMediaVolume\(table\)\)/);
  assert.match(source, /launchId: preview\.launch \? launchPreview\.id : undefined/, 'un nouvel identifiant à chaque pas : menu-audio.js relance le son');
});

test('branchement : la page charge le dessin du panneau, posé dans la zone du plateau et pivoté avec elle', () => {
  const html = read('app', 'renderer', 'frontend.html');
  assert.match(html, /<link rel="stylesheet" href="wheel-quick\.css" \/>/);
  assert.match(html, /<div id="wheel-quick" hidden><\/div>/);
  assert.ok(html.indexOf('wheel-quick.js') > 0 && html.indexOf('wheel-quick.js') < html.indexOf('frontend.js'));
  const css = read('app', 'renderer', 'frontend.css');
  assert.match(css, /#wheel-scores,\r?\n#wheel-quick,/);
  for (const deg of ['90', '180', '270']) assert.ok(css.includes(`html[data-rotation='${deg}'] #wheel-quick,`), `rotation ${deg}`);
  assert.match(read('app', 'renderer', 'frontend.js'), /window\.CyberWheelQuick\?\.update\(s\.wheelQuick\)/);
  // Aucune lueur coupée : pas d'overflow caché dans la feuille du panneau.
  assert.doesNotMatch(read('app', 'renderer', 'wheel-quick.css'), /overflow:\s*hidden/);
});
