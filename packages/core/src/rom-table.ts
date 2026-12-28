// La ROM que le joueur choisit pour une table (Gérer la table > ROM de la table) : n'importe laquelle de la
// bibliothèque, pas seulement une révision voisine. Le script garde son nom de ROM ; une ligne de
// <table>\pinmame\alias.txt en fait charger une autre (romalias.ts), marquée comme voulue : le médecin ne propose
// pas de la retirer, et une nouvelle reprise d'installation ne la remplace pas.

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FileOp } from './fileops';
import { romAncestors } from './romfamily';
import { aliasFor, CHOSEN_ALIAS_COMMENT, historicAlias, readTableAliases, romFamilyOf, tableAliasFile, withAlias, withoutAlias } from './romalias';
import { listRoms, romKey, tableRomsDir } from './romlibrary';

export interface TableRomChoice {
  /** ROM que demande le script. */
  asked: string;
  /** ROM chargée quand le joueur n'en choisit pas : celle du script, ou le jeu que désigne son ancien nom. */
  own: string;
  /** Le fichier de `own` est à portée (dossier de la table ou bibliothèque). */
  ownReady: boolean;
  /** ROM chargée aujourd'hui. */
  current: string;
  /** Autres ROM à portée, du même jeu d'après leur nom (« mm_10 » pour « mm_109c »), les plus proches d'abord. */
  sameGame: string[];
  /** Toutes les autres, par ordre alphabétique. */
  others: string[];
  /** Ce qu'il faut écrire pour jouer cette ROM ; sans nom, ou avec `own`, la table revient à la ROM de son script. */
  ops(rom?: string): FileOp[];
}

/**
 * Choix de ROM d'une table. `roms` : celles que nomme son script, la première étant celle qu'il choisit ; s'il laisse
 * le choix (`romUndecided`), chacune peut être demandée, et l'alias les couvre toutes.
 */
export function tableRomChoice(folder: string, script: { roms: string[]; romUndecided?: boolean }, library?: string): TableRomChoice {
  const asked = script.roms[0]!;
  const names = script.romUndecided ? script.roms : [asked];
  const romsDir = tableRomsDir(folder);
  const here = listRoms(romsDir);
  const stored = library ? listRoms(library) : new Map<string, never>();
  const { text, lines } = readTableAliases(folder);
  const same = (a: string, b: string) => romKey(a) === romKey(b);
  const nameOf = (key: string) => path.basename((here.get(key) ?? stored.get(key))!.path).replace(/\.zip$/i, '');
  const ready = (rom: string) => here.has(romKey(rom)) || stored.has(romKey(rom));

  const own = historicAlias(asked) ?? asked;
  const current = aliasFor(lines, asked)?.rom ?? asked;
  const family = romFamilyOf(own);
  const all = [...new Set([...here.keys(), ...stored.keys()])].filter((k) => !same(k, own)).map(nameOf).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));

  const ops = (rom?: string): FileOp[] => {
    const target = rom && !same(rom, own) ? rom : undefined;
    let content = text;
    for (const name of names) {
      const real = target ?? historicAlias(name) ?? name;
      if (same(real, name)) content = withoutAlias(content, name);
      else content = withAlias(content, name, real, target ? `${CHOSEN_ALIAS_COMMENT} (${new Date().toLocaleDateString('fr-FR')})` : 'ancien nom de VPinMAME (release/VPMAlias.txt)'); // i18n-ignore : commentaire écrit dans alias.txt
    }
    const loaded = target ?? own;
    const out: FileOp[] = [];
    // Un clone ne démarre pas sans les ROM dont il est tiré : elles viennent avec lui.
    for (const name of [loaded, ...romAncestors(loaded)]) {
      const file = stored.get(romKey(name));
      if (file && !here.has(romKey(name))) out.push({ op: 'link', from: file.path, to: path.join(romsDir, path.basename(file.path)) });
    }
    const file = tableAliasFile(folder);
    if (content && content !== text) out.push({ op: 'write', path: file, content });
    else if (!content && fs.existsSync(file)) out.push({ op: 'trash', path: file });
    return out;
  };

  return {
    asked,
    own,
    ownReady: ready(own),
    current,
    sameGame: all.filter((r) => romFamilyOf(r) === family),
    others: all.filter((r) => romFamilyOf(r) !== family),
    ops,
  };
}
