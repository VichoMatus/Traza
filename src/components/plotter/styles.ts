import { NAMES, type FunctionName } from "@/lib/math/plotter";

export const COLORS = [
  { name: "Azul", value: "var(--serie-1)" },
  { name: "Rojo", value: "var(--serie-2)" },
  { name: "Verde", value: "var(--serie-3)" },
  { name: "Morado", value: "var(--serie-4)" },
  { name: "Naranjo", value: "var(--serie-5)" },
  { name: "Turquesa", value: "var(--serie-6)" },
] as const;

export const colorOf = (index: number) => COLORS[index]?.value ?? COLORS[0].value;

/** Un patrón de línea fijo por nombre: dos funciones nunca se ven iguales, ni con el mismo color. */
const DASHES = [
  undefined,
  "0.9rem 0.45rem",
  "0.25rem 0.3rem",
  "1rem 0.35rem 0.25rem 0.35rem",
  "1.7rem 0.45rem",
  "0.9rem 0.3rem 0.25rem 0.3rem 0.25rem 0.3rem",
] as const;

export const dashOf = (name: FunctionName) => DASHES[NAMES.indexOf(name)];
