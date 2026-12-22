"use client";

import { useRef, useState } from "react";
import { MathField } from "@/components/math-input/MathField";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Segmented } from "@/components/ui/Segmented";
import { Slider } from "@/components/ui/Slider";
import { formatNumber } from "@/lib/math/format";
import type { SetOptions } from "@/lib/state/useSectionState";
import { PARAMETER_LIMIT } from "./model";
import {
  MAX_SURFACES,
  addSurface,
  compileBoundary,
  removeSurface,
  solidParameters,
  withSurface,
  type Solid,
  type SolidState,
} from "./solidModel";

/** Lo que se puede leer del sólido: volumen y límites, o qué falta para cerrarlo. */
export function SolidSummary({ solid, state }: { solid: Solid; state: SolidState }) {
  if (!solid.mesh) {
    return (
      <p>
        <strong>Todavía no hay una figura cerrada.</strong>{" "}
        {state.octant
          ? "Agrega otra superficie que le ponga un límite."
          : "Agrega otra superficie, como z = 0, o marca «Solo el primer octante»."}
      </p>
    );
  }
  const { x, y, z } = solid.mesh.box;
  const range = (name: string, [from, to]: [number, number]) => {
    // Un límite calculado como 0,0000009 es 0.
    const tidy = (value: number) => formatNumber(Math.abs(value) < (to - from) * 1e-4 ? 0 : value);
    return `${name} de ${tidy(from)} a ${tidy(to)}`;
  };
  return (
    <div>
      <p className="text-lg">
        <strong>Volumen ≈ {formatNumber(solid.volume)}</strong> unidades cúbicas
      </p>
      <p className="text-suave">
        El sólido ocupa {range("x", x)}, {range("y", y)} y {range("z", z)}.
      </p>
    </div>
  );
}

export function SolidPanel({
  state,
  solid,
  set,
}: {
  state: SolidState;
  solid: Solid;
  set: (update: (current: SolidState) => SolidState, options?: SetOptions) => void;
}) {
  const [added, setAdded] = useState<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const { surfaces, octant, parameters, whole } = state;
  const full = surfaces.length >= MAX_SURFACES;

  function add() {
    const next = addSurface(state);
    set(() => next);
    setAdded(next.surfaces.at(-1)?.id ?? null);
  }

  return (
    <>
      <div>
        <p className="mb-1.5 font-semibold">Superficies que encierran la figura</p>
        <ul className="flex flex-col gap-2">
          {surfaces.map(({ id, latex }, index) => {
            const compiled = compileBoundary(latex);
            return (
              <li key={id} className="flex items-start gap-2">
                <span
                  className="mt-3.5 size-4 shrink-0 rounded-sm"
                  style={{ background: `var(--serie-${id + 1})` }}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <MathField
                    label={`Superficie ${index + 1}`}
                    variables={["x", "y", "z"]}
                    value={latex}
                    onChange={(value) =>
                      set((now) => withSurface(now, id, value), { group: `superficie-${id}` })
                    }
                    error={compiled.ok || !latex.trim() ? null : compiled.error}
                    autoFocus={id === added}
                  />
                </div>
                {surfaces.length > 1 && (
                  <Button
                    variant="quiet"
                    className="px-2"
                    aria-label={`Quitar superficie ${index + 1}`}
                    onClick={() => {
                      set((now) => removeSurface(now, id));
                      setAdded(null);
                      requestAnimationFrame(() => addButton.current?.focus());
                    }}
                  >
                    Quitar
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-1.5 text-suave">
          Escríbelas como salen en el enunciado, por ejemplo{" "}
          <span className="whitespace-nowrap">x² + y² = 4</span> o{" "}
          <span className="whitespace-nowrap">y = 0</span>.
        </p>
        <Button ref={addButton} className="mt-2" onClick={add} disabled={full}>
          Agregar superficie
        </Button>
        {full && <p className="mt-1 text-suave">Puedes tener hasta 6. Quita una para agregar otra.</p>}
      </div>
      <div>
        <Checkbox
          label="Solo el primer octante"
          checked={octant}
          onChange={(on) => set((now) => ({ ...now, octant: on, region: 0 }))}
        />
        <p className="text-suave">
          Es la esquina donde x, y, z son positivos. Agrega los planos{" "}
          <span className="whitespace-nowrap">x = 0</span>, <span className="whitespace-nowrap">y = 0</span> y{" "}
          <span className="whitespace-nowrap">z = 0</span>.
        </p>
      </div>
      {solidParameters(surfaces).map((name) => (
        <Slider
          key={name}
          label={name}
          value={parameters[name] ?? 1}
          min={-PARAMETER_LIMIT}
          max={PARAMETER_LIMIT}
          step={0.1}
          onChange={(value) =>
            set((now) => ({ ...now, parameters: { ...now.parameters, [name]: value } }), {
              group: `solido-${name}`,
            })
          }
        />
      ))}
      {solid.count > 1 && (
        <Segmented
          label="Hay más de una figura encerrada. ¿Cuál quieres ver?"
          options={Array.from({ length: solid.count }, (_, i) => ({ value: `${i}`, label: `${i + 1}` }))}
          value={`${solid.region}`}
          onChange={(value) => set((now) => ({ ...now, region: Number(value) }))}
        />
      )}
      <Checkbox
        label="Ver las superficies completas"
        checked={whole}
        onChange={(on) => set((now) => ({ ...now, whole: on }))}
      />
    </>
  );
}
