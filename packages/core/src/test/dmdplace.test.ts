import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  DMD_PLACES_FILE,
  dmdIniUpdate,
  dmdMenuAction,
  dmdMenuDirty,
  dmdMenuFrame,
  dmdMenuKey,
  dmdMenuKeyNames,
  dmdMenuPanel,
  dmdParkedRect,
  dmdPlaceOf,
  dmdPlaceSettings,
  dmdSpotOfRect,
  dmdSpotRect,
  dmdWindowHidden,
  markDmdSaved,
  readDmdPlaces,
  saveDmdPlaces,
  startDmdMenu,
  withDmdPlace,
  writtenKey,
  type DmdMenuHost,
  type DmdPlace,
} from '../dmdplace';
import { IniDocument } from '../ini';
import { zoneRect } from '../zones';
import { devPcDisplays } from './fixtures';
import { REPO_ROOT } from './i18n-scan';
import { frontendSource } from './frontend-source';

// Écrans du PC de développement : S22E450 à gauche (-1920), l'écran intégré (0), PLX2283HSU à droite (1920).
const displays = devPcDisplays();

function host(over: Partial<DmdMenuHost> = {}): DmdMenuHost {
  return {
    screens: [displays[1]!, displays[0]!, displays[3]!].map((d, i) => ({ fingerprint: `fp${i}`, label: `${i + 1} · ${d.friendlyName || 'intégré'}`, bounds: d.bounds })),
    keys: { previous: ['ShiftLeft'], next: ['ShiftRight'], confirm: ['Digit1'], exit: ['Escape'], up: ['ControlLeft'], down: ['ControlRight'] },
    table: 'Medieval Madness',
    configuration: 'Borne',
    ownPlace: false,
    live: true,
    ...over,
  };
}

const press = (h: DmdMenuHost, s: ReturnType<typeof startDmdMenu>, code: string, times = 1, isAutoRepeat = false) => {
  let out: ReturnType<typeof dmdMenuKey> = 'handled';
  for (let i = 0; i < times; i++) out = dmdMenuKey(h, s, { code, isAutoRepeat });
  return out;
};

const PAGES = ['main', 'dmd', 'sound', 'debug'] as const;

/** Rang d'une ligne du menu, par son libellé (cherchée sur toutes les pages) : ajouter une ligne ne décale pas les tests. */
const itemOf = (h: DmdMenuHost, label: string): number => {
  for (const page of PAGES) {
    const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
    s.page = page;
    const line = dmdMenuPanel(h, s, (c) => c[0]!).sections.flatMap((x) => x.items).find((l) => l.label === label);
    if (line) return line.index;
  }
  return assert.fail(`ligne « ${label} » au menu`);
};

/** Menu ouvert sur une page (sous-menu), le curseur sur sa première ligne. */
const startOn = (h: DmdMenuHost, page: (typeof PAGES)[number]) => {
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  s.page = page;
  s.item = dmdMenuPanel(h, s, (c) => c[0]!).sections.flatMap((x) => x.items)[0]!.index;
  return s;
};

/** Une bande 4:1 de 512 × 128 en 704, 476 sur l'écran 1920 × 1080. */
const band = { x: 704 / 1920, y: 476 / 1080, width: 512 / 1920, height: 128 / 1080, aspect: 4 };

test('places du DMD : par configuration puis par table, gardées dans positions-dmd.json', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmdplace-'));
  assert.deepEqual(readDmdPlaces(dir), { version: 1, places: {} }, 'fichier absent : aucune place');
  const place: DmdPlace = { screen: 'fp1', zone: band, at: '2026-11-01T10:00:00.000Z' };
  let file = withDmdPlace(readDmdPlaces(dir), 'borne', 'mm', place);
  file = withDmdPlace(file, 'poste', 'mm', { ...place, hidden: true });
  saveDmdPlaces(dir, file);
  const back = readDmdPlaces(dir);
  assert.deepEqual(dmdPlaceOf(back, 'borne', 'mm'), place);
  assert.equal(dmdPlaceOf(back, 'poste', 'mm')?.hidden, true, 'une autre configuration a sa propre place');
  assert.equal(dmdPlaceOf(back, 'borne', 'afm'), undefined, 'une autre table suit la position générale');
  // Retirée : la configuration vide disparaît.
  assert.deepEqual(withDmdPlace(back, 'poste', 'mm', undefined).places.poste, undefined);
  // Une place abîmée est ignorée, les autres restent.
  fs.writeFileSync(path.join(dir, DMD_PLACES_FILE), JSON.stringify({ version: 1, places: { borne: { mm: place, x: { screen: 'fp1', zone: { x: 0, y: 0, width: 0, height: 1 } } } } }));
  assert.deepEqual(Object.keys(readDmdPlaces(dir).places.borne!), ['mm']);
  fs.writeFileSync(path.join(dir, DMD_PLACES_FILE), '{');
  assert.deepEqual(readDmdPlaces(dir).places, {});
});

