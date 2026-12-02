// Quelle ROM le script choisit-il, quand il en propose plusieurs ? (02/12/2026)
//
// Twilight Zone (VPW) : « Romset = 1 », puis `Select Case Romset` donne à cGameName tz_94ch
// (case 0), tz_94h (case 1) ou tz_92 (case 2). La première nommée était prise pour celle de la
// table : mise en route d'une ROM absente (« tz_94ch.zip introuvable »), la ROM jouée restait sans
// mémoire et la première partie s'arrêtait sur « FACTORY SETTINGS RESTORED ».
//
// Le code hors des procédures est suivi sans l'exécuter, avec les seules valeurs écrites en toutes
// lettres (Const, affectations, If et Select Case). Tout ce qui n'est pas sûr (valeur calculée,
// option relue dans une procédure, condition composée) rend la réponse inconnue, jamais devinée.

import { statements } from './vbscript';

type Value = number | string;
/** true : exécuté ; false : sauté ; undefined : on ne sait pas. */
type Tri = boolean | undefined;

interface Frame {
  kind: 'if' | 'select' | 'loop';
  /** La branche en cours est-elle exécutée ? */
  active: Tri;
  /** Une branche précédente du même bloc l'a-t-elle été ? */
  done: Tri;
  /** Valeur examinée par un Select Case. */
  subject?: Value | undefined;
}

const PROCEDURE_START = /^(?:(?:public|private)\s+(?:default\s+)?)?(?:sub|function|property|class)\b/i;
const PROCEDURE_END = /^end\s+(?:sub|function|property|class)\b/i;

const and = (a: Tri, b: Tri): Tri => (a === false || b === false ? false : a === true && b === true ? true : undefined);
const not = (a: Tri): Tri => (a === undefined ? undefined : !a);

/** Lignes logiques : celles qui finissent par « _ » sont recollées. */
function logicalLines(code: string): string[] {
  return code.replace(/[ \t]_[ \t]*\r?\n/g, ' ').split(/\r?\n/);
}

/**
 * Valeur de la variable `target` à la fin du code de premier niveau (`code` : scriptCode, sans
 * commentaires) ; undefined si elle n'y est pas déterminée de façon sûre.
 */
