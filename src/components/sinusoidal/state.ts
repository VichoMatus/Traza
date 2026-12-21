import type { AngleUnit, Sinusoid } from "@/lib/math/sinusoidal";
import { isRecord, readNumber, readOption } from "@/lib/state/share";

export const MARKS = ["amplitude", "period", "phase", "midline", "original"] as const;
export type Mark = (typeof MARKS)[number];

export interface ExploreState {
  wave: Sinusoid;
  unit: AngleUnit;
  show: Record<Mark, boolean>;
}

export const SECTION = "sinusoidales";
export const C_STEP = Math.PI / 12;

export const EXAMPLE: ExploreState = {
  wave: { fn: "sen", a: 2, b: 1, c: Math.PI / 3, d: 1 },
  unit: "pi",
  show: { amplitude: true, period: true, phase: true, midline: true, original: true },
};

/** Ajusta al paso de la barra ("|| 0" evita el −0). */
export const snap = (value: number, perUnit: number) => Math.round(value * perUnit) / perUnit || 0;

export function parseExplore(raw: unknown): ExploreState | null {
  if (!isRecord(raw) || !isRecord(raw.wave)) return null;
  const { wave } = raw;
  const show = isRecord(raw.show) ? raw.show : {};
  const base = EXAMPLE.wave;
  return {
    wave: {
      fn: readOption(wave.fn, ["sen", "cos"], base.fn),
      a: snap(readNumber(wave.a, base.a, -3, 3), 10),
      b: snap(readNumber(wave.b, base.b, -4, 4), 4),
      c: snap(readNumber(wave.c, base.c, -Math.PI, Math.PI) / C_STEP, 1) * C_STEP,
      d: snap(readNumber(wave.d, base.d, -3, 3), 10),
    },
    unit: readOption(raw.unit, ["pi", "degrees"], "pi"),
    show: {
      amplitude: show.amplitude !== false,
      period: show.period !== false,
      phase: show.phase !== false,
      midline: show.midline !== false,
      original: show.original !== false,
    },
  };
}
