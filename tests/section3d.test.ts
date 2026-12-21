import { describe, expect, it } from "vitest";
import {
  INITIAL,
  compileSurface,
  createSurface,
  cutSlider,
  parse3D,
  steadyRange,
  withFormula,
} from "@/components/graph3d/model";

describe("fórmula", () => {
  it("reserva z y k", () => {
    expect(compileSurface("x+z").ok).toBe(false);
    expect(compileSurface("k*x").ok).toBe(false);
    expect(compileSurface("a*x+y")).toMatchObject({ ok: true, parameters: ["a"] });
  });

  it("con un error sigue dibujando la anterior", () => {
    const broken = withFormula(INITIAL, "x^2+");
    expect(broken.latex).toBe("x^2+");
    expect(broken.drawn).toBe(INITIAL.drawn);
    expect(withFormula(broken, "x+y").drawn).toBe("x+y");
  });
});

describe("parse3D", () => {
  it("recupera lo que se compartió", () => {
    const state = { ...withFormula(INITIAL, "a*x+y"), parameters: { a: 2.5 }, levels: true };
    expect(parse3D(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("limita y descarta datos raros", () => {
    expect(parse3D(null)).toBeNull();
    expect(parse3D({ latex: 5 })).toBeNull();
    expect(parse3D({ latex: "x".repeat(2100) })).toBeNull();
    expect(
      parse3D({
        latex: "a*x",
        size: 1e9,
        parameters: { a: 900, b: 1, __proto__: 3 },
        axis: "w",
        k: { x: "hola", z: Infinity },
        levels: "si",
      }),
    ).toEqual({
      latex: "a*x",
      drawn: "a*x",
      size: 10,
      parameters: { a: 5 },
      axis: "x",
      k: { x: null, y: null, z: null },
      levels: false,
    });
  });
});

describe("barra de k", () => {
  it("usa valores redondos y pasa por 0", () => {
    const slider = cutSlider([-Math.PI, Math.PI], "x", 0.013);
    expect(slider.min).toBeGreaterThanOrEqual(-Math.PI);
    expect(slider.max).toBeLessThanOrEqual(Math.PI);
    expect(slider.value).toBe(0);
    expect(Math.abs((slider.min / slider.step) % 1)).toBeLessThan(1e-9);
  });

  it("deja k dentro de la caja", () => {
    expect(cutSlider([0, 3], "z", 50).value).toBe(3);
    expect(cutSlider([0, 3], "z", null).value).toBeCloseTo(1.2);
  });
});

it("steadyRange agranda a números redondos", () => {
  expect(steadyRange([-3.2, 7])).toEqual([-5, 10]);
  expect(steadyRange([1.5, 3])).toEqual([0, 5]);
});

it("avisa cuando la función no existe en la zona", () => {
  expect(createSurface("ln(-1-x^2)", {}, 3).empty).toBe(true);
  expect(createSurface("sqrt(9-x^2-y^2)", {}, 3).empty).toBe(false);
});
