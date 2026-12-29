// Critère de sortie du jalon 3 : chaque règle du médecin détecte son cas sur une
// table piégée exprès. Une table saine sert de témoin : elle ne déclenche rien.

import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { diagnose, FINDING_CODES, pupMemory, pupOptionOps, repairPupForPlay, scriptFacts, setPupMemory, tablePupPacks, type DoctorContext, type Finding } from '../doctor';
import type { PupCabinet } from '../puppack';
import { applyOps, sameFile, type FileOp } from '../fileops';
import { planJourney } from '../journey';
import { mediaErrorsFile, readMediaErrors, recordMediaError } from '../mediaerrors';
import { parseVpxCadence, recordGameCadence } from '../vpxcadence';
import { blocksPlay, playBlockers } from '../playable';
import { readInfo, scanTables, type TableEntry } from '../tables';
import { buildZip } from '../romzip';
import { readDofSetup, type DofSetup } from '../dof';
import { biff, biffStr, cfb, devPcDisplays, framedFullDmd, layeredPack, starTrekPack, u32, vpxSavedWith, vpxWithScript, vpxWithScriptAndImages } from './fixtures';
import { pngFrame } from '../fulldmdframe';
import { dressScreen, tableDressing } from '../fulldmdtable';
import type { Cabinet, PhysicalScreen } from '../model';
import { encodePng } from '../png';
import { buildScriptPatch } from '../scriptpatch';
import { PUP_DISABLED_FOLDER } from '../pupdisabled';
import { writeRomVolume } from '../romscores';
import { romVolumeStatus } from '../romvolume';
import { realMemory, realNv } from './memoires-rom';

const SCRIPT = 'Const cGameName="afm_113b"\r\nLoadVPM "01560000", "WPC.VBS", 3.26\r\nController.GameName = cGameName\r\n';
const TABLE = 'Attack from Mars (Bally 1995)';
/** .directb2s sans image, tel que trouvé à côté d'Indiana Jones (VPW) sur une borne venue de PinUP Popper. */
const EMPTY_B2S = '<?xml version="1.0" encoding="utf-8"?>\r\n<Backglass>\r\n  <Name>Generic</Name>\r\n  <ScreenID>1</ScreenID>\r\n  <Grouping/>\r\n</Backglass>\r\n';
/** Même table, avec un PuP-Pack chargé par le script. */
const PUP_SCRIPT = `${SCRIPT}Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.B2SInit "", cGameName\r\n`;
/** Même table, dont le script écrit le score sur l'écran 5 du pack (PuP-DMD). */
const PUP_LABELS_SCRIPT = `${PUP_SCRIPT}PuPlayer.LabelInit 5\r\nPuPlayer.LabelNew 5,"CurScore","Impact",16,32896,0,1,1,52,80,1,0\r\n`;
/** Même table, dont le script coupe le pack (« usePUP = False », comme 2001 : A Space Odyssey). */
const PUP_OFF_SCRIPT = `${SCRIPT}usePUP = False\r\nIf usePUP = True Then\r\n  Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\n  PuPlayer.B2SInit "", cGameName\r\nEnd If\r\n`;
/** Même table, dont le script appelle vpmInit deux fois : le core.vbs de VPX 10.8 arrête la partie. */
const VPMINIT_TWICE_SCRIPT = `${SCRIPT}Sub Table1_Init\r\n  vpmInit Me\r\n  vpmInit Me\r\nEnd Sub\r\n`;
/** Même table, dont l'option de table « DMD Type » vaut par défaut le DMD du mode bureau (JP's Space Cadet v7.0, tableoptions.test.ts). */
const DESKTOP_DMD_SCRIPT = `${SCRIPT}Sub Table1_OptionEvent(ByVal e)\r\n  x = Table1.Option("DMD Type", 0, 1, 1, 0, 0, Array("Desktop DMD", "FlexDMD"))\r\nEnd Sub\r\n`;
/** Même table refaite sans ROM, en FlexDMD, dont le script ne lance jamais PuP (Game of Thrones LE, VPW). */
const NO_PUP_SCRIPT = 'Const cGameName="afm_113b"\r\nSub Table1_Init\r\n  LoadEM\r\n  Set FlexDMD = CreateObject("FlexDMD.FlexDMD")\r\nEnd Sub\r\n';
/** Même table sans ROM, dont le script n'envoie au plugin PUP que l'effet DOF 105 (E105). */
const NOT_DRIVEN_SCRIPT = `${NO_PUP_SCRIPT}Sub Kicker1_Hit\r\n  DOF 105, DOFPulse\r\nEnd Sub\r\n`;
/** Script qui lit la racine du PuP-Pack à son chargement (pupRootAtLoad), et plus tard dans une Sub (ignoré). */
const PUP_ROOT_SCRIPT = `${SCRIPT}Dim PuPlayer: Set PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nDim screenFile: screenFile = PuPlayer.GetRoot & "DarkestDungeon\\ScreenType.txt"\r\nSub Later\r\n  x = PuPlayer.GetRoot & "Autre\\a.txt"\r\nEnd Sub\r\n`;
/** Table de JP : FlexDMD lancé, noms d'images assemblés par « "VPX." & … » (flexprewarm.ts). */
const FLEX_JP_SCRIPT = `Set FlexDMD = CreateObject("FlexDMD.FlexDMD")\r\nFlexDMD.Run = True\r\nChars(65) = "d_a"\r\nSub Show(c) : FlexDMD.NewImage "", "VPX." & Chars(c) & "&dmd=2" : End Sub\r\n`;
/** Fichier POV (VPX 10.7, XML) d'une vue borne en mode « Window » (povview.ts). */
const POV_WINDOW = '<?xml version="1.0" encoding="UTF-8"?>\r\n<POV>\r\n  <fullscreen>\r\n    <LayoutMode>2</LayoutMode>\r\n    <rotation>0</rotation>\r\n    <xscale>1.15</xscale>\r\n    <yscale>1.08</yscale>\r\n    <ViewVOfs>-4.5</ViewVOfs>\r\n  </fullscreen>\r\n</POV>\r\n';
/** Borne à trois écrans : backglass, DMD 4:1, pas de topper ; playfield 16:9 couché, Windows en paysage. */
const CABINET: PupCabinet = {
  backglass: true,
  dmd: true,
  topper: false,
  dmdRatio: 4,
  backglassRatio: 16 / 9,
  aspects: { playfield: 16 / 9, backglass: 16 / 9, dmd: 4 },
};
const HEADER = 'ScreenNum,ScreenDes,PlayList,PlayFile,Loopit,Active,Priority,CustomPos';
const SCREENS = `${HEADER}\r\n0,Topper,,,0,Off,0,\r\n2,Backglass,,,0,ForceON,0,\r\n5,FullDMD,,,0,ForceON,0,\r\n`;

function write(file: string, content: string | Buffer = ''): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

// --- Médias factices : de vrais en-têtes (dimensions lues par readMediaDimensions), le reste vide. ---

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
}

function png(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', Buffer.alloc(10)), chunk('IEND', Buffer.alloc(0))]);
}

