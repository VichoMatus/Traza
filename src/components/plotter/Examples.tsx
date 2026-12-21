"use client";

import { Tex } from "@/components/ui/Tex";
import { EXAMPLES_2D, type Example2D } from "@/lib/data/examples2d";
import { latexToSpanish } from "@/lib/math/latex";

export function Examples({ id, onPick }: { id: string; onPick: (example: Example2D) => void }) {
  return (
    <ul id={id} className="border-t border-linea">
      {EXAMPLES_2D.map((example) => (
        <li key={example.name} className="border-b border-linea">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-3 px-2 py-2.5 text-left -outline-offset-2 hover:bg-primario-suave"
            onClick={() => onPick(example)}
          >
            <span className="min-w-0">
              <span className="block font-bold">{example.name}</span>
              <span className="block text-suave">{example.description}</span>
            </span>
            <span className="shrink-0" aria-hidden>
              {example.functions.map((latex) => (
                <span key={latex} className="block text-right">
                  <Tex>{latexToSpanish(latex)}</Tex>
                </span>
              ))}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
