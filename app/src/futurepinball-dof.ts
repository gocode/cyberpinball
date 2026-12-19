// DOF (LED, vibreurs, toys de la borne) pour les tables de Future Pinball (règles : packages/core/src/futurepinball-dof.ts).
//
// Une table de Future Pinball parle à DOF par l'objet COM « DirectOutput.ComObject » ; Future Pinball est un
// programme 32 bits. Avant chaque partie, ici : le DOF officiel 32 bits (GitHub, MIT) est installé une fois dans
// <racine>\tools\DirectOutput, son GlobalConfig vise les ini et le Cabinet.xml de la borne (ceux de VPX), l'objet
// COM est enregistré pour l'utilisateur (HKCU, vue 32 bits, sans droits d'administrateur), le port des LED est
// rendu à DOF ; après la partie, le journal de DOF est lu et ce qu'il dit (ou ne dit pas) est écrit au journal de
// Cyber Pinball. Un DOF 32 bits que le joueur a lui-même enregistré, et qui existe, n'est jamais touché.
// Tout est tenté sans jamais empêcher la partie : une panne est dite au journal, la table se lance quand même.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  DOF_COM_CLSID,
  DOF_GLOBAL_CONFIG,
  DOF_LATEST_URL,
  DOF_LOG,
  DOF_NEEDED,
  DOF_STATE_FILE,
  decodeRegFile,
  dofComVerdict,
  dofGameReport,
  dofGlobalConfigXml,
  dofReadyForFuturePinball,
  fetchResumable,
  parseDofLog,
  parseDofRelease,
  parseRegCodeBase,
  peArchitecture,
  readDofInstalled,
  renameWithRetry,
  ResumableError,
  tLater,
  userRegFile,
  writeFileAtomic,
  type DofInstalled,
  type DofRelease,
  type DofSetup,
  type DownloadManager,
} from '@cyberpinball/core';
import { sha256 } from './doflinx-tool';

/** Ce que DOF doit à la machine : les commandes de Windows, isolées pour les essais. */
export interface DofSystem {
  /** CodeBase de l'objet COM vu par un programme 32 bits (HKCU puis HKLM) ; undefined : pas d'enregistrement. */
  queryCodeBase(): Promise<string | undefined>;
  /** regasm /regfile : le .reg de l'objet COM de cette DLL, sans rien écrire dans le registre. */
  regFileOf(dll: string, out: string): Promise<void>;
  /** reg import dans la vue 32 bits. */
  importReg(file: string): Promise<void>;
  /** Un programme 32 bits crée-t-il l'objet ? (sans l'initialiser : le port des LED reste libre). */
  comResponds(): Promise<{ ok: boolean; detail?: string }>;
  extract(archive: string, destination: string): Promise<void>;
}

const windir = () => process.env.SystemRoot ?? 'C:\\Windows'; // i18n-ignore : chemin

function run(file: string, args: string[], timeout: number): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 1 << 20 }, (error, stdout, stderr) => {
      if (error) reject(new Error((stderr || stdout || error.message).toString().trim().split('\n')[0]));
      else resolve(stdout.toString());
    });
  });
}

export const realDofSystem: DofSystem = {
  async queryCodeBase() {
    for (const hive of ['HKCU', 'HKLM']) {
      try {
        const out = await run(path.join(windir(), 'System32', 'reg.exe'), ['query', `${hive}\\Software\\Classes\\CLSID\\${DOF_COM_CLSID}\\InprocServer32`, '/v', 'CodeBase', '/reg:32'], 15_000);
        const found = parseRegCodeBase(out);
        if (found) return found;
      } catch {
        // pas de clé dans cette ruche
      }
    }
    return undefined;
  },
  async regFileOf(dll, out) {
    await run(path.join(windir(), 'Microsoft.NET', 'Framework', 'v4.0.30319', 'regasm.exe'), [dll, `/regfile:${out}`, '/codebase', '/nologo'], 60_000);
  },
  async importReg(file) {
    await run(path.join(windir(), 'System32', 'reg.exe'), ['import', file, '/reg:32'], 30_000);
  },
  async comResponds() {
    const script = "try { $o = New-Object -ComObject DirectOutput.ComObject; if ($o) { 'ok' } else { 'ko vide' } } catch { 'ko ' + $_.Exception.Message }";
    try {
      const out = (await run(path.join(windir(), 'SysWOW64', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], 60_000)).trim();
      return out.startsWith('ok') ? { ok: true } : { ok: false, detail: out.slice(0, 200) };
    } catch (error) {
      return { ok: false, detail: (error as Error).message.slice(0, 200) };
    }
  },
  async extract(archive, destination) {
    fs.mkdirSync(destination, { recursive: true });
    await run(path.join(windir(), 'System32', 'tar.exe'), ['-xf', archive, '-C', destination], 5 * 60_000);
  },
};

