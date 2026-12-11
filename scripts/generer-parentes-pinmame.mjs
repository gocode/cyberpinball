// Génère packages/core/src/romclones.ts : parenté des jeux de PinMAME (clone -> parent), lue dans
// libpinmame (PinmameGetGames : name, clone_of) de la copie de VPX livrée avec Cyber Pinball.
// Usage : node scripts/generer-parentes-pinmame.mjs [chemin\pinmame64.dll]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const koffi = require('koffi');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dll = process.argv[2] ?? path.join(root, 'build', 'vpx-corrige', 'plugins', 'pinmame', 'pinmame64.dll');
const lib = koffi.load(dll);
const Game = koffi.struct('PinmameGame', { name: 'const char*', clone_of: 'const char*', description: 'const char*', year: 'const char*', manufacturer: 'const char*', flags: 'int', found: 'int' });
const Callback = koffi.proto('void PinmameGameCallback(const PinmameGame* game, const void* user)');
// libpinmame ne liste ses jeux qu'une fois configurée (sinon le rappel n'est jamais appelé).
const config = Buffer.alloc(8192);
config.writeInt32LE(44100, 4);
lib.func('void PinmameSetConfig(void* config)')(config);
const getGames = lib.func('int PinmameGetGames(PinmameGameCallback* callback, const void* user)');
const pairs = [];
const names = new Set();
const cb = koffi.register((ptr) => {
  const g = koffi.decode(ptr, Game);
  names.add(g.name);
  if (g.clone_of) pairs.push([g.name, g.clone_of]);
}, koffi.pointer(Callback));
getGames(cb, null);
koffi.unregister(cb);
if (names.size < 1000 || pairs.length < 1000) throw new Error(`Liste trop courte : ${names.size} jeux, ${pairs.length} clones.`);
const byParent = new Map();
for (const [clone, parent] of pairs) byParent.set(parent, [...(byParent.get(parent) ?? []), clone]);
const body = [...byParent].sort(([a], [b]) => a.localeCompare(b)).map(([parent, clones]) => `  ${JSON.stringify(parent)}: ${JSON.stringify(clones.sort().join(','))},`).join('\n');
const out = `// Parenté des jeux de PinMAME : un clone ne contient que les puces qui le distinguent de son
// parent, le reste est dans le zip du parent (et de son propre parent, jusqu'aux BIOS).
// Fichier généré par scripts/generer-parentes-pinmame.mjs depuis libpinmame (PinmameGetGames) :
// ne pas modifier à la main. ${names.size} jeux, ${pairs.length} clones. C'est de l'information
// sur les jeux, que la licence de PinMAME (§ VI) permet de reprendre.

/** parent -> clones (noms séparés par une virgule) */
const FAMILIES: Readonly<Record<string, string>> = {
${body}
};

export const PINMAME_GAME_COUNT = ${names.size};
export { FAMILIES as PINMAME_FAMILIES };
`;
fs.writeFileSync(path.join(root, 'packages', 'core', 'src', 'romclones.ts'), out);
console.log(`${names.size} jeux, ${pairs.length} clones, ${byParent.size} parents`);
