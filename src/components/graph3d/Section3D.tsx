"use client";

import dynamic from "next/dynamic";
import { useDeferredValue, useMemo, type ReactNode } from "react";
import { SectionShell } from "@/components/layout/SectionShell";
import { MathField } from "@/components/math-input/MathField";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { MoreOptions } from "@/components/ui/MoreOptions";
import { Segmented } from "@/components/ui/Segmented";
import { Slider } from "@/components/ui/Slider";
import { EXAMPLES_3D } from "@/lib/data/examples3d";
import { EXAMPLES_SOLID } from "@/lib/data/examplesSolid";
import { formatNumber } from "@/lib/math/format";
import { contourLevels } from "@/lib/math/surface";
import { useSectionState, type SectionState, type SetOptions } from "@/lib/state/useSectionState";
import { CutGraph } from "./CutGraph";
import type { Graph3DProps } from "./Graph3D";
import {
  AXES,
  PARAMETER_LIMIT,
  SIZE,
  compileSurface,
  createSurface,
  cutSlider,
  fromExample,
  withFormula,
  type State3D,
} from "./model";
import { SolidPanel, SolidSummary } from "./SolidPanel";
import {
  INITIAL_SECTION,
  createSolid,
  parseSection,
  solidFromExample,
  type SectionState3D,
  type SolidState,
} from "./solidModel";

function LoadFailed() {
  return (
    <div className="flex h-full flex-col items-start justify-center gap-3 p-5">
      <p>
        <strong>No se pudo cargar el gráfico 3D.</strong> Revisa tu conexión. Mientras tanto puedes
        usar el gráfico plano del corte.
      </p>
      <Button onClick={() => window.location.reload()}>Volver a intentar</Button>
    </div>
  );
}

// three pesa bastante: se descarga solo al entrar a esta sección.
const Graph3D = dynamic<Graph3DProps>(() => import("./Graph3D").catch(() => ({ default: LoadFailed })), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-suave">Cargando el gráfico 3D…</p>,
});

const AXIS_OPTIONS = AXES.map((axis) => ({ value: axis, label: `${axis} = k` }));

const MODES = [
  { value: "superficie", label: "Una superficie" },
  { value: "solido", label: "Sólido encerrado" },
] as const;

const FRAME =
  "h-[44dvh] min-h-64 overflow-hidden rounded-xl border border-linea bg-hoja lg:h-[calc(100dvh-20rem)] lg:min-h-96";

type Section = SectionState<SectionState3D>;

export function Section3D() {
  const section = useSectionState("3d", INITIAL_SECTION, parseSection);
  const { state, set } = section;
  const controls: Section = {
    ...section,
    // Vuelve al ejemplo del modo en que se está.
    reset: () =>
      set((now) =>
        now.mode === "solido"
          ? { ...now, solid: INITIAL_SECTION.solid }
          : { ...now, surface: INITIAL_SECTION.surface },
      ),
  };
  const modes = (
    <div className="sm:max-w-md">
      <Segmented
        label="Qué quieres ver"
        hideLabel
        options={MODES}
        value={state.mode}
        onChange={(mode) => set((now) => ({ ...now, mode }))}
      />
    </div>
  );
  return state.mode === "solido" ? (
    <SolidMode
      state={state.solid}
      set={(update, options) => set((now) => ({ ...now, solid: update(now.solid) }), options)}
      controls={controls}
      modes={modes}
    />
  ) : (
    <SurfaceMode
      state={state.surface}
      set={(update, options) => set((now) => ({ ...now, surface: update(now.surface) }), options)}
      controls={controls}
      modes={modes}
    />
  );
}

