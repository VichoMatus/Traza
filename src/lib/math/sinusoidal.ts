import { asPiFraction, formatDegrees, formatNumber, formatPi } from "./format";
import type { View } from "./view";

/** y = A·sen(B(x − C)) + D, o con coseno. Ángulos siempre en radianes. */
export interface Sinusoid {
  fn: "sen" | "cos";
  a: number;
  b: number;
  c: number;
  d: number;
}

export function evaluateSinusoid({ fn, a, b, c, d }: Sinusoid, x: number): number {
  const angle = b * (x - c);
  return a * (fn === "sen" ? Math.sin(angle) : Math.cos(angle)) + d;
}

/** Período 2π/|B|, o null si B = 0 (la función es constante). */
export function period(b: number): number | null {
  return b === 0 ? null : (2 * Math.PI) / Math.abs(b);
}

export type AngleUnit = "pi" | "degrees";
type Interval = [number, number];

/** Sin onda (A = 0 o B = 0) la función es una recta horizontal: devuelve su altura. */
export function flatValue(s: Sinusoid): number | null {
  return s.a === 0 || s.b === 0 ? evaluateSinusoid(s, s.c) : null;
}

/* ---------- Textos ---------- */

export const formatAngle = (value: number, unit: AngleUnit) =>
  unit === "pi" ? formatPi(value) : formatDegrees(value);

/** Fracción simplificada n/d. */
function reduce(n: number, d: number): [number, number] {
  const gcd = (p: number, q: number): number => (q === 0 ? p : gcd(q, p % q));
  const divisor = gcd(n, d);
  return [n / divisor, d / divisor];
}

/** Período escrito exacto ("8π/5"), porque B avanza de cuarto en cuarto. */
export function formatPeriod(b: number, unit: AngleUnit): string {
  const value = period(b);
  if (value === null) return "no tiene";
  const quarters = Math.abs(b) * 4;
  if (unit === "degrees" || !Number.isInteger(quarters)) return formatAngle(value, unit);
  const [n, d] = reduce(8, quarters);
  return `${n === 1 ? "" : n}π${d === 1 ? "" : `/${d}`}`;
}

/** Fórmula en LaTeX con los signos resueltos: "x + π/4", nunca "x − −π/4". */
export function sinusoidLatex(s: Sinusoid, unit: AngleUnit): string {
  const { fn, a, b, c, d } = s;
  const num = (value: number) => formatNumber(value).replace("−", "-").replace(",", "{,}");
  const plus = (value: number) =>
    value === 0 ? "" : ` ${value < 0 ? "-" : "+"} ${num(Math.abs(value))}`;
  if (a === 0) return `y = ${num(d)}`;

  const angle = (value: number) => {
    const fraction = unit === "pi" ? asPiFraction(value) : null;
    if (!fraction) return formatAngle(value, unit).replace(",", "{,}").replace("°", "^\\circ");
    const top = `${fraction[0] === 1 ? "" : fraction[0]}\\pi`;
    return fraction[1] === 1 ? top : `\\frac{${top}}{${fraction[1]}}`;
  };
  const shift = c === 0 ? "x" : `x ${c < 0 ? "+" : "-"} ${angle(Math.abs(c))}`;
  const coefficient = (value: number) => (value === 1 ? "" : value === -1 ? "-" : num(value));
  const inside =
    b === 0 ? "0" : c === 0 || b === 1 ? `${coefficient(b)}${shift}` : `${coefficient(b)}(${shift})`;
  const name = fn === "sen" ? "\\operatorname{sen}" : "\\cos";
  const result = b === 0 ? ` = ${num(evaluateSinusoid(s, 0))}` : "";
  return `y = ${coefficient(a)}${name}\\left(${inside}\\right)${plus(d)}${result}`;
}

const WAIT = "Mueve una barra y aquí te contamos qué cambia.";

/** Explica en una frase qué cambió entre dos ondas. */
export function describeChange(before: Sinusoid | null, after: Sinusoid, unit: AngleUnit): string {
  if (!before) return WAIT;
  const changed = (["fn", "a", "b", "c", "d"] as const).filter((key) => before[key] !== after[key]);
  const only = changed[0];
  if (!only) return "Volviste al valor de antes: la curva queda igual.";
  if (changed.length > 1) return describeWave(after, unit);
  switch (only) {
    case "a":
      return describeA(before.a, after);
    case "b":
      return describeB(before.b, after, unit);
    case "c":
      return describeC(before.c, after, unit);
    case "d":
      return describeD(before.d, after);
    case "fn":
      return describeFn(after);
  }
}

