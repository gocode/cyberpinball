// Les votes et les commentaires d'une création du Catalogue : leur résumé sur la liste et la fiche, le choix
// d'une réaction, les commentaires (écrire, répondre, masquer, signaler). Le service tient les comptes
// (catalogue-avis.mjs) ; chaque demande rend l'état à jour.
// Sans electron à l'exécution : les tests du cœur chargent ce module avec un service en mémoire.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import { WORK_COMMENT_MAX, WORK_REACTIONS, formatDate, say, t, tLater, tn, type ReviewsAnswer, type WorkComment, type WorkReaction, type WorkReviews } from '@cyberpinball/core';
import type { CatalogRefusal, CatalogResult, CreatorCatalog } from './creator-catalog';
import type { Action, Built, PromptOptions, Row, Section } from './library';

export interface CreatorReviewsHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    showing(build: () => Built): boolean;
    openPrompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string, options?: PromptOptions): void;
  };
  catalog: Pick<CreatorCatalog, 'reviews' | 'react' | 'comment' | 'hideComment' | 'reportComment'>;
  redraw(): void;
}

const REACTION: Record<WorkReaction, { emoji: string; label: () => string }> = {
  jaime: { emoji: '👍', label: () => t('J’aime') },
  jadore: { emoji: '❤️', label: () => t('J’adore') },
  bravo: { emoji: '👏', label: () => t('Bravo') },
  drole: { emoji: '😂', label: () => t('Drôle') },
};

const HIDDEN = {
  auteur: tLater('Masqué par le créateur : toi seul le vois encore'),
  signalements: tLater('Masqué après plusieurs signalements : l’équipe va décider'),
  moderation: tLater('Masqué par l’équipe : toi seul le vois encore'),
};

function refused(why: CatalogRefusal): string {
  if (why === 'offline') return t('Service du Catalogue injoignable : réessaie dans un moment');
  if (why === 'pace') return t('Cinq commentaires par heure : réessaie un peu plus tard');
  if (why === 'who') return t('Choisis d’abord ton pseudo en ligne');
  if (why === 'gone') return t('Ce commentaire ou cette création n’existe plus');
  return t('Demande refusée par le service : recommence dans un moment');
}

/** « 👍 3  ❤️ 1 » : les réactions reçues, dans l'ordre fixe. */
const counts = (r: WorkReviews): string =>
  WORK_REACTIONS.filter((k) => r.reactions[k])
    .map((k) => `${REACTION[k].emoji} ${r.reactions[k]}`)
    .join('  ');

