import type { NFA } from "./nfa";

export interface DfaTransition {
  from: string;
  to: string;
  symbol: string;
}

export const DFA_TRAP_ID = "__trap__";

/** Cómo ampliar Σ antes de completar el AFD (transiciones faltantes → error). */
export type AlphabetCompletionMode = "regex-only" | "ascii-printable";

/** Carácter ASCII imprimible 0x20 (espacio) … 0x7E (~), típico en textos fuente. */
export function printableAsciiSymbols(): string[] {
  const out: string[] = [];
  for (let c = 0x20; c <= 0x7e; c++) out.push(String.fromCharCode(c));
  return out;
}

export interface DFA {
  /** Identificador estable por conjunto de estados del AFN (o clase tras minimizar) */
  stateIds: string[];
  startId: string;
  acceptIds: Set<string>;
  transitions: DfaTransition[];
  alphabet: string[];
  /** Estado de error léxico (trampa) si está presente y es alcanzable */
  trapId: string | null;
}

function keyOf(states: Iterable<number>): string {
  return [...states].sort((a, b) => a - b).join(",");
}

function epsilonClosure(nfa: NFA, states: Iterable<number>): Set<number> {
  const closure = new Set<number>();
  const stack = [...states];
  while (stack.length) {
    const q = stack.pop()!;
    if (closure.has(q)) continue;
    closure.add(q);
    for (const t of nfa.transitions) {
      if (t.from === q && t.symbol === null && !closure.has(t.to)) stack.push(t.to);
    }
  }
  return closure;
}

function move(nfa: NFA, states: Iterable<number>, symbol: string): Set<number> {
  const out = new Set<number>();
  for (const q of states) {
    for (const t of nfa.transitions) {
      if (t.from === q && t.symbol === symbol) out.add(t.to);
    }
  }
  return out;
}

