import { asPiFraction, formatNumber } from "./format";
import { evaluateSinusoid, period, type Sinusoid } from "./sinusoidal";
import { isRecord, readNumber } from "@/lib/state/share";

export type Bar = "a" | "b" | "c" | "d";

/** Posición de las barras. C va en múltiplos de π (0.5 es π/2) para que los pasos sean exactos. */
export type Values = Record<Bar, number>;

export interface Challenge {
  id: string;
  name: string;
  task: string;
  goal: Values & { fn: Sinusoid["fn"] };
  /** Barras que se pueden mover y dónde parten. Las demás quedan fijas en el valor de la meta. */
  start: Partial<Values>;
}

export interface ChallengeState {
  id: string;
  values: Values;
}

export const BAR_NAMES: readonly Bar[] = ["a", "b", "c", "d"];

export const BARS: Record<Bar, { min: number; max: number; step: number }> = {
  a: { min: -4, max: 4, step: 0.5 },
  b: { min: 0.5, max: 4, step: 0.5 },
  c: { min: -2, max: 2, step: 0.25 },
  d: { min: -3, max: 3, step: 0.5 },
};

const EPSILON = 1e-6;
const TURN = 2 * Math.PI;
const near = (x: number, y: number) => Math.abs(x - y) < EPSILON;

export const visibleBars = (challenge: Challenge): Bar[] =>
  BAR_NAMES.filter((bar) => challenge.start[bar] !== undefined);

export const toSinusoid = (values: Values, fn: Sinusoid["fn"]): Sinusoid => ({
  fn,
  a: values.a,
  b: values.b,
  c: values.c * Math.PI,
  d: values.d,
});

export function startState({ id, goal, start }: Challenge): ChallengeState {
  const { a, b, c, d } = goal;
  return { id, values: { a, b, c, d, ...start } };
}

/** ¿La barra puede quedar justo en este valor? */
export function isReachable(bar: Bar, value: number): boolean {
  const { min, max, step } = BARS[bar];
  const steps = (value - min) / step;
  return value > min - EPSILON && value < max + EPSILON && near(steps, Math.round(steps));
}

/** Valida lo que llega por link: nivel existente, barras en su rango y en su paso. */
export function parseChallengeState(
  raw: unknown,
  challenges: readonly Challenge[],
): ChallengeState | null {
  if (!isRecord(raw)) return null;
  const challenge = challenges.find(({ id }) => id === raw.id);
  if (!challenge) return null;
  const state = startState(challenge);
  const values = isRecord(raw.values) ? raw.values : {};
  for (const bar of visibleBars(challenge)) {
    const { min, max, step } = BARS[bar];
    const value = readNumber(values[bar], state.values[bar], min, max);
    state.values[bar] = Math.min(max, min + Math.round((value - min) / step) * step);
  }
  return state;
}

/** Forma única de cada onda: altura·cos(frecuencia·x − fase) + línea media. */
interface Wave {
  height: number;
  frequency: number;
  phase: number;
  middle: number;
}

/** null si la curva es una línea recta. */
function toWave({ fn, a, b, c, d }: Sinusoid): Wave | null {
  if (a === 0 || b === 0) return null;
  const phase = (b * c + (fn === "sen" ? Math.PI / 2 : 0)) * Math.sign(b);
  return {
    height: Math.abs(a),
    frequency: Math.abs(b),
    phase: a < 0 ? phase + Math.PI : phase,
    middle: d,
  };
}

/**
 * ¿Se ven iguales las dos curvas? Compara alturas en muchos puntos, no los parámetros.
 * Los puntos no son equiespaciados: así una onda muy rápida no puede calzar por casualidad.
 */
export function sameCurve(curve: Sinusoid, goal: Sinusoid): boolean {
  const tolerance = 0.01 * (toWave(goal)?.height ?? 1);
  // Al menos dos períodos de la onda más lenta, con un límite para B casi 0.
  const longest = Math.max(period(curve.b) ?? 0, period(goal.b) ?? 0);
  const half = Math.min(1000, Math.max(TURN, longest));
  for (let i = 0; i < 600; i++) {
    const x = half * (2 * ((i * 0.6180339887498949) % 1) - 1);
    const difference = evaluateSinusoid(curve, x) - evaluateSinusoid(goal, x);
    if (!(Math.abs(difference) <= tolerance)) return false;
  }
  return true;
}

export const isSolved = (values: Values, { goal }: Challenge): boolean =>
  sameCurve(toSinusoid(values, goal.fn), toSinusoid(goal, goal.fn));

export const sameNumbers = (values: Values, { goal }: Challenge): boolean =>
  BAR_NAMES.every((bar) => near(values[bar], goal[bar]));

/**
 * Solución más cercana a lo que lleva el alumno, entre todas las equivalentes que las barras
 * visibles pueden alcanzar. Prefiere conservar los signos de A y B y luego el menor
 * movimiento de C. Así la pista nunca apunta a algo imposible.
 */
