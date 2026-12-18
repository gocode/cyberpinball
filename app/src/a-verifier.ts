// « Vérifier avant la première partie » (a-verifier.ts du cœur) : le diagnostic d'un grand import ne
// s'enchaîne pas table par table. Ce module tient la liste des tables pas encore vues par le diagnostic,
// le diagnostic qui passe avant la première partie d'une de ces tables, et l'écran de fin d'import qui
// laisse le choix. Aucun import d'electron ni de library.ts : l'appelant donne ce dont il a besoin.
//
// Avant la partie : les réparations qui ne demandent rien (constats avec correction, hors cadrage à
// choisir, commande système ou dossier à désigner) sont faites ; on ne s'arrête que si une question
// bloque (constat d'erreur sans correction, cadrage ou dossier à choisir) : l'écran de vérification de
// la table s'ouvre et la partie ne part pas. Sinon la table sort de la liste et la partie part.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import {
  addUnverified,
  checkUnverified,
  isUnverified,
  loadUnverified,
  removeUnverified,
  saveUnverified,
  t,
  tn,
  type Finding,
  type TableEntry,
} from '@cyberpinball/core';
import type { Action, Built, Row } from './library-types';

export interface ToVerifyHost {
  dataDir: string;
  /** Les constats du médecin pour cette table (script lu si besoin). */
  analyse(table: TableEntry): Promise<{ findings: Finding[] }>;
  /** Applique des corrections ; rend le fichier de la table, qui a pu changer de place. */
  repair(table: TableEntry, findings: Finding[]): string;
  /** Ce constat demande un choix (cadrage) : jamais appliqué sans le joueur. */
  needsChoice(finding: Finding): boolean;
  find(file: string): TableEntry | undefined;
  /** Ouvre l'écran de vérification de ces tables, l'une après l'autre. */
  openDoctor(files: string[]): void;
  /** Ouvre un écran fourni (library.openCustom). */
  show(build: () => Built, at?: number): void;
  leave(): void;
}

export interface ToVerify {
  count(): number;
  isPending(file: string): boolean;
  /** Tables importées : à vérifier avant leur première partie. */
  record(files: string[]): void;
  /** Le diagnostic les a montrées : elles sont vérifiées. */
  mark(files: string[]): void;
  /** Avant une partie : vrai pour lancer, faux si une question bloque (son écran est ouvert). */
  beforePlay(table: TableEntry): Promise<boolean>;
  /** Écran de fin d'un grand import. */
  openDone(files: string[], added: Row[]): void;
  /** Ligne et action des écrans « Ajouter une table » et « Tables à confirmer » : « Tables à vérifier (N) ». */
  entry(): { row: Omit<Row, 'action'>; action: Action } | undefined;
}

export function createToVerify(host: ToVerifyHost): ToVerify {
  const store = () => loadUnverified(host.dataDir);

  /** La liste relue contre le disque : une table supprimée n'attend plus rien. */
  function pending(): string[] {
    const checked = checkUnverified(store());
    if (checked.gone.length) saveUnverified(host.dataDir, checked.store);
    return checked.store.entries.map((e) => e.file);
  }

  function mark(files: string[]): void {
    const before = store();
    if (!files.some((f) => isUnverified(before, f))) return;
    saveUnverified(host.dataDir, removeUnverified(before, files));
  }

  /** Les constats qu'on répare sans rien demander. */
  function automatic(f: Finding): boolean {
    return Boolean(f.fix) && !f.note && !f.command && !f.pick && !host.needsChoice(f);
  }

  /** Les constats qui arrêtent la partie : une erreur sans correction, ou un choix à faire. */
  function blocks(f: Finding): boolean {
    if (f.note || automatic(f)) return false;
    return f.severity === 'error' || Boolean(f.pick) || Boolean(f.command) || (Boolean(f.fix) && host.needsChoice(f));
  }

  return {
    count: () => pending().length,
    isPending: (file) => isUnverified(store(), file),
    record(files) {
      if (files.length) saveUnverified(host.dataDir, addUnverified(store(), files, new Date()));
    },
    mark,
    async beforePlay(table) {
      if (!isUnverified(store(), table.file)) return true;
      let findings: Finding[];
      try {
        findings = (await host.analyse(table)).findings;
      } catch (error) {
        // Une table dont le diagnostic échoue ne bloque pas la partie ; elle reste à vérifier.
        console.log(`Vérification avant la partie (${table.id}) : impossible (${(error as Error).message}), la partie part quand même.`); // i18n-ignore : journal
        return true;
      }
      let file = table.file;
      const fixes = findings.filter(automatic);
      if (fixes.length) {
        try {
          file = host.repair(table, fixes);
        } catch (error) {
          console.log(`Vérification avant la partie (${table.id}) : réparation impossible (${(error as Error).message}).`); // i18n-ignore : journal
          host.openDoctor([table.file]);
          return false;
        }
      }
      if (findings.some(blocks)) {
        // L'écran de vérification montre la table : elle y est vue (mark par l'analyse de l'écran).
        host.openDoctor([file]);
        return false;
      }
      mark([table.file, file]);
      return true;
    },
    openDone(files, added) {
      const left = (): TableEntry[] => files.map((f) => host.find(f)).filter((x): x is TableEntry => Boolean(x));
      host.show(() => ({
        heading: t('Tables installées'),
        lead: t('{n} tables sont installées. Leur diagnostic se fait avant leur première partie : les réparations qui ne demandent rien sont appliquées, et la partie ne s’arrête que si une question bloque.', { n: files.length }),
        sections: added.length ? [{ rows: added }] : [],
        actions: [
          { label: t('Vérifier chaque table avant sa première partie'), detail: tn(files.length, '{n} table', '{n} tables'), tone: 'ok', icon: 'check', run: () => host.leave() },
          { label: t('Vérifier maintenant, table par table'), detail: t('Un écran de vérification par table, l’une après l’autre'), opens: false as const, run: () => host.openDoctor(left().map((x) => x.file)) },
        ],
        back: () => host.leave(),
      }));
    },
    entry() {
      const n = pending().length;
      if (!n) return undefined;
      return {
        row: { text: t('Tables à vérifier'), detail: tn(n, '{n} table attend son diagnostic, fait avant sa première partie', '{n} tables attendent leur diagnostic, fait avant leur première partie'), tone: 'info', badges: [String(n)] },
        action: { label: t('Vérifier maintenant, table par table'), detail: tn(n, '{n} table', '{n} tables'), icon: 'check', opens: false as const, run: () => host.openDoctor(pending()) },
      };
    },
  };
}
