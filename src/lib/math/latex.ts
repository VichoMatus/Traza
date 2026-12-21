import { MathInputError, messages } from "./errors";

/**
 * Traduce lo que escribe el alumno (LaTeX de MathLive o texto simple) a una expresión
 * de math.js con paréntesis y multiplicaciones explícitas.
 */
type Token =
  | { type: "number"; value: string }
  | { type: "letter"; value: string }
  | { type: "fn"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "=" }
  | { type: "open" | "close"; value: string }
  | { type: "bar"; side: "left" | "right" | "any" }
  | { type: "frac" | "sqrt" | "rootSign" | "sup" | "sub" | "empty" | "openBracket" | "closeBracket" };

/** Nombre escrito -> función de math.js. */
export const FUNCTION_NAMES: Readonly<Record<string, string>> = {
  // "asen" no está: en "a sen(x)" pegado, la a es un parámetro.
  sen: "sin", seno: "sin", sin: "sin", cos: "cos", coseno: "cos",
  tan: "tan", tangente: "tan", tg: "tan",
  cot: "cot", cotg: "cot", sec: "sec", csc: "csc", cosec: "csc",
  arcsen: "asin", arcsin: "asin",
  arccos: "acos", arctan: "atan", arctg: "atan",
  senh: "sinh", sinh: "sinh", cosh: "cosh", tanh: "tanh",
  ln: "log", log: "log10", exp: "exp", abs: "abs", sqrt: "sqrt", raiz: "sqrt",
};
export const INVERSE: Readonly<Record<string, string>> = {
  sin: "asin", cos: "acos", tan: "atan", cot: "acot", sec: "asec", csc: "acsc",
  sinh: "asinh", cosh: "acosh", tanh: "atanh",
};
/** Largo máximo de una función: más larga, el gráfico se pondría lento. */
export const MAX_SOURCE = 500;
const NAMES_BY_LENGTH = Object.keys(FUNCTION_NAMES).sort((a, b) => b.length - a.length);
const GREEK = ["alpha", "beta", "theta", "omega", "phi", "lambda"];
const SPACES = /^(?:\s|~|\\[,;:!> ]|\\q?quad(?![a-zA-Z])|\\displaystyle(?![a-zA-Z])|\\limits(?![a-zA-Z]))+/;
const COMMAND_OPS: Readonly<Record<string, "*" | "/">> = {
  cdot: "*", times: "*", ast: "*", div: "/",
};
const SYMBOL_OPS: Readonly<Record<string, "+" | "-" | "*" | "/" | "=">> = {
  "+": "+", "-": "-", "−": "-", "*": "*", "·": "*", "×": "*", "/": "/", "÷": "/", "=": "=",
};

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let rest = source.normalize("NFC").replace(/ñ/g, "n").replace(/í/g, "i");
  const eat = (pattern: RegExp) => {
    const match = pattern.exec(rest);
    if (match) rest = rest.slice(match[0].length);
    return match;
  };

  while (rest) {
    if (eat(SPACES)) continue;
    // Decimales con coma o punto: 2,5  2{,}5  2.5
    const number = eat(/^(?:\d+(?:(?:\{,\}|[.,])\d+)?|(?:\{,\}|[.,])\d+)/);
    if (number) {
      tokens.push({ type: "number", value: number[0].replace("{,}", ".").replace(",", ".") });
      continue;
    }
    if (eat(/^\\(?:placeholder|square)(?![a-zA-Z])(?:\[[^\]]*\])?(?:\{[^{}]*\})?/)) {
      tokens.push({ type: "empty" });
      continue;
    }
    const delimiter = eat(/^\\m?(left|right)(?![a-zA-Z])\s*(\\[a-zA-Z]+|\\[{}|]|.)/);
    if (delimiter) {
      const side = delimiter[1] === "left" ? "left" : "right";
      const mark = delimiter[2] ?? "";
      if (/^(?:\||\\vert|\\lvert|\\rvert|\\mid|\\\|)$/.test(mark)) tokens.push({ type: "bar", side });
      else if (mark === "." && side === "right") throw new MathInputError(messages.missingClose);
      else if (mark === ".") throw new MathInputError(messages.extraClose);
      else tokens.push({ type: side === "left" ? "open" : "close", value: "(" });
      continue;
    }
    const named = eat(/^\\(?:operatorname\*?|mathrm|text|mathit|mathop)\s*\{\s*([a-zA-Z]+)\s*\}/);
    if (named) {
      const name = named[1] ?? "";
      const fn = FUNCTION_NAMES[name.toLowerCase()];
      if (fn) tokens.push({ type: "fn", value: fn });
      else if (name.length === 1) tokens.push({ type: "letter", value: name });
      else throw new MathInputError(messages.unknownFunction(name, closest(name)));
      continue;
    }
    const command = eat(/^\\([a-zA-Z]+)/);
    if (command) {
      tokens.push(commandToken(command[1] ?? ""));
      continue;
    }
    const letters = /^[a-zA-Z]+/.exec(rest)?.[0];
    if (letters) {
      rest = rest.slice(letters.length);
      tokens.push(...splitLetters(letters, /^\s*(?:\\m?left\s*)?\(/.test(rest)));
      continue;
    }
    const char = [...rest][0] ?? "";
    rest = rest.slice(char.length);
    const op = SYMBOL_OPS[char];
    if (op) tokens.push({ type: "op", value: op });
    else if (char === "(" || char === "{") tokens.push({ type: "open", value: char });
    else if (char === ")" || char === "}") tokens.push({ type: "close", value: char === ")" ? "(" : "{" });
    else if (char === "[") tokens.push({ type: "openBracket" });
    else if (char === "]") tokens.push({ type: "closeBracket" });
    else if (char === "|") tokens.push({ type: "bar", side: "any" });
    else if (char === "^") tokens.push({ type: "sup" });
    else if (char === "_") tokens.push({ type: "sub" });
    else if (char === "²") tokens.push({ type: "sup" }, { type: "number", value: "2" });
    else if (char === "³") tokens.push({ type: "sup" }, { type: "number", value: "3" });
    else if (char === "π") tokens.push({ type: "letter", value: "pi" });
    else if (char === "√") tokens.push({ type: "rootSign" });
    else throw new MathInputError(messages.unknownSymbol(char));
  }
  return tokens;
}

