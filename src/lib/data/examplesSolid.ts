/**
 * Ejemplos de «Sólido encerrado», en Gráficos 3D.
 *
 *   surfaces     las superficies, tal como salen en el enunciado (hasta 6).
 *   octant       true: solo la parte con x, y, z positivos (primer octante).
 *   parameters   opcional: valor inicial de cada letra, entre −5 y 5.
 *   region       opcional: qué zona mostrar si hay varias. 0 es la más grande.
 * `pnpm test` revisa que cada ejemplo encierre una figura.
 */
export interface ExampleSolid {
  id: string;
  name: string;
  surfaces: readonly string[];
  octant: boolean;
  parameters?: Readonly<Record<string, number>>;
  region?: number;
  explanation: string;
}

export const EXAMPLES_SOLID: readonly ExampleSolid[] = [
  {
    id: "octante",
    name: "Primer octante",
    surfaces: ["z=4-x^2-y"],
    octant: true,
    explanation:
      "El primer octante es la esquina donde x, y, z son positivos. La superficie le pone el techo, y las paredes y el piso lo cierran.",
  },
  {
    id: "paraboloides",
    name: "Dos paraboloides",
    surfaces: ["z=x^2+y^2", "z=8-x^2-y^2"],
    octant: false,
    explanation: "Un tazón y otro dado vuelta. El sólido parte en el de abajo y termina en el de arriba.",
  },
  {
    id: "cilindro",
    name: "Cilindro cortado",
    surfaces: ["x^2+y^2=4", "z=0", "y+z=3"],
    octant: false,
    explanation: "Es un tubo con el piso en z = 0 y una tapa inclinada.",
  },
  {
    id: "cono-esfera",
    name: "Cono y esfera",
    surfaces: ["z=\\sqrt{x^2+y^2}", "x^2+y^2+z^2=r^2"],
    octant: false,
    parameters: { r: 3 },
    region: 1,
    explanation: "Parece un helado: el cono es el barquillo y la esfera es la tapa. Mueve r para agrandarlo.",
  },
];
