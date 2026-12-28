// « Quel DMD utilise cette table ? » : la fiche que le joueur n'a pas à reconstituer à la main.
//
// Quatre questions, dans l'ordre où elles se posent quand un DMD manque ou se voit en double :
//   - la source : qui produit les points (PinMAME par une ROM, FlexDMD, UltraDMD, le script lui-même, un PuP-Pack,
//     des segments seuls, un moteur Stern SPIKE), et la colorisation (Serum, VNI, PAC) qui s'y ajoute ;
//   - les endroits où il se dessine : la fenêtre ScoreView de VPX, les flashers et textbox DMD de la table, le B2S,
//     le PuP-Pack, un DMD réel ;
//   - l'aspect appliqué : le profil réellement pris (flasher : RSTL + 1 ; textbox : toujours le profil 1 Legacy,
//     textbox.cpp l. 322 ; fenêtre ScoreView : le gabarit), le verre, et les clés [DMD] / [Alpha] du .ini de la table
//     qui passent par-dessus le réglage général ;
//   - ce qui peut le cacher ou le doubler : une clé [ScoreView] que Cyber Pinball n'a pas écrite, une fenêtre hors de
//     tes écrans, des points éteints, la fenêtre PinMAME du registre, les réglages B2S, l'option de table « DMD du bureau ».
// Chaque constat vient avec sa réparation proposée (DmdRepair) : ici, elle n'est jamais écrite.
//
// Rien que du calcul : tout ce que le module lit du poste (fichiers, dossiers, registre, écrans) passe par `DmdUsedReads`,
// que l'application branche sur le système et que les tests branchent sur des valeurs.

import { createHash } from 'node:crypto';
import * as path from 'node:path';
import { type ColorKind, COLOR_PARENTS, colorKindOf, isRead } from './dmdcolors';
import { dmdWindowHidden } from './dmdplace';
import { scriptFacts, type ScriptFacts } from './doctor';
import { t } from './i18n';
import { IniDocument } from './ini';
import type { Rect } from './model';
import { cabinetDmdIni } from './tableoptions';
import { scriptCode } from './vbscript';
import { readVpxDmdItems, readVpxScript, type VpxDmdFlasher, type VpxDmdItems } from './vpxinfo';
import { validRomName } from './vpinspa-dmd';

// ---------------------------------------------------------------------------
// Lectures injectées

/** Réglages de la fenêtre DMD de PinMAME pour une ROM (HKCU\Software\Freeware\Visual PinMame\<rom>), valeurs DWORD. */
export interface PinmameDmdWindow {
  showwindmd?: number;
  dmd_pos_x?: number;
  dmd_pos_y?: number;
  dmd_width?: number;
  dmd_height?: number;
  dmd_doublesize?: number;
}

/** Ce que la fiche lit du poste. Chaque lecture peut ne rien rendre (absent, illisible) : la fiche s'en passe. */
export interface DmdUsedReads {
  /** Texte d'un fichier ; undefined s'il manque ou ne se lit pas. */
  readText(file: string): string | undefined;
  /** Noms des fichiers d'un dossier ; vide s'il n'existe pas. */
  listFiles(dir: string): string[];
  /** Valeurs de la clé de registre de la ROM ; undefined si la clé n'existe pas. */
  pinmameWindow(rom: string): PinmameDmdWindow | undefined;
  /** Rectangles des écrans du bureau. */
  displays(): Rect[];
}

/** Ce qui se règle autour de la table. */
export interface DmdUsedOptions {
  /** Dossier de la table et nom de base (« Table » pour Table.vpx) : le .ini de la table est <dossier>/<base>.ini. */
  folder: string;
  base: string;
  /** VPinballX.ini : le réglage général, sous celui de la table. */
  generalIni?: string;
  /** B2STableSettings.xml, si la borne en a un. */
  b2sSettings?: string;
  /** Clés [ScoreView] que Cyber Pinball a écrites dans le .ini de la table (positions-dmd.json, `written`). */
  written?: Record<string, string>;
  /** Le plugin ScoreView est actif (réglage général) ; vrai par défaut. */
  scoreViewEnabled?: boolean;
  /** Ce que le gabarit ScoreView de la borne applique à sa fenêtre ; par défaut, celui de VPX (« Neon Plasma »). */
  scoreViewLayout?: Partial<ScoreViewLook>;
  /** DMD réels branchés (ZeDMD, PIN2DMD, Pixelcade…), par leur nom. */
  hardware?: string[];
}

