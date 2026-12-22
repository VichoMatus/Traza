import { buildFigure, type SpaceFunction } from "./implicit";
import type { Box, SurfaceMesh } from "./surface";

/**
 * Sólidos encerrados entre superficies, como los que se usan para calcular volúmenes.
 *
 * Cada superficie parte el espacio en dos lados. Una zona es el conjunto de puntos que están
 * del mismo lado de todas; está encerrada si no llega al borde de la caja donde se busca.
 */
export interface Boundary {
  /** Vale 0 en la superficie. */
  f: SpaceFunction;
  /** z = h(x, y): permite saber la altura sin buscarla. */
  height: ((x: number, y: number) => number) | null;
  /** La ecuación menciona la z. */
  usesZ: boolean;
  /** Si f se alargó fuera de su dominio: dónde existe de verdad. */
  exists?: SpaceFunction;
}

export interface Region {
  /** 1 o −1 por superficie: de qué lado queda la zona. */
  signs: number[];
  /** Caja que contiene la zona, con un poco de margen. */
  box: Box;
  /** Distingue esta zona de otras que están del mismo lado de todo, o null si es la única. */
  owns: ((x: number, y: number, z: number) => boolean) | null;
  /** Cantidad de puntos de prueba que cayeron dentro. */
  points: number;
}

type Vector = [number, number, number];
type Range = [number, number];

const GRID = 34;
const SIZES = [1.1, 2.2, 4.5, 8, 13, 21, 34];
/** Más zonas que estas ya no se pueden elegir con comodidad. */
export const MAX_REGIONS = 4;

/** Paredes x = 0, y = 0, z = 0 del primer octante. */
export const OCTANT_WALLS: readonly Boundary[] = [
  { f: (x) => x, height: null, usesZ: false },
  { f: (_x, y) => y, height: null, usesZ: false },
  { f: (_x, _y, z) => z, height: () => 0, usesZ: true },
];

/**
 * Busca las zonas encerradas, de mayor a menor. Prueba cajas cada vez más grandes: las chicas
 * muestran bien las figuras pequeñas y las grandes alcanzan las que se extienden.
 * Con `octant`, las tres últimas superficies son OCTANT_WALLS.
 */
export function findRegions(boundaries: readonly Boundary[], octant: boolean): Region[] {
  for (const stretch of [1, 4, 16]) {
    let best: Region[] = [];
    let idle = 0;
    for (const size of SIZES) {
      const found = searchBox(boundaries, octant, size, size * stretch);
      if (found.length > best.length && (best.length === 0 || found.length <= MAX_REGIONS)) {
        best = found;
        idle = 0;
      } else if (best.length > 0 && ++idle === 2) break;
    }
    if (best.length > 0) return best.slice(0, MAX_REGIONS);
  }
  return [];
}

