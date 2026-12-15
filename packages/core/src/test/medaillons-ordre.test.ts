// Ordre des médaillons de la roue (demande du 05/12/2026) : Menu système › Tables › Roue ›
// « Médaillons de la roue » (app/src/wheel-medallions-menu.ts, logique wheelmedallions.ts). Valider
// prend un médaillon, les flippers le déplacent (sous le dernier affiché, il passe dans les masqués),
// Valider le pose, Retour remet tout comme avant. La roue et le téléphone suivent cet ordre.

import assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { DEFAULT_MENU_MEDIA_SETTINGS, normalizeMenuMediaSettings, type MenuMediaSettings } from '../mediaview';
import type { Medallion } from '../jukebox-screens';
import { DEFAULT_MEDALLION_ORDER, MEDALLION_SETTING, medallionShelves, moveMedallion, normalizeMedallionOrder } from '../wheelmedallions';
import { frontendSource } from './frontend-source';

const S = DEFAULT_MENU_MEDIA_SETTINGS;
const ALL: Medallion[] = ['jukebox', 'catalogue', 'applications', 'games', 'community', 'arena', 'collections'];

const apply = (s: MenuMediaSettings, medallion: Medallion, delta: -1 | 1): MenuMediaSettings => ({ ...s, ...(moveMedallion(s, medallion, delta) as Partial<MenuMediaSettings> | undefined) });

test('ordre par défaut : celui d’arrivée des médaillons ; une borne d’avant ce réglage ne voit rien bouger', () => {
  assert.deepEqual([...DEFAULT_MEDALLION_ORDER], ALL);
  assert.deepEqual(Object.keys(MEDALLION_SETTING), ALL, 'chaque médaillon a son réglage « affiché »');
  assert.deepEqual(S.medallionOrder, ALL);
  assert.deepEqual(normalizeMenuMediaSettings({}).medallionOrder, ALL);
});

test('Catalogue : par défaut juste après le Juke-box ; l’ordre des versions .120 à .125 n’est pas un choix du joueur, un ordre rangé l’est', () => {
  assert.deepEqual(DEFAULT_MEDALLION_ORDER.slice(0, 2), ['jukebox', 'catalogue'], 'collé au Juke-box');
  const ancien = ['jukebox', 'applications', 'games', 'community', 'arena', 'catalogue', 'collections'];
  assert.deepEqual(normalizeMenuMediaSettings({ medallionOrder: ancien }).medallionOrder, ALL, 'l’ancien ordre par défaut migre');
  assert.equal(normalizeMenuMediaSettings({ medallionOrder: ancien }).medallionOrderVersion, 2);
  assert.deepEqual(normalizeMenuMediaSettings({ medallionOrder: ancien, medallionOrderVersion: 2 }).medallionOrder, ancien, 'le même ordre, choisi depuis : il reste');
  assert.deepEqual(normalizeMedallionOrder(['jukebox', 'applications', 'games', 'community', 'arena', 'collections']), ALL, 'borne d’avant le Catalogue');
  const choisi = ['collections', 'jukebox', 'applications', 'games', 'community', 'arena', 'catalogue'];
  assert.deepEqual(normalizeMedallionOrder(choisi), choisi, 'un ordre rangé par le joueur reste');
});

test('ordre lu d’un fichier : gardé, sans inconnu ni doublon ; un absent reprend sa place', () => {
  const reversed = [...ALL].reverse();
  assert.deepEqual(normalizeMenuMediaSettings({ medallionOrder: reversed }).medallionOrder, reversed);
  assert.deepEqual(normalizeMedallionOrder(['arena', 'arena', 'billard', 3, ...ALL]), ['arena', 'jukebox', 'catalogue', 'applications', 'games', 'community', 'collections']);
  assert.deepEqual(normalizeMedallionOrder('collections'), ALL);
  // « Jeux » absent (borne d'avant lui) : après les Applications, où qu'elles soient.
  assert.deepEqual(normalizeMedallionOrder(['collections', 'applications', 'jukebox', 'community', 'arena']), ['collections', 'applications', 'games', 'jukebox', 'catalogue', 'community', 'arena']);
  assert.deepEqual(normalizeMedallionOrder(['collections']), ALL);
});