// ---------------------------------------------------------------------------
// La fiche

export type DmdOriginKind = 'pinmame' | 'flexdmd' | 'ultradmd' | 'script' | 'pup' | 'segments' | 'spike' | 'vpinspa';

export interface DmdOrigin {
  kind: DmdOriginKind;
  /** ROM (PinMAME, VPinSPA, VPMU) ; moteur SPIKE (unspike, vpmu, spike2…) ; nom du PuP-Pack. */
  detail?: string;
  /**
   * PinMAME : ce que le script demande par UseVPMDMD. `on` : le DMD de PinMAME s'affiche, `desktop` : seulement avec le décor du
   * bureau (UseVPMDMD = DesktopMode), `off` : coupé, `unknown` : le script n'en dit rien.
   */
  vpmDmd?: 'on' | 'desktop' | 'off' | 'unknown';
}

export interface DmdColorisation {
  kind: ColorKind | 'pac';
  rom: string;
  /** Dossier relatif à la table (« serum/afm_113b »). */
  folder: string;
  /** Les fichiers sont nommés comme VPX les lit. */
  read: boolean;
}

export type DmdWhereKind = 'scoreview' | 'flasher' | 'textbox' | 'b2s' | 'pup' | 'hardware';

export interface DmdWhere {
  kind: DmdWhereKind;
  /** Nom de l'objet de la table (flasher, textbox), du pack, du matériel. */
  name?: string;
  /** Le flasher est invisible à l'ouverture de la table (FVIS). */
  hidden?: boolean;
}

/** Aspect d'une fenêtre ou d'un objet à points. */
export interface ScoreViewLook {
  profile: number;
  glass: string;
  roughness: number;
  ambient: number;
}

/** Une clé du .ini de la table qui passe par-dessus le réglage général. */
export interface DmdOverride {
  section: string;
  key: string;
  value: string;
  /** Valeur du réglage général, ou du défaut de VPX ; undefined si le réglage général n'a pas cette clé. */
  general?: string;
}

export type DmdAspectMode = 'dmd' | 'display' | 'segments' | 'scoreview';

export interface DmdAppearance {
  place: DmdWhere;
  mode: DmdAspectMode;
  /** Profil appliqué, à partir de 1 (section [DMD] ou [Alpha]). */
  profile: number;
  /** Profil de l'ancien rendu (Profile<N>Legacy). */
  legacy: boolean;
  /** Réglages effectifs : .ini de la table, sinon réglage général, sinon défaut de VPX. */
  dotTint?: number;
  unlit?: number;
  brightness?: number;
  dotSize?: number;
  /** La table colorise : la teinte des points est ignorée. */
  tintIgnored: boolean;
  /** Verre : image, rugosité, lumière ambiante de 0 à 1 (moyenne des canaux du GAMB d'un flasher). */
  glass?: { image?: string; roughness: number; ambient: number };
  overrides: DmdOverride[];
}

/** Ce qui répare un constat. Jamais écrit par ce module : dmd-reparation.ts l'applique. */
export type DmdRepair =
  | { type: 'iniRemove'; file: string; section: string; keys: string[] }
  | { type: 'registrySet'; rom: string; values: Record<string, number> }
  | { type: 'xmlSet'; file: string; element: string; tag: string; value: string }
  /** `baseSha1` : empreinte du .ini lu à l'analyse (dmdTextSha1) ; la réparation est refusée si le fichier a changé depuis. */
  | { type: 'tableOption'; file: string; content: string; baseSha1: string };

/** Empreinte du texte d'un .ini (absent : texte vide), pour savoir qu'il n'a pas changé depuis l'analyse. */
export function dmdTextSha1(text: string | undefined): string {
  return createHash('sha1').update(text ?? '').digest('hex');
}

export type DmdFindingId = 'scoreViewOff' | 'windowOutside' | 'foreignKeys' | 'dotsDark' | 'pinmameOutside' | 'pinmameDouble' | 'b2sHidesDmd' | 'b2sShowsDmd' | 'b2sXml' | 'desktopOption';

