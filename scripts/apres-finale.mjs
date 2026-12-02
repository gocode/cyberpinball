// Étape de ce poste après la publication d'une version finale (publier.mjs) : un script Node désigné
// hors du dépôt, dans %USERPROFILE%\.cyberpinball\apres-finale.json
//   { "script": "chemin complet du script" }
// reçoit la version publiée. Sans ce fichier, rien ne se passe. La version est déjà publiée : un échec
// est signalé, avec la commande pour relancer cette seule étape, sans arrêter la publication.
//   node scripts/apres-finale.mjs <version>

import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

export const AFTER_FINAL_TIMEOUT = 30 * 60 * 1000;

export function afterFinalFile(home = os.homedir()) {
  return path.join(home, '.cyberpinball', 'apres-finale.json');
}

/** « absente » (rien de configuré), « ignorée » (pas une version finale), « faite » ou « échec ». */
export function runAfterFinal({ version, file = afterFinalFile(), timeout = AFTER_FINAL_TIMEOUT, log = console.log }) {
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) return 'ignorée';
  if (!fs.existsSync(file)) return 'absente';
  const failed = (why) => {
    log(`Attention : étape d'après version finale non faite : ${why}\n  La version ${version} est publiée ; relancer cette seule étape : node scripts/apres-finale.mjs ${version}`);
    return 'échec';
  };
  let script;
  try {
    // Un fichier écrit à la main peut commencer par la marque d'ordre des octets.
    const text = fs.readFileSync(file, 'utf8');
    script = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).script;
  } catch (error) {
    return failed(`${file} est illisible (${error.message}).`);
  }
  if (typeof script !== 'string' || !path.isAbsolute(script) || !fs.existsSync(script)) return failed(`${file} doit donner dans « script » le chemin complet d'un script existant.`);
  log(`\n> Après la version finale ${version} : ${script}`);
  const run = spawnSync(process.execPath, [script, version], { cwd: path.dirname(script), stdio: 'inherit', timeout, windowsHide: true });
  if (run.error) return failed(run.error.code === 'ETIMEDOUT' ? `interrompue après ${Math.round(timeout / 1000)} s.` : run.error.message);
  if (run.status !== 0) return failed(`le script s'est arrêté avec le code ${run.status ?? run.signal}.`);
  return 'faite';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runAfterFinal({ version: process.argv[2] });
  if (result === 'absente') console.log(`Rien à faire : ${afterFinalFile()} n'existe pas.`);
  if (result === 'ignorée') console.log('Usage : node scripts/apres-finale.mjs <version finale, par exemple 1.2.3>');
  process.exitCode = result === 'faite' || result === 'absente' ? 0 : 1;
}
