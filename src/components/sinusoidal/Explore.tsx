"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Curve } from "@/components/graph2d/Curve";
import { GraphView } from "@/components/graph2d/GraphView";
import { SectionShell } from "@/components/layout/SectionShell";
import { Checkbox } from "@/components/ui/Checkbox";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { Segmented } from "@/components/ui/Segmented";
import { Slider } from "@/components/ui/Slider";
import { Tex } from "@/components/ui/Tex";
import { formatNumber } from "@/lib/math/format";
import {
  describeChange,
  evaluateSinusoid,
  fitView,
  flatValue,
  formatAngle,
  formatPeriod,
  sinusoidLatex,
  travelRange,
  type Sinusoid,
} from "@/lib/math/sinusoidal";
import { useSectionState } from "@/lib/state/useSectionState";
import { usePlayback } from "./motion";
import { C_STEP, EXAMPLE, MARKS, SECTION, parseExplore, snap, type ExploreState, type Mark } from "./state";
import { circleTitle, PointControls, UnitCircle } from "./UnitCircle";
import { COLORS, MovingPoint, WaveMarks } from "./WaveMarks";

const MARK_NAMES: Record<Mark, string> = {
  amplitude: "Amplitud",
  period: "Período",
  phase: "Desfase",
  midline: "Línea media",
  original: "Función original",
};

const GRAPH_HEIGHT = "h-[36dvh] min-h-60 lg:h-[48dvh]";
/** Pausa que separa un movimiento de otro cuando se usa el teclado. */
const GESTURE_MS = 900;

