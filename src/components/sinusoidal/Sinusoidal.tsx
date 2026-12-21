"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Challenges } from "@/components/challenges/Challenges";
import { SectionFallback } from "@/components/layout/SectionShell";
import { cx } from "@/components/ui/cx";
import { decodeState } from "@/lib/state/share";
import { Explore } from "./Explore";

type Tab = "explorar" | "retos";

export function Sinusoidal() {
  const param = useSearchParams().get("s");
  const [{ tab, waiting, switched }, setView] = useState<{
    tab: Tab;
    /** La URL todavía tiene el estado de la otra pestaña. */
    waiting: boolean;
    switched: boolean;
  }>(() => ({
    tab: decodeState("retos", param) === null ? "explorar" : "retos",
    waiting: false,
    switched: false,
  }));

  // Cada pestaña lee la URL al montarse; Next la actualiza un instante después del cambio.
  if (waiting && param === null) setView({ tab, waiting: false, switched });

  function open(next: Tab) {
    if (next === tab) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("s");
    window.history.replaceState(null, "", url);
    // Sin nada en la URL, useSectionState recupera lo último hecho en esa pestaña.
    setView({ tab: next, waiting: true, switched: true });
  }

  if (waiting) return <SectionFallback title="Funciones sinusoidales" />;
  const tabs = <Tabs current={tab} onOpen={open} takeFocus={switched} />;
  return tab === "retos" ? <Challenges tabs={tabs} /> : <Explore tabs={tabs} />;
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
