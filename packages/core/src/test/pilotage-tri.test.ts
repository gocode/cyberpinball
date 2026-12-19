// Tri déterministe des rapports de joueurs (interne/pilotage/tri/) : nature manuel / automatique, signatures,
// bilan d'un lot, index des correctifs. Données inventées seulement.
//
// Invariants fixés ici :
// - un plantage, un rapport demandé sans description et un message vide sont AUTOMATIQUES ; le texte écrit par
//   le joueur est séparé du texte que la borne génère, d'après la construction du rapport (feedback-menu.ts) ;
// - la construction du rapport côté borne ne change pas sans que ce test le dise (les marques du texte généré
//   et la forme « about + constats + ligne vide + description » sont relues dans le source) ;
// - une signature ne dépend ni d'un chemin, ni d'un nombre, ni d'une table, ni d'une borne ;
// - le bilan compte des BORNES distinctes, ne propose un dossier qu'à partir de 3 bornes, au plus 3, signale
//   les signatures nouvelles ou en hausse ;
// - l'index des correctifs donne, pour une note, la première préversion et la première finale, et dit ce qui
//   a été corrigé depuis une version.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const tri = (n: string) => require(path.join(REPO_ROOT, 'interne', 'pilotage', 'tri', n));
const { classer } = tri('nature.cjs');
const { signature, normaliserTexte, moduleFautif } = tri('signatures.cjs');
const { bilan } = tri('lot.cjs');
const correctifs = tri('correctifs.cjs');

const base = { v: 1, version: '0.2.6', lang: 'fr', borne: 'b1', at: 1 };

test('nature : plantage et message vide sont automatiques, message écrit manuel', () => {
  assert.equal(classer({ ...base, kind: 'crash', signature: 'vpx:0xC0000005:T/t.vpx', text: 'T · VPX arrêté' }).nature, 'automatique');
  assert.equal(classer({ ...base, kind: 'message', fil: 'x', text: '   ' }).nature, 'automatique');
  const m = classer({ ...base, kind: 'message', fil: 'x', text: 'ça marche' });
  assert.equal(m.nature, 'manuel');
  assert.equal(m.texteJoueur, 'ça marche');
});

test('nature : rapport demandé depuis un Diagnostic, avec ou sans description', () => {
  const sans = classer({ ...base, kind: 'report', signature: 'diagnostic:aucun:Table A/a.vpx', text: 'Table A · Diagnostic · Aucun problème détecté' });
  assert.equal(sans.nature, 'automatique');
  assert.equal(sans.fiable, true);
  const avec = classer({ ...base, kind: 'report', signature: 'diagnostic:slowTable:Table A/a.vpx', text: 'Table A · Diagnostic · 1 constat\n- La table rame : 40 images par seconde.\n\nElle saccade au démarrage' });
  assert.equal(avec.nature, 'manuel');
  assert.equal(avec.texteJoueur, 'Elle saccade au démarrage');
  assert.match(avec.texteGenere, /La table rame/);
  // Langue du joueur : la forme, pas les mots.
  const en = classer({ ...base, lang: 'en', kind: 'report', signature: 'diagnostic:aucun:T/t.vpx', text: 'T · Diagnostic · No issues found' });
  assert.equal(en.nature, 'automatique');
});

test('nature : erreur de script sur plusieurs lignes, et formulaire avec captures', () => {
  const script = classer({ ...base, kind: 'report', signature: 'vpx:dialog:T/t.vpx', text: 'T · Script Runtime Error : Stop\r\n-----\r\nLine: 12\r\nErreur' });
  assert.equal(script.nature, 'automatique');
  const form = classer({ ...base, kind: 'report', text: 'Pas de son\n\nRien sur la table\n\n[captures prises sur Table B]' });
  assert.equal(form.nature, 'manuel');
  assert.equal(form.texteJoueur, 'Pas de son\n\nRien sur la table');
  assert.equal(form.texteGenere, '[captures prises sur Table B]');
  const vide = classer({ ...base, kind: 'report', text: '[captures prises sur Table B]' });
  assert.equal(vide.nature, 'automatique');
  assert.equal(classer({ ...base, kind: 'report' }).nature, 'automatique');
});

test('nature : la construction du rapport côté borne est celle que le tri suppose', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'feedback-menu.ts'), 'utf8');
  assert.ok(src.includes('`[captures prises sur ${draft.capturedOn}]`'), 'marque des captures changée : mettre à jour nature.cjs');
  assert.ok(src.includes('[rapport technique trop lourd avec les pièces jointes, retiré]'), 'marque du rapport trop lourd changée : mettre à jour nature.cjs');
  assert.ok(src.includes("[report.about, ...findings.map((f) => `- ${f}`), ...(text ? ['', text] : [])].join('\\n')"), "forme du rapport demandé changée : mettre à jour nature.cjs (separerRapportDemande)");
  assert.ok(/kind: 'crash', signature, text: about/.test(src), 'le plantage ne porte plus que `about` : revoir nature.cjs');
});