test('[ScoreView] de la table : une fenêtre à sa place, seuls les points du DMD, ou masquée', () => {
  const place: DmdPlace = { screen: 'fp1', zone: band, at: '' };
  const keys = dmdPlaceSettings(place, displays[0]!, 'name-position');
  assert.deepEqual(keys, {
    ScoreViewOutput: '1',
    ScoreViewDisplay: 'S22E450 [-1920, 0]',
    ScoreViewFullScreen: '0',
    ScoreViewWndX: '704',
    ScoreViewWndY: '476',
    ScoreViewWidth: '512',
    ScoreViewHeight: '128',
  });
  assert.equal(dmdPlaceSettings(place, displays[0]!, 'name').ScoreViewDisplay, 'S22E450');
});

test('DMD masqué : VPX ouvre quand même sa fenêtre, à sa place, pour la réafficher en partie', () => {
  // Avec Output = 0, VPX n'ouvre aucune fenêtre : « DMD : affiché » en partie ne montrait rien
  // jusqu'au redémarrage de la table (13/11/2026).
  const keys = dmdPlaceSettings({ screen: 'fp1', zone: band, hidden: true, at: '' }, displays[0]!, 'name');
  assert.equal(keys.ScoreViewOutput, '1', 'jamais 0 : la fenêtre doit exister');
  assert.equal(keys.ScoreViewFullScreen, '0');
  // À sa vraie taille : ScoreView choisit sa mise en page sur la fenêtre à son premier rendu.
  assert.deepEqual([keys.ScoreViewWndX, keys.ScoreViewWndY, keys.ScoreViewWidth, keys.ScoreViewHeight], ['704', '476', '512', '128']);
  // Aucune place, masquée ou non, n'éteint la fenêtre.
  for (const hidden of [false, true]) for (const zone of [band, { x: 0, y: 0, width: 1, height: 1 }]) assert.equal(dmdPlaceSettings({ screen: 'fp1', zone, hidden, at: '' }, displays[0]!, 'name').ScoreViewOutput, '1');
  // Un .ini écrit par une version d'avant (Output = 0) est réécrit à la partie suivante.
  const old = { ...keys, ScoreViewOutput: '0' };
  const update = dmdIniUpdate(['[ScoreView]', ...Object.entries(old).map(([k, v]) => `${k} = ${v}`), ''].join('\n'), keys, old);
  assert.equal(IniDocument.parse(update.content!).get('ScoreView', 'ScoreViewOutput'), '1');
});

test('DMD masqué en partie : fenêtre rangée hors de tout écran, jamais cachée (VPX la remontrerait)', () => {
  const desk = displays.map((d) => d.bounds);
  const parked = dmdParkedRect(desk, { width: 512, height: 128 });
  assert.deepEqual([parked.width, parked.height], [512, 128], 'à sa taille : la réafficher ne la redimensionne pas');
  assert.ok(dmdWindowHidden(desk, parked), 'sur aucun écran');
  assert.equal(dmdSpotOfRect(host().screens, parked), undefined, 'aucune place lue sur une fenêtre rangée');
  // Une vraie place, même au bord d'un écran, n'est pas masquée.
  assert.ok(!dmdWindowHidden(desk, dmdSpotRect(host(), { screen: 0, zone: band, hidden: false })));
  assert.ok(!dmdWindowHidden(desk, dmdSpotRect(host(), { screen: 0, zone: { x: 0, y: 0.9, width: 1, height: 0.1 }, hidden: false })));
  // Un écran à gauche de tout (coordonnées négatives) : rangée encore plus à gauche.
  assert.ok(dmdParkedRect([{ x: -3840, y: -200, width: 3840, height: 2160 }, ...desk], { width: 1, height: 1 }).x < -3840);
});

test('cadre du DMD : un aperçu quand VPX n’a pas de fenêtre pour le DMD dans cette partie', () => {
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  assert.equal(dmdMenuFrame(host(), s, 0)?.preview, false, 'le vrai DMD est sous le cadre');
  const none = host({ live: 'pas de fenêtre' });
  s.page = 'dmd';
  assert.equal(dmdMenuFrame(none, s, 0)?.preview, true);
  s.spot.hidden = true;
  assert.equal(dmdMenuFrame(none, s, 0)?.preview, false, 'masqué : pas d’aperçu');
});

