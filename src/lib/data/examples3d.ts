/**
 * Ejemplos de la sección Gráficos 3D.
 *
 * Para agregar uno, copia un bloque { … } de la lista y cambia sus datos:
 *   id           nombre corto sin espacios ni tildes; no se puede repetir (va en los links).
 *   name         lo que lee el alumno en el botón.
 *   latex        la función, sin escribir "z =". Usa x e y. Cada \ se escribe doble: "\\frac{x}{2}".
 *                Otras letras (a, b…) se convierten en barras para moverlas.
 *   size         hasta dónde llegan x e y. Con 4, van de −4 a 4.
 *   explanation  una o dos frases simples que inviten a mover los cortes.
 * El alto del gráfico se ajusta solo. `pnpm test` revisa que la función esté bien escrita.
 */
export interface Example3D {
  id: string;
  name: string;
  /** LaTeX del lado derecho de z = … */
  latex: string;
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
];
