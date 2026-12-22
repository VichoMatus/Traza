import { EXAMPLES_SOLID, type ExampleSolid } from "@/lib/data/examplesSolid";
import { MAX_SOURCE } from "@/lib/math/latex";
import type { Compiled, Scope } from "@/lib/math/expression";
import {
  MAX_REGIONS,
  OCTANT_WALLS,
  buildSolid,
  findRegions,
  solidVolume,
  type Boundary,
  type SolidMesh,
} from "@/lib/math/solid";
import type { Box } from "@/lib/math/surface";
import { tickStep } from "@/lib/math/view";
import { isRecord, readNumber } from "@/lib/state/share";
import { INITIAL, PARAMETER_LIMIT, compileSurface, parse3D, type State3D } from "./model";

export const MAX_SURFACES = 6;

export interface SolidSurface {
  /** También define su color. */
  id: number;
  /** Lo que se ve en el campo. */
  latex: string;
  /** Última versión correcta, o "" si todavía no hay. */
  drawn: string;
}

export interface SolidState {
  surfaces: SolidSurface[];
  octant: boolean;
  parameters: Scope;
  /** Zona elegida cuando hay varias. */
  region: number;
  /** Mostrar también las superficies completas. */
  whole: boolean;
}

export function solidFromExample(example: ExampleSolid): SolidState {
  return {
    surfaces: example.surfaces.map((latex, id) => ({ id, latex, drawn: latex })),
    octant: example.octant,
    parameters: { ...example.parameters },
    region: example.region ?? 0,
    whole: false,
  };
}

const FIRST: ExampleSolid = EXAMPLES_SOLID[0] ?? {
  id: "octante", name: "Primer octante", surfaces: ["z=4-x^2-y"], octant: true, explanation: "",
};
export const INITIAL_SOLID: SolidState = solidFromExample(FIRST);

/** Estado de toda la sección: los dos modos conviven, así cambiar de uno a otro no borra nada. */
export interface SectionState3D {
  mode: "superficie" | "solido";
  surface: State3D;
  solid: SolidState;
}

export const INITIAL_SECTION: SectionState3D = {
  mode: "superficie",
  surface: INITIAL,
  solid: INITIAL_SOLID,
};

export function parseSection(raw: unknown): SectionState3D | null {
  if (!isRecord(raw)) return null;
  // Los enlaces antiguos traen solo la superficie.
  const surface = parse3D(isRecord(raw.surface) ? raw.surface : raw);
  const solid = parseSolid(raw.solid);
  if (!surface && !solid) return null;
  return {
    mode: raw.mode === "solido" && solid ? "solido" : "superficie",
    surface: surface ?? INITIAL,
    solid: solid ?? INITIAL_SOLID,
  };
}

/** Aquí la k no mueve ningún plano: puede ser una letra más. */
export const compileBoundary = (latex: string) => compileSurface(latex, { allowK: true });

export function withSurface(state: SolidState, id: number, latex: string): SolidState {
  const drawn = compileBoundary(latex).ok || !latex.trim() ? latex.trim() : null;
  return {
    ...state,
    region: drawn === null ? state.region : 0,
    surfaces: state.surfaces.map((surface) =>
      surface.id === id ? { ...surface, latex, drawn: drawn ?? surface.drawn } : surface,
    ),
  };
}

export function addSurface(state: SolidState): SolidState {
  const id = [0, 1, 2, 3, 4, 5].find((free) => state.surfaces.every((item) => item.id !== free));
  if (id === undefined) return state;
  return { ...state, surfaces: [...state.surfaces, { id, latex: "", drawn: "" }] };
}

export function removeSurface(state: SolidState, id: number): SolidState {
  return { ...state, region: 0, surfaces: state.surfaces.filter((surface) => surface.id !== id) };
}

export function parseSolid(raw: unknown): SolidState | null {
  if (!isRecord(raw) || !Array.isArray(raw.surfaces)) return null;
  const surfaces: SolidSurface[] = [];
  for (const item of raw.surfaces.slice(0, MAX_SURFACES) as unknown[]) {
    if (!isRecord(item) || typeof item.latex !== "string" || item.latex.length > MAX_SOURCE) continue;
    const valid = [item.latex, item.drawn].find(
      (value): value is string =>
        typeof value === "string" && value.length <= MAX_SOURCE && compileBoundary(value).ok,
    );
    const id = readNumber(item.id, surfaces.length, 0, MAX_SURFACES - 1);
    if (!Number.isInteger(id) || surfaces.some((surface) => surface.id === id)) continue;
    surfaces.push({ id, latex: item.latex, drawn: item.latex.trim() ? (valid ?? "") : "" });
  }
  if (surfaces.length === 0) return null;
  const values = isRecord(raw.parameters) ? raw.parameters : {};
  return {
    surfaces,
    octant: raw.octant === true,
    parameters: Object.fromEntries(
      solidParameters(surfaces)
        .filter((name) => Object.hasOwn(values, name))
        .map((name) => [name, readNumber(values[name], 1, -PARAMETER_LIMIT, PARAMETER_LIMIT)]),
    ),
    region: Math.round(readNumber(raw.region, 0, 0, MAX_REGIONS - 1)),
    whole: raw.whole === true,
  };
}

