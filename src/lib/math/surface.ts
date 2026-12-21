/**
 * Geometría de z = f(x, y): malla para dibujarla, cortes con planos y curvas de nivel.
 * Todo parte de la misma cuadrícula de triángulos, que nunca une puntos separados por un
 * salto ni pasa por donde f no existe.
 */
import { formatNumber } from "./format";
import { sampleFunction, type Point } from "./sample";
import { tickStep } from "./view";

export type SurfaceFunction = (x: number, y: number) => number;

/** Región donde se dibuja la superficie. */
export interface Box {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

export type CutAxis = "x" | "y" | "z";

export interface SurfaceMesh {
  /** x, y, z matemáticos por vértice. */
  positions: Float32Array;
  /** Triángulos en sentido antihorario vistos desde arriba (z hacia arriba). */
  indices: Uint32Array;
}

/** Con 128 celdas, un dominio simétrico tiene el 0 justo en la cuadrícula. */
const CONTOUR_RESOLUTION = 128;
/** Cambios menores que esta fracción del alto no se revisan como posibles saltos. */
const JUMP_FRACTION = 0.05;
const KEY = 2 ** 26;

const edgeKey = (a: number, b: number) => (a < b ? a * KEY + b : b * KEY + a);

/** Vértices que crecen a medida que se cortan aristas. */
class Vertices {
  readonly x: number[] = [];
  readonly y: number[] = [];
  readonly z: number[] = [];

  constructor(readonly f: SurfaceFunction) {}