function searchBox(boundaries: readonly Boundary[], octant: boolean, size: number, top: number): Region[] {
  const n = GRID;
  // Corrida respecto del centro para no caer justo sobre planos como x = 0 o z = 1.
  const place = (i: number, limit: number) =>
    octant ? ((i + 0.4871) / n) * limit : (((i + 0.4871) / n) * 2 - 1) * limit;
  const xy = Array.from({ length: n }, (_, i) => place(i, size));
  const zs = Array.from({ length: n }, (_, i) => place(i, top));
  const total = n ** 3;

  // De qué lado de cada superficie está cada punto, un bit por superficie; −1 si no se sabe.
  const sides = new Int32Array(total);
  const active = octant ? boundaries.slice(0, -OCTANT_WALLS.length) : boundaries;
  active.forEach(({ f, height, usesZ }, bit) => {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const [x, y] = [xy[i] ?? 0, xy[j] ?? 0];
        const shared = height ? height(x, y) : usesZ ? null : f(x, y, 0);
        for (let k = 0; k < n; k++) {
          const id = i + n * (j + n * k);
          const z = zs[k] ?? 0;
          const value = shared === null ? f(x, y, z) : height ? z - shared : shared;
          if (Number.isNaN(value)) sides[id] = -1;
          else if (value > 0 && sides[id] !== -1) sides[id] = (sides[id] ?? 0) | (1 << bit);
        }
      }
    }
  });

  const steps = [1, -1, n, -n, n * n, -n * n];
  const coordinates = (id: number) => [id % n, Math.floor(id / n) % n, Math.floor(id / (n * n))] as const;
  const onBorder = (i: number) => i === n - 1 || (i === 0 && !octant);
  /** Vecino en una dirección, o -1 si se sale. */
  const neighbor = (id: number, direction: number) => {
    const at = coordinates(id)[direction >> 1] ?? 0;
    if (direction % 2 === 0 ? at === n - 1 : at === 0) return -1;
    return id + (steps[direction] ?? 0);
  };

  const extended = active.flatMap(({ exists }) => exists ?? []);
  /** Una zona que se sale del dominio, como bajo el borde de una raíz, no está cerrada de verdad. */
  const real = (id: number) => {
    if (extended.length === 0) return true;
    const [i, j, k] = coordinates(id);
    return extended.every((exists) => !Number.isNaN(exists(xy[i] ?? 0, xy[j] ?? 0, zs[k] ?? 0)));
  };

  const owner = new Int32Array(total).fill(-1);
  const groups: { side: number; ids: number[]; open: boolean; core: boolean }[] = [];
  for (let start = 0; start < total; start++) {
    const side = sides[start] ?? -1;
    if (side === -1 || owner[start] !== -1) continue;
    const group = { side, ids: [start], open: false, core: false };
    owner[start] = groups.length;
    for (let next = 0; next < group.ids.length; next++) {
      const id = group.ids[next] ?? 0;
      if (coordinates(id).some(onBorder) || !real(id)) group.open = true;
      let same = 0;
      for (let d = 0; d < 6; d++) {
        const other = neighbor(id, d);
        if (other === -1) {
          // En el octante la pared toca la caja: cuenta como parte de la zona.
          if (octant && d % 2 === 1) same++;
          continue;
        }
        if (sides[other] !== side) continue;
        same++;
        if (owner[other] !== -1) continue;
        owner[other] = groups.length;
        group.ids.push(other);
      }
      // Sin un punto rodeado por los suyos es solo la punta suelta de otra zona.
      if (same === 6) group.core = true;
    }
    groups.push(group);
  }

  const solid = groups.filter((group) => group.core);
  return solid
    .filter((group) => !group.open)
    .sort((a, b) => b.ids.length - a.ids.length)
    .map((group) => {
      const box = surround(group.ids.map(coordinates), xy, zs, octant);
      const twins = solid.filter((other) => other !== group && other.side === group.side);
      return {
        signs: boundaries.map((_, bit) => (bit >= active.length || group.side & (1 << bit) ? 1 : -1)),
        box,
        owns: twins.length > 0 ? nearest(group.ids, twins.flatMap((twin) => twin.ids)) : null,
        points: group.ids.length,
      };
    });

  /** Decide por cercanía si un punto es de esta zona o de una gemela. */
  function nearest(own: number[], others: number[]) {
    const label = new Int8Array(total);
    let queue: number[] = [];
    for (const id of own) { label[id] = 1; queue.push(id); }
    for (const id of others) { label[id] = 2; queue.push(id); }
    while (queue.length > 0) {
      const following: number[] = [];
      for (const id of queue) {
        for (let d = 0; d < 6; d++) {
          const other = neighbor(id, d);
          if (other === -1 || label[other]) continue;
          label[other] = label[id] ?? 0;
          following.push(other);
        }
      }
      queue = following;
    }
    const index = (value: number, limit: number) => {
      const t = octant ? value / limit : (value / limit + 1) / 2;
      return Math.min(n - 1, Math.max(0, Math.round(t * n - 0.4871)));
    };
    return (x: number, y: number, z: number) =>
      label[index(x, size) + n * (index(y, size) + n * index(z, top))] === 1;
  }
}

