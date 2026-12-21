import { MAX_SOURCE } from "@/lib/math/latex";
import { compileExpression, type Compiled } from "./expression";
import { formatNumber } from "./format";
import { sampleFunction, type Point, type RealFunction } from "./sample";
import { parseView, type View } from "./view";
import { isRecord, readNumber } from "@/lib/state/share";

/** Estado y cálculos de la sección Graficar (sin React). */
export const NAMES = ["f", "g", "h", "p", "q", "r"] as const;
export type FunctionName = (typeof NAMES)[number];
export const COLOR_COUNT = 6;
export const PARAMETER = { min: -5, max: 5, step: 0.1, initial: 1 } as const;

export interface PlotFunction {
  name: FunctionName;
  latex: string;
  /** Índice de color, 0 a 5. */
  color: number;
  hidden: boolean;
}

export interface PlotState {
  functions: PlotFunction[];
  /** Solo las letras que ya se movieron; las demás valen 1. */
  params: Record<string, number>;
  view: View;
}

export const DEFAULT_VIEW: View = { x: [-6, 6], y: [-5, 5] };

export const EXAMPLE: PlotState = {
  functions: [{ name: "f", latex: "ax^2", color: 0, hidden: false }],
  params: {},
  view: DEFAULT_VIEW,
};

export function parsePlot(raw: unknown): PlotState | null {
  if (!isRecord(raw) || !Array.isArray(raw.functions)) return null;
  const functions: PlotFunction[] = [];
  for (const item of raw.functions.slice(0, NAMES.length) as unknown[]) {
    if (!isRecord(item) || typeof item.latex !== "string" || item.latex.length > MAX_SOURCE) continue;
    const name = NAMES.find((candidate) => candidate === item.name);
    if (!name || functions.some((f) => f.name === name)) continue;
    functions.push({
      name,
      latex: item.latex,
      color: Math.round(readNumber(item.color, 0, 0, COLOR_COUNT - 1)),
      hidden: item.hidden === true,
    });
  }
  if (functions.length === 0) return null;

  const params: Record<string, number> = {};
  if (isRecord(raw.params)) {
    for (const letter of usedParameters(functions)) {
      if (!Object.hasOwn(raw.params, letter)) continue;
      params[letter] = readNumber(
        raw.params[letter], PARAMETER.initial, PARAMETER.min, PARAMETER.max,
      );
    }
  }
  return { functions, params, view: parseView(raw.view, DEFAULT_VIEW) };
}

function usedParameters(functions: readonly PlotFunction[]): string[] {
  const letters = functions.flatMap(({ latex }) => {
    const compiled = compileExpression(latex);
    return compiled.ok ? compiled.parameters : [];
  });
  return [...new Set(letters)];
}

/** Cambia las funciones y olvida los valores de letras que ya nadie usa. */
export function withFunctions(state: PlotState, functions: PlotFunction[]): PlotState {
  // Con algo a medio escribir no se olvida nada: la letra puede volver enseguida.
  const unfinished = functions.some((f) => f.latex.trim() !== "" && !compileExpression(f.latex).ok);
  if (unfinished) return { ...state, functions };
  const used = usedParameters(functions);
  const params = Object.fromEntries(
    Object.entries(state.params).filter(([letter]) => used.includes(letter)),
  );
  return { ...state, functions, params };
}

/** Agrega una función vacía con el primer nombre y color libres. */
export function addFunction(state: PlotState): PlotState {
  const { functions } = state;
  const name = NAMES.find((candidate) => functions.every((f) => f.name !== candidate));
  if (!name) return state;
  const colors = Array.from({ length: COLOR_COUNT }, (_, i) => i);
  const color = colors.find((c) => functions.every((f) => f.color !== c)) ?? 0;
  return { ...state, functions: [...functions, { name, latex: "", color, hidden: false }] };
}

/** Siempre queda al menos un campo para escribir. */
export function removeFunction(state: PlotState, name: FunctionName): PlotState {
  const rest = state.functions.filter((f) => f.name !== name);
  return withFunctions(
    state,
    rest.length > 0 ? rest : [{ name: "f", latex: "", color: 0, hidden: false }],
  );
}

/** Fija el valor de las letras y deja una función solo de x. */
export function bindFunction(compiled: Compiled, params: Record<string, number>): RealFunction {
  const scope: Record<string, number> = { x: 0 };
  for (const letter of compiled.parameters) scope[letter] = params[letter] ?? PARAMETER.initial;
  return (x) => {
    scope.x = x;
    return compiled.evaluate(scope);
  };
}

export interface NamedCurve {
  name: FunctionName;
  f: RealFunction;
}

/** Curva más cercana al toque, en píxeles; null si ninguna está a menos de `radius`. */
export function nearestPoint(
  curves: readonly NamedCurve[],
  [x, y]: Point,
  [ux, uy]: [number, number],
  radius: number,
): { name: FunctionName; x: number } | null {
  const range: [number, number] = [x - radius * ux, x + radius * ux];
  const yRange: [number, number] = [y - 4 * radius * uy, y + 4 * radius * uy];
  let best: { name: FunctionName; f: RealFunction; x: number } | null = null;
  let bestDistance = radius;
  for (const { name, f } of curves) {
    for (const points of sampleFunction(f, range, { yRange, samples: 60 })) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (!a || !b) continue;
        const [ax, ay] = [(a[0] - x) / ux, (a[1] - y) / uy];
        const [dx, dy] = [(b[0] - a[0]) / ux, (b[1] - a[1]) / uy];
        const length = dx * dx + dy * dy;
        const t = length > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
        const distance = Math.hypot(ax + t * dx, ay + t * dy);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { name, f, x: a[0] + t * (b[0] - a[0]) };
        }
      }
    }
  }
  if (!best) return null;
  return { name: best.name, x: roundOnCurve(best.f, best.x, [ux, uy]) };
}