test('cadre du DMD : sans DMD dans la partie, jamais dessiné hors de sa page, où il est expliqué', () => {
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  const none = host({ live: 'pas de fenêtre' });
  for (const page of ['main', 'sound', 'debug', 'dmd'] as const) {
    s.page = page;
    const explained = dmdMenuPanel(none, s, dmdMenuKeyNames(none.keys)).live !== undefined;
    assert.equal(Boolean(dmdMenuFrame(none, s, 0)), explained, `${page} : le cadre et son explication vont ensemble`);
    assert.equal(explained, page === 'dmd', page);
    assert.ok(dmdMenuFrame(host(), s, 0), `${page} : le vrai DMD garde son cadre`);
  }
  // Quitter sans avoir enregistré : la question porte sur la place, qui doit se voir.
  s.page = 'main';
  s.leaving = { to: 'resume', choice: 0 };
  assert.ok(dmdMenuFrame(none, s, 0), 'la place en question est montrée');
});

test('.ini de la table : la place écrite, puis retirée sans toucher à ce que VPX a changé', () => {
  const wanted = dmdPlaceSettings({ screen: 'fp1', zone: band, at: '' }, displays[0]!, 'name');
  const text = ['[TableOverride]', 'ViewCabMode = 1', ''].join('\n');
  const first = dmdIniUpdate(text, wanted, undefined);
  const doc = IniDocument.parse(first.content!);
  assert.equal(doc.get('ScoreView', 'ScoreViewWndX'), '704');
  assert.equal(doc.get('TableOverride', 'ViewCabMode'), '1', 'le reste du .ini est gardé');
  assert.deepEqual(first.written, wanted);
  // Rien de changé : rien à écrire.
  assert.equal(dmdIniUpdate(first.content!, wanted, wanted).content, undefined);
  // Plus de place pour cette table : nos clés partent, celle réglée depuis dans le menu de VPX reste.
  const edited = first.content!.replace('ScoreViewWndX = 704', 'ScoreViewWndX = 100');
  const removed = dmdIniUpdate(edited, undefined, wanted);
  const after = IniDocument.parse(removed.content!);
  assert.equal(after.get('ScoreView', 'ScoreViewWndX'), '100');
  assert.equal(after.get('ScoreView', 'ScoreViewWidth'), undefined);
  assert.equal(after.get('ScoreView', 'Priority.B2S'), undefined);
  assert.equal(removed.written, null);
  // Le .ini ne contenait que nos clés : il n'a plus rien.
  assert.equal(dmdIniUpdate(dmdIniUpdate('', wanted, undefined).content!, undefined, wanted).content, '');
  // Jamais écrit : rien à faire.
  assert.deepEqual(dmdIniUpdate(text, undefined, undefined), { written: null });
  assert.equal(writtenKey('C:\\Tables\\MM\\MM.ini'), writtenKey('c:/tables/mm/MM.INI'));
});

test('menu en partie : « Mise à jour disponible » en tête et mise en avant, l’écran attend la fin de la partie', () => {
  const h = host({ update: { text: 'version 1.1 → 1.2' } });
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  const panel = dmdMenuPanel(h, s, (codes) => codes.join(' ou '));
  assert.equal(panel.sections[0]!.title, 'Table', 'la mise à jour dans sa propre section, en tête');
  const line = panel.sections[0]!.items[0]!;
  assert.equal(line.label, 'Mise à jour disponible');
  assert.equal(line.value, 'version 1.1 → 1.2');
  assert.equal(line.attention, true, 'pastille tant que rien n’est demandé');
  assert.equal(panel.sections[1]!.items[0]!.label, 'Réglages du DMD', 'le menu commence sur ses sous-menus');
  // Sans mise à jour : aucune ligne.
  assert.equal(dmdMenuPanel(host(), s, (c) => c[0]!).sections.flatMap((x) => x.items).some((i) => i.label === 'Mise à jour disponible'), false);
  // Flipper gauche depuis « Réglages du DMD » : la ligne de mise à jour, puis Start la met de côté pour la fin de la partie.
  press(h, s, 'ShiftLeft');
  assert.equal(s.item, itemOf(h, 'Mise à jour disponible'));
  assert.deepEqual(press(h, s, 'Digit1'), { update: true });
  assert.equal(h.update!.queued, true);
  assert.match(s.notice!, /fin de la partie/);
  const after = dmdMenuPanel(h, s, (c) => c[0]!).sections[0]!.items[0]!;
  assert.equal(after.value, 'à la fin de la partie');
  assert.equal(after.attention, undefined, 'demandée : plus de pastille');
  // Déjà vue (liste ou écran de la table) : la ligne reste, sans pastille.
  const seen = dmdMenuPanel(host({ update: { text: 'version 1.1 → 1.2', seen: true } }), s, (c) => c[0]!).sections[0]!.items[0]!;
  assert.equal(seen.label, 'Mise à jour disponible');
  assert.equal(seen.attention, undefined, 'vue : plus de pastille');
});

