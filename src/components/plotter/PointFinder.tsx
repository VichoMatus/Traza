"use client";

import { useId, useState } from "react";
import { readTypedNumber, type FunctionName } from "@/lib/math/plotter";

const FIELD = "min-h-11 rounded-lg border border-control bg-hoja px-3";

/** Ver coordenadas escribiendo x: sirve con teclado y para valores exactos. */
export function PointFinder({
  names,
  shown,
  result,
  onFind,
}: {
  names: readonly FunctionName[];
  /** Punto que se está mostrando y su texto. */
  shown: { name: FunctionName; x: number } | null;
  result: string | null;
  onFind: (name: FunctionName, x: number) => void;
}) {
  const id = useId();
  const [chosen, setChosen] = useState<FunctionName | null>(null);
  const [text, setText] = useState("");
  const name = names.find((candidate) => candidate === chosen) ?? names[0];
  const x = readTypedNumber(text);
  if (!name) return <p className="text-suave">Escribe una función para ver sus puntos.</p>;

  function find(nextName: FunctionName, nextText: string) {
    const value = readTypedNumber(nextText);
    if (value !== null) onFind(nextName, value);
  }

  const invalid = x === null && !["", "-", "−"].includes(text.trim());
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">Ver un punto de la curva</legend>
      <div className="flex flex-wrap items-center gap-2">
        {names.length > 1 && (
          <select
            aria-label="Función"
            className={`${FIELD} font-semibold`}
            value={name}
            onChange={(event) => {
              const next = names.find((candidate) => candidate === event.target.value);
              if (!next) return;
              setChosen(next);
              find(next, text);
            }}
          >
            {names.map((candidate) => (
              <option key={candidate} value={candidate}>
                {candidate}
              </option>
            ))}
          </select>
        )}
        <label htmlFor={id} className="font-semibold">
          x =
        </label>
        <input
          id={id}
          className={`${FIELD} w-28`}
          autoComplete="off"
          placeholder="1,5"
          value={text}
          aria-invalid={invalid}
          aria-describedby={`${id}-ayuda`}
          onChange={(event) => {
            setText(event.target.value);
            find(name, event.target.value);
          }}
        />
        {result && shown?.name === name && shown.x === x && <span className="font-bold">{result}</span>}
      </div>
      <p id={`${id}-ayuda`} className={invalid ? "mt-1 text-error" : "sr-only"}>
        {invalid ? "Escribe solo un número, por ejemplo 1,5" : "Escribe un número, por ejemplo 1,5"}
      </p>
    </fieldset>
  );
}
