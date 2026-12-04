// Mot de passe tapé à la télécommande (04/12/2026) : un champ secret de la borne (mot de passe du
// compte, ●●● à l'écran) arrivait en clair au téléphone, parti comme un simple texte. Il part
// maintenant en `password` : masqué au téléphone, un œil l'affiche le temps de le vérifier. Ici, ce
// qui se lit dans les fichiers ; le parcours dans la vraie page : la démonstration interne du téléphone.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const read = (...p: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
const library = read('app', 'src', 'library.ts');
const remote = read('app', 'src', 'phone-remote.ts');
const page = read('app', 'renderer', 'telephone', 'telephone.html');
const phone = read('app', 'renderer', 'telephone', 'telephone.js');
const icons = read('app', 'renderer', 'icons.js');

test('télécommande : un champ secret de la borne part en mot de passe', () => {
  // Tout clavier à l'écran ouvert avec { secret: true } (askText) : le téléphone le reçoit en `password`.
  const body = library.slice(library.indexOf('function remoteField('), library.indexOf('function remoteSet('));
  assert.ok(body.length > 0, 'remoteField relevé dans library.ts');
  assert.match(body, /e\.secret \? 'password'/, 'remoteField donne le genre « password » à un champ secret');
  assert.match(remote, /kind: 'text' \| 'number' \| 'password'/, 'MenuField admet le genre « password »');
});

test('télécommande : un mot de passe s’ouvre masqué, avec l’œil pour l’afficher', () => {
  assert.match(page, /id="key-reveal"[^>]*hidden/, 'le bouton œil existe, caché hors mot de passe');
  const open = phone.slice(phone.indexOf('function openKeys('), phone.indexOf('function showSecret('));
  assert.match(open, /\$\('key-reveal'\)\.hidden = kind !== 'password'/, 'l’œil ne se montre que pour un mot de passe');
  assert.match(open, /if \(kind === 'password'\) showSecret\(false\)/, 'chaque ouverture repart masquée');
  assert.match(phone, /field\.type = shown \? 'text' : 'password'/, 'l’œil bascule le champ entre clair et masqué');
  for (const name of ['eye', 'eye-off']) assert.ok(icons.includes(`'${name}':`) || icons.includes(`  ${name}:`), `icône ${name} présente`);
});
