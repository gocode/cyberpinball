// cp-stats : archive des statistiques en direct de t.cyberpinball.com sur le VPS (SQLite, ajout seul). Voir hors-depot/vps/services/stats.md.
//   node cp-stats.mjs archiver        tire les jours finis depuis D1 (SELECT), ajoute à l'archive, copie vers R2, puis prévient le Worker
//   node cp-stats.mjs verifier        intégrité de l'archive, comptes par table, accusé connu du Worker
//   node cp-stats.mjs generer-cle     crée la paire Ed25519 de ce service (la privée reste ici) et affiche la clé PUBLIQUE à donner au Worker
//   node cp-stats.mjs restaurer <archive.sqlite.gz> <destination.sqlite>   relit une copie de R2 dans un nouveau fichier (n'écrase rien)
// Réglages (variables d'environnement, fichier 0600 lu par systemd) :
//   CF_ACCOUNT_ID, CF_API_TOKEN (le MÊME jeton en LECTURE que la sauvegarde des données), CF_D1_ID, CP_STATS (défaut /var/lib/cp-stats),
//   CP_STATS_WORKER (défaut https://t.cyberpinball.com), CP_STATS_CLE (défaut /etc/cp-stats/cle-privee.pem),
//   CP_COPIE_DISTANTE (destination rclone « r2:seau/préfixe »), CP_RCLONE, CP_SURVEILLANCE_STATS (adresse appelée en cas de réussite),
//   CF_API_BASE (essais seulement).
// Le jeton ne sert qu'à api.cloudflare.com ; la clé privée ne quitte jamais ce serveur ; rien n'est jamais effacé de l'archive.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { archiver, controler, jusquaLocal, ouvrirArchive } from './archive-stats.mjs';

