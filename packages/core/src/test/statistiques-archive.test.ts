// Statistiques en direct : archive sur le VPS (service cp-stats) et purge du Worker qui l'attend.
//
// Invariants fixés ici :
// - l'archive est REJOUABLE sans doublon (clé primaire = celle de la table d'origine), n'ajoute que des jours FINIS, ne supprime rien ;
// - les tables archivées ont les mêmes colonnes et les mêmes clés que schema.sql (un écart fait échouer) ;
// - la purge du détail (battements, détail horaire, pics, relevés du réseau) attend l'accusé d'archivage du VPS ;
// - sans accusé, le plafond de 7 jours (de plus que la durée normale) s'applique quand même : un VPS en panne ne fait pas grossir D1 ;
// - la route d'accusé n'accepte que la clé du service (jamais celle de l'administration), ne recule pas, ne va pas dans le futur ;
// - la liste des tables exportées par la sauvegarde nocturne (vps-sauvegardes) couvre toutes les tables de schema.sql, cat_* compris.
// Rien ne sort sur le vrai réseau : fausse D1 en mémoire, fausse API Cloudflare sur 127.0.0.1.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as path from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const MIN = 60_000;
const HOUR = 3_600_000;
const DAYMS = 86_400_000;
const NOW = Date.UTC(2026, 11, 20, 12, 30);
const TODAY0 = Date.UTC(2026, 11, 20);

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (...parts: string[]) => import(pathToFileURL(path.join(SERVICE_DIR, ...parts)).href) as Promise<any>;
const loadWorker = () => load('worker.mjs');
const loadStats = () => load('statistiques.mjs');
const loadArchive = () => load('vps-stats', 'archive-stats.mjs');

const SCHEMA = fs.readFileSync(path.join(SERVICE_DIR, 'schema.sql'), 'utf8');
const all = (db: DatabaseSync, sql: string) => db.prepare(sql).all() as Record<string, any>[];
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Une D1 source avec du détail sur 3 jours finis et un peu aujourd'hui. */
function source() {
  const d1 = memoryD1();
  const db = d1.db;
  for (const back of [3, 2, 1, 0]) {
    const d0 = TODAY0 - back * DAYMS;
    const m0 = d0 / MIN;
    db.prepare('INSERT INTO stats_presence (m, country, ver, n) VALUES (?,?,?,?)').run(m0 + 10, 'FR', '0.2.7', 2);
    db.prepare('INSERT INTO stats_presence (m, country, ver, n) VALUES (?,?,?,?)').run(m0 + 11, 'US', '0.2.7', 1);
    db.prepare('INSERT INTO stats_presence_lente (m, country, ver, n) VALUES (?,?,?,?)').run(m0 + 600, 'FR', '0.2.7', 1);
    db.prepare('INSERT INTO stats_direct_tables (h, nom, g, m) VALUES (?,?,?,?)').run(d0 / HOUR + 5, 'Table A', 1, 12);
    db.prepare("INSERT INTO stats_direct_noms (h, kind, nom, n) VALUES (?,'sc',?,?)").run(d0 / HOUR + 5, 'roue', 4);
    db.prepare('INSERT INTO stats_pic_heure (h, pic) VALUES (?,?)').run(d0 / HOUR + 5, 3);
    db.prepare("INSERT INTO reseau_releves (m, country, online, playing) VALUES (?,'FR',2,1)").run(m0 + 300);
    db.prepare('INSERT INTO stats_jour (d, country, ver, j, n, s, g, pl) VALUES (?,?,?,?,?,?,?,?)').run(day(d0), 'FR', '0.2.7', 3, 1, 2, 5, 0);
    db.prepare('INSERT INTO stats_tables_jour (d, nom, g, m) VALUES (?,?,?,?)').run(day(d0), 'Table A', 1, 12);
    db.prepare('INSERT INTO stats_pic_jour (d, bornes, reseau, partie) VALUES (?,?,?,?)').run(day(d0), 3, null, null);
  }
  const lire = async (sql: string) => all(db, sql);
  return { d1, db, lire };
}

