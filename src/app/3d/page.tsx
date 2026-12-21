import type { Metadata } from "next";
import { Suspense } from "react";
import { Section3D } from "@/components/graph3d/Section3D";
import { SectionFallback } from "@/components/layout/SectionShell";

export const metadata: Metadata = { title: "Gráficos 3D" };

export default function Page() {
  return (
    <Suspense fallback={<SectionFallback title="Gráficos 3D" />}>
      <Section3D />
    </Suspense>
  );
}