function box(type: string, ...payload: Buffer[]): Buffer {
  const body = Buffer.concat(payload);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

/** MP4 réduit à ftyp et moov > trak > tkhd (version 0, matrice identité). */
function mp4(width: number, height: number): Buffer {
  const t = Buffer.alloc(84);
  t.writeInt32BE(0x10000, 40);
  t.writeInt32BE(0x10000, 56);
  t.writeInt32BE(0x40000000, 72);
  t.writeUInt32BE(width * 65536, 76);
  t.writeUInt32BE(height * 65536, 80);
  return Buffer.concat([box('ftyp', Buffer.from('isom\0\0\0\0isomavc1', 'latin1')), box('moov', box('trak', box('tkhd', t)))]);
}

/** Fichier de medias\ de la table. */
const media = (folder: string, name: string) => path.join(folder, 'medias', name);

/** Texte à chercher tel quel dans une expression régulière. */
const reEscape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Médias sains : chaque type au bon nom, aux proportions de son écran. */
function healthyMedias(folder: string): void {
  write(media(folder, `(Wheel) ${TABLE}.png`), png(512, 512));
  write(media(folder, `(Playfield) ${TABLE}.mp4`), mp4(1920, 1080));
  write(media(folder, `(Backglass) ${TABLE}.mp4`), mp4(1920, 1080));
  write(media(folder, `(DMD) ${TABLE}.png`), png(512, 128));
  write(media(folder, `(GameHelp) ${TABLE}.png`), png(800, 600));
  write(media(folder, `(GameHelp) ${TABLE} 2.png`), png(800, 600));
}

/** Journaux (erreurs de lecture des médias), à côté des tables piégées. */
const logsOf = (folder: string) => path.join(path.dirname(folder), '_journaux');

/** Une table saine dans son dossier : backglass, ROM rangée, .info. */
/** Nom tel que l'écrivait fs.cpSync de Node 22 sous Windows : l'UTF-8 relu en cp1252. */
function mangled(name: string): string {
  return new TextDecoder('windows-1252').decode(Buffer.from(name, 'utf8'));
}

function healthyTable(tablesDir: string): string {
  const folder = path.join(tablesDir, TABLE);
  write(path.join(folder, `${TABLE}.vpx`), 'vpx');
  write(path.join(folder, `${TABLE}.directb2s`), 'b2s');
  write(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'), 'rom');
  // afm_113b est un clone d'afm_113 : sa parente est là aussi, sinon PinMAME ne démarre pas.
  write(path.join(folder, 'pinmame', 'roms', 'afm_113.zip'), 'rom parente');
  write(path.join(folder, `${TABLE}.info`), '{}');
  return folder;
}

/** Pack sain : pupvideos\afm_113b, option appliquée (les .pup de la racine sont ceux de l'option 1). */
function healthyPack(folder: string): string {
  const pack = path.join(folder, 'pupvideos', 'afm_113b');
  for (const dir of ['', path.join('PuP-Pack_Options', 'Option 1 - Backglass DMD Separate')]) {
    write(path.join(pack, dir, 'screens.pup'), SCREENS);
    write(path.join(pack, dir, 'triggers.pup'), 'triggers');
  }
  write(path.join(pack, 'Option 1 - Backglass DMD Separate.bat'), 'xcopy /y "PuP-Pack_Options\\Option 1 - Backglass DMD Separate\\*"\r\n');
  write(path.join(pack, 'Backglass', 'attract.mp4'), 'mp4');
  // Le pack occupe la fenêtre du DMD (écran 5) d'une table à ROM : le DMD de la ROM reste devant.
  write(path.join(folder, `${TABLE}.ini`), '[ScoreView]\r\nPriority.PUP = 0\r\n');
  return pack;
}

/** Pack sans option dont l'écran 5 (où le script écrit le score) a ce CustomPos dans le fronton (City Hunter). */
function dmdInBackglassPack(folder: string, customPos: string): void {
  const pack = healthyPack(folder);
  fs.rmSync(path.join(pack, 'PuP-Pack_Options'), { recursive: true });
  fs.rmSync(path.join(pack, 'Option 1 - Backglass DMD Separate.bat'));
  write(path.join(pack, 'screens.pup'), `${HEADER}\r\n2,Backglass,,,0,ForceON,0,\r\n5,FullDMD,,,0,ForceON,0,${customPos}\r\n`);
}

/** Bibliothèque de ROM du dossier des tables piégé (à côté des tables, sans .vpx). */
const libraryOf = (folder: string) => path.join(path.dirname(folder), '_bibliotheque');

interface Trap {
  code: Finding['code'];
  /** Pose le piège dans la table saine (ou ailleurs dans le dossier des tables). */
  arm: (folder: string, tablesDir: string) => void;
  script?: DoctorContext['script'];
  /** Contexte en plus (journal de VPX), qui peut dépendre du dossier de la table. */
  ctx?: (folder: string) => Partial<DoctorContext>;
}
/** Configuration DOF de la borne, à côté du dossier des tables, avec ces ROM dans directoutputconfig51.ini. */
function dofSetupWith(folder: string, roms: string[]): DofSetup {
  const dir = path.join(path.dirname(folder), '_dof');
  write(path.join(dir, 'directoutputconfig51.ini'), ['[Config DOF]', ...roms.map((r) => `${r},S11 Red,0`), ''].join('\r\n'));
  return readDofSetup(dir);
}

const SPIKE_SCRIPT = 'Set Controller = CreateObject("UnSpike.Controller")\r\nController.GameName = "guardians"';

/** Un UnSpike complet, sans aucune carte dans roms\. */
function spikeEngine(folder: string): void {
  for (const f of ['unspike-vpx.dll', 'unspike-launcher.exe', 'unspike.exe', 'runtime/guest/lib/hwshim.so']) write(path.join(folder, 'unspike', f), '');
}

const TRAPS: Trap[] = [
  {
    code: 'outsideFolder',
    arm: (folder, tablesDir) => {
      for (const f of fs.readdirSync(folder)) fs.rmSync(path.join(folder, f), { recursive: true });
      fs.rmdirSync(folder);
      write(path.join(tablesDir, `${TABLE}.vpx`), 'vpx');
    },
  },
  // Un autre jeu de même titre rangé ici (tableversions.ts) : classé avant la table saine, il est celui qu'on diagnostique.
  { code: 'otherGameInFolder', arm: (folder) => write(path.join(folder, 'Attack from Mars (Allied 1960).vpx'), 'vpx') },
  // Sous-dossier écrit par l'ancien fs.cpSync de Node 22 : « désactivés » devenu « dÃ©sactivÃ©s » (copytree.ts).
  { code: 'folderMangled', arm: (folder) => write(path.join(folder, mangled('pupvideos (désactivés)'), 'afm_113b', 'screens.pup'), SCREENS) },
  { code: 'scriptOverride', arm: (folder) => write(path.join(folder, `${TABLE}.vbs`), 'script extrait') },
  // .vbs de Cyber Pinball (PuP-Pack allumé) tiré du script d'une version précédente de la table.
  {
    code: 'scriptPatchStale',
    arm: (folder) => {
      write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(PUP_OFF_SCRIPT.replace('3.26', '3.27')));
      write(path.join(folder, `${TABLE}.vbs`), buildScriptPatch(PUP_OFF_SCRIPT, [scriptFacts(PUP_OFF_SCRIPT).pup!.disabledBy!])!);
    },
  },
  // Script écrit pour un ancien core.vbs : vpmInit appelé deux fois (Back to the Future, scriptcompat.test.ts).
  {
    code: 'scriptCoreCompat',
    arm: (folder) => write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(VPMINIT_TWICE_SCRIPT)),
    script: scriptFacts(VPMINIT_TWICE_SCRIPT),
  },
  // DMD dessiné dans le décor du mode bureau, invisible sur une borne : l'option de table passe sur FlexDMD.
  {
    code: 'dmdDesktopOption',
    arm: (folder) => write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(DESKTOP_DMD_SCRIPT)),
    script: scriptFacts(DESKTOP_DMD_SCRIPT),
  },
  { code: 'backglassMissing', arm: (folder) => fs.rmSync(path.join(folder, `${TABLE}.directb2s`)) },
  {
    code: 'backglassMisnamed',
    arm: (folder) => fs.renameSync(path.join(folder, `${TABLE}.directb2s`), path.join(folder, '1492939964_AttackFromMars(Bally1995)v2.directb2s')),
  },
  { code: 'backglassStray', arm: (folder) => write(path.join(folder, 'Ancien backglass.directb2s'), 'b2s') },
  // Bouchon « Generic » d'une installation PinUP Popper (Indiana Jones, 13/11/2026) : le plugin B2S plante dessus.
  { code: 'backglassEmpty', arm: (folder) => write(path.join(folder, `${TABLE}.directb2s`), EMPTY_B2S) },
  { code: 'romMissing', arm: (folder) => fs.rmSync(path.join(folder, 'pinmame'), { recursive: true }) },
  // Couleurs du DMD (dmdcolors.ts) : colorisation PIN2DMD déposée seule, rangée sous le nom de son fichier (21/11/2026).
  { code: 'dmdColorsMisnamed', arm: (folder) => write(path.join(folder, 'vni', 'pin2dmd', 'pin2dmd.pal'), 'pal') },
  { code: 'dmdColorsOtherRom', arm: (folder) => write(path.join(folder, 'serum', 'afm_11', 'afm_11.cRZ'), 'crz') },
  { code: 'dmdColorsUnread', arm: (folder) => write(path.join(folder, 'serum', 'afm_113b', 'afm_113b.cROM'), 'crom') },
  // Colorisation .pac sur un PC sans le Visual C++ 2013 que pin2color demande.
  { code: 'dmdColorsPacRuntime', arm: (folder) => write(path.join(folder, 'vni', 'afm_113b', 'pin2dmd.pac'), 'pac'), ctx: (folder) => ({ systemDir: path.join(folder, 'system32-vide') }) },
  // Sons remasterisés (altsoundpack.ts) : un .wav posé dans music, le plugin AltSound ferme VPX (0xC0000005).
  { code: 'altsoundCrash', arm: (folder) => write(path.join(folder, 'altsound', 'afm_113b', 'music', 'theme.wav'), 'wav') },
  {
    code: 'romMisplaced',
    arm: (folder) => fs.renameSync(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'), path.join(folder, 'afm_113b.zip')),
  },
  // Bibliothèque de ROM : la ROM y est, mais la table n'a pas de lien.
  {
    code: 'romNotLinked',
    arm: (folder) => {
      write(path.join(libraryOf(folder), 'afm_113b.zip'), 'rom');
      fs.rmSync(path.join(folder, 'pinmame'), { recursive: true });
    },
    ctx: (folder) => ({ romLibrary: libraryOf(folder) }),
  },
  // Puces de la ROM déballées à la racine de la table (ancien import d'un zip à sous-dossier).
  {
    code: 'romScattered',
    arm: (folder) => {
      fs.rmSync(path.join(folder, 'pinmame'), { recursive: true });
      write(path.join(folder, 'afm_113b.rom'), 'puce');
      write(path.join(folder, 'afm_u6.l1'), 'son');
    },
  },
  // ROM dont les puces sont dans un sous-dossier du zip : PinMAME ne la lit pas.
  {
    code: 'romNested',
    arm: (folder) => {
      const chip = path.join(folder, 'puce.tmp');
      write(chip, 'puce');
      write(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'), buildZip([{ from: chip, name: 'afm_113b/afm_113b.rom' }]));
      fs.rmSync(chip);
    },
  },
  // Copie identique au lieu d'un lien.
  { code: 'romCopy', arm: (folder) => write(path.join(libraryOf(folder), 'afm_113b.zip'), 'rom'), ctx: (folder) => ({ romLibrary: libraryOf(folder) }) },
  // Clone sans sa parente (afm_113b est un clone d'afm_113) : la parente est dans la bibliothèque, il manque le lien.
  {
    code: 'romCloneParent',
    arm: (folder) => {
      fs.rmSync(path.join(folder, 'pinmame', 'roms', 'afm_113.zip'));
      write(path.join(libraryOf(folder), 'afm_113.zip'), 'rom parente');
    },
    ctx: (folder) => ({ romLibrary: libraryOf(folder) }),
  },
  // Alias de ROM (romalias.ts) : révision voisine dans la bibliothèque, ancien nom de VPinMAME, alias devenu inutile.
  {
    code: 'romAlias',
    arm: (folder) => {
      fs.rmSync(path.join(folder, 'pinmame'), { recursive: true });
      write(path.join(libraryOf(folder), 'afm_11.zip'), 'rom 1.1');
    },
    ctx: (folder) => ({ romLibrary: libraryOf(folder) }),
  },
  {
    code: 'romAliasHistoric',
    arm: (folder) => {
      fs.rmSync(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'));
      write(path.join(folder, 'pinmame', 'roms', 'bond.zip'), 'rom bond');
    },
    script: scriptFacts('Const cGameName="goldfinger"\r\nLoadVPM "01560000", "S11.VBS", 3.26\r\nController.GameName = cGameName\r\n'),
  },
  { code: 'romAliasObsolete', arm: (folder) => write(path.join(folder, 'pinmame', 'alias.txt'), '# révision voisine\r\nafm_113b,afm_11\r\n') },
  { code: 'romUnknown', arm: () => {}, script: scriptFacts('LoadVPM "01560000", "WPC.VBS", 3.26\r\nController.GameName = RomChoisie()\r\n') },
  {
    code: 'dmdFolderMissing',
    arm: () => {},
    script: scriptFacts(`${SCRIPT}With FlexDMD\r\n  .ProjectFolder = "./TheGooniesDMD/"\r\nEnd With\r\n`),
  },
  { code: 'scriptUnreadable', arm: () => {}, script: { error: 'VPinballX -ExtractVBS a échoué (code 1)' } },
  {
    code: 'crashReport',
    arm: (folder) => {
      write(path.join(folder, 'crash.txt'), 'Reason: 0xC0000005 - EXCEPTION_ACCESS_VIOLATION\n');
      write(path.join(folder, 'crash.dmp'), 'x'.repeat(1024));
    },
  },
  // Copie coupée en route : le nom provisoire resté dans le dossier de la table (copytree.ts, import reprenable).
  { code: 'copyInterrupted', arm: (folder) => write(path.join(folder, 'pupvideos', 'AFM PuP-Pack v2', 'intro.mp4.partiel-4242'), 'x'.repeat(2048)) },
  { code: 'infoMissing', arm: (folder) => fs.rmSync(path.join(folder, `${TABLE}.info`)) },
  // PuP-Packs (docs/recherche/pup-packs.md, § 4.4).
  { code: 'pupMissing', arm: (folder) => write(path.join(folder, 'pupvideos', 'AFM PuP-Pack v2', 'screens.pup'), SCREENS), script: scriptFacts(PUP_SCRIPT) },
  {
    code: 'pupNested',
    arm: (folder) => {
      const pack = healthyPack(folder);
      const inner = path.join(path.dirname(pack), 'tmp');
      fs.renameSync(pack, inner);
      fs.mkdirSync(pack);
      fs.renameSync(inner, path.join(pack, 'afm_113b'));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupOrphan',
    arm: (folder) => {
      healthyPack(folder);
      write(path.join(folder, 'pupvideos', 'afm_10', 'screens.pup'), SCREENS);
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    // Ghostbusters LE, 29/11/2026 : le pack au nom du script (186 fichiers) à côté du pack complet (374).
    code: 'pupPoorer',
    arm: (folder) => {
      healthyPack(folder);
      write(path.join(folder, 'pupvideos', 'afm_1132s', 'screens.pup'), SCREENS);
      write(path.join(folder, 'pupvideos', 'afm_1132s', 'Backglass', 'intro.mp4'), 'x'.repeat(1_000_000));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupOptionNotApplied',
    arm: (folder) => {
      const pack = healthyPack(folder);
      for (const f of ['screens.pup', 'triggers.pup']) fs.rmSync(path.join(pack, f));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    // Pack sans screens.pup ni option, comme PinUP Popper les garde (Daredevil, 24 : 17/11/2026) :
    // ses playlists et déclencheurs visent les écrans 2 et 5, que rien ne déclare.
    code: 'pupNoScreens',
    arm: (folder) => {
      const pack = path.join(folder, 'pupvideos', 'afm_113b');
      write(path.join(pack, 'playlists.pup'), 'ScreenNum,Folder,Des,AlphaSort,RestSeconds,Volume,Priority\r\n2,Backglass,,0,0,100,1\r\n5,"FullDMD",,0,0,100,1\r\n');
      write(path.join(pack, 'triggers.pup'), 'ID,Active,Descript,Trigger,ScreenNum,PlayList,PlayFile,Volume,Priority,Length,Counter,RestSeconds,Loop,Defaults\r\n1,1,Attract,D1,2,Backglass,attract.mp4,100,1,0,0,0,1,\r\n');
      write(path.join(pack, 'Backglass', 'attract.mp4'), 'mp4');
      write(path.join(pack, 'FullDMD', 'score.mp4'), 'mp4');
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    // Option appliquée faite pour une borne sans DMD (encart vide), alors que la borne en a un.
    code: 'pupOptionUnsuited',
    arm: (folder) => {
      const pack = path.join(folder, 'pupvideos', 'afm_113b');
      fs.mkdirSync(pack, { recursive: true });
      starTrekPack(pack);
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    // Option choisie dans la fiche (3), fichiers d'une autre (1) en place : un .bat lancé à la main.
    code: 'pupOptionMismatch',
    arm: (folder) => {
      const pack = path.join(folder, 'pupvideos', 'afm_113b');
      fs.mkdirSync(pack, { recursive: true });
      starTrekPack(pack);
      write(path.join(folder, `${TABLE}.info`), JSON.stringify({ CyberPinball: { pup: { afm_113b: { option: 'Option 3 - BG and Topper Seperate', chosen: 'user' } } } }));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupScreenAbsent',
    arm: (folder) => {
      const pack = healthyPack(folder);
      // Topper allumé à la racine et dans l'option : la borne n'en a pas.
      const topper = SCREENS.replace('0,Topper,,,0,Off,0,', '0,Topper,,,0,ForceON,0,');
      write(path.join(pack, 'screens.pup'), topper);
      write(path.join(pack, 'PuP-Pack_Options', 'Option 1 - Backglass DMD Separate', 'screens.pup'), topper);
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupPlayfieldScreen',
    arm: (folder) => {
      const pack = healthyPack(folder);
      const playfield = `${SCREENS}3,Playfield,,,0,ForcePoP,0,\r\n`;
      write(path.join(pack, 'screens.pup'), playfield);
      write(path.join(pack, 'PuP-Pack_Options', 'Option 1 - Backglass DMD Separate', 'screens.pup'), playfield);
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupScriptDriven',
    arm: (folder) => write(path.join(folder, 'pupvideos', 'afm_113b', 'Attract', 'intro.mp4'), 'mp4'),
    script: scriptFacts(`${PUP_SCRIPT}PuPlayer.playlistadd 2, "Attract", 1, 0\r\n`),
  },
  // Pack bien rangé, que le script ne lance jamais (« usePUP = False »).
  // Playlist dont l'image transparente « aaclear.png » passe après « Overlay1.png » pour le plugin PUP.
  {
    code: 'pupPlaylistOrder',
    arm: (folder) => {
      const pack = healthyPack(folder);
      write(path.join(pack, 'PupAlphas', 'aaclear.png'), 'png');
      write(path.join(pack, 'PupAlphas', 'Overlay1.png'), 'png');
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  // Image PNG nommée comme une vidéo (Game of Thrones LE : « Stark.mp4 ») : jouée en boucle d'une image.
  {
    code: 'pupFileNames',
    arm: (folder) => {
      const pack = healthyPack(folder);
      write(path.join(pack, 'Attract', 'logo.mp4'), Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  // Déclencheur actif dont le fichier n'est pas dans le pack.
  {
    code: 'pupFilesMissing',
    arm: (folder) => {
      const pack = healthyPack(folder);
      write(path.join(pack, 'Attract', 'intro.mp4'), Buffer.from('000000146674797069736f6d', 'hex'));
      write(path.join(pack, 'triggers.pup'), 'ID,Active,Descript,Trigger,ScreenNum,PlayList,PlayFile\r\n1,1,Intro,D1,2,Attract,absent.mp4\r\n');
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  // Déclencheur actif sur une playlist vide (sans fichier choisi : le plugin y tire au hasard).
  {
    code: 'pupPlaylistsEmpty',
    arm: (folder) => {
      const pack = healthyPack(folder);
      fs.mkdirSync(path.join(pack, 'Intro'), { recursive: true });
      write(path.join(pack, 'playlists.pup'), 'ScreenNum,Folder,Des,AlphaSort,RestSeconds,Volume,Priority\r\n2,Intro,,0,30,100,0\r\n2,Unused,,0,30,100,0\r\n');
      write(path.join(pack, 'triggers.pup'), 'ID,Active,Descript,Trigger,ScreenNum,PlayList,PlayFile\r\n1,1,Intro,D1,2,Intro,\r\n');
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  // Borne FullDMD, pack sur l'écran 5 (Aerosmith option 6, Elvira) : la ligne Priority.PUP = 0 d'une ancienne
  // réparation éteint le pack, elle est retirée (pupdmdfront.ts) ; le médecin n'en pose plus, la décision des médias s'en charge (medias-applique.ts).
  {
    code: 'pupDmdFrontUndo',
    arm: (folder) => {
      healthyPack(folder);
    },
    script: scriptFacts(PUP_SCRIPT),
    ctx: () => ({ cabinet: { ...CABINET, dmdRatio: 16 / 9, fullDmd: true, aspects: { playfield: 16 / 9, backglass: 16 / 9, dmd: 16 / 9 } } }),
  },
  // PuP-DMD posé dans le fronton (City Hunter) : la fenêtre du DMD de la borne resterait vide.
  {
    code: 'pupDmdInBackglass',
    arm: (folder) => dmdInBackglassPack(folder, '"2,0,0,100,100"'),
    script: scriptFacts(PUP_LABELS_SCRIPT),
  },
  // Le même, déjà placé sur le DMD, sur une borne qui n'a plus d'écran DMD.
  {
    code: 'pupDmdBackToBackglass',
    arm: (folder) => {
      dmdInBackglassPack(folder, '"5,0,-10,100,200"');
      write(path.join(folder, `${TABLE}.info`), JSON.stringify({ CyberPinball: { pup: { afm_113b: { dmd: { screen: 5, customPos: '2,0,0,100,100', applied: '5,0,-10,100,200' } } } } }));
    },
    script: scriptFacts(PUP_LABELS_SCRIPT),
    ctx: () => ({ cabinet: { ...CABINET, dmd: false } }),
  },
  // Fond plein écran listé après l'écran des vidéos (The Addams Family, Stargate) : il les cacherait.
  {
    code: 'pupLayerOrder',
    arm: (folder) => {
      healthyPack(folder);
      layeredPack(path.join(folder, 'pupvideos', 'afm_113b'), 'opaque', ['Option 1 - Backglass DMD Separate']);
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupDisabledByScript',
    arm: (folder) => {
      healthyPack(folder);
      write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(PUP_OFF_SCRIPT));
    },
    script: scriptFacts(PUP_OFF_SCRIPT),
  },
  // PuP-Pack désactivé dans « Parties du jeu » (pupdisabled.ts) : l'état, sans rien réclamer.
  {
    code: 'pupPackDisabled',
    arm: (folder) => {
      healthyPack(folder);
      fs.mkdirSync(path.join(folder, PUP_DISABLED_FOLDER));
      fs.renameSync(path.join(folder, 'pupvideos', 'afm_113b'), path.join(folder, PUP_DISABLED_FOLDER, 'afm_113b'));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  // Pack désactivé, mais le .vbs de Cyber Pinball l'allume encore (application arrêtée entre les deux).
  {
    code: 'pupPackDisabledScript',
    arm: (folder) => {
      healthyPack(folder);
      write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(PUP_OFF_SCRIPT));
      write(path.join(folder, `${TABLE}.vbs`), Buffer.from(buildScriptPatch(PUP_OFF_SCRIPT, [scriptFacts(PUP_OFF_SCRIPT).pup!.disabledBy!])!, 'latin1'));
      fs.mkdirSync(path.join(folder, PUP_DISABLED_FOLDER));
      fs.renameSync(path.join(folder, 'pupvideos', 'afm_113b'), path.join(folder, PUP_DISABLED_FOLDER, 'afm_113b'));
    },
    script: scriptFacts(PUP_OFF_SCRIPT),
  },
  // Table originale en FlexDMD dont le script ne lance jamais PuP (Game of Thrones LE, VPW).
  {
    code: 'pupNotLoaded',
    arm: (folder) => {
      healthyPack(folder);
      write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(NO_PUP_SCRIPT));
    },
    script: scriptFacts(NO_PUP_SCRIPT),
  },
  // Pack d'une autre version du jeu : il n'attend que E7, le script n'envoie que E105 (pupnotdriven.test.ts).
  {
    code: 'pupNotDriven',
    arm: (folder) => {
      const pack = healthyPack(folder);
      for (const dir of ['', path.join('PuP-Pack_Options', 'Option 1 - Backglass DMD Separate')]) {
        write(path.join(pack, dir, 'triggers.pup'), 'ID,Active,Descript,Trigger,ScreenNum,PlayList,PlayFile\r\n357,1,Start Backglass,E7,2,Backglass,attract.mp4\r\n');
      }
      write(path.join(folder, `${TABLE}.vpx`), vpxWithScript(NOT_DRIVEN_SCRIPT));
    },
    script: scriptFacts(NOT_DRIVEN_SCRIPT),
  },
  {
    code: 'pupCaptureUnseen',
    arm: (folder) => {
      const pack = healthyPack(folder);
      write(path.join(pack, 'triggers.pup'), 'ID,Active,Descript,Trigger,ScreenNum,PlayList\r\n2,1,Drain,D2,2,Drain\r\n');
      write(path.join(pack, 'PupCapture', '2.bmp'), 'bmp');
    },
    script: scriptFacts(NO_PUP_SCRIPT),
  },
  {
    code: 'pupCaptureRom',
    arm: (folder) => {
      const pack = healthyPack(folder);
      write(path.join(pack, 'PupCapture', '1.bmp'), 'bmp');
      // Le pack venait d'un dossier « afm_11 » (autre version de la ROM), renommé à l'import.
      write(path.join(folder, `${TABLE}.info`), JSON.stringify({ CyberPinball: { pup: { afm_113b: { origin: 'afm_11' } } } }));
    },
    script: scriptFacts(PUP_SCRIPT),
  },
  {
    code: 'pupLog',
    arm: (folder) => {
      healthyPack(folder);
    },
    script: scriptFacts(PUP_SCRIPT),
    ctx: (folder) => ({
      vpxLog: [
        `2026-10-20 21:00:00.000 INFO  [Main] [PinTable::LoadGameFromFilename@1419] LoadGameFromFilename ${path.join(folder, `${TABLE}.vpx`)}`,
        // Lignes de VPX 10.8.1 lancé par Cyber Pinball (sans l'éditeur : jamais « Starting Play mode »).
        '2026-10-20 21:00:02.500 INFO  [Main] [MsgPI::MsgPlugin::Load@520] Plugin PUP loaded (library: plugin-pup64.dll) [id=13]',
        '2026-10-20 21:00:02.600 INFO  [Main] [Player::Player@727] Starting script',
        `2026-10-20 21:00:03.000 INFO  [Main] [PUP::PUPManager::SetGameDir@155] PUP path: ${path.join(folder, 'pupvideos', 'afm_113b')}`,
        '2026-10-20 21:00:03.100 INFO  [Main] [PUP::PUPManager::LoadConfig@213] No screens.pup file found',
      ].join('\r\n'),
    }),
  },
  {
    code: 'manualView',
    arm: (folder) => write(path.join(folder, `${TABLE}.ini`), '[Player]\r\nCabinetAutofitMode = 0\r\n\r\n[TableOverride]\r\nViewCabVOfs = 12\r\n'),
  },
  // Cadrage de l'installation d'origine figé à l'ajout (origin-framing.ts, 23/11/2026) : dit pour information.
  {
    code: 'originFraming',
    arm: (folder) => {
      write(path.join(folder, `${TABLE}.ini`), '[Player]\r\nCabinetAutofitMode = 1\r\nCabinetAutofitKeepTop = 0\r\n');
      write(path.join(folder, `${TABLE}.info`), JSON.stringify({ CyberPinball: { framing: { from: 'VPX 10.8.1.5436', mode: 'auto', shape: 'landscape', keys: ['CabinetAutofitMode', 'CabinetAutofitKeepTop'] } } }));
    },
  },
  // Vue de borne enregistrée dans la table à champ de vision démesuré, en cadrage manuel (Stargate, 06/12/2026).
  {
    code: 'cabinetViewWide',
    arm: (folder) => {
      const fov = Buffer.alloc(4);
      fov.writeFloatLE(90, 0);
      const script = Buffer.from(SCRIPT, 'latin1');
      const gameData = Buffer.concat([biff('NAME', biffStr('Table1')), biff('CODE'), u32(script.length), script, biff('FOVF', fov), biff('ENDB')]);
      write(path.join(folder, `${TABLE}.vpx`), cfb({ TableName: 'Table' }, { GameData: gameData }));
      write(path.join(folder, `${TABLE}.ini`), '[Player]\r\nCabinetAutofitMode = 0\r\n');
    },
    ctx: () => ({ orientation: portraitOrientation() }),
  },
  // Vue de borne réglée pour la table sous un VPX d'avant 10.8.1 (reprise d'une installation PinUP Popper, 17/11/2026).
  { code: 'importedView', arm: (folder) => write(path.join(folder, `${TABLE}.ini`), '[TableOverride]\r\nViewCabHOfs = 1.5\r\nViewCabVOfs = 8\r\nViewCabScaleY = 1.04\r\n') },
  // Fichier POV de la communauté posé avec la table (povview.ts) : rien de choisi pour elle, il est repris.
  { code: 'povView', arm: (folder) => write(path.join(folder, `${TABLE}.pov`), POV_WINDOW) },
  // Le même, quand un cadrage a été choisi pour la table : seulement proposé.
  {
    code: 'povOffered',
    arm: (folder) => {
      write(path.join(folder, `${TABLE}.pov`), POV_WINDOW);
      write(path.join(folder, `${TABLE}.ini`), '[Player]\r\nCabinetAutofitMode = 1\r\n');
    },
  },
  // POV d'une vue « Legacy » tournée de 270° : de travers sur un playfield en portrait, écarté.
  { code: 'povWrongWay', arm: (folder) => write(path.join(folder, `${TABLE}.pov`), POV_WINDOW.replace('<LayoutMode>2</LayoutMode>', '<LayoutMode>0</LayoutMode>').replace('<rotation>0</rotation>', '<rotation>270</rotation>')), ctx: () => ({ orientation: portraitOrientation() }) },
  // Windows en portrait, joueur en bas : cadrage manuel imposé par la table, sa vue garde la rotation de l'auteur.
  {
    code: 'tableOrientation',
    arm: (folder) => write(path.join(folder, `${TABLE}.ini`), '[Player]\r\nCabinetAutofitMode = 0\r\n'),
    ctx: () => ({ orientation: portraitOrientation() }),
  },
  // DMD posé dans le cadre d'un PuP-Pack, enregistré pour la table par le menu de VPX.
  {
    code: 'tableWindows',
    arm: (folder) => write(path.join(folder, `${TABLE}.ini`), '[ScoreView]\r\nScoreViewWndX = 760\r\nScoreViewWndY = 860\r\nScoreViewWidth = 400\r\nScoreViewHeight = 100\r\n\r\n[Player]\r\nCabinetAutofitPos = 0.1\r\n'),
  },
  // 3D stéréo restée allumée dans VPinballX.ini (stereotrap.ts) : l'image coupée en deux.
  { code: 'stereo3dTrapped', arm: () => {}, ctx: () => ({ vpxIni: '[Player]\r\nStereo3D = 1\r\nStereo3DEnabled = \r\n' }) },
  // Son coupé par le .ini de la table (vpxgamelog.ts) : repris d'une autre installation.
  { code: 'tableAudioMuted', arm: (folder) => write(path.join(folder, `${TABLE}.ini`), '[Player]\r\nMusicVolume = 0\r\n') },
  // Erreur d'initialisation, suivie d'erreurs répétées du DMD : le diagnostic ne doit pas annoncer une table saine.
  {
    code: 'scriptRuntimeError',
    arm: () => {},
    ctx: (folder) => ({
      vpxLog: [
        `INFO LoadGameFromFilename ${path.join(folder, `${TABLE}.vpx`)}`,
        'INFO Starting script',
        "ERROR Runtime error on line 199, col 1: ActiveX cannot create object: 'System.Collections.ArrayList'",
        "ERROR Runtime error on line 291, col 1: Object required: 'UltraDMD'",
      ].join('\r\n'),
    }),
  },
  // ROM que PinMAME n'a pas pu démarrer à la dernière partie (romstart.ts) : VPX reste ouvert, la table muette.
  {
    code: 'romStartFailed',
    arm: () => {},
    ctx: (folder) => ({
      vpxLog: [
        `INFO LoadGameFromFilename ${path.join(folder, `${TABLE}.vpx`)}`,
        'INFO Starting script',
        'demo_a.u26    NOT FOUND (tried in demo_100 demo)',
        "ERROR [Controller::Run@248] Failed to start emulation of rom 'demo_100'",
      ].join('\r\n'),
    }),
  },
  // Musique que VPX n'a pas trouvée à la dernière partie (« Failed to stream music »).
  {
    code: 'musicMissing',
    arm: () => {},
    ctx: (folder) => ({
      vpxLog: [
        `2026-11-19 10:16:00.000 INFO  [Main] [PinTable::LoadGameFromFilename@1419] LoadGameFromFilename ${path.join(folder, `${TABLE}.vpx`)}`,
        '2026-11-19 10:16:03.000 ERROR [Main] [ScriptGlobalTable::PlayMusic@133] Failed to stream music: theme.mp3',
      ].join('\r\n'),
    }),
  },
  // Images du DMD que VPX n'a pas trouvées à la dernière partie (« Asset not loaded »).
  {
    code: 'dmdImagesMissing',
    arm: () => {},
    ctx: (folder) => ({
      vpxLog: [
        `2026-11-19 11:02:15.636 INFO  [Main] [PinTable::LoadGameFromFilename@1419] LoadGameFromFilename ${path.join(folder, `${TABLE}.vpx`)}`,
        `2026-11-19 11:02:17.356 ERROR [Main] [FlexDMD:Flex::AssetManager::Open@300] Asset not loaded: ${path.join(folder, 'Foo.UltraDMD', 'black.jpg')}`,
      ].join('\r\n'),
    }),
  },
  // Habillage FullDMD (fulldmdtable.ts) : le .ini de la table met le DMD sur tout l'écran, par-dessus l'habillage.
  {
    code: 'fullDmdHidden',
    arm: (folder) => {
      write(media(folder, `(FullDMD) ${TABLE}.png`), encodePng(framedFullDmd({ width: 1920, height: 1080 }).image));
      write(path.join(folder, `${TABLE}.ini`), '[ScoreView]\r\nScoreViewFullScreen = 1\r\n');
    },
    ctx: (folder) => {
      const screen = (fingerprint: string): PhysicalScreen => ({ fingerprint, strength: 'strong', label: fingerprint, widthPx: 1920, heightPx: 1080, widthCm: 48, heightCm: 27 });
      const cabinet: Cabinet = { version: 1, screens: [screen('PF'), screen('DMD')], roles: { playfield: 'PF', dmd: 'DMD' }, dmdKind: 'fulldmd', vpx: { iniPath: 'VPinballX.ini' }, updatedAt: '' };
      const entry = scanTables(path.dirname(folder))[0]!;
      return { dressing: tableDressing(entry, { screen: dressScreen(cabinet), root: path.dirname(folder), cabinet, facts: scriptFacts(SCRIPT), b2sFullDmd: false, frameOf: pngFrame }) };
    },
  },
  // Médias.
  { code: 'mediaUnreadable', arm: (folder) => write(media(folder, `(Backglass) ${TABLE}.flv`), 'flv') },
  { code: 'mediaMisnamed', arm: (folder) => write(media(folder, '(Wheel) Attack From Mars.png'), png(512, 512)) },
  { code: 'mediaStray', arm: (folder) => write(path.join(folder, 'POPMedia', 'Visual Pinball X', 'Wheel', `${TABLE}.png`), png(512, 512)) },
  // Fronton en 4:3 sur un écran 16:9.
  { code: 'mediaRatio', arm: (folder) => write(media(folder, `(Backglass) ${TABLE}.png`), png(1024, 768)) },
  // Vidéo 16:9 rangée en DMD 4:1.
  { code: 'mediaDmdSwapped', arm: (folder) => write(media(folder, `(DMD) ${TABLE}.mp4`), mp4(1920, 1080)) },
  // Logo de 10 000 × 10 000 pixels : 400 Mo une fois décodé.
  { code: 'mediaHuge', arm: (folder) => write(media(folder, `(Wheel) ${TABLE}.png`), png(10000, 10000)) },
  // Logo au nom de la table et au nom fixe de VPinFE : seul le premier est montré.
  {
    code: 'mediaDuplicate',
    arm: (folder) => {
      write(media(folder, `(Wheel) ${TABLE}.png`), png(512, 512));
      write(media(folder, 'wheel.png'), png(512, 512));
    },
  },
  {
    code: 'mediaPlaybackError',
    arm: (folder) => {
      const file = media(folder, `(Backglass) ${TABLE}.mp4`);
      write(file, mp4(1920, 1080));
      recordMediaError(mediaErrorsFile(logsOf(folder)), { file, type: 'Backglass', role: 'backglass', code: 3, message: 'PIPELINE_ERROR_DECODE' });
    },
    ctx: (folder) => ({ logsDir: logsOf(folder) }),
  },
  // DOF (dof.ts) : la borne a une configuration, mais pas pour cette ROM.
  { code: 'dofNoConfig', arm: () => {}, ctx: (folder) => ({ dof: dofSetupWith(folder, ['tz', 'mm']) }) },
  // DOF : table électromécanique (sans PinMAME) sur une borne configurée.
  { code: 'dofNoPinmame', arm: () => {}, script: scriptFacts(NO_PUP_SCRIPT), ctx: (folder) => ({ dof: dofSetupWith(folder, ['mm']) }) },
  { code: 'backglassDesktopView', arm: (folder) => write(path.join(folder, `${TABLE}.directb2s`), '<DirectB2SData/>'), ctx: () => ({ cabinet: CABINET, orientation: { ...portraitOrientation(), globalIni: '' } }) },
  // DOF : un directoutputconfig51.ini resté dans le dossier de la table masque celui de la borne.
  { code: 'dofLocalIni', arm: (folder) => write(path.join(folder, 'directoutputconfig51.ini'), '[Config DOF]\r\nafm,0\r\n'), ctx: (folder) => ({ dof: dofSetupWith(folder, ['afm']) }) },
  // Vidéos du DMD (dmdvideos.ts) : une vidéo UltraDMD de 1920 × 480, décodée en entier à chaque scène, fige la partie.
  {
    code: 'dmdVideosHeavy',
    arm: (folder) => {
      write(path.join(folder, 'Addams.UltraDMD', 'intro.mp4'), mp4(1920, 480));
      write(path.join(folder, 'Addams.UltraDMD', 'petite.mp4'), mp4(128, 32));
    },
    script: scriptFacts(`${SCRIPT}Set UltraDMD = CreateObject("UltraDMD.DMDObject")\r\nUltraDMD.SetProjectFolder curDir & "\\Addams.UltraDMD"\r\n`),
  },
  // Images du DMD (flexprewarm.ts) : une table de JP dont FlexDMD tirerait ses images de la table en pleine partie.
  {
    code: 'flexImagesLate',
    arm: (folder) => write(path.join(folder, `${TABLE}.vpx`), vpxWithScriptAndImages(FLEX_JP_SCRIPT, [{ name: 'd_a', width: 128, height: 32 }])),
    script: scriptFacts(FLEX_JP_SCRIPT),
  },
  // Racine du PuP-Pack lue au chargement (Darkest Dungeon, 28/11/2026) : le fichier ouvert n'existe pas dans pupvideos, le script s'arrête avant ses objets.
  {
    code: 'pupRootAtLoad',
    arm: (folder) => write(path.join(folder, `${TABLE}.vpx`), vpxWithScriptAndImages(PUP_ROOT_SCRIPT, [])),
    script: scriptFacts(PUP_ROOT_SCRIPT),
  },
  // Cadence (slowtable.ts) : la dernière partie de la table, mesurée par le plugin du DMD, a ramé (17/11/2026).
  {
    code: 'slowTable',
    arm: (folder) => {
      const vpx = fs.readdirSync(folder).find((f) => f.toLowerCase().endsWith('.vpx'))!;
      const slow = parseVpxCadence('Cadence end: frames=2152 duration=55.2s fps=39.0 p50=17ms p95=70ms p99=127ms max=1132ms late=28.9% stalls=49 worst10s=10.1fps')!;
      recordGameCadence(logsOf(folder), path.join(folder, vpx), slow, 60);
    },
    ctx: (folder) => ({ logsDir: logsOf(folder) }),
  },
  // Écran qui bride (slowtable.ts) : backglass à 50 Hz, la partie visée à 120 s'est calée sur 50 (20/11/2026).
  {
    code: 'screenCap',
    arm: (folder) => {
      const vpx = fs.readdirSync(folder).find((f) => f.toLowerCase().endsWith('.vpx'))!;
      const capped = parseVpxCadence('Cadence end: frames=20374 duration=408.0s fps=49.9 p50=17ms p95=27ms p99=42ms max=125ms late=12.9% stalls=34 worst10s=49.1fps')!;
      recordGameCadence(logsOf(folder), path.join(folder, vpx), capped, 119.91, new Date(), false, [], { display: '32W_LCD_TV', hz: 50 });
    },
    ctx: (folder) => ({ logsDir: logsOf(folder) }),
  },
  // Antivirus (defender.ts) : la partie a ramé et plus de la moitié des relevés des à-coups sont dans Defender (29/11/2026).
  {
    code: 'antivirusSlow',
    arm: (folder) => {
      const vpx = fs.readdirSync(folder).find((f) => f.toLowerCase().endsWith('.vpx'))!;
      const slow = parseVpxCadence('Cadence end: frames=2152 duration=55.2s fps=39.0 p50=17ms p95=70ms p99=127ms max=1132ms late=28.9% stalls=49 worst10s=10.1fps')!;
      recordGameCadence(logsOf(folder), path.join(folder, vpx), slow, 60, new Date(), false, [], undefined, { kind: 'defender', module: 'MPCLIENT.DLL', share: 0.8 });
    },
    ctx: (folder) => ({ logsDir: logsOf(folder) }),
  },
  // Volume de la ROM (romvolume.ts) : réglé à 6 sur 31 hors de Cyber Pinball (mémoire réelle de Monster Bash, WPC).
  {
    code: 'lowRomVolume',
    arm: (folder) => write(path.join(folder, 'pinmame', 'nvram', 'mb_106b.nv'), (writeRomVolume(realMemory('mb_106'), realNv('mb_106b-usine'), 6) as { data: Buffer }).data),
    ctx: (folder) => ({ romVolume: { status: romVolumeStatus({ roms: ['mb_106b'], pinmameDir: path.join(folder, 'pinmame'), memory: () => realMemory('mb_106') }) } }),
  },
  // Format (vpx-format.ts) : table enregistrée par une préversion 10.9 (format 1090), jouée avec le VPX 10.8.1 de Cyber Pinball.
  {
    code: 'tableTooNew',
    arm: (folder) => write(path.join(folder, `${TABLE}.vpx`), vpxSavedWith(1090)),
    ctx: () => ({ vpx: { own: '10.8.1-5436', others: [] } }),
  },
  // UnSpike (unspike.ts) : table préparée, et ce qui manque sur le PC pour la jouer.
  { code: 'spikeNotRegistered', script: scriptFacts(SPIKE_SCRIPT), arm: () => undefined, ctx: () => ({ unspike: {} }) },
  { code: 'spikeEngineMissing', script: scriptFacts(SPIKE_SCRIPT), arm: () => undefined, ctx: (folder) => ({ unspike: { dll: path.join(folder, 'parti', 'unspike-vpx.dll') } }) },
  { code: 'spikeCardMissing', script: scriptFacts(SPIKE_SCRIPT), arm: (folder) => spikeEngine(folder), ctx: (folder) => ({ unspike: { dll: path.join(folder, 'unspike', 'unspike-vpx.dll') } }) },
  { code: 'spikeVbsMissing', script: scriptFacts(`ExecuteGlobal GetTextFile("UnSpike.vbs")\r\n${SPIKE_SCRIPT}`), arm: () => undefined, ctx: () => ({ unspike: {} }) },
  {
    code: 'spikeVpx32',
    script: scriptFacts(SPIKE_SCRIPT),
    // Exécutable illisible nommé sans « 64 » : un VPX 32 bits (vpxArchitecture).
    arm: (folder) => write(path.join(folder, 'VPinballX.exe'), ''),
    ctx: (folder) => ({ unspike: { vpxExe: path.join(folder, 'VPinballX.exe') } }),
  },
  // VPX géré (vpx-gere.ts) : la table se joue avec la copie 10.7 en 64 bits, VPinMAME n'est pas inscrit pour cette architecture.
  {
    code: 'managedVpxCom',
    arm: (folder) => write(path.join(folder, `${TABLE}.info`), JSON.stringify({ CyberPinball: { vpx: 'vpx-10.7.4-x64' } })),
    ctx: () => ({
      vpx: {
        own: '10.8.1-5436',
        others: [{ id: 'vpx-10.7.4-x64', exe: 'C:/essai/VPinballX64.exe', version: '10.7.4.433', managed: true }],
        comMissing: () => ({ missing: ['VPinMAME.Controller'], bits: 64 as const }),
      },
    }),
  },
];

test('table témoin : aucune règle ne se déclenche', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  healthyTable(tablesDir);
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(SCRIPT) }), []);
  fs.rmSync(tablesDir, { recursive: true });
});

test('table témoin avec PuP-Pack : pack bien nommé, option appliquée, écrans présents', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const pack = healthyPack(folder);
  const entry = scanTables(tablesDir)[0]!;
  const log = [`LoadGameFromFilename ${entry.file}`, 'Plugin PUP loaded (library: plugin-pup64.dll)', '[Player::Player@727] Starting script', `PUP path: ${pack}`, '[Player::Player@832] Startup done'].join('\n');
  assert.deepEqual(diagnose(entry, { tablesDir, script: scriptFacts(PUP_SCRIPT), cabinet: CABINET, vpxLog: log }), []);
  fs.rmSync(tablesDir, { recursive: true });
});

// Rapport yP7LAcLkbd (28/11/2026) : 23 tables avaient un pupvideos\<rom> vide. Compté comme un pack, il cachait
// « pack à récupérer » derrière « pack sans screens.pup, écrans restés éteints ».
test('dossier pupvideos vide : pas un pack ; « vide » si la table en attend un, rien sinon', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const empty = path.join(folder, 'pupvideos', 'afm_113b');
  write(path.join(empty, 'Thumbs.db'), 'x');
  fs.mkdirSync(path.join(empty, 'Backglass'));
  const entry = scanTables(tablesDir)[0]!;
  const log = [`LoadGameFromFilename ${entry.file}`, 'Plugin PUP loaded (library: plugin-pup64.dll)', '[Player::Player@727] Starting script', `PUP path: ${empty}`, 'No screens.pup file found'].join('\n');

  const expected = diagnose(entry, { tablesDir, script: scriptFacts(PUP_SCRIPT), cabinet: CABINET, vpxLog: log });
  const missing = expected.find((f) => f.code === 'pupMissing');
  assert.ok(missing, JSON.stringify(expected.map((f) => f.code)));
  assert.match(missing.title, /vide/);
  assert.match(missing.detail, /aucun fichier/);
  assert.ok(!expected.some((f) => f.code === 'pupLog' || f.code === 'pupNoScreens'), JSON.stringify(expected.map((f) => [f.code, f.title])));

  // La table n'attend aucun pack : un dossier vide ne fait rien dire.
  assert.deepEqual(diagnose(entry, { tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET, vpxLog: log }), []);

  // Un autre dossier plein serait le pack : le renommage écarte d'abord le dossier vide qui porte le nom.
  write(path.join(folder, 'pupvideos', 'AFM', 'screens.pup'), SCREENS);
  const renamed = diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(PUP_SCRIPT), cabinet: CABINET }).find((f) => f.code === 'pupMissing');
  assert.deepEqual(renamed?.fix?.ops.map((o) => o.op), ['trash', 'move']);
  fs.rmSync(tablesDir, { recursive: true });
});

// Die Hard Trilogy (rapport bF_1wPx6rY) : sans ROM ni FlexDMD, le score n'existe que sur le pack.
test('PuP-Pack introuvable d’une table qui n’affiche son score que par lui : la perte du score est dite', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  healthyTable(tablesDir);
  const detail = (script: string) => diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(script), cabinet: CABINET }).find((f) => f.code === 'pupMissing')?.detail ?? '';
  const onPack = 'Const cGameName="DieHard"\r\nSet PuPlayer = CreateObject("PinUpPlayer.PinDisplay")\r\nPuPlayer.B2SInit "", cGameName\r\nPuPlayer.LabelInit 5\r\n';
  assert.match(detail(onPack), /ni vidéos ni score/);
  // Une table qui dessine son DMD (ROM), ou un pack sans libellés : seules les vidéos manquent.
  assert.match(detail(PUP_LABELS_SCRIPT), /sans ses vidéos\./);
  assert.match(detail(PUP_SCRIPT), /sans ses vidéos\./);
  fs.rmSync(tablesDir, { recursive: true });
});

// Même rapport : une image rangée dans le .vpx (« VPX.spinner ») au format webp, que le DMD de VPX ne lit pas, était
// annoncée absente du dossier « . », et le joueur envoyé la chercher dans son ancienne installation.
test('image du DMD rangée dans le .vpx dans un format illisible : dite comme telle, rien à chercher', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  healthyTable(tablesDir);
  const entry = scanTables(tablesDir)[0]!;
  const log = [
    `LoadGameFromFilename ${entry.file}`,
    'ERROR [Main] [FlexDMD:Flex::AssetManager::ResolveSrc@120] Unsupported asset extension: webp',
    'ERROR [Main] [FlexDMD:Flex::AssetManager::Open@300] Asset not loaded: spinner',
    'ERROR [Main] [FlexDMD:Flex::AssetManager::Open@300] Asset not loaded: spinner',
  ].join('\n');
  const findings = diagnose(entry, { tablesDir, script: scriptFacts(SCRIPT), vpxLog: log }).filter((f) => f.code === 'dmdImagesMissing');
  assert.equal(findings.length, 1);
  const [finding] = findings;
  assert.equal(finding!.severity, 'info');
  assert.equal(finding!.pick, undefined);
  assert.equal(finding!.fix, undefined);
  assert.match(finding!.detail, /« spinner »/);
  assert.match(finding!.detail, /webp/);
  assert.doesNotMatch(finding!.detail, /« \. »/);
  fs.rmSync(tablesDir, { recursive: true });
});

test('table témoin liée à la bibliothèque de ROM : aucune règle ne se déclenche', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const stored = path.join(libraryOf(folder), 'afm_113b.zip');
  fs.mkdirSync(libraryOf(folder));
  fs.renameSync(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'), stored);
  fs.linkSync(stored, path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'));
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(SCRIPT), romLibrary: libraryOf(folder) }), []);
  fs.rmSync(tablesDir, { recursive: true });
});

test('corrections de la bibliothèque de ROM : lien posé, copie remplacée, le constat disparaît', () => {
  for (const code of ['romNotLinked', 'romCopy'] as const) {
    const trap = TRAPS.find((t) => t.code === code)!;
    const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
    const folder = healthyTable(tablesDir);
    trap.arm(folder, tablesDir);
    const ctx = () => ({ tablesDir, script: scriptFacts(SCRIPT), romLibrary: libraryOf(folder) });
    const finding = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === code)!;
    assert.ok(finding.fix, `${code} : correction attendue`);
    const trashDir = `${tablesDir}-corbeille`;
    applyOps(finding.fix.ops, { trashDir });
    assert.ok(sameFile(path.join(libraryOf(folder), 'afm_113b.zip'), path.join(folder, 'pinmame', 'roms', 'afm_113b.zip')), code);
    assert.ok(!fs.existsSync(trashDir), `${code} : une copie identique ne va pas à la corbeille`);
    // La parente du clone (afm_113b) est là : seul le lien de la ROM était en cause.
    write(path.join(folder, 'pinmame', 'roms', 'afm_113.zip'), 'rom parente');
    assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()), []);
    fs.rmSync(tablesDir, { recursive: true });
  }
});

test('alias de ROM : révision voisine acceptée, rappelée, puis retirée quand la ROM demandée arrive', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  TRAPS.find((t) => t.code === 'romAlias')!.arm(folder, tablesDir);
  const ctx = () => ({ tablesDir, script: scriptFacts(SCRIPT), romLibrary: libraryOf(folder) });
  const trashDir = `${tablesDir}-corbeille`;
  const first = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'romAlias')!;
  assert.equal(first.severity, 'error');
  assert.match(first.detail, /NVRAM/);
  applyOps(first.fix!.ops, { trashDir });
  // (afm_11 est un clone d'afm_113, dont la parente est posée dans la table.)
  write(path.join(folder, 'pinmame', 'roms', 'afm_113.zip'), 'rom parente');
  // La révision voisine est liée, l'alias écrit : reste un rappel.
  assert.ok(sameFile(path.join(libraryOf(folder), 'afm_11.zip'), path.join(folder, 'pinmame', 'roms', 'afm_11.zip')));
  assert.match(fs.readFileSync(path.join(folder, 'pinmame', 'alias.txt'), 'utf8'), /^afm_113b,afm_11\r$/m);
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()).map((f) => `${f.code}:${f.severity}`), ['romAlias:info']);
  // La ROM demandée arrive : l'alias la cacherait, le médecin propose de le retirer.
  write(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'), 'rom');
  const obsolete = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'romAliasObsolete')!;
  applyOps(obsolete.fix!.ops, { trashDir });
  assert.ok(!fs.existsSync(path.join(folder, 'pinmame', 'alias.txt')), 'plus aucun alias : le fichier part à la corbeille');
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()).filter((f) => f.code.startsWith('romAlias')), []);
  fs.rmSync(tablesDir, { recursive: true });
});

