import { describe, expect, it } from "vitest";
import { CHALLENGES } from "@/lib/data/challenges";
import {
  BARS,
  formulaLatex,
  getHint,
  isReachable,
  isSolved,
  parseChallengeState,
  sameCurve,
  sameNumbers,
  startState,
  visibleBars,
  type Bar,
  type Challenge,
  type Values,
} from "@/lib/math/challenges";
import type { Sinusoid } from "@/lib/math/sinusoidal";

const { PI } = Math;
const wave = (a: number, b: number, c = 0, d = 0, fn: Sinusoid["fn"] = "sen"): Sinusoid => ({
  fn, a, b, c, d,
});

/** Retos inventados con metas menos amables que las de la lista. */
const EXTRA: Challenge[] = [
  { fn: "cos", a: 2, b: 3, c: 0.25, d: 1 } as const,
  { fn: "sen", a: -3, b: 0.5, c: -1.5, d: -2 } as const,
  { fn: "cos", a: -1, b: 4, c: 2, d: 3 } as const,
  { fn: "sen", a: 4, b: 1, c: -2, d: 0 } as const,
].flatMap((goal, i) =>
  [
    { a: 1, b: 1, c: 0, d: 0 },
    { a: -1 },
    { a: 1, b: 2 },
    { c: 1 },
    { a: 1, c: 0 },
    { b: 1.5, c: 0 },
  ].map((start, j) => ({ id: `extra-${i}-${j}`, name: "", task: "", goal, start })),
);
const ALL = [...CHALLENGES, ...EXTRA];

