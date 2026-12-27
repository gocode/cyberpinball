// Moments du menu (T5, T6, T7) : réglages du son et de l'attente, média de chaque écran à
// chaque moment, rôles que VPX occupe pendant la partie, volumes, sortie audio du menu,
// médias de chaque moment résolus sur le disque, minuterie et tirage du mode attente, et
// branchements du rendu.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  ATTRACT_DELAY_CHOICES,
  ATTRACT_SOUND_FACTOR,
  AttractMode,
  attractDelayLabel,
  attractMemory,
  durationLabel,
  hushForMoment,
  VOLUME_CHOICES,
  menuAudioOutput,
  menuSound,
  blankGameDmd,
  momentScreen,
  nearestChoice,
  occupiedRoles,
  pickAttractTable,
  playVolume,
  tableMediaVolume,
  volumeLabel,
  type AttractTimers,
} from '../menumoments';
import {
  DEFAULT_MENU_MEDIA_SETTINGS,
  MenuMedias,
  loadMenuMediaSettings,
  mediaPathFromUrl,
  menuMediaSettingsFile,
  normalizeMenuMediaSettings,
  saveMenuMediaSettings,
  type MenuMediaSettings,
} from '../mediaview';
import type { CabinetAudio, ObservedAudioOutput } from '../model';
import type { StackedWindow } from '../screencover';
import { scanTables, type TableEntry } from '../tables';
import { zoneRect } from '../zones';
import { frontendSource } from './frontend-source';

const APP = path.join(__dirname, '..', '..', '..', '..', 'app');
const S = DEFAULT_MENU_MEDIA_SETTINGS;

function sandbox(): { root: string; dataDir: string; tables: TableEntry[] } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-moments-'));
  for (const name of ['Alpha (Williams 1991)', 'Bravo (Bally 1980)']) {
    const folder = path.join(root, 'tables', name);
    fs.mkdirSync(path.join(folder, 'medias'), { recursive: true });
    fs.writeFileSync(path.join(folder, `${name}.vpx`), '');
  }
  fs.mkdirSync(path.join(root, 'media'), { recursive: true });
  return { root, dataDir: path.join(root, 'data'), tables: scanTables(path.join(root, 'tables')) };
}

// ---------------------------------------------------------------------------
// Réglages

test('réglages : musique jouée par défaut, médias figés en partie, attente après 5 min, sans son', () => {
  assert.equal(S.music, true, 'la roue a du son dès l’installation');
  assert.equal(S.game, 'still');
  assert.equal(S.videoVolume, 40, 'vidéo du plateau entendue pour un jeu sans musique');
  assert.equal(S.attractDelay, 300);
  assert.equal(S.attractSound, 'muted');
  const { dataDir } = sandbox();
  assert.deepEqual(loadMenuMediaSettings(dataDir), S);
  const mine: MenuMediaSettings = { ...S, music: false, musicVolume: 40, attractDelay: 0, attractSound: 'reduced' };
  saveMenuMediaSettings(dataDir, mine);
  assert.deepEqual(loadMenuMediaSettings(dataDir), mine);
});

test('réglages : un ancien medias.json (game seul) garde son choix, le reste prend les défauts', () => {
  const { dataDir } = sandbox();
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(menuMediaSettingsFile(dataDir), '{"game":"animated"}');
  assert.deepEqual(loadMenuMediaSettings(dataDir), { ...S, game: 'animated' });
});

test('réglages : valeurs invalides écrites à la main remplacées par les défauts, champ par champ', () => {
  const r = normalizeMenuMediaSettings({ music: 'oui', musicVolume: 150, videoVolume: -5, launchVolume: 33.5, attractDelay: -1, attractInterval: 1, attractSound: 'fort', game: 'animated' });
  assert.deepEqual(r, { ...S, game: 'animated' });
  assert.deepEqual(normalizeMenuMediaSettings(null), S);
  assert.deepEqual(normalizeMenuMediaSettings('texte'), S);
});

test('choix de volume : libellés en clair, valeur écrite à la main ramenée au choix le plus proche', () => {
  assert.equal(volumeLabel(0), '0 % : muet');
  assert.equal(volumeLabel(60), '60 %');
  assert.equal(nearestChoice(VOLUME_CHOICES, 63), 60);
  for (const v of [S.musicVolume, S.videoVolume, S.launchVolume]) assert.ok(VOLUME_CHOICES.includes(v));
});

test('choix de l’attente : libellés en clair, valeur écrite à la main ramenée au choix le plus proche', () => {
  assert.equal(attractDelayLabel(0), 'jamais');
  assert.equal(attractDelayLabel(300), 'après 5 min sans bouton');
  assert.equal(durationLabel(45), '45 s');
  assert.equal(durationLabel(90), '1 min 30 s');
  assert.equal(nearestChoice(ATTRACT_DELAY_CHOICES, 290), 300);
  assert.equal(nearestChoice(ATTRACT_DELAY_CHOICES, 3), 0);
  assert.ok(ATTRACT_DELAY_CHOICES.includes(S.attractDelay));
});