  add(x: number, y: number, z: number): number {
    this.x.push(x);
    this.y.push(y);
    return this.z.push(z) - 1;
  }
  at(id: number): [number, number, number] {
    return [this.x[id] ?? NaN, this.y[id] ?? NaN, this.z[id] ?? NaN];
  }
  height(id: number): number {
    return this.z[id] ?? NaN;
  }
  /** Punto de la superficie a una fracción t entre a y b. */
  between(a: number, b: number, t: number): [number, number, number] {
    const [ax, ay] = this.at(a);
    const [bx, by] = this.at(b);
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    return [x, y, this.f(x, y)];
  }
}

interface Grid {
  vertices: Vertices;
  /** Celdas normales, de a 4 vértices en sentido antihorario. */
  cells: number[];
  /** Triángulos de las celdas cortadas por un salto o por el borde del dominio. */
  triangles: number[];
  /** Primer vértice que no es de la cuadrícula: desde ahí están los bordes. */
  firstEdge: number;
}

/** Corte de una arista: último vértice de cada lado, o −1 si de ese lado f no existe. */
type Break = [number, number];

function buildGrid(f: SurfaceFunction, box: Box, n: number): Grid {
  const vertices = new Vertices(f);
  const [zMin, zMax] = box.z;
  const height = zMax - zMin;
  const row = n + 1;
  for (let j = 0; j <= n; j++) {
    const y = box.y[0] + ((box.y[1] - box.y[0]) * j) / n;
    for (let i = 0; i <= n; i++) {
      const x = box.x[0] + ((box.x[1] - box.x[0]) * i) / n;
      vertices.add(x, y, f(x, y));
    }
  }
  const z = Float64Array.from(vertices.z);
  const value = (id: number) => z[id] ?? NaN;

  const suspicious = (a: number, b: number) => {
    const [za, zb] = [value(a), value(b)];
    return (
      Math.abs(zb - za) > height * JUMP_FRACTION &&
      Math.min(za, zb) <= zMax &&
      Math.max(za, zb) >= zMin
    );
  };

  /**
   * Busca un salto siguiendo la mitad que más cambia: en una función continua la
   * diferencia desaparece; en un salto o asíntota, no.
   */
  const findJump = (a: number, b: number): Break | null => {
    let [low, high] = [0, 1];
    let left = vertices.at(a);
    let right = vertices.at(b);
    const initial = Math.abs(right[2] - left[2]);
    for (let i = 0; i < 20; i++) {
      const gap = Math.abs(right[2] - left[2]);
      if (gap < height * 0.005) return null;
      // Si la diferencia creció tanto, es una asíntota: no hace falta afinar más.
      if (i >= 8 && gap > initial * 4) break;
      const t = (low + high) / 2;
      const middle = vertices.between(a, b, t);
      if (!Number.isFinite(middle[2])) break;
      if (Math.abs(middle[2] - left[2]) > Math.abs(right[2] - middle[2])) {
        [high, right] = [t, middle];
      } else {
        [low, left] = [t, middle];
      }
    }
    return [low === 0 ? a : vertices.add(...left), high === 1 ? b : vertices.add(...right)];
  };

  /** Último punto donde f existe, yendo de a (existe) hacia b (no existe). */
  const findDomainEdge = (a: number, b: number): number => {
    let [good, bad] = [0, 1];
    let edge = vertices.at(a);
    for (let i = 0; i < 30; i++) {
      const t = (good + bad) / 2;
      const middle = vertices.between(a, b, t);
      if (Number.isFinite(middle[2])) [good, edge] = [t, middle];
      else bad = t;
    }
    return good < 1e-6 ? a : vertices.add(...edge);
  };

  // Lados con salto. En una pendiente pareja los lados vecinos cambian parecido, así que
  // solo se revisan los que cambian de golpe.
  const breaks = new Map<number, Break | null>();
  const broken = new Uint8Array(row * row);
  const checkSide = (a: number, step: number, first: boolean, last: boolean, flag: number) => {
    const b = a + step;
    if (!suspicious(a, b)) return;
    const change = value(b) - value(a);
    const similar = (other: number) => other / change > 0.25;
    const smooth =
      (first || similar(value(a) - value(a - step))) &&
      (last || similar(value(b + step) - value(b)));
    if (smooth) return;
    const jump = findJump(a, b);
    if (!jump) return;
    breaks.set(edgeKey(a, b), jump);
    broken[a] = (broken[a] ?? 0) | flag;
  };
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const a = j * row + i;
      if (i < n) checkSide(a, 1, i === 0, i === n - 1, 1);
      if (j < n) checkSide(a, row, j === 0, j === n - 1, 2);
    }
  }

  /** null si se puede unir a con b sin inventar nada. */
  const breakOf = (a: number, b: number): Break | null => {
    if (a > b) {
      const flipped = breakOf(b, a);
      return flipped && [flipped[1], flipped[0]];
    }
    const aOk = Number.isFinite(value(a));
    const bOk = Number.isFinite(value(b));
    if (!aOk && !bOk) return [-1, -1];
    const key = edgeKey(a, b);
    const known = breaks.get(key);
    if (known !== undefined) return known;
    let result: Break | null = null;
    if (aOk !== bOk) result = aOk ? [findDomainEdge(a, b), -1] : [-1, findDomainEdge(b, a)];
    else if (b - a === row + 1 && suspicious(a, b)) result = findJump(a, b);
    breaks.set(key, result);
    return result;
  };

  const cells: number[] = [];
  const triangles: number[] = [];
  const addPolygon = (polygon: number[]) => {
    const points = polygon.filter((id, i) => id !== polygon[i - 1]);
    const [first = 0] = points;
    for (let i = 2; i < points.length; i++) {
      const [b = 0, c = 0] = [points[i - 1], points[i]];
      if (c !== first) triangles.push(first, b, c);
    }
  };

  /** Agrega los pedazos de un triángulo que quedan a cada lado de sus cortes. */
  const addCutTriangle = (corners: [number, number, number]) => {
    const [a, b, c] = corners;
    const sides = [breakOf(a, b), breakOf(b, c), breakOf(c, a)];
    const start = sides.findIndex((side) => side !== null);
    if (start < 0) {
      triangles.push(a, b, c);
      return;
    }
    if (sides.filter((side) => side !== null).length === 1) {
      // El salto termina dentro del triángulo: se une solo si ya es pequeño.
      const [left, right] = sides[start] ?? [a, a];
      const gap = Math.abs(vertices.height(left) - vertices.height(right));
      if (gap < height * JUMP_FRACTION * 2) triangles.push(a, b, c);
      return;
    }
    let piece: number[] = [];
    for (let step = 1; step <= 3; step++) {
      const index = (start + step) % 3;
      const corner = corners[index] ?? a;
      if (!Number.isFinite(value(corner))) continue;
      const before = sides[(index + 2) % 3];
      const after = sides[index];
      if (before) piece = [before[1]];
      piece.push(corner);
      if (after) {
        piece.push(after[0]);
        addPolygon(piece);
      }
    }
  };

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * row + i;
      const [b, c, d] = [a + 1, a + row + 1, a + row];
      const flags = (broken[a] ?? 0) | ((broken[b] ?? 0) & 2) | ((broken[d] ?? 0) & 1);
      if (flags === 0 && Number.isFinite(value(a) + value(b) + value(c) + value(d))) {
        cells.push(a, b, c, d);
      } else {
        addCutTriangle([a, b, c]);
        addCutTriangle([a, c, d]);
      }
    }
  }
  return { vertices, cells, triangles, firstEdge: row * row };
}

