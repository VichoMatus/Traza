import { describe, expect, it } from "vitest";
import { EXAMPLES_3D } from "@/lib/data/examples3d";
import { compileExpression } from "@/lib/math/expression";
import type { Point } from "@/lib/math/sample";
import {
  buildSurface,
  contourCurves,
  contourLevels,
  cutCurve,
  cutDescription,
  suggestZRange,
  type Box,
  type CutAxis,
  type SurfaceFunction,
} from "@/lib/math/surface";

const cube = (size: number, z: [number, number] = [-size, size]): Box => ({
  x: [-size, size],
  y: [-size, size],
  z,
});
const compiled = (latex: string, scope = {}): SurfaceFunction => {
  const result = compileExpression(latex, ["x", "y"]);
  if (!result.ok) throw new Error(result.error);
  return (x, y) => result.evaluate({ ...scope, x, y });
};

type Vertex = [number, number, number];
function facesOf(f: SurfaceFunction, box: Box, resolution?: number): Vertex[][] {
  const { positions, indices } = buildSurface(f, box, resolution);
  expect(positions.every(Number.isFinite)).toBe(true);
  expect(indices.length % 3).toBe(0);
  const vertices: Vertex[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x = NaN, y = NaN, z = NaN] = positions.subarray(i, i + 3);
    vertices.push([x, y, z]);
    const inside = (v: number, [low, high]: [number, number]) =>
      v >= low - 1e-5 && v <= high + 1e-5;
    expect(inside(x, box.x) && inside(y, box.y) && inside(z, box.z)).toBe(true);
  }
  const faces: Vertex[][] = [];
  for (let i = 0; i < indices.length; i += 3) {
    faces.push([...indices.subarray(i, i + 3)].map((id) => vertices[id]!));
  }
  return faces;
}
/** Área vista desde arriba; negativa si alguna cara está al revés. */
const area = (faces: Vertex[][]) =>
  faces.reduce((sum, [a, b, c]) => {
    const twice = (b![0] - a![0]) * (c![1] - a![1]) - (b![1] - a![1]) * (c![0] - a![0]);
    expect(twice).toBeGreaterThan(-1e-6);
    return sum + twice / 2;
  }, 0);
const isClosed = (points: Point[]) =>
  points[0]![0] === points.at(-1)![0] && points[0]![1] === points.at(-1)![1];
const describeCut = (f: SurfaceFunction, box: Box, axis: CutAxis, k: number) =>
  cutDescription(f, box, axis, k, cutCurve(f, box, axis, k));

const dome: SurfaceFunction = (x, y) => Math.sqrt(9 - x * x - y * y);
const bowl: SurfaceFunction = (x, y) => x * x + y * y;
const saddle: SurfaceFunction = (x, y) => x * x - y * y;

