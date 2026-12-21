// Alerte des quotas Cloudflare (service cp-quotas du VPS, 20/12/2026 : le quota KV a sauté sans que personne soit prévenu avant la coupure).
//
// Invariants fixés ici :
// - un seuil (50 %, puis 80 %) n'est annoncé qu'UNE fois par jour UTC et par quota, et repart à zéro le lendemain ;
// - une mesure impossible (API, jeton, champ GraphQL) prévient aussi (/fail), jamais de silence ; l'IA est facultative ;
// - le jeton ne figure ni dans le journal ni dans le ping ;
// - les parts se calculent sur les plafonds de l'offre gratuite (Workers 100 000, D1 100 000 / 5 M, KV 1 000 / 100 000).
// Rien ne sort sur le vrai réseau : faux GraphQL et faux ping injectés.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { SERVICE_DIR } from './fausse-d1';

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = () => import(pathToFileURL(path.join(SERVICE_DIR, 'vps-quotas', 'quotas.mjs')).href) as Promise<any>;

const NOW = Date.UTC(2026, 11, 20, 12, 0);
const TOKEN = 'jeton-secret-ne-doit-pas-fuir';

/** Un faux Cloudflare : répond à chaque requête GraphQL selon sa ressource, et note les pings. */
function faux(usage: { workers: number; ecrit: number; lu: number; kvEcrit: number; kvLu: number; ai?: number | 'erreur'; tout?: 'erreur' }) {
  const pings: { url: string; corps: string }[] = [];
  const fetchImpl = async (url: string, init: any) => {
    if (String(url).endsWith('/graphql')) {
      const q: string = JSON.parse(init.body).query;
      if (usage.tout === 'erreur') return new Response(JSON.stringify({ errors: [{ message: `refusé pour ${TOKEN}` }] }), { status: 400 });
      const compte = (x: unknown) => ({ data: { viewer: { accounts: [x] } } });
      let corps: unknown;
      if (q.includes('workersInvocationsAdaptive')) corps = compte({ workersInvocationsAdaptive: [{ sum: { requests: usage.workers } }] });
      else if (q.includes('d1AnalyticsAdaptiveGroups')) corps = compte({ d1AnalyticsAdaptiveGroups: [{ sum: { rowsRead: usage.lu, rowsWritten: usage.ecrit } }] });
      else if (q.includes('kvOperationsAdaptiveGroups'))
        corps = compte({ kvOperationsAdaptiveGroups: [{ sum: { requests: usage.kvEcrit }, dimensions: { actionType: 'write' } }, { sum: { requests: usage.kvLu }, dimensions: { actionType: 'read' } }] });
      else if (usage.ai === 'erreur' || usage.ai === undefined) return new Response(JSON.stringify({ errors: [{ message: 'unknown field' }] }), { status: 200 });
      else corps = compte({ aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: usage.ai } }] });
      return new Response(JSON.stringify(corps), { status: 200 });
    }
    pings.push({ url: String(url), corps: String(init?.body ?? '') });
    return new Response('OK', { status: 200 });
  };
  return { fetchImpl, pings };
}

function reglages() {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-quotas-'));
  return { CF_ACCOUNT_ID: 'compte123', CF_API_TOKEN: TOKEN, CP_QUOTAS_PING: 'https://hc-ping.invalid/abc', CP_QUOTAS_ETAT: path.join(dossier, 'etat.json') };
}

const calme = { workers: 1000, ecrit: 2000, lu: 50_000, kvEcrit: 10, kvLu: 100, ai: 50 };

test('sous 50 % : ping de réussite, aucune alerte, et les parts sont celles des plafonds gratuits', async () => {
  const q = await load();
  const f = faux(calme);
  const env = reglages();
  const lignes: string[] = [];
  const r = await q.surveiller(env, { now: NOW, fetchImpl: f.fetchImpl, sortie: (l: string) => lignes.push(l) });
  assert.equal(r.code, 0);
  assert.equal(f.pings.length, 1);
  assert.ok(f.pings[0]!.url.endsWith('/abc'), 'réussite : ping simple');
  assert.match(r.texte, /Workers : requêtes : 1 000 \/ 100 000 \(1,0 %\)/);
  assert.match(r.texte, /KV : écritures : 10 \/ 1 000/);
});

