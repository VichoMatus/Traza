/**
 * Ejemplos de la sección Gráficos 3D.
 *
 * Para agregar uno, copia un bloque { … } de la lista y cambia sus datos:
 *   id           nombre corto sin espacios ni tildes; no se puede repetir (va en los links).
 *   name         lo que lee el alumno en el botón.
 *   latex        la función, sin escribir "z =", con x e y; o una ecuación con x, y, z: "x^2+y^2=4".
 *                Cada \ se escribe doble: "\\frac{x}{2}".
 *                Otras letras (a, b…) se convierten en barras para moverlas.
 *   parameters   opcional: valor inicial de cada barra, entre −5 y 5. Si falta, 1.
 *   size         hasta dónde llegan x e y (y también z, en una ecuación). Con 4, van de −4 a 4.
 *   explanation  una o dos frases simples que inviten a mover los cortes.
 * El alto del gráfico se ajusta solo. `pnpm test` revisa que la función esté bien escrita.
 */
export interface Example3D {
  id: string;
  name: string;
  /** LaTeX del lado derecho de z = …, o una ecuación con x, y, z. */
  latex: string;
  /** Valores iniciales de las barras; si falta, 1. */
  parameters?: Readonly<Record<string, number>>;
  /** Mitad del lado del dominio: x e y van de −size a size. */
  size: number;
  /** Una o dos frases simples sobre lo que se ve. */
  explanation: string;
}

export const EXAMPLES_3D: readonly Example3D[] = [
  {
    id: "plano",
    name: "Plano",
    latex: "\\frac{x}{2}+\\frac{y}{4}+1",
    size: 4,
    explanation: "Es una hoja plana e inclinada. Córtala donde quieras: siempre aparece una línea recta.",
  },
  {
    id: "paraboloide",
    name: "Paraboloide",
    latex: "x^2+y^2",
    size: 3,
    explanation:
      "Tiene forma de tazón. Corta a cierta altura (z) y verás un círculo; corta en x o en y y verás una parábola.",
  },
  {
    id: "silla",
    name: "Silla de montar",
    latex: "x^2-y^2",
    size: 3,
    explanation:
      "Desde el centro, hacia un lado sube y hacia el otro baja. Compara el corte en x con el corte en y: una parábola se abre hacia abajo y la otra hacia arriba.",
  },
  {
    id: "onda",
    name: "Onda",
    latex: "\\sin\\left(x\\right)\\cos\\left(y\\right)",
    size: 6,
    explanation:
      "Sube y baja como una caja de huevos. Mueve el corte en x o en y y mira cómo la onda crece y se achica.",
  },
  {
    id: "esfera",
    name: "Esfera",
    latex: "x^2+y^2+z^2=r^2",
    parameters: { r: 3 },
    size: 5,
    explanation:
      "Todos sus puntos están a la misma distancia del centro: el radio r. Mueve r para agrandarla y mueve k: cada corte es un círculo.",
  },
  {
    id: "cilindro",
    name: "Cilindro",
    latex: "x^2+y^2=r^2",
    parameters: { r: 2 },
    size: 5,
    explanation:
      "Es un tubo de radio r. Corta en z y verás siempre el mismo círculo; corta en x o en y y verás líneas rectas.",
  },
  {
    id: "cono",
    name: "Cono",
    latex: "x^2+y^2=\\left(az\\right)^2",
    parameters: { a: 0.5 },
    size: 5,
    explanation:
      "Son dos conos unidos por la punta. Mueve a para abrirlos. Corta en z y verás un círculo que crece al alejarse de la punta.",
  },
  {
    id: "elipsoide",
    name: "Elipsoide",
    latex: "\\frac{x^2}{a^2}+\\frac{y^2}{b^2}+\\frac{z^2}{c^2}=1",
    parameters: { a: 4, b: 2, c: 3 },
    size: 5,
    explanation:
      "Es una esfera estirada. Las letras a, b y c dicen cuánto mide desde el centro hacia x, y, z. Si las tres son iguales, vuelve a ser una esfera.",
  },
];