/**
 * Fracción entre a y b donde la superficie pasa por `level`, o null si ahí salta.
 * Mezcla regla falsa con bisección: rápida en lo suave y segura en lo empinado.
 */
function findCrossing(
  vertices: Vertices,
  a: number,
  b: number,
  level: number,
  tolerance: number,
): number | null {
  let [low, high] = [0, 1];
  let [gLow, gHigh] = [vertices.height(a) - level, vertices.height(b) - level];
  let [wLow, wHigh] = [gLow, gHigh];
  for (let i = 0; i < 60; i++) {
    const t = i % 4 === 3 ? (low + high) / 2 : low + ((high - low) * wLow) / (wLow - wHigh);
    const g = vertices.between(a, b, t)[2] - level;
    if (!Number.isFinite(g)) return null;
    if (Math.abs(g) <= tolerance) return t;
    if (g > 0 === gLow > 0) {
      [low, gLow, wLow] = [t, g, g];
      wHigh /= 2;
    } else {
      [high, gHigh, wHigh] = [t, g, g];
      wLow /= 2;
    }
    if (high - low < 1e-12) break;
  }
  return Math.abs(gHigh - gLow) < tolerance * 1000 ? (low + high) / 2 : null;
}

/** Malla de triángulos dentro de `box`, sin caras falsas donde f no existe o salta. */
export function buildSurface(f: SurfaceFunction, box: Box, resolution = 80): SurfaceMesh {
  const n = Math.min(400, Math.max(2, Math.round(resolution) || 2));
  const { vertices, cells, triangles } = buildGrid(f, box, n);
  const [zMin, zMax] = box.z;
  const height = zMax - zMin;
  const epsilon = height * 1e-9;

  const positions: number[] = [];
  const indices: number[] = [];
  const output: number[] = [];
  /** Los vértices se copian recién cuando se usan: los que quedan fuera no aparecen. */
  const emit = (id: number) => {
    const known = output[id];
    if (known !== undefined) return known;
    const [x, y, z] = vertices.at(id);
    positions.push(x, y, Math.min(zMax, Math.max(zMin, z)));
    return (output[id] = positions.length / 3 - 1);
  };

  const clip = (polygon: number[], level: number, side: 1 | -1, crossings: Map<number, number>) => {
    const outside = (id: number) => (vertices.height(id) - level) * side > epsilon;
    const cross = (a: number, b: number) => {
      const inner = outside(a) ? b : a;
      if (Math.abs(vertices.height(inner) - level) <= epsilon) return inner;
      const key = edgeKey(a, b);
      const known = crossings.get(key);
      if (known !== undefined) return known;
      const [za, zb] = [vertices.height(a), vertices.height(b)];
      const t =
        findCrossing(vertices, a, b, level, height * 1e-4) ?? (level - za) / (zb - za);
      const [x, y] = vertices.between(a, b, t);
      const id = vertices.add(x, y, level);
      crossings.set(key, id);
      return id;
    };
    const result: number[] = [];
    polygon.forEach((id, i) => {
      const next = polygon[(i + 1) % polygon.length] ?? id;
      if (!outside(id)) result.push(id);
      if (outside(id) !== outside(next)) result.push(cross(id, next));
    });
    return result;
  };

  const top = new Map<number, number>();
  const bottom = new Map<number, number>();
  const addTriangle = (a: number, b: number, c: number) => {
    const [za, zb, zc] = [vertices.height(a), vertices.height(b), vertices.height(c)];
    const low = Math.min(za, zb, zc);
    const high = Math.max(za, zb, zc);
    if (low > zMax + epsilon || high < zMin - epsilon) return;
    if (low >= zMin - epsilon && high <= zMax + epsilon) {
      indices.push(emit(a), emit(b), emit(c));
      return;
    }
    const polygon = clip(clip([a, b, c], zMax, 1, top), zMin, -1, bottom).filter(
      (id, i, all) => id !== all[(i + 1) % all.length],
    );
    for (let i = 2; i < polygon.length; i++) {
      indices.push(emit(polygon[0] ?? a), emit(polygon[i - 1] ?? a), emit(polygon[i] ?? a));
    }
  };

  for (let i = 0; i < cells.length; i += 4) {
    const [a = 0, b = 0, c = 0, d = 0] = [cells[i], cells[i + 1], cells[i + 2], cells[i + 3]];
    addTriangle(a, b, c);
    addTriangle(a, c, d);
  }
  for (let i = 0; i < triangles.length; i += 3) {
    addTriangle(triangles[i] ?? 0, triangles[i + 1] ?? 0, triangles[i + 2] ?? 0);
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

interface Extreme {
  value: number;
  /** Crece sin parar al acercarse: es una asíntota. */
  unbounded: boolean;
  onBorder: boolean;
}

/** Mejora el máximo (sign = 1) o mínimo (sign = −1) de la muestra acercándose de a poco. */
function refineExtreme(
  f: SurfaceFunction,
  x: [number, number],
  y: [number, number],
  start: [number, number, number],
  cells: number,
  sign: 1 | -1,
  typical: number,
): Extreme {
  const clamp = (v: number, [low, high]: [number, number]) => Math.min(high, Math.max(low, v));
  let best = start;
  let radius = 1 / cells;
  for (let i = 0; i < 24; i++) {
    const [cx, cy] = best;
    for (let k = 0; k < 9; k++) {
      const px = clamp(cx + ((k % 3) - 1) * radius * (x[1] - x[0]), x);
      const py = clamp(cy + (Math.floor(k / 3) - 1) * radius * (y[1] - y[0]), y);
      const z = f(px, py);
      if (Number.isFinite(z) && (z - best[2]) * sign > 0) best = [px, py, z];
    }
    radius /= 2;
  }
  const before = Math.abs(start[2] - typical);
  return {
    value: best[2],
    unbounded: Math.abs(best[2] - typical) > 4 * before + 1e-9 * Math.abs(typical),
    onBorder: x.includes(best[0]) || y.includes(best[1]),
  };
}

/** Alturas de una muestra pareja: percentiles 5 y 95, y los extremos afinados. */
function measureHeights(f: SurfaceFunction, x: [number, number], y: [number, number]) {
  const n = 48;
  const points: [number, number, number][] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const px = x[0] + ((x[1] - x[0]) * i) / n;
      const py = y[0] + ((y[1] - y[0]) * j) / n;
      const z = f(px, py);
      if (Number.isFinite(z)) points.push([px, py, z]);
    }
  }
  points.sort((a, b) => a[2] - b[2]);
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  const percentile = (p: number) => points[Math.round((points.length - 1) * p)]?.[2] ?? 0;
  const [low, high] = [percentile(0.05), percentile(0.95)];
  return {
    low,
    high,
    min: refineExtreme(f, x, y, first, n, -1, low),
    max: refineExtreme(f, x, y, last, n, 1, high),
  };
}

