// Musique de fond reprise sans geste (29/11/2026, Champions League - Season 2023 : muette depuis Cyber Pinball,
// jouée dans l'ancien VPX, dont le dossier Music avait la piste). Invariants : seules les pistes absentes du dossier
// « music » où VPX cherche (celui de la table, sinon celui de VPX) sont reprises, sans tenir compte de la casse ;
// la musique prise par MusicDirectory compte comme celle de PlayMusic ; rien n'est
// jamais remplacé ; un dossier déjà là est complété ; ce qui manque partout est dit, pas inventé ; la session ne
// refait pas une recherche vaine à chaque partie ; le branchement avant et après la partie reste en place.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, scriptFacts } from '../doctor';
import { scanTables } from '../tables';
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

test('pistes manquantes : le music de la table s’il existe, sinon celui de VPX, jamais les deux', () => {
  const s = setup();
  try {
    write(path.join(s.folder, 'Music', 'Akira', 'a.mp3'), 'x');
    write(path.join(s.vpxDir, 'music', 'theme.mp3'), 'x');
    const tracks = ['akira\\a.mp3', 'THEME.mp3', 'ChampionsLeague\\bgout_UEFACL - Intro.mp3', 'Akira\\', 'Goldorak\\'];
    assert.deepEqual(missingMusic(tracks, s.folder, s.vpxDir), ['THEME.mp3', 'ChampionsLeague\\bgout_UEFACL - Intro.mp3', 'Goldorak\\'], 'la table a son music : VPX ne regarde plus le sien');
    assert.deepEqual(missingMusic(tracks.slice(0, 2), path.join(s.root, 'Sans'), s.vpxDir), ['akira\\a.mp3'], 'table sans music : celui de VPX');
    assert.deepEqual(missingMusic(tracks.slice(0, 2), s.folder, undefined), ['THEME.mp3']);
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

const PLAYER = [
  'Dim oPlayer, MusicDir, Songs(2), Autre',
  'Const SousDossier = "Cosmos"',
  'MusicDir = musicdirectory & "Groupe Fictif OST\\"',
  'Autre = MusicDirectory(SousDossier)',
  'Dim racine : racine = MusicDirectory',
  'Sub Joue(n) : oPlayer.URL = racine & "Boucles\\piste" & n & ".mp3" : End Sub',
  'Sub Fin : oPlayer.URL = MusicDirectory & "fin.mp3" : End Sub',
  'Sub Rien : x = MusicDirectory & Songs(1) : y = MusicDirectory & "debut" & n & ".mp3" : z = MusicDirectory & "reglages.txt" : End Sub',
  "' MusicDirectory & \"Commentaire\\\"",
].join('\r\n');

test('script : la musique prise par MusicDirectory, pour un lecteur à lui, est reconnue comme celle de PlayMusic', () => {
  const facts = scriptFacts(PLAYER);
  assert.deepEqual(facts.musicDirectory, ['Groupe Fictif OST\\', 'Cosmos\\', 'fin.mp3', 'Boucles\\']);
  assert.deepEqual(facts.music, facts.musicDirectory);
  const both = scriptFacts('Sub A : PlayMusic "theme.mp3" : p.URL = MusicDirectory & "Voix" : End Sub');
  assert.deepEqual(both.music, ['theme.mp3', 'Voix\\']);
  assert.equal(scriptFacts('Dim MusicDirectory\r\nMusicDirectory = "x"\r\np.URL = MusicDirectory & "a.mp3"').musicDirectory, undefined, 'variable du script, pas la propriété de VPX');
});

test('reprise : créer le music de la table ne lui retire pas ce qu’elle trouvait dans celui de VPX', () => {
  const s = setup();
  try {
    write(path.join(s.vpxDir, 'Music', 'Commune', 'c.mp3'), 'commune');
    write(path.join(s.old, 'Music', 'Groupe Fictif OST', '01.mp3'), 'un');
    const tracks = ['Commune\\', 'Groupe Fictif OST\\'];
    assert.deepEqual(missingMusic(tracks, s.folder, s.vpxDir), ['Groupe Fictif OST\\']);
    recoverMusic(['Groupe Fictif OST\\'], s.folder, [s.old], 'essai', 'avant', { dir: s.vpxDir, tracks });
    assert.deepEqual(fs.readdirSync(path.join(s.folder, 'music')).sort(), ['Commune', 'Groupe Fictif OST']);
    assert.deepEqual(missingMusic(tracks, s.folder, s.vpxDir), []);
    // Un dossier resté chez VPX alors que la table a le sien : repris de là.
    write(path.join(s.vpxDir, 'Music', 'Tardive', 't.mp3'), 'tard');
    recoverMusic(['Tardive\\'], s.folder, [], 'essai', 'après', { dir: s.vpxDir, tracks });
    assert.equal(fs.readFileSync(path.join(s.folder, 'music', 'Tardive', 't.mp3'), 'utf8'), 'tard');
    // Rien de retrouvé : la table garde le music de VPX.
    const other = path.join(s.root, 'Autre');
    recoverMusic(['Nulle\\'], other, [s.old], 'essai', 'avant', { dir: s.vpxDir, tracks: ['Commune\\', 'Nulle\\'] });
    assert.equal(fs.existsSync(path.join(other, 'music')), false);
  } finally {
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

test('médecin : la musique que le script joue lui-même est signalée avant même une partie, et reprise', () => {
  const s = setup();
  try {
    const tablesDir = path.join(s.root, 'bibliotheque');
    const name = 'Table Fictive (Original 2022)';
    const vpx = path.join(tablesDir, name, `${name}.vpx`);
    write(vpx, 'x');
    const entry = scanTables(tablesDir)[0]!;
    const script = scriptFacts('MusicDir = MusicDirectory & "Groupe Fictif OST\\"');
    const find = (legacyBases: string[], vpxDir: string | undefined = s.vpxDir) => diagnose(entry, { tablesDir, script, vpxDir, legacyBases }).find((f) => f.code === 'musicMissing');
    const absent = find([])!;
    assert.equal(absent.severity, 'info');
    assert.match(absent.detail, /Groupe Fictif OST/);
    assert.ok(absent.pick && !absent.fix);
    write(path.join(s.old, 'Music', 'Groupe Fictif OST', '01.mp3'), 'un');
    assert.equal(find([s.old])!.fix?.ops.length, 1);
    assert.equal(diagnose(entry, { tablesDir, script, legacyBases: [] }).find((f) => f.code === 'musicMissing'), undefined, 'VPX inconnu : rien à affirmer');
    write(path.join(s.vpxDir, 'Music', 'Groupe Fictif OST', '01.mp3'), 'un');
    assert.equal(find([]), undefined);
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
