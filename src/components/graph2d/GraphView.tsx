"use client";

import { Mafs } from "mafs";
import "mafs/core.css";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { formatDegrees, formatNumber, formatPi } from "@/lib/math/format";
import {
  equalAspect,
  panView,
  tickStep,
  ticks,
  zoomView,
  type AxisUnit,
  type View,
} from "@/lib/math/view";

interface Graph {
  view: View;
  width: number;
  height: number;
  /** De coordenadas matemáticas a píxeles del SVG. */
  toPixels: (x: number, y: number) => [number, number];
}

const GraphContext = createContext<Graph | null>(null);

/** Vista y tamaño del gráfico, para componentes hijos de <GraphView>. */
export function useGraph(): Graph {
  const graph = useContext(GraphContext);
  if (!graph) throw new Error("useGraph debe usarse dentro de <GraphView>");
  return graph;
}

export interface GraphViewProps {
  /** Descripción para lectores de pantalla. */
  label: string;
  view: View;
  /** Sin esta función el gráfico no se puede mover. */
  onViewChange?: (view: View) => void;
  /** Botón "Centrar". */
  onCenter?: () => void;
  /** Toque o clic sin arrastrar. `unitsPerPixel` sirve para medir cercanía. */
  onPick?: (x: number, y: number, unitsPerPixel: [number, number]) => void;
  /** true: 1 unidad mide lo mismo en x y en y. */
  equal?: boolean;
  xUnit?: AxisUnit;
  xName?: string;
  yName?: string;
  /** Clases de alto. */
  className?: string;
  /** Elementos SVG: <Curve>, componentes de Mafs, etc. */
  children?: ReactNode;
  /** Marcas y rótulos SVG que van encima de las curvas y de los números de los ejes. */
  marks?: ReactNode;
  /** HTML encima del gráfico (posicionado con absolute). */
  overlay?: ReactNode;
}

