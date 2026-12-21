export interface Example2D {
  name: string;
  /** Qué se puede ver o probar, en una frase. */
  description: string;
  /** LaTeX de una o más funciones. */
  functions: readonly string[];
  /** Valores de las barras; si falta, 1. */
  params?: Readonly<Record<string, number>>;
}

export const EXAMPLES_2D: readonly Example2D[] = [
  {
    name: "Recta",
    description: "Mueve a para inclinarla y b para subirla o bajarla.",
    functions: ["ax+b"],
  },
  {
    name: "Parábola",
    description: "Mueve a, b y c y mira cómo cambia.",
    functions: ["ax^2+bx+c"],
    params: { b: -2, c: -1 },
  },
  {
    name: "Seno y coseno",
    description: "Dos ondas iguales, una corrida respecto de la otra.",
    functions: ["\\sin\\left(x\\right)", "\\cos\\left(x\\right)"],
  },
  {
    name: "Tangente",
    description: "Se repite, y tiene cortes donde no existe.",
    functions: ["\\tan\\left(x\\right)"],
  },
  {
    name: "Uno dividido por x",
    description: "No existe en x = 0: no se puede dividir por cero.",
    functions: ["\\frac{1}{x}"],
  },
  {
    name: "Logaritmo natural",
    description: "Solo existe cuando x es mayor que 0.",
    functions: ["\\ln\\left(x\\right)"],
  },
  {
    name: "Raíz cuadrada",
    description: "Parte en x = 0 y crece cada vez más lento.",
    functions: ["\\sqrt{x}"],
  },
  {
    name: "Valor absoluto",
    description: "Forma una V. Mueve a para correrla hacia los lados.",
    functions: ["\\left|x-a\\right|"],
  },
  {
    name: "Exponencial",
    description: "Crece cada vez más rápido y nunca toca el eje x.",
    functions: ["e^{x}"],
  },
];
