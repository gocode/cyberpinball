// Crédits des créateurs du Catalogue (cadrage § 14, point 9) : la page « La communauté » liste les créateurs
// qui ont au moins une création publiée dans l'index signé de la borne, avec leur lien de soutien s'ils l'ont
// activé ; sur une borne non invitée, rien ne change. Données inventées.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as path from 'node:path';
import { cleanSupportLink, publishedCreators, readPreviewIndex, signPreviewIndex, type CatalogIndex } from '../creator-catalog';
import { setLanguage } from '../i18n';
import { createPlayerKey } from '../sharing';
import { REPO_ROOT } from './i18n-scan';

const INDEX: CatalogIndex = {
  numero: 3,
  ouvert: false,
  createurs: [
    { id: 'c_zeta', nom: 'Zeta Pinball', soutien: 'https://ko-fi.com/zeta' },
    { id: 'c_comete', nom: 'Atelier Comète' },
    { id: 'c_vide', nom: 'Sans création', soutien: 'https://example.com/don' },
  ],
  oeuvres: [
    { id: 'o_un', titre: 'Un', createur: 'c_zeta' },
    { id: 'o_deux', titre: 'Deux', createur: 'c_zeta' },
    { id: 'o_trois', titre: 'Trois', createur: 'c_comete' },
  ],
};

test('crédits du Catalogue : seuls les créateurs publiés figurent, par ordre alphabétique, avec leur lien s’ils l’ont activé', () => {
  assert.deepEqual(publishedCreators(INDEX), [
    { nom: 'Atelier Comète', creations: 1 },
    { nom: 'Zeta Pinball', creations: 2, soutien: 'https://ko-fi.com/zeta' },
  ]);
  assert.deepEqual(publishedCreators(undefined), [], 'borne non invitée : aucun index, aucun créateur');
});

test('crédits du Catalogue : le lien de soutien du sommaire signé est relu et nettoyé', () => {
  assert.equal(cleanSupportLink('https://ko-fi.com/zeta'), 'https://ko-fi.com/zeta');
  for (const mauvais of ['http://ko-fi.com/zeta', 'javascript:alert(1)', 'https://identifiant:secret' + '@ko-fi.com/', 'https://localhost/', 'ko-fi.com/zeta', `https://ko-fi.com/${'a'.repeat(200)}`, 'https://ko-fi.com/\u0007', 42, undefined]) {
    assert.equal(cleanSupportLink(mauvais), undefined, String(mauvais));
  }
  const admin = createPlayerKey();
  const doc = signPreviewIndex(admin.privateKey, {
    numero: 1,
    createurs: [
      { id: 'c_zeta', nom: 'Zeta Pinball', soutien: 'https://ko-fi.com/zeta' },
      { id: 'c_louche', nom: 'Louche', soutien: 'javascript:alert(1)' },
    ],
    oeuvres: [
      { id: 'o_un', titre: 'Un', createur: 'c_zeta' },
      { id: 'o_deux', titre: 'Deux', createur: 'c_louche' },
    ],
  });
  const index = readPreviewIndex(doc, admin.publicKey);
  assert.ok(index);
  assert.deepEqual(publishedCreators(index), [
    { nom: 'Louche', creations: 1 },
    { nom: 'Zeta Pinball', creations: 1, soutien: 'https://ko-fi.com/zeta' },
  ]);
});

type Built = {
  heading: string;
  sections: { title?: string; rows: { label?: string; text?: string; detail?: string; action?: number; pick?: boolean }[] }[];
  actions: { label: string; run(): void }[];
  remote?: { url: string };
  remoteWording?: { offer: string; offerLines: string[] };
};

function creditsMenu(creators: (() => unknown) | undefined) {
  const { createCreditsMenu } = require(path.join(REPO_ROOT, 'app', 'dist', 'credits-menu.js')) as {
    createCreditsMenu(host: unknown): { systemItem: { run(): void } };
  };
  const shown: Built[] = [];
  const menu = createCreditsMenu({
    library: { openCustom: (build: () => Built) => void shown.push(build()), openSystem: () => {} },
    input: () => ({}),
    tables: () => [],
    openSheet: () => {},
    browse: () => false,
    ...(creators ? { creators } : {}),
  });
  menu.systemItem.run();
  return shown;
}

test('crédits du Catalogue : la page « La communauté » liste les créateurs publiés ; le lien de soutien ouvre son QR code', () => {
  setLanguage('fr');
  const shown = creditsMenu(() => publishedCreators(INDEX));
  const page = shown[0]!;
  const section = page.sections.find((s) => s.title === 'Créateurs du Catalogue');
  assert.ok(section, 'section des créateurs');
  assert.deepEqual(section.rows.map((r) => [r.label, r.text, Boolean(r.pick)]), [
    ['Atelier Comète', '1 création publiée', false],
    ['Zeta Pinball', '2 créations publiées', true],
  ]);
  const zeta = section.rows[1]!;
  assert.equal(page.actions[zeta.action!]!.label, 'Zeta Pinball');
  page.actions[zeta.action!]!.run();
  const support = shown[1]!;
  assert.equal(support.remote?.url, 'https://ko-fi.com/zeta');
  assert.match(support.remoteWording!.offerLines[0]!, /Le don va directement à Zeta Pinball/);
  // Pas de lien activé : pas de ligne cliquable, pas d'action.
  assert.equal(page.actions.filter((a) => a.label === 'Atelier Comète').length, 0);
});

test('crédits du Catalogue : borne non invitée, la page « La communauté » ne change pas', () => {
  setLanguage('fr');
  for (const creators of [undefined, () => []]) {
    const page = creditsMenu(creators)[0]!;
    assert.equal(page.sections.some((s) => s.title === 'Créateurs du Catalogue'), false);
    assert.deepEqual(page.sections.map((s) => s.title), ['Sur ta borne', 'Les logiciels', 'Les bases et les sites']);
  }
});