/** Rango vertical cómodo para ver f en el dominio (ignora asíntotas). */
export function suggestZRange(
  f: SurfaceFunction,
  x: [number, number],
  y: [number, number],
): [number, number] {
  const heights = measureHeights(f, x, y);
  if (!heights) return [-5, 5];
  const core = heights.high - heights.low;
  const limit = (typical: number, extreme: Extreme) => {
    const extra = extreme.value - typical;
    const reasonable = extreme.onBorder ? Math.abs(extra) <= 3 * core : !extreme.unbounded;
    return reasonable ? extreme.value : typical + Math.sign(extra) * core * 0.5;
  };
  const cap = (value: number) => Math.min(1e9, Math.max(-1e9, value));
  let low = cap(limit(heights.low, heights.min));
  let high = cap(limit(heights.high, heights.max));
  const size = Math.max(Math.abs(low), Math.abs(high));
  if (high - low <= 1e-9 * Math.max(1, size)) {
    const margin = Math.max(2, size / 2);
    [low, high] = [low - margin, high + margin];
  }
  // Si casi parte de 0, es más claro ver el piso.
  const span = high - low;
  if (low > 0 && low < span / 4) low = 0;
  if (high < 0 && -high < span / 4) high = 0;
  const step = tickStep(high - low, 8);
  const round = (value: number) => Number((value * step).toPrecision(12)) || 0;
  return [round(Math.floor(low / step + 1e-6)), round(Math.ceil(high / step - 1e-6))];
}

/**
 * Curva donde el plano corta la superficie, en las coordenadas del plano:
 * x = k -> puntos (y, z); y = k -> puntos (x, z); z = k -> puntos (x, y).
 * Solo lo que cabe en `box`. Una curva cerrada repite su primer punto al final.
 */