test('alias historique : la ligne « goldfinger,bond » est écrite, la table démarre sans constat', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const trap = TRAPS.find((t) => t.code === 'romAliasHistoric')!;
  trap.arm(folder, tablesDir);
  const finding = diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: trap.script }).find((f) => f.code === 'romAliasHistoric')!;
  applyOps(finding.fix!.ops, { trashDir: `${tablesDir}-corbeille` });
  assert.match(fs.readFileSync(path.join(folder, 'pinmame', 'alias.txt'), 'utf8'), /^goldfinger,bond\r$/m);
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: trap.script }), []);
  // Sans bond.zip : le constat dit qu'il la faut, sans correction.
  fs.rmSync(path.join(folder, 'pinmame'), { recursive: true });
  const missing = diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: trap.script }).find((f) => f.code === 'romAliasHistoric')!;
  assert.equal(missing.fix, undefined);
  assert.match(missing.detail, /Il faut aussi bond\.zip/);
  fs.rmSync(tablesDir, { recursive: true });
});

test('dossier pinmame\\roms sans la ROM : PinMAME ne cherche pas ailleurs, le lien est indispensable', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  write(path.join(libraryOf(folder), 'afm_113b.zip'), 'rom');
  fs.rmSync(path.join(folder, 'pinmame', 'roms', 'afm_113b.zip'));
  const ctx = { tablesDir, script: scriptFacts(SCRIPT), romLibrary: libraryOf(folder) };
  const blocked = diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'romNotLinked')!;
  assert.equal(blocked.severity, 'error');
  assert.match(blocked.detail, /ne cherche alors que là/);
  // Sans dossier pinmame\roms, le dossier commun la fournit : un simple conseil.
  fs.rmSync(path.join(folder, 'pinmame'), { recursive: true });
  assert.equal(diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'romNotLinked')!.severity, 'info');
  // Dossier vide, ROM nulle part : le constat le dit.
  fs.rmSync(libraryOf(folder), { recursive: true });
  fs.mkdirSync(path.join(folder, 'pinmame', 'roms'), { recursive: true });
  assert.match(diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'romMissing')!.detail, /pinmame\\roms de la table est vide/);
  fs.rmSync(tablesDir, { recursive: true });
});

