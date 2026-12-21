import { create, all, type MathNode } from "mathjs/number";
import { FUNCTION_NAMES, INVERSE, latexToExpression } from "./latex";
import { MathInputError, messages } from "./errors";

const math = create(all ?? {}, {});

export type Variable = "x" | "y" | "z";
export type Scope = Record<string, number>;

export interface Compiled {
  ok: true;
  /** Expresión en sintaxis de math.js. */
  expression: string;
  /** Letras que necesitan barra deslizante, en orden de aparición. */
  parameters: string[];
  /** Nunca lanza errores: devuelve NaN donde la función no existe. */
  evaluate: (scope: Scope) => number;
  /** Derivada respecto de una variable, o null si es muy larga o math.js no sabe calcularla. */
  derivative: (variable: Variable) => ((scope: Scope) => number) | null;
}

export interface CompileError {
  ok: false;
  error: string;
}

export type CompileResult = Compiled | CompileError;

const ALLOWED_FUNCTIONS = new Set([
  ...Object.values(FUNCTION_NAMES), ...Object.values(INVERSE), "nthRoot",
]);
const ALLOWED_NODES = new Set([
  "ConstantNode", "SymbolNode", "OperatorNode", "ParenthesisNode", "FunctionNode",
]);
const MAX_DERIVATIVE_NODES = 30;
const CONSTANTS = new Set(["pi", "e"]);

/** Segunda barrera: solo pasan números, letras, operaciones y funciones de la lista. */
function check(root: MathNode, variables: readonly string[]): string[] {
  const parameters: string[] = [];
  root.traverse((node, path, parent) => {
    if (!ALLOWED_NODES.has(node.type)) throw new MathInputError(messages.incomplete);
    if (!("name" in node) || typeof node.name !== "string") return;
    if (parent?.type === "FunctionNode" && path === "fn") {
      if (!ALLOWED_FUNCTIONS.has(node.name)) {
        throw new MathInputError(messages.unknownFunction(node.name, null));
      }
      return;
    }
    if (node.type !== "SymbolNode") return;
    if (CONSTANTS.has(node.name) || variables.includes(node.name)) return;
    if (node.name === "y") throw new MathInputError(messages.onlyX);
    if (!parameters.includes(node.name)) parameters.push(node.name);
  });
  return parameters;
}

function toFunction(node: MathNode): (scope: Scope) => number {
  const code = node.compile();
  return (scope) => {
    try {
      const value: unknown = code.evaluate(scope);
      return typeof value === "number" ? value : NaN;
    } catch {
      return NaN;
    }
  };
}

export function compileExpression(
  source: string,
  variables: readonly Variable[] = ["x"],
): CompileResult {
  return compileWith(() => latexToExpression(source), variables);
}

/** Ecuación como x² + y² + z² = r². `evaluate` da la resta de los lados: 0 donde se cumple. */
export function compileEquation(source: string): CompileResult {
  return compileWith(() => {
    const sides = source.split("=");
    if (sides.length > 2) throw new MathInputError(messages.manyEquals);
    if (sides.some((side) => !side.trim())) throw new MathInputError(messages.emptySide);
    const expression = sides.map((side) => `(${latexToExpression(side)})`).join(" - ");
    if (!/\b[xyz]\b/.test(expression)) throw new MathInputError(messages.noVariables);
    return expression;
  }, ["x", "y", "z"]);
}

function compileWith(translate: () => string, variables: readonly Variable[]): CompileResult {
  try {
    const expression = translate();
    const node = math.parse(expression);
    const parameters = check(node, variables);
    return {
      ok: true,
      expression,
      parameters,
      evaluate: toFunction(node),
      derivative: (variable) => {
        // Derivar simbólicamente productos largos puede tardar minutos.
        if (node.filter(() => true).length > MAX_DERIVATIVE_NODES) return null;
        try {
          return toFunction(math.derivative(node, variable));
        } catch {
          return null;
        }
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MathInputError ? error.message : messages.incomplete,
    };
  }
}
