// « Retours et propositions » (Menu système > Aide et infos) : le seul formulaire des retours, où mènent
// aussi l'écran d'un plantage de VPX, la fiche technique et l'appli du téléphone :
// chaque porte peut y mener, sans y obliger. Une partie échouée et le Diagnostic d'une table ont
// en plus « Envoyer un rapport aux développeurs » : un appui, le problème déjà connu (openSendReport).
//   - L'accueil : le tableau public des propositions, les plus demandées d'abord, par nature (onglets) ;
//     chaque ligne nomme son auteur (18/11/2026). Start sur une proposition : son détail, où l'on vote,
//     qui l'a proposée et ceux qui la soutiennent. Puis « Proposer une idée », « Signaler un
//     problème » et le réglage des rapports de plantage automatiques.
//   - Le formulaire : la nature, le titre et la description (au clavier à l'écran ou au téléphone), le
//     rapport technique joint ou non ; les propositions proches s'affichent dès le titre écrit
//     (« Déjà proposé ? Votez plutôt »). « Publier » la rend publique tout de suite ; « Envoyer à
//     l'équipe seulement » n'en fait qu'un rapport privé.
//   - Au premier plantage : la question des rapports automatiques, retenue (core/feedback.ts).
// Le service : feedback-service.ts ; les textes publics sont masqués par le filtre de mots des salons.

import {
  borneCode,
  crashDue,
  crashSignature,
  createDraftKeeper,
  formatTime,
  maskWords,
  noteCrashSent,
  PROPOSAL_KIND_VIEW,
  PROPOSAL_KINDS,
  PROPOSAL_STATUS_VIEW,
  PROPOSAL_TITLE_MAX,
  PROPOSAL_TITLE_MIN,
  cleanProposalText,
  cleanProposalTitle,
  formatDate,
  isClosedProposal,
  isLanguage,
  LANGUAGE_NAMES,
  loadFeedbackState,
  locale,
  playerFlag,
  proposalIn,
  proposalOriginal,
  saveFeedbackState,
  similarProposals,
  formatSize,
  t,
  tLater,
  tn,
  TRANSLATED_FROM,
  type CrashConsent,
  type FeedbackPerson,
  type FeedbackState,
  type Proposal,
  type ProposalKind,
  type ProposalView,
  type ReportEnvelope,
  type CaptureShelf,
} from '@cyberpinball/core';
import { createProposalReplies } from './feedback-replies';
import type { FeedbackService } from './feedback-service';
import type { PickRequest } from './file-picker';
import type { Action, Built, Row } from './library';
import { addAttachments, addReadyAttachments, ATTACHMENTS_BYTES_MAX, ATTACHMENTS_COUNT_MAX, attachmentsSize, isImageName, refusalText, reportFile, type Attachment, type ShrinkImage } from './report-attachments';

/** Ce que le formulaire sait déjà en venant d'un plantage ou de la fiche technique. */
export interface FeedbackContext {
  /** Ligne d'en-tête du formulaire (« Glass Lagoon · VPX arrêté : accès mémoire (0xC0000005) »). */
  about?: string;
  table?: string;
  /** Plantage : sa signature, rappelée dans le rapport. */
  signature?: string;
  /** Rapport technique joint d'office (fiche technique, plantage). */
  attach?: boolean;
  /** Description déjà écrite (« Décrire le problème » de la fiche technique). */
  text?: string;
}

/**
 * Ce que sait l'écran « Envoyer un rapport aux développeurs » : un problème vu par Cyber Pinball
 * (partie échouée, Diagnostic d'une table), envoyé en un appui, sans rien écrire.
 */
export interface DevReport {
  /** Ligne du problème (« Glass Lagoon · VPX arrêté : accès mémoire (0xC0000005) »). */
  about: string;
  table?: string;
  /** Regroupe les rapports d'un même problème (crashSignature). */
  signature: string;
  /** Constats joints (Diagnostic d'une table), une ligne chacun. */
  findings?: string[];
  /** Le rapport automatique de ce plantage est déjà parti : seule la description du joueur reste à envoyer. */
  notified?: boolean;
  /**
   * Rien de connu ne décrit le problème (Diagnostic sans constat) : le rapport ne part qu'avec la
   * description du joueur ou un fichier joint. Sans elle, il n'apprend rien à l'équipe.
   */
  needsText?: boolean;
}

/**
 * Le rapport du Diagnostic d'une table : ses constats (titre et détail), ce qui vient d'être réparé, et
 * une signature qui regroupe les mêmes constats sur la même table. Sans constat, le joueur décrit ce
 * qu'il voit (needsText).
 */
export function doctorReport(table: { id: string; title: string }, findings: readonly { code: string; title: string; detail?: string }[], repaired: readonly string[] = [], launch: readonly { code: string; title: string; detail?: string }[] = []): DevReport {
  // `launch` : ce que le journal dit des parties récentes (journal-table.ts) ; il compte comme des constats, le Diagnostic d'aujourd'hui
  // ne voyant plus ce qu'une réparation avant la partie a déjà corrigé.
  findings = [...findings, ...launch];
  const codes = [...new Set(findings.map((f) => f.code))].sort();
  return {
    about: [table.title, t('Diagnostic'), findings.length ? tn(findings.length, '{n} constat', '{n} constats') : t('Aucun problème détecté')].join(' · '),
    table: table.title,
    signature: crashSignature('diagnostic', codes.join('+') || 'aucun', table.id),
    findings: [...findings.map((f) => (f.detail ? `${f.title} : ${f.detail}` : f.title)), ...repaired.map((fix) => t('Réparé : {fix}', { fix }))],
    ...(findings.length ? {} : { needsText: true }),
  };
}

/** Ce qu'a fait un plantage (crashed) : question à poser, rapport parti, déjà parti aujourd'hui, ou envois refusés. */
export type CrashOutcome = 'ask' | 'sent' | 'known' | 'off';

/**
 * Ce qu'un plantage change sur l'écran de la partie échouée : la question des rapports automatiques à
 * poser en quittant, ou, le rapport parti, l'encart « L'équipe a été prévenue 👌 » sous l'erreur
 * (frontend.js) et le flipper qui n'ajoute plus que des détails.
 */
export function noteCrashOutcome(message: { report?: { consent?: boolean; notified?: boolean } }, outcome: CrashOutcome): void {
  if (!message.report) return;
  if (outcome === 'ask') message.report.consent = true;
  if (outcome === 'sent' || outcome === 'known') message.report.notified = true;
}

export interface FeedbackMenuContext {
  dataDir: string;
  service: FeedbackService;
  version: string;
  language(): string;
  openCustom(build: () => Built, at?: number): void;
  /** Lecture d'un écran faite à son ouverture, gardée pour les touches qui suivent (library.ts). */
  kept?<T>(key: string, read: () => T): T;
  openSystem(): void;
  prompt(heading: string, label: string, value: string, done: (value: string | undefined) => void, lead?: string): void;
  showing(build: () => Built): boolean;
  /** Le rapport technique de la fiche (ZIP anonymisé), avec ce texte en description et ces fichiers joints. */
  techReport(text: string, files?: { name: string; data: Buffer }[]): Buffer | undefined;
  /** Le sélecteur de fichiers de Cyber Pinball (library.ts) : les pièces jointes d'un rapport privé. */
  pick?(request: Omit<PickRequest, 'done' | 'cancel'>): Promise<string[] | undefined>;
  /** Réduit une capture d'écran trop lourde (Electron nativeImage). */
  shrinkImage?: ShrinkImage;
  /** Le contenu du rapport, page de la fiche technique, avec son retour. */
  openReportContents?(back: () => void): void;
  /** La ligne discrète « Nous suivre » (follow-menu.ts), Retour revenant ici. */
  follow?(back: () => void): Action;
  /**
   * Les fils avec l'équipe (team-threads.ts) : chaque rapport qui part en ouvre un, où l'équipe peut
   * répondre ; son enveloppe reçoit le fil, sa clé de réponse et le pseudo (sauf anonymat).
   */
  threads?: { stamp(envelope: ReportEnvelope, title: string): ReportEnvelope };
  /** La ligne « Mes échanges avec l'équipe » (team-threads-menu.ts), Retour revenant ici. */
  threadsEntry?(back: () => void): Action;
  /** Le pseudo du joueur, dit sur les écrans d'envoi (« Avec votre pseudo Pilote »). */
  who?(): FeedbackPerson | undefined;
  /** Les captures prises au téléphone (report-captures.ts) : jointes d'elles-mêmes au rapport ouvert. */
  captures?: Pick<CaptureShelf, 'take' | 'onChange' | 'list' | 'touch'>;
  /**
   * Comment capturer les écrans pour ce rapport, dit dans ses fichiers joints : le téléphone connecté
   * ou non, le geste du menu en partie, et la connexion d'un téléphone (Retour revenant au formulaire).
   */
  captureHelp?: { phone(): boolean; inGameGesture(): string; connectPhone(back: () => void): void };
  log(line: string): void;
}

