// « Tables de Pinball FX » (Ajouter une table) : les frontons des tables (29/11/2026). Pinball FX en
// mode borne ne montre sur l'écran du fronton que l'image Table_<n>.png (pinballfx-backglass.ts), et ni
// Zen ni les sites des médias n'en fournissent. Deux entrées :
//  - le pack communautaire de LaunchBox (packages/core/src/pinballfx-media-pack.ts) : sa page s'ouvre
//    dans Edge sur le fronton, le joueur s'y connecte et le télécharge lui-même (jamais d'automatisme
//    sur son compte) ; à la fermeture d'Edge, le zip est repris dans Téléchargements, ou choisi à la main ;
//  - les frontons fabriqués (made-backglass.ts) : logo sur plateau assombri, pour les tables restées
//    sans rien. Un vrai fronton arrivé ensuite passe toujours devant.
// Branché dans library.ts (buildZen, Pinball FX seulement).

import {
  importPinballFxPack,
  infoFileFor,
  PINBALLFX_PACK_PAGE,
  PINBALLFX_PACK_TITLE,
  PINBALLFX_TABLES,
  pinballFxPackCandidates,
  t,
  tn,
  type TableEntry,
} from '@cyberpinball/core';
import * as path from 'node:path';
import type { Action } from './library-types';
import { onGesture } from './gesture-flash';
import { makeBackglass, needsMadeBackglass } from './made-backglass';

export interface PinballFxBackglassUiHost {
  dataDir(): string;
  /** Racine des tables (resolveMedia) et dossier des tables (.info) ; undefined : pas de bibliothèque. */
  root(): string | undefined;
  tablesDir(): string | undefined;
  rendererDir: string;
  /** Les tables de Pinball FX du front-end. */
  entries(): TableEntry[];
  /** Dossier Téléchargements de Windows. */
  downloadsDir(): string;
  /** La page dans Edge, sur le fronton ; absent : pas proposé. */
  openPage?(page: { name: string; url: string }, after: () => void): void;
  /** Le zip choisi à la main. */
  pickZip(): Promise<string | undefined>;
  /** Tables relues (nouveaux médias) et écran redessiné. */
  reload(files: string[]): void;
  /** L'écran des tables de Pinball FX, de nouveau au premier plan (fermeture d'Edge). */
  reopen(): void;
  broadcast(): void;
}

