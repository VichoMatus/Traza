/** Estado de una sección <-> texto corto para la URL (?s=...). */
const VERSION = 1;

export function encodeState(section: string, data: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify([VERSION, section, data]));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Devuelve los datos crudos, o null si el link está dañado o es de otra sección. */
export function decodeState(section: string, encoded: string | null): unknown {
  if (!encoded || encoded.length > 20_000) return null;
  try {
    const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed) || parsed[0] !== VERSION || parsed[1] !== section) return null;
    return parsed[2] ?? null;
  } catch {
    return null;
  }
}

/* Ayudas para validar datos que vienen de un link (nunca confiar en ellos). */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function readOption<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}
