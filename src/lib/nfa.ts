import type { RegexNode } from "./regex-ast";

export interface Transition {
  from: number;
  to: number;
  symbol: string | null;
}

export interface NFA {
  start: number;
  accept: number;
  transitions: Transition[];
}

class NFABuilder {
  nextId = 0;
  readonly transitions: Transition[] = [];

  newState(): number {
    return this.nextId++;
  }

  addEpsilon(from: number, to: number): void {
    this.transitions.push({ from, to, symbol: null });
  }

  addSymbol(from: number, to: number, symbol: string): void {
    this.transitions.push({ from, to, symbol });
  }
}

interface NFAFragment {
  start: number;
  accept: number;
  builder: NFABuilder;
}

function thompson(builder: NFABuilder, node: RegexNode): NFAFragment {
  switch (node.type) {
    case "epsilon": {
      const s = builder.newState();
      const a = builder.newState();
      builder.addEpsilon(s, a);
      return { start: s, accept: a, builder };
    }
    case "char": {
      const s = builder.newState();
      const a = builder.newState();
      builder.addSymbol(s, a, node.value);
      return { start: s, accept: a, builder };
    }
    case "class": {
      const s = builder.newState();
      const a = builder.newState();
      for (const c of node.chars) builder.addSymbol(s, a, c);
      return { start: s, accept: a, builder };
    }
    case "concat": {
      const left = thompson(builder, node.left);
      const right = thompson(builder, node.right);
      builder.addEpsilon(left.accept, right.start);
      return { start: left.start, accept: right.accept, builder };
    }
    case "alt": {
      const left = thompson(builder, node.left);
      const right = thompson(builder, node.right);
      const s = builder.newState();
      const a = builder.newState();
      builder.addEpsilon(s, left.start);
      builder.addEpsilon(s, right.start);
      builder.addEpsilon(left.accept, a);
      builder.addEpsilon(right.accept, a);
      return { start: s, accept: a, builder };
    }
    case "star": {
      const inner = thompson(builder, node.child);
      const s = builder.newState();
      const a = builder.newState();
      builder.addEpsilon(s, inner.start);
      builder.addEpsilon(s, a);
      builder.addEpsilon(inner.accept, inner.start);
      builder.addEpsilon(inner.accept, a);
      return { start: s, accept: a, builder };
    }
    case "plus": {
      const first = thompson(builder, node.child);
      const second = thompson(builder, node.child);
      const star = thompsonStarFragment(builder, second);
      builder.addEpsilon(first.accept, star.start);
      return { start: first.start, accept: star.accept, builder };
    }
    case "optional": {
      const inner = thompson(builder, node.child);
      const s = builder.newState();
      const a = builder.newState();
      builder.addEpsilon(s, inner.start);
      builder.addEpsilon(s, a);
      builder.addEpsilon(inner.accept, a);
      return { start: s, accept: a, builder };
    }
    default: {
      const _exhaustive: never = node;
      return _exhaustive;
    }
  }
}

function thompsonStarFragment(builder: NFABuilder, inner: NFAFragment): NFAFragment {
  const s = builder.newState();
  const a = builder.newState();
  builder.addEpsilon(s, inner.start);
  builder.addEpsilon(s, a);
  builder.addEpsilon(inner.accept, inner.start);
  builder.addEpsilon(inner.accept, a);
  return { start: s, accept: a, builder };
}

export function buildNfaFromRegex(node: RegexNode): NFA {
  const builder = new NFABuilder();
  const frag = thompson(builder, node);
  return {
    start: frag.start,
    accept: frag.accept,
    transitions: builder.transitions,
  };
}