test('signatures : stables d\'une borne à l\'autre', () => {
  const a = signature({ ...base, kind: 'crash', signature: 'vpx:0xC0000005:Table A (Bally 1990)/Table A v1.vpx', table: 'Table A', borne: 'b1' });
  const b = signature({ ...base, kind: 'crash', signature: 'vpx:0xC0000005:Table B (Gottlieb 1980)/B.vpx', table: 'Table B', borne: 'b2', version: '0.2.5' });
  assert.equal(a.cle, 'vpx:0xC0000005');
  assert.equal(a.cle, b.cle);
  assert.equal(a.table, 'Table A');
  const e1 = signature({ ...base, kind: 'crash', signature: 'app:exception:aaaa1111bbbb', text: "Error: EPERM: operation not permitted, rename 'D:\\CyberPinball\\tables\\X' -> 'D:\\CyberPinball\\trash\\2026-11-19 13-53 X'" });
  const e2 = signature({ ...base, kind: 'crash', signature: 'app:exception:cccc2222dddd', text: "Error: EPERM: operation not permitted, rename 'E:\\Autre\\tables\\Y' -> 'E:\\Autre\\trash\\2026-12-01 09-10 Y'" });
  assert.equal(e1.cle, e2.cle);
  assert.equal(e1.table, '');
  const d = signature({ ...base, kind: 'report', signature: 'diagnostic:slowTable+dofNoPinmame:Z/z.vpx' });
  assert.deepEqual(d.constats, ['dofNoPinmame', 'slowTable']);
  assert.equal(d.cle, 'diagnostic:dofNoPinmame+slowTable');
  assert.equal(normaliserTexte('Plantage le 2026-11-02T10:11:12.345Z code 0x5a7758d8 id abcdef1234567890 fichier C:\\x\\y.log'), 'Plantage le <date> code <hex> id <id> fichier <chemin>');
});

test('signatures : module fautif, matériel et version de VPX tirés du rapport.zip', () => {
  assert.deepEqual(moduleFautif('Programme : VPinballX.exe\nModule fautif : ntdll.dll (‹IP address›, 0x1), 0xc0000374 au décalage 0xFF489\n'), { module: 'ntdll.dll', decalage: '0xff489' });
  const s = signature({ ...base, kind: 'crash', signature: 'vpx:0xC0000374:T/t.vpx' }, {
    evenement: 'Module fautif : ntdll.dll (x, 0x1), 0xc0000374 au décalage 0x112f75',
    fiche: { pc: { gpus: [{ name: 'NVIDIA GeForce RTX 3070' }], cpu: { name: 'AMD Ryzen 5 2600X Six-Core Processor' } }, windows: { name: 'Windows 10', release: '22H2' }, software: { vpx: { version: '10.8.1-5436', patch: 4 } } },
  });
  assert.equal(s.cle, 'vpx:0xC0000374');
  assert.equal(s.pile, 'ntdll.dll@0x112f75');
  assert.equal(s.materiel.gpu, 'GeForce RTX 3070');
  assert.equal(s.materiel.fabricant, 'nvidia');
  assert.equal(s.vpx, '10.8.1-5436 p4');
});

function plantage(id: string, borne: string, table: string, at = 1000, code = '0xC0000005') {
  const env = { ...base, kind: 'crash', borne, at, table, signature: `vpx:${code}:${table}/x.vpx`, text: `${table} · VPX arrêté` };
  return { id, env, nature: 'automatique', sig: signature(env, {}) };
}