test('table témoin avec médias : bons noms, bons formats, proportions de la borne', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  healthyMedias(folder);
  // Une seconde version dans le dossier : son fronton porte le nom de son .vpx, celui du dossier sert à l'autre.
  write(path.join(folder, 'Attack from Mars VPW.vpx'), 'vpx');
  write(media(folder, '(Backglass) Attack from Mars VPW.mp4'), mp4(1920, 1080));
  // Ce que le médecin des médias ne regarde pas : PuP-Pack, dossier FlexDMD.
  healthyPack(folder);
  write(path.join(folder, 'AFMDMD', 'Wheel', 'logo.png'), png(10, 10));
  const script = scriptFacts(`${PUP_SCRIPT}With FlexDMD\r\n  .ProjectFolder = "./AFMDMD/"\r\nEnd With\r\n`);
  for (const entry of scanTables(tablesDir)) {
    assert.deepEqual(diagnose(entry, { tablesDir, script, cabinet: CABINET, otherPackNames: ['afm_113b'] }), [], entry.file);
  }
  fs.rmSync(tablesDir, { recursive: true });
});

test('dossier de table au nom abîmé par une copie : rangé sous son vrai nom, rien de perdu', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const real = 'Attack from Mars Été (Bally 1995)';
  // La bonne table, d'avant, et la copie plus récente perdue dans le dossier fantôme.
  write(path.join(tablesDir, real, `${real}.vpx`), 'ancienne');
  write(path.join(tablesDir, real, `${real}.info`), '{}');
  const ghost = path.join(tablesDir, mangled(real));
  write(path.join(ghost, `${real}.vpx`), 'nouvelle');
  write(path.join(ghost, `${real}.directb2s`), 'b2s');
  write(path.join(ghost, mangled('Sons alternatifs é'), 'a.ogg'), 'son');
  const entries = scanTables(tablesDir);
  const ctx = { tablesDir, script: scriptFacts('') };
  // La table saine, au nom accentué, ne déclenche rien : c'est la copie fantôme qui est signalée.
  assert.ok(!diagnose(entries.find((e) => path.basename(e.folder) === real)!, ctx).some((f) => f.code === 'folderMangled'));
  const finding = diagnose(entries.find((e) => e.folder === ghost)!, ctx).find((f) => f.code === 'folderMangled')!;
  assert.equal(finding.title, 'Dossier au nom abîmé par une copie');
  assert.ok(finding.detail.includes(`« ${real} »`), finding.detail);
  const trashDir = `${tablesDir}-corbeille`;
  applyOps(finding.fix!.ops, { trashDir });
  assert.deepEqual(fs.readdirSync(tablesDir), [real]);
  assert.equal(fs.readFileSync(path.join(tablesDir, real, `${real}.vpx`), 'utf8'), 'nouvelle');
  assert.ok(fs.existsSync(path.join(tablesDir, real, `${real}.directb2s`)));
  // Le sous-dossier fantôme a suivi tel quel : il est signalé à son tour, sous la table réparée.
  const after = diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'folderMangled')!;
  applyOps(after.fix!.ops, { trashDir });
  assert.equal(fs.readFileSync(path.join(tablesDir, real, 'Sons alternatifs é', 'a.ogg'), 'utf8'), 'son');
  assert.ok(!diagnose(scanTables(tablesDir)[0]!, ctx).some((f) => f.code === 'folderMangled'));
  // L'ancienne table n'est pas perdue : elle est à la corbeille.
  const trashed = fs.readdirSync(trashDir, { recursive: true }).map(String);
  assert.ok(trashed.some((f) => f.endsWith(`${real}.vpx`)), trashed.join(', '));
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('les pièges couvrent toutes les règles du médecin', () => {
  assert.deepEqual(TRAPS.map((t) => t.code).sort(), [...FINDING_CODES].sort());
});

