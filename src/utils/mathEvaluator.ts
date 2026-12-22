/**
 * Safe, zero-eval recursive-descent mathematical expression compiler & numerical calculus toolkit
 * designed for 60fps GeoGebra-style interactive plotting, parameter sliders, derivatives, integrals,
 * roots, and local extrema detection.
 */

export interface CompiledMathExpression {
  evaluate: (x: number, params?: Record<string, number>) => number;
  parameters: string[];
  error: string | null;
}

type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma';

interface Token {
  type: TokenType;
  value: string;
}

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const MATH_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  ln: (x) => Math.log(x),
  log: (x, base) => (base !== undefined ? Math.log(x) / Math.log(base) : Math.log(x)),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  sign: (x) => Math.sign(x),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
};

type AstNode =
  | { kind: 'num'; val: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '+' | '-'; arg: AstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: AstNode; right: AstNode }
  | { kind: 'call'; fn: string; args: AstNode[] };

function readBracedGroup(str: string, startIndex: number): { content: string; endIndex: number } | null {
  let i = startIndex;
  while (i < str.length && /\s/.test(str[i])) i++;
  if (str[i] !== '{') return null;

  let depth = 0;
  const contentStart = i + 1;
  for (; i < str.length; i++) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) {
        return { content: str.slice(contentStart, i), endIndex: i + 1 };
      }
    }
  }
  return null;
}

export function latexToMathExpression(raw: string): string {
  let s = raw.trim();

  // Strip outer math delimiters if pasted directly from LaTeX
  if (s.startsWith('$$') && s.endsWith('$$') && s.length > 4) s = s.slice(2, -2).trim();
  else if (s.startsWith('\\[') && s.endsWith('\\]') && s.length > 4) s = s.slice(2, -2).trim();
  else if (s.startsWith('\\(') && s.endsWith('\\)') && s.length > 4) s = s.slice(2, -2).trim();
  else if (s.startsWith('$') && s.endsWith('$') && s.length > 2) s = s.slice(1, -1).trim();

  // Remove LaTeX spacing & sizing helpers
  s = s
    .replace(/\\left\s*\|/g, '|')
    .replace(/\\right\s*\|/g, '|')
    .replace(/\\left\s*([()[\]])/g, '$1')
    .replace(/\\right\s*([()[\]])/g, '$1')
    .replace(/\\(quad|qquad|,|;|!|:)/g, ' ')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\operatorname\{([^}]+)\}/g, '$1');

  // Replace \frac{a}{b} and \dfrac{a}{b} iteratively (supports nesting)
  let guard = 0;
  while (/\\d?frac\b/.test(s) && guard < 20) {
    guard++;
    const match = s.match(/\\d?frac\b/);
    if (!match || match.index === undefined) break;
    const afterCmd = match.index + match[0].length;
    const num = readBracedGroup(s, afterCmd);
    if (!num) break;
    const den = readBracedGroup(s, num.endIndex);
    if (!den) break;
    s = `${s.slice(0, match.index)}((${num.content})/(${den.content}))${s.slice(den.endIndex)}`;
  }

  // Replace \sqrt[n]{x} and \sqrt{x}
  guard = 0;
  while (/\\sqrt\b/.test(s) && guard < 20) {
    guard++;
    const match = s.match(/\\sqrt\b/);
    if (!match || match.index === undefined) break;
    let idx = match.index + match[0].length;
    while (idx < s.length && /\s/.test(s[idx])) idx++;
    let rootDegree: string | null = null;
    if (s[idx] === '[') {
      const closeBracket = s.indexOf(']', idx + 1);
      if (closeBracket !== -1) {
        rootDegree = s.slice(idx + 1, closeBracket).trim();
        idx = closeBracket + 1;
      }
    }
    const arg = readBracedGroup(s, idx);
    if (!arg) break;
    const replacement = rootDegree
      ? `((${arg.content})^(1/(${rootDegree})))`
      : `sqrt(${arg.content})`;
    s = `${s.slice(0, match.index)}${replacement}${s.slice(arg.endIndex)}`;
  }

  // Replace standard LaTeX math functions, operators, and constants
  s = s
    .replace(/\\arcsin\b/g, 'asin')
    .replace(/\\arccos\b/g, 'acos')
    .replace(/\\arctan\b/g, 'atan')
    .replace(/\\(sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log|exp|abs|min|max)\b/g, '$1')
    .replace(/\\pi\b/g, 'pi')
    .replace(/\\cdot\b/g, '*')
    .replace(/\\times\b/g, '*')
    .replace(/\\div\b/g, '/')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')');

  return s;
}

