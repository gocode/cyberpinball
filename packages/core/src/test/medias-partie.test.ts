// Médias en partie : une ligne par règle et par table connue (medias-partie.ts), et les principes vérifiés sur toutes les
// combinaisons de faits. Cas d'origine : double DMD de Back to the Future (13/12/2026), FullDMD éteint par une place
// enregistrée, pack éteint par Priority.PUP = 0 (brentgl #22), score en double sur le fond (brentgl #21), Stargate.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IniDocument } from '../ini';
import { decideDisplays, emptyCutoutLine, firstShown, legacyDisplayChoices, iniWithDisplayKeys, vpxDisplaySettings, type DisplayPlan, type DisplayChoices, type DisplayFacts } from '../medias-partie';

type Over = { [K in keyof DisplayFacts]?: NonNullable<DisplayFacts[K]> extends object ? Partial<NonNullable<DisplayFacts[K]>> : DisplayFacts[K] };

function facts(over: Over = {}): DisplayFacts {
  return {
    cabinet: { dmd: 'fulldmd', topper: false, ...over.cabinet },
    drawsDmd: over.drawsDmd ?? true,
    ...(over.stern && { stern: true }),
    ...(over.b2s && { b2s: { fullDmd: false, fullDmdScore: false, backglassScore: false, ...over.b2s } }),
    ...(over.pack && { pack: { backglass: true, dmd: false, topper: false, playfield: [], writesScore: false, ...over.pack } }),
    media: { backglass: true, fullDmd: true, fullDmdFrame: false, topper: false, ...over.media },
    pluginCapable: over.pluginCapable ?? true,
  };
}

const ids = (plan: DisplayPlan, screen: keyof DisplayPlan): string[] => plan[screen].elements.map((e) => `${e.id}${e.visible ? '' : '(masqué)'}`);

/** Valeurs de VPinballX.ini écrites par vpxSettingsFor et vpxPluginDefaults sur une borne à FullDMD. */
const GLOBALS: Record<string, Record<string, string>> = {
  Backglass: { 'Priority.PUP': '100', 'Priority.B2S': '50' },
  ScoreView: { 'Priority.PUP': '100', 'Priority.B2S': '50', 'Priority.ScoreView': '10', 'Priority.Nixie': '10' },
  Topper: { 'Priority.PUP': '100' },
  'Plugin.B2S': { ScoreViewDMDOverlay: '1' },
};
const globals = (section: string, key: string): string | undefined => GLOBALS[section]?.[key];

