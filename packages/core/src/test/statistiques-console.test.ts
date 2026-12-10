// Onglet Statistiques de la console d'administration interne (interne/gestion-retours).
//
// Invariants fixés ici :
// - la page branche l'onglet, la section, la feuille de style et le script, le pont (preload) et la scène de capture ;
// - le code de l'onglet n'a aucun HTML construit (innerHTML, insertAdjacentHTML) ni style en ligne (la page a une
//   Content-Security-Policy qui l'interdit) ;
// - la route demandée au service porte sa requête, et c'est ce chemin complet que la console signe : le service
//   (Worker) accepte cette signature et rend le tableau de bord ; le démo a la forme que la page lit.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { signFeedbackAdmin } from '../index';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const DIR = path.join(REPO_ROOT, 'interne', 'gestion-retours');
const present = fs.existsSync(path.join(DIR, 'statistiques.js'));
const skip = !present && 'démonstration interne absente';
const read = (...p: string[]) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
const NOW = Date.UTC(2026, 11, 10, 12);

test('la console branche l’onglet Statistiques (page, pont, scène)', { skip }, () => {
  const html = read('interne', 'gestion-retours', 'index.html');
  assert.match(html, /data-vue="statistiques"/);
  assert.match(html, /id="vue-statistiques"/);
  assert.match(html, /href="statistiques\.css"/);
  assert.match(html, /src="statistiques\.js"/);
  assert.match(read('interne', 'gestion-retours', 'preload.cjs'), /statistiques: ask\('statistiques'\)/);
  const app = read('interne', 'gestion-retours', 'app.js');
  assert.match(app, /'statistiques'\];/, 'la scène figure dans la liste des captures');
  assert.match(app, /window\.sceneStatistiques\(\)/);
  const main = read('interne', 'gestion-retours', 'main.cjs');
  assert.match(main, /handle\('statistiques'/);
  assert.match(main, /call\('GET', route\)/, 'la route avec sa requête passe par call, donc par la signature');
});

test('le code de l’onglet ne construit pas de HTML et n’écrit aucun style en ligne', { skip }, () => {
  const js = read('interne', 'gestion-retours', 'statistiques.js');
  for (const bad of [/innerHTML/, /outerHTML/, /insertAdjacentHTML/, /document\.write/, /setAttribute\(\s*['"]style['"]/, /\bstyle\s*:\s*['"`]/, /cssText/]) assert.doesNotMatch(js, bad, String(bad));
  assert.doesNotMatch(read('interne', 'gestion-retours', 'statistiques.css'), /@import|url\(\s*['"]?https?:/);
});

test('la route porte la période et le service accepte la signature de ce chemin avec sa requête', { skip }, async () => {
  const { periode, PERIODES } = require(path.join(DIR, 'statistiques-route.cjs')) as { periode(j: number, now?: number): { from: string; to: string; route: string }; PERIODES: number[] };
  assert.deepEqual(PERIODES, [7, 30, 90, 365]);
  const p = periode(30, NOW);
  assert.equal(p.to, '2026-12-10');
  assert.equal(p.from, '2026-11-11');
  assert.equal(p.route, '/api/admin/statistiques?from=2026-11-11&to=2026-12-10');
  assert.equal(periode(365, NOW).from, '2025-12-11');
  assert.throws(() => periode(31, NOW), /période/);

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const env = { RETOURS: memoryD1(), ADMIN_PUBLIC_KEY: Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex'), LIMITE: { async limit() { return { success: true }; } } };
  const worker = (await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as { default: { fetch(r: Request, e: unknown, c: unknown, now?: number): Promise<Response> } };
  const get = (route: string, signed: string) => worker.default.fetch(new Request(new URL(route, 'https://t.cyberpinball.com'), { headers: signFeedbackAdmin(pem, 'GET', signed, '', NOW) }), env, {}, NOW);
  assert.equal((await get(p.route, p.route)).status, 200, 'chemin et requête signés : accepté');
  assert.equal((await get(p.route, '/api/admin/statistiques')).status, 403, 'signer le chemin sans sa requête est refusé : la requête fait partie de la signature');
});

test('les données de démonstration ont la forme que la page lit', { skip }, () => {
  const simule = (require(path.join(REPO_ROOT, 'interne', 'demos', 'statistiques-simule.cjs')) as { periode: (from: string, to: string, now: number) => Record<string, any> }).periode;
  const d = simule('2026-11-11', '2026-12-10', NOW);
  for (const k of ['periode', 'jours', 'semaines', 'pays', 'retention', 'rubriques', 'menus', 'tables', 'fonctions', 'versions', 'materiel', 'couverture', 'totaux']) assert.ok(k in d, k);
  assert.equal(d.jours.length, 30);
  assert.deepEqual(Object.keys(d.jours[0]).sort(), ['connexions', 'd', 'installations', 'joueurs', 'miseAJour', 'minutes', 'nouvelles', 'parties', 'plantages'].sort());
  assert.ok(d.jours.some((j: { minutes: number | null }) => j.minutes === null), 'des jours sans mesure (option coupée)');
  assert.ok(d.retention.every((c: { semaines: (number | null)[] }) => c.semaines.every((v) => v === null || (v >= 0 && v <= 1))));
  for (const m of Object.values(d.materiel) as { valeur: string; installations: number }[][]) assert.ok(m.every((x) => typeof x.valeur === 'string' && typeof x.installations === 'number'));
  assert.ok(d.tables.every((t: { nom: string }) => /^Table d'essai \d+$/.test(t.nom)), 'noms de tables inventés');
});
