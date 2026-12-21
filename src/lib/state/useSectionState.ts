"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createHistory, push, redo, replace, undo } from "./history";
import { decodeState, encodeState } from "./share";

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
  const [history, setHistory] = useState(() => {
    const raw = decodeState(section, params.get("s"));
    return createHistory((raw === null ? null : parse(raw)) ?? example);
  });
  const state = history.present;

  const set = useCallback<SectionState<T>["set"]>((update, options = {}) => {
    const now = Date.now();
    setHistory((current) => {
      const next = typeof update === "function" ? update(current.present) : update;
      return options.record === false
        ? replace(current, next)
        : push(current, next, now, options.group ?? null);
    });
  }, []);

  const buildUrl = useCallback(() => {
    const url = new URL(window.location.href);
    url.hash = "";
    url.searchParams.set("s", encodeState(section, state));
    return url;
  }, [section, state]);

  // La URL sigue al estado: al recargar la página no se pierde el trabajo.
  useEffect(() => {
    if (state === example && !window.location.search) return;
    const timer = setTimeout(() => window.history.replaceState(null, "", buildUrl()), 500);
    return () => clearTimeout(timer);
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
