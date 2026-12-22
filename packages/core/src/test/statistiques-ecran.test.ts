// Statistiques d'usage : l'écran du plateau (option « matériel », format 3 du matériel).
//
// Invariants fixés ici :
// - seulement des valeurs de listes fermées : tranches de fréquence, classe de définition, connexion, code fabricant de trois lettres ;
//   jamais un nombre exact, un nom de modèle ni un numéro de série ;
// - le plateau est l'écran de rôle « plateau » (ou l'écran unique d'une borne sans rôle), jamais un écran deviné parmi plusieurs ;
// - ordre de mise en service : tant que le service n'a pas annoncé le format 3 (en-tête de ses réponses), le client envoie le format 2, que
//   tout service déjà en ligne accepte, et aucun lot n'est refusé ; une borne qui a déjà envoyé le format 2 n'envoie que l'écran du plateau
//   (complément « prev ») et le service ne recompte rien ;
// - le service valide chaque champ (valide, invalide, absent), garde un lot du format 2 valide, et ses listes sont celles du cœur.
// Rien ne sort sur le vrai réseau : une fausse D1, un faux fetch.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildUsageBatch,
  checkUsageBatch,
  markUsageSent,
  newUsageLog,
  noteUsageGame,
  noteUsageLaunch,
  readUsageLog,
  setUsageOption,
  USAGE_HW_FORMAT,
  USAGE_HW_FORMAT_BASE,
  USAGE_HW_HEADER,
  type UsageBatch,
  type UsageHardware,
  type UsageLog,
} from '../statistiques';
import {
  USAGE_CONNECTIONS,
  USAGE_HZ_BANDS,
  USAGE_PLAYFIELD_KEYS,
  USAGE_RESOLUTIONS,
  usageConnection,
  usageHzBand,
  usageMaker,
  usagePlayfield,
  usageResolution,
  validUsagePlayfield,
} from '../statistiques-ecran';
import type { TechDisplay } from '../techsheet';
import { memoryD1, SERVICE_DIR } from './fausse-d1';
import { REPO_ROOT } from './i18n-scan';

const VERSION = '0.3.1-essai.47';
const NOW = Date.UTC(2026, 11, 12, 15, 0);

interface StatsModule {
  STATS_HW_FORMAT: number;
  STATS_HW_FORMAT_BASE: number;
  STATS_HW_HEADER: string;
  STATS_HZ_BANDS: string[];
  STATS_RESOLUTIONS: string[];
  STATS_CONNECTIONS: string[];
  STATS_PLAYFIELD_KEYS: string[];
  checkBatch(raw: unknown, now: number): { ok: boolean; why?: string };
}
interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
  ADMIN_PREFIX: string;
}
const loadStats = () => import(pathToFileURL(path.join(SERVICE_DIR, 'statistiques.mjs')).href) as Promise<StatsModule>;
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;

