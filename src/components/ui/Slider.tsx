"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { formatNumber } from "@/lib/math/format";

/** Barra deslizante con nombre y valor siempre visibles. */
export function Slider({
  label,
  hint,
  value,
  min,
  max,
  step,
  onChange,
  format = formatNumber,
  color,
}: {
  label: ReactNode;
  /** Qué controla, en pocas palabras. */
  hint?: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  color?: string;
}) {
  const id = useId();
  const progress = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="min-w-0">
          <span className="text-lg font-bold">{label}</span>
          {hint && <span className="ml-2 text-suave">{hint}</span>}
        </label>
        <output htmlFor={id} className="shrink-0 text-lg font-bold tabular-nums">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="deslizador"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        style={{ "--avance": `${progress}%`, "--color-barra": color } as CSSProperties}
      />
    </div>
  );
}
