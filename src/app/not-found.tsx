import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-4 px-4 py-10">
      <h1 className="text-3xl font-extrabold">No encontramos esta página</h1>
      <p className="text-lg">Puede que el link esté incompleto. Desde el inicio puedes llegar a todo.</p>
      <Link href="/" className={buttonClass("primary")}>
        Ir al inicio
      </Link>
    </div>
  );
}
