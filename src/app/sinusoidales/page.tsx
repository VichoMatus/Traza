import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionFallback } from "@/components/layout/SectionShell";
import { Sinusoidal } from "@/components/sinusoidal/Sinusoidal";

export const metadata: Metadata = { title: "Funciones sinusoidales" };

export default function Page() {
  return (
    <Suspense fallback={<SectionFallback title="Funciones sinusoidales" />}>
      <Sinusoidal />
    </Suspense>
  );
}
