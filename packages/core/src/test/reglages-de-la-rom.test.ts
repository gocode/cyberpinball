// Réglages de la ROM d'une table (décision du 05/12/2026) : les réglages d'opérateur qui comptent
// pour le joueur, changés sans ouvrir le menu de la machine. Les invariants : une valeur écrite a ses
// sommes de contrôle justes ; la mémoire d'avant la première modification est gardée telle quelle et
// n'est plus jamais réécrite ; revenir à l'origine ou à l'usine ne touche que les réglages ; rien
// n'est écrit quand la ROM rejetterait le bloc.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { ballGap, rankingBalls, romBallsPerGame, tableBallCount, type RomMemory } from '../ballcount';
import { setLanguage } from '../i18n';
import {
  isBallsSetting,
  isRomValue,
  readRomOrigin,
  readRomSetting,
  restoreRomSettings,
  ROM_ORIGIN_SUFFIX,
  romSettingChoices,
  romSettings,
  romSettingsStatus,
  romSettingText,
  setRomSettings,
  stepRomSetting,
  type RomSetting,
  type RomSettingsStatus,
  type RomSettingsWrite,
} from '../romadjust';
import { romChecksums } from '../romscores';
import type { TableEntry } from '../tables';
import { REPO_ROOT } from './i18n-scan';
import { cacheRealMaps, realMemory, realNv } from './memoires-rom';

setLanguage('fr');

const SAM = realMemory('st_161h');
const SAM_NV = realNv('st_161h-usine');

/** Une machine WPC en petit : mots de deux octets grand-boutistes, un bloc et sa somme de 16 bits. */
const WPC: RomMemory = {
  map: {
    _metadata: {
      platform: 'williams-wpc-8K',
      values: { no_yes: ['NO', 'YES'] },
      validation: { checksum: [{ label: 'Adjustments', start: '0x10', end: '0x31', bits: 16, complement: true }] },
    },
    adjustments: {
      'A.1 Standard Adjustments': {
        '01': { label: 'Balls Per Game', start: 0x10, length: 2, encoding: 'int', min: 1, max: 10, default: 3 },
        '02': { label: 'Tournament Play', start: 0x13, encoding: 'enum', values: 'no_yes', default: 0 },
        '03': { label: 'Replay Level 1', start: 0x14, length: 2, encoding: 'bcd', min: 0, max: 200, default: 30, scale: 1000000, special_values: { '0': 'OFF' } },
        '04': { label: 'Replay Start', start: 0x16, length: 2, encoding: 'bcd', min: 15, max: 200, default: 30, scale: 1000000 },
        '05': { label: 'Game Pricing', start: 0x18, encoding: 'enum', values: ['USA 1', 'USA 2'], default: 0 },
        // Hors de tout bloc à somme de contrôle : jamais proposé.
        '06': { label: 'Free Play', start: 0x40, encoding: 'enum', values: 'no_yes', default: 0 },
      },
      'A.2 Feature Adjustments': {
        '01': { label: 'Letters Carry', start: 0x1a, length: 2, encoding: 'int', min: -6, max: 0, default: -6 },
        '02': { label: 'Kickback Setting', start: 0x1d, encoding: 'enum', values: ['Easy', 'Medium', 'Hard'], default: 1 },
        // Sans plage : on ne sait pas ce que la ROM accepte.
        '03': { label: 'Mystery', start: 0x1e, length: 2, encoding: 'int', default: 1 },
      },
    },
  } as RomMemory['map'],
  platform: { endian: 'big', memory_layout: [{ type: 'nvram', address: 0, size: 0x100 }] },
};

function sum(nv: Buffer): void {
  let total = 0;
  for (let i = 0x10; i < 0x30; i++) total += nv[i]!;
  nv.writeUInt16BE(~total & 0xffff, 0x30);
}

