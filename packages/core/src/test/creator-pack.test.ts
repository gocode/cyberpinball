// Catalogue des créateurs : le pack (300 roues, un fichier par table). Lire un dossier ou une archive, trouver les
// tables qui correspondent à chaque nom de fichier (liste de noms inventés mais réalistes, sur une base VPS inventée),
// déduire le lien de chaque fichier de l'adresse du dossier, vérifier le détail contre la fiche signée, contrôler
// quelques liens, ne retenir que les fichiers des tables du joueur, et chercher dans les noms de fichiers.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import type { CatalogIndex } from '../creator-catalog';
import { fitOf, rankTables, suggestionsFor } from '../creator-fit';
import {
  buildPackFiles,
  checkPackLinks,
  listedLink,
  matchPackFile,
  matchPackFiles,
  packDigest,
  packFilesFor,
  packLink,
  packStem,
  packSummary,
  parsePackList,
  partOfPackFile,
  readPackDetail,
  readPackSource,
  sampleOf,
  type PackDecision,
  type PackFile,
  type PackSourceFile,
} from '../creator-pack';
import { filterActive, workMatches } from '../creator-props';
import { searchCatalog, catalogSearchKey, searchWords, type PackHit } from '../creator-search';
import { PACK_FILES_MAX, PACK_SHEET_MAX, WORK_JSON_MAX, readWorkSheet, workFileCount, workKinds } from '../creator-work';
import { zipBuffers } from '../romzip';
import { createVpsDb, type VpsGame } from '../vps';

let n = 0;
const vpx = () => ({ id: `t${++n}`, tableFormat: 'VPX', authors: ['Auteur'], urls: [{ url: `https://exemple.test/${n}` }], updatedAt: n });
const game = (id: string, name: string, manufacturer: string, year: number): VpsGame => ({ id, name, manufacturer, year, type: 'SS', tableFiles: [vpx(), vpx()] });

// Des jeux réels (noms de machines), des fichiers inventés.
const GAMES: VpsGame[] = [
  game('mm', 'Medieval Madness', 'Williams', 1997),
  game('afm', 'Attack from Mars', 'Bally', 1995),
  game('taf', 'The Addams Family', 'Bally', 1992),
  game('tz', 'Twilight Zone', 'Bally', 1993),
  game('tom', 'Theatre of Magic', 'Bally', 1995),
  game('mb', 'Monster Bash', 'Williams', 1998),
  game('cv', 'Cirqus Voltaire', 'Bally', 1997),
  game('st79', 'Star Trek', 'Bally', 1979),
  game('st91', 'Star Trek', 'Data East', 1991),
  game('tng', 'Star Trek: The Next Generation', 'Williams', 1993),
  game('hs2', 'High Speed', 'Williams', 1986),
  game('hs2b', 'High Speed II: The Getaway', 'Williams', 1992),
  game('ij', 'Indiana Jones: The Pinball Adventure', 'Williams', 1993),
  game('elv', 'Elvira and the Party Monsters', 'Bally', 1989),
  game('fh', 'Fish Tales', 'Williams', 1992),
  game('tsp', "Tales of the Arabian Nights", 'Williams', 1996),
];
const DB = createVpsDb(GAMES);

/** Une liste de roues comme un créateur en range : espaces, parenthèses, accents, suffixes, pages, doublons. */
const WHEELS: [string, 'sur' | 'douteux' | 'aucun', string?][] = [
  ['Medieval Madness (Williams 1997).png', 'sur', 'mm'],
  ['Medieval Madness.png', 'sur', 'mm'],
  ['medieval_madness_wheel.png', 'sur', 'mm'],
  ['Attack from Mars (Wheel).png', 'sur', 'afm'],
  ['Attack From Mars (Bally 1995)_wheel.jpg', 'sur', 'afm'],
  ['The Addams Family (Bally 1992).png', 'sur', 'taf'],
  ['Addams Family, The.png', 'sur', 'taf'],
  ['Twilight Zone (Bally 1993) 2.png', 'sur', 'tz'],
  ['Twilight_Zone_02.png', 'sur', 'tz'],
  ['Theatre of Magic (Bally 1995).png', 'sur', 'tom'],
  ['Cirqus Voltaire - wheel.png', 'sur', 'cv'],
  ['Indiana Jones - The Pinball Adventure.png', 'sur', 'ij'],
  ['Elvira and the Party Monsters (Bally 1989).png', 'sur', 'elv'],
  ["Tales of the Arabian Nights (Williams 1996).png", 'sur', 'tsp'],
  // Ambigus : plusieurs jeux du même nom.
  ['Star Trek.png', 'douteux'],
  // Sans rapport avec la base.
  ['Banner of the Moon Squid.png', 'aucun'],
  ['zzz 9000.png', 'aucun'],
];