export function cutCurve(f: SurfaceFunction, box: Box, axis: CutAxis, k: number): Point[][] {
  if (!isInside(box[axis], k)) return [];
  if (axis === "z") return contourCurves(f, box, [k])[0] ?? [];
  const slice = axis === "x" ? (t: number) => f(k, t) : (t: number) => f(t, k);
  const range = axis === "x" ? box.y : box.x;
  const segments = sampleFunction(slice, range, { yRange: box.z, samples: 256 });
  return segments.flatMap((points) => clipHeights(points, box.z));
}

function isInside([low, high]: [number, number], k: number): boolean {
  const margin = (high - low) * 1e-9;
  return k >= low - margin && k <= high + margin;
}

/** Deja solo las partes de la curva entre dos alturas. */
function clipHeights(points: Point[], [low, high]: [number, number]): Point[][] {
  const result: Point[][] = [];
  let current: Point[] = [];
  const finish = () => {
    if (current.length > 1) result.push(current);
    current = [];
  };
  points.forEach((point, i) => {
    const previous = points[i - 1];
    if (previous) {
      const [[x0, z0], [x1, z1]] = [previous, point];
      const cuts = [low, high]
        .filter((level) => (z0 - level) * (z1 - level) < 0)
        .map((level): [number, number] => [(level - z0) / (z1 - z0), level])
        .sort((a, b) => a[0] - b[0]);
      for (const [t, level] of cuts) {
        current.push([x0 + (x1 - x0) * t, level]);
        const goesOut = level === high ? z1 > z0 : z1 < z0;
        if (goesOut) finish();
      }
    }
    if (point[1] >= low && point[1] <= high) current.push(point);
  });
  finish();
  return result;
}

/**
 * Curvas z = nivel, en puntos (x, y), para varios niveles con una sola cuadrícula.
 * Con `resolution` menor (64) es más rápida: sirve mientras se arrastra una barra.
 */
export function contourCurves(
  f: SurfaceFunction,
  box: Box,
  levels: readonly number[],
  resolution = CONTOUR_RESOLUTION,
): Point[][][] {
  const grid = buildGrid(f, box, Math.min(400, Math.max(2, Math.round(resolution) || 2)));
  return levels.map((level) => (isInside(box.z, level) ? traceLevel(grid, box, level) : []));
}

