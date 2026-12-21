"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Curve } from "@/components/graph2d/Curve";
import { GraphView } from "@/components/graph2d/GraphView";
import { SectionShell } from "@/components/layout/SectionShell";
import { Button } from "@/components/ui/Button";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { Slider } from "@/components/ui/Slider";
import type { Example2D } from "@/lib/data/examples2d";
import { compileExpression } from "@/lib/math/expression";
import {
  DEFAULT_VIEW,
  EXAMPLE,
  NAMES,
  PARAMETER,
  addFunction,
  bindFunction,
  describePoint,
  nearestPoint,
  parsePlot,
  removeFunction,
  roundTouch,
  withFunctions,
  type FunctionName,
  type PlotFunction,
} from "@/lib/math/plotter";
import type { View } from "@/lib/math/view";
import { useSectionState } from "@/lib/state/useSectionState";
import { Examples } from "./Examples";
import { FunctionRow } from "./FunctionRow";
import { CurveNames, PointMark, type PlotCurve } from "./Marks";
import { PointFinder } from "./PointFinder";
import { colorOf, dashOf } from "./styles";

const GREEK: Readonly<Record<string, string>> = {
  alpha: "α", beta: "β", theta: "θ", omega: "ω", phi: "φ", lambda: "λ",
};

type Picked = { name: FunctionName; x: number };

