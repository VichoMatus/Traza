import { describe, expect, it } from "vitest";
import { EXAMPLES_2D } from "@/lib/data/examples2d";
import { compileExpression } from "@/lib/math/expression";
import {
  DEFAULT_VIEW,
  EXAMPLE,
  NAMES,
  addFunction,
  bindFunction,
  describePoint,
  nearestPoint,
  parsePlot,
  placeLabels,
  readTypedNumber,
  removeFunction,
  roundTouch,
  withFunctions,
  type FunctionName,
  type PlotFunction,
} from "@/lib/math/plotter";

const fn = (name: FunctionName, latex: string): PlotFunction => ({
  name, latex, color: 0, hidden: false,
});
const px: [number, number] = [0.02, 0.02];

describe("leer un link", () => {
  it("conserva un estado válido", () => {
    const state = {
      functions: [{ name: "g", latex: "ax+b", color: 3, hidden: true }],
      params: { a: 2.5 },
      view: { x: [0, 4], y: [-1, 1] },
    };
    expect(parsePlot(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(parsePlot(EXAMPLE)).toEqual(EXAMPLE);
  });
  it("descarta o limita lo que no sirve", () => {
    for (const raw of [null, [], {}, { functions: [] }, { functions: [{ name: "z", latex: "x" }] }]) {
      expect(parsePlot(raw)).toBeNull();
    }
    expect(parsePlot({ functions: [{ name: "f", latex: "x".repeat(5000) }] })).toBeNull();
    const state = parsePlot({
      functions: [fn("f", "ax"), fn("f", "x"), { name: "g", latex: "b", color: 99 }],
      params: { a: 1e9, b: "3", __proto__: 4, zzz: 1 },
      view: { x: [5, 1], y: [0, 1] },
    });
    expect(state?.functions.map((f) => [f.name, f.color])).toEqual([["f", 0], ["g", 5]]);
    expect(state?.params).toEqual({ a: 5, b: 1 });
    expect(state?.view).toEqual(DEFAULT_VIEW);
  });
});

describe("funciones y letras", () => {
  it("agrega hasta seis, con nombre y color libres", () => {
    let state = EXAMPLE;
    for (let i = 0; i < 10; i++) state = addFunction(state);
    expect(state.functions.map((f) => f.name)).toEqual([...NAMES]);
    expect(new Set(state.functions.map((f) => f.color)).size).toBe(6);
    const again = addFunction(removeFunction(state, "g"));
    expect(again.functions.at(-1)).toMatchObject({ name: "g", latex: "", color: 1 });
  });
  it("al eliminar la última queda un campo vacío", () => {
    expect(removeFunction(EXAMPLE, "f").functions).toEqual([fn("f", "")]);
  });
  it("olvida las letras sin uso, pero no mientras se escribe", () => {
    const state = { ...EXAMPLE, params: { a: 3 } };
    expect(withFunctions(state, [fn("f", "ax+")]).params).toEqual({ a: 3 });
    expect(withFunctions(state, [fn("f", "x"), fn("g", "a")]).params).toEqual({ a: 3 });
    expect(withFunctions(state, [fn("f", "x")]).params).toEqual({});
  });
  it("las letras parten en 1", () => {
    const compiled = compileExpression("ax+b");
    if (!compiled.ok) throw new Error(compiled.error);
    expect(bindFunction(compiled, { b: 3 })(2)).toBe(5);
  });
  it("todos los ejemplos funcionan y usan sus letras", () => {
    for (const { functions, params = {}, name } of EXAMPLES_2D) {
      const used = functions.flatMap((latex) => {
        const compiled = compileExpression(latex);
        expect(compiled.ok, name).toBe(true);
        return compiled.ok ? compiled.parameters : [];
      });
      for (const letter of Object.keys(params)) expect(used).toContain(letter);
    }
  });
});

describe("tocar la curva", () => {
  const curves = [
    { name: "f" as const, f: (x: number) => x * x },
    { name: "g" as const, f: (x: number) => 1 / x },
  ];
  it("elige la más cercana y redondea x", () => {
    expect(nearestPoint(curves, [1.52, 2.22], px, 28)).toEqual({ name: "f", x: 1.5 });
    expect(nearestPoint(curves, [2.03, 0.55], px, 28)).toEqual({ name: "g", x: 2 });
    expect(nearestPoint(curves, [-3, 3], px, 28)).toBeNull();
  });
  it("no se engancha en la asíntota", () => {
    expect(nearestPoint(curves.slice(1), [0.01, 0], px, 28)).toBeNull();
    expect(nearestPoint([{ name: "f", f: Math.tan }], [Math.PI / 2, 0], px, 28)).toBeNull();
  });
  it("en una curva muy empinada no se aleja del toque", () => {
    const steep = [{ name: "f" as const, f: (x: number) => 200 * x }];
    const point = nearestPoint(steep, [0.013, 2.6], px, 28);
    expect(Math.abs(200 * (point?.x ?? 9) - 2.6)).toBeLessThan(0.15);
  });
  it("escribe las coordenadas como en Chile", () => {
    expect(describePoint("f", 1.5, 2.25, px)).toBe("f: (1,5; 2,25)");
    expect(describePoint("f", -2, 1.2e-16, px)).toBe("f: (−2; 0)");
    expect(describePoint("g", 0, Infinity, px)).toBe("g no existe en x = 0");
    expect(roundTouch(0.05, 0.02)).toBe(0);
  });
  it("lee números escritos a mano", () => {
    expect(readTypedNumber("−1,5")).toBe(-1.5);
    expect(readTypedNumber(" 2.5 ")).toBe(2.5);
    for (const text of ["", "-", "1,2,3", "a", "1e9", "9999999"]) expect(readTypedNumber(text)).toBeNull();
  });
});

describe("nombres junto a las curvas", () => {
  it("quedan dentro del gráfico y separados", () => {
    const curves = NAMES.map((name, i) => ({ name, f: (x: number) => x / 2 + i / 5 }));
    const labels = placeLabels(curves, DEFAULT_VIEW, 330, 300, 16);
    expect(labels).toHaveLength(6);
    labels.forEach((a, i) => {
      expect(a.left > 0 && a.left < 330 && a.top > 0 && a.top < 300).toBe(true);
      for (const b of labels.slice(i + 1)) {
        expect(Math.hypot(a.left - b.left, a.top - b.top)).toBeGreaterThan(20);
      }
    });
  });
  it("sin nombre si la curva no se ve", () => {
    expect(placeLabels([{ name: "f", f: () => 100 }], DEFAULT_VIEW, 300, 300, 16)).toEqual([]);
    expect(placeLabels([{ name: "f", f: () => NaN }], DEFAULT_VIEW, 300, 300, 16)).toEqual([]);
  });
});
