// « Depuis une autre installation » (Ajouter une table) : les tables d'une installation
// existante (PinUP Popper, PinballX, VPX rangé à l'ancienne) sont listées une par une ; on coche
// celles qu'on veut, et seules celles-là passent par le plan d'ajout, avec tout ce qui les
// accompagne ailleurs dans l'installation (PuP-Pack, ROM, couleurs, sons, dossier DMD, médias :
// installationCompanions, appelé par le plan d'ajout). Rien n'est copié avant « Installer » ;
// l'installation d'origine n'est jamais modifiée. Sur le même disque que Cyber Pinball, les gros
// fichiers sont liés plutôt que copiés (liens physiques, hardlink.ts) : aucune place en plus. Cœur : packages/core/src/installation.ts.

// Index de recherche (18/12/2026) : `opens: false` marque un écran par donnée (une table, un fichier, un téléchargement, un créateur…), de geste ou de confirmation : rien à y chercher (system-index.ts).
import * as path from 'node:path';
import {
  alreadyInstalled,
  findInstallation,
  formatList,
  importDiskEstimate,
  indexInstallationMedias,
  knownTableInstallations,
  listInstallationTables,
  canLink,
  sameVolume,
  t,
  tn,
  type ImportDiskEstimate,
  type InstallationLayout,
  type InstallationTable,
  type TableEntry,
} from '@cyberpinball/core';
import { rememberMenuFacts } from './menu-versions';
import type { Action, Built, Row } from './library';
import { onGesture } from './gesture-flash';
import { installationHints } from './installation-hints';
import { importDiskRows, importDiskSummary } from './import-disque';

export interface InstallationImportHost {
  /** Racine de Cyber Pinball : jamais prise pour une autre installation. */
  root(): string | undefined;
  tables(): TableEntry[];
  pickFolder(): Promise<string | undefined>;
  openCustom(build: () => Built, at?: number): void;
  /** L'écran affiché est-il celui construit par `build` ? */
  isOpen(build: () => Built): boolean;
  cursor(): number;
  task(message: string, work: () => Promise<void> | void): Promise<void>;
  /** Plan d'ajout de ces .vpx (copiés) ; « Annuler » y revient par `back`. */
  /** `vpxHints` : l'exécutable de VPX qui jouait chaque .vpx dans l'installation (chemin en minuscules). */
  install(paths: string[], back: () => void, vpxHints?: Map<string, string>, collect?: { layout: InstallationLayout; vpx: string[] }): void;
  /** Les collections personnelles existent-elles (pas de collections : rien à proposer) ? */
  canCollect(): boolean;
  /** Après l'installation : une collection par liste de lecture de Popper dont une table vient d'être reprise (popper-collections-menu.ts). */
  collect(layout: InstallationLayout, vpx: string[]): Row[];
  /** « Chercher sur le web… » de l'écran (ADD_SCREENS), `after` : le redessine. */
  web(after: () => void): Action;
  /** Retour à « Ajouter une table ». */
  back(): void;
}

/** Une liste : l'installation lue, ses tables et celles qui sont cochées. */
interface Listing {
  layout: InstallationLayout;
  tables: InstallationTable[];
  checked: Set<string>;
  /** Toutes les tables du disque, et pas seulement celles que le menu d'origine joue (listes de lecture). */
  all: boolean;
  /** Après l'installation, créer (ou compléter) une collection par liste de lecture de Popper dont une table est reprise. */
  collections: boolean;
  /** Index des médias et tailles déjà mesurées : cocher une table de plus ne relit rien (importdisque.ts). */
  medias: ReturnType<typeof indexInstallationMedias>;
  sizes: Map<string, number>;
  parts: Map<string, string[]>;
  /** Le dessin de l'écran affiché, et la mesure de fond de l'annonce du disque (importdisque.ts). */
  build?: () => Built;
  measuring?: ReturnType<typeof setTimeout>;
}

