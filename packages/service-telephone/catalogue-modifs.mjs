// Catalogue des créateurs : modifier une création déjà déposée (créateur à la borne, équipe à la console).
//
// Borne (POST signé par la clé du joueur) :
//   /api/catalogue/compte/creations/lire      op « cat-creation »   : la fiche en cours d'une de ses créations
//   /api/catalogue/compte/creations/modifier  op « cat-modifier »   : la remplacer (voir ci-dessous)
// Administration (signée) : POST /api/admin/catalogue/creations/<id> avec
//   { modifier: <fiche> }          l'équipe modifie la création ; le sommaire est à republier si elle est en ligne (`publie`)
//   { vu: true }                   la console a relu la fiche : la prochaine différence se comptera à partir d'elle
//   { adopter: true }              la console vient de publier la modification en attente : elle devient la fiche en ligne
//   { refuser: true, motif }       (quand une modification est en attente) refuse la modification, la création reste en ligne
//
// Aucune signature n'est posée sur une fiche : la signature du créateur ne garde que la requête (anti-rejeu, identité du
// PC), et seul le sommaire est signé, par la clé d'administration, au moment de publier. Modifier une fiche ne casse donc
// aucune vérification : la console resigne le sommaire avec la fiche modifiée, la borne ne vérifie que cette signature.
//
// Où va une modification du créateur :
//   à contrôler   la fiche est remplacée sur place ;
//   refusée       la fiche est remplacée et la création repasse à contrôler ;
//   publiée       la fiche en ligne ne bouge pas : la modification attend dans `cat_revisions` jusqu'à la nouvelle
//                 publication (les bornes continuent de lire le sommaire en place) ;
//   retirée       refusé : on dépose une création neuve.
// `cat_modifs` garde, par création, ce que la console a vu en dernier (`vue`), la date de la dernière modification du
// créateur (`modifie`) et de l'équipe (`equipe`), et le motif d'une modification refusée.

const WORK_ID = /^o_[A-Za-z0-9_-]{4,37}$/;

