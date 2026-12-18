// Console de gestion : le contenu d'un pack montré avant la décision de l’administrateur (tableau vérifié contre l'empreinte de
// la fiche, fichiers sans jeu et liens pas en https mis en évidence) et le contrôle d'un échantillon de liens.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packDigest, packSummary, packContent, probePackRows, type PackFile } from '../creator-pack';

const base = 'https://roues.example.com/pack/';
const file = (nom: string, jeux: string[], more: Partial<PackFile> = {}, i = 0): PackFile => ({ nom, taille: 1000 + i, sha256: (i % 16).toString(16).repeat(64), jeux, ...more });
const files = Array.from({ length: 12 }, (_v, i) => file(`Roue ${i}.png`, [`jeu${i}`], {}, i));

test('pack conforme : tableau complet, liens calculés et encodés, rien à signaler', () => {
  const { pack, texte } = packSummary(files, 'media-wheel', base);
  const t = packContent(texte, pack);
  assert.equal(t.problem, undefined);
  assert.equal(t.lignes.length, 12);
  assert.equal(t.nombre, 12);
  assert.equal(t.octets, pack.octets);
  assert.equal(t.base, base);
  assert.equal(t.sorte, 'media-wheel');
  assert.deepEqual([t.sansJeu, t.horsHttps], [0, 0]);
  assert.equal(t.lignes.find((l) => l.nom === 'Roue 3.png')!.lien, `${base}Roue%203.png`);
  assert.ok(t.lignes.every((l) => l.https));
});

test('empreinte fausse : détail refusé et aucun contenu montré', () => {
  const { pack, texte } = packSummary(files, 'media-wheel', base);
  const truque = texte.replace('Roue 3.png', 'Roue 9x.png');
  assert.notEqual(packDigest(truque), pack.empreinte);
  const t = packContent(truque, pack);
  assert.equal(t.problem, 'empreinte');
  assert.deepEqual(t.lignes, []);
  assert.equal(packContent(undefined, pack).problem, 'taille');
});

test('fichier sans jeu : conforme mais compté et mis en évidence', () => {
  const avec = [...files.slice(0, 11), file('Orpheline.png', [], {}, 11)];
  const { pack, texte } = packSummary(avec, 'media-wheel', base);
  const t = packContent(texte, pack);
  assert.equal(t.problem, undefined);
  assert.equal(t.sansJeu, 1);
  assert.deepEqual(t.lignes.filter((l) => l.sansJeu).map((l) => l.nom), ['Orpheline.png']);
});

test('lien non https : détail refusé, mais la ligne fautive se voit et n’est pas sondée', async () => {
  const avec = [...files.slice(0, 11), file('Clair.png', ['x'], { url: 'http://roues.example.com/Clair.png' }, 11)];
  const { pack, texte } = packSummary(avec, 'media-wheel', base);
  const t = packContent(texte, pack);
  assert.equal(t.problem, 'lien');
  assert.equal(t.horsHttps, 1);
  assert.equal(t.lignes.length, 12);
  assert.equal(t.lignes.find((l) => !l.https)!.nom, 'Clair.png');
  const vus: string[] = [];
  const lignes = await probePackRows(t.lignes, async (url) => (vus.push(url), { status: 200 }), 20);
  assert.ok(!vus.some((u) => u.startsWith('http:')));
  assert.equal(lignes.filter((l) => l.etat === 'non-https').length, 1);
});

test('base en http : tous les liens déduits sont signalés', () => {
  const { pack, texte } = packSummary(files, 'media-wheel', 'http://roues.example.com/pack/');
  const t = packContent(texte, pack);
  assert.equal(t.problem, 'lien');
  assert.equal(t.horsHttps, 12);
});

test('échantillon de liens : ligne par ligne, au hasard, sans doublon', async () => {
  const { pack, texte } = packSummary(files, 'media-wheel', base);
  const t = packContent(texte, pack);
  const lignes = await probePackRows(t.lignes, async (url) => (url.endsWith('Roue%207.png') ? { status: 200, taille: 5 } : url.endsWith('Roue%202.png') ? { status: 404 } : url.endsWith('Roue%205.png') ? { status: 200 } : { status: 200, taille: 1000 + Number(/Roue%20(\d+)/.exec(url)![1]) }), 12);
  assert.equal(lignes.length, 12);
  assert.equal(new Set(lignes.map((l) => l.nom)).size, 12);
  const etat = (nom: string) => lignes.find((l) => l.nom === nom)!.etat;
  assert.deepEqual([etat('Roue 7.png'), etat('Roue 2.png'), etat('Roue 5.png'), etat('Roue 1.png')], ['taille', 'absent', 'ok', 'ok']);
  const peu = await probePackRows(t.lignes, async () => ({ status: 200 }), 5, () => 0);
  assert.equal(peu.length, 5);
  const hors = await probePackRows(t.lignes, async () => {
    throw new Error('réseau');
  });
  assert.ok(hors.every((l) => l.etat === 'erreur'));
});
