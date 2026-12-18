// Index vivant de la recherche du Menu système (app/src/system-index.ts, 17/12/2026). « score » ne
// trouvait pas « Scores de la table » (écran de la Roue) : la liste écrite à la main des réglages
// rangés dans les écrans en oubliait la plupart. Désormais l'index se relève sur les écrans eux-mêmes,
// à partir des sous-écrans que chaque ligne déclare (Action.opens) et de l'écran de chaque entrée
// (ProvidedSystemItem.screen). Ces tests fixent :
// - une ligne d'un écran déclaré se trouve par son nom, sa valeur, et celles de ses sous-écrans aussi ;
// - l'exploration ne valide jamais une ligne (aucun réglage changé en cherchant) ;
// - le chemin d'un résultat rouvre les écrans par les lignes qui les déclarent ;
// - les ouvertures d'écran non déclarées ne peuvent que diminuer (cliquet par fichier).

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { DEFAULT_MENU_MEDIA_SETTINGS, rowName, searchSystem, setLanguage, type MenuMediaSettings, type ScreenRow, type SystemItemId } from '..';

const REPO = path.join(__dirname, '..', '..', '..', '..');
const DIST = path.join(REPO, 'app', 'dist');
const everything = () => true;

interface BuiltLike {
  heading: string;
  actions: { label: string; key?: string; detail?: string; opens?: (() => BuiltLike) | false; run: () => void }[];
}

/** Le réglage de la Roue, avec un hôte qui note tout ce qui s'enregistre ou s'ouvre. */
function wheel() {
  const { createWheelSettings } = require(path.join(DIST, 'wheel-settings.js')) as {
    createWheelSettings(host: unknown): { screen?: () => BuiltLike; run(): void };
  };
  const { systemIndex, rowIndex } = require(path.join(DIST, 'system-index.js')) as {
    systemIndex(host: unknown): ScreenRow[];
    rowIndex(actions: BuiltLike['actions'], wanted: { label: string; key?: string; opens?: unknown }): number;
  };
  let settings: MenuMediaSettings = { ...DEFAULT_MENU_MEDIA_SETTINGS };
  const saved: MenuMediaSettings[] = [];
  const opened: (() => BuiltLike)[] = [];
  const item = createWheelSettings({
    library: { openCustom: (build: () => BuiltLike) => opened.push(build), openSystem: () => undefined },
    settings: () => settings,
    save: (next: MenuMediaSettings) => {
      saved.push(next);
      settings = next;
    },
    keys: () => ({ previous: [], next: [], confirm: [] }),
    blocked: () => undefined,
  });
  const rows = () =>
    systemIndex({
      item: (id: SystemItemId) => (id === 'wheel' ? item : undefined),
      shown: (id: SystemItemId) => id === 'wheel',
      visible: (built: BuiltLike) => built.actions,
    });
  return { item, rows, saved, opened, rowIndex };
}

const built = fs.existsSync(path.join(DIST, 'system-index.js')) && fs.existsSync(path.join(DIST, 'wheel-settings.js'));

test('index vivant : « score » trouve « Scores de la table », la ligne de l’écran de la Roue', { skip: !built && 'app/dist pas compilé' }, () => {
  setLanguage('fr');
  const { rows } = wheel();
  const found = searchSystem('score', everything, rows());
  const scores = found.find((r) => r.label === 'Scores de la table');
  assert.ok(scores, `introuvable (${found.map((r) => r.label).join(', ')})`);
  assert.equal(scores.target.kind, 'row');
  assert.ok(scores.path.includes('Roue'), `chemin : ${scores.path.join(' › ')}`);
  // Les choix de son sous-écran aussi, avec le sous-écran dans le chemin.
  const hidden = searchSystem('masqués', everything, rows()).find((r) => r.target.kind === 'row' && r.target.row.headings.includes('Scores de la table'));
  assert.ok(hidden, 'le choix « Masqués » du sous-écran se trouve');
});

test('index vivant : chercher ne valide aucune ligne, n’enregistre ni n’ouvre rien', { skip: !built && 'app/dist pas compilé' }, () => {
  setLanguage('fr');
  const { rows, saved, opened } = wheel();
  const all = rows();
  assert.ok(all.length > 20, `${all.length} lignes relevées`);
  assert.deepEqual(saved, [], 'aucun réglage enregistré');
  assert.deepEqual(opened, [], 'aucun écran ouvert');
  // Ni « Retour » ni les écrans de geste (déplacer un médaillon) dans l'index.
  assert.ok(!all.some((r) => r.label === 'Retour'));
  assert.ok(!all.some((r) => r.headings.includes('Déplacer un médaillon')));
});

test('index vivant : le chemin d’un résultat rouvre les écrans par les lignes qui les déclarent', { skip: !built && 'app/dist pas compilé' }, () => {
  setLanguage('fr');
  const { item, rows, opened, rowIndex } = wheel();
  const row = rows().find((r) => r.headings.includes('Scores de la table'))!;
  assert.equal(row.steps.length, 1);
  // Comme reachSystemRow (library.ts) : l'écran de l'entrée, la ligne de chaque étape, puis la ligne cherchée.
  const entry = item.screen!();
  const step = row.steps[0] as { opens: () => BuiltLike; label: string };
  const at = rowIndex(entry.actions, step);
  assert.ok(at >= 0, 'la ligne de l’étape se retrouve dans l’écran de l’entrée');
  entry.actions[at]!.run();
  assert.equal(opened.at(-1), step.opens, 'valider la ligne ouvre l’écran déclaré');
  assert.ok(rowIndex(step.opens().actions, row) >= 0, 'la ligne cherchée est dans l’écran atteint');
});

