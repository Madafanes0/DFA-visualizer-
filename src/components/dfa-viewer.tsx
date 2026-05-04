"use client";

import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toPng } from "html-to-image";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { DfaSelfLoopEdge } from "@/components/dfa-self-loop-edge";
import type { DfaStateVariant } from "@/components/dfa-state-node";
import { DfaStateNode } from "@/components/dfa-state-node";
import type { DFA } from "@/lib/dfa";
import { formatMergedTransitionLabel, layoutStates, mergeTransitionLabels, orderStateIds } from "@/lib/dfa-layout";

const nodeTypes = { dfaState: DfaStateNode };
const edgeTypes = { dfaSelfLoop: DfaSelfLoopEdge };

interface DfaViewerProps {
  dfa: DFA;
}

function stateVariant(dfa: DFA, stateId: string): DfaStateVariant {
  const isStart = stateId === dfa.startId;
  const isAccept = dfa.acceptIds.has(stateId);
  const isTrap = dfa.trapId !== null && stateId === dfa.trapId;
  if (isTrap) return "trap";
  if (isStart && isAccept) return "initial-accept";
  if (isStart) return "initial";
  if (isAccept) return "accept";
  return "normal";
}

function formatStateLabel(dfa: DFA, stateId: string, index: number, variant: DfaStateVariant): string {
  if (variant === "trap") return `q${index}\n(error)`;
  return `q${index}`;
}

function buildFlowGraph(dfa: DFA): { nodes: Node[]; edges: Edge[] } {
  const ordered = orderStateIds(dfa);
  const positions = layoutStates(dfa, ordered);
  const posMap = new Map(positions.map((p) => [p.id, p]));

  const nodes: Node[] = ordered.map((stateId, i) => {
    const p = posMap.get(stateId) ?? { x: 0, y: 0 };
    const variant = stateVariant(dfa, stateId);
    return {
      id: stateId,
      type: "dfaState",
      position: { x: p.x, y: p.y },
      data: {
        label: formatStateLabel(dfa, stateId, i, variant),
        variant,
      },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    };
  });

  const merged = mergeTransitionLabels(dfa.transitions);
  let ei = 0;
  const edges: Edge[] = [];
  const labelChrome = {
    labelStyle: { fill: "#0f172a", fontWeight: 600, fontSize: 12 },
    labelBgStyle: { fill: "#fff7ed" },
    labelBgPadding: [4, 6] as [number, number],
    labelBgBorderRadius: 4,
  };

  for (const { from, to, symbols } of merged.values()) {
    const label = formatMergedTransitionLabel(dfa, from, to, symbols);
    const isSelf = from === to;
    edges.push({
      id: `e${ei++}`,
      source: from,
      target: to,
      label,
      ...labelChrome,
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color: "#334155" },
      style: { stroke: "#334155", strokeWidth: isSelf ? 2.5 : 2 },
      ...(isSelf
        ? {
            sourceHandle: "self-loop-source",
            targetHandle: "self-loop-target",
            type: "dfaSelfLoop" as const,
          }
        : {}),
    });
  }

  return { nodes, edges };
}

/** Firma estable para saber cuándo el AFD cambió de verdad (y resetear posiciones). */
function dfaSignature(dfa: DFA): string {
  const trans = [...dfa.transitions]
    .map((t) => `${t.from}\0${t.symbol}\0${t.to}`)
    .sort()
    .join(";");
  return [
    dfa.startId,
    dfa.trapId ?? "",
    [...dfa.acceptIds].sort().join(","),
    [...dfa.stateIds].sort().join(","),
    dfa.alphabet.join(""),
    trans,
  ].join("#");
}

export function DfaViewer({ dfa }: DfaViewerProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const sig = useMemo(() => dfaSignature(dfa), [dfa]);
  const prevSig = useRef<string | null>(null);

  const graph = useMemo(() => buildFlowGraph(dfa), [dfa]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(graph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(graph.edges);

  useLayoutEffect(() => {
    if (prevSig.current === sig) return;
    prevSig.current = sig;
    setNodes(graph.nodes);
    setEdges(graph.edges);
  }, [sig, graph, setNodes, setEdges]);

  const handleDownloadPng = useCallback(async () => {
    const el = wrapRef.current?.querySelector(".react-flow") as HTMLElement | null;
    if (!el) return;
    setIsExporting(true);
    try {
      const dataUrl = await toPng(el, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#f1f5f9",
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "dfa.png";
      a.click();
    } finally {
      setIsExporting(false);
    }
  }, []);

  return (
    <div ref={wrapRef} className="flex h-[min(70vh,560px)] w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-inner">
      <div className="flex flex-1 min-h-0">
        <ReactFlow
          key={sig}
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          selectNodesOnDrag={false}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#cbd5e1" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">Arrastra los estados con el ratón para separar aristas o etiquetas.</p>
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={isExporting}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow hover:bg-slate-800 disabled:opacity-50"
        >
          {isExporting ? "Generando…" : "Descargar imagen (PNG)"}
        </button>
      </div>
    </div>
  );
}