function wpcNv(): Buffer {
  const nv = Buffer.alloc(0x100);
  nv.writeUInt16BE(3, 0x10);
  nv.writeUInt16BE(0x0030, 0x14);
  nv.writeUInt16BE(0x0030, 0x16);
  nv.writeInt16BE(-6, 0x1a);
  nv[0x1d] = 1;
  sum(nv);
  return nv;
}

const named = (list: RomSetting[], name: string): RomSetting => {
  const found = list.find((s) => s.name === name);
  assert.ok(found, `réglage « ${name} » absent : ${list.map((s) => s.name).join(', ')}`);
  return found;
};

function table(rom: string, memory: RomMemory, nv: Buffer | undefined) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-reglages-rom-'));
  fs.mkdirSync(path.join(dir, 'nvram'));
  const file = path.join(dir, 'nvram', `${rom}.nv`);
  if (nv) fs.writeFileSync(file, nv);
  return { dir, file, status: () => romSettingsStatus({ roms: [rom], pinmameDir: dir, memory: () => memory }) };
}

/** Une WPC dont la carte situe le bloc des réglages sans les détailler (Medieval Madness, Addams Family). */
const BARE: RomMemory = {
  map: { _metadata: { platform: 'williams-wpc-12K', validation: { checksum: [{ label: 'Adjustments', start: '0x10', end: '0x5f', bits: 16, complement: true }] } } } as RomMemory['map'],
  platform: { endian: 'big', memory_layout: [{ type: 'nvram', address: 0, size: 0x100 }] },
};

function bareNv(balls = 3): Buffer {
  const nv = Buffer.alloc(0x100);
  nv.writeUInt16BE(balls, 0x12);
  nv.writeUInt16BE(3, 0x14);
  nv.writeUInt16BE(4, 0x16);
  let total = 0;
  for (let i = 0x10; i < 0x5e; i++) total += nv[i]!;
  nv.writeUInt16BE(~total & 0xffff, 0x5e);
  return nv;
}

test('WPC à carte non détaillée : les réglages courants à leur place, replay et langue aux seules ROM essayées au banc', () => {
  assert.deepEqual(romSettings(BARE, 'fh_l9').map((s) => s.name), ['Billes par partie', 'Avertissements avant tilt', 'Extra balls au plus par partie']);
  assert.deepEqual(romSettings(BARE, 'mm_109b').map((s) => s.name), ['Billes par partie', 'Avertissements avant tilt', 'Extra balls au plus par partie', 'Replay : attribution', 'Langue de la machine']);
  assert.ok(romSettings(BARE, 'mm_109b').every((s) => s.deduced && s.factory === undefined));
  // Une carte détaillée ne déduit rien ; une autre machine non plus.
  assert.ok(romSettings(WPC, 'mm_109b').every((s) => !s.deduced));
  assert.deepEqual(romSettings({ ...BARE, map: { ...BARE.map, _metadata: { platform: 'stern-sam' } } }), []);

  const { file, status } = table('mm_109b', BARE, bareNv());
  const ready = status();
  assert.equal(ready.kind, 'ready');
  if (ready.kind !== 'ready') return;
  const language = ready.settings.find((s) => s.setting.name === 'Langue de la machine')!;
  assert.deepEqual(setRomSettings(ready, [{ id: ready.settings[0]!.setting.id, value: 5 }, { id: language.setting.id, value: 2 }]), { ok: true, changed: 2 });
  const nv = fs.readFileSync(file);
  assert.equal(nv.readUInt16BE(0x12), 5);
  assert.equal(nv[0x3b], 2);
  assert.ok(romChecksums(BARE, nv).every((c) => c.ok));
  assert.deepEqual(restoreRomSettings(status(), 'factory'), { ok: true, changed: 0 });
  assert.deepEqual(restoreRomSettings(status(), 'origin'), { ok: true, changed: 2 });
  assert.deepEqual(fs.readFileSync(file), bareNv());

  // Un début de bloc qui n'a pas la forme attendue : rien n'est proposé.
  assert.equal(table('xx_l1', BARE, bareNv(60)).status().kind, 'none');
});

