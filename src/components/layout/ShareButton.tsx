"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";

export function ShareButton({ getUrl }: { getUrl: () => string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    const link = getUrl();
    setUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <>
      <Button variant="primary" onClick={copy}>
        {status === "copied" ? "Link copiado" : "Compartir"}
      </Button>
      <span role="status" className="sr-only">
        {status === "copied" && "Link copiado. Ya lo puedes pegar donde quieras."}
      </span>
      {status === "manual" && (
        <label className="w-full">
          No pudimos copiarlo solos. Copia este link:
          <input
            readOnly
            autoFocus
            value={url}
            onFocus={(event) => event.target.select()}
            className="mt-1 min-h-11 w-full rounded-lg border border-control bg-hoja px-3"
          />
        </label>
      )}
    </>
  );
}
