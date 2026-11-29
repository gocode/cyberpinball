// Musique de fond reprise sans geste (29/11/2026, Champions League - Season 2023 : muette depuis Cyber Pinball,
// jouée dans l'ancien VPX, dont le dossier Music avait la piste). Invariants : seules les pistes absentes des deux
// dossiers « music » où VPX cherche (table, puis VPX) sont reprises, sans tenir compte de la casse ; rien n'est
// jamais remplacé ; un dossier déjà là est complété ; ce qui manque partout est dit, pas inventé ; la session ne
// refait pas une recherche vaine à chaque partie ; le branchement avant et après la partie reste en place.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { missingMusic, recoverMusic } from '../musique-reprise';
import { REPO_ROOT } from './i18n-scan';

function write(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-musique-'));
  const folder = path.join(root, 'Tables');
  const vpxDir = path.join(root, 'CyberPinball', 'vpx');
  const old = path.join(root, 'vPinball', 'VisualPinball');
  return { root, folder, vpxDir, old, vpx: path.join(folder, 'Champions League - Season 2023.vpx') };
}

test('pistes manquantes : seulement celles qui ne sont ni dans le music de la table, ni dans celui de VPX', () => {
  const s = setup();
  try {
    write(path.join(s.folder, 'Music', 'Akira', 'a.mp3'), 'x');
    write(path.join(s.vpxDir, 'music', 'theme.mp3'), 'x');
    const tracks = ['akira\\a.mp3', 'THEME.mp3', 'ChampionsLeague\\bgout_UEFACL - Intro.mp3', 'Akira\\', 'Goldorak\\'];
    assert.deepEqual(missingMusic(tracks, s.folder, s.vpxDir), ['ChampionsLeague\\bgout_UEFACL - Intro.mp3', 'Goldorak\\']);
    assert.deepEqual(missingMusic(tracks.slice(0, 2), s.folder, undefined), ['THEME.mp3'], 'sans VPX connu, seul le dossier de la table compte');
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('reprise : le dossier de l’ancien Visual Pinball complète celui de la table, sans rien remplacer', () => {
  const s = setup();
  try {
    write(path.join(s.old, 'Music', 'championsleague', 'bgout_UEFACL - Intro.mp3'), 'ancien');
    write(path.join(s.old, 'Music', 'championsleague', 'bgout_UEFACL - Theme.mp3'), 'theme');
    write(path.join(s.old, 'Music', 'solo.mp3'), 'solo');
    write(path.join(s.folder, 'music', 'ChampionsLeague', 'bgout_UEFACL - Intro.mp3'), 'déjà là');
    const r = recoverMusic(['ChampionsLeague\\bgout_UEFACL - Theme.mp3', 'solo.mp3', 'Absent\\x.mp3'], s.folder, [s.old], 'cl2023', 'avant');
    const dest = path.join(s.folder, 'music');
    assert.equal(fs.readFileSync(path.join(dest, 'ChampionsLeague', 'bgout_UEFACL - Intro.mp3'), 'utf8'), 'déjà là');
    assert.equal(fs.readFileSync(path.join(dest, 'ChampionsLeague', 'bgout_UEFACL - Theme.mp3'), 'utf8'), 'theme');
    assert.equal(fs.readFileSync(path.join(dest, 'solo.mp3'), 'utf8'), 'solo');
    assert.deepEqual(fs.readdirSync(dest).sort(), ['ChampionsLeague', 'solo.mp3'], 'pas de second dossier sous une autre casse');
    assert.deepEqual(r.notFound, ['Absent']);
    assert.match(r.line ?? '', /Musique de la table \(cl2023, avant la partie\) : reprise .*introuvable sur ce PC : « Absent »/);
    // Une seconde reprise ne change rien.
    const again = recoverMusic(['ChampionsLeague\\bgout_UEFACL - Theme.mp3'], s.folder, [s.old], 'cl2023', 'après');
    assert.equal(again.recovered[0]?.files, 0);
    assert.equal(recoverMusic([], s.folder, [s.old], 'cl2023', 'avant').line, undefined);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('partie : reprise avant (pistes du script) et après (vpinball.log), recherche vaine faite une fois par session', () => {
  const s = setup();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const app = require(path.join(REPO_ROOT, 'app', 'dist', 'musique-reprise.js')) as {
    musicBeforeGame: (game: object, tracks: readonly string[] | undefined) => void;
    musicAfterGame: (game: object, lines: readonly string[]) => void;
    forgetMusicSearches: () => void;
  };
  try {
    app.forgetMusicSearches();
    write(path.join(s.old, 'Music', 'ChampionsLeague', 'intro.mp3'), 'intro');
    write(path.join(s.old, 'Music', 'Calcule', '1.mp3'), 'un');
    const lines: string[] = [];
    let searches = 0;
    const game = { tableFile: s.vpx, label: 'cl2023', vpxExe: path.join(s.vpxDir, 'VPinballX64.exe'), log: (l: string) => lines.push(l), bases: () => (searches++, [s.old]) };
    app.musicBeforeGame(game, ['ChampionsLeague\\intro.mp3', 'Nulle\\part.mp3']);
    assert.equal(fs.readFileSync(path.join(s.folder, 'music', 'ChampionsLeague', 'intro.mp3'), 'utf8'), 'intro');
    assert.equal(searches, 1);
    // Partie suivante : la piste introuvable n'est plus cherchée, celle reprise n'est plus manquante.
    app.musicBeforeGame(game, ['ChampionsLeague\\intro.mp3', 'Nulle\\part.mp3']);
    assert.equal(searches, 1);
    // Nom composé par le script, connu seulement par vpinball.log après la partie.
    app.musicAfterGame(game, ['2026-11-29 10:16:03.000 ERROR [Main] [ScriptGlobalTable::PlayMusic@133] Failed to stream music: Calcule\\1.mp3']);
    assert.equal(fs.readFileSync(path.join(s.folder, 'music', 'Calcule', '1.mp3'), 'utf8'), 'un');
    assert.match(lines.at(-1) ?? '', /après la partie.*jouée dès la prochaine partie/);
  } finally {
    app.forgetMusicSearches();
    fs.rmSync(s.root, { recursive: true, force: true });
  }
  // Le branchement : avant le lancement de VPX et après la lecture de son journal.
  const front = fs.readFileSync(path.join(REPO_ROOT, 'app', 'src', 'frontend.ts'), 'utf8');
  const before = front.indexOf('musicBeforeGame(musicGame');
  const launch = front.indexOf('launchVpx({ exe: install.exe');
  const after = front.indexOf('musicAfterGame(musicGame, gameLines)');
  assert.ok(before > 0 && launch > before && after > launch, 'ordre attendu : avant, lancement, après');
});
