import { describe, expect, it } from "vitest";
import { compileExpression } from "@/lib/math/expression";
import { latexToSpanish, latexToSpeech } from "@/lib/math/latex";

const value = (source: string, scope = {}) => {
  const result = compileExpression(source, ["x", "y"]);
  if (!result.ok) throw new Error(`${source}: ${result.error}`);
  return result.evaluate({ x: 2, y: 3, ...scope });
};
const error = (source: string) => {
  const result = compileExpression(source);
  return result.ok ? null : result.error;
};

describe("escribir funciones", () => {
  it.each([
    ["x^2+1", 5],
    ["-x^2", -4],
    ["2x", 4],
    ["2,5x", 5],
    ["2{,}5x", 5],
    ["\\frac{x}{4}", 0.5],
    ["\\frac12", 0.5],
    ["x^{-1}", 0.5],
    ["\\frac{1}{2}x", 1],
    ["\\sqrt{x+2}", 2],
    ["\\sqrt[3]{-8}", -2],
    ["\\operatorname{sen}\\left(x\\right)", Math.sin(2)],
    ["sen(x)", Math.sin(2)],
    ["sen 2x", Math.sin(4)],
    ["\\sin x\\cos x", Math.sin(2) * Math.cos(2)],
    ["\\sin^2x", Math.sin(2) ** 2],
    ["\\sin\\left(x\\right)^2", Math.sin(2) ** 2],
    ["\\sin^{-1}(0)", 0],
    ["2xsen(x)", 4 * Math.sin(2)],
    ["\\ln(x)", Math.log(2)],
    ["\\log(100)", 2],
    ["\\log_{2}(8)", 3],
    ["\\exponentialE^{x}", Math.exp(2)],
    ["e^x", Math.exp(2)],
    ["\\left|x-5\\right|", 3],
    ["|x-5|+|x|", 5],
    ["2|x|", 4],
    ["\\pi x", 2 * Math.PI],
    ["y=x+1", 3],
    ["f(x)=x+1", 3],
    ["f\\left(x\\right)=x+1", 3],
    ["x y", 6],
    ["\\mleft(x+1\\mright)\\mleft(x-1\\mright)", 3],
    ["-\\frac{x}{2}", -1],
    ["6/2x", 6],
  ])("%s", (source, expected) => expect(value(source)).toBeCloseTo(expected, 10));

  it("detecta las letras que necesitan barra", () => {
    const result = compileExpression("ax^2+bx+c+e+\\pi");
    expect(result.ok && result.parameters).toEqual(["a", "b", "c"]);
    expect(value("ax+i", { a: 3, i: 1 })).toBe(7);
  });

  it("devuelve NaN fuera del dominio, sin lanzar errores", () => {
    expect(value("\\sqrt{x}", { x: -1 })).toBeNaN();
    expect(value("\\ln x", { x: -1 })).toBeNaN();
    expect(value("\\sqrt[4]{x}", { x: -1 })).toBeNaN();
  });

  it("deriva", () => {
    const result = compileExpression("x^2y", ["x", "y"]);
    expect(result.ok && result.derivative("x")?.({ x: 2, y: 3 })).toBe(12);
  });
});

describe("errores que ayudan", () => {
  it.each([
    ["", /Escribe una función/],
    ["(x+1", /Falta cerrar un paréntesis/],
    ["\\left(x+1\\right.", /Falta cerrar un paréntesis/],
    ["sen(x", /Falta cerrar un paréntesis/],
    ["x+1)", /Sobra un paréntesis/],
    ["x+", /Después del \+ falta/],
    ["(x+)", /Después del \+ falta/],
    ["x+*2", /dos signos seguidos/],
    ["*x", /Antes del · falta/],
    ["snen(x)", /«snen».*«sen»/],
    ["\\frac{1}{}", /fracción/],
    ["\\frac{\\placeholder{}}{2}", /fracción/],
    ["\\sqrt{}", /raíz/],
    ["x^{}", /exponente/],
    ["\\sin", /«sen» le falta/],
    ["x=2", /después del signo =/],
    ["x+y", /solo de x/],
    ["x!", /«!»/],
    ["|x", /valor absoluto/],
    ["()", /vacío/],
  ])("%s", (source, expected) => expect(error(source)).toMatch(expected));

  it("no ejecuta nada fuera de la lista", () => {
    for (const source of ["import(x)", "\\operatorname{evaluate}(x)", "x;y", "constructor(x)", '"a"', "[1,2]"]) {
      expect(error(source), source).not.toBeNull();
    }
  });
});

describe("mostrar y leer fórmulas en español", () => {
  it.each([
    ["\\sin(x)", "\\operatorname{sen}(x)"],
    ["\\arcsin x", "\\operatorname{arcsen} x"],
    ["2sen(x)+ln(x)", "2\\operatorname{sen}(x)+\\operatorname{ln}(x)"],
    ["\\frac{cos(x)}{2}", "\\frac{\\operatorname{cos}(x)}{2}"],
    ["\\operatorname{sen}(x)+\\cos(x)", "\\operatorname{sen}(x)+\\cos(x)"],
  ])("%s", (source, expected) => expect(latexToSpanish(source)).toBe(expected));

  it.each([
    ["\\frac{x^2}{4}", "fracción x al cuadrado sobre 4,"],
    ["\\sqrt{x+1}", "raíz de x más 1,"],
    ["2{,}5x-\\left|x\\right|", "2,5x menos valor absoluto de x,"],
  ])("lee %s", (source, expected) => expect(latexToSpeech(source)).toBe(expected));
});