for (const trap of TRAPS) {
  test(`table piégée : ${trap.code}`, () => {
    const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
    const folder = healthyTable(tablesDir);
    trap.arm(folder, tablesDir);
    const [entry] = scanTables(tablesDir);
    const findings = diagnose(entry!, { tablesDir, script: trap.script ?? scriptFacts(SCRIPT), cabinet: CABINET, ...trap.ctx?.(folder) });
    assert.ok(
      findings.some((f) => f.code === trap.code),
      `${trap.code} attendu, constats : ${findings.map((f) => f.code).join(', ') || 'aucun'}`,
    );
    // La règle de playable.ts : seul un constat de ROM est bloquant, et « Jouer » n'attend que lui.
    for (const f of findings) assert.ok(f.severity !== 'error' || blocksPlay(f), `${f.code} classé bloquant`);
    const journey = planJourney({ file: entry!.file, vpxInstalled: true, cabinetConfigured: true, screens: { backglass: true, dmd: 'small', topper: false }, script: trap.script ?? scriptFacts(SCRIPT), findings });
    assert.equal(journey.ready, playBlockers(findings).length === 0, `${trap.code} : « Jouer » ${journey.ready ? 'proposé' : 'retenu'}`);
    assert.ok(journey.extras.every((s) => !s.required));
    assert.ok(journey.steps.every((s) => !s.required || s.state === 'done' || s.id === 'rom' || s.id === 'play'), `${trap.code} : une étape indispensable autre que la ROM`);
    fs.rmSync(tablesDir, { recursive: true });
  });
}

