// Fil d'un échange avec un joueur (demande du 09/12/2026) : un « MERCI !!! » reçu seul a été lu sans le
// reste de l'échange, parce que rien ne reliait un rapport à ses voisins hors de la fenêtre de gestion.
// Invariants : chaque message d'un fil porte un identifiant de rapport (le sien pour le joueur, celui
// auquel l'équipe répond, déduit pour les réponses anciennes) ; à partir de n'importe quel rapport du fil,
// on retrouve tout l'échange et les autres fils de la même borne ; la ligne de commande et la fenêtre
// lisent le même dossier, même depuis un worktree ; une réponse envoyée garde son rapport ; un fil se
// complète en déchiffrant les rapports qui manquent.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'fil.cjs'));
const skip = !present && 'démonstration interne absente';

const FIL = 'AAAAAAAAAAAAAAAAAAAAAA';
const AUTRE = 'BBBBBBBBBBBBBBBBBBBBBB';
const BORNE = 'Xa81kQ02pLmn';

function dossier(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-fil-retours-'));
  const rapport = (id: string, at: number, fil: string, kind: string, text: string, zip = false) => {
    fs.mkdirSync(path.join(dir, id), { recursive: true });
    fs.writeFileSync(path.join(dir, id, 'enveloppe.json'), JSON.stringify({ v: 1, kind, text, at, fil, borne: BORNE, version: '0.2.5', who: { name: 'Pilote Néon', country: 'FR' } }));
    if (zip) fs.writeFileSync(path.join(dir, id, 'rapport.zip'), 'zip');
  };
  rapport('rapA000001', 1000, FIL, 'report', 'Écran flou', true);
  rapport('rapA000002', 1100, AUTRE, 'report', 'ROM en échec');
  rapport('rapA000003', 3000, FIL, 'message', 'J’ai commandé un adaptateur');
  rapport('rapA000004', 5000, FIL, 'message', 'MERCI !!!');
  fs.mkdirSync(path.join(dir, 'fils'));
  // Une réponse d'avant le 09/12/2026 (sans rapport) et une récente (avec).
  fs.writeFileSync(
    path.join(dir, 'fils', `${FIL}.json`),
    JSON.stringify([
      { id: 'rep0000001', at: 2000, text: 'Prends la définition recommandée.' },
      { id: 'rep0000002', at: 4000, text: 'Bonne idée.', rapport: 'rapA000003' },
    ]),
  );
  return dir;
}

test('fil des retours : chaque message porte son rapport, à partir de n’importe lequel on retrouve tout', { skip }, () => {
  const f = require(path.join(DIR, 'fil.cjs'));
  const dir = dossier();
  try {
    const msgs = f.messagesDuFil(dir, FIL);
    assert.deepEqual(
      msgs.map((m: { from: string; id: string }) => `${m.from}:${m.id}`),
      ['joueur:rapA000001', 'equipe:rep0000001', 'joueur:rapA000003', 'equipe:rep0000002', 'joueur:rapA000004'],
      'messages du joueur et de l’équipe, dans l’ordre',
    );
    for (const m of msgs) assert.match(String(m.rapport), /^rapA00000\d$/, `${m.id} porte un identifiant de rapport`);
    assert.equal(msgs[1].rapport, 'rapA000001', 'réponse ancienne : rattachée au message qui la précède');
    assert.equal(msgs[1].deduit, true);
    assert.equal(msgs[3].rapport, 'rapA000003', 'réponse récente : son rapport gardé');
    assert.equal(msgs[3].deduit, undefined);

    // Le dernier « MERCI !!! » suffit à retrouver tout l'échange, et l'autre fil de la borne.
    for (const ref of ['rapA000004', 'rapA000001', FIL]) {
      const h = f.historique(dir, ref);
      assert.equal(h.fil, FIL, ref);
      assert.equal(h.messages.length, 5, ref);
      assert.deepEqual(h.autresFils.map((x: { fil: string; rapports: string[] }) => [x.fil, x.rapports]), [[AUTRE, ['rapA000002']]], ref);
    }
    const texte = f.texteHistorique(f.historique(dir, 'rapA000004'));
    assert.match(texte, /rapport rapA000004 .*◀ rapport demandé/, 'le rapport demandé est repéré');
    assert.match(texte, /en réponse au rapport rapA000001 \(déduit\)/);
    assert.match(texte, /rapport rapA000001 · rapport · v0\.2\.5 · rapport technique joint/);
    assert.match(texte, /Autres fils de la même borne :\n {2}B{22}/);
    assert.throws(() => f.historique(dir, 'rapZZZZZZZ'), /pas encore déchiffré/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fil des retours : les rapports manquants sont déchiffrés, les présents laissés', { skip }, async () => {
  const f = require(path.join(DIR, 'fil.cjs'));
  const dir = dossier();
  try {
    const ouverts: string[] = [];
    const faits = await f.completer(dir, ['rapA000001', 'rapA000009', 'rapA000008', 'pas-un-id'], async (id: string) => {
      ouverts.push(id);
      if (id === 'rapA000008') throw new Error('illisible');
    });
    assert.deepEqual(ouverts, ['rapA000009', 'rapA000008']);
    assert.deepEqual(faits, ['rapA000009'], 'un rapport illisible ne bloque pas le fil');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fil des retours : la console et la fenêtre lisent le même dossier, même depuis un worktree', { skip }, () => {
  const f = require(path.join(DIR, 'fil.cjs'));
  const depot = path.join('D:', 'depot');
  assert.equal(f.dossierRetours(path.join(depot, '.claude', 'worktrees', 'essai')), path.join(depot, 'tmp', 'retours'));
  assert.equal(f.dossierRetours(depot), path.join(depot, 'tmp', 'retours'));
  assert.equal(f.dossierRetours(path.join(depot, '.claude', 'worktrees', 'essai'), true), path.join(depot, '.claude', 'worktrees', 'essai', 'tmp', 'retours'), 'la démonstration garde sa copie');
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  const cli = fs.readFileSync(path.join(REPO_ROOT, 'interne', 'retours.mjs'), 'utf8');
  assert.match(main, /filLib\.dossierRetours\(root, demo\)/, 'fenêtre');
  assert.match(cli, /filLib\.dossierRetours\(root\)/, 'ligne de commande');
  assert.doesNotMatch(cli, /path\.join\(root, 'tmp', 'retours'/, 'plus de dossier propre à la copie');
  // Une réponse envoyée garde le rapport auquel elle répond ; « lire <id> » montre le fil entier.
  assert.match(main, /text, rapport: last\.id \}/);
  assert.match(cli, /if \(ids\.length\) for \(const id of ids\) await fil\(id\)/);
});
