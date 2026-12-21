// Sauvegarde nocturne de la base de présence : instantané cohérent (VACUUM INTO), compressé, avec son empreinte, copié vers R2 par rclone,
// puis la sonde healthchecks.io. Lancé par cp-presence-sauvegarde.timer. Réglages (presence.env) :
//   PRESENCE_BASE, CP_COPIE_DISTANTE (« r2:cp-donnees-sauvegardes »), CP_RCLONE_CONFIG / RCLONE_CONFIG, CP_SURVEILLANCE_PRESENCE (adresse de ping, SECRÈTE)
// Restaurer : rclone copyto r2:…/presence/presence-AAAA-MM-JJ.sqlite.gz, vérifier l'empreinte, gunzip, remplacer le fichier (service arrêté).
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const empreinte = (f) => new Promise((ok, non) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', non); });

/** Instantané compressé dans `dossier` (les 7 derniers sont gardés), copié vers `distant` si réglé. Rend { gz, distant }. */
export async function sauvegarder({ base, dossier, distant, maintenant = new Date(), rclone = 'rclone' }) {
  const jour = maintenant.toISOString().slice(0, 10);
  // L'installeur ne crée que le dossier de la base : sans ceci, la première sauvegarde échouait (« unable to open database », 21/12/2026).
  mkdirSync(dossier, { recursive: true, mode: 0o700 });
  const instantane = path.join(dossier, `instantane-${jour}.sqlite`);
  rmSync(instantane, { force: true });
  const db = new DatabaseSync(base, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('base abîmée : intégrité refusée');
    db.exec(`VACUUM INTO '${instantane.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }
  const gz = path.join(dossier, `presence-${jour}.sqlite.gz`);
  await pipeline(createReadStream(instantane), createGzip({ level: 9 }), createWriteStream(gz + '.partiel', { mode: 0o600 }));
  renameSync(gz + '.partiel', gz);
  rmSync(instantane);
  writeFileSync(gz + '.sha256', `${await empreinte(gz)}  ${path.basename(gz)}\n`, { mode: 0o600 });
  for (const ancien of readdirSync(dossier).filter((f) => /^presence-\d{4}-\d{2}-\d{2}\.sqlite\.gz(\.sha256)?$/.test(f)).sort().slice(0, -14)) rmSync(path.join(dossier, ancien), { force: true });
  if (!distant) return { gz, distant: null };
  for (const f of [gz, gz + '.sha256']) {
    const r = spawnSync(rclone, ['copyto', f, `${distant.replace(/\/+$/, '')}/presence/${path.basename(f)}`, '--s3-no-check-bucket'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`copie hors du serveur échouée : ${(r.stderr || r.error?.message || '').slice(0, 300)}`);
  }
  return { gz, distant };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env;
  const base = path.resolve(env.PRESENCE_BASE ?? '/var/lib/cp-presence/presence.sqlite');
  try {
    const r = await sauvegarder({ base, dossier: path.join(path.dirname(base), 'sauvegardes'), distant: env.CP_COPIE_DISTANTE, rclone: env.CP_RCLONE ?? 'rclone' });
    console.log(`sauvegarde ${path.basename(r.gz)} ${r.distant ? 'copiée vers ' + r.distant : '(copie distante non réglée)'}`);
    if (env.CP_SURVEILLANCE_PRESENCE) await fetch(env.CP_SURVEILLANCE_PRESENCE, { signal: AbortSignal.timeout(15000) }).catch((e) => console.error('surveillance non prévenue : ' + e.message));
  } catch (e) {
    console.error('ÉCHEC : ' + e.message);
    process.exitCode = 1;
  }
}
