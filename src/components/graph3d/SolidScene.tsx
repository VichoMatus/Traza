"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BufferAttribute, BufferGeometry, Color, DoubleSide } from "three";
import { buildFigure } from "@/lib/math/implicit";
import type { Box } from "@/lib/math/surface";
import type { Solid } from "./solidModel";
import { FatLine } from "./FatLine";
import { Axes, CUBE, sceneMap, type Colors, type ToScene } from "./scene";

/** El sólido: una cara de cada color, con sus bordes marcados. */
export function SolidScene({
  solid,
  whole,
  colors,
  thick,
}: {
  solid: Solid;
  whole: boolean;
  colors: Colors;
  thick: boolean;
}) {
  const { mesh, boundaries } = solid;
  // Más espacio alrededor, para que se note cómo siguen las superficies.
  const view = useMemo(() => (whole && mesh ? widen(solid.view) : solid.view), [whole, mesh, solid.view]);
  const toScene = useMemo(() => sceneMap(view, CUBE), [view]);
  const edges = useMemo(() => place(mesh?.edges ?? new Float32Array(), toScene), [mesh, toScene]);
  const paint = (boundary: number) => {
    const color = solid.colors[boundary];
    const base = typeof color === "number" ? (colors.series[color] ?? colors.middle) : colors.frame;
    return `#${new Color(base).offsetHSL(0, 0, colors.dark ? 0 : 0.14).getHexString()}`;
  };
  // Sin sólido se muestran las superficies, para ver qué falta por cerrar.
  const sheets = useMemo(
    () =>
      whole || !mesh
        ? boundaries.map(({ f }, i) => ({ i, mesh: buildFigure(f, view, 32) }))
        : [],
    [whole, mesh, boundaries, view],
  );
  const width = thick ? 5 : 3;

  return (
    <>
      {mesh?.faces.map(({ boundary, positions, normals }) => (
        <Sheet
          key={boundary}
          positions={positions}
          normals={normals}
          toScene={toScene}
          color={paint(boundary)}
          opacity={1}
        />
      ))}
      {sheets.map(({ i, mesh: { positions, indices } }) => (
        <Sheet
          key={`completa-${i}`}
          positions={positions}
          indices={indices}
          toScene={toScene}
          color={paint(i)}
          opacity={mesh ? 0.2 : 0.45}
        />
      ))}
      {edges.length > 0 && (
        <>
          <FatLine points={edges} color={colors.ink} width={width} />
          {/* Los bordes de atrás se ven tenues. */}
          <FatLine points={edges} color={colors.ink} width={width * 0.6} opacity={0.35} onTop />
        </>
      )}
      <Axes half={CUBE} box={view} toScene={toScene} colors={colors} />
    </>
  );
}

function widen(box: Box): Box {
  const grow = ([from, to]: [number, number]): [number, number] => {
    const extra = (to - from) / 2;
    return [from - extra, to + extra];
  };
  return { x: grow(box.x), y: grow(box.y), z: grow(box.z) };
}

function place(points: Float32Array, toScene: ToScene): Float32Array {
  const placed = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    placed.set(toScene(points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0), i);
  }
  return placed;
}

function Sheet({
  positions,
  normals,
  indices,
  toScene,
  color,
  opacity,
}: {
  positions: Float32Array;
  normals?: Float32Array;
  indices?: Uint32Array;
  toScene: ToScene;
  color: string;
  opacity: number;
}) {
  const geometry = useMemo(() => {
    const result = new BufferGeometry();
    result.setAttribute("position", new BufferAttribute(place(positions, toScene), 3));
    if (indices) result.setIndex(new BufferAttribute(indices, 1));
    if (normals) result.setAttribute("normal", new BufferAttribute(scaleNormals(normals, toScene), 3));
    else result.computeVertexNormals();
    return result;
  }, [positions, normals, indices, toScene]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const invalidate = useThree((three) => three.invalidate);
  useEffect(() => invalidate(), [invalidate, geometry, color, opacity]);

  return (
    <mesh geometry={geometry} renderOrder={opacity < 1 ? 2 : 0}>
      <meshLambertMaterial
        color={color}
        side={DoubleSide}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
        polygonOffset
        polygonOffsetFactor={1.5}
        polygonOffsetUnits={4}
      />
    </mesh>
  );
}

/** Si los ejes tienen escalas distintas, las perpendiculares cambian de dirección. */
function scaleNormals(normals: Float32Array, toScene: ToScene): Float32Array {
  const [zero, one] = [toScene(0, 0, 0), toScene(1, 1, 1)];
  const scale = one.map((value, axis) => value - (zero[axis] ?? 0));
  const result = new Float32Array(normals.length);
  for (let i = 0; i < normals.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map((axis) => (normals[i + axis] ?? 0) / (scale[axis] ?? 1)) as [number, number, number];
    const length = Math.hypot(x, y, z) || 1;
    result.set([x / length, y / length, z / length], i);
  }
  return result;
}
