// Le DOFLinx que Cyber Pinball installe à la demande du joueur (règles : packages/core/src/doflinx-install.ts),
// dans <racine>\tools\DOFLinx : archive officielle de GitHub, vérifiée par l'empreinte de l'API, extraite avec le
// tar de Windows. Un DOFLinx installé par le joueur (C:\DOFLinx…) n'est jamais modifié, mis à jour ni retiré d'ici.
// Rien ne se télécharge au lancement d'une partie : seule sa configuration y est réécrite (refresh).

import { execFile } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  DOFLINX_INI,
  DOFLINX_LATEST_URL,
  DOFLINX_NEEDED,
  DOFLINX_SHIPPED_INI,
  DOFLINX_STATE_FILE,
  fetchResumable,
  parseDofLinxRelease,
  readDofLinxInstalled,
  renameWithRetry,
  ResumableError,
  t,
  tLater,
  turnOffDofLinx,
  writeDofLinxConfig,
  writeFileAtomic,
  type DofLinxGame,
  type DofLinxInstalled,
  type DofLinxRelease,
  type DofSetup,
  type DownloadManager,
} from '@cyberpinball/core';

export interface DofLinxToolOptions {
  /** Racine de Cyber Pinball ; undefined avant l'installation. */
  root(): string | undefined;
  /** LED et retours de la borne (dof-files.ts, readDof) ; undefined sans VPX. */
  setup(): DofSetup | undefined;
  /** DOFLinx tourne-t-il ? Ses fichiers ne se remplacent pas alors. */
  running(): boolean;
  /** Requêtes réseau (fetch de Node par défaut ; un faux GitHub dans les essais). */
  fetch?: typeof fetch;
  downloads?: () => DownloadManager | undefined;
}

export interface DofLinxProgress {
  phase: 'download' | 'extract';
  received: number;
  total: number;
}

/** Délai de l'extraction (3 190 fichiers sur un disque lent, relus par l'antivirus). */
const EXTRACT_TIMEOUT_MS = 10 * 60_000;

export function sha256(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

function extract(archive: string, destination: string): Promise<void> {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'); // i18n-ignore : chemin
  fs.mkdirSync(destination, { recursive: true });
  return new Promise((resolve, reject) => {
    execFile(tar, ['-xf', archive, '-C', destination], { windowsHide: true, timeout: EXTRACT_TIMEOUT_MS }, (error) => {
      if (error) reject(new Error(t('extraction de DOFLinx impossible : {error}', { error: error.message.split('\n')[0]! })));
      else resolve();
    });
  });
}

/** Mise à jour : ce que l'ancien dossier a en plus (effets ajoutés par le joueur) passe dans le nouveau ; les journaux, non. */
function keepExtras(from: string, to: string): void {
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, e.name);
    const target = path.join(to, e.name);
    if (e.isDirectory()) {
      fs.mkdirSync(target, { recursive: true });
      keepExtras(source, target);
    } else if (!/\.log$/i.test(e.name) && !fs.existsSync(target)) fs.copyFileSync(source, target);
  }
}

