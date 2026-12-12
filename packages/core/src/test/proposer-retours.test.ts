// Proposer au nom de l'équipe depuis la gestion des retours (demande du 12/12/2026) : la fenêtre savait trier,
// corriger et fusionner les propositions des joueurs, jamais en écrire une.
// Invariants : la proposition part par la porte des bornes, signée par la clé de l'équipe, et le vrai service
// l'accepte avec une voix et le nom de l'équipe, sans jamais rendre la clé publique ; une saisie mauvaise ou un
// refus du service donnent une raison lisible ; les propositions proches excluent les masquées et les fusionnées ;
// la page a son bouton, son script et les demandes du pont que le processus principal sait servir.
// Rien ne sort sur le vrai réseau : le Worker tourne en mémoire, sur une fausse D1.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './i18n-scan';
import { memoryD1 } from './fausse-d1';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const skip = !fs.existsSync(path.join(DIR, 'proposer.cjs')) && 'démonstration interne absente';
const core = require('../index');

const cle = (): string => crypto.generateKeyPairSync('ed25519').privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();

/** Le vrai Worker en mémoire, appelé comme le ferait fetch. */
async function service() {
  const w = await import(pathToFileURL(path.join(REPO_ROOT, 'packages', 'service-telephone', 'worker.mjs')).href);
  const env = {
    ADRESSES: { get: async () => null, put: async () => undefined, delete: async () => undefined },
    ASSETS: { fetch: async () => new Response('page', { status: 200 }) },
    RETOURS: memoryD1(),
  };
  return (url: string, init?: RequestInit): Promise<Response> => w.default.fetch(new Request(url, init), env, {}, Date.now());
}
const origin = 'https://t.cyberpinball.com';

test('proposer : le service accepte la proposition signée par la clé de l’équipe, avec son nom et une voix', { skip }, async () => {
  const p = require(path.join(DIR, 'proposer.cjs'));
  const envoyer = await service();
  const signPrivate = cle();
  const id = await p.publier({ core, signPrivate, origin, envoyer, saisie: { kind: 'improvement', title: '  Régler   deux boutons ', text: 'Un bouton maintenu,\r\npuis un autre.' } });
  const texte = await (await envoyer(`${origin}/api/propositions`)).text();
  const [lue] = JSON.parse(texte).propositions;
  assert.equal(lue.id, id);
  assert.equal(lue.kind, 'improvement');
  assert.equal(lue.title, 'Régler deux boutons');
  assert.equal(lue.text, 'Un bouton maintenu,\npuis un autre.');
  assert.equal(lue.votes, 1);
  assert.equal(lue.author?.name, p.EQUIPE);
  assert.ok(!texte.includes(p.cleEquipe(signPrivate).publicKey), 'la clé publique de l’équipe ne ressort pas');
});

test('proposer : une saisie mauvaise n’est pas envoyée, un refus du service se lit', { skip }, async () => {
  const p = require(path.join(DIR, 'proposer.cjs'));
  const jamais = () => assert.fail('rien ne doit partir');
  const signPrivate = cle();
  const essai = (saisie: object, envoyer: unknown = jamais) => p.publier({ core, signPrivate, origin, envoyer, saisie });
  await assert.rejects(essai({ kind: 'idee', title: 'Un titre correct' }), /nature inconnue/);
  await assert.rejects(essai({ kind: 'bug', title: 'abc' }), /titre/);
  await assert.rejects(essai({ kind: 'bug', title: 'Un titre correct', text: 'x'.repeat(core.PROPOSAL_TEXT_MAX + 1) }), /description/);

  // Le plafond du jour, rendu par le vrai service.
  const envoyer = await service();
  const t = Date.now();
  for (let i = 0; i < 5; i++) await p.publier({ core, signPrivate, origin, envoyer, t: t + i, saisie: { kind: 'bug', title: `Proposition numéro ${i}` } });
  await assert.rejects(p.publier({ core, signPrivate, origin, envoyer, t: t + 9, saisie: { kind: 'bug', title: 'La sixième du jour' } }), /cinq propositions par jour/);
});

test('proposer : les propositions proches se montrent, jamais une masquée ni une fusionnée', { skip }, () => {
  const p = require(path.join(DIR, 'proposer.cjs'));
  const base = { lang: 'fr', votes: 1, text: '', hidden: false, merged_into: null };
  const liste = [
    { ...base, id: 'a', title: 'Enregistrer les scores à deux sur le même pincab', votes: 7 },
    { ...base, id: 'b', title: 'Scores à deux sur le pincab', hidden: true },
    { ...base, id: 'c', title: 'Scores à deux sur le pincab', merged_into: 'a' },
    { ...base, id: 'd', title: 'Mode nuit' },
    { ...base, id: 'e', lang: 'en', title: 'Two players', translations: { fr: { title: 'Deux joueurs, scores sur un pincab' } } },
  ];
  const ids = p.proches(core, 'Jouer à deux profils sur le pincab, chacun ses scores', liste);
  assert.deepEqual([...ids].sort(), ['a', 'e']);
  assert.deepEqual(p.proches(core, '', liste), []);
});

test('proposer : la page a son bouton et son script, le pont et le processus principal servent ses demandes', { skip }, () => {
  const lire = (nom: string) => fs.readFileSync(path.join(DIR, nom), 'utf8');
  const page = lire('index.html');
  assert.match(page, /id="proposer"/);
  assert.ok(page.indexOf('src="proposer.js"') > page.indexOf('src="app.js"'), 'chargé après app.js, dont il se sert');
  for (const nom of ['proposer', 'proches']) {
    assert.ok(lire('preload.cjs').includes(`ask('${nom}')`), `pont : ${nom}`);
    assert.ok(lire('main.cjs').includes(`handle('${nom}'`), `processus principal : ${nom}`);
  }
});

// Trouvé en ajoutant le formulaire : h() écrivait aria-pressed="" pour vrai, la feuille de style attend "true",
// et aucun sélecteur de la console ne montrait le choix en cours (nature, état, suivi).
test('gestion des retours : h() écrit les états aria en toutes lettres, le choix en cours se voit', { skip }, () => {
  const source = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8').replace(/\r\n/g, '\n');
  const corps = /^function h\(tag, attrs, \.\.\.children\) \{\n[\s\S]*?^\}/m.exec(source)?.[0];
  assert.ok(corps, 'h() trouvée');
  const attributs = (attrs: object) => {
    const lus: Record<string, string> = {};
    const el = { setAttribute: (k: string, v: string) => (lus[k] = v), addEventListener: () => undefined, append: () => undefined };
    new Function('document', 'Node', `${corps}; return h;`)({ createElement: () => el }, class {})('button', attrs);
    return lus;
  };
  assert.deepEqual(attributs({ 'aria-pressed': true, disabled: true }), { 'aria-pressed': 'true', disabled: '' });
  assert.deepEqual(attributs({ 'aria-pressed': false, disabled: false, 'aria-label': undefined }), { 'aria-pressed': 'false' });
});
