export interface RenderedSvgFormula {
  svgMarkup: string;
  widthPx: number;
  heightPx: number;
  viewBox: string;
}

const EX_TO_PX = 8.6;

export function sanitizeLatex(raw: string): string {
  let clean = (raw || '').trim();
  // Strip outer display or inline delimiters if user typed them in manual editor
  if (clean.startsWith('$$') && clean.endsWith('$$') && clean.length > 4) {
    clean = clean.slice(2, -2).trim();
  } else if (clean.startsWith('\\[') && clean.endsWith('\\]') && clean.length > 4) {
    clean = clean.slice(2, -2).trim();
  } else if (clean.startsWith('$') && clean.endsWith('$') && clean.length > 2) {
    clean = clean.slice(1, -1).trim();
  }
  return clean;
}

export async function waitForMathJax(timeoutMs = 10000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (window.MathJax?.tex2svgPromise) {
      if (window.MathJax.startup?.promise) {
        await window.MathJax.startup.promise;
      }
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  throw new Error('MathJax no terminó de cargar. Comprueba tu conexión a internet y recarga la página.');
}

function parseExDimension(val: string | null, fallbackPx: number): number {
  if (!val) return fallbackPx;
  const exMatch = val.match(/^([\d.]+)ex$/i);
  if (exMatch) {
    return Math.max(8, parseFloat(exMatch[1]) * EX_TO_PX);
  }
  const pxMatch = val.match(/^([\d.]+)(px)?$/i);
  if (pxMatch) {
    return Math.max(8, parseFloat(pxMatch[1]));
  }
  return fallbackPx;
}

export async function renderLatexToSvg(
  latex: string,
  display = true,
  inkColor = '#0f172a'
): Promise<RenderedSvgFormula | null> {
  const clean = sanitizeLatex(latex);
  if (!clean) return null;

  await waitForMathJax();
  if (!window.MathJax?.tex2svgPromise) {
    throw new Error('El motor SVG de MathJax no está disponible.');
  }

  const wrapper = await window.MathJax.tex2svgPromise(clean, { display });
  const svgEl = wrapper.querySelector('svg');
  if (!svgEl) return null;

  const cloned = svgEl.cloneNode(true) as SVGSVGElement;
  const viewBox = cloned.getAttribute('viewBox') || '0 0 1000 500';
  const widthPx = parseExDimension(cloned.getAttribute('width'), 240);
  const heightPx = parseExDimension(cloned.getAttribute('height'), 36);

  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  cloned.setAttribute('width', `${Math.round(widthPx * 100) / 100}`);
  cloned.setAttribute('height', `${Math.round(heightPx * 100) / 100}`);
  cloned.removeAttribute('focusable');
  cloned.removeAttribute('role');

  // Ensure explicit stroke/fill color so standalone SVGs, Canvas 2D, and Word always render cleanly
  cloned.style.color = inkColor;
  cloned.style.verticalAlign = 'middle';
  cloned.style.maxWidth = '100%';
  cloned.style.height = 'auto';

  const serialized = new XMLSerializer()
    .serializeToString(cloned)
    .replaceAll('currentColor', inkColor);

  return {
    svgMarkup: serialized,
    widthPx,
    heightPx,
    viewBox,
  };
}
