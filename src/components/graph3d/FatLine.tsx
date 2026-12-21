"use client";

import { useEffect, useMemo } from "react";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";

/** Líneas con grosor en píxeles. `points` trae pares de puntos: x y z, x y z. */
export function FatLine({
  points,
  color,
  width,
  opacity = 1,
  onTop = false,
}: {
  points: Float32Array;
  color: string;
  width: number;
  opacity?: number;
  /** Se ve aunque la superficie la tape. */
  onTop?: boolean;
}) {
  const material = useMemo(
    () =>
      new LineMaterial({
        color,
        linewidth: width,
        transparent: opacity < 1,
        opacity,
        depthTest: !onTop,
        depthWrite: opacity === 1,
      }),
    [color, width, opacity, onTop],
  );
  const line = useMemo(() => {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(points);
    return new LineSegments2(geometry, material);
  }, [points, material]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => line.geometry.dispose(), [line]);
  return <primitive object={line} renderOrder={onTop ? 3 : 1} />;
}
