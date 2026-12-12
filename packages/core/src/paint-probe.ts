// Preuve de peinture du navigateur intégré (« Récupérer ») et logiciels qui s'accrochent à l'image.
//
// Origine (09/12/2026) : sur la borne d'un joueur, la fenêtre « Récupérer » restait noire alors que le
// journal la disait bien placée, couvrant son écran, et sa page « visible » (visibilityState ne prouve
// pas que l'image arrive à l'écran). Chaque couche de l'affichage a donc sa mesure, et le journal en
// tire une lecture : le prochain rapport tranche seul, sans rien demander au joueur.
//
//   rendu du bandeau / de la page   capturePage()          : ce que Chromium a peint (compositeur)
//   cadence                         requestAnimationFrame : le compositeur tourne-t-il ?
//   écran vu par Windows            desktopCapturer        : ce que le bureau montre à cet endroit
//
// Tout est pur : les mesures viennent de app/src/paint-check.ts.

/** Une image réduite et ce qu'elle montre. */
export interface ImageStats {
  width: number;
  height: number;
  /** Part des pixels échantillonnés presque noirs (0 à 1). */
  darkShare: number;
  /** Luminance moyenne, 0 à 255. */
  meanLuma: number;
}

/** Sous ce niveau de luminance (0 à 255), un pixel est « presque noir » : le fond de la fenêtre (#030807) vaut 6. */
export const DARK_LUMA = 24;
/** Au-delà de cette part de pixels presque noirs, l'image est dite noire : un bandeau ou une page a toujours du texte. */
export const BLANK_SHARE = 0.995;

/** Statistiques d'une image BGRA (NativeImage.toBitmap), échantillonnée : jamais plus de quelques milliers de pixels. */
export function imageStats(bgra: Uint8Array, width: number, height: number): ImageStats | undefined {
  if (width <= 0 || height <= 0 || bgra.length < width * height * 4) return undefined;
  const total = width * height;
  const step = Math.max(1, Math.floor(total / 6000));
  let seen = 0;
  let dark = 0;
  let sum = 0;
  for (let p = 0; p < total; p += step) {
    const i = p * 4;
    const luma = 0.114 * bgra[i]! + 0.587 * bgra[i + 1]! + 0.299 * bgra[i + 2]!;
    sum += luma;
    if (luma < DARK_LUMA) dark++;
    seen++;
  }
  return { width, height, darkShare: dark / seen, meanLuma: sum / seen };
}

export const isBlank = (s: ImageStats | undefined): boolean => Boolean(s && s.darkShare >= BLANK_SHARE);

/** « 1920 × 1080, 100 % presque noir, luminance 6 » pour le journal. */
export function describeStats(s: ImageStats | undefined): string {
  if (!s) return 'illisible'; // i18n-ignore : journal
  return `${s.width} × ${s.height}, ${Math.round(s.darkShare * 100)} % presque noir, luminance ${Math.round(s.meanLuma)}`; // i18n-ignore : journal
}

/** Ce que mesure la fenêtre une fois ouverte ; chaque champ absent : mesure impossible ou sans réponse. */
export interface PaintMeasure {
  /** Le bandeau (contenu propre de la BrowserWindow). */
  bar?: ImageStats;
  /** La page du site (WebContentsView). */
  page?: ImageStats;
  /** Le bureau, à l'endroit de la fenêtre, tel que Windows l'affiche. */
  screen?: ImageStats;
  /** Images dessinées par le bandeau pendant la mesure (requestAnimationFrame). */
  barFrames?: number;
  /** Images dessinées par la page. */
  pageFrames?: number;
}

export type PaintVerdictCode = 'ok' | 'frames-stopped' | 'bar-blank' | 'page-blank' | 'screen-black' | 'render-ok-screen-unknown' | 'unknown';

/**
 * La lecture des mesures, de la couche la plus basse à la plus haute :
 * - aucune image dessinée : le compositeur est arrêté (occlusion, visibilité) ;
 * - le bandeau est noir : la fenêtre elle-même ne se peint pas (composition, GPU, pilote) ;
 * - le bandeau est peint mais pas la page : la page (session, préchargement, navigation) ;
 * - tout est peint pour Chromium mais le bureau est noir : l'image n'arrive pas à l'écran (Windows :
 *   premier plan absolu en plein écran, superposition matérielle, logiciel qui s'accroche à l'image) ;
 * - tout est peint et le bureau le montre : la fenêtre va bien (l'écran physique, le câble, un autre écran).
 */