const counts = (db: DatabaseSync, tables: string[]) => Object.fromEntries(tables.map((t) => [t, (all(db, `SELECT COUNT(*) AS n FROM ${t}`)[0] as any).n]));

test('les tables archivées ont les colonnes et les clés primaires de schema.sql', async () => {
  const { TABLES } = await loadArchive();
  const d1 = memoryD1();
  for (const t of TABLES) {
    const info = all(d1.db, `PRAGMA table_info(${t.nom})`);
    assert.ok(info.length, `${t.nom} absente de schema.sql`);
    assert.deepEqual(info.map((c) => c.name).sort(), Object.keys(t.cols).sort(), `${t.nom} : colonnes`);
    const pk = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
    assert.deepEqual(pk, t.cle, `${t.nom} : clé primaire`);
    assert.ok(Object.keys(t.cols).includes(t.w), `${t.nom} : colonne de fenêtre`);
  }
});

test('archive rejouable sans doublon : jours finis seulement, rien ne se perd, rien ne se duplique', async () => {
  const { archiver, ouvrirArchive, controler, TABLES } = await loadArchive();
  const s = source();
  const arch = ouvrirArchive(':memory:');
  const r1 = await archiver({ db: arch, lire: s.lire, maintenant: NOW });
  assert.equal(r1.jusqua, TODAY0 / MIN, 'archivé jusqu’au début du jour en cours');
  const names: string[] = TABLES.map((t: any) => t.nom);
  const after1 = counts(arch, names);
  // 3 jours finis : aujourd'hui (4e jour) n'est pas archivé, ni dans le détail ni dans les tables par jour.
  assert.equal(after1.stats_presence, 6);
  assert.equal(after1.stats_direct_tables, 3);
  assert.equal(after1.reseau_releves, 3);
  assert.equal(after1.stats_jour, 3);
  assert.equal(all(arch, `SELECT COUNT(*) AS n FROM stats_jour WHERE d >= '${day(TODAY0)}'`)[0]!.n, 0);
  // Rejouer (même jour, puis après une reprise sans état local) : mêmes comptes, mêmes lignes.
  const r2 = await archiver({ db: arch, lire: s.lire, maintenant: NOW + HOUR });
  assert.equal(r2.jusqua, r1.jusqua);
  assert.deepEqual(counts(arch, names), after1);
  assert.deepEqual(Object.keys(controler(arch)), names);
  // Le lendemain : un nouveau jour fini s'ajoute, l'ancien reste identique.
  const d0 = TODAY0;
  s.db.prepare('INSERT INTO stats_presence (m, country, ver, n) VALUES (?,?,?,?)').run(d0 / MIN + 20, 'FR', '0.2.7', 9);
  s.db.prepare('INSERT OR REPLACE INTO stats_jour (d, country, ver, j, n, s, g, pl) VALUES (?,?,?,?,?,?,?,?)').run(day(d0), 'FR', '0.2.7', 8, 0, 0, 0, 0);
  const r3 = await archiver({ db: arch, lire: s.lire, maintenant: NOW + DAYMS });
  assert.equal(r3.jusqua, (TODAY0 + DAYMS) / MIN);
  assert.equal(counts(arch, names).stats_presence, 9, 'le jour fini s’ajoute (6 lignes de départ + les 2 d’aujourd’hui devenu fini + la ligne ajoutée)');
  // Rien n'est supprimé quand D1 purge sa source.
  s.db.exec('DELETE FROM stats_presence; DELETE FROM stats_direct_tables;');
  await archiver({ db: arch, lire: s.lire, maintenant: NOW + 2 * DAYMS });
  assert.equal(counts(arch, names).stats_presence, 9, 'l’archive garde ce que D1 a purgé');
  // Une archive neuve rejouée sur la même source donne la même chose qu'au premier passage (clé primaire = celle de la table).
  const neuve = ouvrirArchive(':memory:');
  await archiver({ db: neuve, lire: s.lire, maintenant: NOW });
  await archiver({ db: neuve, lire: s.lire, maintenant: NOW });
  assert.equal(counts(neuve, names).stats_jour, 3);
});

