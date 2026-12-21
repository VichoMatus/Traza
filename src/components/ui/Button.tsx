import type { ComponentProps } from "react";
import { cx } from "./cx";

const VARIANTS = {
  primary: "bg-primario text-sobre-primario border-primario hover:opacity-90",
  secondary: "bg-hoja text-tinta border-control hover:bg-primario-suave",
  quiet: "bg-transparent text-tinta border-transparent hover:bg-primario-suave",
} as const;

export const buttonClass = (variant: keyof typeof VARIANTS = "secondary", className?: string) =>
  cx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-base font-semibold disabled:opacity-45",
    VARIANTS[variant],
    className,
  );

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof VARIANTS }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
