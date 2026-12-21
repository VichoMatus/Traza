import { MAX_SOURCE } from "@/lib/math/latex";
import { compileExpression, type CompileResult, type Scope } from "@/lib/math/expression";
import { suggestZRange, type Box, type CutAxis, type SurfaceFunction } from "@/lib/math/surface";
import { tickStep } from "@/lib/math/view";
import { isRecord, readNumber, readOption } from "@/lib/state/share";
import { EXAMPLES_3D, type Example3D } from "@/lib/data/examples3d";

export const AXES = ["x", "y", "z"] as const satisfies readonly CutAxis[];
export const PARAMETER_LIMIT = 5;
export const SIZE = { min: 1, max: 10 };

export interface State3D {
  /** Lo que se ve en el campo (puede tener errores mientras se escribe). */
  latex: string;
  /** Última fórmula correcta: es la que se dibuja. */
  drawn: string;
  /** x e y van de −size a size. */
  size: number;
  parameters: Scope;
  axis: CutAxis;
  /** Posición del plano por eje. null: una posición cómoda, según la superficie. */
  k: Record<CutAxis, number | null>;
  levels: boolean;
}

const NO_CUTS: State3D["k"] = { x: null, y: null, z: null };

export function fromExample(example: Example3D, current?: State3D): State3D {
  return {
    axis: "x",
    levels: false,
    ...current,
    latex: example.latex,
    drawn: example.latex,
    size: example.size,
    parameters: {},
    k: NO_CUTS,
  };
}

const FIRST: Example3D = EXAMPLES_3D.find((example) => /silla/i.test(example.name)) ??
  EXAMPLES_3D[0] ?? { id: "silla", name: "Silla de montar", latex: "x^2-y^2", size: 3, explanation: "" };

export const INITIAL: State3D = fromExample(FIRST);

/** Como compileExpression, pero reserva la z (el resultado) y la k (el plano). */
export function compileSurface(latex: string): CompileResult {
  const result = compileExpression(latex, ["x", "y"]);
  if (!result.ok) return result;
  if (result.parameters.includes("z")) {
    return { ok: false, error: "La z es el resultado. Escribe la función solo con x e y." };
  }
  if (result.parameters.includes("k")) {
    return { ok: false, error: "La letra k ya se usa para mover el plano. Cámbiala por a o b." };
  }
  return result;
}

/** Cambia la fórmula. Si tiene un error, se sigue dibujando la anterior. */
export function withFormula(state: State3D, latex: string): State3D {
  if (latex === state.latex) return state;
  if (!compileSurface(latex).ok) return { ...state, latex };
  return { ...state, latex, drawn: latex, k: { ...state.k, z: null } };
}

export function parse3D(raw: unknown): State3D | null {
  if (!isRecord(raw) || typeof raw.latex !== "string" || raw.latex.length > MAX_SOURCE) return null;
  const candidates = [raw.latex, raw.drawn, INITIAL.drawn];
  const drawn = candidates.find(
    (value): value is string =>
      typeof value === "string" && value.length <= MAX_SOURCE && compileSurface(value).ok,
  );
  if (drawn === undefined) return null;
  const compiled = compileSurface(drawn);
  const names = compiled.ok ? compiled.parameters : [];
  const values = isRecord(raw.parameters) ? raw.parameters : {};
  const cuts = isRecord(raw.k) ? raw.k : {};
  const readCut = (value: unknown) =>
    Number.isFinite(value) ? readNumber(value, 0, -1e9, 1e9) : null;
  return {
    latex: raw.latex,
    drawn,
    size: readNumber(raw.size, INITIAL.size, SIZE.min, SIZE.max),
    parameters: Object.fromEntries(
      names
        .filter((name) => Object.hasOwn(values, name))
        .map((name) => [name, readNumber(values[name], 1, -PARAMETER_LIMIT, PARAMETER_LIMIT)]),
    ),
    axis: readOption(raw.axis, AXES, "x"),
    k: { x: readCut(cuts.x), y: readCut(cuts.y), z: readCut(cuts.z) },
    levels: raw.levels === true,
  };
}

export interface Surface {
  f: SurfaceFunction;
  /** Derivadas parciales, si se pueden calcular. */
  gradient: ((x: number, y: number) => [number, number]) | null;
  box: Box;
  parameters: string[];
  /** La función no existe en ninguna parte de la zona. */
  empty: boolean;
}

export function createSurface(latex: string, values: Scope, size: number): Surface {
  const compiled = compileSurface(latex);
  if (!compiled.ok) throw new Error(compiled.error);
  const { evaluate, parameters } = compiled;
  // Un solo objeto que se reutiliza: esto se evalúa miles de veces por dibujo.
  const scope: Scope = { x: 0, y: 0 };
  for (const name of parameters) scope[name] = values[name] ?? 1;
  const at = (run: (scope: Scope) => number) => (x: number, y: number) => {
    scope.x = x;
    scope.y = y;
    return run(scope);
  };
  const f = at(evaluate);
  const dx = compiled.derivative("x");
  const dy = compiled.derivative("y");
  const fx = dx && at(dx);
  const fy = dy && at(dy);
  const side: [number, number] = [-size, size];
  const suggested = suggestZRange(f, side, side);
  const box: Box = {
    x: side,
    y: side,
    z: parameters.length > 0 ? steadyRange(suggested) : suggested,
  };
  return { f, gradient: fx && fy ? (x, y) => [fx(x, y), fy(x, y)] : null, box, parameters, empty: isEmpty(f, size) };
}

function isEmpty(f: SurfaceFunction, size: number): boolean {
  const n = 40;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      if (Number.isFinite(f(size * ((2 * i) / n - 1), size * ((2 * j) / n - 1)))) return false;
    }
  }
  return true;
}

/**
 * Agranda el rango a 1, 2, 5, 10, 20… Así, al mover una letra, la caja casi no cambia
 * y se nota que la que cambia es la superficie.
 */
export function steadyRange([from, to]: [number, number]): [number, number] {
  const round = (value: number) => {
    const size = Math.abs(value);
    if (size < 1e-9) return 0;
    const power = 10 ** Math.floor(Math.log10(size));
    const multiple = [1, 2, 5, 10].find((m) => m * power >= size * 0.999) ?? 10;
    return Math.sign(value) * multiple * power;
  };
  const low = Math.min(0, round(from));
  const high = Math.max(0, round(to));
  return high > low ? [low, high] : [from, to];
}

export interface CutSlider {
  min: number;
  max: number;
  step: number;
  value: number;
}

const tidy = (value: number) => Number(value.toPrecision(10)) || 0;

/** Barra de k: valores redondos dentro de la caja. */
export function cutSlider(range: [number, number], axis: CutAxis, k: number | null): CutSlider {
  const [from, to] = range;
  const step = tidy(tickStep(to - from, 120));
  const min = tidy(Math.ceil(from / step - 1e-6) * step);
  const max = tidy(Math.floor(to / step + 1e-6) * step);
  const wanted = k ?? (axis === "z" ? from + (to - from) * 0.4 : Math.min(1, to / 2));
  const value = tidy(Math.min(max, Math.max(min, Math.round(wanted / step) * step)));
  return { min, max, step, value };
}
