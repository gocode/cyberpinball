// Récents : tout fichier écrit par le gestionnaire de téléchargements, quelle que soit sa
// destination, se retrouve dans Récents, avec la zone de téléchargements et Téléchargements de
// Windows, du plus récent au plus ancien ; il y reste quand la file l'oublie ; un fichier
// déplacé ou effacé depuis, un journal abîmé, n'y plantent rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { createDownloadManager, type DownloadTransport } from '../downloadmanager';
import type { DownloadSpec } from '../downloadmanager';
import { emptiableDownloads } from '../downloads';
import { setLanguage, tLater } from '../i18n';
import { readReceived, receivedLogFile, recentDownloads } from '../recents';

function put(file: string, data = 'x', ageDays = 0): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  const when = new Date(Date.now() - ageDays * 24 * 3600_000);
  fs.utimesSync(file, when, when);
  return file;
}

function sandbox() {
  setLanguage('fr');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-recents-'));
  return { root, dl: path.join(root, 'downloads'), data: path.join(root, 'data'), windows: path.join(root, 'Windows Downloads'), tables: path.join(root, 'Tables') };
}

/** Transport simulé : écrit le fichier là où le téléchargement le destine, quel que soit l'endroit. */
const writer: DownloadTransport = {
  available: () => true,
  fetch: async ({ file }) => {
    put(file.dest!, `reçu:${file.ref}`);
    return { ok: true, file: file.dest! };
  },
};

function spec(id: string, dest: string, extra: Partial<DownloadSpec> = {}): DownloadSpec {
  return {
    id,
    kind: 'friend-table',
    title: tLater('Toute la table : {title}', { title: 'Attack from Mars' }),
    source: { kind: 'http', label: 'exemple.org' },
    files: [{ ref: path.basename(dest), name: path.basename(dest), part: `${dest}.part`, dest }],
    back: { screen: 'downloads' },
    resumable: false,
    ...extra,
  };
}

async function until(what: string, ok: () => boolean): Promise<void> {
  const end = Date.now() + 5000;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`délai dépassé : ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

test('Récents : un fichier écrit par le gestionnaire, où qu’il soit rangé, y apparaît et y reste quand la file l’oublie', async () => {
  const s = sandbox();
  const inZone = put(path.join(s.dl, 'acquisition', 'mm_109c.zip'), 'rom', 3);
  const fromWindows = put(path.join(s.windows, 'Theatre.directb2s'), 'b2s', 2);
  put(path.join(s.windows, 'ancien.zip'), 'vieux', 45);
  const elsewhere = path.join(s.tables, 'Attack from Mars', 'Attack from Mars.vpx');
  const m = createDownloadManager({ dataDir: s.data, transports: { http: writer }, tickMs: 10 });
  try {
    m.add(spec('afm', elsewhere));
    await until('fini', () => m.get('afm')?.state === 'done');

    const list = () => recentDownloads({ downloadsDir: s.dl, dataDir: s.data, jobs: m.jobs(), windowsDir: s.windows });
    const recents = list();
    assert.deepEqual(
      recents.map((e) => e.file),
      [elsewhere, fromWindows, inZone].map((f) => path.resolve(f)),
      'une seule liste, du plus récent au plus ancien ; Windows au-delà de 30 jours absent',
    );
    const afm = recents[0]!;
    assert.equal(afm.origin, 'received');
    assert.equal(afm.job, 'afm');
    assert.equal(afm.kind, 'table');
    assert.ok(afm.outside, 'rangé ailleurs : jamais vidé par « Tout vider »');
    assert.match(afm.use.text, /Attack from Mars/);
    assert.equal(recents[1]!.origin, 'windows');
    assert.deepEqual(emptiableDownloads(recents).map((e) => e.file), [path.resolve(inZone)], '« Tout vider » ne touche que la zone');

    // La file l'oublie (« Retirer les terminés ») : le journal des reçus le garde.
    m.remove('afm');
    assert.equal(m.jobs().length, 0);
    assert.ok(list().some((e) => e.file === path.resolve(elsewhere)), 'toujours dans Récents');

    // Déplacé ou effacé depuis : retiré de la liste, sans erreur.
    fs.rmSync(elsewhere);
    assert.ok(!list().some((e) => e.file === path.resolve(elsewhere)));
  } finally {
    m.stop();
  }
});

test('Récents : un téléchargement suivi par son écran (track) note aussi ses fichiers, même rangés dans la zone', async () => {
  const s = sandbox();
  const m = createDownloadManager({ dataDir: s.data, transports: {}, tickMs: 10 });
  try {
    const media = put(path.join(s.root, 'Medias', 'Wheel', 'Attack from Mars.png'), 'png');
    const tracked = m.track(spec('roue', media, { kind: 'mediadb', title: tLater('Médias de {title}', { title: 'Attack from Mars' }) }));
    tracked.done([{ index: 0, file: media }]);
    // Juke-box : des centaines de morceaux, jamais notés.
    const song = put(path.join(s.root, 'Jukebox', 'morceau.mp3'), 'mp3');
    m.track(spec('jb', song, { kind: 'jukebox' })).done([{ index: 0, file: song }]);
    m.remove('roue');
    m.remove('jb');
    const recents = recentDownloads({ downloadsDir: s.dl, dataDir: s.data });
    assert.deepEqual(recents.map((e) => e.file), [path.resolve(media)]);
    assert.deepEqual(readReceived(s.data).map((n) => n.job), ['roue']);
  } finally {
    m.stop();
  }
});

test('Récents : un fichier de la zone reçu par le gestionnaire garde sa description et sait de quel téléchargement il vient', async () => {
  const s = sandbox();
  const file = path.join(s.dl, 'divers', 'Theatre.zip');
  const m = createDownloadManager({ dataDir: s.data, transports: { http: writer }, tickMs: 10 });
  try {
    m.add(spec('zone', file));
    await until('fini', () => m.get('zone')?.state === 'done');
    const recents = recentDownloads({ downloadsDir: s.dl, dataDir: s.data, jobs: m.jobs() });
    assert.equal(recents.length, 1, 'pas de doublon entre la zone et le journal');
    assert.equal(recents[0]!.origin, 'other');
    assert.ok(!recents[0]!.outside, 'dans la zone : « Tout vider » le prend');
    assert.equal(recents[0]!.job, 'zone');
    assert.match(recents[0]!.use.text, /Attack from Mars/, 'sans usage connu, il dit d’où il vient');
  } finally {
    m.stop();
  }
});

test('Récents : journal abîmé, dossiers absents, fichier disparu : une liste vide ou partielle, jamais une erreur', () => {
  const s = sandbox();
  fs.mkdirSync(s.data, { recursive: true });
  fs.writeFileSync(receivedLogFile(s.data), '{ pas du json');
  assert.deepEqual(recentDownloads({ downloadsDir: s.dl, dataDir: s.data, windowsDir: path.join(s.root, 'absent') }), []);
  fs.writeFileSync(
    receivedLogFile(s.data),
    JSON.stringify({ files: [{ file: path.join(s.root, 'parti.vpx'), at: new Date().toISOString(), job: 'x', kind: 'site', title: 'Parti', source: 'exemple.org' }, { nimporte: true }, null] }),
  );
  assert.deepEqual(recentDownloads({ downloadsDir: s.dl, dataDir: s.data }), []);
});
