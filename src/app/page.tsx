import Link from "next/link";
import { PlotPreview, SurfacePreview, WavePreview } from "@/components/home/previews";

const CARDS = [
  {
    href: "/graficar",
    title: "Graficar",
    text: "Escribe una función y mira su curva al tiro.",
    Preview: PlotPreview,
  },
  {
    href: "/sinusoidales",
    title: "Funciones sinusoidales",
    text: "Mueve la amplitud, el período y el desfase, y entiende qué hace cada uno.",
    Preview: WavePreview,
  },
  {
    href: "/3d",
    title: "Gráficos 3D",
    text: "Gira una superficie y córtala para ver qué hay adentro.",
    Preview: SurfacePreview,
  },
];

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col justify-center px-3 py-6 sm:px-6 sm:py-10">
      <h1 className="text-3xl font-extrabold text-balance sm:text-5xl">
        Mueve la función y entiende lo que ves
      </h1>
      <p className="mt-2 text-lg text-suave sm:mt-3 sm:text-xl">
        Elige por dónde partir. No tienes que registrarte.
      </p>
      <ul className="mt-6 grid overflow-hidden rounded-2xl border border-control bg-hoja md:mt-10 md:grid-cols-3">
        {CARDS.map(({ href, title, text, Preview }) => (
          <li key={href} className="flex border-linea not-last:border-b md:not-last:border-b-0">
            <Link
              href={href}
              className="group flex w-full flex-col -outline-offset-4 hover:bg-primario-suave"
            >
              <Preview />
              <span className="flex flex-1 flex-col gap-1 border-t border-linea p-4 sm:p-6">
                <span className="text-2xl font-extrabold text-primario underline-offset-4 group-hover:underline">
                  {title}
                </span>
                <span className="text-lg">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