function service() {
  const d1 = memoryD1();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: pk, ADMIN_CACHE_MS: '0', LIMITE: { async limit() { return { success: true }; } } };
  const post = async (body: unknown) => {
    const w = await loadWorker();
    const request = new Request(new URL('/api/statistiques', 'https://t.cyberpinball.com'), { method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.77' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    Object.defineProperty(request, 'cf', { value: { country: 'FR' } });
    return w.default.fetch(request, env, {}, NOW);
  };
  const get = async (target: string, sign = true) => {
    const w = await loadWorker();
    const date = String(NOW);
    const hash = crypto.createHash('sha256').update('').digest('hex');
    const sig = crypto.sign(null, Buffer.from(`${w.ADMIN_PREFIX}GET\n${target}\n${date}\n${hash}`, 'utf8'), privateKey).toString('base64');
    return w.default.fetch(new Request(new URL(target, 'https://t.cyberpinball.com'), { headers: sign ? { 'X-Retours-Date': date, 'X-Retours-Signature': sig } : {} }), env, {}, NOW);
  };
  return { post, get, d1 };
}

const PF: NonNullable<UsageHardware['pf']> = { hz: '120-143', mw: '144-239', me: '>=240', res: '1440', con: 'dp', mfr: 'GSM' };
const HW: UsageHardware = {
  scr: 2, mode: 'borne', vr: false, gpu: 'Carte Exemple 3000', win: '10.0.26100', lang: 'fr', pf: PF,
  brd: ['pinscape'], btn: 12, plg: true, nud: true, tilt: 'bob',
};

/** Un journal d'une borne qui a servi pendant ces jours. */
function logOf(days: string[]): UsageLog {
  const log = newUsageLog(days[0]!);
  for (const d of days) {
    noteUsageLaunch(log, d, VERSION);
    noteUsageGame(log, d, { table: 'Table d’essai (Exemple 1990)', seconds: 300, crashed: false, player: 'aaaaaaaa' });
  }
  return log;
}

const display = (extra: Partial<TechDisplay> = {}): TechDisplay => ({ name: 'Moniteur d’essai X27', width: 1920, height: 1080, rotation: 0, primary: true, ...extra });

// ─── Tranches, classes, connexion, fabricant ───

test('la fréquence part en tranche : les fréquences réelles (59,94 ; 119,88 ; 143,86 ; 239,76) tombent dans la bonne', () => {
  const cases: [number, string][] = [
    [59.94, '<=60'], [60, '<=60'], [61, '<=60'], [67, '<=60'], [68, '75-118'], [74, '75-118'], [75, '75-118'], [100, '75-118'], [118.4, '75-118'],
    [119.88, '120-143'], [120, '120-143'], [143, '120-143'], [143.86, '144-239'], [144, '144-239'], [165, '144-239'], [239, '144-239'],
    [239.76, '>=240'], [240, '>=240'], [360, '>=240'],
  ];
  for (const [hz, band] of cases) assert.equal(usageHzBand(hz), band, `${hz} Hz`);
  for (const absurde of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, 5000, '60', null, undefined, {}]) assert.equal(usageHzBand(absurde), undefined, String(absurde));
  for (const band of USAGE_HZ_BANDS) assert.ok(typeof band === 'string' && !/\d{3,}\.\d/.test(band), 'une tranche n’est jamais une valeur exacte');
});

test('la définition part en classe, quelle que soit la rotation ; toute autre définition est « autre »', () => {
  assert.equal(usageResolution(1920, 1080), '1080');
  assert.equal(usageResolution(1080, 1920), '1080', 'écran tourné');
  assert.equal(usageResolution(2560, 1440), '1440');
  assert.equal(usageResolution(3840, 2160), '2160');
  assert.equal(usageResolution(3440, 1440), '1440', 'le petit côté décide');
  assert.equal(usageResolution(1366, 768), 'autre');
  assert.equal(usageResolution(1920, 1200), 'autre');
  assert.equal(usageResolution(0, 0), undefined);
  assert.equal(usageResolution('1920', 1080), undefined);
  assert.equal(usageResolution(Number.NaN, 1080), undefined);
});

test('la connexion part en trois valeurs : hdmi, dp, autre ; inconnue : rien', () => {
  assert.equal(usageConnection('hdmi'), 'hdmi');
  assert.equal(usageConnection('displayport'), 'dp');
  for (const c of ['dvi', 'vga', 'internal', 'usb', 'wireless', 'other'] as const) assert.equal(usageConnection(c), 'autre', c);
  assert.equal(usageConnection(undefined), undefined);
});

test('le fabricant est un code de exactement trois lettres majuscules, sinon rien : jamais un nom ni un numéro de série', () => {
  assert.equal(usageMaker('GSM'), 'GSM');
  assert.equal(usageMaker('DEL'), 'DEL');
  for (const mauvais of ['gsm', 'Gsm', 'GS', 'GSMX', 'G1M', 'GS ', ' GSM', 'Dell U2720Q', 'ABC123', 'SN-12345', 'É AB', '', 5, null, undefined]) assert.equal(usageMaker(mauvais), undefined, JSON.stringify(mauvais));
});

