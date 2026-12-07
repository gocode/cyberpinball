// Registre de VPX 10 emprunté le temps d'une partie avec la copie gérée (registre-emprunt.ts du cœur : la règle).
// Ce registre est celui de tous les VPX 10 du PC, dont celui de l'autre installation (PinUP Popper, PinballX) :
// tout ce qui s'y écrit passe par le port de l'emprunt, qui note la valeur d'origine dans un témoin AVANT d'écrire,
// puis la rend à la fin de la partie, ou au démarrage suivant si Cyber Pinball s'est arrêté en route. Une valeur que
// quelqu'un d'autre a changée entre-temps n'est jamais défaite : on ne rend que ce qu'on a écrit.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { loanWitnessText, parseLoanWitness, planLoanReturn, writeFileAtomic, type LoanWitness } from '@cyberpinball/core';
import { VP10_PLAYER_KEY, windowsRegistry, type RegistryPort } from './vpx-gere';

const WITNESS = 'registre-vp10-avant-jeu.json';

export interface RegistryLoan {
  /** Le registre à donner à tout ce qui écrit pour la partie : chaque écriture est notée avant d'être faite. */
  port: RegistryPort;
  /** Fin de la partie : rend ce qui a été emprunté. Ne lève jamais ; sans effet quand rien n'a été écrit. */
  giveBack(): void;
}

/** Rend les valeurs du témoin et l'efface ; le garde si une restitution échoue (la partie suivante, ou le démarrage, réessaie). */
function returnWitness(file: string, witness: LoanWitness, registry: RegistryPort, log: (line: string) => void, label: string): void {
  let failed = false;
  try {
    for (const r of planLoanReturn(registry.read(witness.key), witness)) {
      try {
        if (r.op === 'set') {
          registry.write(witness.key, r.name, r.value);
          log(`${label}Registre VP10 : ${r.name} rendu (${r.from} → ${r.value}).`); // i18n-ignore : journal
        } else if (r.op === 'delete') {
          registry.delete(witness.key, r.name);
          log(`${label}Registre VP10 : ${r.name} retiré, il n'existait pas avant la partie.`); // i18n-ignore : journal
        } else {
          log(`${label}Registre VP10 : ${r.name} a changé pendant la partie (${r.now ?? 'absent'}), laissé tel quel.`); // i18n-ignore : journal
        }
      } catch (error) {
        failed = true;
        log(`${label}Registre VP10 : ${r.name} pas rendu (${(error as Error).message}).`); // i18n-ignore : journal
      }
    }
  } catch (error) {
    failed = true;
    log(`${label}Registre VP10 illisible, rien n'est rendu (${(error as Error).message}).`); // i18n-ignore : journal
  }
  if (failed) return;
  try {
    fs.rmSync(file, { force: true });
  } catch {
    // Un témoin resté ne fait que refaire ce constat : chaque valeur est déjà rendue ou changée par quelqu'un d'autre.
  }
}

/** Démarrage (et début de chaque emprunt) : ce qu'une partie arrêtée en route a laissé dans le registre est rendu. Ne lève jamais. */
export function restoreLeftoverVp10Registry(dataDir: string, log: (line: string) => void, registry: RegistryPort = windowsRegistry): void {
  const file = path.join(dataDir, WITNESS);
  try {
    if (!fs.existsSync(file)) return;
    const witness = parseLoanWitness(fs.readFileSync(file, 'utf8'));
    if (witness) returnWitness(file, witness, registry, log, 'Partie précédente interrompue : '); // i18n-ignore : journal
    else fs.rmSync(file, { force: true });
  } catch (error) {
    log(`Registre VP10 : témoin d'une partie précédente illisible (${(error as Error).message}).`); // i18n-ignore : journal
  }
}

/**
 * Ouvre l'emprunt d'une partie. Le port refuse une autre clé que celle de VPX 10, ne retire rien, et ne touche
 * pas une valeur qui n'est pas un nombre (il ne saurait pas la rendre).
 */
export function openRegistryLoan(opts: { dataDir: string; label: string; log: (line: string) => void; registry?: RegistryPort }): RegistryLoan {
  const registry = opts.registry ?? windowsRegistry;
  const file = path.join(opts.dataDir, WITNESS);
  restoreLeftoverVp10Registry(opts.dataDir, opts.log, registry);
  const witness: LoanWitness = { key: VP10_PLAYER_KEY, entries: [] };
  const port: RegistryPort = {
    read: (key) => registry.read(key),
    write(key, name, value) {
      if (key.toLowerCase() !== witness.key.toLowerCase()) throw new Error(`${key} : clé non empruntée`); // i18n-ignore : journal
      const current = registry.read(key);
      const found = Object.keys(current).find((k) => k.toLowerCase() === name.toLowerCase());
      const now = found === undefined ? undefined : current[found];
      if (now === value) return;
      if (now !== undefined && typeof now !== 'number') throw new Error(`${name} n'est pas un nombre, laissé tel quel`); // i18n-ignore : journal
      const known = witness.entries.find((e) => e.name.toLowerCase() === name.toLowerCase());
      if (known) known.written = value;
      else witness.entries.push({ name, before: now, written: value });
      // Le témoin d'abord : un arrêt entre les deux lignes laisse un témoin qui rend ce qui n'a peut-être pas été écrit (sans effet).
      writeFileAtomic(file, loanWitnessText(witness));
      registry.write(key, name, value);
    },
    delete() {
      throw new Error("l'emprunt ne retire rien du registre"); // i18n-ignore : journal
    },
  };
  return {
    port,
    giveBack() {
      if (witness.entries.length) returnWitness(file, witness, registry, opts.log, `${opts.label} : `);
    },
  };
}