test('déplacer : une place à la fois ; sous le dernier affiché, masqué ; depuis les masqués, de retour à la fin', () => {
  // Le Catalogue n'est affiché que sur un PC invité : ici, masqué, comme sur la plupart des bornes.
  let s: MenuMediaSettings = { ...S, catalogue: false };
  assert.equal(moveMedallion(s, 'jukebox', -1), undefined, 'déjà en tête');
  s = apply(s, 'collections', -1);
  assert.deepEqual(medallionShelves(s).shown, ['jukebox', 'applications', 'games', 'community', 'collections', 'arena']);
  s = apply(s, 'arena', 1);
  assert.equal(s.arena, false, 'sous le dernier affiché : masqué');
  assert.deepEqual(medallionShelves(s).hidden, ['arena', 'catalogue']);
  assert.equal(moveMedallion(s, 'arena', 1), undefined, 'déjà masqué');
  // Un masqué ne bloque pas la descente des autres : « Communauté » passe après « Collections ».
  s = apply(s, 'community', 1);
  assert.deepEqual(medallionShelves(s).shown, ['jukebox', 'applications', 'games', 'collections', 'community']);
  s = apply(s, 'arena', -1);
  assert.equal(s.arena, true);
  assert.deepEqual(medallionShelves(s).shown, ['jukebox', 'applications', 'games', 'collections', 'community', 'arena']);
});

test('déplacer : chaque médaillon peut aller à chaque place et être masqué, sans en perdre aucun', () => {
  for (const m of ALL) {
    let s: MenuMediaSettings = { ...S };
    for (let i = 0; i < ALL.length; i++) s = apply(s, m, -1);
    assert.equal(medallionShelves(s).shown[0], m);
    for (let i = 0; i < ALL.length; i++) {
      s = apply(s, m, 1);
      assert.deepEqual([...s.medallionOrder].sort(), [...ALL].sort(), m);
    }
    assert.deepEqual(medallionShelves(s).hidden, [m]);
    assert.equal(s[MEDALLION_SETTING[m]], false);
  }
});

interface Built {
  heading: string;
  subheading?: string;
  sections: { title?: string; rows: { text: string; detail?: string; aside?: string; current?: boolean; action?: number }[] }[];
  actions: { label: string; detail?: string; tone?: string; key?: string; run: () => void }[];
  back: () => void;
  keys?: (input: { type: string; code: string }) => boolean;
}

