// Recherche de la gestion des retours (demande du 26/11/2026) : dans les rapports privés, la recherche ne
// trouvait que le numéro de borne. Elle cherche désormais dans le texte et le titre, le pseudo du joueur,
// la table, l'empreinte, et dans les propositions (titre, description, auteur).
// Invariants : tous les mots doivent figurer, sans tenir compte des accents ni de la casse ; une
// recherche vide garde tout ; la page charge le module avant son script ; les deux listes s'en servent.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'recherche.js'));

test('gestion des retours : la recherche trouve texte, titre, pseudo et table des rapports', { skip: !present && 'démonstration interne absente' }, () => {
  const r = require(path.join(DIR, 'recherche.js'));
  const env = {
    kind: 'report',
    text: 'Le DMD reste noir\n\nÉcran éteint après la mise à jour.',
    table: 'Glass Lagoon',
    who: { name: 'Pilote Néon', country: 'FR' },
    borne: 'Xa81kQ02pLmn',
    signature: 'diagnostic:dmd-noir:glass-lagoon',
  };
  const champs = r.champsRapport(env, ['rapA000004']);
  assert.ok(r.correspond('dmd noir', champs), 'titre');
  assert.ok(r.correspond('ecran eteint', champs), 'description, sans accents');
  assert.ok(r.correspond('neon', champs), 'pseudo du joueur, sans accent');
  assert.ok(r.correspond('PILOTE lagoon', champs), 'pseudo et table, casse ignorée');
  assert.ok(r.correspond('', champs), 'recherche vide');
  assert.ok(!r.correspond('dmd bleu', champs), 'tous les mots doivent figurer');
  assert.ok(!r.correspond('x', r.champsRapport(undefined)), 'enveloppe absente');

  const p = { id: 'p1', title: 'Mode nuit', text: 'Baisser la lumière', author: { name: 'Lucie', country: 'BE' } };
  assert.ok(r.correspond('lucie', r.champsProposition(p)), 'auteur d’une proposition');
  assert.ok(r.correspond('lumiere nuit', r.champsProposition(p)));
});

// Demande du 09/12/2026 : la recherche ignorait le contenu des échanges. Un rapport est trouvé par un mot
// de n'importe quel message de son fil (autre message du joueur, réponse de l'équipe), jamais d'un autre fil.
test('gestion des retours : la recherche trouve un rapport par les messages de son échange', { skip: !present && 'démonstration interne absente' }, () => {
  const r = require(path.join(DIR, 'recherche.js'));
  const fil = 'DemoFil0000000000000a1';
  const rapport = { kind: 'report', fil, text: 'Le nudge ne fait rien' };
  const enveloppes = [rapport, { kind: 'message', fil, text: 'Toujours rien avec la DudesCab' }, { kind: 'message', fil: 'AutreFil00000000000000', text: 'Pinscape' }, undefined];
  const champs = (equipe: string[]) => r.champsRapport(rapport, r.champsEchange(fil, enveloppes, equipe));
  assert.ok(r.correspond('dudescab', champs([])), 'autre message du joueur dans le fil');
  assert.ok(r.correspond('force nudge', champs(['Monte la force du nudge à 4'])), 'réponse de l’équipe');
  assert.ok(!r.correspond('pinscape', champs([])), 'jamais un message d’un autre fil');
  assert.deepEqual(r.champsEchange(undefined, enveloppes, ['x']), [], 'sans fil, pas d’échange');

  const app = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  assert.match(app, /recherche\.champsEchange\(env\.fil,/, 'la liste des rapports cherche dans l’échange');
  assert.match(fs.readFileSync(path.join(DIR, 'preload.cjs'), 'utf8'), /reponsesEquipe: ask\('reponses-equipe'\)/);
  assert.match(fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8'), /handle\('reponses-equipe'/);
});

test('gestion des retours : la page charge la recherche et les deux listes s’en servent', { skip: !present && 'démonstration interne absente' }, () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  assert.ok(html.indexOf('src="recherche.js"') >= 0 && html.indexOf('src="recherche.js"') < html.indexOf('src="app.js"'));
  const app = fs.readFileSync(path.join(DIR, 'app.js'), 'utf8');
  assert.match(app, /recherche\.correspond\(f\.q, recherche\.champsProposition\(p\)\)/);
  assert.match(app, /recherche\.correspond\(q, recherche\.champsRapport\(env,/);
});