/** Botones de ejemplos; en celular van en una fila que se desliza. */
function Examples<T extends { id: string; name: string }>({
  items,
  active,
  onPick,
}: {
  items: readonly T[];
  active: T | undefined;
  onPick: (item: T) => void;
}) {
  return (
    <div
      className="-mx-3 flex gap-2 overflow-x-auto px-3 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
      role="group"
      aria-label="Ejemplos"
    >
      {items.map((item) => (
        <Button
          key={item.id}
          className="shrink-0"
          variant={item === active ? "primary" : "secondary"}
          aria-pressed={item === active}
          onClick={() => onPick(item)}
        >
          {item.name}
        </Button>
      ))}
    </div>
  );
}

interface ModeProps<T> {
  state: T;
  set: (update: (current: T) => T, options?: SetOptions) => void;
  controls: Section;
  modes: ReactNode;
}

function SolidMode({ state, set, controls, modes }: ModeProps<SolidState>) {
  // Lo que no cambia la figura (texto a medio escribir) no obliga a calcularla de nuevo.
  const { octant, parameters, region } = state;
  const drawn = JSON.stringify(state.surfaces.map(({ id, drawn }) => ({ id, latex: drawn, drawn })));
  const current = useMemo<SolidState>(
    () => ({ surfaces: JSON.parse(drawn) as SolidState["surfaces"], octant, parameters, region, whole: false }),
    [drawn, octant, parameters, region],
  );
  const calm = useDeferredValue(current);
  const solid = useMemo(() => createSolid(calm), [calm]);

  const example = EXAMPLES_SOLID.find(
    (item) =>
      item.octant === octant &&
      item.surfaces.length === state.surfaces.length &&
      item.surfaces.every((latex, i) => state.surfaces[i]?.latex === latex),
  );
  const summary = (
    <div className="flex flex-col gap-2">
      <div role="status">
        <SolidSummary solid={solid} state={state} />
      </div>
      {example && solid.mesh && <p>{example.explanation}</p>}
    </div>
  );
  return (
    <SectionShell
      title="Gráficos 3D"
      controls={controls}
      tabs={
        <>
          {modes}
          <Examples
            items={EXAMPLES_SOLID}
            active={example}
            onPick={(item) => set((now) => ({ ...solidFromExample(item), whole: now.whole }))}
          />
        </>
      }
      graph={
        <>
          <div className={FRAME}>
            <Graph3D label="Sólido en tres dimensiones" solid={solid} whole={state.whole} />
          </div>
          <div className="mt-3 hidden max-w-[70ch] lg:block">{summary}</div>
        </>
      }
      panel={
        <>
          <div className="lg:hidden">{summary}</div>
          <SolidPanel state={state} solid={solid} set={set} />
        </>
      }
    />
  );
}

