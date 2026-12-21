import type { Challenge } from "@/lib/math/challenges";

/*
 * Retos de funciones sinusoidales: y = A·sen(B(x − C)) + D
 *
 * Para agregar un reto, copia uno de los bloques { … }, pégalo al final de la lista y cambia:
 *   id     Un nombre corto y único, sin espacios. Va en los links: no lo cambies después.
 *   name   El título que ve el alumno.
 *   task   Qué tiene que hacer, en una frase.
 *   goal   La curva meta. fn puede ser "sen" o "cos".
 *   start  Las barras que aparecen y el valor en que parten.
 *          Las que no escribas aquí no se muestran y quedan fijas en el valor de la meta.
 *
 * Valores posibles (los decimales se escriben con punto):
 *   a  de -4 a 4, de 0.5 en 0.5 (en la meta no puede ser 0)
 *   b  de 0.5 a 4, de 0.5 en 0.5
 *   c  de -2 a 2, de 0.25 en 0.25. Se mide en π: 0.5 es π/2, 1 es π, -0.25 es −π/4
 *   d  de -3 a 3, de 0.5 en 0.5
 *
 * El número del reto es su lugar en la lista. No hay que tocar nada más.
 * Con "pnpm test" se revisa que todos los retos tengan solución.
 */
export const CHALLENGES: readonly [Challenge, ...Challenge[]] = [
  {
    id: "altura",
    name: "Altura",
    task: "Mueve A hasta que tu curva sea igual a la meta.",
    goal: { fn: "sen", a: 3, b: 1, c: 0, d: 0 },
    start: { a: 1 },
  },
  {
    id: "linea-media",
    name: "Línea media",
    task: "Ajusta la altura con A y sube o baja la onda con D.",
    goal: { fn: "sen", a: 1.5, b: 1, c: 0, d: 2 },
    start: { a: 3, d: 0 },
  },
  {
    id: "periodo",
    name: "Período",
    task: "Mueve B hasta que tu onda se repita tan seguido como la meta.",
    goal: { fn: "sen", a: 2, b: 2.5, c: 0, d: 0 },
    start: { b: 1 },
  },
  {
    id: "desfase",
    name: "Desfase",
    task: "Mueve C para correr tu onda hacia los lados.",
    goal: { fn: "sen", a: 2, b: 1, c: 0.75, d: 0 },
    start: { c: 0 },
  },
  {
    id: "todo-junto",
    name: "Todo junto",
    task: "Usa las cuatro barras. Un buen orden es A, D, B y al final C.",
    goal: { fn: "sen", a: 2.5, b: 2, c: 0.25, d: -1 },
    start: { a: 1, b: 1, c: 0, d: 0 },
  },
];
