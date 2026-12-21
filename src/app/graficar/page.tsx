import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionFallback } from "@/components/layout/SectionShell";
import { Plotter } from "@/components/plotter/Plotter";

export const metadata: Metadata = { title: "Graficar" };

export default function Page() {
  return (
    <Suspense fallback={<SectionFallback title="Graficar" />}>
      <Plotter />
    </Suspense>
  );
}