export interface FuturePinballDofOptions {
  /** Racine de Cyber Pinball ; undefined avant l'installation. */
  root(): string | undefined;
  /** LED et retours de la borne (dof-files.ts, readDof). */
  setup(): DofSetup | undefined;
  /** Rend le port des LED à DOF (ledService.gameStarted). */
  releaseLeds(): Promise<void> | void;
  log(line: string): void;
  fetch?: typeof fetch;
  downloads?: () => DownloadManager | undefined;
  system?: DofSystem;
  /** Délai de l'installation d'un DOF absent ; la partie part ensuite sans. */
  installTimeoutMs?: number;
}

export interface FuturePinballDofRun {
  /** DOF est prêt pour cette partie (le port des LED lui a été rendu). */
  active: boolean;
  /** Après la partie : ce que DOF a fait, au journal. */
  finish(): void;
}

const NOTHING: FuturePinballDofRun = { active: false, finish: () => undefined };

export function createFuturePinballDof(opts: FuturePinballDofOptions) {
  const get = opts.fetch ?? fetch;
  const system = opts.system ?? realDofSystem;
  const dir = () => (opts.root() ? path.join(opts.root()!, 'tools', 'DirectOutput') : undefined);

  async function latest(signal?: AbortSignal): Promise<DofRelease> {
    const response = await get(DOF_LATEST_URL, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'CyberPinball' }, ...(signal ? { signal } : {}) });
    if (!response.ok) throw new Error(`GitHub a répondu ${response.status}`); // i18n-ignore : journal
    const release = parseDofRelease(await response.json());
    if (!release) throw new Error('aucune archive 32 bits de DOF sur GitHub'); // i18n-ignore : journal
    return release;
  }

  const writeState = (folder: string, state: DofInstalled) => {
    // registre-donnees : ignoré — dans tools\DirectOutput, le dossier du programme, pas dans celui des données
    writeFileAtomic(path.join(folder, DOF_STATE_FILE), `${JSON.stringify(state, null, 2)}\n`);
  };

  /** Installe le DOF officiel 32 bits ; le téléchargement reprend après une coupure. */
  async function install(signal: AbortSignal): Promise<DofInstalled> {
    const base = path.dirname(dir()!);
    const folder = dir()!;
    const release = await latest(signal);
    fs.mkdirSync(base, { recursive: true });
    const part = path.join(base, 'directoutput.zip.part'); // i18n-ignore : nom de fichier
    const job = opts.downloads?.()?.track({
      id: `directoutput-${release.version}`,
      kind: 'component',
      title: tLater('DOF {version}', { version: release.version }),
      source: { kind: 'http', label: 'github.com' },
      files: [{ ref: release.url, name: release.asset, bytes: release.size, dest: path.join(base, release.asset), part }],
      back: { screen: 'downloads' },
      resumable: true,
    });
    try {
      await fetchResumable({ url: release.url, part, fetch: get, signal, size: release.size, onData: (received, total) => job?.progress(received, total ?? release.size) });
    } catch (error) {
      job?.fail(fs.existsSync(part) ? 'network' : 'http', (error as Error).message);
      if (error instanceof ResumableError && error.reason === 'http') fs.rmSync(part, { force: true });
      throw error;
    }
    const actual = await sha256(part);
    if (actual !== release.sha256) {
      fs.rmSync(part, { force: true });
      job?.fail('http', 'sha256');
      throw new Error('empreinte SHA-256 différente de celle annoncée par GitHub ; fichier supprimé'); // i18n-ignore : journal
    }
    job?.done([{ index: 0, file: part }]);
    const staging = path.join(base, 'directoutput-extraction'); // i18n-ignore : nom de dossier
    const old = path.join(base, 'directoutput-ancien'); // i18n-ignore : nom de dossier
    fs.rmSync(staging, { recursive: true, force: true });
    try {
      await system.extract(part, staging);
      const missing = DOF_NEEDED.find((f) => !fs.existsSync(path.join(staging, f)));
      if (missing) throw new Error(`${missing} absent de l'archive de DOF`); // i18n-ignore : journal
      const state: DofInstalled = { version: release.version, asset: release.asset, sha256: actual, installed: new Date().toISOString() };
      writeState(staging, state);
      fs.rmSync(old, { recursive: true, force: true });
      if (fs.existsSync(folder)) renameWithRetry(folder, old);
      try {
        renameWithRetry(staging, folder);
      } catch (error) {
        if (fs.existsSync(old)) renameWithRetry(old, folder);
        throw error;
      }
      fs.rmSync(old, { recursive: true, force: true });
      fs.rmSync(part, { force: true });
      return state;
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
    }
  }

  /** L'objet COM enregistré pour ce DOF (HKCU, vue 32 bits), d'après le .reg que regasm écrit sans rien enregistrer. */
  async function register(folder: string): Promise<void> {
    const reg = path.join(os.tmpdir(), `cyberpinball-dof-${process.pid}.reg`); // i18n-ignore : nom de fichier
    try {
      await system.regFileOf(path.join(folder, 'DirectOutputComObject.dll'), reg);
      const text = userRegFile(decodeRegFile(fs.readFileSync(reg))); // lecture entière : .reg que regasm vient d'écrire, moins de 5 Ko
      if (!text) throw new Error("le .reg de regasm n'est pas celui de l'objet COM de DOF"); // i18n-ignore : journal
      // reg import lit l'Unicode avec sa marque d'ordre des octets.
      fs.writeFileSync(reg, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
      await system.importReg(reg);
    } finally {
      fs.rmSync(reg, { force: true });
    }
  }

  /** À appeler avant de lancer une table de Future Pinball. Ne lève jamais. */
  async function prepare(ctx: { tableId: string; gameDir: string | undefined }): Promise<FuturePinballDofRun> {
    const say = (line: string) => opts.log(`Future Pinball (${ctx.tableId}) : ${line}`); // i18n-ignore : journal
    try {
      const folder = dir();
      const setup = opts.setup();
      if (!folder) return NOTHING;
      if (!setup || !dofReadyForFuturePinball(setup)) {
        say('DOF : aucune configuration de LED et retours (directoutputconfig.ini du DOF Config Tool) sur cette borne ; la table joue sans toys.'); // i18n-ignore : journal
        return NOTHING;
      }
      if (ctx.gameDir && !fs.existsSync(path.join(ctx.gameDir, 'BAM', 'plugins', 'icom.dll'))) {
        say("DOF : le plugin iCOM de BAM (BAM\\plugins\\icom.dll) est absent ; seules les tables dont le script crée elles-mêmes l'objet DirectOutput parleront à DOF."); // i18n-ignore : journal
      }
      let installed = readDofInstalled(folder);
      const verdictOf = async () => {
        const codeBase = await system.queryCodeBase();
        let exists = false;
        let architecture: 'x86' | 'x64' | undefined;
        if (codeBase) {
          exists = fs.existsSync(codeBase);
          if (exists) {
            try {
              const fd = fs.openSync(codeBase, 'r');
              try {
                const head = Buffer.alloc(4096);
                architecture = peArchitecture(head.subarray(0, fs.readSync(fd, head, 0, head.length, 0)));
              } finally {
                fs.closeSync(fd);
              }
            } catch {
              // architecture inconnue : l'enregistrement est jugé bon
            }
          }
        }
        return dofComVerdict({ ...(codeBase ? { codeBase } : {}), exists, ...(architecture ? { architecture } : {}), ownDir: folder, ...(installed ? { installed } : {}) });
      };
      let verdict = await verdictOf();
      // Un DOF 32 bits du joueur qui existe sert tel quel ; sinon le nôtre (installé à la première partie).
      if (verdict.action === 'keep' && verdict.owner === 'player') {
        say(`DOF : l'objet COM du joueur (${verdict.codeBase}) est gardé tel quel ; sa configuration (dossier Config à côté de sa DLL) prime sur celle de Cyber Pinball.`); // i18n-ignore : journal
      } else {
        if (!installed) {
          say('DOF : première partie avec DOF sur une table de Future Pinball, le DOF officiel 32 bits (github.com/DirectOutput/DirectOutput, environ 11 Mo) est téléchargé.'); // i18n-ignore : journal
          const abort = new AbortController();
          const timer = setTimeout(() => abort.abort(), opts.installTimeoutMs ?? 120_000);
          try {
            installed = await install(abort.signal);
            verdict = await verdictOf();
          } finally {
            clearTimeout(timer);
          }
        }
        const logFile = path.join(folder, DOF_LOG);
        fs.mkdirSync(path.join(folder, 'Config'), { recursive: true });
        const config = path.join(folder, 'Config', DOF_GLOBAL_CONFIG);
        const xml = dofGlobalConfigXml(setup, logFile);
        if (!fs.existsSync(config) || fs.readFileSync(config, 'utf8') !== xml) writeFileAtomic(config, xml); // registre-donnees : ignoré — dans tools\DirectOutput
        if (verdict.action === 'register') {
          const why = { absent: "pas d'objet COM visible d'un programme 32 bits", dead: `objet COM vers un dossier disparu (${verdict.codeBase})`, 'wrong-bits': `objet COM vers un DOF 64 bits (${verdict.codeBase}), que Future Pinball (32 bits) ne peut pas charger`, update: 'nouvelle version de DOF' }[verdict.why]; // i18n-ignore : journal
          say(`DOF : enregistrement de l'objet COM (${why}).`); // i18n-ignore : journal
          await register(folder);
          installed = { ...installed!, registeredFor: installed!.sha256 };
          writeState(folder, installed);
        }
      }
      const com = await system.comResponds();
      if (!com.ok) {
        say(`DOF : l'objet COM « DirectOutput.ComObject » ne répond pas à un programme 32 bits (${com.detail ?? 'sans détail'}) ; les LED restent à Cyber Pinball et la table joue sans toys.`); // i18n-ignore : journal
        return NOTHING;
      }
      // Le journal de DOF est effacé : ce qu'on y lira après la partie vient de cette partie, ou de rien.
      const logFile = path.join(folder, DOF_LOG);
      fs.rmSync(logFile, { force: true });
      await opts.releaseLeds();
      say(`DOF : prêt (${installed ? `DOF ${installed.version}, ` : ''}${setup.ini.length} ini, ${setup.cabinet ? 'Cabinet.xml' : 'sans Cabinet.xml'}) ; le port des LED est rendu à DOF pour la partie.`); // i18n-ignore : journal
      return {
        active: true,
        finish() {
          try {
            let text: string | undefined;
            try {
              text = fs.readFileSync(logFile, 'utf8');
            } catch {
              text = undefined;
            }
            for (const line of dofGameReport({ facts: parseDofLog(text), fresh: text !== undefined, comWorks: true })) say(line);
          } catch (error) {
            say(`DOF : journal de DOF illisible (${(error as Error).message}).`); // i18n-ignore : journal
          }
        },
      };
    } catch (error) {
      say(`DOF : pas préparé (${(error as Error).message}) ; la partie se lance quand même, sans toys.`); // i18n-ignore : journal
      return NOTHING;
    }
  }

  return { dir, prepare };
}

export type FuturePinballDof = ReturnType<typeof createFuturePinballDof>;