export function Explore({
  tabs,
  onState,
}: {
  tabs: ReactNode;
  /** Avisa el último estado, para recuperarlo al volver desde Retos. */
  onState: (state: ExploreState) => void;
}) {
  const section = useSectionState(SECTION, EXAMPLE, parseExplore);
  const { state, set } = section;
  const { wave, unit, show } = state;
  useEffect(() => onState(state), [state, onState]);

  // La frase compara con la onda que había al empezar a mover la barra.
  const [before, setBefore] = useState<Sinusoid | null>(null);
  const gesture = useRef({ key: "", time: 0, held: false });

  function change(key: keyof Sinusoid, value: number | Sinusoid["fn"]) {
    const now = Date.now();
    const current = gesture.current;
    const same = current.key === key && (current.held || now - current.time < GESTURE_MS);
    if (!same) setBefore(wave);
    gesture.current = { ...current, key, time: now };
    set((old) => ({ ...old, wave: { ...old.wave, [key]: value } }), { group: key });
  }

  function holdGesture() {
    gesture.current = { key: "", time: 0, held: true };
    const release = () => {
      gesture.current = { key: "", time: 0, held: false };
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  }

  const explained = (action: () => void) => () => {
    gesture.current.key = "";
    setBefore(wave);
    action();
  };
  const controls = {
    ...section,
    undo: explained(section.undo),
    redo: explained(section.redo),
    reset: explained(section.reset),
  };

  const view = useMemo(() => fitView(wave), [wave]);
  const range = useMemo(() => travelRange(wave, view.x), [wave, view]);
  const playback = usePlayback(range[0], range[1], (view.x[1] - view.x[0]) / 11);

  const f = useCallback((x: number) => evaluateSinusoid(wave, x), [wave]);
  const original = useCallback((x: number) => (wave.fn === "sen" ? Math.sin(x) : Math.cos(x)), [wave.fn]);
  const angle = (value: number) => formatAngle(value, unit);
  const phrase = describeChange(before, wave, unit);
  const flat = flatValue(wave);
  const formula = sinusoidLatex(wave, unit);

  const pointControls = (
    <PointControls wave={wave} unit={unit} range={range} {...playback} />
  );

  return (
    <div className="@container flex flex-1 flex-col">
      <SectionShell
        title="Funciones sinusoidales"
        controls={controls}
        tabs={tabs}
        graph={
          <div className="flex flex-col gap-2">
            <p
              className="flex min-h-10 items-center justify-center whitespace-nowrap lg:min-h-12"
              style={{ fontSize: `min(1.5rem, (100cqw - 2rem) / ${formulaWidth(formula)})` }}
            >
              <Tex>{formula}</Tex>
            </p>
            <div className="flex">
              <UnitCircle
                wave={wave}
                motion={playback.motion}
                view={view}
                className={`${GRAPH_HEIGHT} hidden w-[calc(28.8dvh+2rem)] min-w-44 shrink-0 rounded-l-xl border border-r-0 border-linea bg-hoja @min-[76rem]:block`}
              />
              <div className="min-w-0 flex-1">
                <GraphView
                  label={`Gráfico de una función ${wave.fn === "sen" ? "seno" : "coseno"} con A = ${formatNumber(wave.a)}, B = ${formatNumber(wave.b)}, C = ${angle(wave.c)} y D = ${formatNumber(wave.d)}`}
                  view={view}
                  xUnit={unit}
                  className={`${GRAPH_HEIGHT} @min-[76rem]:rounded-l-none`}
                >
                  {show.original && (
                    <Curve f={original} color={COLORS.original} dash="4 5" weight={0.7} opacity={0.75} />
                  )}
                  <Curve f={f} />
                  <WaveMarks wave={wave} unit={unit} show={show} />
                  <MovingPoint wave={wave} motion={playback.motion} />
                </GraphView>
              </div>
            </div>
            <p className="min-h-12 lg:min-h-7 lg:text-lg">{phrase}</p>
            <Announcement text={before ? phrase : ""} />
            <div className="hidden @min-[76rem]:block">{pointControls}</div>
          </div>
        }
        panel={
          <>
            <Segmented
              label="Función"
              hideLabel
              options={[
                { value: "sen", label: "Seno" },
                { value: "cos", label: "Coseno" },
              ]}
              value={wave.fn}
              onChange={(fn) => change("fn", fn)}
            />
            <div className="flex flex-col gap-1" onPointerDown={holdGesture}>
              <Slider
                label="A"
                hint="amplitud"
                value={wave.a}
                min={-3}
                max={3}
                step={0.1}
                color={COLORS.amplitude}
                onChange={(a) => change("a", snap(a, 10))}
              />
              <Slider
                label="B"
                hint="rapidez, cambia el período"
                value={wave.b}
                min={-4}
                max={4}
                step={0.25}
                color={COLORS.period}
                onChange={(b) => change("b", snap(b, 4))}
              />
              {/* En doceavos de π: con enteros la barra llega justo a −π y a π. */}
              <Slider
                label="C"
                hint="desfase"
                value={Math.round(wave.c / C_STEP)}
                min={-12}
                max={12}
                step={1}
                color={COLORS.phase}
                format={(steps) => angle(steps * C_STEP)}
                onChange={(steps) => change("c", steps * C_STEP || 0)}
              />
              <Slider
                label="D"
                hint="línea media"
                value={wave.d}
                min={-3}
                max={3}
                step={0.1}
                color={COLORS.midline}
                onChange={(d) => change("d", snap(d, 10))}
              />
            </div>

            <div className="flex flex-col gap-2 border-t border-linea pt-3 @min-[76rem]:hidden">
              <h2 className="text-lg font-bold">{circleTitle(wave)}</h2>
              <UnitCircle wave={wave} motion={playback.motion} className="h-40 w-full" />
              {pointControls}
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-linea pt-3">
              <Value name="Amplitud |A|" color={COLORS.amplitude}>
                {flat === null ? formatNumber(Math.abs(wave.a)) : "0"}
              </Value>
              <Value name="Período" color={COLORS.period}>
                {flat === null ? formatPeriod(wave.b, unit) : "No tiene"}
              </Value>
              <Value name="Desfase" color={COLORS.phase}>
                {flat === null ? angle(wave.c) : "No tiene"}
              </Value>
              <Value name={flat === null ? "Línea media" : "Recta"} color={COLORS.midline}>
                y = {formatNumber(flat ?? wave.d)}
              </Value>
              {flat !== null && (
                <p className="col-span-2">
                  {wave.a === 0
                    ? "Con A = 0 la onda no sube ni baja: es una recta horizontal."
                    : `Con B = 0 el ángulo es siempre 0 y ${wave.fn}(0) = ${wave.fn === "sen" ? 0 : 1}: es una recta horizontal.`}
                </p>
              )}
            </dl>

            <Segmented
              label="Eje x"
              options={[
                { value: "pi", label: "Radianes" },
                { value: "degrees", label: "Grados" },
              ]}
              value={unit}
              onChange={(next) => set((old) => ({ ...old, unit: next }))}
            />
            <MoreOptions>
              <fieldset>
                <legend className="font-semibold">Mostrar en el gráfico</legend>
                {MARKS.map((mark) => (
                  <Checkbox
                    key={mark}
                    label={MARK_NAMES[mark]}
                    checked={show[mark]}
                    onChange={(checked) =>
                      set((old) => ({ ...old, show: { ...old.show, [mark]: checked } }))
                    }
                  />
                ))}
              </fieldset>
            </MoreOptions>
          </>
        }
      />
    </div>
  );
}

/** Ancho aproximado en em, para que la fórmula más larga quepa en una línea en el celular. */
function formulaWidth(latex: string): number {
  const visible = latex
    .replace(/\\frac\{(.*?)\}\{(.*?)\}/g, "$1")
    .replace(/\\(left|right|operatorname)/g, "")
    .replace(/\\(pi|circ)/g, "p")
    .replace(/[\s{}^\\]/g, "");
  return Math.max(10, visible.length * 0.78);
}

function Value({ name, color, children }: { name: string; color: string; children: ReactNode }) {
  return (
    <div className="border-l-4 pl-3" style={{ borderColor: color }}>
      <dt className="text-suave">{name}</dt>
      <dd className="text-lg font-bold">{children}</dd>
    </div>
  );
}

/** Lee la frase en voz alta solo cuando la barra se detiene. */
function Announcement({ text }: { text: string }) {
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), 700);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <span aria-live="polite" className="sr-only">
      {spoken}
    </span>
  );
}