test('bilan : bornes distinctes, seuil de 3 bornes, 3 dossiers au plus', () => {
  const lot = [
    plantage('a1', 'b1', 'Alpha'), plantage('a2', 'b1', 'Alpha'), plantage('a3', 'b1', 'Beta'), // 1 borne, 3 rapports
    plantage('c1', 'b1', 'Alpha', 1, '0xC0000409'), plantage('c2', 'b2', 'Alpha', 1, '0xC0000409'), // 2 bornes
    plantage('d1', 'b3', 'Gamma', 1, '0xC0000374'), plantage('d2', 'b4', 'Gamma', 1, '0xC0000374'), plantage('d3', 'b5', 'Gamma', 1, '0xC0000374'),
  ];
  const r = bilan(lot);
  const g = (cle: string) => r.groupes.find((x: { cle: string }) => x.cle === cle);
  assert.equal(g('vpx:0xC0000005').rapports, 3);
  assert.equal(g('vpx:0xC0000005').bornes, 1);
  assert.equal(g('vpx:0xC0000409').bornes, 2);
  assert.deepEqual(r.dossiers.map((d: { cle: string }) => d.cle), ['vpx:0xC0000374']);
  assert.equal(r.dossiers[0].bornes, 3);
  assert.ok(r.dossiers[0].ressort.some((x: { dimension: string; valeur: string }) => x.dimension === 'table' && x.valeur === 'Gamma'));
  assert.match(r.texte, /3 bornes/);
  // Beaucoup de problèmes communs : jamais plus de 3 dossiers.
  const gros = ['0xC0000001', '0xC0000002', '0xC0000003', '0xC0000004', '0xC0000005'].flatMap((code, i) => ['x', 'y', 'z'].map((b, j) => plantage(`g${i}${j}`, `${b}${i}`, 'T', 1, code)));
  const lotGros = gros.map((e, k) => ({ ...e, env: { ...e.env, borne: `n${k % 3}` } }));
  assert.ok(bilan(lotGros).dossiers.length <= 3);
  assert.equal(bilan(lotGros, { seuils: { bornesMin: 9 } }).dossiers.length, 0);
});

test('bilan : signatures nouvelles et en hausse par rapport au bilan précédent', () => {
  const avant = bilan([plantage('p1', 'b1', 'Alpha'), plantage('p2', 'b2', 'Alpha')]);
  const apres = bilan([
    ...['b1', 'b2', 'b3', 'b4', 'b5'].map((b, i) => plantage(`q${i}`, b, 'Alpha')),
    plantage('n1', 'b1', 'Beta', 1, '0xC0000409'),
  ], { precedent: avant });
  assert.deepEqual(apres.nouveaux, ['vpx:0xC0000409']);
  assert.deepEqual(apres.enHausse, ['vpx:0xC0000005']);
  assert.equal(bilan([plantage('z', 'b1', 'A')]).nouveaux.length, 0, 'sans bilan précédent, rien n\'est « nouveau »');
});

test('bilan : un Diagnostic « aucun problème » ne devient jamais un dossier, un constat partagé oui', () => {
  const diag = (id: string, borne: string, codes: string) => {
    const env = { ...base, kind: 'report', borne, signature: `diagnostic:${codes}:T${id}/t.vpx`, text: 'x' };
    return { id, env, nature: 'automatique', sig: signature(env, {}) };
  };
  const r = bilan([
    diag('1', 'b1', 'aucun'), diag('2', 'b2', 'aucun'), diag('3', 'b3', 'aucun'), diag('4', 'b4', 'aucun'),
    diag('5', 'b1', 'slowTable+dofNoPinmame'), diag('6', 'b2', 'slowTable'), diag('7', 'b3', 'slowTable+pupMissing'),
  ]);
  assert.deepEqual(r.dossiers.map((d: { cle: string }) => d.cle), ['diagnostic:slowTable']);
  assert.equal(r.constats.find((c: { constat: string }) => c.constat === 'slowTable').bornes, 3);
});

test('correctifs : versions ordonnées, finale après ses essais', () => {
  const { comparerVersions, cleVersion } = correctifs;
  assert.equal(comparerVersions('0.2.7-essai.9', '0.2.7-essai.10'), -1);
  assert.equal(comparerVersions('0.2.7-essai.158', '0.2.7'), -1);
  assert.equal(comparerVersions('0.3.0-essai.1', '0.2.7'), 1);
  assert.equal(comparerVersions('0.2.7', '0.2.7'), 0);
  assert.equal(cleVersion('n\'importe quoi'), null);
});

