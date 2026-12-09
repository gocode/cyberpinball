// Relecture automatique de la gestion des retours (demande du 27/11/2026) : la fenêtre des rapports ne
// relisait le service que sur Actualiser ; elle le fait désormais d'elle-même, toutes les 5 minutes par
// défaut, réglable.
// Invariants : le délai par défaut est 5 min et toute valeur hors liste y revient ; les nouveautés sont les
// seuls identifiants absents de la lecture précédente (la première n'annonce rien) ; une lecture identique
// ne redessine rien ; la page charge le module avant son script, propose le réglage, et la lecture
// discrète n'écrase jamais une réponse en cours d'écriture ni ne montre d'erreur en fenêtre.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'actualisation.js'));
const skip = !present && 'démonstration interne absente';

test('gestion des retours : le délai par défaut est 5 minutes, une valeur abîmée y revient', { skip }, () => {
  const a = require(path.join(DIR, 'actualisation.js'));
  assert.equal(a.DEFAUT, 5);
  assert.equal(a.delaiValide(null), 5);
  assert.equal(a.delaiValide(''), 5);
  assert.equal(a.delaiValide('abc'), 5);
  assert.equal(a.delaiValide('7'), 5, 'un délai hors de la liste est refusé');
  assert.equal(a.delaiValide('0'), 0, 'zéro coupe la relecture');
  assert.equal(a.delaiValide('30'), 30);
  assert.ok(a.DELAIS.includes(a.DEFAUT));
  assert.equal(a.attenteMs(0), undefined);
  assert.equal(a.attenteMs(5), 300_000);
});

test('gestion des retours : seuls les identifiants nouveaux sont annoncés', { skip }, () => {
  const a = require(path.join(DIR, 'actualisation.js'));
  assert.deepEqual(a.nouveaux(undefined, [{ id: 'a' }]), [], 'la première lecture n\'annonce rien');
  assert.deepEqual(a.nouveaux([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }, { id: 'c' }]), ['b', 'c']);
  assert.deepEqual(a.nouveaux([{ id: 'a' }, { id: 'b' }], [{ id: 'a' }]), [], 'un rapport effacé n\'est pas une nouveauté');
  assert.equal(a.annonce(0, 0), '');
  assert.equal(a.annonce(1, 0), '1 nouveau rapport');
  assert.equal(a.annonce(3, 2), '3 nouveaux rapports et 2 nouvelles propositions');
});

test('gestion des retours : une lecture identique ne redessine rien, un changement oui', { skip }, () => {
  const a = require(path.join(DIR, 'actualisation.js'));
  const lu = { props: [{ id: 'p1', votes: 2 }], rapports: [{ id: 'r1', size: 10 }] };
  assert.equal(a.aChange(undefined, lu), true);
  assert.equal(a.aChange(lu, JSON.parse(JSON.stringify(lu))), false);
  assert.equal(a.aChange(lu, { ...lu, props: [{ id: 'p1', votes: 3 }] }), true);
  assert.equal(a.aChange(lu, { ...lu, rapports: [...lu.rapports, { id: 'r2', size: 5 }] }), true);
});

test('gestion des retours : au retour d\'une veille, la lecture manquée est rattrapée', { skip }, () => {
  const a = require(path.join(DIR, 'actualisation.js'));
  const t0 = 1_000_000;
  assert.equal(a.enRetard(t0, t0 + 4 * 60_000, 5), false);
  assert.equal(a.enRetard(t0, t0 + 5 * 60_000, 5), true);
  assert.equal(a.enRetard(t0, t0 + 99 * 60_000, 0), false, 'relecture coupée : jamais en retard');
  assert.equal(a.enRetard(undefined, t0, 5), false, 'rien de lu encore : le chargement initial s\'en charge');
});