test('le plateau est l’écran de rôle plateau, ou l’écran unique d’une borne sans rôle ; plusieurs écrans sans rôle : on ne devine pas', () => {
  const playfield = display({ role: 'playfield', hz: 119.88, offeredMaxHz: 143.86, edidMaxHz: 240, width: 2560, height: 1440, connection: 'displayport', mfr: 'GSM' });
  const backglass = display({ role: 'backglass', primary: false, hz: 60, width: 1920, height: 1080, connection: 'hdmi', mfr: 'SAM' });
  assert.deepEqual(usagePlayfield([backglass, playfield]), { hz: '120-143', mw: '144-239', me: '>=240', res: '1440', con: 'dp', mfr: 'GSM' });
  // Deux écrans de rôle plateau : le principal d'abord.
  const second = display({ role: 'playfield', primary: false, hz: 60, mfr: 'AOC' });
  assert.equal(usagePlayfield([second, playfield])?.mfr, 'GSM');
  // L'écran unique sans rôle.
  assert.deepEqual(usagePlayfield([display({ hz: 60, connection: 'hdmi', mfr: 'AOC' })]), { hz: '<=60', res: '1080', con: 'hdmi', mfr: 'AOC' });
  // Plusieurs écrans sans rôle, un écran sans rôle plateau, rien du tout : aucun plateau.
  assert.equal(usagePlayfield([display(), display({ primary: false })]), undefined);
  assert.equal(usagePlayfield([backglass]), undefined);
  assert.equal(usagePlayfield([]), undefined);
  assert.equal(usagePlayfield(undefined), undefined);
  // Ce qui n'est pas d'une liste est omis : fabricant mal formé, fréquence absurde.
  assert.deepEqual(usagePlayfield([display({ role: 'playfield', hz: 0, mfr: 'Dell U2720Q', connection: 'vga' })]), { res: '1080', con: 'autre' });
  // Jamais le nom du modèle ni un nombre exact dans ce qui part.
  const dump = JSON.stringify(usagePlayfield([playfield]));
  for (const exact of ['Moniteur', 'X27', '119.88', '143.86', '2560', '1920']) assert.ok(!dump.includes(exact), exact);
});

test('un bloc plateau reçu est contrôlé champ par champ : valide, invalide, absent', () => {
  for (const bon of [PF, { hz: '<=60' }, { res: 'autre' }, { con: 'autre', mfr: 'ABC' }, { mw: '75-118', me: '>=240' }]) assert.equal(validUsagePlayfield(bon), true, JSON.stringify(bon));
  for (const mauvais of [{}, [], null, 'GSM', 5, { name: 'Moniteur' }, { serie: '123' }, { hz: '60' }, { hz: 60 }, { hz: '100-110' }, { mw: '<60' }, { res: '720' }, { res: 1080 }, { con: 'vga' }, { mfr: 'abc' }, { mfr: 'ABCD' }, { mfr: 'GSM', serie: '1' }]) {
    assert.equal(validUsagePlayfield(mauvais), false, JSON.stringify(mauvais));
  }
  assert.deepEqual([...USAGE_PLAYFIELD_KEYS].sort(), ['con', 'hz', 'me', 'mfr', 'mw', 'res']);
});

// ─── Le lot, côté cœur ───

test('sans format annoncé, le lot reste au format 2 : aucun écran du plateau ne part', () => {
  const batch = buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW })!;
  const hw = batch.lots[0]!.op!.hw!;
  assert.equal(hw.ext, USAGE_HW_FORMAT_BASE);
  assert.equal(hw.pf, undefined);
  assert.ok(!JSON.stringify(batch).includes('GSM'), 'pas de fabricant');
  assert.ok(checkUsageBatch(batch).ok);
  // Le format 2 explicite, ou un format absurde : jamais plus que ce que le cœur connaît, jamais moins que la base.
  assert.equal(buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW, hwFormat: 2 })!.lots[0]!.op!.hw!.ext, 2);
  assert.equal(buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW, hwFormat: 1 })!.lots[0]!.op!.hw!.ext, 2);
  assert.equal(buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW, hwFormat: 9 })!.lots[0]!.op!.hw!.ext, USAGE_HW_FORMAT);
});