test('packStem : le nom du jeu sans extension, sans « (Wheel) » ni « _wheel », sans numéro de page', () => {
  assert.equal(packStem('Medieval Madness (Williams 1997).png'), 'Medieval Madness (Williams 1997)');
  assert.equal(packStem('Attack from Mars (Wheel).png'), 'Attack from Mars');
  assert.equal(packStem('medieval_madness_wheel.png'), 'medieval_madness');
  assert.equal(packStem('Wheel - Cirqus Voltaire.jpg'), 'Cirqus Voltaire');
  assert.equal(packStem('Theatre of Magic [Backglass].png'), 'Theatre of Magic');
  assert.equal(packStem('Tom.Tom.png'), 'Tom.Tom');
});

test('correspondances : les noms sûrs passent seuls, les ambigus et les inconnus sont montrés', () => {
  const wrong: string[] = [];
  for (const [nom, etat, id] of WHEELS) {
    const m = matchPackFile(DB, nom);
    if (m.etat !== etat) wrong.push(`${nom} : ${m.etat} (attendu ${etat}) ${JSON.stringify(m.propositions.map((p) => p.titre))}`);
    else if (id && m.jeux[0] !== id) wrong.push(`${nom} : jeu ${m.jeux[0]} (attendu ${id})`);
  }
  assert.deepEqual(wrong, []);
  // Un douteux propose les jeux possibles, sans en retenir d'office.
  const star = matchPackFile(DB, 'Star Trek.png');
  assert.deepEqual(star.jeux, []);
  assert.ok(['st79', 'st91'].every((id) => star.propositions.some((p) => p.id === id)), JSON.stringify(star.propositions));
  assert.match(star.propositions[0]!.titre, /Star Trek/);
  // Un fichier sans correspondance n'a rien à proposer.
  assert.deepEqual(matchPackFile(DB, 'Banner of the Moon Squid.png').propositions, []);
});

test('correspondances : un lot se traite sans figer, avec sa progression', async () => {
  const noms = Array.from({ length: 300 }, (_, i) => WHEELS[i % WHEELS.length]![0].replace(/(\.\w+)$/, ` ${i}$1`));
  const seen: number[] = [];
  const all = await matchPackFiles(DB, noms, (done) => seen.push(done));
  assert.equal(all.length, 300);
  assert.equal(seen.at(-1), 300);
  assert.ok(seen.length >= 30);
});

test('packLink : l’adresse du dossier et le nom encodé (espaces, accents, parenthèses, apostrophe)', () => {
  const base = 'https://roues.example.com/pack%20de%20roues/';
  assert.equal(packLink(base, 'Medieval Madness (Williams 1997).png'), 'https://roues.example.com/pack%20de%20roues/Medieval%20Madness%20%28Williams%201997%29.png');
  assert.equal(packLink(base, 'Théâtre d\'Elvira & Cie #2.png'), 'https://roues.example.com/pack%20de%20roues/Th%C3%A9%C3%A2tre%20d%27Elvira%20%26%20Cie%20%232.png');
  assert.equal(packLink('https://roues.example.com/dossier', 'a b.png'), 'https://roues.example.com/dossier/a%20b.png');
  // Le lien d'un nom encodé se relit comme le nom.
  assert.equal(decodeURIComponent(packLink(base, '100% flipper (ß).png')!.slice(base.length)), '100% flipper (ß).png');
  assert.equal(packLink(base, ''), undefined);
  assert.equal(packLink(base, 'x'.repeat(201)), undefined);
  assert.equal(packLink('http://non-chiffre.example.com/', 'a.png'), undefined);
});

