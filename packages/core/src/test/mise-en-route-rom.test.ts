// Mise en route des ROM sans mémoire (romfirstboot.ts, app/src/rom-first-boot.ts, 21/11/2026).
// Sans mémoire (<pinmame>\nvram\<rom>.nv), la première partie d'une table à ROM s'arrêtait sur
// « FACTORY SETTINGS RESTORED » : pièces sonores mais sans crédit, il fallait quitter et relancer.
// Invariants : la mise en route ne presse qu'Échap (ni pièce ni Start), ne remplace jamais une
// mémoire présente, et se fait avant la partie (avant le volume de la ROM, qui s'y écrit).
// Gottlieb System 3 (28/12/2026) : mémoire à zéro = réglages à zéro, aucun crédit ; mise en route
// depuis gts3Seed, sans touche, et mémoire sans réglages refaite.
// Banc réel (l'enregistreur en mode « boot » sur de vraies ROM) quand CYBERPINBALL_BANC_ROMS
// donne un dossier de .zip et CYBERPINBALL_PINMAME_DLL la pinmame64.dll de VPX.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { scriptFacts } from '../doctor';
import { noteRomAudio, PINMAME_KEYS, romAudioWanted } from '../romaudio';
import { adoptRomMemory, gts3MemoryBlank, gts3Seed, noteRomBoot, romMemoryNeeds, ROM_BOOT_MAX_TRIES, ROM_BOOT_PLAN, romBootKeyPressed, romBootWanted, romMemoryFile, romMemoryMissing } from '../romfirstboot';
import { frontendSource } from './frontend-source';
import { REPO_ROOT } from './i18n-scan';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cp-miseenroute-'));

test('mise en route : Échap seul, autour de 12-13 s émulées ; jamais de pièce ni de Start', () => {
  for (let t = 0; t < ROM_BOOT_PLAN.stopAt; t += 0.05) {
    assert.equal(romBootKeyPressed(PINMAME_KEYS.coin, t), false);
    assert.equal(romBootKeyPressed(PINMAME_KEYS.start, t), false);
  }
  assert.equal(romBootKeyPressed(PINMAME_KEYS.escape, 12.1), true);
  assert.equal(romBootKeyPressed(PINMAME_KEYS.escape, 13.1), true);
  assert.equal(romBootKeyPressed(PINMAME_KEYS.escape, 5), false);
  assert.ok(ROM_BOOT_PLAN.stopAt > Math.max(...ROM_BOOT_PLAN.escapeAt) + 5, 'la machine a le temps de redémarrer après Échap');
});

test('mémoire absente : dite manquante pour la ROM chargée ; présente, plus rien à faire', () => {
  const dir = tmp();
  const need = romMemoryMissing({ roms: ['TAF_L7'], pinmameDir: dir });
  assert.deepEqual(need, { rom: 'taf_l7', pinmameDir: dir, file: path.join(dir, 'nvram', 'taf_l7.nv') });
  fs.mkdirSync(path.join(dir, 'nvram'));
  fs.writeFileSync(romMemoryFile(dir, 'taf_l7'), 'x');
  assert.equal(romMemoryMissing({ roms: ['taf_l7'], pinmameDir: dir }), undefined);
  assert.equal(romMemoryMissing({ roms: [], pinmameDir: dir }), undefined);
  assert.equal(romMemoryMissing({ roms: ['taf_l7'], pinmameDir: undefined }), undefined);
});

test('la mémoire mise en route est posée si elle manque, jamais par-dessus une mémoire présente', () => {
  const dir = tmp();
  const from = path.join(dir, 'banc.nv');
  fs.writeFileSync(from, Buffer.from([1, 2, 3]));
  const need = romMemoryMissing({ roms: ['mb_106b'], pinmameDir: path.join(dir, 'pinmame') })!;
  assert.equal(adoptRomMemory(from, need), 'adopted');
  assert.deepEqual([...fs.readFileSync(need.file)], [1, 2, 3]);
  // Une partie jouée entre-temps a écrit ses records : gardés.
  fs.writeFileSync(need.file, Buffer.from([9]));
  assert.equal(adoptRomMemory(from, need), 'present');
  assert.deepEqual([...fs.readFileSync(need.file)], [9]);
  // Le banc n'a rien écrit.
  assert.equal(adoptRomMemory(path.join(dir, 'absent.nv'), { ...need, file: path.join(dir, 'autre.nv') }), 'none');
});