describe("buildSurface", () => {
  it("cubre todo el dominio cuando nada se corta", () => {
    expect(area(facesOf(saddle, cube(3, [-9, 9]), 20))).toBeCloseTo(36, 4);
    expect(area(facesOf(() => 2, cube(3), 10))).toBeCloseTo(36, 4);
    expect(facesOf(() => 3, cube(3), 10)).toHaveLength(200);
  });
  it("corta limpio en el borde de la caja", () => {
    const faces = facesOf(bowl, cube(4, [0, 9]));
    expect(area(faces)).toBeCloseTo(9 * Math.PI, 1);
    for (const [x, y, z] of faces.flat()) {
      expect(Math.abs(bowl(x, y) - z)).toBeLessThan(0.002);
    }
  });
  it("corta por arriba y por abajo una pendiente muy empinada", () => {
    expect(area(facesOf((x) => 1000 * x, cube(1), 21))).toBeCloseTo(0.004, 5);
  });
  it("llega suave al borde del dominio", () => {
    const faces = facesOf(dome, cube(4, [0, 4]));
    expect(area(faces)).toBeCloseTo(9 * Math.PI, 1);
    const radius = Math.max(...faces.flat().map(([x, y]) => Math.hypot(x, y)));
    expect(radius).toBeCloseTo(3, 4);
  });
  it.each([
    ["1/x", (x: number) => 1 / x],
    ["tan x", (x: number) => Math.tan(x)],
    ["tan(x + y)", (x: number, y: number) => Math.tan(x + y)],
    ["1/(xy)", (x: number, y: number) => 1 / (x * y)],
    ["parte entera", (x: number) => 3 * Math.floor(x + 0.013)],
    ["salto en diagonal", (x: number, y: number) => (x + 0.7 * y > 0.1 ? 3 : -3)],
  ] as [string, SurfaceFunction][])("no une los lados de un salto: %s", (_, f) => {
    for (const n of [79, 80]) {
      const faces = facesOf(f, cube(5), n);
      expect(faces.length).toBeGreaterThan(1000);
      for (const face of faces) {
        // El centro de cada cara tiene que estar sobre la superficie, no colgando en un salto.
        const x = (face[0]![0] + face[1]![0] + face[2]![0]) / 3;
        const y = (face[0]![1] + face[1]![1] + face[2]![1]) / 3;
        const heights = face.map((v) => v[2]);
        const z = f(x, y);
        expect(z).toBeGreaterThan(Math.min(...heights) - 1.5);
        expect(z).toBeLessThan(Math.max(...heights) + 1.5);
      }
    }
  });
  it("un punto suelto donde no existe no deja un hoyo", () => {
    const f: SurfaceFunction = (x, y) => Math.sin(Math.hypot(x, y)) / Math.hypot(x, y);
    expect(area(facesOf(f, cube(4)))).toBeCloseTo(64, 4);
  });
  it("no falla si f no existe en ninguna parte", () => {
    expect(buildSurface(() => NaN, cube(1)).indices).toHaveLength(0);
    expect(buildSurface(() => Infinity, cube(1)).positions).toHaveLength(0);
  });
  it("es rápida con funciones escritas por el alumno", () => {
    const cases: [string, Box][] = [
      ["a\\sin(bx)\\cos(y)", cube(6, [-2, 2])],
      ["\\sqrt{9-x^2-y^2}", cube(4, [0, 4])],
      ["a\\tan(bx)", cube(5)],
      ["\\frac{1}{x-y}", cube(5)],
    ];
    for (const [latex, box] of cases) {
      const f = compiled(latex, { a: 1.5, b: 2 });
      const times = Array.from({ length: 9 }, () => {
        const start = performance.now();
        buildSurface(f, box, 80);
        return performance.now() - start;
      }).sort((a, b) => a - b);
      if (process.env.TIEMPOS) console.log(latex, times.map((t) => t.toFixed(1)).join(" "));
      expect(times[2]).toBeLessThan(50);
    }
  });
});

describe("suggestZRange", () => {
  const range = (f: SurfaceFunction, size = 4) => suggestZRange(f, [-size, size], [-size, size]);
  it("muestra completa una superficie normal", () => {
    expect(range(bowl)).toEqual([0, 35]);
    expect(range(saddle, 3)).toEqual([-10, 10]);
    expect(range((x) => Math.sin(x))).toEqual([-1, 1]);
    expect(range(dome)).toEqual([0, 3]);
    expect(range((x, y) => 5 * Math.exp(-10 * bowl(x, y)))).toEqual([0, 5]);
  });
  it("nunca tiene alto cero", () => {
    expect(range(() => 2)).toEqual([0, 4]);
    expect(range(() => 0)).toEqual([-2, 2]);
    for (const c of [-1000, 0.001, 1e7, 1e15, NaN]) {
      const [low, high] = range(() => c);
      expect(high).toBeGreaterThan(low);
    }
  });
  it("ignora asíntotas", () => {
    const poles: SurfaceFunction[] = [
      (x) => 1 / x, (x) => Math.tan(x), (x, y) => 1 / bowl(x, y), (x) => 1 / (x - 0.01),
    ];
    for (const f of poles) {
      const [low, high] = range(f);
      expect(high - low).toBeLessThan(40);
      expect(high - low).toBeGreaterThan(0.5);
    }
  });
});

