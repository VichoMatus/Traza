"use client";

import { useMemo } from "react";
import { useGraph } from "@/components/graph2d/GraphView";
import { describePoint, placeLabels, type FunctionName, type NamedCurve } from "@/lib/math/plotter";

export interface PlotCurve extends NamedCurve {
  color: string;
  /** Última versión válida de una función a medio escribir. */
  faded: boolean;
}

const rootFontSize = () =>
  parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** Nombre de cada función junto a su curva. */
export function CurveNames({ curves }: { curves: readonly PlotCurve[] }) {
  const { view, width, height, toPixels } = useGraph();
  const rem = rootFontSize();
  const labels = useMemo(
    () => placeLabels(curves, view, width, height, rem),
    [curves, view, width, height, rem],
  );
  const [left, top] = toPixels(view.x[0], view.y[1]);
  return (
    <g aria-hidden style={{ pointerEvents: "none" }}>
      {labels.map((label) => {
        const curve = curves.find(({ name }) => name === label.name);
        return (
          <text
            key={label.name}
            x={left + label.left}
            y={top + label.top}
            dy="0.32em"
            textAnchor="middle"
            className="mafs-shadow"
            opacity={curve?.faded ? 0.5 : 1}
            style={{ fontSize: "1.375rem", fontWeight: 700, fill: curve?.color }}
          >
            {label.name}
          </text>
        );
      })}
    </g>
  );
}

/** Punto elegido, con sus coordenadas siempre dentro del gráfico. */
export function PointMark({
  x,
  y,
  name,
  color,
}: {
  x: number;
  y: number;
  name: FunctionName;
  color: string;
}) {
  const { view, width, height, toPixels } = useGraph();
  if (x < view.x[0] || x > view.x[1] || y < view.y[0] || y > view.y[1]) return null;
  const rem = rootFontSize();
  const units: [number, number] = [
    (view.x[1] - view.x[0]) / width,
    (view.y[1] - view.y[0]) / height,
  ];
  const text = describePoint(name, x, y, units);
  const [px, py] = toPixels(x, y);
  const [left, top] = toPixels(view.x[0], view.y[1]);
  const boxWidth = Math.min(width - rem * 0.5, (text.length * 0.56 + 1) * rem);
  const boxHeight = rem * 2;
  const margin = rem * 0.25;
  const boxLeft = Math.min(
    left + width - boxWidth - margin,
    Math.max(left + margin, px - boxWidth / 2),
  );
  const above = py - boxHeight - rem * 0.8;
  const boxTop = above >= top + margin ? above : py + rem * 0.8;
  return (
    <g aria-hidden style={{ pointerEvents: "none" }}>
      <circle
        cx={px}
        cy={py}
        style={{ r: "0.45rem", fill: color, stroke: "var(--hoja)", strokeWidth: "0.15rem" }}
      />
      <rect
        x={boxLeft}
        y={boxTop}
        width={boxWidth}
        height={boxHeight}
        rx={rem * 0.4}
        style={{ fill: "var(--hoja)", stroke: color, strokeWidth: 1.5 }}
      />
      <text
        x={boxLeft + boxWidth / 2}
        y={boxTop + boxHeight / 2}
        dy="0.34em"
        textAnchor="middle"
        style={{ fontSize: "1rem", fontWeight: 700, fill: "var(--tinta)" }}
      >
        {text}
      </text>
    </g>
  );
}
