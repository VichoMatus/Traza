"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { setPresentation, setTheme, usePresentation, useTheme } from "@/lib/state/settings";

const LINKS = [
  { href: "/graficar", label: "Graficar" },
  { href: "/sinusoidales", label: "Sinusoidales" },
  { href: "/3d", label: "Gráficos 3D" },
];

export function TopBar() {
  const pathname = usePathname();
  const theme = useTheme();
  const presentation = usePresentation();
  const setting = buttonClass("quiet", "px-1.5 sm:px-2.5");

  return (
    <header className="border-b border-linea bg-hoja">
      <div className="mx-auto flex max-w-[100rem] flex-wrap items-center gap-x-4 px-2 sm:px-6">
        <Link href="/" className="flex min-h-12 items-center gap-2 rounded-lg px-2 text-xl font-extrabold">
          <svg viewBox="0 0 34 24" className="h-6 w-8" aria-hidden>
            <path
              d="M2 12C7-3 12-3 17 12s10 15 15 0"
              fill="none"
              stroke="var(--primario)"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
          Traza
        </Link>
        <nav
          aria-label="Secciones"
          className="order-last flex w-full gap-1 sm:order-none sm:w-auto sm:flex-1"
        >
          {LINKS.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                // Ya estás aquí: recargar la sección borraría de la URL lo que llevas.
                onClick={(event) => {
                  if (active && !event.ctrlKey && !event.metaKey) event.preventDefault();
                }}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-11 flex-1 items-center justify-center border-b-4 px-1 text-center font-semibold leading-tight sm:whitespace-nowrap sm:min-h-14 sm:flex-none sm:px-3",
                  active ? "border-primario text-primario" : "border-transparent hover:border-linea",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex">
          <button
            type="button"
            className={setting}
            title="Cambia los colores de la página"
            aria-label={theme === "dark" ? "Modo claro" : "Modo oscuro"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <span className="max-sm:hidden">{theme === "dark" ? "Modo claro" : "Modo oscuro"}</span>
            <span className="sm:hidden">{theme === "dark" ? "Claro" : "Oscuro"}</span>
          </button>
          <button
            type="button"
            className={setting}
            title="Agranda la letra para proyectar en clases"
            onClick={() => setPresentation(!presentation)}
          >
            {presentation ? "Letra normal" : "Presentar"}
          </button>
        </div>
      </div>
    </header>
  );
}