describe("cutCurve", () => {
  it("cortes verticales, recortados a la caja", () => {
    const [curve, ...rest] = cutCurve(saddle, cube(3, [-4, 4]), "x", 1);
    expect(rest).toHaveLength(0);
    for (const [y, z] of curve!) expect(z).toBeCloseTo(1 - y * y, 2);
    expect(Math.min(...curve!.map((p) => p[1]))).toBe(-4);
    expect(cutCurve(saddle, cube(3), "y", 1)[0]![0]![1]).toBe(3);
    expect(cutCurve((x) => 1 / x, cube(3), "y", 1)).toHaveLength(2);
    expect(cutCurve((x) => 1 / x, cube(3), "x", 0)).toEqual([]);
    expect(cutCurve(dome, cube(4), "x", 3.5)).toEqual([]);
  });
  it("el paraboloide da un círculo cerrado", () => {
    for (const box of [cube(3, [0, 10]), { ...cube(3, [0, 10]), x: [-2.9, 3.3] } as Box]) {
      const curves = cutCurve(bowl, box, "z", 4);
      expect(curves).toHaveLength(1);
      expect(isClosed(curves[0]!)).toBe(true);
      for (const [x, y] of curves[0]!) expect(Math.hypot(x, y)).toBeCloseTo(2, 4);
    }
  });
  it("la silla en 0 da dos rectas que se cruzan", () => {
    const boxes: Box[] = [
      cube(3, [-9, 9]),
      { x: [-3, 3.1], y: [-2.9, 3.17], z: [-9, 9] },
      { x: [-3.03, 3.1], y: [-3.07, 3], z: [-9, 9] },
    ];
    for (const box of boxes) {
      const curves = cutCurve(saddle, box, "z", 0);
      for (const [x, y] of curves.flat()) expect(saddle(x, y)).toBeCloseTo(0, 4);
    }
    expect(cutCurve(saddle, boxes[0]!, "z", 0)).toHaveLength(2);
    expect(cutCurve((x, y) => x * y, cube(3), "z", 0)).toHaveLength(2);
    expect(describeCut((x, y) => x * y, cube(3), "z", 0)).toContain("dos rectas que se cruzan");
    expect(describeCut(saddle, boxes[0]!, "z", 0)).toContain("dos rectas que se cruzan");
    expect(cutCurve(saddle, boxes[0]!, "z", 2)).toHaveLength(2);
    expect(cutCurve(saddle, boxes[0]!, "z", -2)).toHaveLength(2);
  });
  it("la onda en 0 da una reja de rectas", () => {
    const f: SurfaceFunction = (x, y) => Math.sin(x) * Math.cos(y);
    expect(describeCut(f, cube(6, [-1, 1]), "z", 0)).toContain("7 tramos rectos");
  });
  it("un hoyo en el cruce no agrega trazos falsos", () => {
    const f: SurfaceFunction = (x, y) => (x * y) / bowl(x, y);
    const curves = cutCurve(f, cube(3, [-1, 1]), "z", 0);
    expect(curves).toHaveLength(4);
    for (const [x, y] of curves.flat()) expect(Math.min(Math.abs(x), Math.abs(y))).toBeLessThan(1e-6);
  });
  it("resuelve la celda ambigua cuando el cruce cae dentro", () => {
    const f: SurfaceFunction = (x, y) => (x - 0.02) * (y - 0.03);
    expect(cutCurve(f, cube(3), "z", 0)).toHaveLength(2);
    expect(cutCurve(f, cube(3), "z", 1e-5)).toHaveLength(2);
    for (const k of [1e-5, -1e-5]) {
      for (const curve of cutCurve(f, cube(3), "z", k)) {
        const sides = new Set(curve.map(([x]) => Math.sign(x - 0.02)));
        expect(sides.size).toBe(1);
      }
    }
  });
  it("no inventa curvas en asíntotas ni saltos", () => {
    expect(cutCurve((x) => 1 / x, cube(3), "z", 0)).toEqual([]);
    expect(cutCurve((x) => 1 / (x - 0.01), cube(3), "z", 0)).toEqual([]);
    expect(cutCurve((x, y) => (x + y > 0.1 ? 2 : -2), cube(3), "z", 0.5)).toEqual([]);
    expect(cutCurve((x) => (x > 0.1 ? 0.1 : -0.1), cube(3), "z", 0)).toEqual([]);
    expect(cutCurve(Math.tan, cube(3), "z", 1)).toHaveLength(2);
    expect(cutCurve((x) => Math.sqrt(x) + 1, cube(3), "z", 0.5)).toEqual([]);
  });
  it("sigue el círculo hasta el borde del dominio", () => {
    for (const k of [2, 0.5, 0.05, 0]) {
      const curves = cutCurve(dome, cube(4, [0, 4]), "z", k);
      expect(curves).toHaveLength(1);
      expect(isClosed(curves[0]!)).toBe(true);
      for (const [x, y] of curves[0]!) {
        expect(Math.hypot(x, y)).toBeCloseTo(Math.sqrt(9 - k * k), 4);
      }
    }
  });
  it("encuentra la recta donde un valle toca el plano", () => {
    expect(cutCurve((x) => x * x, cube(3), "z", 0)).toHaveLength(1);
    expect(cutCurve((x) => -x * x, cube(3), "z", 0)).toHaveLength(1);
    expect(cutCurve((x, y) => (x + y) ** 2, cube(3), "z", 0)).toHaveLength(1);
    expect(cutCurve((x, y) => (x - y) ** 2, cube(3), "z", 0)).toHaveLength(1);
  });
  it("fuera de la caja no hay corte", () => {
    expect(cutCurve(bowl, cube(3), "z", 5)).toEqual([]);
    expect(cutCurve(bowl, cube(3), "x", 5)).toEqual([]);
  });
  it("varios niveles de una vez dan lo mismo que de a uno", () => {
    const box = cube(6, [-1, 1]);
    const f = compiled("a\\sin(x)\\cos(y)", { a: 1 });
    const levels = contourLevels(box.z);
    expect(contourCurves(f, box, levels)).toEqual(levels.map((k) => cutCurve(f, box, "z", k)));
  });
});