/** Marching squares: une los cruces de cada celda y los encadena en curvas. */
function traceLevel({ vertices, cells, triangles, firstEdge }: Grid, box: Box, level: number) {
  const height = box.z[1] - box.z[0];
  const { f } = vertices;
  const known = vertices.z.length;
  // En el borde del dominio (√ cerca de 0) f se acerca al valor sin alcanzarlo del todo.
  const sign = (id: number) => {
    const g = vertices.height(id) - level;
    const zero = id >= firstEdge && id < known ? height * 1e-4 : height * 1e-10;
    return Math.abs(g) <= zero ? 0 : Math.sign(g);
  };

  const crossings = new Map<number, number>();
  const cross = (a: number, b: number) => {
    const key = edgeKey(a, b);
    let id = crossings.get(key);
    if (id === undefined) {
      const t = findCrossing(vertices, a, b, level, height * 1e-7);
      id = t === null ? -1 : vertices.add(...vertices.between(a, b, t));
      crossings.set(key, id);
    }
    return id;
  };

  const middleOnLevel = (a: number, b: number) =>
    Math.abs(vertices.between(a, b, 0.5)[2] - level) <= height * 1e-6;

  const segments = new Map<number, [number, number]>();
  const flat = new Set<number>();
  const touching = new Map<number, [number, number]>();
  const junctions = new Map<number, number>();
  const addTriangle = (a: number, b: number, c: number) => {
    const signs = [sign(a), sign(b), sign(c)];
    const total = Math.abs((signs[0] ?? 0) + (signs[1] ?? 0) + (signs[2] ?? 0));
    if (total === 3) return;
    const sides: [number, number][] = [[a, b], [b, c], [c, a]];
    const zeros = [a, b, c].filter((_, i) => signs[i] === 0);
    if (zeros.length === 3) {
      // Zona plana, o tres esquinas que calzan justo con la curva: decide el centro.
      const [[ax, ay], [bx, by], [cx, cy]] = [vertices.at(a), vertices.at(b), vertices.at(c)];
      const center = f((ax + bx + cx) / 3, (ay + by + cy) / 3) - level;
      for (const [p, q] of sides) {
        if (Math.abs(center) <= height * 1e-10) flat.add(edgeKey(p, q));
        else if (middleOnLevel(p, q)) touching.set(edgeKey(p, q), [p, q]);
      }
      return;
    }
    const [p, q] = zeros;
    if (p !== undefined && q !== undefined) {
      touching.set(edgeKey(p, q), [p, q]);
      return;
    }
    const ends = [...zeros];
    sides.forEach(([from, to], i) => {
      if ((signs[i] ?? 0) * (signs[(i + 1) % 3] ?? 0) < 0) ends.push(cross(from, to));
    });
    const [start, end] = ends;
    if (start === undefined || end === undefined || start < 0 || end < 0) return;
    segments.set(edgeKey(start, end), [start, end]);
  };

  for (let i = 0; i < cells.length; i += 4) {
    const [a = 0, b = 0, c = 0, d = 0] = [cells[i], cells[i + 1], cells[i + 2], cells[i + 3]];
    const [za, zb, zc, zd] = [a, b, c, d].map((id) => vertices.height(id) - level) as [
      number, number, number, number,
    ];
    // La mayoría de las celdas queda entera arriba o abajo del plano.
    if (Math.min(za, zb, zc, zd) > height * 1e-9) continue;
    if (Math.max(za, zb, zc, zd) < -height * 1e-9) continue;
    const corners = [a, b, c, d];
    const signs = corners.map(sign);
    const ambiguous =
      signs[0] === signs[2] && signs[1] === signs[3] && (signs[0] ?? 0) * (signs[1] ?? 0) < 0;
    // Un lado completo a la altura del plano y los otros dos vértices en lados opuestos:
    // otra curva cruza por ese lado.
    const crossedSide = signs.findIndex(
      (value, k) =>
        value === 0 &&
        signs[(k + 1) % 4] === 0 &&
        (signs[(k + 2) % 4] ?? 0) * (signs[(k + 3) % 4] ?? 0) < 0,
    );
    if (ambiguous || crossedSide >= 0) {
      // Decide el valor en el centro de la silla, no el azar de una diagonal.
      const [x, y, z] = saddlePoint(f, vertices.at(a), vertices.at(c));
      const onLevel = Math.abs(z - level) <= height * 1e-7;
      if (ambiguous ? Number.isFinite(z) : onLevel) {
        const side = [corners[crossedSide] ?? a, corners[(crossedSide + 1) % 4] ?? a] as const;
        // La celda vecina tiene que usar el mismo punto para que las curvas se unan.
        const shared = ambiguous ? undefined : junctions.get(edgeKey(...side));
        const middle = shared ?? vertices.add(x, y, onLevel ? level : z);
        if (!ambiguous) junctions.set(edgeKey(...side), middle);
        corners.forEach((corner, k) => {
          if (k !== crossedSide) addTriangle(corner, corners[(k + 1) % 4] ?? a, middle);
        });
        continue;
      }
    }
    if (sign(b) === 0 && sign(d) === 0) {
      // La curva puede ir justo por esa diagonal: se divide la celda por ahí.
      addTriangle(a, b, d);
      addTriangle(b, c, d);
    } else {
      addTriangle(a, b, c);
      addTriangle(a, c, d);
    }
  }
  for (let i = 0; i < triangles.length; i += 3) {
    addTriangle(triangles[i] ?? 0, triangles[i + 1] ?? 0, triangles[i + 2] ?? 0);
  }

  // Lados que están completos a la altura del plano, salvo los de una zona plana.
  for (const [key, [a, b]] of touching) {
    if (flat.has(key)) continue;
    const onDomainEdge = a >= firstEdge || b >= firstEdge;
    if (onDomainEdge || middleOnLevel(a, b)) segments.set(key, [a, b]);
  }
  return joinSegments([...segments.values()], (id) => [
    vertices.x[id] ?? 0,
    vertices.y[id] ?? 0,
  ]);
}

