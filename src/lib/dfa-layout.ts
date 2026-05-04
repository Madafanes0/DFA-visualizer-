import type { DFA, DfaTransition } from "./dfa";

export interface StateLayout {
  id: string;
  x: number;
  y: number;
}

/** Recorrido en anchura desde el estado inicial para orden y capas. */
export function orderStateIds(dfa: DFA): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const queue: string[] = [dfa.startId];
  seen.add(dfa.startId);
  while (queue.length) {
    const u = queue.shift()!;
    ordered.push(u);
    const outs = dfa.transitions.filter((t) => t.from === u);
    for (const t of outs) {
      if (!seen.has(t.to)) {
        seen.add(t.to);
        queue.push(t.to);
      }
    }
  }
  for (const id of dfa.stateIds) {
    if (!seen.has(id)) ordered.push(id);
  }
  return ordered;
}

/** Primera profundidad BFS desde el inicio (ciclos: conserva la primera visita). */
function bfsDepth(dfa: DFA, ordered: string[]): Map<string, number> {
  const depth = new Map<string, number>();
  depth.set(dfa.startId, 0);
  const queue: string[] = [dfa.startId];
  while (queue.length) {
    const u = queue.shift()!;
    const du = depth.get(u)!;
    for (const t of dfa.transitions) {
      if (t.from !== u) continue;
      if (!depth.has(t.to)) {
        depth.set(t.to, du + 1);
        queue.push(t.to);
      }
    }
  }
  for (const id of ordered) {
    if (!depth.has(id)) depth.set(id, 0);
  }
  return depth;
}

export function layoutStates(dfa: DFA, ordered: string[]): StateLayout[] {
  const depth = bfsDepth(dfa, ordered);
  const byLayer = new Map<number, string[]>();
  for (const id of ordered) {
    const layer = depth.get(id) ?? 0;
    const row = byLayer.get(layer) ?? [];
    row.push(id);
    byLayer.set(layer, row);
  }
  const xGap = 220;
  const yGap = 100;
  const layouts: StateLayout[] = [];
  const maxLayer = Math.max(0, ...byLayer.keys());
  for (let layer = 0; layer <= maxLayer; layer++) {
    const row = byLayer.get(layer) ?? [];
    const n = row.length;
    row.forEach((id, i) => {
      const yOffset = ((i - (n - 1) / 2) * yGap) / Math.max(1, n / 2);
      layouts.push({ id, x: layer * xGap, y: yOffset });
    });
  }
  return layouts;
}

export function mergeTransitionLabels(transitions: DfaTransition[]): Map<
  string,
  { from: string; to: string; symbols: string[] }
> {
  const map = new Map<string, { from: string; to: string; symbols: string[] }>();
  for (const t of transitions) {
    const key = `${t.from}\0${t.to}`;
    const cur = map.get(key);
    if (!cur) map.set(key, { from: t.from, to: t.to, symbols: [t.symbol] });
    else cur.symbols.push(t.symbol);
  }
  for (const v of map.values()) {
    v.symbols.sort((a, b) => a.localeCompare(b));
  }
  return map;
}

function formatOneSymbol(s: string): string {
  if (s === "\n") return "\\n";
  if (s === "\t") return "\\t";
  if (s === " ") return "␠";
  return s;
}

function symbolsToRangeParts(symbols: string[]): string[] {
  if (symbols.length === 0) return [];
  const codes = symbols.map((s) => s.charCodeAt(0)).sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < codes.length) {
    let j = i;
    while (j + 1 < codes.length && codes[j + 1] === codes[j]! + 1) j++;
    if (i === j) parts.push(formatOneSymbol(String.fromCharCode(codes[i]!)));
    else {
      parts.push(
        `${formatOneSymbol(String.fromCharCode(codes[i]!))}–${formatOneSymbol(String.fromCharCode(codes[j]!))}`,
      );
    }
    i = j + 1;
  }
  return parts;
}

/** Etiqueta compacta para aristas con muchos símbolos (rangos contiguos en código UTF-16). */
export function formatEdgeSymbols(symbols: string[]): string {
  const parts = symbolsToRangeParts(symbols);
  if (parts.length === 0) return "";
  if (parts.length > 5) return `${parts.slice(0, 4).join(", ")}… (+${parts.length - 4})`;
  return parts.join(", ");
}

/** Misma notación por rangos, sin truncar (p. ej. para Σ - {…}). */
export function formatEdgeSymbolsFull(symbols: string[]): string {
  const parts = symbolsToRangeParts(symbols);
  return parts.join(", ");
}

function setsEqualChars(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

/**
 * Si la arista va al error y son exactamente los símbolos Σ \\ L (L = salidas a no-error desde `from`),
 * muestra `Σ - {L en rangos}` en lugar de enumerar el complemento.
 */
export function formatMergedTransitionLabel(
  dfa: DFA,
  from: string,
  to: string,
  symbols: string[],
): string {
  if (!dfa.trapId || to !== dfa.trapId) {
    return formatEdgeSymbols(symbols);
  }

  const sigma = new Set(dfa.alphabet);
  const allowedNonTrap = new Set<string>();
  for (const t of dfa.transitions) {
    if (t.from === from && t.to !== dfa.trapId) allowedNonTrap.add(t.symbol);
  }

  const expectedToTrap = new Set([...sigma].filter((c) => !allowedNonTrap.has(c)));
  const trapSyms = new Set(symbols);

  if (!setsEqualChars(expectedToTrap, trapSyms)) {
    return formatEdgeSymbols(symbols);
  }

  if (allowedNonTrap.size === 0) {
    return "Σ";
  }

  const inner = formatEdgeSymbolsFull([...allowedNonTrap].sort((a, b) => a.localeCompare(b)));
  return `Σ - {${inner}}`;
}
