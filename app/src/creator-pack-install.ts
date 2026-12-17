// Installer un pack du Catalogue des créateurs : la liste des fichiers du pack est lue au service (le détail ne tient
// pas dans la fiche signée) et vérifiée contre la fiche ; seuls les fichiers qui vont avec les tables de ce PC sont
// téléchargés, chacun vérifié (taille, empreinte) avant d'être rangé. Un fichier qui va avec plusieurs tables est
// téléchargé une fois et rangé pour chacune, sous le nom que la table attend.
//
// Vocabulaire : installer, jamais « partager ».

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  catalogUrl,
  formatSize,
  mediaKind,
  mediaTargetName,
  mediaTypeOfKind,
  needsBrowser,
  packFilesFor,
  partOfPackFile,
  readPackDetail,
  t,
  tableBaseName,
  tn,
  workKindLabel,
  type CatalogWork,
  type PackDetail,
  type PackFile,
  type WorkPack,
} from '@cyberpinball/core';
import type { CatalogRefusal, CreatorCatalog } from './creator-catalog';
import type { CreatorInstall } from './creator-install';
import type { InstalledTable } from './creator-work-targets';
import type { Action, Built, Row } from './library';

export interface CreatorPackInstallHost {
  library: {
    openCustom(build: () => Built, at?: number): void;
    showing(build: () => Built): boolean;
  };
  catalog: Pick<CreatorCatalog, 'readPack'>;
  installer: Pick<CreatorInstall, 'download'>;
  /** Les tables de ce PC. */
  tables(): InstalledTable[];
  /** Le plan d'ajout habituel : les fichiers de la table, déplacés ; `back` quand c'est fait. */
  install(files: string[], table: string | undefined, back: () => void): void;
  dataDir: string;
  redraw(): void;
}

interface Group {
  table: InstalledTable;
  files: PackFile[];
}

const hostName = (url: string | undefined): string => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : '';
  } catch {
    return '';
  }
};