test('liste « nom ; lien » : CSV, texte, virgules et point-virgules dans les noms, en-tête, lignes refusées', () => {
  const text = [
    `${String.fromCharCode(0xfeff)}nom;lien`,
    'Medieval Madness (Williams 1997).png;https://drive.example.com/file/d/AAA/view',
    '"Pinbot, the Game.png","https://drive.example.com/file/d/BBB/view"',
    'Tom; Jerry.png,https://drive.example.com/file/d/CCC/view',
    "Elvira\thttps://drive.example.com/file/d/DDD/view",
    'sous-dossier/Twilight Zone.png ; https://drive.example.com/file/d/EEE/view',
    '# un commentaire',
    '',
    'Sans lien.png',
    'Lien non chiffré.png;http://drive.example.com/x',
  ].join('\r\n');
  const { liens, refusees } = parsePackList(text);
  assert.equal(liens.get('Medieval Madness (Williams 1997).png'), 'https://drive.example.com/file/d/AAA/view');
  assert.equal(liens.get('Pinbot, the Game.png'), 'https://drive.example.com/file/d/BBB/view');
  assert.equal(liens.get('Tom; Jerry.png'), 'https://drive.example.com/file/d/CCC/view');
  assert.equal(liens.get('Elvira'), 'https://drive.example.com/file/d/DDD/view');
  assert.equal(liens.get('Twilight Zone.png'), 'https://drive.example.com/file/d/EEE/view');
  assert.equal(liens.size, 5);
  assert.deepEqual(refusees.map((r) => r.ligne), [9, 10]);
  // La casse et la forme des accents ne gênent pas la recherche d'un nom.
  assert.equal(listedLink(liens, 'MEDIEVAL MADNESS (WILLIAMS 1997).PNG'), 'https://drive.example.com/file/d/AAA/view');
  assert.equal(listedLink(new Map([[`Cafe${String.fromCharCode(0x301)}.png`, 'https://x.example.com/c']]), 'Caf\u00e9.png'), 'https://x.example.com/c');
});

const file = (nom: string, jeux: string[], more: Partial<PackFile> = {}, i = 0): PackFile => ({ nom, taille: 1000 + i, sha256: (i % 16).toString(16).repeat(64), jeux, ...more });

test('détail : l’empreinte de la fiche le fixe, une ligne changée ou un lien manquant le refuse', () => {
  const files = [file('b.png', ['mm', 'afm']), file('a (1).png', ['taf'], {}, 1), file('c.png', [], { url: 'https://drive.google.com/file/d/c/view' }, 2)];
  const base = 'https://roues.example.com/pack/';
  const { pack, texte } = packSummary(files, 'media-wheel', base);
  assert.equal(pack.nombre, 3);
  assert.equal(pack.empreinte, packDigest(texte));
  assert.deepEqual(pack.jeux, ['afm', 'mm', 'taf']);
  // Trié par nom, le même détail donne la même empreinte dans n'importe quel ordre.
  assert.equal(packSummary([...files].reverse(), 'media-wheel', base).pack.empreinte, pack.empreinte);
  const read = readPackDetail(texte, pack);
  assert.ok('detail' in read);
  assert.deepEqual(read.detail.fichiers.map((f) => f.nom), ['a (1).png', 'b.png', 'c.png']);
  // Un détail modifié ne passe pas, même d'un caractère.
  assert.deepEqual(readPackDetail(texte.replace('b.png', 'B.png'), pack), { problem: 'empreinte' });
  assert.deepEqual(readPackDetail(texte, { ...pack, nombre: 4 }), { problem: 'nombre' });
  assert.deepEqual(readPackDetail(texte, { ...pack, octets: pack.octets + 1 }), { problem: 'taille' });
  // Sans adresse de dossier, un fichier sans lien à lui n'a pas d'adresse.
  assert.deepEqual(readPackDetail(texte, { ...pack, base: undefined }), { problem: 'lien' });
  // Un nom interdit (programme) ou un doublon de casse ne passent pas, même avec une empreinte juste.
  const bad = packSummary([file('setup.exe', ['mm'])], 'media-wheel', base);
  assert.deepEqual(readPackDetail(bad.texte, bad.pack), { problem: 'fichier' });
  const twins = packSummary([file('a.png', ['mm']), file('A.PNG', ['mm'], {}, 1)], 'media-wheel', base);
  assert.deepEqual(readPackDetail(twins.texte, twins.pack), { problem: 'fichier' });
  // Le lien d'un fichier : le sien, ou celui du dossier.
  const [a, , c] = read.detail.fichiers;
  assert.equal(partOfPackFile(a!, pack)!.url, 'https://roues.example.com/pack/a%20%281%29.png');
  assert.equal(partOfPackFile(a!, pack)!.permission, 'telechargement');
  assert.equal(partOfPackFile(c!, pack)!.url, 'https://drive.google.com/file/d/c/view');
  assert.equal(partOfPackFile(c!, pack)!.permission, 'reference');
});