/** Les fiches qui comptent pour une création : la fiche en ligne (ou à contrôler) et la modification en attente. */
export function catalogueModifs(d) {
  const { reply, signedRequest, seen, markSeen, writeOnce, journal, goodSheet, authorOf, images, packs, ownWorks, depotMax, awaitingMax } = d;

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pending = (db, id) => db.prepare('SELECT fiche, depose FROM cat_revisions WHERE oeuvre = ?1').bind(id).first();

  /** Les liens d'une création avec ses images et son pack : ceux de toutes ses fiches vivantes, et rien d'autre. */
  const relink = (db, id, sheets) => {
    const gallery = new Map();
    for (const f of sheets) for (const i of f.galerie ?? []) gallery.set(i.id, i);
    return [
      db.prepare('DELETE FROM cat_images_oeuvres WHERE oeuvre = ?1').bind(id),
      db.prepare('DELETE FROM cat_packs_oeuvres WHERE oeuvre = ?1').bind(id),
      ...images.linking(db, id, [...gallery.values()]),
      ...sheets.flatMap((f) => packs.linking(db, id, f.pack)),
    ];
  };

  const touch = (db, id, column, now, extra = '') =>
    db.prepare(`INSERT INTO cat_modifs (oeuvre, ${column}) VALUES (?1, ?2) ON CONFLICT (oeuvre) DO UPDATE SET ${column} = excluded.${column}${extra}`).bind(id, now);

  // ─── Côté créateur ────────────────────────────────────────────────────────────────────────────

  async function read(request, env, now) {
    const checked = await signedRequest(request, 'cat-creation', now);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, id } = checked.body;
    if (typeof id !== 'string' || !WORK_ID.test(id)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    const row = await db.prepare('SELECT etat, fiche FROM cat_oeuvres WHERE id = ?1 AND compte = ?2').bind(id, compte).first();
    if (!row || row.etat === 'retiree') return reply(404, { erreur: 'creation' });
    const revision = row.etat === 'publiee' ? await pending(db, id) : null;
    return reply(200, { id, etat: row.etat, fiche: JSON.parse(revision?.fiche ?? row.fiche), ...(revision ? { modification: true } : {}) });
  }

  async function modify(request, env, now) {
    const checked = await signedRequest(request, 'cat-modifier', now, depotMax);
    if (!checked.body) return reply(checked.status, { erreur: checked.why });
    const { pk, t, id, fiche } = checked.body;
    if (typeof id !== 'string' || !WORK_ID.test(id) || !goodSheet(fiche)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    if (await seen(db, pk, t)) return reply(409, { erreur: 'rejeu' });
    const { compte, refusal } = await authorOf(db, pk);
    if (refusal) return refusal;
    const row = await db.prepare('SELECT etat, fiche FROM cat_oeuvres WHERE id = ?1 AND compte = ?2').bind(id, compte).first();
    if (!row || row.etat === 'retiree') return reply(404, { erreur: 'creation' });
    if (!(await images.ownsAll(db, compte, fiche.galerie))) return reply(409, { erreur: 'image' });
    if (!(await packs.owns(db, compte, fiche.pack))) return reply(409, { erreur: 'pack' });
    const text = JSON.stringify(fiche);
    const live = JSON.parse(row.fiche);
    let statements;
    if (row.etat === 'publiee') {
      // La fiche en ligne reste ; une modification identique à elle annule celle qui attendait.
      statements = same(fiche, live)
        ? [db.prepare('DELETE FROM cat_revisions WHERE oeuvre = ?1').bind(id), ...relink(db, id, [live])]
        : [db.prepare('INSERT INTO cat_revisions (oeuvre, fiche, depose) VALUES (?1, ?2, ?3) ON CONFLICT (oeuvre) DO UPDATE SET fiche = excluded.fiche, depose = excluded.depose').bind(id, text, now), ...relink(db, id, [live, fiche])];
    } else {
      if (row.etat === 'refusee') {
        const attente = await db.prepare("SELECT COUNT(*) AS n FROM cat_oeuvres WHERE compte = ?1 AND etat = 'a_controler'").bind(compte).first('n');
        if (attente >= awaitingMax) return reply(409, { erreur: 'trop' });
      }
      statements = [db.prepare("UPDATE cat_oeuvres SET etat = 'a_controler', motif = NULL, fiche = ?1 WHERE id = ?2").bind(text, id), ...relink(db, id, [fiche])];
    }
    const refused = await writeOnce(db, pk, t, [
      ...markSeen(db, pk, t, now),
      ...statements,
      touch(db, id, 'modifie', now, ', motif_modif = NULL'),
      journal(db, now, 'modif-createur', id),
    ]);
    if (!refused) await d.sweeping(env, now);
    return refused ?? reply(200, { id, creations: await ownWorks(db, compte) });
  }

  // ─── Côté équipe ──────────────────────────────────────────────────────────────────────────────

  /** Le pack ne change pas de détail : seuls ses jeux et son dossier se modifient (le détail est fixé par l'empreinte). */
  const samePack = (a, b) => (!a && !b) || (a && b && a.empreinte === b.empreinte && a.nombre === b.nombre && a.octets === b.octets && a.sorte === b.sorte);

  /** La console modifie une création, à n'importe quel état : la modification en attente si elle existe, sinon la fiche. */
  async function teamEdit(env, id, body, date, now) {
    const fiche = body.modifier;
    if (!goodSheet(fiche)) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const row = await db.prepare('SELECT compte, etat, fiche FROM cat_oeuvres WHERE id = ?1').bind(id).first();
    if (!row || row.etat === 'retiree' || !row.compte) return reply(404, { erreur: 'creation' });
    const revision = row.etat === 'publiee' ? await pending(db, id) : null;
    const current = JSON.parse(revision?.fiche ?? row.fiche);
    if (!samePack(current.pack, fiche.pack)) return reply(409, { erreur: 'pack' });
    if (!(await images.ownsAll(db, row.compte, fiche.galerie))) return reply(409, { erreur: 'image' });
    const text = JSON.stringify(fiche);
    const live = revision ? JSON.parse(row.fiche) : fiche;
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      revision ? db.prepare('UPDATE cat_revisions SET fiche = ?1 WHERE oeuvre = ?2').bind(text, id) : db.prepare('UPDATE cat_oeuvres SET fiche = ?1 WHERE id = ?2').bind(text, id),
      ...relink(db, id, revision ? [live, fiche] : [fiche]),
      // Ce que la console vient d'écrire, elle l'a vu.
      db.prepare('INSERT INTO cat_modifs (oeuvre, equipe, vue, vue_at) VALUES (?1, ?2, ?3, ?2) ON CONFLICT (oeuvre) DO UPDATE SET equipe = excluded.equipe, vue = excluded.vue, vue_at = excluded.vue_at').bind(id, now, text),
      journal(db, now, 'modif-equipe', id),
    ]);
    if (!refused) await d.sweeping(env, now);
    // `publie` : la fiche en ligne a changé, le sommaire est à republier.
    return refused ?? reply(200, { id, etat: row.etat, publie: row.etat === 'publiee' && !revision });
  }

  async function seenBy(env, id, date, now) {
    const db = env.RETOURS;
    const row = await db.prepare('SELECT etat, fiche FROM cat_oeuvres WHERE id = ?1').bind(id).first();
    if (!row || row.etat === 'retiree') return reply(404, { erreur: 'creation' });
    const revision = row.etat === 'publiee' ? await pending(db, id) : null;
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare('INSERT INTO cat_modifs (oeuvre, vue, vue_at) VALUES (?1, ?2, ?3) ON CONFLICT (oeuvre) DO UPDATE SET vue = excluded.vue, vue_at = excluded.vue_at').bind(id, revision?.fiche ?? row.fiche, now),
    ]);
    return refused ?? reply(200, { id });
  }

  /** La console a signé et publié le sommaire avec la modification : elle devient la fiche en ligne. */
  async function adopt(env, id, date, now) {
    const db = env.RETOURS;
    const row = await db.prepare('SELECT etat FROM cat_oeuvres WHERE id = ?1').bind(id).first();
    const revision = row?.etat === 'publiee' ? await pending(db, id) : null;
    if (!revision) return reply(404, { erreur: 'modification' });
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare('UPDATE cat_oeuvres SET fiche = ?1 WHERE id = ?2').bind(revision.fiche, id),
      db.prepare('DELETE FROM cat_revisions WHERE oeuvre = ?1').bind(id),
      ...relink(db, id, [JSON.parse(revision.fiche)]),
      db.prepare('INSERT INTO cat_modifs (oeuvre, vue, vue_at) VALUES (?1, ?2, ?3) ON CONFLICT (oeuvre) DO UPDATE SET vue = excluded.vue, vue_at = excluded.vue_at, motif_modif = NULL').bind(id, revision.fiche, now),
      journal(db, now, 'modif-publiee', id),
    ]);
    if (!refused) await d.sweeping(env, now);
    return refused ?? reply(200, { id });
  }

  /** Refuser la modification d'une création en ligne : elle reste publiée, telle qu'elle est. */
  async function refuseRevision(env, id, body, date, now) {
    const motif = typeof body.motif === 'string' ? body.motif.trim() : '';
    if (!motif || motif.length > 500) return reply(400, { erreur: 'forme' });
    const db = env.RETOURS;
    const refused = await writeOnce(db, 'admin', date, [
      ...markSeen(db, 'admin', date, now),
      db.prepare('DELETE FROM cat_revisions WHERE oeuvre = ?1').bind(id),
      db.prepare('INSERT INTO cat_modifs (oeuvre, motif_modif) VALUES (?1, ?2) ON CONFLICT (oeuvre) DO UPDATE SET motif_modif = excluded.motif_modif').bind(id, motif),
      journal(db, now, 'modif-refusee', id, motif),
    ]);
    if (!refused) await d.sweeping(env, now);
    return refused ?? reply(200, { id });
  }

  /** Les routes de l'administration sur une création : undefined si la demande n'est pas de celles-ci. */
  async function admin(env, id, body, date, now) {
    if (body.modifier !== undefined) return teamEdit(env, id, body, date, now);
    if (body.vu === true) return seenBy(env, id, date, now);
    if (body.adopter === true) return adopt(env, id, date, now);
    if (body.refuser === true && (await pending(env.RETOURS, id))) return refuseRevision(env, id, body, date, now);
    return undefined;
  }

  /** Ce que la console lit en plus d'une création : sa modification en attente, ce qu'elle a vu, les dates. */
  async function extras(db) {
    const { results } = await db.prepare('SELECT o.id AS id, r.fiche AS revision, r.depose AS revision_depose, m.vue, m.vue_at, m.modifie, m.equipe, m.motif_modif FROM cat_oeuvres o LEFT JOIN cat_revisions r ON r.oeuvre = o.id LEFT JOIN cat_modifs m ON m.oeuvre = o.id WHERE r.oeuvre IS NOT NULL OR m.oeuvre IS NOT NULL').all();
    return new Map(results.map((r) => [r.id, {
      ...(r.revision ? { revision: JSON.parse(r.revision), revisionDepose: r.revision_depose } : {}),
      ...(r.vue ? { vue: JSON.parse(r.vue), vueLe: r.vue_at } : {}),
      ...(r.modifie ? { modifie: r.modifie } : {}),
      ...(r.equipe ? { equipe: r.equipe } : {}),
    }]));
  }

  /** Un compte effacé : ce qu'il avait en attente part avec lui (avant que ses créations ne soient vidées). */
  const releasing = (db, compte) => [
    db.prepare('DELETE FROM cat_revisions WHERE oeuvre IN (SELECT id FROM cat_oeuvres WHERE compte = ?1)').bind(compte),
    db.prepare('DELETE FROM cat_modifs WHERE oeuvre IN (SELECT id FROM cat_oeuvres WHERE compte = ?1)').bind(compte),
  ];

  const routes = { 'compte/creations/lire': read, 'compte/creations/modifier': modify };
  return { routes, admin, extras, releasing, pending };
}