// ---------------------------------------------------------------------------
// Écrans à chaque moment

test('écrans : média du rôle animé en navigation et en attente', () => {
  for (const moment of ['browse', 'attract'] as const) {
    for (const role of ['playfield', 'backglass', 'dmd', 'topper'] as const) {
      assert.deepEqual(momentScreen(moment, role, { game: 'off' }), { media: 'role', play: 'animated' }, `${moment} ${role}`);
    }
  }
});

test('écrans : au chargement, la vidéo Loading sur le playfield, les médias du jeu animés ailleurs', () => {
  assert.deepEqual(momentScreen('loading', 'playfield', { game: 'still' }), { media: 'Loading', play: 'animated' });
  for (const role of ['backglass', 'dmd', 'topper'] as const) {
    assert.deepEqual(momentScreen('loading', role, { game: 'off' }), { media: 'role', play: 'animated' }, role);
  }
});

test('écrans : en partie, écrans libres selon le réglage, playfield et écrans occupés par VPX figés', () => {
  assert.equal(momentScreen('game', 'backglass', { game: 'still' }).play, 'still');
  assert.equal(momentScreen('game', 'topper', { game: 'animated' }).play, 'animated');
  assert.equal(momentScreen('game', 'topper', { game: 'off' }).play, 'off');
  // Sous VPX : jamais animé, quel que soit le réglage.
  assert.equal(momentScreen('game', 'playfield', { game: 'animated' }).play, 'still');
  assert.equal(momentScreen('game', 'backglass', { game: 'animated', occupied: true }).play, 'still');
  assert.equal(momentScreen('game', 'dmd', { game: 'off', occupied: true }).play, 'off');
});

function win(pid: number, x: number, y: number, width: number, height: number, extra: Partial<StackedWindow> = {}): StackedWindow {
  return { pid, className: 'Window', title: '', rect: { x, y, width, height }, minimized: false, ...extra };
}

test('rôles occupés par VPX : fronton du B2S, bande DMD de PinMAME, topper libre', () => {
  const ME = 100;
  const VPX = 200;
  // Fronton 1920 × 1080 à droite du playfield, DMD 4:1 en bas de cet écran, topper au-dessus.
  const backglass = { x: 3840, y: 0, width: 1920, height: 1080 };
  const at = (zone: { x: number; y: number; width: number; height: number }) => {
    const r = zoneRect(zone, backglass);
    return { ...r, x: backglass.x + r.x, y: backglass.y + r.y };
  };
  const zones = [
    { role: 'playfield' as const, rect: { x: 0, y: 0, width: 3840, height: 2160 } },
    { role: 'backglass' as const, rect: at({ x: 0, y: 0, width: 1, height: 0.75 }) },
    { role: 'dmd' as const, rect: at({ x: 0, y: 0.75, width: 1, height: 0.25 }) },
    { role: 'topper' as const, rect: { x: 3840, y: -540, width: 1920, height: 540 } },
  ];
  const stack = [
    win(0, 0, 1040, 3840, 40, { className: 'Shell_TrayWnd' }), // barre des tâches : ignorée
    win(VPX, 0, 0, 3840, 2160, { title: 'Visual Pinball Player' }),
    win(VPX, 3840, 0, 1920, 810, { title: 'B2S Backglass' }),
    win(VPX, 4200, 830, 1200, 240, { title: 'Virtual DMD' }), // couvre 56 % de la bande
    win(VPX, 3840, -540, 300, 200, { title: 'Petite fenêtre' }), // 6 % du topper : libre
    win(VPX, 3840, -540, 1920, 540, { minimized: true }), // réduite : ne compte pas
    win(ME, 0, 0, 3840, 2160),
    win(ME, 3840, 0, 1920, 1080),
    win(ME, 3840, -540, 1920, 540),
  ];
  assert.deepEqual(occupiedRoles(zones, stack, ME).sort(), ['backglass', 'dmd', 'playfield']);
});

test('rôles occupés : notre fenêtre au-dessus de celle de VPX, l’écran reste à nous', () => {
  const zones = [{ role: 'backglass' as const, rect: { x: 0, y: 0, width: 1920, height: 1080 } }];
  assert.deepEqual(occupiedRoles(zones, [win(1, 0, 0, 1920, 1080), win(2, 0, 0, 1920, 1080)], 1), []);
  assert.deepEqual(occupiedRoles(zones, [win(2, 0, 0, 1920, 1080), win(1, 0, 0, 1920, 1080)], 1), ['backglass']);
  assert.deepEqual(occupiedRoles(zones, [], 1), []);
});

// ---------------------------------------------------------------------------
// Son

test('volumes : réglage × volume relatif du jeu, borné entre 0 et 1', () => {
  assert.equal(playVolume(60), 0.6);
  assert.equal(playVolume(60, 50), 0.3);
  assert.equal(playVolume(80, 200), 1, 'un jeu enregistré trop bas ne dépasse pas le maximum');
  assert.equal(playVolume(60, 0), 0);
  assert.equal(playVolume(-10), 0);
});