export function paintVerdict(m: PaintMeasure): { code: PaintVerdictCode; text: string } {
  const frames = [m.barFrames, m.pageFrames].filter((n): n is number => n !== undefined);
  if (frames.length && frames.some((n) => n === 0)) return { code: 'frames-stopped', text: 'aucune image dessinée : le compositeur de Chromium est arrêté (fenêtre jugée cachée ou recouverte)' }; // i18n-ignore : journal
  if (!m.bar && !m.page) return { code: 'unknown', text: 'rien de mesurable' }; // i18n-ignore : journal
  if (isBlank(m.bar)) return { code: 'bar-blank', text: 'le bandeau lui-même est noir pour Chromium : la fenêtre ne se peint pas (composition, GPU, pilote)' }; // i18n-ignore : journal
  if (isBlank(m.page)) return { code: 'page-blank', text: 'le bandeau est peint mais la page du site est noire (session, préchargement, navigation, page vide)' }; // i18n-ignore : journal
  if (isBlank(m.screen)) return { code: 'screen-black', text: 'bandeau et page sont peints pour Chromium mais le bureau montre du noir à cet endroit : l’image n’arrive pas à l’écran (présentation de Windows, superposition matérielle, logiciel accroché à l’image)' }; // i18n-ignore : journal
  if (!m.screen) return { code: 'render-ok-screen-unknown', text: 'bandeau et page sont peints ; le bureau n’a pas pu être lu' }; // i18n-ignore : journal
  return { code: 'ok', text: 'bandeau, page et bureau montrent du contenu pour Windows ; ce relevé ne voit pas la sortie directe de la carte graphique (superposition matérielle) : un écran noir malgré tout se règle par « Affichage compatible »' }; // i18n-ignore : journal
}

/** Résumé en une ligne de ce que Chromium dit de la carte graphique (app.getGPUFeatureStatus). */
export function summarizeGpuStatus(status: Record<string, unknown>): string {
  return Object.entries(status)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(', '); // i18n-ignore : journal
}

/** Les champs de app.getGPUInfo('basic') utiles à une composition noire, sans rien de personnel. */
export function summarizeGpuInfo(info: unknown): string {
  const root = (info ?? {}) as { gpuDevice?: Record<string, unknown>[]; auxAttributes?: Record<string, unknown> };
  const devices = (root.gpuDevice ?? []).map((d) => `${d.active ? 'active ' : ''}fournisseur ${hex(d.vendorId)} périphérique ${hex(d.deviceId)} pilote ${String(d.driverVersion ?? '?')}`); // i18n-ignore : journal
  const aux = Object.entries(root.auxAttributes ?? {})
    .filter(([key]) => /overlay|directComp|dx12|vulkan|glRenderer|glVersion|glVendor|d3d|softwareRendering|sandbox|passthrough|displayType|hdr/i.test(key))
    .map(([key, value]) => `${key}=${typeof value === 'object' ? JSON.stringify(value) : String(value)}`);
  return [...devices, ...aux].join(' ; '); // i18n-ignore : journal
}

const hex = (n: unknown) => (typeof n === 'number' ? `0x${n.toString(16)}` : String(n ?? '?'));

// ---------- Logiciels qui s'accrochent à l'image ou aux processus ----------

/**
 * Logiciels connus pour dessiner par-dessus une fenêtre ou s'injecter dans les processus qui dessinent :
 * `process` : noms de processus (sans .exe) qui trahissent leur présence ; `module` : début du nom d'une
 * bibliothèque qu'ils chargent dans les processus de Cyber Pinball (le crochet d'une surcouche, d'un
 * antivirus ou d'un logiciel de capture). Les antivirus ne sont jamais listés par interrogation de Windows
 * (powershell.ts, 19/11/2026) : seule une bibliothèque qu'ils ont déjà injectée dans nos propres processus les
 * désigne.
 */
export interface OverlaySoftware {
  id: string;
  label: string;
  process?: readonly string[];
  module?: readonly string[];
}