test('au format 3, le premier lot de la semaine porte l’écran du plateau, sans nom ni numéro exact', () => {
  const batch = buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW, hwFormat: 3 })!;
  const hw = batch.lots[0]!.op!.hw!;
  assert.equal(hw.ext, 3);
  assert.equal(hw.plus, undefined);
  assert.equal(hw.prev, undefined);
  assert.deepEqual(hw.pf, PF);
  const checked = checkUsageBatch(batch);
  assert.ok(checked.ok, checked.ok ? '' : checked.why);
  // Un bloc plateau mal formé (valeurs hors liste) est nettoyé avant l'envoi, jamais envoyé tel quel.
  const sale = { ...HW, pf: { ...PF, mfr: 'Dell U2720Q', hz: '59,94' as never, serie: 'ABC123' } as never };
  const propre = buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => sale, hwFormat: 3 })!.lots[0]!.op!.hw!;
  assert.deepEqual(propre.pf, { mw: '144-239', me: '>=240', res: '1440', con: 'dp' });
  // Sans écran du plateau lu (fiche technique pas encore relevée) : le format 3 part sans bloc, ce qui se lit « inconnu ».
  const sans = buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => ({ ...HW, pf: undefined }), hwFormat: 3 })!.lots[0]!.op!.hw!;
  assert.equal(sans.ext, 3);
  assert.equal(sans.pf, undefined);
});

test('une borne qui a déjà envoyé le format 2 cette semaine n’envoie que l’écran du plateau, une seule fois', () => {
  const log = logOf(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14']);
  // Mercredi : le format 2 part (le service n'a encore rien annoncé).
  const b1 = buildUsageBatch(log, { today: '2026-12-10', hardware: () => HW })!;
  assert.deepEqual(b1.lots.map((l) => l.d), ['2026-12-09']);
  markUsageSent(log, b1);
  assert.equal(log.hwv, 2);
  // Jeudi : le service a annoncé le format 3 : complément (prev) avec seulement le plateau, aucun champ du format 2.
  const b2 = buildUsageBatch(log, { today: '2026-12-11', hardware: () => HW, hwFormat: 3 })!;
  const hw2 = b2.lots[0]!.op!.hw!;
  assert.equal(hw2.plus, true);
  assert.equal(hw2.prev, 2);
  assert.equal(hw2.ext, 3);
  assert.deepEqual(hw2.pf, PF);
  for (const k of ['brd', 'led', 'btn', 'plg', 'snd', 'nud', 'tilt'] as const) assert.equal(hw2[k], undefined, `${k} n'est pas renvoyé`);
  assert.ok(checkUsageBatch(b2).ok);
  markUsageSent(log, b2);
  assert.equal(log.hwv, 3);
  // Vendredi, même semaine : plus rien du matériel.
  const b3 = buildUsageBatch(log, { today: '2026-12-12', hardware: () => HW, hwFormat: 3 })!;
  assert.equal(b3.lots[0]!.op!.hw, undefined);
  markUsageSent(log, b3);
  // La semaine suivante : le matériel complet, au format 3, sans marque de complément.
  const b4 = buildUsageBatch(log, { today: '2026-12-15', hardware: () => HW, hwFormat: 3 })!;
  const hw4 = b4.lots[0]!.op!.hw!;
  assert.equal(hw4.ext, 3);
  assert.equal(hw4.plus, undefined);
  assert.equal(hw4.prev, undefined);
  assert.deepEqual(hw4.brd, ['pinscape']);
  assert.deepEqual(hw4.pf, PF);
});

test('une borne qui n’a jamais envoyé le matériel renvoie le complément entier, sans prev', () => {
  const log = logOf(['2026-12-09', '2026-12-10']);
  setUsageOption(log, 'materiel', false);
  const b1 = buildUsageBatch(log, { today: '2026-12-10', hardware: () => HW, hwFormat: 3 })!;
  assert.equal(b1.lots[0]!.op?.hw, undefined);
  markUsageSent(log, b1);
  assert.equal(log.hwv, undefined);
  setUsageOption(log, 'materiel', true);
  const hw = buildUsageBatch(log, { today: '2026-12-11', hardware: () => HW, hwFormat: 3 })!.lots[0]!.op!.hw!;
  assert.equal(hw.plus, true);
  assert.equal(hw.prev, undefined);
  assert.deepEqual(hw.brd, ['pinscape']);
  assert.deepEqual(hw.pf, PF);
});

test('le journal local garde le format du matériel envoyé (2 ou 3) et jette le reste', () => {
  const log = logOf(['2026-12-09']);
  for (const [hwv, attendu] of [[2, 2], [3, 3], [1, undefined], [4, undefined], [2.5, undefined], ['3', undefined]] as const) {
    const raw = JSON.parse(JSON.stringify(log)) as Record<string, unknown>;
    raw.hwv = hwv;
    assert.equal(readUsageLog(raw, '2026-12-09').hwv, attendu, `hwv ${JSON.stringify(hwv)}`);
  }
  // Un lot du format 2 envoyé après un lot du format 3 ne fait pas reculer le format.
  const l = logOf(['2026-12-09']);
  l.hwv = 3;
  const b = buildUsageBatch(l, { today: '2026-12-10', hardware: () => HW })!;
  b.lots[0]!.op = { hw: { scr: 1, mode: 'bureau', vr: false, lang: 'fr', ext: 2 } };
  markUsageSent(l, b);
  assert.equal(l.hwv, 3);
});

test('le cœur refuse un lot au bloc plateau invalide ou mal placé', () => {
  const good = buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW, hwFormat: 3 })!;
  const mutate = (change: (hw: Record<string, unknown>) => void) => {
    const b = JSON.parse(JSON.stringify(good)) as UsageBatch;
    change(b.lots[0]!.op!.hw as unknown as Record<string, unknown>);
    return checkUsageBatch(b).ok;
  };
  assert.equal(mutate(() => undefined), true);
  assert.equal(mutate((hw) => { hw.pf = { name: 'Moniteur' }; }), false, 'clé hors liste');
  assert.equal(mutate((hw) => { hw.pf = { mfr: 'abc' }; }), false, 'fabricant mal formé');
  assert.equal(mutate((hw) => { hw.pf = { hz: 60 }; }), false, 'fréquence exacte');
  assert.equal(mutate((hw) => { hw.pf = {}; }), false, 'bloc vide');
  assert.equal(mutate((hw) => { hw.ext = 2; }), false, 'plateau dans un lot du format 2');
  assert.equal(mutate((hw) => { hw.ext = 4; }), false, 'format inconnu');
  assert.equal(mutate((hw) => { hw.prev = 2; }), false, 'prev sans complément');
  assert.equal(mutate((hw) => { hw.plus = true; hw.prev = 3; }), false, 'prev qui n’est pas plus ancien que le format');
  assert.equal(mutate((hw) => { hw.plus = true; hw.prev = 1; }), false, 'prev avant le format 2');
  assert.equal(mutate((hw) => { hw.plus = true; hw.prev = 2; }), true);
});

