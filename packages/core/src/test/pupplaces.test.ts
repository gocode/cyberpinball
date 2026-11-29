// « PuP-Pack actif » ne dit pas où le pack s'affiche (Champions League 2023, 29/11/2026) : un pack
// qui n'a que l'écran DMD laisse le fronton à la B2S, et le DMD réel n'est jamais alimenté par le
// plugin PUP. Ces tests fixent ce que la fiche affirme : les fenêtres lues dans screens.pup, la B2S
// laissée au fronton, et le DMD réel qui ne montre pas le pack.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { mergePupPlaces, pupPackPlaces, pupPlacesDetail, pupPlacesFor } from '../pupplaces';

const HEAD = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos\r\n';

function pack(root: string, name: string, lines: string[]): string {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'screens.pup'), HEAD + lines.join('\r\n') + '\r\n');
  return dir;
}

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pupplaces-'));
}

test('pack qui n\'a que l\'écran DMD : dessine sur le DMD, rien sur le fronton', () => {
  const root = tmp();
  try {
    const dir = pack(root, 'uefa_cl23', ['1,DMD,DMD,intro.mp4,1,ForceBack,,']);
    assert.deepEqual(pupPackPlaces(dir), { topper: false, backglass: false, dmd: true });
    const text = pupPlacesDetail(pupPackPlaces(dir), false)!;
    assert.match(text, /dessine sur : le DMD/);
    assert.match(text, /rien sur le fronton/);
    assert.doesNotMatch(text, /DMD réel/, 'sans DMD réel, rien à dire du DMD réel');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('fonction active : la fiche dit que l’écran DMD du pack est montré sur le DMD réel', () => {
  const root = tmp();
  try {
    const dir = pack(root, 'uefa_cl23', ['1,DMD,DMD,intro.mp4,1,ForceBack,,']);
    assert.match(pupPlacesDetail(pupPackPlaces(dir), true, true)!, /montré sur le DMD réel \(bêta\)/);
    assert.doesNotMatch(pupPlacesDetail(pupPackPlaces(dir), true, true)!, /pas envoyé/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('DMD réel allumé, fonction coupée : la fiche dit que le pack ne lui est pas envoyé', () => {
  const root = tmp();
  try {
    const dir = pack(root, 'uefa_cl23', ['1,DMD,DMD,intro.mp4,1,ForceBack,,']);
    assert.match(pupPlacesDetail(pupPackPlaces(dir), true)!, /pas envoyé au DMD réel/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('pack qui dessine le fronton : pas de « rien sur le fronton » ni de remarque DMD réel sans écran DMD', () => {
  const root = tmp();
  try {
    const dir = pack(root, 'pack_bg', ['2,Backglass,Backglass,attract.mp4,1,ForceBack,,']);
    const text = pupPlacesDetail(pupPackPlaces(dir), true)!;
    assert.match(text, /dessine sur : le fronton/);
    assert.doesNotMatch(text, /rien sur le fronton|DMD réel/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('plusieurs packs : réunion des fenêtres ; pack sans screens.pup : rien d\'affirmé', () => {
  const root = tmp();
  try {
    pack(root, 'a', ['0,Topper,Topper,t.mp4,1,ForceBack,,']);
    pack(root, 'b', ['1,DMD,DMD,d.mp4,1,ForceBack,,']);
    fs.mkdirSync(path.join(root, 'sans'), { recursive: true });
    assert.equal(pupPackPlaces(path.join(root, 'sans')), undefined);
    assert.deepEqual(mergePupPlaces([pupPackPlaces(path.join(root, 'a')), pupPackPlaces(path.join(root, 'b')), undefined]), { topper: true, backglass: false, dmd: true });
    assert.equal(mergePupPlaces([undefined]), undefined);
    assert.equal(pupPlacesFor(root, ['sans'], true), undefined);
    assert.equal(pupPlacesFor(undefined, ['a'], false), undefined);
    assert.match(pupPlacesFor(root, ['a', 'b'], false)!, /le topper et le DMD/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('pack aux écrans éteints : dit qu\'il ne dessine rien', () => {
  const root = tmp();
  try {
    const dir = pack(root, 'musique', ['4,Music,Music,m.mp3,1,MusicOnly,,']);
    assert.match(pupPlacesDetail(pupPackPlaces(dir), true)!, /ne dessine aucun écran/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