export function createDofLinxTool(opts: DofLinxToolOptions) {
  const get = opts.fetch ?? fetch;
  const tools = () => (opts.root() ? path.join(opts.root()!, 'tools') : undefined);
  const dir = () => (tools() ? path.join(tools()!, 'DOFLinx') : undefined);

  const installed = (): DofLinxInstalled | undefined => (dir() ? readDofLinxInstalled(dir()!) : undefined);

  async function latest(signal?: AbortSignal): Promise<DofLinxRelease> {
    const response = await get(DOFLINX_LATEST_URL, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'CyberPinball' }, signal });
    if (!response.ok) throw new Error(t('GitHub a répondu {status}', { status: response.status }));
    const release = parseDofLinxRelease(await response.json());
    if (!release) throw new Error(t('version de DOFLinx illisible sur GitHub'));
    return release;
  }

  /** Réécrit la configuration du DOFLinx de Cyber Pinball d'après les LED de la borne ; rien pour celui du joueur. */
  function refresh(): void {
    if (installed()) writeDofLinxConfig(dir()!, opts.setup());
  }

  /**
   * Installe DOFLinx, ou le met à jour ; 'current' : la version installée est déjà la dernière. Le
   * téléchargement reprend après une coupure. L'ancien dossier n'est retiré qu'une fois le nouveau en place.
   */
  async function install(progress?: (p: DofLinxProgress) => void, signal?: AbortSignal): Promise<'installed' | 'current'> {
    const base = tools();
    const folder = dir();
    if (!base || !folder) throw new Error(t('Cyber Pinball n’est pas installé'));
    let release: DofLinxRelease;
    try {
      release = await latest(signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error(t('DOFLinx introuvable sur GitHub : {error}', { error: (error as Error).message }));
    }
    const before = installed();
    if (before?.sha256 === release.sha256) {
      refresh();
      return 'current';
    }
    fs.mkdirSync(base, { recursive: true });
    const part = path.join(base, 'doflinx.zip.part'); // i18n-ignore : nom de fichier
    const job = opts.downloads?.()?.track({
      id: `doflinx-${release.version}`,
      kind: 'component',
      title: tLater('DOFLinx {version}', { version: release.version }),
      source: { kind: 'http', label: 'github.com' },
      files: [{ ref: release.url, name: release.asset, bytes: release.size, dest: path.join(base, release.asset), part }],
      back: { screen: 'downloads' },
      resumable: true,
    });
    try {
      await fetchResumable({
        url: release.url,
        part,
        fetch: get,
        ...(signal ? { signal } : {}),
        size: release.size,
        onData: (received, total) => {
          job?.progress(received, total ?? release.size);
          progress?.({ phase: 'download', received, total: total ?? release.size });
        },
      });
    } catch (error) {
      job?.fail(fs.existsSync(part) ? 'network' : 'http', (error as Error).message);
      if (error instanceof ResumableError && error.reason === 'http') {
        fs.rmSync(part, { force: true });
        throw new Error(t('téléchargement de DOFLinx impossible (HTTP {status})', { status: error.status ?? 0 }));
      }
      throw error;
    }
    const actual = await sha256(part);
    if (actual !== release.sha256) {
      fs.rmSync(part, { force: true });
      const reason = t('empreinte SHA-256 différente de celle annoncée par GitHub');
      job?.fail('http', reason);
      throw new Error(t('DOFLinx refusé : {reason} ; fichier supprimé', { reason }));
    }
    job?.done([{ index: 0, file: part }]);
    progress?.({ phase: 'extract', received: release.size, total: release.size });
    const staging = path.join(base, 'doflinx-extraction'); // i18n-ignore : nom de dossier
    const old = path.join(base, 'doflinx-ancien'); // i18n-ignore : nom de dossier
    fs.rmSync(staging, { recursive: true, force: true });
    try {
      await extract(part, staging);
      const missing = DOFLINX_NEEDED.find((f) => !fs.existsSync(path.join(staging, f)));
      if (missing) throw new Error(t('{file} absent de l’archive de DOFLinx', { file: missing }));
      if (opts.running()) throw new Error(t('DOFLinx est lancé : ferme-le, puis recommence.'));
      // La configuration livrée vise C:\DOFLinx : gardée à côté, lue seulement pour les noms des jeux (dofLinxProcesses).
      const shipped = path.join(staging, 'config', DOFLINX_INI);
      if (fs.existsSync(shipped)) renameWithRetry(shipped, path.join(staging, 'config', DOFLINX_SHIPPED_INI));
      if (before) keepExtras(folder, staging);
      const state: DofLinxInstalled = { version: release.version, asset: release.asset, sha256: actual, installed: new Date().toISOString() };
      // registre-donnees : ignoré — dans tools\DOFLinx, le dossier du programme, pas dans celui des données
      writeFileAtomic(path.join(staging, DOFLINX_STATE_FILE), `${JSON.stringify(state, null, 2)}\n`);
      fs.rmSync(old, { recursive: true, force: true });
      if (fs.existsSync(folder)) renameWithRetry(folder, old);
      try {
        renameWithRetry(staging, folder);
      } catch (error) {
        if (fs.existsSync(old)) renameWithRetry(old, folder);
        throw error;
      }
      fs.rmSync(old, { recursive: true, force: true });
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
    fs.rmSync(part, { force: true });
    refresh();
    return 'installed';
  }

  /** Retire le DOFLinx de Cyber Pinball, et sa DLL des jeux donnés ; jamais celui du joueur. */
  function uninstall(games: { game: DofLinxGame; dir: string }[]): void {
    if (!installed()) return;
    if (opts.running()) throw new Error(t('DOFLinx est lancé : ferme-le, puis recommence.'));
    for (const g of games) turnOffDofLinx(dir()!, g.game, g.dir);
    fs.rmSync(dir()!, { recursive: true, force: true });
  }

  return { dir, installed, install, uninstall, refresh };
}

export type DofLinxTool = ReturnType<typeof createDofLinxTool>;