// ─── Le service ───

test('le service a les mêmes listes et les mêmes formats que le cœur', async () => {
  const stats = await loadStats();
  assert.equal(stats.STATS_HW_FORMAT, USAGE_HW_FORMAT);
  assert.equal(stats.STATS_HW_FORMAT_BASE, USAGE_HW_FORMAT_BASE);
  assert.equal(stats.STATS_HW_HEADER, USAGE_HW_HEADER);
  assert.deepEqual([...stats.STATS_HZ_BANDS], [...USAGE_HZ_BANDS]);
  assert.deepEqual([...stats.STATS_RESOLUTIONS], [...USAGE_RESOLUTIONS]);
  assert.deepEqual([...stats.STATS_CONNECTIONS], [...USAGE_CONNECTIONS]);
  assert.deepEqual([...stats.STATS_PLAYFIELD_KEYS], [...USAGE_PLAYFIELD_KEYS]);
});

test('le service accepte le format 2 et le format 3, valide le plateau champ par champ, et dit son format dans l’en-tête de chaque réponse', async () => {
  const s = service();
  const v2 = buildUsageBatch(logOf(['2026-12-09']), { today: '2026-12-10', hardware: () => HW })!;
  const v3 = buildUsageBatch(logOf(['2026-12-10']), { today: '2026-12-11', hardware: () => HW, hwFormat: 3 })!;
  const r2 = await s.post(v2);
  assert.equal(r2.status, 204, 'un lot du format 2 reste accepté');
  assert.equal(r2.headers.get(USAGE_HW_HEADER), String(USAGE_HW_FORMAT));
  const r3 = await s.post(v3);
  assert.equal(r3.status, 204);
  assert.equal(r3.headers.get(USAGE_HW_HEADER), '3');
  // Plateau absent : accepté (format 3 sans bloc).
  const sans = JSON.parse(JSON.stringify(v3)) as UsageBatch;
  delete (sans.lots[0]!.op!.hw as { pf?: unknown }).pf;
  assert.equal((await s.post(sans)).status, 204);
  // Plateau invalide : refusé, et la réponse dit quand même le format.
  const mauvais: [string, (hw: Record<string, unknown>) => void][] = [
    ['clé hors liste', (hw) => { hw.pf = { ...PF, name: 'Moniteur d’essai' }; }],
    ['numéro de série', (hw) => { hw.pf = { ...PF, serie: 'ABC123' }; }],
    ['fabricant en minuscules', (hw) => { hw.pf = { ...PF, mfr: 'gsm' }; }],
    ['fabricant trop long', (hw) => { hw.pf = { ...PF, mfr: 'GSMX' }; }],
    ['fabricant avec un chiffre', (hw) => { hw.pf = { ...PF, mfr: 'G5M' }; }],
    ['fréquence exacte', (hw) => { hw.pf = { ...PF, hz: 59.94 }; }],
    ['tranche inconnue', (hw) => { hw.pf = { ...PF, me: '300-360' }; }],
    ['définition inconnue', (hw) => { hw.pf = { ...PF, res: '720' }; }],
    ['connexion inconnue', (hw) => { hw.pf = { ...PF, con: 'vga' }; }],
    ['bloc vide', (hw) => { hw.pf = {}; }],
    ['bloc qui n’est pas un objet', (hw) => { hw.pf = 'GSM'; }],
    ['plateau dans le format 2', (hw) => { hw.ext = 2; }],
    ['format inconnu', (hw) => { hw.ext = 4; }],
    ['prev sans complément', (hw) => { hw.prev = 2; }],
    ['prev égal au format', (hw) => { hw.plus = true; hw.prev = 3; }],
  ];
  for (const [nom, change] of mauvais) {
    const b = JSON.parse(JSON.stringify(v3)) as UsageBatch;
    change(b.lots[0]!.op!.hw as unknown as Record<string, unknown>);
    const r = await s.post(b);
    assert.equal(r.status, 400, nom);
    assert.equal(r.headers.get(USAGE_HW_HEADER), '3', `${nom} : le format est dit même au refus`);
  }
  // Le format est aussi dit à une borne qui se trompe de méthode, et pas ailleurs.
  const get = await s.get('/api/statistiques', false);
  assert.equal(get.status, 405);
  assert.equal(get.headers.get(USAGE_HW_HEADER), '3');
  assert.equal((await s.get('/api/admin/statistiques', false)).headers.get(USAGE_HW_HEADER), null);
});

