import type { InlineShortcutDefinitions, MathfieldElement, Selector } from "mathlive";
import { dropOpenFence, latexToSpanish } from "@/lib/math/latex";

/** Solo lo que un alumno escribe a propósito: el resto de las letras quedan como letras. */
const SHORTCUTS: InlineShortcutDefinitions = {
  ...Object.fromEntries(
    [
      "sen", "cos", "tan", "tg", "cot", "cotg", "sec", "csc", "cosec",
      "arcsen", "arccos", "arctan", "arctg", "senh", "cosh", "tanh",
      "ln", "log", "exp",
    ].map((name) => [name, `\\operatorname{${name}}`]),
  ),
  seno: "\\operatorname{sen}",
  coseno: "\\operatorname{cos}",
  tangente: "\\operatorname{tan}",
  sin: "\\operatorname{sen}",
  arcsin: "\\operatorname{arcsen}",
  sinh: "\\operatorname{senh}",
  raiz: "\\sqrt{#?}",
  raíz: "\\sqrt{#?}",
  sqrt: "\\sqrt{#?}",
  abs: "\\left|#?\\right|",
  pi: "\\pi",
  "*": "\\cdot",
  "×": "\\times",
  "÷": "\\div",
};
/** Estos atajos ya dibujan su propio borde, así que "raiz(x)" no necesita los paréntesis. */
const WRAPPERS = /(?:raiz|raíz|sqrt|abs)$/;
/** MathLive no baja solo del exponente de una función, como en sen²(x). */
const FUNCTION_POWER = /(?:se[nc]h?|sin|cosh?|tanh?|tg|cotg?|csc|ln|log)\^(\d|-1)$/;
/** Abren el modo LaTeX o el modo texto, o no sirven en una función. */
const BLOCKED_KEYS = "\\\"$#&~`'";
const ALLOWED_COMMANDS =
  /^(?:move(?!ToSubscript)|extend|delete|select|undo|redo|cutTo|copyTo|pasteFrom|scrollIntoView)/;
