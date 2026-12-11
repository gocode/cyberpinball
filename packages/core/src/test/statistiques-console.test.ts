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
  assert.match(html, /src="statistiques-direct\.js"/);
  assert.ok(html.indexOf('statistiques-direct.js') < html.indexOf('"statistiques.js"'), 'le bloc direct se charge avant la page, qui s’en sert');
  assert.match(read('interne', 'gestion-retours', 'preload.cjs'), /statistiques: ask\('statistiques'\)/);
  const app = read('interne', 'gestion-retours', 'app.js');
  assert.match(app, /'statistiques'\];/, 'la scène figure dans la liste des captures');
  assert.match(app, /window\.sceneStatistiques\(\)/);
  const main = read('interne', 'gestion-retours', 'main.cjs');
  assert.match(main, /handle\('statistiques'/);
  assert.match(main, /call\('GET', route\)/, 'la route avec sa requête passe par call, donc par la signature');
});

test('le code de l’onglet ne construit pas de HTML et n’écrit aucun style en ligne', { skip }, () => {
  for (const fichier of ['statistiques.js', 'statistiques-direct.js']) {
    const js = read('interne', 'gestion-retours', fichier);
    for (const bad of [/innerHTML/, /outerHTML/, /insertAdjacentHTML/, /document\.write/, /setAttribute\(\s*['"]style['"]/, /\bstyle\s*:\s*['"`]/, /cssText/]) assert.doesNotMatch(js, bad, `${fichier} ${bad}`);
  }
  assert.doesNotMatch(read('interne', 'gestion-retours', 'statistiques.css'), /@import|url\(\s*['"]?https?:/);
});

test('la route porte la période et le service accepte la signature de ce chemin avec sa requête', { skip }, async () => {
  const { periode, PERIODES } = require(path.join(DIR, 'statistiques-route.cjs')) as { periode(j: number | string, now?: number): { from: string; to: string; route: string }; PERIODES: number[] };
  assert.deepEqual(PERIODES, [7, 30, 395], '7 jours, 30 jours et 13 mois');
  const p = periode(30, NOW);
  assert.equal(p.to, '2026-12-10');
  assert.equal(p.from, '2026-11-11');
  assert.equal(p.route, '/api/admin/statistiques?from=2026-11-11&to=2026-12-10');
  assert.equal(periode(395, NOW).from, '2025-11-11', '13 mois = 395 jours, sous les 400 jours que le service accepte');
  assert.throws(() => periode(31, NOW), /période/);
  assert.throws(() => periode(90, NOW), /période/, 'les anciennes périodes ne sont plus offertes');
  assert.deepEqual([periode('aujourdhui', NOW).from, periode('aujourdhui', NOW).to], ['2026-12-10', '2026-12-10']);
  assert.deepEqual([periode('hier', NOW).from, periode('hier', NOW).to], ['2026-12-09', '2026-12-09']);
  assert.equal(periode('2026-11-03', NOW).route, '/api/admin/statistiques?from=2026-11-03&to=2026-11-03', 'un jour choisi');
  assert.throws(() => periode('2026-12-11', NOW), /futur/, 'pas de jour à venir');
  assert.throws(() => periode('2026-02-30', NOW), /période/, 'ni de date qui n’existe pas');

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const env = { RETOURS: memoryD1(), ADMIN_PUBLIC_KEY: Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex'), LIMITE: { async limit() { return { success: true }; } } };
  const worker = (await import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href)) as { default: { fetch(r: Request, e: unknown, c: unknown, now?: number): Promise<Response> } };
  const get = (route: string, signed: string) => worker.default.fetch(new Request(new URL(route, 'https://t.cyberpinball.com'), { headers: signFeedbackAdmin(pem, 'GET', signed, '', NOW) }), env, {}, NOW);
  assert.equal((await get(p.route, p.route)).status, 200, 'chemin et requête signés : accepté');
  for (const spec of ['aujourdhui', 'hier', '2026-11-03', 7, 395]) assert.equal((await get(periode(spec, NOW).route, periode(spec, NOW).route)).status, 200, `période ${spec} acceptée par le service`);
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

test('la démonstration du réseau : 25 bornes en ligne au plus, des pays et des versions, des trous, aucun pseudo', { skip }, () => {
  const simule = require(path.join(REPO_ROOT, 'interne', 'demos', 'statistiques-simule.cjs')) as { periode: (from: string, to: string, now: number) => Record<string, any>; maintenant: (now: number) => Record<string, any> };
  const soir = Date.UTC(2026, 11, 10, 21, 10);
  const m = simule.maintenant(soir);
  assert.ok(m.reseau.ouvert && m.reseau.enLigne > 0 && m.reseau.enLigne <= 25 && m.reseau.enPartie <= m.reseau.enLigne);
  assert.ok(m.reseau.pays.length >= 5, 'plusieurs pays');
  assert.equal(m.reseau.pays.reduce((n: number, p: { enLigne: number }) => n + p.enLigne, 0), m.reseau.enLigne, 'les pays font le total');
  assert.ok(m.versions.length >= 3, 'plusieurs versions');
  assert.ok(m.courbeJour.reseau.length > 100 && m.courbeJour.bornes.length > 0);
  assert.ok(m.pics.reseau <= 25 && m.pics.reseau >= m.reseau.enLigne, 'le pic est au moins le chiffre du moment');
  assert.doesNotMatch(JSON.stringify(m), /pseudo|publicKey|"key"/i, 'seulement des comptes');
  const nuit = simule.maintenant(Date.UTC(2026, 11, 10, 3, 30));
  assert.equal(nuit.reseau.ouvert, false, 'la console fermée la nuit ne mesure rien…');
  assert.equal(nuit.reseau.enLigne, null, '…et ne dit pas zéro');
  const jour = simule.periode('2026-12-10', '2026-12-10', soir);
  assert.equal(jour.evolution.pics.length, 1);
  assert.ok(jour.courbe.reseau.points.length > 0 && jour.courbe.reseau.pas === 5, 'un jour : un point toutes les 5 minutes');
  assert.ok(jour.courbe.reseau.points.every((p: { m: number }, i: number, a: { m: number }[]) => i === 0 || p.m > (a[i - 1]?.m ?? 0)));
  const mois = simule.periode('2026-11-11', '2026-12-10', soir);
  assert.equal(mois.courbe, null, 'au-delà de sept jours, seulement le pic par jour');
  assert.ok(mois.evolution.pics.some((p: { reseau: number | null }) => p.reseau === null), 'avant l’ouverture de la console, pas de mesure');
  assert.ok(mois.evolution.pics.some((p: { reseau: number | null }) => typeof p.reseau === 'number'));
  assert.ok(mois.reseau.pays.length >= 5 && mois.reseau.releves > 0);
});
