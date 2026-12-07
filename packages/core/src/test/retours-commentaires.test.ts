// Fil de réponses sous une proposition, côté service (packages/service-telephone/commentaires.mjs).
//
// Invariants fixés ici :
// - l'équipe et les joueurs écrivent à la suite, autant de fois qu'ils veulent (quota par borne) ;
// - un message de borne n'est accepté que signé, jamais rejoué ; aucune réponse ne rend une clé ;
// - la liste des propositions garde dans `reply` le dernier message visible de l'équipe (anciennes bornes) ;
// - masqué ou retiré, un message disparaît pour tous ; les mots d'un joueur ne se réécrivent pas ;
// - fusion et compte supprimé emportent la conversation ; l'ancienne réponse unique devient le premier message.

import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { memoryD1, SERVICE_DIR } from './fausse-d1';

const NOW = Date.UTC(2026, 11, 7, 12);

interface WorkerModule {
  default: { fetch(request: Request, env: unknown, ctx: unknown, now?: number): Promise<Response> };
  RETOURS_PREFIX: string;
  ADMIN_PREFIX: string;
  REPLY_MAX: number;
  COMMENTS_PER_DAY: number;
}
const loadWorker = () => import(pathToFileURL(path.join(SERVICE_DIR, 'worker.mjs')).href) as Promise<WorkerModule>;

function keys() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pk = Buffer.from(publicKey.export({ format: 'jwk' }).x as string, 'base64url').toString('hex');
  return { pk, sign: (text: string) => crypto.sign(null, Buffer.from(text, 'utf8'), privateKey).toString('base64') };
}
type Keys = ReturnType<typeof keys>;

interface Message {
  id: string;
  at: number;
  team?: boolean;
  author?: { name: string; country?: string };
  text: string;
  lang: string;
  translations?: Record<string, string>;
  mine?: boolean;
  hidden?: boolean;
}
interface Listed {
  id: string;
  reply?: string;
  comments?: number;
  waiting?: boolean;
  translations?: Record<string, { reply?: string }>;
}

