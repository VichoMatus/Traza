import { describe, expect, it } from "vitest";
import { compileSurface, createSurface, fromExample, parse3D, withFormula, INITIAL } from "@/components/graph3d/model";
import { EXAMPLES_3D } from "@/lib/data/examples3d";

const sphere = createSurface("x^2+y^2+z^2=r^2", { r: 3 }, 5);
const error = (source: string) => {
  const result = compileSurface(source);
  return result.ok ? null : result.error;
};

describe("ecuaciones", () => {
  it("distingue una altura de una ecuación", () => {
    expect(compileSurface("z=x+y")).toMatchObject({ ok: true, equation: false });
    expect(compileSurface("f(x,y)=x+y")).toMatchObject({ ok: true, equation: false });
    expect(compileSurface("x^2+y^2")).toMatchObject({ ok: true, equation: false });
    expect(compileSurface("y=x^2")).toMatchObject({ ok: true, equation: true });
    expect(compileSurface("z=x^2-z^2")).toMatchObject({ ok: true, equation: true });
    expect(compileSurface("x^2+y^2+z^2=r^2")).toMatchObject({ equation: true, parameters: ["r"] });
  });
  it("explica los errores", () => {
    expect(error("x^2+z")).toMatch(/ecuación/);
    expect(error("x^2+y^2=")).toMatch(/signo =/);
    expect(error("=4")).toMatch(/signo =/);
    expect(error("x=y=z")).toMatch(/más de un/);
    expect(error("r=2")).toMatch(/falta x, y o z/);
    expect(error("x+z=k")).toMatch(/letra k/);
  });
  it("se guarda y se recupera por link", () => {
    const state = { ...withFormula(INITIAL, "x^2+y^2+z^2=r^2"), parameters: { r: 3 } };
    expect(parse3D(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });
});

describe("figuras", () => {
  it("la esfera es redonda, cerrada y con las caras hacia afuera", () => {
    const { positions, indices } = sphere.mesh();
    let area = 0;
    let volume = 0;
    const at = (i: number) => [0, 1, 2].map((c) => positions[3 * (indices[i] ?? 0) + c] ?? NaN);
    for (let i = 0; i < positions.length; i += 3) {
      expect(Math.hypot(positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0)).toBeCloseTo(3, 3);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const [a = [], b = [], c = []] = [at(i), at(i + 1), at(i + 2)];
      const [ax = 0, ay = 0, az = 0] = a;
      const [ux, uy, uz] = [(b[0] ?? 0) - ax, (b[1] ?? 0) - ay, (b[2] ?? 0) - az];
      const [vx, vy, vz] = [(c[0] ?? 0) - ax, (c[1] ?? 0) - ay, (c[2] ?? 0) - az];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
      area += Math.hypot(...n) / 2;
      volume += (ax * n[0] + ay * n[1] + az * n[2]) / 6;
    }
    expect(area / (36 * Math.PI)).toBeCloseTo(1, 1.7);
    expect(volume / (36 * Math.PI)).toBeCloseTo(1, 1.7);
  });
  it("los cortes de la esfera son círculos con el radio correcto", () => {
    for (const axis of ["x", "y", "z"] as const) {
      expect(sphere.describe(axis, 0, sphere.cut(axis, 0))).toContain("un círculo de radio 3.");
      expect(sphere.describe(axis, 1, sphere.cut(axis, 1))).toContain("un círculo de radio 2,83.");
      expect(sphere.cut(axis, 4)).toEqual([]);
      expect(sphere.describe(axis, 4, [])).toMatch(/no se ve ningún corte/);
    }
  });
  it("cilindro, cono y elipsoide", () => {
    const of = (source: string, values = {}) => createSurface(source, values, 5);
    const cylinder = of("x^2+y^2=4");
    expect(cylinder.describe("z", 3, cylinder.cut("z", 3))).toContain("círculo de radio 2");
    expect(cylinder.describe("x", 1, cylinder.cut("x", 1))).toContain("2 líneas rectas");
    const cone = of("x^2+y^2=z^2");
    expect(cone.describe("x", 0, cone.cut("x", 0))).toContain("dos rectas que se cruzan");
    expect(cone.describe("z", 2, cone.cut("z", 2))).toContain("círculo de radio 2");
    const egg = of("x^2/16+y^2/4+z^2/9=1");
    expect(egg.describe("z", 0, egg.cut("z", 0))).toContain("una curva cerrada");
    const plane = of("z^2=1+0x");
    expect(plane.describe("z", 1, plane.cut("z", 1))).toContain("coincide");
  });
  it("no inventa figuras en asíntotas ni donde no hay", () => {
    expect(createSurface("1/x+0z=0", {}, 5).empty).toBe(true);
    expect(createSurface("x^2+y^2+z^2=-1", {}, 5).empty).toBe(true);
    expect(createSurface("\\ln(-1-x^2)=z", {}, 5).empty).toBe(true);
  });
  it.each(EXAMPLES_3D.map((example) => [example.name, example] as const))("ejemplo %s", (_, example) => {
    const state = fromExample(example);
    const surface = createSurface(state.drawn, state.parameters, state.size);
    expect(surface.empty).toBe(false);
    expect(surface.mesh().positions.every(Number.isFinite)).toBe(true);
    for (const name of Object.keys(example.parameters ?? {})) expect(surface.parameters).toContain(name);
  });
  it("es rápida para mover las barras", () => {
    createSurface("x^2+y^2+z^2=r^2", { r: 2 }, 5);
    const start = performance.now();
    createSurface("x^2/a^2+y^2/b^2+z^2/c^2=1", { a: 4, b: 2, c: 3 }, 5);
    const time = performance.now() - start;
    console.log("figura:", Math.round(time), "ms");
    expect(time).toBeLessThan(500);
  });
});