export function createCreatorPackInstall(host: CreatorPackInstallHost) {
  const { library } = host;
  const open = (build: () => Built, at = 0) => library.openCustom(build, at);

  /** `opts.table` : la table à laquelle le pack est destiné, choisie avant (« Va avec » de sa fiche, plan d'ajout) ; `refused` : comment dire un refus du service. */
  function openPack(work: CatalogWork, creator: string, exit: () => void, opts: { table?: InstalledTable; refused: (why: CatalogRefusal) => string }): void {
    const pack = work.fiche!.pack!;
    const sheet = work.fiche!;
    let detail: PackDetail | undefined;
    let note: { text: string; detail?: string; tone: 'ok' | 'error' } | undefined;
    let text = t('Lecture de la liste des fichiers du pack…');
    let stop: AbortController | undefined;

    const wait = (): Built => ({
      heading: work.titre,
      icon: 'tables',
      subheading: creator,
      sections: [{ rows: [{ text, icon: 'clock' }] }],
      actions: [{ label: stop ? t('Abandonner') : t('Retour'), icon: 'back', run: () => (stop?.abort(), stop = undefined, detail ? show() : exit()) }],
      back: () => (stop?.abort(), stop = undefined, detail ? show() : exit()),
    });

    /** Les tables de ce PC qui ont des fichiers dans ce pack. */
    const groups = (): Group[] => {
      if (!detail) return [];
      const tables = opts.table ? [opts.table] : host.tables().filter((x) => x.vps && pack.jeux.includes(x.vps));
      return tables.flatMap((table) => {
        const files = table.vps ? packFilesFor(detail!, [table.vps]) : [];
        return files.length ? [{ table, files }] : [];
      });
    };

    function show(at = 0): void {
      open(build, at);
    }

    const build = (): Built => {
      const found = groups();
      const actions: Action[] = [];
      const rows: Row[] = [
        { text: tn(pack.nombre, '{n} fichier dans ce pack', '{n} fichiers dans ce pack'), detail: `${workKindLabel(pack.sorte)} · ${formatSize(pack.octets)}`, icon: 'folder' },
        ...(note ? [{ text: note.text, detail: note.detail, tone: note.tone, icon: note.tone === 'ok' ? ('check' as const) : ('alert' as const) }] : []),
      ];
      const tableRows: Row[] = found.map((g, i) => {
        actions.push({ label: t('Installer pour {title}', { title: g.table.title }), key: `table-${i}`, run: () => void run([g]) });
        return { text: g.table.title, detail: g.files.slice(0, 2).map((f) => f.nom).join(' · ') + (g.files.length > 2 ? ` · ${tn(g.files.length - 2, 'et {n} autre', 'et {n} autres')}` : ''), badges: [tn(g.files.length, '{n} fichier', '{n} fichiers')], icon: 'tables' as const, action: i, pick: true };
      });
      if (found.length > 1) {
        const total = found.reduce((n, g) => n + g.files.length, 0);
        actions.push({ label: t('Installer pour mes {n} tables', { n: found.length }), detail: tn(total, '{n} fichier en tout', '{n} fichiers en tout'), icon: 'import', tone: 'ok', run: () => void run(found) });
      }
      actions.push({ label: t('Retour'), icon: 'back', run: exit });
      return {
        heading: work.titre,
        icon: 'tables',
        subheading: `${creator} · ${t('Version {version}', { version: sheet.version })}`,
        ...(sheet.texte ? { lead: sheet.texte } : {}),
        sections: [
          { rows },
          {
            title: opts.table ? t('Pour {title}', { title: opts.table.title }) : t('Tes tables qui ont des fichiers dans ce pack'),
            rows: detail ? (tableRows.length ? tableRows : [{ text: opts.table ? t('Aucun fichier de ce pack ne va avec cette table') : t('Aucune de tes tables n’a de fichier dans ce pack'), detail: t('Le pack ne télécharge que ce qui va avec tes tables : ajoute une table, il te sera proposé'), tone: 'quiet' as const }]) : [{ text, icon: 'clock' as const }],
          },
        ],
        actions,
        back: exit,
      };
    };

    /** Télécharge chaque fichier une fois (vérifié), le copie sous le nom que chaque table attend, puis lance le plan d'ajout table après table. */
    async function run(chosen: Group[]): Promise<void> {
      note = undefined;
      stop = new AbortController();
      const signal = stop.signal;
      const needed = new Map<string, PackFile>();
      for (const g of chosen) for (const f of g.files) needed.set(f.sha256, f);
      const done = new Map<string, string>();
      let n = 0;
      open(wait);
      for (const file of needed.values()) {
        n++;
        let shown = -1;
        const part = partOfPackFile(file, pack as WorkPack);
        if (!part || !catalogUrl(part.url) || needsBrowser(part)) {
          note = { text: t('{file} se prend sur sa page : ouvre-la, puis ajoute le fichier à la main', { file: file.nom }), detail: hostName(part?.url), tone: 'error' };
          stop = undefined;
          return show();
        }
        const progress = (got: number): void => {
          const percent = Math.floor((got / Math.max(1, file.taille)) * 100);
          if (percent === shown) return;
          shown = percent;
          text = t('Téléchargement {n} sur {total} : {file} · {percent} %', { n, total: needed.size, file: file.nom, percent });
          host.redraw();
        };
        progress(0);
        const r = await host.installer.download(work.id, part, progress, signal);
        if (signal.aborted) return;
        if (!r.ok) {
          stop = undefined;
          note = { text: r.why === 'network' ? t('Téléchargement interrompu : relance, il reprendra là') : r.why === 'hash' ? t('Ce n’est pas le fichier publié : il a changé, ou il est incomplet') : t('Fichier refusé : {file}', { file: file.nom }), detail: file.nom, tone: 'error' };
          return show();
        }
        done.set(file.sha256, r.file);
      }
      stop = undefined;
      if (!library.showing(wait)) return;
      // Un dossier de travail par table : le plan d'ajout y déplace ses fichiers, les téléchargements restent intacts.
      const work_ = path.join(host.dataDir, 'catalogue-recu', 'pack-installation', `${Date.now()}`);
      const lots = chosen.map((g, i) => ({ table: g.table, files: place(g, done, path.join(work_, String(i))) }));
      const next = (i: number): void => {
        if (i >= lots.length) {
          fs.rmSync(work_, { recursive: true, force: true });
          note = { text: tn(lots.reduce((s, l) => s + l.files.length, 0), '{n} fichier rangé', '{n} fichiers rangés'), tone: 'ok' };
          return show();
        }
        const lot = lots[i]!;
        host.install(lot.files, lot.table.file, () => next(i + 1));
      };
      next(0);
    }

    /** Les fichiers d'une table, copiés sous le nom qu'elle attend (« (Wheel) <table>.png » pour un média). */
    function place(g: Group, done: Map<string, string>, dir: string): string[] {
      fs.mkdirSync(dir, { recursive: true });
      const type = mediaTypeOfKind(pack.sorte);
      const used = new Set<string>();
      const out: string[] = [];
      for (const f of g.files) {
        const source = done.get(f.sha256);
        if (!source) continue;
        let dest = path.join(dir, f.nom);
        if (type && mediaKind(f.nom)) {
          const named = path.join(dir, mediaTargetName(tableBaseName(g.table.file), type, path.extname(f.nom)));
          if (!used.has(named.toLowerCase())) dest = named;
        }
        used.add(dest.toLowerCase());
        fs.copyFileSync(source, dest);
        out.push(dest);
      }
      return out;
    }

    open(wait);
    void host.catalog.readPack(work.id).then((r) => {
      if (!library.showing(wait)) return;
      if (!r.ok) {
        note = { text: opts.refused(r.why), tone: 'error' };
        text = t('La liste des fichiers du pack ne se lit pas');
        return show();
      }
      const read = readPackDetail(r.detail, pack);
      if ('problem' in read) {
        note = { text: t('La liste des fichiers du pack ne correspond pas à la fiche publiée : réessaie plus tard, ou préviens l’équipe'), tone: 'error' };
        text = t('Liste refusée');
        return show();
      }
      detail = read.detail;
      show();
    });
  }

  return { openPack };
}

export type CreatorPackInstall = ReturnType<typeof createCreatorPackInstall>;
