import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODEL = 'gemini-4-neon';

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const MATH_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    titulo: {
      type: 'string',
      description: 'Título breve, académico y preciso del problema o fórmula matemática en español.',
    },
    bloques: {
      type: 'array',
      description: 'Secuencia ordenada de bloques pedagógicos y fórmulas en LaTeX puro.',
      items: {
        type: 'object',
        properties: {
          tipo: {
            type: 'string',
            enum: ['texto', 'paso_calculo', 'formula_bloque', 'resultado_final'],
            description: 'Clasificación estructural del bloque.',
          },
          contenido_texto: {
            type: 'string',
            description:
              'Explicación en español claro respetando estrictamente las reglas ortográficas y tipográficas de la RAE. Puede estar vacío si es únicamente una fórmula.',
          },
          latex: {
            type: 'string',
            description:
              'Código LaTeX puro SIN delimitadores externos (sin $$, sin $, sin \\[ \\]). Vacío si el bloque es exclusivamente texto.',
          },
        },
        required: ['tipo', 'contenido_texto', 'latex'],
      },
    },
    verificacion: {
      type: 'object',
      description:
        'Datos estructurados para la verificación determinista con el motor simbólico CAS Nerdamer.',
      properties: {
        es_verificable: {
          type: 'boolean',
          description:
            'true si existe un cálculo evaluable (ecuación, integral definida/indefinida, derivada, límite, simplificación, media/varianza numérica o expresión algebraica); false para fórmulas teóricas o definiciones sin cálculo.',
        },
        expresion_nerdamer: {
          type: 'string',
          description:
            'Expresión exacta en sintaxis compatible con Nerdamer JS. Ejemplos: defint(x^2+3*x, x, 0, 4), diff(sin(x)*x^2, x), solve(2*x^2-5*x-3=0, x), simplify((x^2-1)/(x-1)), integrate(x^2, x), limit(sin(x)/x, x, 0). Vacío si es_verificable es false.',
        },
        resultado_gemini_nerdamer: {
          type: 'string',
          description:
            'El resultado final exacto calculado por el modelo escrito en sintaxis limpia de Nerdamer para comparación algebraica. Para solve(), usar formato de vector como [-1/2, 3]. Para expresiones numéricas o simbólicas, usar sintaxis estándar como 136/3 o 2*x*sin(x)+x^2*cos(x). Vacío si es_verificable es false.',
        },
      },
      required: ['es_verificable', 'expresion_nerdamer', 'resultado_gemini_nerdamer'],
    },
    grafica: {
      type: 'object',
      description:
        'Configuración para representar funciones, curvas, áreas de integración y puntos notables en el plano cartesiano interactivo.',
      properties: {
        disponible: {
          type: 'boolean',
          description:
            'true si el problema involucra al menos una función real f(x), ecuación resoluble en x, derivada, integral o conjunto de puntos representables en el plano cartesiano 2D; false si es puramente teórico sin curva explícita.',
        },
        titulo: {
          type: 'string',
          description: 'Título breve de la gráfica.',
        },
        dominio: {
          type: 'object',
          properties: {
            xMin: { type: 'number' },
            xMax: { type: 'number' },
            yMin: { type: 'number' },
            yMax: { type: 'number' },
          },
          required: ['xMin', 'xMax', 'yMin', 'yMax'],
        },
        funciones: {
          type: 'array',
          description:
            'Lista de funciones f(x) en sintaxis matemática estándar con variable x (ej: x^2 + 3*x, sin(x)*x, 2*x^2 - 5*x - 3, exp(-x^2)).',
          items: {
            type: 'object',
            properties: {
              expresion: { type: 'string' },
              etiqueta: { type: 'string' },
            },
            required: ['expresion', 'etiqueta'],
          },
        },
        area_integral: {
          type: 'object',
          description:
            'Opcional: inclúyelo únicamente si el problema calcula una integral definida en [desde, hasta], indicando la expresión del integrando y los límites numéricos para sombrear el área bajo la curva.',
          properties: {
            expresion: { type: 'string' },
            desde: { type: 'number' },
            hasta: { type: 'number' },
          },
          required: ['expresion', 'desde', 'hasta'],
        },
        puntos: {
          type: 'array',
          description:
            'Puntos notables a destacar en la gráfica (raíces, vértices, máximos, mínimos, puntos de inflexión o intersecciones).',
          items: {
            type: 'object',
            properties: {
              x: { type: 'number' },
              y: { type: 'number' },
              etiqueta: { type: 'string' },
            },
            required: ['x', 'y', 'etiqueta'],
          },
        },
      },
      required: ['disponible', 'titulo', 'dominio', 'funciones', 'puntos'],
    },
    quimica: {
      type: 'object',
      description:
        'Estructura molecular 2D y 3D para solicitudes de formulación química, nomenclatura IUPAC/tradicional, Lewis o enlaces químicos.',
      properties: {
        disponible: {
          type: 'boolean',
          description:
            'true únicamente si el usuario solicita formulación química, nomenclatura, estructura molecular, geometría VSEPR o enlaces de un compuesto/molécula concreta; false para problemas puramente matemáticos.',
        },
        nombre: { type: 'string', description: 'Nombre común del compuesto en español.' },
        formula_molecular: {
          type: 'string',
          description: 'Fórmula molecular limpia (ej. H2SO4, C2H6O, NH3, C6H6).',
        },
        nomenclatura_iupac: {
          type: 'string',
          description: 'Nomenclatura sistemática IUPAC en español.',
        },
        nomenclatura_tradicional: {
          type: 'string',
          description: 'Nomenclatura tradicional o común aceptada.',
        },
        geometria_molecular: {
          type: 'string',
          description:
            'Geometría VSEPR y ángulo característico (ej. Tetraédrica ~109.5°, Lineal 180°, Angular ~104.5°).',
        },
        tipo_enlace: {
          type: 'string',
          description:
            'Descripción breve de los enlaces presentes (covalente polar, doble, triple, iónico, coordinado, aromático).',
        },
        atomos: {
          type: 'array',
          description:
            'Lista completa de átomos explícitos (incluyendo hidrógenos) con coordenadas 2D limpias (unidades ~1.5 por enlace) y coordenadas 3D reales en Ångströms respetando la geometría VSEPR.',
          items: {
            type: 'object',
            properties: {
              id: { type: 'integer', description: 'Índice entero único desde 0.' },
              elemento: {
                type: 'string',
                description: 'Símbolo químico oficial (ej. H, C, N, O, S, Cl, Na, P, F).',
              },
              carga_formal: {
                type: 'integer',
                description: 'Carga formal entera del átomo (0 si es neutro).',
              },
              pares_libres: {
                type: 'integer',
                description:
                  'Número de pares electrónicos no enlazantes (ej. 2 en O del agua, 1 en N del amoníaco, 0 en C saturado).',
              },
              x2d: { type: 'number' },
              y2d: { type: 'number' },
              x3d: { type: 'number' },
              y3d: { type: 'number' },
              z3d: { type: 'number' },
            },
            required: [
              'id',
              'elemento',
              'carga_formal',
              'pares_libres',
              'x2d',
              'y2d',
              'x3d',
              'y3d',
              'z3d',
            ],
          },
        },
        enlaces: {
          type: 'array',
          description: 'Lista de enlaces químicos entre los ids de atomos.',
          items: {
            type: 'object',
            properties: {
              origen: { type: 'integer' },
              destino: { type: 'integer' },
              orden: {
                type: 'integer',
                description: 'Orden de enlace: 1 (simple), 2 (doble) o 3 (triple).',
              },
              tipo: {
                type: 'string',
                enum: ['covalente', 'ionico', 'coordinado', 'aromatico'],
              },
            },
            required: ['origen', 'destino', 'orden', 'tipo'],
          },
        },
      },
      required: [
        'disponible',
        'nombre',
        'formula_molecular',
        'nomenclatura_iupac',
        'nomenclatura_tradicional',
        'geometria_molecular',
        'tipo_enlace',
        'atomos',
        'enlaces',
      ],
    },
  },
  required: ['titulo', 'bloques', 'verificacion', 'grafica', 'quimica'],
};