const line = (s: Sinusoid) => `la recta y = ${formatNumber(evaluateSinusoid(s, s.c))}`;

function describeWave(s: Sinusoid, unit: AngleUnit): string {
  if (flatValue(s) !== null) return `Ahora no hay onda: queda ${line(s)}.`;
  return `Ahora la onda tiene amplitud ${formatNumber(Math.abs(s.a))}, período ${formatPeriod(s.b, unit)} y línea media y = ${formatNumber(s.d)}.`;
}

/** "Aumentaste B" si es positivo; con negativos es más claro hablar de la distancia a 0. */
function resized(name: string, value: number, grows: boolean): string {
  if (value > 0) return `${grows ? "Aumentaste" : "Disminuiste"} ${name}`;
  return grows ? `Alejaste ${name} de 0` : `Acercaste ${name} a 0`;
}

function describeA(old: number, s: Sinusoid): string {
  const size = formatNumber(Math.abs(s.a));
  if (s.b === 0) {
    return s.fn === "sen"
      ? `Cambiaste A, pero con B = 0 no hay onda: sigue ${line(s)}.`
      : `Cambiaste A. Con B = 0 no hay onda: ahora queda ${line(s)}.`;
  }
  if (s.a === 0) return `Dejaste A en 0: la onda se aplana y queda ${line(s)}.`;
  if (old === 0) {
    return `A ya no es 0: vuelve la onda, con amplitud ${size}${s.a < 0 ? " y dada vuelta" : ""}.`;
  }
  const grows = Math.abs(s.a) > Math.abs(old);
  if (old * s.a < 0) {
    const same = Math.abs(s.a) === Math.abs(old);
    return `A cambió de signo: la onda se da vuelta y la amplitud ${same ? "sigue en" : grows ? "sube a" : "baja a"} ${size}.`;
  }
  return `${resized("A", s.a, grows)}: la onda se hace más ${grows ? "alta" : "baja"} y la amplitud ${grows ? "sube" : "baja"} a ${size}.`;
}

function describeB(old: number, s: Sinusoid, unit: AngleUnit): string {
  if (s.a === 0) return `Cambiaste B, pero con A = 0 no se nota: sigue ${line(s)}.`;
  if (s.b === 0) {
    return `Dejaste B en 0: la curva ya no se repite y queda ${line(s)}, sin período ni desfase.`;
  }
  const length = formatPeriod(s.b, unit);
  if (old === 0) return `B ya no es 0: vuelve la onda, con período ${length}.`;
  const faster = Math.abs(s.b) > Math.abs(old);
  const trend = `el período ${faster ? "baja" : "sube"} a ${length}`;
  if (old * s.b < 0) {
    const same = Math.abs(s.b) === Math.abs(old);
    // El coseno es simétrico respecto de x = C: reflejado es la misma curva.
    if (s.fn === "cos") {
      return same
        ? `B cambió de signo: en el coseno la curva queda igual, con período ${length}.`
        : `B cambió de signo, que en el coseno no se nota, y ${trend}.`;
    }
    return `B cambió de signo: la onda se refleja de lado a lado y ${same ? `el período sigue en ${length}` : trend}.`;
  }
  return `${resized("B", s.b, faster)}: la onda ${faster ? "se repite más seguido" : "se estira"} y ${trend}.`;
}

function describeC(old: number, s: Sinusoid, unit: AngleUnit): string {
  if (flatValue(s) !== null) {
    return `Cambiaste C, pero con ${s.a === 0 ? "A" : "B"} = 0 no se nota: sigue ${line(s)}.`;
  }
  const right = s.c > old;
  const start = `${right ? "Aumentaste" : "Disminuiste"} C: la onda se corre a la ${right ? "derecha" : "izquierda"}`;
  const turns = Math.abs(s.c - old) / (period(s.b) ?? 1);
  if (Math.abs(turns - Math.round(turns)) < 1e-6) {
    return `${start} justo ${turns < 1.5 ? "un período" : `${Math.round(turns)} períodos`}, por eso se ve igual.`;
  }
  return `${start} y ahora parte en x = ${formatAngle(s.c, unit)}.`;
}

