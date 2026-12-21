import { describe, expect, it } from "vitest";
import { placeLabels } from "@/components/sinusoidal/placeLabels";
import { EXAMPLE, parseExplore } from "@/components/sinusoidal/state";
import {
  amplitudeMark,
  circlePoint,
  describeChange,
  evaluateSinusoid,
  fitView,
  flatValue,
  formatPeriod,
  period,
  sinusoidLatex,
  travelRange,
  type Sinusoid,
} from "@/lib/math/sinusoidal";

const wave = (changes: Partial<Sinusoid> = {}): Sinusoid => ({ fn: "sen", a: 2, b: 1, c: 0, d: 1, ...changes });
/** Frase al pasar de una onda a otra. */
const say = (from: Partial<Sinusoid>, to: Partial<Sinusoid>) =>
  describeChange(wave(from), wave({ ...from, ...to }), "pi");

/** Ondas de todos los tipos, incluidos los casos límite. */
const ALL: Sinusoid[] = [];
for (const fn of ["sen", "cos"] as const)
  for (const a of [-3, -0.5, 0, 1, 3])
    for (const b of [-4, -1, -0.25, 0, 0.25, 1.25, 4])
      for (const c of [-Math.PI, 0, Math.PI / 4, Math.PI]) for (const d of [-3, 0, 3]) ALL.push({ fn, a, b, c, d });

describe("valores", () => {
  it("evalúa y calcula el período", () => {
    expect(evaluateSinusoid(wave({ c: Math.PI / 2 }), Math.PI)).toBeCloseTo(3);
    expect(period(-2)).toBeCloseTo(Math.PI);
    expect(period(0)).toBeNull();
  });
  it("escribe el período exacto", () => {
    expect(["1", "2", "-0.5", "1.25", "0.75", "4"].map((b) => formatPeriod(Number(b), "pi"))).toEqual([
      "2π", "π", "4π", "8π/5", "8π/3", "π/2",
    ]);
    expect(formatPeriod(-2, "degrees")).toBe("180°");
  });
  it("sin onda es una recta: con coseno y B = 0 vale A + D", () => {
    expect(flatValue(wave({ a: 0 }))).toBe(1);
    expect(flatValue(wave({ b: 0, c: 1 }))).toBe(1);
    expect(flatValue(wave({ b: 0, c: 1, fn: "cos" }))).toBe(3);
    expect(flatValue(wave())).toBeNull();
  });
});

describe("fórmula", () => {
  const tex = (changes: Partial<Sinusoid>, unit: "pi" | "degrees" = "pi") => sinusoidLatex(wave(changes), unit);
  it("resuelve signos y omite lo que sobra", () => {
    expect(tex({})).toBe("y = 2\\operatorname{sen}\\left(x\\right) + 1");
    expect(tex({ a: -1, b: -1, d: -0.5 })).toBe("y = -\\operatorname{sen}\\left(-x\\right) - 0{,}5");
    expect(tex({ a: 1, b: 1, c: -Math.PI / 4, d: 0 })).toBe(
      "y = \\operatorname{sen}\\left(x + \\frac{\\pi}{4}\\right)",
    );
    expect(tex({ b: -1.5, c: (2 * Math.PI) / 3, fn: "cos" })).toBe(
      "y = 2\\cos\\left(-1{,}5(x - \\frac{2\\pi}{3})\\right) + 1",
    );
    expect(tex({ b: 2, c: -Math.PI / 4 }, "degrees")).toContain("2(x + 45^\\circ)");
  });
  it("muestra las rectas", () => {
    expect(tex({ a: 0, d: -2 })).toBe("y = -2");
    expect(tex({ b: 0, fn: "cos" })).toBe("y = 2\\cos\\left(0\\right) + 1 = 3");
  });
});