test('menu en partie : « Capturer les écrans pour un rapport » dans la partie, après les règles, le menu reste ouvert', () => {
  const h = host({ rules: 'ou Start long', capture: '2 en attente' });
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  const partie = dmdMenuPanel(h, s, (c) => c[0]!).sections.find((x) => x.title === 'Partie')!;
  const labels = partie.items.map((i) => i.label);
  assert.equal(labels.indexOf('Capturer les écrans pour un rapport'), labels.indexOf('Règles du jeu') + 1, 'juste après les règles');
  assert.equal(partie.items.find((i) => i.label === 'Capturer les écrans pour un rapport')!.value, '2 en attente', 'ce qui attend déjà le rapport');
  // Start : la capture est demandée, le menu ne se ferme pas (il se masque le temps de la prise, in-game-menu.ts).
  s.item = itemOf(h, 'Capturer les écrans pour un rapport');
  assert.deepEqual(press(h, s, 'Digit1'), { capture: true });
  assert.ok(!s.leaving, 'le menu reste ouvert');
  // Sans captures possibles (hôte sans la ligne) : aucune ligne.
  assert.equal(dmdMenuPanel(host(), s, (c) => c[0]!).sections.flatMap((x) => x.items).some((i) => i.label === 'Capturer les écrans pour un rapport'), false);
});

test('menu en partie : sous-menus DMD, Son et Débogage, chacun sa page, « Retour » (ou Exit) revient sur sa ligne', () => {
  const h = host({ debug: { mode: 'compact', screen: 'automatique' }, playfieldVolume: 100 });
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  const labels = (page: (typeof PAGES)[number]) => {
    s.page = page;
    return dmdMenuPanel(h, s, (c) => c[0]!).sections.flatMap((x) => x.items.map((i) => i.label));
  };
  assert.deepEqual(labels('main'), ['Réglages du DMD', 'Réglages du son', 'Mode débogage', 'Cadrage de cette table (menu de VPX › Point of View)', 'Tous les réglages de VPX', 'Reprendre la partie']);
  assert.deepEqual(labels('dmd'), ['Écran', 'Position horizontale', 'Position verticale', 'Largeur', 'Hauteur', 'Format', 'DMD', 'Enregistrer pour cette table', 'Revenir à la position générale', 'Retour']);
  assert.deepEqual(labels('sound'), ['Volume des bruits', 'Retour']);
  assert.deepEqual(labels('debug'), ['Affichage', 'Écran des mesures', 'Retour']);
  // Sans volume ni mode débogage dans la partie, leurs sous-menus n'existent pas.
  s.page = 'main';
  assert.deepEqual(dmdMenuPanel(host(), s, (c) => c[0]!).sections.flatMap((x) => x.items.map((i) => i.label)), ['Réglages du DMD', 'Cadrage de cette table (menu de VPX › Point of View)', 'Tous les réglages de VPX', 'Reprendre la partie']);
  // Start sur « Mode débogage » ouvre sa page, le curseur sur sa première ligne ; Exit referme sur la ligne qui l'a ouverte.
  s.page = 'main';
  s.item = itemOf(h, 'Mode débogage');
  press(h, s, 'Digit1');
  assert.equal(s.page, 'debug');
  assert.equal(s.item, itemOf(h, 'Affichage'));
  assert.deepEqual(press(h, s, 'Digit1'), { debug: 'mode' }, 'Start change l’affichage, le menu reste ouvert');
  press(h, s, 'ShiftLeft');
  assert.equal(s.item, itemOf(h, 'Retour'), 'les flippers bouclent sur la page seulement');
  press(h, s, 'Escape');
  assert.equal(s.page, 'main');
  assert.equal(s.item, itemOf(h, 'Mode débogage'));
  // Les flèches du clavier ne déplacent le DMD que sur sa page.
  press(h, s, 'ArrowRight');
  assert.equal(dmdMenuDirty(s), false);
  assert.match(dmdMenuPanel(h, startOn(h, 'dmd'), (c) => c[0]!).mouse, /Souris/);
  assert.equal(dmdMenuPanel(h, startOn(h, 'sound'), (c) => c[0]!).mouse, '');
});

