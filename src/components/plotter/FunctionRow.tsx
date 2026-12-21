"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MathField } from "@/components/math-input/MathField";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import type { PlotFunction } from "@/lib/math/plotter";
import { COLORS, colorOf, dashOf } from "./styles";

/** Una función: campo, color, ocultar y eliminar. */
export function FunctionRow({
  item,
  error,
  autoFocus,
  onChange,
  onRemove,
}: {
  item: PlotFunction;
  error: string | null;
  autoFocus: boolean;
  onChange: (change: Partial<PlotFunction>) => void;
  onRemove: () => void;
}) {
  const { name, latex, color, hidden } = item;
  const ref = useRef<HTMLLIElement>(null);
  const [choosingColor, setChoosingColor] = useState(false);
  const colorsId = useId();

  useEffect(() => {
    if (!autoFocus) return;
    // El campo puede tardar un momento en aparecer.
    let tries = 0;
    let frame = 0;
    const focus = () => {
      const field = ref.current?.querySelector<HTMLElement>("math-field, input, textarea");
      field?.focus();
      if (field?.matches(":focus, :focus-within")) {
        ref.current?.scrollIntoView({ block: "nearest" });
      } else if (tries++ < 60) {
        frame = requestAnimationFrame(focus);
      }
    };
    frame = requestAnimationFrame(focus);
    return () => cancelAnimationFrame(frame);
  }, [autoFocus]);

  return (
    <li
      ref={ref}
      className="scroll-mt-[50dvh] scroll-mb-4 border-b border-linea pb-2 lg:scroll-mt-4"
    >
      <MathField
        label={`Función ${name}`}
        prefix={`${name}(x) =`}
        value={latex}
        onChange={(value) => value !== latex && onChange({ latex: value })}
        error={error}
      />
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Button
          variant="quiet"
          className="px-2"
          aria-expanded={choosingColor}
          aria-controls={colorsId}
          aria-label={`Color de ${name}: ${COLORS[color]?.name ?? ""}`}
          onClick={() => setChoosingColor(!choosingColor)}
        >
          <svg className="h-4 w-12" aria-hidden>
            <line
              x1="0"
              x2="100%"
              y1="50%"
              y2="50%"
              style={{
                stroke: colorOf(color),
                strokeWidth: "0.25rem",
                strokeDasharray: dashOf(name),
                opacity: hidden ? 0.4 : 1,
              }}
            />
          </svg>
          Color
        </Button>
        <Button
          variant="quiet"
          className="ml-auto px-2"
          aria-label={`${hidden ? "Mostrar" : "Ocultar"} ${name}`}
          onClick={() => onChange({ hidden: !hidden })}
        >
          {hidden ? "Mostrar" : "Ocultar"}
        </Button>
        <Button
          variant="quiet"
          className="px-2"
          aria-label={`Eliminar ${name}`}
          onClick={onRemove}
        >
          Eliminar
        </Button>
      </div>
      <fieldset id={colorsId} hidden={!choosingColor} className="mt-1">
        <legend className="sr-only">Color de {name}</legend>
        <div className="grid grid-cols-3 gap-1">
          {COLORS.map((option, index) => (
            <label
              key={option.name}
              className={cx(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-2 has-focus-visible:outline-3 has-focus-visible:outline-primario",
                index === color ? "border-tinta font-bold" : "border-transparent hover:bg-primario-suave",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={colorsId}
                checked={index === color}
                onChange={() => onChange({ color: index })}
              />
              <span
                className="size-5 shrink-0 rounded-full"
                style={{ background: option.value }}
                aria-hidden
              />
              {option.name}
            </label>
          ))}
        </div>
      </fieldset>
    </li>
  );
}
