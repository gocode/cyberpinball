// Ce qu'un script de table peut réellement exécuter. Beaucoup de tables recopient toute la
// bibliothèque générique des contrôleurs (LoadEM, LoadVPM, LoadVPinMAME, LoadController) et n'en
// appellent qu'une partie : une table originale qui ne demande que LoadEM ne démarre jamais PinMAME,
// bien que son texte crée "VPinMAME.Controller". Dans le doute, le code reste.

import { statements } from './vbscript';

interface Routine {
  /** Nom en minuscules. */
  name: string;
  lines: string[];
}

const HEADER = /^\s*(?:(?:public|private)\s+)?(?:sub|function)\s+([A-Za-z_]\w*)/i;
const END = /\bend\s+(?:sub|function)\b/i;
const CLASS_START = /^\s*class\s+\w+/i;
const CLASS_END = /^\s*end\s+class\b/i;

/** La ligne sans le contenu de ses chaînes (un "End Sub" écrit dans un texte ne ferme rien). */
function bare(line: string): string {
  return line.replace(/"[^"]*"/g, (text) => `"${' '.repeat(text.length - 2)}"`);
}

/** Sépare les Sub et Function du reste ; le contenu des classes reste avec le reste. */
function split(code: string): { top: string[]; routines: Routine[] } {
  const top: string[] = [];
  const routines: Routine[] = [];
  let open: Routine | undefined;
  let inClass = false;
  for (const line of code.split('\n')) {
    const text = bare(line);
    if (!open) {
      if (CLASS_START.test(text)) inClass = true;
      if (CLASS_END.test(text)) inClass = false;
      const head = inClass ? null : HEADER.exec(text);
      if (!head) {
        top.push(line);
        continue;
      }
      open = { name: head[1]!.toLowerCase(), lines: [] };
    }
    const end = END.exec(text);
    if (!end) {
      open.lines.push(line);
      continue;
    }
    // `End Sub : LoadEM` : la suite de la ligne est hors de la routine.
    const at = end.index + end[0].length;
    open.lines.push(line.slice(0, at));
    if (line.slice(at).trim()) top.push(line.slice(at));
    routines.push(open);
    open = undefined;
  }
  // Routine jamais fermée : lecture incertaine, tout reste.
  if (open) top.push(...open.lines);
  return { top, routines };
}

/** Tous les noms écrits, chaînes comprises (GetRef("X"), ExecuteGlobal "X"). */
function names(lines: readonly string[]): string[] {
  return lines.join('\n').toLowerCase().match(/[a-z_]\w*/g) ?? [];
}

/** Corps d'une routine ; sur la ligne d'en-tête, son propre nom ne l'appelle pas. */
function body(routine: Routine): string[] {
  const [first = '', ...rest] = routine.lines;
  return [first.replace(HEADER, ''), ...rest];
}

/**
 * Routines atteintes depuis le code hors routine et depuis les événements (un nom avec "_" :
 * VPX les appelle sans que le script les nomme).
 */
function reachable(top: readonly string[], routines: readonly Routine[], bodies: (r: Routine) => string[]): Set<Routine> {
  const byName = new Map<string, Routine[]>();
  for (const r of routines) byName.set(r.name, [...(byName.get(r.name) ?? []), r]);
  const live = new Set<Routine>();
  const queue = [...names(top), ...routines.filter((r) => r.name.includes('_')).map((r) => r.name)];
  const seen = new Set<string>();
  while (queue.length) {
    const name = queue.pop()!;
    if (seen.has(name)) continue;
    seen.add(name);
    for (const r of byName.get(name) ?? []) {
      live.add(r);
      for (const next of names(bodies(r))) queue.push(next);
    }
  }
  return live;
}

/**
 * Types de contrôleur demandés à LoadController ("em", "vpm"…) ; undefined si un appel ne les
 * écrit pas en toutes lettres.
 */
function requestedTypes(lines: readonly string[]): Set<string> | undefined {
  const types = new Set<string>();
  for (const line of lines) {
    for (const statement of statements(line)) {
      for (const m of statement.matchAll(/\bloadcontroller\b/gi)) {
        const arg = /^\s*\(?\s*"([^"]*)"\s*\)?/.exec(statement.slice(m.index! + m[0].length));
        if (!arg) return undefined;
        types.add(arg[1]!.toLowerCase());
      }
    }
  }
  return types;
}

/**
 * Corps de LoadController sans le chargement de PinMAME (LoadVPinMAME ou création directe) placé sous un `If TableType = "…" Then`
 * dont aucun type n'est demandé. Les branches Else et les conditions d'une autre forme restent.
 */
function withoutUnaskedBranches(routine: Routine, asked: ReadonlySet<string>): string[] {
  const [head = ''] = routine.lines;
  const param = /\bloadcontroller\s*\(\s*(?:by(?:val|ref)\s+)?([A-Za-z_]\w*)/i.exec(head)?.[1];
  if (!param) return body(routine);
  const test = `${param}\\s*=\\s*"[^"]*"`;
  const condition = new RegExp(`^\\s*(?:else)?if\\s+(${test}(?:\\s+or\\s+${test})*)\\s+then\\s*$`, 'i');
  const never = (line: string) => {
    const found = condition.exec(line.replace(/\s+$/, ''));
    return Boolean(found && ![...found[1]!.matchAll(/"([^"]*)"/g)].some((v) => asked.has(v[1]!.toLowerCase())));
  };
  /** Un élément par If ouvert : true si sa branche courante n'est jamais prise. */
  const blocks: boolean[] = [];
  return body(routine).map((line) => {
    const text = bare(line);
    if (/^\s*end\s+if\b/i.test(text)) blocks.pop();
    else if (/^\s*elseif\b/i.test(text)) blocks[blocks.length - 1] = never(line);
    else if (/^\s*else\b/i.test(text)) blocks[blocks.length - 1] = false;
    else if (/^\s*if\b.*\bthen\s*$/i.test(text)) blocks.push(never(line));
    return blocks.includes(true) ? line.replace(/\bloadvpinmame\b|VPinMAME\.Controller/gi, '') : line;
  });
}

/**
 * Le code du script (scriptCode) privé de ce qu'il n'exécute jamais : les Sub et Function que rien
 * n'atteint, et le chargement de PinMAME réservé à un type que LoadController ne reçoit pas.
 */
export function executedCode(code: string): string {
  const { top, routines } = split(code);
  const first = reachable(top, routines, body);
  const asked = requestedTypes([...top, ...[...first].filter((r) => r.name !== 'loadcontroller').flatMap(body)]);
  const bodies = (r: Routine) => (asked?.size && r.name === 'loadcontroller' ? withoutUnaskedBranches(r, asked) : body(r));
  const live = reachable(top, routines, bodies);
  const kept = routines.filter((r) => live.has(r)).flatMap((r) => [r.lines[0]!, ...bodies(r).slice(1)]);
  return [...top, ...kept].join('\n');
}
