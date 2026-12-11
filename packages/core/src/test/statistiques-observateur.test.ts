// La console observe le réseau des bornes (interne/gestion-retours/reseau-observateur.cjs) : elle ne compte que
// des comptes par pays, n'envoie rien aux bornes, ne garde ni pseudo ni clé, et un relevé sauté reste un trou.
// Les bornes sont de vraies bornes (app/dist/social-net.js) sur un réseau d'essai HyperDHT, sur 127.0.0.1 seulement.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { REPO_ROOT } from './i18n-scan';
import { createTestnet, until } from './reseau-essai';
import * as core from '../index';
import { newSocialState, type Presence, type SocialState } from '../social';

const CONSOLE = path.join(REPO_ROOT, 'interne', 'gestion-retours');
interface Observation {
  voir(b: { key: string; status: string; at: string; country?: string; name?: string }, now: number): boolean;
  compter(now: number): { enLigne: number; enPartie: number; pays: { c: string; o: number; p: number }[] };
  corps(now: number): { v: number; pays: { c: string; o: number; p: number }[] };
}
interface ReleveModule {
  creerObservation(o?: object): Observation;
  delaiAvantReleve(now: number): number;
  PAYS_MAX: number;
}
interface Observateur {
  demarrer(): Promise<void>;
  arreter(): Promise<void>;
  releve(): Promise<void>;
  etat(): { actif: boolean; connecte: boolean; liaisons: number; enLigne: number; enPartie: number; dernierReleve: string | null; erreur: string | null };
}
/* eslint-disable @typescript-eslint/no-require-imports */
const releve = require(path.join(CONSOLE, 'reseau-releve.cjs')) as ReleveModule;
const observateurModule = require(path.join(CONSOLE, 'reseau-observateur.cjs')) as { creerObservateur(deps: object): Observateur };
interface Net {
  state(): SocialState;
  start(): Promise<void>;
  stop(): Promise<void>;
  rename(name: string): boolean;
  setCountry(code: string | undefined): void;
  setPresence(p: Presence): void;
}
const net = require(path.join(REPO_ROOT, 'app', 'dist', 'social-net.js')) as { createSocialNet(o: object): Net };
const Hyperswarm = require('hyperswarm') as unknown;
const DHT = require('hyperdht') as unknown;
const Protomux = require('protomux') as unknown;
const compact = require('compact-encoding') as unknown;
/* eslint-enable @typescript-eslint/no-require-imports */

const NOW = Date.parse('2026-12-11T12:00:00Z');
const beacon = (key: string, p: { status?: string; country?: string; ago?: number } = {}) => ({ key, name: `Pseudo ${key}`, status: p.status ?? 'online', ...(p.country ? { country: p.country } : {}), at: new Date(NOW - (p.ago ?? 0)).toISOString() });

test('l’observation ne garde que des comptes par pays : ni pseudo ni clé dans ce qui sort', () => {
  const o = releve.creerObservation();
  o.voir(beacon('k1', { country: 'FR' }), NOW);
  o.voir(beacon('k2', { country: 'FR', status: 'playing' }), NOW);
  o.voir(beacon('k3', { country: 'BE' }), NOW);
  o.voir(beacon('k4'), NOW);
  assert.deepEqual(o.compter(NOW), { enLigne: 4, enPartie: 1, pays: [{ c: 'FR', o: 2, p: 1 }, { c: 'BE', o: 1, p: 0 }, { c: 'XX', o: 1, p: 0 }] }, 'un pays inconnu est « XX »');
  const sortie = JSON.stringify(o.corps(NOW));
  assert.deepEqual(Object.keys(JSON.parse(sortie)).sort(), ['pays', 'v']);
  assert.doesNotMatch(sortie, /Pseudo|k1|k2|k3|k4/, 'ni pseudo ni clé');
  assert.ok(sortie.length < 4096, 'le relevé tient dans la limite du service');
});

test('un même joueur ne compte qu’une fois (son signal le plus récent) ; un signal périmé ou plus ancien est ignoré', () => {
  const o = releve.creerObservation();
  assert.equal(o.voir(beacon('k1', { country: 'FR', ago: 60_000 }), NOW), true);
  assert.equal(o.voir(beacon('k1', { country: 'FR', status: 'playing', ago: 10_000 }), NOW), true, 'plus récent : il remplace');
  assert.equal(o.voir(beacon('k1', { country: 'FR', ago: 90_000 }), NOW), false, 'plus ancien : ignoré');
  assert.equal(o.voir(beacon('k2', { ago: 6 * 60_000 }), NOW), false, 'de plus de cinq minutes : pas en ligne');
  assert.deepEqual(o.compter(NOW), { enLigne: 1, enPartie: 1, pays: [{ c: 'FR', o: 1, p: 1 }] });
  assert.deepEqual(o.compter(NOW + 6 * 60_000), { enLigne: 0, enPartie: 0, pays: [] }, 'sans nouveau signal, il sort de la liste');
});