export function GraphView({
  label,
  view,
  onViewChange,
  onCenter,
  onPick,
  equal = false,
  xUnit = "number",
  xName = "x",
  yName = "y",
  className = "h-[42dvh] min-h-64 lg:h-[72dvh]",
  children,
  marks,
  overlay,
}: GraphViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const pointers = useRef(new Map<number, [number, number]>());
  const moved = useRef(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { width, height } = size;
  const graph = useMemo<Graph>(() => {
    const shown = equal && width > 0 && height > 0 ? equalAspect(view, width, height) : view;
    const sx = width / (shown.x[1] - shown.x[0]);
    const sy = height / (shown.y[1] - shown.y[0]);
    return { view: shown, width, height, toPixels: (x, y) => [x * sx, -y * sy] };
  }, [view, equal, width, height]);

  const shown = graph.view;
  // Varios eventos pueden llegar antes de volver a dibujar (dos dedos a la vez):
  // cada uno parte de la última vista pedida y no de la última dibujada.
  const latest = useRef(shown);
  useLayoutEffect(() => {
    latest.current = shown;
  });
  function change(next: View) {
    latest.current = next;
    onViewChange?.(next);
  }
  function unitsPerPixel(): [number, number] {
    const { x, y } = latest.current;
    return [(x[1] - x[0]) / Math.max(1, width), (y[1] - y[0]) / Math.max(1, height)];
  }

  function toMath(clientX: number, clientY: number): [number, number] {
    const box = ref.current?.getBoundingClientRect();
    const [ux, uy] = unitsPerPixel();
    return [
      latest.current.x[0] + (clientX - (box?.left ?? 0)) * ux,
      latest.current.y[1] - (clientY - (box?.top ?? 0)) * uy,
    ];
  }

  const onWheel = useEffectEvent((event: WheelEvent) => {
    if (!onViewChange) return;
    event.preventDefault();
    const factor = Math.exp(Math.max(-100, Math.min(100, event.deltaY)) / 400);
    change(zoomView(latest.current, factor, toMath(event.clientX, event.clientY)));
  });

  // React registra "wheel" como pasivo; aquí hace falta evitar que se mueva la página.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const listener = (event: WheelEvent) => onWheel(event);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    // Con un segundo dedo ya no es un toque.
    moved.current = pointers.current.size > 0;
    pointers.current.set(event.pointerId, [event.clientX, event.clientY]);
    if (onViewChange || onPick) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const now: [number, number] = [event.clientX, event.clientY];
    const dx = now[0] - before[0];
    const dy = now[1] - before[1];
    if (!moved.current && pointers.current.size === 1 && Math.hypot(dx, dy) < 6) return;
    moved.current = true;
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    pointers.current.set(event.pointerId, now);
    if (!onViewChange) return;

    const [ux, uy] = unitsPerPixel();
    if (!other) {
      change(panView(latest.current, -dx * ux, dy * uy));
      return;
    }
    const distance = (point: [number, number]) =>
      Math.max(20, Math.hypot(point[0] - other[0], point[1] - other[1]));
    const middle = toMath((now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    const zoomed = zoomView(latest.current, distance(before) / distance(now), middle);
    change(panView(zoomed, (-dx / 2) * ux, (dy / 2) * uy));
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const wasDown = pointers.current.delete(event.pointerId);
    if (wasDown && !moved.current && event.type === "pointerup" && onPick) {
      onPick(...toMath(event.clientX, event.clientY), unitsPerPixel());
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!onViewChange || event.ctrlKey || event.metaKey || event.altKey) return;
    const stepX = (shown.x[1] - shown.x[0]) / 12;
    const stepY = (shown.y[1] - shown.y[0]) / 12;
    const next = {
      ArrowLeft: () => panView(shown, -stepX, 0),
      ArrowRight: () => panView(shown, stepX, 0),
      ArrowUp: () => panView(shown, 0, stepY),
      ArrowDown: () => panView(shown, 0, -stepY),
      "+": () => zoomView(shown, 0.8),
      "=": () => zoomView(shown, 0.8),
      "-": () => zoomView(shown, 1.25),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    onViewChange(next());
  }

  return (
    <div
      className={cx("relative overflow-hidden rounded-xl border border-linea bg-hoja", className)}
    >
      <div
        ref={ref}
        role={onViewChange ? "application" : "img"}
        aria-label={
          onViewChange ? `${label}. Muévelo con las flechas; acerca con + y aleja con −.` : label
        }
        tabIndex={onViewChange ? 0 : undefined}
        className={cx(
          "absolute inset-0 -outline-offset-4",
          // La hoja de estilos de Mafs puede cargarse después que la nuestra.
          "[&_.MafsView]:[--mafs-bg:var(--hoja)]! [&_.MafsView]:[--mafs-fg:var(--tinta)]!",
          !onViewChange && "[&_.MafsView]:touch-pan-y!",
          onViewChange && "cursor-grab touch-none active:cursor-grabbing",
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        {width > 0 && height > 0 && (
          <Mafs
            width={width}
            height={height}
            viewBox={{ x: shown.x, y: shown.y, padding: 0 }}
            preserveAspectRatio={false}
            pan={false}
          >
            <GraphContext.Provider value={graph}>
              <Grid xUnit={xUnit} />
              {children}
              <AxisLabels xUnit={xUnit} xName={xName} yName={yName} />
              {marks}
            </GraphContext.Provider>
          </Mafs>
        )}
      </div>
      {overlay}
      {onViewChange && (
        <div className="absolute right-2 bottom-2 flex gap-1">
          {onCenter && (
            <Button className="px-3" onClick={onCenter}>
              Centrar
            </Button>
          )}
          <Button
            className="w-11 text-xl"
            aria-label="Alejar"
            title="Alejar"
            onClick={() => onViewChange(zoomView(shown, 1.4))}
          >
            −
          </Button>
          <Button
            className="w-11 text-xl"
            aria-label="Acercar"
            title="Acercar"
            onClick={() => onViewChange(zoomView(shown, 1 / 1.4))}
          >
            +
          </Button>
        </div>
      )}
    </div>
  );
}

const FORMATS: Record<AxisUnit, (value: number) => string> = {
  number: (value) => formatNumber(value, 3),
  pi: formatPi,
  degrees: formatDegrees,
};

/** Marcas de los ejes y bordes en píxeles, iguales para la cuadrícula y los números. */
function axisMarks(graph: Graph, xUnit: AxisUnit) {
  const { view, width, height, toPixels } = graph;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const stepX = tickStep(view.x[1] - view.x[0], width / (rem * 4), xUnit);
  const stepY = tickStep(view.y[1] - view.y[0], height / (rem * 2.25));
  const xs = ticks(view.x, stepX);
  const ys = ticks(view.y, stepY);
  const [left, top] = toPixels(view.x[0], view.y[1]);
  return { rem, xs, ys, left, top, right: left + width, bottom: top + height };
}

function Grid({ xUnit }: { xUnit: AxisUnit }) {
  const graph = useGraph();
  const { toPixels } = graph;
  const { xs, ys, left, top, right, bottom } = axisMarks(graph, xUnit);
  return (
    <g aria-hidden>
      {xs.map((x) => {
        const [px] = toPixels(x, 0);
        return (
          <line key={x} x1={px} x2={px} y1={top} y2={bottom} stroke="var(--cuadricula)" />
        );
      })}
      {ys.map((y) => {
        const [, py] = toPixels(0, y);
        return (
          <line key={y} x1={left} x2={right} y1={py} y2={py} stroke="var(--cuadricula)" />
        );
      })}
      <line x1={left} x2={right} y1={0} y2={0} stroke="var(--tinta-suave)" strokeWidth={1.5} />
      <line x1={0} x2={0} y1={top} y2={bottom} stroke="var(--tinta-suave)" strokeWidth={1.5} />
    </g>
  );
}

function AxisLabels({ xUnit, xName, yName }: { xUnit: AxisUnit; xName: string; yName: string }) {
  const graph = useGraph();
  const { toPixels } = graph;
  const { rem, xs, ys, left, top, right, bottom } = axisMarks(graph, xUnit);
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  // Los números se quedan pegados al borde cuando el eje sale de la pantalla.
  const labelY = clamp(0, top + rem * 0.2, bottom - rem * 1.5) + rem * 1.05;
  const labelX = clamp(0, left + rem * 2.6, right - rem * 0.3) - rem * 0.35;
  const text = { fontSize: "0.875rem", fill: "var(--tinta-suave)" };

  return (
    <g aria-hidden>
      {xs.map((x) => {
        const [px] = toPixels(x, 0);
        if (x === 0 || px < left + rem || px > right - rem * 1.6) return null;
        return (
          <text key={x} x={px} y={labelY} textAnchor="middle" className="mafs-shadow" style={text}>
            {FORMATS[xUnit](x)}
          </text>
        );
      })}
      {ys.map((y) => {
        const [, py] = toPixels(0, y);
        if (y === 0 || py < top + rem * 1.6 || py > bottom - rem * 0.6) return null;
        return (
          <text
            key={y}
            x={labelX}
            y={py}
            dy="0.32em"
            textAnchor="end"
            className="mafs-shadow"
            style={text}
          >
            {FORMATS.number(y)}
          </text>
        );
      })}
      <text
        x={right - rem * 0.4}
        y={clamp(0, top + rem * 1.4, bottom - rem * 0.4) - rem * 0.35}
        textAnchor="end"
        className="mafs-shadow"
        style={{ ...text, fontWeight: 700, fill: "var(--tinta)" }}
      >
        {xName}
      </text>
      <text
        x={clamp(0, left, right - rem * 1.6) + rem * 0.5}
        y={top + rem}
        className="mafs-shadow"
        style={{ ...text, fontWeight: 700, fill: "var(--tinta)" }}
      >
        {yName}
      </text>
    </g>
  );
}