test('joueur : ne retenir que les fichiers des tables installées', () => {
  const files = [file('mm.png', ['mm', 'mmr']), file('afm.png', ['afm'], {}, 1), file('taf.png', ['taf'], {}, 2), file('seul.png', [], {}, 3)];
  const { pack, texte } = packSummary(files, 'media-wheel', 'https://roues.example.com/');
  const { detail } = readPackDetail(texte, pack) as { detail: { v: 1; fichiers: PackFile[] } };
  assert.deepEqual(packFilesFor(detail, ['afm', 'taf']).map((f) => f.nom), ['afm.png', 'taf.png']);
  assert.deepEqual(packFilesFor(detail, ['mmr']).map((f) => f.nom), ['mm.png']);
  assert.deepEqual(packFilesFor(detail, []), []);
  assert.deepEqual(packFilesFor(detail, ['inconnu']), []);
});

test('fiche : un pack n’a pas de partie ni de table, sa taille reste sous le plafond, mille fichiers au plus', () => {
  const sourceFiles = (count: number): PackFile[] => Array.from({ length: count }, (_, i) => file(`Un jeu de flipper numéro ${i} (Fabricant ${1980 + (i % 30)}).png`, i % 2 ? [`g${i}`, `h${i}`] : [`g${i}`], {}, i));
  const sheetOf = (count: number) => {
    const { pack } = packSummary(sourceFiles(count), 'media-wheel', 'https://roues.example.com/pack/');
    return { titre: 'Roues de tables', texte: 'Un pack de roues, une par table.', version: '1.0', parties: [], pack };
  };
  const sizes: Record<number, number> = {};
  for (const count of [300, PACK_FILES_MAX]) {
    const raw = sheetOf(count);
    sizes[count] = Buffer.byteLength(JSON.stringify(raw), 'utf8');
    const read = readWorkSheet(raw);
    assert.ok('sheet' in read, JSON.stringify(read));
    assert.equal(workFileCount(read.sheet), count);
    assert.deepEqual(workKinds(read.sheet), ['media-wheel']);
  }
  console.log(`taille de la fiche d'un pack (jeux distincts pour chaque fichier, cas le plus lourd) : 300 fichiers = ${sizes[300]} o, ${PACK_FILES_MAX} fichiers = ${sizes[PACK_FILES_MAX]} o (plafond ${PACK_SHEET_MAX} o, création simple ${WORK_JSON_MAX} o)`);
  assert.ok(sizes[300]! < WORK_JSON_MAX);
  assert.ok(sizes[PACK_FILES_MAX]! < PACK_SHEET_MAX);
  // Au-delà de mille fichiers, la fiche est refusée.
  const { pack } = packSummary(sourceFiles(PACK_FILES_MAX), 'media-wheel');
  assert.deepEqual(readWorkSheet({ titre: 'Trop', texte: '', version: '1', parties: [], pack: { ...pack, nombre: PACK_FILES_MAX + 1 } }), { problem: 'pack' });
  // Un pack de tables, une base qui n'est pas en https, une empreinte fausse : refusés.
  assert.deepEqual(readWorkSheet({ ...sheetOf(3), pack: { ...sheetOf(3).pack, sorte: 'table-vpx' } }), { problem: 'pack' });
  assert.deepEqual(readWorkSheet({ ...sheetOf(3), pack: { ...sheetOf(3).pack, base: 'http://roues.example.com/' } }), { problem: 'pack' });
  assert.deepEqual(readWorkSheet({ ...sheetOf(3), pack: { ...sheetOf(3).pack, empreinte: 'abc' } }), { problem: 'pack' });
  // Sans pack, une création sans fichier reste refusée ; sans table non plus.
  assert.deepEqual(readWorkSheet({ titre: 'Rien', texte: '', version: '1', parties: [] }), { problem: 'parties' });
  // La base se range avec son « / » final, sans requête.
  const read = readWorkSheet({ ...sheetOf(3), pack: { ...sheetOf(3).pack, base: 'https://roues.example.com/pack' } });
  assert.ok('sheet' in read && read.sheet.pack!.base === 'https://roues.example.com/pack/');
  assert.deepEqual(readWorkSheet({ ...sheetOf(3), pack: { ...sheetOf(3).pack, base: 'https://roues.example.com/pack?x=1' } }), { problem: 'pack' });
});