/**
 * Mémoire System 3 : sans réglages (seuls compteurs et zone de travail), ou avec les trois copies
 * de sa génération.
 */
const gts3Memory = (settings: 'aucun' | 'anciens' | 'recents'): Buffer => {
  const data = Buffer.alloc(8238);
  data.fill(7, 0x100, 0x140);
  data.fill(9, 0x690, 0x6a0);
  const [at, every] = settings === 'anciens' ? [0x680, 0x80] : [0xd00, 0x100];
  if (settings !== 'aucun') for (let i = 0; i < 3; i++) data.write('JET CM  DAV ZAB EZY ', at + i * every + 12, 'ascii');
  return data;
};

test('Gottlieb System 3 : la table est reconnue à gts3.vbs, et la mémoire de départ est à zéro sauf des copies des réglages', () => {
  const facts = (line: string) => scriptFacts(`Const cGameName="sfight2"\r\n${line}\r\nController.GameName = cGameName\r\n`);
  assert.equal(facts('LoadVPM "01560000", "gts3.VBS", 3.10').gts3, true);
  assert.equal(facts('ExecuteGlobal GetTextFile("gts3.vbs")\r\nSet Controller = CreateObject("VPinMAME.Controller")').gts3, true);
  assert.equal(facts('LoadVPM "01560000", "sys80.VBS", 3.10').gts3, undefined);
  assert.equal(facts("' LoadVPM \"01560000\", \"gts3.vbs\", 3.10\r\nLoadVPM \"1\", \"wpc.vbs\", 1").gts3, undefined);
  const seed = gts3Seed();
  assert.equal(seed.length, 0x2000);
  const zero = (from: number, to: number) => seed.subarray(from, to).every((b) => b === 0);
  assert.ok(zero(0, 0x700) && zero(0x800, 0xe00) && zero(0x1000, 0x2000));
  // Les deux générations ont des copies abîmées.
  assert.ok(seed.subarray(0x700, 0x800).filter((b) => b !== 0).length > 200);
  assert.ok(seed.subarray(0xe00, 0x1000).filter((b) => b !== 0).length > 400);
  assert.deepEqual(gts3Seed(), seed, 'toujours la même');
  assert.equal(gts3MemoryBlank(seed), true, 'le bruit n’est pas un réglage');
});

test('Gottlieb System 3 : une mémoire sans réglages se refait, gardée à côté ; une mémoire réglée jamais', () => {
  const dir = tmp();
  const nv = romMemoryFile(dir, 'sfight2');
  fs.mkdirSync(path.dirname(nv), { recursive: true });
  assert.equal(gts3MemoryBlank(gts3Memory('aucun')), true);
  assert.equal(gts3MemoryBlank(gts3Memory('anciens')), false);
  assert.equal(gts3MemoryBlank(gts3Memory('recents')), false);
  assert.equal(gts3MemoryBlank(Buffer.alloc(16)), false, 'fichier trop court : pas une mémoire System 3');

  fs.writeFileSync(nv, gts3Memory('recents'));
  assert.equal(romMemoryMissing({ roms: ['sfight2'], pinmameDir: dir, system3: true }), undefined);
  fs.writeFileSync(nv, gts3Memory('aucun'));
  // Une autre famille de machine : une mémoire présente reste telle quelle.
  assert.equal(romMemoryMissing({ roms: ['sfight2'], pinmameDir: dir }), undefined);
  const [need] = romMemoryNeeds({ roms: ['sfight2'], system3: true, pinmameDir: dir, romDirs: [] });
  assert.equal(need?.repair, true);

  const from = path.join(dir, 'banc.nv');
  // Le banc n'a pas fait charger les réglages : rien n'est remplacé.
  fs.writeFileSync(from, gts3Seed());
  assert.equal(adoptRomMemory(from, need!), 'none');
  assert.deepEqual(fs.readFileSync(nv), gts3Memory('aucun'));
  fs.writeFileSync(from, gts3Memory('recents'));
  assert.equal(adoptRomMemory(from, need!), 'adopted');
  assert.deepEqual(fs.readFileSync(nv), gts3Memory('recents'));
  assert.deepEqual(fs.readFileSync(`${nv}.sans-reglages`), gts3Memory('aucun'));
  // Réglée entre-temps (menu test de la machine) : gardée.
  assert.equal(adoptRomMemory(from, need!), 'present');
});

