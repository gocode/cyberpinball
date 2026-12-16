// Vocabulaire du Catalogue des créateurs (docs/recherche/catalogue-createurs.md § 10, décision du
// 09/12/2026). « Partage » = entre amis, toujours. Pour le Catalogue : « Catalogue », « publié par »,
// « participer », « relayer », « aider à diffuser » ; jamais « partager mes tables avec tout le monde »,
// jamais « téléchargement libre », jamais « gratuit » pour qualifier une création.
// La garde relit les textes que le joueur voit : les appels t()/tn() des modules du Catalogue (français,
// puis leur traduction anglaise) et toute la liste anglaise du Catalogue (i18n/en/creatorcatalog.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { EN_MESSAGES } from '../i18n/en';
import { messages as CATALOGUE_EN } from '../i18n/en/creatorcatalog';
import { REPO_ROOT, scanFile } from './i18n-scan';

/** Termes interdits dans un texte du Catalogue, avec ce qu'il faut dire à la place. */
export const TERMES_INTERDITS: { motif: RegExp; dire: string }[] = [
  { motif: /partag|\bshar(?:e|es|ed|ing)\b/i, dire: '« participer au Catalogue », « relayer », « aider à diffuser » (le partage est celui des amis)' },
  { motif: /t[ée]l[ée]chargement libre|free download/i, dire: '« Téléchargement autorisé » (autorisé par l’auteur)' },
  { motif: /gratuit|\bfree\b|\bgratis\b/i, dire: 'rien : on ne qualifie pas une création de gratuite' },
];

/** Modules du Catalogue : tout ce qui s'appelle creator-* ou catalogue-* (hors le catalogue VPS, catalog.ts). */
function modulesDuCatalogue(): string[] {
  const out: string[] = [];
  for (const dir of ['app/src', 'packages/core/src']) {
    for (const name of fs.readdirSync(path.join(REPO_ROOT, dir)).sort()) {
      if (/^(creator|catalogue)-.+\.ts$/.test(name) && !name.endsWith('.d.ts')) out.push(`${dir}/${name}`);
    }
  }
  return out;
}

test('vocabulaire du Catalogue : les modules du Catalogue sont bien relevés', () => {
  const files = modulesDuCatalogue();
  for (const expected of ['app/src/creator-work-menu.ts', 'app/src/creator-catalog-menu.ts', 'app/src/catalogue-attente.ts', 'packages/core/src/creator-catalog.ts']) {
    assert.ok(files.includes(expected), `${expected} n’est plus relevé : la garde ne lit plus ses textes`);
  }
});

test('vocabulaire du Catalogue : aucun texte (français ou anglais) ne dit « partager », « share », « gratuit » ni « téléchargement libre »', () => {
  const textes = new Map<string, string>(); // texte → d'où il vient
  for (const file of modulesDuCatalogue()) {
    for (const use of scanFile(REPO_ROOT, file).keys) {
      textes.set(use.key, `${use.file}:${use.line}`);
      const en = EN_MESSAGES[use.key];
      if (en) textes.set(en, `${use.file}:${use.line} (anglais)`);
    }
  }
  for (const [fr, en] of Object.entries(CATALOGUE_EN)) {
    textes.set(fr, 'i18n/en/creatorcatalog.ts');
    textes.set(en, 'i18n/en/creatorcatalog.ts (anglais)');
  }
  assert.ok(textes.size > 200, `seulement ${textes.size} textes relevés : le relevé a perdu les modules du Catalogue`);
  const fautifs: string[] = [];
  for (const [texte, origine] of textes) {
    for (const { motif, dire } of TERMES_INTERDITS) if (motif.test(texte)) fautifs.push(`${origine} : « ${texte} »  →  dire ${dire}`);
  }
  assert.deepEqual(fautifs, [], `Vocabulaire du Catalogue (cadrage § 10) :\n${fautifs.join('\n')}`);
});

test('vocabulaire du Catalogue : les textes du partage entre amis ne parlent pas du Catalogue', () => {
  const fautifs = Object.entries(EN_MESSAGES)
    .filter(([fr, en]) => /partag/i.test(fr) && /\bCatalogue\b|\bCatalog\b/.test(`${fr} ${en}`))
    .map(([fr, en]) => `${fr}  →  ${en}`);
  assert.deepEqual(fautifs, [], `« Partage » est celui des amis ; le Catalogue se dit « participer », « relayer » :\n${fautifs.join('\n')}`);
});

test('vocabulaire du Catalogue : les termes interdits repèrent chaque cas du cadrage et laissent passer les bons mots', () => {
  const motifs = TERMES_INTERDITS.map((t) => t.motif);
  for (const mauvais of ['Partager mes tables avec tout le monde', 'Share my tables', 'Téléchargement libre', 'Free download', 'Gratuit']) {
    assert.ok(motifs.some((m) => m.test(mauvais)), `« ${mauvais} » devrait être refusé`);
  }
  for (const bon of ['Participer au Catalogue', 'Relayer ce fichier', 'Publié par {name} dans le Catalogue', 'Téléchargement autorisé']) {
    assert.ok(!motifs.some((m) => m.test(bon)), `« ${bon} » devrait passer`);
  }
});
