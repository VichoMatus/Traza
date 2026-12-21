"use client";

import type { MathfieldElement } from "mathlive";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Tex } from "@/components/ui/Tex";
import { latexToSpanish, latexToSpeech } from "@/lib/math/latex";
import { MathKeyboard } from "./MathKeyboard";
import { createMathfield, read } from "./mathlive";

export interface MathFieldProps {
  /** LaTeX. */
  value: string;
  onChange: (latex: string) => void;
  /** Nombre para lectores de pantalla, por ejemplo "Función f". */
  label: string;
  /** Mensaje de error ya en español, o null. */
  error?: string | null;
  /** Texto fijo antes del campo, por ejemplo "f(x) =". */
  prefix?: string;
  /** Letras que ofrece el teclado en pantalla. */
  variables?: readonly ("x" | "y" | "z")[];
  /** Enfoca el campo al aparecer (y abre el teclado en pantallas táctiles). */
  autoFocus?: boolean;
}

const PAUSE = 700;
/** Debe coincidir con los estilos max-md de MathKeyboard. */
const DOCKED = "(max-width: 47.99rem)";

/** Solo un teclado abierto a la vez en toda la página. */
let closeOther: (() => void) | null = null;

export function MathField({ value, onChange, label, error = null, prefix, variables, autoFocus = false }: MathFieldProps) {
  const id = useId();
  const host = useRef<HTMLDivElement>(null);
  const entry = useRef<HTMLDivElement>(null);
  const keyboard = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  /** Último valor que ya está en el campo: evita reescribirlo mientras se teclea. */
  const current = useRef<string | null>(null);
  const [field, setField] = useState<MathfieldElement | null>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [shownError, setShownError] = useState<string | null>(null);
  const [speech, setSpeech] = useState("");

  const emit = useEffectEvent((latex: string) => {
    if (latex === current.current) return;
    current.current = latex;
    onChange(latex);
  });
  const create = useEffectEvent((parent: HTMLElement) => createMathfield(parent, label));

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    let created: MathfieldElement | null = null;
    let cancelled = false;
    create(parent).then(
      (element) => {
        if (cancelled) return element.remove();
        created = element;
        element.className = FIELD_CLASS;
        element.addEventListener("input", () => emit(read(element)));
        setField(element);
      },
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
      created?.remove();
      current.current = null;
      setField(null);
    };
  }, []);

  useLayoutEffect(() => {
    if (!field || value === current.current) return;
    current.current = value;
    field.setValue(latexToSpanish(value), { silenceNotifications: true });
  }, [field, value]);

  useEffect(() => {
    if (!field || !autoFocus) return;
    const frame = requestAnimationFrame(() => {
      field.focus();
      entry.current?.scrollIntoView({ block: "nearest" });
      if (matchMedia("(pointer: coarse)").matches) setOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [field, autoFocus]);

  // El error espera una pausa al teclear, pero se va apenas se corrige.
  if (!error && shownError) setShownError(null);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setShownError(error), PAUSE);
    return () => clearTimeout(timer);
  }, [error, value]);

  const errorId = `${id}-error`;
  useEffect(() => {
    if (!field) return;
    field.setAttribute("aria-label", label);
    // El foco real está dentro del componente, donde los id de afuera no se ven.
    const sink = field.shadowRoot?.querySelector("[part=keyboard-sink]");
    for (const target of sink ? [field, sink] : [field]) {
      target.setAttribute("aria-invalid", String(shownError !== null));
      if (shownError) target.setAttribute("aria-description", shownError);
      else target.removeAttribute("aria-description");
    }
    if (shownError) field.setAttribute("aria-describedby", errorId);
    else field.removeAttribute("aria-describedby");
  }, [field, label, shownError, errorId]);

  // Lee en español lo escrito, solo mientras se edita.
  useEffect(() => {
    if (!field) return;
    const timer = setTimeout(() => {
      if (field.hasFocus()) setSpeech(latexToSpeech(value));
    }, PAUSE);
    return () => clearTimeout(timer);
  }, [field, value]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    closeOther?.();
    closeOther = close;
    return () => {
      if (closeOther === close) closeOther = null;
    };
  }, [open]);

  // Con el teclado fijo abajo, el campo y su error tienen que quedar a la vista.
  useEffect(() => {
    const panel = keyboard.current;
    const visible = entry.current;
    if (!open || !panel || !visible || !matchMedia(DOCKED).matches) return;
    const { body } = document;
    body.style.paddingBottom = `${panel.offsetHeight}px`;
    body.dataset.teclado = "";
    const rect = visible.getBoundingClientRect();
    const limit = panel.getBoundingClientRect().top - 12;
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + 4);
    if (rect.bottom > limit || !visible.contains(top)) window.scrollBy({ top: rect.bottom - limit });
    return () => {
      body.style.paddingBottom = "";
      delete body.dataset.teclado;
    };
  }, [open, shownError]);

  const finish = () => {
    const usedKeyboard = keyboard.current?.contains(document.activeElement);
    setOpen(false);
    if (usedKeyboard) toggle.current?.focus();
    else field?.blur();
  };

  return (
    <div
      className="min-w-0"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
        if (keyboard.current?.contains(event.target as Node)) toggle.current?.focus();
      }}
      onBlur={(event) => {
        // En celular, tocar otra parte de la página guarda el teclado, como el nativo.
        const next = event.relatedTarget;
        if (!event.currentTarget.contains(next) && matchMedia("(pointer: coarse)").matches) {
          setOpen(false);
        }
      }}
    >
      <div ref={entry} className="scroll-mt-[50dvh] scroll-mb-20 lg:scroll-mt-4">
        <div
          className={`flex min-h-13 items-center rounded-lg border bg-hoja pl-3 has-[math-field:focus]:outline-3 has-[math-field:focus]:outline-offset-1 has-[math-field:focus]:outline-primario ${
            shownError ? "border-error" : "border-control"
          }`}
        >
          {prefix && (
            <span className="shrink-0 pr-1.5 text-lg whitespace-nowrap text-suave" aria-hidden>
              {prefix}
            </span>
          )}
          <div className="min-w-0 flex-1 text-xl">
            <div
              ref={host}
              hidden={!field}
              // Al terminar el toque: si se abriera antes, el dedo caería sobre una tecla.
              onClickCapture={(event) => {
                if ((event.nativeEvent as PointerEvent).pointerType === "touch") setOpen(true);
              }}
            />
            {!field && (
              <div className="overflow-hidden px-1 text-[1.03rem] whitespace-nowrap">
                <Tex>{latexToSpanish(value).replace(/\\placeholder\{[^{}]*\}/g, "\\square ")}</Tex>
              </div>
            )}
          </div>
          <button
            ref={toggle}
            type="button"
            disabled={!field}
            aria-expanded={open}
            aria-controls={open ? `${id}-teclado` : undefined}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              if (open) return finish();
              setOpen(true);
              // detail es 0 cuando el botón se activa con el teclado físico.
              if (event.detail > 0) field?.focus();
            }}
            className="ml-1 min-h-11 shrink-0 self-stretch rounded-r-lg border-l border-linea px-2.5 text-base font-semibold hover:bg-primario-suave aria-expanded:bg-primario-suave"
          >
            Teclado
          </button>
        </div>
        <p id={errorId} aria-live="polite" className="text-error">
          {shownError && (
            <span className="mt-1.5 flex items-start gap-1.5">
              <svg viewBox="0 0 20 20" className="mt-0.5 size-5 shrink-0" aria-hidden>
                <circle cx="10" cy="10" r="9" fill="currentColor" />
                <path d="M10 5v6M10 14v.5" stroke="var(--hoja)" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              <span>{shownError}</span>
            </span>
          )}
        </p>
      </div>
      {failed && (
        <div role="alert" className="mt-1.5 flex flex-wrap items-center gap-2">
          <p>No se pudo cargar el campo para escribir. Revisa tu conexión.</p>
          <Button onClick={() => window.location.reload()}>Volver a intentar</Button>
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {speech}
      </span>
      {open && field && (
        <MathKeyboard
          id={`${id}-teclado`}
          ref={keyboard}
          field={field}
          hasY={variables?.includes("y") ?? false}
          hasZ={variables?.includes("z") ?? false}
          onDone={finish}
        />
      )}
    </div>
  );
}

/** Colores de la app dentro de MathLive, y sin sus botones. */
const FIELD_CLASS = [
  "block w-full border-0 bg-transparent text-tinta outline-none",
  "[--caret-color:var(--primario)] [--selection-color:var(--tinta)]",
  "[--selection-background-color:var(--primario-suave)]",
  "[--contains-highlight-color:var(--primario)] [--contains-highlight-background-color:transparent]",
  "[--smart-fence-color:var(--tinta)] [--smart-fence-opacity:0.6]",
  "[&::part(container)]:min-h-12 [&::part(container)]:touch-pan-y [&::part(container)]:[--\\_placeholder-color:var(--primario)]",
  "[&::part(menu-toggle)]:hidden [&::part(virtual-keyboard-toggle)]:hidden",
].join(" ");
