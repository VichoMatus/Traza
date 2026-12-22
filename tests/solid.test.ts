import { describe, expect, it } from "vitest";
import {
  INITIAL_SECTION, INITIAL_SOLID, addSurface, createSolid, parseSection, parseSolid, removeSurface, solidFromExample, withSurface, type SolidState,
} from "@/components/graph3d/solidModel";
import { EXAMPLES_SOLID } from "@/lib/data/examplesSolid";
import { decodeState, encodeState } from "@/lib/state/share";

const solid = (surfaces: string[], extra: Partial<SolidState> = {}) =>
  createSolid({
    surfaces: surfaces.map((latex, id) => ({ id, latex, drawn: latex })),
    octant: false, parameters: {}, region: 0, whole: false, ...extra,
  });
const near = (value: number, expected: number) =>
  expect(Math.abs(value / expected - 1), `${value} en vez de ${expected}`).toBeLessThan(0.0005);

describe("volumen de sólidos conocidos", () => {
  const octant = { octant: true };
  it.each<[string, string[], Partial<SolidState>, number]>([
    ["z = 4 − x² − y en el primer octante", ["z=4-x^2-y"], octant, 128 / 15],
    ["lo mismo con las paredes escritas", ["z=4-x^2-y", "x=0", "y=0", "z=0"], octant, 128 / 15],
    ["tetraedro", ["x+2y+3z=6"], octant, 6],
    ["dos paraboloides", ["z=x^2+y^2", "z=8-x^2-y^2"], {}, 16 * Math.PI],
    ["cilindro con tapa inclinada", ["x^2+y^2=4", "z=0", "y+z=3"], {}, 12 * Math.PI],
    ["esfera", ["x^2+y^2+z^2=r^2"], { parameters: { r: 2 } }, (32 / 3) * Math.PI],
    ["media esfera con raíz", ["z=\\sqrt{9-x^2-y^2}", "z=0"], {}, 18 * Math.PI],
    ["esfera en dos mitades", ["z=\\sqrt{4-x^2-y^2}", "z=-\\sqrt{4-x^2-y^2}"], {}, (32 / 3) * Math.PI],
    ["paraboloide alto", ["z=100-x^2-y^2", "z=0"], {}, 5000 * Math.PI],
    ["cubo", ["x=0", "x=2", "y=0", "y=2", "z=0", "z=2"], {}, 8],
    ["dos cilindros", ["x^2+y^2=1", "x^2+z^2=1"], {}, 16 / 3],
    ["entre y = x² e y = x", ["y=x^2", "y=x", "z=0", "z=1"], {}, 1 / 6],
    ["curva cúbica en el octante", ["y=x^3", "y=x", "z=2"], octant, 0.5],
    ["con la letra k", ["z=k-x^2-y^2", "z=0"], { parameters: { k: 2 } }, 2 * Math.PI],
  ])("%s", (_name, surfaces, extra, expected) => near(solid(surfaces, extra).volume, expected));

  it("el helado y el resto de la esfera son dos zonas", () => {
    const surfaces = ["z=\\sqrt{x^2+y^2}", "x^2+y^2+z^2=9"];
    const cone = 18 * Math.PI * (1 - Math.SQRT1_2);
    expect(solid(surfaces).count).toBe(2);
    near(solid(surfaces, { region: 1 }).volume, cone);
    near(solid(surfaces).volume, 36 * Math.PI - cone);
  });
});

