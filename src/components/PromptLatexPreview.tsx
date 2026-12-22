import { useEffect, useMemo, useState } from 'react';
import { renderLatexToSvg } from '../utils/mathjaxRenderer';

interface PromptSegment {
  kind: 'text' | 'inline-math' | 'block-math';
  content: string;
}

const DELIMITED_MATH_REGEX =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\\$|[^$\n])+?\$)/g;

const BARE_LATEX_COMMAND_REGEX =
  /\\(d?frac|int|iint|oint|sum|prod|lim|sqrt|sin|cos|tan|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|cdot|times|div|pm|mp|leq|geq|neq|approx|infty|to|rightarrow|left|right|pi|theta|alpha|beta|gamma|delta|lambda|sigma|omega|partial|nabla|mathrm|vec|hat|bar|overline|binom|begin)\b/;

/**
 * Splits a user prompt into plain text and LaTeX math segments.
 * Handles explicit delimiters ($$...$$, \[...\], $...$, \(...\)) AND bare LaTeX prompts without delimiters.
 */
export function parsePromptSegments(prompt: string): { hasLatex: boolean; segments: PromptSegment[] } {
  const trimmed = prompt.trim();
  if (!trimmed) return { hasLatex: false, segments: [] };

  // 1. Check explicit LaTeX delimiters first
  const matches = Array.from(trimmed.matchAll(DELIMITED_MATH_REGEX));
  if (matches.length > 0) {
    const segments: PromptSegment[] = [];
    let lastIndex = 0;

    for (const m of matches) {
      const idx = m.index ?? 0;
      if (idx > lastIndex) {
        segments.push({ kind: 'text', content: trimmed.slice(lastIndex, idx) });
      }
      const token = m[0];
      if (token.startsWith('$$') && token.endsWith('$$')) {
        segments.push({ kind: 'block-math', content: token.slice(2, -2).trim() });
      } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
        segments.push({ kind: 'block-math', content: token.slice(2, -2).trim() });
      } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
        segments.push({ kind: 'inline-math', content: token.slice(2, -2).trim() });
      } else if (token.startsWith('$') && token.endsWith('$')) {
        segments.push({ kind: 'inline-math', content: token.slice(1, -1).trim() });
      }
      lastIndex = idx + token.length;
    }

    if (lastIndex < trimmed.length) {
      segments.push({ kind: 'text', content: trimmed.slice(lastIndex) });
    }

    return { hasLatex: true, segments };
  }

  // 2. No explicit delimiters: detect bare LaTeX commands (e.g. \int_0^4 (x^2+3x)\,dx)
  if (BARE_LATEX_COMMAND_REGEX.test(trimmed)) {
    // Check if the prompt looks like a pure bare LaTeX expression (no long Spanish prose words)
    const strippedCommands = trimmed
      .replace(/\\[a-zA-Z]+/g, ' ')
      .replace(/[0-9^_{}()[\]+\-*/=.,:;!|<>]/g, ' ');
    const proseWords = strippedCommands
      .split(/\s+/)
      .filter((w) => w.length >= 4 && /^[a-zA-ZáéíóúÁÉÍÓÚñÑ]+$/.test(w));

    if (proseWords.length <= 1) {
      return {
        hasLatex: true,
        segments: [{ kind: 'block-math', content: trimmed }],
      };
    }

    // Mixed prose + bare LaTeX fragment: extract contiguous bare LaTeX spans starting at a backslash command
    const bareSpanRegex =
      /(\\(?:d?frac|int|sum|prod|lim|sqrt|left|begin)[^{}\n]*(?:\{[^{}]*\}|\([^()]*\)|[_^](?:\{[^{}]*\}|[a-zA-Z0-9])|[^\s,.])*(?:\s*(?:[+\-*/=^_]|\\(?:cdot|times|to|infty|sin|cos|tan|ln|log|pi|mathrm|mathrm\{d\}|d?frac|sqrt|left|right|,|;)[a-zA-Z0-9{}()[\]^_\\]*|\([a-zA-Z0-9+\-*/^_.\s]+\)|dx|dt|dy))*)/g;

    const bareMatches = Array.from(trimmed.matchAll(bareSpanRegex));
    if (bareMatches.length > 0) {
      const segments: PromptSegment[] = [];
      let lastIndex = 0;
      for (const m of bareMatches) {
        const idx = m.index ?? 0;
        if (idx > lastIndex) {
          segments.push({ kind: 'text', content: trimmed.slice(lastIndex, idx) });
        }
        segments.push({ kind: 'inline-math', content: m[0].trim() });
        lastIndex = idx + m[0].length;
      }
      if (lastIndex < trimmed.length) {
        segments.push({ kind: 'text', content: trimmed.slice(lastIndex) });
      }
      return { hasLatex: true, segments };
    }

    return {
      hasLatex: true,
      segments: [{ kind: 'block-math', content: trimmed }],
    };
  }

  return { hasLatex: false, segments: [] };
}

interface PromptLatexPreviewProps {
  prompt: string;
}

export function PromptLatexPreview({ prompt }: PromptLatexPreviewProps) {
  const parsed = useMemo(() => parsePromptSegments(prompt), [prompt]);
  const [renderedMap, setRenderedMap] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!parsed.hasLatex) {
      setRenderedMap({});
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const next: Record<number, string> = {};
      for (let i = 0; i < parsed.segments.length; i++) {
        const seg = parsed.segments[i];
        if (seg.kind === 'text' || !seg.content) continue;
        try {
          const res = await renderLatexToSvg(seg.content, seg.kind === 'block-math', '#0f172a');
          if (res) {
            next[i] = res.svgMarkup;
          }
        } catch {
          // Ignore incomplete LaTeX syntax while user is actively typing
        }
      }
      if (!cancelled) {
        setRenderedMap(next);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [parsed]);

  if (!parsed.hasLatex) return null;

  return (
    <div
      aria-label="Vista previa en vivo del código LaTeX en el enunciado"
      className="rounded-lg border border-indigo-200/80 bg-indigo-50/40 px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-semibold text-indigo-900">
          LaTeX detectado en el enunciado (vista previa)
        </span>
      </div>
      <div className="text-sm text-slate-800 leading-relaxed space-y-2 overflow-x-auto">
        {parsed.segments.map((seg, idx) => {
          if (seg.kind === 'text') {
            return (
              <span key={idx} className="whitespace-pre-wrap">
                {seg.content}
              </span>
            );
          }

          const svg = renderedMap[idx];
          if (seg.kind === 'block-math') {
            return (
              <div
                key={idx}
                className="math-svg-container py-1 text-center overflow-x-auto"
              >
                {svg ? (
                  <span dangerouslySetInnerHTML={{ __html: svg }} />
                ) : (
                  <code className="font-mono text-xs text-slate-500">{seg.content}</code>
                )}
              </div>
            );
          }

          return (
            <span
              key={idx}
              className="math-svg-container inline-block align-middle mx-0.5"
            >
              {svg ? (
                <span dangerouslySetInnerHTML={{ __html: svg }} />
              ) : (
                <code className="font-mono text-xs text-slate-500">{seg.content}</code>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