test('corrections des PuP-Packs : appliquées, le constat disparaît', () => {
  for (const code of ['pupMissing', 'pupNested', 'pupOrphan', 'pupOptionNotApplied', 'pupNoScreens'] as const) {
    const trap = TRAPS.find((t) => t.code === code)!;
    const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
    const folder = healthyTable(tablesDir);
    trap.arm(folder, tablesDir);
    const ctx = () => ({ tablesDir, script: trap.script, cabinet: CABINET });
    const finding = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === code)!;
    assert.ok(finding.fix, `${code} : correction attendue`);
    const trashDir = `${tablesDir}-corbeille`;
    applyOps(finding.fix.ops, { trashDir });
    const after = diagnose(scanTables(tablesDir)[0]!, ctx()).map((f) => f.code);
    assert.ok(!after.some((c) => c.startsWith('pup')), `${code} : reste ${after.join(', ')}`);
    fs.rmSync(tablesDir, { recursive: true });
    fs.rmSync(trashDir, { recursive: true, force: true });
  }
});

test('option inadaptée à la borne : proposée d’office, jamais contre un choix fait dans la fiche', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  TRAPS.find((t) => t.code === 'pupOptionUnsuited')!.arm(folder, tablesDir);
  const ctx = () => ({ tablesDir, script: scriptFacts(PUP_SCRIPT), cabinet: CABINET });
  const entry = () => scanTables(tablesDir)[0]!;
  const finding = diagnose(entry(), ctx()).find((f) => f.code === 'pupOptionUnsuited')!;
  assert.match(finding.detail, /applique « Option 1 - DMD on BG No Topper » \(sans topper · DMD dans le backglass\)/);
  assert.equal(finding.fix!.label, 'Appliquer « Option 3 - BG and Topper Seperate »');
  // La fiche liste les options, l'appliquée et la conseillée.
  const [pack] = tablePupPacks(entry(), CABINET);
  assert.deepEqual([pack!.applied?.label, pack!.recommended?.label], ['Option 1 - DMD on BG No Topper', 'Option 3 - BG and Topper Seperate']);
  // Choix fait dans la fiche : l'option 1 gardée, le médecin ne la remet plus en cause.
  const trashDir = `${tablesDir}-corbeille`;
  applyOps(pupOptionOps(entry(), pack!.root, pack!.pack, pack!.applied!, { chosen: 'user' }), { trashDir });
  assert.equal(pupMemory(readInfo(entry().infoFile), 'afm_113b')?.chosen, 'user');
  assert.ok(!diagnose(entry(), ctx()).some((f) => f.code === 'pupOptionUnsuited'));
  // Correction du médecin : l'option 3 appliquée et retenue, le constat disparaît.
  applyOps(pupMemoryReset(entry()), { trashDir });
  applyOps(diagnose(entry(), ctx()).find((f) => f.code === 'pupOptionUnsuited')!.fix!.ops, { trashDir });
  assert.equal(tablePupPacks(entry(), CABINET)[0]!.applied?.label, 'Option 3 - BG and Topper Seperate');
  assert.equal(pupMemory(readInfo(entry().infoFile), 'afm_113b')?.option, 'Option 3 - BG and Topper Seperate');
  assert.ok(!diagnose(entry(), ctx()).some((f) => f.code === 'pupOptionUnsuited'));
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

/** Le .info sans le choix fait dans la fiche : le médecin juge de nouveau l'option. */
function pupMemoryReset(entry: TableEntry): FileOp[] {
  return [{ op: 'write', path: entry.infoFile, content: JSON.stringify(setPupMemory(readInfo(entry.infoFile), 'afm_113b', {}), null, 2) }];
}

test('« Tout réparer » sur un pack imbriqué sans option : remonté, puis l’option appliquée à l’analyse suivante', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const pack = healthyPack(folder);
  for (const f of ['screens.pup', 'triggers.pup']) fs.rmSync(path.join(pack, f));
  fs.renameSync(pack, `${pack}-tmp`);
  fs.mkdirSync(pack);
  fs.renameSync(`${pack}-tmp`, path.join(pack, 'afm_113b'));
  const trashDir = `${tablesDir}-corbeille`;
  const ctx = { tablesDir, script: scriptFacts(PUP_SCRIPT), cabinet: CABINET };
  const repairAll = () => {
    const fixable = diagnose(scanTables(tablesDir)[0]!, ctx).filter((f) => f.fix);
    for (const f of fixable) applyOps(f.fix!.ops, { trashDir });
    return fixable.map((f) => f.code);
  };
  assert.deepEqual(repairAll(), ['pupNested']);
  assert.deepEqual(repairAll(), ['pupOptionNotApplied']);
  // L'option appliquée par le médecin est retenue pour la prochaine mise à jour du pack.
  assert.equal(pupMemory(readInfo(path.join(folder, `${TABLE}.info`)), 'afm_113b')?.option, 'Option 1 - Backglass DMD Separate');
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx), []);
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('cadrage manuel imposé par la table : la clé est retirée, le reste du .ini gardé, l’ancien à la corbeille', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const ini = path.join(folder, `${TABLE}.ini`);
  const ctx = () => ({ tablesDir, script: scriptFacts(SCRIPT) });
  const trashDir = `${tablesDir}-corbeille`;
  const repair = () => applyOps(diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'manualView')!.fix!.ops, { trashDir });
  TRAPS.find((t) => t.code === 'manualView')!.arm(folder, tablesDir);
  // Avec sa propre vue (ViewCabVOfs) : un cadrage réglé pour la table, gardé ; le retour au cadrage automatique est écrit.
  assert.equal(diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'manualView')?.severity, 'info');
  repair();
  assert.equal(fs.readFileSync(ini, 'utf8'), '[Player]\r\nCabinetAutofitMode = 1\r\n\r\n[TableOverride]\r\nViewCabVOfs = 12\r\n');
  assert.equal(fs.readdirSync(trashDir).length, 1);
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()), []);
  // Sans vue propre : la vue de l'auteur, peut-être pour un autre écran ; la clé est retirée. Une supposition : une
  // information, jamais proposée d'office (framing-choice.ts).
  write(ini, '[Player]\r\nCabinetAutofitMode = 0\r\n\r\n[TableOverride]\r\nViewCabRotation = 0\r\n');
  assert.equal(diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'manualView')?.severity, 'info');
  repair();
  assert.equal(fs.readFileSync(ini, 'utf8'), '[TableOverride]\r\nViewCabRotation = 0\r\n');
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()), []);
  // Seule la clé dans le fichier : il part entier à la corbeille.
  write(ini, '[Player]\nCabinetAutofitMode = Manual\n');
  repair();
  assert.ok(!fs.existsSync(ini));
  // Cadrage automatique choisi pour cette table : rien à signaler.
  write(ini, '[Player]\r\nCabinetAutofitMode = 2\r\n');
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()), []);
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

/** Playfield en portrait dans Windows, joueur en bas, VPinballX.ini synchronisé (vue borne, cadrage automatique). */
function portraitOrientation(globalIni = '[Player]\nBGSet = 1\nCabinetAutofitMode = 1\n'): NonNullable<DoctorContext['orientation']> {
  const d = devPcDisplays()[3]!;
  return { window: { ...d, bounds: { ...d.bounds, width: 1080, height: 1920 }, rotation: 90 }, edge: 'bottom', globalIni };
}