export interface DmdFinding {
  id: DmdFindingId;
  /** `hides` : le DMD ne se voit pas ; `doubles` : il se voit deux fois ; `info` : ne change rien à ce que tu vois, mais explique. */
  severity: 'hides' | 'doubles' | 'info';
  message: string;
  repair?: { label: string; action: DmdRepair };
}

export interface DmdUsed {
  /** Ce que la table et son script disent. */
  sources: DmdOrigin[];
  colorisation: DmdColorisation[];
  places: DmdWhere[];
  aspect: DmdAppearance[];
  findings: DmdFinding[];
  /** Cyber Pinball a lui-même rangé la fenêtre de VPX hors des écrans (DMD masqué dans les réglages) : voulu, aucun constat. */
  parkedByCyberPinball: boolean;
}

// ---------------------------------------------------------------------------
// Profils de VPX 10.8.1

/**
 * Profil [DMD] pris par un flasher : RSTL, plus 1. VPX borne RSTL de 0 à 7 (flasher.cpp l. 1388) mais n'a que sept profils
 * (Renderer.h : m_dmdDotColor[7]) : un RSTL de 7 sortirait du tableau ; on le ramène au dernier profil.
 */
const dmdProfileOf = (renderStyle: number): number => Math.min(6, Math.max(0, Math.trunc(renderStyle))) + 1;

/** Nom d'un profil [DMD] (1 à 7). */
export function dmdProfileName(profile: number): string {
  switch (profile) {
    case 1:
      return t('Legacy');
    case 2:
      return t('plasma néon orange');
    case 3:
      return t('LED rouge');
    case 4:
      return t('LED verte');
    case 5:
      return t('LED jaune');
    case 6:
      return t('plasma neutre');
    default:
      return t('LED neutre');
  }
}

/** Nom d'un profil [Alpha] (1 à 8). */
export function alphaProfileName(profile: number): string {
  switch (profile) {
    case 1:
      return t('plasma néon');
    case 2:
      return t('VFD bleu');
    case 3:
      return t('VFD vert');
    case 4:
      return t('LED rouge');
    case 5:
      return t('LED verte');
    case 6:
      return t('LED jaune');
    case 7:
      return t('plasma neutre');
    default:
      return t('LED neutre');
  }
}

/** Défauts de VPX 10.8.1 (schéma 10.8.1-5436) : teinte des points allumés par profil [DMD]. */
const DOT_TINT = [2970367, 2970367, 1385471, 2359061, 2359295, 16777215, 16777215];
const DEFAULT_UNLIT = 4210752;
const DEFAULT_BRIGHTNESS = 25;
const dotSizeDefault = (profile: number): number => (profile === 2 || profile === 6 ? 0.6 : 0.75);

/** Gabarit ScoreView que VPX applique sans autre choix : « Neon Plasma », verre sale. */
const DEFAULT_LOOK: ScoreViewLook = { profile: 2, glass: 'Glass-Dirty-1', roughness: 0.1, ambient: 0.4 };

// ---------------------------------------------------------------------------
// Lecture du .ini : table par-dessus général

interface Layers {
  table: IniDocument;
  general: IniDocument;
  tablePath: string;
  generalPath?: string;
}

/** Valeur effective d'une clé, et d'où elle vient. */
function iniValue(l: Layers, section: string, key: string): { value: string; from: 'table' | 'general' } | undefined {
  const inTable = l.table.get(section, key)?.trim();
  if (inTable) return { value: inTable, from: 'table' };
  const inGeneral = l.general.get(section, key)?.trim();
  return inGeneral ? { value: inGeneral, from: 'general' } : undefined;
}

const number = (s: string | undefined): number | undefined => {
  if (s === undefined) return undefined;
  const n = Number(s.trim());
  return Number.isFinite(n) ? n : undefined;
};

const isOn = (s: string | undefined): boolean | undefined => {
  const v = s?.trim().toLowerCase();
  if (v === undefined || v === '') return undefined;
  return !(v === '0' || v === 'false' || v === 'no' || v === 'off');
};

const fileOf = (l: Layers, from: 'table' | 'general'): string => (from === 'table' ? l.tablePath : (l.generalPath ?? 'VPinballX.ini')); // i18n-ignore : nom de fichier

