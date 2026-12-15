// Les votes (réactions) et les commentaires d'une création publiée du Catalogue des créateurs. Lecture et
// écriture réservées aux PC invités : chaque demande est signée par la clé du profil en ligne.
//   cat-avis      { id? }                       compteurs de toutes les créations ; avec id, ses commentaires
//   cat-reagir    { id, sorte | null }          une réaction par PC et par création
//   cat-commenter { id, texte, parent?, qui }   1 000 caractères, cinq par heure, une seule profondeur de réponse
//   cat-masquer   { commentaire }               son propre commentaire (effacé), ou, pour l'auteur, masqué
//   cat-signaler  { commentaire }               masqué à trois signalements, en attendant une décision

const REACTIONS = ['jaime', 'jadore', 'bravo', 'drole'];
const COMMENT_MAX = 1000;
const PER_HOUR = 5;
const REPORTS_HIDE = 3;
const SHOWN = 100;
const BODY_MAX = 8000;
const HOUR_MS = 3_600_000;
const WORK_ID = /^o_[A-Za-z0-9_-]{4,37}$/;
const COMMENT_ID = /^k_[A-Za-z0-9_-]{6,16}$/;

export function catalogueReviews({ reply, signedRequest, seen, markSeen, writeOnce, cleanText, cleanWho, newId, invitationOf, journal, LANGS }) {
  const published = (db, id) => db.prepare("SELECT o.id, o.compte, o.fiche, c.nom AS createur FROM cat_oeuvres o JOIN cat_comptes c ON c.id = o.compte WHERE o.id = ?1 AND o.etat = 'publiee'").bind(id).first();
  const ownerPc = async (db, compte, pk) => Boolean(await db.prepare('SELECT 1 AS x FROM cat_depots_pc WHERE compte = ?1 AND borne = ?2').bind(compte, pk).first());

  /** Compteurs par création et, pour une création, ses commentaires tels que ce PC a le droit de les voir. */
  async function view(db, pk, id) {
    const resumes = {};
    const of = (oeuvre) => (resumes[oeuvre] ??= { reactions: {}, commentaires: 0 });
    for (const r of (await db.prepare('SELECT oeuvre, sorte, COUNT(*) AS n FROM cat_reactions GROUP BY oeuvre, sorte').all()).results) of(r.oeuvre).reactions[r.sorte] = r.n;
    for (const r of (await db.prepare('SELECT oeuvre, sorte FROM cat_reactions WHERE borne = ?1').bind(pk).all()).results) of(r.oeuvre).moi = r.sorte;
    for (const r of (await db.prepare("SELECT oeuvre, COUNT(*) AS n FROM cat_commentaires WHERE etat = 'visible' GROUP BY oeuvre").all()).results) of(r.oeuvre).commentaires = r.n;
    if (!id) return { resumes };
    const work = await published(db, id);
    if (!work) return { resumes };
    const { results } = await db.prepare("SELECT * FROM cat_commentaires WHERE oeuvre = ?1 AND (etat = 'visible' OR (borne = ?2 AND etat <> 'efface')) ORDER BY at DESC, id LIMIT ?3").bind(id, pk, SHOWN).all();
    return {
      resumes,
      auteur: await ownerPc(db, work.compte, pk),
      commentaires: results.reverse().map((r) => ({
        id: r.id,
        nom: r.nom,
        ...(r.pays ? { pays: r.pays } : {}),
        texte: r.texte,
        version: r.version,
        at: r.at,
        ...(r.parent ? { parent: r.parent } : {}),
        ...(r.auteur ? { auteur: true } : {}),
        ...(r.borne === pk ? { mien: true } : {}),
        ...(r.etat === 'visible' ? {} : { masque: r.etat.slice('masque_'.length) }),
      })),
    };
  }

  /** Une demande signée d'un PC invité ; `run` rend la réponse, ou les écritures et la création à relire. */
  const route = (op, run) => async (request, env, now) => {
    const checked = await signedRequest(request, op, now, BODY_MAX);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t } = checked.body;
    const db = env.RETOURS;
    const invited = await invitationOf(db, pk);
    if (!invited) return reply(403, { erreur: 'invitation' });
    if (invited.revoquee) return reply(410, { erreur: 'revoquee' });
    if (op !== 'cat-avis' && (await seen(db, pk, t))) return reply(409, { erreur: 'rejeu' });
    const done = await run({ db, pk, t, now, body: checked.body });
    if (done.response) return done.response;
    if (done.statements) {
      const refused = await writeOnce(db, pk, t, [...markSeen(db, pk, t, now), ...done.statements]);
      if (refused) return refused;
    }
    return reply(200, await view(db, pk, done.id));
  };

  const missing = () => ({ response: reply(404, { erreur: 'creation' }) });
  const badForm = () => ({ response: reply(400, { erreur: 'forme' }) });

  const read = route('cat-avis', ({ body }) => (body.id === undefined || (typeof body.id === 'string' && WORK_ID.test(body.id)) ? { id: body.id } : badForm()));

  const react = route('cat-reagir', async ({ db, pk, now, body: { id, sorte } }) => {
    if (typeof id !== 'string' || !WORK_ID.test(id) || (sorte !== null && !REACTIONS.includes(sorte))) return badForm();
    if (!(await published(db, id))) return missing();
    const statement = sorte
      ? db.prepare('INSERT INTO cat_reactions (oeuvre, borne, sorte, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (oeuvre, borne) DO UPDATE SET sorte = excluded.sorte, at = excluded.at').bind(id, pk, sorte, now)
      : db.prepare('DELETE FROM cat_reactions WHERE oeuvre = ?1 AND borne = ?2').bind(id, pk);
    return { id, statements: [statement] };
  });

  const comment = route('cat-commenter', async ({ db, pk, now, body: { id, texte, parent, qui, lang } }) => {
    const text = cleanText(texte, COMMENT_MAX);
    if (typeof id !== 'string' || !WORK_ID.test(id) || !text || (parent !== undefined && (typeof parent !== 'string' || !COMMENT_ID.test(parent))) || !LANGS.includes(lang)) return badForm();
    const work = await published(db, id);
    if (!work) return missing();
    const author = await ownerPc(db, work.compte, pk);
    // L'auteur répond sous son nom de créateur ; les autres sous leur pseudo.
    const who = author ? { name: work.createur, country: null } : cleanWho(qui);
    if (!who) return { response: reply(400, { erreur: 'pseudo' }) };
    let thread = null;
    if (parent) {
      const to = await db.prepare("SELECT id, parent FROM cat_commentaires WHERE id = ?1 AND oeuvre = ?2 AND etat = 'visible'").bind(parent, id).first();
      if (!to) return { response: reply(404, { erreur: 'commentaire' }) };
      thread = to.parent ?? to.id;
    }
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM cat_commentaires WHERE borne = ?1 AND at > ?2').bind(pk, now - HOUR_MS).first('n');
    if (recent >= PER_HOUR) return { response: reply(429, { erreur: 'rythme' }) };
    const cid = `k_${newId()}`;
    return {
      id,
      statements: [db.prepare("INSERT INTO cat_commentaires (id, oeuvre, version, borne, nom, pays, auteur, parent, texte, langue, at, etat) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'visible')").bind(cid, id, JSON.parse(work.fiche).version, pk, who.name, who.country, author ? 1 : 0, thread, text, lang, now)],
    };
  });

  const found = (db, cid) => (typeof cid === 'string' && COMMENT_ID.test(cid) ? db.prepare('SELECT k.*, o.compte FROM cat_commentaires k JOIN cat_oeuvres o ON o.id = k.oeuvre WHERE k.id = ?1').bind(cid).first() : undefined);
  const noComment = () => ({ response: reply(404, { erreur: 'commentaire' }) });

  const hide = route('cat-masquer', async ({ db, pk, now, body: { commentaire } }) => {
    const row = await found(db, commentaire);
    if (!row || row.etat === 'efface') return noComment();
    if (row.borne === pk) return { id: row.oeuvre, statements: [db.prepare("UPDATE cat_commentaires SET etat = 'efface', texte = '' WHERE id = ?1").bind(row.id)] };
    if (!(await ownerPc(db, row.compte, pk))) return noComment();
    return { id: row.oeuvre, statements: [db.prepare("UPDATE cat_commentaires SET etat = 'masque_auteur' WHERE id = ?1 AND etat = 'visible'").bind(row.id), journal(db, now, 'commentaire-masque', row.id, 'auteur')] };
  });

  const report = route('cat-signaler', async ({ db, pk, now, body: { commentaire } }) => {
    const row = await found(db, commentaire);
    if (!row || row.etat === 'efface' || row.borne === pk) return noComment();
    return {
      id: row.oeuvre,
      statements: [
        db.prepare('INSERT OR IGNORE INTO cat_signalements (commentaire, borne, at) VALUES (?1, ?2, ?3)').bind(row.id, pk, now),
        // Une décision de l'équipe tient : de nouveaux signalements ne la défont pas.
        db.prepare("UPDATE cat_commentaires SET etat = 'masque_signalements' WHERE id = ?1 AND etat = 'visible' AND decide IS NULL AND (SELECT COUNT(*) FROM cat_signalements WHERE commentaire = ?1) >= ?2").bind(row.id, REPORTS_HIDE),
      ],
    };
  });

  /** Les commentaires signalés qui attendent une décision (console). */
  async function reported(db) {
    const { results } = await db
      .prepare("SELECT k.id, k.oeuvre, k.nom, k.texte, k.at, k.etat, o.fiche, COUNT(s.borne) AS n FROM cat_commentaires k JOIN cat_signalements s ON s.commentaire = k.id JOIN cat_oeuvres o ON o.id = k.oeuvre WHERE k.decide IS NULL AND k.etat <> 'efface' GROUP BY k.id ORDER BY n DESC, k.at LIMIT ?1")
      .bind(SHOWN)
      .all();
    return reply(200, { signalements: results.map((r) => ({ id: r.id, oeuvre: r.oeuvre, titre: JSON.parse(r.fiche).titre ?? r.oeuvre, nom: r.nom, texte: r.texte, at: r.at, masque: r.etat !== 'visible', n: r.n })) });
  }

  /** La décision de l'équipe : « masquer » ou « garder ». */
  async function decide(env, cid, body, date, now) {
    if (body.decision !== 'masquer' && body.decision !== 'garder') return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (!(await found(db, cid))) return reply(404, { erreur: 'commentaire' });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare("UPDATE cat_commentaires SET etat = ?1, decide = ?2 WHERE id = ?3 AND etat <> 'efface'").bind(body.decision === 'masquer' ? 'masque_moderation' : 'visible', now, cid),
      journal(db, now, `commentaire-${body.decision}`, cid),
    ]);
    return refused ?? reply(200, { id: cid });
  }

  /** Compte du joueur supprimé : ses réactions et signalements partent, ses commentaires sont vidés. */
  const forgotten = (db, pk) => [
    db.prepare('DELETE FROM cat_reactions WHERE borne = ?1').bind(pk),
    db.prepare('DELETE FROM cat_signalements WHERE borne = ?1').bind(pk),
    db.prepare("UPDATE cat_commentaires SET etat = 'efface', texte = '', nom = '', pays = NULL, borne = '' WHERE borne = ?1").bind(pk),
  ];

  return {
    routes: { avis: read, 'avis/reagir': react, 'avis/commenter': comment, 'avis/masquer': hide, 'avis/signaler': report },
    reported,
    decide,
    forgotten,
  };
}
