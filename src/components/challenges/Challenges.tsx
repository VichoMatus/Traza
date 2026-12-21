"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Curve } from "@/components/graph2d/Curve";
import { GraphView } from "@/components/graph2d/GraphView";
import { SectionShell } from "@/components/layout/SectionShell";
import { Button } from "@/components/ui/Button";
import { Slider } from "@/components/ui/Slider";
import { Tex } from "@/components/ui/Tex";
import { CHALLENGES } from "@/lib/data/challenges";
import {
  BARS,
  formulaLatex,
  getHint,
  isSolved,
  parseChallengeState,
  sameNumbers,
  startState,
  toSinusoid,
  visibleBars,
  type Bar,
  type Challenge,
  type ChallengeState,
} from "@/lib/math/challenges";
import { formatNumber, formatPi } from "@/lib/math/format";
import { evaluateSinusoid } from "@/lib/math/sinusoidal";
import type { View } from "@/lib/math/view";
import { useSectionState } from "@/lib/state/useSectionState";

const EXAMPLE = startState(CHALLENGES[0]);
const parse = (raw: unknown) => parseChallengeState(raw, CHALLENGES);

const BAR_HINTS: Record<Bar, string> = {
  a: "altura",
  b: "qué tan seguido se repite",
  c: "izquierda o derecha",
  d: "arriba o abajo",
};

const GOAL_LINE = { color: "var(--tinta-suave)", dash: "10 7" };