/** Caja alrededor de los puntos. El margen deja espacio para las puntas afiladas. */
function surround(
  points: (readonly [number, number, number])[],
  xy: number[],
  zs: number[],
  octant: boolean,
): Box {
  const range = (axis: 0 | 1 | 2, places: number[]): Range => {
    let [low, high] = [Infinity, -Infinity];
    for (const point of points) {
      low = Math.min(low, point[axis]);
      high = Math.max(high, point[axis]);
    }
    const step = (places[1] ?? 0) - (places[0] ?? 0);
    const margin = step * (2 + (high - low) * 0.12);
    const from = (places[low] ?? 0) - margin;
    return [octant ? Math.max(-step * 0.3, from) : from, (places[high] ?? 0) + margin];
  };
  return { x: range(0, xy), y: range(1, xy), z: range(2, zs) };
}

export interface Face {
  /** Superficie a la que pertenece. */
  boundary: number;
  /** Triángulos: x y z de cada vértice. */
  positions: Float32Array;
  normals: Float32Array;
}

export interface SolidMesh {
  faces: Face[];
  /** Bordes donde se juntan dos caras, en pares de puntos. */
  edges: Float32Array;
  /** Caja justa del sólido. */
  box: Box;
}

/** Caras del sólido: cada superficie, recortada por las demás. */
export function buildSolid(boundaries: readonly Boundary[], region: Region, n = 36): SolidMesh {
  const { box, signs, owns } = region;
  const reach = Math.max(...(["x", "y", "z"] as const).map((axis) => box[axis][1] - box[axis][0]));
  const inward = boundaries.map(({ f }, i): SpaceFunction => (x, y, z) => (signs[i] ?? 1) * f(x, y, z));
  const zero = inward.map((g) => typicalSize(g, box) * 1e-5);
  const gradients = inward.map((g) => gradient(g, reach * 1e-5));
  const edges: number[] = [];
  const tight: Box = { x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity] };

  const faces = inward.map((g, own): Face => {
    const boundary = boundaries[own];
    const mesh = (boundary && quickMesh(boundary, g, box)) ?? buildFigure(g, box, n);
    const positions: number[] = [];
    const normals: number[] = [];
    const vertex = (i: number): Vector => {
      const at = 3 * (mesh.indices[i] ?? 0);
      return [mesh.positions[at] ?? 0, mesh.positions[at + 1] ?? 0, mesh.positions[at + 2] ?? 0];
    };
    for (let t = 0; t < mesh.indices.length; t += 3) {
      // cuts[i]: superficie que cortó el lado que sale del vértice i, o -1.
      let polygon: Corner[] = [0, 1, 2].map((c) => ({ point: vertex(t + c), cut: -1 }));
      for (let other = 0; other < inward.length && polygon.length > 0; other++) {
        const limit = inward[other];
        if (other === own || !limit) continue;
        const values = polygon.map(({ point }) => limit(...point));
        const flat = zero[other] ?? 0;
        if (values.every((value) => Math.abs(value) <= flat)) {
          // Dos superficies pegadas: se dibuja solo la primera, y solo si hay sólido debajo.
          if (other < own || !hasInside(polygon, own)) polygon = [];
          continue;
        }
        polygon = clip(polygon, values, limit, flat, other);
      }
      if (polygon.length < 3) continue;
      if (owns && !owns(...center(polygon))) continue;
      const points = polygon.map(({ point }) => point);
      const facing = cross(points[0], points[1], points[2]);
      const smooth = points.map((point) => {
        const normal = gradients[own]?.(...point) ?? facing;
        const length = Math.hypot(...normal);
        if (!Number.isFinite(length) || length === 0) return facing;
        const size = dot(normal, facing) < 0 ? -length : length;
        return normal.map((value) => value / size) as Vector;
      });
      for (let i = 1; i + 1 < points.length; i++) {
        for (const c of [0, i, i + 1]) {
          positions.push(...(points[c] ?? facing));
          normals.push(...(smooth[c] ?? facing));
        }
      }
      polygon.forEach(({ point, cut }, i) => {
        (["x", "y", "z"] as const).forEach((axis, a) => {
          tight[axis][0] = Math.min(tight[axis][0], point[a] ?? 0);
          tight[axis][1] = Math.max(tight[axis][1], point[a] ?? 0);
        });
        const next = polygon[(i + 1) % polygon.length];
        // Cada borde aparece en sus dos caras: basta con una.
        if (cut > own && next) edges.push(...point, ...next.point);
      });
    }
    return { boundary: own, positions: new Float32Array(positions), normals: new Float32Array(normals) };
  });
  const visible = faces.filter((face) => face.positions.length > 0);
  const cell = reach / n;
  for (const [a, axis] of (["x", "y", "z"] as const).entries()) {
    if (visible.length === 0) break;
    tight[axis] = [reachEnd(a, -1), reachEnd(a, 1)];
  }
  return { faces: visible, edges: new Float32Array(edges), box: tight };

  /** Hasta dónde llega el sólido en un eje: parte del vértice más lejano y busca la punta exacta. */
  function reachEnd(axis: number, way: 1 | -1): number {
    let best: Vector = [0, 0, 0];
    let far = -Infinity;
    for (const { positions } of visible) {
      for (let i = 0; i < positions.length; i += 3) {
        const value = way * (positions[i + axis] ?? 0);
        if (value <= far) continue;
        far = value;
        best = [positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0];
      }
    }
    for (let step = cell; step > cell * 1e-4; ) {
      let moved = false;
      for (const u of [0, -1, 1]) {
        for (const v of [0, -1, 1]) {
          for (const push of [1, 0.25, 0.06, 0.015]) {
            const next: Vector = [...best];
            next[axis] = (next[axis] ?? 0) + way * push * step;
            next[(axis + 1) % 3] = (next[(axis + 1) % 3] ?? 0) + u * step;
            next[(axis + 2) % 3] = (next[(axis + 2) % 3] ?? 0) + v * step;
            if (!inward.every((g) => g(...next) > 0) || (owns && !owns(...next))) continue;
            best = next;
            moved = true;
            break;
          }
        }
      }
      if (!moved) step /= 2;
    }
    return best[axis] ?? 0;
  }

  function hasInside(polygon: Corner[], own: number): boolean {
    const [x, y, z] = center(polygon);
    const direction = gradients[own]?.(x, y, z) ?? [0, 0, 0];
    const length = Math.hypot(...direction) || 1;
    const step = (reach * 1e-3) / length;
    const point: Vector = [x + direction[0] * step, y + direction[1] * step, z + direction[2] * step];
    return inward.every((g) => g(...point) > 0);
  }
}