describe("contourLevels", () => {
  it("da alturas redondas dentro del rango", () => {
    expect(contourLevels([-1, 1], 4)).toEqual([-0.5, 0, 0.5]);
    expect(contourLevels([0, 35])).toEqual([5, 10, 15, 20, 25, 30]);
    expect(contourLevels([0, 0.8])).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
    expect(contourLevels([2, 2])).toEqual([]);
  });
});

describe("cutDescription", () => {
  it.each([
    [bowl, "z", 2, "El plano z = 2 corta la superficie en una curva cerrada."],
    [bowl, "z", -1, "A esta altura el plano no toca la superficie."],
    [bowl, "z", 0, "El plano z = 0 apenas toca la superficie."],
    [bowl, "x", 0.5, "El plano x = 0,5 corta la superficie en una curva que baja y después sube."],
    [saddle, "x", 0, "El plano x = 0 corta la superficie en una curva que sube y después baja."],
    [() => 2, "z", 2, "El plano z = 2 coincide con toda la superficie."],
    [() => 2, "z", 1, "A esta altura el plano no toca la superficie."],
    [() => 2, "x", 1, "El plano x = 1 corta la superficie en una línea recta."],
    [(x) => x + 1, "z", 1, "El plano z = 1 corta la superficie en una línea recta."],
    [(x) => Math.max(0, x), "z", 0, "A esta altura la superficie tiene una parte plana."],
    [(x) => 1 / x, "z", 0, "A esta altura no se ve ningún corte."],
    [dome, "x", 3.5, "En este corte la superficie no existe. Mueve el plano para encontrarla."],
    [() => 50, "x", 1, "En este corte la superficie queda fuera de la zona que se ve."],
  ] as [SurfaceFunction, CutAxis, number, string][])("caso %#", (f, axis, k, text) => {
    expect(describeCut(f, cube(4), axis, k)).toBe(text);
  });
});

describe("ejemplos 3D", () => {
  it("están los cuatro pedidos, sin repetir", () => {
    const ids = EXAMPLES_3D.map((example) => example.id);
    expect(ids).toEqual(expect.arrayContaining(["plano", "paraboloide", "silla", "onda"]));
    expect(new Set(ids).size).toBe(ids.length);
  });
  it.each(EXAMPLES_3D.filter(({ latex }) => !latex.includes("=")).map((example) => [example.name, example] as const))("%s", (_, example) => {
    const f = compiled(example.latex);
    const range: [number, number] = [-example.size, example.size];
    const box: Box = { x: range, y: range, z: suggestZRange(f, range, range) };
    expect(area(facesOf(f, box))).toBeCloseTo((2 * example.size) ** 2, 3);
    expect(cutCurve(f, box, "x", 0.5)).toHaveLength(1);
    expect(cutCurve(f, box, "z", 0.5).length).toBeGreaterThan(0);
  });
});