function SurfaceMode({ state, set, controls, modes }: ModeProps<State3D>) {
  const compiled = useMemo(() => compileSurface(state.latex), [state.latex]);

  // La superficie se recalcula con calma: las barras responden aunque el celular sea lento.
  const { drawn, parameters, size, axis } = state;
  const current = useMemo(() => ({ drawn, parameters, size }), [drawn, parameters, size]);
  const calm = useDeferredValue(current);
  const surface = useMemo(
    () => createSurface(calm.drawn, calm.parameters, calm.size),
    [calm],
  );
  const slider = cutSlider(surface.box[axis], axis, state.k[axis]);
  const k = slider.value;
  const cut = useMemo(() => surface.cut(axis, k), [surface, axis, k]);
  const description = useMemo(
    () => surface.describe(axis, k, cut),
    [surface, axis, k, cut],
  );
  const levels = useMemo(() => {
    if (!state.levels) return null;
    const heights = contourLevels(surface.box.z);
    const curves = surface.levels(
      heights,
      // Con barras (a, b…) se recalcula seguido: menos detalle, más fluido.
      surface.parameters.length > 0 ? 64 : undefined,
    );
    return heights.map((z, i) => ({ z, segments: curves[i] ?? [] }));
  }, [surface, state.levels]);

  const example = EXAMPLES_3D.find((item) => item.latex === state.latex);
  const isEquation = state.latex.includes("=");
  const explanation = surface.empty ? (
    <p className="font-semibold text-error">
      {surface.equation
        ? "Ningún punto de esta zona cumple la ecuación, por eso no se ve nada. Mueve las barras o agranda la zona en «Más opciones»."
        : "La función no existe en esta zona, por eso no se ve nada. Cambia la función o agranda la zona en «Más opciones»."}
    </p>
  ) : (
    <p>
      {example?.explanation ??
        (surface.equation
          ? "La figura son todos los puntos (x, y, z) que cumplen la ecuación. Si usas letras, como r, mueve sus barras para cambiarla."
          : "Cada punto (x, y) del piso tiene una altura z, y todas las alturas juntas forman la superficie. Gírala para verla por todos lados.")}
    </p>
  );

  return (
    <SectionShell
      title="Gráficos 3D"
      controls={controls}
      tabs={
        <>
          {modes}
          <Examples
            items={EXAMPLES_3D}
            active={example}
            onPick={(item) => set((now) => fromExample(item, now))}
          />
        </>
      }
      graph={
        <>
          <div className={FRAME}>
            <Graph3D
              label="Superficie en tres dimensiones"
              surface={surface}
              axis={axis}
              k={k}
              cut={cut}
              levels={levels}
            />
          </div>
          <div className="mt-3 hidden max-w-[70ch] lg:block">{explanation}</div>
        </>
      }
      panel={
        <>
          <div>
          <MathField
            label="Función de x e y, o ecuación con x, y, z"
            prefix={isEquation ? undefined : "z ="}
            variables={["x", "y", "z"]}
            value={state.latex}
            onChange={(latex) => set((now) => withFormula(now, latex), { group: "formula" })}
            error={compiled.ok ? null : compiled.error}
          />
          <p className="mt-1.5 text-suave">
            También puedes escribir una ecuación con x, y, z. Cada letra, como r, tendrá su barra.
          </p>
          </div>
          {surface.parameters.map((name) => (
            <Slider
              key={name}
              label={name}
              value={parameters[name] ?? 1}
              min={-PARAMETER_LIMIT}
              max={PARAMETER_LIMIT}
              step={0.1}
              onChange={(value) =>
                set((now) => ({ ...now, parameters: { ...now.parameters, [name]: value } }), {
                  group: `letra-${name}`,
                })
              }
            />
          ))}
          <div className="lg:hidden">{explanation}</div>
          <div>
            <Segmented
              label="Corta la superficie con un plano"
              options={AXIS_OPTIONS}
              value={axis}
              onChange={(value) => set((now) => ({ ...now, axis: value }))}
            />
            <div className="mt-2">
              <Slider
                label="k"
                hint="mueve el plano"
                color="var(--serie-2)"
                {...slider}
                onChange={(value) =>
                  set((now) => ({ ...now, k: { ...now.k, [axis]: value } }), { group: `k-${axis}` })
                }
              />
            </div>
            <CutGraph
              axis={axis}
              k={k}
              box={surface.box}
              cut={cut}
              levels={levels}
              equal={surface.equation}
            />
            <p className="mt-2">{description}</p>
          </div>
          <div>
            <Checkbox
              label="Curvas de nivel"
              checked={state.levels}
              onChange={(on) => set((now) => ({ ...now, levels: on }))}
            />
            <p className="text-suave">
              Cada línea une los puntos que están a la misma altura, como en un mapa de cerros.
              {state.levels && axis !== "z" && " Elige z = k para verlas también en el gráfico plano."}
            </p>
          </div>
          <MoreOptions>
            <Slider
              label="Zona"
              hint={`${surface.equation ? "x, y, z" : "x e y"} van de ${formatNumber(-size)} a ${formatNumber(size)}`}
              value={size}
              min={SIZE.min}
              max={SIZE.max}
              step={0.5}
              onChange={(value) => set((now) => ({ ...now, size: value }), { group: "zona" })}
            />
          </MoreOptions>
        </>
      }
    />
  );
}
