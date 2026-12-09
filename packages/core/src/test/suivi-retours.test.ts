// Suivi des rapports par l'équipe (demande du 09/12/2026) : un statut donné à la main (à traiter, traité,
// aucun par défaut) et le nombre de messages de l'échange de chaque rapport.
// Invariants : un rapport sans statut n'apparaît pas dans le fichier ; retirer le statut le rend normal ;
// un statut inconnu, un identifiant invalide ou un fichier abîmé ne cassent rien ; le compte d'un fil
// additionne les messages du joueur et les réponses de l'équipe ; la fenêtre et la ligne de commande
// lisent le même fichier.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'suivi.cjs'));
const skip = !present && 'démonstration interne absente';

const FIL = 'AAAAAAAAAAAAAAAAAAAAAA';
const AUTRE = 'BBBBBBBBBBBBBBBBBBBBBB';

type Suivi = {
  STATUTS: string[];
  lireStatuts(dir: string): Record<string, { statut: string; at: number }>;
  changerStatut(dir: string, id: string, statut: string | null, ecrire: (f: string, t: string) => void, now?: number): Record<string, { statut: string; at: number }>;
  messagesParFil(dir: string): Record<string, number>;
  fichierStatuts(dir: string): string;
};

const charger = (): Suivi => require(path.join(DIR, 'suivi.cjs'));
const ecrire = (f: string, t: string) => fs.writeFileSync(f, t);

function dossier(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-suivi-retours-'));
  const rapport = (id: string, at: number, fil: string | undefined, kind: string) => {
    fs.mkdirSync(path.join(dir, id), { recursive: true });
    fs.writeFileSync(path.join(dir, id, 'enveloppe.json'), JSON.stringify({ v: 1, kind, text: 'x', at, ...(fil ? { fil } : {}) }));
  };
  rapport('rapA000001', 1000, FIL, 'report');
  rapport('rapA000002', 1100, AUTRE, 'report');
  rapport('rapA000003', 3000, FIL, 'message');
  rapport('rapA000004', 4000, undefined, 'crash');
  fs.mkdirSync(path.join(dir, 'fils'));
  fs.writeFileSync(path.join(dir, 'fils', `${FIL}.json`), JSON.stringify([{ id: 'rep0000001', at: 2000, text: 'Réponse', rapport: 'rapA000001' }]));
  return dir;
}

test('statut : à traiter, traité, puis retiré ; seuls les rapports suivis sont retenus', { skip }, () => {
  const s = charger();
  const dir = dossier();
  try {
    assert.deepEqual(s.lireStatuts(dir), {}, 'aucun statut par défaut');
    s.changerStatut(dir, 'rapA000001', 'a-traiter', ecrire, 10);
    s.changerStatut(dir, 'rapA000002', 'traite', ecrire, 20);
    assert.deepEqual(s.lireStatuts(dir), { rapA000001: { statut: 'a-traiter', at: 10 }, rapA000002: { statut: 'traite', at: 20 } });
    s.changerStatut(dir, 'rapA000001', 'traite', ecrire, 30);
    assert.equal(s.lireStatuts(dir).rapA000001?.statut, 'traite');
    const apres = s.changerStatut(dir, 'rapA000001', null, ecrire);
    assert.deepEqual(Object.keys(apres), ['rapA000002'], 'retirer le statut rend le rapport normal');
    assert.deepEqual(s.lireStatuts(dir), apres, 'ce qui est rendu est ce qui est écrit');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('statut : refus des valeurs inconnues, fichier abîmé sans conséquence', { skip }, () => {
  const s = charger();
  const dir = dossier();
  try {
    assert.throws(() => s.changerStatut(dir, 'rapA000001', 'urgent', ecrire), /statut inconnu/);
    assert.throws(() => s.changerStatut(dir, '../x', 'traite', ecrire), /identifiant invalide/);
    assert.equal(fs.existsSync(s.fichierStatuts(dir)), false, 'un refus n’écrit rien');
    fs.writeFileSync(s.fichierStatuts(dir), '{ abîmé');
    assert.deepEqual(s.lireStatuts(dir), {});
    fs.writeFileSync(s.fichierStatuts(dir), JSON.stringify({ rapA000001: { statut: 'urgent' }, '../x': { statut: 'traite' }, rapA000002: { statut: 'traite', at: 5 } }));
    assert.deepEqual(s.lireStatuts(dir), { rapA000002: { statut: 'traite', at: 5 } }, 'les entrées inconnues sont ignorées');
    s.changerStatut(dir, 'rapA000003', 'a-traiter', ecrire, 6);
    assert.deepEqual(Object.keys(s.lireStatuts(dir)).sort(), ['rapA000002', 'rapA000003']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('messages : le compte d’un fil additionne le joueur et l’équipe', { skip }, () => {
  const s = charger();
  const dir = dossier();
  try {
    assert.deepEqual(s.messagesParFil(dir), { [FIL]: 3, [AUTRE]: 1 }, 'deux messages du joueur et une réponse ; un seul message ; le plantage sans fil n’est pas compté ici');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fenêtre et ligne de commande partagent le suivi', { skip }, () => {
  const main = fs.readFileSync(path.join(DIR, 'main.cjs'), 'utf8');
  const cli = fs.readFileSync(path.join(REPO_ROOT, 'interne', 'retours.mjs'), 'utf8');
  assert.match(main, /require\('\.\/suivi\.cjs'\)/);
  assert.match(main, /suivi\.changerStatut\(reportsDir,[^\n]*core\.writeFileAtomic\)/, 'écriture atomique dans le dossier partagé');
  assert.match(cli, /suivi\.cjs/);
  assert.match(cli, /suivi\.changerStatut\(reportsDir,/);
});