test('gestion des retours : la page charge le module, propose le réglage, et la lecture discrète reste discrète', { skip }, () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  assert.ok(html.indexOf('actualisation.js') !== -1 && html.indexOf('actualisation.js') < html.indexOf('app.js'), 'le module se charge avant la page');
  assert.match(html, /id="auto"/, 'le réglage est dans l\'en-tête');
  for (const m of ['0', '1', '2', '5', '10', '30']) assert.match(html, new RegExp(`<option value="${m}">`));
  // Le minuteur est branché, le réglage retenu, et la lecture manuelle garde ses erreurs en fenêtre.
  assert.match(app, /charger\(true\)/);
  assert.match(app, /localStorage\.setItem\('retours\.auto'/);
  assert.match(app, /if \(!auto\) toast\(`Lecture impossible/);
  // Une réponse en cours d'écriture n'est jamais perdue : les fils gardent leur brouillon à la relecture.
  assert.doesNotMatch(app, /S\.fils = \{\};/, 'relire ne vide plus les brouillons');
  assert.match(app, /TEXTAREA/);
});

test('gestion des retours : les nouveaux rapports se voient, et rouvrir la fenêtre recharge celle qui est ouverte', { skip }, () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8');
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  // Mise en avant : pastille sur l'onglet, ligne marquée, retirée à l'ouverture du rapport, retenue entre deux ouvertures.
  assert.match(html, /id="neuf-rapports"/);
  assert.match(app, /estNouveau\(r\) \? ' nouveau'/);
  assert.match(app, /S\.vus\.add\(id\)/);
  assert.match(app, /localStorage\.setItem\(CLE_VUS/);
  assert.match(css, /\.ligne\.nouveau/);
  // Un second lancement (retours.mjs interface) ne se ferme plus en silence sur l'ancien code : il recharge la fenêtre ouverte.
  assert.match(main, /app\.on\('second-instance'/);
  assert.match(main, /reloadIgnoringCache\(\)/);
  // Une scène d'essai hors écran prouve le minuteur de bout en bout.
  assert.match(app, /'nouveaux-rapports'/);
});

test('gestion des retours : les rapports vus ne s\'oublient jamais d\'après une lecture (6/12/2026 : tous revenus « nouveaux »)', { skip }, () => {
  const a = require(path.join(DIR, 'actualisation.js'));
  const app = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  const rapports = [{ id: 'r1' }, { id: 'r2' }, { id: 'r3' }];
  // Une liste retenue est reprise telle quelle, même si le service n'en présente aucun ou d'autres.
  assert.deepEqual([...a.vusInitiaux(['r1'], undefined, rapports)], ['r1']);
  assert.deepEqual([...a.vusInitiaux([], undefined, rapports)], [], 'une liste retenue vide reste vide : rien n\'est deviné');
  // Sans liste retenue : tout ce que le service présente est vu, plus ce que l'ancienne version gardait.
  assert.deepEqual([...a.vusInitiaux(undefined, ['rX'], rapports)].sort(), ['r1', 'r2', 'r3', 'rX']);
  assert.deepEqual([...a.vusInitiaux(undefined, 'abîmé', rapports)].sort(), ['r1', 'r2', 'r3']);
  // La liste est bornée, en gardant les derniers vus.
  const beaucoup = new Set(Array.from({ length: a.MAX_VUS + 5 }, (_, i) => `r${i}`));
  const gardes = a.borner(beaucoup);
  assert.equal(gardes.length, a.MAX_VUS);
  assert.equal(gardes.at(-1), `r${a.MAX_VUS + 4}`);
  assert.deepEqual(a.borner(new Set(['a', 'b']), 5), ['a', 'b']);
  // La page n'élague plus d'après une lecture, et ne partage plus son profil avec un essai.
  assert.doesNotMatch(app, /presents\.has\(id\)|S\.vus\.delete\(/, 'aucun élagage d\'après la lecture du service');
  assert.match(app, /rapports-vus-2/, 'la liste de l\'ancienne version n\'est plus utilisée telle quelle');
  assert.match(main, /app\.setPath\('userData'/, 'démonstration et essais hors écran ont leur propre profil');
  assert.match(main, /if \(demo \|\| offscreen\) app\.setPath/);
});

test('gestion des retours : le séparateur borne la liste des deux côtés et la page le branche', { skip }, () => {
  const s = require(path.join(DIR, 'separateur.js'));
  assert.equal(s.borner(100, 1360), s.MIN_LISTE, 'jamais sous le minimum');
  assert.equal(s.borner(5000, 1360), 1360 - s.MIN_VOLET, 'le volet garde son minimum');
  assert.equal(s.borner(600, 1360), 600);
  assert.equal(s.borner('abc', 1360), undefined);
  assert.equal(s.borner(500, 600), s.MIN_LISTE, 'fenêtre trop étroite : le minimum de la liste l\'emporte');
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(DIR, 'style.css'), 'utf8');
  assert.match(html, /<script src="separateur\.js">/);
  assert.match(css, /var\(--colonne-liste, minmax\(480px, 46%\)\)/, 'sans réglage, la largeur d\'origine');
  assert.match(css, /\.separateur\s*\{[^}]*col-resize/);
});

test('gestion des retours : l\'en-tête est court (Administration, Rapports), le service un témoin, Actualiser et la relecture ensemble', { skip }, () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  assert.match(html, /<\/span>Administration<\/div>/);
  assert.doesNotMatch(html, /Console d'administration|Rapports privés/);
  assert.doesNotMatch(main, /Console d'administration/);
  assert.match(html, /<div class="actualiser-groupe">\s*<button[^>]*id="actualiser"[\s\S]*?<select id="auto"/, 'le bouton et le délai forment un seul groupe');
  assert.doesNotMatch(html, /<label class="auto"/, 'plus de « Relecture » à part');
  assert.match(html, /id="service-texte" hidden/, 'le texte du service est caché quand tout va bien');
});

test('gestion des retours : les réponses de l\'équipe vivent dans le dossier principal, jamais dans la copie qui lance la fenêtre', { skip }, () => {
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  // Le 29/11/2026, une fenêtre lancée depuis un worktree puis depuis le dossier principal a fait « disparaître »
  // les réponses envoyées : chaque copie avait son tmp/retours. Le dossier des données se déduit du worktree.
  // Depuis le 09/12/2026, ce calcul est partagé avec la ligne de commande (fil.cjs, essayé par fil-retours.test.ts).
  const fil = fs.readFileSync(path.join(DIR, 'fil.cjs'), 'utf8');
  assert.match(fil, /\\\.claude\[\\\\\/\]worktrees/, 'le dossier principal est retrouvé depuis un worktree');
  assert.match(fil, /path\.join\(demo \? root : depot, 'tmp', 'retours'\)/, 'données réelles dans le dossier principal, démonstration à part');
  assert.match(main, /const reportsDir = filLib\.dossierRetours\(root, demo\)/, 'la fenêtre s’en sert');
  assert.doesNotMatch(main, /const reportsDir = path\.join\(root,/, 'plus de dossier lié à la copie qui lance la fenêtre');
});