test('table qui change le sens de la partie : constat, réparation, rien quand VPinballX.ini est en cause', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const ini = path.join(folder, `${TABLE}.ini`);
  const trashDir = `${tablesDir}-corbeille`;
  const findings = (orientation = portraitOrientation()) => diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(SCRIPT), orientation });
  // Cadrage manuel : un seul constat, celui du sens (il remplace « Cadrage manuel imposé »).
  write(ini, '[Player]\r\nCabinetAutofitMode = 0\r\n\r\n[TableOverride]\r\nViewCabRotation = 270\r\n');
  const manual = findings();
  assert.deepEqual(manual.map((f) => f.code), ['tableOrientation']);
  assert.match(manual[0]!.detail, /\[Player\] CabinetAutofitMode = 0 : VPX reprend la vue de l’auteur/);
  // Sens de la partie inconnu : une supposition, une information (framing-choice.ts) ; vérifié, un avertissement (plus bas).
  assert.equal(manual[0]!.severity, 'info');
  applyOps(manual[0]!.fix!.ops, { trashDir });
  assert.equal(fs.readFileSync(ini, 'utf8'), '[TableOverride]\r\nViewCabRotation = 270\r\n');
  assert.deepEqual(findings(), [], 'cadrage automatique : ViewCabRotation est sans effet');
  // Vue bureau imposée à une borne dont le joueur est à droite d'une image paysage : flippers en bas.
  write(ini, '[Player]\nBGSet = 0\n');
  const d = devPcDisplays()[3]!;
  const side = { window: d, edge: 'right' as const, globalIni: '[Player]\nBGSet = 1\nCabinetAutofitMode = 1\n' };
  const desktop = findings(side);
  assert.equal(desktop[0]?.code, 'tableOrientation');
  assert.match(desktop[0]!.detail, /flippers en bas, alors que tu es à droite/);
  assert.equal(desktop[0]!.severity, 'warning', 'sens vérifié : la table serait vraiment de travers');
  applyOps(desktop[0]!.fix!.ops, { trashDir });
  assert.ok(!fs.existsSync(ini), 'seule la clé dans le fichier : il part entier à la corbeille');
  // VPinballX.ini lui-même en cadrage manuel : la synchronisation le dit, pas le médecin de chaque table.
  write(ini, '[Player]\nCabinetAutofitMode = 0\n');
  assert.deepEqual(findings(portraitOrientation('[Player]\nBGSet = 1\nCabinetAutofitMode = 0\n')).map((f) => f.code), ['manualView']);
  // Cadrage choisi pour cette table, ou rien sur la borne : pas de constat de sens.
  write(ini, '[Player]\nCabinetAutofitMode = 2\n');
  assert.deepEqual(findings(), []);
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('écrans placés pour la table : constat lisible, retour à la disposition générale sans toucher au reste', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const ini = path.join(folder, `${TABLE}.ini`);
  const ctx = () => ({ tablesDir, script: scriptFacts(SCRIPT) });
  const trashDir = `${tablesDir}-corbeille`;
  TRAPS.find((t) => t.code === 'tableWindows')!.arm(folder, tablesDir);
  const finding = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'tableWindows')!;
  assert.match(finding.detail, /place DMD \(400 × 100 en 760, 860\) pour cette table seulement/);
  applyOps(finding.fix!.ops, { trashDir });
  assert.equal(fs.readFileSync(ini, 'utf8'), '[Player]\r\nCabinetAutofitPos = 0.1\r\n');
  assert.deepEqual(diagnose(scanTables(tablesDir)[0]!, ctx()), []);
  // Topper éteint et DMD incrusté : dits comme tels ; seules ces clés : le fichier part à la corbeille.
  write(ini, '[Topper]\nTopperOutput = 0\n[ScoreView]\nScoreViewOutput = 2\nScoreViewWidth = 300\nScoreViewHeight = 75\n');
  const again = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === 'tableWindows')!;
  assert.match(again.detail, /place DMD \(incrusté dans le plateau, 300 × 75\), Topper \(éteint\)/);
  applyOps(again.fix!.ops, { trashDir });
  assert.ok(!fs.existsSync(ini));
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('corrections des médias : appliquées, le constat disparaît', () => {
  const cases: { code: Finding['code']; arm: (folder: string) => void; after: (folder: string) => void }[] = [
    {
      code: 'mediaUnreadable',
      arm: (folder) => {
        write(media(folder, `(Backglass) ${TABLE}.flv`), 'flv');
        write(media(folder, `(Backglass) ${TABLE}.mp4`), mp4(1920, 1080));
      },
      after: (folder) => assert.ok(!fs.existsSync(media(folder, `(Backglass) ${TABLE}.flv`))),
    },
    {
      code: 'mediaMisnamed',
      arm: (folder) => {
        write(media(folder, '(Wheel) Attack From Mars.png'), png(512, 512));
        write(media(folder, '(GameHelp) AFM rules.png'), png(800, 600));
        write(media(folder, `(GameHelp) ${TABLE}.png`), png(800, 600));
      },
      after: (folder) => {
        assert.ok(fs.existsSync(media(folder, `(Wheel) ${TABLE}.png`)));
        // Une carte de règles de plus devient la page 2.
        assert.ok(fs.existsSync(media(folder, `(GameHelp) ${TABLE} 2.png`)));
      },
    },
    {
      code: 'mediaStray',
      arm: (folder) => {
        const popper = path.join(folder, 'POPMedia', 'Visual Pinball X');
        write(path.join(popper, 'Wheel', `${TABLE}.png`), png(512, 512));
        write(path.join(popper, 'Backglass', `${TABLE}.mp4`), mp4(1920, 1080));
        write(path.join(popper, 'GameHelp', `${TABLE}.png`), png(800, 600));
        write(path.join(popper, 'GameHelp', `${TABLE}_2.png`), png(800, 600));
        // Rangement de PinballX, et un « (Type) nom » posé à côté de la table.
        write(path.join(folder, 'Media', 'Visual Pinball', 'Topper Images', 'AFM.png'), png(1920, 540));
        write(path.join(folder, `(Loading) ${TABLE}.mp4`), mp4(1920, 1080));
      },
      after: (folder) => {
        const names = fs.readdirSync(path.join(folder, 'medias'));
        for (const type of ['Wheel', 'Backglass', 'GameHelp', 'Topper', 'Loading']) assert.ok(names.some((f) => f.startsWith(`(${type}) ${TABLE}`)), type);
        assert.ok(names.includes(`(GameHelp) ${TABLE} 2.png`));
        // Les arborescences de Popper et de PinballX, vidées, sont parties à la corbeille.
        assert.ok(!fs.existsSync(path.join(folder, 'POPMedia')));
        assert.ok(!fs.existsSync(path.join(folder, 'Media')));
      },
    },
    {
      code: 'mediaDmdSwapped',
      arm: (folder) => write(media(folder, `(DMD) ${TABLE}.mp4`), mp4(1920, 1080)),
      after: (folder) => assert.ok(fs.existsSync(media(folder, `(FullDMD) ${TABLE}.mp4`))),
    },
    {
      code: 'mediaDuplicate',
      arm: (folder) => {
        write(media(folder, `(Wheel) ${TABLE}.png`), png(512, 512));
        write(media(folder, 'wheel.png'), png(512, 512));
        write(media(folder, `(Wheel) ${TABLE}.webp`), 'webp');
      },
      after: (folder) => assert.deepEqual(fs.readdirSync(path.join(folder, 'medias')), [`(Wheel) ${TABLE}.png`]),
    },
    {
      code: 'mediaPlaybackError',
      arm: (folder) => TRAPS.find((t) => t.code === 'mediaPlaybackError')!.arm(folder, path.dirname(folder)),
      after: (folder) => assert.ok(!fs.existsSync(media(folder, `(Backglass) ${TABLE}.mp4`))),
    },
  ];
  for (const c of cases) {
    const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
    const folder = healthyTable(tablesDir);
    c.arm(folder);
    const ctx = () => ({ tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET, logsDir: logsOf(folder) });
    const finding = diagnose(scanTables(tablesDir)[0]!, ctx()).find((f) => f.code === c.code);
    assert.ok(finding?.fix, `${c.code} : correction attendue`);
    const trashDir = `${tablesDir}-corbeille`;
    applyOps(finding.fix.ops, { trashDir });
    c.after(folder);
    // Un FullDMD rendu à son type reste montré réduit sur le DMD 4:1 de la borne : constat d'information seulement.
    const after = diagnose(scanTables(tablesDir)[0]!, ctx()).filter((f) => f.code.startsWith('media') && f.code !== 'mediaRatio');
    assert.deepEqual(after.map((f) => f.code), [], c.code);
    // Ce qui est retiré va à la corbeille ; un simple renommage n'y met rien.
    assert.equal(fs.existsSync(trashDir), !['mediaMisnamed', 'mediaDmdSwapped'].includes(c.code), `${c.code} : corbeille`);
    fs.rmSync(tablesDir, { recursive: true });
    fs.rmSync(trashDir, { recursive: true, force: true });
  }
});

test('« Tout réparer » sur des médias mélangés : les corrections ne se marchent pas dessus', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  write(media(folder, `(Backglass) ${TABLE}.flv`), 'flv');
  write(media(folder, `(Backglass) ${TABLE}.mp4`), mp4(1920, 1080));
  write(media(folder, `(Backglass) ${TABLE}.webm`), 'webm');
  write(media(folder, `(DMD) ${TABLE}.mp4`), mp4(1920, 1080));
  write(media(folder, '(Wheel) AFM.png'), png(512, 512));
  write(path.join(folder, 'POPMedia', 'Visual Pinball X', 'Wheel', `${TABLE}.png`), png(512, 512));
  TRAPS.find((t) => t.code === 'mediaPlaybackError')!.arm(folder, tablesDir);
  const trashDir = `${tablesDir}-corbeille`;
  const ctx = { tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET, logsDir: logsOf(folder) };
  for (let round = 0; round < 3; round++) {
    for (const f of diagnose(scanTables(tablesDir)[0]!, ctx).filter((x) => x.fix)) applyOps(f.fix!.ops, { trashDir });
  }
  const left = diagnose(scanTables(tablesDir)[0]!, ctx);
  assert.ok(left.every((f) => !f.fix), `corrections restantes : ${left.map((f) => f.code).join(', ')}`);
  assert.ok(fs.existsSync(media(folder, `(FullDMD) ${TABLE}.mp4`)));
  assert.equal(fs.readdirSync(path.join(folder, 'medias')).filter((f) => f.startsWith('(Wheel)')).length, 1);
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('médecin des médias : proportions, orientation du plateau et DMD selon la borne', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const ratio = (cabinet: PupCabinet) =>
    diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(SCRIPT), cabinet }).find((f) => f.code === 'mediaRatio');
  // Plateau en paysage 16:9 sur un playfield en portrait pour Windows : le menu le tourne, rien à dire.
  write(media(folder, `(Playfield) ${TABLE}.mp4`), mp4(1920, 1080));
  assert.equal(ratio({ ...CABINET, aspects: { playfield: 1080 / 1920 } }), undefined);
  // Plateau en 4:3 : recadré.
  write(media(folder, `(Playfield) ${TABLE}.mp4`), mp4(1024, 768));
  assert.match(ratio(CABINET)!.detail, /4:3.*16:9.*recadre, 25 %/);
  // Presque carré : orientation impossible à déduire.
  write(media(folder, `(Playfield) ${TABLE}.mp4`), mp4(1000, 1000));
  assert.match(ratio(CABINET)!.detail, /Presque carré/);
  fs.rmSync(media(folder, `(Playfield) ${TABLE}.mp4`));
  // Fronton en portrait sur un écran en paysage : étiré comme les autres frontons.
  write(media(folder, `(Backglass) ${TABLE}.png`), png(1080, 1920));
  assert.match(ratio(CABINET)!.detail, /en portrait sur un écran en paysage, étiré à tout l’écran/);
  // Fronton 4:3 sur un écran 16:9 : étiré à tout son écran (fit 'fill', comme pendant la partie),
  // jamais décrit avec des bandes noires ni un écran inutilisé.
  write(media(folder, `(Backglass) ${TABLE}.png`), png(1024, 768));
  assert.match(ratio(CABINET)!.detail, /4:3.*16:9.*étiré à tout l’écran.*déformée de 25 %/);
  assert.doesNotMatch(ratio(CABINET)!.detail, /bandes noires|inutilisé/);
  fs.rmSync(media(folder, `(Backglass) ${TABLE}.png`));
  // Topper 4:3 sur un écran 16:9 (fit 'contain') : il garde ses bandes noires.
  write(media(folder, `(Topper) ${TABLE}.png`), png(1024, 768));
  assert.match(ratio({ ...CABINET, topper: true, aspects: { ...CABINET.aspects, topper: 16 / 9 } })!.detail, /bandes noires sur les côtés, 25 % de l’écran inutilisé/);
  fs.rmSync(media(folder, `(Topper) ${TABLE}.png`));
  // DMD 4:1 sur un écran 4:1 : rien. Seulement un FullDMD 16:9 : montré réduit, faute de DMD.
  write(media(folder, `(DMD) ${TABLE}.png`), png(512, 128));
  assert.equal(ratio(CABINET), undefined);
  fs.rmSync(media(folder, `(DMD) ${TABLE}.png`));
  write(media(folder, `(FullDMD) ${TABLE}.png`), png(1920, 1080));
  assert.match(ratio(CABINET)!.detail, /faute de média « Afficheur » \(DMD\)/);
  // Le même FullDMD sur un écran DMD 16:9 : il est chez lui.
  assert.equal(ratio({ ...CABINET, dmdRatio: 16 / 9, aspects: { ...CABINET.aspects, dmd: 16 / 9 } }), undefined);
  // Écran dit FullDMD (Configuration de la borne > Écran du DMD), encore dans sa bande 4,78:1 : le
  // FullDMD est le média attendu, seules ses proportions sont signalées ; dit DMD seul : faute de DMD.
  const band = { ...CABINET, dmdRatio: 4.78, aspects: { ...CABINET.aspects, dmd: 4.78 } };
  assert.doesNotMatch(ratio({ ...band, fullDmd: true })!.detail, /faute de média/);
  assert.match(ratio({ ...band, fullDmd: true })!.detail, /Afficheur large|FullDMD/);
  assert.match(ratio({ ...band, fullDmd: false })!.detail, /faute de média « Afficheur » \(DMD\)/);
  // Borne non configurée : pas de comparaison.
  assert.equal(ratio({ backglass: true, dmd: true, topper: false }), undefined);
  fs.rmSync(tablesDir, { recursive: true });
});

