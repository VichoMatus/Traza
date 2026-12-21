"use client";

import { useLayoutEffect, useRef } from "react";
import { useGraph } from "@/components/graph2d/GraphView";
import { formatNumber } from "@/lib/math/format";
import {
  amplitudeMark,
  evaluateSinusoid,
  flatValue,
  formatAngle,
  formatPeriod,
  period,
  type AngleUnit,
  type Sinusoid,
} from "@/lib/math/sinusoidal";
import type { Motion } from "./motion";
import { placeLabels, type Box, type Label } from "./placeLabels";
import type { Mark } from "./state";

export const COLORS = {
  amplitude: "var(--serie-2)",
  period: "var(--serie-4)",
  phase: "var(--serie-5)",
  midline: "var(--serie-3)",
  original: "var(--tinta-suave)",
} as const;

type Pixel = [number, number];

/** Flecha recta; `both` pone punta en los dos extremos. */
function Arrow({ from, to, color, both }: { from: Pixel; to: Pixel; color: string; both?: boolean }) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (length < 1) return null;
  const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const size = Math.min(9, length / (both ? 2 : 1));
  const head = ([x, y]: Pixel, k: number) => {
    const [bx, by] = [x - ux * size * k, y - uy * size * k];
    const side = size * 0.55;
    return `M${x} ${y}L${bx - uy * side} ${by + ux * side}L${bx + uy * side} ${by - ux * side}Z`;
  };
  return (
    <g>
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={2.5} />
      <path d={head(to, 1) + (both ? head(from, -1) : "")} style={{ fill: color, stroke: "none" }} />
    </g>
  );
}

function Guide({ x, from, to, color }: { x: number; from: number; to: number; color: string }) {
  return (
    <line x1={x} x2={x} y1={from} y2={to} stroke={color} strokeWidth={1.5} strokeDasharray="2 4" />
  );
}