export function topLevelValue(code: string, target: string): Value | undefined {
  const lines = logicalLines(code);
  const changedInProcedure = assignedInProcedures(lines);
  const env = new Map<string, Value | undefined>();
  const stack: Frame[] = [];

  const literal = (raw: string): Value | undefined => {
    const text = raw.trim();
    const quoted = /^"([^"]*)"$/.exec(text);
    if (quoted) return quoted[1]!;
    if (/^-?\d+$/.test(text)) return Number(text);
    if (/^true$/i.test(text)) return -1;
    if (/^false$/i.test(text)) return 0;
    if (/^[A-Za-z_]\w*$/.test(text)) {
      const key = text.toLowerCase();
      return changedInProcedure.has(key) ? undefined : env.get(key);
    }
    return undefined;
  };

  const condition = (raw: string): Tri => {
    let text = raw.trim();
    while (/^\([^()]*\)$/.test(text)) text = text.slice(1, -1).trim();
    const negated = /^not\s+(.+)$/i.exec(text);
    if (negated) return /\b(?:and|or|xor)\b/i.test(negated[1]!) ? undefined : not(condition(negated[1]!));
    const compared = /^([A-Za-z_]\w*|-?\d+|"[^"]*")\s*(=|<>)\s*([A-Za-z_]\w*|-?\d+|"[^"]*")$/.exec(text);
    if (compared) {
      const a = literal(compared[1]!);
      const b = literal(compared[3]!);
      if (a === undefined || b === undefined) return undefined;
      return compared[2] === '=' ? a === b : a !== b;
    }
    const alone = literal(text);
    return typeof alone === 'number' ? alone !== 0 : undefined;
  };

  const running = (): Tri => stack.reduce<Tri>((all, f) => and(all, f.active), true);

  const assign = (name: string, raw: string, when: Tri): void => {
    if (when === false) return;
    env.set(name.toLowerCase(), when === true ? literal(raw) : undefined);
  };

  const simple = (statement: string, when: Tri): void => {
    const constant = /^(?:(?:public|private)\s+)?const\s+(.+)$/i.exec(statement);
    if (constant) {
      for (const m of constant[1]!.matchAll(/([A-Za-z_]\w*)\s*=\s*("[^"]*"|[^,]+)/g)) assign(m[1]!, m[2]!, when);
      return;
    }
    const set = /^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(statement);
    if (set) assign(set[1]!, set[2]!, when);
  };

  let depth = 0;
  for (const line of lines) {
    // « If c Then a Else b » sur une ligne : les « : » y restent dans la branche, pas dans le script.
    const inline = /^\s*if\s+(.+?)\s+then\s+(\S.*)$/i.exec(line);
    if (inline && depth === 0) {
      const test = condition(inline[1]!);
      const [yes, no] = inline[2]!.split(/\belse\b(?=(?:[^"]*"[^"]*")*[^"]*$)/i);
      for (const s of statements(yes ?? '')) simple(s, and(running(), test));
      for (const s of statements(no ?? '')) simple(s, and(running(), not(test)));
      continue;
    }
    for (const s of statements(line)) {
      if (PROCEDURE_END.test(s)) {
        depth = Math.max(0, depth - 1);
        continue;
      }
      if (PROCEDURE_START.test(s)) {
        depth++;
        continue;
      }
      if (depth > 0) continue;
      const top = stack[stack.length - 1];
      let m: RegExpExecArray | null;
      if (/^end\s+(?:if|select)\b/i.test(s) || /^(?:next|loop|wend)\b/i.test(s)) stack.pop();
      else if ((m = /^if\s+(.+?)\s+then$/i.exec(s))) {
        const test = condition(m[1]!);
        stack.push({ kind: 'if', active: test, done: test });
      } else if ((m = /^elseif\s+(.+?)\s+then$/i.exec(s))) {
        if (top?.kind === 'if') {
          const test = condition(m[1]!);
          top.active = and(not(top.done), test);
          top.done = top.done === true || test === true ? true : top.done === false && test === false ? false : undefined;
        }
      } else if (/^else$/i.test(s)) {
        if (top?.kind === 'if') top.active = not(top.done);
      } else if ((m = /^select\s+case\s+(.+)$/i.exec(s))) {
        stack.push({ kind: 'select', active: false, done: false, subject: literal(m[1]!) });
      } else if (top?.kind === 'select' && (m = /^case\s+(.+)$/i.exec(s))) {
        let test: Tri;
        if (/^else$/i.test(m[1]!.trim())) test = true;
        else {
          const values = m[1]!.split(',').map((v) => literal(v));
          test = top.subject === undefined ? undefined : values.includes(top.subject) ? true : values.includes(undefined) ? undefined : false;
        }
        top.active = and(not(top.done), test);
        top.done = top.done === true || test === true ? true : top.done === false && test === false ? false : undefined;
      } else if (/^(?:for|do|while)\b/i.test(s)) stack.push({ kind: 'loop', active: undefined, done: false });
      else simple(s, running());
    }
  }
  const key = target.toLowerCase();
  return changedInProcedure.has(key) ? undefined : env.get(key);
}

/** Variables qu'une procédure modifie : leur valeur au chargement de la ROM n'est pas connue. */
function assignedInProcedures(lines: string[]): Set<string> {
  const out = new Set<string>();
  let depth = 0;
  for (const line of lines) {
    for (const s of statements(line)) {
      if (PROCEDURE_END.test(s)) depth = Math.max(0, depth - 1);
      else if (PROCEDURE_START.test(s)) depth++;
      else if (depth > 0) {
        const set = /^(?:(?:if|elseif)\b.*?\bthen\s+|else\s+)?([A-Za-z_]\w*)\s*=/i.exec(s);
        if (set) out.add(set[1]!.toLowerCase());
      }
    }
  }
  return out;
}

/**
 * Les noms de ROM d'un script, celui qu'il choisit en tête. `variables` : les variables données à
 * `.GameName`. `undecided` : plusieurs noms et pas de choix sûr, l'ordre est alors celui du script.
 */
export function chosenRomFirst(code: string, roms: readonly string[], variables: readonly string[]): { roms: string[]; undecided: boolean } {
  if (roms.length < 2) return { roms: [...roms], undecided: false };
  const chosen = new Set<string>();
  for (const variable of variables) {
    const value = topLevelValue(code, variable);
    if (typeof value === 'string') chosen.add(value.trim().toLowerCase());
  }
  const first = chosen.size === 1 ? roms.find((r) => chosen.has(r.toLowerCase())) : undefined;
  if (first === undefined) return { roms: [...roms], undecided: true };
  return { roms: [first, ...roms.filter((r) => r !== first)], undecided: false };
}