/** El x más redondo que no mueve el punto más de unos píxeles sobre la curva. */
function roundOnCurve(f: RealFunction, x: number, [ux, uy]: [number, number]): number {
  const y = f(x);
  for (const step of roundSteps(ux)) {
    const candidate = roundTo(x, step);
    if (Math.hypot((candidate - x) / ux, (f(candidate) - y) / uy) <= 7) return candidate;
  }
  return x;
}

/** Redondea un x tocado, sin moverlo más de unos píxeles. */
export function roundTouch(x: number, unitsPerPixel: number): number {
  const step = roundSteps(unitsPerPixel).find(
    (candidate) => Math.abs(roundTo(x, candidate) - x) <= 7 * unitsPerPixel,
  );
  return step === undefined ? x : roundTo(x, step);
}

function roundSteps(unitsPerPixel: number): number[] {
  const top = Math.ceil(Math.log10(unitsPerPixel * 100));
  return [0, -1, -2, -3].flatMap((i) => [10 ** (top + i), 5 * 10 ** (top + i - 1)]);
}

const roundTo = (x: number, step: number) => Number((Math.round(x / step) * step).toFixed(10)) || 0;

/** "(1,5; 2,25)" con más decimales si la vista está muy cerca. */
export function formatPoint(x: number, y: number, [ux, uy]: [number, number]): string {
  return `(${formatCoordinate(x, ux)}; ${formatCoordinate(y, uy)})`;
}

/** "f: (1,5; 2,25)" o "f no existe en x = 0". */
export function describePoint(
  name: FunctionName,
  x: number,
  y: number,
  unitsPerPixel: [number, number],
): string {
  return Number.isFinite(y)
    ? `${name}: ${formatPoint(x, y, unitsPerPixel)}`
    : `${name} no existe en x = ${formatCoordinate(x, unitsPerPixel[0])}`;
}

function formatCoordinate(value: number, unitsPerPixel: number): string {
  const decimals = Math.min(6, Math.max(2, Math.ceil(-Math.log10(unitsPerPixel))));
  // Restos de cálculo como 1,2·10^−16 se muestran como 0.
  return formatNumber(Math.abs(value) < 1e-12 ? 0 : value, decimals);
}

export interface Label {
  name: FunctionName;
  /** Píxeles desde la esquina superior izquierda. */
  left: number;
  top: number;
}

/** Busca, para el nombre de cada curva, un lugar visible y lejos de las demás. */
export function placeLabels(
  curves: readonly NamedCurve[],
  view: View,
  width: number,
  height: number,
  rem: number,
): Label[] {
  const labels: Label[] = [];
  const steps = 48;
  const toTop = (y: number) => ((view.y[1] - y) / (view.y[1] - view.y[0])) * height;
  const toX = (left: number) => view.x[0] + (left / width) * (view.x[1] - view.x[0]);
  // Alturas de todas las curvas, en píxeles, cada width / steps.
  const heights = curves.map(({ f }) =>
    Array.from({ length: steps + 1 }, (_, i) => toTop(f(toX((i / steps) * width)))),
  );
  curves.forEach(({ name }, index) => {
    let best: Label | null = null;
    let bestCost = Infinity;
    for (let i = 1; i < steps; i++) {
      const [before, here, after] = [i - 1, i, i + 1].map((k) => heights[index]?.[k] ?? NaN);
      if (here === undefined || !Number.isFinite(here)) continue;
      const slope = ((after ?? NaN) - (before ?? NaN)) / ((2 * width) / steps);
      const size = Math.hypot(1, Number.isFinite(slope) ? slope : 0);
      for (const side of [1, -1]) {
        // Se separa en perpendicular a la curva.
        const left = (i / steps) * width + (side * (slope || 0) * rem * 1.1) / size;
        const top = here - (side * rem * 1.1) / size;
        if (left < rem || left > width - rem || top < rem * 1.5 || top > height - rem * 1.2) continue;
        let cost = Math.abs(i / steps - 0.8);
        // Abajo a la derecha están los botones.
        if (top > height - rem * 4.5 && left > width - rem * 13) cost += 4;
        // Sobre los ejes están los números.
        if (Math.abs(top - toTop(0)) < rem * 1.6) cost += 0.6;
        if (Math.abs(left - (-view.x[0] / (view.x[1] - view.x[0])) * width) < rem * 1.8) cost += 0.6;
        const column = Math.min(steps, Math.max(0, Math.round((left / width) * steps)));
        heights.forEach((other, k) => {
          const gap = Math.abs((other[column] ?? NaN) - top);
          if (gap < rem * (k === index ? 0.8 : 2)) cost += 1;
        });
        for (const label of labels) {
          if (Math.hypot(label.left - left, label.top - top) < rem * 2) cost += 3;
        }
        if (cost < bestCost) {
          bestCost = cost;
          best = { name, left, top };
        }
      }
    }
    if (best) labels.push(best);
  });
  return labels;
}

/** Lee "1,5", "1.5" o "−2"; null si no es un número. */
export function readTypedNumber(text: string): number | null {
  const clean = text.trim().replace("−", "-").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  const value = Number(clean);
  return Math.abs(value) <= 1e5 ? value : null;
}
