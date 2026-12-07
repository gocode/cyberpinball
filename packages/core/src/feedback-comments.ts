// Le fil de réponses sous une proposition (07/12/2026) : l'équipe et les joueurs y écrivent à la
// suite. Ce que le service rend (packages/service-telephone/commentaires.mjs) est vérifié ici avant
// d'entrer dans les écrans, et lu dans la langue du joueur quand le service en a une traduction.

import { cleanProposalText, parseFeedbackPerson, type FeedbackPerson } from './feedback';
import { isLanguage, LANGUAGES, type Language } from './i18n';

/** Longueur d'un message, comme REPLY_MAX du service. */
export const COMMENT_MAX = 1000;
/** Messages d'un fil gardés au plus (COMMENTS_LIST_MAX du service). */
export const COMMENTS_MAX = 200;

export interface ProposalComment {
  id: string;
  at: number;
  /** Écrit par l'équipe. */
  team?: boolean;
  /** Le joueur, s'il a signé son pseudo. */
  author?: FeedbackPerson;
  text: string;
  lang: Language;
  translations?: Partial<Record<Language, string>>;
  mine?: boolean;
}

export interface ProposalCommentView extends ProposalComment {
  /** Le texte affiché est traduit de cette langue. */
  translatedFrom?: Language;
}

const textOf = (v: unknown) => (typeof v === 'string' ? cleanProposalText(v.slice(0, COMMENT_MAX)) || undefined : undefined);

function parseComment(raw: unknown): ProposalComment | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const text = textOf(r.text);
  if (typeof r.id !== 'string' || !/^[A-Za-z0-9_-]{6,32}$/.test(r.id) || !text) return undefined;
  const team = r.team === true;
  const author = team ? undefined : parseFeedbackPerson(r.author);
  const translations: Partial<Record<Language, string>> = {};
  for (const lang of LANGUAGES) {
    const one = textOf((r.translations as Record<string, unknown> | undefined)?.[lang]);
    if (one) translations[lang] = one;
  }
  return {
    id: r.id,
    at: typeof r.at === 'number' && Number.isFinite(r.at) && r.at >= 0 ? Math.floor(r.at) : 0,
    ...(team ? { team: true } : {}),
    ...(author ? { author } : {}),
    text,
    lang: isLanguage(r.lang) ? r.lang : 'fr',
    ...(Object.keys(translations).length ? { translations } : {}),
    ...(r.mine === true ? { mine: true } : {}),
  };
}

/** Réponse de GET /api/commentaires, vérifiée, dans l'ordre du service (du plus ancien au plus récent). */
export function parseComments(raw: unknown): ProposalComment[] | undefined {
  const list = raw && typeof raw === 'object' ? (raw as { commentaires?: unknown }).commentaires : undefined;
  if (!Array.isArray(list)) return undefined;
  return list
    .slice(-COMMENTS_MAX)
    .map(parseComment)
    .filter((c): c is ProposalComment => Boolean(c));
}

/** Le message dans la langue `lang` : traduit quand le service en a une version, tel qu'écrit sinon. */
export function commentIn(c: ProposalComment, lang: Language): ProposalCommentView {
  const version = lang !== c.lang ? c.translations?.[lang] : undefined;
  return version ? { ...c, text: version, translatedFrom: c.lang } : c;
}
