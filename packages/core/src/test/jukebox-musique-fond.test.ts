// Musique du Juke-box en fond (demande du 04/12/2026) : quitter l'écran du lecteur ne coupe plus la
// musique (roue, gestion, Menu système, fiches, messages) ; seuls une partie lancée et l'ouverture
// rejouée l'arrêtent. Les règles sont dans le cœur (jukebox-play.ts) ; le branchement de frontend.ts
// et du lecteur (jukebox-player.ts) est relu ici, pour qu'aucun chemin ne referme le lecteur à côté.

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { jukeboxRemoteInPlace, jukeboxStopsOn } from '../jukebox-play';
import { MENU_PHASES } from '../menumoments';
import { REMOTE_JUKEBOX_OPS } from '../remote';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', '..', '..', '..', 'app', 'src', file), 'utf8');

test('musique en fond : seule une partie (ou l’ouverture rejouée) arrête le Juke-box, aucun autre écran', () => {
  const stops = MENU_PHASES.filter((p) => jukeboxStopsOn(p));
  assert.deepEqual([...stops].sort(), ['intro', 'loading', 'playing']);
  for (const p of ['menu', 'library', 'message', 'confirmQuit'] as const) assert.equal(jukeboxStopsOn(p), false, `${p} : la musique continue`);
});

test('musique en fond : le téléphone commande le morceau sur place ; une ligne ramène le lecteur à l’écran', () => {
  for (const op of ['pause', 'next', 'prev', 'seek', 'shuffle', 'repeat', 'exit']) assert.ok(jukeboxRemoteInPlace(op), op);
  for (const op of ['row', 'play', 'up', 'manage', 'open']) assert.equal(jukeboxRemoteInPlace(op), false, op);
  // Toute commande du téléphone est tranchée (aucune oubliée si la liste grandit).
  for (const op of REMOTE_JUKEBOX_OPS) assert.equal(typeof jukeboxRemoteInPlace(op), 'boolean');
});

test('musique en fond : broadcast ne ferme le lecteur qu’à une partie, et le met en fond partout ailleurs', () => {
  const frontend = read('frontend.ts');
  const start = frontend.indexOf('function broadcast(): void {');
  assert.ok(start > 0, 'broadcast introuvable');
  const body = frontend.slice(start, frontend.indexOf('\n}\n', start));
  assert.match(body, /if \(jukeboxStopsOn\(state\.phase\)\) jukeboxPlayer\.close\(\);\s*else jukeboxPlayer\.toBackground\(jukeboxManaging\(\) \? 'manage' : 'away'\);/);
  // Le lecteur ne se ferme nulle part ailleurs sans raison dite : Exit du téléphone, ou un jeu de la rubrique
  // Jeux qui démarre (une partie lui aussi, mais jouée en phase 'library' : broadcast ne la voit pas).
  const closes = frontend.match(/jukeboxPlayer\.close\(\)/g) ?? [];
  assert.equal(closes.length, 3, 'jukeboxPlayer.close() : broadcast (partie), Quitter du téléphone et un jeu qui démarre, rien d’autre');
  assert.match(frontend, /silence: \(\) => \{\s*if \(jukeboxPlayer\.active\(\)\) jukeboxPlayer\.close\(\);\s*\},/);
  // La musique du menu se tait tant que le Juke-box s'entend en fond (un seul son à la fois).
  assert.match(frontend, /table && medias && !jukeboxPlayer\.soundsInBackground\(\)/);
});

test('musique en fond : le lecteur garde le son, rend les écrans et le DMD au front-end hors de sa gestion', () => {
  const player = read('jukebox-player.ts');
  // Le lecteur ne se ferme lui-même qu'au retour à la roue sans morceau en cours (Exit) : jamais quand
  // un morceau joue (essai du 04/12/2026 : Exit appelait close() avant de rendre la main).
  const calls = [...player.matchAll(/^(.*?)(?<![.\w])close\(\);/gm)].map((m) => m[1]!.trim());
  assert.deepEqual(calls, ['if (!player?.playing)'], `appels de close() dans le lecteur : ${JSON.stringify(calls)}`);
  const bg = player.slice(player.indexOf('toBackground(where'), player.indexOf('inBackground:'));
  // Plus de pause en borne : la musique continue partout, rien n'est mis en pause en passant en fond.
  assert.doesNotMatch(bg, /apply\(\{ kind: 'pause' \}\)/);
  assert.doesNotMatch(player, /resumeOnReturn/);
  // Le DMD : le spectre au lecteur et dans sa gestion, la roue ailleurs.
  assert.match(player, /player && background !== 'away' \? 'player' : onWheel \? 'wheel' : undefined/);
  // Le fronton : la pochette seulement pendant la gestion, jamais par-dessus le média de la roue.
  assert.match(player, /background === 'manage' && !host\.desk\(\)\) out\.cover/);
  assert.match(player, /roles\.includes\('backglass'\) && background !== 'away'\) out\.cover/);
  // Le clip reste dans la page (caché), sinon sa vidéo s'arrêterait.
  assert.match(player, /place: background \? 'hidden'/);
});