/** Letras que necesitan barra, en orden de aparición. */
export function solidParameters(surfaces: readonly SolidSurface[]): string[] {
  const names = surfaces.flatMap(({ drawn }) => {
    const compiled = compileBoundary(drawn);
    return compiled.ok ? compiled.parameters : [];
  });
  return [...new Set(names)];
}

export interface Solid {
  /** Cuántas zonas encerradas hay. */
  count: number;
  /** La que se muestra. */
  region: number;
  mesh: SolidMesh | null;
  volume: number;
  /** Lo que muestran los ejes. */
  view: Box;
  boundaries: Boundary[];
  /** Color de cada superficie, o null si es una pared del primer octante. */
  colors: (number | null)[];
}

const EMPTY_VIEW: Box = { x: [-3, 3], y: [-3, 3], z: [-3, 3] };

export function createSolid({ surfaces, octant, parameters, region }: SolidState): Solid {
  const boundaries: Boundary[] = [];
  const colors: Solid["colors"] = [];
  for (const { id, drawn } of surfaces) {
    const compiled = compileBoundary(drawn);
    if (!compiled.ok) continue;
    boundaries.push(toBoundary(compiled, parameters));
    colors.push(id);
  }
  if (octant) {
    boundaries.push(...OCTANT_WALLS);
    colors.push(null, null, null);
  }
  const regions = boundaries.length > 0 ? findRegions(boundaries, octant) : [];
  const chosen = Math.min(region, Math.max(0, regions.length - 1));
  const found = regions[chosen];
  const mesh = found ? buildSolid(boundaries, found) : null;
  if (!found || !mesh || mesh.faces.length === 0 || leaves(mesh, boundaries)) {
    const view: Box = octant ? { x: [0, 5], y: [0, 5], z: [0, 5] } : EMPTY_VIEW;
    return { count: 0, region: 0, mesh: null, volume: 0, view, boundaries, colors };
  }
  return {
    count: regions.length,
    region: chosen,
    mesh,
    volume: solidVolume(boundaries, found, mesh.box),
    view: frameSolid(mesh.box),
    boundaries,
    colors,
  };
}

/** Parte de la cara está donde la función no existe: el sólido en realidad queda abierto. */
function leaves({ faces }: SolidMesh, boundaries: readonly Boundary[]): boolean {
  return faces.some(({ boundary, positions: p }) => {
    const exists = boundaries[boundary]?.exists;
    if (!exists) return false;
    let [area, missing] = [0, 0];
    for (let i = 0; i < p.length; i += 9) {
      const at = (vertex: number, axis: number) => p[i + 3 * vertex + axis] ?? 0;
      const side = (vertex: number, axis: number) => at(vertex, axis) - at(0, axis);
      const middle = (axis: number) => (at(0, axis) + at(1, axis) + at(2, axis)) / 3;
      const size = Math.hypot(
        side(1, 1) * side(2, 2) - side(1, 2) * side(2, 1),
        side(1, 2) * side(2, 0) - side(1, 0) * side(2, 2),
        side(1, 0) * side(2, 1) - side(1, 1) * side(2, 0),
      );
      area += size;
      if (Number.isNaN(exists(middle(0), middle(1), middle(2)))) missing += size;
    }
    return missing > area * 0.02;
  });
}

function toBoundary({ evaluate, expression, parameters, equation }: Compiled & { equation: boolean }, values: Scope): Boundary {
  const usesZ = /\bz\b/.test(expression);
  const bind = (scope: Scope): Boundary["f"] => {
    for (const name of parameters) scope[name] = values[name] ?? 1;
    return (x, y, z) => {
      scope.x = x;
      scope.y = y;
      scope.z = z;
      return evaluate(scope);
    };
  };
  // La raíz sigue de largo bajo 0: así z = √(9 − x² − y²) llega limpia hasta su borde.
  const root = (value: number) => Math.sign(value) * Math.sqrt(Math.abs(value));
  const at = bind({ sqrt: root } as unknown as Scope);
  const exists = expression.includes("sqrt") ? { exists: bind({}) } : {};
  if (equation) return { f: at, height: null, usesZ, ...exists };
  return { f: (x, y, z) => z - at(x, y, 0), height: (x, y) => at(x, y, 0), usesZ: true, ...exists };
}

/**
 * Ejes alrededor del sólido, con números redondos. Usa la misma escala en los tres
 * mientras no quede demasiado aplastado.
 */
export function frameSolid(box: Box): Box {
  const axes = ["x", "y", "z"] as const;
  const spans = axes.map((axis) => box[axis][1] - box[axis][0]);
  const longest = Math.max(...spans);
  const even = longest <= 4 * Math.min(...spans);
  const frame = (axis: (typeof axes)[number]): [number, number] => {
    const [from, to] = box[axis];
    const step = tickStep(even ? longest : to - from, 8);
    const slack = step * 0.02;
    const [low, high] = [Math.floor((from + slack) / step) * step, Math.ceil((to - slack) / step) * step];
    if (!even) return [low, high];
    const side = Math.ceil((longest - slack) / step) * step + step;
    const missing = side - (high - low);
    // Si el sólido se apoya en 0, el espacio que sobra va al otro lado.
    if (low === 0) return [0, side];
    if (high === 0) return [-side, 0];
    return [low - missing / 2, high + missing / 2];
  };
  return { x: frame("x"), y: frame("y"), z: frame("z") };
}