test('menu en partie : « Position du DMD » réglée aux flippers et aux MagnaSave', () => {
  const h = host();
  const s = startOn(h, 'dmd');
  const panel = dmdMenuPanel(h, s, (codes) => codes.join(' ou '));
  assert.equal(panel.sections[0]!.items[0]!.label, 'Écran', 'la place du DMD avant toute autre ligne');
  // Sans place pour la table : la ligne est grisée avec sa raison, jamais cachée.
  assert.match(panel.sections[1]!.items[1]!.disabled!, /suit déjà la position générale/);
  // Position horizontale : flippers à gauche et à droite, MagnaSave en haut et en bas.
  press(h, s, 'ShiftRight');
  assert.equal(press(h, s, 'Digit1'), 'handled');
  assert.equal(s.mode, 'adjust');
  press(h, s, 'ShiftRight', 3);
  press(h, s, 'ControlLeft', 2);
  const r = zoneRect(s.spot.zone, h.screens[0]!.bounds);
  assert.deepEqual([r.x, r.y, r.width, r.height], [707, 474, 512, 128]);
  // Maintenu, le bouton accélère.
  press(h, s, 'ShiftRight', 10, true);
  assert.ok(zoneRect(s.spot.zone, h.screens[0]!.bounds).x > 707 + 10);
  // Exit : la ligne revient comme à son ouverture.
  press(h, s, 'Escape');
  assert.equal(zoneRect(s.spot.zone, h.screens[0]!.bounds).x, 704);
  assert.equal(s.mode, undefined);
  assert.equal(dmdMenuDirty(s), false);
});

const panelChoice = (h: DmdMenuHost, s: ReturnType<typeof startDmdMenu>) => dmdMenuPanel(h, s, (c) => c.join(' ')).choices!.find((c) => c.selected)!.label;

test('menu en partie : largeur et hauteur chacune seule, « Format » rend le 4:1, autre écran, masqué', () => {
  const h = host();
  const s = startOn(h, 'dmd');
  // Largeur seule : la hauteur ne bouge pas, le format se libère (demande du 12/11/2026).
  s.item = itemOf(h, 'Largeur');
  press(h, s, 'Digit1');
  press(h, s, 'ShiftRight', 2);
  press(h, s, 'Digit1');
  let r = zoneRect(s.spot.zone, h.screens[0]!.bounds);
  assert.deepEqual([r.width, r.height], [514, 128]);
  assert.equal(s.spot.zone.aspect, undefined);
  // Hauteur seule : la largeur ne bouge pas.
  s.item = itemOf(h, 'Hauteur');
  press(h, s, 'Digit1');
  press(h, s, 'ShiftLeft', 3);
  press(h, s, 'Digit1');
  r = zoneRect(s.spot.zone, h.screens[0]!.bounds);
  assert.deepEqual([r.width, r.height], [514, 125]);
  const panel = dmdMenuPanel(h, s, (codes) => codes.join(' ou '));
  assert.match(panel.sections[0]!.items.find((i) => i.label === 'Format')!.value, /^Libre · 4,11:1$/);
  // « Format » : 4:1 d'abord, il rend les proportions du DMD (largeur gardée).
  s.item = itemOf(h, 'Format');
  press(h, s, 'Digit1');
  assert.equal(s.mode, 'choice');
  assert.equal(panelChoice(h, s), 'Libre');
  press(h, s, 'ShiftLeft');
  assert.equal(panelChoice(h, s), '4:1 (DMD)');
  press(h, s, 'Digit1');
  r = zoneRect(s.spot.zone, h.screens[0]!.bounds);
  assert.equal(s.spot.zone.aspect, 4);
  // Au pixel près : la hauteur est arrondie.
  assert.ok(Math.abs(r.width / r.height - 4) < 0.02);
  // Retour aux mesures du reste du test : 520 × 130.
  s.item = itemOf(h, 'Largeur');
  press(h, s, 'Digit1');
  press(h, s, 'ShiftRight', 6);
  press(h, s, 'Digit1');
  s.item = itemOf(h, 'Hauteur');
  press(h, s, 'Digit1');
  press(h, s, 'ShiftRight', 130 - zoneRect(s.spot.zone, h.screens[0]!.bounds).height);
  press(h, s, 'Digit1');
  r = zoneRect(s.spot.zone, h.screens[0]!.bounds);
  assert.deepEqual([r.width, r.height], [520, 130]);
  // Clavier : flèches et + / − à toute ligne.
  press(h, s, 'ArrowDown');
  assert.equal(zoneRect(s.spot.zone, h.screens[0]!.bounds).y, r.y + 1);
  // Écran : le DMD passe sur l'écran choisi, même taille en pixels, même place relative.
  s.item = itemOf(h, 'Écran');
  press(h, s, 'Digit1');
  press(h, s, 'ShiftRight');
  assert.equal(s.spot.screen, 1);
  press(h, s, 'Digit1');
  assert.deepEqual(dmdSpotRect(h, s.spot).width, 520);
  assert.equal(dmdSpotRect(h, s.spot).x < 0, true, 'S22E450 est à gauche du bureau');
  assert.ok(dmdMenuFrame(h, s, 1) && !dmdMenuFrame(h, s, 0), 'le cadre suit le DMD sur son écran');
  // Masqué : les lignes de place sont grisées avec leur raison, la ligne « DMD » le rend.
  s.item = itemOf(h, 'DMD');
  press(h, s, 'Digit1');
  assert.equal(s.spot.hidden, true);
  s.item = itemOf(h, 'Position horizontale');
  press(h, s, 'Digit1');
  assert.match(s.notice!, /DMD masqué/);
  assert.equal(s.mode, undefined);
});