export function createPinballFxBackglassUi(host: PinballFxBackglassUiHost) {
  /** Où en est l'import du pack, puis son bilan ; effacé au geste suivant une fois fini. */
  let pack: string | undefined;
  let made: string | undefined;
  let busy = false;
  onGesture(() => {
    if (busy) return;
    pack = undefined;
    made = undefined;
  });

  const site = new URL(PINBALLFX_PACK_PAGE).host;

  function actions(): Action[] {
    const out: Action[] = [];
    const found = pinballFxPackCandidates(host.downloadsDir())[0];
    if (host.openPage)
      out.push({
        label: t('Frontons des tables : récupérer le pack'),
        detail:
          pack ??
          t('« {title} » sur {site}, images créées par des joueurs : connecte-toi et télécharge-le dans Edge, puis ferme Edge. Cyber Pinball range le fronton de chaque table qui n’en a pas ; rien n’est remplacé.', { title: PINBALLFX_PACK_TITLE, site }),
        icon: 'image-download',
        key: 'pinballfx:pack',
        run: () => {
          if (busy) return;
          host.openPage!({ name: PINBALLFX_PACK_TITLE, url: PINBALLFX_PACK_PAGE }, () => {
            host.reopen();
            const zip = pinballFxPackCandidates(host.downloadsDir())[0];
            if (zip) void importZip(zip);
            else {
              pack = t('Pack introuvable dans Téléchargements : s’il est ailleurs, choisis-le avec « Importer le pack téléchargé… ».');
              host.broadcast();
            }
          });
        },
      });
    out.push({
      label: t('Importer le pack téléchargé…'),
      detail: found ? t('Trouvé dans Téléchargements : {name}', { name: path.basename(found) }) : t('Le zip du pack, choisi sur ce PC'),
      icon: 'import',
      key: 'pinballfx:pack-file',
      run: () => {
        if (busy) return;
        if (found) return void importZip(found);
        void host.pickZip().then((zip) => (zip ? importZip(zip) : host.broadcast()));
      },
    });
    out.push({
      label: t('Fabriquer les frontons manquants'),
      detail: made ?? t('Pour les tables restées sans fronton : leur logo sur leur plateau assombri. Un vrai fronton trouvé plus tard prend sa place.'),
      icon: 'image',
      key: 'pinballfx:made',
      run: () => void makeMissing(),
    });
    return out;
  }

  async function importZip(zip: string): Promise<void> {
    const tablesDir = host.tablesDir();
    if (busy || !tablesDir) return;
    busy = true;
    pack = t('Lecture du pack : {name}…', { name: path.basename(zip) });
    host.broadcast();
    // Laisser l'écran se redessiner avant la lecture, qui bloque le temps d'extraire les images.
    await new Promise((r) => setTimeout(r, 50));
    try {
      const tables = host.entries().flatMap((table) => (table.pinballFxTable === undefined ? [] : [{ table, infoFile: infoFileFor(table, tablesDir), id: table.pinballFxTable }]));
      const report = importPinballFxPack(zip, tables, PINBALLFX_TABLES, path.join(host.dataDir(), 'pinballfx-pack'));
      if (report.unreadable) {
        pack = t('Ce zip n’est pas le pack des médias de Pinball FX, ou il est abîmé : retélécharge-le.');
      } else {
        pack = [
          tn(report.placed.length, '{n} fronton rangé', '{n} frontons rangés'),
          report.kept ? tn(report.kept, '{n} table avait déjà le sien', '{n} tables avaient déjà le leur') : undefined,
          report.missing.length ? tn(report.missing.length, '{n} table absente du pack', '{n} tables absentes du pack') : undefined,
          report.failed.length ? tn(report.failed.length, '{n} image illisible', '{n} images illisibles') : undefined,
        ]
          .filter(Boolean)
          .join(' · ');
        host.reload(tables.map((x) => x.table.file));
      }
      console.log(`Pinball FX : pack de frontons ${zip}, ${report.found} image(s) reconnue(s), ${report.placed.length} rangée(s), ${report.kept} déjà là, absentes du pack : ${report.missing.join(', ') || 'aucune'}${report.failed.length ? `, illisibles : ${report.failed.join(', ')}` : ''}.`); // i18n-ignore : journal
    } catch (error) {
      pack = t('Ce zip n’est pas le pack des médias de Pinball FX, ou il est abîmé : retélécharge-le.');
      console.log(`Pinball FX : pack de frontons ${zip} illisible (${(error as Error).message}).`); // i18n-ignore : journal
    } finally {
      busy = false;
      host.broadcast();
    }
  }

  async function makeMissing(): Promise<void> {
    const root = host.root();
    const tablesDir = host.tablesDir();
    if (busy || !root || !tablesDir) return;
    const todo = host.entries().filter((table) => needsMadeBackglass(table, root));
    if (!todo.length) {
      made = t('Toutes les tables de Pinball FX du front-end ont un fronton.');
      return host.broadcast();
    }
    busy = true;
    let done = 0;
    try {
      for (const table of todo) {
        made = t('Fabrication des frontons : {done} sur {total}…', { done, total: todo.length });
        host.broadcast();
        if (await makeBackglass(table, root, infoFileFor(table, tablesDir), host.rendererDir, (line) => console.log(line))) done++;
      }
      made = tn(done, '{n} fronton fabriqué', '{n} frontons fabriqués');
      host.reload(todo.map((x) => x.file));
    } finally {
      busy = false;
      host.broadcast();
    }
  }

  /** Après l'ajout d'une table : son fronton fabriqué si aucune source n'en a donné. */
  async function afterAdd(table: TableEntry): Promise<void> {
    const root = host.root();
    const tablesDir = host.tablesDir();
    if (!root || !tablesDir || !needsMadeBackglass(table, root)) return;
    if (await makeBackglass(table, root, infoFileFor(table, tablesDir), host.rendererDir, (line) => console.log(line))) host.reload([table.file]);
  }

  return { actions, afterAdd };
}