test('billes d’une WPC à carte non détaillée : lues pour la partie entre amis ; en ligne, 3 billes ne coupent pas les classements', async () => {
  assert.equal(romBallsPerGame(BARE, bareNv(5)), 5);
  assert.equal(romBallsPerGame(BARE, bareNv(60)), undefined);
  assert.equal(romBallsPerGame(BARE, undefined), undefined);
  const count = (balls: number) => tableBallCount({ roms: ['mm_109b'], nv: () => bareNv(balls), memory: async () => BARE });
  const three = await count(3);
  assert.deepEqual(three, { balls: 3, source: 'rom', deduced: true });
  assert.equal(rankingBalls(three), undefined);
  assert.equal(rankingBalls(await count(5))?.balls, 5);
  assert.equal(rankingBalls({ balls: 3, source: 'rom' })?.balls, 3);
});

test('les réglages courants d’abord, en français ; ceux de l’exploitant, sans somme ou sans plage écartés', () => {
  const list = romSettings(WPC);
  assert.deepEqual(
    list.map((s) => s.name),
    ['Billes par partie', 'Replay : score de départ', 'Replay : palier 1', 'Mode compétition', 'Letters Carry', 'Kickback Setting'],
  );
  assert.deepEqual(list.map((s) => s.scope), ['standard', 'standard', 'standard', 'standard', 'game', 'game']);
});

test('les valeurs se lisent et se disent comme le menu de la ROM', () => {
  const list = romSettings(WPC);
  const nv = wpcNv();
  const text = (name: string) => romSettingText(named(list, name), readRomSetting(named(list, name), nv));
  assert.equal(text('Billes par partie'), '3');
  assert.equal(text('Replay : palier 1').replace(/\s/g, ' '), '30 000 000');
  assert.equal(text('Mode compétition'), 'Non');
  assert.equal(text('Letters Carry'), '-6');
  assert.equal(text('Kickback Setting'), 'Medium');
});

test('un cran suit la plage de la ROM, valeurs particulières comprises', () => {
  const list = romSettings(WPC);
  const balls = named(list, 'Billes par partie');
  assert.equal(stepRomSetting(balls, 3, 1), 4);
  assert.equal(stepRomSetting(balls, 10, 1), 10);
  assert.equal(stepRomSetting(balls, 1, -1), 1);
  assert.equal(stepRomSetting(balls, undefined, 1), 3);
  const start = named(list, 'Replay : score de départ');
  assert.equal(stepRomSetting(start, 15, -1), 15);
  const level = named(list, 'Replay : palier 1');
  assert.equal(stepRomSetting(level, 0, 1), 1);
  assert.equal(stepRomSetting(level, 1, -1), 0);
});

test('écrire : sommes refaites, mémoire d’origine gardée une fois pour toutes, retour sans toucher au reste', () => {
  const before = wpcNv();
  const t = table('mini_l1', WPC, before);
  const balls = named(romSettings(WPC), 'Billes par partie');
  const carry = named(romSettings(WPC), 'Letters Carry');
  assert.deepEqual(setRomSettings(t.status(), [{ id: balls.id, value: 5 }]), { ok: true, changed: 1 });
  let now = fs.readFileSync(t.file);
  assert.equal(now.readUInt16BE(0x10), 5);
  assert.ok(romChecksums(WPC, now).every((c) => c.ok));
  assert.ok(readRomOrigin(t.file)!.equals(before));

  // La partie écrit ensuite hors des réglages (records, compteurs) : le retour les garde.
  now[0x80] = 42;
  fs.writeFileSync(t.file, now);
  assert.deepEqual(setRomSettings(t.status(), [{ id: carry.id, value: -2 }]), { ok: true, changed: 1 });
  assert.ok(readRomOrigin(t.file)!.equals(before), 'la copie d’origine n’est jamais réécrite');
  const status = t.status();
  assert.equal(status.kind, 'ready');
  if (status.kind !== 'ready') return;
  const state = status.settings.find((s) => s.setting.id === balls.id)!;
  assert.deepEqual([status.kept, state.value, state.origin], [true, 5, 3]);

  assert.deepEqual(restoreRomSettings(t.status(), 'origin'), { ok: true, changed: 2 });
  now = fs.readFileSync(t.file);
  assert.equal(now.readUInt16BE(0x10), 3);
  assert.equal(now.readInt16BE(0x1a), -6);
  assert.equal(now[0x80], 42);
  assert.ok(romChecksums(WPC, now).every((c) => c.ok));
});