test('menu en partie, fenêtre du jeu Stern : posée en plein playfield, elle est réduite (sa place serait ignorée)', () => {
  const h = host();
  h.coverBlocked = 0;
  const s = startOn(h, 'dmd');
  s.spot = { screen: 0, hidden: false, zone: { x: 0, y: 0, width: 1, height: 1 } };
  dmdMenuAction(h, s, { op: 'confirm' });
  assert.deepEqual(s.spot.zone, { x: 0.25, y: 0.25, width: 0.5, height: 0.5 });
  assert.match(s.notice!, /cacherait la table/);
});

test('menu en partie, fenêtre du jeu Stern (UnSpike) : elle se place mais ne se masque pas', () => {
  const h = host({ hideBlocked: 'Ne se masque pas.' });
  const s = startOn(h, 'dmd');
  s.item = itemOf(h, 'DMD');
  press(h, s, 'Digit1');
  assert.equal(s.spot.hidden, false);
  assert.equal(s.notice, 'Ne se masque pas.');
  assert.equal(dmdMenuPanel(h, s, (c) => c.join(' ')).sections[0]!.items.find((i) => i.label === 'DMD')!.disabled, 'Ne se masque pas.');
  // Les lignes de place restent ouvertes.
  s.item = itemOf(h, 'Position horizontale');
  press(h, s, 'Digit1');
  assert.equal(s.mode, 'adjust');
});

test('menu en partie : quitter sans enregistrer demande, enregistrer reste dans le menu', () => {
  const h = host({ ownPlace: true });
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  // Rien de changé : Exit rend la partie.
  assert.deepEqual(press(h, s, 'Escape'), { resume: true, discard: false });
  s.page = 'dmd';
  press(h, s, 'ArrowRight');
  assert.equal(press(h, s, 'Escape'), 'handled');
  assert.equal(s.page, 'main', 'Exit dans un sous-menu : retour à la liste, la partie ne reprend pas');
  assert.equal(press(h, s, 'Escape'), 'handled');
  assert.ok(s.leaving);
  const panel = dmdMenuPanel(h, s, (codes) => codes[0]!);
  assert.deepEqual(panel.leaving!.choices.map((c) => c.label), ['Enregistrer pour cette table', 'Abandonner les changements', 'Continuer le réglage']);
  // Abandonner : la partie reprend, les changements oubliés.
  press(h, s, 'ShiftRight');
  assert.deepEqual(press(h, s, 'Digit1'), { resume: true, discard: true });
  // Enregistrer depuis la question : puis la partie.
  press(h, s, 'Escape');
  assert.deepEqual(press(h, s, 'Digit1'), { save: true, then: 'resume' });
  // Ligne « Enregistrer pour cette table » : le menu reste ouvert, plus rien à enregistrer ensuite.
  s.page = 'dmd';
  s.item = itemOf(h, 'Enregistrer pour cette table');
  assert.deepEqual(press(h, s, 'Digit1'), { save: true, then: 'stay' });
  markDmdSaved(s, 'Enregistré');
  assert.equal(dmdMenuDirty(s), false);
  // « Tous les réglages de VPX » sans changement : directement.
  s.page = 'main';
  s.item = itemOf(h, 'Tous les réglages de VPX');
  assert.deepEqual(press(h, s, 'Digit1'), { vpx: true, discard: false });
  // Aucune touche n'ouvre le menu de VPX : grisé avec sa raison.
  const blocked = host({ vpxMenuBlocked: 'Aucune touche' });
  const b = startDmdMenu({ screen: 0, zone: band, hidden: false });
  b.item = itemOf(blocked, 'Tous les réglages de VPX');
  assert.equal(press(blocked, b, 'Digit1'), 'handled');
  assert.equal(b.notice, 'Aucune touche');
});