/** Punto donde f deja de subir y bajar dentro de la celda (método de Newton), o su centro. */
function saddlePoint(
  f: SurfaceFunction,
  [x0, y0]: [number, number, number],
  [x1, y1]: [number, number, number],
): [number, number, number] {
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  let [x, y] = [cx, cy];
  for (let i = 0; i < 3; i++) {
    const h = (x1 - x0) / 4 ** (i + 1);
    const v = (y1 - y0) / 4 ** (i + 1);
    const z = f(x, y);
    const [e, w, n, s] = [f(x + h, y), f(x - h, y), f(x, y + v), f(x, y - v)];
    const [gx, gy] = [(e - w) / 2, (n - s) / 2];
    const [xx, yy] = [e + w - 2 * z, n + s - 2 * z];
    const xy = (f(x + h, y + v) - f(x + h, y - v) - f(x - h, y + v) + f(x - h, y - v)) / 4;
    const determinant = xx * yy - xy * xy;
    x += (h * (gy * xy - gx * yy)) / determinant;
    y += (v * (gx * xy - gy * xx)) / determinant;
    const inside =
      Math.abs(x - cx) <= (x1 - x0) * 0.501 && Math.abs(y - cy) <= (y1 - y0) * 0.501;
    if (!inside) return [cx, cy, f(cx, cy)];
  }
  return [x, y, f(x, y)];
}

/** Encadena segmentos sueltos. En un cruce sigue derecho: dos rectas quedan como dos rectas. */
function joinSegments(segments: [number, number][], point: (id: number) => Point): Point[][] {
  const at = new Map<number, number[]>();
  segments.forEach((ends, index) => {
    for (const id of ends) {
      const list = at.get(id);
      if (list) list.push(index);
      else at.set(id, [index]);
    }
  });
  const used = new Uint8Array(segments.length);
  const other = (index: number, id: number) => {
    const [a, b] = segments[index] ?? [id, id];
    return a === id ? b : a;
  };
  const direction = (a: number, b: number): Point => {
    const [[ax, ay], [bx, by]] = [point(a), point(b)];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return [(bx - ax) / length, (by - ay) / length];
  };

  const walk = (start: number, first: number): Point[] => {
    const ids = [start];
    let index: number | undefined = first;
    while (index !== undefined) {
      used[index] = 1;
      const from: number = ids[ids.length - 1] ?? start;
      const here: number = other(index, from);
      ids.push(here);
      if (here === start) break;
      const free: number[] = (at.get(here) ?? []).filter((candidate) => !used[candidate]);
      const [dx, dy] = direction(from, here);
      let bestScore = -Infinity;
      index = undefined;
      for (const candidate of free) {
        const [ex, ey] = direction(here, other(candidate, here));
        if (dx * ex + dy * ey > bestScore) {
          bestScore = dx * ex + dy * ey;
          index = candidate;
        }
      }
    }
    return ids.map(point);
  };

  const curves: Point[][] = [];
  const startFrom = (condition: (degree: number) => boolean) => {
    for (const [id, list] of at) {
      if (!condition(list.length)) continue;
      for (const index of list) if (!used[index]) curves.push(walk(id, index));
    }
  };
  startFrom((degree) => degree % 2 === 1);
  startFrom((degree) => degree === 2);
  startFrom(() => true);
  return curves;
}

/** Alturas redondas para las curvas de nivel. */
export function contourLevels(z: [number, number], count = 8): number[] {
  const span = z[1] - z[0];
  if (!(span > 0) || !Number.isFinite(span) || count < 1) return [];
  const step = tickStep(span, count);
  const margin = span * 1e-6;
  const levels: number[] = [];
  // Sin los extremos: ahí solo está el borde de la caja.
  for (let i = Math.ceil((z[0] + margin) / step); i * step < z[1] - margin; i++) {
    levels.push(Number((i * step).toPrecision(12)) || 0);
  }
  return levels;
}

/** Frase simple sobre lo que muestra un corte. `points` es lo que devolvió cutCurve. */
export function cutDescription(
  f: SurfaceFunction,
  box: Box,
  axis: CutAxis,
  k: number,
  points: Point[][],
): string {
  const plane = `El plano ${axis} = ${formatNumber(k)}`;
  if (!isInside(box[axis], k)) return "Este corte queda fuera de la zona que se ve.";
  if (axis === "z") {
    const flat = flatPart(f, box, k);
    if (flat === "all") return `${plane} coincide con toda la superficie.`;
    if (flat === "some") return "A esta altura la superficie tiene una parte plana.";
  }
  if (points.length === 0) return axis === "z" ? emptyLevel(f, box, k, plane) : emptySlice(f, box, axis, k);

  const count = points.length;
  const [curve = []] = points;
  const straight = points.every(isStraight);
  let shape: string;
  if (points.every(isClosed)) {
    shape = count === 1 ? "una curva cerrada" : `${count} curvas cerradas`;
  } else if (count > 1) {
    const crossing = count === 2 && straight && segmentsCross(points);
    if (crossing) shape = "dos rectas que se cruzan";
    else shape = straight ? `${count} tramos rectos` : `${count} tramos de curva`;
  } else if (straight) {
    shape = "una línea recta";
  } else {
    shape = axis === "z" ? "una curva" : `una curva${describeTurns(curve, box.z)}`;
  }
  return `${plane} corta la superficie en ${shape}.`;
}