test('le service compte l’écran du plateau sans recompter ni la base, ni le format 2 d’un complément', async () => {
  const s = service();
  // Le tableau de bord ne range un lot que dans un jour que le direct a compté (stats_jour).
  for (const d of ['2026-12-09', '2026-12-10']) await s.d1.prepare(`INSERT INTO stats_jour (d, country, ver, j, n, s, g, pl) VALUES ('${d}', 'FR', '${VERSION}', 2, 0, 2, 2, 2)`).bind().run();
  const unlot = (day: string, hardware: UsageHardware, hwFormat?: number) => buildUsageBatch(logOf([day]), { today: '2026-12-11', hardware: () => hardware, ...(hwFormat ? { hwFormat } : {}) })!;
  // A : format 2, sans plateau.
  assert.equal((await s.post(unlot('2026-12-09', HW))).status, 204);
  // B : format 3 complet.
  assert.equal((await s.post(unlot('2026-12-09', HW, 3))).status, 204);
  // C : complément du format 3 d'une borne qui avait déjà envoyé le format 2 (le cœur n'y met que le plateau).
  const logC = logOf(['2026-12-09', '2026-12-10']);
  markUsageSent(logC, buildUsageBatch(logC, { today: '2026-12-10', hardware: () => HW })!);
  const c = buildUsageBatch(logC, { today: '2026-12-11', hardware: () => ({ ...HW, pf: { hz: '<=60', mw: '75-118', res: '1080', con: 'hdmi', mfr: 'SAM' } }), hwFormat: 3 })!;
  assert.equal(c.lots[0]!.op!.hw!.prev, 2);
  assert.equal((await s.post(c)).status, 204);
  // D : complément entier du format 3 (sans prev), avec un plateau presque vide.
  const d = JSON.parse(JSON.stringify(unlot('2026-12-10', { ...HW, pf: { res: 'autre', con: 'autre' } }, 3))) as UsageBatch;
  (d.lots[0]!.op!.hw as { plus?: boolean }).plus = true;
  assert.equal((await s.post(d)).status, 204);

  const board = (await (await s.get('/api/admin/statistiques?from=2026-12-01&to=2026-12-12')).json()) as {
    materiel: Record<string, { valeur: string; installations: number }[]>;
    couverture: Record<string, number>;
  };
  // Base : A et B seulement (C et D sont des compléments). Format 2 : A, B et D (pas C, qui dit l'avoir déjà envoyé). Plateau : B, C, D.
  assert.equal(board.couverture.materiel, 2);
  assert.equal(board.couverture.materielPlus, 3);
  assert.equal(board.couverture.materielEcran, 3);
  const count = (cle: string, valeur: string) => board.materiel[cle]?.find((x) => x.valeur === valeur)?.installations ?? 0;
  const total = (cle: string) => (board.materiel[cle] ?? []).reduce((n, x) => n + x.installations, 0);
  assert.equal(total('ecrans'), 2);
  assert.equal(total('cartes'), 3, 'les cartes ne sont pas recomptées par le complément qui dit avoir déjà envoyé le format 2');
  assert.equal(count('cartes', 'pinscape'), 3);
  assert.equal(total('tilt'), 3);
  for (const cle of ['plateauHz', 'plateauMaxWindows', 'plateauMaxEdid', 'plateau120', 'plateauDefinition', 'plateauConnexion', 'plateauFabricant']) assert.equal(total(cle), 3, cle);
  assert.equal(count('plateauHz', '120-143'), 1);
  assert.equal(count('plateauHz', '<=60'), 1);
  assert.equal(count('plateauHz', 'inconnu'), 1);
  assert.equal(count('plateauMaxWindows', '144-239'), 1);
  assert.equal(count('plateauMaxWindows', '75-118'), 1);
  assert.equal(count('plateauMaxWindows', 'inconnu'), 1);
  assert.equal(count('plateauMaxEdid', '>=240'), 1);
  assert.equal(count('plateauMaxEdid', 'inconnu'), 2);
  // Peut monter à 120 Hz : B oui (déjà à 120 Hz), C non (Windows ne propose que 75-118), D inconnu (rien de lu).
  assert.equal(count('plateau120', 'oui'), 1);
  assert.equal(count('plateau120', 'non'), 1);
  assert.equal(count('plateau120', 'inconnu'), 1);
  assert.equal(count('plateauDefinition', '1440'), 1);
  assert.equal(count('plateauDefinition', '1080'), 1);
  assert.equal(count('plateauDefinition', 'autre'), 1);
  assert.equal(count('plateauConnexion', 'dp'), 1);
  assert.equal(count('plateauConnexion', 'hdmi'), 1);
  assert.equal(count('plateauConnexion', 'autre'), 1);
  assert.equal(count('plateauFabricant', 'GSM'), 1);
  assert.equal(count('plateauFabricant', 'SAM'), 1);
  assert.equal(count('plateauFabricant', 'inconnu'), 1);
  // Rien de personnel dans ce que le tableau de bord rend : ni modèle ni numéro de série.
  assert.ok(!JSON.stringify(board).includes('Moniteur'));
});

