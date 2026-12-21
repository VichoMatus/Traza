import { formatNumber } from "./format";
import type { Point } from "./sample";
import {
  contourCurves,
  isClosed,
  isStraight,
  segmentsCross,
  type Box,
  type CutAxis,
  type SurfaceMesh,
} from "./surface";

/** Figuras dadas por una ecuación, como x² + y² + z² = r²: los puntos donde f vale 0. */
export type SpaceFunction = (x: number, y: number, z: number) => number;
type Vector = [number, number, number];

/** Los 6 tetraedros de un cubo. El vértice i está en (i & 1, i & 2, i & 4). */
const TETRAHEDRA = [
  [0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7],
] as const;

/** Malla de f = 0 dentro de la caja (método de los tetraedros). */
export function buildFigure(f: SpaceFunction, box: Box, n = 40): SurfaceMesh {
  const side = n + 1;
  const place = (range: [number, number], i: number) => range[0] + ((range[1] - range[0]) * i) / n;
  const at = (id: number): Vector => [
    place(box.x, id % side),
    place(box.y, Math.floor(id / side) % side),
    place(box.z, Math.floor(id / (side * side))),
  ];
  const values = new Float64Array(side ** 3);
  for (let id = 0; id < values.length; id++) values[id] = f(...at(id));
  const value = (id: number) => values[id] ?? NaN;

  const positions: number[] = [];
  const indices: number[] = [];
  const crossings = new Map<number, number>();
  /** Vértice donde la figura cruza el lado a-b, o -1 si es un salto y no un cruce. */
  const cross = (a: number, b: number): number => {
    const key = Math.min(a, b) * values.length + Math.max(a, b);
    const known = crossings.get(key);
    if (known !== undefined) return known;
    const point = findZero(f, at(a), at(b), value(a), value(b));
    const id = point ? positions.length / 3 : -1;
    if (point) positions.push(...point);
    crossings.set(key, id);
    return id;
  };
  const vertex = (id: number): Vector => [
    positions[3 * id] ?? 0, positions[3 * id + 1] ?? 0, positions[3 * id + 2] ?? 0,
  ];
  /** Agrega un triángulo con la cara hacia donde f es positiva. */
  const add = (a: number, b: number, c: number, outward: Vector) => {
    if (a < 0 || b < 0 || c < 0) return;
    const [p, q, r] = [vertex(a), vertex(b), vertex(c)];
    const [u, v] = [subtract(q, p), subtract(r, p)];
    const normal: Vector = [
      u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0],
    ];
    if (dot(normal, normal) === 0) return;
    if (dot(normal, outward) >= 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  };

  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const base = i + side * (j + side * k);
        const corner = (c: number) =>
          base + (c & 1) + (c & 2 ? side : 0) + (c & 4 ? side * side : 0);
        let positive = 0;
        for (let c = 0; c < 8; c++) if (value(corner(c)) >= 0) positive++;
        if (positive === 0 || positive === 8) continue;
        for (const tetrahedron of TETRAHEDRA) {
          const ids = tetrahedron.map(corner);
          if (!ids.every((id) => Number.isFinite(value(id)))) continue;
          const over = ids.filter((id) => value(id) >= 0);
          const under = ids.filter((id) => value(id) < 0);
          const [o1, o2] = over;
          const [u1, u2] = under;
          if (o1 === undefined || u1 === undefined) continue;
          const outward = subtract(middle(over.map(at)), middle(under.map(at)));
          if (o2 !== undefined && u2 !== undefined && over.length === 2) {
            const [a, b, c, d] = [cross(o1, u1), cross(o1, u2), cross(o2, u2), cross(o2, u1)];
            add(a, b, c, outward);
            add(a, c, d, outward);
          } else {
            const [one, others] = over.length === 1 ? [o1, under] : [u1, over];
            const [a = -1, b = -1, c = -1] = others.map((id) => cross(one, id));
            add(a, b, c, outward);
          }
        }
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const middle = (points: Vector[]): Vector => {
  const sum = points.reduce<Vector>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]);
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
};