/** Azar repetible. */
function randomizer(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
function randomValues(challenge: Challenge, random: () => number): Values {
  const { values } = startState(challenge);
  for (const bar of visibleBars(challenge)) {
    const { min, max, step } = BARS[bar];
    values[bar] = min + step * Math.floor(random() * (Math.round((max - min) / step) + 1));
  }
  return values;
}

describe("igualdad de curvas", () => {
  const goal = wave(2, 3, PI / 4, 1);
  it("acepta formas equivalentes", () => {
    expect(sameCurve(goal, goal)).toBe(true);
    expect(sameCurve(wave(-2, 3, PI / 4 + PI / 3, 1), goal)).toBe(true);
    expect(sameCurve(wave(2, 3, PI / 4 - (4 * PI) / 3, 1), goal)).toBe(true);
    expect(sameCurve(wave(-2, -3, PI / 4, 1), goal)).toBe(true);
    expect(sameCurve(wave(2, 3, PI / 4 + PI / 6, 1, "cos"), goal)).toBe(true);
  });
  it("rechaza las distintas", () => {
    expect(sameCurve(wave(2.5, 3, PI / 4, 1), goal)).toBe(false);
    expect(sameCurve(wave(-2, 3, PI / 4, 1), goal)).toBe(false);
    expect(sameCurve(wave(2, -3, PI / 4, 1), goal)).toBe(false);
    expect(sameCurve(wave(2, 3, PI / 4, 1.5), goal)).toBe(false);
    expect(sameCurve(wave(2, 3, PI / 4 + PI / 12, 1), goal)).toBe(false);
    expect(sameCurve(wave(NaN, 3), goal)).toBe(false);
  });
  it("no se confunde con ondas muy rápidas", () => {
    for (let b = 3.5; b < 3000; b += 0.5) {
      expect(sameCurve(wave(2, b, PI / 4, 1), goal), `B = ${b}`).toBe(false);
    }
  });
  it("trata bien las líneas rectas", () => {
    expect(sameCurve(wave(0, 5, 1, 2), wave(3, 0, 0, 2))).toBe(true);
    expect(sameCurve(wave(2, 0, 0, 1, "cos"), wave(0, 1, 0, 3))).toBe(true);
    expect(sameCurve(wave(0, 3, 0, 1), goal)).toBe(false);
    expect(sameCurve(wave(2, 0, 0, 1), goal)).toBe(false);
  });
});

describe("lista de retos", () => {
  it("tiene ids únicos", () => {
    expect(new Set(CHALLENGES.map(({ id }) => id)).size).toBe(CHALLENGES.length);
  });
  it.each(CHALLENGES.map((challenge) => [challenge.id, challenge] as const))(
    "%s: tiene solución exacta y no parte resuelto",
    (_, challenge) => {
      expect(challenge.goal.a).not.toBe(0);
      expect(visibleBars(challenge).length).toBeGreaterThan(0);
      for (const bar of visibleBars(challenge)) {
        expect(isReachable(bar, challenge.goal[bar]), `meta ${bar}`).toBe(true);
        expect(isReachable(bar, challenge.start[bar] ?? NaN), `inicio ${bar}`).toBe(true);
      }
      expect(isSolved(challenge.goal, challenge)).toBe(true);
      expect(isSolved(startState(challenge).values, challenge)).toBe(false);
    },
  );
});

describe("pistas", () => {
  const all = CHALLENGES.find(({ id }) => id === "todo-junto")!;
  const only = (start: Partial<Values>, goal: Partial<Values> = {}): Challenge => ({
    id: "x", name: "", task: "", start, goal: { fn: "sen", a: 2, b: 2, c: 0, d: 0, ...goal },
  });
  const message = (challenge: Challenge, change: Partial<Values>) =>
    getHint({ ...startState(challenge).values, ...change }, challenge)?.message;

  it("dicen qué está bien y qué mover", () => {
    expect(message(only({ a: 1, b: 1 }), { a: 2, b: 3 })).toBe(
      "La altura está bien. Tu onda se repite muy seguido: baja B.",
    );
    expect(message(only({ d: 0 }, { d: 2 }), {})).toBe("Tu onda está muy abajo: sube D.");
    expect(message(only({ c: 0 }, { c: 0.25 }), {})).toBe(
      "Está corrida: muévela hacia la derecha (sube C).",
    );
    expect(message(only({ a: 0 }), {})).toMatch(/^Con A = 0 no hay onda.*sube A\.$/);
    expect(message(only({ a: 1 }), { a: -2 })).toMatch(/al revés: sube A/);
  });
  it("toman el camino más corto aunque la forma sea equivalente", () => {
    // Meta: C = π/4 con período π. Con A negativa también sirve C = 3π/4.
    expect(getHint({ a: -2.5, b: 2, c: 1, d: -1 }, all)).toMatchObject({ bar: "c", direction: -1 });
    expect(getHint({ a: 2.5, b: 2, c: 1, d: -1 }, all)).toMatchObject({ bar: "c", direction: 1 });
    expect(getHint({ a: -2.5, b: 2, c: 0.75, d: -1 }, all)).toBeNull();
    expect(getHint({ a: -1, b: 2, c: 0.75, d: -1 }, all)).toMatchObject({ bar: "a", direction: -1 });
  });

  it("apuntan siempre a un error real, en una barra visible y en la dirección correcta", () => {
    const random = randomizer(7);
    for (const challenge of ALL) {
      const { goal } = challenge;
      for (let i = 0; i < 300; i++) {
        const values = randomValues(challenge, random);
        const hint = getHint(values, challenge);
        const label = `${challenge.id} ${JSON.stringify(values)} ${hint?.message}`;
        expect(hint === null, label).toBe(isSolved(values, challenge));
        if (!hint) continue;
        const { bar, direction, message } = hint;
        expect(visibleBars(challenge), label).toContain(bar);
        // Las letras y verbos del texto son los de la pista.
        expect(message, label).toContain(`${direction > 0 ? "sube" : "baja"} ${bar.toUpperCase()}`);

        const heightError = Math.abs(values.a) - Math.abs(goal.a);
        const frequencyError = Math.abs(values.b) - Math.abs(goal.b);
        if (message.includes("le falta altura")) expect(heightError, label).toBeLessThan(0);
        if (message.includes("demasiado alta")) expect(heightError, label).toBeGreaterThan(0);
        if (message.includes("muy poco")) expect(frequencyError, label).toBeLessThan(0);
        if (message.includes("muy seguido")) expect(frequencyError, label).toBeGreaterThan(0);
        if (message.includes("muy abajo")) expect(values.d, label).toBeLessThan(goal.d);
        if (message.includes("muy arriba")) expect(values.d, label).toBeGreaterThan(goal.d);
        if (message.includes("al revés")) {
          const flipped = { ...values, a: -Math.sign(values.a) * Math.abs(goal.a), b: goal.b, d: goal.d };
          expect(isSolved(flipped, challenge), label).toBe(true);
        }
        if (bar === "c") {
          expect([heightError, frequencyError, values.d - goal.d], label).toEqual([0, 0, 0]);
        }
        const good = /^(.*) están? bien\./.exec(message)?.[1]?.toLowerCase() ?? "";
        if (good.includes("altura")) expect(heightError, label).toBe(0);
        if (good.includes("período")) expect(frequencyError, label).toBe(0);
        if (good.includes("línea media")) expect(values.d, label).toBe(goal.d);
      }
    }
  });

  it("siguiéndolas paso a paso siempre se llega a la meta, sin devolverse", () => {
    const random = randomizer(99);
    for (const challenge of ALL) {
      for (let i = 0; i < 100; i++) {
        const values = randomValues(challenge, random);
        const first = JSON.stringify(values);
        const directions: Partial<Record<Bar, number>> = {};
        let steps = 0;
        for (let hint = getHint(values, challenge); hint; hint = getHint(values, challenge)) {
          const label = `${challenge.id} desde ${first} en ${JSON.stringify(values)}`;
          expect(++steps, label).toBeLessThan(80);
          expect(directions[hint.bar] ?? hint.direction, label).toBe(hint.direction);
          directions[hint.bar] = hint.direction;
          values[hint.bar] += hint.direction * BARS[hint.bar].step;
          expect(isReachable(hint.bar, values[hint.bar]), label).toBe(true);
        }
        expect(isSolved(values, challenge), first).toBe(true);
      }
    }
  });
});

describe("links y fórmula", () => {
  it("valida lo que llega por link", () => {
    const parse = (raw: unknown) => parseChallengeState(raw, CHALLENGES);
    expect(parse(null)).toBeNull();
    expect(parse({ id: "no-existe" })).toBeNull();
    expect(parse({ id: "altura", values: "x" })).toEqual(startState(CHALLENGES[0]));
    // Fuera de rango, fuera de paso y una barra que no se usa en ese reto.
    expect(parse({ id: "altura", values: { a: 999, b: 3 } })?.values).toEqual({ a: 4, b: 1, c: 0, d: 0 });
    expect(parse({ id: "altura", values: { a: 2.6 } })?.values.a).toBe(2.5);
    for (const challenge of CHALLENGES) {
      const state = startState(challenge);
      expect(parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
    }
  });
  it("reconoce otros números", () => {
    const all = CHALLENGES.find(({ id }) => id === "todo-junto")!;
    expect(sameNumbers(all.goal, all)).toBe(true);
    expect(sameNumbers({ ...all.goal, c: all.goal.c + 1 }, all)).toBe(false);
  });
  it("escribe la fórmula sin números de más", () => {
    expect(formulaLatex({ a: 1, b: 1, c: 0, d: 0 }, "sen")).toBe(
      "y = \\operatorname{sen}\\left(x\\right)",
    );
    expect(formulaLatex({ a: -2.5, b: 2, c: 0.75, d: -1 }, "cos")).toBe(
      "y = -2{,}5\\,\\operatorname{cos}\\left(2\\left(x - \\frac{3\\pi}{4}\\right)\\right) - 1",
    );
    expect(formulaLatex({ a: 0, b: 1, c: 0, d: 1.5 }, "sen")).toBe("y = 1{,}5");
  });
});
