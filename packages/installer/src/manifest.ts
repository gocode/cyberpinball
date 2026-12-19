import * as fs from 'node:fs';
import * as path from 'node:path';
import { t } from '@cyberpinball/core';

/**
 * emulator : un moteur de tables (VPX, Future Pinball avec BAM…), branché à un adaptateur du même id.
 * tool : un outil annexe (configuration DOF, DMD…).
 * driver : le pilote d'un matériel (Kinect pour la Vision 3D), installé par son propre installateur
 * signé, en silence et avec l'accord de Windows (élévation), jamais extrait.
 * runtime : une bibliothèque de Windows qu'un autre composant demande (`requires`), comme le runtime
 * Visual C++ de VPX : installateur officiel, lancé en silence avec l'accord de Windows, jamais extrait.
 */
export type ComponentKind = 'emulator' | 'tool' | 'driver' | 'runtime';

/**
 * automatic : licence compatible, Cyber Pinball le livre ou le télécharge lui-même.
 * manual : non redistribuable ; l'utilisateur le télécharge depuis `homepage`, Cyber Pinball le détecte.
 * on-demand : téléchargé chez son éditeur quand l'utilisateur le demande (matériel branché),
 * jamais livré ni installé d'office.
 */
export type Distribution = 'automatic' | 'manual' | 'on-demand';

/**
 * Série de versions d'un composant publié sur GitHub (series.ts, « la porte qui s'adapte ») : quand l'adresse du
 * manifeste et la copie de secours ne répondent plus, le téléchargement cherche chez GitHub la release la plus
 * récente de la série qui a le bon fichier, et prend l'empreinte que GitHub publie pour lui.
 */
export interface ComponentSeries {
  /** Dépôt GitHub « propriétaire/nom ». */
  repo: string;
  /** Expression régulière du tag d'une release de la série ; son groupe nommé « version » donne la version (« 10.9.0-7328 »). */
  tagPattern: string;
  /** Expression régulière du nom du fichier à prendre ; « {version} » y est remplacé par la version du tag. */
  assetPattern: string;
  /** Version la plus ancienne acceptée (« 10.9.0-7267 »). */
  minVersion: string;
}

export interface Component {
  id: string;
  kind: ComponentKind;
  distribution: Distribution;
  name: string;
  homepage: string;
  version: string;
  channel: string;
  /**
   * Version d'essai (VPX : préversion jouée en « mode d'essai », vpx-essai.ts) : jamais installée
   * ni proposée d'office, ignorée par findComponent ; la version ordinaire du même id reste en tête.
   */
  trial?: boolean;
  platform: string;
  variant?: string;
  /** Chemin relatif à la racine, séparé par des « / ». */
  installDir: string;
  url: string;
  sha256: string;
  size: number;
  /** Expression régulière du nom de l'exécutable principal, cherché après extraction. */
  executablePattern: string;
  /**
   * Nom de cet exécutable une fois installé (VPX : la règle « Cyber Pinball VPX » du pare-feu, que
   * l'installeur pose avant que l'application n'installe VPX). Il répond à executablePattern.
   */
  executable?: string;
  /**
   * Taille de chaque exécutable et bibliothèque de l'archive (chemin relatif séparé par des « / ») :
   * ce qui permet de voir un dossier installé modifié hors de Cyber Pinball (component-files.ts) et
   * d'en remettre les fichiers d'origine. Rempli par `node scripts/composant-fichiers.mjs <archive>`.
   */
  files?: Record<string, number>;
  /**
   * Ce que l'adaptateur du même id doit savoir de cette version précise
   * (pour VPX : format des noms d'écran, plugins à activer). Lu par l'adaptateur, opaque ici.
   */
  adapterSettings?: Record<string, unknown>;
  license: string;
  source: string;
  /**
   * Commit du code source de cette version précise. Sert à générer le schéma
   * de ses réglages (vpx-settings/<version>.json, `npm run vpx-schema`).
   */
  sourceCommit?: string;
  /** Composant « driver » : sujet exact du certificat qui doit avoir signé l'installateur (Authenticode). */
  signer?: string;
  /**
   * Composant « driver » livré en enveloppe WiX (Burn) dont l'interface ignore /quiet (Kinect :
   * « RedistUX », licence à cocher, fenêtre qu'un menu plein écran recouvre) : les paquets à prendre
   * dans son archive attachée (`source` : nom dans l'archive, a0, a1…), installés un à un sans
   * fenêtre (.msi par msiexec /qn, sinon avec `arguments`), chacun signé par Microsoft. `companion` :
   * un fichier que le paquet suivant lit à côté de lui (l'archive externe d'un .msi), pas installé.
   */
  bundlePackages?: { source: string; file: string; arguments?: string[]; companion?: boolean }[];
  /** Composants « runtime » dont celui-ci a besoin pour démarrer (VPX : le runtime Visual C++). */
  requires?: string[];
  /**
   * VPX : version minimale du runtime Visual C++, celle de l'éditeur de liens le plus récent de ses
   * fichiers (vpxRuntimeNeeds de @cyberpinball/core ; vérifiée par vc-runtime.test.ts).
   */
  vcRuntime?: string;
  /**
   * Dossiers ou fichiers de l'archive à ne pas installer (chemins relatifs, séparés par des « / ») : les tables d'essai
   * des VPX classiques (vpx-gere.ts).
   */
  exclude?: string[];
  /** Composant « runtime » : arguments de son installateur pour une installation sans fenêtre. */
  installArguments?: string[];
  /** Série de versions de secours (ComponentSeries) : absente, l'adresse et sa copie sont les seules sources. */
  series?: ComponentSeries;
  /**
   * Posé par la porte (series.ts) sur la version qu'elle a prise à la place de celle du manifeste : la version
   * demandée au départ. Écrit dans le marqueur d'installation ; jamais dans components.json.
   */
  resolvedFrom?: string;
}

/** Le manifeste est livré avec le paquet, à côté de dist/. */
export const MANIFEST_FILE = path.join(__dirname, '..', 'components.json');

const manifests = new Map<string, { mtimeMs: number; size: number; components: Component[] }>();

/**
 * Le manifeste, relu seulement si son fichier a changé : locations() (47 appelants, dont chaque carte de la roue)
 * le lisait trois fois par appel, et chaque ouverture passe par l'antivirus (banc de fluidité, 13/12/2026 :
 * jusqu'à 5 s d'arrêt du processus principal en défilement). Chaque appel rend une copie.
 */
export function loadManifest(file = MANIFEST_FILE): Component[] {
  const st = fs.statSync(file);
  const known = manifests.get(file);
  if (known && known.mtimeMs === st.mtimeMs && known.size === st.size) return structuredClone(known.components);
  const components = (JSON.parse(fs.readFileSync(file, 'utf8')) as { components: Component[] }).components;
  manifests.set(file, { mtimeMs: st.mtimeMs, size: st.size, components });
  return structuredClone(components);
}

export function findComponent(id: string, file = MANIFEST_FILE): Component {
  const component = loadManifest(file).find((c) => c.id === id && !c.trial);
  if (!component) throw new Error(t('Composant inconnu dans le manifeste : {id}', { id }));
  return component;
}