export function createCreatorReviews(host: CreatorReviewsHost) {
  const { library, catalog } = host;
  let summaries: Record<string, WorkReviews> = {};
  /** La création dont les commentaires sont chargés. */
  let loaded: { id: string; comments: WorkComment[]; owner: boolean } | undefined;
  let failure: string | undefined;

  function take(r: CatalogResult<ReviewsAnswer>, id?: string): boolean {
    failure = r.ok ? undefined : refused(r.why);
    if (r.ok) {
      summaries = r.resumes;
      if (id && r.commentaires) loaded = { id, comments: r.commentaires, owner: Boolean(r.auteur) };
    }
    host.redraw();
    return r.ok;
  }

  /** Relit les avis ; `id` : une création, ses commentaires avec. */
  const load = async (id?: string): Promise<boolean> => take(await catalog.reviews(id), id);

  /** Sur la liste : les réactions et le nombre de commentaires, rien quand il n'y en a pas. */
  function summary(id: string): string | undefined {
    const r = summaries[id];
    if (!r) return undefined;
    const parts = [counts(r), r.commentaires ? tn(r.commentaires, '{n} commentaire', '{n} commentaires') : ''].filter(Boolean);
    return parts.length ? parts.join(' · ') : undefined;
  }

  /** Sur la fiche : la ligne des avis et les deux actions. `back` y revient. */
  function sheetPart(id: string, title: string, back: () => void): { section: Section; actions: Action[] } {
    const r = summaries[id];
    const n = r?.commentaires ?? 0;
    const row: Row = {
      text: (r && counts(r)) || t('Aucune réaction pour l’instant'),
      detail: failure ?? tn(n, '{n} commentaire', '{n} commentaires'),
      icon: 'thumb-up',
      ...(r?.moi ? { badges: [t('Ta réaction : {reaction}', { reaction: REACTION[r.moi].emoji })] } : {}),
    };
    return {
      section: { title: t('Avis'), rows: [row] },
      actions: [
        { label: t('Réagir…'), detail: r?.moi ? REACTION[r.moi].label() : t('J’aime, J’adore, Bravo ou Drôle'), icon: 'thumb-up', run: () => chooseReaction(id, title, back) },
        { label: t('Commentaires ({n})…', { n }), icon: 'message', opens: false as const, run: () => showComments(id, title, back) },
      ],
    };
  }

  function chooseReaction(id: string, title: string, back: () => void): void {
    const mine = () => summaries[id]?.moi;
    const choose = (kind: WorkReaction | null) => {
      back();
      void catalog.react(id, kind).then((r) => take(r));
    };
    const at = Math.max(0, mine() ? WORK_REACTIONS.indexOf(mine()!) : 0);
    library.openCustom(
      () => ({
        heading: t('Réagir'),
        icon: 'thumb-up',
        subheading: title,
        sections: [{ rows: WORK_REACTIONS.map((k, i) => ({ text: REACTION[k].label(), emoji: REACTION[k].emoji, action: i, pick: true, ...(mine() === k ? { badges: [t('Choisie')] } : {}) })) }],
        actions: [
          ...WORK_REACTIONS.map((k) => ({ label: REACTION[k].label(), key: k, run: () => choose(k) })),
          ...(mine() ? [{ label: t('Retirer ma réaction'), icon: 'close' as const, run: () => choose(null) }] : []),
          { label: t('Retour'), icon: 'back' as const, run: back },
        ],
        back,
      }),
      at,
    );
  }

  /** Les commentaires dans l'ordre de lecture : chaque fil, ses réponses dessous. */
  function threads(comments: WorkComment[]): WorkComment[] {
    const top = comments.filter((c) => !c.parent || !comments.some((x) => x.id === c.parent));
    return top.flatMap((c) => [c, ...comments.filter((x) => x.parent === c.id)]);
  }

  const byline = (c: WorkComment): string => `${c.parent ? '↳ ' : ''}${c.nom} · ${formatDate(c.at, { dateStyle: 'medium' })} · ${t('Version {version}', { version: c.version })}`;

  function row(c: WorkComment): Row {
    const badges = [...(c.auteur ? [t('Créateur')] : []), ...(c.mien ? [t('Toi')] : [])];
    return { text: c.texte, detail: byline(c), icon: c.masque ? 'eye-off' : 'message', ...(badges.length ? { badges } : {}), ...(c.masque ? { note: { text: say(HIDDEN[c.masque]), sign: '!', tone: 'error' as const } } : {}) };
  }

  function showComments(id: string, title: string, back: () => void, at = 0): void {
    const again = (i = 0) => showComments(id, title, back, i);
    const build = (): Built => {
      const mine = loaded?.id === id ? loaded : undefined;
      const list = mine ? threads(mine.comments) : [];
      const quiet = (text: string): Row[] => [{ text, tone: 'quiet' }];
      return {
        heading: t('Commentaires'),
        icon: 'message',
        subheading: title,
        sections: [
          ...(failure ? [{ rows: [{ text: failure, icon: 'alert' as const, tone: 'error' as const }] }] : []),
          { rows: list.length ? list.map((c, i) => ({ ...row(c), action: i + 1, pick: true })) : quiet(mine ? t('Aucun commentaire : écris le premier') : t('Lecture des commentaires…')) },
        ],
        actions: [
          { label: t('Écrire un commentaire…'), icon: 'edit', run: () => write(id, title, undefined, () => again(0)) },
          ...list.map((c, i) => ({ label: c.nom, key: c.id, opens: false as const, run: () => showOne(id, title, c.id, () => again(i + 1)) })),
          { label: t('Retour'), icon: 'back', run: back },
        ],
        back,
      };
    };
    library.openCustom(build, at);
    void load(id);
  }

  function showOne(id: string, title: string, cid: string, back: () => void): void {
    const act = (request: Promise<CatalogResult<ReviewsAnswer>>) => {
      back();
      void request.then((r) => take(r, id));
    };
    library.openCustom((): Built => {
      const c = loaded?.comments.find((x) => x.id === cid);
      const owner = Boolean(loaded?.owner);
      return {
        heading: t('Commentaire'),
        icon: 'message',
        subheading: title,
        sections: [{ rows: [c ? row(c) : { text: t('Ce commentaire ou cette création n’existe plus'), tone: 'quiet' }] }],
        actions: [
          ...(c && !c.masque ? [{ label: t('Répondre…'), icon: 'edit' as const, run: () => write(id, title, c.id, back) }] : []),
          ...(c?.mien ? [{ label: t('Effacer mon commentaire'), icon: 'close' as const, sends: 'confirmation' as const, run: () => act(catalog.hideComment(cid)) }] : []),
          ...(c && !c.mien && owner && !c.masque ? [{ label: t('Masquer sur ma création'), icon: 'eye-off' as const, sends: 'confirmation' as const, run: () => act(catalog.hideComment(cid)) }] : []),
          ...(c && !c.mien && !c.masque ? [{ label: t('Signaler à l’équipe'), icon: 'alert' as const, sends: 'confirmation' as const, run: () => act(catalog.reportComment(cid)) }] : []),
          { label: t('Retour'), icon: 'back', run: back },
        ],
        back,
      };
    });
  }

  function write(id: string, title: string, parent: string | undefined, back: () => void): void {
    library.openPrompt(parent ? t('Répondre') : t('Écrire un commentaire'), t('Ton commentaire'), '', (typed) => {
      const text = typed?.trim().slice(0, WORK_COMMENT_MAX);
      back();
      if (text) void catalog.comment(id, text, parent).then((r) => take(r, id));
    }, title);
  }

  return { load, summary, sheetPart };
}

export type CreatorReviews = ReturnType<typeof createCreatorReviews>;