test('retour à l’usine d’un seul réglage', () => {
  const nv = wpcNv();
  nv.writeUInt16BE(5, 0x10);
  nv[0x1d] = 2;
  sum(nv);
  const t = table('mini_l1', WPC, nv);
  const balls = named(romSettings(WPC), 'Billes par partie');
  assert.deepEqual(restoreRomSettings(t.status(), 'factory', [balls.id]), { ok: true, changed: 1 });
  const now = fs.readFileSync(t.file);
  assert.equal(now.readUInt16BE(0x10), 3);
  assert.equal(now[0x1d], 2);
});

test('rien n’est écrit ni copié : somme déjà fausse, valeur hors menu, valeur déjà en place, pas de mémoire', () => {
  const broken = wpcNv();
  broken[0x31] = broken[0x31]! ^ 1;
  const balls = named(romSettings(WPC), 'Billes par partie');
  for (const [nv, value, ok] of [
    [broken, 5, false],
    [wpcNv(), 11, false],
    [wpcNv(), 3, true],
  ] as const) {
    const t = table('mini_l1', WPC, nv);
    assert.equal(setRomSettings(t.status(), [{ id: balls.id, value }]).ok, ok);
    assert.ok(fs.readFileSync(t.file).equals(nv));
    assert.ok(!fs.existsSync(t.file + ROM_ORIGIN_SUFFIX));
    assert.equal(restoreRomSettings(t.status(), 'origin').ok, false);
  }
  const absent = table('mini_l1', WPC, undefined);
  const status = absent.status();
  assert.equal(status.kind, 'absent');
  assert.equal(setRomSettings(status, [{ id: balls.id, value: 5 }]).ok, false);
  assert.ok(!fs.existsSync(absent.file));
});

test('Star Trek (Stern SAM), mémoire réelle : tous les réglages se lisent, s’écrivent avec leurs sommes, et reviennent à l’octet près', () => {
  const t = table('st_161h', SAM, SAM_NV);
  const status = t.status();
  assert.equal(status.kind, 'ready');
  if (status.kind !== 'ready') return;
  assert.ok(status.settings.length >= 20);
  assert.ok(status.settings.every((s) => s.value !== undefined && s.value === s.setting.factory), 'mémoire d’usine');
  const changes = status.settings.map((s) => ({ id: s.setting.id, value: stepRomSetting(s.setting, s.value, 1) === s.value ? stepRomSetting(s.setting, s.value, -1) : stepRomSetting(s.setting, s.value, 1) }));
  const out = setRomSettings(status, changes);
  assert.deepEqual(out, { ok: true, changed: changes.length });
  assert.ok(romChecksums(SAM, fs.readFileSync(t.file)).every((c) => c.ok));
  assert.deepEqual(restoreRomSettings(t.status(), 'origin'), { ok: true, changed: changes.length });
  assert.ok(fs.readFileSync(t.file).equals(SAM_NV));
});

test('une plateforme non éprouvée ne propose rien', () => {
  const other: RomMemory = { map: { ...WPC.map, _metadata: { ...WPC.map._metadata, platform: 'bally-6803' } }, platform: WPC.platform };
  assert.deepEqual(romSettings(other), []);
  assert.equal(table('autre', other, wpcNv()).status().kind, 'none');
});

