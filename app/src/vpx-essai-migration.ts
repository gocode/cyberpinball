// Remplacement automatique d'une construction de VPX d'essai périmée, au démarrage, hors partie.
//
// Une préversion d'essai garde son numéro quand l'éditeur propose deux archives : la 10.9.0-7328 « standalone » (VBScript
// libwinevbs : sans la création des objets Windows que les tables utilisent) puis la « Legacy_BGFX » (VBScript de Windows, comme la 10.8.1).
// Le manifeste décrit désormais la seconde ; un joueur qui avait installé la première la garderait pour toujours (même
// dossier, même numéro : le menu « VPX d'essai » la croirait à jour, ou ne la remplacerait que s'il y retourne). Ici, la
// construction installée est reconnue par l'empreinte que son marqueur d'installation a notée (componentBuildDiffers), puis
// remplacée sans que le joueur ait à faire quoi que ce soit.
//
// Garanties :
// - hors partie : lancé au démarrage de l'application, et toute partie attend sa fin (settled) avant de choisir son VPX ;
// - sans opérateur (essais, borne en pilote automatique) : jamais de téléchargement, comme installVpx ;
// - atomique, avec repli : installComponent télécharge et vérifie l'empreinte avant de toucher à l'ancienne construction, extrait
//   à côté, ne l'écarte que le temps du renommage et la remet si le renommage échoue ; tout échec laisse donc l'ancienne
//   construction en place (elle reste jouable) et se lit dans le journal ;
// - une seule tentative par lancement : un hors-ligne ne boucle pas ;
// - une fois par construction visée : le remplacement réussi est noté dans les données (vpx-essai-migration.json) ; un joueur qui
//   remet l'ancienne construction à la main ne la voit pas disparaître à chaque démarrage.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { componentPaths, readJsonFile, writeFileAtomic } from '@cyberpinball/core';
import { componentBuildDiffers, loadManifest, readInstalledComponent, type Component } from '@cyberpinball/installer';
import { readTrialChoice, trialVpxEntries, writeTrialChoice } from './vpx-essai';

export const MIGRATION_FILE = 'vpx-essai-migration.json';

export interface TrialMigrationHost {
  root(): string | undefined;
  /** Dossier des données : le remplacement réussi y est noté. */
  dataDir(): string;
  /** Installe une entrée d'essai à côté, en remplaçant l'ancienne construction du même numéro (installTrialVpx). */
  install(root: string, entry: Component): Promise<Component>;
  /** Le manifeste ; par défaut, celui de l'installeur. */
  manifest?(): Component[];
  /** Une partie ou un VPX tourne : rien n'est remplacé maintenant. */
  gameRunning?(): boolean;
  log?(line: string): void;
}

export interface TrialMigrationResult {
  /** Numéros dont la construction a été remplacée. */
  replaced: string[];
  /** Numéros dont le remplacement a échoué (l'ancienne construction est restée en place), avec la raison. */
  failed: { version: string; error: string }[];
  /** Pourquoi rien n'a été tenté : sans opérateur, sans racine, partie en cours. */
  skipped?: 'sans-operateur' | 'sans-racine' | 'partie-en-cours';
}