/** Malla directa para planos y alturas z = h(x, y): mucho más rápida que la general. */
function quickMesh({ f, height, exists }: Boundary, inward: SpaceFunction, box: Box): SurfaceMesh | null {
  const ranges = [box.x, box.y, box.z] as const;
  const middle = ranges.map(([from, to]) => (from + to) / 2) as Vector;
  const slope = [0, 1, 2].map((axis) => {
    const ends = ranges[axis]?.map((end) => f(...(middle.map((v, a) => (a === axis ? end : v)) as Vector)));
    const [low = 0, high = 0] = ends ?? [];
    return (high - low) / ((ranges[axis]?.[1] ?? 1) - (ranges[axis]?.[0] ?? 0));
  }) as Vector;
  const level = f(...middle) - dot(slope, middle);
  const scale = Math.max(...slope.map((value, axis) => Math.abs(value * ((ranges[axis]?.[1] ?? 0) - (ranges[axis]?.[0] ?? 0)))));
  const isPlane = scale > 0 && [0.13, 0.37, 0.61, 0.89].every((t, i) => {
    const point = ranges.map(([a, b], axis) => a + (b - a) * ((t * (axis + 1) + i * 0.21) % 1)) as Vector;
    return Math.abs(f(...point) - dot(slope, point) - level) < scale * 1e-9;
  });
  // Una raíz cae vertical en su borde: ahí hace falta la malla general.
  if (!isPlane && (!height || exists)) return null;

  const up = isPlane ? slope.reduce((best, value, axis) => (Math.abs(value) > Math.abs(slope[best] ?? 0) ? axis : best), 0) : 2;
  const [across, along] = [(up + 1) % 3, (up + 2) % 3];
  const n = 44;
  const positions = new Float32Array(3 * (n + 1) ** 2);
  const place = (axis: number, i: number) => {
    const [from, to] = ranges[axis] ?? [0, 0];
    return from + ((to - from) * i) / n;
  };
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const point: Vector = [0, 0, 0];
      point[across] = place(across, i);
      point[along] = place(along, j);
      point[up] = isPlane ? -(level + dot(slope, point)) / (slope[up] ?? 1) : (height?.(point[0], point[1]) ?? NaN);
      positions.set(point, 3 * (i + (n + 1) * j));
    }
  }
  const above = middle.map((v, axis) => (axis === up ? (ranges[up]?.[1] ?? 0) : v)) as Vector;
  const below = middle.map((v, axis) => (axis === up ? (ranges[up]?.[0] ?? 0) : v)) as Vector;
  const faceUp = inward(...above) > inward(...below);
  const [low, high] = ranges[up] ?? [0, 0];
  const indices: number[] = [];
  const add = (a: number, b: number, c: number) => {
    const heights = [a, b, c].map((id) => positions[3 * id + up] ?? NaN);
    // Fuera de la caja no hay sólido.
    if (!heights.every(Number.isFinite) || heights.every((v) => v < low) || heights.every((v) => v > high)) return;
    if (faceUp) indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const id = i + (n + 1) * j;
      add(id, id + 1, id + n + 2);
      add(id, id + n + 2, id + n + 1);
    }
  }
  return { positions, indices: new Uint32Array(indices) };
}

