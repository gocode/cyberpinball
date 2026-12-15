// État de jeu en direct d'une partie entre amis (essai réel du 30/10/2026 : crédits mis à la main,
// inégaux ; rien sur les autres pendant la partie ; fin de partie floue ; score perdu si l'on quitte
// pendant les initiales). VPX ne publie rien de tout cela hors du script de la table : Cyber
// Pinball ajoute au script, dans le double de la table seulement (tabledouble.ts), un relevé et un
// départ automatique. Le script de la table habituelle n'est jamais touché.
//
// Pour les tables originales bâties sur le socle de script commun (Game of Thrones, GOTG, The
// Goonies, The Matrix : Score(), CurrentPlayer, PlayersPlayingGame, BallsRemaining(),
// BallsPerGame, bGameInPlay) :
// - Relevé : un élément que le script n'utilise jamais (un mur, une lampe) prête son minuteur
//   intégré ; quatre fois par seconde, l'état part dans un petit fichier du double, quand il change.
// - Boutons : la procédure <table>_KeyDown (et KeyUp) est enveloppée. Le monnayeur est toujours
//   ignoré ; Start et la barre de verrouillage, hors d'une partie en cours (pas d'autre partie après
//   la nôtre). Pendant la partie, Start passe : il valide les lettres des initiales (Game of Thrones)
//   ou sert au redémarrage rapide ; un joueur ajouté par Start se voit dans le relevé (joueurs > 1),
//   et le score passe hors classement (live-game.ts).
// - Départ : le script met lui-même un crédit, puis appuie sur Start, quand la table est prête ;
//   si la partie ne part pas, il recommence (quatre fois au plus).
//
// Pour les tables à ROM (PinMAME), l'état de jeu est dans la mémoire de la ROM : le relevé la lit
// par Controller.NVRAM (les octets mêmes du .nv), aux adresses de la section « game_state » de sa
// carte (Pinball Memory Maps, ballcount.ts) : scores, joueur en cours, bille, fin de partie, nombre
// de joueurs ; billes par partie dans ses réglages. Relevé sur la libpinmame de la borne le
// 30/10/2026 (T2, t2_l8) :
// - au démarrage, la mémoire montre trois secondes la partie d'avant (VPX quitté en pleine partie),
//   puis la ROM l'efface : une partie ne compte qu'après notre Start, et le départ attend la table
//   en attente (fin de partie vraie) ;
// - la fin de partie passe à vrai avant la saisie des initiales ; le tableau des records n'est
//   écrit qu'après (jusqu'à une minute et demie plus tard) : tant qu'un score de la partie bat la
//   dernière place sans y être entré, la partie reste en cours pour le relevé (Start passe, il
//   valide les lettres), deux minutes au plus ;
// - les touches passent par vpmKeyDown : un crédit pris 750 ms après la touche, Start tenu une
//   demi-seconde (la ROM lit ses contacts, un appui sans durée ne se voit pas).
// Sur Williams WPC, toute la RAM est la NVRAM : la carte entière se lit par Controller.NVRAM. Sur
// Stern SAM, joueur, bille et fin de partie sont en RAM principale, hors de portée du script. Le
// banc l'a confirmé sur Star Trek (st_161h) et The Walking Dead (twd_160h) : scores et nombre de
// joueurs se lisent en direct dans la NVRAM, un compteur de billes s'y trouve aussi (hors carte),
// mais il garde la bille d'une partie coupée jusqu'à la partie suivante, et aucun mot n'y dit
// « partie en cours » d'une partie à l'autre : ni départ sûr, ni fin sûre par la NVRAM seule.
// Ces valeurs-là passent par l'inspector de VPX (accord du 30/10/2026) : le module PinMAME de VPX
// lit la carte posée dans le double (pinmame\memmaps, inspectorMemMapFiles), puis publie chaque
// valeur lue dans la mémoire du processeur, RAM principale comprise ; l'inspector les sert en HTTP,
// et le relevé les lit par 127.0.0.1 (/api/tree pour leur numéro, /api/states pour leur valeur).
// L'inspector n'est activé que pour la partie entre amis (VPinballX.ini du double), et seulement
// quand la règle du pare-feu qui ferme VPX au réseau est posée (firewall.ts) ; une table qui peut
// tout lire dans sa NVRAM ne l'utilise pas. La RAM principale est effacée au démarrage de la ROM :
// pas de partie d'avant à écarter, mais le départ attend toujours la table en attente.
// Une table qui n'a ni ce socle ni cette carte n'a pas d'état en direct : la partie se joue comme
// avant.
//
// Départ commun (livestart.ts, essai réel du 31/10/2026) : posé avec un fichier « partez », le
// relevé ne donne plus le départ dès que la table est prête. Il écrit « pret=1 » dans sa ligne
// (table à l'écran depuis trois secondes ; table à ROM en attente, comme pour le départ), puis
// regarde à chaque tour si le fichier « partez » est apparu dans le double ; alors seulement, le
// crédit puis Start. D'ici là, Start reste bloqué (hors partie). Un fichier plutôt qu'une touche
// envoyée à VPX : aucune fenêtre à viser, aucun focus à prendre, rien qui puisse se perdre si VPX
// est occupé ; le script le voit au tour suivant (un quart de seconde, une demi-seconde à ROM),
// et le fichier reste là : un relevé plus lent, ou une table encore en chargement, le trouve aussi.

import { romBallsEntry, type RomMemory } from './ballcount';
import { isScore } from './score';
import { nvNibble, type NvBytes } from './nvdigits';

