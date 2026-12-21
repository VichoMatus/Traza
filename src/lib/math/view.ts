/** Rectángulo visible del gráfico y marcas de los ejes. */
export interface View {
  x: [number, number];
  y: [number, number];
}

const MIN_SPAN = 0.01;
const MAX_SPAN = 5000;

const center = ([a, b]: [number, number]) => (a + b) / 2;
const span = ([a, b]: [number, number]) => b - a;

/** factor < 1 acerca, > 1 aleja. El punto `at` se queda quieto. */
export function zoomView(view: View, factor: number, at?: [number, number]): View {
  const low = Math.max(MIN_SPAN / span(view.x), MIN_SPAN / span(view.y));
  const high = Math.min(MAX_SPAN / span(view.x), MAX_SPAN / span(view.y));
  const k = Math.min(high, Math.max(low, factor));
  const [px, py] = at ?? [center(view.x), center(view.y)];
  return {
    x: [px + (view.x[0] - px) * k, px + (view.x[1] - px) * k],
    y: [py + (view.y[0] - py) * k, py + (view.y[1] - py) * k],
  };
}

export function panView(view: View, dx: number, dy: number): View {
  return {
    x: [view.x[0] + dx, view.x[1] + dx],
    y: [view.y[0] + dy, view.y[1] + dy],
  };
}

/** Agranda un eje para que 1 unidad mida lo mismo en x y en y. */
export function equalAspect(view: View, width: number, height: number): View {
  const unit = Math.max(span(view.x) / width, span(view.y) / height);
  const [cx, cy] = [center(view.x), center(view.y)];
  return {
    x: [cx - (unit * width) / 2, cx + (unit * width) / 2],
    y: [cy - (unit * height) / 2, cy + (unit * height) / 2],
  };
}

export function parseView(raw: unknown, fallback: View): View {
  const range = (value: unknown): [number, number] | null => {
    if (!Array.isArray(value) || value.length !== 2) return null;
    const [a, b] = value as unknown[];
    if (typeof a !== "number" || typeof b !== "number") return null;
    // Un poco de holgura: el redondeo no debe invalidar un link con el acercamiento máximo.
    const ok = b - a >= MIN_SPAN * 0.99 && b - a <= MAX_SPAN * 1.01 && Math.abs(a) < 1e6;
    return ok ? [a, b] : null;
  };
  if (typeof raw !== "object" || raw === null) return fallback;
  const x = "x" in raw ? range(raw.x) : null;
  const y = "y" in raw ? range(raw.y) : null;
  return x && y ? { x, y } : fallback;
}

export type AxisUnit = "number" | "pi" | "degrees";

/** Distancia entre marcas: 1, 2 o 5 por potencias de 10 (o fracciones de π). */
export function tickStep(range: number, maxTicks: number, unit: AxisUnit = "number"): number {
  const raw = range / Math.max(1, maxTicks);
  if (unit !== "number") {
    const steps = [1 / 12, 1 / 6, 1 / 4, 1 / 2, 1, 2, 4, 10, 20, 50, 100, 200, 500, 1000, 2000];
    const step = steps.find((candidate) => candidate * Math.PI >= raw);
    if (raw >= Math.PI / 24) return (step ?? 2000) * Math.PI;
  }
  const power = 10 ** Math.floor(Math.log10(raw));
  const multiple = [1, 2, 5, 10].find((candidate) => candidate * power >= raw * 0.999) ?? 10;
  return multiple * power;
}

export function ticks([from, to]: [number, number], step: number): number[] {
  const result: number[] = [];
  for (let i = Math.ceil(from / step); i * step <= to && result.length < 500; i++) {
    result.push(i * step || 0);
  }
  return result;
}
