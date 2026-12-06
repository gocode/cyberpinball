// Les aides n'annoncent un MagnaSave que s'il agit sur la borne. Sur une borne (6/12/2026), les deux
// MagnaSave sont Valider et Retour de l'interface : la bascule des zones n'a plus que F6, et les écrans
// qui disaient « MagnaSave : onglet suivant » promettaient un bouton qui quitte l'écran.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DEFAULT_BUTTONS, hasZoneMagna, interfaceKeys, zoneGestureText, zoneSwitchKeys } from '../buttons';
import { REPO_ROOT } from './i18n-scan';

const B = DEFAULT_BUTTONS;
const magnaCabinet = { buttons: B, navigation: { previous: B.leftFlipper, next: B.rightFlipper, confirm: B.rightMagna, back: B.leftMagna } };

const TEXTS = [
  'Flippers : choisir · Valider : son profil · MagnaSave : onglet suivant · Retour : revenir',
  'Flippers : Cette semaine ou Tout temps · Valider ou MagnaSave : portée suivante · Retour : revenir · souris',
  'Flippers: browse · Confirm or MagnaSave: next scope · Back: leave the list',
  'Flippers : parcourir · Valider ou Entrée : confirmer · MagnaSave ou F6 : actions de l’écran',
  'Flippers: scroll · MagnaSave or F6: screen actions',
];

test('MagnaSave annoncés : une borne dont les MagnaSave sont Valider et Retour n\'en entend plus parler', () => {
  const zone = zoneSwitchKeys(magnaCabinet);
  assert.deepEqual(zone, ['F6'], 'il ne reste que F6 pour la bascule');
  assert.equal(hasZoneMagna(zone), false);
  // Valider et Retour sont bien les MagnaSave : ce sont eux qui agissent, avec les flippers.
  const keys = interfaceKeys(magnaCabinet);
  assert.deepEqual(keys.confirm.includes(B.rightMagna!), true);
  assert.deepEqual(keys.exit.includes(B.leftMagna!), true);
  for (const text of TEXTS) assert.doesNotMatch(zoneGestureText(text, zone), /MagnaSave/, text);
  // Ni MagnaSave ni F6 (inutile sur un pincab) : le segment disparaît, « Valider ou MagnaSave » redevient « Valider ».
  assert.equal(zoneGestureText(TEXTS[0]!, zone), 'Flippers : choisir · Valider : son profil · Retour : revenir');
  assert.equal(zoneGestureText(TEXTS[1]!, zone), 'Flippers : Cette semaine ou Tout temps · Valider : portée suivante · Retour : revenir · souris');
  assert.equal(zoneGestureText(TEXTS[2]!, zone), 'Flippers: browse · Confirm: next scope · Back: leave the list');
  assert.equal(zoneGestureText(TEXTS[3]!, zone), 'Flippers : parcourir · Valider ou Entrée : confirmer');
  assert.equal(zoneGestureText(TEXTS[4]!, zone), 'Flippers: scroll');
  assert.doesNotMatch(zoneGestureText(TEXTS.join(' · '), zone), /MagnaSave|F6/);
});

test('MagnaSave annoncés : une borne aux MagnaSave libres, ou sans liste de touches, garde son texte', () => {
  for (const cabinet of [undefined, { buttons: B }]) {
    const zone = zoneSwitchKeys(cabinet);
    assert.equal(hasZoneMagna(zone), true);
    for (const text of TEXTS) assert.equal(zoneGestureText(text, zone), text);
  }
  for (const text of TEXTS) assert.equal(zoneGestureText(text, undefined), text, 'hôte sans liste : inchangé');
});

test('MagnaSave annoncés : tout texte d\'aide passe par zoneGestureText (roue, réglages, onglets)', () => {
  const src = (file: string) => fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
  const library = src('app/src/library.ts');
  // L'aide affichée d'un écran, le repère « Revenir à la liste », celui du texte à faire défiler, le bandeau d'une interface propre.
  assert.match(library, /hint: zoneGestureText\(screen\.kind === 'pages'/);
  assert.match(library, /hasZoneMagna\(host\.zoneKeys\?\.\(\)\) \? 'MagnaSave' : t\('Flippers'\), text: t\('Revenir à la liste'\)/);
  assert.match(library, /hasZoneMagna\(host\.zoneKeys\?\.\(\)\) \? 'MagnaSave' : t\('Flippers'\), text: t\('Faire défiler le texte'\)/);
  assert.match(library, /zone && \(desk \|\| hasZoneMagna\(host\.zoneKeys\?\.\(\)\)\)\) out\.push/);
  assert.match(library, /hasZoneMagna\(host\.zoneKeys\?\.\(\)\) \? t\('Elle rejoint la collection Favoris : MagnaSave sur la roue'\)/);
  assert.match(src('app/src/settings.ts'), /zoneGestureText\(\s*t\('Flippers : se déplacer/);
  assert.match(src('app/src/community-menu.ts'), /zoneGestureText\(t\('MagnaSave : onglet suivant'\)/);
  // Les onglets sont des actions de l'écran : flippers et Valider suffisent à les changer, sans MagnaSave.
  for (const file of ['community-menu', 'rankings-menu', 'daily-tables-menu']) {
    assert.match(src(`app/src/${file}.ts`), /actions\.push\(\{ label: t\('Onglet/, `${file} : les onglets sont des actions`);
  }
});