function findZero(f: SpaceFunction, a: Vector, b: Vector, fa: number, fb: number): Vector | null {
  const point = (t: number): Vector => [
    a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
  ];
  const limit = Math.max(Math.abs(fa), Math.abs(fb));
  let [low, high, flow, fhigh] = [0, 1, fa, fb];
  let [t, ft] = [0, fa];
  for (let i = 0; i < 12; i++) {
    // Alterna una recta entre los extremos (rápida) con la mitad (segura).
    t = i % 3 === 2 ? (low + high) / 2 : low - (flow * (high - low)) / (fhigh - flow);
    ft = f(...point(t));
    if (!Number.isFinite(ft)) return null;
    if (Math.abs(ft) <= limit * 1e-6) return point(t);
    if (ft >= 0 === flow >= 0) [low, flow] = [t, ft];
    else [high, fhigh] = [t, ft];
  }
  // En un salto o asíntota, como 1/x, f no se acerca a 0.
  return Math.abs(ft) < limit * 0.05 ? point(t) : null;
}

/** Dirección perpendicular a la figura en un punto. */
export function figureNormal(f: SpaceFunction, box: Box): (x: number, y: number, z: number) => Vector {
  const h = (box.x[1] - box.x[0]) * 1e-5;
  return (x, y, z) => [
    f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h),
  ];
}

const PLANE_AXES = { x: ["y", "z"], y: ["x", "z"], z: ["x", "y"] } as const;

function onPlane(f: SpaceFunction, axis: CutAxis, k: number) {
  if (axis === "x") return (u: number, v: number) => f(k, u, v);
  if (axis === "y") return (u: number, v: number) => f(u, k, v);
  return (u: number, v: number) => f(u, v, k);
}

/** Tamaño típico de f en el plano: define qué cuenta como "cero". */
function typicalSize(g: (u: number, v: number) => number, x: [number, number], y: [number, number]) {
  const sizes: number[] = [];
  for (let i = 0; i <= 12; i++) {
    for (let j = 0; j <= 12; j++) {
      const size = Math.abs(g(x[0] + ((x[1] - x[0]) * i) / 12, y[0] + ((y[1] - y[0]) * j) / 12));
      if (Number.isFinite(size)) sizes.push(size);
    }
  }
  sizes.sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)] ?? 0;
}

/** Corte de la figura con un plano, en las mismas coordenadas que cutCurve. */
export function cutFigure(
  f: SpaceFunction,
  box: Box,
  axis: CutAxis,
  k: number,
  resolution?: number,
): Point[][] {
  const [across, up] = PLANE_AXES[axis];
  const g = onPlane(f, axis, k);
  const size = typicalSize(g, box[across], box[up]);
  if (size === 0) return [];
  return contourCurves(g, { x: box[across], y: box[up], z: [-size, size] }, [0], resolution)[0] ?? [];
}

export function describeFigureCut(
  f: SpaceFunction,
  box: Box,
  axis: CutAxis,
  k: number,
  points: Point[][],
): string {
  const plane = `El plano ${axis} = ${formatNumber(k)}`;
  if (points.length === 0) {
    const [across, up] = PLANE_AXES[axis];
    const g = onPlane(f, axis, k);
    const [u, v] = [box[across], box[up]];
    const flat = [0.13, 0.37, 0.61, 0.89].every(
      (t) => g(u[0] + (u[1] - u[0]) * t, v[0] + (v[1] - v[0]) * (1 - t * t)) === 0,
    );
    return flat ? `${plane} coincide con la figura.` : "Aquí no se ve ningún corte. Mueve k para encontrar la figura.";
  }
  const [first = []] = points;
  const count = points.length;
  let shape: string;
  if (points.every(isClosed)) {
    const radius = count === 1 ? circleRadius(first) : null;
    if (radius !== null) shape = `un círculo de radio ${formatNumber(radius)}`;
    else shape = count === 1 ? "una curva cerrada" : `${count} curvas cerradas`;
  } else if (points.every(isStraight)) {
    if (count === 1) shape = "una línea recta";
    else shape = count === 2 && segmentsCross(points) ? "dos rectas que se cruzan" : `${count} líneas rectas`;
  } else shape = count === 1 ? "una curva" : `${count} curvas`;
  return `${plane} corta la figura en ${shape}.`;
}

/** Radio, si la curva cerrada es un círculo. */
function circleRadius(points: Point[]): number | null {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [cx, cy, radius] = [(left + right) / 2, (low + high) / 2, (right - left) / 2];
  const round = points.every(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - radius) <= radius * 0.004);
  return round ? radius : null;
}