test('50 % puis 80 % : chaque seuil est annoncé une fois, jamais deux, par /fail avec le détail', async () => {
  const q = await load();
  const env = reglages();
  const passage = async (kvEcrit: number, heures = 12) => {
    const f = faux({ ...calme, kvEcrit });
    const r = await q.surveiller(env, { now: Date.UTC(2026, 11, 20, heures, 0), fetchImpl: f.fetchImpl, sortie: () => {} });
    return { r, pings: f.pings };
  };
  assert.ok((await passage(100)).pings[0]!.url.endsWith('/abc'));
  const a = await passage(520);
  assert.ok(a.pings[0]!.url.endsWith('/abc/fail'));
  assert.match(a.pings[0]!.corps, /KV : écritures 52 % \(seuil 50 %\)/);
  assert.ok((await passage(530, 13)).pings[0]!.url.endsWith('/abc'), 'même seuil, même jour : pas de deuxième alerte');
  const b = await passage(810, 14);
  assert.ok(b.pings[0]!.url.endsWith('/abc/fail'));
  assert.match(b.pings[0]!.corps, /seuil 80 %/);
  assert.ok((await passage(950, 15)).pings[0]!.url.endsWith('/abc'), 'déjà annoncé à 80 % : silence jusqu\'à minuit UTC');
});

test('le lendemain (jour UTC), les seuils repartent à zéro', async () => {
  const q = await load();
  const env = reglages();
  const f1 = faux({ ...calme, kvEcrit: 900 });
  await q.surveiller(env, { now: NOW, fetchImpl: f1.fetchImpl, sortie: () => {} });
  const f2 = faux({ ...calme, kvEcrit: 900 });
  await q.surveiller(env, { now: NOW + 3_600_000, fetchImpl: f2.fetchImpl, sortie: () => {} });
  assert.ok(f2.pings[0]!.url.endsWith('/abc'));
  const f3 = faux({ ...calme, kvEcrit: 900 });
  await q.surveiller(env, { now: NOW + 86_400_000, fetchImpl: f3.fetchImpl, sortie: () => {} });
  assert.ok(f3.pings[0]!.url.endsWith('/abc/fail'), 'nouveau jour UTC : nouvelle alerte');
});

test('D1 écritures et requêtes Worker comptent aussi ; un seul passage peut annoncer plusieurs quotas', async () => {
  const q = await load();
  const f = faux({ ...calme, workers: 85_000, ecrit: 55_000 });
  const r = await q.surveiller(reglages(), { now: NOW, fetchImpl: f.fetchImpl, sortie: () => {} });
  assert.equal(r.code, 0);
  assert.match(f.pings[0]!.corps, /Workers : requêtes 85 % \(seuil 80 %\)/);
  assert.match(f.pings[0]!.corps, /D1 : lignes écrites 55 % \(seuil 50 %\)/);
});

test('mesure impossible : /fail, code 1, et le jeton ne fuit ni dans le journal ni dans le ping', async () => {
  const q = await load();
  const f = faux({ ...calme, tout: 'erreur' });
  const lignes: string[] = [];
  const r = await q.surveiller(reglages(), { now: NOW, fetchImpl: f.fetchImpl, sortie: (l: string) => lignes.push(l) });
  assert.equal(r.code, 1);
  assert.ok(f.pings[0]!.url.endsWith('/abc/fail'));
  assert.ok(!f.pings[0]!.corps.includes(TOKEN) && !lignes.join('\n').includes(TOKEN) && !r.texte.includes(TOKEN));
});

test('l\'IA est facultative : son champ refusé n\'empêche ni la mesure ni le ping de réussite', async () => {
  const q = await load();
  const f = faux({ ...calme, ai: 'erreur' });
  const r = await q.surveiller(reglages(), { now: NOW, fetchImpl: f.fetchImpl, sortie: () => {} });
  assert.equal(r.code, 0);
  assert.ok(f.pings[0]!.url.endsWith('/abc'));
  assert.match(r.texte, /Workers AI : neurones : non mesuré/);
});

test('les plafonds et les seuils se règlent par le fichier de réglages', async () => {
  const q = await load();
  const f = faux({ ...calme, kvEcrit: 10 });
  await q.surveiller({ ...reglages(), QUOTA_KV_ECRITURES: '20' }, { now: NOW, fetchImpl: f.fetchImpl, sortie: () => {} });
  assert.ok(f.pings[0]!.url.endsWith('/abc/fail'), '10 sur 20 = 50 %');
  assert.deepEqual(q.seuilsDe({ CP_QUOTAS_SEUILS: '0.9,0.7' }), [0.7, 0.9]);
  assert.deepEqual(q.seuilsDe({ CP_QUOTAS_SEUILS: 'x' }), [0.5, 0.8]);
});

test('la projection de fin de journée est affichée (utile pour juger si le mur sera atteint avant minuit)', async () => {
  const q = await load();
  const f = faux({ ...calme, workers: 30_000 });
  const r = await q.surveiller(reglages(), { now: NOW, fetchImpl: f.fetchImpl, sortie: () => {} });
  assert.match(r.texte, /Workers : requêtes : 30 000 \/ 100 000 \(30 %\), projeté 60 %/);
});
