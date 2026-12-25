// <DMD> écrit dans un .directb2s (VPX 10.9) : seul l'élément <Displays><DMD .../> compte, pas les balises d'origine (brentgl #29).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasDmdTag } from '../b2simage';

const buf = (s: string): Buffer => Buffer.from(s, 'utf8');

test('un <DMD .../> ou <DMD> est trouvé', async () => {
  assert.equal(await hasDmdTag([buf('<DMDS><Displays><DMD Target="ScoreView" X="1"/></Displays>')]), true);
  assert.equal(await hasDmdTag([buf('<Displays><DMD>\n</DMD></Displays>')]), true);
});

test('les balises d\'origine ne comptent pas', async () => {
  assert.equal(await hasDmdTag([buf('<DMDType Value="1"/><DMDDefaultLocationX Value="3"/><Bulb Parent="DMD"/>')]), false);
});

test('une balise coupée entre deux morceaux est trouvée', async () => {
  assert.equal(await hasDmdTag([buf('abc<DM'), buf('D X="1"/>')]), true);
  assert.equal(await hasDmdTag([buf('abc<DMD'), buf(' X="1"/>')]), true);
  assert.equal(await hasDmdTag([buf('abc<DMD'), buf('Type X="1"/>')]), false);
});