const ALLOWED_INSERTS = /^(?:\\frac|\\sqrt\{|\\pi|\^)/;

/** Carga MathLive una sola vez y solo en el navegador. */
export async function createMathfield(parent: HTMLElement, label: string): Promise<MathfieldElement> {
  const { MathfieldElement } = await import("mathlive");
  // Las fuentes son las de KaTeX, que ya vienen con el CSS de <Tex>.
  MathfieldElement.fontsDirectory = null;
  MathfieldElement.soundsDirectory = null;
  MathfieldElement.decimalSeparator = ",";
  MathfieldElement.locale = "es";

  const field = new MathfieldElement();
  field.setAttribute("aria-label", label);
  field.inputMode = "none";
  parent.replaceChildren(field);
  // Estas opciones solo existen con el campo ya en la página.
  field.mathVirtualKeyboardPolicy = "manual";
  field.popoverPolicy = "off";
  field.environmentPopoverPolicy = "off";
  field.smartMode = false;
  field.onScrollIntoView = () => {
    if (field.hasFocus()) field.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  field.menuItems = [];
  field.inlineShortcuts = SHORTCUTS;
  field.keybindings = field.keybindings.filter(({ command }) => {
    const [name, argument]: unknown[] = Array.isArray(command) ? command : [command];
    return name === "insert"
      ? typeof argument === "string" && ALLOWED_INSERTS.test(argument)
      : typeof name === "string" && ALLOWED_COMMANDS.test(name);
  });

  // El menú propio no se abre; el del navegador (pegar, copiar) sí.
  field.addEventListener(
    "contextmenu",
    (event) => (event.isTrusted ? event.stopPropagation() : event.preventDefault()),
    { capture: true },
  );
  // MathLive describe los cambios en inglés; MathField los lee en español.
  field.addEventListener("announce", (event) => event.preventDefault());
  // Lo pegado como texto, "sen(x)+x^10", se ve igual que lo escrito.
  field.addEventListener(
    "paste",
    (event) => {
      const text = event.clipboardData?.getData("text/plain").replaceAll("$", "").trim();
      event.preventDefault();
      event.stopPropagation();
      if (!text || text.length > 500) return;
      insert(field, latexToSpanish(text.includes("\\") ? text : text.replace(/([_^])(\d{2,})/g, "$1{$2}").replace(/(\d) (?=\d{3}(?!\d))/g, "$1")));
    },
    { capture: true },
  );
  followTyping(field);
  return field;
}

/** Lo último que se tecleó, para completar lo que MathLive no resuelve solo. */
interface Typing {
  /** Prepara el cursor antes de la tecla. Devuelve true si la tecla ya quedó resuelta. */
  before: (key: string) => boolean;
  reset: (text?: string) => void;
}
const typings = new WeakMap<MathfieldElement, Typing>();

/**
 * - "raiz(x)+1" sale de la raíz al cerrar el paréntesis, aunque el paréntesis no se dibuje.
 * - "x^10" junta los dos dígitos y "x^10+1" vuelve abajo (MathLive escribe x¹0).
 */
function followTyping(field: MathfieldElement) {
  let typed = "";
  /** Por cada raíz abierta, cuántos paréntesis de adentro siguen sin cerrar. */
  let open: number[] = [];
  const typing: Typing = {
    reset: (text = "") => {
      typed = text;
      open = [];
    },
    before: (key) => {
      const before = typed;
      typed = (typed + key).slice(-12);

      const power = /\^(-1|\d[\d.,]*)$/.exec(before)?.[1];
      const ofFunction = FUNCTION_POWER.test(before);
      if (power && power !== "-1") {
        const continues = /[\d.,]/.test(key);
        // Con un solo dígito MathLive ya bajó, salvo en funciones como sen².
        const alreadyOut = power.length === 1 && !ofFunction;
        // En x^3^2 el segundo exponente va sobre el 3.
        if ((continues || key === "^") && alreadyOut) run(field, "moveToPreviousChar");
        else if (!continues && key !== "^" && !alreadyOut) run(field, "moveAfterParent");
      } else if (power && ofFunction && key === "(") run(field, "moveAfterParent");

      // Tras x^3^2 queda un exponente abierto: "+1" va abajo.
      if (/\^\d\^\d$/.test(before) && !/[\d.,^]/.test(key)) run(field, "moveAfterParent");
      if (key === "(" && /log_\d+$/.test(before)) run(field, "moveAfterParent");

      const justOpened = WRAPPERS.test(before) && !field.selectionIsCollapsed;
      if (justOpened && key === " ") {
        typed = before;
        return true;
      }
      if (justOpened && key === "(") {
        open.push(0);
        return true;
      }
      const inner = open.at(-1);
      if (inner === undefined) return false;
      if (key === "(") open[open.length - 1] = inner + 1;
      else if (key === ")" && inner > 0) open[open.length - 1] = inner - 1;
      else if (key === ")") {
        open.pop();
        run(field, "moveAfterParent");
        return true;
      }
      return false;
    },
  };
  typings.set(field, typing);
  field.addEventListener("pointerdown", () => typing.reset());
  field.addEventListener("blur", () => typing.reset());
  // Teclados donde ^ es una tecla muerta.
  field.addEventListener("compositionend", (event) => typing.reset(event.data));
  field.addEventListener(
    "keydown",
    (event) => {
      const { key } = event;
      if (key === "Backspace" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        erase(field);
        return;
      }
      if (key.length > 1) {
        if (!["Shift", "AltGraph", "Dead"].includes(key)) typing.reset();
        return;
      }
      const shortcut = (event.ctrlKey || event.metaKey) && !event.getModifierState("AltGraph");
      if (BLOCKED_KEYS.includes(key) || (!shortcut && typing.before(key))) {
        event.preventDefault();
        event.stopPropagation();
      } else if (shortcut) typing.reset();
    },
    { capture: true },
  );
}

/** LaTeX del campo. MathLive a veces envuelve los nombres: \operatorname{\mathrm{sen}}. */
export const read = (field: MathfieldElement) =>
  field.getValue("latex").replace(/\\operatorname\{\\mathrm\{([a-z]+)\}\}/gi, "\\operatorname{$1}");

const run = (field: MathfieldElement, command: Selector) => field.executeCommand(command);

/** Lo que hacen las teclas en pantalla. */
export const press = (field: MathfieldElement, command: Selector) => {
  typings.get(field)?.reset();
  run(field, command);
};

/** Borra hacia atrás. Borrar el "(" de sen(x) saca también el ")", que MathLive deja suelto. */
export const erase = (field: MathfieldElement) => {
  press(field, "deleteBackward");
  const latex = read(field);
  const fixed = dropOpenFence(latex);
  if (fixed === latex) return;
  const { position } = field;
  field.setValue(fixed, { silenceNotifications: true });
  field.position = Math.max(0, position - 1);
  field.dispatchEvent(new Event("input"));
};

/** Inserta una plantilla: #0 es la selección, #@ lo que está antes del cursor, #? una casilla. */
export const insert = (field: MathfieldElement, latex: string, asTyped?: string) => {
  field.executeCommand(["insert", latex]);
  typings.get(field)?.reset(asTyped);
};

/** Como si se pulsara la tecla: así funcionan los paréntesis automáticos. */
export const type = (field: MathfieldElement, key: string) => {
  if (typings.get(field)?.before(key)) return;
  field.executeCommand(["typedText", key, { focus: false, feedback: false, simulateKeystroke: true }]);
};