function normalizeInput(raw: string): string {
  let s = latexToMathExpression(raw)
    .trim()
    .replace(/^y\s*=\s*/i, '')
    .replace(/^[a-zA-Z]\s*\(\s*x\s*\)\s*=\s*/, '')
    .replace(/\u2212/g, '-')
    .replace(/\u00d7/g, '*')
    .replace(/\u00b7/g, '*')
    .replace(/\u03c0/g, 'pi')
    .replace(/\u00b2/g, '^2')
    .replace(/\u00b3/g, '^3');

  // Support absolute value bars |expr| for simple single-level cases
  if (s.includes('|')) {
    s = s.replace(/\|([^|]+)\|/g, 'abs($1)');
  }
  return s;
}

function tokenize(expr: string): Token[] {
  const rawTokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Number literal (supports decimals and scientific notation like 1e-3)
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let hasDot = false;
      while (i < expr.length && (/[0-9]/.test(expr[i]) || (expr[i] === '.' && !hasDot))) {
        if (expr[i] === '.') hasDot = true;
        numStr += expr[i++];
      }
      if (numStr === '.') {
        throw new Error('Punto decimal aislado no válido.');
      }
      rawTokens.push({ type: 'number', value: numStr });
      continue;
    }

    // Identifier (variable, parameter, constant, or function name)
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        id += expr[i++];
      }
      rawTokens.push({ type: 'ident', value: id });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      rawTokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(' || ch === '[') {
      rawTokens.push({ type: 'lparen', value: '(' });
      i++;
      continue;
    }

    if (ch === ')' || ch === ']') {
      rawTokens.push({ type: 'rparen', value: ')' });
      i++;
      continue;
    }

    if (ch === ',') {
      rawTokens.push({ type: 'comma', value: ',' });
      i++;
      continue;
    }

    throw new Error(`Símbolo no reconocido: "${ch}"`);
  }

  // Insert implicit multiplication tokens (e.g. 2x -> 2*x, 3sin(x) -> 3*sin(x), (x+1)(x-1) -> (x+1)*(x-1))
  const tokens: Token[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const prev = tokens[tokens.length - 1];
    const curr = rawTokens[idx];

    if (prev) {
      const prevIsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.value.toLowerCase() in MATH_FUNCTIONS));

      const currStartsFactor =
        curr.type === 'number' || curr.type === 'ident' || curr.type === 'lparen';

      // Don't insert * between function name and its '('
      const isFunctionCall =
        prev.type === 'ident' &&
        prev.value.toLowerCase() in MATH_FUNCTIONS &&
        curr.type === 'lparen';

      if (prevIsValue && currStartsFactor && !isFunctionCall) {
        tokens.push({ type: 'op', value: '*' });
      }
    }

    tokens.push(curr);
  }

  return tokens;
}

