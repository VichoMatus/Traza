"use client";

import { useId } from "react";

export interface MathFieldProps {
  /** LaTeX. */
  value: string;
  onChange: (latex: string) => void;
  /** Nombre para lectores de pantalla, por ejemplo "Función f". */
  label: string;
  /** Mensaje de error ya en español, o null. */
  error?: string | null;
  /** Texto fijo antes del campo, por ejemplo "f(x) =". */
  prefix?: string;
  /** Letras que ofrece el teclado en pantalla. */
  variables?: readonly ("x" | "y")[];
}

/** Provisorio: se reemplaza por MathLive conservando estas propiedades. */
export function MathField({ value, onChange, label, error, prefix }: MathFieldProps) {
  const id = useId();
  return (
    <div>
      {prefix}
      <input
        aria-label={label}
        aria-describedby={error ? id : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && <p id={id}>{error}</p>}
    </div>
  );
}
