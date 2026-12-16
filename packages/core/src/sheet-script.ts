// Extraits du script d'une table pour la demande de fiche de règles (rulesheets.ts) : seulement ce qui dit
// une règle (noms de modes, valeurs de points, conditions de multiball, commentaires parlants), jamais le
// script entier ni ce qui désigne quelqu'un (auteur, courriel, adresse web, chemin). Borné en taille.
// Les tables à ROM n'ont rien d'utile dans leur script (leurs règles sont dans la ROM) : rien n'est envoyé.
// Le même tri existe côté atelier pour un script lu sur le poste de
// production ; celui-ci est celui de la borne.

/** Taille des extraits, au plus. */
export const SCRIPT_EXTRACT_MAX = 12_000;
const MAX_LINES_PER_ROUTINE = 24;
const MAX_LINE = 160;

/** Mots qui disent une règle, dans une routine ou un commentaire. */
const RULE = /\b(add_?score|addpoints|addtoscore|score|points?|bonus|special|replay|extra_?ball|multi_?ball|jackpot|mode|award|credit|match|wizard|lock(ed)?|combo|hurry_?up|skill_?shot|kickback|lit|ball_?save|tilt|multiplier|x2|x3|double|triple|advance|collect|completed?|qualif)/i;
const COMMENT_RULE = /\b(extra[ -]?ball|special|replay|multi-?ball|jackpot|mode|bonus|award|wizard|skill ?shot|combo|hurry[ -]?up|match|scores?|points?|lights? the|qualif)/i;
const COMMENT_NOISE = /\b(shadow|polarity|velocity|collection|primitive|volume|coordinat|elasticity|option|flasher|sound|ballspeed|ball speed|trim|desktop|cabinet|vr\b|physics|rubber|flipper ?(tri|nudge)|array|polygon|object|dof|b2s|insert|render|light ?map|bake|dial|setting|default)/i;
/** Un commentaire qui nomme un auteur, une version ou un remerciement : jamais envoyé. */
const PERSON = /\b(by|author|created|made by|mod(ded)? by|thanks?|credits?|copyright|\(c\)|©|special thanks|vpw|version|v\d|fixed|updated|added|changed|contact|e-?mail|discord|forum)\b|@|https?:|www\./i;
const NOISE_NAME = /(sound|sfx|music|audio|shadow|rolling|roll_|physics|rubber|dampen|fleep|flipper(nudge|trick|tricks|cradl)|nudge|ballspeed|velocity|bounce|vr_?|lampz?|lightseq|flasher|flash_|fade|gi_?|_gi|dmd(timer|update|scene)|b2s|dof|realtime|render|camera|options|option_|savevalue|loadvalue|hiscore|highscore|initial|init_|_init|table1_(init|exit|keydown|keyup)|keydown|keyup|plunger)/i;
const NOISE_LINE = /\b(playsound|playsoundat|playsfx|stopsound|dof\s|controller\.b2s|b2sset|lightseq|shadow|soundfx|randomsound|\.volume|\.pitch|debug\.print)/i;
/** Une ligne qui porterait un chemin de disque, une adresse ou un nom de compte. */
const TRACE = /[A-Za-z]:\\|\\\\|[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}|https?:\/\/|www\.|\\Users\\/iu;

