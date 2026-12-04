// Diapason, morceaux livrés avec le jeu (app/src/rythme.ts, MORCEAUX_LIVRES ; 05/12/2026).
// Invariants : chaque fichier nommé existe dans app/ressources/rythme et le paquet le copie
// (scripts/fabriquer.mjs) ; un son livré ne porte aucune balise (ID3v2, ID3v1, APE) ni trace de
// l'outil qui l'a produit (lien, manifeste C2PA) : seules les trames MPEG partent avec l'application.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';

const REPO = path.join(__dirname, '..', '..', '..', '..');
const RESSOURCES = path.join(REPO, 'app', 'ressources', 'rythme');

function livres(): { son: string; image: string }[] {
  const src = fs.readFileSync(path.join(REPO, 'app', 'src', 'rythme.ts'), 'utf8');
  const ligne = src.split(/\r?\n/).find((l) => l.startsWith('export const MORCEAUX_LIVRES'));
  assert.ok(ligne, 'MORCEAUX_LIVRES introuvable dans app/src/rythme.ts');
  const sons = [...ligne.matchAll(/son: '([^']+)'/g)].map((m) => m[1] ?? '');
  const images = [...ligne.matchAll(/image: '([^']+)'/g)].map((m) => m[1] ?? '');
  assert.ok(sons.length > 0 && sons.length === images.length, `MORCEAUX_LIVRES illisible : ${ligne}`);
  return sons.map((son, i) => ({ son, image: images[i] ?? '' }));
}

test('les fichiers des morceaux livrés existent, et le paquet copie leur dossier', () => {
  for (const { son, image } of livres()) {
    assert.ok(fs.existsSync(path.join(RESSOURCES, son)), `son manquant : app/ressources/rythme/${son}`);
    assert.ok(fs.existsSync(path.join(RESSOURCES, image)), `image manquante : app/ressources/rythme/${image}`);
  }
  const fabriquer = fs.readFileSync(path.join(REPO, 'scripts', 'fabriquer.mjs'), 'utf8');
  assert.match(fabriquer, /copyTree\(path\.join\(repo, 'app', 'ressources', 'rythme'\)/);
});

test('un son livré ne porte aucune balise ni trace de l’outil qui l’a produit', () => {
  for (const { son } of livres()) {
    const b = fs.readFileSync(path.join(RESSOURCES, son));
    assert.notEqual(b.subarray(0, 3).toString('latin1'), 'ID3', `${son} : balise ID3v2 en tête`);
    assert.ok(b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0, `${son} : ne commence pas par une trame MPEG`);
    assert.notEqual(b.subarray(b.length - 128, b.length - 125).toString('latin1'), 'TAG', `${son} : balise ID3v1 en fin`);
    const texte = b.toString('latin1').toLowerCase();
    for (const motif of ['apetagex', 'suno', 'c2pa', 'http://', 'https://']) assert.ok(!texte.includes(motif), `${son} : « ${motif} » dans le fichier`);
  }
});