type Tab = 'all' | ProposalKind | 'mine';

interface Draft {
  kind: ProposalKind;
  title: string;
  text: string;
  attach: boolean;
  context: FeedbackContext;
  sending?: boolean;
  files: Attachment[];
  /** Ce qui n'a pas pu être joint, dit sous la liste jusqu'au prochain choix. */
  notice?: Row;
  accepts?: () => boolean;
  capturedOn?: string;
}

/** Commencé : un titre, des fichiers joints, ou une description écrite (pas seulement celle reçue). */
const draftStarted = (d: Draft): boolean => Boolean(d.title.trim() || d.files.length || (d.text.trim() && d.text !== (d.context.text ?? '')));

/** Les pièces jointes d'un écran (formulaire, rapport aux développeurs). */
interface AttachBox {
  files: Attachment[];
  notice?: Row;
  /** Les captures du téléphone y entrent-elles encore (faux une fois le rapport parti) ? */
  accepts?: () => boolean;
  /** La table jouée quand les captures jointes ont été prises (dite dans le formulaire et le rapport). */
  capturedOn?: string;
}

export function createFeedbackMenu(ctx: FeedbackMenuContext) {
  let state: FeedbackState = loadFeedbackState(ctx.dataDir);
  let tab: Tab = 'all';
  /** Les propositions faites ou pas retenues sont-elles montrées ? Non par défaut ; le choix tient jusqu'au redémarrage. */
  let showClosed = false;
  let current: (() => Built) | undefined;

  const save = () => {
    try {
      saveFeedbackState(ctx.dataDir, state);
    } catch {
      // Données en lecture seule : le réglage reste en mémoire.
    }
  };

  /** Rouvre l'écran montré, s'il l'est encore, quand la liste change. */
  function changed(): void {
    if (current && ctx.showing(current)) ctx.openCustom(current);
  }

  /** Les pièces jointes du dernier formulaire ouvert : les captures du téléphone y arrivent tant qu'il est montré. */
  let openBox: AttachBox | undefined;
  ctx.captures?.onChange(() => {
    if (openBox && current && ctx.showing(current) && absorbCaptures(openBox)) changed();
  });

  // ---------- Le rapport commencé, gardé le temps d'aller capturer le problème en partie ----------

  /** Le formulaire quitté sans envoi : repris d'« Reprendre ton rapport » (core/report-draft.ts). */
  const drafts = createDraftKeeper<Draft>({ started: draftStarted });
  const reportDraft = () => {
    const d = drafts.get();
    return d && d.kind !== 'feature' ? d : undefined;
  };
  /** Le téléphone dit « ton rapport en cours » : prévenu quand un rapport commence ou part. */
  let draftShown = false;
  const draftMoved = () => {
    const now = Boolean(reportDraft());
    if (now === draftShown) return;
    draftShown = now;
    ctx.captures?.touch();
  };
  const emptyReport = (): Draft => ({ kind: 'bug', title: '', text: '', attach: true, context: {}, files: [] });
  /** « Signaler un problème » : le rapport commencé s'il y en a un, sinon un nouveau. */
  function openReport(back: () => void): void {
    openForm(reportDraft() ?? emptyReport(), back);
  }
  /** Ce qui reprend un brouillon, dit sous son action : son titre et ses fichiers joints. */
  const draftDetail = (d: Draft) =>
    [d.title ? `« ${d.title} »` : t('Commencé, sans titre'), ...(d.files.length ? [tn(d.files.length, '{n} fichier joint', '{n} fichiers joints')] : []), t('gardé jusqu’à {time}', { time: formatTime(drafts.until() ?? Date.now()) })].join(' · ');

  /** Les captures prises en partie déjà rappelées au retour au menu : une seule fois chacune. */
  const reminded = new Set<string>();
  /**
   * Au retour d'une partie où des captures ont été prises (menu en partie ou téléphone) : les rappelle
   * une fois, avec « Reprendre ton rapport » ou « Écrire le rapport ». Faux s'il n'y a rien à rappeler.
   */
  function afterGame(back: () => void): boolean {
    const all = ctx.captures?.list() ?? [];
    if (!all.some((c) => c.table && !reminded.has(c.id))) return false;
    for (const c of all) reminded.add(c.id);
    const kept = reportDraft();
    const table = all.find((c) => c.table)?.table;
    console.log(`Retours : rappel de ${all.length} capture(s) au retour de la partie${kept ? ', rapport commencé' : ''}.`); // i18n-ignore : journal
    show(() => ({
      heading: t('Captures pour ton rapport'),
      icon: 'image',
      subheading: t('Retours et propositions'),
      sections: [
        {
          rows: [
            { icon: 'image', text: tn(all.length, '{n} capture en attente', '{n} captures en attente'), detail: table ? t('Prises sur {table} · gardées 2 heures, puis oubliées', { table }) : t('Gardées 2 heures, puis oubliées'), tone: 'info' },
            ...(kept ? [{ icon: 'alert' as const, text: kept.title ? `« ${kept.title} »` : t('Ton rapport commencé, sans titre'), detail: t('Elles le rejoindront dès que tu le reprends') }] : []),
          ],
        },
      ],
      actions: [
        { label: kept ? t('Reprendre ton rapport') : t('Écrire le rapport'), detail: kept ? draftDetail(kept) : t('Elles y seront jointes d’elles-mêmes'), icon: 'alert', tone: 'ok', key: 'captures:report', opens: false /* formulaire du rapport : un geste */, run: () => openReport(back) },
        { label: t('Plus tard'), detail: t('Elles t’attendent dans Retours et propositions › Signaler un problème'), icon: 'clock', key: 'captures:later', run: back },
      ],
      back,
    }));
    return true;
  }

  function show(build: () => Built, at?: number): void {
    current = build;
    ctx.openCustom(build, at);
  }

  // ---------- Langue : chaque proposition se lit dans celle du joueur ----------

  /** Propositions dont le joueur a demandé l'original (« Voir l'original »), le temps de la session. */
  const originals = new Set<string>();
  const myLanguage = () => {
    const lang = ctx.language();
    return isLanguage(lang) ? lang : 'fr';
  };
  /** La proposition dans la langue du joueur (traduite par le service), ou telle qu'écrite s'il l'a demandé. */
  const view = (p: Proposal): ProposalView => {
    const v = proposalIn(p, myLanguage());
    return originals.has(p.id) ? proposalOriginal(v) : v;
  };
  /** Les propositions telles que le joueur les lit : la liste, et les doublons comparés dans sa langue. */
  const viewed = () => ctx.service.list().map(view);
  /** Le fil de réponses d'une fiche (feedback-replies.ts). */
  const replies = createProposalReplies({ service: ctx.service, prompt: (...args) => ctx.prompt(...args), language: myLanguage, changed });
  /** « traduit du français », en fin de ligne de la liste. */
  const translatedNote = (p: ProposalView) => {
    if (!p.translatedFrom) return '';
    const s = TRANSLATED_FROM[p.translatedFrom]();
    return s.charAt(0).toLocaleLowerCase(locale()) + s.slice(1);
  };

  const consentLabel = (c: CrashConsent) => (c === 'yes' ? t('Oui') : c === 'no' ? t('Non') : t('Demander au prochain plantage'));

  // ---------- Pseudo ou anonymat, et le fil de chaque rapport ----------

  function setAnonymous(on: boolean): void {
    state = { ...state, anonymous: on };
    save();
    ctx.log(`Retours : rapports ${on ? 'anonymes' : 'avec le pseudo'}.`); // i18n-ignore : journal
  }

  /** Le rapport qui part : son fil ouvert, le pseudo joint sauf anonymat (team-threads.ts). */
  const stamped = (envelope: ReportEnvelope, title: string): ReportEnvelope => (ctx.threads ? ctx.threads.stamp(envelope, title) : envelope);

  /**
   * « Envoyé avec votre pseudo / anonymement », changé d'un appui et retenu pour les rapports suivants
   * (plantages automatiques compris). Dans les deux cas, l'équipe peut répondre.
   */
  function signatureAction(reopen: () => void): Action {
    const name = ctx.who?.()?.name;
    return {
      label: t('Envoyé'),
      detail: state.anonymous ? t('Anonymement · l’équipe peut quand même te répondre') : name ? t('Avec ton pseudo, {name} · l’équipe pourra te répondre', { name }) : t('Avec ton pseudo · l’équipe pourra te répondre'),
      icon: state.anonymous ? 'lock' : 'account',
      key: 'feedback:anonymous',
      run: () => {
        setAnonymous(!state.anonymous);
        reopen();
      },
    };
  }

  /** Après un envoi : le numéro de borne (fiche technique), que le joueur donne s'il écrit à l'équipe sur un réseau ou le forum. */
  const borneRow = (): Row => ({ icon: 'report', text: t('Ton numéro de borne : {code}', { code: borneCode(state.borne) }), detail: t('Donne-le si tu nous écris sur Facebook, YouTube ou le forum.'), tone: 'info' });
  /** La ligne de l'écran « Merci » : la réponse de l'équipe arrivera dans les messages. */
  const answerRow = (): Row => ({ icon: 'message', text: t('L’équipe peut te répondre'), detail: t('Sa réponse arrivera avec une notification, dans tes messages en attente et dans « Mes échanges avec l’équipe »'), tone: 'info' });

  // ---------- L'accueil : le tableau des propositions ----------

  function open(back: () => void = () => ctx.openSystem()): void {
    void ctx.service.refreshIfOld();
    const self = () => open(back);
    const build = (): Built => {
      const all = viewed();
      const net = ctx.service.net();
      const inTab = (id: Tab) => all.filter((p) => (id === 'all' ? true : id === 'mine' ? p.mine || p.voted : p.kind === id));
      const listed = (id: Tab) => inTab(id).filter((p) => showClosed || !isClosedProposal(p));
      const shown = listed(tab);
      const closed = inTab(tab).filter(isClosedProposal).length;
      const actions: Action[] = [];
      const rows: Row[] = shown.slice(0, 60).map((p) => {
        actions.push({ label: p.title, key: `feedback:${p.id}`, run: () => openProposal(p.id, self) });
        return proposalRow(p, actions.length - 1);
      });
      // Réalisées ou pas retenues : masquées par défaut, une ligne au bas de la liste les montre ou les cache.
      if (closed) {
        const label = showClosed ? t('Masquer les réalisées et pas retenues') : tn(closed, 'Voir {n} proposition réalisée ou pas retenue', 'Voir les {n} propositions réalisées ou pas retenues');
        actions.push({ label, key: 'feedback:closed', run: () => ((showClosed = !showClosed), self()) });
        rows.push({
          action: actions.length - 1,
          pick: true,
          icon: showClosed ? 'eye-off' : 'eye',
          text: label,
          detail: showClosed ? tn(closed, '{n} montrée dans la liste', '{n} montrées dans la liste') : t('Masquées pour voter sur ce qui reste à faire'),
          tone: 'quiet',
        });
      }
      const tabs: Built['tabs'] = (['all', ...PROPOSAL_KINDS, 'mine'] as Tab[]).map((id) => {
        const n = listed(id).length;
        actions.push({ label: tabLabel(id), key: `feedback-tab:${id}`, run: () => ((tab = id), self()) });
        return { label: tabLabel(id), count: String(n), current: tab === id, action: actions.length - 1 };
      });
      // Un brouillon gardé prend la place de l'entrée de sa nature : « Reprendre ton idée / ton rapport ».
      const kept = drafts.get();
      if (kept?.kind === 'feature') actions.push({ label: t('Reprendre ton idée'), detail: draftDetail(kept), icon: 'plus', tone: 'ok', key: 'feedback:idea', run: () => openForm(kept, self) });
      else actions.push({ label: t('Proposer une idée'), detail: t('Amélioration ou nouvelle fonction · publique, les autres joueurs votent'), icon: 'plus', tone: 'ok', key: 'feedback:idea', run: () => openForm({ kind: 'feature', title: '', text: '', attach: false, context: {}, files: [] }, self) });
      if (kept && kept.kind !== 'feature') actions.push({ label: t('Reprendre ton rapport'), detail: draftDetail(kept), icon: 'alert', tone: 'ok', key: 'feedback:bug', run: () => openForm(kept, self) });
      else actions.push({ label: t('Signaler un problème'), detail: t('Ce qui ne marche pas · rapport technique joint, lu par l’équipe seule'), icon: 'alert', key: 'feedback:bug', run: () => openForm(emptyReport(), self) });
      if (ctx.threadsEntry) actions.push(ctx.threadsEntry(self));
      actions.push({
        label: t('Rapports de plantage automatiques'),
        detail: consentLabel(state.crashes),
        icon: 'report',
        key: 'feedback:auto',
        run: () => {
          setConsent(state.crashes === 'yes' ? 'no' : 'yes');
          self();
        },
      });
      // Tutoriels et réponses ailleurs que sur la borne : une ligne discrète, avant Retour.
      if (ctx.follow) actions.push(ctx.follow(self));
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      // Rapports en attente (le dossier d'envoi relu) : à l'ouverture de l'écran, gardé pour les touches.
      const queued = ctx.kept ? ctx.kept('rapports-en-attente', () => ctx.service.queuedCount()) : ctx.service.queuedCount();
      return {
        heading: t('Retours et propositions'),
        icon: 'inbox',
        subheading:
          net === 'offline'
            ? t('Service injoignable : la liste reviendra quand la borne sera en ligne')
            : net === 'loading' && !all.length
              ? t('Lecture des propositions…')
              : tn(listed('all').length, '{n} proposition · les plus demandées d’abord', '{n} propositions · les plus demandées d’abord'),
        lead: queued
          ? tn(queued, 'Vote pour ce qui compte pour toi : l’équipe commence par le plus demandé. {n} rapport attend la connexion pour partir.', 'Vote pour ce qui compte pour toi : l’équipe commence par le plus demandé. {n} rapports attendent la connexion pour partir.')
          : t('Vote pour ce qui compte pour toi : l’équipe commence par le plus demandé.'),
        hint: t('Flippers : choisir · Valider : ouvrir, voter · Retour : revenir'),
        tabs,
        sections: shown.length
          ? [{ title: tab === 'mine' ? t('Proposées ou votées depuis cette borne') : t('Les plus demandées'), rows }]
          : rows.length
            ? [{ rows: [{ icon: 'info', text: t('Plus rien à faire ici'), detail: t('Tout est fait ou pas retenu'), tone: 'quiet' }, ...rows] }]
            : [{ rows: [{ icon: 'info', text: net === 'offline' ? t('Pas de liste sans connexion') : tab === 'mine' ? t('Rien proposé ni voté d’ici pour l’instant') : t('Aucune proposition ici pour l’instant'), detail: t('« Proposer une idée » : la tienne sera la première.'), tone: 'quiet' }] }],
        actions,
        back,
      };
    };
    show(build);
  }

  function tabLabel(id: Tab): string {
    if (id === 'all') return t('Toutes');
    if (id === 'mine') return t('Les miennes');
    return PROPOSAL_KIND_VIEW[id].label;
  }

  /** La pastille d'état d'une proposition : chaque état a son icône, sa couleur et son remplissage. */
  function statusChip(p: Proposal): NonNullable<Row['status']> {
    const look = PROPOSAL_STATUS_VIEW[p.status];
    return { text: look.label, icon: look.icon, tone: look.tone, fill: look.fill };
  }

  function proposalRow(p: ProposalView, action?: number): Row {
    return {
      ...(action !== undefined ? { action, pick: true } : {}),
      icon: PROPOSAL_KIND_VIEW[p.kind].icon,
      text: maskWords(p.title),
      detail: [PROPOSAL_KIND_VIEW[p.kind].label, p.author ? t('par {name}', { name: p.author.name }) : '', p.merged ? tn(p.merged, '{n} doublon regroupé', '{n} doublons regroupés') : '', p.comments ? tn(p.comments, '{n} réponse', '{n} réponses') : p.reply ? t('réponse de l’équipe') : '', translatedNote(p)].filter(Boolean).join(' · '),
      aside: tn(p.votes, '{n} vote', '{n} votes'),
      // L'état dans sa pastille, en tête du détail (« Nouvelle » comprise) ; le vote dans un badge.
      // La couleur de la ligne reste au choix courant.
      status: statusChip(p),
      ...(p.voted ? { badges: [t('✓ Voté')] } : {}),
    };
  }

  // ---------- Une proposition ----------

  /** Soutiens nommés montrés au plus sur la fiche ; les suivants se comptent avec les anonymes. */
  const SUPPORTERS_SHOWN = 60;

  /** Un joueur nommé : son drapeau devant son pseudo (sans pays : le drapeau Cyber Pinball). */
  const personRow = (who: FeedbackPerson, detail?: string): Row => ({ text: who.name, flag: playerFlag(who.country, locale()), ...(detail ? { detail } : {}) });

  /** La section « Ils la soutiennent » : les nommés, puis les autres comptés ; l'état du service sinon. */
  function supportersSection(p: Proposal): { title: string; rows: Row[] } {
    const { value, state } = ctx.service.supporters(p.id);
    if (!value)
      return {
        title: t('Ils la soutiennent'),
        rows: [{ icon: 'info', text: state === 'offline' ? t('Liste des soutiens injoignable') : t('Chargement des soutiens…'), detail: state === 'offline' ? t('Nouvel essai à la prochaine ouverture') : '', tone: 'quiet' }],
      };
    const total = value.people.length + value.others;
    const title = total ? t('Ils la soutiennent ({n})', { n: total }) : t('Ils la soutiennent');
    if (!total) return { title, rows: [{ icon: 'info', text: t('Personne d’autre pour l’instant'), detail: p.voted ? '' : t('Vote : ton pseudo s’affichera ici'), tone: 'quiet' }] };
    const shown = value.people.slice(0, SUPPORTERS_SHOWN);
    const rest = total - shown.length;
    const rows: Row[] = shown.map((who) => personRow(who));
    if (rest) rows.push({ icon: 'friends', text: shown.length ? tn(rest, 'et {n} autre joueur', 'et {n} autres joueurs') : tn(rest, '{n} joueur', '{n} joueurs'), detail: t('Votes donnés sans pseudo, avant novembre 2026'), tone: 'quiet' });
    return { title, rows };
  }

  function openProposal(id: string, back: () => void): void {
    const self = () => openProposal(id, back);
    show(() => {
      const found = ctx.service.list().find((x) => x.id === id);
      const p = found && view(found);
      if (!p) return { heading: t('Proposition introuvable'), icon: 'alert', sections: [{ rows: [{ icon: 'info', text: t('Elle a été retirée ou regroupée avec une autre.'), tone: 'quiet' }] }], actions: [{ label: t('Retour'), icon: 'back', run: back }], back };
      const actions: Action[] = [];
      const canVote = ctx.service.canWrite();
      actions.push(
        p.voted
          ? { label: t('Retirer mon vote'), detail: tn(p.votes, '{n} vote, le tien compris', '{n} votes, le tien compris'), icon: 'close', key: 'feedback:unvote', run: () => void ctx.service.vote(p.id, false).then(self) }
          : canVote
            ? { label: t('Voter pour cette proposition'), detail: t('Une voix par borne · ton pseudo s’affiche parmi ses soutiens'), icon: 'check', tone: 'ok', key: 'feedback:vote', run: () => void ctx.service.vote(p.id, true).then(self) }
            : { label: t('Voter pour cette proposition'), detail: t('Indisponible : la borne n’a pas encore sa clé de joueur'), icon: 'check', tone: 'quiet', key: 'feedback:vote', run: self },
      );
      const reply = replies.action(p, self);
      if (reply) actions.push(reply);
      // Traduite par le service : l'original à un appui (et retour à la traduction).
      const asWritten = originals.has(p.id);
      const translated = proposalIn(found!, myLanguage());
      const from = translated.translatedFrom ?? translated.replyTranslatedFrom ?? replies.translatedFrom(p.id);
      if (from)
        actions.push({
          label: asWritten ? t('Voir la traduction') : t('Voir l’original'),
          detail: asWritten ? LANGUAGE_NAMES[myLanguage()] : LANGUAGE_NAMES[from],
          icon: 'language',
          key: 'feedback:original',
          run: () => {
            if (asWritten) originals.delete(p.id);
            else originals.add(p.id);
            self();
          },
        });
      actions.push({ label: t('Retour'), icon: 'back', run: back });
      const rows: Row[] = [];
      if (p.text) rows.push({ icon: 'edit', text: maskWords(p.text) });
      if (p.translatedFrom) rows.push({ icon: 'language', text: TRANSLATED_FROM[p.translatedFrom](), detail: t('Traduction automatique · « Voir l’original » pour le texte de l’auteur'), tone: 'quiet' });
      else if (asWritten && translated.translatedFrom) rows.push({ icon: 'language', text: t('Texte original, tel que l’auteur l’a écrit'), tone: 'quiet' });
      const when = formatDate(p.at, { dateStyle: 'medium' });
      // L'auteur, nommé s'il a signé son pseudo (propositions d'avant le 18/11/2026 : sans nom).
      rows.push(
        p.author
          ? personRow(p.author, p.mine ? t('Proposée depuis cette borne le {when}', { when }) : t('A proposé le {when}', { when }))
          : { icon: 'account', text: p.mine ? t('Proposée depuis cette borne') : t('Auteur non nommé'), detail: t('Proposée le {when}', { when }), tone: 'quiet' },
      );
      // L'état : la même pastille que dans la liste, et ce qu'il veut dire.
      rows.push({ icon: 'info', text: t('Avancement'), status: statusChip(p), detail: PROPOSAL_STATUS_VIEW[p.status].meaning });
      return {
        heading: maskWords(p.title),
        icon: PROPOSAL_KIND_VIEW[p.kind].icon,
        subheading: [PROPOSAL_KIND_VIEW[p.kind].label, p.author ? t('par {name}', { name: p.author.name }) : '', tn(p.votes, '{n} vote', '{n} votes')].filter(Boolean).join(' · '),
        sections: [
          { rows },
          replies.section(p, asWritten),
          supportersSection(p),
        ],
        actions,
        back,
      };
    });
  }

  // ---------- Les pièces jointes (rapport privé seulement) ----------

  /**
   * « Joindre des fichiers… » (le sélecteur de fichiers de Cyber Pinball, aux flippers) et la liste
   * des fichiers joints, chacun retiré par Start. Ajoute ses actions à `actions` ; rend la section.
   */
  function attachmentsUi(box: AttachBox, reopen: () => void, actions: Action[], help = false): Built['sections'][number] | undefined {
    // Comment capturer les écrans pour ce rapport : en partie, au téléphone ; il attend qu'on revienne.
    const helpRows: Row[] = [];
    if (help && ctx.captureHelp) {
      const how = ctx.captureHelp;
      helpRows.push({ icon: 'image', text: t('Capturer les écrans en pleine partie'), detail: t('{gesture} ouvre le menu en partie : « Capturer les écrans pour un rapport ». Ce rapport t’attend 2 heures, les captures le rejoignent d’elles-mêmes', { gesture: how.inGameGesture() }), tone: 'info' });
      if (how.phone()) helpRows.push({ icon: 'phone', text: t('Ou depuis ton téléphone'), detail: t('Ouvre le menu ⋮ › Captures pour un rapport, au front-end ou en partie : les écrans de la borne, ou une photo'), tone: 'info' });
      else {
        actions.push({ label: t('Connecter un téléphone'), key: 'attach:phone', run: () => how.connectPhone(reopen) });
        helpRows.push({ action: actions.length - 1, pick: true, icon: 'phone', text: t('Connecter un téléphone'), detail: t('Pour capturer les écrans ou prendre une photo depuis le téléphone, même en pleine partie') });
      }
    }
    const top: Row[] = box.notice ? [box.notice] : [];
    if (box.capturedOn && box.files.length) top.push({ icon: 'image', text: t('Captures prises sur {table}', { table: box.capturedOn }), detail: t('Rappelé dans le rapport'), tone: 'info' });
    if (ctx.pick) {
      const full = box.files.length >= ATTACHMENTS_COUNT_MAX;
      const size = attachmentsSize(box.files);
      actions.push({
        label: t('Joindre des fichiers…'),
        detail: full
          ? t('Indisponible : {n} fichiers au plus ; retires-en un d’abord', { n: ATTACHMENTS_COUNT_MAX })
          : box.files.length
            ? t('{size} sur {max} · privé, lu par l’équipe seule', { size: formatSize(size), max: formatSize(ATTACHMENTS_BYTES_MAX) })
            : t('Captures d’écran, journaux, réglages · privé, lu par l’équipe seule'),
        icon: 'import',
        key: 'attach:pick',
        ...(full ? { tone: 'quiet' as const } : {}),
        run: () => (full ? reopen() : void pickAttachments(box, reopen)),
      });
    }
    if (!box.files.length && !top.length && !helpRows.length) return undefined;
    // Ce qui n'a pas été joint d'abord : sous les fichiers, une liste qui défile le cacherait. L'aide, après eux.
    const rows: Row[] = top;
    for (const f of box.files) {
      actions.push({ label: t('Retirer {file}', { file: f.name }), key: `attach:remove:${f.name}`, run: () => ((box.files = box.files.filter((x) => x !== f)), (box.notice = undefined), reopen()) });
      rows.push({
        action: actions.length - 1,
        pick: true,
        icon: isImageName(f.name) ? 'image' : 'report',
        text: f.name,
        detail: [formatSize(f.data.length), ...(f.shrunk ? [t('image réduite pour tenir')] : []), t('Valider : retirer')].join(' · '),
      });
    }
    rows.push(...helpRows);
    return { title: t('Fichiers joints · privés'), rows };
  }

  /**
   * Les captures prises au téléphone (report-captures.ts) rejoignent les fichiers joints de ce rapport,
   * autant qu'il en tient ; vrai si l'une l'a fait.
   */
  function absorbCaptures(box: AttachBox): boolean {
    if (!ctx.captures || (box.accepts && !box.accepts())) return false;
    const got = ctx.captures.take(ATTACHMENTS_COUNT_MAX - box.files.length, ATTACHMENTS_BYTES_MAX - attachmentsSize(box.files));
    if (!got.length) return false;
    box.files = addReadyAttachments(box.files, got);
    box.notice = undefined;
    box.capturedOn = got.find((c) => c.table)?.table ?? box.capturedOn;
    ctx.log(`Retours : ${got.length} capture(s) jointe(s) au rapport.`); // i18n-ignore : journal
    return true;
  }

  async function pickAttachments(box: AttachBox, reopen: () => void): Promise<void> {
    const paths = await ctx.pick!({
      title: t('Joindre des fichiers au rapport'),
      icon: 'import',
      purpose: tLater('Pièce jointe d’un rapport'),
      mode: 'files',
      start: 'desktop',
    });
    if (paths?.length) {
      const r = addAttachments(box.files, paths, ctx.shrinkImage);
      box.files = r.list;
      const refused = refusalText(r.refused);
      box.notice = refused ? { icon: 'alert', text: refused.text, detail: refused.detail, tone: 'warning' } : undefined;
      ctx.log(`Retours : ${r.list.length} pièce(s) jointe(s), ${r.refused.length} refusée(s).`); // i18n-ignore : journal
    }
    reopen();
  }

  // ---------- Le formulaire ----------

  /** Le formulaire, d'où que l'on vienne (menu, plantage, fiche technique, téléphone). */
  function openForm(draft: Draft, back: () => void): void {
    void ctx.service.refreshIfOld();
    const self = () => openForm(draft, back);
    draft.accepts = () => !draft.sending;
    openBox = draft;
    absorbCaptures(draft);
    drafts.keep(draft);
    draftMoved();
    show(() => {
      const kindRows: Row[] = [];
      const actions: Action[] = [];
      for (const k of PROPOSAL_KINDS) {
        actions.push({ label: PROPOSAL_KIND_VIEW[k].label, key: `feedback-kind:${k}`, run: () => ((draft.kind = k), (draft.attach = k === 'bug' ? true : draft.attach), self()) });
        kindRows.push({ action: actions.length - 1, pick: true, icon: PROPOSAL_KIND_VIEW[k].icon, text: PROPOSAL_KIND_VIEW[k].label, detail: PROPOSAL_KIND_VIEW[k].lead, check: draft.kind === k ? 'on' : 'off', ...(draft.kind === k ? { current: true } : {}) });
      }
      const title = cleanProposalTitle(draft.title);
      // Comparées dans la langue du joueur : une idée déjà proposée dans une autre langue est retrouvée.
      const near = draft.title.trim() ? similarProposals(`${draft.title} ${draft.text}`, viewed()) : [];
      const nearRows: Row[] = near.map((p) => {
        actions.push({ label: p.title, key: `feedback-near:${p.id}`, opens: false /* une ligne par proposition : donnée */, run: () => openProposal(p.id, self) });
        return proposalRow(p, actions.length - 1);
      });
      actions.push({
        label: t('Titre'),
        detail: draft.title ? `« ${draft.title} »` : t('{min} à {max} caractères · au clavier ou au téléphone', { min: PROPOSAL_TITLE_MIN, max: PROPOSAL_TITLE_MAX }),
        icon: 'edit',
        key: 'feedback:title',
        ...(draft.title ? {} : { attention: true }),
        run: () =>
          ctx.prompt(t('Titre'), t('En une phrase'), draft.title, (value) => {
            if (value !== undefined) draft.title = value.replace(/\s+/g, ' ').trim().slice(0, PROPOSAL_TITLE_MAX);
            self();
          }, draft.kind === 'bug' ? t('Ce qui ne marche pas, en une phrase : « Le DMD reste noir sur Glass Lagoon ».') : t('Ce que tu aimerais, en une phrase : « Trier les tables par fabricant ».')),
      });
      actions.push({
        label: t('Description'),
        detail: draft.text ? `« ${draft.text.length > 60 ? `${draft.text.slice(0, 60)}…` : draft.text} »` : t('Facultatif : les détails, depuis quand, sur quelle table'),
        icon: 'list',
        key: 'feedback:text',
        run: () =>
          ctx.prompt(t('Description'), t('Les détails'), draft.text, (value) => {
            if (value !== undefined) draft.text = cleanProposalText(value.slice(0, 2000)) ?? '';
            self();
          }, t('Visible de tous avec le titre si tu publies en public. Ni nom, ni adresse, ni numéro de téléphone.')),
      });
      actions.push({
        label: t('Joindre le rapport technique'),
        detail: draft.attach ? t('Oui · privé, lu par l’équipe seule, anonymisé') : t('Non'),
        icon: 'report',
        key: 'feedback:attach',
        run: () => ((draft.attach = !draft.attach), self()),
      });
      if (draft.attach && ctx.openReportContents) actions.push({ label: t('Voir le contenu du rapport'), icon: 'eye', key: 'feedback:contents', run: () => ctx.openReportContents!(self) });
      if (ctx.threads) actions.push(signatureAction(self));
      const filesSection = attachmentsUi(draft, self, actions, true);
      const ready = Boolean(title) && !draft.sending;
      const why = draft.sending ? t('Envoi en cours…') : !title ? t('Indisponible : écris d’abord un titre ({min} caractères au moins)', { min: PROPOSAL_TITLE_MIN }) : !ctx.service.canWrite() ? t('Indisponible : la borne n’a pas encore sa clé de joueur') : undefined;
      // Le privé d'abord : un problème signalé reste entre le joueur et l'équipe ; publier est un choix
      // de plus, nommé comme tel (« en public »). Le bouton mis en avant : privé pour un problème,
      // publié pour une idée (les autres joueurs votent).
      const privateReady = Boolean(draft.title || draft.text || draft.files.length) && !draft.sending;
      const publicReady = ready && ctx.service.canWrite();
      actions.push({
        label: t('Envoyer à l’équipe seulement'),
        detail: draft.sending ? t('Envoi en cours…') : privateReady ? t('Privé : rien n’est publié') : t('Indisponible : écris d’abord un titre ou une description'),
        icon: 'lock',
        ...(privateReady ? (draft.kind === 'bug' ? { tone: 'ok' as const } : {}) : { tone: 'quiet' as const }),
        key: 'feedback:private',
        sends: 'confirmation',
        run: () => (privateReady ? void send(draft, false, back) : self()),
      });
      actions.push({
        label: t('Publier en public'),
        detail: why ?? (near.length ? t('Visible de tous tout de suite · si l’une des propositions proches est la même, vote plutôt pour elle') : t('Visible de tous tout de suite · les autres joueurs pourront voter')),
        icon: 'upload',
        ...(publicReady ? (draft.kind === 'bug' ? {} : { tone: 'ok' as const }) : { tone: 'quiet' as const }),
        key: 'feedback:publish',
        sends: 'confirmation',
        run: () => (publicReady ? void send(draft, true, back) : self()),
      });
      const started = draftStarted(draft);
      if (started && !draft.sending)
        actions.push({
          label: t('Effacer ce brouillon'),
          detail: t('Titre, description et fichiers joints remis à vide'),
          icon: 'trash',
          key: 'feedback:clear',
          run: () => {
            Object.assign(draft, { title: '', text: draft.context.text ?? '', files: [], notice: undefined, capturedOn: undefined });
            drafts.clear();
            self();
          },
        });
      // Quitter n'efface rien : le rapport commencé attend qu'on revienne avec ses captures.
      actions.push({ label: t('Retour'), icon: 'back', ...(started && !draft.sending ? { detail: draft.kind === 'feature' ? t('Ton idée reste gardée jusqu’à {time} : « Reprendre ton idée »', { time: formatTime(drafts.until() ?? Date.now()) }) : t('Ton rapport reste gardé jusqu’à {time} : « Reprendre ton rapport »', { time: formatTime(drafts.until() ?? Date.now()) }) } : {}), run: back });
      const sections: Built['sections'] = [];
      if (draft.context.about) sections.push({ rows: [{ icon: 'alert', text: draft.context.about, detail: t('Rappelé dans le rapport'), tone: 'warning' }] });
      sections.push({ title: t('Nature'), options: true, rows: kindRows });
      if (nearRows.length) sections.push({ title: t('Déjà proposé ? Vote plutôt'), rows: nearRows });
      if (filesSection) sections.push(filesSection);
      return {
        heading: draft.kind === 'bug' ? t('Signaler un problème') : t('Proposer une idée'),
        icon: draft.kind === 'bug' ? 'alert' : 'plus',
        subheading: t('Retours et propositions'),
        lead: t('Envoyé à l’équipe seulement, tout reste privé. Publié en public, le titre et la description sont visibles de tous ; le rapport technique et les fichiers joints restent privés.'),
        hint: t('Flippers : choisir · Valider : écrire, changer, envoyer · Retour : revenir'),
        sections,
        actions,
        back,
      };
    });
  }

  function envelope(draft: Draft, proposal?: string): ReportEnvelope {
    const captured = draft.capturedOn && draft.files.length ? `[captures prises sur ${draft.capturedOn}]` : ''; // i18n-ignore : lu par l'équipe
    const text = [draft.title, draft.text, captured].filter(Boolean).join('\n\n');
    const table = draft.context.table ?? (draft.files.length ? draft.capturedOn : undefined);
    const joueur = [draft.title, draft.text].filter(Boolean).join('\n\n');
    return {
      v: 1,
      kind: 'report',
      ...(draft.context.signature ? { signature: draft.context.signature } : {}),
      ...(text ? { text } : {}),
      joueur,
      ...(proposal ? { proposal } : {}),
      ...(table ? { table } : {}),
      version: ctx.version,
      lang: ctx.language(),
      borne: state.borne,
      at: Date.now(),
    };
  }

  async function send(draft: Draft, publish: boolean, back: () => void): Promise<void> {
    draft.sending = true;
    changed();
    let id: string | undefined;
    let published: 'ok' | 'offline' | 'quota' | 'refused' | 'key' | undefined;
    if (publish) {
      const r = await ctx.service.propose(draft.kind, cleanProposalTitle(draft.title)!, cleanProposalText(draft.text) ?? '', ctx.language());
      published = r.ok ? 'ok' : r.why;
      id = r.ok ? r.id : undefined;
    }
    // Le rapport privé : demandé (joint), avec des fichiers joints, ou seul quand rien n'est publié.
    let report: 'sent' | 'queued' | 'failed' | undefined;
    if (draft.attach || draft.files.length || !publish || published !== 'ok') {
      const body = [draft.title, draft.text].filter(Boolean).join('\n\n');
      const { file, dropped } = reportFile((files) => ctx.techReport(body, files), draft.attach, draft.files);
      const env = envelope(draft, id);
      if (dropped) env.text = `${env.text ?? ''}\n[rapport technique trop lourd avec les pièces jointes, retiré]`.trim(); // i18n-ignore : lu par l'équipe
      report = await ctx.service.sendReport(stamped(env, draft.title || draft.context.about || draft.text.split('\n')[0] || PROPOSAL_KIND_VIEW[draft.kind].label), file);
    }
    draft.sending = false;
    // Parti (ou en file) : plus rien à reprendre. Non envoyé, le brouillon reste.
    if (report === 'sent' || report === 'queued' || published === 'ok') {
      if (drafts.get() === draft) drafts.clear();
      draftMoved();
    }
    openSent(draft, published, report, id, back);
  }

  function openSent(draft: Draft, published: string | undefined, report: string | undefined, id: string | undefined, back: () => void): void {
    const rows: Row[] = [];
    if (published === 'ok') rows.push({ icon: 'check', text: t('Proposition publiée'), detail: t('« {title} » · ton vote compte déjà', { title: draft.title }), tone: 'ok', badges: [t('✓ Publiée')] });
    else if (published === 'quota') rows.push({ icon: 'alert', text: t('Pas publiée : cinq propositions par jour au plus'), detail: t('Elle est partie à l’équipe en privé ; republie-la demain si tu veux que les autres votent.'), tone: 'warning' });
    else if (published) rows.push({ icon: 'alert', text: t('Pas publiée : le service ne répond pas'), detail: t('Elle part à l’équipe en privé dès que la borne est en ligne.'), tone: 'warning' });
    if (report === 'sent') rows.push({ icon: 'lock', text: draft.attach ? t('Rapport technique envoyé à l’équipe') : t('Message envoyé à l’équipe'), detail: draft.files.length ? tn(draft.files.length, 'Chiffré, avec {n} fichier joint : seule l’équipe peut le lire', 'Chiffré, avec {n} fichiers joints : seule l’équipe peut le lire') : t('Chiffré : seule l’équipe peut le lire'), tone: 'ok', badges: [t('✓ Envoyé')] });
    else if (report === 'queued') rows.push({ icon: 'clock', text: t('Envoi en attente'), detail: t('La borne n’est pas en ligne : il partira tout seul dès qu’elle le sera'), tone: 'info', badges: [t('En attente')] });
    else if (report === 'failed') rows.push({ icon: 'alert', text: t('Rapport non envoyé'), detail: t('Écriture impossible dans les données de la borne'), tone: 'error' });
    if (report === 'sent') rows.push(borneRow());
    if (ctx.threads && (report === 'sent' || report === 'queued')) rows.push(answerRow());
    const home = () => open(back);
    const thanks = (): Built => ({
      heading: t('Merci !'),
      icon: 'check',
      subheading: t('Retours et propositions'),
      sections: [{ rows }],
      actions: [
        ...(id ? [{ label: t('Voir ma proposition'), icon: 'eye' as const, tone: 'ok' as const, opens: false as const /* ma proposition : donnée */, run: () => openProposal(id, home) }] : []),
        { label: t('Toutes les propositions'), icon: 'inbox', ...(id ? {} : { tone: 'ok' as const }), run: home },
        // En attendant la réponse : les tutoriels et les questions, ailleurs que sur la borne.
        ...(ctx.follow ? [ctx.follow(() => show(thanks))] : []),
      ],
      // Le formulaire est derrière : Exit ramène au tableau, pas à un formulaire déjà envoyé.
      back: draft.context.signature ? back : home,
    });
    show(thanks);
  }

  // ---------- Plantages ----------

  function setConsent(c: CrashConsent): void {
    state = { ...state, crashes: c };
    save();
    ctx.log(`Retours : rapports de plantage automatiques ${c === 'yes' ? 'acceptés' : c === 'no' ? 'refusés' : 'à demander'}.`); // i18n-ignore : journal
  }

  /**
   * Un plantage : parti tout de suite avec l'accord (une fois par jour pour un même plantage).
   * 'ask' : la question n'a jamais été posée (l'appelant la pose, askConsent) ; 'sent' et 'known' :
   * les développeurs ont le rapport (parti maintenant, ou déjà aujourd'hui) et l'écran le dit ;
   * 'off' : envois refusés, l'écran propose de l'envoyer quand même.
   */
  function crashed(signature: string, table: string | undefined, about: string): CrashOutcome {
    if (state.crashes === 'ask') return 'ask';
    if (state.crashes !== 'yes') return 'off';
    if (!crashDue(state, signature)) return 'known';
    state = noteCrashSent(state, signature);
    save();
    void ctx.service.sendReport(stamped({ v: 1, kind: 'crash', signature, text: about, joueur: '', ...(table ? { table } : {}), version: ctx.version, lang: ctx.language(), borne: state.borne, at: Date.now() }, about), ctx.techReport(about));
    return 'sent';
  }

  // ---------- Envoyer un rapport aux développeurs ----------

  /**
   * Un appui suffit : le problème est déjà connu (partie échouée, Diagnostic d'une table), le rapport
   * technique part avec lui ; une description reste possible, jamais exigée. Un plantage dont le
   * rapport automatique est déjà parti (`notified`) le dit, et n'envoie que la description.
   */
  function openSendReport(report: DevReport, back: () => void): void {
    let text = '';
    let sending = false;
    let result: 'sent' | 'queued' | 'failed' | undefined;
    const box: AttachBox = { files: [] };
    const findings = report.findings ?? [];
    const send = async () => {
      sending = true;
      changed();
      const body = [report.about, ...findings.map((f) => `- ${f}`), ...(text ? ['', text] : [])].join('\n');
      // Déjà prévenus : le rapport technique est parti avec le rapport automatique, il ne repart pas ;
      // les fichiers joints, si.
      const { file, dropped } = reportFile((files) => ctx.techReport(body, files), !report.notified, box.files);
      const envelope: ReportEnvelope = { v: 1, kind: 'report', signature: report.signature, joueur: text, text: dropped ? `${body}\n[rapport technique trop lourd avec les pièces jointes, retiré]` : body, ...(report.table ? { table: report.table } : {}), version: ctx.version, lang: ctx.language(), borne: state.borne, at: Date.now() }; // i18n-ignore : lu par l'équipe
      result = await ctx.service.sendReport(stamped(envelope, report.about), file);
      sending = false;
      // Envoyé à la main : un « Oui » à la question des rapports automatiques ne le renvoie pas aujourd'hui.
      if (result !== 'failed') {
        state = noteCrashSent(state, report.signature);
        save();
      }
      ctx.log(`Retours : rapport aux développeurs (${report.signature}) : ${result}.`); // i18n-ignore : journal
      changed();
    };
    const build = (): Built => {
      const head: Row[] = [{ icon: 'alert', text: report.about, tone: 'warning' }];
      if (report.notified) head.push({ icon: 'check', text: t('Les développeurs ont été prévenus de ce plantage'), detail: t('Le rapport automatique est parti : ils vont l’examiner. Ce que tu faisais à ce moment les aidera.'), tone: 'ok', badges: [t('✓ Prévenus')] });
      const what: Row[] = report.notified
        ? [{ icon: 'edit', text: t('Ta description, ce plantage rappelé'), detail: t('Le rapport technique est déjà parti : il ne repart pas') }]
        : [
            ...(findings.length ? [{ icon: 'list' as const, text: t('Le diagnostic de la table'), detail: findings.slice(0, 3).join(' · ') + (findings.length > 3 ? ' …' : '') }] : []),
            { icon: 'report', text: t('La fiche technique, la santé de la borne et les journaux'), detail: t('Ce qu’envoie « Envoyer un rapport » de la fiche technique') },
          ];
      what.push({ icon: 'lock', text: t('Chiffré pour les développeurs, anonymisé'), detail: ctx.threads && !state.anonymous ? t('Ton pseudo seulement : ni le nom du PC, ni adresse IP, ni noms d’amis') : t('Ni ton nom, ni le nom du PC, ni adresse IP, ni noms d’amis'), tone: 'info' });
      const sections: Built['sections'] = [{ rows: head }];
      if (result === 'sent') sections.push({ rows: [{ icon: 'check', text: t('Rapport envoyé aux développeurs'), detail: box.files.length ? tn(box.files.length, 'Chiffré, avec {n} fichier joint : seuls les développeurs peuvent le lire. Ils vont l’examiner.', 'Chiffré, avec {n} fichiers joints : seuls les développeurs peuvent le lire. Ils vont l’examiner.') : t('Chiffré : seuls les développeurs peuvent le lire. Ils vont l’examiner.'), tone: 'ok', badges: [t('✓ Envoyé')] }] });
      else if (result === 'queued') sections.push({ rows: [{ icon: 'clock', text: t('Envoi en attente'), detail: t('La borne n’est pas en ligne : il partira tout seul dès qu’elle le sera'), tone: 'info', badges: [t('En attente')] }] });
      else if (result === 'failed') sections.push({ rows: [{ icon: 'alert', text: t('Rapport non envoyé'), detail: t('Écriture impossible dans les données de la borne'), tone: 'error' }] });
      else sections.push({ title: t('Ce qui part'), rows: what });
      if (result === 'sent') sections.push({ rows: [borneRow()] });
      if (ctx.threads && (result === 'sent' || result === 'queued')) sections.push({ rows: [answerRow()] });
      const actions: Action[] = [];
      if (result === 'sent' || result === 'queued') {
        actions.push({ label: t('Retour'), icon: 'back', tone: 'ok', run: back });
        // En attendant la réponse : les tutoriels et les questions, ailleurs que sur la borne.
        if (ctx.follow) actions.push(ctx.follow(() => show(build)));
      } else {
        // Déjà prévenus, ou rien de connu (Diagnostic sans constat) : le joueur dit d'abord ce qu'il voit.
        const wanted = report.notified || report.needsText;
        const ready = !sending && (!wanted || Boolean(text) || box.files.length > 0);
        actions.push({
          label: !report.notified ? t('Envoyer le rapport') : text || !box.files.length ? t('Envoyer ma description') : t('Envoyer mes fichiers'),
          detail: sending ? t('Envoi en cours…') : ready ? t('Aux développeurs · chiffré, anonymisé') : t('Indisponible : décris d’abord ce qui s’est passé, ou joins un fichier'),
          icon: 'upload',
          tone: ready ? 'ok' : 'quiet',
          key: 'devreport:send',
          sends: 'confirmation',
          run: () => (ready ? void send() : show(build)),
        });
        actions.push({
          label: t('Décrire ce qui s’est passé'),
          detail: text ? `« ${text.length > 60 ? `${text.slice(0, 60)}…` : text} »` : report.needsText ? t('À écrire : le diagnostic ne voit rien, dis ce qui ne va pas') : t('Facultatif : ce que tu faisais, depuis quand, ce que tu as essayé'),
          icon: 'edit',
          key: 'devreport:text',
          ...(wanted && !text ? { attention: true } : {}),
          run: () =>
            ctx.prompt(t('Description'), t('Les détails'), text, (value) => {
              if (value !== undefined) text = cleanProposalText(value.slice(0, 2000)) ?? '';
              show(build);
            }, t('Lue par les développeurs seuls. Ni nom, ni adresse, ni numéro de téléphone.')),
        });
        const filesSection = attachmentsUi(box, () => show(build), actions);
        if (filesSection) sections.push(filesSection);
        if (!report.notified && ctx.openReportContents) actions.push({ label: t('Voir le contenu du rapport'), icon: 'eye', key: 'devreport:contents', run: () => ctx.openReportContents!(() => show(build)) });
        if (ctx.threads) actions.push(signatureAction(() => show(build)));
        actions.push({ label: t('Retour'), icon: 'back', run: back });
      }
      return {
        heading: report.notified ? t('Ajouter des détails pour les développeurs') : t('Envoyer un rapport aux développeurs'),
        icon: 'report',
        ...(report.table ? { subheading: report.table } : {}),
        lead: report.notified ? undefined : t('Un rapport anonymisé aide les développeurs à corriger ce problème pour tout le monde.'),
        hint: t('Flippers : choisir · Valider : écrire, envoyer · Retour : revenir'),
        sections,
        actions,
        back,
      };
    };
    box.accepts = () => !sending && !result;
    openBox = box;
    absorbCaptures(box);
    show(build);
  }

  /** La question du premier plantage. `then` : là où l'on va ensuite (le menu, la roue). */
  function askConsent(signature: string, table: string | undefined, about: string, then: () => void): void {
    const answer = (c: CrashConsent) => {
      setConsent(c);
      if (c === 'yes') crashed(signature, table, about);
      then();
    };
    show(() => ({
      heading: t('Envoyer les rapports de plantage ?'),
      icon: 'report',
      subheading: about,
      lead: t('Un rapport anonymisé aide l’équipe à corriger ce plantage pour tout le monde. La réponse est retenue ; elle se change dans Retours et propositions.'),
      sections: [
        {
          title: t('Ce qui part'),
          rows: [
            { icon: 'report', text: t('La fiche technique, la santé de la borne et les journaux'), detail: t('Ce qu’envoie « Envoyer un rapport » de la fiche technique') },
            {
              icon: 'lock',
              text: t('Chiffré pour l’équipe, anonymisé'),
              detail: ctx.threads && !state.anonymous ? t('Ton pseudo seulement : ni le nom du PC, ni adresse IP, ni noms d’amis ; un même plantage une fois par jour au plus') : t('Ni ton nom, ni le nom du PC, ni adresse IP, ni noms d’amis ; un même plantage une fois par jour au plus'),
              tone: 'info',
            },
          ],
        },
      ],
      actions: [
        { label: t('Oui, à chaque plantage'), icon: 'check', tone: 'ok', key: 'consent:yes', run: () => answer('yes') },
        { label: t('Non'), icon: 'close', key: 'consent:no', run: () => answer('no') },
        // Le retour du formulaire ramène à la question, encore sans réponse.
        { label: t('Décrire ce qui s’est passé'), detail: t('Le formulaire, avec ce plantage déjà rappelé'), icon: 'edit', key: 'consent:describe', opens: false /* formulaire avec contexte : un geste */, run: () => openForm({ kind: 'bug', title: '', text: '', attach: true, context: { about, table, signature, attach: true }, files: [] }, () => askConsent(signature, table, about, then)) },
        ...(ctx.openReportContents ? [{ label: t('Voir le contenu du rapport'), icon: 'eye' as const, key: 'consent:contents', run: () => ctx.openReportContents!(() => askConsent(signature, table, about, then)) }] : []),
      ],
      back: then,
    }));
  }

  return {
    open,
    /** Le formulaire directement (plantage, fiche technique, téléphone) ; `kind` : la nature proposée. */
    openForm: (context: FeedbackContext, back: () => void, kind: ProposalKind = 'bug') => openForm({ kind, title: '', text: context.text ?? '', attach: context.attach ?? kind === 'bug', context, files: [] }, back),
    /** « Signaler un problème » (téléphone, rappel d'après-partie) : le rapport commencé, ou un nouveau. */
    openReport,
    /** Un rapport commencé attend d'être repris (le téléphone dit « ton rapport en cours »). */
    hasReportDraft: () => Boolean(reportDraft()),
    /** Au retour d'une partie : rappelle une fois les captures prises pendant ; faux s'il n'y en a pas. */
    afterGame,
    crashed,
    askConsent,
    /** « Envoyer un rapport aux développeurs » : écran d'une partie échouée, Diagnostic d'une table. */
    openSendReport,
    consent: () => state.crashes,
    /** Rapports anonymes (choix retenu) : lu par les fils avec l'équipe, changé aussi depuis leur liste. */
    anonymous: () => state.anonymous,
    setAnonymous,
    /** Le numéro de borne des rapports. */
    borne: () => state.borne,
    detail: () => {
      const n = ctx.service.list().length;
      return n ? tn(n, 'Vote et propose · {n} proposition', 'Vote et propose · {n} propositions') : t('Vote pour les idées des joueurs, propose les tiennes, signale un problème');
    },
    changed,
  };
}

export type FeedbackMenu = ReturnType<typeof createFeedbackMenu>;