test('le service ne sait que lire : un autre ordre que SELECT est refusé', async () => {
  const { lecteurD1 } = await load('vps-stats', 'cp-stats.mjs');
  await assert.rejects(lecteurD1({ CF_API_BASE: 'http://127.0.0.1:1' })('DELETE FROM stats_presence'), /lecture seule/);
});

/** Un Worker d'essai : une D1, la clé de l'administration et celle du service d'archive. */
async function worker() {
  const d1 = memoryD1();
  const pair = () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    return { privateKey, hex: Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex') };
  };
  const admin = pair();
  const archive = pair();
  const w = await loadWorker();
  const env: Record<string, unknown> = { RETOURS: d1, ADMIN_PUBLIC_KEY: admin.hex, STATS_ARCHIVE_PUBLIC_KEY: archive.hex };
  const call = (method: 'GET' | 'POST', body: string, now: number, { key = archive.privateKey, prefix = w.ARCHIVE_PREFIX, e = env } = {}) => {
    const target = '/api/archive/stats';
    const hash = crypto.createHash('sha256').update(body).digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${prefix}${method}\n${target}\n${now}\n${hash}`, 'utf8'), key).toString('base64');
    return w.default.fetch(new Request('https://t.cyberpinball.com' + target, { method, headers: { 'X-Retours-Date': String(now), 'X-Retours-Signature': sig }, ...(method === 'POST' ? { body } : {}) }), e, {}, now);
  };
  return { d1, env, call, admin, archive, w };
}

test('la route d’accusé : clé du service seulement, jamais celle de l’administration ; ne recule pas ; pas de futur', async () => {
  const k = await worker();
  const jusqua = TODAY0 / MIN;
  assert.equal((await k.call('POST', JSON.stringify({ jusqua }), NOW)).status, 200);
  assert.deepEqual(await (await k.call('GET', '', NOW)).json(), { jusqua, at: NOW });
  // La clé d'administration (même préfixe d'administration ou d'archive) n'ouvre pas cette route.
  assert.equal((await k.call('POST', JSON.stringify({ jusqua: jusqua + 1 }), NOW, { key: k.admin.privateKey })).status, 403);
  assert.equal((await k.call('POST', JSON.stringify({ jusqua: jusqua + 1 }), NOW, { prefix: k.w.ADMIN_PREFIX })).status, 403);
  // Et la clé du service n'ouvre pas l'administration.
  const hash = crypto.createHash('sha256').update('').digest('hex');
  const sig = crypto.sign(null, Buffer.from(`${k.w.ADMIN_PREFIX}GET\n/api/admin/statistiques\n${NOW}\n${hash}`, 'utf8'), k.archive.privateKey).toString('base64');
  const r = await k.w.default.fetch(new Request('https://t.cyberpinball.com/api/admin/statistiques', { headers: { 'X-Retours-Date': String(NOW), 'X-Retours-Signature': sig } }), k.env, {}, NOW);
  assert.equal(r.status, 403);
  // Ne recule jamais ; refuse le futur et les formes absurdes.
  assert.equal((await (await k.call('POST', JSON.stringify({ jusqua: jusqua - 5000 }), NOW + 1)).json() as any).jusqua, jusqua);
  assert.equal((await k.call('POST', JSON.stringify({ jusqua: NOW / MIN + 10 }), NOW + 2)).status, 400);
  assert.equal((await k.call('POST', JSON.stringify({ jusqua: 'demain' }), NOW + 3)).status, 400);
  assert.equal((await k.call('POST', 'pas du json', NOW + 4)).status, 400);
  // Clé non réglée : la route est fermée.
  assert.equal((await k.call('POST', JSON.stringify({ jusqua }), NOW + 5, { e: { RETOURS: k.d1 } })).status, 403);
});

/** Des lignes de détail de chaque sorte, `age` jours avant NOW. */
function seedDetail(db: DatabaseSync, age: number) {
  const t = NOW - age * DAYMS;
  db.prepare('INSERT INTO stats_presence (m, country, ver, n) VALUES (?,?,?,?)').run(Math.floor(t / MIN), 'FR', 'v', 1);
  db.prepare('INSERT INTO stats_presence_lente (m, country, ver, n) VALUES (?,?,?,?)').run(Math.floor(t / MIN), 'FR', 'v', 1);
  db.prepare('INSERT INTO stats_direct_tables (h, nom, g, m) VALUES (?,?,?,?)').run(Math.floor(t / HOUR), `T${age}`, 1, 1);
  db.prepare("INSERT INTO stats_direct_noms (h, kind, nom, n) VALUES (?,'sc',?,1)").run(Math.floor(t / HOUR), `N${age}`);
  db.prepare('INSERT INTO stats_pic_heure (h, pic) VALUES (?,1)').run(Math.floor(t / HOUR));
  db.prepare("INSERT INTO reseau_releves (m, country, online, playing) VALUES (?,'FR',1,0)").run(Math.floor(t / MIN));
}
const present = (db: DatabaseSync) => ({
  presence: all(db, 'SELECT COUNT(*) AS n FROM stats_presence')[0]!.n,
  lente: all(db, 'SELECT COUNT(*) AS n FROM stats_presence_lente')[0]!.n,
  horaire: all(db, 'SELECT COUNT(*) AS n FROM stats_direct_tables')[0]!.n,
  pic: all(db, 'SELECT COUNT(*) AS n FROM stats_pic_heure')[0]!.n,
  reseau: all(db, 'SELECT COUNT(*) AS n FROM reseau_releves')[0]!.n,
});

test('sans accusé : le détail attend, puis le plafond de 7 jours (en plus de la durée normale) l’efface quand même', async () => {
  const { purgeStats } = await loadStats();
  const d1 = memoryD1();
  // Battements : normale 1 jour, plafond 8 jours. Détail horaire / réseau : normale 90 jours, plafond 97 jours.
  for (const age of [0.5, 2, 6, 9]) seedDetail(d1.db, age);
  await purgeStats(d1, NOW);
  assert.deepEqual(
    all(d1.db, 'SELECT m FROM stats_presence ORDER BY m').map((r) => Math.round((NOW - r.m * MIN) / DAYMS * 2) / 2),
    [6, 2, 0.5],
    'sans accusé, les battements de 2 et 6 jours attendent ; ceux de 9 jours, au-delà du plafond, sont effacés',
  );
  const d2 = memoryD1();
  for (const age of [80, 93, 99]) seedDetail(d2.db, age);
  await purgeStats(d2, NOW);
  assert.deepEqual(all(d2.db, 'SELECT nom FROM stats_direct_tables ORDER BY nom').map((r) => r.nom), ['T80', 'T93'], 'sans accusé : 93 jours attend, 99 jours est au-delà du plafond');
  assert.equal(present(d2.db).reseau, 2);
  assert.equal(present(d2.db).pic, 2);
});

test('avec l’accusé : la purge efface le détail archivé (durée normale), et seulement lui', async () => {
  const { purgeStats, recordArchiveAck } = await loadStats();
  const d1 = memoryD1();
  for (const age of [0.2, 3, 5, 100]) seedDetail(d1.db, age);
  // Archivé jusqu'à il y a 4 jours : le détail plus récent n'est PAS effacé même s'il a plus d'un jour.
  const ack = Math.floor((NOW - 4 * DAYMS) / MIN);
  assert.equal((await recordArchiveAck(d1, ack, NOW)).ok, true);
  await purgeStats(d1, NOW);
  assert.equal(present(d1.db).presence, 2, 'garde 0,2 jour et 3 jours (non archivés) ; 5 jours (archivé) effacé ; 100 jours effacé');
  assert.deepEqual(all(d1.db, 'SELECT nom FROM stats_direct_tables ORDER BY nom').map((r) => r.nom), ['T0.2', 'T3', 'T5'], 'le détail horaire de 100 jours archivé est effacé, pas celui de 5 jours (durée normale : 90 jours)');
  // L'accusé d'hier soir : les battements de plus d'un jour partent, ceux d'aujourd'hui restent.
  assert.equal((await recordArchiveAck(d1, Math.floor(TODAY0 / MIN), NOW)).ok, true);
  await purgeStats(d1, NOW);
  assert.equal(present(d1.db).presence, 1, 'ne reste que celui de 0,2 jour');
  // Les agrégats par jour ne sont jamais touchés par ce détail.
  d1.db.prepare('INSERT INTO stats_jour (d, country, ver, j) VALUES (?,?,?,1)').run(day(NOW - 30 * DAYMS), 'FR', 'v');
  await purgeStats(d1, NOW);
  assert.equal(all(d1.db, 'SELECT COUNT(*) AS n FROM stats_jour')[0]!.n, 1);
});

test('base sans la table d’accusé (migration pas encore passée) : la purge marche comme sans accusé', async () => {
  const { purgeStats } = await loadStats();
  const d1 = memoryD1();
  d1.db.exec('DROP TABLE stats_archive_accuse');
  seedDetail(d1.db, 9);
  await purgeStats(d1, NOW);
  assert.equal(present(d1.db).presence, 0);
});

// ─── Couverture de la sauvegarde nocturne ───────────────────────────────────────────────────────────────────────

/** Le script de la sauvegarde (session vps-sauvegardes) vit hors dépôt : dans ce dossier ou dans celui du dépôt principal (worktree). */
function scriptSauvegarde(): string | null {
  const rel = path.join('hors-depot', 'vps', 'sauvegardes', 'sauvegarde-cloudflare.mjs');
  const candidats = [path.join(REPO_ROOT, rel)];
  try {
    const commun = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
    candidats.push(path.join(path.resolve(REPO_ROOT, commun, '..'), rel));
  } catch {
    /* pas de git : tant pis */
  }
  return candidats.find((c) => fs.existsSync(c)) ?? null;
}

test('la sauvegarde nocturne de la D1 exporte TOUTES les tables de schema.sql (cat_* compris)', async (t) => {
  const tables = [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]);
  assert.ok(tables.includes('stats_archive_accuse') && tables.some((n?: string) => n?.startsWith('cat_')), 'schema.sql lu');
  const script = scriptSauvegarde();
  if (!script) {
    t.skip('hors-depot/vps/sauvegardes introuvable sur ce poste (script de vps-sauvegardes, hors dépôt) : couverture non contrôlée ici');
    return;
  }
  const { releverD1 } = await import(pathToFileURL(script).href);
  const src = memoryD1().db;
  const serveur = http.createServer((req, rep) => {
    let corps = '';
    req.on('data', (d) => (corps += d));
    req.on('end', () => {
      const q = JSON.parse(corps).sql as string;
      assert.match(q, /^(SELECT|PRAGMA table_info)/, 'lecture seule');
      rep.setHeader('content-type', 'application/json');
      rep.end(JSON.stringify({ success: true, result: [{ success: true, results: src.prepare(q).all() }] }));
    });
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  try {
    const reglages = { CF_API_BASE: `http://127.0.0.1:${(serveur.address() as { port: number }).port}`, CF_ACCOUNT_ID: 'ACC', CF_API_TOKEN: 'JETON-ESSAI', CF_D1_ID: 'D1ID' };
    const { comptes, script: sql } = await releverD1(reglages);
    const manquantes = tables.filter((n?: string) => !(n! in comptes));
    assert.deepEqual(manquantes, [], `tables de schema.sql absentes de la sauvegarde : ${manquantes.join(', ')}`);
    for (const n of tables) assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS "?${n}"?[ (]`), n);
  } finally {
    serveur.close();
  }
});