test('volume relatif : lu dans CyberPinball.medias.volume du .info, 100 % sans réglage', () => {
  const table = (info: unknown) => ({ info }) as Pick<TableEntry, 'info'>;
  assert.equal(tableMediaVolume(table({})), 100);
  assert.equal(tableMediaVolume(table({ CyberPinball: { medias: { volume: 50 } } })), 50);
  assert.equal(tableMediaVolume(table({ CyberPinball: { medias: { volume: 'fort' } } })), 100);
  assert.equal(tableMediaVolume(undefined), 100);
});

test('son en navigation : la roue n’est jamais muette par défaut, ni pour un jeu sans musique', () => {
  const sources = { music: 'cyber-media://fichier/a.mp3', launch: 'cyber-media://fichier/b.ogg' };
  // Installation neuve (aucun medias.json) : la musique du jeu, sinon le son de sa vidéo.
  const fresh = loadMenuMediaSettings(sandbox().dataDir);
  assert.deepEqual(menuSound('browse', fresh, sources), { music: { url: sources.music, volume: 0.6 }, video: 0 });
  assert.ok(menuSound('browse', fresh, {}).video > 0, 'jeu sans musique : la vidéo du plateau s’entend');
  // Coupée par le joueur : silence, et ce choix est gardé.
  assert.deepEqual(menuSound('browse', { ...S, music: false, videoVolume: 0 }, sources), { video: 0 });
  const on = { ...S, music: true, musicVolume: 50, videoVolume: 40 };
  assert.deepEqual(menuSound('browse', on, sources, 80), { music: { url: sources.music, volume: 0.4 }, video: 0 }, 'musique au volume du jeu, vidéo muette');
  // Jeu sans musique : le son de la vidéo du plateau, à son réglage.
  assert.deepEqual(menuSound('browse', on, {}, 100), { video: 0.4 });
  // Musique activée à 0 % : rien ne joue, la vidéo reste muette.
  assert.deepEqual(menuSound('browse', { ...on, musicVolume: 0 }, sources), { video: 0 });
});

test('son au chargement : le son de lancement, sinon celui de la vidéo de chargement ; rien en partie', () => {
  const launch = 'cyber-media://fichier/b.ogg';
  assert.deepEqual(menuSound('loading', S, { launch, music: 'm' }), { launch: { url: launch, volume: 0.8 }, video: 0 });
  assert.deepEqual(menuSound('loading', S, {}, 50), { video: 0.4 });
  assert.deepEqual(menuSound('loading', { ...S, launchVolume: 0 }, { launch }), { video: 0 });
  assert.deepEqual(menuSound('game', { ...S, music: true, videoVolume: 100 }, { launch, music: 'm' }), { video: 0 });
});

test('son en attente : coupé par défaut, ou réduit', () => {
  const on = { ...S, music: true, musicVolume: 100 };
  assert.deepEqual(menuSound('attract', on, { music: 'm' }), { video: 0 });
  assert.deepEqual(menuSound('attract', { ...on, attractSound: 'reduced' }, { music: 'm' }), { music: { url: 'm', volume: ATTRACT_SOUND_FACTOR }, video: 0 });
  assert.deepEqual(menuSound('attract', { ...S, videoVolume: 50, attractSound: 'reduced' }, {}), { video: 0.15 });
});

test('sortie du menu : celle du fronton (musique de VPX), sinon celle du plateau, sinon la sortie par défaut', () => {
  const seen = (friendlyName: string) => ({ friendlyName }) as ObservedAudioOutput;
  const audio: CabinetAudio = {
    outputs: [
      { endpointId: '{0.0.0.00000000}.{AAA}', label: 'Haut-parleurs (Realtek)', lastSeen: seen('Haut-parleurs (Realtek(R) Audio)') },
      { endpointId: '{0.0.0.00000000}.{BBB}', label: 'Haut-parleurs (USB Audio Device)' },
    ],
    roles: { backglass: '{0.0.0.00000000}.{aaa}', playfield: '{0.0.0.00000000}.{BBB}' },
    playfieldMode: 'stereo',
  };
  assert.deepEqual(menuAudioOutput({ audio }), { role: 'backglass', friendlyName: 'Haut-parleurs (Realtek(R) Audio)' });
  assert.deepEqual(menuAudioOutput({ audio: { ...audio, roles: { playfield: audio.roles.playfield } } }), { role: 'playfield', friendlyName: 'Haut-parleurs (USB Audio Device)' });
  assert.equal(menuAudioOutput({ audio: { ...audio, roles: {} } }), undefined);
  assert.equal(menuAudioOutput({}), undefined);
  assert.equal(menuAudioOutput(undefined), undefined);
});