/** Les clés d'un profil [DMD] telles que les lit VPX : `Profile<N><Nom>`. */
function dmdKeys(profile: number): { legacy: string; tint: string; unlit: string; brightness: string; size: string } {
  return {
    legacy: `Profile${profile}Legacy`,
    tint: `Profile${profile}DotTint`,
    unlit: `Profile${profile}UnlitDotColor`,
    brightness: `Profile${profile}DotBrightness`,
    size: `Profile${profile}DotSize`,
  };
}

// ---------------------------------------------------------------------------
// Le script

/** Ce que UseVPMDMD du script décide. */
function vpmDmdOf(code: string): DmdOrigin['vpmDmd'] {
  const m = /\bUseVPMDMD\s*=\s*([^\r\n:']+)/i.exec(code);
  if (!m) return 'unknown';
  const v = m[1]!.trim().toLowerCase();
  if (v === 'true' || v === '1' || v === '-1') return 'on';
  if (v === 'false' || v === '0') return 'off';
  return /desktop/.test(v) ? 'desktop' : 'unknown';
}

function sourcesOf(facts: ScriptFacts, code: string, items: VpxDmdItems | undefined): DmdOrigin[] {
  const out: DmdOrigin[] = [];
  if (facts.usesPinmame) out.push({ kind: 'pinmame', detail: facts.roms[0], vpmDmd: vpmDmdOf(code) });
  if (facts.spa) out.push({ kind: 'vpinspa', detail: facts.spa.rom });
  if (facts.spike) out.push({ kind: 'spike', detail: facts.spike.rom ?? facts.spike.game ?? facts.spike.engine });
  if (/CreateObject\s*\(\s*"FlexDMD\.FlexDMD"/i.test(code)) out.push({ kind: 'flexdmd' });
  if (/CreateObject\s*\(\s*"UltraDMD\.DMDObject"/i.test(code)) out.push({ kind: 'ultradmd' });
  // Le script pose lui-même ses points sur un flasher ou une textbox : ni PinMAME ni FlexDMD ne les produit.
  const own = /\bDMDWidth\b|\bDMDPixels\b|\bDMDColoredPixels\b/i.test(code);
  if (own && !facts.usesPinmame && !out.some((s) => s.kind === 'flexdmd' || s.kind === 'ultradmd')) out.push({ kind: 'script' });
  const pack = (facts.pupPlayed === undefined ? facts.pup : facts.pupPlayed) ?? undefined;
  if (pack) out.push({ kind: 'pup', detail: pack.packNames[0] });
  const segmentsOnly = !out.some((s) => s.kind !== 'pup') && (/\bChangedLEDs\b/i.test(code) || !!items?.flashers.some((f) => f.mode === 'segments'));
  if (segmentsOnly) out.push({ kind: 'segments' });
  return out;
}

function colorisationOf(folder: string, roms: readonly string[], reads: DmdUsedReads): DmdColorisation[] {
  const out: DmdColorisation[] = [];
  for (const rom of roms) {
    if (!validRomName(rom)) continue;
    for (const parent of COLOR_PARENTS) {
      const files = reads.listFiles(path.join(folder, parent, rom));
      const kind = colorKindOf(files);
      if (!kind) continue;
      const pacOnly = kind === 'vni' && files.some((f) => /\.pac$/i.test(f)) && !files.some((f) => /\.pal$/i.test(f));
      out.push({ kind: pacOnly ? 'pac' : kind, rom, folder: path.join(parent, rom), read: isRead(kind, files, rom) });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Aspect

function overridesOf(l: Layers, section: string, prefix: string): DmdOverride[] {
  return l.table
    .entries()
    .filter((e) => e.section.toLowerCase() === section.toLowerCase() && e.key.toLowerCase().startsWith(prefix.toLowerCase()))
    .map((e) => ({ section, key: e.key, value: e.value.trim(), general: l.general.get(section, e.key)?.trim() }));
}

function dmdAppearance(l: Layers, place: DmdWhere, mode: DmdAspectMode, profile: number, tintIgnored: boolean, glass?: DmdAppearance['glass']): DmdAppearance {
  const k = dmdKeys(profile);
  const get = (key: string) => iniValue(l, 'DMD', key)?.value;
  return {
    place,
    mode,
    profile,
    legacy: isOn(get(k.legacy)) ?? profile === 1,
    dotTint: number(get(k.tint)) ?? DOT_TINT[profile - 1],
    unlit: number(get(k.unlit)) ?? DEFAULT_UNLIT,
    brightness: number(get(k.brightness)) ?? DEFAULT_BRIGHTNESS,
    dotSize: number(get(k.size)) ?? dotSizeDefault(profile),
    tintIgnored,
    glass,
    overrides: overridesOf(l, 'DMD', `Profile${profile}`),
  };
}

function flasherAppearance(l: Layers, f: VpxDmdFlasher, colored: boolean): DmdAppearance {
  const place: DmdWhere = { kind: 'flasher', name: f.name, hidden: !f.visible || undefined };
  const glass = { image: f.glass.image, roughness: f.glass.roughness, ambient: Math.round(((f.glass.ambient.r + f.glass.ambient.g + f.glass.ambient.b) / 3 / 255) * 100) / 100 };
  if (f.mode === 'segments') {
    const profile = (Math.max(0, Math.trunc(f.profile)) % 8) + 1;
    return { place, mode: 'segments', profile, legacy: false, tintIgnored: false, glass, overrides: overridesOf(l, 'Alpha', `Profile${profile}`) };
  }
  if (f.mode === 'display') {
    const profile = Math.min(2, Math.max(0, Math.trunc(f.profile))) + 1;
    return { place, mode: 'display', profile, legacy: false, tintIgnored: false, glass, overrides: [] };
  }
  return dmdAppearance(l, place, 'dmd', dmdProfileOf(f.profile), colored, glass);
}

// ---------------------------------------------------------------------------
// B2STableSettings.xml

/** Valeur d'une case du B2S Server dans le bloc du jeu (ou à la racine) ; 0 décoché, 1 coché, 2 indéterminé. */
function xmlFlag(xml: string, names: readonly string[], tag: 'HideDMD' | 'HideB2SDMD'): { element: string; value: number } | undefined {
  const find = (text: string): number | undefined => {
    const m = new RegExp(`<${tag}>\\s*(\\d)\\s*</${tag}>`, 'i').exec(text);
    return m ? Number(m[1]) : undefined;
  };
  for (const name of names) {
    if (!/^[\w.-]+$/.test(name)) continue;
    const block = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i').exec(xml);
    const value = block ? find(block[1]!) : undefined;
    if (value !== undefined) return { element: name, value };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// La fiche

/** La fiche d'une table, à partir de son script, de ses objets DMD et de ce que le poste en dit. */
export function dmdUsed(input: { script: string; items?: VpxDmdItems }, options: DmdUsedOptions, reads: DmdUsedReads): DmdUsed {
  const facts = scriptFacts(input.script);
  const code = scriptCode(input.script);
  const items = input.items;
  const tablePath = path.join(options.folder, `${options.base}.ini`);
  const layers: Layers = {
    table: IniDocument.parse(reads.readText(tablePath) ?? ''),
    general: IniDocument.parse(options.generalIni ? (reads.readText(options.generalIni) ?? '') : ''),
    tablePath,
    generalPath: options.generalIni,
  };

  const sources = sourcesOf(facts, code, items);
  const roms = [facts.roms, facts.spa?.rom ? [facts.spa.rom] : [], facts.spike?.rom ? [facts.spike.rom] : []].flat().filter((r, i, all) => all.indexOf(r) === i);
  const colorisation = colorisationOf(options.folder, roms, reads);
  const colored = colorisation.some((c) => c.read);

  const draws = sources.some((s) => s.kind === 'pinmame' || s.kind === 'flexdmd' || s.kind === 'ultradmd' || s.kind === 'spike' || s.kind === 'vpinspa' || s.kind === 'script');
  const scoreViewOn = options.scoreViewEnabled !== false;

  // Les endroits, et l'aspect de chacun.
  const places: DmdWhere[] = [];
  const aspect: DmdAppearance[] = [];
  if (draws && scoreViewOn) {
    const place: DmdWhere = { kind: 'scoreview' };
    places.push(place);
    const look = { ...DEFAULT_LOOK, ...options.scoreViewLayout };
    aspect.push({
      ...dmdAppearance(layers, place, 'scoreview', look.profile, colored, { image: look.glass, roughness: look.roughness, ambient: look.ambient }),
      overrides: [...overridesOf(layers, 'DMD', ''), ...overridesOf(layers, 'ScoreView', '')],
    });
  }
  for (const f of items?.flashers ?? []) {
    const a = flasherAppearance(layers, f, colored);
    places.push(a.place);
    aspect.push(a);
  }
  for (const tb of items?.textboxes ?? []) {
    const place: DmdWhere = { kind: 'textbox', name: tb.name };
    places.push(place);
    // textbox.cpp l. 322 : SetupDMDRender(0, …) — toujours le premier profil, l'ancien rendu.
    aspect.push(dmdAppearance(layers, place, 'dmd', 1, colored));
  }
  const overlay = ['ScoreViewDMDOverlay', 'BackglassDMDOverlay'].some((k) => isOn(layers.table.get('Plugin.B2S', k) ?? layers.general.get('Plugin.B2S', k)) === true);
  if (overlay || facts.b2sName) places.push({ kind: 'b2s', name: facts.b2sName });
  const pup = sources.find((s) => s.kind === 'pup');
  if (pup) places.push({ kind: 'pup', name: pup.detail });
  for (const name of options.hardware ?? []) places.push({ kind: 'hardware', name });

  const findings: DmdFinding[] = [];
  const displays = reads.displays();
  const written = options.written ?? {};
  const mine = (key: string): boolean => written[key] !== undefined && layers.table.get('ScoreView', key)?.trim() === written[key];
  let parked = false;

  // --- ScoreView : coupé, hors des écrans, clés étrangères
  if (draws && scoreViewOn) {
    const output = iniValue(layers, 'ScoreView', 'ScoreViewOutput');
    if (output && number(output.value) === 0 && !(output.from === 'table' && mine('ScoreViewOutput'))) {
      findings.push({
        id: 'scoreViewOff',
        severity: 'hides',
        message: t('Le DMD de VPX est coupé : {file} contient ScoreViewOutput = 0, et ce n’est pas Cyber Pinball qui l’y a mis.', { file: fileOf(layers, output.from) }),
        repair: { label: t('Retirer ScoreViewOutput de {file}', { file: fileOf(layers, output.from) }), action: { type: 'iniRemove', file: fileOf(layers, output.from), section: 'ScoreView', keys: ['ScoreViewOutput'] } },
      });
    } else if (!output || number(output.value) !== 0) {
      const x = iniValue(layers, 'ScoreView', 'ScoreViewWndX');
      const y = iniValue(layers, 'ScoreView', 'ScoreViewWndY');
      const w = iniValue(layers, 'ScoreView', 'ScoreViewWidth');
      const h = iniValue(layers, 'ScoreView', 'ScoreViewHeight');
      const fullScreen = isOn(iniValue(layers, 'ScoreView', 'ScoreViewFullScreen')?.value) === true;
      const rect = { x: number(x?.value), y: number(y?.value), width: number(w?.value), height: number(h?.value) };
      if (!fullScreen && displays.length && [rect.x, rect.y, rect.width, rect.height].every((n) => n !== undefined) && rect.width! > 0 && rect.height! > 0) {
        if (dmdWindowHidden(displays, rect as Rect)) {
          if (x?.from === 'table' && mine('ScoreViewWndX')) parked = true;
          else {
            const from = x!.from;
            findings.push({
              id: 'windowOutside',
              severity: 'hides',
              message: t('La fenêtre du DMD de VPX est placée hors de tes écrans ({file} : x {x}, y {y}, {w} × {h}) : tu ne peux pas la voir.', { file: fileOf(layers, from), x: rect.x!, y: rect.y!, w: rect.width!, h: rect.height! }),
              repair: { label: t('Retirer la place de la fenêtre de {file}', { file: fileOf(layers, from) }), action: { type: 'iniRemove', file: fileOf(layers, from), section: 'ScoreView', keys: ['ScoreViewWndX', 'ScoreViewWndY', 'ScoreViewWidth', 'ScoreViewHeight'] } },
            });
          }
        }
      }
    }
    const foreign = layers.table.entries().filter((e) => e.section.toLowerCase() === 'scoreview' && e.key.toLowerCase().startsWith('scoreview') && !mine(e.key) && !(e.key.toLowerCase() === 'scoreviewoutput' && number(e.value) === 0));
    if (foreign.length) {
      const keys = foreign.map((e) => e.key);
      findings.push({
        id: 'foreignKeys',
        severity: 'info',
        message: t('Le .ini de la table règle lui-même {keys} dans [ScoreView] : Cyber Pinball ne l’a pas écrit, et cela passe avant la place choisie pour le DMD dans les réglages.', { keys: keys.join(', ') }),
        repair: { label: t('Retirer {keys} du .ini de la table', { keys: keys.join(', ') }), action: { type: 'iniRemove', file: tablePath, section: 'ScoreView', keys } },
      });
    }
  }

  // --- Points éteints : luminosité, teinte ou taille qui ne laissent rien voir
  for (const a of aspect) {
    if (a.mode === 'segments' || a.mode === 'display' || a.place.kind === 'textbox') continue;
    const k = dmdKeys(a.profile);
    const culprit =
      a.brightness !== undefined && a.brightness < 1 ? ([k.brightness, a.brightness] as const) : a.dotSize !== undefined && a.dotSize < 0.1 ? ([k.size, a.dotSize] as const) : a.dotTint === 0 && !a.tintIgnored ? ([k.tint, 0] as const) : undefined;
    if (!culprit) continue;
    const at = iniValue(layers, 'DMD', culprit[0]);
    if (!at) continue;
    findings.push({
      id: 'dotsDark',
      severity: 'hides',
      message: t('Les points du DMD ({where}) sont presque invisibles : {key} vaut {value} dans {file}.', { where: a.place.name ?? 'ScoreView', key: culprit[0], value: culprit[1], file: fileOf(layers, at.from) }), // i18n-ignore : « ScoreView » est un nom propre
      repair: { label: t('Retirer {key} de {file}', { key: culprit[0], file: fileOf(layers, at.from) }), action: { type: 'iniRemove', file: fileOf(layers, at.from), section: 'DMD', keys: [culprit[0]] } },
    });
  }

  // --- PinMAME : la fenêtre du registre (hors écran ou en double de celle de VPX)
  const pm = sources.find((s) => s.kind === 'pinmame');
  const rom = pm?.detail;
  const win = validRomName(rom) ? reads.pinmameWindow(rom) : undefined;
  if (win && validRomName(rom) && pm?.vpmDmd !== 'off') {
    const shown = win.showwindmd !== 0;
    const at = { x: (win.dmd_pos_x ?? 0) | 0, y: (win.dmd_pos_y ?? 0) | 0, width: win.dmd_width ?? 0, height: win.dmd_height ?? 0 };
    if (shown && displays.length && at.width > 0 && at.height > 0 && dmdWindowHidden(displays, at)) {
      findings.push({
        id: 'pinmameOutside',
        severity: 'hides',
        message: t('La fenêtre DMD de PinMAME ({rom}) est enregistrée hors de tes écrans (x {x}, y {y}) : elle s’ouvre là où tu ne la vois pas.', { rom, x: at.x, y: at.y }),
        repair: { label: t('Ramener la fenêtre DMD de {rom} dans le coin du bureau', { rom }), action: { type: 'registrySet', rom, values: { dmd_pos_x: 0, dmd_pos_y: 0 } } },
      });
    } else if (shown && win.showwindmd === 1 && draws && scoreViewOn && number(iniValue(layers, 'ScoreView', 'ScoreViewOutput')?.value) !== 0) {
      findings.push({
        id: 'pinmameDouble',
        severity: 'doubles',
        message: t('PinMAME garde sa propre fenêtre DMD ({rom}) en plus de celle de VPX : le DMD peut se voir deux fois. À confirmer en partie.', { rom }),
        repair: { label: t('Fermer la fenêtre DMD de PinMAME pour {rom}', { rom }), action: { type: 'registrySet', rom, values: { showwindmd: 0 } } },
      });
    }
  }

  // --- B2S : les clés du plugin (lues) et B2STableSettings.xml (lu par le B2S Server classique seulement)
  const legacyHidesB2s = isOn(iniValue(layers, 'Plugin.B2SLegacy', 'B2SHideB2SDMD')?.value);
  if (legacyHidesB2s) {
    const from = iniValue(layers, 'Plugin.B2SLegacy', 'B2SHideB2SDMD')!.from;
    findings.push({
      id: 'b2sHidesDmd',
      severity: 'hides',
      message: t('{file} demande au B2S de cacher son DMD (B2SHideB2SDMD) : celui du fronton ne s’affiche pas.', { file: fileOf(layers, from) }),
      repair: { label: t('Retirer B2SHideB2SDMD de {file}', { file: fileOf(layers, from) }), action: { type: 'iniRemove', file: fileOf(layers, from), section: 'Plugin.B2SLegacy', keys: ['B2SHideB2SDMD'] } },
    });
  }
  const legacyHidesDmd = iniValue(layers, 'Plugin.B2SLegacy', 'B2SHideDMD');
  if (legacyHidesDmd && isOn(legacyHidesDmd.value) === false && draws) {
    findings.push({
      id: 'b2sShowsDmd',
      severity: 'doubles',
      message: t('{file} demande au B2S de laisser le DMD de PinMAME visible (B2SHideDMD = false) : il peut se voir en double, avec celui de VPX.', { file: fileOf(layers, legacyHidesDmd.from) }),
      repair: { label: t('Retirer B2SHideDMD de {file}', { file: fileOf(layers, legacyHidesDmd.from) }), action: { type: 'iniRemove', file: fileOf(layers, legacyHidesDmd.from), section: 'Plugin.B2SLegacy', keys: ['B2SHideDMD'] } },
    });
  }
  const xml = options.b2sSettings ? reads.readText(options.b2sSettings) : undefined;
  if (xml && options.b2sSettings) {
    const names = [roms[0], facts.b2sName, options.base].filter((n): n is string => !!n);
    for (const tag of ['HideDMD', 'HideB2SDMD'] as const) {
      const flag = xmlFlag(xml, names, tag);
      // HideDMD vaut « caché » tant qu'il est indéterminé (2) ; HideB2SDMD vaut « visible ».
      if (!flag || (tag === 'HideDMD' ? flag.value !== 0 : flag.value !== 1)) continue;
      const wanted = tag === 'HideDMD' ? '1' : '0';
      findings.push({
        id: 'b2sXml',
        severity: 'info',
        message: t('B2STableSettings.xml demande {tag} = {value} pour {element} ; le plugin B2S de VPX ne lit pas ce fichier, seul un B2S Server classique le suit.', { tag, value: String(flag.value), element: flag.element }),
        repair: { label: t('Mettre {tag} à {value} dans B2STableSettings.xml', { tag, value: wanted }), action: { type: 'xmlSet', file: options.b2sSettings, element: flag.element, tag, value: wanted } },
      });
    }
  }

  // --- Option de table qui laisse le DMD dans le décor du bureau
  if (facts.dmdOptions?.length) {
    const fix = cabinetDmdIni(reads.readText(tablePath) ?? '', facts.dmdOptions);
    if (fix) {
      findings.push({
        id: 'desktopOption',
        severity: 'hides',
        message: t('La table garde son DMD dans le décor du bureau ({options}) : il ne s’affiche pas sur ton écran de DMD.', { options: fix.applied.map((o) => `${o.name} = ${o.from}`).join(', ') }),
        repair: { label: t('Régler {options}', { options: fix.applied.map((o) => `${o.name} = ${o.to}`).join(', ') }), action: { type: 'tableOption', file: tablePath, content: fix.content, baseSha1: dmdTextSha1(reads.readText(tablePath)) } },
      });
    }
  }

  return { sources, colorisation, places, aspect, findings, parkedByCyberPinball: parked };
}

/** La fiche d'un .vpx : lit son script (celui qui le jouera : le .vbs voisin d'abord) et ses objets DMD. undefined si la table ne se lit pas. */
export function dmdUsedOfTable(vpxFile: string, options: Omit<DmdUsedOptions, 'folder' | 'base'>, reads: DmdUsedReads): DmdUsed | undefined {
  const folder = path.dirname(vpxFile);
  const base = path.basename(vpxFile, path.extname(vpxFile));
  const script = reads.readText(path.join(folder, `${base}.vbs`)) ?? readVpxScript(vpxFile);
  if (script === undefined) return undefined;
  return dmdUsed({ script, items: readVpxDmdItems(vpxFile) }, { ...options, folder, base }, reads);
}