test('correctifs : première préversion et première finale d\'après l\'historique', () => {
  const journal = [
    '\x01h4\x02400\x02Version 0.3.0\nstuff\ndiff --git a/changements/note-c.md b/changements/note-c.md\ndeleted file mode 100644\n--- a/changements/note-c.md\n+++ /dev/null\n@@ -1,3 +0,0 @@\n-## Français\n-\n-- Sujet C.\n',
    '\x01h3\x02300\x02Version 0.2.8-essai.2\n\ndiff --git a/changements/note-b.md b/changements/note-b.md\ndeleted file mode 100644\n--- a/changements/note-b.md\n+++ /dev/null\n@@ -1,3 +0,0 @@\n-## Français\n-\n-- Sujet B.\n',
    '\x01m3\x02250\x02Merge branch \'x\' into proto/ecrans\n\ndiff --git a/changements/note-c.md b/changements/note-c.md\nnew file mode 100644\n--- /dev/null\n+++ b/changements/note-c.md\n@@ -0,0 +1,3 @@\n+## Français\n+\n+- Sujet C.\n',
    '\x01h2\x02200\x02Version 0.2.8-essai.1\n\ndiff --git a/changements/note-a.md b/changements/note-a.md\ndeleted file mode 100644\n--- a/changements/note-a.md\n+++ /dev/null\n@@ -1 +0,0 @@\n-## Français\n-\n-- Sujet A.\n',
    '\x01m2\x02150\x02Merge branch \'y\' into proto/ecrans\n\ndiff --git a/changements/note-b.md b/changements/note-b.md\nnew file mode 100644\n--- /dev/null\n+++ b/changements/note-b.md\n@@ -0,0 +1,3 @@\n+## Français\n+\n+- Sujet B.\n',
    '\x01m1\x02100\x02Merge branch \'z\' into proto/ecrans\n\ndiff --git a/changements/note-a.md b/changements/note-a.md\nnew file mode 100644\n--- /dev/null\n+++ b/changements/note-a.md\n@@ -0,0 +1,3 @@\n+## Français\n+\n+- Sujet A.\n' +
      'diff --git a/changements/LISEZMOI.md b/changements/LISEZMOI.md\nnew file mode 100644\n+x\n',
  ].join('');
  const versions = 'h4\x02400\x02Version 0.3.0\nh3\x02300\x02Version 0.2.8-essai.2\nh2\x02200\x02Version 0.2.8-essai.1\nh0\x02050\x02Autre commit\n';
  const index = correctifs.appliquer(correctifs.indexVide(), correctifs.analyserJournal(journal), correctifs.analyserVersions(versions));
  const note = (s: string) => index.notes.find((n: { segment: string }) => n.segment === s);
  assert.equal(index.notes.length, 3, 'LISEZMOI n\'est pas une note');
  assert.deepEqual([note('note-a').preversion, note('note-a').finale], ['0.2.8-essai.1', '0.3.0']);
  assert.deepEqual([note('note-b').preversion, note('note-b').finale], ['0.2.8-essai.2', '0.3.0']);
  assert.deepEqual([note('note-c').preversion, note('note-c').finale], [null, '0.3.0']);
  assert.equal(note('note-a').sujet, 'Sujet A.');
  // Corrigé depuis : strictement après la version du joueur.
  const depuis = (v: string) => correctifs.corrigesDepuis(index, v).corriges.map((n: { segment: string }) => n.segment).sort();
  assert.deepEqual(depuis('0.2.7-essai.50'), ['note-a', 'note-b', 'note-c']);
  assert.deepEqual(depuis('0.2.8-essai.1'), ['note-b', 'note-c']);
  assert.deepEqual(depuis('0.3.0'), []);
  assert.deepEqual(correctifs.corrigesDepuis(index, '0.2.7', { sujet: 'sujet b' }).corriges.map((n: { segment: string }) => n.segment), ['note-b']);
  // Incrémental : une note fusionnée (en attente), puis publiée à l'appel suivant, sans toucher les autres.
  const fusion = '\x01m5\x02450\x02Merge branch \'w\' into proto/ecrans\n\ndiff --git a/changements/note-d.md b/changements/note-d.md\nnew file mode 100644\n--- /dev/null\n+++ b/changements/note-d.md\n@@ -0,0 +1,3 @@\n+## Français\n+\n+- Sujet D.\n';
  const publication = '\x01h5\x02500\x02Version 0.3.1-essai.1\n\ndiff --git a/changements/note-d.md b/changements/note-d.md\ndeleted file mode 100644\n--- a/changements/note-d.md\n+++ /dev/null\n@@ -1 +0,0 @@\n-## Français\n-\n-- Sujet D.\n';
  const enAttente = correctifs.appliquer(index, correctifs.analyserJournal(fusion), []);
  assert.equal(enAttente.notes.find((n: { segment: string }) => n.segment === 'note-d').statut, 'en attente');
  assert.equal(correctifs.corrigesDepuis(enAttente, '0.3.0').enAttente.length, 1);
  const publiee = correctifs.appliquer(enAttente, correctifs.analyserJournal(publication), correctifs.analyserVersions('h5\x02500\x02Version 0.3.1-essai.1'));
  const d = publiee.notes.find((n: { segment: string }) => n.segment === 'note-d');
  assert.deepEqual([d.statut, d.preversion, d.finale], ['publiée', '0.3.1-essai.1', null]);
  assert.equal(publiee.notes.length, 4);
});
