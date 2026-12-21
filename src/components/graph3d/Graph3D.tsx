"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type KeyboardEvent,
} from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Vector3,
  type DirectionalLight,
} from "three";
import { Button } from "@/components/ui/Button";
import { formatNumber } from "@/lib/math/format";
import type { Point } from "@/lib/math/sample";
import type { Box, CutAxis } from "@/lib/math/surface";
import { tickStep, ticks } from "@/lib/math/view";
import { usePresentation, useTheme, type Theme } from "@/lib/state/settings";
import { FatLine } from "./FatLine";
import type { Surface } from "./model";

/** Mitad del ancho (xy) y del alto (z) de la caja en la escena. */
interface Half {
  xy: number;
  z: number;
}
const FLAT: Half = { xy: 1.5, z: 1.1 };
/** Misma escala en los tres ejes: una esfera se ve redonda. */
const CUBE: Half = { xy: 1.28, z: 1.28 };
const START = { azimuth: (-55 * Math.PI) / 180, elevation: (27 * Math.PI) / 180, distance: 7.4 };
/** Giro, elevación y acercamiento de cada tecla. */
const KEY_MOVES: Readonly<Record<string, readonly [number, number, number]>> = {
  ArrowLeft: [0.15, 0, 1],
  ArrowRight: [-0.15, 0, 1],
  ArrowUp: [0, 0.12, 1],
  ArrowDown: [0, -0.12, 1],
  "+": [0, 0, 0.87],
  "=": [0, 0, 0.87],
  "-": [0, 0, 1.15],
};
const DISTANCE = { min: 3.5, max: 15 };

export interface Level {
  z: number;
  segments: Point[][];
}

export interface Graph3DProps {
  label: string;
  surface: Surface;
  axis: CutAxis;
  k: number;
  cut: Point[][];
  /** Curvas de nivel, o null si están apagadas. */
  levels: Level[] | null;
}

/** De coordenadas matemáticas a la escena: toda superficie cabe en la misma caja. */
type ToScene = (x: number, y: number, z: number) => [number, number, number];

function sceneMap(box: Box, size: Half): ToScene {
  const map = ([from, to]: [number, number], half: number) => {
    const scale = (2 * half) / (to - from);
    return (value: number) => (value - from) * scale - half;
  };
  const [mx, my, mz] = [map(box.x, size.xy), map(box.y, size.xy), map(box.z, size.z)];
  return (x, y, z) => [mx(x), my(y), mz(z)];
}

/** Colores de la app. Se leen de nuevo cuando cambia el tema. */
function readColors(theme: Theme) {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim() || "#808080";
  return {
    dark: theme === "dark",
    low: read("--serie-4"),
    middle: read("--serie-1"),
    high: read("--serie-6"),
    cut: read("--serie-2"),
    ink: read("--tinta"),
    frame: read("--borde-control"),
    grid: read("--linea"),
  };
}
type Colors = ReturnType<typeof readColors>;

function hasWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