function screen(initial: Partial<MenuMediaSettings> = {}, blocked: (m: Medallion) => string | undefined = () => undefined) {
  const { createWheelMedallionsMenu } = require(path.join(REPO_ROOT, 'app', 'dist', 'wheel-medallions-menu.js')) as {
    createWheelMedallionsMenu(host: unknown): { open(back: () => void, at?: number): void };
  };
  let settings: MenuMediaSettings = { ...S, ...initial };
  let build: () => Built = () => assert.fail('rien d’ouvert');
  let cursor = 0;
  let left = 0;
  createWheelMedallionsMenu({
    openCustom: (b: () => Built, at = 0) => {
      build = b;
      cursor = at;
    },
    settings: () => settings,
    save: (next: MenuMediaSettings) => (settings = next),
    keys: () => ({ previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Enter'] }),
    blocked,
  }).open(() => left++);
  const page = () => build();
  const rows = (i: number) => page().sections[i]!.rows.map((r) => r.text);
  const press = (label: string) => {
    const action = page().actions.find((a) => a.label === label);
    assert.ok(action, `${label} parmi ${page().actions.map((a) => a.label).join(', ')}`);
    action.run();
  };
  const key = (code: string) => page().keys!({ type: 'keyDown', code });
  return { page, rows, press, key, settings: () => settings, cursor: () => cursor, left: () => left };
}

test('écran : les affichés dans l’ordre de la roue, puis les masqués ; une action par médaillon, plus Retour', () => {
  const s = screen({ games: false });
  assert.equal(s.page().heading, 'Médaillons de la roue');
  assert.deepEqual(s.rows(0), ['Juke-box', 'Catalogue', 'Applications', 'Communauté', 'Arène', 'Collections']);
  assert.deepEqual(s.page().sections[0]!.rows.map((r) => r.aside), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(s.rows(1), ['Jeux']);
  assert.deepEqual(s.page().actions.map((a) => a.label), ['Juke-box', 'Catalogue', 'Applications', 'Communauté', 'Arène', 'Collections', 'Jeux', 'Retour']);
  // Chaque ligne valide l'action de son médaillon.
  for (const row of s.page().sections.flatMap((x) => x.rows)) assert.equal(s.page().actions[row.action!]!.label, row.text);
  s.press('Retour');
  assert.equal(s.left(), 1);
});

test('écran : Valider prend, les flippers déplacent, Valider pose, le curseur reste sur le médaillon', () => {
  const s = screen();
  s.press('Arène');
  assert.equal(s.page().subheading, 'Arène');
  assert.equal(s.page().sections[0]!.rows.find((r) => r.current)?.text, 'Arène');
  for (let i = 0; i < 7; i++) assert.equal(s.key('ShiftLeft'), true);
  assert.deepEqual(s.rows(0)[0], 'Arène', 'appliqué à la roue à chaque appui');
  assert.deepEqual(s.settings().medallionOrder, ['arena', 'jukebox', 'catalogue', 'applications', 'games', 'community', 'collections']);
  assert.equal(s.page().actions[0]!.detail, 'Déjà en tête');
  s.key('ShiftRight');
  assert.equal(s.key('Enter'), true);
  assert.equal(s.page().heading, 'Médaillons de la roue');
  assert.deepEqual(s.rows(0).slice(0, 2), ['Juke-box', 'Arène']);
  assert.equal(s.page().actions[s.cursor()]!.label, 'Arène');
});

test('écran : sous le dernier, masqué ; remis par le même chemin ; Retour annule la prise', () => {
  const s = screen();
  s.press('Collections');
  s.press('Masquer');
  assert.equal(s.settings().collectionsMedallion, false);
  assert.deepEqual(s.rows(1), ['Collections']);
  assert.equal(s.page().actions[0]!.label, 'Remettre sur la roue');
  assert.equal(s.page().actions[1]!.detail, 'Déjà masqué');
  s.press('Poser ici');
  assert.equal(s.page().actions[s.cursor()]!.label, 'Collections');

  s.press('Collections');
  s.press('Remettre sur la roue');
  s.press('Monter');
  assert.equal(s.settings().collectionsMedallion, true);
  s.page().back();
  assert.equal(s.settings().collectionsMedallion, false, 'annulé : de nouveau masqué');
  assert.deepEqual(s.settings().medallionOrder, ALL);
  assert.equal(s.page().heading, 'Médaillons de la roue');
});

test('écran : tout masqué reste lisible, et un médaillon retiré pour un moment dit pourquoi', () => {
  const none = Object.fromEntries(Object.values(MEDALLION_SETTING).map((k) => [k, false])) as Partial<MenuMediaSettings>;
  assert.deepEqual(screen(none).rows(0), ['Aucun médaillon : la roue ne montre que les tables']);
  const local = screen({}, (m) => (m === 'arena' ? 'Retiré par « Jouer en local »' : undefined));
  assert.equal(local.page().sections[0]!.rows.find((r) => r.text === 'Arène')?.detail, 'Retiré par « Jouer en local »');
});

test('front-end : la roue et le téléphone suivent l’ordre choisi', () => {
  const front = frontendSource();
  assert.match(front, /return mediaSettings\.medallionOrder\.filter\(\(m\) => shown\[m\]\(\) \|\| leadShutFeature\(m\)\);/);
  assert.match(front, /for \(const medallion of leads\) items\.push\(medallionItems\[medallion\]\(\)\);/);
});
