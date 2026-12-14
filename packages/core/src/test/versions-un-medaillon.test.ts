// Les versions d'un même jeu rangées dans un même dossier (décision du 13/12/2026) : un seul médaillon sur la
// roue, avec l'habillage de la version par défaut ; des médias choisis par version. Invariants : même jeu =
// un médaillon ; un homonyme (autre fabricant ou autre époque) n'est jamais regroupé ; une table seule est
// inchangée ; la version par défaut se garde dans le .info (autres champs conservés) et survit à la relecture ;
// un média « cette version seulement » ne change ni ne supprime celui des autres versions.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { applyOps, trashDirFor } from '../fileops';
import { chosenVersion, collapseVersions, gameGroupOf, gameVersionGroups, otherVersionsOf, representativeIn, setDefaultVersion } from '../gameversions';
import { canScopeToVersion, defaultMediaScope, emptyMediaDraft, isVersionMedia, mediaCompetitors, planMediaChanges } from '../mediaedit';
import { mediaFileName } from '../medias';
import { infoFileFor, readInfo, scanTables, type TableEntry } from '../tables';

const FOLDER = 'Terminator 2 (Williams 1991)';
const V1 = 'Terminator 2 (Williams 1991) g5k 1.2';
const V2 = 'Terminator 2 (Williams 1991) g5k 1.25';

function bench(): { root: string; folder: string; medias: string; put: (dir: string, name: string, content?: string) => string; all: () => TableEntry[] } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-versions-'));
  const folder = path.join(root, FOLDER);
  const medias = path.join(folder, 'medias');
  fs.mkdirSync(medias, { recursive: true });
  const put = (dir: string, name: string, content = name) => {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  };
  put(folder, `${V1}.vpx`);
  put(folder, `${V2}.vpx`);
  put(folder, `${FOLDER}.info`, JSON.stringify({ Info: { Title: 'Terminator 2', Manufacturer: 'Williams', Year: 1991 }, User: { StartCount: 7 }, Autre: { garde: true } }, null, 2));
  return { root, folder, medias, put, all: () => scanTables(root) };
}

const byName = (all: TableEntry[], name: string) => all.find((t) => path.basename(t.file, '.vpx') === name)!;

test('même jeu, même dossier : un seul médaillon, celui du plus grand numéro de version', () => {
  const b = bench();
  const all = b.all();
  const shown = collapseVersions(all, all);
  assert.equal(shown.length, 1);
  assert.equal(path.basename(shown[0]!.file, '.vpx'), V2); // 1.25 avant 1.2 : le numéro, pas l'ordre alphabétique
  assert.deepEqual(otherVersionsOf(shown[0]!, all).map((t) => path.basename(t.file, '.vpx')), [V1]);
  assert.equal(gameGroupOf(byName(all, V1), all)?.chosen, false);
});

test('une table seule, ou dans le dossier commun des tables, reste telle quelle', () => {
  const b = bench();
  b.put(b.root, 'Seule (Bally 1980).vpx');
  b.put(path.join(b.root, 'Autre (Gottlieb 1975)'), 'Autre (Gottlieb 1975).vpx');
  const all = b.all();
  const shown = collapseVersions(all, all);
  assert.equal(shown.length, all.length - 1);
  assert.ok(shown.some((t) => path.basename(t.file) === 'Seule (Bally 1980).vpx'));
  assert.ok(shown.some((t) => path.basename(t.file) === 'Autre (Gottlieb 1975).vpx'));
  assert.equal(gameGroupOf(shown.find((t) => path.basename(t.file) === 'Seule (Bally 1980).vpx')!, all), undefined);
});

test('un homonyme du même dossier n’est jamais regroupé avec le jeu', () => {
  const b = bench();
  b.put(b.folder, 'Terminator 2 (Zaccaria 1983) 1.0.vpx');
  const all = b.all();
  const shown = collapseVersions(all, all);
  // Les deux versions de Williams n'en font qu'une ; l'homonyme garde son médaillon.
  assert.equal(shown.length, 2);
  assert.ok(shown.some((t) => path.basename(t.file).includes('Zaccaria')));
  assert.equal(gameGroupOf(shown.find((t) => path.basename(t.file).includes('Zaccaria'))!, all), undefined);
  assert.equal(gameVersionGroups(all).size, 2);
});

