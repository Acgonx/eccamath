import nerdamer from 'nerdamer';
import type { CasVerificationReport, MathVerificationPayload } from '../types/math';

const EPSILON = 1e-6;
const SYMBOLIC_EPSILON = 1e-5;
const TEST_VALUES = [1.37, 2.19, 0.73, 3.11];

function cleanExpression(raw: string): string {
  return raw
    .trim()
    .replace(/^`+|`+$/g, '')
    .replace(/\u2212/g, '-')
    .replace(/\u00d7/g, '*')
    .replace(/\s+/g, ' ');
}

function splitTopLevelArgs(inner: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of inner) {
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;

    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/**
 * Nerdamer v2 expects defint(expr, variable, lower, upper).
 * If an expression arrives in v1 order defint(expr, lower, upper, variable),
 * rewrite it automatically so both conventions evaluate cleanly.
 */
function normalizeDefintSyntax(expr: string): string {
  const match = expr.match(/^defint\(([\s\S]*)\)$/i);
  if (!match) return expr;

  const args = splitTopLevelArgs(match[1]);
  if (args.length !== 4) return expr;

  const [integrand, arg2, arg3, arg4] = args;
  const isPlainVar = (s: string) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(s.trim());

  // v1 format: defint(expr, a, b, x) -> v2 format: defint(expr, x, a, b)
  if (!isPlainVar(arg2) && isPlainVar(arg4)) {
    return `defint(${integrand}, ${arg4}, ${arg2}, ${arg3})`;
  }
  return expr;
}

function splitCollectionList(expr: string): string[] | null {
  const trimmed = expr.trim();
  const isBracket = trimmed.startsWith('[') && trimmed.endsWith(']');
  const isBrace = trimmed.startsWith('{') && trimmed.endsWith('}');
  if (!isBracket && !isBrace) {
    return null;
  }
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return [];
  return splitTopLevelArgs(inner);
}

function tryNumericEval(expr: string, subs?: Record<string, number>): number | null {
  try {
    const parsed = nerdamer(expr);
    const evaluated = subs ? parsed.evaluate(subs) : parsed.evaluate();

    const directVal = Number(evaluated.valueOf());
    if (Number.isFinite(directVal)) {
      return directVal;
    }

    if ('toDecimal' in evaluated && typeof evaluated.toDecimal === 'function') {
      const decNum = Number(evaluated.toDecimal());
      if (Number.isFinite(decNum)) {
        return decNum;
      }
    }

    const txtNum = Number(evaluated.text());
    if (Number.isFinite(txtNum)) {
      return txtNum;
    }

    return null;
  } catch {
    return null;
  }
}

function areSingleExpressionsEquivalent(exprA: string, exprB: string): boolean {
  const a = cleanExpression(exprA);
  const b = cleanExpression(exprB);
  if (!a || !b) return false;
  if (a.replace(/\s+/g, '') === b.replace(/\s+/g, '')) return true;

  // 1. Exact algebraic difference via expand()
  try {
    const diffExpanded = nerdamer(`(${a}) - (${b})`).expand().text();
    if (diffExpanded === '0') {
      return true;
    }
  } catch {
    // continue to simplify / numeric fallback
  }

  // 2. Exact algebraic difference via simplify()
  try {
    const diffSimplified = nerdamer(`simplify((${a}) - (${b}))`).text();
    if (diffSimplified === '0') {
      return true;
    }
  } catch {
    // continue to numeric fallback
  }

  // 3. Numerical equivalence check (tolerance 1e-6 for constants, 1e-5 for multi-point symbolic)
  try {
    const varsA = nerdamer(a).variables();
    const varsB = nerdamer(b).variables();
    const allVars = Array.from(new Set([...varsA, ...varsB]));

    if (allVars.length === 0) {
      const valA = tryNumericEval(a);
      const valB = tryNumericEval(b);
      if (valA !== null && valB !== null) {
        const tol = Math.max(EPSILON, EPSILON * Math.max(Math.abs(valA), Math.abs(valB)));
        return Math.abs(valA - valB) <= tol;
      }
      return false;
    }

    let validSamples = 0;
    for (let i = 0; i < TEST_VALUES.length; i++) {
      const subs: Record<string, number> = {};
      allVars.forEach((v, idx) => {
        subs[v] = TEST_VALUES[(i + idx) % TEST_VALUES.length];
      });
      const valA = tryNumericEval(a, subs);
      const valB = tryNumericEval(b, subs);
      if (valA === null || valB === null) continue;
      validSamples++;
      const tol = Math.max(
        SYMBOLIC_EPSILON,
        SYMBOLIC_EPSILON * Math.max(Math.abs(valA), Math.abs(valB))
      );
      if (Math.abs(valA - valB) > tol) {
        return false;
      }
    }
    return validSamples >= 2;
  } catch {
    return false;
  }
}

export function areNerdamerResultsEquivalent(casReal: string, geminiResult: string): boolean {
  const listA = splitCollectionList(casReal);
  const listB = splitCollectionList(geminiResult);

  // Solution sets from solve(), e.g. {3, -1/2} vs [-1/2, 3]
  if (listA && listB) {
    if (listA.length !== listB.length) return false;
    const matched = new Array<boolean>(listB.length).fill(false);
    for (const itemA of listA) {
      let found = false;
      for (let j = 0; j < listB.length; j++) {
        if (!matched[j] && areSingleExpressionsEquivalent(itemA, listB[j])) {
          matched[j] = true;
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    return true;
  }

  // Single solution inside brackets/braces vs bare scalar, e.g. {5} vs 5
  if (listA && listA.length === 1 && !listB) {
    return areSingleExpressionsEquivalent(listA[0], geminiResult);
  }
  if (listB && listB.length === 1 && !listA) {
    return areSingleExpressionsEquivalent(casReal, listB[0]);
  }

  return areSingleExpressionsEquivalent(casReal, geminiResult);
}

export interface RawCasCheck {
  outcome: 'verified' | 'mismatch' | 'symbolic';
  casResult: string | null;
  geminiResult: string | null;
  expressionUsed: string | null;
  reason?: string;
}

export function evaluateWithCas(verificacion: MathVerificationPayload): RawCasCheck {
  if (!verificacion || !verificacion.es_verificable) {
    return {
      outcome: 'symbolic',
      casResult: null,
      geminiResult: null,
      expressionUsed: null,
      reason: 'Fórmula teórica o simbólica no evaluable de forma determinista.',
    };
  }

  const rawExpr = cleanExpression(verificacion.expresion_nerdamer || '');
  const expr = normalizeDefintSyntax(rawExpr);
  const geminiRes = cleanExpression(verificacion.resultado_gemini_nerdamer || '');

  if (!expr || !geminiRes) {
    return {
      outcome: 'symbolic',
      casResult: null,
      geminiResult: geminiRes || null,
      expressionUsed: expr || null,
      reason: 'Sin expresión CAS completa para evaluación automática.',
    };
  }

  try {
    const evaluated = nerdamer(expr);
    const casReal = evaluated.text();

    const normalizedInput = expr.replace(/\s+/g, '');
    const normalizedOutput = casReal.replace(/\s+/g, '');
    if (
      /^(defint|integrate|diff|limit|solve)\(/i.test(normalizedOutput) &&
      normalizedOutput === normalizedInput
    ) {
      return {
        outcome: 'symbolic',
        casResult: null,
        geminiResult: geminiRes,
        expressionUsed: expr,
        reason: 'Nerdamer no dispone de regla simbólica cerrada para esta expresión.',
      };
    }

    const matches = areNerdamerResultsEquivalent(casReal, geminiRes);
    if (matches) {
      return {
        outcome: 'verified',
        casResult: casReal,
        geminiResult: geminiRes,
        expressionUsed: expr,
      };
    }

    return {
      outcome: 'mismatch',
      casResult: casReal,
      geminiResult: geminiRes,
      expressionUsed: expr,
      reason: `Discrepancia entre el resultado calculado por CAS (${casReal}) y el propuesto (${geminiRes}).`,
    };
  } catch (err) {
    return {
      outcome: 'symbolic',
      casResult: null,
      geminiResult: geminiRes,
      expressionUsed: expr,
      reason:
        err instanceof Error
          ? `Sintaxis fuera de alcance CAS: ${err.message}`
          : 'Sintaxis no evaluable por Nerdamer.',
    };
  }
}

export function buildVerificationReport(
  check: RawCasCheck,
  retriesPerformed: number
): CasVerificationReport {
  if (check.outcome === 'verified') {
    const retryNote =
      retriesPerformed > 0
        ? ` Autocorrección aplicada (${retriesPerformed} ${retriesPerformed === 1 ? 'reintento' : 'reintentos'}).`
        : '';
    return {
      state: 'verified',
      label: 'Verificado matemáticamente (CAS)',
      detail: `Nerdamer confirmó ${check.expressionUsed} = ${check.casResult}.${retryNote}`,
      casResult: check.casResult,
      geminiResult: check.geminiResult,
      expressionUsed: check.expressionUsed,
      retriesPerformed,
    };
  }

  if (check.outcome === 'mismatch') {
    return {
      state: 'mismatch',
      label: 'Discrepancia detectada por CAS',
      detail: `Tras ${retriesPerformed} reintentos, Nerdamer obtiene ${check.casResult} frente a ${check.geminiResult}. Revisa los pasos manualmente.`,
      casResult: check.casResult,
      geminiResult: check.geminiResult,
      expressionUsed: check.expressionUsed,
      retriesPerformed,
    };
  }

  return {
    state: 'symbolic',
    label: 'Expresión simbólica / No evaluable automáticamente',
    detail: check.reason || 'Expresión teórica o formal sin cálculo numérico/algebraico directo.',
    casResult: null,
    geminiResult: check.geminiResult,
    expressionUsed: check.expressionUsed,
    retriesPerformed,
  };
}
