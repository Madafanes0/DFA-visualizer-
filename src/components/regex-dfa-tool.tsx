"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";

import type { DFA } from "@/lib/dfa";
import type { AlphabetCompletionMode } from "@/lib/regex-to-dfa";
import { regexToDfa } from "@/lib/regex-to-dfa";

const DfaViewer = dynamic(
  () => import("@/components/dfa-viewer").then((m) => m.DfaViewer),
  { ssr: false, loading: () => <div className="text-sm text-slate-500">Cargando visor…</div> },
);

const defaultPattern = "[A-Za-z_][A-Za-z0-9_]*";

export function RegexDfaTool() {
  const [input, setInput] = useState(defaultPattern);
  const [submitted, setSubmitted] = useState(defaultPattern);
  const [error, setError] = useState<string | null>(null);
  const [dfa, setDfa] = useState<DFA | null>(null);
  const [alphabetCompletion, setAlphabetCompletion] = useState<AlphabetCompletionMode>("ascii-printable");

  const run = useCallback(
    (raw: string, completion: AlphabetCompletionMode = alphabetCompletion) => {
      try {
        const { dfa: next } = regexToDfa(raw, { alphabetCompletion: completion });
        setError(null);
        setDfa(next);
        setSubmitted(raw);
      } catch (e) {
        setDfa(null);
        setError(e instanceof Error ? e.message : "Error al analizar la expresión");
      }
    },
    [alphabetCompletion],
  );

  const initialDfa = useMemo(() => {
    try {
      return regexToDfa(defaultPattern, { alphabetCompletion }).dfa;
    } catch {
      return null;
    }
  }, [alphabetCompletion]);

  const activeDfa = error ? null : (dfa ?? initialDfa);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Regex → DFA</h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Thompson (AFN-ε), subconjuntos, AFD <strong>completado</strong> y <strong>minimizado</strong>. Con Σ ampliado, todo
          carácter del alfabeto que no sigue la regex va al estado de <strong>error</strong> (típico en léxico). Soporta clases{" "}
          <code className="rounded bg-slate-100 px-1">[a-z]</code>, <code className="rounded bg-slate-100 px-1">[A-Z0-9_]</code>,{" "}
          <code className="rounded bg-slate-100 px-1">|</code>, <code className="rounded bg-slate-100 px-1">*</code>,{" "}
          <code className="rounded bg-slate-100 px-1">+</code>, <code className="rounded bg-slate-100 px-1">?</code>, paréntesis y{" "}
          <code className="rounded bg-slate-100 px-1">\</code>.
        </p>
      </header>

      <fieldset className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-sm text-slate-700">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Alfabeto Σ para completar el AFD</legend>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-6">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="sigma"
              checked={alphabetCompletion === "ascii-printable"}
              onChange={() => {
                setAlphabetCompletion("ascii-printable");
                run(submitted, "ascii-printable");
              }}
              className="accent-emerald-600"
            />
            <span>
              Regex ∪ ASCII imprimible (<code className="text-xs">0x20</code>–<code className="text-xs">0x7E</code>) —{" "}
              <span className="text-slate-600">recomendado para analizador léxico</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="sigma"
              checked={alphabetCompletion === "regex-only"}
              onChange={() => {
                setAlphabetCompletion("regex-only");
                run(submitted, "regex-only");
              }}
              className="accent-emerald-600"
            />
            <span>Solo símbolos que aparecen en la regex (Σ mínimo)</span>
          </label>
        </div>
      </fieldset>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-slate-700">
          Expresión regular
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") run(input);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 shadow-sm outline-none ring-slate-400 focus:border-slate-400 focus:ring-2"
            spellCheck={false}
            placeholder="[A-Za-z_][A-Za-z0-9_]*"
          />
        </label>
        <button
          type="button"
          onClick={() => run(input)}
          className="shrink-0 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-emerald-700"
        >
          Generar AFD
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      {activeDfa ? (
        <section className="space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-800">Autómata finito determinista</h2>
            <p className="max-w-full font-mono text-xs text-slate-500">
              {activeDfa.alphabet.length > 48 ? (
                <>
                  |Σ| = {activeDfa.alphabet.length}{" "}
                  <span className="text-slate-400">
                    ({alphabetCompletion === "ascii-printable" ? "regex ∪ ASCII imprimible" : "solo regex"})
                  </span>
                </>
              ) : (
                <>
                  Σ = {"{"}
                  {activeDfa.alphabet.join(", ")}
                  {"}"}
                </>
              )}
            </p>
          </div>
          <p className="text-xs text-slate-500">
            Patrón: <span className="font-mono text-slate-700">{submitted || input}</span>.{" "}
            <span className="text-blue-800">Azul</span> = inicial, doble anillo{" "}
            <span className="text-emerald-800">verde</span> = aceptación,{" "}
            <span className="text-red-800">rojo</span> = error (trampa).
          </p>
          <DfaViewer dfa={activeDfa} />
        </section>
      ) : null}
    </div>
  );
}
