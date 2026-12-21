"use client";

import { useMemo } from "react";
import { sampleFunction, type Point, type RealFunction } from "@/lib/math/sample";
import { useGraph } from "./GraphView";

interface Style {
  color?: string;
  /** Patrón de línea ("8 6"), para no depender solo del color. */
  dash?: string;
  /** Multiplica el grosor base (que crece en modo presentación). */
  weight?: number;
  opacity?: number;
}

/** Curva y = f(x), sin líneas falsas en asíntotas. Memoriza `f` con useMemo/useCallback. */
export function Curve({
  f,
  domain,
  ...style
}: Style & { f: RealFunction; domain?: [number, number] }) {
  const { view, width } = useGraph();
  const [x0, x1] = view.x;
  const [y0, y1] = view.y;
  const from = Math.max(x0, domain?.[0] ?? x0);
  const to = Math.min(x1, domain?.[1] ?? x1);
  const segments = useMemo(
    () =>
      from < to
        ? sampleFunction(f, [from, to], {
            yRange: [y0, y1],
            samples: Math.min(900, Math.max(200, Math.round(width / 2))),
          })
        : [],
    [f, from, to, y0, y1, width],
  );
  return <Trace segments={segments} {...style} />;
}

/** Dibuja tramos ya calculados (puntos en coordenadas matemáticas). */
export function Trace({
  segments,
  color = "var(--serie-1)",
  dash,
  weight = 1,
  opacity = 1,
}: Style & { segments: readonly Point[][] }) {
  const { toPixels } = useGraph();
  const d = segments
    .map((points) =>
      points
        .map(([x, y], i) => {
          const [px, py] = toPixels(x, y);
          return `${i === 0 ? "M" : "L"}${px.toFixed(2)} ${py.toFixed(2)}`;
        })
        .join(""),
    )
    .join("");
  return (
    <path
      d={d}
      style={{
        fill: "none",
        stroke: color,
        strokeWidth: `calc(var(--trazo) * ${weight}px)`,
        strokeDasharray: dash,
        strokeLinecap: dash ? "butt" : "round",
        strokeLinejoin: "round",
        opacity,
        pointerEvents: "none",
      }}
    />
  );
}