// ─── Le client (app/src/statistiques.ts) ───

interface Stats {
  start(): void;
  game(game: { table: string; seconds: number; crashed: boolean; vr?: boolean }, profileId: string): void;
  send(): Promise<string>;
  hwFormat(): number;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createUsageStats } = require(path.join(REPO_ROOT, 'app', 'dist', 'statistiques.js')) as {
  createUsageStats(o: { file: string; version: string; fresh: boolean; hardware: () => UsageHardware; origin: string; fetch: typeof fetch; now: () => number; timers: boolean }): Stats;
};

/** Mercredi 9 décembre 2026, midi (semaine du lundi 7 décembre). */
const DAY1 = Date.UTC(2026, 11, 9, 12);
const DAY = 86_400_000;

function bornier() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-stats-ecran-'));
  const clock = { now: DAY1 };
  const calls: { body: string }[] = [];
  /** `announce` : ce que le service dit dans l'en-tête ; `status` : son code. */
  const service = { status: 204, announce: undefined as string | undefined };
  const fakeFetch = (async (_url: string, init?: { body?: string }) => {
    calls.push({ body: String(init?.body ?? '') });
    const headers = new Headers(service.announce === undefined ? {} : { [USAGE_HW_HEADER]: service.announce });
    return { ok: service.status >= 200 && service.status < 300, status: service.status, headers };
  }) as unknown as typeof fetch;
  const file = path.join(dir, 'statistiques.json');
  const make = () => createUsageStats({ file, version: VERSION, fresh: false, hardware: () => HW, origin: 'https://exemple.test', fetch: fakeFetch, now: () => clock.now, timers: false });
  const day = (s: Stats) => {
    s.start();
    s.game({ table: 'Table d’essai (Exemple 1990)', seconds: 300, crashed: false }, 'profil-secret-exemple');
  };
  const nextDay = () => {
    clock.now += DAY;
  };
  const lastHw = () => (JSON.parse(calls[calls.length - 1]!.body) as UsageBatch).lots[0]!.op?.hw;
  return { file, make, day, nextDay, calls, service, lastHw };
}