/** Amplitud, período, desfase y línea media dibujados sobre la onda, con sus etiquetas. */
export function WaveMarks({
  wave,
  unit,
  show,
}: {
  wave: Sinusoid;
  unit: AngleUnit;
  show: Record<Mark, boolean>;
}) {
  const { view, width, height, toPixels } = useGraph();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const [left, top] = toPixels(view.x[0], view.y[1]);
  const right = left + width;
  const bottom = top + height;
  const { a, b, c, d } = wave;
  const flat = flatValue(wave);
  const length = flat === null ? (period(b) ?? 0) : 0;
  const peak = amplitudeMark(wave);

  const [startX, startY] = toPixels(c, evaluateSinusoid(wave, c));
  const [endX] = toPixels(c + length, 0);
  const [zeroX, zeroY] = toPixels(0, 0);
  const [, middleY] = toPixels(0, d);
  const [, crestY] = toPixels(0, d + Math.abs(a));
  const [, troughY] = toPixels(0, d - Math.abs(a));
  const [peakX, peakY] = peak ? toPixels(...peak) : [0, 0];
  const peakUp = peakY < middleY;

  // Filas libres: el período va sobre la onda y el desfase, debajo.
  const h = rem * 1.3;
  const row = rem * 0.95;
  const extraUp = peak && show.amplitude && peakUp ? h : 0;
  const extraDown = peak && show.amplitude && !peakUp ? h : 0;
  const periodY = Math.max(top + h / 2 + 2, crestY - row - extraUp);
  let phaseRow = troughY + row + extraDown;
  // Que la flecha no tache los números del eje x.
  if (phaseRow > zeroY - 4 && phaseRow < zeroY + rem * 1.5) phaseRow = zeroY + rem * 1.9;
  const phaseY = Math.min(bottom - h / 2 - 2, phaseRow);

  const hasWave = flat === null;
  const labels: (Label & { text: string; color: string })[] = [];
  const add = (id: string, text: string, color: string, spots: Pixel[]) =>
    labels.push({ id, text, color, h, w: text.length * rem * 0.48 + rem * 0.5, spots });

  if (hasWave && show.period) {
    const text = `Período ${formatPeriod(b, unit)}`;
    const w = text.length * rem * 0.5 + rem;
    const middle = (startX + endX) / 2;
    const fits = endX - startX > w + rem * 2;
    add("period", text, COLORS.period, [
      ...(fits ? [[middle, periodY] as Pixel] : []),
      [endX + w / 2, periodY],
      [startX - w / 2, periodY],
      [middle, periodY - h],
    ]);
  }
  if (hasWave && show.phase) {
    const text = `Desfase ${formatAngle(c, unit)}`;
    const w = text.length * rem * 0.5 + rem;
    const [low, high] = [Math.min(zeroX, startX), Math.max(zeroX, startX)];
    add("phase", text, COLORS.phase, [
      [high + w / 2, phaseY],
      [low - w / 2, phaseY],
      [(low + high) / 2, phaseY + h],
      [high + w / 2, phaseY + h],
      [low - w / 2, phaseY + h],
    ]);
  }
  if (peak && show.amplitude) {
    const y = peakY + (peakUp ? -1 : 1) * row * 0.95;
    const text = `Amplitud ${formatNumber(Math.abs(a))}`;
    const w = text.length * rem * 0.5 + rem;
    add("amplitude", text, COLORS.amplitude, [
      [peakX, y],
      [peakX + w / 2, y],
      [peakX - w / 2, y],
      // Sin espacio en la punta: al lado de la flecha.
      [peakX + w / 2 + 4, (peakY + middleY) / 2],
      [peakX - w / 2 - 4, (peakY + middleY) / 2],
    ]);
  }
  if (flat !== null || show.midline) {
    const level = toPixels(0, flat ?? d)[1];
    const text = flat === null ? `Línea media y = ${formatNumber(d)}` : `Recta y = ${formatNumber(flat)}`;
    const color = flat === null ? COLORS.midline : "var(--serie-1)";
    const spots: Pixel[] = [];
    for (let x = right - rem * 4.5; x > left + rem * 4; x -= rem * 1.5) {
      spots.push([x, level - rem * 0.9], [x, level + rem * 0.9]);
    }
    // Si está muy apretado, una o dos filas más lejos.
    const far = [1, 2].flatMap((k) =>
      spots.map(([x, y]): Pixel => [x, y + Math.sign(y - level) * h * k]),
    );
    add("midline", text, color, [...spots, ...far]);
  }
  if (show.original) {
    const spots: Pixel[] = [];
    const first = wave.fn === "sen" ? Math.PI / 2 : 0;
    for (let k = -2; k <= 14; k++) {
      const [x, y] = toPixels(first + k * Math.PI, k % 2 === 0 ? 1 : -1);
      if (x > left + rem * 2 && x < right - rem * 2) spots.push([x, y + (k % 2 === 0 ? -1 : 1) * rem * 0.95]);
    }
    spots.push(...spots.map(([x, y]): Pixel => [x, y + Math.sign(y - zeroY) * h]));
    add("original", "Original", COLORS.original, spots);
  }

  // Lo que conviene no tapar: la curva, las flechas y los números de los ejes.
  const points: Pixel[] = [];
  const across = view.x[1] - view.x[0];
  for (let px = 0; px <= width; px += 3) {
    const x = view.x[0] + (px / width) * across;
    points.push(toPixels(x, evaluateSinusoid(wave, x)));
  }
  if (peak && show.amplitude) {
    for (let y = Math.min(peakY, middleY); y < Math.max(peakY, middleY); y += 3) points.push([peakX, y]);
  }
  if (hasWave && show.phase) {
    for (let x = Math.min(zeroX, startX); x < Math.max(zeroX, startX); x += 3) points.push([x, phaseY]);
    for (let y = Math.min(startY, phaseY); y < phaseY; y += 3) points.push([startX, y]);
  }
  if (hasWave && show.period) {
    for (let y = periodY; y < startY; y += 3) points.push([startX, y], [endX, y]);
  }
  const soft: Box[] = [
    { x: left, y: zeroY, w: width, h: rem * 1.4 },
    { x: zeroX - rem * 1.8, y: top, w: rem * 1.8, h: height },
  ];
  const bounds = { x: left + 3, y: top + 2, w: width - 6, h: height - 4 };
  const placed = placeLabels(labels, bounds, points, soft);

  return (
    <g aria-hidden style={{ pointerEvents: "none" }}>
      {hasWave && show.midline && (
        <line
          x1={left}
          x2={right}
          y1={middleY}
          y2={middleY}
          stroke={COLORS.midline}
          strokeWidth={2}
          strokeDasharray="12 5"
        />
      )}
      {hasWave && show.period && (
        <>
          <Guide x={startX} from={periodY} to={startY} color={COLORS.period} />
          <Guide x={endX} from={periodY} to={startY} color={COLORS.period} />
          <Arrow from={[startX, periodY]} to={[endX, periodY]} color={COLORS.period} both />
        </>
      )}
      {hasWave && show.phase && (
        <>
          <Guide x={startX} from={startY} to={phaseY} color={COLORS.phase} />
          <Arrow from={[zeroX, phaseY]} to={[startX, phaseY]} color={COLORS.phase} />
          <circle
            cx={startX}
            cy={startY}
            r={6}
            style={{ fill: "var(--hoja)", stroke: COLORS.phase, strokeWidth: 3 }}
          />
        </>
      )}
      {peak && show.amplitude && (
        <Arrow from={[peakX, middleY]} to={[peakX, peakY]} color={COLORS.amplitude} both />
      )}
      {labels.map(({ id, text, color }) => {
        const box = placed.get(id);
        if (!box) return null;
        return (
          <g key={id}>
            <rect
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              rx={4}
              style={{ fill: "var(--hoja)", opacity: 0.88 }}
            />
            <text
              x={box.x + box.w / 2}
              y={box.y + box.h / 2}
              dy="0.34em"
              textAnchor="middle"
              style={{ fill: color, fontSize: "0.9375rem", fontWeight: 700 }}
            >
              {text}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Punto que recorre la curva. Se mueve sin volver a renderizar React. */
export function MovingPoint({ wave, motion }: { wave: Sinusoid; motion: Motion }) {
  const { view, toPixels } = useGraph();
  const link = useRef<SVGLineElement>(null);
  const leg = useRef<SVGLineElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const left = toPixels(view.x[0], 0)[0];

  useLayoutEffect(() => {
    const draw = () => {
      const x = motion.get();
      const [px, py] = toPixels(x, evaluateSinusoid(wave, x));
      setAttributes(link.current, { x1: left, x2: px, y1: py, y2: py });
      setAttributes(leg.current, { x1: px, x2: px, y1: toPixels(0, wave.d)[1], y2: py });
      setAttributes(dot.current, { cx: px, cy: py });
    };
    draw();
    return motion.subscribe(draw);
  }, [wave, motion, toPixels, left]);

  return (
    <g aria-hidden style={{ pointerEvents: "none" }}>
      <line
        ref={link}
        className="hidden @min-[76rem]:block"
        stroke="var(--tinta)"
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
      <line ref={leg} stroke="var(--serie-6)" strokeWidth={4} />
      <circle ref={dot} r={8} style={{ fill: "var(--tinta)", stroke: "var(--hoja)", strokeWidth: 3 }} />
    </g>
  );
}

export function setAttributes(element: Element | null, values: Record<string, number | string>) {
  for (const [name, value] of Object.entries(values)) element?.setAttribute(name, String(value));
}