function commandToken(name: string): Token {
  const op = COMMAND_OPS[name];
  if (op) return { type: "op", value: op };
  if (/^[dt]?frac$/.test(name)) return { type: "frac" };
  if (name === "sqrt") return { type: "sqrt" };
  if (name === "pi" || GREEK.includes(name)) return { type: "letter", value: name };
  if (name === "varphi") return { type: "letter", value: "phi" };
  if (name === "exponentialE") return { type: "letter", value: "e" };
  if (name === "lvert") return { type: "bar", side: "left" };
  if (name === "rvert") return { type: "bar", side: "right" };
  if (name === "vert" || name === "mid") return { type: "bar", side: "any" };
  if (name === "lbrace") return { type: "open", value: "(" };
  if (name === "rbrace") return { type: "close", value: "(" };
  const fn = FUNCTION_NAMES[name];
  if (fn) return { type: "fn", value: fn };
  throw new MathInputError(messages.unknownSymbol(name));
}

/** "2xsen" llega como letras pegadas: reconoce funciones conocidas; el resto son letras sueltas. */
function splitLetters(letters: string, beforeParenthesis: boolean): Token[] {
  const tokens: Token[] = [];
  let loose = "";
  for (let i = 0; i < letters.length; ) {
    const rest = letters.slice(i).toLowerCase();
    const name = NAMES_BY_LENGTH.find((candidate) => rest.startsWith(candidate));
    const constant = rest.startsWith("pi") ? "pi" : null;
    if (name) {
      tokens.push({ type: "fn", value: FUNCTION_NAMES[name] ?? name });
      i += name.length;
      loose = "";
    } else if (constant) {
      tokens.push({ type: "letter", value: constant });
      i += constant.length;
      loose = "";
    } else {
      const letter = letters[i] ?? "";
      tokens.push({ type: "letter", value: letter });
      loose += letter;
      i++;
    }
  }
  // Con x o y lo más probable es un producto, como abx(x+1).
  if (beforeParenthesis && loose.length >= 3 && !/[xy]/.test(loose)) {
    throw new MathInputError(messages.unknownFunction(loose, closest(loose)));
  }
  return tokens;
}

