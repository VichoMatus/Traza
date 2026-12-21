import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "@/styles/globals.css";
import { TopBar } from "@/components/layout/TopBar";
import { SETTINGS_SCRIPT } from "@/lib/state/settings-script";

const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  weight: "variable",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: "Traza: explora funciones", template: "%s | Traza" },
  description:
    "Grafica funciones, mueve sus parámetros y entiende qué cambia. Gratis y sin registro.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL" className={atkinson.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col antialiased">
        <a
          href="#contenido"
          className="sr-only z-50 rounded-lg bg-primario px-4 py-2 text-sobre-primario focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Saltar al contenido
        </a>
        <TopBar />
        <main id="contenido" className="flex w-full flex-1 flex-col">
          {children}
        </main>
      </body>
    </html>
  );
}