test('plus de 80 pays : le surplus est regroupé en « XX », le total reste exact', () => {
  const o = releve.creerObservation();
  const lettre = (i: number) => String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
  for (let i = 0; i < 90; i += 1) o.voir(beacon(`k${i}`, { country: lettre(i) }), NOW);
  const c = o.corps(NOW);
  assert.ok(c.pays.length <= releve.PAYS_MAX);
  assert.equal(new Set(c.pays.map((p) => p.c)).size, c.pays.length, 'un pays une fois');
  assert.equal(c.pays.reduce((n, p) => n + p.o, 0), 90);
});

test('le relevé part au début du créneau de cinq minutes suivant, jamais dans les trente secondes qui le précèdent', () => {
  const at = (iso: string) => releve.delaiAvantReleve(Date.parse(iso));
  assert.equal(at('2026-12-11T12:00:00Z'), 5 * 60_000 + 20_000);
  assert.equal(at('2026-12-11T12:03:00Z'), 2 * 60_000 + 20_000);
  assert.ok(at('2026-12-11T12:04:50Z') >= 30_000);
});

test('une console sans réseau saute son relevé : un trou, jamais un zéro', async () => {
  const envoyes: unknown[] = [];
  const faux = { online: false };
  class Swarm {
    dht = faux;
    on(): void {}
    join() {
      return { refresh: async () => {} };
    }
    async flush() {}
    async destroy() {}
  }
  class DHT {
    static keyPair() {
      return {};
    }
  }
  const o = observateurModule.creerObservateur({ core, Hyperswarm: Swarm, DHT, Protomux: { from: () => ({}) }, c: {}, envoyer: async (b: unknown) => envoyes.push(b), reconnexionMs: 60_000 });
  await o.demarrer();
  await o.releve();
  assert.deepEqual(envoyes, [], 'réseau injoignable : rien d’envoyé');
  assert.match(o.etat().erreur ?? '', /injoignable/);
  await o.arreter();
});

test('la console voit les bornes en ligne par pays, sans leur rien envoyer ni garder un pseudo', async () => {
  const testnet = await createTestnet(3, { host: '127.0.0.1' });
  const cabinet = (name: string, country: string) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `cp-obs-${name}-`));
    fs.writeFileSync(path.join(dir, 'social.json'), JSON.stringify({ ...newSocialState(), lan: false }));
    const n = net.createSocialNet({ dataDir: dir, mode: 'simulated', host: '127.0.0.1', bootstrap: testnet.bootstrap });
    assert.equal(n.rename(name), true);
    n.setCountry(country);
    return n;
  };
  const alice = cabinet('Alice', 'FR');
  const bruno = cabinet('Bruno', 'BE');
  const envoyes: { v: number; pays: { c: string; o: number; p: number }[] }[] = [];
  const console_ = observateurModule.creerObservateur({
    core,
    Hyperswarm,
    DHT,
    Protomux,
    c: compact,
    bootstrap: testnet.bootstrap,
    host: '127.0.0.1',
    reconnexionMs: 4000,
    envoyer: async (corps: never) => void envoyes.push(corps),
  });
  try {
    await Promise.all([alice.start(), bruno.start()]);
    await until('Alice et Bruno se voient', () => alice.state().directory.some((d) => d.profile.name === 'Bruno'));
    await console_.demarrer();
    await until('la console compte les deux bornes', () => console_.etat().enLigne === 2);
    // Bruno entre en partie : à la liaison suivante, la console le compte « en partie ».
    bruno.setPresence({ status: 'playing', table: { title: 'Table d’essai', manufacturer: 'Exemple', year: 1990 }, since: new Date().toISOString() });
    await until('la console voit Bruno en partie', () => console_.etat().enPartie === 1);
    await console_.releve();
    assert.equal(envoyes.length, 1, 'un relevé envoyé');
    const sortie = JSON.stringify(envoyes[0]);
    assert.deepEqual(envoyes[0]!.pays.map((p) => p.c).sort(), ['BE', 'FR']);
    assert.equal(envoyes[0]!.pays.reduce((n, p) => n + p.o, 0), 2);
    assert.equal(envoyes[0]!.pays.reduce((n, p) => n + p.p, 0), 1);
    assert.doesNotMatch(sortie, /Alice|Bruno/, 'aucun pseudo');
    assert.doesNotMatch(sortie, new RegExp(alice.state().key.publicKey.slice(0, 16)), 'aucune clé');
    assert.doesNotMatch(sortie, new RegExp(bruno.state().key.publicKey.slice(0, 16)), 'aucune clé');
    // Les bornes n'ont rien reçu de la console : ni demande, ni profil dans l'annuaire.
    assert.equal(alice.state().incoming.length, 0);
    assert.deepEqual(alice.state().directory.map((d) => d.profile.name), ['Bruno'], 'la console n’est dans aucun annuaire');
    assert.deepEqual(bruno.state().directory.map((d) => d.profile.name), ['Alice']);
  } finally {
    await console_.arreter();
    await Promise.all([alice.stop(), bruno.stop()]);
    await testnet.destroy();
  }
});
