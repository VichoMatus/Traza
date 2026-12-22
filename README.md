# Traza

Aplicación web para explorar funciones matemáticas y entender lo que se ve. Está pensada para estudiantes de primer año de universidad, desde el computador o el celular. No necesita cuenta, base de datos ni configuración.

- **Graficar**: varias funciones a la vez, con barras deslizantes para letras como `a` o `b`.
- **Funciones sinusoidales**: amplitud, período, desfase y línea media sobre el gráfico, con círculo unitario y cinco retos.
- **Gráficos 3D**: superficies `z = f(x, y)` y figuras dadas por una ecuación, como la esfera `x² + y² + z² = r²`, con barras para sus valores, planos de corte y curvas de nivel. En «Sólido encerrado» se escriben varias superficies y la app muestra la figura que encierran, con su volumen aproximado.

## Ejecutarla en tu computador

Necesitas [Node.js](https://nodejs.org) 20.9 o superior y pnpm (`npm install -g pnpm`).

```bash
pnpm install
pnpm dev
```

Abre <http://localhost:3000>. Si ese puerto está ocupado, usa `pnpm dev -p 3001`.

| Comando | Para qué sirve |
| --- | --- |
| `pnpm test` | Pruebas de la lógica matemática |
| `pnpm lint` | Revisa el estilo del código |
| `pnpm typecheck` | Revisa los tipos de TypeScript |
| `pnpm build` y `pnpm start` | Compila y prueba la versión de producción |

## Desplegarla en Vercel

1. Sube el proyecto a un repositorio de GitHub.
2. En [vercel.com/new](https://vercel.com/new), importa ese repositorio.
3. Presiona **Deploy**. No cambies ninguna opción ni agregues variables de entorno.

Cada vez que subas cambios a la rama principal, Vercel publica la nueva versión.

## Agregar ejemplos y retos

Los contenidos están en `src/lib/data`, separados del resto del código. Después de editar, ejecuta `pnpm test`: avisa si una función está mal escrita o si un reto no tiene solución.

Las funciones se escriben en LaTeX, y dentro de estos archivos cada `\` va doble:

| Quieres | Escribe |
| --- | --- |
| x² | `x^2` |
| una fracción | `\\frac{1}{x}` |
| una raíz | `\\sqrt{x}` |
| seno de x | `\\sin\\left(x\\right)` |
| valor absoluto | `\\left\|x\\right\|` |

### Un ejemplo en Graficar

En `src/lib/data/examples2d.ts`, agrega un bloque a la lista:

```ts
{
  name: "Parábola corrida",
  description: "Mueve a para correrla hacia los lados.",
  functions: ["\\left(x-a\\right)^2"],
  params: { a: 2 }, // valor inicial de la barra; si falta, es 1
},
```

### Un ejemplo en 3D

En `src/lib/data/examples3d.ts`:

```ts
{
  id: "cilindro",
  name: "Canaleta",
  latex: "x^2",
  size: 3, // x e y van de −3 a 3
  explanation: "Es una parábola estirada. Mueve el corte en y: siempre sale la misma curva.",
},
```

También sirve una ecuación con `x`, `y`, `z`. Cada letra tiene su barra y `parameters` dice dónde parte:

```ts
{
  id: "tubo",
  name: "Tubo acostado",
  latex: "x^2+z^2=r^2",
  size: 5,
  parameters: { r: 2 },
  explanation: "Es un cilindro acostado sobre el eje y. Mueve r para hacerlo más ancho.",
},
```

### Un sólido encerrado

En `src/lib/data/examplesSolid.ts`:

```ts
{
  id: "tetraedro",
  name: "Tetraedro",
  surfaces: ["x+2y+3z=6"], // tal como salen en el enunciado, hasta 6
  octant: true, // solo donde x, y, z son positivos
  explanation: "Un plano inclinado corta la esquina.",
},
```

### Un reto

En `src/lib/data/challenges.ts`:

```ts
{
  id: "coseno-bajo",
  name: "Coseno bajo",
  task: "Ajusta la altura y la línea media.",
  goal: { fn: "cos", a: 2, b: 1, c: 0, d: -2 },
  start: { a: 1, d: 0 }, // barras que se muestran y dónde parten
},
```

`c` se mide en π (0.5 es π/2). El comentario al inicio del archivo indica los valores permitidos. Las pistas y la revisión funcionan solas.

## Cómo está organizado

```
src/app          Páginas
src/components   Interfaz, una carpeta por sección
src/lib/math     Lógica matemática, sin React
src/lib/state    Deshacer, compartir por link, tema y modo presentación
src/lib/data     Ejemplos y retos
tests            Pruebas de src/lib
```

Lo que escribe el alumno nunca se ejecuta como código: `src/lib/math/latex.ts` lo traduce, `expression.ts` revisa que solo use funciones permitidas y math.js calcula el resultado.