function collectAlphabet(nfa: NFA): string[] {
  const set = new Set<string>();
  for (const t of nfa.transitions) {
    if (t.symbol !== null) set.add(t.symbol);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function nfaToDfa(nfa: NFA): DFA {
  const alphabet = collectAlphabet(nfa);
  const transitions: DfaTransition[] = [];
  const acceptIds = new Set<string>();

  const startClosure = epsilonClosure(nfa, [nfa.start]);
  const startKey = keyOf(startClosure);
  if (startClosure.has(nfa.accept)) acceptIds.add(startKey);

  const queue: Set<number>[] = [startClosure];
  const seen = new Map<string, Set<number>>([[startKey, startClosure]]);
  const stateIds: string[] = [startKey];

  let qi = 0;
  while (qi < queue.length) {
    const current = queue[qi++]!;
    const fromKey = keyOf(current);
    for (const sym of alphabet) {
      const stepped = move(nfa, current, sym);
      if (stepped.size === 0) continue;
      const next = epsilonClosure(nfa, stepped);
      const toKey = keyOf(next);
      transitions.push({ from: fromKey, to: toKey, symbol: sym });
      if (!seen.has(toKey)) {
        seen.set(toKey, next);
        stateIds.push(toKey);
        queue.push(next);
        if (next.has(nfa.accept)) acceptIds.add(toKey);
      }
    }
  }

  return {
    stateIds,
    startId: startKey,
    acceptIds,
    transitions,
    alphabet,
    trapId: null,
  };
}

/** Amplía Σ para modelar entradas “cualquier otro carácter” → trampa (léxico). */
export function mergeCompletionAlphabet(dfa: DFA, mode: AlphabetCompletionMode): DFA {
  if (mode === "regex-only") return dfa;
  const merged = [...new Set([...dfa.alphabet, ...printableAsciiSymbols()])].sort((a, b) =>
    a.localeCompare(b),
  );
  return { ...dfa, alphabet: merged };
}

function transitionMap(dfa: DFA): Map<string, Map<string, string>> {
  const m = new Map<string, Map<string, string>>();
  for (const t of dfa.transitions) {
    let row = m.get(t.from);
    if (!row) {
      row = new Map();
      m.set(t.from, row);
    }
    row.set(t.symbol, t.to);
  }
  return m;
}

/** Añade estado trampa y transiciones faltantes para obtener un AFD total. */
export function completeDfa(dfa: DFA): DFA {
  const { alphabet } = dfa;
  const delta = transitionMap(dfa);
  let needsTrap = false;
  outer: for (const s of dfa.stateIds) {
    const row = delta.get(s);
    for (const a of alphabet) {
      if (!row?.has(a)) {
        needsTrap = true;
        break outer;
      }
    }
  }
  if (!needsTrap) {
    return { ...dfa, trapId: null };
  }

  const trapId = DFA_TRAP_ID;
  const stateIds = [...dfa.stateIds];
  if (!stateIds.includes(trapId)) stateIds.push(trapId);

  const transitions = [...dfa.transitions];
  for (const s of [...dfa.stateIds]) {
    const row = delta.get(s) ?? new Map();
    for (const a of alphabet) {
      if (!row.has(a)) transitions.push({ from: s, to: trapId, symbol: a });
    }
  }
  for (const a of alphabet) {
    transitions.push({ from: trapId, to: trapId, symbol: a });
  }

  return {
    stateIds,
    startId: dfa.startId,
    acceptIds: new Set(dfa.acceptIds),
    transitions,
    alphabet: [...alphabet],
    trapId,
  };
}

export function removeUnreachableStates(dfa: DFA): DFA {
  const reachable = new Set<string>();
  const queue: string[] = [dfa.startId];
  reachable.add(dfa.startId);
  while (queue.length) {
    const u = queue.shift()!;
    for (const t of dfa.transitions) {
      if (t.from === u && !reachable.has(t.to)) {
        reachable.add(t.to);
        queue.push(t.to);
      }
    }
  }

  const stateIds = dfa.stateIds.filter((s) => reachable.has(s));
  const transitions = dfa.transitions.filter((t) => reachable.has(t.from) && reachable.has(t.to));
  const acceptIds = new Set([...dfa.acceptIds].filter((s) => reachable.has(s)));
  const trapId = dfa.trapId && reachable.has(dfa.trapId) ? dfa.trapId : null;

  return {
    stateIds,
    startId: dfa.startId,
    acceptIds,
    transitions,
    alphabet: [...dfa.alphabet],
    trapId,
  };
}

function isMarked(marked: boolean[][], i: number, j: number): boolean {
  if (i === j) return false;
  const a = Math.min(i, j);
  const b = Math.max(i, j);
  return marked[a][b];
}

class DSU {
  readonly parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(i: number): number {
    if (this.parent[i] !== i) this.parent[i] = this.find(this.parent[i]);
    return this.parent[i];
  }
  union(i: number, j: number): void {
    const ri = this.find(i);
    const rj = this.find(j);
    if (ri !== rj) this.parent[ri] = rj;
  }
}

/** Los ids de subconjunto usan comas; no se pueden volver a unir con ",". */
function canonicalId(members: string[]): string {
  return [...members].sort((a, b) => a.localeCompare(b)).join("||");
}

/** Minimización por refinamiento de pares (AFD total). */
export function minimizeDfa(dfa: DFA): DFA {
  const states = [...dfa.stateIds];
  const n = states.length;
  if (n === 0) {
    return { ...dfa, stateIds: [], acceptIds: new Set(), transitions: [], trapId: null };
  }

  const idx = new Map(states.map((s, i) => [s, i]));
  const symIdx = new Map(dfa.alphabet.map((s, i) => [s, i]));
  const m = dfa.alphabet.length;
  const trans: number[][] = Array.from({ length: n }, () => Array(m).fill(-1));

  for (const t of dfa.transitions) {
    const i = idx.get(t.from);
    const j = symIdx.get(t.symbol);
    const k = idx.get(t.to);
    if (i === undefined || j === undefined || k === undefined) continue;
    trans[i][j] = k;
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (trans[i][j] === -1) {
        throw new Error("AFD incompleto: falta minimizar tras completar");
      }
    }
  }

  const marked: boolean[][] = Array.from({ length: n }, () => new Array(n).fill(false));
  const isAcc = (i: number) => dfa.acceptIds.has(states[i]!);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (isAcc(i) !== isAcc(j)) marked[i][j] = true;
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (marked[i][j]) continue;
        for (let k = 0; k < m; k++) {
          const ti = trans[i][k]!;
          const tj = trans[j][k]!;
          if (isMarked(marked, ti, tj)) {
            marked[i][j] = true;
            changed = true;
            break;
          }
        }
      }
    }
  }

  const dsu = new DSU(n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!marked[i][j]) dsu.union(i, j);
    }
  }

  const groups = new Map<number, string[]>();
  for (let i = 0; i < n; i++) {
    const r = dsu.find(i);
    const g = groups.get(r) ?? [];
    g.push(states[i]!);
    groups.set(r, g);
  }

  const newIds = [...groups.values()].map((members) => canonicalId(members));
  const oldToNew = new Map<string, string>();
  for (const members of groups.values()) {
    const nid = canonicalId(members);
    for (const o of members) oldToNew.set(o, nid);
  }

  const newStart = oldToNew.get(dfa.startId)!;
  const newAccepts = new Set<string>();
  for (const a of dfa.acceptIds) {
    const na = oldToNew.get(a);
    if (na) newAccepts.add(na);
  }
  const newTrap =
    dfa.trapId && oldToNew.has(dfa.trapId) ? (oldToNew.get(dfa.trapId) ?? null) : null;

  const edgeSeen = new Set<string>();
  const newTransitions: DfaTransition[] = [];
  for (const t of dfa.transitions) {
    const nf = oldToNew.get(t.from)!;
    const nt = oldToNew.get(t.to)!;
    const key = `${nf}\0${t.symbol}\0${nt}`;
    if (edgeSeen.has(key)) continue;
    edgeSeen.add(key);
    newTransitions.push({ from: nf, to: nt, symbol: t.symbol });
  }

  return {
    stateIds: newIds.sort((a, b) => a.localeCompare(b)),
    startId: newStart,
    acceptIds: newAccepts,
    transitions: newTransitions,
    alphabet: [...dfa.alphabet],
    trapId: newTrap,
  };
}

/** Subconjuntos → Σ opcionalmente ampliado → AFD total alcanzable → minimizado. */
export function buildOptimizedDfaFromNfa(
  nfa: NFA,
  options: { alphabetCompletion?: AlphabetCompletionMode } = {},
): DFA {
  const alphabetCompletion = options.alphabetCompletion ?? "ascii-printable";
  let d = nfaToDfa(nfa);
  d = mergeCompletionAlphabet(d, alphabetCompletion);
  d = completeDfa(d);
  d = removeUnreachableStates(d);
  d = minimizeDfa(d);
  return d;
}
