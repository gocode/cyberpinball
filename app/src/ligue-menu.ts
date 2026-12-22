// L'onglet « Ligue » de l'Arène (14/12/2026) : la semaine en cours (mon rang, mes points, le temps
// restant), ses trois tables et de quoi les jouer ou les installer, le classement, le vote pour la
// semaine suivante, et la règle. Le service arbitre (packages/service-telephone/ligue.mjs) ; la borne
// lit son état et envoie les scores (packages/core/src/ligue.ts). Sans saison, l'onglet reste grisé.
//
// Sans electron à l'exécution : les tests chargent ce module.

import {
  countryName,
  leagueWeekOf,
  LEAGUE_GRACE_MS,
  LEAGUE_WEEK_MS,
  locale,
  t,
  tn,
  verifyLeagueResult,
  type LeagueClient,
  type LeagueLine,
  type LeagueState,
  type LeagueTable,
  type PresenceTable,
  type RankingStore,
  type SocialState,
  type TableEntry,
} from '@cyberpinball/core';
import type { HubCardSpec, HubSectionSpec, HubTabSpec } from './hub-screen';
import type { TableRankings } from './table-rankings';

export interface LeagueMenuHost {
  client: Pick<LeagueClient, 'state' | 'me' | 'joined' | 'pending' | 'refresh' | 'join' | 'vote'>;
  net: { state(): SocialState; rankings(): RankingStore; country(): string | undefined };
  rankings: Pick<TableRankings, 'version'>;
  /** La table de la borne qui correspond à une table de la ligue (même jeu), si elle y est. */
  table(table: PresenceTable): TableEntry | undefined;
  play(table: TableEntry): void;
  /** Le fichier VPS reconnu de cette table de la borne (jeu et fichier) ; undefined : pas reconnue. */
  file?(table: TableEntry): { gameId: string; fileId: string } | undefined;
  /** Le nom de la version de la ligue, lu dans la base VPS de la borne (« v1.3 · VPW ») ; undefined : inconnu. */
  versionName?(table: LeagueTable): string | undefined;
  /** Installer la version de la ligue (son fichier VPS, sinon la fiche du jeu au catalogue). */
  install(table: LeagueTable): void;
  /** La borne parle-t-elle au service (profil en ligne) ? Sinon, seul l'état gardé se montre. */
  online(): boolean;
  /** Billes lues pour la ligue sur cette table (le 3 d'une ROM à carte non détaillée compte ici) ; 'pending' tant que la lecture n'est pas faite. */
  balls?(table: TableEntry, ready: () => void): number | 'pending' | undefined;
  /** Pourquoi une partie lancée d'ici ne compterait pas (partie-comptee.ts, la règle de l'envoi) ; undefined : elle compte. */
  notCounted?(): string | undefined;
  /** Clé qui vérifie les résultats clos ; par défaut celle du service (essais : la leur). */
  resultKey?: string;
  now?(): Date;
}

export interface LeagueMenu {
  tab(): HubTabSpec;
  sections(here: () => void): { sections: HubSectionSpec[]; empty?: { title: string; detail: string } };
}

/** Lignes du classement montrées ; la mienne s'ajoute quand elle est plus bas. */
const TOP = 10;
const DIVISIONS = ['argent', 'or', 'platine', 'diamant'] as const;