/** Les entrées d'essai du manifeste dont le dossier installé est une autre construction que celle du manifeste. */
/** Les constructions déjà visées avec succès : numéro de version → empreinte de l'archive installée. */
export function readMigrationDone(dataDir: string): Record<string, string> {
  try {
    const file = path.join(dataDir, MIGRATION_FILE);
    return fs.existsSync(file) ? (readJsonFile(file) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function noteMigrationDone(dataDir: string, entry: Component): void {
  fs.mkdirSync(dataDir, { recursive: true });
  writeFileAtomic(path.join(dataDir, MIGRATION_FILE), JSON.stringify({ ...readMigrationDone(dataDir), [entry.version]: entry.sha256 }, null, 2) + '\n');
}

/**
 * Constructions d'essai retirées : le « standalone » de la 10.9.0-7328 (VBScript libwinevbs, sans UnSpike.Controller ni objet Shell de Windows Script).
 * Le manifeste vise une autre version (la 10.9.0-7482 : l'antivirus de Windows retient l'archive Legacy_BGFX de la 7328, 25/12/2026) :
 * un joueur qui a la construction retirée reçoit celle du manifeste, et son choix d'essai la suit.
 */
export const RETIRED_TRIAL_BUILDS: readonly { version: string; sha256: string }[] = [
  { version: '10.9.0-7328', sha256: 'bd078e4e521caf45343747c940f2b003a9378ebe70f330904987cadacdfc1430' }, // standalone
  { version: '10.9.0-7328', sha256: 'cfea22c99203daf4489c00a8b9adf69a7814433ecabf79ac3284644e4a646d8b' }, // Legacy_BGFX (antivirus)
];

/** Version retirée dont la construction est installée (même marqueur d'installation que celui noté), sinon rien. */
export function retiredTrialInstalled(root: string, entry: Component): string | undefined {
  for (const retired of RETIRED_TRIAL_BUILDS) {
    if (retired.version === entry.version) continue;
    const dir = componentPaths(root, entry.installDir, retired.version).version;
    if (fs.existsSync(dir) && readInstalledComponent(dir)?.sha256?.toLowerCase() === retired.sha256) return retired.version;
  }
  return undefined;
}

export function staleTrialVpx(root: string, manifest: Component[] = loadManifest(), done: Record<string, string> = {}): Component[] {
  return trialVpxEntries(manifest).filter((entry) => {
    if (done[entry.version]?.toLowerCase() === entry.sha256?.toLowerCase()) return false;
    const dir = componentPaths(root, entry.installDir, entry.version).version;
    if (fs.existsSync(dir) && componentBuildDiffers(dir, entry)) return true;
    return retiredTrialInstalled(root, entry) !== undefined;
  });
}

export function createTrialMigration(host: TrialMigrationHost): { start(): Promise<TrialMigrationResult>; settled(): Promise<unknown> } {
  const log = host.log ?? ((line: string) => console.log(line));
  let running: Promise<TrialMigrationResult> | undefined;

  async function run(): Promise<TrialMigrationResult> {
    const result: TrialMigrationResult = { replaced: [], failed: [] };
    const root = host.root();
    if (!root) return { ...result, skipped: 'sans-racine' };
    // Même règle que l'installation d'un VPX : un essai sans opérateur ne télécharge jamais de VPX.
    if (process.env.CYBERPINBALL_AUTOPILOT && process.env.CYBERPINBALL_TELECHARGER_VPX !== '1') return { ...result, skipped: 'sans-operateur' };
    let stale: Component[];
    try {
      stale = staleTrialVpx(root, host.manifest?.(), readMigrationDone(host.dataDir()));
    } catch (error) {
      log(`VPX d'essai : construction installée illisible, rien n'est remplacé (${(error as Error).message}).`); // i18n-ignore : journal
      return result;
    }
    if (!stale.length) return result;
    if (host.gameRunning?.()) return { ...result, skipped: 'partie-en-cours' };
    for (const entry of stale) {
      log(`VPX d'essai : la construction installée de la ${entry.version} n'est pas celle du manifeste, remplacement.`); // i18n-ignore : journal
      try {
        // La porte de téléchargement peut avoir pris une version voisine (la 7328 retirée ou retenue par l'antivirus, la 7482 prise à sa place) : c'est elle qu'on contrôle.
        const target = (await host.install(root, entry)) ?? entry;
        if (componentBuildDiffers(componentPaths(root, target.installDir, target.version).version, target)) throw new Error('empreinte encore différente après le remplacement'); // i18n-ignore : journal
        result.replaced.push(entry.version);
        noteMigrationDone(host.dataDir(), entry);
        const retired = retiredTrialInstalled(root, entry);
        if (retired && readTrialChoice(host.dataDir()) === retired) {
          // Le VPX d'essai choisi était la construction retirée : il suit celle du manifeste (ou sa voisine installée).
          writeTrialChoice(host.dataDir(), target.version);
          log(`VPX d'essai : le choix passe de la ${retired} (construction retirée) à la ${target.version}.`); // i18n-ignore : journal
        }
        if (target.version !== entry.version) {
          // Le VPX d'essai choisi pointait la construction périmée : il suit la voisine installée, sinon les parties garderaient l'ancienne.
          if (readTrialChoice(host.dataDir()) === entry.version) writeTrialChoice(host.dataDir(), target.version);
          log(`VPX d'essai : la ${entry.version} est remplacée par la ${target.version} (migration terminée).`); // i18n-ignore : journal
        } else log(`VPX d'essai : la ${entry.version} est remplacée par la construction du manifeste (migration terminée).`); // i18n-ignore : journal
      } catch (error) {
        const message = (error as Error).message;
        result.failed.push({ version: entry.version, error: message });
        log(`VPX d'essai : remplacement de la ${entry.version} non fait, l'ancienne construction reste en place (${message}).`); // i18n-ignore : journal
      }
    }
    return result;
  }

  return {
    /** Lance le remplacement (une seule fois par lancement) et rend son résultat. */
    start: () => (running ??= run()),
    /** Rend la main quand le remplacement est fini ; tout de suite s'il n'a pas été lancé. Ne rejette jamais. */
    settled: () => (running ?? Promise.resolve()).catch(() => undefined),
  };
}