test('la version par défaut se garde dans le .info, les autres champs conservés, et survit à la relecture', () => {
  const b = bench();
  const before = b.all();
  setDefaultVersion(b.folder, byName(before, V1).file);
  const infoPath = path.join(b.folder, `${FOLDER}.info`);
  const info = readInfo(infoPath) as unknown as Record<string, any>;
  assert.equal(info.CyberPinball.defaultVersion, `${V1}.vpx`.toLowerCase());
  assert.deepEqual(info.Autre, { garde: true });
  assert.equal(info.User.StartCount, 7);
  assert.equal(chosenVersion(b.folder), `${V1}.vpx`.toLowerCase());
  // « Redémarrage » : nouvelle lecture des fichiers, aucun état en mémoire.
  const again = b.all();
  const shown = collapseVersions(again, again);
  assert.equal(shown.length, 1);
  assert.equal(path.basename(shown[0]!.file, '.vpx'), V1);
  assert.equal(gameGroupOf(shown[0]!, again)?.chosen, true);
  // Revenir à la règle : le choix s'efface, le reste du .info reste.
  setDefaultVersion(b.folder, undefined);
  assert.equal(chosenVersion(b.folder), undefined);
  assert.deepEqual((readInfo(infoPath) as unknown as Record<string, any>).Autre, { garde: true });
  const last = b.all();
  assert.equal(path.basename(collapseVersions(last, last)[0]!.file, '.vpx'), V2);
});

test('une collection qui ne contient que la version non préférée montre celle-là ; le médaillon recalé suit le jeu', () => {
  const b = bench();
  const all = b.all();
  const old = byName(all, V1);
  assert.deepEqual(collapseVersions([old], all), [old]);
  assert.equal(representativeIn(old, collapseVersions(all, all), all), byName(all, V2));
});

test('média « cette version seulement » : au nom du .vpx, le fichier au nom du dossier reste aux autres versions', () => {
  const b = bench();
  const all = b.all();
  const v1 = byName(all, V1);
  const common = b.put(b.medias, `(Wheel) ${FOLDER}.png`, 'commun');
  const incoming = b.put(path.join(b.root, 'import'), 'neuf.png', 'propre');
  assert.equal(canScopeToVersion(v1), true);
  assert.equal(mediaFileName(v1, 'Wheel', 'png', 1, 'version'), `(Wheel) ${V1}.png`);
  assert.equal(mediaFileName(v1, 'Wheel', 'png', 1), `(Wheel) ${FOLDER}.png`);
  assert.equal(defaultMediaScope(v1, [common]), 'all');

  const draft = emptyMediaDraft();
  draft.pages.Wheel = [{ from: incoming, mode: 'copy' }];
  draft.scope = { Wheel: 'version' };
  const plan = planMediaChanges(v1, draft, { infoFile: infoFileFor(v1, b.root), root: b.root, current: { Wheel: [common] } });
  assert.deepEqual(plan.problems, []);
  applyOps(plan.ops, { trashDir: trashDirFor(path.join(b.root, 'trash'), 'Médias') });
  assert.equal(fs.readFileSync(common, 'utf8'), 'commun'); // le fichier commun n'est pas mis à la corbeille
  const own = path.join(b.medias, `(Wheel) ${V1}.png`);
  assert.equal(fs.readFileSync(own, 'utf8'), 'propre');
  assert.equal(isVersionMedia(v1, own), true);
  assert.equal(isVersionMedia(v1, common), false);
  assert.deepEqual(mediaCompetitors(byName(all, V2), 'Wheel', 'version'), []);
  assert.equal(defaultMediaScope(v1, [own]), 'version');
});

test('« toutes les versions » garde le comportement d’avant : au nom du dossier, les concurrents à la corbeille', () => {
  const b = bench();
  const all = b.all();
  const v1 = byName(all, V1);
  const old = b.put(b.medias, `(Wheel) ${V1}.png`, 'ancien propre');
  const incoming = b.put(path.join(b.root, 'import'), 'neuf.png', 'commun neuf');
  const draft = emptyMediaDraft();
  draft.pages.Wheel = [{ from: incoming, mode: 'copy' }];
  const plan = planMediaChanges(v1, draft, { infoFile: infoFileFor(v1, b.root), root: b.root, current: { Wheel: [old] } });
  assert.deepEqual(plan.problems, []);
  applyOps(plan.ops, { trashDir: trashDirFor(path.join(b.root, 'trash'), 'Médias') });
  assert.equal(fs.existsSync(old), false);
  assert.equal(fs.readFileSync(path.join(b.medias, `(Wheel) ${FOLDER}.png`), 'utf8'), 'commun neuf');
});

test('un .vpx qui porte le nom du dossier ne peut pas avoir ses propres médias', () => {
  const b = bench();
  b.put(b.folder, `${FOLDER}.vpx`);
  const all = b.all();
  assert.equal(canScopeToVersion(byName(all, FOLDER)), false);
  assert.equal(canScopeToVersion(byName(all, V1)), true);
});