const isComment = (l: string) => l.startsWith("'") || /^rem\s/i.test(l);
const codeOf = (l: string) => l.replace(/^((?:[^'"]|"[^"]*")*)'.*$/, '$1').trim();

/** La table pilote une ROM (vpinmame) : ses règles ne sont pas dans le script. */
function usesRom(vbs: string): boolean {
  return /^\s*LoadVPM\b|VPinMAME\.Controller|^\s*vpmInit\b|\bController\.Run\b/im.test(vbs);
}

interface Routine {
  name: string;
  lines: string[];
}

function routinesOf(vbs: string): Routine[] {
  const out: Routine[] = [];
  let cur: Routine | undefined;
  for (const raw of vbs.split(/\r?\n/)) {
    const line = raw.trim();
    const open = /^(?:(?:Public|Private)\s+)?(Sub|Function)\s+([A-Za-z_]\w*)/i.exec(line);
    if (open && !cur) {
      cur = { name: open[2] ?? '', lines: [line] };
      continue;
    }
    if (!cur) continue;
    cur.lines.push(line);
    if (/^End\s+(Sub|Function)\b/i.test(line)) {
      out.push(cur);
      cur = undefined;
    }
  }
  return out;
}

function ruleComments(lines: string[]): string[] {
  const kept: string[] = [];
  for (const l of lines) {
    if (!isComment(l)) continue;
    const body = l.replace(/^'+|^rem\s/i, '').replace(/\*{2,}/g, '').trim();
    if (body.length < 12 || body.length > 200 || !COMMENT_RULE.test(body) || COMMENT_NOISE.test(body) || PERSON.test(body) || TRACE.test(body)) continue;
    if (/[;{}=]\s*$/.test(body) || /^(dim|if|for|call|sub|end|set|const|savevalue|loadvalue)\b/i.test(body)) continue;
    if (/=|debug|^(case|select|next|else|wend|loop)\b|\w\.\w/i.test(body) || /^[\w.]+(\s*\(.*\))?$/.test(body) || /\w+\([^)]*\)\s*$/.test(body)) continue;
    kept.push(body);
  }
  return kept;
}

function usefulLines(r: Routine): string[] {
  const kept: string[] = [];
  for (const l of r.lines) {
    if (!l || isComment(l) || NOISE_LINE.test(l) || TRACE.test(l)) continue;
    const code = codeOf(l);
    if (!code || /^if\s+tilt(ed)?\s*(=\s*true)?\s*then\s+exit\s+sub$/i.test(code)) continue;
    kept.push(code.slice(0, MAX_LINE));
  }
  return kept.length > MAX_LINES_PER_ROUTINE ? [...kept.slice(0, MAX_LINES_PER_ROUTINE), "' …"] : kept;
}

/**
 * Les extraits de règles d'un script VBScript : commentaires parlants, valeurs réglées, routines de jeu
 * (contacts d'abord). Chaîne vide quand le script ne dit rien de sûr (table à ROM, script sans règle).
 */
export function extractRuleScript(vbs: string | undefined): string {
  if (!vbs || usesRom(vbs)) return '';
  const lines = vbs.split(/\r?\n/).map((l) => l.trim());
  const comments = ruleComments(lines).slice(0, 30);
  const constants = lines
    .filter((l) => !/^(Const|Dim)\s+(DOF|Sound|Vol|Snd)/i.test(l) && !NOISE_LINE.test(l) && !TRACE.test(l))
    .filter((l) => (/^(Const|Dim)\s+\w+\s*=/i.test(l) && RULE.test(l)) || /^(?:(?:Const|Dim)\s+)?\w*(balls?_?per_?game|replay\d*|special\w*|extraball\w*|max_?balls?|ball_?save\w*)\s*=\s*[\d"]/i.test(l))
    .map((l) => l.slice(0, MAX_LINE))
    .slice(0, 30);
  const routines = routinesOf(vbs).filter((r) => !NOISE_NAME.test(r.name) && r.lines.some((l) => !isComment(l) && RULE.test(codeOf(l))));
  const isEvent = (r: Routine) => /_(hit|spin|dropped|unhit|slingshot|timer)$/i.test(r.name);
  routines.sort((a, b) => Number(isEvent(b)) - Number(isEvent(a)));
  const parts: string[] = [];
  if (comments.length) parts.push(`Commentaires :\n${comments.map((c) => `- ${c}`).join('\n')}`);
  if (constants.length) parts.push(`Valeurs réglées :\n${constants.join('\n')}`); // i18n-ignore : texte pour l'atelier, pas pour l'interface
  let text = parts.join('\n\n');
  let kept = 0;
  for (const r of routines) {
    const block = usefulLines(r).join('\n');
    if (text.length + block.length + 2 > SCRIPT_EXTRACT_MAX) break;
    text += `${text ? '\n\n' : ''}${block}`;
    kept++;
  }
  // Pas assez pour dire une règle : rien n'est envoyé (pas de script « pour voir »).
  return kept >= 3 || comments.length >= 3 ? text.slice(0, SCRIPT_EXTRACT_MAX) : '';
}