class Parser {
  private pos = 0;
  private tokens: Token[];
  public params = new Set<string>();

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parse(): AstNode {
    if (this.tokens.length === 0) {
      throw new Error('La expresión está vacía.');
    }
    const node = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error(`Token inesperado "${this.tokens[this.pos].value}".`);
    }
    return node;
  }

  private parseAddSub(): AstNode {
    let left = this.parseMulDiv();
    while (this.peek()?.type === 'op' && (this.peek()?.value === '+' || this.peek()?.value === '-')) {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMulDiv();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseMulDiv(): AstNode {
    let left = this.parseUnary();
    while (this.peek()?.type === 'op' && (this.peek()?.value === '*' || this.peek()?.value === '/')) {
      const op = this.consume().value as '*' | '/';
      const right = this.parseUnary();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  private parseUnary(): AstNode {
    if (this.peek()?.type === 'op' && (this.peek()?.value === '+' || this.peek()?.value === '-')) {
      const op = this.consume().value as '+' | '-';
      const arg = this.parseUnary();
      return { kind: 'unary', op, arg };
    }
    return this.parsePower();
  }

  private parsePower(): AstNode {
    const base = this.parsePrimary();
    if (this.peek()?.type === 'op' && this.peek()?.value === '^') {
      this.consume();
      // Right-associative: 2^3^2 = 2^(3^2) and -x^2 = -(x^2) via parseUnary in exponent
      const exp = this.parseUnary();
      return { kind: 'binary', op: '^', left: base, right: exp };
    }
    return base;
  }

  private parsePrimary(): AstNode {
    const tok = this.peek();
    if (!tok) {
      throw new Error('Expresión incompleta.');
    }

    if (tok.type === 'number') {
      this.consume();
      return { kind: 'num', val: parseFloat(tok.value) };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const expr = this.parseAddSub();
      if (this.peek()?.type !== 'rparen') {
        throw new Error('Falta un paréntesis de cierre ")".');
      }
      this.consume();
      return expr;
    }

    if (tok.type === 'ident') {
      this.consume();
      const lower = tok.value.toLowerCase();

      if (lower in MATH_FUNCTIONS && this.peek()?.type === 'lparen') {
        this.consume(); // '('
        const args: AstNode[] = [];
        if (this.peek()?.type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek()?.type !== 'rparen') {
          throw new Error(`Falta ")" en la llamada a ${tok.value}(...).`);
        }
        this.consume();
        if (args.length === 0) {
          throw new Error(`La función ${tok.value}() requiere al menos un argumento.`);
        }
        return { kind: 'call', fn: lower, args };
      }

      if (lower in MATH_CONSTANTS) {
        return { kind: 'num', val: MATH_CONSTANTS[lower] };
      }

      if (lower === 'x' || lower === 't') {
        return { kind: 'var', name: 'x' };
      }

      // Free GeoGebra slider parameter (e.g. a, b, c, k, m, n)
      if (/^[a-zA-Z]$/.test(tok.value)) {
        this.params.add(tok.value);
        return { kind: 'var', name: tok.value };
      }

      throw new Error(`Identificador no reconocido: "${tok.value}".`);
    }

    throw new Error(`Token inesperado: "${tok.value}".`);
  }
}

function evalAst(node: AstNode, x: number, params: Record<string, number>): number {
  switch (node.kind) {
    case 'num':
      return node.val;
    case 'var':
      if (node.name === 'x') return x;
      return params[node.name] ?? 1;
    case 'unary': {
      const v = evalAst(node.arg, x, params);
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const l = evalAst(node.left, x, params);
      const r = evalAst(node.right, x, params);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return l / r;
        case '^':
          return Math.pow(l, r);
      }
    }
    case 'call': {
      const fn = MATH_FUNCTIONS[node.fn];
      const evaluatedArgs = node.args.map((a) => evalAst(a, x, params));
      return fn(...evaluatedArgs);
    }
  }
}

export function compileMathExpression(rawExpression: string): CompiledMathExpression {
  const normalized = normalizeInput(rawExpression);
  if (!normalized) {
    return {
      evaluate: () => NaN,
      parameters: [],
      error: 'Introduce una función en términos de x.',
    };
  }

  try {
    const tokens = tokenize(normalized);
    const parser = new Parser(tokens);
    const ast = parser.parse();
    const parameters = Array.from(parser.params).sort();

    return {
      evaluate: (x: number, params: Record<string, number> = {}) => evalAst(ast, x, params),
      parameters,
      error: null,
    };
  } catch (err) {
    return {
      evaluate: () => NaN,
      parameters: [],
      error: err instanceof Error ? err.message : 'Sintaxis matemática no válida.',
    };
  }
}

export function numericalDerivative(
  fn: (x: number) => number,
  x: number,
  h = 1e-5
): number {
  const y1 = fn(x + h);
  const y0 = fn(x - h);
  if (!Number.isFinite(y1) || !Number.isFinite(y0)) return NaN;
  return (y1 - y0) / (2 * h);
}

/**
 * Composite Simpson's Rule for fast, accurate definite integral calculation on [a, b]
 */
export function numericalDefiniteIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  intervals = 400
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return 0;
  const n = intervals % 2 === 0 ? intervals : intervals + 1;
  const h = (b - a) / n;
  let sum = 0;

  const fa = fn(a);
  const fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return NaN;
  sum += fa + fb;

  for (let i = 1; i < n; i++) {
    const xi = a + i * h;
    const yi = fn(xi);
    if (!Number.isFinite(yi)) return NaN;
    sum += (i % 2 === 0 ? 2 : 4) * yi;
  }

  return (sum * h) / 3;
}

export interface DetectedFeaturePoint {
  x: number;
  y: number;
  kind: 'root' | 'extrema' | 'yintercept';
  etiqueta: string;
}

function bisectZero(
  fn: (x: number) => number,
  left: number,
  right: number,
  iterations = 32
): number | null {
  let a = left;
  let b = right;
  let fa = fn(a);
  const fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
  if (Math.abs(fa) < 1e-10) return a;
  if (Math.abs(fb) < 1e-10) return b;
  if (fa * fb > 0) return null;

  for (let i = 0; i < iterations; i++) {
    const mid = (a + b) / 2;
    const fm = fn(mid);
    if (!Number.isFinite(fm)) return null;
    if (Math.abs(fm) < 1e-10) return mid;
    if (fa * fm <= 0) {
      b = mid;
    } else {
      a = mid;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

function roundNice(val: number): number {
  if (Math.abs(val) < 1e-6) return 0;
  return Math.round(val * 1000) / 1000;
}

/**
 * Automatically detects roots (f(x)=0), local extrema (f'(x)=0), and y-intercept within [xMin, xMax]
 */
export function detectNotablePoints(
  fn: (x: number) => number,
  xMin: number,
  xMax: number
): DetectedFeaturePoint[] {
  const results: DetectedFeaturePoint[] = [];
  const samples = 420;
  const dx = (xMax - xMin) / samples;
  const dedupeTol = Math.max(1e-3, (xMax - xMin) / 250);

  const pushUnique = (pt: DetectedFeaturePoint) => {
    const exists = results.some(
      (r) => Math.abs(r.x - pt.x) < dedupeTol && Math.abs(r.y - pt.y) < dedupeTol * 2
    );
    if (!exists && results.length < 14) {
      results.push(pt);
    }
  };

  // Y-intercept if x=0 is inside view
  if (xMin <= 0 && xMax >= 0) {
    const y0 = fn(0);
    if (Number.isFinite(y0) && Math.abs(y0) < 1e6) {
      pushUnique({
        x: 0,
        y: roundNice(y0),
        kind: 'yintercept',
        etiqueta: `Corte Y (0, ${roundNice(y0)})`,
      });
    }
  }

  let prevX = xMin;
  let prevY = fn(prevX);
  let prevD = numericalDerivative(fn, prevX);

  for (let i = 1; i <= samples; i++) {
    const x = xMin + i * dx;
    const y = fn(x);
    const d = numericalDerivative(fn, x);

    // Sign change in f(x) -> potential root (filter out vertical asymptote jumps)
    if (
      Number.isFinite(prevY) &&
      Number.isFinite(y) &&
      Math.abs(y - prevY) < (xMax - xMin) * 20 &&
      prevY * y <= 0
    ) {
      const rootX = bisectZero(fn, prevX, x);
      if (rootX !== null) {
        const checkY = fn(rootX);
        if (Number.isFinite(checkY) && Math.abs(checkY) < 1e-2) {
          const rx = roundNice(rootX);
          pushUnique({
            x: rx,
            y: 0,
            kind: 'root',
            etiqueta: `Raíz (${rx}, 0)`,
          });
        }
      }
    }

    // Sign change in f'(x) -> potential local maximum or minimum
    if (
      Number.isFinite(prevD) &&
      Number.isFinite(d) &&
      Math.abs(d - prevD) < 500 &&
      prevD * d < 0
    ) {
      const extX = bisectZero((t) => numericalDerivative(fn, t), prevX, x, 26);
      if (extX !== null) {
        const extY = fn(extX);
        if (Number.isFinite(extY) && Math.abs(extY) < 1e6) {
          const ex = roundNice(extX);
          const ey = roundNice(extY);
          const isMax = prevD > 0 && d < 0;
          pushUnique({
            x: ex,
            y: ey,
            kind: 'extrema',
            etiqueta: `${isMax ? 'Máx.' : 'Mín.'} (${ex}, ${ey})`,
          });
        }
      }
    }

    prevX = x;
    prevY = y;
    prevD = d;
  }

  return results;
}
