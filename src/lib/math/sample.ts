/**
 * Convierte una función en tramos listos para dibujar. Corta la curva donde la función
 * no existe o salta, para no dibujar líneas falsas en tan(x), 1/x, ln(x) o √x.
 */
export type Point = [number, number];
export type RealFunction = (x: number) => number;

export interface SampleOptions {
  /** Rango vertical visible: define qué es "un salto grande". */
  yRange: [number, number];
  samples?: number;
}

const REFINE_DEPTH = 7;
const MAX_EVALUATIONS = 40_000;

export function sampleFunction(
  source: RealFunction,
  [from, to]: [number, number],
  { yRange, samples = 500 }: SampleOptions,
): Point[][] {
  // Tope de trabajo: tan(999x) no puede congelar un celular.
  let budget = MAX_EVALUATIONS;
  const f = (x: number) => {
    budget--;
    return source(x);
  };
  const height = Math.max(yRange[1] - yRange[0], 1e-9);
  const middle = (yRange[0] + yRange[1]) / 2;
  const tolerance = height / 1500;
  const segments: Point[][] = [];
  let current: Point[] = [];

  // Muy lejos de la pantalla se recorta: el SVG no tolera números gigantes.
  const add = ([x, y]: Point) =>
    current.push([x, Math.min(middle + 20 * height, Math.max(middle - 20 * height, y))]);
  const cut = () => {
    if (current.length > 1) segments.push(current);
    current = [];
  };

  /** Une a con b (a ya está agregado), refinando o cortando según haga falta. */
  const connect = (a: Point, b: Point, depth: number) => {
    const aOk = Number.isFinite(a[1]);
    const bOk = Number.isFinite(b[1]);
    if (!aOk && !bOk) return;
    if (aOk !== bOk) {
      const edge = domainEdge(f, a, b);
      if (aOk) {
        if (edge[0] !== a[0]) approach(a, edge, "end");
        cut();
      } else {
        cut();
        add(edge);
        if (edge[0] !== b[0]) approach(edge, b, "start");
      }
      return;
    }
    if (budget < 0) {
      if (Math.abs(b[1] - a[1]) > height / 2) cut();
      return add(b);
    }
    const offscreen =
      Math.min(a[1], b[1]) > yRange[1] + height || Math.max(a[1], b[1]) < yRange[0] - height;
    const x = (a[0] + b[0]) / 2;
    const mid: Point = [x, f(x)];
    const bent =
      !Number.isFinite(mid[1]) || Math.abs(mid[1] - (a[1] + b[1]) / 2) > tolerance;
    if (depth > 0 && bent && !offscreen) {
      connect(a, mid, depth - 1);
      connect(mid, b, depth - 1);
      return;
    }
    if (!offscreen && Math.abs(b[1] - a[1]) > height * 0.01) {
      const jump = findJump(f, a, b, height * 0.001);
      if (jump) {
        add(jump[0]);
        cut();
        add(jump[1]);
      }
    }
    add(b);
  };

  /** Tramo entre un punto normal y el borde del dominio (ahí la curva puede ser muy empinada). */
  const approach = (a: Point, b: Point, edge: "start" | "end") => {
    const parts = 12;
    for (let i = 1; i < parts; i++) {
      const t = edge === "end" ? 1 - (1 - i / parts) ** 3 : (i / parts) ** 3;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = f(x);
      if (Number.isFinite(y)) add([x, y]);
    }
    add(b);
  };

  let previous: Point = [from, f(from)];
  if (Number.isFinite(previous[1])) add(previous);
  for (let i = 1; i <= samples; i++) {
    const x = from + ((to - from) * i) / samples;
    const next: Point = [x, f(x)];
    connect(previous, next, REFINE_DEPTH);
    previous = next;
  }
  cut();
  return segments;
}

/** Último punto donde la función existe, entre uno que existe y otro que no. */
function domainEdge(f: RealFunction, a: Point, b: Point): Point {
  let [good, bad] = Number.isFinite(a[1]) ? [a, b] : [b, a];
  for (let i = 0; i < 60; i++) {
    const x = (good[0] + bad[0]) / 2;
    if (x === good[0] || x === bad[0]) break;
    const mid: Point = [x, f(x)];
    if (Number.isFinite(mid[1])) good = mid;
    else bad = mid;
  }
  return good;
}

/**
 * Busca un salto entre a y b siguiendo siempre la mitad que más cambia. En una función
 * continua la diferencia se achica hasta desaparecer; en un salto o asíntota, no.
 */
function findJump(f: RealFunction, a: Point, b: Point, small: number): [Point, Point] | null {
  let left = a;
  let right = b;
  for (let i = 0; i < 50; i++) {
    if (Math.abs(right[1] - left[1]) < small) return null;
    const x = (left[0] + right[0]) / 2;
    if (x <= left[0] || x >= right[0]) break;
    const mid: Point = [x, f(x)];
    if (!Number.isFinite(mid[1])) return [left, right];
    if (Math.abs(mid[1] - left[1]) > Math.abs(right[1] - mid[1])) right = mid;
    else left = mid;
  }
  return [left, right];
}