const env = process.env;
export const PREFIXE = 'cyberpinball:stats-archive:v1\n';
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Lecture de D1 par l'API Cloudflare (SELECT seulement) ─────────────────────────────────────────────────────────
export function lecteurD1(reglages = env) {
  const base = reglages.CF_API_BASE ?? 'https://api.cloudflare.com/client/v4';
  return async function lire(requete) {
    if (!/^\s*SELECT\s/i.test(requete)) throw new Error('lecture seule : SELECT attendu');
    for (let essai = 1; ; essai++) {
      const r = await fetch(`${base}/accounts/${reglages.CF_ACCOUNT_ID}/d1/database/${reglages.CF_D1_ID}/query`, {
        method: 'POST',
        headers: { authorization: `Bearer ${reglages.CF_API_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ sql: requete }),
        signal: AbortSignal.timeout(60000),
      });
      if ((r.status === 429 || r.status >= 500) && essai < 5) { await attendre(essai * 5000); continue; } // limite de débit : on patiente
      const texte = await r.text();
      let j; try { j = JSON.parse(texte); } catch { throw new Error(`Cloudflare ${r.status} : réponse illisible`); }
      if (!r.ok || j.success === false) throw new Error(`Cloudflare ${r.status} : ${JSON.stringify(j.errors ?? j).slice(0, 300)}`); // jamais le jeton
      const res = Array.isArray(j.result) ? j.result[0] : j.result;
      if (res && res.success === false) throw new Error('requête D1 refusée : ' + requete.slice(0, 80));
      return res?.results ?? [];
    }
  };
}

// ── Accusé d'archivage au Worker (route signée par la clé de CE service, jamais celle de l'administration) ────────
const hex = (pem) => Buffer.from(createPublicKey(pem).export({ format: 'jwk' }).x, 'base64url').toString('hex');

export async function appelerWorker(methode, corps, { worker = env.CP_STATS_WORKER ?? 'https://t.cyberpinball.com', clePem, maintenant = Date.now() } = {}) {
  const chemin = '/api/archive/stats';
  const date = String(maintenant);
  const texte = corps === undefined ? '' : JSON.stringify(corps);
  const empreinte = createHash('sha256').update(texte).digest('hex');
  const signature = sign(null, Buffer.from(`${PREFIXE}${methode}\n${chemin}\n${date}\n${empreinte}`, 'utf8'), createPrivateKey(clePem)).toString('base64');
  const r = await fetch(worker + chemin, { method: methode, headers: { 'X-Retours-Date': date, 'X-Retours-Signature': signature, 'content-type': 'application/json' }, body: methode === 'POST' ? texte : undefined, signal: AbortSignal.timeout(30000) });
  const rep = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`le Worker refuse l'accusé : ${r.status} ${rep.erreur ?? ''}`.trim());
  return rep;
}

// ── Copie hors du serveur ─────────────────────────────────────────────────────────────────────────────────────────
const empreinteFichier = (f) => new Promise((ok, non) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', non); });

/** Instantané cohérent de l'archive (VACUUM INTO), compressé, avec son empreinte ; copié vers R2 si CP_COPIE_DISTANTE est réglé. */
export async function copierArchive(db, dossier, { distant = env.CP_COPIE_DISTANTE, maintenant = new Date() } = {}) {
  const jour = maintenant.toISOString().slice(0, 10);
  const instantane = path.join(dossier, `instantane-${jour}.sqlite`);
  rmSync(instantane, { force: true });
  db.exec(`VACUUM INTO '${instantane.replace(/'/g, "''")}'`);
  const gz = path.join(dossier, `archive-${jour}.sqlite.gz`);
  await pipeline(createReadStream(instantane), createGzip({ level: 9 }), createWriteStream(gz + '.partiel', { mode: 0o600 }));
  renameSync(gz + '.partiel', gz);
  rmSync(instantane);
  writeFileSync(gz + '.sha256', `${await empreinteFichier(gz)}  ${path.basename(gz)}\n`, { mode: 0o600 });
  if (!distant) return { gz, distant: null };
  const rclone = env.CP_RCLONE ?? 'rclone';
  for (const f of [gz, gz + '.sha256']) {
    const r = spawnSync(rclone, ['copyto', f, `${distant.replace(/\/+$/, '')}/stats/${path.basename(f)}`, '--s3-no-check-bucket'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`copie hors du serveur échouée : ${(r.stderr || r.error?.message || '').slice(0, 300)}`);
  }
  return { gz, distant };
}

/** Relit une copie : empreinte, puis décompression dans un NOUVEAU fichier (n'écrase rien), puis contrôle. */
export async function restaurer(archive, destination) {
  const attendu = readFileSync(archive + '.sha256', 'utf8').split(/\s+/)[0];
  if ((await empreinteFichier(archive)) !== attendu) throw new Error('archive abîmée ou modifiée : empreinte différente');
  if (existsSync(destination)) throw new Error(`${destination} existe : une restauration n'écrase rien`);
  const partiel = destination + '.partiel';
  try {
    await pipeline(createReadStream(archive), createGunzip(), createWriteStream(partiel, { flags: 'wx', mode: 0o600 }));
    const db = new DatabaseSync(partiel);
    try { const comptes = controler(db); db.close(); renameSync(partiel, destination); return comptes; } catch (e) { db.close(); throw e; }
  } catch (e) { rmSync(partiel, { force: true }); throw e; }
}

/** L'archive du jour : tirer, contrôler, copier hors du serveur, PUIS prévenir le Worker (sans copie sûre, pas d'accusé : la purge attend). */
export async function lancer({ reglages = env, dossier = path.resolve(reglages.CP_STATS ?? '/var/lib/cp-stats'), maintenant = Date.now(), clePem, distant = reglages.CP_COPIE_DISTANTE, worker } = {}) {
  mkdirSync(dossier, { recursive: true, mode: 0o750 });
  const db = ouvrirArchive(path.join(dossier, 'archive.sqlite'));
  try {
    const t = await archiver({ db, lire: lecteurD1(reglages), maintenant });
    const comptes = controler(db);
    const copie = await copierArchive(db, dossier, { distant, maintenant: new Date(maintenant) });
    const accuse = await appelerWorker('POST', { jusqua: t.jusqua }, { clePem, worker, maintenant: Date.now() });
    return { ...t, comptes, copie, accuse };
  } finally { db.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [geste, a, b] = process.argv.slice(2);
  const dossier = path.resolve(env.CP_STATS ?? '/var/lib/cp-stats');
  const fichierCle = env.CP_STATS_CLE ?? '/etc/cp-stats/cle-privee.pem';
  const surveiller = async () => { if (env.CP_SURVEILLANCE_STATS) await fetch(env.CP_SURVEILLANCE_STATS, { signal: AbortSignal.timeout(15000) }).catch((e) => console.error('surveillance non prévenue : ' + e.message)); };
  try {
    if (geste === 'archiver') {
      for (const v of ['CF_ACCOUNT_ID', 'CF_API_TOKEN', 'CF_D1_ID']) if (!env[v]) throw new Error(v + ' non réglé');
      const r = await lancer({ clePem: readFileSync(fichierCle, 'utf8') });
      const ajoutees = Object.values(r.lignes).reduce((s, n) => s + n, 0);
      console.log(`archive à jour jusqu'à ${new Date(r.jusqua * 60000).toISOString()} (${ajoutees} ligne(s) lue(s), ${Object.values(r.comptes).reduce((s, n) => s + n, 0)} au total), ${r.copie.distant ? 'copiée vers ' + r.copie.distant : 'PAS de copie hors du serveur (CP_COPIE_DISTANTE non réglé)'}, accusé reçu du Worker (${r.accuse.jusqua})`);
      await surveiller();
    } else if (geste === 'verifier') {
      const db = ouvrirArchive(path.join(dossier, 'archive.sqlite'));
      const comptes = controler(db);
      console.log('archive saine :', comptes, "\njusqu'à", new Date(jusquaLocal(db) * 60000).toISOString());
      db.close();
      if (existsSync(fichierCle)) console.log('accusé connu du Worker :', await appelerWorker('GET', undefined, { clePem: readFileSync(fichierCle, 'utf8') }));
    } else if (geste === 'generer-cle') {
      if (existsSync(fichierCle)) throw new Error(`${fichierCle} existe déjà : rien n'est remplacé (rotation : voir la fiche)`);
      mkdirSync(path.dirname(fichierCle), { recursive: true, mode: 0o750 });
      const { privateKey } = generateKeyPairSync('ed25519');
      const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
      writeFileSync(fichierCle, pem, { mode: 0o600, flag: 'wx' });
      console.log('clé publique à donner au Worker (STATS_ARCHIVE_PUBLIC_KEY) :', hex(pem));
    } else if (geste === 'restaurer') {
      if (!a || !b) throw new Error('attendu : restaurer <archive.sqlite.gz> <destination.sqlite>');
      console.log(await restaurer(path.resolve(a), path.resolve(b)));
    } else console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0]);
  } catch (e) { console.error('ÉCHEC : ' + e.message); process.exitCode = 1; }
}
