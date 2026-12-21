"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { formatDegrees, formatNumber } from "@/lib/math/format";
import {
  circlePoint,
  describeCircle,
  evaluateSinusoid,
  type AngleUnit,
  type Sinusoid,
} from "@/lib/math/sinusoidal";
import type { View } from "@/lib/math/view";
import type { Motion } from "./motion";
import { setAttributes } from "./WaveMarks";

/**
 * Círculo de radio |A|. Con `view` comparte la escala vertical del gráfico de al lado,
 * así el punto y la curva quedan a la misma altura.
 */
export function UnitCircle({
  wave,
  motion,
  view,
  className,
}: {
  wave: Sinusoid;
  motion: Motion;
  view?: View;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const arc = useRef<SVGPathElement>(null);
  const radius = useRef<SVGLineElement>(null);
  const leg = useRef<SVGLineElement>(null);
  const link = useRef<SVGLineElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const theta = useRef<SVGTextElement>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const size = Math.abs(wave.a);
  const scale = view
    ? height / (view.y[1] - view.y[0])
    : (Math.min(width, height) / 2 - 12) / Math.max(2, size);
  const x0 = width / 2;
  const y0 = view ? (view.y[1] - wave.d) * scale : height / 2;
  const r = Math.max(0, size * scale);
  const start = circlePoint(wave, wave.c).point;

  useLayoutEffect(() => {
    const draw = () => {
      const { angle, turn, point } = circlePoint(wave, motion.get());
      const [px, py] = [x0 + point[0] * scale, y0 - point[1] * scale];
      setAttributes(radius.current, { x1: x0, y1: y0, x2: px, y2: py });
      setAttributes(leg.current, { x1: px, y1: y0, x2: px, y2: py });
      setAttributes(link.current, { x1: px, y1: py, x2: width, y2: py });
      setAttributes(dot.current, { cx: px, cy: py });

      const swept = angle % (2 * Math.PI);
      const small = Math.min(24, r * 0.4);
      const at = (direction: number, distance: number) =>
        `${x0 + distance * Math.cos(direction)} ${y0 - distance * Math.sin(direction)}`;
      const large = Math.abs(swept) > Math.PI ? 1 : 0;
      const d = `M${at(turn, small)}A${small} ${small} 0 ${large} ${swept > 0 ? 0 : 1} ${at(turn + swept, small)}`;
      setAttributes(arc.current, { d });
      const middle = turn + swept / 2;
      setAttributes(theta.current, {
        x: x0 + (small + 12) * Math.cos(middle),
        y: y0 - (small + 12) * Math.sin(middle),
        opacity: r > 40 && Math.abs(swept) > 0.5 ? 1 : 0,
      });
    };
    draw();
    return motion.subscribe(draw);
  }, [wave, motion, scale, x0, y0, r, width]);

  return (
    <div ref={box} className={cx("relative overflow-hidden", className)}>
      <svg width={width} height={height} className="absolute inset-0" aria-hidden>
        <line x1={0} x2={width} y1={y0} y2={y0} stroke="var(--linea)" strokeWidth={1.5} />
        <line x1={x0} x2={x0} y1={y0 - r - 8} y2={y0 + r + 8} stroke="var(--linea)" strokeWidth={1.5} />
        <circle cx={x0} cy={y0} r={r} fill="none" stroke="var(--serie-1)" strokeWidth={2.5} />
        <line
          x1={x0}
          y1={y0}
          x2={x0 + start[0] * scale}
          y2={y0 - start[1] * scale}
          stroke="var(--tinta-suave)"
          strokeWidth={2}
          strokeDasharray="3 4"
        />
        <path ref={arc} fill="none" stroke="var(--tinta)" strokeWidth={2} />
        <line ref={radius} stroke="var(--tinta)" strokeWidth={2} />
        <line ref={leg} stroke="var(--serie-6)" strokeWidth={4} />
        {view && (
          <line ref={link} stroke="var(--tinta)" strokeWidth={1.5} strokeDasharray="5 4" />
        )}
        <text
          ref={theta}
          dy="0.34em"
          textAnchor="middle"
          style={{
            fill: "var(--tinta)",
            stroke: "var(--hoja)",
            strokeWidth: view ? 4 : 0,
            paintOrder: "stroke",
            fontSize: "1rem",
            fontWeight: 700,
          }}
        >
          θ
        </text>
        <circle ref={dot} r={8} style={{ fill: "var(--tinta)", stroke: "var(--hoja)", strokeWidth: 3 }} />
      </svg>
      {view && (
        <p className="absolute inset-x-1 top-1 text-center text-sm font-bold">
          {circleTitle(wave)}
        </p>
      )}
    </div>
  );
}

/** El círculo unitario agrandado o achicado por |A|. */
export const circleTitle = ({ a }: Sinusoid) =>
  Math.abs(a) === 1 ? "Círculo unitario" : `Círculo unitario × ${formatNumber(Math.abs(a))}`;

/** Pausar, mover el punto a mano y leer sus valores. */
export function PointControls({
  wave,
  unit,
  motion,
  range: [from, to],
  playing,
  setPlaying,
}: {
  wave: Sinusoid;
  unit: AngleUnit;
  motion: Motion;
  range: [number, number];
  playing: boolean;
  setPlaying: (playing: boolean) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const angleText = useRef<HTMLSpanElement>(null);
  const ratioText = useRef<HTMLSpanElement>(null);
  const heightText = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const draw = () => {
      const x = motion.get();
      const { angle } = circlePoint(wave, x);
      const ratio = wave.fn === "sen" ? Math.sin(angle) : Math.cos(angle);
      const turn = angle % (2 * Math.PI);
      // Redondeado antes de escribir: cerca de 0 no debe aparecer "3·10^−3".
      const short = (value: number) => formatNumber(Math.round(value * 100) / 100);
      const shownAngle =
        unit === "pi" ? `${short(turn)} rad` : formatDegrees((Math.round((turn * 180) / Math.PI) * Math.PI) / 180);
      const y = short(evaluateSinusoid(wave, x));
      if (angleText.current) angleText.current.textContent = shownAngle;
      if (ratioText.current) ratioText.current.textContent = short(ratio);
      if (heightText.current) heightText.current.textContent = y;
      if (!input.current) return;
      const progress = to > from ? (x - from) / (to - from) : 0;
      input.current.value = String(Math.round(progress * 1000));
      input.current.style.setProperty("--avance", `${progress * 100}%`);
      // Con el punto en movimiento, un lector de pantalla no pararía de hablar.
      if (!playing) input.current.setAttribute("aria-valuetext", `ángulo ${shownAngle}, altura ${y}`);
    };
    draw();
    return motion.subscribe(draw);
  }, [wave, unit, motion, from, to, playing]);

  const value = "inline-block font-bold tabular-nums";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-4">
        <Button className="w-32 shrink-0" onClick={() => setPlaying(!playing)}>
          {playing ? "Pausar" : "Reproducir"}
        </Button>
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="font-semibold">
            Mover el punto
          </label>
          <input
            ref={input}
            id={id}
            type="range"
            min={0}
            max={1000}
            step={5}
            defaultValue={0}
            className="deslizador"
            onChange={(event) => {
              setPlaying(false);
              motion.set(from + ((to - from) * event.target.valueAsNumber) / 1000);
            }}
          />
        </div>
      </div>
      <p className="flex flex-wrap gap-x-5">
        <span>
          Ángulo θ = <span ref={angleText} className={cx(value, "min-w-20")} />
        </span>
        <span>
          {wave.fn} θ = <span ref={ratioText} className={cx(value, "min-w-11")} />
        </span>
        <span>
          Altura: y = <span ref={heightText} className={cx(value, "min-w-11")} />
        </span>
      </p>
      <p className="text-suave">{describeCircle(wave)}</p>
    </div>
  );
}