test('les valeurs proposées : toutes quand elles tiennent, des paliers ronds sinon ; l’actuelle, l’origine et l’usine toujours là', () => {
  const list = romSettings(WPC);
  assert.deepEqual(romSettingChoices(named(list, 'Billes par partie')), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(romSettingChoices(named(list, 'Replay : palier 1')).length, 201);
  assert.deepEqual(list.map(isBallsSetting), [true, false, false, false, false, false]);
  for (const s of romSettings(SAM)) {
    const odd = s.factory === undefined ? s.min : stepRomSetting(s, s.factory, 1);
    const values = romSettingChoices(s, [odd, undefined]);
    assert.ok(values.length >= 2 && values.length <= 210, `${s.name} : ${values.length} valeurs`);
    assert.ok(values.every((v) => isRomValue(s, v)), s.name);
    assert.ok(values.includes(s.min) && values.includes(s.max) && values.includes(odd), s.name);
    assert.deepEqual(values, [...new Set(values)].sort((a, b) => a - b), s.name);
  }
});

/* eslint-disable @typescript-eslint/no-require-imports */
const screen = require(path.join(REPO_ROOT, 'app', 'dist', 'rom-adjust.js')) as {
  createRomAdjust(o: { dataDir: string; romsOf(t: TableEntry): readonly string[]; sharedPinmame(): string | undefined; busy?(): string | undefined; log?(l: string): void }): {
    view(t: TableEntry): RomSettingsStatus;
    choose(t: TableEntry, id: string, value: number): RomSettingsWrite;
    restore(t: TableEntry, to: 'origin' | 'factory', ids?: readonly string[]): RomSettingsWrite;
  };
  romRows(status: RomSettingsStatus): { kind: string; id?: string; to?: string; title?: string }[];
  romRowView(status: RomSettingsStatus, row: unknown): { label: string; value: string; factory?: string; changed?: boolean; idle?: boolean; badges: { text: string }[] };
  romDetail(status: RomSettingsStatus, row: unknown, loading: boolean): { title: string; warning?: string; facts?: [string, string][]; lines?: string[] };
  romChoices(status: RomSettingsStatus, id: string): { choices: { label: string; value: number; note?: string }[]; index: number };
  romTabShown(status: RomSettingsStatus): boolean;
};
/* eslint-enable @typescript-eslint/no-require-imports */

test('l’écran (app) : rien d’écrit pendant une partie ; sinon écrit, consigné, signalé hors classement, et remis', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-reglages-ecran-'));
  const folder = path.join(dir, 'table');
  const shared = path.join(dir, 'pinmame');
  fs.mkdirSync(path.join(shared, 'nvram'), { recursive: true });
  fs.mkdirSync(folder);
  const file = path.join(shared, 'nvram', 'st_161h.nv');
  fs.writeFileSync(file, SAM_NV);
  const dataDir = path.join(dir, 'donnees');
  cacheRealMaps(path.join(dataDir, 'cache', 'cartes-memoire'), { st_161h: 'st_161h' });
  let playing: string | undefined = 'Pendant une partie : à la fin de celle-ci';
  const log: string[] = [];
  const adjust = screen.createRomAdjust({ dataDir, romsOf: () => ['st_161h'], sharedPinmame: () => shared, busy: () => playing, log: (l) => log.push(l) });
  const fiche = { id: 'star-trek', folder } as TableEntry;
  const status = () => adjust.view(fiche);

  const rows = screen.romRows(status());
  assert.deepEqual(rows.slice(0, 3).map((r) => r.kind), ['group', 'romRestore', 'romRestore']);
  assert.deepEqual(rows.filter((r) => r.kind === 'group').map((r) => r.title), ['Retour en arrière', 'Réglages courants']);
  assert.deepEqual(screen.romRows(table('mini_l1', WPC, wpcNv()).status()).filter((r) => r.kind === 'group').map((r) => r.title), ['Retour en arrière', 'Réglages courants', 'Propres à ce jeu']);
  // Sans valeur d'usine connue : pas de retour à l'usine.
  assert.deepEqual(screen.romRows(table('mm_109b', BARE, bareNv()).status()).flatMap((r) => (r.kind === 'romRestore' ? [r.to] : [])), ['origin']);
  const balls = romSettings(SAM).find(isBallsSetting)!;
  const row = rows.find((r) => r.id === balls.id)!;
  assert.equal(rows.indexOf(row), 4, 'les billes en tête des réglages courants');

  // Pendant une partie : refus avec la raison, ni écriture ni copie d'origine.
  assert.deepEqual(adjust.choose(fiche, balls.id, 5), { ok: false, reason: playing });
  assert.deepEqual(adjust.restore(fiche, 'factory'), { ok: false, reason: playing });
  assert.ok(fs.readFileSync(file).equals(SAM_NV));
  assert.ok(!fs.existsSync(file + ROM_ORIGIN_SUFFIX));
  assert.match(screen.romDetail(status(), row, false).warning!, /différent de 3 retire les scores du classement en direct/);

  playing = undefined;
  assert.deepEqual(screen.romRowView(status(), row).badges, []);
  assert.deepEqual(adjust.choose(fiche, balls.id, 5), { ok: true, changed: 1 });
  assert.match(log.join('\n'), /Réglage de la ROM \(star-trek, st_161h\) : .*, 3 → 5\./);
  const changed = screen.romRowView(status(), row);
  assert.deepEqual([changed.value, changed.factory, changed.changed, changed.badges.map((b) => b.text)], ['5', '3', true, ['Hors classement en direct']]);
  const offered = screen.romChoices(status(), balls.id);
  assert.equal(offered.choices[offered.index]!.value, 5);
  assert.match(offered.choices.find((c) => c.value === 3)!.note!, /d’usine · d’origine/);
  assert.equal(screen.romRowView(status(), { kind: 'romRestore', to: 'origin' }).value, '1 réglage');
  assert.deepEqual(adjust.restore(fiche, 'origin'), { ok: true, changed: 1 });
  assert.ok(fs.readFileSync(file).equals(SAM_NV));
  assert.equal(screen.romRowView(status(), { kind: 'romRestore', to: 'origin' }).idle, true);

  // Une table sans ROM n'a pas d'onglet ; une ROM sans carte le montre et dit pourquoi.
  assert.equal(screen.romTabShown(screen.createRomAdjust({ dataDir, romsOf: () => [], sharedPinmame: () => shared }).view(fiche)), false);
  const unknown = screen.createRomAdjust({ dataDir, romsOf: () => ['bttf_a27'], sharedPinmame: () => shared }).view(fiche);
  assert.equal(screen.romTabShown(unknown), true);
  assert.match(screen.romDetail(unknown, undefined, false).lines![0]!, /ne peut pas les régler/);
});

