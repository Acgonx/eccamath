import type { ExamplePrompt, MathDocument } from '../types/math';

export const EXAMPLE_PROMPTS: ExamplePrompt[] = [
  {
    id: 'calculo',
    category: 'Cálculo integral',
    shortTitle: 'Integral definida + área',
    prompt:
      'Calcula la integral definida de x al cuadrado más 3x entre 0 y 4, explica cada paso de integración aplicando la regla de Barrow y representa el área bajo la curva.',
  },
  {
    id: 'funciones',
    category: 'Funciones / Gráficas',
    shortTitle: 'Cúbica, derivada y extremos',
    prompt:
      'Analiza la función f(x) = x al cubo menos 3x, calcula su derivada f\'(x), encuentra sus raíces y extremos relativos y represéntala gráficamente.',
  },
  {
    id: 'algebra',
    category: 'Álgebra',
    shortTitle: 'Ecuación cuadrática',
    prompt:
      'Resuelve la ecuación cuadrática 2x al cuadrado menos 5x menos 3 igual a 0, muestra la fórmula general paso a paso y señala sus raíces en la parábola.',
  },
  {
    id: 'fisica',
    category: 'Física / Fórmulas',
    shortTitle: 'Ecuación de Schrödinger',
    prompt:
      'Escribe la ecuación de Schrödinger independiente del tiempo en una dimensión, explica el significado físico de cada término y añade la condición de normalización de la función de onda.',
  },
  {
    id: 'estadistica',
    category: 'Estadística',
    shortTitle: 'Media y varianza',
    prompt:
      'Calcula la media aritmética, la varianza muestral y la desviación estándar del conjunto de datos 4, 8, 6, 5, 3 y 7, explicando cada fórmula y verificando la varianza muestral.',
  },
  {
    id: 'latex-mix',
    category: 'Entrada en LaTeX',
    shortTitle: 'Integral con código LaTeX',
    prompt:
      'Calcula paso a paso $\\int_{0}^{\\pi} x \\cdot \\sin(x)\\,\\mathrm{d}x$ integrando por partes y representa el área de $f(x) = x \\cdot \\sin(x)$.',
  },
  {
    id: 'quimica-inorganica',
    category: 'Química inorgánica',
    shortTitle: 'Ácido sulfúrico (H₂SO₄) 2D/3D',
    prompt:
      'Formula el ácido sulfúrico (H2SO4), indica su nomenclatura IUPAC y tradicional, explica sus estados de oxidación y representa sus enlaces químicos y pares libres en 2D y 3D.',
  },
  {
    id: 'quimica-organica',
    category: 'Química orgánica',
    shortTitle: 'Etanol (C₂H₆O) y enlaces',
    prompt:
      'Formula el etanol (CH3CH2OH), explica su grupo funcional hidroxilo, su hibridación y geometría molecular, y genera su estructura de enlaces en 2D y 3D.',
  },
];

export const INITIAL_DEMO_DOCUMENT: MathDocument = {
  titulo: 'Cálculo de una integral definida polinómica',
  bloques: [
    {
      id: 'demo-1',
      tipo: 'texto',
      contenido_texto:
        'Para evaluar la integral definida de una función polinómica en el intervalo cerrado [0, 4], hallamos primero una primitiva mediante la regla de la potencia y luego aplicamos el teorema fundamental del cálculo (regla de Barrow).',
      latex: '\\int_{0}^{4} \\left(x^{2} + 3x\\right)\\,\\mathrm{d}x',
    },
    {
      id: 'demo-2',
      tipo: 'paso_calculo',
      contenido_texto:
        'Aplicamos la linealidad de la integral y la regla de integración de potencias término a término:',
      latex: 'F(x) = \\int \\left(x^{2} + 3x\\right)\\,\\mathrm{d}x = \\frac{x^{3}}{3} + \\frac{3x^{2}}{2}',
    },
    {
      id: 'demo-3',
      tipo: 'paso_calculo',
      contenido_texto:
        'Evaluamos la primitiva en los límites superior e inferior de integración y calculamos la diferencia:',
      latex:
        '\\left[\\frac{x^{3}}{3} + \\frac{3x^{2}}{2}\\right]_{0}^{4} = \\left(\\frac{64}{3} + \\frac{48}{2}\\right) - 0 = \\frac{64}{3} + 24 = \\frac{64 + 72}{3}',
    },
    {
      id: 'demo-4',
      tipo: 'resultado_final',
      contenido_texto:
        'El valor exacto de la integral definida simplificada en forma fraccionaria y decimal aproximada es:',
      latex: '\\int_{0}^{4} \\left(x^{2} + 3x\\right)\\,\\mathrm{d}x = \\frac{136}{3} \\approx 45{,}3333',
    },
  ],
  verificacion: {
    es_verificable: true,
    expresion_nerdamer: 'defint(x^2+3*x, x, 0, 4)',
    resultado_gemini_nerdamer: '136/3',
  },
  grafica: {
    disponible: true,
    titulo: 'Área bajo f(x) = x² + 3x en [0, 4]',
    dominio: {
      xMin: -4.5,
      xMax: 5.5,
      yMin: -5,
      yMax: 32,
    },
    funciones: [
      {
        expresion: 'x^2 + 3*x',
        etiqueta: 'f(x) = x² + 3x',
      },
    ],
    area_integral: {
      expresion: 'x^2 + 3*x',
      desde: 0,
      hasta: 4,
    },
    puntos: [
      { x: 0, y: 0, etiqueta: 'Origen (0, 0)' },
      { x: -3, y: 0, etiqueta: 'Raíz (-3, 0)' },
      { x: -1.5, y: -2.25, etiqueta: 'Vértice (-1.5, -2.25)' },
      { x: 4, y: 28, etiqueta: 'Límite superior (4, 28)' },
    ],
  },
};
