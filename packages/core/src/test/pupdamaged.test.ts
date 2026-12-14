import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damagedPupMedia, damagedPupMediaJournal, damagedPupMediaText } from '../pupdamaged';

// Lignes réelles de la borne (13/12/2026) : le plugin PuP du VPX corrigé série 27 abandonne BackToGlass01.mp4.
const LOG = [
  '2026-12-13 22:50:14.541 ERROR [5204] [PUP:PUP::PUPMediaPlayer::Run@820] Unable to send video packet: file=BackToGlass01.mp4, ret=-1094995529 (the next ones of this file are counted, not listed)',
  '2026-12-13 22:50:14.542 ERROR [5204] [PUP:PUP::PUPMediaPlayer::Run@868] Damaged media file, playback abandoned: file=BackToGlass01.mp4, 30 of 33 video packets rejected (ret=-1094995529). The file is skipped.',
  '2026-12-13 22:50:15.000 ERROR [5204] [PUP:PUP::PUPMediaPlayer::Run@868] Damaged media file, playback abandoned: file=BackToGlass01.mp4, 30 of 33 video packets rejected (ret=-1094995529). The file is skipped.',
  '2026-12-13 22:50:16.000 ERROR [5204] [PUP:PUP::PUPMediaPlayer::Run@868] Damaged media file, playback abandoned: file=intro mix.mp3, 41 of 60 audio packets rejected (ret=-1094995529). The file is skipped.',
];

test('fichier média endommagé : lu une fois dans le journal de VPX', () => {
  assert.deepEqual(damagedPupMedia(LOG), ['BackToGlass01.mp4', 'intro mix.mp3']);
  assert.deepEqual(damagedPupMedia(['2026-12-13 22:50:14.541 INFO PuP live 74.9 MB/s']), []);
  assert.deepEqual(damagedPupMedia(LOG.slice(0, 1)), [], 'le décompte d’un paquet refusé ne suffit pas');
});

test('fichier média endommagé : la ligne du journal et le texte au joueur nomment le fichier', () => {
  assert.match(damagedPupMediaJournal('bttf', LOG)!, /\(bttf\).*BackToGlass01\.mp4, intro mix\.mp3/);
  assert.equal(damagedPupMediaJournal('bttf', []), undefined);
  const one = damagedPupMediaText(['BackToGlass01.mp4']);
  assert.match(one.lines.join(' '), /BackToGlass01\.mp4/);
  assert.match(one.lines.join(' '), /Cyber Pinball l’a sauté/);
});