describe("qué cambió", () => {
  it("A", () => {
    expect(say({}, { a: 3 })).toBe("Aumentaste A: la onda se hace más alta y la amplitud sube a 3.");
    expect(say({ a: -2 }, { a: -1 })).toBe("Acercaste A a 0: la onda se hace más baja y la amplitud baja a 1.");
    expect(say({ a: -1 }, { a: -2 })).toContain("Alejaste A de 0: la onda se hace más alta");
    expect(say({}, { a: -2 })).toBe("A cambió de signo: la onda se da vuelta y la amplitud sigue en 2.");
    expect(say({}, { a: -3 })).toContain("se da vuelta y la amplitud sube a 3");
    expect(say({}, { a: 0 })).toContain("la recta y = 1");
    expect(say({ a: 0 }, { a: -1 })).toContain("vuelve la onda, con amplitud 1 y dada vuelta");
    expect(say({ b: 0 }, { a: 3 })).toContain("sigue la recta y = 1");
    expect(say({ b: 0, fn: "cos" }, { a: 3 })).toContain("ahora queda la recta y = 4");
  });
  it("B", () => {
    expect(say({}, { b: 2 })).toBe("Aumentaste B: la onda se repite más seguido y el período baja a π.");
    expect(say({}, { b: 0.5 })).toBe("Disminuiste B: la onda se estira y el período sube a 4π.");
    expect(say({ b: -1 }, { b: -2 })).toContain("Alejaste B de 0: la onda se repite más seguido");
    expect(say({}, { b: 0 })).toContain("la recta y = 1, sin período ni desfase");
    expect(say({ fn: "cos" }, { b: 0 })).toContain("la recta y = 3");
    expect(say({}, { b: -1 })).toContain("se refleja de lado a lado y el período sigue en 2π");
    expect(say({ fn: "cos" }, { b: -1 })).toContain("en el coseno la curva queda igual");
    expect(say({ a: 0 }, { b: 2 })).toContain("no se nota");
  });
  it("C, D y función", () => {
    expect(say({}, { c: Math.PI / 4 })).toBe("Aumentaste C: la onda se corre a la derecha y ahora parte en x = π/4.");
    expect(say({}, { c: -Math.PI / 4 })).toContain("a la izquierda y ahora parte en x = −π/4");
    expect(say({ b: 4 }, { c: Math.PI / 2 })).toContain("justo un período, por eso se ve igual");
    expect(say({ b: 0 }, { c: 1 })).toContain("con B = 0 no se nota");
    expect(say({}, { d: 2 })).toContain("toda la onda sube y la línea media queda en y = 2");
    expect(say({ b: 0, fn: "cos" }, { d: 0 })).toContain("la recta baja a y = 2");
    expect(say({}, { fn: "cos" })).toContain("coseno: la onda tiene la misma forma, pero ahora parte en su punto más alto");
    expect(say({ fn: "cos", a: -2 }, { fn: "sen" })).toContain("parte en la línea media y baja");
  });
  it("sin cambios, varios cambios o nada todavía", () => {
    expect(say({}, {})).toContain("queda igual");
    expect(say({}, { a: 1, b: 2 })).toBe("Ahora la onda tiene amplitud 1, período π y línea media y = 1.");
    expect(describeChange(null, wave(), "pi")).toContain("Mueve una barra");
  });
});

describe("geometría", () => {
  it("la vista muestra toda la onda y un período", () => {
    for (const s of ALL) {
      const { x, y } = fitView(s);
      expect(y[1]).toBeGreaterThan(s.d + Math.abs(s.a) + 1);
      expect(y[0]).toBeLessThan(s.d - Math.abs(s.a) - 1);
      expect(x[0]).toBeLessThan(s.c);
      const [from, to] = travelRange(s, x);
      expect(from).toBe(s.c);
      expect(to).toBeGreaterThan(from);
      expect(to).toBeLessThanOrEqual(x[1] + 1e-9);
    }
  });
  it("el punto del círculo está siempre a la altura de la curva", () => {
    for (const s of ALL) {
      for (const x of [-4, 0, 0.7, 5]) {
        const { point } = circlePoint(s, x);
        expect(s.d + point[1]).toBeCloseTo(evaluateSinusoid(s, x));
        expect(Math.hypot(...point)).toBeCloseTo(Math.abs(s.a));
      }
    }
  });
  it("la amplitud se marca en un punto extremo de la curva", () => {
    for (const s of ALL) {
      const mark = amplitudeMark(s);
      if (!mark) continue;
      expect(evaluateSinusoid(s, mark[0])).toBeCloseTo(mark[1]);
      expect(Math.abs(mark[1] - s.d)).toBeCloseTo(Math.abs(s.a));
    }
  });
});

describe("etiquetas", () => {
  it("no se tapan ni se salen si hay lugar", () => {
    const placed = placeLabels(
      [
        { id: "a", w: 40, h: 20, spots: [[0, 50]] },
        { id: "b", w: 40, h: 20, spots: [[20, 50], [150, 50]] },
      ],
      { x: 0, y: 0, w: 200, h: 100 },
      [],
    );
    expect(placed.get("a")).toMatchObject({ x: 0, y: 40 });
    expect(placed.get("b")).toMatchObject({ x: 130 });
  });
});

describe("link", () => {
  it("valida, limita y ajusta al paso", () => {
    expect(parseExplore(JSON.parse(JSON.stringify(EXAMPLE)))).toEqual(EXAMPLE);
    expect(parseExplore("hola")).toBeNull();
    const parsed = parseExplore({ wave: { fn: "x", a: 99, b: 1.1, c: -50, d: "3" }, unit: 1, show: { period: false } });
    expect(parsed?.wave).toEqual({ fn: "sen", a: 3, b: 1, c: -Math.PI, d: 1 });
    expect(parsed?.unit).toBe("pi");
    expect(parsed?.show).toMatchObject({ period: false, amplitude: true });
  });
});