export const OVERLAY_SOFTWARE: readonly OverlaySoftware[] = [
  { id: 'rtss', label: 'RivaTuner / MSI Afterburner', process: ['RTSS', 'MSIAfterburner', 'RTSSHooksLoader64'], module: ['RTSSHooks'] },
  { id: 'nvidia', label: 'NVIDIA (surcouche, ShadowPlay)', process: ['NVIDIA Overlay', 'NVIDIA App', 'NVIDIA Share', 'nvsphelper64'], module: ['nvspcap', 'nvsphelper', 'NvCameraAllowlisting'] },
  { id: 'amd', label: 'AMD Adrenalin (surcouche)', process: ['RadeonSoftware', 'AMDRSSrcExt', 'AMDRSServ'], module: ['amdihk', 'amdow'] },
  { id: 'discord', label: 'Discord', process: ['Discord', 'DiscordPTB', 'DiscordCanary'], module: ['DiscordHook'] },
  { id: 'steam', label: 'Steam', process: ['steam', 'steamwebhelper'], module: ['GameOverlayRenderer'] },
  { id: 'obs', label: 'OBS', process: ['obs64', 'obs32'], module: ['graphics-hook', 'obs-vulkan'] },
  { id: 'xbox', label: 'Xbox Game Bar', process: ['GameBar', 'GameBarFT', 'GameBarPresenceWriter'] },
  { id: 'overwolf', label: 'Overwolf', process: ['Overwolf', 'OverwolfHelper'], module: ['owclient', 'ovrwlf'] },
  { id: 'medal', label: 'Medal', process: ['Medal'], module: ['medal'] },
  { id: 'fraps', label: 'Fraps', process: ['fraps'], module: ['fraps'] },
  { id: 'reshade', label: 'ReShade', module: ['ReShade'] },
  { id: 'razer', label: 'Razer Cortex', process: ['RazerCortex'], module: ['RzCortex'] },
  { id: 'avast', label: 'Avast / AVG (antivirus)', module: ['aswhook', 'snxhk', 'avghook', 'aswhooka'] },
  { id: 'kaspersky', label: 'Kaspersky (antivirus)', module: ['kloehk', 'klhk'] },
  { id: 'bitdefender', label: 'Bitdefender (antivirus)', module: ['atcuf', 'bdhkm', 'gzflt'] },
  { id: 'eset', label: 'ESET (antivirus)', module: ['eamonm', 'ehdrv', 'epfw'] },
  { id: 'norton', label: 'Norton (antivirus)', module: ['symds', 'symefa', 'ccsetmgr'] },
  { id: 'mcafee', label: 'McAfee (antivirus)', module: ['mfehidk', 'mfeaack', 'mfencbdc'] },
  { id: 'avira', label: 'Avira (antivirus)', module: ['avdevprot', 'avipbb', 'avkmgr'] },
  { id: 'trend', label: 'Trend Micro (antivirus)', module: ['tmmon', 'tmumh', 'tmebc'] },
  { id: 'malwarebytes', label: 'Malwarebytes (antivirus)', module: ['mbae', 'mbamchameleon'] },
  { id: 'sophos', label: 'Sophos (antivirus)', module: ['sophos', 'hmpalert'] },
  { id: 'webroot', label: 'Webroot (antivirus)', module: ['wrusr', 'wrkrn'] },
];

/** Expression PowerShell des noms de processus à chercher (sans .exe) : `a|b|c`, caractères spéciaux échappés. */
export function overlayProcessPattern(): string {
  return OVERLAY_SOFTWARE.flatMap((o) => o.process ?? []).map(escapeRe).join('|');
}

/** Expression PowerShell du début des noms de bibliothèques connues. */
export function overlayModulePattern(): string {
  return OVERLAY_SOFTWARE.flatMap((o) => o.module ?? []).map(escapeRe).join('|');
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Logiciels reconnus d'après les processus en cours et les bibliothèques chargées dans les processus de Cyber
 * Pinball ; `others` : les autres bibliothèques venues d'ailleurs que Windows et que Cyber Pinball (surcouches
 * ou filtres inconnus), noms de fichiers seulement.
 */
export function recognizeOverlays(processes: readonly string[], modules: readonly string[]): { overlays: string[]; others: string[] } {
  const found = new Set<string>();
  const known = new Set<string>();
  const lower = (s: string) => s.toLowerCase().replace(/\.exe$/, '');
  for (const o of OVERLAY_SOFTWARE) {
    if (o.process && processes.some((p) => o.process!.some((n) => lower(p) === lower(n)))) found.add(o.label);
    for (const m of modules) {
      if (o.module?.some((n) => m.toLowerCase().startsWith(n.toLowerCase()))) {
        found.add(o.label);
        known.add(m);
      }
    }
  }
  const others = modules.filter((m) => !known.has(m) && /^[\w .+()-]{1,80}$/.test(m)).slice(0, 40);
  return { overlays: [...found].sort((a, b) => a.localeCompare(b)), others };
}
