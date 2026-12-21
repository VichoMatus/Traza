/** Ubica etiquetas dentro del gráfico sin que se tapen (todo en píxeles). */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Label {
  id: string;
  w: number;
  h: number;
  /** Centros posibles, del preferido al menos preferido. */
  spots: [number, number][];
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Prueba cada lugar y elige el que menos estorba. Tapar otra etiqueta es lo peor;
 * después, tapar la curva (`points`) y los números de los ejes (`soft`).
 */
export function placeLabels(
  labels: readonly Label[],
  bounds: Box,
  points: readonly [number, number][],
  soft: readonly Box[] = [],
): Map<string, Box> {
  const placed = new Map<string, Box>();
  for (const { id, w, h, spots } of labels) {
    let best: Box | null = null;
    let bestCost = Infinity;
    spots.forEach(([cx, cy], index) => {
      const box = {
        x: Math.min(bounds.x + bounds.w - w, Math.max(bounds.x, cx - w / 2)),
        y: Math.min(bounds.y + bounds.h - h, Math.max(bounds.y, cy - h / 2)),
        w,
        h,
      };
      const moved = Math.abs(box.x + w / 2 - cx) + Math.abs(box.y + h / 2 - cy);
      let cost = index * 0.4 + moved * 0.05;
      for (const other of placed.values()) if (overlap(box, other) > 0) cost += 1000 + overlap(box, other);
      for (const other of soft) cost += (overlap(box, other) / (w * h)) * 8;
      for (const [px, py] of points) {
        if (px > box.x && px < box.x + w && py > box.y && py < box.y + h) cost += 1;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = box;
      }
    });
    if (best) placed.set(id, best);
  }
  return placed;
}
