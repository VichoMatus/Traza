/** Error que se le puede mostrar tal cual al alumno: siempre dice cómo arreglarlo. */
export class MathInputError extends Error {}

const OP_NAMES: Record<string, string> = { "*": "·", "/": "÷", "-": "−" };
const op = (value: string) => OP_NAMES[value] ?? value;

export const messages = {
  empty: "Escribe una función. Por ejemplo: x² + 1",
  missingClose: "Falta cerrar un paréntesis: agrega )",
  extraClose: "Sobra un paréntesis de cierre. Bórralo o agrega el que abre: (",
  emptyParentheses: "El paréntesis está vacío. Escribe algo adentro.",
  emptyBox: "Falta completar una casilla vacía.",
  emptyPower: "Falta escribir el exponente. Por ejemplo: x²",
  emptyFraction: "A la fracción le falta un número arriba o abajo.",
  emptyRoot: "Escribe algo dentro de la raíz. Por ejemplo: √x",
  emptyBars: "Escribe algo dentro del valor absoluto. Por ejemplo: |x|",
  missingBar: "Falta cerrar el valor absoluto: agrega |",
  missingBase: "Falta escribir a qué se eleva. Por ejemplo: x²",
  incomplete: "La función está incompleta. Revisa si falta un número o un signo.",
  subscript: "No uses subíndices. Escribe solo una letra, como a o b.",
  tooLong: "La función es muy larga. Prueba con una más corta.",
  equals: "Escribe solo lo que va después del signo =. Por ejemplo: 2x + 1",
  emptySide: "Falta escribir algo al lado del signo =.",
  manyEquals: "Hay más de un signo =. Deja solo uno.",
  noVariables: "A la ecuación le falta x, y o z. Por ejemplo: x² + y² + z² = 4",
  unknownSymbol: (symbol: string) => `No conozco el símbolo «${symbol}». Bórralo y prueba de nuevo.`,
  unknownFunction: (name: string, suggestion: string | null) =>
    suggestion
      ? `No conozco la función «${name}». ¿Quisiste decir «${suggestion}»?`
      : `No conozco la función «${name}». Si querías multiplicar, usa el signo ·`,
  missingAfter: (value: string) => `Después del ${op(value)} falta un número o una letra.`,
  missingBefore: (value: string) => `Antes del ${op(value)} falta un número o una letra.`,
  missingBetween: (first: string, second: string) =>
    `Hay dos signos seguidos: ${op(first)} y ${op(second)}. Borra uno.`,
  missingArgument: (name: string) => `A «${name}» le falta el valor. Por ejemplo: ${name}(x)`,
  noInverse: (name: string) => `Para dividir, escribe 1/${name}(x) en vez de ${name}⁻¹(x).`,
  onlyX: "Aquí la función depende solo de x. Cambia la y por x.",
} as const;