test('afficheurs DMD et FullDMD : le médecin parle de celui que l’écran montre, et ne demande jamais d’en garder un', () => {
  // Table reprise de PinUP Popper (17/11/2026) : « (DMD) » en 21:9 et « (FullDMD) » en 16:9, sur un DMD 4:1.
  // Le constat disait « garde l’un des deux » et les proportions parlaient du 16:9, « faute de média DMD ».
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  const run = (cabinet: PupCabinet = CABINET) => diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(SCRIPT), cabinet });
  write(media(folder, `(DMD) ${TABLE}.mp4`), mp4(2560, 1080));
  write(media(folder, `(FullDMD) ${TABLE}.mp4`), mp4(1440, 810));
  let found = run();
  assert.equal(found.find((f) => f.code === 'mediaDmdSwapped'), undefined, 'les deux libellés sont pris : rien à faire');
  const ratio = found.find((f) => f.code === 'mediaRatio')!;
  assert.match(ratio.detail, new RegExp(`« \\(DMD\\) ${reEscape(TABLE)}\\.mp4 » \\(2560×1080`));
  assert.doesNotMatch(ratio.detail, /FullDMD\) .*sur le DMD|faute de média/);
  assert.equal(ratio.note, true, 'information discrète');
  assert.equal(ratio.fix, undefined);
  // Sur un FullDMD 16:9, le 16:9 y est chez lui : rien à dire.
  assert.equal(run({ ...CABINET, dmdRatio: 16 / 9, fullDmd: true, aspects: { ...CABINET.aspects, dmd: 16 / 9 } }).find((f) => f.code === 'mediaRatio'), undefined);
  // Libellés inversés, les deux pris : le 4:1 rangé en FullDMD remplit le DMD 4:1, montré à la place du 16:9.
  write(media(folder, `(DMD) ${TABLE}.mp4`), mp4(1920, 1080));
  write(media(folder, `(FullDMD) ${TABLE}.mp4`), mp4(1024, 256));
  found = run();
  assert.equal(found.find((f) => f.code === 'mediaDmdSwapped'), undefined);
  assert.equal(found.find((f) => f.code === 'mediaRatio'), undefined);
  // Un seul afficheur mal libellé : renommé en un geste, sans « garde l’un des deux ».
  fs.rmSync(media(folder, `(FullDMD) ${TABLE}.mp4`));
  const swapped = run().find((f) => f.code === 'mediaDmdSwapped')!;
  assert.equal(swapped.severity, 'info', 'le front-end le montre déjà où il va le mieux');
  assert.ok(swapped.fix);
  for (const f of run()) assert.doesNotMatch(`${f.detail} ${f.fix?.label ?? ''}`, /garde l’un des deux|Configuration de la borne > Écran du DMD/, f.code);
  fs.rmSync(tablesDir, { recursive: true });
});

test('« Pas de backglass » : ce que montre vraiment le fronton, sans inviter une table VR ni doubler un PuP-Pack', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-traps-'));
  const folder = healthyTable(tablesDir);
  fs.rmSync(path.join(folder, `${TABLE}.directb2s`));
  const missing = (script = SCRIPT, cabinet: PupCabinet = CABINET) =>
    diagnose(scanTables(tablesDir)[0]!, { tablesDir, script: scriptFacts(script), cabinet }).find((f) => f.code === 'backglassMissing');
  // Ni .directb2s ni média : le titre de la table. Plus jamais « l’image de Cyber Pinball ».
  let found = missing()!;
  assert.match(found.detail, /titre de la table/);
  assert.match(found.detail, /Ajouter une table/);
  assert.doesNotMatch(found.detail, /image de Cyber Pinball/);
  assert.equal(found.note, true);
  // Avec son média Backglass : c'est lui que montre le fronton pendant la partie.
  write(media(folder, `(Backglass) ${TABLE}.mp4`), mp4(1920, 1080));
  assert.match(missing()!.detail, new RegExp(`« \\(Backglass\\) ${reEscape(TABLE)}\\.mp4 », le média Backglass de la table`));
  // Table VR à pièce : son fronton est dans la pièce, pas d'invitation à un .directb2s.
  const vr = `${SCRIPT}Dim VRRoom : VRRoom = 1\r\n`;
  assert.equal(scriptFacts(vr).vrRoom, true);
  found = missing(vr)!;
  assert.match(found.detail, /fronton de sa propre pièce/);
  assert.doesNotMatch(found.detail, /directb2s ajouté|Ajouter une table/);
  // Borne sans écran de fronton : rien à dire.
  assert.equal(missing(SCRIPT, { ...CABINET, backglass: false }), undefined);
  // PuP-Pack de la table qui occupe le fronton : ses vidéos le remplissent.
  const pack = healthyPack(folder);
  assert.equal(missing(), undefined);
  // Pack sans screens.pup dont les playlists visent le fronton : Cyber Pinball écrit ses écrans avant la partie.
  fs.rmSync(pack, { recursive: true });
  write(path.join(pack, 'playlists.pup'), 'ScreenNum,Folder,Des,AlphaSort,RestSeconds,Volume,Priority\r\n2,Backglass,Fond,0,0,100,1\r\n');
  assert.equal(missing(), undefined);
  // Pack qui n'occupe que le DMD : le fronton reste au front-end.
  write(path.join(pack, 'screens.pup'), `${HEADER}\r\n5,FullDMD,,,0,ForceON,0,\r\n`);
  assert.ok(missing());
  fs.rmSync(tablesDir, { recursive: true });
});

test('fichier des erreurs de lecture : compteur, entrée périmée quand le fichier change, lecture interrompue ignorée', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-medias-erreurs-'));
  const log = mediaErrorsFile(path.join(dir, 'logs'));
  const video = path.join(dir, '(Backglass) T2.mp4');
  write(video, mp4(1920, 1080));
  assert.equal(recordMediaError(log, { file: video, code: 1 }), undefined);
  assert.equal(recordMediaError(log, { file: path.join(dir, 'absent.mp4'), code: 3 }), undefined);
  assert.ok(!fs.existsSync(log));
  recordMediaError(log, { file: video, code: 3, message: 'x'.repeat(500) }, new Date('2026-10-21T20:00:00Z'));
  const second = recordMediaError(log, { file: video, code: 3 }, new Date('2026-10-21T20:05:00Z'))!;
  assert.equal(second.count, 2);
  assert.equal(second.first, '2026-10-21T20:00:00.000Z');
  const saved = JSON.parse(fs.readFileSync(log, 'utf8'));
  assert.equal(saved.version, 1);
  assert.equal(saved.errors.length, 1);
  assert.equal(saved.errors[0].kind, 'decode');
  // Fichier remplacé : l'ancienne erreur ne compte plus, et disparaît au prochain enregistrement.
  write(video, mp4(1280, 720));
  fs.utimesSync(video, new Date('2026-10-22T10:00:00Z'), new Date('2026-10-22T10:00:00Z'));
  const image = path.join(dir, '(Wheel) T2.png');
  write(image, png(10, 10));
  recordMediaError(log, { file: image, image: true });
  assert.deepEqual(
    readMediaErrors(log).map((e) => [path.basename(e.file), e.kind]),
    [['(Wheel) T2.png', 'image']],
  );
  fs.rmSync(dir, { recursive: true });
});

test('sons remasterisés qui plantent VPX : mis de côté d’office avant la partie, un pack sain reste en place', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-altsound-'));
  const folder = healthyTable(tablesDir);
  const trashDir = `${tablesDir}-corbeille`;
  const ctx = { tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET };
  const codes = () => diagnose(scanTables(tablesDir)[0]!, ctx).map((f) => f.code);
  // Pack g-sound sain dans pinmame\altsound : rien à dire, rien à toucher.
  write(path.join(folder, 'pinmame', 'altsound', 'AFM_113B', 'g-sound.csv'), 'ID,TYPE,GAIN,DUCKING_PROFILE,FNAME\r\n0x0001,music,100,,a.wav\r\n');
  assert.ok(!codes().includes('altsoundCrash'), codes().join(', '));
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }), []);
  // Le cas de Taxi et The Addams Family (11/2026) : TYPE inconnu dans g-sound.csv.
  write(path.join(folder, 'pinmame', 'altsound', 'AFM_113B', 'g-sound.csv'), 'ID,TYPE,GAIN,DUCKING_PROFILE,FNAME\r\n0x0001,music,100,,a.wav\r\n0x0002,voice,80,,b.wav\r\n');
  const finding = diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'altsoundCrash');
  assert.ok(finding?.detail.includes('3') && finding.detail.includes('voice'), finding?.detail);
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }).map((f) => f.code), ['altsoundCrash']);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'pinmame', 'altsound')), ['AFM_113B (off)']);
  assert.ok(!codes().includes('altsoundCrash'), codes().join(', '));
  // Le pack de la table passe avant celui de pinmame : lui seul est lu, lui seul est mis de côté.
  write(path.join(folder, 'altsound', 'afm_113b', 'music', 'theme', 'a.wav'), 'wav');
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }).map((f) => f.code), ['altsoundCrash']);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'altsound')), ['afm_113b (off)']);
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('couleurs du DMD : rangées d’office avant la partie sous le nom de la ROM ; une autre révision attend un clic', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-couleurs-'));
  const folder = healthyTable(tablesDir);
  const trashDir = `${tablesDir}-corbeille`;
  const ctx = { tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET };
  const codes = () => diagnose(scanTables(tablesDir)[0]!, ctx).map((f) => f.code);
  // Bien rangées (dossier au nom de la ROM, noms de fichiers lus par VPX) : rien à dire.
  write(path.join(folder, 'serum', 'afm_113b', 'afm_113b.cRZ'), 'crz');
  write(path.join(folder, 'pinmame', 'altcolor', 'afm_113b', 'pin2dmd.pal'), 'pal');
  assert.ok(!codes().some((c) => c.startsWith('dmdColors')), codes().join(', '));
  fs.rmSync(path.join(folder, 'serum'), { recursive: true });
  fs.rmSync(path.join(folder, 'pinmame', 'altcolor'), { recursive: true });
  // Le cas signalé : vni\pin2dmd\pin2dmd.pal, avec un .vni au nom de la table.
  write(path.join(folder, 'vni', 'pin2dmd', 'pin2dmd.pal'), 'pal');
  write(path.join(folder, 'vni', 'pin2dmd', 'Attack from Mars.vni'), 'vni');
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }).map((f) => f.code), ['dmdColorsMisnamed']);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'vni')), ['afm_113b']);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'vni', 'afm_113b')).sort(), ['pin2dmd.pal', 'pin2dmd.vni']);
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }), []);
  // Fichier Serum au mauvais nom dans le bon dossier : renommé.
  write(path.join(folder, 'serum', 'afm_113b', 'Attack from Mars v1.2.cRZ'), 'crz');
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }).map((f) => f.code), ['dmdColorsMisnamed']);
  assert.deepEqual(fs.readdirSync(path.join(folder, 'serum', 'afm_113b')), ['afm_113b.cRZ']);
  // Une autre révision du même jeu : signalée, pas renommée d'office.
  write(path.join(folder, 'serum', 'afm_11', 'afm_11.cRZ'), 'crz');
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }), []);
  assert.ok(codes().includes('dmdColorsOtherRom'));
  assert.ok(!diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'dmdColorsOtherRom')!.fix, 'place prise : pas de renommage proposé');
  fs.rmSync(path.join(folder, 'serum', 'afm_113b'), { recursive: true });
  const other = diagnose(scanTables(tablesDir)[0]!, ctx).find((f) => f.code === 'dmdColorsOtherRom')!;
  applyOps(other.fix!.ops, { trashDir });
  assert.deepEqual(fs.readdirSync(path.join(folder, 'serum', 'afm_113b')), ['afm_113b.cRZ']);
  assert.ok(!codes().some((c) => c.startsWith('dmdColors')));
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});

test('fronton sans image : écarté avant la partie ; un vrai fronton et un fichier qui n’est pas du XML restent', () => {
  const tablesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cyberpinball-b2s-vide-'));
  const folder = healthyTable(tablesDir);
  const b2s = path.join(folder, `${TABLE}.directb2s`);
  const trashDir = `${tablesDir}-corbeille`;
  const ctx = { tablesDir, script: scriptFacts(SCRIPT), cabinet: CABINET };
  const codes = () => diagnose(scanTables(tablesDir)[0]!, ctx).map((f) => f.code);
  // Fichier factice (« b2s ») et vrai fronton (image en base64, attributs avant Value) : rien à dire.
  assert.ok(!codes().includes('backglassEmpty'));
  write(b2s, '﻿<?xml version="1.0"?>\r\n<DirectB2SData Version="1.2">\r\n<Images>\r\n<BackglassOffImage Type="1" Value="iVBORw0KGgoAAAANSUhEUg" />\r\n</Images>\r\n</DirectB2SData>');
  assert.ok(!codes().includes('backglassEmpty'));
  assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }).map((f) => f.code), []);
  // Bouchon sans image, et image à la valeur vide : écarté d'office, à la corbeille, une seule fois.
  for (const content of [EMPTY_B2S, '<DirectB2SData><Images><BackglassImage Value="" /></Images></DirectB2SData>']) {
    write(b2s, content);
    assert.ok(codes().includes('backglassEmpty'));
    assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }).map((f) => f.code), ['backglassEmpty']);
    assert.ok(!fs.existsSync(b2s));
    assert.deepEqual(repairPupForPlay(scanTables(tablesDir)[0]!, ctx, { trashDir }), []);
  }
  fs.rmSync(tablesDir, { recursive: true });
  fs.rmSync(trashDir, { recursive: true, force: true });
});