test('index vivant : le nom d’une ligne sans sa valeur', () => {
  assert.equal(rowName('Scores de la table : fenêtre'), 'Scores de la table');
  assert.equal(rowName('Table scores: window'), 'Table scores');
  assert.equal(rowName('Ajouter une table…'), 'Ajouter une table');
  assert.equal(rowName('Retour'), 'Retour');
});

test('index vivant : une ligne déjà déclarée à la main n’apparaît qu’une fois, avec ses mots-clés', () => {
  setLanguage('fr');
  const row: ScreenRow = { parent: 'wheel', steps: [], headings: [], label: 'Logos animés : table choisie' };
  const found = searchSystem('logos animés', everything, [row]).filter((r) => r.label === 'Logos animés');
  assert.equal(found.length, 1);
  assert.equal(found[0]!.target.kind, 'place');
});

// ---------- Zone tables et catalogue : la fiche technique ----------

test('index vivant : « rapport » et « relever » trouvent les lignes de la Fiche technique, sans rien ouvrir', { skip: !(fs.existsSync(path.join(DIST, 'system-index.js')) && fs.existsSync(path.join(DIST, 'tech-sheet.js'))) && 'app/dist pas compilé' }, () => {
  setLanguage('fr');
  const { createTechSheet } = require(path.join(DIST, 'tech-sheet.js')) as { createTechSheet(ctx: unknown): { build: () => BuiltLike } };
  const { systemIndex } = require(path.join(DIST, 'system-index.js')) as { systemIndex(host: unknown): ScreenRow[] };
  const touched: string[] = [];
  const note = (name: string) => () => void touched.push(name);
  const sheet = createTechSheet({
    dataDir: '.',
    collect: () => Promise.reject(new Error('relevé lancé')),
    health: () => undefined,
    healthChanged: note('healthChanged'),
    load: () => undefined,
    save: note('save'),
    openCustom: note('openCustom'),
    openSystem: note('openSystem'),
    runSystemItem: note('runSystemItem'),
    prompt: note('prompt'),
    showing: () => false,
    broadcast: () => undefined,
    drives: () => Promise.resolve([]),
    phone: () => undefined,
    offerPhone: () => false,
    names: () => [],
    attachments: () => [],
  });
  const rows = systemIndex({
    item: (id: SystemItemId) => (id === 'tech-sheet' ? { screen: sheet.build, run: () => undefined } : undefined),
    shown: (id: SystemItemId) => id === 'tech-sheet',
    visible: (built: BuiltLike) => built.actions,
  });
  assert.ok(searchSystem('rapport', everything, rows).some((r) => r.label === 'Envoyer un rapport'), 'Envoyer un rapport');
  assert.ok(searchSystem('relever', everything, rows).some((r) => r.label === 'Relever à nouveau'), 'Relever à nouveau');
  assert.deepEqual(touched, [], 'chercher n’ouvre ni n’enregistre rien');
});

// ---------- Cliquet : les ouvertures d'écran non déclarées ----------
//
// Une ligne `run: () => openX(…)` ouvre un écran ; sans `opens` (ou `...opening(…)`) dans la même ligne
// d'action, la recherche ne le voit pas. Le décompte par fichier ne peut que baisser : un nouvel écran
// déclare ce qu'il ouvre, et une migration abaisse le relevé (index-recherche-reste.json).

const UNDECLARED = /run: \(\) => (?:[\w.]+\.)?(?:open|show)\w*\(/;
const RESTE = path.join(REPO, 'packages', 'core', 'src', 'test', 'index-recherche-reste.json');

function undeclaredCounts(): Record<string, number> {
  const dir = path.join(REPO, 'app', 'src');
  const out: Record<string, number> = {};
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts')).sort()) {
    const lines = fs.readFileSync(path.join(dir, file), 'utf8').split(/\r?\n/);
    let n = 0;
    lines.forEach((line, i) => {
      // « Retour » rouvre l'écran d'avant : ce n'est pas un écran nouveau.
      if (!UNDECLARED.test(line) || /t\('Retour'\)|back:/.test(line)) return;
      // La déclaration voisine (même action, lignes d'avant ou d'après) compte.
      const near = lines.slice(Math.max(0, i - 3), i + 3).join('\n');
      if (!/opens:|screen:/.test(near)) n++;
    });
    if (n) out[file] = n;
  }
  return out;
}

test('index vivant : les ouvertures d’écran non déclarées ne font que baisser (cliquet)', () => {
  const now = undeclaredCounts();
  if (process.env.INDEX_RECHERCHE_RELEVER === '1') fs.writeFileSync(RESTE, `${JSON.stringify(now, null, 2)}\n`);
  const before = JSON.parse(fs.readFileSync(RESTE, 'utf8')) as Record<string, number>;
  const more = Object.entries(now).filter(([f, n]) => n > (before[f] ?? 0)).map(([f, n]) => `${f} : ${n} (relevé : ${before[f] ?? 0})`);
  assert.deepEqual(more, [], 'ces lignes ouvrent un écran sans le déclarer : ajouter `opens` (ou `...opening(openCustom, build)`, system-index.ts ; `opens: false` pour un écran de geste)');
  const less = Object.entries(before).filter(([f, n]) => (now[f] ?? 0) < n).map(([f, n]) => `${f} : ${now[f] ?? 0} (relevé : ${n})`);
  assert.deepEqual(less, [], 'migration faite : abaisser le relevé (INDEX_RECHERCHE_RELEVER=1 npm run verifier -- index-recherche)');
});
