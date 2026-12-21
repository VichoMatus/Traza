"use client";

import { Button } from "@/components/ui/Button";

export default function ErrorPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-4 px-4 py-10">
      <h1 className="text-3xl font-extrabold">Algo falló al mostrar esta sección</h1>
      <p className="text-lg">Revisa tu conexión y vuelve a intentar. Si sigue igual, parte desde el ejemplo.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => window.location.reload()}>
          Volver a intentar
        </Button>
        <Button onClick={() => window.location.assign(window.location.pathname)}>
          Partir desde el ejemplo
        </Button>
      </div>
    </div>
  );
}
