"use client";

import { useSyncExternalStore } from "react";
import { PRESENTATION_KEY, THEME_KEY } from "./settings-script";

export type Theme = "light" | "dark";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function save(attribute: "theme" | "presentacion", key: string, value: string) {
  document.documentElement.dataset[attribute] = value;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento (modo privado) la preferencia dura solo esta visita.
  }
  listeners.forEach((listener) => listener());
}

/** El atributo de <html> es la fuente de verdad: así CSS y React siempre coinciden. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light",
  );
}

export function usePresentation(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.dataset.presentacion === "si",
    () => false,
  );
}

export const setTheme = (theme: Theme) => save("theme", THEME_KEY, theme);
export const setPresentation = (on: boolean) =>
  save("presentacion", PRESENTATION_KEY, on ? "si" : "no");
