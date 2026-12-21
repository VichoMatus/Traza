import type { Metadata } from "next";
import { SectionFallback } from "@/components/layout/SectionShell";

export const metadata: Metadata = { title: "Graficar" };

export default function Page() {
  return <SectionFallback title="Graficar" />;
}