export function createInstallationImport(host: InstallationImportHost) {
  let listing: Listing | undefined;
  let notice: string | undefined;
  // Montré à chaque dessin jusqu'au geste suivant, jamais effacé par build() (gesture-flash.ts).
  onGesture(() => (notice = undefined));
  const exclude = () => [host.root()].filter((r): r is string => Boolean(r));

  /** Point d'entrée : l'installation trouvée sur ce PC s'ouvre directement ; sinon on la choisit. */
  function open(): void {
    const found = knownTableInstallations(['C:', 'D:', 'E:', 'F:'], exclude(), installationHints());
    if (found.length === 1) return openTables(found[0]!);
    host.openCustom(() => buildPlaces(found));
  }

  function buildPlaces(found: InstallationLayout[]): Built {
    const actions: Action[] = found.map((f) => ({ label: f.root, detail: t('Tables : {dir}', { dir: f.tables }), opens: false as const, run: () => openTables(f) }));
    actions.push(
      { label: t('Choisir un dossier…'), detail: t('La racine de l’installation, son dossier Tables ou PinUPSystem'), icon: 'folder', run: () => void choose() },
      host.web(() => host.openCustom(() => buildPlaces(found), host.cursor())),
      { label: t('Retour'), icon: 'back', run: () => host.back() },
    );
    const rows: Row[] = found.map((f, i) => ({ text: f.root, detail: placeDetail(f), action: i }));
    return {
      heading: t('Reprendre une table d’une autre installation'),
      icon: 'import',
      lead: lead(),
      sections: [
        ...noticeSection(),
        { title: t('Installations trouvées sur ce PC'), rows: rows.length ? rows : [{ text: t('Aucune aux emplacements habituels'), detail: t('« Choisir un dossier… » : la racine de l’installation, son dossier Tables ou PinUPSystem.'), tone: 'quiet' }] },
      ],
      actions,
      back: () => host.back(),
    };
  }

  async function choose(): Promise<void> {
    const dir = await host.pickFolder();
    if (!dir) return open();
    const layout = findInstallation(dir, exclude(), installationHints());
    if (layout) return openTables(layout);
    notice = t('« {dir} » : aucune installation reconnue (ni VPinMAME, ni VPX, ni PinUPSystem, ni PinballX, ni PinballY autour d’un dossier de tables). Pour une table rangée dans son propre dossier, « Choisir un dossier… » de « Ajouter une table » suffit.', { dir });
    host.openCustom(() => buildPlaces(knownTableInstallations(['C:', 'D:', 'E:', 'F:'], exclude(), installationHints())));
  }

  function openTables(layout: InstallationLayout, at = 0): void {
    void host.task(t('Lecture de l’installation…'), () => {
      if (!listing || listing.layout.tables !== layout.tables) {
        const medias = indexInstallationMedias(layout);
        listing = { layout, tables: listInstallationTables(layout, medias), checked: new Set(), all: false, collections: true, medias, sizes: new Map(), parts: new Map() };
      }
      show(listing!, at);
    });
  }

  /** Affiche la liste ; le même dessin sert à la remettre à jour quand la mesure de fond a fini. */
  function show(l: Listing, at?: number): void {
    const build = () => buildTables(l);
    l.build = build;
    host.openCustom(build, at);
  }

  /** Mesure de fond : tranches de 200 ms entre deux passages de la boucle d'événements, l'écran reste libre ; fini, l'annonce est remplacée par le chiffre complet. */
  function measureInBackground(l: Listing, chosen: InstallationTable[], root: string): void {
    if (l.measuring) clearTimeout(l.measuring);
    l.measuring = setTimeout(() => {
      l.measuring = undefined;
      if (!l.build || !host.isOpen(l.build)) return;
      const next = importDiskEstimate(l.layout, chosen, root, { medias: l.medias, sizes: l.sizes, partsCache: l.parts, budgetMs: 200 });
      if (next.partial) measureInBackground(l, chosen, root);
      else show(l, host.cursor());
    }, 20);
  }

  function buildTables(l: Listing): Built {
    const installed = host.tables().map((e) => ({ title: e.title, manufacturer: e.info.Info?.Manufacturer ?? e.manufacturer, year: e.info.Info?.Year ?? e.year, files: [e.file] }));
    const actions: Action[] = [];
    const rows: Row[] = [];
    const redraw = () => show(l, host.cursor());
    let present = 0;
    // Le menu d'origine dit quelles tables il joue (listes de lecture de Popper, tables activées de
    // PinballX ou PinballY) : seules celles-là d'abord, les autres sur demande.
    const knows = l.tables.some((tb) => tb.active !== undefined);
    const played = l.tables.filter((tb) => tb.active);
    const shown = knows && !l.all && played.length ? played : l.tables;
    for (const table of shown) {
      const here = alreadyInstalled(table, installed);
      if (here) present++;
      const checked = l.checked.has(table.vpx);
      const index =
        actions.push({
          label: table.title,
          key: `vpx:${table.vpx}`,
          run: () => {
            if (checked) l.checked.delete(table.vpx);
            else l.checked.add(table.vpx);
            redraw();
          },
        }) - 1;
      const name = [table.manufacturer, table.year].filter(Boolean).join(' ');
      const seen = [table.backglass ? t('fronton') : undefined, table.medias ? tn(table.medias, '{n} média', '{n} médias') : undefined].filter((x): x is string => Boolean(x));
      rows.push({
        text: name ? `${table.title} (${name})` : table.title,
        detail: [
          path.relative(l.layout.tables, table.vpx),
          seen.length ? formatList(seen) : undefined,
          table.playlists.length ? t('Listes : {lists}', { lists: formatList(table.playlists) }) : knows ? t('Dans aucune liste de lecture') : undefined,
        ]
          .filter(Boolean)
          .join(' · '),
        // Cochée ou non, en toutes lettres : jamais l'icône seule ; « déjà dans la borne » à côté.
        badges: [checked ? t('Cochée') : t('Non cochée'), ...(here ? [t('Déjà dans la borne')] : [])],
        tone: checked ? 'ok' : here ? 'quiet' : undefined,
        icon: checked ? 'check' : 'close',
        action: index,
        pick: true,
      });
    }
    const chosen = l.tables.filter((tb) => l.checked.has(tb.vpx));
    const root = host.root();
    const disk = chosen.length && root ? importDiskEstimate(l.layout, chosen, root, { medias: l.medias, sizes: l.sizes, partsCache: l.parts }) : undefined;
    if (disk?.partial && root) measureInBackground(l, chosen, root);
    else if (l.measuring) {
      clearTimeout(l.measuring);
      l.measuring = undefined;
    }
    // Popper : les listes des tables cochées deviennent des collections, sous le même nom, à l'installation.
    const popperNames = (l.layout.popperLists ?? []).map((p) => p.name).filter((name) => chosen.some((tb) => tb.playlists.includes(name)));
    const collect = host.canCollect() && l.collections && popperNames.length > 0;
    actions.push({
      label: chosen.length ? tn(chosen.length, 'Reprendre la table cochée', 'Reprendre les {n} tables cochées') : t('Aucune table cochée'),
      detail: chosen.length ? [disk ? importDiskSummary(disk) : undefined, t('Avec son dossier, son PuP-Pack, sa ROM, ses couleurs, ses sons, sa musique et ses médias : le plan d’ajout montre tout avant d’installer')].filter(Boolean).join(' · ') : t('Valider sur une table la coche ou la décoche'),
      icon: 'table-add',
      tone: chosen.length ? 'ok' : undefined,
      run: () => {
        if (!chosen.length) return redraw();
        rememberMenuFacts(chosen);
        host.install(
          chosen.map((c) => c.vpx),
          () => openTables(l.layout),
          // Le VPX qui jouait chaque table (Popper : son émulateur et son ALTEXE) : le plan d'installation le reprend
          // s'il est dans Autres versions de VPX (autres-vpx.ts).
          new Map(chosen.flatMap((c) => (c.vpxExe ? [[c.vpx.toLowerCase(), c.vpxExe] as const] : []))),
          collect ? { layout: l.layout, vpx: chosen.map((c) => c.vpx) } : undefined,
        );
      },
    });
    if (host.canCollect() && popperNames.length) {
      actions.push({
        label: l.collections ? t('Créer aussi les collections de ses listes : oui') : t('Créer aussi les collections de ses listes : non'),
        detail: l.collections
          ? t('Après l’installation : {lists}, sous le même nom, dans l’ordre de la liste ; une collection du même nom est complétée, jamais écrasée', { lists: formatList(popperNames.map((name) => `« ${name} »`)) })
          : t('Valider pour que les listes de Popper des tables cochées deviennent des collections'),
        icon: 'list',
        run: () => ((l.collections = !l.collections), redraw()),
      });
    }
    if (chosen.length) actions.push({ label: t('Tout décocher'), icon: 'broom', run: () => (l.checked.clear(), redraw()) });
    // Une liste de lecture du menu d'origine se coche d'un coup.
    const lists = new Map<string, InstallationTable[]>();
    for (const tb of l.tables) for (const name of tb.playlists) lists.set(name, [...(lists.get(name) ?? []), tb]);
    for (const [name, members] of [...lists].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'fr'))) {
      const missing = members.filter((tb) => !l.checked.has(tb.vpx));
      actions.push({
        label: t('Cocher la liste « {name} »', { name }),
        detail: missing.length ? tn(members.length, '{n} table', '{n} tables') : t('Déjà toutes cochées'),
        icon: 'check',
        run: () => (members.forEach((tb) => l.checked.add(tb.vpx)), redraw()),
      });
    }
    if (knows && played.length && played.length < l.tables.length) {
      actions.push(
        l.all
          ? { label: t('Seulement les tables de tes listes de lecture'), detail: tn(played.length, '{n} table', '{n} tables'), icon: 'filter', run: () => ((l.all = false), redraw()) }
          : { label: t('Montrer toutes les tables du disque'), detail: t('{n} de plus, absentes des listes de lecture', { n: l.tables.length - played.length }), icon: 'filter', run: () => ((l.all = true), redraw()) },
      );
    }
    actions.push(
      { label: t('Une autre installation…'), detail: t('Choisir son dossier'), icon: 'folder', run: () => void choose() },
      host.web(redraw),
      { label: t('Retour'), icon: 'back', run: () => host.back() },
    );
    return {
      heading: t('Reprendre une table d’une autre installation'),
      icon: 'import',
      subheading: [
        l.layout.root,
        tn(l.tables.length, '{n} table', '{n} tables'),
        knows ? tn(played.length, '{n} dans tes listes de lecture', '{n} dans tes listes de lecture') : undefined,
        present ? tn(present, '{n} déjà dans la borne', '{n} déjà dans la borne') : undefined, chosen.length ? tn(chosen.length, '{n} cochée', '{n} cochées') : undefined].filter(Boolean).join(' · '),
      lead: lead(),
      sections: [
        ...noticeSection(),
        { title: t('Où sont ses parties'), rows: [{ text: placeDetail(l.layout), tone: 'quiet' }, ...diskRows(l, chosen, disk)] },
        { title: shown === played && shown !== l.tables ? t('Ses tables jouées (listes de lecture)') : t('Ses tables'), rows: rows.length ? rows : [{ text: t('Aucune table dans {dir}', { dir: l.layout.tables }), tone: 'quiet' }] },
      ],
      actions,
      back: () => host.back(),
      listStart: t('cocher ou décocher la table'),
    };
  }

  const lead = () =>
    t('Seules les tables cochées sont reprises, chacune avec tout son dossier quand elle en a un, et ce que l’installation range ailleurs : son PuP-Pack (PUPVideos), sa ROM, sa sauvegarde, ses couleurs et ses sons (VPinMAME), sa musique, son dossier DMD, son fronton et ses médias (Popper, PinballX, PinballY), sous tous les noms que l’installation leur donne. Sur le même disque que Cyber Pinball, les gros fichiers (tables, frontons, vidéos, images, sons, ROM) sont liés sans place en plus, et le reste est copié ; l’installation d’origine ne change pas. Rien n’est installé avant que tu aies validé le plan.');

  /**
   * Ce que la reprise fera du disque, avant l'analyse : estimée d'après les tables cochées et leurs parties que
   * l'index connaît (importdisque.ts). Sans table cochée, seule l'installation sur un autre disque est signalée.
   */
  function diskRows(l: Listing, chosen: InstallationTable[], estimate: ImportDiskEstimate | undefined): Row[] {
    const root = host.root();
    if (!root) return [];
    if (!chosen.length) {
      if (canLink(l.layout.tables, root)) return [];
      const disk = (p: string) => path.parse(path.resolve(p)).root.toUpperCase();
      if (sameVolume(l.layout.tables, root)) return [{ text: t('Ce disque ne permet pas les liens physiques ({disk}) : les fichiers seront dupliqués', { disk: disk(root) }), detail: t('Coche des tables : la place que prendra la copie est estimée ici, avant l’analyse.'), tone: 'warning' }];
      return [{ text: t('Autre disque que Cyber Pinball ({from}, {to}) : les fichiers seront dupliqués', { from: disk(l.layout.tables), to: disk(root) }), detail: t('Coche des tables : la place que prendra la copie est estimée ici, avant l’analyse.'), tone: 'warning' }];
    }
    return estimate ? importDiskRows(estimate) : [];
  }

  function noticeSection() {
    return notice ? [{ rows: [{ text: notice, tone: 'warning' as const }] }] : [];
  }

  /** « Tables : … · VPinMAME : … · PuP-Packs : … · Médias : … » */
  function placeDetail(l: InstallationLayout): string {
    return [
      t('Tables : {dir}', { dir: l.tables }),
      l.pinmame ? t('VPinMAME : {dir}', { dir: l.pinmame }) : t('VPinMAME : absent'),
      // Tous les dossiers où les ROM seront cherchées (rompath entier, VPinMAME inscrit, Popper).
      l.romDirs.length ? t('ROM : {dirs}', { dirs: l.romDirs.join(', ') }) : t('ROM : aucun dossier connu'),
      l.pupVideos ? t('PuP-Packs : {dir}', { dir: l.pupVideos }) : t('PuP-Packs : absents'),
      l.mediaRoots.length ? t('Médias : {dirs}', { dirs: l.mediaRoots.join(', ') }) : undefined,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /**
   * Ces tables de l'installation déjà cochées (reprise des médias : jeux qui n'ont pas encore leur
   * table dans Cyber Pinball). Toutes les tables du disque sont montrées si l'une d'elles n'est dans
   * aucune liste de lecture, pour qu'aucune table cochée ne soit cachée.
   */
  function openChecked(layout: InstallationLayout, vpx: string[]): void {
    void host.task(t('Lecture de l’installation…'), () => {
      const medias = indexInstallationMedias(layout);
      const tables = listInstallationTables(layout, medias);
      const chosen = tables.filter((tb) => vpx.some((v) => path.resolve(v).toLowerCase() === path.resolve(tb.vpx).toLowerCase()));
      listing = { layout, tables, checked: new Set(chosen.map((c) => c.vpx)), all: chosen.some((c) => c.active === false), collections: true, medias, sizes: new Map(), parts: new Map() };
      show(listing!);
    });
  }

  return { open, openChecked };
}