test('billes inconnues en ligne : la raison est toujours dite (diagnostic, jamais un silence)', async () => {
  const gap = (roms: string[], memory: RomMemory | undefined, nv?: Buffer, script?: string) => ballGap({ roms, ...(script ? { script } : {}), nv: () => nv, memory: async () => memory });
  assert.equal(await gap(['mm_109b'], BARE, bareNv(3)), 'three-deduced-hidden');
  assert.equal(await gap(['mm_109b'], BARE, bareNv(5)), undefined);
  assert.equal(await gap(['mm_109b'], BARE, undefined), 'no-nv');
  assert.equal(await gap(['mm_109b'], BARE, bareNv(60)), 'unreadable');
  assert.equal(await gap(['xx_1'], undefined, bareNv()), 'no-map');
  const noAdjust = { map: { _metadata: { platform: 'dataeast' } }, platform: {} } as RomMemory;
  assert.equal(await gap(['bttf_a27'], noAdjust, bareNv()), 'map-without-adjustments');
  assert.equal(await gap([], undefined, undefined, 'Sub A\nEnd Sub'), 'no-script-setting');
  assert.equal(await gap([], undefined, undefined, 'Const BallsPerGame = 3'), undefined);
  assert.equal(await gap([], undefined), 'no-rom');
});
