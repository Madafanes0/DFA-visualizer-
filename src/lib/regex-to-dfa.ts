import { buildOptimizedDfaFromNfa, type AlphabetCompletionMode } from "./dfa";
import { buildNfaFromRegex } from "./nfa";
import { parseRegex } from "./regex-ast";

export type { AlphabetCompletionMode };

export function regexToDfa(
  source: string,
  options?: { alphabetCompletion?: AlphabetCompletionMode },
) {
  const ast = parseRegex(source);
  const nfa = buildNfaFromRegex(ast);
  const dfa = buildOptimizedDfaFromNfa(nfa, {
    alphabetCompletion: options?.alphabetCompletion ?? "ascii-printable",
  });
  return { ast, nfa, dfa };
}
