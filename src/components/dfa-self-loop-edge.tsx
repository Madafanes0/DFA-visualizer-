"use client";

import { BaseEdge, EdgeLabelRenderer, type EdgeProps } from "@xyflow/react";

/**
 * Arco claro por encima del nodo (los handles `self-loop-*` quedan en la parte superior).
 * Evita el trazo degenerado de `smoothstep` cuando origen y destino son el mismo estado.
 */
export function DfaSelfLoopEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  style,
  label,
  labelStyle,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
}: EdgeProps) {
  const edgeId = id ?? "dfa-self-loop";
  const lift = 64;
  const c1x = sourceX;
  const c1y = sourceY - lift;
  const c2x = targetX;
  const c2y = targetY - lift;
  const path = `M ${sourceX},${sourceY} C ${c1x},${c1y} ${c2x},${c2y} ${targetX},${targetY}`;

  const labelX = (sourceX + targetX) / 2;
  const labelY = Math.min(sourceY, targetY) - lift * 0.72;

  const bg = labelBgStyle && typeof labelBgStyle === "object" && "fill" in labelBgStyle ? String(labelBgStyle.fill) : "#fff7ed";

  return (
    <>
      <BaseEdge id={edgeId} path={path} markerEnd={markerEnd} style={style} interactionWidth={18} />
      {label != null && label !== "" ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -100%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
              maxWidth: 300,
              textAlign: "center",
              lineHeight: 1.25,
              fontWeight: 600,
              fontSize: 12,
              color: "#0f172a",
              background: bg,
              padding: `${labelBgPadding?.[0] ?? 4}px ${labelBgPadding?.[1] ?? 6}px`,
              borderRadius: labelBgBorderRadius ?? 4,
              boxShadow: "0 1px 2px rgb(0 0 0 / 0.06)",
              ...(typeof labelStyle === "object" && labelStyle ? labelStyle : {}),
            }}
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}