describe("caras del sólido", () => {
  const { mesh, view, volume } = solid(["z=4-x^2-y"], { octant: true });
  it("el del enunciado tiene techo, dos paredes y piso", () => {
    expect(mesh?.faces.map((face) => face.boundary)).toEqual([0, 1, 2, 3]);
    expect(mesh?.box.x[1]).toBeCloseTo(2, 2);
    expect(mesh?.box.y[1]).toBeCloseTo(4, 2);
    expect(mesh?.box.z[1]).toBeCloseTo(4, 2);
    expect(view.x[0]).toBe(0);
  });
  it("las caras cierran: encierran el mismo volumen", () => {
    let sum = 0;
    for (const { positions: p } of mesh?.faces ?? []) {
      for (let i = 0; i < p.length; i += 9) {
        const [a, b, c, d, e, f, g, h, k] = p.subarray(i, i + 9) as unknown as [number, number, number, number, number, number, number, number, number];
        // Las caras miran hacia adentro (donde las funciones son positivas).
        sum -= (a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g)) / 6;
      }
    }
    expect(Math.abs(sum / volume - 1)).toBeLessThan(0.01);
  });
  it("los bordes están sobre dos superficies a la vez", () => {
    const edges = mesh?.edges ?? new Float32Array();
    expect(edges.length).toBeGreaterThan(100);
    for (let i = 0; i < edges.length; i += 3) {
      const [x = 0, y = 0, z = 0] = edges.subarray(i, i + 3);
      const close = [x, y, z, z - 4 + x * x + y].filter((value) => Math.abs(value) < 0.02);
      expect(close.length).toBeGreaterThanOrEqual(2);
    }
  });
  it("los límites son los exactos", () => {
    const box = solid(["z=x^2+y^2", "z=8-x^2-y^2"]).mesh?.box;
    const ends = [...(box?.x ?? []), ...(box?.y ?? []), ...(box?.z ?? [])];
    [-2, 2, -2, 2, 0, 8].forEach((end, i) => expect(ends[i]).toBeCloseTo(end, 2));
  });
  it("no dibuja dos veces una pared repetida", () => {
    const twice = solid(["z=4-x^2-y", "z=0"], { octant: true });
    expect(twice.mesh?.faces.map((face) => face.boundary)).toEqual([0, 1, 2, 3]);
  });
  it("la media esfera no deja restos fuera de su borde", () => {
    const half = solid(["z=\\sqrt{9-x^2-y^2}", "z=0"]);
    expect(half.mesh?.box.x[1]).toBeCloseTo(3, 1);
    expect(half.mesh?.box.x[0]).toBeCloseTo(-3, 1);
  });
});

describe("cuando no hay sólido", () => {
  it.each([[["z=x^2+y^2"]], [["z=0", "z=1"]], [["x^2+y^2=4", "z=0"]], [["x^2+y^2+z^2=-1"]], [["z=x+y"]], [["z=\\sqrt{9-x^2-y^2}", "z=-1"]]])(
    "%s no encierra nada", (surfaces) => expect(solid(surfaces).mesh).toBeNull(),
  );
  it("sin superficies tampoco falla", () => {
    expect(solid([""]).mesh).toBeNull();
    expect(solid([""], { octant: true }).mesh).toBeNull();
  });
});

describe("estado", () => {
  it.each(EXAMPLES_SOLID.map((example) => [example.name, example] as const))("el ejemplo %s funciona", (_n, example) => {
    const state = solidFromExample(example);
    expect(createSolid(state).mesh).not.toBeNull();
    expect(createSolid(state).region).toBe(example.region ?? 0);
    expect(parseSolid(decodeState("3d", encodeState("3d", state)))).toEqual(state);
  });
  it("con un error se sigue dibujando lo anterior", () => {
    const [surface] = withSurface(INITIAL_SOLID, 0, "z=4-").surfaces;
    expect(surface).toEqual({ id: 0, latex: "z=4-", drawn: "z=4-x^2-y" });
  });
  it("agrega y elimina sin repetir colores", () => {
    const state = addSurface(removeSurface(addSurface(addSurface(INITIAL_SOLID)), 1));
    expect(state.surfaces.map(({ id }) => id)).toEqual([0, 2, 1]);
  });
  it("rechaza enlaces rotos", () => {
    expect(parseSolid({ surfaces: [] })).toBeNull();
    expect(parseSolid({ surfaces: [{ latex: 3 }] })).toBeNull();
  });
  it("es rápido", () => {
    for (const example of EXAMPLES_SOLID) {
      const start = performance.now();
      createSolid(solidFromExample(example));
      const time = performance.now() - start;
      expect(time).toBeLessThan(2500);
    }
  });
});

describe("enlaces de la sección", () => {
  it("los antiguos, que solo traen una superficie, siguen sirviendo", () => {
    const old = { ...INITIAL_SECTION.surface, latex: "x^2+y^2", drawn: "x^2+y^2" };
    expect(parseSection(decodeState("3d", encodeState("3d", old)))).toEqual({ ...INITIAL_SECTION, surface: old });
  });
  it("los nuevos guardan los dos modos", () => {
    const state = { ...INITIAL_SECTION, mode: "solido" as const };
    expect(parseSection(decodeState("3d", encodeState("3d", state)))).toEqual(state);
  });
});