test('menu en partie : « Cadrage de cette table » ouvre la page Point Of View de VPX seulement avec le VPX corrigé', () => {
  const framing = 'Cadrage de cette table (menu de VPX › Point of View)';
  // VPX officiel (ou sans la touche) : le menu de VPX, où le joueur choisit Point Of View.
  const plain = host({ ownPlace: true });
  const a = startDmdMenu({ screen: 0, zone: band, hidden: false });
  a.item = itemOf(plain, framing);
  assert.deepEqual(press(plain, a, 'Digit1'), { vpx: true, discard: false });
  // VPX corrigé (série 21) : sa page Point Of View, « Tous les réglages » restant son menu.
  const direct = host({ ownPlace: true, framingDirect: true });
  const b = startDmdMenu({ screen: 0, zone: band, hidden: false });
  b.item = itemOf(direct, framing);
  assert.deepEqual(press(direct, b, 'Digit1'), { vpx: true, discard: false, pov: true });
  b.item = itemOf(direct, 'Tous les réglages de VPX');
  assert.deepEqual(press(direct, b, 'Digit1'), { vpx: true, discard: false });
  // Un réglage non enregistré : la question, puis la page Point Of View avec l'un ou l'autre choix.
  const c = startDmdMenu({ screen: 0, zone: band, hidden: false });
  c.page = 'dmd';
  press(direct, c, 'ArrowRight');
  assert.equal(dmdMenuDirty(c), true);
  c.page = 'main';
  c.item = itemOf(direct, framing);
  assert.equal(press(direct, c, 'Digit1'), 'handled');
  assert.equal((c as { leaving?: { to: string } }).leaving?.to, 'pov');
  assert.deepEqual(press(direct, c, 'Digit1'), { save: true, then: 'pov' });
  c.item = itemOf(direct, framing);
  press(direct, c, 'Digit1');
  press(direct, c, 'ShiftRight');
  assert.deepEqual(press(direct, c, 'Digit1'), { vpx: true, discard: true, pov: true });
  // Aucune touche pour le menu de VPX mais celle de la page Point Of View : le cadrage n'est pas grisé.
  const free = host({ vpxMenuBlocked: 'Aucune touche', framingDirect: true });
  const d = startDmdMenu({ screen: 0, zone: band, hidden: false });
  d.item = itemOf(free, framing);
  assert.deepEqual(press(free, d, 'Digit1'), { vpx: true, discard: false, pov: true });
  d.item = itemOf(free, 'Tous les réglages de VPX');
  assert.equal(press(free, d, 'Digit1'), 'handled');
  assert.equal(d.notice, 'Aucune touche');
});

test('menu en partie : le DMD tiré à la souris, jusque sur un autre écran', () => {
  const h = host();
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  dmdMenuAction(h, s, { op: 'grab', screen: 0 });
  // Glissé de 10 % vers la droite sur son écran.
  dmdMenuAction(h, s, { op: 'drag', handle: 'move', rect: { ...band, x: band.x + 0.1 }, pointer: { x: 0.6, y: 0.5 }, free: true });
  assert.equal(s.spot.screen, 0);
  assert.equal(zoneRect(s.spot.zone, h.screens[0]!.bounds).x, 896);
  // Pointeur au-delà du bord droit : l'écran 3 (PLX2283HSU, à droite de l'intégré).
  dmdMenuAction(h, s, { op: 'drag', handle: 'move', rect: band, pointer: { x: 1.5, y: 0.5 }, free: true });
  assert.equal(s.spot.screen, 2);
  assert.match(s.notice!, /écran 3/);
  // Un coin tiré : la taille change, format 4:1 gardé.
  const t = startDmdMenu({ screen: 0, zone: band, hidden: false });
  dmdMenuAction(h, t, { op: 'grab', screen: 0 });
  dmdMenuAction(h, t, { op: 'drag', handle: 'se', rect: { ...band, width: band.width * 2 }, free: true });
  const r = zoneRect(t.spot.zone, h.screens[0]!.bounds);
  assert.equal(r.width, 1024);
  assert.equal(r.height, 256);
});