export function Plotter() {
  const section = useSectionState("graficar", EXAMPLE, parsePlot);
  const { state, set } = section;
  const { functions, params, view } = state;
  // Deshacer cambia las funciones, no el lugar que se está mirando.
  const keepingView = (action: () => void) => () => {
    action();
    set((current) => ({ ...current, view }), { record: false });
  };
  const controls = {
    ...section,
    undo: keepingView(section.undo),
    redo: keepingView(section.redo),
  };

  const [picked, setPicked] = useState<Picked | null>(null);
  const [added, setAdded] = useState<FunctionName | null>(null);
  const [showExamples, setShowExamples] = useState(false);
  /** Texto a medio escribir y la última versión que sí funcionaba. */
  const [drafts, setDrafts] = useState<
    Partial<Record<FunctionName, { broken: string; valid: string }>>
  >({});
  const addButton = useRef<HTMLButtonElement>(null);
  const examplesButton = useRef<HTMLButtonElement>(null);
  const examplesId = useId();

  const entries = useMemo(
    () =>
      functions.map((item) => {
        const result = compileExpression(item.latex);
        const draft = drafts[item.name];
        const previous =
          !result.ok && draft?.broken === item.latex ? compileExpression(draft.valid) : null;
        const compiled = result.ok ? result : previous?.ok ? previous : null;
        const error = result.ok || item.latex.trim() === "" ? null : result.error;
        return { item, compiled, error, faded: !result.ok };
      }),
    [functions, drafts],
  );

  const letters = useMemo(
    () => [...new Set(entries.flatMap(({ compiled }) => compiled?.parameters ?? []))],
    [entries],
  );

  const curves = useMemo<PlotCurve[]>(
    () =>
      entries.flatMap(({ item, compiled, faded }) =>
        compiled && !item.hidden
          ? [{ name: item.name, f: bindFunction(compiled, params), color: colorOf(item.color), faded }]
          : [],
      ),
    [entries, params],
  );

  const pickedCurve = curves.find(({ name }) => name === picked?.name);
  const pickedY = picked && pickedCurve ? pickedCurve.f(picked.x) : null;
  const pointText =
    picked && pickedY !== null
      ? describePoint(picked.name, picked.x, pickedY, [
          (view.x[1] - view.x[0]) / 600,
          (view.y[1] - view.y[0]) / 600,
        ])
      : null;

  const setView = (next: View) =>
    set((current) => ({ ...current, view: next }), { record: false });

  function changeFunction(item: PlotFunction, change: Partial<PlotFunction>) {
    const { latex } = change;
    if (latex !== undefined && !compileExpression(latex).ok) {
      const valid = compileExpression(item.latex).ok ? item.latex : drafts[item.name]?.valid;
      setDrafts((current) => ({
        ...current,
        [item.name]: latex.trim() && valid ? { broken: latex, valid } : undefined,
      }));
    }
    set(
      (current) =>
        withFunctions(
          current,
          current.functions.map((f) => (f.name === item.name ? { ...f, ...change } : f)),
        ),
      latex === undefined ? undefined : { group: `escribir-${item.name}` },
    );
  }

  function add() {
    const next = addFunction(state);
    set(next);
    setAdded(next.functions.at(-1)?.name ?? null);
  }

  function remove(name: FunctionName) {
    set((current) => removeFunction(current, name));
    setAdded(null);
    // Después de dibujar: con 6 funciones el botón recién ahí se habilita.
    requestAnimationFrame(() => addButton.current?.focus());
  }

  function loadExample(example: Example2D) {
    set({
      functions: example.functions.slice(0, NAMES.length).map((latex, i) => ({
        name: NAMES[i] ?? "f",
        latex,
        color: i,
        hidden: false,
      })),
      params: { ...example.params },
      view: DEFAULT_VIEW,
    });
    setPicked(null);
    setAdded(null);
    setShowExamples(false);
    examplesButton.current?.focus();
  }

  function pick(x: number, y: number, unitsPerPixel: [number, number]) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const near = nearestPoint(curves, [x, y], unitsPerPixel, rem * 1.75);
    if (near) return setPicked(near);
    // Lejos de las curvas: si alguna no existe en ese x, vale la pena decirlo.
    const rounded = roundTouch(x, unitsPerPixel[0]);
    const missing = curves.find(({ f }) => !Number.isFinite(f(rounded)));
    setPicked(missing ? { name: missing.name, x: rounded } : null);
  }

  function find(name: FunctionName, x: number) {
    setPicked({ name, x });
    const y = curves.find((curve) => curve.name === name)?.f(x) ?? NaN;
    // Si el punto quedó fuera de la pantalla, la vista va a buscarlo.
    const move = ([from, to]: [number, number], value: number): [number, number] => {
      const margin = (to - from) * 0.1;
      if (!Number.isFinite(value) || Math.abs(value) > 1e5) return [from, to];
      if (value > from + margin && value < to - margin) return [from, to];
      return [value - (to - from) / 2, value + (to - from) / 2];
    };
    setView({ x: move(view.x, x), y: move(view.y, y) });
  }

  return (
    <SectionShell
      title="Graficar"
      controls={controls}
      graph={
        <GraphView
          label={`Gráfico de ${functions.map(({ name }) => name).join(", ")}`}
          view={view}
          equal
          onViewChange={setView}
          onCenter={() => setView(DEFAULT_VIEW)}
          onPick={pick}
          marks={
            <>
              <CurveNames curves={curves} />
              {picked && pickedCurve && pickedY !== null && Number.isFinite(pickedY) && (
                <PointMark x={picked.x} y={pickedY} name={picked.name} color={pickedCurve.color} />
              )}
            </>
          }
          overlay={
            <p
              role="status"
              className={
                pickedY !== null && !Number.isFinite(pickedY)
                  ? "pointer-events-none absolute top-2 left-2 rounded-lg border border-control bg-hoja px-3 py-1.5 font-bold"
                  : "sr-only"
              }
            >
              {pointText}
            </p>
          }
        >
          {entries.map(({ item, faded }) => {
            const curve = curves.find(({ name }) => name === item.name);
            return (
              curve && (
                <Curve
                  key={item.name}
                  f={curve.f}
                  color={curve.color}
                  dash={dashOf(item.name)}
                  opacity={faded ? 0.35 : 1}
                />
              )
            );
          })}
        </GraphView>
      }
      panel={
        <>
          <ul className="flex flex-col gap-3">
            {entries.map(({ item, error }) => (
              <FunctionRow
                key={item.name}
                item={item}
                error={error}
                autoFocus={item.name === added}
                onChange={(change) => changeFunction(item, change)}
                onRemove={() => remove(item.name)}
              />
            ))}
          </ul>
          {letters.map((letter) => (
            <Slider
              key={letter}
              label={GREEK[letter] ?? letter}
              value={params[letter] ?? PARAMETER.initial}
              min={PARAMETER.min}
              max={PARAMETER.max}
              step={PARAMETER.step}
              onChange={(value) =>
                set(
                  (current) => ({ ...current, params: { ...current.params, [letter]: value } }),
                  { group: `barra-${letter}` },
                )
              }
            />
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              ref={addButton}
              variant="primary"
              onClick={add}
              disabled={functions.length >= NAMES.length}
            >
              Agregar función
            </Button>
            <Button
              ref={examplesButton}
              aria-expanded={showExamples}
              aria-controls={examplesId}
              onClick={() => setShowExamples(!showExamples)}
            >
              {showExamples ? "Cerrar ejemplos" : "Ver ejemplos"}
            </Button>
          </div>
          {functions.length >= NAMES.length && (
            <p className="text-suave">Puedes tener hasta 6 funciones. Elimina una para agregar otra.</p>
          )}
          {showExamples && <Examples id={examplesId} onPick={loadExample} />}
          <p className="text-suave">
            Toca una curva para ver sus coordenadas. Si escribes una letra, como a o b, aparece una
            barra para moverla.
          </p>
          <MoreOptions>
            <PointFinder
              names={curves.map(({ name }) => name)}
              shown={picked}
              result={pointText}
              onFind={find}
            />
          </MoreOptions>
        </>
      }
    />
  );
}