test('D1 : Back to the Future, le FullDMD du .directb2s à afficheurs passe devant le pack, sans incrustation', () => {
  const f = facts({ b2s: { fullDmd: true, fullDmdScore: true }, pack: { dmd: true, writesScore: false } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D1');
  assert.deepEqual(ids(plan, 'dmd'), ['b2s', 'pup', 'points', 'fond']);
  const s = vpxDisplaySettings(plan, f);
  assert.deepEqual(s.keys.ScoreView, { 'Priority.B2S': '100', 'Priority.PUP': '-1', 'Priority.CyberPinballDmd.Pup': '50', 'Priority.ScoreView': '10', 'Priority.Nixie': '10' });
  assert.equal(s.keys['Plugin.B2S']!.ScoreViewDMDOverlay, '0');
  // Le pack garde le fronton.
  assert.equal(firstShown(plan.backglass)?.id, 'pup');
});

test('D2a : un pack qui écrit le score garde la fenêtre du DMD, seul', () => {
  const f = facts({ b2s: { fullDmd: true }, pack: { dmd: true, writesScore: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D2a');
  assert.deepEqual(ids(plan, 'dmd'), ['pup', 'b2s', 'points', 'fond']);
  assert.equal(vpxDisplaySettings(plan, f).plugin, 'pack');
});

test('D2b : Aerosmith et Elvira (brentgl #22), le pack sans score garde la fenêtre et le score va dans un rectangle', () => {
  const f = facts({ b2s: { fullDmd: true }, pack: { dmd: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D2b');
  assert.equal(firstShown(plan.dmd)?.id, 'pup');
  assert.equal(firstShown(plan.dmd)?.options.scoreRect, true);
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.plugin, 'both');
  assert.equal(s.keys.ScoreView!['Priority.PUP'], '-1');
  assert.equal(s.keys.ScoreView!['Priority.CyberPinballDmd.Pup'], '100');
});

test('Grille du fronton en mode DMD : Gardiens de la Galaxie (PinCab 22/12/2026), le FullDMD du pack laisse la bande au DMD', () => {
  // La bande de la grille est un DMD : ni le fond FullDMD, ni l'écran FullDMD du pack (le fond doré en hexagones).
  const f = facts({ cabinet: { dmd: 'dmd41', grille: true }, pack: { dmd: true, dmdFull: true, writesScore: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D6');
  assert.deepEqual(ids(plan, 'dmd'), ['pup(masqué)', 'points']);
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.plugin, 'score');
  assert.equal(s.keys.ScoreView!['Priority.PUP'], '-1');
  // Le fronton garde le pack.
  assert.equal(firstShown(plan.backglass)?.id, 'pup');
  // Le joueur peut le remettre (réglage du score : PuP-Pack seul).
  const back = decideDisplays(f, { dmd: { order: ['pup'], shown: ['pup'] } });
  assert.equal(firstShown(back.dmd)?.id, 'pup');
  // Un pack qui dessine un vrai DMD (écran 1) garde la bande ; sans la grille, rien ne change.
  assert.equal(firstShown(decideDisplays(facts({ cabinet: { dmd: 'dmd41', grille: true }, pack: { dmd: true, dmdFull: false } })).dmd)?.id, 'pup');
  assert.equal(firstShown(decideDisplays(facts({ cabinet: { dmd: 'dmd41' }, pack: { dmd: true, dmdFull: true } })).dmd)?.id, 'pup');
});

test('S1 : table UnSpike, le jeu Stern a sa fenêtre ; la fenêtre vide du DMD de VPX est rangée (bandes noires, PinCab 22/12/2026)', () => {
  // Les Gardiens de la Galaxie en UnSpike sur la bande de la Grille : l'image 16:9 du jeu Stern au centre, le panneau autour.
  const f = facts({ cabinet: { dmd: 'dmd41', grille: true }, stern: true, pack: { dmd: true, dmdFull: true, writesScore: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'S1');
  assert.deepEqual(ids(plan, 'dmd'), ['pup(masqué)', 'points(masqué)']);
  assert.equal(vpxDisplaySettings(plan, f).parkDmd, true);
  // Sur un écran FullDMD : le fond de Cyber Pinball reste derrière la fenêtre du jeu Stern, jamais de noir.
  const full = facts({ stern: true });
  const fullPlan = decideDisplays(full);
  assert.equal(firstShown(fullPlan.dmd)?.id, 'fond');
  assert.equal(firstShown(decideDisplays(facts({ stern: true, media: { fullDmd: false } })).dmd), undefined);
  // Une table qui n'est pas UnSpike garde ses points.
  assert.equal(firstShown(decideDisplays(facts({ cabinet: { dmd: 'dmd41', grille: true } })).dmd)?.id, 'points');
});

test('D2 sans le plugin : le pack garde la fenêtre (jamais Priority.PUP = 0 qui l éteindrait)', () => {
  const f = facts({ pack: { dmd: true }, pluginCapable: false });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D2a');
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.plugin, undefined);
  assert.equal(s.keys.ScoreView!['Priority.PUP'], '100');
});

test('D3 : score sur le fond du .directb2s (brentgl #21), pas de points, le média FullDMD remplit la fenêtre', () => {
  const f = facts({ b2s: { backglassScore: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D3');
  assert.deepEqual(ids(plan, 'dmd'), ['points(masqué)', 'fond']);
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.parkDmd, true);
  assert.equal(s.keys.ScoreView!['Priority.ScoreView'], '-1');
});

test('P6 : le masquage automatique ne touche jamais une fenêtre où dessine un pack', () => {
  const plan = decideDisplays(facts({ b2s: { backglassScore: true }, pack: { dmd: true } }));
  assert.notEqual(plan.dmd.rule, 'D3');
  assert.equal(firstShown(plan.dmd)?.id, 'pup');
});

test('D4 : FullDMD du .directb2s sans afficheurs, les points y sont incrustés', () => {
  const f = facts({ b2s: { fullDmd: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D4');
  assert.equal(vpxDisplaySettings(plan, f).keys['Plugin.B2S']!.ScoreViewDMDOverlay, '1');
});

test('VPX 10.9 (brentgl #29) : le .directb2s ne reçoit plus les points, son image FullDMD est masquée et les points vont dans le cadre du média', () => {
  const f = { ...facts({ b2s: { fullDmd: true }, media: { fullDmdFrame: true } }), b2sOverlay: false };
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D5');
  assert.deepEqual(ids(plan, 'dmd'), ['b2s(masqué)', 'points', 'fond']);
  assert.equal(firstShown(plan.dmd)?.id, 'points');
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.dressing, true);
  assert.equal(s.keys.ScoreView!['Priority.B2S'], '-1');
  assert.equal(s.keys['Plugin.B2S']!.ScoreViewDMDOverlay, undefined);
  assert.equal(emptyCutoutLine(f, plan), undefined);
});

test('VPX 10.9 : sans cadre dans le média FullDMD, rien ne change (D4) et la découpe possiblement vide est dite au journal', () => {
  for (const media of [{ fullDmd: false }, { fullDmd: true, fullDmdFrame: false }]) {
    const f = { ...facts({ b2s: { fullDmd: true }, media }), b2sOverlay: false };
    const plan = decideDisplays(f);
    assert.equal(plan.dmd.rule, 'D4');
    assert.equal(firstShown(plan.dmd)?.id, 'b2s');
    assert.match(emptyCutoutLine(f, plan) ?? '', /découpe du DMD vide/);
  }
});

test('VPX 10.9 : un .directb2s qui porte son propre <DMD> garde la fenêtre comme avant, même avec un cadre', () => {
  const f = { ...facts({ b2s: { fullDmd: true, ownDmd: true }, media: { fullDmdFrame: true } }), b2sOverlay: false };
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D4');
  assert.deepEqual(ids(plan, 'dmd'), ['b2s', 'points', 'fond']);
  assert.equal(emptyCutoutLine(f, plan), undefined);
  assert.equal(vpxDisplaySettings(plan, f).dressing, false);
});

test('VPX 10.8.1, tables sans .directb2s FullDMD : décision identique avec ou sans b2sOverlay', () => {
  const cases = [facts(), facts({ media: { fullDmdFrame: true } }), facts({ b2s: { fullDmd: true } }), facts({ b2s: { fullDmd: true }, media: { fullDmdFrame: true } }), facts({ pack: { dmd: true } }), facts({ cabinet: { dmd: 'dmd41' } })];
  for (const f of cases) {
    const legacy = decideDisplays({ ...f, b2sOverlay: true });
    assert.deepEqual(decideDisplays(f), legacy);
    if (!f.b2s?.fullDmd) assert.deepEqual(decideDisplays({ ...f, b2sOverlay: false }), legacy, 'sans .directb2s FullDMD, 10.9 ne change rien');
  }
});

test('VPX 10.9 : le FullDMD du .directb2s dont les afficheurs portent le score reste seul (D1)', () => {
  const f = { ...facts({ b2s: { fullDmd: true, fullDmdScore: true } }), b2sOverlay: false };
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D1');
  assert.equal(emptyCutoutLine(f, plan), undefined);
});

test('VPX 10.9 : le joueur qui montre l image du .directb2s lui-même, la découpe vide est dite au journal', () => {
  const f = { ...facts({ b2s: { fullDmd: true }, media: { fullDmdFrame: true } }), b2sOverlay: false };
  const plan = decideDisplays(f, { dmd: { order: ['b2s'], shown: ['b2s'] } });
  assert.equal(firstShown(plan.dmd)?.id, 'b2s');
  assert.match(emptyCutoutLine(f, plan) ?? '', /découpe du DMD vide/);
});

test('VPX 10.8.1 : l incrustation reste (D4) et la découpe n est pas vide', () => {
  const f = { ...facts({ b2s: { fullDmd: true } }), b2sOverlay: true };
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D4');
  assert.equal(emptyCutoutLine(f, plan), undefined);
});

test('D5 : Star Wars, les points posés dans le cadre du média FullDMD', () => {
  const f = facts({ media: { fullDmdFrame: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D5');
  assert.equal(vpxDisplaySettings(plan, f).dressing, true);
});

test('D6 : sinon les points ; aucune clé à écrire, tout vaut le réglage général', () => {
  const f = facts();
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D6');
  assert.equal(iniWithDisplayKeys('', vpxDisplaySettings(plan, f), globals), undefined);
});

test('Bande 4:1 : jamais l image FullDMD du .directb2s, ni d habillage', () => {
  const f = facts({ cabinet: { dmd: 'dmd41' }, b2s: { fullDmd: true, fullDmdScore: true }, media: { fullDmdFrame: true } });
  const plan = decideDisplays(f);
  assert.equal(plan.dmd.rule, 'D6');
  assert.deepEqual(ids(plan, 'dmd'), ['points']);
});

test('Pas d écran DMD : les points incrustés dans le fronton du .directb2s', () => {
  const f = facts({ cabinet: { dmd: 'none' }, b2s: {} });
  const plan = decideDisplays(f);
  assert.deepEqual(plan.dmd.elements, []);
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.keys['Plugin.B2S']!.BackglassDMDOverlay, '1');
  assert.equal(s.parkDmd, false);
});

test('Fronton, topper, plateau : pack, puis .directb2s, puis le média de la table', () => {
  const f = facts({ cabinet: { topper: true }, b2s: {}, pack: { topper: true, playfield: [6, 7] }, media: { topper: true } });
  const plan = decideDisplays(f);
  assert.deepEqual(ids(plan, 'backglass'), ['pup', 'b2s', 'fond']);
  assert.deepEqual(ids(plan, 'topper'), ['pup', 'fond']);
  assert.deepEqual(ids(plan, 'playfield'), ['pupscreen6', 'pupscreen7']);
  assert.equal(decideDisplays(facts({ b2s: {} })).backglass.rule, 'F2');
  assert.equal(decideDisplays(facts()).backglass.rule, 'F3');
});

test('Choix du joueur : DMD masqué avec un pack dans la fenêtre, son choix l emporte (P6)', () => {
  const f = facts({ pack: { dmd: true } });
  const plan = decideDisplays(f, { dmd: { hidden: ['pup', 'points'] } });
  assert.deepEqual(ids(plan, 'dmd'), ['pup(masqué)', 'points(masqué)', 'fond']);
  assert.equal(plan.dmd.elements[0]!.reason, 'joueur');
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.plugin, 'score');
  assert.equal(s.parkDmd, true);
});

test('Choix du joueur : réordonner, le fond reste derrière ; options', () => {
  const f = facts({ b2s: { fullDmd: true, fullDmdScore: true }, pack: { dmd: true } });
  const choices: DisplayChoices = { dmd: { order: ['fond', 'pup'], options: { pup: { scoreRect: true } } } };
  const plan = decideDisplays(f, choices);
  assert.deepEqual(ids(plan, 'dmd'), ['pup', 'b2s', 'points', 'fond']);
  assert.equal(plan.dmd.elements[0]!.reason, 'joueur');
  const s = vpxDisplaySettings(plan, f);
  assert.equal(s.plugin, 'both');
  assert.equal(s.keys.ScoreView!['Priority.CyberPinballDmd.Pup'], '100');
  assert.equal(s.keys.ScoreView!['Priority.B2S'], '50');
  // Un élément que la table n'a pas est ignoré.
  assert.deepEqual(ids(decideDisplays(facts(), { dmd: { order: ['pup'], hidden: ['b2s'] } }), 'dmd'), ['points', 'fond']);
});

test('Stargate : une ligne Priority.PUP = 0 sans trace est recalculée, les autres clés du joueur restent (P1, P2)', () => {
  const ini = ['[ScoreView]', 'Priority.PUP = 0', 'ScoreViewWndX = 12', '', '[TableOverride]', 'Difficulty = 50', ''].join('\r\n');
  const f = facts({ pack: { dmd: true, writesScore: true }, pluginCapable: false });
  const next = iniWithDisplayKeys(ini, vpxDisplaySettings(decideDisplays(f), f), globals);
  assert.ok(next !== undefined);
  const doc = IniDocument.parse(next);
  assert.equal(doc.get('ScoreView', 'Priority.PUP'), undefined);
  assert.equal(doc.get('ScoreView', 'ScoreViewWndX'), '12');
  assert.equal(doc.get('TableOverride', 'Difficulty'), '50');
});

test('Back to the Future : incrustation à 0 posée, retirée quand le .directb2s ne porte plus le score ; .ini vidé', () => {
  const bttf = facts({ b2s: { fullDmd: true, fullDmdScore: true } });
  const ini = iniWithDisplayKeys('', vpxDisplaySettings(decideDisplays(bttf), bttf), globals)!;
  const doc = IniDocument.parse(ini);
  assert.equal(doc.get('Plugin.B2S', 'ScoreViewDMDOverlay'), '0');
  assert.equal(doc.get('ScoreView', 'Priority.B2S'), undefined); // B2S 50 passe déjà devant ScoreView 10 : rien à écrire.
  const plain = facts({ b2s: { fullDmd: true } });
  assert.equal(iniWithDisplayKeys(ini, vpxDisplaySettings(decideDisplays(plain), plain), globals), '');
  // Deuxième passage : rien ne change (la décision est stable).
  assert.equal(iniWithDisplayKeys(ini, vpxDisplaySettings(decideDisplays(bttf), bttf), globals), undefined);
});

/** Toutes les combinaisons de faits qui comptent pour le DMD. */
function* everyFacts(): Generator<DisplayFacts> {
  const bools = [false, true];
  for (const dmd of ['fulldmd', 'dmd41', 'none'] as const)
    for (const drawsDmd of bools)
     for (const stern of bools)
      for (const b2s of [undefined, ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({ fullDmd: Boolean(n & 1), fullDmdScore: Boolean(n & 2) && Boolean(n & 1), backglassScore: Boolean(n & 4) }))])
        for (const pack of [undefined, ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({ backglass: true, dmd: Boolean(n & 1), dmdFull: Boolean(n & 4), topper: false, playfield: [], writesScore: Boolean(n & 2) }))])
          for (const frame of bools)
            for (const pluginCapable of bools)
              for (const grille of dmd === 'dmd41' ? bools : [false])
                yield { cabinet: { dmd, topper: false, ...(grille && { grille }) }, drawsDmd, ...(stern && { stern }), ...(b2s && { b2s }), ...(pack && { pack }), media: { backglass: true, fullDmd: true, fullDmdFrame: frame, topper: false }, pluginCapable };
}

test('Principes sur toutes les combinaisons : jamais Priority.B2S = 0 (P5), score une seule fois (P3), écran rempli (P4), stable', () => {
  let n = 0;
  for (const f of everyFacts()) {
    n++;
    const plan = decideDisplays(f);
    const s = vpxDisplaySettings(plan, f);
    const label = JSON.stringify(f);
    // P5 : aucune décision automatique n'éteint le .directb2s par une priorité à 0.
    for (const section of Object.values(s.keys)) assert.notEqual(section['Priority.B2S'], '0', label);
    // P3 : un FullDMD à afficheurs devant n'a jamais les points incrustés.
    const first = firstShown(plan.dmd);
    if (first?.id === 'b2s' && f.b2s?.fullDmdScore) assert.equal(first.options.overlay, false, label);
    // P4 : sans choix du joueur, la fenêtre du DMD n'est rangée que si le fond du .directb2s porte le score.
    // S1 : la fenêtre du jeu Stern couvre l'écran du DMD, celle de VPX est vide.
    if (s.parkDmd) assert.ok(plan.dmd.rule === 'D3' || plan.dmd.rule === 'S1', label);
    // Seule D3 masque un élément d'office, et la bande de la Grille l'écran FullDMD d'un pack.
    const outOfBand = Boolean(f.cabinet.grille && f.pack?.dmd && f.pack.dmdFull);
    if (plan.dmd.rule !== 'D3' && plan.dmd.rule !== 'S1') assert.ok(plan.dmd.elements.every((e) => e.visible || (outOfBand && e.id === 'pup')), label);
    // Table UnSpike : ni les points ni le pack devant le jeu Stern.
    if (f.stern) assert.ok(plan.dmd.elements.every((e) => !e.visible || (e.id !== 'points' && e.id !== 'pup')), label);
    // La bande de la Grille ne montre jamais l'écran FullDMD d'un pack.
    if (outOfBand) assert.notEqual(firstShown(plan.dmd)?.id, 'pup', label);
    // Appliquer deux fois ne change rien.
    const once = iniWithDisplayKeys('', s, globals) ?? '';
    assert.equal(iniWithDisplayKeys(once, s, globals), undefined, label);
  }
  assert.ok(n > 500);
});

test('Choix d avant repris : réglage du score, DMD masqué par le joueur ; masquage de Cyber Pinball oublié (D3 le refait)', () => {
  const pack = facts({ pack: { dmd: true } });
  // Lebowski : « PuP-Pack seul ».
  const lebowski = decideDisplays(pack, legacyDisplayChoices({ CyberPinball: { dmdScore: 'pack' } }, undefined, 'borne'));
  assert.equal(firstShown(lebowski.dmd)?.id, 'pup');
  assert.equal(firstShown(lebowski.dmd)?.options.scoreRect, false);
  assert.equal(firstShown(lebowski.dmd)?.reason, 'joueur');
  // « Score seul » : le pack laisse la fenêtre.
  assert.equal(firstShown(decideDisplays(pack, legacyDisplayChoices({ CyberPinball: { dmdScore: 'score' } }, undefined, 'borne')).dmd)?.id, 'points');
  // Masqué par le joueur, pack compris (P6).
  const hidden = decideDisplays(pack, legacyDisplayChoices({}, { hidden: true, at: '2026-12-01' }, 'borne'));
  assert.equal(firstShown(hidden.dmd)?.id, 'fond');
  // Masqué par Cyber Pinball (même date que la trace) : pas un choix.
  assert.deepEqual(legacyDisplayChoices({ CyberPinball: { b2sDmdHide: { borne: '2026-12-10' } } }, { hidden: true, at: '2026-12-10' }, 'borne'), {});
  // Une place visible sur une table à score sur le fond : le joueur a remontré le DMD.
  const shown = decideDisplays(facts({ b2s: { backglassScore: true } }), legacyDisplayChoices({}, { hidden: false }, 'borne'));
  assert.equal(firstShown(shown.dmd)?.id, 'points');
  // L'outil l'emporte sur les réglages d'avant ; un fichier abîmé ne casse rien.
  const stored = legacyDisplayChoices({ CyberPinball: { dmdScore: 'pack', medias: { choix: { dmd: { hidden: ['pup', 'rien'], options: { pup: { scoreRect: 'oui' } } }, topper: 3 } } } }, undefined, 'borne');
  assert.deepEqual(stored, { dmd: { hidden: ['pup'], options: { pup: {} } } });
});
