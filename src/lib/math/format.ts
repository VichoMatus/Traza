/** Números y ángulos escritos como en Chile: coma decimal y signo menos de verdad. */
export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "no existe";
  const size = Math.abs(value);
  if (size !== 0 && (size >= 1e6 || size < 10 ** -decimals / 2)) {
    const [mantissa = "0", exponent = "0"] = value.toExponential(1).split("e");
    return `${formatNumber(Number(mantissa), 1)}·10^${Number(exponent)}`.replace("^-", "^−");
  }
  const text = Number(value.toFixed(decimals)).toString();
  return text.replace("-", "−").replace(".", ",");
}

/** Si value ≈ n·π/d con denominador simple, devuelve [n, d]. */
export function asPiFraction(value: number): [number, number] | null {
  for (const d of [1, 2, 3, 4, 6, 8, 12]) {
    const n = (value / Math.PI) * d;
    if (Math.abs(n - Math.round(n)) < 1e-6) return [Math.round(n) || 0, d];
  }
  return null;
}

/** "3π/2", "−π", "0"; si no es un múltiplo simple de π, el decimal. */
export function formatPi(value: number): string {
  const fraction = asPiFraction(value);
  if (!fraction || Math.abs(fraction[0]) > 200) return formatNumber(value);
  const [n, d] = fraction;
  if (n === 0) return "0";
  const size = Math.abs(n);
  return `${n < 0 ? "−" : ""}${size === 1 ? "" : size}π${d === 1 ? "" : `/${d}`}`;
}

export function formatDegrees(radians: number): string {
  return `${formatNumber((radians * 180) / Math.PI, 1)}°`;
}
