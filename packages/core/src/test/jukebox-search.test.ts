import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanSearchQuery, parseSearchLists, parseSearchTracks, readSearch, SEARCH_LIMIT, searchArgs } from '../jukebox-search';
import { parsePlaylistLink } from '../jukebox-youtube';

test('recherche : arguments de yt-dlp, morceaux et playlists, avec ou sans compte', () => {
  const tracks = searchArgs('  synthwave \n années 80 ', 'tracks', 'node.exe');
  assert.deepEqual(tracks.slice(-2), ['--', `ytsearch${SEARCH_LIMIT.tracks}:synthwave années 80`]);
  assert.ok(tracks.includes('--flat-playlist') && tracks.includes('-J'));
  assert.ok(!tracks.includes('--cookies'), 'sans compte : aucun cookie');
  const lists = searchArgs('synthwave', 'lists', undefined, 'C:\\Temp\\c.txt');
  assert.deepEqual(lists.slice(-4), ['--cookies', 'C:\\Temp\\c.txt', '--', 'https://www.youtube.com/results?search_query=synthwave&sp=EgIQAw%3D%3D']);
  assert.equal(lists[lists.indexOf('--playlist-end') + 1], String(SEARCH_LIMIT.lists));
});

test('recherche : un texte qui commence par un tiret reste un texte', () => {
  const args = searchArgs('--exec calc', 'tracks');
  assert.ok(args.indexOf('--') < args.indexOf(`ytsearch${SEARCH_LIMIT.tracks}:--exec calc`));
  assert.equal(cleanSearchQuery('x'.repeat(500)).length, 200);
});

test('recherche de morceaux : vidéos seulement, durée et chaîne, directs signalés', () => {
  const found = parseSearchTracks({
    entries: [
      { ie_key: 'Youtube', id: 'aaaaaaaaaaa', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', title: 'Néon', duration: 201, channel: 'Chaîne A' },
      { ie_key: 'YoutubeTab', id: 'UCxxxxxxxxx', url: 'https://www.youtube.com/channel/UCxxxxxxxxx', title: 'Une chaîne' },
      { ie_key: 'Youtube', id: 'aaaaaaaaaaa', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', title: 'Doublon' },
      { ie_key: 'Youtube', id: 'bbbbbbbbbbb', url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', title: 'En direct', live_status: 'is_live', uploader: 'Radio' },
      { id: 'trop-court' },
      null,
    ],
  })!;
  assert.deepEqual(found.map((f) => [f.id, f.title, f.duration, f.channel, f.unavailable]), [
    ['aaaaaaaaaaa', 'Néon', 201, 'Chaîne A', undefined],
    ['bbbbbbbbbbb', 'En direct', undefined, 'Radio', 'live'],
  ]);
  assert.equal(found[0]!.url, 'https://www.youtube.com/watch?v=aaaaaaaaaaa');
  assert.equal(parseSearchTracks({ title: 'pas une liste' }), undefined);
});

test('recherche de playlists : adresses à list=, compte et miniature, que l’import sait lire', () => {
  const found = parseSearchLists({
    entries: [
      {
        ie_key: 'YoutubeTab',
        url: 'https://www.youtube.com/playlist?list=PLexempleRecherche01',
        title: 'Nuit synthwave',
        playlist_count: 42,
        channel: 'Chaîne B',
        thumbnails: [{ url: 'https://i.ytimg.com/vi/ccccccccccc/hqdefault.jpg?sqp=x' }],
      },
      { ie_key: 'YoutubeTab', url: 'https://www.youtube.com/watch?v=ddddddddddd&list=RDddddddddddd', title: 'Mix' },
      { ie_key: 'YoutubeTab', url: 'https://www.youtube.com/channel/UCxxxxxxxxx', title: 'Une chaîne' },
      { ie_key: 'Youtube', url: 'https://www.youtube.com/watch?v=eeeeeeeeeee', title: 'Une vidéo' },
      { url: 'pas une adresse' },
      { ie_key: 'YoutubeTab', url: 'https://www.youtube.com/playlist?list=PLexempleRecherche01', title: 'Doublon' },
    ],
  })!;
  assert.deepEqual(found.map((f) => [f.list, f.title, f.count, f.channel, f.thumbId]), [
    ['PLexempleRecherche01', 'Nuit synthwave', 42, 'Chaîne B', 'ccccccccccc'],
    ['RDddddddddddd', 'Mix', undefined, undefined, undefined],
  ]);
  for (const f of found) assert.ok(!('refused' in parsePlaylistLink(f.url)), f.url);
});

test('recherche : un échec de yt-dlp est dit en clair, une recherche vide n’est pas un échec', () => {
  const failed = readSearch('tracks', '', ['ERROR: Unable to download webpage: getaddrinfo ENOTFOUND']);
  assert.deepEqual(failed, { ok: false, reason: 'réseau injoignable' });
  assert.deepEqual(readSearch('lists', '{"entries":[]}', []), { ok: true, found: [] });
  assert.equal(readSearch('lists', '{"entries":[]}', ['ERROR: [youtube] Sign in to confirm you’re not a bot']).ok, false);
  assert.equal(readSearch('tracks', 'null', []).ok, false);
});