test('client : tant que le service n’a rien annoncé, rien de neuf ne part ; à l’annonce du format 3, le complément du plateau part une fois', async () => {
  const t = bornier();
  const s = t.make();
  t.day(s);
  t.nextDay();
  assert.equal(await s.send(), 'envoye');
  assert.equal(t.lastHw()!.ext, 2, 'le premier envoi est au format que tout service connaît');
  assert.equal(t.lastHw()!.pf, undefined);
  assert.equal(s.hwFormat(), 2, 'un service muet (ancien Worker, proxy) ne change rien');
  // Le service répond désormais avec son format.
  t.service.announce = '3';
  t.day(s);
  t.nextDay();
  assert.equal(await s.send(), 'envoye');
  assert.equal(t.lastHw(), undefined, 'ce lot-ci, bâti avant l’annonce, n’a rien de neuf : le matériel de la semaine est déjà parti');
  assert.equal(s.hwFormat(), 3);
  // Le lot suivant (même semaine) porte le complément du plateau, seulement lui.
  t.day(s);
  t.nextDay();
  assert.equal(await s.send(), 'envoye');
  const hw = t.lastHw()!;
  assert.equal(hw.ext, 3);
  assert.equal(hw.plus, true);
  assert.equal(hw.prev, 2);
  assert.deepEqual(hw.pf, PF);
  assert.equal(hw.brd, undefined);
  // Le format annoncé est gardé dans le fichier local.
  assert.equal(t.make().hwFormat(), 3);
  // Plus de matériel dans la même semaine.
  t.day(s);
  t.nextDay();
  await s.send();
  assert.equal(t.lastHw(), undefined);
  // Le lundi suivant : le matériel complet au format 3.
  t.nextDay();
  t.nextDay();
  t.day(s);
  t.nextDay();
  await s.send();
  assert.equal(t.lastHw()!.ext, 3);
  assert.equal(t.lastHw()!.plus, undefined);
  assert.deepEqual(t.lastHw()!.pf, PF);
});

test('client : un refus de forme sans annonce (retour en arrière du service) ramène au format 2, et le lot refusé repart plus tard sans plateau', async () => {
  const t = bornier();
  t.service.announce = '3';
  const s = t.make();
  t.day(s);
  t.nextDay();
  await s.send();
  assert.equal(s.hwFormat(), 3);
  t.nextDay();
  t.nextDay();
  t.nextDay();
  t.nextDay();
  t.day(s);
  t.nextDay();
  // Le service d'avant : il refuse le format 3 sans rien annoncer.
  t.service.status = 400;
  t.service.announce = undefined;
  assert.equal(await s.send(), 'refuse');
  assert.equal(s.hwFormat(), 2);
  // Il revient à un service qui accepte : le lot en file repart au format 2, sans plateau.
  t.service.status = 204;
  assert.equal(await s.send(), 'envoye');
  assert.equal(t.lastHw()!.pf, undefined);
});