test('sortie du menu : le nom actuel de Windows l’emporte sur le dernier nom enregistré (rapport YQsoJQDAq7)', () => {
  // Windows a renommé « Haut-parleurs (Realtek) » en « Haut-parleurs (2- Realtek) », même identifiant :
  // Chromium ne trouve plus le nom enregistré et le menu part sur la sortie par défaut.
  const audio: CabinetAudio = {
    outputs: [{ endpointId: '{0.0.0.00000000}.{AAA}', label: 'Haut-parleurs (Realtek)', lastSeen: { friendlyName: 'Haut-parleurs (Realtek)' } as ObservedAudioOutput }],
    roles: { backglass: '{0.0.0.00000000}.{AAA}' },
    playfieldMode: 'stereo',
  };
  const now = [{ endpointId: '{0.0.0.00000000}.{aaa}', friendlyName: 'Haut-parleurs (2- Realtek)' }];
  assert.deepEqual(menuAudioOutput({ audio }, now), { role: 'backglass', friendlyName: 'Haut-parleurs (2- Realtek)' });
  // Sortie absente aujourd'hui (écran éteint) ou relevé impossible : le dernier nom connu reste.
  assert.deepEqual(menuAudioOutput({ audio }, []), { role: 'backglass', friendlyName: 'Haut-parleurs (Realtek)' });
  assert.deepEqual(menuAudioOutput({ audio }, undefined), { role: 'backglass', friendlyName: 'Haut-parleurs (Realtek)' });
});

// ---------------------------------------------------------------------------
// Médias de chaque moment, résolus sur le disque

test('médias par moment : vidéo de chargement, musique et son de lancement du jeu, défauts de la borne', () => {
  const b = sandbox();
  const [alpha, bravo] = b.tables;
  const dir = path.join(alpha!.folder, 'medias');
  fs.writeFileSync(path.join(dir, '(Loading) Alpha (Williams 1991).mp4'), 'vidéo');
  fs.writeFileSync(path.join(dir, '(Audio) Alpha (Williams 1991).ogg'), 'musique');
  fs.writeFileSync(path.join(dir, '(AudioLaunch) Alpha (Williams 1991).wav'), 'son');
  fs.writeFileSync(path.join(b.root, 'media', '(Audio).mp3'), 'musique de la borne');
  const m = new MenuMedias({ root: b.root, dataDir: b.dataDir, rotation: 90, b2s: false });

  const loading = m.typeMedia(alpha!, 'playfield', 'Loading');
  assert.equal(loading.type, 'Loading');
  assert.equal(loading.kind, 'video');
  assert.equal(loading.fit, 'cover');
  assert.equal(path.basename(mediaPathFromUrl(loading.url!)!), '(Loading) Alpha (Williams 1991).mp4');
  assert.deepEqual(loading.orient, { edge: 'left', halfTurn: false }, 'tournée par le rendu d’après le bord des flippers');
  // Sans vidéo de chargement : l'écran de chargement de secours.
  const none = m.typeMedia(bravo!, 'playfield', 'Loading');
  assert.equal(none.url, undefined);
  assert.equal(none.fallback, 'loading-screen');

  assert.equal(path.basename(mediaPathFromUrl(m.sound(alpha!, 'Audio')!)!), '(Audio) Alpha (Williams 1991).ogg');
  assert.equal(path.basename(mediaPathFromUrl(m.sound(alpha!, 'AudioLaunch')!)!), '(AudioLaunch) Alpha (Williams 1991).wav');
  // Bravo n'a pas de musique : celle de la borne ; pas de son de lancement : rien.
  assert.equal(path.basename(mediaPathFromUrl(m.sound(bravo!, 'Audio')!)!), '(Audio).mp3');
  assert.equal(m.sound(bravo!, 'AudioLaunch'), undefined);
  // Le protocole sert ces fichiers.
  for (const url of [loading.url!, m.sound(alpha!, 'Audio')!, m.sound(alpha!, 'AudioLaunch')!, m.sound(bravo!, 'Audio')!]) {
    assert.ok(m.allowedDirs(b.tables).some((d) => path.dirname(mediaPathFromUrl(url)!).toLowerCase() === path.resolve(d).toLowerCase()), url);
  }
  // Un rôle et un type ne se confondent pas dans la mémoire des résultats.
  assert.equal(m.roleMedia(alpha!, 'playfield').type, 'Playfield');
});

// ---------------------------------------------------------------------------
// Mode attente

/** Horloge factice : les minuteries se déclenchent à la main. */
function fakeTimers(): AttractTimers & { advance(ms: number): void; pending(): number } {
  let now = 0;
  let id = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    now: () => now,
    set: (fn, ms) => {
      timers.set(++id, { at: now + ms, fn });
      return id;
    },
    clear: (h) => void timers.delete(h as number),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
}

function attract(delay: number, interval = 20_000) {
  const timers = fakeTimers();
  const events: string[] = [];
  let delayMs = delay;
  const mode = new AttractMode({ delayMs: () => delayMs, intervalMs: () => interval, onEnter: () => events.push('entrée'), onNext: () => events.push('suivante'), timers });
  return { timers, events, mode, setDelay: (ms: number) => (delayMs = ms) };
}

test('attente : commence après le délai sans bouton, puis une table toutes les N secondes', () => {
  const { timers, events, mode } = attract(300_000);
  mode.allow(true);
  timers.advance(299_000);
  assert.deepEqual(events, []);
  timers.advance(1000);
  assert.deepEqual(events, ['entrée']);
  assert.equal(mode.active, true);
  timers.advance(60_000);
  assert.deepEqual(events, ['entrée', 'suivante', 'suivante', 'suivante']);
});

