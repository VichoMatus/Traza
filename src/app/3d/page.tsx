import type { Metadata } from "next";
import { SectionFallback } from "@/components/layout/SectionShell";

export const metadata: Metadata = { title: "Gráficos 3D" };

export default function Page() {
  return <SectionFallback title="Gráficos 3D" />;
}
