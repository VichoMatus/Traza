/** Historial puro (sin React) para deshacer y rehacer. */
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  group: string | null;
  time: number;
}

const LIMIT = 100;
const GROUP_MS = 900;

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], group: null, time: 0 };
}

/**
 * Guarda un cambio. Los cambios seguidos con el mismo `group` (por ejemplo, arrastrar
 * una barra) cuentan como uno solo al deshacer.
 */
export function push<T>(
  history: History<T>,
  next: T,
  now: number,
  group: string | null = null,
  /** Sigue siendo el mismo arrastre, aunque haya una pausa larga. */
  held = false,
): History<T> {
  if (Object.is(next, history.present)) return history;
  if (group !== null && group === history.group && (held || now - history.time < GROUP_MS)) {
    return { ...history, present: next, future: [], time: now };
  }
  return {
    past: [...history.past, history.present].slice(-LIMIT),
    present: next,
    future: [],
    group,
    time: now,
  };
}

/** Cambia el presente sin crear un paso de deshacer (por ejemplo, mover la vista). */
export function replace<T>(history: History<T>, next: T): History<T> {
  return { ...history, present: next };
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    group: null,
    time: 0,
  };
}

export function redo<T>(history: History<T>): History<T> {
  const next = history.future[0];
  if (next === undefined) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
    group: null,
    time: 0,
  };
}
