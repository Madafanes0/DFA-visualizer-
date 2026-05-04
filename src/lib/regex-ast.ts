export type RegexNode =
  | { type: "char"; value: string }
  | { type: "class"; chars: string[] }
  | { type: "epsilon" }
  | { type: "concat"; left: RegexNode; right: RegexNode }
  | { type: "alt"; left: RegexNode; right: RegexNode }
  | { type: "star"; child: RegexNode }
  | { type: "plus"; child: RegexNode }
  | { type: "optional"; child: RegexNode };

type Token =
  | { kind: "char"; value: string }
  | { kind: "op"; value: "|" | "*" | "+" | "?" | "(" | ")" };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "\\") {
      if (i + 1 >= input.length) {
        throw new Error("Expresión termina con barra invertida sin carácter escapado");
      }
      tokens.push({ kind: "char", value: input[++i] });
      continue;
    }
    if (ch === "|" || ch === "*" || ch === "+" || ch === "?" || ch === "(" || ch === ")") {
      tokens.push({ kind: "op", value: ch });
      continue;
    }
    if (ch === undefined) break;
    tokens.push({ kind: "char", value: ch });
  }
  return tokens;
}

function codeUnitRangeInclusive(lo: string, hi: string): string[] {
  if (lo.length !== 1 || hi.length !== 1) {
    throw new Error("Los rangos en clase de caracteres deben ser de un solo código UTF-16");
  }
  const a = lo.charCodeAt(0);
  const b = hi.charCodeAt(0);
  if (a > b) throw new Error(`Rango inválido en clase de caracteres: ${lo}-${hi}`);
  const out: string[] = [];
  for (let c = a; c <= b; c++) out.push(String.fromCharCode(c));
  return out;
}

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  parse(): RegexNode {
    if (this.tokens.length === 0) return { type: "epsilon" };
    const e = this.parseExpr();
    if (this.pos < this.tokens.length) {
      throw new Error(`Token inesperado en posición ${this.pos + 1}`);
    }
    return e;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private peekAt(offset: number): Token | undefined {
    return this.tokens[this.pos + offset];
  }

  private consume(): Token {
    const t = this.tokens[this.pos++];
    if (!t) throw new Error("Fin de entrada inesperado");
    return t;
  }

  private parseExpr(): RegexNode {
    let left = this.parseTerm();
    while (this.peek()?.kind === "op" && this.peek()?.value === "|") {
      this.consume();
      left = { type: "alt", left, right: this.parseTerm() };
    }
    return left;
  }

  private parseTerm(): RegexNode {
    const factors: RegexNode[] = [];
    while (this.canStartFactor()) {
      factors.push(this.parseFactor());
    }
    if (factors.length === 0) return { type: "epsilon" };
    let acc = factors[0]!;
    for (let i = 1; i < factors.length; i++) {
      acc = { type: "concat", left: acc, right: factors[i]! };
    }
    return acc;
  }

  private canStartFactor(): boolean {
    const t = this.peek();
    if (!t) return false;
    if (t.kind === "op") {
      if (t.value === "(") return true;
      if (t.value === "|" || t.value === ")" || t.value === "*" || t.value === "+" || t.value === "?")
        return false;
    }
    return t.kind === "char";
  }

  private parseFactor(): RegexNode {
    let node = this.parsePrimary();
    const t = this.peek();
    if (t?.kind === "op") {
      if (t.value === "*") {
        this.consume();
        return { type: "star", child: node };
      }
      if (t.value === "+") {
        this.consume();
        return { type: "plus", child: node };
      }
      if (t.value === "?") {
        this.consume();
        return { type: "optional", child: node };
      }
    }
    return node;
  }

  /** En clase `[...]` estos metacaracteres van tokenizados como `op` pero son literales. */
  private readClassChar(): string {
    const t = this.peek();
    if (!t) throw new Error("Clase de caracteres sin cierre ']'");
    if (t.kind === "char" && t.value === "\\") {
      this.consume();
      const n = this.consume();
      if (n.kind === "op") return n.value;
      if (n.kind !== "char") throw new Error("Escape incompleto en clase de caracteres");
      return n.value;
    }
    if (t.kind === "op" && (t.value === "|" || t.value === "*" || t.value === "+" || t.value === "?" || t.value === "(" || t.value === ")")) {
      this.consume();
      return t.value;
    }
    if (t.kind !== "char") throw new Error("Carácter inesperado en clase de caracteres");
    this.consume();
    return t.value;
  }

  private parseCharClass(): RegexNode {
    const chars = new Set<string>();
    while (true) {
      const t = this.peek();
      if (!t) throw new Error("Clase de caracteres sin cierre ']'");
      if (t.kind === "char" && t.value === "]") {
        this.consume();
        break;
      }
      const c1 = this.readClassChar();
      const dash = this.peek();
      const afterDash = this.peekAt(1);
      const closesClass = (tok: Token | undefined) => tok?.kind === "char" && tok.value === "]";
      const isRange =
        dash?.kind === "char" &&
        dash.value === "-" &&
        afterDash &&
        !closesClass(afterDash);
      if (isRange) {
        this.consume();
        const c2 = this.readClassChar();
        for (const c of codeUnitRangeInclusive(c1, c2)) chars.add(c);
      } else {
        chars.add(c1);
      }
    }
    if (chars.size === 0) {
      throw new Error("Clase de caracteres vacía no permitida");
    }
    return { type: "class", chars: [...chars].sort((a, b) => a.localeCompare(b)) };
  }

  private parsePrimary(): RegexNode {
    const t = this.peek();
    if (!t) throw new Error("Se esperaba expresión");

    if (t.kind === "op" && t.value === "(") {
      this.consume();
      if (this.peek()?.kind === "op" && this.peek()?.value === ")") {
        this.consume();
        return { type: "epsilon" };
      }
      const inner = this.parseExpr();
      const close = this.consume();
      if (close.kind !== "op" || close.value !== ")") {
        throw new Error("Falta ')'");
      }
      return inner;
    }

    if (t.kind === "char" && t.value === "[") {
      this.consume();
      return this.parseCharClass();
    }

    const u = this.consume();
    if (u.kind === "char") return { type: "char", value: u.value };
    throw new Error("Se esperaba carácter, '(' o '['");
  }
}

export function parseRegex(source: string): RegexNode {
  const trimmed = source.trim();
  if (trimmed.length === 0) return { type: "epsilon" };
  const tokens = tokenize(trimmed);
  return new Parser(tokens).parse();
}