test('attente : chaque bouton remet le compte à zéro ; le premier bouton en attente y met fin et ne fait rien d’autre', () => {
  const { timers, events, mode } = attract(60_000);
  mode.allow(true);
  timers.advance(50_000);
  assert.equal(mode.activity(), false, 'hors attente : le bouton fait son effet habituel');
  timers.advance(50_000);
  assert.deepEqual(events, [], 'le compte est reparti du bouton');
  timers.advance(10_000);
  assert.deepEqual(events, ['entrée']);
  assert.equal(mode.activity(), true, 'en attente : le bouton est mangé');
  assert.equal(mode.active, false);
  timers.advance(59_000);
  assert.deepEqual(events, ['entrée']);
  timers.advance(1000);
  assert.deepEqual(events, ['entrée', 'entrée']);
});

test('attente : 0 = jamais ; jamais hors du menu des tables (fiche, aide, message, partie)', () => {
  const never = attract(0);
  never.mode.allow(true);
  never.timers.advance(24 * 3600_000);
  assert.deepEqual(never.events, []);
  assert.equal(never.timers.pending(), 0);

  const { timers, events, mode } = attract(60_000);
  mode.allow(true);
  timers.advance(30_000);
  mode.allow(false); // la fiche s'ouvre
  timers.advance(10 * 60_000);
  assert.deepEqual(events, []);
  mode.allow(true); // retour au menu : le compte repart de zéro
  timers.advance(59_000);
  assert.deepEqual(events, []);
  timers.advance(1000);
  assert.deepEqual(events, ['entrée']);
  // Une partie lancée (ou un message) pendant l'attente l'arrête.
  mode.allow(false);
  assert.equal(mode.active, false);
  timers.advance(60_000);
  assert.deepEqual(events, ['entrée']);
});

test('attente : délai changé dans les réglages, pris en compte aussitôt', () => {
  const { timers, events, mode, setDelay } = attract(600_000);
  mode.allow(true);
  timers.advance(100_000);
  setDelay(120_000);
  mode.reschedule();
  timers.advance(20_000);
  assert.deepEqual(events, ['entrée'], 'déjà 120 s sans bouton');
  mode.activity();
  setDelay(0);
  mode.reschedule();
  timers.advance(3600_000);
  assert.deepEqual(events, ['entrée']);
  mode.dispose();
  assert.equal(timers.pending(), 0);
});

test('tirage : jamais la table choisie ni les dernières montrées, toutes finissent par passer', () => {
  assert.equal(pickAttractTable(1, [0]), 0);
  assert.equal(pickAttractTable(0, []), 0);
  // Deux tables : l'autre.
  for (let k = 0; k < 20; k++) assert.equal(pickAttractTable(2, [0], Math.random), 1);
  // Toutes récentes : seule la dernière montrée est évitée.
  for (let k = 0; k < 20; k++) assert.notEqual(pickAttractTable(3, [0, 1, 2], Math.random), 2);
  // Hasard rejoué : bornes du tirage.
  assert.equal(pickAttractTable(10, [], () => 0), 0);
  assert.equal(pickAttractTable(10, [], () => 0.999999), 9);
  assert.equal(pickAttractTable(10, [9], () => 0.999999), 8);
  // Sur une longue attente, avec la mémoire d'un tiers des tables, chacune passe, sans répétition immédiate.
  const count = 9;
  const seen = new Set<number>();
  const recent = [4];
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 200; k++) {
    const pick = pickAttractTable(count, recent, random);
    assert.ok(!recent.includes(pick), `tirage ${k} : ${pick} déjà parmi ${recent}`);
    seen.add(pick);
    recent.push(pick);
    while (recent.length > attractMemory(count)) recent.shift();
  }
  assert.equal(seen.size, count);
  assert.equal(attractMemory(2), 1);
  assert.equal(attractMemory(30), 10);
});

// ---------------------------------------------------------------------------
// Branchements du rendu