test('lire un dossier et une archive zip : nom, taille, empreinte ; programmes, doublons et noms refusés', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-pack-'));
  try {
    const root = path.join(dir, 'roues');
    fs.mkdirSync(path.join(root, 'bally'), { recursive: true });
    fs.writeFileSync(path.join(root, 'Medieval Madness (Williams 1997).png'), 'mm');
    fs.writeFileSync(path.join(root, 'bally', 'Attack from Mars.png'), 'afm');
    fs.writeFileSync(path.join(root, 'bally', 'Medieval Madness (Williams 1997).png'), 'doublon');
    fs.writeFileSync(path.join(root, 'setup.exe'), 'MZ programme');
    fs.writeFileSync(path.join(root, 'camouflé.png'), 'MZ programme déguisé');
    fs.writeFileSync(path.join(root, 'vide.png'), '');
    fs.writeFileSync(path.join(root, 'Thumbs.db'), 'x');
    const seen: number[] = [];
    const read = await readPackSource(root, { progress: (done) => seen.push(done) });
    assert.deepEqual(read.fichiers.map((f) => f.nom).sort(), ['Attack from Mars.png', 'Medieval Madness (Williams 1997).png']);
    assert.deepEqual(read.doublons, ['Medieval Madness (Williams 1997).png']);
    assert.deepEqual(read.refuses.map((r) => `${r.nom}:${r.why}`).sort(), ['camouflé.png:executable', 'setup.exe:executable', 'vide.png:vide']);
    const mm = read.fichiers.find((f) => f.nom.startsWith('Medieval'))!;
    assert.equal(mm.taille, 2);
    assert.equal(mm.sha256, createHash('sha256').update('mm').digest('hex'));
    assert.ok(seen.length >= 5 && seen.at(-1) === seen.length);

    const zip = path.join(dir, 'roues.zip');
    fs.writeFileSync(zip, zipBuffers([
      { name: 'roues/Twilight Zone (Bally 1993).png', data: Buffer.from('tz') },
      { name: 'roues/Monster Bash.png', data: Buffer.from('mb') },
      { name: 'roues/outil.exe', data: Buffer.from('MZ') },
    ]));
    const fromZip = await readPackSource(zip);
    assert.deepEqual(fromZip.fichiers.map((f) => `${f.nom}:${f.taille}`).sort(), ['Monster Bash.png:2', 'Twilight Zone (Bally 1993).png:2']);
    assert.deepEqual(fromZip.refuses.map((r) => r.nom), ['outil.exe']);
    assert.equal(fromZip.fichiers.find((f) => f.nom === 'Monster Bash.png')!.sha256, createHash('sha256').update('mb').digest('hex'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('décisions du créateur : un sûr passe seul, un douteux n’est gardé que s’il est choisi, le lien vient du dossier ou de la liste', async () => {
  const sources: PackSourceFile[] = WHEELS.map(([nom], i) => ({ nom, taille: 100 + i, sha256: (i % 10).toString().repeat(64) }));
  const matches = await matchPackFiles(DB, sources.map((s) => s.nom));
  const base = 'https://roues.example.com/pack/';
  const none = buildPackFiles(sources, matches, new Map(), { base });
  assert.equal(none.fichiers.length, 14);
  assert.deepEqual(none.ecartes.sort(), ['Banner of the Moon Squid.png', 'Star Trek.png', 'zzz 9000.png']);
  assert.deepEqual(none.sansLien, []);
  const decisions = new Map<string, PackDecision>([
    ['Star Trek.png', { jeux: ['st79', 'st91'] }],
    ['Banner of the Moon Squid.png', 'ecarter'],
    ['Cirqus Voltaire - wheel.png', 'ecarter'],
  ]);
  const chosen = buildPackFiles(sources, matches, decisions, { base });
  assert.equal(chosen.fichiers.length, 14);
  assert.deepEqual(chosen.fichiers.find((f) => f.nom === 'Star Trek.png')!.jeux, ['st79', 'st91']);
  assert.ok(!chosen.fichiers.some((f) => f.nom.startsWith('Cirqus')));
  // Sans dossier ni liste : aucun fichier n'a d'adresse ; une liste donne celle des fichiers qu'elle nomme.
  assert.equal(buildPackFiles(sources, matches, decisions, {}).fichiers.length, 0);
  const liens = new Map([['Star Trek.png', 'https://drive.example.com/st']]);
  const mixed = buildPackFiles(sources, matches, decisions, { liens });
  assert.deepEqual(mixed.fichiers.map((f) => f.nom), ['Star Trek.png']);
  assert.equal(mixed.sansLien.length, 13);
});

test('contrôle de quelques liens : un fichier absent, une taille qui change, un serveur muet ; Drive passe par le navigateur', async () => {
  const files = Array.from({ length: 40 }, (_, i) => file(`Roue ${i}.png`, ['mm'], {}, i));
  const base = 'https://roues.example.com/pack/';
  assert.equal(sampleOf(files).length, 5);
  assert.equal(sampleOf(files)[0], files[0]);
  assert.equal(sampleOf(files).at(-1), files.at(-1));
  assert.equal(sampleOf(files.slice(0, 3)).length, 3);
  const asked: string[] = [];
  const ok = await checkPackLinks(files, base, async (url) => {
    asked.push(url);
    return { status: 200, taille: files.find((f) => url.endsWith(`Roue%20${f.nom.match(/\d+/)![0]}.png`))!.taille };
  });
  assert.equal(ok.controles, 5);
  assert.deepEqual(ok.ecarts, []);
  assert.ok(asked.every((u) => u.startsWith(base) && u.includes('%20')));
  const bad = await checkPackLinks(files, base, async (url) => (url.endsWith('Roue%200.png') ? { status: 404 } : url.endsWith('Roue%2039.png') ? { status: 200, taille: 5 } : { status: 200 }));
  assert.deepEqual(bad.ecarts.map((e) => `${e.nom}:${e.why}`), ['Roue 0.png:absent', 'Roue 39.png:taille']);
  const down = await checkPackLinks(files, base, async () => {
    throw new Error('réseau');
  });
  assert.equal(down.ecarts.length, 5);
  assert.ok(down.ecarts.every((e) => e.why === 'erreur'));
  // Des liens Drive ne se contrôlent pas.
  const drive = files.map((f, i) => ({ ...f, url: `https://drive.google.com/file/d/${i}/view` }));
  const viaBrowser = await checkPackLinks(drive, undefined, async () => ({ status: 200 }));
  assert.deepEqual([viaBrowser.controles, viaBrowser.navigateur], [0, 40]);
});

// ---------- Côté joueur et recherche ----------

const packSheet = (id: string, titre: string, jeux: string[], more: object = {}) => {
  const { pack } = packSummary(jeux.map((j, i) => file(`${j}.png`, [j], {}, i)), 'media-wheel', 'https://roues.example.com/pack/');
  const read = readWorkSheet({ titre, texte: 'Une roue par table', version: '1.0', parties: [], pack, ...more });
  assert.ok('sheet' in read, JSON.stringify(read));
  return { id, titre, createur: 'c1', fiche: read.sheet };
};

test('va avec : un pack n’est proposé qu’aux tables dont il a une roue, jamais en « autre jeu »', () => {
  const work = packSheet('pk1', 'Roues Bally', ['afm', 'taf']);
  const mine = { title: 'Attack from Mars', vps: 'afm' };
  const other = { title: 'Twilight Zone', vps: 'tz' };
  assert.deepEqual(fitOf(work.fiche, mine), { level: 'version', rank: 0 });
  assert.equal(fitOf(work.fiche, other), undefined);
  assert.equal(fitOf(work.fiche, { title: 'Sans jeu VPS' }), undefined);
  assert.deepEqual(rankTables(work.fiche, [other, mine]).map((r) => r.table.title), ['Attack from Mars']);
  const index: CatalogIndex = { numero: 1, ouvert: true, createurs: [{ id: 'c1', nom: 'Un créateur' }], oeuvres: [work] };
  assert.deepEqual(suggestionsFor(index, mine, 'media').map((e) => [e.work.id, e.kinds]), [['pk1', ['media-wheel']]]);
  assert.deepEqual(suggestionsFor(index, other, 'media'), []);
  assert.deepEqual(suggestionsFor(index, mine, 'b2s'), []);
  assert.deepEqual(suggestionsFor(index, mine, 'table'), []);
});

test('filtres : un pack répond à sa catégorie et à ses jeux', () => {
  const { fiche } = packSheet('pk1', 'Roues Bally', ['afm', 'taf']);
  assert.ok(workMatches(fiche, { categorie: 'media-wheel' }));
  assert.ok(workMatches(fiche, { groupe: 'medias' }));
  assert.ok(!workMatches(fiche, { groupe: 'frontons' }));
  assert.ok(workMatches(fiche, { vps: 'afm' }));
  assert.ok(!workMatches(fiche, { vps: 'tz' }));
  assert.ok(!filterActive({}));
});

test('recherche : les noms de fichiers d’un pack, le titre, la description, le créateur, tout accent ou casse', () => {
  assert.equal(catalogSearchKey("Théâtre d'Elvira (Bally 1989)"), 'theatre d elvira bally 1989');
  assert.deepEqual(searchWords('  Medieval   MADNESS, é '), ['medieval', 'madness']);
  assert.deepEqual(searchWords('a b'), []);
  const wheels = packSheet('pk1', 'Roues Bally', ['afm', 'taf']);
  const read = readWorkSheet({ titre: 'Fronton Medieval Madness', texte: 'Un fronton animé, très fidèle.', version: '1', tables: [{ titre: 'Medieval Madness (Williams 1997)' }], parties: [{ sorte: 'b2s', nom: 'MM-fronton.directb2s', taille: 5, sha256: 'a'.repeat(64), url: 'https://f.example.com/a', permission: 'telechargement', apercus: ['https://f.example.com/a.png'] }] });
  assert.ok('sheet' in read);
  const solo = { id: 'o2', titre: 'Fronton Medieval Madness', createur: 'c2', fiche: read.sheet };
  const index: CatalogIndex = { numero: 1, ouvert: true, createurs: [{ id: 'c1', nom: 'Ève Martin' }, { id: 'c2', nom: 'Jo Dupont' }], oeuvres: [wheels, solo] };
  // Sans le service (hors ligne) : le titre, la description, la table, le nom du créateur, les fichiers de la fiche.
  assert.deepEqual(searchCatalog(index, 'medieval madness').map((r) => [r.work.id, r.via]), [['o2', 'titre']]);
  assert.deepEqual(searchCatalog(index, 'EVE').map((r) => [r.work.id, r.via]), [['pk1', 'createur']]);
  assert.deepEqual(searchCatalog(index, 'fidele animé').map((r) => [r.work.id, r.via]), [['o2', 'description']]);
  assert.deepEqual(searchCatalog(index, 'mm fronton').map((r) => r.work.id), ['o2']);
  assert.deepEqual(searchCatalog(index, 'medieval zzz'), []);
  assert.deepEqual(searchCatalog(index, ''), []);
  assert.deepEqual(searchCatalog(undefined, 'medieval'), []);
  // Avec ce que le service trouve dans les noms du pack : « Medieval Madness » trouve le pack qui en contient la roue.
  const hits: PackHit[] = [{ id: 'pk1', trouves: ['medieval', 'madness'], noms: ['Medieval Madness (Williams 1997).png'], nombre: 300 }];
  const found = searchCatalog(index, 'medieval madness', hits);
  assert.deepEqual(found.map((r) => [r.work.id, r.via]), [['o2', 'titre'], ['pk1', 'fichier']]);
  assert.deepEqual(found[1]!.fichiers, ['Medieval Madness (Williams 1997).png']);
  assert.equal(found[1]!.total, 2);
  // Un mot dans le titre et l'autre dans un nom de fichier : la création répond quand même.
  const mixed = searchCatalog(index, 'bally madness', [{ id: 'pk1', trouves: ['madness'], noms: ['Medieval Madness.png'], nombre: 300 }]);
  assert.deepEqual(mixed.map((r) => r.work.id), ['pk1']);
  // Un pack que le service n'a pas trouvé ne répond pas sur les noms qu'il ne connaît pas.
  assert.deepEqual(searchCatalog(index, 'medieval madness', []).map((r) => r.work.id), ['o2']);
});
