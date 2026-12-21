"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Challenges } from "@/components/challenges/Challenges";
import { SectionFallback } from "@/components/layout/SectionShell";
import { cx } from "@/components/ui/cx";
import { decodeState, encodeState } from "@/lib/state/share";
import { Explore } from "./Explore";
import { EXAMPLE, SECTION, type ExploreState } from "./state";

type Tab = "explorar" | "retos";

export function Sinusoidal() {
  const param = useSearchParams().get("s");
  const [{ tab, waitFor, switched }, setView] = useState<{
    tab: Tab;
    /** Valor que debe tener la URL antes de mostrar la pestaña nueva. */
    waitFor?: string | null;
    switched: boolean;
  }>(() => ({
    tab: decodeState("retos", param) === null ? "explorar" : "retos",
    switched: false,
  }));
  const saved = useRef<Record<Tab, string | null>>({ explorar: null, retos: null });

  const rememberExplore = useCallback((state: ExploreState) => {
    saved.current.explorar = state === EXAMPLE ? null : encodeState(SECTION, state);
  }, []);

  // Cada sección lee la URL al montarse; Next la actualiza un instante después del cambio.
  if (waitFor !== undefined && waitFor === param) setView({ tab, switched });

  function open(next: Tab) {
    if (next === tab) return;
    const url = new URL(window.location.href);
    if (tab === "retos") saved.current.retos = url.searchParams.get("s");
    const target = saved.current[next];
    if (target) url.searchParams.set("s", target);
    else url.searchParams.delete("s");
    window.history.replaceState(null, "", url);
    setView({ tab: next, waitFor: target, switched: true });
  }

  if (waitFor !== undefined) return <SectionFallback title="Funciones sinusoidales" />;
  const tabs = <Tabs current={tab} onOpen={open} takeFocus={switched} />;
  return tab === "retos" ? (
    <Challenges tabs={tabs} />
  ) : (
    <Explore tabs={tabs} onState={rememberExplore} />
  );
}

function Tabs({
  current,
  onOpen,
  takeFocus,
}: {
  current: Tab;
  onOpen: (tab: Tab) => void;
  /** Al cambiar de pestaña la página se arma de nuevo: el foco vuelve a la elegida. */
  takeFocus: boolean;
}) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) active.current?.focus({ preventScroll: true });
  }, [takeFocus]);
  return (
    <nav aria-label="Modo" className="flex gap-1 border-b border-linea">
      {(["explorar", "retos"] as const).map((tab) => (
        <button
          key={tab}
          ref={tab === current ? active : undefined}
          type="button"
          aria-current={tab === current ? "page" : undefined}
          onClick={() => onOpen(tab)}
          className={cx(
            "-mb-px min-h-11 border-b-4 px-4 text-lg font-semibold",
            tab === current
              ? "border-primario text-primario"
              : "border-transparent text-suave hover:text-tinta",
          )}
        >
          {tab === "explorar" ? "Explorar" : "Retos"}
        </button>
      ))}
    </nav>
  );
}
