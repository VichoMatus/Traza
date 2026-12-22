"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Vector3 } from "three";
import { formatNumber } from "@/lib/math/format";
import type { Box } from "@/lib/math/surface";
import { tickStep, ticks } from "@/lib/math/view";
import type { Theme } from "@/lib/state/settings";
import { FatLine } from "./FatLine";

/** Mitad del ancho (xy) y del alto (z) de la caja en la escena. */
export interface Half {
  xy: number;
  z: number;
}
export const FLAT: Half = { xy: 1.5, z: 1.1 };
/** Misma escala en los tres ejes: una esfera se ve redonda. */
export const CUBE: Half = { xy: 1.28, z: 1.28 };

/** De coordenadas matemáticas a la escena: toda superficie cabe en la misma caja. */
export type ToScene = (x: number, y: number, z: number) => [number, number, number];

export function sceneMap(box: Box, size: Half): ToScene {
  const map = ([from, to]: [number, number], half: number) => {
    const scale = (2 * half) / (to - from);
    return (value: number) => (value - from) * scale - half;
  };
  const [mx, my, mz] = [map(box.x, size.xy), map(box.y, size.xy), map(box.z, size.z)];
  return (x, y, z) => [mx(x), my(y), mz(z)];
}

/** Colores de la app. Se leen de nuevo cuando cambia el tema. */
export function readColors(theme: Theme) {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim() || "#808080";
  return {
    dark: theme === "dark",
    series: [1, 2, 3, 4, 5, 6].map((i) => read(`--serie-${i}`)),
    low: read("--serie-4"),
    middle: read("--serie-1"),
    high: read("--serie-6"),
    cut: read("--serie-2"),
    ink: read("--tinta"),
    frame: read("--borde-control"),
    grid: read("--linea"),
  };
}
export type Colors = ReturnType<typeof readColors>;

/** Caja con números en los bordes que quedan hacia afuera según desde dónde se mira. */
export function Axes({
  half,
  box,
  toScene,
  colors,
}: {
  half: Half;
  box: Box;
  toScene: ToScene;
  colors: Colors;
}) {
  const { xy: HALF, z: HALF_Z } = half;
  const [sides, setSides] = useState({ x: 1, y: -1, floor: 1 });
  useFrame(({ camera }) => {
    const x = camera.position.x < 0 ? -1 : 1;
    const y = camera.position.y < 0 ? -1 : 1;
    // Desde abajo, los números del piso se ven mejor en los bordes de atrás.
    const floor = camera.position.z < -HALF_Z ? -1 : 1;
    if (x !== sides.x || y !== sides.y || floor !== sides.floor) setSides({ x, y, floor });
  });

  const marks = useMemo(
    () => ({
      x: ticks(box.x, tickStep(box.x[1] - box.x[0], 5)),
      y: ticks(box.y, tickStep(box.y[1] - box.y[0], 5)),
      z: ticks(box.z, tickStep(box.z[1] - box.z[0], 5)),
    }),
    [box],
  );

  const { frame, floor } = useMemo(() => {
    const frame: number[] = [];
    const floor: number[] = [];
    for (const u of [-HALF, HALF]) {
      frame.push(-HALF, u, -HALF_Z, HALF, u, -HALF_Z, u, -HALF, -HALF_Z, u, HALF, -HALF_Z);
      frame.push(-HALF, u, HALF_Z, HALF, u, HALF_Z, u, -HALF, HALF_Z, u, HALF, HALF_Z);
      for (const v of [-HALF, HALF]) frame.push(u, v, -HALF_Z, u, v, HALF_Z);
    }
    for (const x of marks.x) {
      const [at] = toScene(x, 0, 0);
      floor.push(at, -HALF, -HALF_Z, at, HALF, -HALF_Z);
    }
    for (const y of marks.y) {
      const at = toScene(0, y, 0)[1];
      floor.push(-HALF, at, -HALF_Z, HALF, at, -HALF_Z);
    }
    return { frame: new Float32Array(frame), floor: new Float32Array(floor) };
  }, [marks, toScene, HALF, HALF_Z]);

  const labels = useMemo<Label[]>(() => {
    const outX = sides.x * sides.floor * (HALF + 0.2);
    const outY = sides.y * sides.floor * (HALF + 0.2);
    // Los números de z van en la esquina que se ve a la izquierda.
    const left = sides.x * sides.y > 0 ? 1 : -1;
    const cornerX = sides.x * left * (HALF + 0.14);
    const cornerY = -sides.y * left * (HALF + 0.14);
    const floorLabels = [
      ...marks.x.map((x) => ({
        at: new Vector3(toScene(x, 0, 0)[0], outY, -HALF_Z),
        text: formatNumber(x),
      })),
      ...marks.y.map((y) => ({
        at: new Vector3(outX, toScene(0, y, 0)[1], -HALF_Z),
        text: formatNumber(y),
      })),
    ];
    // En la esquina de z no caben dos números juntos.
    const corner = new Vector3(cornerX, cornerY, -HALF_Z);
    return [
      ...floorLabels.filter(({ at }) => at.distanceTo(corner) > 0.4),
      ...marks.z.map((z) => ({
        at: new Vector3(cornerX, cornerY, toScene(0, 0, z)[2]),
        text: formatNumber(z),
      })),
      { at: new Vector3(0, sides.y * sides.floor * (HALF + 0.55), -HALF_Z - 0.2), text: "x", name: true },
      { at: new Vector3(sides.x * sides.floor * (HALF + 0.55), 0, -HALF_Z - 0.2), text: "y", name: true },
      { at: new Vector3(cornerX, cornerY, HALF_Z + 0.3), text: "z", name: true },
    ];
  }, [marks, sides, toScene, HALF, HALF_Z]);

  return (
    <>
      <FatLine points={floor} color={colors.grid} width={1} />
      <FatLine points={frame} color={colors.frame} width={1} opacity={0.7} />
      <Labels labels={labels} />
    </>
  );
}

interface Label {
  at: Vector3;
  text: string;
  /** Nombre del eje: más grande. */
  name?: boolean;
}

/** Textos HTML sobre el canvas: nítidos, con la letra y los colores de la app. */
function Labels({ labels }: { labels: Label[] }) {
  const get = useThree((three) => three.get);
  const elements = useRef<HTMLElement[]>([]);
  useEffect(() => {
    const { gl, invalidate } = get();
    const layer = document.createElement("div");
    layer.className = "pointer-events-none absolute inset-0 select-none";
    layer.ariaHidden = "true";
    elements.current = labels.map(({ text, name }) => {
      const element = document.createElement("span");
      element.className = name
        ? "absolute top-0 left-0 whitespace-nowrap text-lg font-bold text-tinta"
        : "absolute top-0 left-0 whitespace-nowrap text-sm text-suave tabular-nums";
      element.textContent = text;
      layer.append(element);
      return element;
    });
    gl.domElement.parentElement?.append(layer);
    invalidate();
    return () => layer.remove();
  }, [get, labels]);

  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    labels.forEach(({ at }, i) => {
      const { x, y } = at.clone().project(camera);
      const left = ((x + 1) / 2) * size.width;
      const top = ((1 - y) / 2) * size.height;
      elements.current[i]?.style.setProperty(
        "transform",
        `translate(${left}px, ${top}px) translate(-50%, -50%)`,
      );
    });
  });
  return null;
}