/** Ce que le relevé écrit, une ligne « clé=valeur;… ». */
export interface LiveGameState {
  /** Partie en cours dans la table. */
  inGame: boolean;
  /** Une partie a commencé depuis le lancement (inGame passé à vrai au moins une fois). */
  started: boolean;
  players: number;
  player: number;
  /** Bille en cours, de 1 à `balls`. */
  ball: number;
  balls: number;
  /** Score du joueur en cours. */
  score: number;
  /**
   * Départ commun (relevé posé avec un fichier « partez ») : la table est prête à partir, ou partie ;
   * absent sans départ commun.
   */
  ready?: boolean;
}

/** Le relevé est-il possible : le socle de script commun, et ses procédures de touches. */
const NEEDED = [/\bDim\s+Score\s*\(/i, /\bCurrentPlayer\b/i, /\bPlayersPlayingGame\b/i, /\bBallsRemaining\s*\(/i, /\bBallsPerGame\b/i, /\bbGameInPlay\b/i];

/** Types d'éléments au minuteur intégré qu'on peut emprunter : mur, lampe. */
const TIMER_HOSTS = [0, 7];

/** Une valeur lue par l'inspector de VPX : son nom dans la carte posée dans le double, et où la ROM la tient. */
export interface InspectorState {
  name: string;
  start: number;
  length: number;
  bcd: boolean;
  little: boolean;
}

export type LiveHook =
  | {
      ok: true;
      script: string;
      element: string;
      table: string;
      source: 'script' | 'rom';
      /** Les valeurs que le relevé lit par l'inspector de VPX (sa carte est à poser dans le double) ; vide sans inspector. */
      inspector: InspectorState[];
    }
  | { ok: false; reason: string; code: LiveManualReason };

/**
 * Pourquoi une table n'a pas de relevé (départ manuel, pas de score en direct) : son script ne donne
 * pas l'état de jeu ; la carte de sa ROM manque ou ne le décrit pas ; il faudrait l'inspector de VPX ;
 * autre chose (script protégé, pas de _KeyDown, aucun élément libre…).
 */
export type LiveManualReason = 'script' | 'rom' | 'inspector' | 'other';

/**
 * Avant la partie : la table aura-t-elle un relevé ? Le même calcul que le double (liveStateHook),
 * sur le script joué et les éléments de la table ; `rom` : la carte de la ROM qu'elle charge, si
 * elle en a une en cache ; `roms` : elle charge une ROM (sans carte : « rom ») ; `inspector` : la
 * règle du pare-feu qui permet l'inspector de VPX est posée. Essai réel du 01/11/2026 (2001 - A Space
 * Odyssey) : rien ne disait avant la partie qu'elle se jouerait sans départ ni score en direct.
 */
export function liveStateSupport(script: string | undefined, elements: readonly { type: number; name: string }[], opts: { rom?: RomMemory; roms?: number; inspector?: boolean } = {}): { live: true } | { live: false; reason: LiveManualReason; detail: string } {
  if (!script) return { live: false, reason: 'other', detail: 'script illisible ou protégé' }; // i18n-ignore : journal
  const hook = liveStateHook(script, elements, 'C:\\cyberpinball-etat.txt', opts.rom, opts.inspector ? { port: 50_000 } : undefined, 'C:\\cyberpinball-partez.txt');
  if (hook.ok) return { live: true };
  // Une table à ROM sans carte en cache : c'est la carte qui manque, pas le script.
  const reason = hook.code === 'script' && opts.roms && !opts.rom ? 'rom' : hook.code;
  return { live: false, reason, detail: hook.reason };
}

// ---------------------------------------------------------------------------
// La mémoire d'une ROM

/** Une valeur de la mémoire de la ROM : sa place dans Controller.NVRAM (le .nv) et son codage. */
export interface NvField {
  at: number;
  length: number;
  bcd: boolean;
  little: boolean;
  mask?: number;
  /** Booléen : vrai si non nul (après le masque), inversé si `invert`. */
  bool?: { invert: boolean };
  /** Hors de la NVRAM : lue par l'inspector de VPX, sous ce nom (`at` n'a alors pas de sens). */
  state?: InspectorState;
  /**
   * Par l'inspector, octet par octet (demi-octets, octets dispersés) : chaque octet brut est une
   * valeur à part, dans l'ordre de `spec.addresses`, et nvBytesValue rebâtit la valeur. Le masque y
   * est déjà appliqué (`mask` reste vide).
   */
  bytes?: { states: InspectorState[]; spec: NvBytes };
}

/** Ce que le relevé lit dans la NVRAM d'une ROM. */
export interface RomLivePlan {
  /** Score de chaque joueur, du premier au dernier. */
  scores: NvField[];
  player: NvField;
  ball: NvField;
  over: NvField;
  players?: NvField;
  balls?: NvField;
  /** Les scores du tableau des records (la saisie des initiales finie, le score y est). */
  board: NvField[];
  /** Taille de NVRAM qu'il faut au moins. */
  size: number;
  /** Les valeurs hors de la NVRAM, lues par l'inspector de VPX (vide sans inspector). */
  states: InspectorState[];
}

interface Descriptor {
  label?: unknown;
  start?: unknown;
  length?: unknown;
  encoding?: unknown;
  endian?: unknown;
  nibble?: unknown;
  mask?: unknown;
  invert?: unknown;
  offsets?: unknown;
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^(0x[0-9a-f]+|\d+)$/i.test(v) ? Number(v) : undefined);

/**
 * Ce que le relevé peut lire dans la mémoire d'une ROM, d'après sa carte ; ou la raison (les
 * valeurs de « game_state » absentes, hors de la NVRAM, ou d'un codage inconnu). `inspector` : une
 * valeur hors de la NVRAM se lit par l'inspector de VPX (sinon, pas de relevé).
 */
export function romLivePlan(memory: RomMemory, opts: { inspector?: boolean; /** Toutes les valeurs par l'inspector, aucune par la NVRAM (relevé d'une partie seul, sans script : soloinspect.ts). */ all?: boolean } = {}): { ok: true; plan: RomLivePlan } | { ok: false; reason: string } {
  const map = memory.map as RomMemory['map'] & { game_state?: Record<string, unknown>; high_scores?: { score?: Descriptor }[] };
  const state = map.game_state;
  if (!state || typeof state !== 'object') return { ok: false, reason: 'carte sans état de jeu (game_state)' }; // i18n-ignore : journal
  const nvram = (memory.platform.memory_layout ?? []).filter((r) => r.type === 'nvram');
  const region = nvram.length === 1 && (nvram[0]!.nibble ?? 'both') === 'both' ? { base: num(nvram[0]!.address), size: num(nvram[0]!.size) } : undefined;
  // Tout par l'inspector (`all`) : VPX lit la mémoire du processeur, la NVRAM n'a pas à être d'un seul tenant.
  if (!opts.all && (region?.base === undefined || region.size === undefined)) return { ok: false, reason: 'carte sans NVRAM lisible' }; // i18n-ignore : journal
  /** Le demi-octet que la carte donne à cette adresse (celui de sa région, comme libpinmame). */
  const regionNibble = (address: number): unknown => (memory.platform.memory_layout ?? []).find((r) => {
    const from = num(r.address);
    const size = num(r.size);
    return from !== undefined && size !== undefined && address >= from && address < from + size;
  })?.nibble;
  const little = memory.platform.endian === 'little';
  let size = 0;
  const states: InspectorState[] = [];
  /** `name` : son nom pour l'inspector, si elle est hors de la NVRAM ; sans nom, la NVRAM seule. */
  const field = (d: unknown, kind: 'number' | 'bool', name?: string): NvField | undefined => {
    if (!d || typeof d !== 'object') return undefined;
    const e = d as Descriptor;
    const encoding = e.encoding;
    if (kind === 'bool' ? encoding !== 'bool' : encoding !== 'int' && encoding !== 'bcd') return undefined;
    const mask = num(e.mask);
    const bcd = encoding === 'bcd';
    const endian = (e.endian ?? (little ? 'little' : 'big')) === 'little';
    const bool = kind === 'bool' ? { bool: { invert: e.invert === true } } : {};
    const offsets = Array.isArray(e.offsets) ? e.offsets.map(num) : undefined;
    if (offsets && (!offsets.length || offsets.some((o) => o === undefined))) return undefined;
    // Octets dispersés ou demi-octets : octet par octet, par l'inspector seulement (relevé d'une partie seul).
    const first = offsets ? offsets[0] : num(e.start);
    if (first === undefined) return undefined;
    const nibble = nvNibble(e.nibble ?? (opts.all ? regionNibble(first) : undefined));
    if (!nibble) return undefined;
    if (offsets || nibble !== 'both') {
      if (!opts.all || !opts.inspector || !name) return undefined;
      // Comme libpinmame : un seul « offsets » et une longueur, ce sont des octets qui se suivent.
      const count = offsets && offsets.length > 1 ? offsets.length : num(e.length) ?? 1;
      if (count < 1 || count > 16) return undefined;
      const addresses = offsets && offsets.length > 1 ? (offsets as number[]) : Array.from({ length: count }, (_, i) => first + i);
      const byteStates = addresses.map((address, i): InspectorState => ({ name: `cyberpinball_${name}_${i + 1}`, start: address, length: 1, bcd: false, little: false }));
      states.push(...byteStates);
      return { at: -1, length: count, bcd, little: endian, ...bool, bytes: { states: byteStates, spec: { addresses, bcd, little: endian, nibble, ...(mask !== undefined ? { mask } : {}) } } };
    }
    const start = first;
    const length = num(e.length) ?? 1;
    if (length < 1 || length > 8) return undefined;
    // Un masque s'applique octet par octet : sur une valeur de plusieurs octets, la carte le dit autrement.
    if (mask !== undefined && length > 1) return undefined;
    const value = {
      length,
      bcd,
      little: endian,
      ...(mask !== undefined ? { mask } : {}),
      ...bool,
    };
    const at = start - (region?.base ?? NaN);
    if (!opts.all && region && at >= 0 && at + length <= region.size!) {
      size = Math.max(size, at + length);
      return { at, ...value };
    }
    if (!opts.inspector || !name) return undefined;
    // L'inspector rend la valeur brute (entier ou BCD) ; masque et booléen s'appliquent dans le relevé.
    const s: InspectorState = { name: `cyberpinball_${name}`, start, length, bcd: value.bcd, little: value.little };
    states.push(s);
    return { at: -1, ...value, state: s };
  };
  const scores = Array.isArray(state.scores) ? state.scores.map((s, i) => field(s, 'number', `score${i + 1}`)) : [];
  const player = field(state.current_player, 'number', 'joueur');
  const ball = field(state.current_ball, 'number', 'bille');
  const over = field(state.game_over, 'bool', 'fin');
  const missing = [...(!scores.length || scores.some((s) => !s) ? ['scores'] : []), ...(player ? [] : ['current_player']), ...(ball ? [] : ['current_ball']), ...(over ? [] : ['game_over'])];
  if (missing.length) return { ok: false, reason: `état de jeu hors de la NVRAM ou illisible (${missing.join(', ')})` }; // i18n-ignore : journal
  const players = field(state.player_count, 'number', 'joueurs');
  const ballsEntry = romBallsEntry(memory);
  const balls = field(ballsEntry, 'number', opts.all ? 'billes' : undefined);
  // Le tableau des records, dans la NVRAM seulement (il y est sur WPC comme sur SAM).
  const board = (Array.isArray(map.high_scores) ? map.high_scores : []).map((h) => field(h?.score, 'number')).filter((f): f is NvField => !!f);
  return { ok: true, plan: { scores: scores as NvField[], player: player!, ball: ball!, over: over!, ...(players ? { players } : {}), ...(balls ? { balls } : {}), board, size, states } };
}

/** L'expression VBScript qui lit une valeur dans `nv` (le tableau de Controller.NVRAM), ou celle que l'inspector a rendue. */
function read(f: NvField): string {
  const raw = f.state ? `CyberPinball_Vals("${f.state.name}")` : `CyberPinball_Rd(nv, ${f.at}, ${f.length}, ${f.bcd ? 'True' : 'False'}, ${f.little ? 'True' : 'False'})`;
  const masked = f.mask !== undefined ? `(${raw} And ${f.mask})` : raw;
  if (!f.bool) return masked;
  return f.bool.invert ? `(${masked} = 0)` : `(${masked} <> 0)`;
}

// ---------------------------------------------------------------------------
// Le script du double

/**
 * Le script du double, avec le relevé et le départ automatique ; `stateFile` : le fichier où le
 * relevé écrit (dans le double). `elements` : ceux de la table (readVpxElements). `rom` : la carte
 * de la ROM que joue la table (le jeu chargé), pour une table à ROM (romLivePlan). `inspector` :
 * l'inspector de VPX peut être activé pour cette partie, sur ce port ; il ne sert que pour les
 * valeurs hors de la NVRAM (Stern SAM), la NVRAM d'abord. `goFile` : départ commun, le crédit et
 * Start attendent que ce fichier existe (sans : dès que la table est prête).
 */
export function liveStateHook(script: string, elements: readonly { type: number; name: string }[], stateFile: string, rom?: RomMemory, inspector?: { port: number }, goFile?: string): LiveHook {
  const original = NEEDED.every((re) => re.test(script));
  let plan: RomLivePlan | undefined;
  if (!original) {
    if (!rom) return { ok: false, reason: 'script hors du socle commun (Score, CurrentPlayer, BallsRemaining, bGameInPlay)', code: 'script' }; // i18n-ignore : journal
    if (!/\bController\b/.test(script) || !/\bvpmKeyDown\s*\(/i.test(script)) return { ok: false, reason: 'table à ROM sans Controller ni vpmKeyDown', code: 'script' }; // i18n-ignore : journal
    let planned = romLivePlan(rom);
    if (!planned.ok && inspector) planned = romLivePlan(rom, { inspector: true });
    else if (!planned.ok && romLivePlan(rom, { inspector: true }).ok) return { ok: false, reason: `carte de la ROM : ${planned.reason} ; l'inspector de VPX les lirait, s'il pouvait être activé`, code: 'inspector' }; // i18n-ignore : journal
    if (!planned.ok) return { ok: false, reason: `carte de la ROM : ${planned.reason}`, code: 'rom' }; // i18n-ignore : journal
    plan = planned.plan;
    if (plan.states.length && !(inspector && Number.isInteger(inspector.port) && inspector.port >= 1024 && inspector.port <= 65535)) return { ok: false, reason: 'port de l’inspector invalide', code: 'other' }; // i18n-ignore : journal
  }
  const down = /^([ \t]*)Sub\s+(\w+)_KeyDown\s*\(\s*(?:ByVal\s+)?(\w+)\s*\)/im.exec(script);
  if (!down) return { ok: false, reason: 'pas de procédure _KeyDown', code: 'other' }; // i18n-ignore : journal
  const table = down[2]!;
  const up = new RegExp(`^([ \\t]*)Sub\\s+${table}_KeyUp\\s*\\(\\s*(?:ByVal\\s+)?(\\w+)\\s*\\)`, 'im').exec(script);
  if (/\bCyberPinball_OrigKeyDown\b/.test(script)) return { ok: false, reason: 'script déjà complété', code: 'other' }; // i18n-ignore : journal
  // Un élément dont le nom n'apparaît nulle part dans le script : son minuteur est libre.
  // Un nom compte aussi par ses événements (« Wall1_Hit », « PinCab_Floor_Timer ») : chaque préfixe avant un « _ ».
  const words = new Set<string>();
  for (const word of script.toLowerCase().match(/\w+/g) ?? []) {
    words.add(word);
    for (let i = word.indexOf('_'); i > 0; i = word.indexOf('_', i + 1)) words.add(word.slice(0, i));
  }
  const host = elements.find((e) => TIMER_HOSTS.includes(e.type) && /^[A-Za-z]\w*$/.test(e.name) && !words.has(e.name.toLowerCase()));
  if (!host) return { ok: false, reason: 'aucun élément libre pour le minuteur', code: 'other' }; // i18n-ignore : journal
  if ([stateFile, goFile ?? ''].some((f) => /"/.test(f) || /[\r\n]/.test(f))) return { ok: false, reason: 'chemin du relevé invalide', code: 'other' }; // i18n-ignore : journal
  let text = script.replace(down[0], `${down[1]}Sub CyberPinball_OrigKeyDown(ByVal ${down[3]})`);
  if (up) text = text.replace(up[0], `${up[1]}Sub CyberPinball_OrigKeyUp(ByVal ${up[2]})`);
  const eol = /\r\n/.test(script) ? '\r\n' : '\n';
  const e = host.name;
  const block = plan ? romBlock(plan, e, table, !!up, stateFile, inspector?.port, goFile) : scriptBlock(e, table, !!up, stateFile, goFile);
  return { ok: true, script: text.replace(/\s*$/, '') + eol + block.join(eol), element: e, table, source: plan ? 'rom' : 'script', inspector: plan?.states ?? [] };
}

const HEADER = [
  '',
  "' ---- Cyber Pinball : partie entre amis. Ajouté dans le double de la table pour cette partie seulement ;", // i18n-ignore : commentaire du script ajouté à la table
  "' ---- la table habituelle et son script ne sont jamais modifiés.", // i18n-ignore : commentaire du script ajouté à la table
];

/** Les touches de la table enveloppées : le monnayeur ignoré, Start et la barre hors partie (`inGame` : l'expression « partie en cours »). */
function keyBlock(table: string, up: boolean, inGame: string): string[] {
  return [
    "' Le monnayeur, toujours ignoré ; Start et la barre, hors d'une partie en cours : le départ est donné par Cyber Pinball.", // i18n-ignore : commentaire du script ajouté à la table
    'Function CyberPinball_Blocked(ByVal keycode)',
    '  CyberPinball_Blocked = (keycode = AddCreditKey Or keycode = AddCreditKey2)',
    `  If Not ${inGame} Then CyberPinball_Blocked = CyberPinball_Blocked Or keycode = StartGameKey Or keycode = LockBarKey`,
    'End Function',
    `Sub ${table}_KeyDown(ByVal keycode)`,
    '  If CyberPinball_Blocked(keycode) Then Exit Sub',
    '  CyberPinball_OrigKeyDown keycode',
    'End Sub',
    `Sub ${table}_KeyUp(ByVal keycode)`,
    '  If CyberPinball_Blocked(keycode) Then Exit Sub',
    ...(up ? ['  CyberPinball_OrigKeyUp keycode'] : []),
    'End Sub',
  ];
}

const writeState = (stateFile: string) => [
  '  If s <> CyberPinball_Last Then',
  `    Dim f : Set f = CyberPinball_Fso.CreateTextFile("${stateFile}", True)`,
  '    f.Write s',
  '    f.Close',
  '    CyberPinball_Last = s',
  '  End If',
];

/** Table originale : le relevé lit les variables du socle commun. `goFile` : départ commun (le fichier « partez »). */
function scriptBlock(e: string, table: string, up: boolean, stateFile: string, goFile?: string): string[] {
  const start = goFile
    ? [
        "  ' Départ commun : la table prête (trois secondes à l'écran), le fichier « partez » attendu ; puis un crédit, Start, et encore s'il ne part pas.", // i18n-ignore : commentaire du script ajouté à la table
        `  If Not CyberPinball_Go And CyberPinball_Ticks >= 12 Then CyberPinball_Go = CyberPinball_Fso.FileExists("${goFile}")`,
        '  If CyberPinball_Go And Not CyberPinball_Seen And CyberPinball_Tries < 4 Then',
        '    CyberPinball_Step = CyberPinball_Step + 1',
        '    If CyberPinball_Step Mod 16 = 1 Then CyberPinball_Press AddCreditKey',
        '    If CyberPinball_Step Mod 16 = 3 Then CyberPinball_Press StartGameKey : CyberPinball_Tries = CyberPinball_Tries + 1',
        '  End If',
      ]
    : [
        "  ' Départ : un crédit, puis Start ; encore, s'il ne part pas.", // i18n-ignore : commentaire du script ajouté à la table
        '  If Not CyberPinball_Seen And CyberPinball_Tries < 4 Then',
        '    If CyberPinball_Ticks Mod 16 = 12 Then CyberPinball_Press AddCreditKey',
        '    If CyberPinball_Ticks Mod 16 = 14 Then CyberPinball_Press StartGameKey : CyberPinball_Tries = CyberPinball_Tries + 1',
        '  End If',
      ];
  return [
    ...HEADER,
    `Dim CyberPinball_Fso, CyberPinball_Last, CyberPinball_Ticks, CyberPinball_Seen, CyberPinball_Tries${goFile ? ', CyberPinball_Go, CyberPinball_Step' : ''}`,
    'Set CyberPinball_Fso = CreateObject("Scripting.FileSystemObject")',
    `CyberPinball_Ticks = 0 : CyberPinball_Seen = False : CyberPinball_Tries = 0${goFile ? ' : CyberPinball_Go = False : CyberPinball_Step = 0' : ''}`,
    `${e}.TimerInterval = 250`,
    `${e}.TimerEnabled = True`,
    '',
    ...keyBlock(table, up, 'bGameInPlay'),
    'Sub CyberPinball_Press(ByVal keycode)',
    '  CyberPinball_OrigKeyDown keycode',
    ...(up ? ['  CyberPinball_OrigKeyUp keycode'] : []),
    'End Sub',
    '',
    // Essai réel du 04/11/2026 (The Goonies, The Matrix) : le script ne pose joueur, nombre de joueurs
    // et scores qu'au Start ; avant, ils sont vides, la ligne illisible, et « prêt » jamais lu.
    "' Une valeur du jeu, ou 0 tant que le script ne l'a pas posée (avant la première partie).", // i18n-ignore : commentaire du script ajouté à la table
    'Function CyberPinball_N(ByVal v)',
    '  CyberPinball_N = 0',
    '  If IsEmpty(v) Or IsNull(v) Then Exit Function',
    '  If IsNumeric(v) Then CyberPinball_N = v',
    'End Function',
    '',
    `Sub ${e}_Timer()`,
    '  On Error Resume Next',
    '  CyberPinball_Ticks = CyberPinball_Ticks + 1',
    '  If bGameInPlay Then CyberPinball_Seen = True',
    ...start,
    '  Dim s, g, v, p, b, sc',
    '  If bGameInPlay Then g = 1 Else g = 0',
    '  If CyberPinball_Seen Then v = 1 Else v = 0',
    // Chaque valeur à part : une lecture en erreur (indice hors du tableau) garde la sienne, pas toute la ligne.
    '  p = CyberPinball_N(CurrentPlayer)',
    '  b = 1 : b = BallsPerGame - CyberPinball_N(BallsRemaining(p)) + 1',
    '  sc = 0 : sc = CyberPinball_N(Score(p))',
    '  s = "jeu=" & g & ";vu=" & v & ";joueurs=" & CyberPinball_N(PlayersPlayingGame) & ";joueur=" & p & ";bille=" & b & ";billes=" & CyberPinball_N(BallsPerGame) & ";score=" & sc', // i18n-ignore : clés du relevé, lues par parseLiveState
    ...(goFile ? ['  If CyberPinball_Ticks >= 12 Or CyberPinball_Seen Then s = s & ";pret=1" Else s = s & ";pret=0"'] : []), // i18n-ignore : clé du relevé, lue par parseLiveState
    ...writeState(stateFile),
    'End Sub',
    '',
  ];
}

/**
 * Table à ROM : le relevé lit la NVRAM de la ROM, toutes les demi-secondes ; toutes les deux
 * secondes pour une grande mémoire (au-delà de 32 Ko : la copie des 128 Ko de Stern SAM coûte
 * environ 3 ms au script, sur le fil de VPX). `port` : celui de l'inspector, pour les valeurs hors
 * de la NVRAM. `goFile` : départ commun, le crédit attend aussi le fichier « partez ».
 */
function romBlock(plan: RomLivePlan, e: string, table: string, up: boolean, stateFile: string, port?: number, goFile?: string): string[] {
  const scoreOf = (v: string, k: string) => ['  Select Case ' + k, ...plan.scores.map((f, i) => `    Case ${i + 1} : ${v} = ${read(f)}`), '  End Select'];
  const every = plan.size > 32 * 1024 ? 4 : 1;
  // Les initiales : deux minutes au plus, comptées en relevés.
  const initials = Math.ceil(120 / (every * 0.5));
  const states = plan.states;
  return [
    ...HEADER,
    `Dim CyberPinball_Fso, CyberPinball_Last, CyberPinball_Ticks, CyberPinball_Seen, CyberPinball_Tries, CyberPinball_InGame, CyberPinball_Ready, CyberPinball_Step, CyberPinball_Held, CyberPinball_Over, CyberPinball_Score${goFile ? ', CyberPinball_Go' : ''}`,
    'Set CyberPinball_Fso = CreateObject("Scripting.FileSystemObject")',
    ...(states.length ? inspectorBlock(states, port!) : []),
    `CyberPinball_Ticks = 0 : CyberPinball_Seen = False : CyberPinball_Tries = 0 : CyberPinball_InGame = False : CyberPinball_Ready = 0 : CyberPinball_Step = 0 : CyberPinball_Held = 0 : CyberPinball_Over = 0 : CyberPinball_Score = 0${goFile ? ' : CyberPinball_Go = False' : ''}`,
    `${e}.TimerInterval = 500`,
    `${e}.TimerEnabled = True`,
    '',
    ...keyBlock(table, up, 'CyberPinball_InGame'),
    "' Une touche tenue jusqu'au tour suivant : la ROM lit ses contacts.", // i18n-ignore : commentaire du script ajouté à la table
    'Sub CyberPinball_Hold(ByVal keycode)',
    '  CyberPinball_OrigKeyDown keycode',
    '  CyberPinball_Held = keycode',
    'End Sub',
    '',
    "' Une valeur de la mémoire de la ROM (les octets du .nv), d'après sa carte.", // i18n-ignore : commentaire du script ajouté à la table
    'Function CyberPinball_Rd(ByRef nv, ByVal at, ByVal n, ByVal bcd, ByVal little)',
    '  Dim i, b, v : v = 0',
    '  For i = 0 To n - 1',
    '    If little Then b = nv(at + n - 1 - i) Else b = nv(at + i)',
    '    If bcd Then v = v * 100 + (b \\ 16) * 10 + (b And 15) Else v = v * 256 + b',
    '  Next',
    '  CyberPinball_Rd = v',
    'End Function',
    '',
    "' Un score de la partie bat la dernière place du tableau sans y être encore : la saisie des initiales.", // i18n-ignore : commentaire du script ajouté à la table
    'Function CyberPinball_Pending(ByRef nv, ByVal n)',
    '  CyberPinball_Pending = False',
    ...(plan.board.length
      ? [
          `  Dim board(${plan.board.length - 1}), low, k, j, sc, found`,
          ...plan.board.map((f, i) => `  board(${i}) = ${read(f)}`),
          '  low = board(0)',
          '  For j = 1 To UBound(board) : If board(j) < low Then low = board(j)',
          '  Next',
          '  For k = 1 To n',
          '    sc = 0',
          ...scoreOf('sc', 'k').map((l) => '  ' + l),
          '    If sc > low Then',
          '      found = False',
          '      For j = 0 To UBound(board) : If board(j) = sc Then found = True',
          '      Next',
          '      If Not found Then CyberPinball_Pending = True',
          '    End If',
          '  Next',
        ]
      : []),
    'End Function',
    '',
    "' Le relevé : la mémoire de la ROM, puis le fichier du double.", // i18n-ignore : commentaire du script ajouté à la table
    'Sub CyberPinball_Read()',
    '  Dim nv : nv = Controller.NVRAM',
    '  If Err.Number <> 0 Then Err.Clear : Exit Sub',
    '  If Not IsArray(nv) Then Exit Sub',
    `  If UBound(nv) < ${plan.size - 1} Then Exit Sub`,
    ...(states.length ? ['  If Not CyberPinball_Inspect() Then Exit Sub'] : []),
    '  Dim p, b, n, over, playing, sc',
    `  p = ${read(plan.player)}`,
    `  b = ${read(plan.ball)}`,
    `  over = ${read(plan.over)}`,
    plan.players ? `  n = ${read(plan.players)}` : '  n = 1',
    `  If n < 1 Or n > ${plan.scores.length} Then n = 1`,
    `  playing = (Not over) And p >= 1 And p <= ${plan.scores.length} And b >= 1`,
    "  ' Notre partie : celle qui part après notre Start (au démarrage, la mémoire montre un temps la partie d'avant).", // i18n-ignore : commentaire du script ajouté à la table
    '  If playing And CyberPinball_Tries > 0 Then CyberPinball_Seen = True',
    '  If over Then CyberPinball_Ready = CyberPinball_Ready + 1 Else CyberPinball_Ready = 0',
    '  If playing Or Not CyberPinball_Seen Then CyberPinball_Over = 0 Else CyberPinball_Over = CyberPinball_Over + 1',
    "  ' Après la dernière bille, les initiales : la partie dure jusqu'à ce que le score entre au tableau (deux minutes au plus).", // i18n-ignore : commentaire du script ajouté à la table
    '  CyberPinball_InGame = playing And CyberPinball_Seen',
    `  If CyberPinball_Seen And Not playing And CyberPinball_Over < ${initials} Then CyberPinball_InGame = CyberPinball_Pending(nv, n)`,
    '  sc = -1',
    ...scoreOf('sc', 'p'),
    '  If sc >= 0 Then CyberPinball_Score = sc',
    '  If p < 1 Then p = 1',
    '  Dim s, g, v, balls',
    '  If CyberPinball_InGame Then g = 1 Else g = 0',
    '  If CyberPinball_Seen Then v = 1 Else v = 0',
    plan.balls ? `  balls = ${read(plan.balls)}` : '  balls = 0',
    '  s = "jeu=" & g & ";vu=" & v & ";joueurs=" & n & ";joueur=" & p & ";bille=" & b & ";billes=" & balls & ";score=" & CyberPinball_Score', // i18n-ignore : clés du relevé, lues par parseLiveState
    ...(goFile ? ['  If CyberPinball_Ready >= 4 Or CyberPinball_Seen Then s = s & ";pret=1" Else s = s & ";pret=0"'] : []), // i18n-ignore : clé du relevé, lue par parseLiveState
    ...writeState(stateFile),
    'End Sub',
    '',
    `Sub ${e}_Timer()`,
    '  On Error Resume Next',
    '  CyberPinball_Ticks = CyberPinball_Ticks + 1',
    '  If CyberPinball_Held <> 0 Then',
    ...(up ? ['    CyberPinball_OrigKeyUp CyberPinball_Held'] : []),
    '    CyberPinball_Held = 0',
    '  End If',
    ...(every > 1 ? [`  If CyberPinball_Ticks Mod ${every} = 1 Then CyberPinball_Read`] : ['  CyberPinball_Read']),
    "  ' Départ : la table en attente, un crédit, puis Start deux secondes après ; encore toutes les dix secondes, deux minutes, s'il ne part pas.", // i18n-ignore : commentaire du script ajouté à la table
    ...(goFile
      ? [
          "  ' Départ commun : la table en attente, le fichier « partez » attendu.", // i18n-ignore : commentaire du script ajouté à la table
          `  If Not CyberPinball_Go And CyberPinball_Ready >= 4 Then CyberPinball_Go = CyberPinball_Fso.FileExists("${goFile}")`,
          '  If CyberPinball_Go And Not CyberPinball_Seen And CyberPinball_Tries < 12 And CyberPinball_Ready >= 4 Then',
        ]
      : ['  If Not CyberPinball_Seen And CyberPinball_Tries < 12 And CyberPinball_Ready >= 4 Then']),
    '    CyberPinball_Step = CyberPinball_Step + 1',
    '    If CyberPinball_Step = 1 Then CyberPinball_Hold AddCreditKey',
    '    If CyberPinball_Step = 5 Then CyberPinball_Hold StartGameKey : CyberPinball_Tries = CyberPinball_Tries + 1',
    '    If CyberPinball_Step >= 20 Then CyberPinball_Step = 0',
    '  End If',
    'End Sub',
    '',
  ];
}

/**
 * Les valeurs hors de la NVRAM, lues par l'inspector de VPX à 127.0.0.1 : le numéro de chacune dans
 * /api/tree (par son nom, une fois), puis sa valeur dans /api/states, à chaque relevé. Un appel
 * attend 600 ms au plus (le relevé tourne sur le fil de VPX) ; sans réponse, ce relevé est sauté.
 */
function inspectorBlock(states: readonly InspectorState[], port: number): string[] {
  const names = states.map((s) => `"${s.name}"`).join(', ');
  return [
    "' L'inspector de VPX, activé pour cette partie seulement, lu par 127.0.0.1 : les valeurs hors de la NVRAM.", // i18n-ignore : commentaire du script ajouté à la table
    'Dim CyberPinball_Http, CyberPinball_Ids, CyberPinball_Vals',
    'Set CyberPinball_Ids = CreateObject("Scripting.Dictionary")',
    'Set CyberPinball_Vals = CreateObject("Scripting.Dictionary")',
    'Function CyberPinball_Get(ByVal page)',
    '  On Error Resume Next',
    '  CyberPinball_Get = ""',
    '  If IsEmpty(CyberPinball_Http) Then Set CyberPinball_Http = CreateObject("WinHttp.WinHttpRequest.5.1")',
    `  CyberPinball_Http.Open "GET", "http://127.0.0.1:${port}" & page, False`,
    "  CyberPinball_Http.SetProxy 1 ' direct, jamais par un proxy", // i18n-ignore : commentaire du script ajouté à la table
    '  CyberPinball_Http.SetTimeouts 300, 300, 300, 600',
    '  CyberPinball_Http.Send',
    '  If Err.Number = 0 Then',
    '    If CyberPinball_Http.Status = 200 Then CyberPinball_Get = CyberPinball_Http.ResponseText',
    '  End If',
    '  Err.Clear',
    'End Function',
    "' La valeur d'une clé, dans l'objet JSON (sans objet imbriqué) qui contient la position at.", // i18n-ignore : commentaire du script ajouté à la table
    'Function CyberPinball_Json(ByRef text, ByVal at, ByVal key)',
    '  CyberPinball_Json = ""',
    '  Dim a, z, obj, k, i, c, v',
    '  a = InStrRev(text, "{", at)',
    '  z = InStr(at, text, "}")',
    '  If a = 0 Or z = 0 Then Exit Function',
    '  obj = Mid(text, a, z - a + 1)',
    '  k = InStr(obj, """" & key & """:")',
    '  If k = 0 Then Exit Function',
    '  v = ""',
    '  For i = k + Len(key) + 3 To Len(obj)',
    '    c = Mid(obj, i, 1)',
    '    If c = "," Or c = "}" Then Exit For',
    '    If c <> """" And c <> " " Then v = v & c',
    '  Next',
    '  If InStr(v, ".") > 0 Then v = Left(v, InStr(v, ".") - 1)',
    '  CyberPinball_Json = v',
    'End Function',
    'Function CyberPinball_Inspect()',
    '  CyberPinball_Inspect = False',
    `  Dim names, nm, t, at, v : names = Array(${names})`,
    "  ' Les numéros, tant qu'ils ne sont pas tous connus (l'arbre se remplit quand la ROM démarre).", // i18n-ignore : commentaire du script ajouté à la table
    `  If CyberPinball_Ids.Count < ${states.length} Then`,
    '    CyberPinball_Ids.RemoveAll',
    '    t = CyberPinball_Get("/api/tree")',
    '    For Each nm In names',
    '      at = InStr(t, """name"":""" & nm & """")',
    '      If at > 0 Then',
    '        v = CyberPinball_Json(t, at, "mapping")',
    '        If IsNumeric(v) Then CyberPinball_Ids(nm) = v',
    '      End If',
    '    Next',
    `    If CyberPinball_Ids.Count < ${states.length} Then Exit Function`,
    '  End If',
    '  t = CyberPinball_Get("/api/states")',
    '  For Each nm In names',
    '    at = InStr(t, """id"":""" & CyberPinball_Ids(nm) & """")',
    '    If at = 0 Then CyberPinball_Ids.RemoveAll : Exit Function',
    '    v = CyberPinball_Json(t, at, "state")',
    '    If Not IsNumeric(v) Then Exit Function',
    '    CyberPinball_Vals(nm) = CDbl(v)',
    '  Next',
    '  CyberPinball_Inspect = True',
    'End Function',
  ];
}

/** La ligne du relevé ; undefined si elle est incomplète (lue pendant l'écriture) ou absurde. */
export function parseLiveState(text: string): LiveGameState | undefined {
  const fields = new Map(text.trim().split(';').map((kv) => kv.split('=') as [string, string]));
  const int = (k: string) => {
    const v = fields.get(k);
    return v !== undefined && /^-?\d+(\.\d+)?(E\+?\d+)?$/i.test(v.trim()) ? Math.round(Number(v)) : undefined;
  };
  const inGame = int('jeu'), started = int('vu');
  // Avant la première partie, une table du socle commun n'a pas encore posé joueur, nombre de joueurs
  // ni scores (The Goonies, The Matrix : au Start seulement) : vides, ils valent zéro, et « pret » se
  // lit quand même (essai réel du 04/11/2026 : sans lui, l'attente du départ commun ne finissait pas).
  const before = inGame === 0 && started === 0;
  const orZero = (k: string) => int(k) ?? (before && fields.has(k) && !fields.get(k)!.trim() ? 0 : undefined);
  const players = orZero('joueurs'), player = orZero('joueur'), ball = orZero('bille'), balls = orZero('billes'), score = orZero('score');
  if ([inGame, started, players, player, ball, balls, score].some((v) => v === undefined)) return undefined;
  if (score! < 0) return undefined;
  // « pret » : seulement avec le départ commun (livestart.ts).
  const ready = int('pret');
  return { inGame: inGame === 1, started: started === 1, players: players!, player: player!, ball: Math.max(1, Math.min(ball!, balls! || ball!)), balls: balls!, score: isScore(score) ? score : 0, ...(ready !== undefined ? { ready: ready === 1 } : {}) };
}
