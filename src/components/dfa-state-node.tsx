"use client";

import { Handle, type NodeProps, Position } from "@xyflow/react";

/** Handles compartidos para aristas q→q (el * del identificador, bucles del error, etc.). */
function SelfLoopHandles() {
  return (
    <>
      <Handle
        id="self-loop-target"
        type="target"
        position={Position.Top}
        className="!h-3 !w-3 !border-0 !bg-transparent"
        style={{ left: "28%" }}
      />
      <Handle
        id="self-loop-source"
        type="source"
        position={Position.Top}
        className="!h-3 !w-3 !border-0 !bg-transparent"
        style={{ left: "72%" }}
      />
    </>
  );
}

export type DfaStateVariant = "initial" | "accept" | "initial-accept" | "trap" | "normal";

export interface DfaStateNodeData {
  label: string;
  variant: DfaStateVariant;
}

export function DfaStateNode({ data }: NodeProps) {
  const { label, variant } = data as unknown as DfaStateNodeData;

  const isAccept = variant === "accept" || variant === "initial-accept";
  const isInitial = variant === "initial" || variant === "initial-accept";
  const isTrap = variant === "trap";

  const innerBase =
    "flex min-w-[5.5rem] max-w-[11rem] flex-col items-center justify-center rounded-full px-3 py-2 text-center text-[13px] font-semibold leading-tight whitespace-pre-line";

  if (isTrap) {
    return (
      <>
        <SelfLoopHandles />
        <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-red-700 !bg-white" />
        <div className={`${innerBase} border-2 border-red-700 bg-red-50 text-red-950`}>{label}</div>
        <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-red-700 !bg-white" />
      </>
    );
  }

  if (isAccept) {
    const inner =
      isInitial
        ? `${innerBase} border-2 border-blue-600 bg-blue-50 text-blue-950`
        : `${innerBase} border-2 border-emerald-600 bg-emerald-50 text-emerald-950`;
    return (
      <>
        <SelfLoopHandles />
        <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-emerald-800 !bg-white" />
        <div className="rounded-full bg-white p-1.5 shadow-[0_0_0_2px_theme(colors.emerald.700)]">
          <div className={inner}>{label}</div>
        </div>
        <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-emerald-800 !bg-white" />
      </>
    );
  }

  if (isInitial) {
    return (
      <>
        <SelfLoopHandles />
        <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-blue-600 !bg-white" />
        <div className={`${innerBase} border-2 border-blue-600 bg-blue-50 text-blue-950`}>{label}</div>
        <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-blue-600 !bg-white" />
      </>
    );
  }

  return (
    <>
      <SelfLoopHandles />
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-slate-600 !bg-white" />
      <div className={`${innerBase} border-2 border-slate-700 bg-slate-50 text-slate-900`}>{label}</div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-slate-600 !bg-white" />
    </>
  );
}
