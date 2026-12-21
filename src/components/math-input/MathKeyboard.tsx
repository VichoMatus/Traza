"use client";

import type { MathfieldElement } from "mathlive";
import { useState, type ReactNode, type Ref } from "react";
import { Tex } from "@/components/ui/Tex";
import { cx } from "@/components/ui/cx";
import { erase, insert, press, type } from "./mathlive";

interface Key {
  name: string;
  label: ReactNode;
  press: (field: MathfieldElement) => void;
}

const char = (key: string, name = key, label: ReactNode = key): Key => ({
  name,
  label,
  press: (field) => type(field, key),
});
const letter = (key: string): Key => char(key, key, <Tex>{key}</Tex>);
const template = (name: string, label: string, latex: string, asTyped?: string): Key => ({
  name,
  label: <Tex>{label}</Tex>,
  press: (field) => insert(field, latex, asTyped),
});
const fn = (label: string, name: string): Key => ({
  name,
  label,
  press: (field) => insert(field, `\\operatorname{${label}}\\left(#0\\right)`),
});

const PI = template("pi", "\\pi", "\\pi");

const numberKeys = (hasY: boolean): Key[] => [
  char("7"), char("8"), char("9"),
  template("dividido por", "\\div", "\\div"),
  letter("x"),
  hasY ? letter("y") : PI,
  char("4"), char("5"), char("6"),
  template("por", "\\times", "\\cdot"),
  char("(", "abrir paréntesis"),
  char(")", "cerrar paréntesis"),
  char("1"), char("2"), char("3"),
  char("-", "menos", "−"),
  template("al cuadrado", "x^2", "#@^{2}"),
  template("elevado a", "x^n", "#@^{#?}", "^"),
  char("0"),
  char(",", "coma decimal"),
  template("fracción", "\\frac{\\square}{\\square}", "\\frac{#@}{#?}"),
  char("+", "más"),
  template("raíz cuadrada", "\\sqrt{x}", "\\sqrt{#0}", "raiz"),
  template("valor absoluto", "|x|", "\\left|#0\\right|", "abs"),
];

const FUNCTION_KEYS: Key[] = [
  fn("sen", "seno"), fn("cos", "coseno"), fn("tan", "tangente"),
  fn("ln", "logaritmo natural"), fn("log", "logaritmo"), letter("e"),
  PI, letter("a"), letter("b"),
  letter("x"), char("(", "abrir paréntesis"), char(")", "cerrar paréntesis"),
];

/** Para ecuaciones como x² + y² + z² = r². */
const EQUATION_KEYS: Key[] = [letter("z"), char("=", "igual"), letter("r")];

const EDIT_KEYS: Key[] = [
  { name: "mover a la izquierda", label: <Icon d="M15 5l-7 7 7 7" />, press: (f) => press(f, "moveToPreviousChar") },
  { name: "mover a la derecha", label: <Icon d="M9 5l7 7-7 7" />, press: (f) => press(f, "moveToNextChar") },
  { name: "borrar", label: <Icon d="M9 5h12v14H9l-7-7zM12 9l6 6M18 9l-6 6" />, press: erase },
];

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const KEY =
  "flex min-w-0 touch-manipulation items-center justify-center rounded-md border text-lg select-none active:bg-primario active:text-sobre-primario";
const PLAIN = "border-linea bg-hoja hover:bg-primario-suave";
const ACTION = "border-control bg-primario-suave font-semibold";

export function MathKeyboard({
  id,
  ref,
  field,
  hasY,
  hasZ,
  onDone,
}: {
  id: string;
  ref: Ref<HTMLDivElement>;
  field: MathfieldElement;
  hasY: boolean;
  hasZ: boolean;
  onDone: () => void;
}) {
  const [functions, setFunctions] = useState(false);
  const button = (key: Key, className: string) => (
    <button
      key={key.name}
      type="button"
      aria-label={key.name}
      className={cx(KEY, className)}
      onClick={() => key.press(field)}
    >
      {key.label}
    </button>
  );
  return (
    <div
      id={id}
      ref={ref}
      role="group"
      aria-label="Teclado matemático"
      // Sin esto, pulsar una tecla le quitaría el foco al campo.
      onMouseDown={(event) => event.preventDefault()}
      className="z-40 border-linea bg-fondo p-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:max-h-dvh max-md:overflow-y-auto max-md:border-t max-md:pb-[max(0.5rem,env(safe-area-inset-bottom))] md:mt-2 md:rounded-lg md:border"
    >
      <div
        className={cx(
          "grid auto-rows-[2.75rem] gap-1",
          functions ? "grid-cols-3" : "grid-cols-6",
        )}
      >
        {(functions ? [...FUNCTION_KEYS, ...(hasZ ? EQUATION_KEYS : [])] : numberKeys(hasY)).map((key) => button(key, PLAIN))}
      </div>
      <div className="mt-1 grid auto-rows-[2.75rem] grid-cols-[auto_1fr_1fr_1fr_auto] gap-1">
        <button
          type="button"
          className={cx(KEY, ACTION, "w-23 text-base")}
          onClick={() => setFunctions(!functions)}
        >
          {functions ? "123" : "Funciones"}
        </button>
        {EDIT_KEYS.map((key) => button(key, ACTION))}
        <button
          type="button"
          className={cx(KEY, "border-primario bg-primario px-2 text-base font-semibold text-sobre-primario")}
          onClick={onDone}
        >
          Listo
        </button>
      </div>
    </div>
  );
}