test('rendu : son du menu chargé par les fenêtres du menu', () => {
  const html = fs.readFileSync(path.join(APP, 'renderer', 'frontend.html'), 'utf8');
  const at = (name: string) => html.indexOf(name);
  assert.ok(at('menu-audio.js') > 0 && at('menu-audio.js') < at('frontend.js'), 'menu-audio.js chargé avant frontend.js');
  const frontend = frontendSource();
  // La musique démarre sans geste du joueur : les boutons passent par le processus principal.
  assert.match(frontend, /autoplayPolicy: 'no-user-gesture-required'/);
  // Nom des sorties audio et setSinkId : permissions « media » et « speaker-selection ».
  assert.match(frontend, /setPermissionCheckHandler\(.*speaker-selection/);
  const audio = fs.readFileSync(path.join(APP, 'renderer', 'menu-audio.js'), 'utf8');
  assert.match(audio, /setSinkId/);
});

test('un seul son : la musique du menu se tait pendant l’écoute d’une carte (propositions, sons de la table)', () => {
  const frontend = frontendSource();
  // Le plan sonore ne prend la table de l'écran que si celui-ci ne fait rien écouter.
  assert.match(frontend, /const table = state\.phase === 'library' && library\.previewsSound\(\) \? undefined : screensSubject\(\);/);
  const library = fs.readFileSync(path.join(APP, 'src', 'library.ts'), 'utf8');
  // Relevé à chaque vue, avant que soundView() ne le lise (viewFor : library puis sound).
  assert.match(library, /soundPreview = playsSoundPreview\(built\.media\);/);
  const medias = fs.readFileSync(path.join(APP, 'src', 'library-medias.ts'), 'utf8');
  assert.match(medias, /c\.action !== undefined && c\.thumb\.kind === 'audio' && !!c\.thumb\.url/);
  // Le rendu joue le son de la carte choisie, celle qui a une action (library.js).
  const renderer = fs.readFileSync(path.join(APP, 'renderer', 'library.js'), 'utf8');
  assert.match(renderer, /renderThumb\(c\.thumb, c\.action === cursor\)/);
  const order = frontend.indexOf("library: state.phase === 'library' && !protectedLibrary() ? library.view() : undefined");
  assert.ok(order > 0 && order < frontend.indexOf("sound: role === 'playfield' ? soundView() : undefined"), 'vue de la bibliothèque construite avant le son');
});

test('partie simulée : hors écran seulement ; à l’écran, VPX ; hors écran sans elle, la partie reste refusée', () => {
  const frontend = frontendSource();
  assert.match(frontend, /const simulated = OFFSCREEN \? process\.env\.CYBERPINBALL_PARTIE_SIMULEE : undefined;/);
  assert.match(frontend, /simulated === undefined \? refuseOffscreen\(t\('Lancer une partie de VPX'\)\)/);
  // Le fond de partie n'arrive qu'avec la fenêtre de jeu : au chargement, les écrans gardent les médias du jeu.
  assert.match(frontend, /playing && state\.phase === 'playing'/);
  const renderer = fs.readFileSync(path.join(APP, 'renderer', 'frontend.js'), 'utf8');
  assert.match(renderer, /if \(s\.game\) return renderGame\(s\);/);
});

test('feuilles du menu : une classe n’est définie que dans une feuille (sauf états partagés)', () => {
  // frontend.html charge frontend.css, library.css et fallback.css ensemble : une même classe
  // définie dans deux feuilles se mélange en silence (.keys-grid du clavier à l'écran, vu au
  // chargement d'une table). Seuls les états (current, selected, mouse) sont partagés, et
  // frontend.css peut ajuster un composant de fallback.js dans son conteneur (cp-*).
  const classes = (name: string) => {
    const css = fs.readFileSync(path.join(APP, 'renderer', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const found = new Set<string>();
    for (const [, selector] of css.matchAll(/([^{}]+)\{/g)) {
      if (selector!.trim().startsWith('@')) continue;
      for (const [, c] of selector!.matchAll(/\.([A-Za-z_][\w-]*)/g)) found.add(c!);
    }
    return found;
  };
  const html = fs.readFileSync(path.join(APP, 'renderer', 'frontend.html'), 'utf8');
  const sheets = [...html.matchAll(/href="([\w-]+\.css)"/g)].map((m) => m[1]!);
  // theme.css (jetons du design system, police) est chargée avant les autres par chaque page ;
  // intro.css habille les animations d'ouverture (intro.js), des composants cp-* comme fallback.css ;
  // guide.css, l'écran du guide du jeu (guide.js), ses classes gd-* ; jukebox.css, les écrans du Juke-box (jukebox.js), ses classes jb-*.
  // schema-manettes.css, le schéma des manettes du casque (schema-manettes.js), ses classes schema-*, partagé avec la page de l'image de la pause.
  // niveau.css, la carte du joueur, la pastille des badges et le moment d'un badge (niveau.js), ses classes player-card*, badges-pill*, lm-*.
  // hub.css, l'écran à onglets et à cartes (hub.js), ses classes hub-* ; arena.css, l'affiche de l'Arène (arena.js), ses classes ar-*.
  // scores.css, le panorama et l'échelle des scores de l'Arène (scores.js), ses classes sc-*.
  // applications.css, la grille et la fiche des Applications (applications.js), ses classes ap-*.
  // jeux.css, les écrans des Jeux (jeux.js), ses classes jx-* ; l'en-tête et les commandes viennent d'applications.css.
  // fond-fulldmd.css, le fond généré du FullDMD (fond-fulldmd.js), ses classes fond-fulldmd-*.
  // root-access-ecran.css, la carte du fronton pendant Root Access (root-access-ecran.js), ses classes ra-*.
  // parental-pin.css, la saisie du code du contrôle parental (parental-pin.js), ses classes parental-pin-*.
  // profils.css, « Qui joue ? » (profils.js), ses classes who-*.
  // pending-action.css, l'indicateur d'action validée en cours (pending-action.js), ses classes cp-spin, cp-target et cp-chip.
  // rules-page.css, une page de règles (rules-page.js), partagée avec le menu en partie, ses classes rule-* et help-*.
  // didacticiel.css, la carte d'un geste caché (didacticiel.js), partagée avec celle de la partie, ses classes ls-*.
  // wheel-quick.css, les réglages rapides de la roue (wheel-quick.js), ses classes wq-*.
  assert.deepEqual(sheets.sort(), ['applications.css', 'arena.css', 'community.css', 'didacticiel.css', 'fallback.css', 'fond-fulldmd.css', 'frontend.css', 'guide.css', 'hub.css', 'intro.css', 'jeux.css', 'jukebox.css', 'library.css', 'niveau.css', 'parental-pin.css', 'pending-action.css', 'profils.css', 'root-access-ecran.css', 'rules-page.css', 'schema-manettes.css', 'scores-roue.css', 'scores.css', 'table-surprise.css', 'theme.css', 'wheel-quick.css']);
  // Avec eux, les modes de la page posés sur <html> (borne ou bureau), que chaque feuille peut viser.
  const shared = new Set(['current', 'selected', 'mouse', 'menu-desktop', 'menu-cab']);
  const seen = new Map<string, string>();
  const clashes: string[] = [];
  for (const sheet of sheets) {
    for (const c of classes(sheet)) {
      const other = seen.get(c);
      if (other && !shared.has(c) && !(c.startsWith('cp-') && [other, sheet].includes('fallback.css'))) clashes.push(`.${c} : ${other} et ${sheet}`);
      seen.set(c, other ?? sheet);
    }
  }
  assert.deepEqual(clashes, []);
  // Une classe d'état posée sur <html> par le rendu (in-game, attract-mode…) n'est jamais aussi
  // celle d'un composant : <html> prendrait sa mise en page (mode attente devenu invisible).
  const renderer = ['frontend.js', 'media.js', 'menu-audio.js', 'library.js'].map((f) => fs.readFileSync(path.join(APP, 'renderer', f), 'utf8')).join('\n');
  const states = [...renderer.matchAll(/documentElement\.classList\.(?:toggle|add)\('([\w-]+)'/g)].map((m) => m[1]!);
  assert.ok(states.includes('attract-mode') && states.includes('in-game'));
  const misused: string[] = [];
  for (const sheet of sheets) {
    const css = fs.readFileSync(path.join(APP, 'renderer', sheet), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const state of states) {
      for (const m of css.matchAll(new RegExp(`\\.${state}(?![\\w-])`, 'g'))) {
        if (!/html(:not\()?$/.test(css.slice(Math.max(0, m.index! - 10), m.index))) misused.push(`${sheet} : .${state} hors de html.${state}`);
      }
    }
    for (const state of states) if (new RegExp(`['"\`]${state}['"\`]`).test(renderer.replace(/documentElement\.classList\.\w+\('[\w-]+'/g, ''))) misused.push(`rendu : '${state}' aussi utilisé comme classe d'élément`);
  }
  assert.deepEqual([...new Set(misused)], []);
});

test('niveau.css ne vise que des classes que le rendu pose : aucune règle morte', () => {
  // `.lm-secret.play` au lieu de `.lm-secret.lm-play` : la règle ne s'appliquait jamais et
  // l'apparition des badges secrets se jouait comme les autres (18/11/2026). Chaque classe de la
  // feuille doit figurer dans une chaîne de niveau.js, frontend.js ou frontend.html.
  const code = ['niveau.js', 'frontend.js', 'frontend.html'].map((f) => fs.readFileSync(path.join(APP, 'renderer', f), 'utf8')).join('\n');
  const tokens = new Set<string>();
  for (const [s] of code.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g)) for (const t of s.slice(1, -1).split(/[^\w-]+/)) tokens.add(t);
  const css = fs.readFileSync(path.join(APP, 'renderer', 'niveau.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const classes = new Set<string>();
  for (const [, selector] of css.matchAll(/([^{}]+)\{/g)) {
    if (selector!.trim().startsWith('@')) continue;
    for (const [, c] of selector!.matchAll(/\.([A-Za-z_][\w-]*)/g)) classes.add(c!);
  }
  assert.ok(classes.has('lm-secret') && classes.has('lm-play'));
  // États communs à toutes les feuilles (voir le test précédent), posés ailleurs.
  const shared = new Set(['current', 'selected', 'mouse']);
  assert.deepEqual([...classes].filter((c) => !tokens.has(c) && !shared.has(c)), []);
});

test('essais hors écran : toute fenêtre de l’application est muette', () => {
  const offscreen = fs.readFileSync(path.join(APP, 'src', 'offscreen.ts'), 'utf8');
  const create = offscreen.slice(offscreen.indexOf('export function createWindow'), offscreen.indexOf('function keepOffscreen'));
  assert.match(create, /setAudioMuted\(true\)/);
  // Le rendu ne rétablit jamais le son de la fenêtre. Seule exception : le retour du mode bureau,
  // qui ne le rend qu'aux pages qu'il a lui-même coupées (une fenêtre hors écran, muette dès sa
  // création, n'en est jamais : mode-bureau.test.ts).
  for (const dir of [path.join(APP, 'src'), path.join(APP, 'renderer')]) {
    for (const name of fs.readdirSync(dir).filter((f) => /\.(ts|js)$/.test(f))) {
      const source = fs.readFileSync(path.join(dir, name), 'utf8');
      if (name === 'desktop-mode.ts') {
        assert.deepEqual([...source.matchAll(/.*setAudioMuted\(false\).*/g)].map((m) => m[0].trim()), ['for (const contents of this.muted) if (!contents.isDestroyed()) contents.setAudioMuted(false);'], name);
        assert.match(source, /if \(!this\.on \|\| contents\.isDestroyed\(\) \|\| contents\.isAudioMuted\(\)\) return false;/, 'le mode bureau ne prend pas en charge une page déjà muette');
        continue;
      }
      assert.doesNotMatch(source, /setAudioMuted\(false\)/, name);
    }
  }
});

// Retour du 19/11/2026 sur la borne : le passage de niveau se perdait sous la musique de la table.
test('moment d’un badge ou d’un niveau : la musique de la table se tait sans perdre sa place, la vidéo aussi', () => {
  const music = { url: 'file:///Audio/table.mp3', volume: 0.8 };
  // Même piste à volume nul : le rendu baisse en fondu et reprend où elle en était (menu-audio.js).
  assert.deepEqual(hushForMoment({ music, video: 0 }), { music: { url: music.url, volume: 0 }, video: 0 });
  assert.deepEqual(hushForMoment({ video: 0.4 }), { video: 0 });
  assert.equal(music.volume, 0.8, 'le plan d’origine reste intact');
  // Branché dans l'état du plateau : soundView passe par le moment.
  const src = fs.readFileSync(path.join(APP, 'src', 'frontend.ts'), 'utf8');
  assert.match(src, /levelMomentShowing\(\) \? hushForMoment\(plan\) : plan/);
});
// PinCab, 19/12/2026 : pendant une partie de Future Pinball, l'écran du DMD que le jeu ne remplit pas montrait le repli de la
// roue (titre, constructeur, année) par-dessus rien. Il reste noir ; un vrai média de la table, ou un écran que le jeu
// occupe, ne change pas.
test('DMD d\u2019une partie de Future Pinball que le jeu ne remplit pas : noir, jamais le repli de la roue', () => {
  const free = { emulator: 'futurepinball', occupied: false, mediaUrl: undefined };
  assert.equal(blankGameDmd('dmd', free), true);
  assert.equal(blankGameDmd('dmd', { ...free, occupied: true }), false, 'dmdext ou un PuP-Pack l\u2019occupe');
  assert.equal(blankGameDmd('dmd', { ...free, mediaUrl: 'cp-media://dmd.mp4' }), false, 'un vrai média de la table');
  assert.equal(blankGameDmd('backglass', free), false);
  assert.equal(blankGameDmd('dmd', { ...free, emulator: 'vpx' }), false, 'les autres jeux gardent leur repli');
  assert.deepEqual(momentScreen('game', 'dmd', { game: 'animated', blank: true }), { media: 'role', play: 'off' });
  assert.deepEqual(momentScreen('game', 'dmd', { game: 'animated', blank: false }), { media: 'role', play: 'animated' });
  assert.deepEqual(momentScreen('browse', 'dmd', { game: 'animated', blank: true }), { media: 'role', play: 'animated' }, 'seulement en partie');
  const frontend = fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'src', 'frontend.ts'), 'utf8');
  assert.match(frontend, /blank: backboxCutRoles\.has\(r\) \|\| blankGameDmd\(r, \{ emulator: playing\?\.emulator \?\? '', occupied: occupied\.has\(r\)/);
  assert.match(frontend, /blankGameDmd\(r, \{ emulator: [^\n]*?, stern: Boolean\(sternGame\), grille: frontGrille\.shown\(\) \}/, 'la table UnSpike et la grille sont transmises');
});

test('partie : table UnSpike, la zone du DMD ne montre jamais le repli autour de l\u2019image du jeu Stern (PinCab, 22/12/2026)', () => {
  const stern = { emulator: 'vpx', occupied: false, mediaUrl: undefined, stern: true };
  assert.equal(blankGameDmd('dmd', stern), true, 'sans média : rien, pas de rectangle noir au titre');
  assert.equal(blankGameDmd('dmd', { ...stern, grille: true, mediaUrl: 'cp-media://dmd.mp4' }), true, 'sur la grille : le panneau autour de l\u2019image, même avec un média');
  assert.equal(blankGameDmd('dmd', { ...stern, mediaUrl: 'cp-media://dmd.mp4' }), false, 'hors grille : le média de la table reste');
  assert.equal(blankGameDmd('dmd', { ...stern, grille: true, occupied: true }), false, 'un écran occupé suit sa propre règle');
  assert.equal(blankGameDmd('backglass', { ...stern, grille: true }), false);
});
