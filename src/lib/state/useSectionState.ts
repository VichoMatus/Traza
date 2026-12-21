"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createHistory, push, redo, replace, undo, type History } from "./history";
import { decodeState, encodeState } from "./share";

/** Historial de cada sección: al ir a otra y volver no se pierde nada. */
const remembered = new Map<string, History<unknown>>();

/** Número del arrastre en curso, o null si nadie está apretando la pantalla. */
let gesture: number | null = null;
let gestureCount = 0;
if (typeof window !== "undefined") {
  const end = () => (gesture = null);
  window.addEventListener("pointerdown", () => (gesture = ++gestureCount), true);
  window.addEventListener("pointerup", end, true);
  window.addEventListener("pointercancel", end, true);
}

export interface SetOptions {
  /** Cambios seguidos con el mismo grupo se deshacen juntos. */
  group?: string;
  /** false: no crea un paso de deshacer (mover o acercar la vista). */
  record?: boolean;
}

export interface SectionState<T> {
  state: T;
  set: (update: T | ((current: T) => T), options?: SetOptions) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  canUndo: boolean;
  canRedo: boolean;
  shareUrl: () => string;
}

/**
 * Estado de una sección: historial, "Volver al ejemplo" y link para compartir.
 * El componente que lo use debe estar dentro de <Suspense> (lee la URL).
 * `example` y `parse` deben ser constantes del módulo.
 * `parse` valida lo que llega por link; devuelve null si no sirve.
 */
export function useSectionState<T extends object>(
  section: string,
  example: T,
  parse: (raw: unknown) => T | null,
): SectionState<T> {
  const params = useSearchParams();
  const [history, setHistory] = useState<History<T>>(() => {
    const param = params.get("s");
    const kept = remembered.get(section) as History<T> | undefined;
    const raw = decodeState(section, param);
    if (kept && (raw === null || encodeState(section, kept.present) === param)) return kept;
    return createHistory((raw === null ? null : parse(raw)) ?? example);
  });
  const state = history.present;

  const set = useCallback<SectionState<T>["set"]>((update, options = {}) => {
    const now = Date.now();
    const held = gesture !== null;
    const group = options.group ? `${options.group}#${gesture ?? "teclado"}` : null;
    setHistory((current) => {
      const next = typeof update === "function" ? update(current.present) : update;
      return options.record === false
        ? replace(current, next)
        : push(current, next, now, group, held);
    });
  }, []);

  const buildUrl = useCallback(() => {
    const url = new URL(window.location.href);
    url.hash = "";
    url.searchParams.set("s", encodeState(section, state));
    return url;
  }, [section, state]);

  useEffect(() => {
    remembered.set(section, history);
  }, [section, history]);

  // La URL sigue al estado: al recargar la página no se pierde el trabajo.
  useEffect(() => {
    if (state === example && !window.location.search) return;
    const save = () => {
      stop();
      window.history.replaceState(null, "", buildUrl());
    };
    // Al tocar un enlace se guarda de inmediato: hacerlo después cancelaría la navegación.
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a[href]")) save();
    };
    const timer = setTimeout(save, 500);
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener("click", onClick, true);
    };
    window.addEventListener("click", onClick, true);
    return stop;
  }, [state, example, buildUrl]);

  return useMemo(
    () => ({
      state,
      set,
      undo: () => setHistory(undo),
      redo: () => setHistory(redo),
      reset: () => set(example),
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      shareUrl: () => buildUrl().toString(),
    }),
    [state, set, example, history, buildUrl],
  );
}