function nearestSolution(values: Values, challenge: Challenge): Values | null {
  const { goal, start } = challenge;
  const target = toWave(toSinusoid(goal, goal.fn));
  if (!target) return null;
  let best: { solution: Values; flips: number; shift: number } | null = null;

  for (const signA of [1, -1]) {
    for (const signB of [1, -1]) {
      const base: Values = {
        a: signA * Math.abs(goal.a),
        b: signB * Math.abs(goal.b),
        c: 0,
        d: goal.d,
      };
      const wave = toWave(toSinusoid(base, goal.fn));
      if (!wave) continue;
      // Correr C hacia la derecha suma frecuencia·C a la fase.
      const first = (target.phase - wave.phase) / target.frequency / Math.PI;
      const turn = 2 / target.frequency;
      const from = Math.ceil((BARS.c.min - first) / turn - EPSILON);
      const to = Math.floor((BARS.c.max - first) / turn + EPSILON);
      for (let k = from; k <= to; k++) {
        const solution = { ...base, c: first + k * turn };
        const possible = BAR_NAMES.every((bar) =>
          start[bar] === undefined
            ? near(solution[bar], values[bar])
            : isReachable(bar, solution[bar]),
        );
        if (!possible) continue;
        const flips =
          Number(signA !== Math.sign(values.a || goal.a)) +
          Number(signB !== Math.sign(values.b || goal.b));
        const shift = Math.abs(solution.c - values.c);
        if (!best || flips < best.flips || (flips === best.flips && shift < best.shift)) {
          best = { solution, flips, shift };
        }
      }
    }
  }
  return best?.solution ?? null;
}

export interface Hint {
  bar: Bar;
  /** 1: subir la barra. −1: bajarla. */
  direction: 1 | -1;
  message: string;
}

/** Primer error por corregir (altura, línea media, período, desfase), o null si ya calza. */
export function getHint(values: Values, challenge: Challenge): Hint | null {
  if (isSolved(values, challenge)) return null;
  const solution = nearestSolution(values, challenge);
  if (!solution) return null;

  const order: readonly Bar[] = ["a", "d", "b", "c"];
  const wrong = order.filter((bar) => !near(values[bar], solution[bar]));
  // Una línea recta no tiene período ni desfase: primero hay que recuperar la onda.
  const flat = wrong.find((bar) => (bar === "a" || bar === "b") && values[bar] === 0);
  const bar = flat ?? wrong[0];
  if (!bar) return null;

  const direction = solution[bar] > values[bar] ? 1 : -1;
  const advice = flat
    ? `Con ${flat.toUpperCase()} = 0 no hay onda, solo una línea recta: ${move(flat, direction)}.`
    : describe(bar, values, solution, challenge, direction);
  return { bar, direction, message: praise(wrong, challenge, flat !== undefined) + advice };
}

const move = (bar: Bar, direction: 1 | -1) =>
  `${direction > 0 ? "sube" : "baja"} ${bar.toUpperCase()}`;

function describe(
  bar: Bar,
  values: Values,
  solution: Values,
  challenge: Challenge,
  direction: 1 | -1,
): string {
  const action = move(bar, direction);
  if (bar === "d") return `Tu onda está muy ${direction > 0 ? "abajo" : "arriba"}: ${action}.`;
  if (bar === "c") {
    return `Está corrida: muévela hacia la ${direction > 0 ? "derecha" : "izquierda"} (${action}).`;
  }

  const now = values[bar];
  const next = solution[bar];
  if (now * next < 0) {
    const sign = next > 0 ? "un número positivo" : "un número negativo";
    const problem =
      bar === "a" && challenge.start.c === undefined ? "Tu onda está al revés: " : "Prueba otro signo: ";
    return `${problem}${action} hasta llegar a ${sign}.`;
  }
  const grow = Math.abs(next) > Math.abs(now);
  // Con números negativos, "baja A" para tener más altura confunde: se explica.
  const detail = now < 0 ? ` (${grow ? "más lejos" : "más cerca"} del 0)` : "";
  const problem =
    bar === "a"
      ? grow
        ? "A tu onda le falta altura"
        : "Tu onda es demasiado alta"
      : grow
        ? "Tu onda se repite muy poco"
        : "Tu onda se repite muy seguido";
  return `${problem}: ${action}${detail}.`;
}

/** Reconoce lo que ya está bien, solo entre las barras que el alumno mueve. */
function praise(wrong: readonly Bar[], challenge: Challenge, flat: boolean): string {
  if (flat) return "";
  const names = { a: "la altura", d: "la línea media", b: "el período" };
  const good = (["a", "d", "b"] as const)
    .filter((bar) => challenge.start[bar] !== undefined && !wrong.includes(bar))
    .map((bar) => names[bar]);
  const last = good.pop();
  if (!last) return "";
  const list = good.length ? `${good.join(", ")} y ${last}` : last;
  const verb = good.length ? "están" : "está";
  return `${list.charAt(0).toUpperCase()}${list.slice(1)} ${verb} bien. `;
}

/** Fórmula en LaTeX, sin escribir los 1 ni los 0 que sobran. */
export function formulaLatex({ a, b, c, d }: Values, fn: Sinusoid["fn"]): string {
  const number = (value: number) =>
    formatNumber(value).replace("−", "-").replace(",", "{,}");
  const signed = (value: number, text: string) => (value < 0 ? ` - ${text}` : ` + ${text}`);
  if (a === 0) return `y = ${number(d)}`;

  const inside = c === 0 ? "x" : `x${signed(-c, piLatex(Math.abs(c)))}`;
  const angle =
    b === 1 ? inside : `${b === -1 ? "-" : number(b)}${c === 0 ? "x" : `\\left(${inside}\\right)`}`;
  const factor = a === 1 ? "" : a === -1 ? "-" : `${number(a)}\\,`;
  const shift = d === 0 ? "" : signed(d, number(Math.abs(d)));
  return `y = ${factor}\\operatorname{${fn}}\\left(${angle}\\right)${shift}`;
}

/** Múltiplo positivo de π: 0.5 es \frac{\pi}{2}. */
function piLatex(multiple: number): string {
  const fraction = asPiFraction(multiple * Math.PI);
  if (!fraction) return `${formatNumber(multiple).replace(",", "{,}")}\\pi`;
  const [n, d] = fraction;
  const top = `${n === 1 ? "" : n}\\pi`;
  return d === 1 ? top : `\\frac{${top}}{${d}}`;
}
