import { describe, expect, it } from "vitest";
import { sampleFunction, type Point } from "@/lib/math/sample";

const yRange: [number, number] = [-5, 5];
const sample = (f: (x: number) => number, range: [number, number] = [-10, 10]) =>
  sampleFunction(f, range, { yRange });

/** Ningún trazo visible puede cruzar la pantalla de golpe. */
const hasFalseLine = (segments: Point[][]) =>
  segments.some((points) =>
    points.some((p, i) => {
      const q = points[i + 1];
      return q !== undefined && Math.min(p[1], q[1]) < -5 && Math.max(p[1], q[1]) > 5;
    }),
  );

describe("sampleFunction", () => {
  it("una función continua es un solo tramo", () => {
    expect(sample((x) => x * x)).toHaveLength(1);
    expect(sample((x) => Math.exp(5 * x))).toHaveLength(1);
    expect(sample((x) => Math.sin(20 * x))).toHaveLength(1);
    expect(sample((x) => 100 * x)).toHaveLength(1);
    expect(sample((x) => Math.atan(1000 * x))).toHaveLength(1);
  });
  it("corta 1/x en 0", () => {
    for (const range of [[-10, 10], [-9.7, 10], [-3, 7.123]] as [number, number][]) {
      const segments = sample((x) => 1 / x, range);
      expect(segments).toHaveLength(2);
      expect(hasFalseLine(segments)).toBe(false);
    }
  });
  it("corta tan(x) en cada asíntota", () => {
    const segments = sample(Math.tan);
    expect(segments).toHaveLength(7);
    expect(hasFalseLine(segments)).toBe(false);
  });
  it("llega hasta el borde del dominio", () => {
    const root = sample(Math.sqrt, [-3.3, 10]);
    expect(root).toHaveLength(1);
    expect(root[0]?.[0]?.[0]).toBeCloseTo(0, 8);
    const log = sample(Math.log, [-3.3, 10]);
    expect(log).toHaveLength(1);
    expect(log[0]?.[0]?.[1]).toBeLessThan(-5);
  });
  it("corta saltos y polos pares angostos", () => {
    expect(sample(Math.sign, [-3.1, 3]).length).toBeGreaterThanOrEqual(2);
    expect(sample(Math.floor, [0.5, 3.5])).toHaveLength(4);
    const pole = sample((x) => 0.0001 / (x * x), [-9.7, 10]);
    expect(Math.max(...pole.flat().map((p) => p[1]))).toBeGreaterThan(5);
  });
  it("tiene un tope de trabajo", () => {
    let calls = 0;
    const segments = sample((x) => (calls++, Math.tan(999 * x)));
    expect(calls).toBeLessThan(45_000);
    expect(hasFalseLine(segments)).toBe(false);
  });
  it("soporta funciones que no existen en ningún punto", () => {
    expect(sample(() => NaN)).toEqual([]);
  });
});