export default function Graph3D({ label, ...scene }: Graph3DProps) {
  const [supported] = useState(hasWebGL);
  const theme = useTheme();
  const thick = usePresentation();
  const colors = useMemo(() => readColors(theme), [theme]);
  const orbitRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  /** Mueve la cámara alrededor del centro; la superficie nunca se pierde de vista. */
  function moveCamera(turn: number, rise: number, zoom: number) {
    const camera = orbitRef.current?.object;
    if (!camera) return;
    const { x, y, z } = camera.position;
    const distance = Math.hypot(x, y, z);
    placeCamera(
      Math.atan2(y, x) + turn,
      Math.asin(z / distance) + rise,
      Math.min(DISTANCE.max, Math.max(DISTANCE.min, distance * zoom)),
    );
  }

  function placeCamera(azimuth: number, elevation: number, distance: number) {
    const position = cameraPosition(azimuth, elevation, distance);
    orbitRef.current?.object.position.set(...position);
    orbitRef.current?.update();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const move = KEY_MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    moveCamera(...move);
  }

  if (!supported) {
    return (
      <div className="flex h-full flex-col justify-center gap-2 p-5">
        <p className="text-lg font-bold">Este navegador no puede mostrar gráficos 3D.</p>
        <p>
          Prueba con otro navegador o actualiza el que tienes. Mientras tanto, puedes ver los cortes
          de la superficie en el gráfico plano.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div
        role="application"
        tabIndex={0}
        aria-label={`${label}. Gíralo con las flechas; acerca con + y aleja con −.`}
        onKeyDown={onKeyDown}
        className="relative isolate min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-xl outline-none! after:pointer-events-none after:absolute after:inset-0 after:z-10 after:rounded-xl focus-visible:after:border-3 focus-visible:after:border-primario active:cursor-grabbing"
      >
        <Canvas
          flat
          frameloop="demand"
          dpr={[1, 2]}
          camera={{
            up: [0, 0, 1],
            fov: 35,
            near: 0.1,
            far: 50,
            position: cameraPosition(START.azimuth, START.elevation, START.distance),
          }}
        >
          <FitCamera />
          <Headlight />
          <OrbitControls
            ref={orbitRef}
            enablePan={false}
            enableDamping={false}
            minDistance={DISTANCE.min}
            maxDistance={DISTANCE.max}
          />
          <Contents {...scene} colors={colors} thick={thick} />
        </Canvas>
      </div>
      <div className="flex justify-end gap-1 p-2 pt-0">
        <Button
          className="mr-auto min-w-0"
          onClick={() => placeCamera(START.azimuth, START.elevation, START.distance)}
        >
          Volver a la vista inicial
        </Button>
        <Button
          className="w-11 shrink-0 text-xl"
          aria-label="Alejar"
          title="Alejar"
          onClick={() => moveCamera(0, 0, 1.25)}
        >
          −
        </Button>
        <Button
          className="w-11 shrink-0 text-xl"
          aria-label="Acercar"
          title="Acercar"
          onClick={() => moveCamera(0, 0, 0.8)}
        >
          +
        </Button>
      </div>
    </div>
  );
}

function cameraPosition(
  azimuth: number,
  elevation: number,
  distance: number,
): [number, number, number] {
  const angle = Math.min(1.5, Math.max(-1.5, elevation));
  return [
    distance * Math.cos(angle) * Math.cos(azimuth),
    distance * Math.cos(angle) * Math.sin(azimuth),
    distance * Math.sin(angle),
  ];
}

/** En pantallas angostas abre el ángulo de la cámara para que quepa toda la caja. */
function FitCamera() {
  const get = useThree((three) => three.get);
  const { width, height } = useThree((three) => three.size);
  useLayoutEffect(() => {
    const { camera, invalidate } = get();
    if (!("fov" in camera)) return;
    const half = Math.tan((17.5 * Math.PI) / 180) * Math.max(1, (1.25 * height) / width);
    camera.fov = (2 * Math.atan(half) * 180) / Math.PI;
    // Sube un poco la imagen: abajo van los números de los ejes.
    camera.setViewOffset(width, height, 0, height * 0.05, width, height);
    camera.updateProjectionMatrix();
    invalidate();
  }, [get, width, height]);
  return null;
}

/** Luz que acompaña a la cámara: la superficie se entiende desde cualquier lado. */
function Headlight() {
  const light = useRef<DirectionalLight>(null);
  useFrame(({ camera }) => {
    const { x, y, z } = camera.position;
    // Un poco hacia un lado y arriba, para que se noten las curvas.
    light.current?.position.set(x - y * 0.6, y + x * 0.6, z + 4);
  });
  return (
    <>
      <ambientLight intensity={2.1} />
      <directionalLight ref={light} intensity={1.5} />
    </>
  );
}

function Contents({
  surface,
  axis,
  k,
  cut,
  levels,
  colors,
  thick,
}: Omit<Graph3DProps, "label"> & { colors: Colors; thick: boolean }) {
  const { box } = surface;
  const half = surface.equation ? CUBE : FLAT;
  const toScene = useMemo(() => sceneMap(box, half), [box, half]);
  const cutPoints = useMemo(
    () =>
      toPairs([cut], ([a, b]) =>
        axis === "x" ? toScene(k, a, b) : axis === "y" ? toScene(a, k, b) : toScene(a, b, k),
      ),
    [cut, axis, k, toScene],
  );
  const levelPoints = useMemo(() => {
    if (!levels) return null;
    const all = levels.map((level) => level.segments);
    return {
      raised: toPairs(all, ([x, y], i) => toScene(x, y, levels[i]?.z ?? 0)),
      floor: toPairs(all, ([x, y]) => toScene(x, y, box.z[0])),
    };
  }, [levels, toScene, box]);
  const width = thick ? 7 : 5;

  return (
    <>
      <SurfaceMesh half={half} surface={surface} toScene={toScene} colors={colors} />
      <Axes half={half} box={box} toScene={toScene} colors={colors} />
      <CutPlane half={half} axis={axis} at={toScene(k, k, k)[AXIS_INDEX[axis]]} color={colors.cut} />
      {levelPoints && levelPoints.raised.length > 0 && (
        <>
          <FatLine points={levelPoints.raised} color={colors.ink} width={thick ? 2.5 : 1.75} />
          <FatLine points={levelPoints.floor} color={colors.ink} width={thick ? 2.5 : 1.5} />
        </>
      )}
      {cutPoints.length > 0 && (
        <>
          <FatLine points={cutPoints} color={colors.cut} width={width} />
          {/* La parte que queda detrás de la superficie se ve tenue. */}
          <FatLine points={cutPoints} color={colors.cut} width={width * 0.6} opacity={0.4} onTop />
        </>
      )}
    </>
  );
}

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

/** Une cada curva en pares de puntos ya ubicados en la escena. */
function toPairs(
  curves: readonly Point[][][],
  place: (point: Point, curve: number) => [number, number, number],
): Float32Array {
  const values: number[] = [];
  curves.forEach((segments, i) => {
    for (const segment of segments) {
      const placed = segment.map((point) => place(point, i));
      placed.forEach((point, j) => {
        const next = placed[j + 1];
        if (next) values.push(...point, ...next);
      });
    }
  });
  return new Float32Array(values);
}

function SurfaceMesh({
  half,
  surface,
  toScene,
  colors,
}: {
  half: Half;
  surface: Surface;
  toScene: ToScene;
  colors: Colors;
}) {
  const geometry = useMemo(() => createGeometry(surface, toScene, half), [surface, toScene, half]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // El color depende de la altura; se calcula aparte para no rehacer la malla con el tema.
  useLayoutEffect(() => {
    geometry.setAttribute("color", heightColors(geometry, colors, half.z));
  }, [geometry, colors, half]);
  const invalidate = useThree((three) => three.invalidate);
  useEffect(() => invalidate(), [invalidate, geometry, colors]);

  const span = surface.box.x[1] - surface.box.x[0];
  const step = (tickStep(span, 12) / span) * 2 * half.xy;
  const line = new Color(colors.dark ? "#ffffff" : colors.ink);

  return (
    <mesh geometry={geometry}>
      <meshLambertMaterial
        key={`${step} ${colors.dark}`}
        vertexColors
        side={DoubleSide}
        // Empuja la superficie un poco hacia atrás para que las líneas no parpadeen.
        polygonOffset
        polygonOffsetFactor={1.5}
        polygonOffsetUnits={4}
        onBeforeCompile={(shader) => {
          shader.uniforms.meshStep = { value: step };
          shader.uniforms.meshColor = { value: line };
          shader.vertexShader = `varying vec2 vPlace;\n${shader.vertexShader}`.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nvPlace = position.xy;",
          );
          shader.fragmentShader =
            `varying vec2 vPlace;\nuniform float meshStep;\nuniform vec3 meshColor;\n${shader.fragmentShader}`.replace(
              "#include <color_fragment>",
              `#include <color_fragment>
              vec2 cell = vPlace / meshStep;
              vec2 away = abs(fract(cell - 0.5) - 0.5) / max(fwidth(cell), 1e-5);
              float meshLine = 1.0 - min(min(away.x, away.y), 1.0);
              diffuseColor.rgb = mix(diffuseColor.rgb, meshColor, meshLine * 0.3);`,
            );
        }}
      />
    </mesh>
  );
}

function createGeometry({ mesh, normal, box }: Surface, toScene: ToScene, half: Half): BufferGeometry {
  const { positions, indices } = mesh();
  const placed = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    placed.set(toScene(positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0), i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(placed, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  if (!normal) return geometry;

  // Con las derivadas el sombreado queda exacto; donde no existen se usa el de la malla.
  const normals = geometry.getAttribute("normal");
  const stretchX = (box.x[1] - box.x[0]) / half.xy;
  const stretchY = (box.y[1] - box.y[0]) / half.xy;
  const stretchZ = (box.z[1] - box.z[0]) / half.z;
  for (let i = 0; i < normals.count; i++) {
    const [x, y, z] = normal(positions[3 * i] ?? 0, positions[3 * i + 1] ?? 0, positions[3 * i + 2] ?? 0);
    const [nx, ny, nz] = [x * stretchX, y * stretchY, z * stretchZ];
    const length = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(length) || length === 0) continue;
    // Mismo lado que las caras de la malla.
    const along = nx * normals.getX(i) + ny * normals.getY(i) + nz * normals.getZ(i);
    const size = along < 0 ? -length : length;
    normals.setXYZ(i, nx / size, ny / size, nz / size);
  }
  return geometry;
}

function heightColors(geometry: BufferGeometry, colors: Colors, top: number): BufferAttribute {
  const position = geometry.getAttribute("position");
  const soften = (value: string) =>
    new Color(value).offsetHSL(0, 0, colors.dark ? 0 : 0.2);
  const [low, middle, high] = [soften(colors.low), soften(colors.middle), soften(colors.high)];
  const values = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, Math.max(-1, position.getZ(i) / top));
    color.copy(middle).lerp(t < 0 ? low : high, Math.abs(t));
    color.toArray(values, i * 3);
  }
  return new BufferAttribute(values, 3);
}

function CutPlane({
  half,
  axis,
  at,
  color,
}: {
  half: Half;
  axis: CutAxis;
  at: number;
  color: string;
}) {
  const [a, b] = axis === "z" ? [half.xy, half.xy] : [half.xy, half.z];
  const { corners, border } = useMemo(() => {
    const place = (u: number, v: number) =>
      axis === "x" ? [0, u, v] : axis === "y" ? [u, 0, v] : [u, v, 0];
    const points = [place(-a, -b), place(a, -b), place(a, b), place(-a, b)];
    return {
      corners: new Float32Array([0, 1, 2, 0, 2, 3].flatMap((i) => points[i] ?? [])),
      border: new Float32Array([0, 1, 1, 2, 2, 3, 3, 0].flatMap((i) => points[i] ?? [])),
    };
  }, [axis, a, b]);
  return (
    <group position={[axis === "x" ? at : 0, axis === "y" ? at : 0, axis === "z" ? at : 0]}>
      <mesh renderOrder={2} key={axis}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[corners, 3]} />
        </bufferGeometry>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.18}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <FatLine points={border} color={color} width={1.5} />
    </group>
  );
}

/** Caja con números en los bordes que quedan hacia afuera según desde dónde se mira. */
function Axes({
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
