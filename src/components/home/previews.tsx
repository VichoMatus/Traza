/**
 * Vistas previas del inicio. Un solo trazo recorre las tres tarjetas: entra como
 * parábola, sigue como onda y termina sobre la superficie. Cada una mide 400 × 260 y el
 * trazo cruza de una a otra a la altura MIDDLE.
 */
const WIDTH = 400;
const HEIGHT = 260;
const MIDDLE = 150;

const path = (points: [number, number][]) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

const curve = (f: (t: number) => number, steps = 100) =>
  path(Array.from({ length: steps + 1 }, (_, i) => [(i / steps) * WIDTH, f(i / steps)]));

function Paper({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" aria-hidden>
      <g stroke="var(--cuadricula)">
        {Array.from({ length: 10 }, (_, i) => (
          <line key={i} x1={i * 40 + 20} x2={i * 40 + 20} y1="0" y2={HEIGHT} />
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <line key={i} y1={i * 40 + 10} y2={i * 40 + 10} x1="0" x2={WIDTH} />
        ))}
      </g>
      {children}
    </svg>
  );
}

const TRACE = {
  fill: "none",
  stroke: "var(--primario)",
  strokeWidth: 7,
  strokeLinejoin: "round",
} as const;

export function PlotPreview() {
  // Cúbica que termina en MIDDLE con la misma pendiente con que parte la onda.
  const f = (t: number) => MIDDLE - 620 * (t - 0.12) * (t - 0.62) * (t - 1);
  return (
    <Paper>
      <line x1="0" x2={WIDTH} y1={MIDDLE} y2={MIDDLE} stroke="var(--tinta-suave)" strokeWidth="2" />
      <line x1="140" x2="140" y1="0" y2={HEIGHT} stroke="var(--tinta-suave)" strokeWidth="2" />
      <path
        d={curve((t) => 210 - 170 * t)}
        fill="none"
        stroke="var(--serie-2)"
        strokeWidth="4"
        strokeDasharray="12 8"
      />
      <path d={curve(f)} {...TRACE} />
    </Paper>
  );
}

export function WavePreview() {
  const f = (t: number) => MIDDLE - 80 * Math.sin(t * 4 * Math.PI);
  return (
    <Paper>
      <line x1="0" x2={WIDTH} y1={MIDDLE} y2={MIDDLE} stroke="var(--tinta-suave)" strokeWidth="2" />
      <path
        d={curve((t) => MIDDLE - 40 * Math.sin(t * 2 * Math.PI))}
        fill="none"
        stroke="var(--tinta-suave)"
        strokeOpacity="0.55"
        strokeWidth="4"
      />
      <g stroke="var(--serie-2)" strokeWidth="3">
        <line x1="50" x2="50" y1={MIDDLE} y2={MIDDLE - 80} />
        <path d={`M42 ${MIDDLE}h16M42 ${MIDDLE - 80}h16`} />
      </g>
      <path d={curve(f)} {...TRACE} />
    </Paper>
  );
}

export function SurfacePreview() {
  const n = 14;
  const wave = (u: number, v: number) => -34 * Math.sin(u * 2 * Math.PI) * (0.45 + 0.55 * v);
  // Proyección simple: u avanza hacia la derecha, v hacia el espectador.
  const project = (u: number, v: number): [number, number] => [
    110 * (1 - v) + u * 290,
    95 + v * 110 + wave(u, v),
  ];
  const steps = Array.from({ length: n + 1 }, (_, i) => i / n);
  const fine = Array.from({ length: 41 }, (_, i) => i / 40);
  return (
    <Paper>
      {steps.slice(0, -1).map((v) => (
        <path
          key={v}
          d={`${path([...fine.map((u) => project(u, v)), ...fine.toReversed().map((u) => project(u, v + 1 / n))])}Z`}
          fill="var(--primario-suave)"
          stroke="var(--serie-4)"
          strokeWidth="1.5"
        />
      ))}
      {steps.map((u) => (
        <path
          key={u}
          d={path(steps.map((v) => project(u, v)))}
          fill="none"
          stroke="var(--serie-4)"
          strokeWidth="1.5"
        />
      ))}
      <path
        d={path([[0, MIDDLE], ...fine.map((u) => project(u, 0.5))])}
        {...TRACE}
      />
    </Paper>
  );
}