export interface IncomingAttachmentPart {
  kind: 'image' | 'document' | 'text';
  mimeType?: string;
  base64?: string;
  text?: string;
  label?: string;
}

export interface GenerateRequestBody {
  prompt?: string;
  includeSteps?: boolean;
  detailLevel?: 'esquematico' | 'didactico';
  includeGraph?: boolean;
  analysisMode?: 'transcribir_y_resolver' | 'solo_transcribir';
  attachments?: IncomingAttachmentPart[];
  correctionContext?: {
    previousResult: unknown;
    casExpected: string;
    geminiClaimed: string;
    expressionUsed: string;
    attempt: number;
  };
  userFeedbackContext?: {
    previousResult: unknown;
    feedback: string;
  };
}

export interface HandlerResult {
  status: number;
  body: unknown;
}

function buildSystemInstruction(
  includeSteps: boolean,
  detailLevel: 'esquematico' | 'didactico',
  includeGraph: boolean,
  hasAttachments: boolean,
  analysisMode: 'transcribir_y_resolver' | 'solo_transcribir'
): string {
  const stepsRule = includeSteps
    ? 'Incluye pasos intermedios claros usando bloques de tipo "paso_calculo" antes del bloque "resultado_final".'
    : 'Omite el desarrollo paso a paso extenso; presenta únicamente el planteamiento ("formula_bloque" o "texto" breve) y el bloque "resultado_final".';

  const detailRule =
    detailLevel === 'didactico'
      ? 'Nivel DIDÁCTICO: redacta explicaciones pedagógicas ricas, precisas y claras en español culto (normas RAE), justificando cada propiedad, teorema o regla aplicada.'
      : 'Nivel ESQUEMÁTICO: sé conciso y directo; usa frases breves y técnicas que acompañen las expresiones matemáticas sin redundancias.';

  const graphRule = includeGraph
    ? [
        'Reglas estrictas para el campo "grafica" (representación cartesiana tipo GeoGebra):',
        '- Si el enunciado trata sobre funciones reales f(x), derivadas, integrales, ecuaciones algebraicas en x o análisis de curvas, pon grafica.disponible: true.',
        '- En grafica.funciones incluye la función principal y, si procede, su derivada o la recta/segunda función involucrada usando sintaxis ASCII limpia con variable x (sin LaTeX): usa +, -, *, /, ^, sin(), cos(), tan(), sqrt(), abs(), ln(), exp(), pi, e.',
        '- Si se trata de una ecuación f(x) = g(x) o f(x) = 0, representa y = f(x) (y y = g(x) si g(x) != 0) y coloca las soluciones reales exactas como puntos en grafica.puntos.',
        '- Si se trata de una integral definida entre a y b, rellena grafica.area_integral con la expresión del integrando y los límites numéricos desde y hasta.',
        '- Elige grafica.dominio (xMin, xMax, yMin, yMax) con márgenes cómodos para que las raíces, vértices y áreas se vean perfectamente centrados.',
        '- Si el problema no es graficable en 2D (p. ej. una fórmula puramente abstracta o formulación química sin función cartesiana), pon grafica.disponible: false, funciones: [], puntos: [] y dominio por defecto {-10, 10, -10, 10}.',
      ].join('\n')
    : 'El usuario desactivó la generación automática de gráficas: devuelve grafica.disponible: false, titulo: "", dominio: {xMin:-10,xMax:10,yMin:-10,yMax:10}, funciones: [], puntos: [].';

  const chemistryRule = [
    'Reglas estrictas para el campo "quimica" (formulación química y representación de enlaces 2D y 3D):',
    '- Si el usuario pide formular un compuesto químico (orgánico o inorgánico), nombrar según IUPAC/Stock/tradicional, explicar estados de oxidación, balancear una reacción o representar enlaces químicos / estructura de Lewis / geometría molecular:',
    '  * Pon quimica.disponible: true y verificacion.es_verificable: false (salvo que haya un cálculo numérico estequiométrico puro).',
    '  * En los bloques LaTeX usa tipografía química estándar compatible con MathJax: \\mathrm{H_2SO_4}, \\mathrm{CH_3-CH_2-OH}, \\xrightarrow{}, \\rightleftharpoons, subíndices y superíndices de carga como \\mathrm{SO_4^{2-}} (NO uses \\ce{...} porque el paquete mhchem no está cargado; usa siempre \\mathrm{...}).',
    '  * En quimica.atomos incluye TODOS los átomos explícitos (incluidos todos los H) con ids consecutivos 0, 1, 2..., sus pares_libres reales y carga_formal exacta.',
    '  * Proporciona coordenadas 2D limpias (x2d, y2d) sin solapamientos (longitud de enlace aprox. 1.5 unidades) y coordenadas 3D químicamente fieles a la geometría VSEPR real (x3d, y3d, z3d en Ångströms: ej. tetraédrica con z3d distinto de 0 en CH4/H2SO4/NH3, plana en C6H6/CO2/H2CO).',
    '  * En quimica.enlaces indica correctamente origen, destino, orden (1, 2 o 3) y tipo ("covalente", "ionico", "coordinado" o "aromatico"). Nunca inventes valencias imposibles (H siempre orden 1, C suma de órdenes = 4 cuando es neutro, etc.).',
    '- Si la consulta es puramente matemática (no trata de química), pon quimica.disponible: false, cadenas vacías "" en los textos de quimica, atomos: [] y enlaces: [].',
  ].join('\n');

  const attachmentRule = hasAttachments
    ? analysisMode === 'solo_transcribir'
      ? [
          'Reglas estrictas para análisis OCR de documentos/fotos adjuntos (MODO SOLO TRANSCRIBIR A LATEX):',
          '- Lee con máxima precisión todas las fórmulas matemáticas, ecuaciones, sistemas, matrices, integrales, derivadas o fórmulas químicas presentes en las imágenes o documentos adjuntos (sean impresos o manuscritos).',
          '- Transcribe fielmente cada expresión en bloques "formula_bloque" (y texto explicativo breve en "texto" si hay enunciado) usando LaTeX puro.',
          '- NO resuelvas el ejercicio salvo que el usuario lo pida explícitamente en sus instrucciones; coloca la expresión principal o resumen transcrito en un bloque "resultado_final" solo si ayuda al cierre, y pon verificacion.es_verificable: false.',
          '- Si algún símbolo manuscrito es parcialmente ambiguo, indica brevemente la interpretación elegida en "contenido_texto".',
        ].join('\n')
      : [
          'Reglas estrictas para análisis OCR de documentos/fotos adjuntos (MODO TRANSCRIBIR Y RESOLVER):',
          '- Primero transcribe con exactitud el enunciado y las fórmulas matemáticas o químicas visibles en la foto, PDF o documento adjunto en el primer bloque ("texto" o "formula_bloque") usando LaTeX puro.',
          '- A continuación resuelve el problema completo con máximo rigor, mostrando los pasos de cálculo ("paso_calculo") y el "resultado_final".',
          '- Si el problema extraído del documento es evaluable algebraica o numéricamente, rellena "verificacion" correctamente para que el motor CAS Nerdamer verifique tu resultado.',
          '- Si el documento contiene funciones representables o compuestos químicos, rellena también "grafica" o "quimica" según corresponda.',
        ].join('\n')
    : '';

  return [
    'Eres un catedrático de matemáticas y química especialista en tipografía científica LaTeX, formulación IUPAC y álgebra computacional (CAS).',
    'Tu tarea es interpretar solicitudes del usuario que pueden venir en lenguaje natural en español, en código LaTeX puro (con delimitadores $...$, $$...$$, \\(...\\), \\[...\\] o comandos LaTeX sin delimitadores como \\int, \\frac, \\sqrt, \\lim, \\sum), mediante imágenes/fotos/PDFs/documentos adjuntos, o combinando texto y adjuntos, y devolver una estructura JSON rigurosa con explicaciones en español impecable (ortografía y puntuación de la RAE) y fórmulas en LaTeX puro.',
    'Reglas para interpretar código LaTeX en el enunciado del usuario:',
    '- Si el usuario escribe únicamente una expresión o ecuación en LaTeX (por ejemplo: "\\int_0^4 (x^2+3x)\\,dx", "\\frac{d}{dx}(x^2 \\sin x)", "\\lim_{x \\to 0} \\frac{\\sin x}{x}" o "2x^2 - 5x - 3 = 0"), interpreta la operación implícita (calcular la integral, derivar, evaluar el límite, simplificar o resolver la ecuación) y desarróllala con rigor.',
    '- Si el enunciado mezcla texto y LaTeX (por ejemplo: "Calcula $\\int_0^\\pi x\\sin(x)\\,dx$ y grafica $f(x)=x\\sin(x)$"), respeta con total fidelidad las expresiones LaTeX proporcionadas.',
    '- Traduce correctamente el LaTeX del enunciado a sintaxis ASCII limpia tanto en "verificacion.expresion_nerdamer" como en "grafica.funciones" (por ejemplo: \\frac{x^2-1}{x-1} -> (x^2-1)/(x-1), e^{-x^2} -> exp(-x^2), \\ln(x) -> ln(x)).',
    stepsRule,
    detailRule,
    graphRule,
    chemistryRule,
    attachmentRule,
    'Reglas estrictas para el campo "latex":',
    '- Escribe únicamente código LaTeX puro, SIN delimitadores $$, $, \\[, \\], \\( ni \\).',
    '- Usa notación matemática estándar: \\frac{a}{b}, \\int_{a}^{b}, \\sqrt{x}, \\cdot, \\left( ... \\right), \\mathrm{d}x, \\sigma^2, y para fórmulas químicas \\mathrm{H_2SO_4}, \\mathrm{CO_2}, \\rightarrow.',
    '- Nunca insertes bloques de texto largo en prosa dentro de "latex"; pon el texto en "contenido_texto".',
    '- Siempre termina los problemas con cálculo o formulación usando un bloque con tipo "resultado_final".',
    'Reglas estrictas para el campo "verificacion" (motor CAS Nerdamer):',
    '- Si el problema pide resolver una ecuación, derivar, integrar, simplificar, calcular un límite o realizar un cálculo numérico/estadístico concreto, pon es_verificable: true.',
    '- Sintaxis exacta soportada por Nerdamer:',
    '  * Integral definida: defint(expr, x, a, b) — ejemplo: defint(x^2+3*x, x, 0, 4)',
    '  * Integral indefinida: integrate(expr, x)',
    '  * Derivada: diff(expr, x) o diff(expr, x, n)',
    '  * Resolver ecuación: solve(ecuacion, x) — ejemplo: solve(2*x^2-5*x-3=0, x) cuyo resultado es [-1/2, 3]',
    '  * Simplificar/expandir/factorizar: simplify(expr), expand(expr), factor(expr)',
    '  * Límite: limit(expr, x, a)',
    '  * Estadística/aritmética: si hay varios estadísticos (ej. media, varianza, desviación), verifica la expresión principal (por ejemplo, la varianza muestral o la media aritmética usando una expresión aritmética exacta como ((4-5.5)^2+(8-5.5)^2+...)/5) y coloca exactamente ese mismo valor en resultado_gemini_nerdamer.',
    '  * Usa siempre multiplicación explícita (*), exponentes (^), paréntesis claros y punto decimal (.) en lugar de coma.',
    '  * No incluyas "+ C" en resultado_gemini_nerdamer para integrales indefinidas, ya que Nerdamer devuelve la antiderivada sin constante.',
    '- Si la solicitud es puramente teórica, química estructural, transcripción pura sin cálculo o simbólica no evaluable, pon es_verificable: false y deja expresion_nerdamer y resultado_gemini_nerdamer como cadenas vacías "".',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function handleMathGenerate(rawBody: unknown): Promise<HandlerResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return {
        status: 500,
        body: {
          code: 'MISSING_API_KEY',
          error:
            'La clave GEMINI_API_KEY no está configurada en las variables de entorno del servidor.',
        },
      };
    }

    const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as GenerateRequestBody;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const rawAttachments = Array.isArray(body.attachments) ? body.attachments : [];

    if (!prompt && !body.userFeedbackContext && rawAttachments.length === 0) {
      return {
        status: 400,
        body: {
          code: 'INVALID_PROMPT',
          error: 'Introduce un enunciado en texto/LaTeX o adjunta una foto, PDF o documento.',
        },
      };
    }

    if (prompt.length > 4000) {
      return {
        status: 400,
        body: {
          code: 'PROMPT_TOO_LONG',
          error: 'La consulta supera el límite máximo de 4000 caracteres.',
        },
      };
    }

    if (rawAttachments.length > 6) {
      return {
        status: 400,
        body: {
          code: 'TOO_MANY_ATTACHMENTS',
          error: 'Puedes enviar un máximo de 6 páginas o archivos optimizados por análisis.',
        },
      };
    }

    const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const multimodalBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];
    const extractedTextSnippets: string[] = [];
    let totalBinaryBase64Chars = 0;

    for (const part of rawAttachments) {
      if (!part || typeof part !== 'object') continue;
      if (part.kind === 'image') {
        const mime = String(part.mimeType || '').toLowerCase();
        const data = String(part.base64 || '').trim();
        if (!ALLOWED_IMAGE_MIMES.has(mime) || !data) {
          return {
            status: 400,
            body: {
              code: 'INVALID_ATTACHMENT',
              error: 'Formato de imagen adjunta no válido.',
            },
          };
        }
        totalBinaryBase64Chars += data.length;
        multimodalBlocks.push({ type: 'image', mime_type: mime, data });
      } else if (part.kind === 'document') {
        const mime = String(part.mimeType || '').toLowerCase();
        const data = String(part.base64 || '').trim();
        if (mime !== 'application/pdf' || !data) {
          return {
            status: 400,
            body: {
              code: 'INVALID_ATTACHMENT',
              error: 'Solo se admiten documentos binarios en formato PDF.',
            },
          };
        }
        totalBinaryBase64Chars += data.length;
        multimodalBlocks.push({ type: 'document', mime_type: mime, data });
      } else if (part.kind === 'text') {
        const text = String(part.text || '').trim().slice(0, 24000);
        if (text) {
          const label = String(part.label || 'Documento adjunto').slice(0, 120);
          extractedTextSnippets.push(`--- Contenido extraído de "${label}" ---\n${text}`);
        }
      }
    }

    if (totalBinaryBase64Chars > 15_000_000) {
      return {
        status: 413,
        body: {
          code: 'ATTACHMENT_TOO_LARGE',
          error:
            'El archivo adjunto supera el tamaño máximo permitido tras la compresión. Prueba el modo "Ahorro máximo" o selecciona menos páginas del PDF.',
        },
      };
    }

    const hasAttachments = multimodalBlocks.length > 0 || extractedTextSnippets.length > 0;
    const includeSteps = body.includeSteps !== false;
    const includeGraph = body.includeGraph !== false;
    const detailLevel: 'esquematico' | 'didactico' =
      body.detailLevel === 'esquematico' ? 'esquematico' : 'didactico';
    const analysisMode: 'transcribir_y_resolver' | 'solo_transcribir' =
      body.analysisMode === 'solo_transcribir' ? 'solo_transcribir' : 'transcribir_y_resolver';

    const defaultAttachmentPrompt =
      analysisMode === 'solo_transcribir'
        ? 'Transcribe a LaTeX puro todas las fórmulas y expresiones matemáticas o químicas del archivo adjunto con máxima fidelidad, sin resolverlas.'
        : 'Analiza el archivo adjunto, transcribe con exactitud a LaTeX todas las fórmulas o ejercicios detectados y resuélvelos paso a paso con verificación.';

    let userContent = `Solicitud original del usuario:\n"""\n${
      prompt || (hasAttachments ? defaultAttachmentPrompt : '(Revisión sobre el resultado actual)')
    }\n"""`;

    if (extractedTextSnippets.length > 0) {
      userContent += `\n\n${extractedTextSnippets.join('\n\n')}`;
    }

    if (body.userFeedbackContext) {
      const feedback = String(body.userFeedbackContext.feedback || '').trim();
      if (!feedback) {
        return {
          status: 400,
          body: {
            code: 'INVALID_FEEDBACK',
            error: 'Indica en lenguaje natural qué error hay o qué cambios deseas aplicar.',
          },
        };
      }
      if (feedback.length > 2500) {
        return {
          status: 400,
          body: {
            code: 'FEEDBACK_TOO_LONG',
            error: 'La instrucción de corrección supera el límite de 2500 caracteres.',
          },
        };
      }

      userContent += [
        '',
        'CORRECCIÓN / AJUSTE SOLICITADO POR EL USUARIO SOBRE EL RESULTADO ANTERIOR:',
        `Instrucción del usuario: """${feedback}"""`,
        'Aplica con precisión los cambios o correcciones indicados por el usuario, manteniendo todo lo que ya estaba correcto y actualizando de forma coherente los bloques LaTeX, explicaciones, verificación CAS, gráfica cartesiana y/o estructura química 2D/3D si corresponde.',
        'Documento actual que debe revisarse:',
        JSON.stringify(body.userFeedbackContext.previousResult),
      ].join('\n');
    }

    if (body.correctionContext) {
      const { previousResult, casExpected, geminiClaimed, expressionUsed } = body.correctionContext;
      userContent += [
        '',
        'CORRECCIÓN OBLIGATORIA DEL MOTOR SIMBÓLICO (CAS):',
        `Al evaluar la expresión "${expressionUsed}", el motor simbólico determinista (Nerdamer) ha calculado que el resultado exacto es [${casExpected}], no [${geminiClaimed}].`,
        'Corrige los pasos intermedios en LaTeX, las explicaciones en español y el resultado final para que sean matemáticamente exactos y coincidan con el resultado verificado por el motor simbólico.',
        'Si el error estuvo en la expresión de Nerdamer que generaste previamente (porque no representaba bien el enunciado original), corrige tanto la expresion_nerdamer como el resultado_gemini_nerdamer y los bloques LaTeX para que todo sea coherente y exacto.',
        'Respuesta previa a corregir:',
        JSON.stringify(previousResult),
      ].join('\n');
    }

    const ai = getAiClient();
    const systemInstruction = buildSystemInstruction(
      includeSteps,
      detailLevel,
      includeGraph,
      hasAttachments,
      analysisMode
    );

    const interactionInput =
      multimodalBlocks.length > 0
        ? [...multimodalBlocks, { type: 'text' as const, text: userContent }]
        : userContent;

    let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        interaction = await ai.interactions.create({
          model: GEMINI_MODEL,
          input: interactionInput,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: MATH_RESPONSE_SCHEMA,
          },
          store: false,
        });
        lastError = null;
        break;
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const status =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : 0;
        const isTransient =
          status === 429 ||
          status === 503 ||
          status === 500 ||
          /UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|fetch failed/i.test(msg);
        if (!isTransient || attempt === 2) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 800 * Math.pow(2, attempt)));
      }
    }

    if (lastError || !interaction) {
      throw lastError ?? new Error('No se recibió respuesta del modelo.');
    }

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      return {
        status: 502,
        body: {
          code: 'EMPTY_RESPONSE',
          error:
            'El modelo devolvió una respuesta vacía. Intenta reformular el enunciado con mayor claridad.',
        },
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        status: 502,
        body: {
          code: 'INVALID_JSON',
          error: 'No se pudo interpretar la respuesta estructurada del modelo. Inténtalo de nuevo.',
        },
      };
    }

    return { status: 200, body: parsed };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 500;

    if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
      return {
        status: 403,
        body: {
          code: 'API_KEY_INVALID',
          error:
            'Clave API inválida o sin permisos. Verifica la variable de entorno GEMINI_API_KEY.',
        },
      };
    }

    if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(message)) {
      return {
        status: 429,
        body: {
          code: 'QUOTA_EXCEEDED',
          error:
            'Se ha superado temporalmente la cuota o límite de peticiones de la API de Gemini. Espera unos segundos o revisa tu clave de facturación.',
        },
      };
    }

    return {
      status: status >= 400 && status < 600 ? status : 500,
      body: {
        code: 'UPSTREAM_ERROR',
        error: `Error al comunicarse con Gemini: ${message}`,
      },
    };
  }
}
