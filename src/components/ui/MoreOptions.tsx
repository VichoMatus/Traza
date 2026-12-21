import type { ReactNode } from "react";

/** Lo avanzado va aquí, cerrado por defecto. */
export function MoreOptions({
  label = "Más opciones",
  children,
}: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <details className="group border-t border-linea">
      <summary className="flex min-h-12 list-none items-center gap-2 rounded-lg font-semibold [&::-webkit-details-marker]:hidden">
        <svg
          viewBox="0 0 12 12"
          className="size-3 transition-transform group-open:rotate-90"
          aria-hidden
        >
          <path d="M3.5 1.5 8.5 6l-5 4.5" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        {label}
      </summary>
      <div className="flex flex-col gap-4 pt-1 pb-4">{children}</div>
    </details>
  );
}
