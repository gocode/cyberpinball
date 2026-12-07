// Le fil de réponses sur la fiche d'une proposition (07/12/2026) : l'équipe et les joueurs y écrivent
// à la suite. Lu à l'ouverture de la fiche ; « Répondre » ouvre le clavier, et ce qui est validé est
// publié tout de suite, visible de tous (le service : packages/service-telephone/commentaires.mjs).

import {
  cleanProposalText,
  COMMENT_MAX,
  commentIn,
  formatDateTime,
  locale,
  maskWords,
  playerFlag,
  t,
  tn,
  TRANSLATED_FROM,
  type Language,
  type ProposalComment,
  type ProposalCommentView,
  type ProposalView,
} from '@cyberpinball/core';
import type { FeedbackService } from './feedback-service';
import type { Action, Built, Row } from './library';

/** Messages montrés au plus sur la fiche, les plus récents ; les précédents se comptent en tête. */
const SHOWN = 60;

export interface ProposalRepliesContext {
  service: Pick<FeedbackService, 'comments' | 'comment' | 'canWrite'>;
  /** Le clavier : `done(undefined)` si le joueur renonce. */
  prompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
  language(): Language;
  /** Rouvre la fiche montrée, s'il y en a encore une : l'envoi finit peut-être après son départ. */
  changed(): void;
}

/** Ce que j'écris sur une proposition : le texte gardé tant qu'il n'est pas parti, et pourquoi. */
interface Mine {
  draft: string;
  sending?: boolean;
  notice?: Row;
}

export function createProposalReplies(ctx: ProposalRepliesContext) {
  const writing = new Map<string, Mine>();

  async function send(id: string, mine: Mine): Promise<void> {
    mine.sending = true;
    delete mine.notice;
    ctx.changed();
    const r = await ctx.service.comment(id, mine.draft, ctx.language());
    mine.sending = false;
    if (r.ok) writing.delete(id);
    else
      mine.notice = {
        icon: 'alert',
        text: r.why === 'quota' ? t('Assez de réponses pour aujourd’hui') : r.why === 'offline' ? t('Réponse non envoyée : service injoignable') : t('Réponse non envoyée : refusée par le service'),
        detail: t('Ton texte est gardé : « Répondre » pour réessayer'),
        tone: 'warning',
      };
    ctx.changed();
  }

  /** « Répondre » : absente tant que la borne n'a pas sa clé de joueur (le vote le dit déjà). */
  function action(p: ProposalView, reopen: () => void): Action | undefined {
    if (!ctx.service.canWrite()) return undefined;
    const mine = writing.get(p.id);
    return {
      label: t('Répondre'),
      detail: mine?.sending ? t('Envoi de ta réponse…') : t('Visible de tous, avec ton pseudo'),
      icon: 'message',
      key: 'feedback:reply',
      sends: true,
      run: () => {
        if (mine?.sending) return reopen();
        ctx.prompt(
          t('Répondre'),
          t('Ta réponse'),
          mine?.draft ?? '',
          (value) => {
            const text = value === undefined ? '' : (cleanProposalText(value.slice(0, COMMENT_MAX)) ?? '');
            reopen();
            if (!text) return;
            const next: Mine = { draft: text };
            writing.set(p.id, next);
            void send(p.id, next);
          },
          t('Publiée dès que tu valides, visible de tous. Ni nom, ni adresse, ni numéro de téléphone.'),
        );
      },
    };
  }

  /** La langue d'un message traduit du fil : sans elle, « Voir l'original » n'a pas lieu d'être. */
  function translatedFrom(id: string): Language | undefined {
    for (const c of ctx.service.comments(id).value ?? []) {
      const from = commentIn(c, ctx.language()).translatedFrom;
      if (from) return from;
    }
    return undefined;
  }

  const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase(locale()) + s.slice(1);

  function row(c: ProposalComment, asWritten: boolean): Row {
    const read: ProposalCommentView = asWritten ? c : commentIn(c, ctx.language());
    const from = read.translatedFrom;
    const who = c.team ? t('L’équipe') : c.mine ? t('Toi') : (c.author?.name ?? t('Un joueur'));
    return {
      ...(c.team ? { icon: 'message' as const, tone: 'info' as const } : c.author ? { flag: playerFlag(c.author.country, locale()) } : { icon: 'account' as const }),
      text: maskWords(read.text),
      detail: [who, c.at ? formatDateTime(c.at, { dateStyle: 'medium', timeStyle: 'short' }) : '', from ? lowerFirst(TRANSLATED_FROM[from]()) : ''].filter(Boolean).join(' · '),
    };
  }

  /**
   * La section « Réponses ». `p` : la proposition telle que le joueur la lit, dont la dernière réponse
   * de l'équipe tient lieu de fil tant qu'il n'est pas lu (service injoignable ou pas encore à jour).
   */
  function section(p: ProposalView, asWritten: boolean): Built['sections'][number] {
    const { value, state } = ctx.service.comments(p.id);
    const mine = writing.get(p.id);
    const pending: Row[] = mine?.sending ? [{ icon: 'info', text: maskWords(mine.draft), detail: t('Envoi de ta réponse…'), tone: 'quiet' }] : mine?.notice ? [mine.notice] : [];
    if (!value) {
      const kept: Row[] = p.reply
        ? [{ icon: 'message', text: maskWords(p.reply), detail: [t('L’équipe'), p.replyTranslatedFrom ? lowerFirst(TRANSLATED_FROM[p.replyTranslatedFrom]()) : ''].filter(Boolean).join(' · '), tone: 'info' }]
        : [];
      const status: Row = { icon: 'info', text: state === 'offline' ? t('Réponses injoignables') : t('Chargement des réponses…'), detail: state === 'offline' ? t('Nouvel essai à la prochaine ouverture') : '', tone: 'quiet' };
      return { title: t('Réponses'), rows: [...kept, status, ...pending] };
    }
    const title = value.length ? t('Réponses ({n})', { n: value.length }) : t('Réponses');
    if (!value.length && !pending.length) return { title, rows: [{ icon: 'info', text: t('Pas encore de réponse'), detail: ctx.service.canWrite() ? t('« Répondre » : écris la première') : '', tone: 'quiet' }] };
    const earlier = value.length - SHOWN;
    return {
      title,
      rows: [
        ...(earlier > 0 ? [{ icon: 'info' as const, text: tn(earlier, '{n} réponse plus ancienne', '{n} réponses plus anciennes'), tone: 'quiet' as const }] : []),
        ...value.slice(-SHOWN).map((c) => row(c, asWritten)),
        ...pending,
      ],
    };
  }

  return { action, section, translatedFrom };
}
