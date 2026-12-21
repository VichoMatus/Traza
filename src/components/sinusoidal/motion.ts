"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Posición x del punto animado. Vive fuera del estado de React: solo se redibujan los
 * pocos elementos suscritos, no toda la sección 60 veces por segundo.
 */
export interface Motion {
  get: () => number;
  set: (x: number) => void;
  subscribe: (listener: () => void) => () => void;
}

function createMotion(initial: number): Motion {
  let x = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => x,
    set: (next) => {
      if (next === x) return;
      x = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const REDUCED = "(prefers-reduced-motion: reduce)";

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const query = matchMedia(REDUCED);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => matchMedia(REDUCED).matches,
    () => true,
  );
}

/** El punto avanza por [from, to] y vuelve a empezar. `speed` en unidades de x por segundo. */
export function usePlayback(from: number, to: number, speed: number) {
  const reduced = useReducedMotion();
  const [choice, setPlaying] = useState<boolean | null>(null);
  const [motion] = useState(() => createMotion(from + (to - from) * 0.15));
  const playing = choice ?? !reduced;

  useEffect(() => {
    if (motion.get() < from) motion.set(from);
    if (motion.get() > to) motion.set(to);
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const next = motion.get() + speed * Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      motion.set(next >= to ? from + (next - to) : next);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [motion, playing, from, to, speed]);

  return { motion, playing, setPlaying };
}