export function createLeagueMenu(host: LeagueMenuHost): LeagueMenu {
  const now = () => (host.now?.() ?? new Date()).getTime();
  const fmt = (n: number) => n.toLocaleString(locale()).replace(/ /g, ' ');
  const place = (n: number) => (n === 1 ? t('1er') : t('{n}e', { n }));
  /** Le constat du dernier geste (inscription, vote), jusqu'à la sortie de l'onglet. */
  let notice: { text: string; at: number } | undefined;
  const NOTICE_MS = 30_000;

  /** « 3 j 4 h », « 5 h 12 min », « 8 min ». */
  function left(ms: number): string {
    const min = Math.max(1, Math.ceil(ms / 60_000));
    if (min >= 1440) return t('{days} j {hours} h', { days: Math.floor(min / 1440), hours: Math.floor((min % 1440) / 60) });
    if (min >= 60) return t('{hours} h {minutes} min', { hours: Math.floor(min / 60), minutes: min % 60 });
    return t('{minutes} min', { minutes: min });
  }

  const points = (n: number) => tn(n, '{n} point', '{n} points');

  function line(l: LeagueLine, mine: string): HubCardSpec {
    const me = l.id === mine;
    return {
      key: `league:line:${l.id}`,
      title: `${place(l.rank)} · ${me ? t('Toi') : l.name}`,
      ...(l.country ? { detail: countryName(l.country, locale()) } : {}),
      aside: points(l.points),
    };
  }

  function standings(title: string, lines: LeagueLine[], note?: string): HubSectionSpec | undefined {
    if (!lines.length) return undefined;
    const mine = host.client.me();
    const shown = lines.slice(0, TOP);
    const own = lines.find((l) => l.id === mine);
    if (own && !shown.includes(own)) shown.push(own);
    return { title, ...(note ? { note } : {}), layout: 'list', cards: shown.map((l) => line(l, mine)) };
  }

  /** Une table de la semaine : la jouer si ma version est celle de la ligue, sinon l'installer. */
  function tableCard(table: LeagueTable, mine: LeagueLine | undefined, here: () => void): HubCardSpec {
    const entry = host.table({ title: table.title, vpsId: table.vpsId });
    const local = entry ? host.rankings.version(entry) : undefined;
    const versionName = table.version ?? host.versionName?.(table);
    const mineFile = entry && table.file ? host.file?.(entry) : undefined;
    // Même version : l'empreinte exacte, ou le même fichier VPS (un .vpx ou un script retouché reste la version de la ligue).
    const same = local?.state === 'ok' && (local.board === table.board || (mineFile?.gameId === table.vpsId && mineFile.fileId === table.file));
    const read = !same ? undefined : host.balls ? host.balls(entry!, here) : local.balls;
    const balls = typeof read === 'number' && read !== table.balls ? read : undefined;
    const played = mine?.tables?.find((x) => x.board === table.board);
    // « Prête » seulement si la partie comptera : la même règle que l'envoi du score (partie-comptee.ts).
    const notCounted = same ? host.notCounted?.() : undefined;
    const status = !entry
      ? t('Absente : Valider pour l’installer')
      : local?.state === 'pending'
        ? t('Version en calcul…')
        : !same
          ? versionName
            ? t('Version de la ligue : {v}. Valider pour l’installer', { v: versionName })
            : t('Ta version diffère de celle de la ligue : Valider pour l’installer')
          : balls
            ? t('Règle-la sur {n} billes par partie (tu es à {mine})', { n: table.balls, mine: balls })
            : read === 'pending'
              ? t('Version en calcul…')
              : !read
                ? t('Nombre de billes illisible sur ta borne : ton score ne comptera pas')
                : notCounted
                  ? notCounted
                  : played
                    ? t('Ton meilleur : {score}', { score: fmt(played.score) })
                    : t('Prête : Valider pour jouer');
    const kind = table.voted ? t('Choisie au vote') : table.kind === 'connue' ? t('Connue') : t('Découverte');
    const facts = [table.manufacturer, table.year ? String(table.year) : undefined, versionName ? t('version {v}', { v: versionName }) : undefined, tn(table.balls, '{n} bille', '{n} billes')];
    return {
      key: `league:table:${table.board}`,
      eyebrow: kind,
      icon: !entry || (!same && local?.state !== 'pending') ? 'download' : 'gamepad',
      title: table.title,
      detail: `${status} · ${facts.filter(Boolean).join(' · ')}`,
      ...(played ? { aside: points(played.points) } : {}),
      run: () => {
        if (entry && same) host.play(entry);
        else if (!entry || local?.state !== 'pending') host.install(table);
      },
    };
  }

  function join(here: () => void): void {
    const state = host.net.state();
    const key = state.key.publicKey;
    const country = host.net.country();
    notice = { text: t('Inscription en cours…'), at: now() };
    void host.client.join({ name: state.name, ...(country ? { country } : {}) }, host.net.rankings().scores.filter((s) => s.key === key)).then((answer) => {
      notice = { text: answer === 'ok' ? t('Inscription faite : tes scores de la semaine comptent') : answer === 'offline' ? t('Le serveur de la ligue ne répond pas : réessaie plus tard') : t('Inscription refusée par le serveur de la ligue'), at: now() };
      here();
    });
    here();
  }

  function vote(board: string, title: string, here: () => void): void {
    void host.client.vote(board).then((answer) => {
      notice = { text: answer === 'ok' ? t('Vote enregistré : {table}', { table: title }) : t('Vote non enregistré : réessaie plus tard'), at: now() };
      here();
    });
  }

  /** La carte de tête : où en est la saison, et ma place. */
  function hero(state: LeagueState, here: () => void): HubCardSpec {
    const season = state.saison!;
    const n = leagueWeekOf(season, now());
    const said = notice && now() - notice.at < NOTICE_MS ? notice.text : undefined;
    if (n < 1) return { key: 'league:soon', icon: 'clock', eyebrow: t('Saison d’essai'), tone: 'meta', title: t('Elle commence dans {time}', { time: left(season.debut - now()) }), detail: tn(season.semaines, '{n} semaine, une seule division', '{n} semaines, une seule division') };
    const mineId = host.client.me();
    const joined = host.client.joined();
    if (n > season.semaines) {
      const own = state.classement?.find((l) => l.id === mineId);
      return { key: 'league:over', icon: 'trophy', eyebrow: t('Saison d’essai terminée'), tone: 'meta', title: own ? t('Tu finis {rank} sur {n}', { rank: place(own.rank), n: state.classement!.length }) : t('Le classement final est ci-dessous') };
    }
    const week = state.ouvertes?.find((w) => w.n === n);
    const own = week?.classement.find((l) => l.id === mineId);
    const remaining = t('clôture dans {time}', { time: left(season.debut + n * LEAGUE_WEEK_MS - now()) });
    const eyebrow = `${t('Semaine {n} sur {total}', { n, total: season.semaines })} · ${remaining}`;
    if (!joined) {
      const off = host.net.state().shareScores === false || !host.net.state().enabled ? t('Partage désactivé') : undefined;
      return {
        key: 'league:join',
        eyebrow,
        tone: 'signal',
        icon: 'trophy',
        title: t('Trois tables par semaine, contre les autres joueurs'),
        detail: said ?? t('En t’inscrivant, ton pseudo et tes scores sur les tables de la ligue partent au serveur de la ligue'),
        buttons: [{ label: t('Rejoindre la ligue'), key: 'join', primary: true, ...(off ? { off } : {}), run: () => join(here) }],
      };
    }
    const played = own?.tables?.length;
    const pending = host.client.pending();
    return {
      key: 'league:me',
      eyebrow,
      tone: 'signal',
      icon: 'trophy',
      title: played ? t('Tu es {rank} sur {n}, {points}', { rank: place(own.rank), n: week!.classement.length, points: points(own.points) }) : t('Joue une des trois tables pour marquer'),
      detail: said ?? (pending ? tn(pending, '{n} score à envoyer au serveur de la ligue', '{n} scores à envoyer au serveur de la ligue') : t('1 point par joueur battu, plus 1 pour avoir joué')),
    };
  }

  function sections(here: () => void): { sections: HubSectionSpec[]; empty?: { title: string; detail: string } } {
    if (host.online()) void host.client.refresh().then((changed) => changed && here());
    const state = host.client.state();
    const season = state.saison;
    if (!season) return { sections: [], empty: { title: t('Aucune saison en cours'), detail: t('La ligue s’affichera ici à son ouverture') } };
    const n = leagueWeekOf(season, now());
    const mineId = host.client.me();
    const joined = host.client.joined();
    const week = state.ouvertes?.find((w) => w.n === n);
    const out: HubSectionSpec[] = [{ layout: 'hero', cards: [hero(state, here)] }];

    if (week) {
      const own = week.classement.find((l) => l.id === mineId);
      out.push({ title: t('Les tables de la semaine'), note: t('Tes 2 meilleures comptent'), layout: 'list', cards: week.tables.map((x) => tableCard(x, own, here)) });
    }
    // La semaine finie, pas encore close : les scores d'une borne qui était hors ligne arrivent encore.
    for (const late of state.ouvertes ?? []) {
      if (late.n >= n || now() >= late.fin + LEAGUE_GRACE_MS) continue;
      const s = standings(t('Semaine {n}, avant clôture', { n: late.n }), late.classement, t('encore {time}', { time: left(late.fin + LEAGUE_GRACE_MS - now()) }));
      if (s) out.push(s);
    }
    if (week) {
      const s = standings(t('Classement de la semaine'), week.classement, tn(week.classement.length, '{n} joueur', '{n} joueurs'));
      if (s) out.push(s);
    }

    // Les semaines closes ne se montrent que signées par le service.
    const results = (state.resultats ?? []).flatMap((r) => verifyLeagueResult(r, host.resultKey) ?? []);
    if (results.length) {
      const s = standings(t('Classement de la saison'), state.classement ?? [], n > season.semaines ? t('la moins bonne semaine retirée') : undefined);
      if (s) out.push(s);
      out.push({
        title: t('Semaines closes'),
        layout: 'list',
        cards: results.map((r) => {
          const first = r.classement.filter((l) => l.rank === 1 && l.points > 0);
          const own = r.classement.find((l) => l.id === mineId);
          return {
            key: `league:closed:${r.n}`,
            icon: 'trophy' as const,
            title: t('Semaine {n}', { n: r.n }),
            detail: first.length ? t('1er : {names}', { names: first.map((l) => (l.id === mineId ? t('Toi') : l.name)).join(', ') }) : t('Personne n’a joué'),
            ...(own ? { aside: `${place(own.rank)} · ${points(own.points)}` } : {}),
          };
        }),
      });
    }

    if (joined && state.vote?.length && state.semaine) {
      out.push({
        title: t('Vote pour la semaine prochaine'),
        layout: 'list',
        cards: state.vote.map((v) => ({ key: `league:vote:${v.board}`, title: v.title, aside: tn(v.voix, '{n} voix', '{n} voix'), run: () => vote(v.board, v.title, here) })),
      });
    }

    out.push({
      title: t('Ensuite, les divisions'),
      note: t('après la saison d’essai'),
      layout: 'chips',
      cards: DIVISIONS.map((d) => ({ key: `league:division:${d}`, insigne: d, title: { argent: t('Argent'), or: t('Or'), platine: t('Platine'), diamant: t('Diamant') }[d] })),
    });
    return { sections: out };
  }

  return {
    tab: () => ({ id: 'league', label: t('Ligue'), icon: 'list', ...(host.client.state().saison ? {} : { disabled: t('Bientôt') }) }),
    sections,
  };
}
