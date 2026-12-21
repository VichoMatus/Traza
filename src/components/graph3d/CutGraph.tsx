"use client";

import { useMemo } from "react";
import { Trace } from "@/components/graph2d/Curve";
import { GraphView, useGraph } from "@/components/graph2d/GraphView";
import { formatNumber } from "@/lib/math/format";
import type { Point } from "@/lib/math/sample";
import type { Box, CutAxis } from "@/lib/math/surface";
import type { View } from "@/lib/math/view";
import type { Level } from "./Graph3D";

const NAMES = { x: ["y", "z"], y: ["x", "z"], z: ["x", "y"] } as const;

/** El corte visto de frente. */
export function CutGraph({
  axis,
  k,
  box,
  cut,
  levels,
}: {
  axis: CutAxis;
  k: number;
  box: Box;
  cut: Point[][];
  levels: Level[] | null;
}) {
  const [across, up] = NAMES[axis];
  const view = useMemo<View>(() => {
    const pad = ([a, b]: [number, number]): [number, number] => {
      const margin = (b - a) * 0.06;
      return [a - margin, b + margin];
    };
    return { x: pad(box[across]), y: pad(box[up]) };
  }, [box, across, up]);

  return (
    <GraphView
      label={`Corte de la superficie con el plano ${axis} = ${formatNumber(k)}, en los ejes ${across} y ${up}`}
      view={view}
      equal={axis === "z"}
      xName={across}
      yName={up}
      className="h-[30dvh] min-h-52 lg:h-[34dvh]"
    >
      {axis === "z" && levels && <Levels levels={levels} />}
      <Trace segments={cut} color="var(--serie-2)" weight={1.2} />
    </GraphView>
  );
}

/** Curvas de nivel finas, cada una con su altura. */
function Levels({ levels }: { levels: Level[] }) {
  const { toPixels } = useGraph();
  return (
    <>
      {levels.map(({ z, segments }) => (
        <Trace key={z} segments={segments} color="var(--tinta-suave)" weight={0.5} />
      ))}
      {levels.map(({ z, segments }) => {
        const longest = segments.reduce<Point[]>(
          (best, segment) => (segment.length > best.length ? segment : best),
          [],
        );
        // Lejos de los ejes, para no tapar sus números.
        const distance = ([px, py]: Point) => Math.min(Math.abs(px), Math.abs(py));
        const point = longest.reduce<Point | undefined>(
          (best, next) => (best && distance(best) >= distance(next) ? best : next),
          undefined,
        );
        if (!point) return null;
        const [x, y] = toPixels(...point);
        return (
          <text
            key={z}
            x={x}
            y={y}
            dy="0.32em"
            textAnchor="middle"
            className="mafs-shadow"
            style={{ fontSize: "0.8125rem", fill: "var(--tinta)" }}
          >
            {formatNumber(z)}
          </text>
        );
      })}
    </>
  );
}