interface Corner {
  point: Vector;
  cut: number;
}

/** Deja la parte del polígono donde limit > flat. */
function clip(polygon: Corner[], values: number[], limit: SpaceFunction, flat: number, id: number): Corner[] {
  const inside = values.map((value) => value > flat);
  if (inside.every(Boolean)) return polygon;
  if (!inside.some(Boolean)) return [];
  const result: Corner[] = [];
  polygon.forEach((corner, i) => {
    const j = (i + 1) % polygon.length;
    const next = polygon[j];
    if (inside[i]) result.push(corner);
    if (!next || inside[i] === inside[j]) return;
    let [good, bad] = inside[i] ? [corner.point, next.point] : [next.point, corner.point];
    for (let step = 0; step < 18; step++) {
      const half: Vector = [(good[0] + bad[0]) / 2, (good[1] + bad[1]) / 2, (good[2] + bad[2]) / 2];
      if (limit(...half) > flat) good = half;
      else bad = half;
    }
    // Al salir empieza el lado nuevo; al entrar sigue el que ya estaba.
    result.push({ point: good, cut: inside[i] ? id : corner.cut });
  });
  return result;
}

function center(polygon: Corner[]): Vector {
  const sum: Vector = [0, 0, 0];
  for (const { point } of polygon) point.forEach((value, axis) => (sum[axis] = (sum[axis] ?? 0) + value));
  return sum.map((value) => value / polygon.length) as Vector;
}

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Dirección perpendicular al triángulo a, b, c, de largo 1. */
function cross(a: Vector = [0, 0, 0], b: Vector = a, c: Vector = a): Vector {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const normal: Vector = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.hypot(...normal) || 1;
  return [normal[0] / length, normal[1] / length, normal[2] / length];
}

function gradient(f: SpaceFunction, h: number): (x: number, y: number, z: number) => Vector {
  return (x, y, z) => [
    f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h),
  ];
}

function typicalSize(f: SpaceFunction, { x, y, z }: Box): number {
  let [sum, count] = [0, 0];
  const at = ([from, to]: Range, i: number) => from + ((to - from) * (i + 0.37)) / 5;
  for (let i = 0; i < 125; i++) {
    const value = Math.abs(f(at(x, i % 5), at(y, Math.floor(i / 5) % 5), at(z, Math.floor(i / 25))));
    if (Number.isFinite(value)) [sum, count] = [sum + value, count + 1];
  }
  return count > 0 ? sum / count : 0;
}

