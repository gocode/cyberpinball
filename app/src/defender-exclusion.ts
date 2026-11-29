// Exclusion de VPX de l'analyse de Microsoft Defender (packages/core/src/defender.ts), posée et retirée avec
// l'autorisation de Windows (UAC), sur le modèle de la règle du pare-feu (firewall-rule.ts) : un script en fichier,
// lancé élevé, une seule demande. Windows cache les exclusions aux programmes sans droits d'administrateur : Cyber
// Pinball note lui-même ce qu'il a posé (<données>\logs\defender.json) et ne relit jamais Windows.
// Pendant un essai (mode simulé), rien n'est envoyé à Windows : seule la note est écrite.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  defenderExclusionScript,
  ELEVATION_WAIT_MS,
  exclusionCurrent,
  noteExclusionPosed,
  noteExclusionRemoved,
  powershellExe,
  powershellFileText,
  POWERSHELL_POLICY,
  psQuote,
  readDefenderState,
  type DefenderState,
} from '@cyberpinball/core';
import { spawnRun, type Run } from './firewall-rule';

/** Code de Start-Process quand l'utilisateur refuse l'élévation (ERROR_CANCELLED). */
const CANCELLED = 1223;
/** Defender n'a pas gardé l'exclusion (defenderExclusionScript). */
const NOT_KEPT = 3;
/** Commande refusée : Defender absent, ou géré ailleurs (un autre antivirus, une stratégie d'entreprise). */
const REFUSED = 4;

export type DefenderResult = { ok: true } | { cancelled: true } | { error: string };

export interface DefenderExclusion {
  simulated: boolean;
  /** Ce que Cyber Pinball a noté (jamais relu auprès de Windows). */
  state(): DefenderState;
  /** Les programmes à exclure pour la version active de VPX (chemins complets) ; undefined sans VPX. */
  programs(): string[] | undefined;
  /** L'exclusion de la version active est notée posée. */
  current(): boolean;
  /** Pose l'exclusion de la version active (retire d'abord celle d'une autre version) : une seule autorisation. */
  exclude(table?: string): Promise<DefenderResult>;
  /** Retire toute exclusion posée par Cyber Pinball. */
  remove(): Promise<DefenderResult>;
}

export function createDefenderExclusion(opts: { logsDir: string; simulated: boolean; programs: () => string[] | undefined; log?: (line: string) => void; run?: Run }): DefenderExclusion {
  const run = opts.run ?? spawnRun;
  const state = () => readDefenderState(opts.logsDir);
  const programs = () => {
    const list = opts.programs();
    return list?.length ? list : undefined;
  };
  /** Le script, lancé élevé : une seule demande à Windows (même mécanisme que le pare-feu). */
  const elevated = async (script: string): Promise<DefenderResult> => {
    const file = path.join(os.tmpdir(), `cyberpinball-defender-${process.pid}-${Date.now()}.ps1`);
    fs.writeFileSync(file, powershellFileText(script), 'utf8');
    const powershell = powershellExe();
    const elevate = `try { $p = Start-Process -FilePath ${psQuote(powershell)} -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', '${POWERSHELL_POLICY}', '-File', ${psQuote(`"${file}"`)}); exit $p.ExitCode } catch { [Console]::Error.WriteLine($_.Exception.Message); if ($_.Exception.Message -match 'cancel|annul') { exit ${CANCELLED} } else { exit 1 } }`;
    try {
      const r = await run(powershell, ['-NoProfile', '-NonInteractive', '-Command', elevate], ELEVATION_WAIT_MS);
      if (r.status === 0) return { ok: true };
      if (r.status === CANCELLED) return { cancelled: true };
      if (r.status === NOT_KEPT) return { error: 'Defender n’a pas gardé l’exclusion.' }; // i18n-ignore : message technique, relayé par defender-menu.ts
      if (r.status === REFUSED) return { error: 'Defender a refusé la commande (un autre antivirus ou une stratégie de l’entreprise le gère).' }; // i18n-ignore : idem
      return { error: r.stderr.trim() || `PowerShell : code ${r.status}` }; // i18n-ignore : message de Windows, sinon code de sortie
    } finally {
      fs.rmSync(file, { force: true });
    }
  };
  return {
    simulated: opts.simulated,
    state,
    programs,
    current: () => exclusionCurrent(state(), programs()),
    async exclude(table) {
      const add = programs();
      if (!add) return { error: 'VPX n’est pas installé.' }; // i18n-ignore : message technique, relayé par defender-menu.ts
      const previous = state().exclusion?.programs ?? [];
      const remove = previous.filter((p) => !add.some((a) => a.toLowerCase() === p.toLowerCase()));
      opts.log?.(`Defender : exclusion de ${add.join(', ')} demandée à Windows (UAC)${remove.length ? `, après retrait de ${remove.join(', ')}` : ''}${opts.simulated ? ' [simulée]' : ''}.`); // i18n-ignore : journal
      if (!opts.simulated) {
        const result = await elevated(defenderExclusionScript({ add, remove }));
        if (!('ok' in result)) return result;
      }
      noteExclusionPosed(opts.logsDir, add, table);
      return { ok: true };
    },
    async remove() {
      const posed = state().exclusion?.programs ?? [];
      opts.log?.(`Defender : retrait de l'exclusion de ${posed.join(', ') || '(aucune notée)'} demandé à Windows (UAC)${opts.simulated ? ' [simulé]' : ''}.`); // i18n-ignore : journal
      if (!opts.simulated && posed.length) {
        const result = await elevated(defenderExclusionScript({ add: [], remove: posed }));
        if (!('ok' in result)) return result;
      }
      noteExclusionRemoved(opts.logsDir);
      return { ok: true };
    },
  };
}
