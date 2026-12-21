"use client";

import { useRef, type FocusEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { SectionState } from "@/lib/state/useSectionState";
import { ShareButton } from "./ShareButton";

type Controls = Pick<
  SectionState<object>,
  "undo" | "redo" | "reset" | "canUndo" | "canRedo" | "shareUrl"
>;

/**
 * Estructura común: título y acciones arriba, gráfico protagonista y panel de controles.
 * En celular el gráfico queda fijo arriba para verlo mientras se mueven las barras.
 */
export function SectionShell({
  title,
  controls,
  tabs,
  graph,
  panel,
  below,
}: {
  title: string;
  controls: Controls;
  tabs?: ReactNode;
  graph: ReactNode;
  panel: ReactNode;
  below?: ReactNode;
}) {
  const graphRef = useRef<HTMLDivElement>(null);

  /** Al navegar con teclado, el gráfico fijo no debe tapar el control enfocado. */
  function uncover(event: FocusEvent<HTMLDivElement>) {
    const box = graphRef.current?.getBoundingClientRect();
    const target = event.target.getBoundingClientRect();
    if (!box || !event.target.matches(":focus-visible") || target.left >= box.right) return;
    const hidden = box.bottom + 56 - target.top;
    if (hidden > 0) window.scrollBy({ top: -hidden });
  }

  return (
    <div className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col gap-3 px-3 py-3 sm:px-6 sm:py-5">
      <div className="flex flex-wrap items-center gap-1.5 max-sm:[&>button]:px-2 max-sm:[&>button]:text-sm sm:gap-2">
        <h1 className="mr-auto w-full text-2xl font-extrabold sm:w-auto sm:text-3xl">{title}</h1>
        <Button onClick={controls.undo} disabled={!controls.canUndo}>
          Deshacer
        </Button>
        {controls.canRedo && <Button onClick={controls.redo}>Rehacer</Button>}
        <Button onClick={controls.reset}>Volver al ejemplo</Button>
        <ShareButton getUrl={controls.shareUrl} />
      </div>
      {tabs}
      <div className="grid flex-1 grid-cols-1 content-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:gap-6">
        <div
          ref={graphRef}
          className="grafico-fijo top-0 z-10 -mx-3 min-w-0 bg-fondo px-3 pb-1 sm:-mx-6 sm:px-6 lg:top-4 lg:mx-0 lg:self-start lg:px-0"
        >
          {graph}
        </div>
        <div className="flex min-w-0 flex-col gap-4" onFocus={uncover}>
          {panel}
        </div>
      </div>
      {below}
    </div>
  );
}

/** Se ve un instante mientras se lee la URL. Mantiene el lugar del gráfico. */
export function SectionFallback({ title }: { title: string }) {
  return (
    <div className="mx-auto w-full max-w-[100rem] flex-1 px-3 py-3 sm:px-6 sm:py-5">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
      <div className="mt-16 h-[42dvh] rounded-xl border border-linea bg-hoja lg:h-[70dvh]" />
      <p className="mt-3 text-suave">Preparando el gráfico…</p>
    </div>
  );
}
