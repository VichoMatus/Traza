import { describe, expect, it } from "vitest";
import { formatNumber, formatPi } from "@/lib/math/format";
import { equalAspect, parseView, tickStep, ticks, zoomView } from "@/lib/math/view";
import { createHistory, push, redo, undo } from "@/lib/state/history";
import { decodeState, encodeState } from "@/lib/state/share";

describe("compartir", () => {
  it("ida y vuelta, con acentos y LaTeX", () => {
    const data = { f: "\\frac{π}{2}ñ", n: 1.5 };
    const code = encodeState("graficar", data);
    expect(code).toMatch(/^[\w-]+$/);
    expect(decodeState("graficar", code)).toEqual(data);
  });
  it("ignora links dañados o de otra sección", () => {
    expect(decodeState("a", encodeState("b", {}))).toBeNull();
    expect(decodeState("a", "%%%")).toBeNull();
    expect(decodeState("a", null)).toBeNull();
  });
});

describe("historial", () => {
  it("deshace y rehace", () => {
    let h = push(push(createHistory(1), 2, 0), 3, 0);
    h = undo(h);
    expect(h.present).toBe(2);
    expect(redo(h).present).toBe(3);
    expect(undo(undo(undo(h))).present).toBe(1);
  });
  it("agrupa el arrastre de una barra", () => {
    let h = createHistory(0);
    for (let i = 1; i < 20; i++) h = push(h, i, i * 50, "a");
    expect(undo(h).present).toBe(0);
    expect(undo(push(h, 99, 9999, "a")).present).toBe(19);
    // Con el dedo aún apretado, una pausa larga no corta el arrastre.
    expect(undo(push(h, 99, 9999, "a", true)).present).toBe(0);
  });
});

describe("formato y ejes", () => {
  it("escribe números como en Chile", () => {
    expect(formatNumber(-1.5)).toBe("−1,5");
    expect(formatNumber(2)).toBe("2");
    expect(formatNumber(-0.0000001)).toBe("−1·10^−7");
    expect(formatPi((3 * Math.PI) / 2)).toBe("3π/2");
    expect(formatPi(-Math.PI)).toBe("−π");
    expect(formatPi(0)).toBe("0");
    expect(formatPi(1)).toBe("1");
  });
  it("elige marcas legibles", () => {
    expect(tickStep(20, 10)).toBe(2);
    expect(tickStep(0.3, 6)).toBeCloseTo(0.05);
    expect(tickStep(4 * Math.PI, 8, "pi")).toBeCloseTo(Math.PI / 2);
    expect(ticks([-1, 1], 0.5)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });
  it("zoom con punto fijo y proporción", () => {
    const view = { x: [-10, 10], y: [-5, 5] } as { x: [number, number]; y: [number, number] };
    expect(zoomView(view, 0.5, [10, 5])).toEqual({ x: [0, 10], y: [0, 5] });
    expect(equalAspect(view, 100, 100)).toEqual({ x: [-10, 10], y: [-10, 10] });
    expect(parseView({ x: [1, 0], y: [0, 1] }, view)).toBe(view);
  });
});