test('place lue sur la fenêtre de VPX : l’écran de son centre, 4:1 reconnu', () => {
  const h = host();
  const spot = dmdSpotOfRect(h.screens, { x: -1920 + 704, y: 476, width: 512, height: 128 })!;
  assert.equal(spot.screen, 1);
  assert.equal(spot.zone.aspect, 4);
  assert.deepEqual(dmdSpotRect(h, spot), { x: -1216, y: 476, width: 512, height: 128 });
  // FullDMD plein écran : format libre.
  assert.equal(dmdSpotOfRect(h.screens, { x: 0, y: 0, width: 1920, height: 1080 })!.zone.aspect, undefined);
  assert.equal(dmdSpotOfRect(h.screens, { x: 9000, y: 0, width: 10, height: 10 }), undefined);
});

test('menu en partie : « Recentrer la vue 3D » seulement avec la Vision 3D, grisée avec sa raison quand la tête n’est pas suivie', () => {
  const titles = (h: DmdMenuHost) => dmdMenuPanel(h, startDmdMenu({ screen: 0, zone: band, hidden: false }), (c) => c[0]!).sections.flatMap((x) => x.items.map((i) => i.label));
  // Vision 3D désactivée : ni ligne, ni arrêt dessus en parcourant le menu.
  const off = host();
  assert.ok(!titles(off).includes('Recentrer la vue 3D'));
  const s = startDmdMenu({ screen: 0, zone: band, hidden: false });
  s.item = itemOf(off, 'Réglages du DMD');
  press(off, s, 'ShiftRight');
  assert.equal(s.item, itemOf(off, 'Cadrage de cette table (menu de VPX › Point of View)'), 'les lignes cachées sont sautées : « Cadrage de cette table »');
  press(off, s, 'ShiftLeft');
  assert.equal(s.item, itemOf(off, 'Réglages du DMD'));
  assert.equal(dmdMenuAction(off, s, { op: 'item', index: itemOf(host({ vision3d: true }), 'Recentrer la vue 3D') }), 'handled');
  // Tête suivie : la ligne est là, dans « Partie », et demande le recentrage sans fermer le menu.
  const on = host({ vision3d: true, vision3dIntensity: '75 %' });
  const partie = dmdMenuPanel(on, s, (c) => c[0]!).sections.find((x) => x.title === 'Partie')!;
  assert.deepEqual(partie.items.map((i) => i.label), ['Recentrer la vue 3D', 'Intensité de la vue 3D', 'Cadrage de cette table (menu de VPX › Point of View)', 'Tous les réglages de VPX', 'Reprendre la partie']);
  assert.equal(partie.items[1]!.value, '75 %');
  const i3 = startDmdMenu({ screen: 0, zone: band, hidden: false });
  i3.item = itemOf(on, 'Intensité de la vue 3D');
  assert.deepEqual(press(on, i3, 'Digit1'), { intensity3d: true });
  s.item = itemOf(on, 'Réglages du DMD');
  press(on, s, 'ShiftRight');
  assert.equal(s.item, itemOf(on, 'Recentrer la vue 3D'));
  assert.deepEqual(press(on, s, 'Digit1'), { recenter3d: true });
  // Capteur muet : grisée avec sa raison, rien ne se passe.
  const quiet = host({ vision3d: 'aucune tête' });
  const q = startDmdMenu({ screen: 0, zone: band, hidden: false });
  q.item = itemOf(quiet, 'Recentrer la vue 3D');
  assert.equal(press(quiet, q, 'Digit1'), 'handled');
  assert.equal(q.notice, 'aucune tête');
  assert.equal(dmdMenuPanel(quiet, q, (c) => c[0]!).sections.find((x) => x.title === 'Partie')!.items[0]!.disabled, 'aucune tête');
});

test('fenêtres annexes de VPX : jamais cachées par ShowWindow, rangées hors des écrans', () => {
  // VPX 10.8.1 remontre à chaque image une fenêtre annexe cachée (Renderer::RenderAncillaryWindow) :
  // « DMD : masqué » en partie ne tenait pas. Le menu en partie range la fenêtre, il ne la cache pas.
  const source = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'in-game-menu.ts'), 'utf8');
  assert.ok(!/\bhideWindow\s*\(/.test(source), 'in-game-menu.ts ne cache aucune fenêtre de VPX');
  assert.ok(/dmdParkedRect\s*\(/.test(source), 'le DMD masqué est rangé hors des écrans');
  // Guetté dès le lancement de VPX, pas seulement quand la table est à l'écran (elle s'y montrerait).
  const frontend = frontendSource();
  assert.ok(/launchVpx\([\s\S]{0,1500}?inGameMenu\.watchHiddenDmd\(/.test(frontend), 'watchHiddenDmd juste après launchVpx');
});
