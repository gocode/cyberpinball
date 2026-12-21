// Régénère packages/core/src/unspike-roms.ts : le catalogue des cartes SD de l'UnSpike que Cyber Pinball
// installe (app/src/unspike-install.ts), tiré du roms.ini que son lanceur embarque.
//   node scripts/unspike-catalogue.mjs <dossier d'UnSpike décompressé | unspike-launcher.exe>
//
// Ce n'est que le repli d'avant l'installation d'UnSpike (le joueur voit quelle carte il lui faut avant de
// l'installer) : une fois installé, le catalogue lu est celui du lanceur installé (unspike-catalogue.ts),
// jamais celui-ci. Seules les métadonnées sont gardées : titre, fichier, taille, MD5, jeu.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKER = '; roms.ini - the SD card images';
const KEEP = new Set(['title', 'file', 'size', 'md5', 'game']);

const arg = process.argv[2];
if (!arg) {
  console.error("Usage : node scripts/unspike-catalogue.mjs <dossier d'UnSpike | unspike-launcher.exe>");
  process.exit(2);
}
const exe = fs.statSync(arg).isDirectory() ? path.join(arg, 'unspike-launcher.exe') : arg;
const raw = fs.readFileSync(exe).toString('latin1'); // lecture entière : outil de développement, une fois par version d'UnSpike
const at = raw.indexOf(MARKER);
if (at < 0) {
  console.error(`Pas de roms.ini embarqué dans ${exe}.`);
  process.exit(1);
}
const text = raw.slice(at, raw.indexOf('\0', at));

const out = [];
let wrote = false;
for (const line of text.split(/\r?\n/)) {
  const section = /^\s*\[([^\]]+)\]/.exec(line)?.[1];
  if (section !== undefined) {
    wrote = !section.startsWith('_');
    if (wrote) out.push('', `[${section}]`);
    continue;
  }
  const key = /^\s*([a-z0-9_]+)\s*=/.exec(line)?.[1];
  if (wrote && key && KEEP.has(key)) out.push(line.trim());
}

const target = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'core', 'src', 'unspike-roms.ts');
const version = /UnSpike-(\d[\w.-]*)/i.exec(path.basename(path.dirname(path.resolve(exe))))?.[1] ?? process.argv[3] ?? 'inconnue';
fs.writeFileSync(
  target,
  [
    '// i18n-ignore-file : catalogue de cartes en anglais (roms.ini d\'UnSpike), pas du texte d\'interface.',
    `// Généré par scripts/unspike-catalogue.mjs depuis le roms.ini de l'UnSpike ${version} (licence MIT, mGGk) : ne pas modifier à la main.`,
    "// Repli d'avant l'installation d'UnSpike ; une fois installé, c'est son propre catalogue qui est lu (unspike-catalogue.ts).",
    '',
    `export const PINNED_ROMS_VERSION = '${version}';`,
    '',
    `export const PINNED_ROMS_INI = \`${out.join('\n').trim()}\n\`;`,
    '',
  ].join('\n'),
);
console.log(`${target} : ${out.filter((l) => l.startsWith('[')).length} cartes.`);