/* Retos logrados: duran hasta recargar la página, aunque se cambie de pestaña. */
let solvedIds: readonly string[] = [];
const NONE: readonly string[] = [];
const listeners = new Set<() => void>();
function markSolved(id: string) {
  if (solvedIds.includes(id)) return;
  solvedIds = [...solvedIds, id];
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Espacio para todo lo que las barras visibles pueden dibujar. */
function viewFor({ goal, start }: Challenge): View {
  const top =
    (start.a === undefined ? Math.abs(goal.a) : BARS.a.max) +
    (start.d === undefined ? Math.abs(goal.d) : BARS.d.max) +
    1;
  return { x: [-2 * Math.PI, 2 * Math.PI], y: [-top, top] };
}

/** Sección de URL: "retos". */
export function Challenges({ tabs }: { tabs: ReactNode }) {
  const section = useSectionState<ChallengeState>("retos", EXAMPLE, parse);
  const { state, set } = section;
  const { values } = state;
  const index = Math.max(0, CHALLENGES.findIndex(({ id }) => id === state.id));
  const challenge = CHALLENGES[index] ?? CHALLENGES[0];

  const solved = useSyncExternalStore(subscribe, () => solvedIds, () => NONE);
  const correct = isSolved(values, challenge);
  // Al arrastrar se puede pasar por la meta: se celebra solo si el alumno se queda ahí.
  const [settled, setSettled] = useState<ChallengeState | null>(null);
  const success = correct && settled === state;
  useEffect(() => {
    if (!correct) return;
    const timer = setTimeout(() => {
      setSettled(state);
      markSolved(state.id);
    }, 400);
    return () => clearTimeout(timer);
  }, [correct, state]);

  // La pista se mantiene mientras siga siendo cierta.
  const [checked, setChecked] = useState({ id: "", message: "", count: 0 });
  const hint = getHint(values, challenge);
  const showHint = hint !== null && checked.id === state.id && checked.message === hint.message;

  // En celular el resultado puede quedar bajo el borde de la pantalla.
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (checked.count > 0 || success) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [checked.count, success]);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const view = useMemo(() => viewFor(challenge), [challenge]);
  const goalCurve = useMemo(() => {
    const curve = toSinusoid(challenge.goal, challenge.goal.fn);
    return (x: number) => evaluateSinusoid(curve, x);
  }, [challenge]);
  const ownCurve = useMemo(() => {
    const curve = toSinusoid(values, challenge.goal.fn);
    return (x: number) => evaluateSinusoid(curve, x);
  }, [values, challenge]);

  const isDone = (id: string) => solved.includes(id) || (success && id === state.id);
  const next = [...CHALLENGES.slice(index + 1), ...CHALLENGES.slice(0, index)].find(
    ({ id }) => !isDone(id),
  );

  function open(target: Challenge) {
    setChecked({ id: "", message: "", count: 0 });
    set(startState(target));
  }

  function check() {
    if (correct) {
      setSettled(state);
      markSolved(state.id);
    } else {
      setChecked({ id: state.id, message: hint?.message ?? "", count: checked.count + 1 });
    }
  }

  return (
    <SectionShell
      title="Funciones sinusoidales"
      controls={{ ...section, reset: () => open(challenge) }}
      tabs={tabs}
      graph={
        <>
          <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 pb-1 sm:gap-x-5 font-semibold">
            <Legend name="Meta" {...GOAL_LINE} />
            <Legend name="Tu curva" color="var(--serie-1)" />
            {success && (
              <span aria-hidden className="flex items-center gap-1.5 text-exito">
                <Check /> ¡Iguales!
              </span>
            )}
          </div>
          <GraphView
            label={`Reto ${index + 1}. La meta es una línea discontinua y tu curva es una línea continua`}
            view={view}
            xUnit="pi"
            className="h-[38dvh] min-h-56 lg:h-[68dvh]"
          >
            <Curve f={goalCurve} weight={2} opacity={0.75} {...GOAL_LINE} />
            <Curve f={ownCurve} />
          </GraphView>
        </>
      }
      panel={
        <>
          <nav aria-label="Elige un reto" className="flex flex-wrap gap-2">
            {CHALLENGES.map((item, i) => {
              const done = isDone(item.id);
              const current = i === index;
              return (
                <Button
                  key={item.id}
                  variant={current ? "primary" : "secondary"}
                  className="min-w-11 gap-1.5 px-3"
                  aria-current={current ? "step" : undefined}
                  aria-label={`Reto ${i + 1}: ${item.name}${done ? ", logrado" : ""}`}
                  title={item.name}
                  onClick={() => open(item)}
                >
                  {i + 1}
                  {done && <Check />}
                </Button>
              );
            })}
          </nav>
          <div>
            <h2 ref={titleRef} tabIndex={-1} className="text-xl font-bold outline-none">
              Reto {index + 1}: {challenge.name}
            </h2>
            <p>{challenge.task}</p>
          </div>
          <p className="overflow-x-auto overflow-y-hidden py-1 text-lg">
            <Tex>{formulaLatex(values, challenge.goal.fn)}</Tex>
          </p>
          <div className="flex flex-col gap-1">
            {visibleBars(challenge).map((bar) => (
              <Slider
                key={`${challenge.id}-${bar}`}
                label={bar.toUpperCase()}
                hint={BAR_HINTS[bar]}
                value={values[bar]}
                {...BARS[bar]}
                format={bar === "c" ? (value) => formatPi(value * Math.PI) : formatNumber}
                onChange={(value) =>
                  set(
                    (current) => ({ ...current, values: { ...current.values, [bar]: value } }),
                    { group: `${challenge.id}-${bar}` },
                  )
                }
              />
            ))}
          </div>
          {!success && (
            <Button variant="primary" onClick={check}>
              Revisar
            </Button>
          )}
          <div ref={resultRef} className="flex scroll-mb-3 flex-col gap-4">
          <div role="status">
            {success ? (
              <div className="rounded-lg bg-exito-suave p-3">
                <p className="flex items-start gap-2 font-semibold">
                  <span className="mt-1 text-exito">
                    <Check />
                  </span>
                  {sameNumbers(values, challenge)
                    ? "¡Lo lograste! Esta es la fórmula de la curva:"
                    : "¡Correcto! Llegaste con otros números, pero la curva es la misma."}
                </p>
                <Formula challenge={challenge} values={values} />
                {!sameNumbers(values, challenge) && (
                  <>
                    <p>También se puede escribir así:</p>
                    <Formula challenge={challenge} values={challenge.goal} />
                  </>
                )}
                {!next && <p className="font-semibold">Completaste todos los retos.</p>}
              </div>
            ) : (
              showHint && (
                // La clave cambia en cada revisión para que se vuelva a leer en voz alta.
                <p key={checked.count} className="rounded-lg bg-primario-suave p-3">
                  <strong>Todavía no.</strong> {hint.message}
                </p>
              )
            )}
          </div>
          {success && next && (
            <Button
              variant="primary"
              onClick={() => {
                open(next);
                titleRef.current?.focus({ preventScroll: true });
                window.scrollTo({ top: 0 });
              }}
            >
              Siguiente reto
            </Button>
          )}
          </div>
        </>
      }
    />
  );
}

function Formula({ challenge, values }: { challenge: Challenge; values: ChallengeState["values"] }) {
  return (
    <p className="overflow-x-auto overflow-y-hidden py-1.5 text-lg">
      <Tex>{formulaLatex(values, challenge.goal.fn)}</Tex>
    </p>
  );
}

function Legend({ name, color, dash }: { name: string; color: string; dash?: string }) {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 37 6" className="h-1.5 w-9" aria-hidden>
        <path d="M0 3H37" stroke={color} strokeWidth={dash ? 5 : 3} strokeDasharray={dash} />
      </svg>
      {name}
    </span>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden>
      <path d="m2.5 8.5 3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}
