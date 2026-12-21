import katex from "katex";
import "katex/dist/katex.min.css";

/** Muestra una fórmula. KaTeX incluye MathML para lectores de pantalla. */
export function Tex({ children, display = false }: { children: string; display?: boolean }) {
  const html = katex.renderToString(children, {
    displayMode: display,
    throwOnError: false,
    strict: false,
    trust: false,
  });
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}