test('Gottlieb System 3 : une musique de ROM enregistrée sans les réglages d’usine est refaite une fois', () => {
  const avant = noteRomAudio({}, 'sfight2', { result: 'ok' });
  assert.equal(romAudioWanted(avant, 'sfight2', true), false);
  assert.equal(romAudioWanted(avant, 'sfight2', true, false, true), true);
  assert.equal(romAudioWanted(noteRomAudio(avant, 'sfight2', { result: 'ok', factory: true }), 'sfight2', true, false, true), false);
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'rom-music.ts'), 'utf8');
  assert.match(src, /seedGts3Memory\(path\.join\(scratch, 'pinmame'\), rom\)/);
});

test('échecs : réessayée d’office deux fois au plus ; une réussite remet le compte à zéro', () => {
  let state = noteRomBoot({}, 'afm_113b', { result: 'failed', detail: 'x' });
  assert.equal(romBootWanted(state, 'afm_113b'), ROM_BOOT_MAX_TRIES > 1);
  for (let i = 1; i < ROM_BOOT_MAX_TRIES; i++) state = noteRomBoot(state, 'afm_113b', { result: 'failed' });
  assert.equal(romBootWanted(state, 'afm_113b'), false);
  state = noteRomBoot(state, 'afm_113b', { result: 'ok' });
  assert.equal(romBootWanted(state, 'afm_113b'), true);
  assert.equal(state.afm_113b!.tries, 0);
});

test('avant la partie : la ROM est mise en route avant que son volume ne s’écrive, jamais avec un autre VPX', () => {
  const src = frontendSource();
  const boot = src.indexOf('romFirstBoot.beforeGame(');
  const volume = src.indexOf('romVolumes.beforeGame(');
  assert.ok(boot > 0 && volume > boot, 'mise en route, puis volume de la ROM');
  assert.match(src.slice(boot - 200, boot), /!otherVpx && !displayMode/);
  // La musique de la ROM attend qu'une mise en route ait fini.
  assert.match(src, /romFirstBoot\?\.active\(\) === true/);
  const worker = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'enregistreur-rom.ts'), 'utf8');
  // Mode « boot » : le résultat n'est écrit qu'une fois PinMAME arrêté (sa mémoire écrite).
  assert.match(worker, /Stop\.async\(\(\) => \{\s*if \(boot\) save\(\);/);
});

test('ROM sans son (ROM de son absentes) : paquet vide ignoré, horloge réelle, arrêt borné', () => {
  const worker = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'enregistreur-rom.ts'), 'utf8');
  const audio = worker.slice(worker.indexOf('const onAudio'), worker.indexOf('const onDisplay'));
  // koffi refuse un tableau de longueur nulle : l'exception tuait l'enregistreur (afm_113b sans son parent).
  assert.ok(audio.indexOf('if (n <= 0 || !buffer) return samples;') >= 0 && audio.indexOf('if (n <= 0') < audio.indexOf('copyBytes('));
  assert.match(worker, /if \(boot && !wallClock && !bytes && wall\(\) > 3\) wallClock = true;/);
  assert.match(worker, /else if \(boot && wall\(\) > BOOT_WALL_LIMIT\) finish\(\);/);
});

test('Gottlieb System 3 : la mise en route part de gts3Seed, sans touche', () => {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'rom-first-boot.ts'), 'utf8');
  assert.match(src, /need\.system3 \? \{ noKeys: true \}/);
  assert.match(src, /seedGts3Memory\(job\.vpmPath, need\.rom\)/);
  const worker = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'enregistreur-rom.ts'), 'utf8');
  assert.match(worker, /job\.noKeys \? \(\) => false/);
});