/** Volumen de la zona: suma los largos en z, luego en y, luego en x. `box` es la caja justa. */
export function solidVolume(boundaries: readonly Boundary[], region: Region, box: Box): number {
  const { signs, owns } = region;
  const loose = ([from, to]: Range): Range => [from - (to - from) * 0.013, to + (to - from) * 0.017];
  const [xs, ys, zs] = [loose(box.x), loose(box.y), loose(box.z)];
  const inside = (x: number, y: number, z: number) =>
    boundaries.every(({ f }, i) => (signs[i] ?? 1) * f(x, y, z) > 0) && (!owns || owns(x, y, z));

  const length = (x: number, y: number): number => {
    const stops: number[] = [];
    for (const { f, height, usesZ } of boundaries) {
      if (height) stops.push(height(x, y));
      else if (usesZ) stops.push(...roots((z) => f(x, y, z), zs));
    }
    const heights = stops.filter((z) => z > zs[0] && z < zs[1]).sort((a, b) => a - b);
    let sum = 0;
    for (let i = 0; i + 1 < heights.length; i++) {
      const [low = 0, high = 0] = [heights[i], heights[i + 1]];
      if (high - low > 1e-12 && inside(x, y, (low + high) / 2)) sum += high - low;
    }
    return sum;
  };
  // En y se corta donde empieza una pared o donde dos techos se cruzan.
  const heights = boundaries.flatMap(({ height }) => height ?? []);
  const walls = boundaries.filter(({ usesZ }) => !usesZ);
  const stops = (x: number) => [
    ...walls.flatMap(({ f }) => roots((y) => f(x, y, 0), ys)),
    ...heights.flatMap((one, i) =>
      heights.slice(i + 1).flatMap((other) => roots((y) => one(x, y) - other(x, y), ys)),
    ),
  ];
  return integrate((x) => integrate((y) => length(x, y), ys, stops(x)), xs);
}

/** Puntos donde g cambia de signo. */
function roots(g: (t: number) => number, [from, to]: Range): number[] {
  const n = 24;
  const found: number[] = [];
  let [t, value] = [from, g(from)];
  for (let i = 1; i <= n; i++) {
    const next = from + ((to - from) * i) / n;
    const after = g(next);
    if (value > 0 !== after > 0) {
      const positive = value > 0;
      found.push(bisect((s) => g(s) > 0 === positive, t, next, 30));
    }
    [t, value] = [next, after];
  }
  return found;
}

/** Último punto donde se cumple `test`, que se cumple en `yes` y no en `no`. */
function bisect(test: (t: number) => boolean, yes: number, no: number, steps: number): number {
  for (let i = 0; i < steps; i++) {
    const half = (yes + no) / 2;
    if (test(half)) yes = half;
    else no = half;
  }
  return (yes + no) / 2;
}

/** Puntos y pesos de Gauss-Legendre en [−1, 1]. */
const GAUSS = Array.from({ length: 20 }, (_, i): [number, number] => {
  const n = 20;
  let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
  let slope = 1;
  for (let step = 0; step < 8; step++) {
    let [before, now] = [1, x];
    for (let k = 2; k <= n; k++) [before, now] = [now, ((2 * k - 1) * x * now - (k - 1) * before) / k];
    slope = (n * (x * now - before)) / (x * x - 1);
    x -= now / slope;
  }
  return [x, 2 / ((1 - x * x) * slope * slope)];
});

/** Integral de una función que vale 0 fuera de unos pocos tramos. `stops`: dónde cambia de forma. */
function integrate(g: (t: number) => number, [from, to]: Range, stops: number[] = []): number {
  const marks = [from, ...stops.filter((t) => t > from && t < to).sort((a, b) => a - b), to];
  const test = (t: number) => g(t) > 0;
  let sum = 0;
  marks.forEach((low, m) => {
    const high = marks[m + 1];
    if (high === undefined || high - low < (to - from) * 1e-9) return;
    const n = Math.max(3, Math.ceil((22 * (high - low)) / (to - from)));
    const at = (i: number) => low + ((high - low) * (i + 0.5)) / n;
    const positive = Array.from({ length: n }, (_, i) => test(at(i)));
    for (let i = 0; i < n; i++) {
      if (!positive[i]) continue;
      const start = bisect(test, at(i), i === 0 ? low : at(i - 1), 16);
      while (positive[i + 1]) i++;
      const end = bisect(test, at(i), i === n - 1 ? high : at(i + 1), 16);
      const [middle, half] = [(start + end) / 2, (end - start) / 2];
      for (const [place, weight] of GAUSS) sum += g(middle + half * place) * weight * half;
    }
  });
  return sum;
}
