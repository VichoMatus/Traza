"use client";

import { useId } from "react";
import { cx } from "./cx";

/** Elegir una opción entre pocas (radio con apariencia de botones). */
export function Segmented<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 font-semibold"}>{label}</legend>
      <div className="flex rounded-lg border border-control bg-hoja p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className={cx(
              "flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-md px-3 text-center font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primario",
              option.value === value ? "bg-primario text-sobre-primario" : "hover:bg-primario-suave",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