function describeD(old: number, s: Sinusoid): string {
  const up = s.d > old;
  const verb = up ? "sube" : "baja";
  const start = `${up ? "Aumentaste" : "Disminuiste"} D:`;
  const flat = flatValue(s);
  return flat === null
    ? `${start} toda la onda ${verb} y la línea media queda en y = ${formatNumber(s.d)}.`
    : `${start} la recta ${verb} a y = ${formatNumber(flat)}.`;
}

function describeFn(s: Sinusoid): string {
  const name = s.fn === "sen" ? "seno" : "coseno";
  if (s.a === 0) return `Cambiaste a ${name}, pero con A = 0 no se nota: sigue ${line(s)}.`;
  if (s.b === 0) {
    return `Cambiaste a ${name}: con B = 0 no hay onda y queda ${line(s)}.`;
  }
  const start =
    s.fn === "sen"
      ? `en la línea media y ${s.a * s.b > 0 ? "sube" : "baja"}`
      : `en su punto más ${s.a > 0 ? "alto" : "bajo"}`;
  return `Cambiaste a ${name}: la onda tiene la misma forma, pero ahora parte ${start}.`;
}

/** Explica qué muestra el círculo. */
export function describeCircle({ fn, a, b }: Sinusoid): string {
  if (a === 0) return "Con A = 0 el radio es 0 y el círculo se reduce a un punto.";
  if (b === 0) return "Con B = 0 el ángulo es siempre 0: el punto del círculo no gira.";
  const start = fn === "sen" ? (a > 0 ? "a la derecha" : "a la izquierda") : a > 0 ? "arriba" : "abajo";
  const why =
    a < 0
      ? " (al lado opuesto, porque A es negativo)"
      : fn === "cos"
        ? " (un cuarto de vuelta más adelante que el seno)"
        : "";
  return `El punto parte ${start}${why} y ${b > 0 ? "gira en contra del reloj" : "gira como el reloj, porque B es negativo"}. Su altura es la misma en el círculo y en la curva.`;
}

/* ---------- Geometría ---------- */

/** Vista que siempre muestra la onda completa y al menos un período desde x = C. */
export function fitView(s: Sinusoid): View {
  const height = Math.abs(s.a);
  const end = s.c + (flatValue(s) === null ? (period(s.b) ?? 0) : 0);
  return {
    x: [Math.min(-Math.PI, s.c - Math.PI / 3), Math.max(3 * Math.PI, end + Math.PI / 4)],
    y: [Math.min(-5, s.d - height - 1.6), Math.max(5, s.d + height + 1.8)],
  };
}

/** Recorrido del punto: períodos completos desde x = C, para que el círculo gire sin saltos. */
export function travelRange(s: Sinusoid, [, right]: Interval): Interval {
  const length = flatValue(s) === null ? period(s.b) : null;
  if (length === null) return [s.c, right];
  return [s.c, s.c + length * Math.max(1, Math.floor((right - s.c) / length + 1e-9))];
}

/**
 * Punto del círculo de radio |A| para un x, respecto del centro. Su altura es A·sen θ
 * o A·cos θ; el coseno parte un cuarto de vuelta más adelante.
 */
export function circlePoint(s: Sinusoid, x: number): { angle: number; turn: number; point: Interval } {
  const angle = s.b * (x - s.c);
  const start = (s.fn === "cos" ? Math.PI / 2 : 0) + (s.a < 0 ? Math.PI : 0);
  const r = Math.abs(s.a);
  return {
    angle,
    turn: start,
    point: [r * Math.cos(start + angle), r * Math.sin(start + angle)],
  };
}

/** Punto más alto (seno) o el opuesto a la partida (coseno), dentro del primer período. */
export function amplitudeMark(s: Sinusoid): Interval | null {
  const length = flatValue(s) === null ? period(s.b) : null;
  if (length === null) return null;
  if (s.fn === "cos") return [s.c + length / 2, s.d - s.a];
  return [s.c + length * (s.a * s.b > 0 ? 0.25 : 0.75), s.d + Math.abs(s.a)];
}
