// La demande de veille du train (scripts/veille-train.mjs) : prise à l'entrée au travail, rendue au repos, jamais pour l'écran,
// sans effet hors Windows, jamais une erreur. Le passage par le train lui-même : train-veille.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED, ETAT_RENDU, ETAT_TENU, appelWindows, creerVeille } from './veille-train.mjs';

/** Un appel Windows simulé : note les états demandés, rend l'état précédent (jamais 0 : Windows a accepté). */
function appelSimule(refus) {
  const appels = [];
  const appel = (drapeaux) => {
    if (refus) throw new Error(refus);
    appels.push(drapeaux);
    return ES_CONTINUOUS;
  };
  return { appel, appels };
}

test('veille : la prise demande le système éveillé, sans l\'écran, et le rendu efface la demande', () => {
  const { appel, appels } = appelSimule();
  const dit = [];
  const veille = creerVeille({ plateforme: 'win32', appel, say: (t) => dit.push(t) });
  assert.equal(veille.tenue, false, 'rien de demandé avant le travail');

  assert.equal(veille.prendre(), true);
  assert.equal(veille.tenue, true);
  assert.deepEqual(appels, [ETAT_TENU]);
  assert.ok((ETAT_TENU & ES_CONTINUOUS) !== 0 && (ETAT_TENU & ES_SYSTEM_REQUIRED) !== 0, 'continue, système requis');
  assert.equal(ETAT_TENU & ES_DISPLAY_REQUIRED, 0, 'jamais l\'écran : il reste libre de s\'éteindre');
  assert.equal(dit.length, 1);
  assert.match(dit[0], /^Veille : le PC reste éveillé/);

  assert.equal(veille.rendre(), true);
  assert.equal(veille.tenue, false);
  assert.deepEqual(appels, [ETAT_TENU, ETAT_RENDU]);
  assert.equal(ETAT_RENDU, ES_CONTINUOUS, 'ES_CONTINUOUS seul : la demande du fil est effacée');
  assert.equal(dit.length, 2);
  assert.match(dit[1], /^Veille : demande rendue/);
});

test('veille : prendre deux fois ne demande qu\'une fois, rendre sans avoir pris ne demande rien', () => {
  const { appel, appels } = appelSimule();
  const veille = creerVeille({ plateforme: 'win32', appel });
  assert.equal(veille.rendre(), false);
  assert.deepEqual(appels, []);
  veille.prendre();
  veille.prendre();
  assert.deepEqual(appels, [ETAT_TENU]);
  veille.rendre();
  veille.rendre();
  assert.deepEqual(appels, [ETAT_TENU, ETAT_RENDU]);
});

test('veille : hors Windows, rien n\'est demandé ni dit', () => {
  for (const plateforme of ['linux', 'darwin']) {
    const { appel, appels } = appelSimule();
    const dit = [];
    const veille = creerVeille({ plateforme, appel, say: (t) => dit.push(t) });
    assert.equal(veille.prendre(), false);
    assert.equal(veille.tenue, false);
    assert.equal(veille.rendre(), false);
    assert.deepEqual(appels, [], plateforme);
    assert.deepEqual(dit, [], plateforme);
  }
});

test('veille : une demande refusée par Windows ou un appel qui jette ne casse pas le train, et le journal le dit', () => {
  for (const [nom, appel] of [['jette', appelSimule('koffi absent').appel], ['refuse', () => 0]]) {
    const dit = [];
    const veille = creerVeille({ plateforme: 'win32', appel, say: (t) => dit.push(t) });
    assert.equal(veille.prendre(), false, nom);
    assert.equal(veille.tenue, false, nom);
    assert.equal(dit.length, 1, nom);
    assert.match(dit[0], /^Veille : demande impossible \(.+\) ; le PC peut se mettre en veille/, nom);
    assert.equal(veille.rendre(), false, nom);
    assert.equal(dit.length, 1, 'rien à rendre : rien de plus au journal');
  }
});

test('veille : un rendu qui jette ne se propage pas, la demande est tenue pour rendue', () => {
  let n = 0;
  const veille = creerVeille({
    plateforme: 'win32',
    appel: () => {
      if (++n > 1) throw new Error('boum');
      return ES_CONTINUOUS;
    },
  });
  veille.prendre();
  assert.doesNotThrow(() => veille.rendre());
  assert.equal(veille.tenue, false);
});

test('veille : sur Windows, la vraie demande est tenue par le fil, puis rendue (SetThreadExecutionState lu en retour)', { skip: process.platform !== 'win32' }, () => {
  const reel = appelWindows();
  const veille = creerVeille({ plateforme: 'win32', appel: reel });
  try {
    assert.equal(veille.prendre(), true, 'Windows accepte la demande');
    // Redemander le même état rend l'état précédent du fil : celui que la veille vient de prendre.
    const pendant = reel(ETAT_TENU);
    assert.ok((pendant & ES_SYSTEM_REQUIRED) !== 0, `le système est demandé pendant le travail (état ${pendant.toString(16)})`);
    assert.equal(pendant & ES_DISPLAY_REQUIRED, 0, 'l\'écran n\'est pas demandé');
  } finally {
    veille.rendre();
  }
  // Après le rendu, effacer encore une fois rend l'état précédent : plus de système demandé.
  const apres = reel(ETAT_RENDU);
  assert.equal(apres & ES_SYSTEM_REQUIRED, 0, `plus rien n'est demandé après le repos (état ${apres.toString(16)})`);
});