async function service(options: { ai?: boolean } = {}) {
  const w = await loadWorker();
  const d1 = memoryD1();
  const admin = keys();
  const ai = { async run(_model: string, input: { text: string; target_lang: string }) { return { translated_text: `[${input.target_lang}] ${input.text}` }; } };
  const env = { RETOURS: d1, ADMIN_PUBLIC_KEY: admin.pk, ...(options.ai ? { AI: ai } : {}) };
  const state = { clock: NOW, seq: 0 };
  const call = (method: string, url: string, body?: string, headers: Record<string, string> = {}) =>
    w.default.fetch(new Request(new URL(url, 'https://t.cyberpinball.com'), { method, headers, ...(body === undefined ? {} : { body }) }), env, {}, state.clock);
  const signed = (k: Keys, fields: Record<string, unknown>) => {
    const b = JSON.stringify({ v: 1, pk: k.pk, t: state.clock + ++state.seq, ...fields });
    return JSON.stringify({ b, s: k.sign(w.RETOURS_PREFIX + b) });
  };
  const propose = async (k: Keys, title = 'Le lanceur se bloque') => {
    const r = await call('POST', '/api/propositions', signed(k, { op: 'propose', kind: 'bug', title, text: '', lang: 'fr' }));
    assert.equal(r.status, 201);
    return ((await r.json()) as { id: string }).id;
  };
  const say = async (k: Keys, id: string, text: string, fields: Record<string, unknown> = {}) => {
    state.clock += 1000;
    const r = await call('POST', '/api/commentaires', signed(k, { op: 'comment', id, text, lang: 'fr', ...fields }));
    return { status: r.status, json: (await r.json()) as { id?: string; proposition?: string; erreur?: string } };
  };
  const thread = async (id: string, pk?: string) => {
    const r = await call('GET', `/api/commentaires?id=${id}${pk ? `&pk=${pk}` : ''}`);
    const text = await r.text();
    return { status: r.status, text, messages: ((JSON.parse(text) as { commentaires?: Message[] }).commentaires ?? []) };
  };
  const adminCall = async (method: string, target: string, change?: unknown) => {
    state.clock += 1000;
    const body = change === undefined ? undefined : JSON.stringify(change);
    const date = String(state.clock + ++state.seq);
    const hash = crypto.createHash('sha256').update(body ?? '').digest('hex');
    const r = await call(method, target, body, { 'X-Retours-Date': date, 'X-Retours-Signature': admin.sign(`${w.ADMIN_PREFIX}${method}\n${target}\n${date}\n${hash}`) });
    const json = (await r.json()) as { commentaires?: Message[]; propositions?: Listed[]; erreur?: string };
    return { status: r.status, json, messages: json.commentaires ?? [] };
  };
  const answer = (id: string, text: string) => adminCall('POST', `/api/admin/propositions/${id}/commentaires`, { text });
  const list = async () => ((await (await call('GET', '/api/propositions')).json()) as { propositions: Listed[] }).propositions;
  const adminList = async () => (await adminCall('GET', '/api/admin/propositions')).json.propositions ?? [];
  const count = (table: string) => Number((d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n);
  return { w, d1, state, call, signed, propose, say, thread, adminCall, answer, list, adminList, count };
}

test('fil : l’équipe et les joueurs écrivent à la suite, du plus ancien au plus récent', async () => {
  const s = await service();
  const [author, other] = [keys(), keys()];
  const id = await s.propose(author);
  assert.equal((await s.list())[0]?.comments, undefined);
  assert.equal((await s.answer(id, 'Merci, on regarde.')).status, 200);
  assert.equal((await s.say(other, id, '  Chez moi aussi.\r\nSurtout à froid.  ', { who: { name: 'Camille', country: 'FR' } })).status, 201);
  assert.equal((await s.say(author, id, 'Je confirme.')).status, 201);
  s.state.clock += 1000;
  assert.equal((await s.answer(id, 'Corrigé dans la prochaine version.')).status, 200);

  const t = await s.thread(id, author.pk);
  assert.deepEqual(
    t.messages.map((m) => [m.text, m.team ?? false, m.author?.name ?? '', m.mine ?? false]),
    [
      ['Merci, on regarde.', true, '', false],
      ['Chez moi aussi.\nSurtout à froid.', false, 'Camille', false],
      ['Je confirme.', false, '', true],
      ['Corrigé dans la prochaine version.', true, '', false],
    ],
  );
  assert.ok(!t.text.includes(author.pk) && !t.text.includes(other.pk), 'aucune clé rendue');
  // Les anciennes bornes lisent `reply` : le dernier message de l'équipe.
  const [p] = await s.list();
  assert.deepEqual([p?.reply, p?.comments, p?.waiting], ['Corrigé dans la prochaine version.', 4, undefined]);
  // Le dernier mot à un joueur : l'administrateur le voit en attente.
  await s.say(other, id, 'Merci !');
  assert.equal((await s.adminList())[0]?.waiting, true);
  assert.equal((await s.list())[0]?.waiting, undefined, 'rien de public');
});

test('fil : un message de borne est signé, borné, jamais rejoué, et limité par jour', async () => {
  const s = await service();
  const k = keys();
  const id = await s.propose(k);
  for (const [fields, status] of [
    [{ text: '   ' }, 400],
    [{ text: 'x'.repeat(s.w.REPLY_MAX + 1) }, 400],
    [{ text: 'a\u0000b' }, 400],
    [{ lang: 'xx' }, 400],
    [{ op: 'vote' }, 400],
  ] as const)
    assert.equal((await s.say(k, id, 'Bonjour', fields)).status, status, JSON.stringify(fields));
  assert.equal((await s.say(k, 'AAAAAAAAAA', 'Bonjour')).status, 404);
  // Rejeu et signature d'un autre.
  const body = s.signed(k, { op: 'comment', id, text: 'Une fois', lang: 'fr' });
  assert.equal((await s.call('POST', '/api/commentaires', body)).status, 201);
  assert.equal((await s.call('POST', '/api/commentaires', body)).status, 409);
  const forged = JSON.parse(body) as { b: string; s: string };
  assert.equal((await s.call('POST', '/api/commentaires', JSON.stringify({ b: forged.b.replace('Une fois', 'Deux fois'), s: forged.s }))).status, 403);
  // Quota par borne sur 24 heures ; une autre borne et l'équipe écrivent toujours.
  for (let i = 1; i < s.w.COMMENTS_PER_DAY; i++) assert.equal((await s.say(k, id, `Message ${i}`)).status, 201);
  assert.deepEqual((await s.say(k, id, 'De trop')).json, { erreur: 'quota' });
  assert.equal((await s.say(keys(), id, 'Moi aussi')).status, 201);
  assert.equal((await s.answer(id, 'Bien noté.')).status, 200);
  s.state.clock += 86_400_000;
  assert.equal((await s.say(k, id, 'Le lendemain')).status, 201);
});

test('fil : masquer, corriger et retirer ; les mots d’un joueur ne se réécrivent pas', async () => {
  const s = await service();
  const id = await s.propose(keys());
  await s.answer(id, 'Premier message de l’équipe.');
  await s.answer(id, 'Second message de l’équipe.');
  const player = (await s.say(keys(), id, 'Hors sujet')).json.id as string;
  let admin = (await s.adminCall('GET', `/api/admin/propositions/${id}/commentaires`)).messages;
  const [first, second] = admin.map((m) => m.id);
  // Masqué : disparu pour tous, gardé pour l'administrateur.
  let r = await s.adminCall('POST', `/api/admin/commentaires/${player}`, { hidden: true });
  assert.deepEqual(r.messages.map((m) => m.hidden), [false, false, true]);
  assert.equal((await s.thread(id)).messages.length, 2);
  assert.equal((await s.list())[0]?.comments, 2);
  // La liste revient au message d'équipe précédent quand le dernier est retiré.
  r = await s.adminCall('DELETE', `/api/admin/commentaires/${second}`);
  assert.equal(r.status, 200);
  assert.equal((await s.list())[0]?.reply, 'Premier message de l’équipe.');
  r = await s.adminCall('POST', `/api/admin/commentaires/${first}`, { text: 'Message corrigé.' });
  assert.equal(r.messages[0]?.text, 'Message corrigé.');
  assert.equal((await s.adminCall('POST', `/api/admin/commentaires/${player}`, { text: 'Réécrit' })).status, 400);
  for (const bad of [{}, { hidden: 'oui' }, { text: '' }]) assert.equal((await s.adminCall('POST', `/api/admin/commentaires/${first}`, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await s.adminCall('DELETE', '/api/admin/commentaires/AAAAAAAAAA')).status, 404);
  assert.equal((await s.answer('AAAAAAAAAA', 'Bonjour')).status, 404);
  assert.equal((await s.answer(id, '  ')).status, 400);
  // Sans la clé d'administration, rien.
  assert.equal((await s.call('DELETE', `/api/admin/commentaires/${first}`)).status, 403);
  admin = (await s.adminCall('GET', `/api/admin/propositions/${id}/commentaires`)).messages;
  assert.equal(admin.length, 2);
  // Une proposition masquée ne rend plus son fil et ne reçoit plus rien.
  await s.adminCall('POST', `/api/admin/propositions/${id}`, { hidden: true });
  assert.equal((await s.thread(id)).status, 404);
  assert.equal((await s.say(keys(), id, 'Trop tard')).status, 404);
});

test('fil : chaque message est traduit depuis sa langue, et retraduit quand l’équipe le corrige', async () => {
  const s = await service({ ai: true });
  const id = await s.propose(keys());
  await s.answer(id, 'Merci, nous regardons cela pour la prochaine version.');
  await s.say(keys(), id, 'Thanks, this is great and we are waiting for it.', { lang: 'en' });
  let t = await s.thread(id);
  assert.deepEqual(
    t.messages.map((m) => [m.lang, Object.keys(m.translations ?? {})]),
    [
      ['fr', ['en']],
      ['en', ['fr']],
    ],
  );
  // Le dernier message de l'équipe se lit aussi traduit dans la liste.
  assert.equal((await s.list())[0]?.translations?.en?.reply, '[en] Merci, nous regardons cela pour la prochaine version.');
  await s.adminCall('POST', `/api/admin/commentaires/${t.messages[0]!.id}`, { text: 'Nous avons corrigé cela dans la version du jour.' });
  t = await s.thread(id);
  assert.equal(t.messages[0]?.translations?.en, '[en] Nous avons corrigé cela dans la version du jour.');
});

test('fil : une fusion et un compte supprimé emportent la conversation', async () => {
  const s = await service({ ai: true });
  const [k1, k2, talker] = [keys(), keys(), keys()];
  const source = await s.propose(k1, 'Doublon');
  const target = await s.propose(k2, 'Original');
  await s.say(talker, source, 'Sous le doublon');
  await s.adminCall('POST', `/api/admin/propositions/${source}`, { mergeInto: target });
  assert.deepEqual((await s.thread(target)).messages.map((m) => m.text), ['Sous le doublon']);
  // Un message envoyé à la proposition fusionnée arrive sous celle qui l'a absorbée.
  assert.equal((await s.say(talker, source, 'Encore moi')).json.proposition, target);
  await s.answer(target, 'Bien reçu.');
  const forget = async (k: Keys) => assert.equal((await s.call('POST', '/api/oubli', s.signed(k, { op: 'forget' }))).status, 200);
  await forget(talker);
  assert.deepEqual((await s.thread(target)).messages.map((m) => m.text), ['Bien reçu.']);
  await s.say(keys(), target, 'Un autre joueur');
  // L'auteur parti, sa proposition et tout son fil partent.
  await forget(k2);
  assert.equal(s.count('commentaires'), 0);
  assert.equal(s.count('traductions_commentaires'), 0);
});

test('fil : le pseudo d’une borne qui n’a que répondu est retenu', async () => {
  const s = await service();
  const talker = keys();
  const id = await s.propose(keys());
  await s.say(talker, id, 'Sans pseudo');
  s.state.clock += 1000;
  assert.equal((await s.call('POST', '/api/noms', s.signed(talker, { op: 'name', who: { name: 'Sacha' } }))).status, 200);
  assert.equal((await s.thread(id)).messages[0]?.author?.name, 'Sacha');
});

test('fil : l’ancienne réponse unique devient le premier message, une seule fois', () => {
  const d1 = memoryD1();
  d1.db.exec("INSERT INTO propositions (id, kind, title, text, lang, author, t, at, updated, reply) VALUES ('ancienne01', 'bug', 'Titre', '', 'fr', 'x', 1, 1, 7, 'Merci !')");
  const schema = fs.readFileSync(path.join(SERVICE_DIR, 'schema.sql'), 'utf8');
  d1.db.exec(schema);
  d1.db.exec(schema);
  assert.deepEqual(
    d1.db.prepare('SELECT proposition, author, text, lang, at FROM commentaires').all().map((r) => ({ ...r })),
    [{ proposition: 'ancienne01', author: 'admin', text: 'Merci !', lang: 'fr', at: 7 }],
  );
  assert.equal((d1.db.prepare('SELECT reply FROM propositions').get() as { reply: unknown }).reply, null);
});