/** Función conocida más parecida (distancia de edición ≤ 2). */
function closest(name: string): string | null {
  const suggestions = ["sen", "cos", "tan", "ln", "log", "exp", "abs", "raiz", "arcsen", "arccos", "arctan"];
  let best: string | null = null;
  let bestDistance = 3;
  for (const candidate of suggestions) {
    const distance = editDistance(name.toLowerCase(), candidate);
    if (distance < bestDistance && distance < candidate.length) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(
        Math.min(
          (row[j] ?? 0) + 1,
          (next[j - 1] ?? 0) + 1,
          (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
        ),
      );
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

class Parser {
  private position = 0;
  private depth = 0;
  private insideBars = false;

  constructor(private readonly tokens: Token[]) {}

  parse(): string {
    if (this.tokens.length === 0) throw new MathInputError(messages.empty);
    const result = this.sum();
    const next = this.peek();
    if (next?.type === "close") throw new MathInputError(messages.extraClose);
    if (next?.type === "op" && next.value === "=") throw new MathInputError(messages.equals);
    if (next) throw new MathInputError(messages.incomplete);
    return result;
  }

  private peek(): Token | undefined {
    return this.tokens[this.position];
  }

  private takeOp(...values: string[]): string | null {
    const token = this.peek();
    if (token?.type !== "op" || !values.includes(token.value)) return null;
    this.position++;
    return token.value;
  }

  private sum(): string {
    let left = this.product();
    for (let op = this.takeOp("+", "-"); op; op = this.takeOp("+", "-")) {
      left = `(${left} ${op} ${this.product(op)})`;
    }
    return left;
  }

  private product(after?: string): string {
    let left = this.signed(after);
    for (;;) {
      const op = this.takeOp("*", "/");
      if (op) left = `(${left} ${op} ${this.signed(op)})`;
      else if (this.startsFactor()) left = `(${left} * ${this.power()})`;
      else return left;
    }
  }

  private signed(after?: string): string {
    if (this.takeOp("-")) return `(-${this.signed("-")})`;
    if (this.takeOp("+")) return this.signed("+");
    return this.power(after);
  }

  private startsFactor(): boolean {
    const token = this.peek();
    if (!token) return false;
    if (token.type === "bar") {
      return token.side === "left" || (token.side === "any" && !this.insideBars);
    }
    return ["number", "letter", "fn", "open", "frac", "sqrt", "rootSign", "empty"].includes(token.type);
  }

  private power(after?: string): string {
    let base = this.primary(after);
    while (this.peek()?.type === "sup") {
      this.position++;
      base = powerOf(base, this.argument(messages.emptyPower));
    }
    if (this.peek()?.type === "sub") throw new MathInputError(messages.subscript);
    return base;
  }

  /** Grupo {…} o un solo símbolo, como en x^2 o \frac12. */
  private argument(emptyMessage: string): string {
    const token = this.peek();
    if (!token || token.type === "empty") throw new MathInputError(emptyMessage);
    if (token.type === "open") return this.group(emptyMessage);
    if (token.type === "number" && token.value.length > 1 && !token.value.includes(".")) {
      // En LaTeX, \frac12 usa un dígito a la vez.
      this.tokens[this.position] = { type: "number", value: token.value.slice(1) };
      return token.value.slice(0, 1);
    }
    if (token.type === "op" && token.value === "-") {
      this.position++;
      return `(-${this.primary("-")})`;
    }
    return this.primary();
  }

  private group(emptyMessage: string): string {
    const open = this.peek();
    if (open?.type !== "open") throw new MathInputError(messages.incomplete);
    this.position++;
    if (this.depth > 60) throw new MathInputError(messages.tooLong);
    const outerBars = this.insideBars;
    this.insideBars = false;
    this.depth++;
    if (this.peek()?.type === "close" || this.peek()?.type === "empty") {
      throw new MathInputError(emptyMessage);
    }
    const inner = this.sum();
    const close = this.peek();
    if (close?.type === "op" && close.value === "=") throw new MathInputError(messages.equals);
    if (close?.type !== "close" || close.value !== open.value) {
      throw new MathInputError(
        close?.type === "close" && open.value === "{" ? messages.extraClose : messages.missingClose,
      );
    }
    this.position++;
    this.depth--;
    this.insideBars = outerBars;
    return inner;
  }

  private bars(): string {
    this.position++;
    const outerBars = this.insideBars;
    this.insideBars = true;
    const inner = this.sum();
    const close = this.peek();
    if (close?.type !== "bar" || close.side === "left") {
      throw new MathInputError(messages.missingBar);
    }
    this.position++;
    this.insideBars = outerBars;
    return `abs(${inner})`;
  }

  private primary(after?: string): string {
    const token = this.peek();
    if (!token) throw new MathInputError(after ? messages.missingAfter(after) : messages.incomplete);
    switch (token.type) {
      case "number":
      case "letter":
        this.position++;
        return token.value;
      case "open":
        return this.group(messages.emptyParentheses);
      case "bar":
        if (token.side === "right") {
          throw new MathInputError(after ? messages.missingAfter(after) : messages.emptyBars);
        }
        return this.bars();
      case "frac": {
        this.position++;
        const top = this.argument(messages.emptyFraction);
        return `(${top} / ${this.argument(messages.emptyFraction)})`;
      }
      case "sqrt":
        return this.root();
      case "rootSign":
        this.position++;
        return `sqrt(${this.primary()})`;
      case "fn":
        return this.functionCall(token.value);
      case "empty":
        throw new MathInputError(messages.emptyBox);
      case "close":
        throw new MathInputError(
          after
            ? messages.missingAfter(after)
            : this.depth === 0
              ? messages.extraClose
              : messages.incomplete,
        );
      case "op":
        throw new MathInputError(
          token.value === "="
            ? messages.equals
            : after
              ? messages.missingBetween(after, token.value)
              : messages.missingBefore(token.value),
        );
      case "sup":
        throw new MathInputError(messages.missingBase);
      default:
        throw new MathInputError(messages.incomplete);
    }
  }

  private root(): string {
    this.position++;
    let index: string | null = null;
    if (this.peek()?.type === "openBracket") {
      this.position++;
      index = this.sum();
      if (this.peek()?.type !== "closeBracket") throw new MathInputError(messages.incomplete);
      this.position++;
    }
    const inside = this.argument(messages.emptyRoot);
    return index === null || index === "2" ? `sqrt(${inside})` : `nthRoot(${inside}, ${index})`;
  }

  private functionCall(fn: string): string {
    this.position++;
    let name = fn;
    let power: string | null = null;
    let base: string | null = null;
    if (this.peek()?.type === "sub") {
      if (fn !== "log10") throw new MathInputError(messages.subscript);
      this.position++;
      base = this.argument(messages.emptyBox);
    }
    if (this.peek()?.type === "sup") {
      this.position++;
      power = this.argument(messages.emptyPower);
      const inverse = INVERSE[fn];
      if (power === "(-1)" && !inverse) {
        throw new MathInputError(messages.noInverse(displayName(fn)));
      }
      if (power === "(-1)" && inverse) {
        name = inverse;
        power = null;
      }
    }
    const [digits, following] = [this.peek(), this.tokens[this.position + 1]];
    if (fn === "log10" && !base && digits?.type === "number" && digits.value === "10" && following?.type === "open") {
      this.position++; // log10(x): el 10 es la base.
    }
    const inside = this.functionArgument(fn);
    const call = base === null ? `${name}(${inside})` : `(log(${inside}) / log(${base}))`;
    return power === null ? call : powerOf(call, power);
  }

  /** sen(x) usa el paréntesis; "sen 2x" toma todo hasta el próximo signo o función. */
  private functionArgument(fn: string): string {
    const missing = messages.missingArgument(displayName(fn));
    const first = this.peek();
    if (!first || first.type === "close") throw new MathInputError(missing);
    if (first.type === "open") return this.group(missing);
    if (first.type === "op") {
      if (first.value === "-") {
        this.position++;
        return `(-${this.functionArgument(fn)})`;
      }
      throw new MathInputError(missing);
    }
    let argument = this.power();
    // sen2(x+1) es sen(2(x+1)).
    if (first.type === "number" && argument === first.value && this.peek()?.type === "open") {
      argument = `(${argument} * ${this.power()})`;
    }
    while (this.startsFactor()) {
      const next = this.peek();
      if (next?.type === "fn" || next?.type === "open" || next?.type === "bar") break;
      argument = `(${argument} * ${this.power()})`;
    }
    return argument;
  }
}

/** x^(1/3) existe también para x negativo, igual que la raíz cúbica. */
function powerOf(base: string, exponent: string): string {
  const match = /^\((-)?\(?(-)?(\d+)\)? \/ (\d+)\)+$/.exec(exponent);
  if (match) {
    const [top, bottom] = [Number(match[3]), Number(match[4])];
    const divisor = gcd(top, bottom);
    const root = bottom / divisor;
    const sign = Boolean(match[1]) !== Boolean(match[2]) ? "-" : "";
    if (root > 1 && root % 2 === 1) return `(nthRoot(${base}, ${root}) ^ (${sign}${top / divisor}))`;
  }
  return `(${base} ^ ${exponent})`;
}

const gcd = (a: number, b: number): number => (b === 0 ? Math.max(1, a) : gcd(b, a % b));

export function displayName(fn: string): string {
  const names: Record<string, string> = {
    sin: "sen", log: "ln", log10: "log", asin: "arcsen", acos: "arccos", atan: "arctan",
    sinh: "senh",
  };
  return names[fn] ?? fn;
}

export function latexToExpression(source: string): string {
  if (source.length > MAX_SOURCE) throw new MathInputError(messages.tooLong);
  const equal = source.indexOf("=");
  if (equal >= 0 && !source.slice(equal + 1).trim()) throw new MathInputError(messages.emptySide);
  // "y = ...", "f(x) = ..." y "z = ..." se aceptan: solo importa el lado derecho.
  const body = source.replace(
    /^\s*(?:[yz]|[a-zA-Z]\s*(?:\\m?left)?\(\s*x\s*(?:,\s*y\s*)?(?:\\m?right)?\))\s*=/,
    "",
  );
  const tokens = tokenize(body);
  try {
    return new Parser([...tokens]).parse();
  } catch (error) {
    // En ||x|-1| no se sabe qué barra abre y cuál cierra: se prueba decidiéndolo por el contexto.
    if (!tokens.some(({ type }) => type === "bar")) throw error;
    try {
      const anySide = tokens.map((token) => (token.type === "bar" ? { ...token, side: "any" as const } : token));
      return new Parser(anySide).parse();
    } catch {
      throw error;
    }
  }
}

/** Muestra "sen" en vez de "sin", y las funciones escritas como texto simple con su letra derecha. */
export function latexToSpanish(source: string): string {
  return source
    .replace(/\\(arc)?sin(h?)(?![a-zA-Z])/g, "\\operatorname{$1sen$2}")
    .replace(PLAIN_FUNCTIONS, "\\operatorname{$&}");
}
const PLAIN_FUNCTIONS =
  /(?<![\\a-zA-Z]|\\(?:operatorname|mathrm|text)\{)(?:arc(?:sen|cos|tan)|senh?|cosh?|tanh?|ln|log|exp)(?![a-zA-Z])/g;

/** Lectura aproximada en español para lectores de pantalla. */
export function latexToSpeech(source: string): string {
  let text = source.replace(/\\operatorname\{([a-z]+)\}/gi, " $1 ").replace(/\{,\}/g, ",");
  const steps: [RegExp, string][] = [
    [/\\placeholder\{\}/g, " casilla vacía "],
    [/\\left\|([^|]*)\\right\|/g, " valor absoluto de $1, "],
    [/\\left|\\right\.?/g, ""],
    [/\\d?frac(\w)(\w)/g, " $1 sobre $2 "],
    [/\^2(?!\d)|\^\{2\}/g, " al cuadrado "],
    [/\^(\w)/g, " elevado a $1 "],
  ];
  for (const [pattern, spoken] of steps) text = text.replace(pattern, spoken);
  // De adentro hacia afuera, hasta que no queden llaves.
  for (let before = ""; before !== text; ) {
    before = text;
    text = text
      .replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, " fracción $1 sobre $2, ")
      .replace(/\\sqrt\{([^{}]*)\}/g, " raíz de $1, ")
      .replace(/\^\{([^{}]*)\}/g, " elevado a $1, ");
  }
  return text
    .replace(/\\(?:cdot|times)/g, " por ")
    .replace(/\\div/g, " dividido por ")
    .replace(/\+/g, " más ")
    .replace(/-/g, " menos ")
    .replace(/[\\{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Quita los delimitadores sin apertura: "\\left.x\\right)" queda en "x". */
export function dropOpenFence(latex: string): string {
  const opening = "\\left.";
  const start = latex.indexOf(opening);
  if (start < 0) return latex;
  const inside = start + opening.length;
  const fence = /\\(left|right)(?![a-zA-Z])\s*(?:\\[a-zA-Z]+|\\?.)/g;
  fence.lastIndex = inside;
  let depth = 1;
  for (let match = fence.exec(latex); match; match = fence.exec(latex)) {
    depth += match[1] === "left" ? 1 : -1;
    if (depth === 0) {
      return latex.slice(0, start) + latex.slice(inside, match.index) + latex.slice(fence.lastIndex);
    }
  }
  return latex;
}