function flatPart(f: SurfaceFunction, box: Box, k: number): "all" | "some" | "none" {
  const n = 32;
  const tolerance = (box.z[1] - box.z[0]) * 1e-9;
  const same: (boolean | null)[] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const z = f(
        box.x[0] + ((box.x[1] - box.x[0]) * i) / n,
        box.y[0] + ((box.y[1] - box.y[0]) * j) / n,
      );
      same.push(Number.isFinite(z) ? Math.abs(z - k) <= tolerance : null);
    }
  }
  if (same.includes(true) && !same.includes(false)) return "all";
  const row = n + 1;
  const flat = same.some(
    (value, i) =>
      value && (i + 1) % row !== 0 && same[i + 1] && same[i + row] && same[i + row + 1],
  );
  return flat ? "some" : "none";
}

function emptyLevel(f: SurfaceFunction, box: Box, k: number, plane: string): string {
  const heights = measureHeights(f, box.x, box.y);
  if (!heights) return "Aquí la superficie no existe.";
  const tolerance = (box.z[1] - box.z[0]) * 1e-6;
  const [min, max] = [heights.min.value, heights.max.value];
  if (k === min || k === max) return `${plane} apenas toca la superficie.`;
  // Puede ser un error de redondeo o una función que se acerca sin llegar, como e^x a 0.
  if (Math.abs(k - min) <= tolerance || Math.abs(k - max) <= tolerance) {
    return `${plane} queda casi pegado a la superficie, sin cortarla.`;
  }
  if (k < min || k > max) return "A esta altura el plano no toca la superficie.";
  return "A esta altura no se ve ningún corte.";
}

function emptySlice(f: SurfaceFunction, box: Box, axis: "x" | "y", k: number): string {
  const [from, to] = axis === "x" ? box.y : box.x;
  for (let i = 0; i <= 256; i++) {
    const t = from + ((to - from) * i) / 256;
    if (Number.isFinite(axis === "x" ? f(k, t) : f(t, k))) {
      return "En este corte la superficie queda fuera de la zona que se ve.";
    }
  }
  return "En este corte la superficie no existe. Mueve el plano para encontrarla.";
}

export function isClosed(points: Point[]): boolean {
  const [first, last] = [points[0], points[points.length - 1]];
  return points.length > 3 && first?.[0] === last?.[0] && first?.[1] === last?.[1];
}

export function isStraight(points: Point[]): boolean {
  const [first, last] = [points[0], points[points.length - 1]];
  if (!first || !last) return false;
  const [dx, dy] = [last[0] - first[0], last[1] - first[1]];
  const length = Math.hypot(dx, dy);
  if (length === 0) return false;
  return points.every(
    ([x, y]) => Math.abs((x - first[0]) * dy - (y - first[1]) * dx) <= length * length * 1e-5,
  );
}

export function segmentsCross([one = [], two = []]: Point[][]): boolean {
  const [a, b, c, d] = [one[0], one[one.length - 1], two[0], two[two.length - 1]];
  if (!a || !b || !c || !d) return false;
  const side = (p: Point, q: Point, r: Point) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** Cuenta los cambios de dirección de la curva, sin considerar temblores mínimos. */
function describeTurns(points: Point[], [low, high]: [number, number]): string {
  const tolerance = (high - low) * 1e-3;
  const directions: number[] = [];
  let extreme = points[0]?.[1] ?? 0;
  for (const [, z] of points) {
    const direction = directions[directions.length - 1];
    if (direction !== undefined && (z - extreme) * direction >= 0) extreme = z;
    else if (Math.abs(z - extreme) > tolerance) {
      directions.push(Math.sign(z - extreme));
      extreme = z;
    }
  }
  if (directions.length === 2) {
    return directions[0] === 1 ? " que sube y después baja" : " que baja y después sube";
  }
  if (directions.length < 2) return "";
  return directions.length === 3 ? " que sube y baja" : " que sube y baja varias veces";
}