const ROMS = process.env.CYBERPINBALL_BANC_ROMS;
/** Dossier de .zip de ROM Gottlieb System 3, pour le banc réel. */
const GTS3 = process.env.CYBERPINBALL_BANC_GTS3;
const DLL = process.env.CYBERPINBALL_PINMAME_DLL;
const bench = Boolean(ROMS && DLL && fs.existsSync(ROMS) && fs.existsSync(DLL));
test('banc réel : chaque ROM mise en route écrit sa mémoire (CYBERPINBALL_BANC_ROMS, CYBERPINBALL_PINMAME_DLL)', { skip: bench ? false : 'banc libpinmame non demandé', timeout: 10 * 60_000 }, () => {
  const worker = path.join(REPO_ROOT, 'app', 'dist', 'enregistreur-rom.js');
  assert.ok(fs.existsSync(worker), 'app compilée');
  const zips = fs.readdirSync(ROMS!).filter((f) => /\.zip$/i.test(f));
  assert.ok(zips.length > 0);
  for (const zip of zips) {
    const rom = zip.replace(/\.zip$/i, '').toLowerCase();
    const dir = tmp();
    for (const d of ['roms', 'nvram', 'cfg']) fs.mkdirSync(path.join(dir, d));
    fs.copyFileSync(path.join(ROMS!, zip), path.join(dir, 'roms', `${rom}.zip`));
    const job = { dll: DLL!, vpmPath: dir + path.sep, rom, switches: [], seconds: ROM_BOOT_PLAN.stopAt, pcm: path.join(dir, 'son.pcm'), result: path.join(dir, 'resultat.json'), mode: 'boot' };
    fs.writeFileSync(path.join(dir, 'tache.json'), JSON.stringify(job));
    // Comme le service : en mode Node (les tests peuvent tourner sous l'exécutable d'Electron).
    const run = spawnSync(process.execPath, [worker, path.join(dir, 'tache.json')], { timeout: 3 * 60_000, windowsHide: true, encoding: 'utf8', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    assert.ok(fs.existsSync(job.result), `${rom} : aucun résultat (code ${run.status}) ${run.stderr?.slice(0, 400) ?? ''}`);
    const result = JSON.parse(fs.readFileSync(job.result, 'utf8')) as { ok: boolean; seconds: number };
    assert.ok(result.ok, `${rom} : ${JSON.stringify(result)}`);
    const nv = romMemoryFile(dir, rom);
    assert.ok(fs.existsSync(nv) && fs.statSync(nv).size > 0, `${rom} : mémoire écrite`);
  }
});

const benchGts3 = Boolean(GTS3 && DLL && fs.existsSync(GTS3) && fs.existsSync(DLL));
test('banc réel Gottlieb System 3 : les réglages d’usine sont chargés (CYBERPINBALL_BANC_GTS3, CYBERPINBALL_PINMAME_DLL)', { skip: benchGts3 ? false : 'banc libpinmame non demandé', timeout: 10 * 60_000 }, () => {
  const worker = path.join(REPO_ROOT, 'app', 'dist', 'enregistreur-rom.js');
  for (const zip of fs.readdirSync(GTS3!).filter((f) => /\.zip$/i.test(f))) {
    const rom = zip.replace(/\.zip$/i, '').toLowerCase();
    const dir = tmp();
    for (const d of ['roms', 'nvram', 'cfg']) fs.mkdirSync(path.join(dir, d));
    fs.copyFileSync(path.join(GTS3!, zip), path.join(dir, 'roms', `${rom}.zip`));
    fs.writeFileSync(romMemoryFile(dir, rom), gts3Seed());
    const job = { dll: DLL!, vpmPath: dir + path.sep, rom, switches: [], seconds: ROM_BOOT_PLAN.stopAt, pcm: path.join(dir, 'son.pcm'), result: path.join(dir, 'resultat.json'), mode: 'boot', noKeys: true };
    fs.writeFileSync(path.join(dir, 'tache.json'), JSON.stringify(job));
    spawnSync(process.execPath, [worker, path.join(dir, 'tache.json')], { timeout: 3 * 60_000, windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    assert.equal(gts3MemoryBlank(fs.readFileSync(romMemoryFile(dir, rom))), false, `${rom} : réglages chargés`);
  }
});
