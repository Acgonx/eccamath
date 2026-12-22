import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileImage,
  Grid3X3,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingUp,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ExportBgMode,
  GraphConfigPayload,
  GraphFunctionItem,
  GraphIntegralArea,
  GraphPointItem,
  GraphViewport,
} from '../types/math';
import {
  compileMathExpression,
  detectNotablePoints,
  numericalDefiniteIntegral,
  numericalDerivative,
} from '../utils/mathEvaluator';
import { downloadBlob, slugifyFilename } from '../utils/exporters';

const CURVE_PALETTE = [
  '#4338ca', // Indigo
  '#059669', // Emerald
  '#e11d48', // Rose
  '#d97706', // Amber
  '#0284c7', // Sky
  '#7c3aed', // Violet
];

const QUICK_CURVE_PRESETS = [
  { label: 'a·sin(b·x) + c', expr: 'a*sin(b*x) + c' },
  { label: 'x³ - 3x', expr: 'x^3 - 3*x' },
  { label: 'e^(-x²)', expr: 'exp(-x^2)' },
  { label: '1 / x', expr: '1/x' },
  { label: 'ln(x)', expr: 'ln(x)' },
];

const SVG_W = 760;
const SVG_H = 460;

const DEFAULT_VIEWPORT: GraphViewport = {
  xMin: -8,
  xMax: 8,
  yMin: -5,
  yMax: 5,
};

interface GraphingStudioProps {
  graphConfig: GraphConfigPayload | null | undefined;
  docTitle: string;
  bgMode: ExportBgMode;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

function calculateNiceStep(range: number, targetTicks = 8): number {
  if (!Number.isFinite(range) || range <= 0) return 1;
  const rough = range / targetTicks;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow10;
  if (norm < 1.5) return 1 * pow10;
  if (norm < 3.5) return 2 * pow10;
  if (norm < 7.5) return 5 * pow10;
  return 10 * pow10;
}

function formatAxisTick(val: number): string {
  if (Math.abs(val) < 1e-10) return '0';
  if (Math.abs(val) >= 10000 || Math.abs(val) < 0.001) {
    return val.toExponential(1);
  }
  const rounded = Math.round(val * 10000) / 10000;
  return String(rounded);
}

function formatReadout(val: number): string {
  if (!Number.isFinite(val)) return 'indef.';
  if (Math.abs(val) < 1e-8) return '0';
  return (Math.round(val * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
}

function buildInitialFunctions(config: GraphConfigPayload | null | undefined): GraphFunctionItem[] {
  if (config?.disponible && config.funciones?.length) {
    return config.funciones.map((f, idx) => ({
      id: `fn-${idx}-${Date.now()}`,
      expresion: f.expresion,
      etiqueta: f.etiqueta || `${String.fromCharCode(102 + idx)}(x)`,
      color: CURVE_PALETTE[idx % CURVE_PALETTE.length],
      visible: true,
      showDerivative: false,
    }));
  }
  return [
    {
      id: 'fn-default-0',
      expresion: 'x^3 - 3*x',
      etiqueta: 'f(x) = x³ - 3x',
      color: CURVE_PALETTE[0],
      visible: true,
      showDerivative: false,
    },
  ];
}

function buildInitialPoints(config: GraphConfigPayload | null | undefined): GraphPointItem[] {
  if (config?.disponible && config.puntos?.length) {
    return config.puntos.map((p, idx) => ({
      id: `pt-${idx}-${Date.now()}`,
      x: p.x,
      y: p.y,
      etiqueta: p.etiqueta || `P${idx + 1} (${p.x}, ${p.y})`,
      color: '#0f172a',
    }));
  }
  return [];
}

function buildInitialIntegral(config: GraphConfigPayload | null | undefined): GraphIntegralArea {
  if (config?.disponible && config.area_integral) {
    return {
      enabled: true,
      expresion: config.area_integral.expresion,
      desde: config.area_integral.desde,
      hasta: config.area_integral.hasta,
    };
  }
  return {
    enabled: false,
    expresion: config?.funciones?.[0]?.expresion || 'x^3 - 3*x',
    desde: 0,
    hasta: 2,
  };
}

function sanitizeViewport(dom: GraphViewport | undefined): GraphViewport {
  if (
    !dom ||
    !Number.isFinite(dom.xMin) ||
    !Number.isFinite(dom.xMax) ||
    !Number.isFinite(dom.yMin) ||
    !Number.isFinite(dom.yMax) ||
    dom.xMax <= dom.xMin ||
    dom.yMax <= dom.yMin
  ) {
    return { ...DEFAULT_VIEWPORT };
  }
  return { ...dom };
}

export function GraphingStudio({
  graphConfig,
  docTitle,
  bgMode,
  onNotify,
}: GraphingStudioProps) {
  const [functions, setFunctions] = useState<GraphFunctionItem[]>(() =>
    buildInitialFunctions(graphConfig)
  );
  const [points, setPoints] = useState<GraphPointItem[]>(() => buildInitialPoints(graphConfig));
  const [integral, setIntegral] = useState<GraphIntegralArea>(() =>
    buildInitialIntegral(graphConfig)
  );
  const [viewport, setViewport] = useState<GraphViewport>(() =>
    sanitizeViewport(graphConfig?.disponible ? graphConfig.dominio : undefined)
  );
  const [homeViewport, setHomeViewport] = useState<GraphViewport>(() =>
    sanitizeViewport(graphConfig?.disponible ? graphConfig.dominio : undefined)
  );

  const [params, setParams] = useState<Record<string, number>>({
    a: 1,
    b: 1,
    c: 0,
    k: 1,
    m: 1,
    n: 1,
  });
  const [animatingParam, setAnimatingParam] = useState<string | null>(null);

  const [showGrid, setShowGrid] = useState(true);
  const [showTangent, setShowTangent] = useState(false);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [selectedFnIndex, setSelectedFnIndex] = useState(0);

  const [newExpr, setNewExpr] = useState('');
  const [newPtX, setNewPtX] = useState('');
  const [newPtY, setNewPtY] = useState('');
  const [newPtLabel, setNewPtLabel] = useState('');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startViewport: GraphViewport;
  } | null>(null);

  // Sync whenever Gemini produces a new graphConfig
  useEffect(() => {
    if (!graphConfig?.disponible) return;
    const nextFns = buildInitialFunctions(graphConfig);
    const nextPts = buildInitialPoints(graphConfig);
    const nextInt = buildInitialIntegral(graphConfig);
    const nextView = sanitizeViewport(graphConfig.dominio);

    setFunctions(nextFns);
    setPoints(nextPts);
    setIntegral(nextInt);
    setViewport(nextView);
    setHomeViewport(nextView);
    setSelectedFnIndex(0);
    setAnimatingParam(null);
  }, [graphConfig]);

  // Animate a GeoGebra slider parameter smoothly when Play is active
  useEffect(() => {
    if (!animatingParam) return;
    let rafId = 0;
    let direction = 1;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      setParams((prev) => {
        const current = prev[animatingParam] ?? 1;
        let next = current + direction * dt * 1.6;
        if (next >= 5) {
          next = 5;
          direction = -1;
        } else if (next <= -5) {
          next = -5;
          direction = 1;
        }
        return { ...prev, [animatingParam]: Math.round(next * 100) / 100 };
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [animatingParam]);

  // Compile all functions safely
  const compiledFunctions = useMemo(
    () =>
      functions.map((fn) => ({
        item: fn,
        compiled: compileMathExpression(fn.expresion),
      })),
    [functions]
  );

  // Collect all active free parameters (a, b, c, k...) across all functions
  const activeParameters = useMemo(() => {
    const set = new Set<string>();
    for (const entry of compiledFunctions) {
      entry.compiled.parameters.forEach((p) => set.add(p));
    }
    return Array.from(set).sort();
  }, [compiledFunctions]);

  // Coordinate conversions
  const xToPx = (x: number) => ((x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * SVG_W;
  const yToPx = (y: number) => ((viewport.yMax - y) / (viewport.yMax - viewport.yMin)) * SVG_H;
  const pxToX = (px: number) => viewport.xMin + (px / SVG_W) * (viewport.xMax - viewport.xMin);

  // Compute grid ticks
  const { xTicks, yTicks, xMinorStep, yMinorStep } = useMemo(() => {
    const xRange = viewport.xMax - viewport.xMin;
    const yRange = viewport.yMax - viewport.yMin;
    const xStep = calculateNiceStep(xRange, 8);
    const yStep = calculateNiceStep(yRange, 6);

    const xt: number[] = [];
    const firstX = Math.ceil(viewport.xMin / xStep) * xStep;
    for (let x = firstX; x <= viewport.xMax + xStep * 0.001; x += xStep) {
      xt.push(Math.abs(x) < xStep * 1e-6 ? 0 : x);
    }

    const yt: number[] = [];
    const firstY = Math.ceil(viewport.yMin / yStep) * yStep;
    for (let y = firstY; y <= viewport.yMax + yStep * 0.001; y += yStep) {
      yt.push(Math.abs(y) < yStep * 1e-6 ? 0 : y);
    }

    return {
      xTicks: xt,
      yTicks: yt,
      xMinorStep: xStep / 2,
      yMinorStep: yStep / 2,
    };
  }, [viewport]);

  // Sample curves into SVG path strings with vertical-asymptote / NaN breaking
  const sampledPaths = useMemo(() => {
    const SAMPLES = 720;
    const yRange = viewport.yMax - viewport.yMin;
    const yClampLimit = yRange * 4;

    const sampleToPath = (evalFn: (x: number) => number): string => {
      const segments: string[] = [];
      let inSegment = false;
      let prevPy = 0;

      for (let i = 0; i <= SAMPLES; i++) {
        const x = viewport.xMin + (i / SAMPLES) * (viewport.xMax - viewport.xMin);
        const y = evalFn(x);

        if (!Number.isFinite(y) || Math.abs(y) > Math.max(1e6, yClampLimit * 20)) {
          inSegment = false;
          continue;
        }

        const px = xToPx(x);
        const py = yToPx(y);

        // Break across steep vertical asymptotes (e.g. tan(x), 1/x)
        if (inSegment && Math.abs(py - prevPy) > SVG_H * 0.85) {
          inSegment = false;
        }

        if (!inSegment) {
          segments.push(`M ${px.toFixed(2)} ${py.toFixed(2)}`);
          inSegment = true;
        } else {
          segments.push(`L ${px.toFixed(2)} ${py.toFixed(2)}`);
        }
        prevPy = py;
      }

      return segments.join(' ');
    };

    return compiledFunctions.map(({ item, compiled }) => {
      if (!item.visible || compiled.error) {
        return { item, pathD: '', derivPathD: '' };
      }
      const evalWithParams = (x: number) => compiled.evaluate(x, params);
      const pathD = sampleToPath(evalWithParams);
      const derivPathD = item.showDerivative
        ? sampleToPath((x) => numericalDerivative(evalWithParams, x))
        : '';
      return { item, pathD, derivPathD };
    });
  }, [compiledFunctions, params, viewport]);

  // Definite integral shaded polygon & numeric area value
  const integralVisual = useMemo(() => {
    if (!integral.enabled) return null;
    const targetExpr =
      integral.expresion.trim() || functions[selectedFnIndex]?.expresion || functions[0]?.expresion;
    if (!targetExpr) return null;

    const compiled = compileMathExpression(targetExpr);
    if (compiled.error) return null;

    const a = Number(integral.desde);
    const b = Number(integral.hasta);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;

    const evalFn = (x: number) => compiled.evaluate(x, params);
    const areaValue = numericalDefiniteIntegral(evalFn, a, b);

    const low = Math.min(a, b);
    const high = Math.max(a, b);
    const steps = 220;
    const baseY = yToPx(0);
    const pts: string[] = [`${xToPx(low).toFixed(2)},${baseY.toFixed(2)}`];

    for (let i = 0; i <= steps; i++) {
      const x = low + (i / steps) * (high - low);
      const y = evalFn(x);
      if (Number.isFinite(y)) {
        const clampedPy = Math.max(-SVG_H, Math.min(SVG_H * 2, yToPx(y)));
        pts.push(`${xToPx(x).toFixed(2)},${clampedPy.toFixed(2)}`);
      }
    }
    pts.push(`${xToPx(high).toFixed(2)},${baseY.toFixed(2)}`);

    return {
      polygonPoints: pts.join(' '),
      areaValue,
      xA: xToPx(a),
      xB: xToPx(b),
      yA: yToPx(evalFn(a)),
      yB: yToPx(evalFn(b)),
      baseY,
      a,
      b,
    };
  }, [integral, functions, selectedFnIndex, params, viewport]);

  // Active traced function & hover cursor evaluation
  const activeCompiled = compiledFunctions[selectedFnIndex] || compiledFunctions[0];
  const hoverMetrics = useMemo(() => {
    if (hoverX === null || !activeCompiled || activeCompiled.compiled.error) return null;
    const evalFn = (x: number) => activeCompiled.compiled.evaluate(x, params);
    const y = evalFn(hoverX);
    if (!Number.isFinite(y)) return null;
    const slope = numericalDerivative(evalFn, hoverX);

    // Tangent line endpoints across viewport
    let tangentLine: { x1: number; y1: number; x2: number; y2: number } | null = null;
    if (showTangent && Number.isFinite(slope)) {
      const yAtLeft = y + slope * (viewport.xMin - hoverX);
      const yAtRight = y + slope * (viewport.xMax - hoverX);
      tangentLine = {
        x1: xToPx(viewport.xMin),
        y1: yToPx(yAtLeft),
        x2: xToPx(viewport.xMax),
        y2: yToPx(yAtRight),
      };
    }

    return {
      x: hoverX,
      y,
      slope,
      px: xToPx(hoverX),
      py: yToPx(y),
      color: activeCompiled.item.color,
      tangentLine,
    };
  }, [hoverX, activeCompiled, params, showTangent, viewport]);

  // Pan & Zoom handlers
  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: { ...viewport },
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();

    if (dragStateRef.current?.active) {
      const dxPx = ((e.clientX - dragStateRef.current.startClientX) / rect.width) * SVG_W;
      const dyPx = ((e.clientY - dragStateRef.current.startClientY) / rect.height) * SVG_H;

      const { xMin, xMax, yMin, yMax } = dragStateRef.current.startViewport;
      const dxMath = (dxPx / SVG_W) * (xMax - xMin);
      const dyMath = (dyPx / SVG_H) * (yMax - yMin);

      setViewport({
        xMin: xMin - dxMath,
        xMax: xMax - dxMath,
        yMin: yMin + dyMath,
        yMax: yMax + dyMath,
      });
      return;
    }

    const relPx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    setHoverX(pxToX(relPx));
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragStateRef.current?.active) {
      dragStateRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    const factor = e.deltaY > 0 ? 1.15 : 1 / 1.15;
    const cursorMathX = viewport.xMin + relX * (viewport.xMax - viewport.xMin);
    const cursorMathY = viewport.yMax - relY * (viewport.yMax - viewport.yMin);

    const newW = Math.max(1e-3, Math.min(1e6, (viewport.xMax - viewport.xMin) * factor));
    const newH = Math.max(1e-3, Math.min(1e6, (viewport.yMax - viewport.yMin) * factor));

    setViewport({
      xMin: cursorMathX - relX * newW,
      xMax: cursorMathX + (1 - relX) * newW,
      yMax: cursorMathY + relY * newH,
      yMin: cursorMathY - (1 - relY) * newH,
    });
  };

  const zoomByFactor = (factor: number) => {
    const cx = (viewport.xMin + viewport.xMax) / 2;
    const cy = (viewport.yMin + viewport.yMax) / 2;
    const halfW = ((viewport.xMax - viewport.xMin) / 2) * factor;
    const halfH = ((viewport.yMax - viewport.yMin) / 2) * factor;
    setViewport({
      xMin: cx - halfW,
      xMax: cx + halfW,
      yMin: cy - halfH,
      yMax: cy + halfH,
    });
  };

  const handleResetView = () => {
    setViewport({ ...homeViewport });
  };

  const handleDetectNotablePoints = () => {
    if (!activeCompiled || activeCompiled.compiled.error) {
      onNotify('error', 'Función no válida', 'Corrige la expresión antes de analizar puntos notables.');
      return;
    }
    const evalFn = (x: number) => activeCompiled.compiled.evaluate(x, params);
    const found = detectNotablePoints(evalFn, viewport.xMin, viewport.xMax);
    if (found.length === 0) {
      onNotify(
        'info',
        'Sin puntos notables en este rango',
        'Amplía el dominio visible con el zoom para explorar raíces o extremos.'
      );
      return;
    }
    const stamp = Date.now();
    setPoints(
      found.map((pt, idx) => ({
        id: `auto-${stamp}-${idx}`,
        x: pt.x,
        y: pt.y,
        etiqueta: pt.etiqueta,
        color: pt.kind === 'root' ? '#059669' : pt.kind === 'extrema' ? '#e11d48' : '#4338ca',
      }))
    );
    onNotify(
      'success',
      `${found.length} puntos notables detectados`,
      'Se han marcado raíces, extremos relativos y corte con el eje Y en el plano.'
    );
  };

  const handleAddFunction = (exprOverride?: string) => {
    const expr = (exprOverride ?? newExpr).trim();
    if (!expr) return;
    const idx = functions.length;
    const fnLetter = String.fromCharCode(102 + (idx % 20));
    const item: GraphFunctionItem = {
      id: `fn-${Date.now()}-${idx}`,
      expresion: expr,
      etiqueta: `${fnLetter}(x) = ${expr}`,
      color: CURVE_PALETTE[idx % CURVE_PALETTE.length],
      visible: true,
      showDerivative: false,
    };
    setFunctions((prev) => [...prev, item]);
    setSelectedFnIndex(idx);
    if (!exprOverride) setNewExpr('');
  };

  const handleAddCustomPoint = () => {
    const x = parseFloat(newPtX);
    const y = parseFloat(newPtY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      onNotify('error', 'Coordenadas inválidas', 'Introduce valores numéricos válidos para x e y.');
      return;
    }
    const label = newPtLabel.trim() || `P (${x}, ${y})`;
    setPoints((prev) => [
      ...prev,
      { id: `user-pt-${Date.now()}`, x, y, etiqueta: label, color: '#0f172a' },
    ]);
    setNewPtX('');
    setNewPtY('');
    setNewPtLabel('');
  };

  const serializeGraphSvg = (withWhiteBg: boolean): string => {
    const svg = svgRef.current;
    if (!svg) throw new Error('Lienzo de gráfica no disponible.');
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(SVG_W));
    clone.setAttribute('height', String(SVG_H));
    // Remove transient cursor overlay elements
    clone.querySelectorAll('[data-transient="true"]').forEach((el) => el.remove());

    if (withWhiteBg) {
      const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bgRect.setAttribute('width', String(SVG_W));
      bgRect.setAttribute('height', String(SVG_H));
      bgRect.setAttribute('fill', '#ffffff');
      clone.insertBefore(bgRect, clone.firstChild);
    }

    return new XMLSerializer().serializeToString(clone);
  };

  const handleExportGraphSvg = () => {
    try {
      const svgMarkup = serializeGraphSvg(bgMode === 'white');
      const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
      const base = slugifyFilename(graphConfig?.titulo || docTitle, 'grafica');
      downloadBlob(blob, `${base}-grafica.svg`);
      onNotify('success', 'Gráfica SVG descargada', `Guardada como ${base}-grafica.svg.`);
    } catch (err) {
      onNotify('error', 'Error al exportar SVG', err instanceof Error ? err.message : '');
    }
  };

  const handleExportGraphPng = async () => {
    try {
      const svgMarkup = serializeGraphSvg(bgMode === 'white');
      const encoded = encodeURIComponent(svgMarkup).replace(/'/g, '%27').replace(/"/g, '%22');
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('No se pudo rasterizar la gráfica.'));
        i.src = `data:image/svg+xml;charset=utf-8,${encoded}`;
      });

      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = SVG_W * scale;
      canvas.height = SVG_H * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D no disponible.');
      ctx.scale(scale, scale);
      if (bgMode === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, SVG_W, SVG_H);
      }
      ctx.drawImage(img, 0, 0, SVG_W, SVG_H);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Error PNG'))), 'image/png');
      });
      const base = slugifyFilename(graphConfig?.titulo || docTitle, 'grafica');
      downloadBlob(blob, `${base}-grafica-300dpi.png`);
      onNotify(
        'success',
        'Gráfica PNG 300 DPI descargada',
        bgMode === 'transparent' ? 'Exportada con fondo transparente.' : 'Exportada con fondo blanco.'
      );
    } catch (err) {
      onNotify('error', 'Error al exportar PNG', err instanceof Error ? err.message : '');
    }
  };

  // Axis screen coordinates (clamped so labels remain visible when origin pans out)
  const originPxX = xToPx(0);
  const originPxY = yToPx(0);
  const xAxisVisible = originPxY >= 0 && originPxY <= SVG_H;
  const yAxisVisible = originPxX >= 0 && originPxX <= SVG_W;
  const xLabelY = Math.max(16, Math.min(SVG_H - 12, originPxY + 15));
  const yLabelX = Math.max(28, Math.min(SVG_W - 14, originPxX - 8));

  return (
    <div id="graficas" className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Top Interactive Graphing Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => zoomByFactor(0.75)}
            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            title="Acercar zoom"
            aria-label="Acercar zoom"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomByFactor(1.35)}
            className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            title="Alejar zoom"
            aria-label="Alejar zoom"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
            title="Restablecer encuadre"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Encuadrar</span>
          </button>
          <button
            type="button"
            onClick={() => setShowGrid((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              showGrid
                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
            title="Mostrar u ocultar cuadrícula cartesiana"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            <span>Cuadrícula</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTangent((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              showTangent
                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
            }`}
            title="Mostrar recta tangente en el cursor"
          >
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Tangente</span>
          </button>
          <button
            type="button"
            onClick={handleDetectNotablePoints}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
            title="Detectar raíces, máximos, mínimos y corte con el eje Y"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>Raíces y extremos</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportGraphSvg}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
            title="Descargar gráfica en formato SVG vectorial"
          >
            <Download className="h-3.5 w-3.5" />
            <span>SVG</span>
          </button>
          <button
            type="button"
            onClick={handleExportGraphPng}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap"
            title="Descargar gráfica en PNG 300 DPI"
          >
            <FileImage className="h-3.5 w-3.5" />
            <span>PNG 300 DPI</span>
          </button>
        </div>
      </div>

      {/* Interactive Cartesian SVG Stage */}
      <div
        className={`relative select-none border-b border-slate-200 ${
          bgMode === 'transparent' ? 'transparent-checkerboard' : 'bg-white'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto block cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragStateRef.current = null;
            setHoverX(null);
          }}
          onWheel={handleWheel}
          role="img"
          aria-label="Plano cartesiano interactivo de funciones matemáticas"
        >
          <defs>
            <clipPath id="cartesian-plot-clip">
              <rect x="0" y="0" width={SVG_W} height={SVG_H} />
            </clipPath>
          </defs>

          <g clipPath="url(#cartesian-plot-clip)">
            {/* Minor & Major Gridlines */}
            {showGrid && (
              <g>
                {/* Minor vertical */}
                {(() => {
                  const lines = [];
                  const startX = Math.ceil(viewport.xMin / xMinorStep) * xMinorStep;
                  for (let x = startX; x <= viewport.xMax; x += xMinorStep) {
                    const px = xToPx(x);
                    lines.push(
                      <line
                        key={`mx-${x.toFixed(5)}`}
                        x1={px}
                        y1={0}
                        x2={px}
                        y2={SVG_H}
                        stroke="#f1f5f9"
                        strokeWidth="1"
                      />
                    );
                  }
                  return lines;
                })()}
                {/* Minor horizontal */}
                {(() => {
                  const lines = [];
                  const startY = Math.ceil(viewport.yMin / yMinorStep) * yMinorStep;
                  for (let y = startY; y <= viewport.yMax; y += yMinorStep) {
                    const py = yToPx(y);
                    lines.push(
                      <line
                        key={`my-${y.toFixed(5)}`}
                        x1={0}
                        y1={py}
                        x2={SVG_W}
                        y2={py}
                        stroke="#f1f5f9"
                        strokeWidth="1"
                      />
                    );
                  }
                  return lines;
                })()}
                {/* Major vertical */}
                {xTicks.map((x) => {
                  const px = xToPx(x);
                  return (
                    <line
                      key={`gx-${x.toFixed(5)}`}
                      x1={px}
                      y1={0}
                      x2={px}
                      y2={SVG_H}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                  );
                })}
                {/* Major horizontal */}
                {yTicks.map((y) => {
                  const py = yToPx(y);
                  return (
                    <line
                      key={`gy-${y.toFixed(5)}`}
                      x1={0}
                      y1={py}
                      x2={SVG_W}
                      y2={py}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                  );
                })}
              </g>
            )}

            {/* Definite Integral Shaded Region */}
            {integralVisual && (
              <g>
                <polygon
                  points={integralVisual.polygonPoints}
                  fill="rgba(67, 56, 202, 0.16)"
                  stroke="none"
                />
                <line
                  x1={integralVisual.xA}
                  y1={integralVisual.baseY}
                  x2={integralVisual.xA}
                  y2={Number.isFinite(integralVisual.yA) ? integralVisual.yA : integralVisual.baseY}
                  stroke="#4338ca"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <line
                  x1={integralVisual.xB}
                  y1={integralVisual.baseY}
                  x2={integralVisual.xB}
                  y2={Number.isFinite(integralVisual.yB) ? integralVisual.yB : integralVisual.baseY}
                  stroke="#4338ca"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              </g>
            )}

            {/* Cartesian Axes */}
            {xAxisVisible && (
              <g>
                <line
                  x1={0}
                  y1={originPxY}
                  x2={SVG_W}
                  y2={originPxY}
                  stroke="#334155"
                  strokeWidth="1.6"
                />
                <polygon
                  points={`${SVG_W - 2},${originPxY} ${SVG_W - 10},${originPxY - 4} ${SVG_W - 10},${originPxY + 4}`}
                  fill="#334155"
                />
              </g>
            )}
            {yAxisVisible && (
              <g>
                <line
                  x1={originPxX}
                  y1={0}
                  x2={originPxX}
                  y2={SVG_H}
                  stroke="#334155"
                  strokeWidth="1.6"
                />
                <polygon
                  points={`${originPxX},2 ${originPxX - 4},10 ${originPxX + 4},10`}
                  fill="#334155"
                />
              </g>
            )}

            {/* Tick Marks & Numeric Labels */}
            <g fontFamily="IBM Plex Mono, monospace" fontSize="11" fill="#475569">
              {xTicks.map((x) => {
                if (x === 0) return null;
                const px = xToPx(x);
                if (px < 18 || px > SVG_W - 18) return null;
                return (
                  <g key={`tx-${x.toFixed(5)}`}>
                    {xAxisVisible && (
                      <line
                        x1={px}
                        y1={originPxY - 3.5}
                        x2={px}
                        y2={originPxY + 3.5}
                        stroke="#334155"
                        strokeWidth="1.2"
                      />
                    )}
                    <text
                      x={px}
                      y={xLabelY}
                      textAnchor="middle"
                      paintOrder="stroke"
                      stroke="#ffffff"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    >
                      {formatAxisTick(x)}
                    </text>
                  </g>
                );
              })}

              {yTicks.map((y) => {
                if (y === 0) return null;
                const py = yToPx(y);
                if (py < 14 || py > SVG_H - 14) return null;
                return (
                  <g key={`ty-${y.toFixed(5)}`}>
                    {yAxisVisible && (
                      <line
                        x1={originPxX - 3.5}
                        y1={py}
                        x2={originPxX + 3.5}
                        y2={py}
                        stroke="#334155"
                        strokeWidth="1.2"
                      />
                    )}
                    <text
                      x={yLabelX}
                      y={py + 4}
                      textAnchor="end"
                      paintOrder="stroke"
                      stroke="#ffffff"
                      strokeWidth="3"
                      strokeLinejoin="round"
                    >
                      {formatAxisTick(y)}
                    </text>
                  </g>
                );
              })}

              {xAxisVisible && yAxisVisible && (
                <text
                  x={originPxX - 8}
                  y={originPxY + 15}
                  textAnchor="end"
                  paintOrder="stroke"
                  stroke="#ffffff"
                  strokeWidth="3"
                >
                  0
                </text>
              )}
            </g>

            {/* Axis name indicators */}
            {xAxisVisible && (
              <text
                x={SVG_W - 14}
                y={Math.max(16, originPxY - 9)}
                fontFamily="DM Sans, sans-serif"
                fontSize="12"
                fontWeight="700"
                fontStyle="italic"
                fill="#0f172a"
                textAnchor="end"
              >
                x
              </text>
            )}
            {yAxisVisible && (
              <text
                x={Math.min(SVG_W - 16, originPxX + 10)}
                y={16}
                fontFamily="DM Sans, sans-serif"
                fontSize="12"
                fontWeight="700"
                fontStyle="italic"
                fill="#0f172a"
              >
                y
              </text>
            )}

            {/* Plotted Curves & Optional Derivative Overlays */}
            {sampledPaths.map(({ item, pathD, derivPathD }) => (
              <g key={item.id}>
                {derivPathD && (
                  <path
                    d={derivPathD}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="1.75"
                    strokeOpacity="0.6"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {pathD && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
              </g>
            ))}

            {/* Notable Points */}
            {points.map((pt) => {
              const px = xToPx(pt.x);
              const py = yToPx(pt.y);
              if (px < -10 || px > SVG_W + 10 || py < -10 || py > SVG_H + 10) return null;
              const labelAnchor = px > SVG_W - 140 ? 'end' : 'start';
              const dx = labelAnchor === 'end' ? -9 : 9;
              return (
                <g key={pt.id}>
                  <circle
                    cx={px}
                    cy={py}
                    r="4.5"
                    fill={pt.color || '#0f172a'}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text
                    x={px + dx}
                    y={py - 8}
                    textAnchor={labelAnchor}
                    fontFamily="DM Sans, sans-serif"
                    fontSize="11.5"
                    fontWeight="600"
                    fill="#0f172a"
                    paintOrder="stroke"
                    stroke="#ffffff"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                  >
                    {pt.etiqueta}
                  </text>
                </g>
              );
            })}

            {/* Transient Cursor Trace & Tangent Line */}
            {hoverMetrics && (
              <g data-transient="true">
                {hoverMetrics.tangentLine && (
                  <line
                    x1={hoverMetrics.tangentLine.x1}
                    y1={hoverMetrics.tangentLine.y1}
                    x2={hoverMetrics.tangentLine.x2}
                    y2={hoverMetrics.tangentLine.y2}
                    stroke="#e11d48"
                    strokeWidth="1.7"
                    strokeDasharray="5 4"
                  />
                )}
                <line
                  x1={hoverMetrics.px}
                  y1={0}
                  x2={hoverMetrics.px}
                  y2={SVG_H}
                  stroke="#94a3b8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={hoverMetrics.px}
                  cy={hoverMetrics.py}
                  r="5.5"
                  fill={hoverMetrics.color}
                  stroke="#ffffff"
                  strokeWidth="2.2"
                />
              </g>
            )}
          </g>
        </svg>

        {/* Live Coordinate & Slope Readout Overlay */}
        <div className="pointer-events-none absolute top-3 right-3 rounded-md border border-slate-200/90 bg-white/92 backdrop-blur-sm px-3 py-1.5 text-xs font-mono text-slate-800 shadow-sm tabular-nums">
          {hoverMetrics ? (
            <div className="flex items-center gap-3">
              <span>x = {formatReadout(hoverMetrics.x)}</span>
              <span>y = {formatReadout(hoverMetrics.y)}</span>
              <span className="text-slate-500">
                f&apos;(x) = {formatReadout(hoverMetrics.slope)}
              </span>
            </div>
          ) : (
            <span className="text-slate-500 font-sans">
              Arrastra para mover · Rueda para zoom
            </span>
          )}
        </div>
      </div>

      {/* GeoGebra Algebra Input & Controls Dock */}
      <div className="p-4 sm:p-5 space-y-5 bg-white">
        {/* Functions List */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold text-slate-800">
              Entrada algebraica de funciones
            </span>
            <span className="text-[11px] text-slate-500">
              Soporta parámetros libres (a, b, c, k), sin, cos, tan, sqrt, ln, exp, abs, pi, e
            </span>
          </div>

          <div className="space-y-2">
            {compiledFunctions.map(({ item, compiled }, idx) => {
              const isSelected = idx === selectedFnIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedFnIndex(idx)}
                  className={`flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
                    isSelected
                      ? 'border-indigo-200 bg-indigo-50/35'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFunctions((prev) =>
                        prev.map((f) => (f.id === item.id ? { ...f, visible: !f.visible } : f))
                      );
                    }}
                    aria-label={item.visible ? 'Ocultar función' : 'Mostrar función'}
                    className="shrink-0 rounded p-1 text-slate-500 hover:bg-white hover:text-slate-900"
                  >
                    {item.visible ? (
                      <Eye className="h-3.5 w-3.5" style={{ color: item.color }} />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>

                  <span
                    className="font-mono text-xs font-semibold shrink-0"
                    style={{ color: item.color }}
                  >
                    {String.fromCharCode(102 + (idx % 20))}(x) =
                  </span>

                  <div className="flex-1 min-w-[160px]">
                    <input
                      type="text"
                      value={item.expresion}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFunctions((prev) =>
                          prev.map((f) => (f.id === item.id ? { ...f, expresion: val } : f))
                        );
                      }}
                      spellCheck={false}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      placeholder="Ej.: x^2 + 3*x"
                    />
                    {compiled.error && (
                      <p className="mt-1 text-[11px] text-rose-600">{compiled.error}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setFunctions((prev) =>
                        prev.map((f) =>
                          f.id === item.id ? { ...f, showDerivative: !f.showDerivative } : f
                        )
                      );
                    }}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      item.showDerivative
                        ? 'border-indigo-300 bg-indigo-100/80 text-indigo-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                    }`}
                    title="Superponer derivada numérica f'(x) en línea discontinua"
                  >
                    f&apos;(x)
                  </button>

                  <button
                    type="button"
                    disabled={functions.length <= 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      setFunctions((prev) => prev.filter((f) => f.id !== item.id));
                      setSelectedFnIndex(0);
                    }}
                    aria-label="Eliminar función"
                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Add Function Bar + Quick Presets */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newExpr}
              onChange={(e) => setNewExpr(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddFunction();
                }
              }}
              spellCheck={false}
              placeholder="Añadir función (ej.: a*sin(b*x), cos(x), x^2 - 4)..."
              className="flex-1 min-w-[200px] rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="button"
              onClick={() => handleAddFunction()}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Añadir curva</span>
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1">Insertar rápido:</span>
            {QUICK_CURVE_PRESETS.map((preset) => (
              <button
                key={preset.expr}
                type="button"
                onClick={() => handleAddFunction(preset.expr)}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-800 transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic GeoGebra Parameter Sliders */}
        {activeParameters.length > 0 && (
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold text-slate-800">
                Deslizadores de parámetros (tipo GeoGebra)
              </span>
              <span className="text-[11px] text-slate-500">Rango [-5, 5]</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeParameters.map((paramName) => {
                const val = params[paramName] ?? 1;
                const isPlaying = animatingParam === paramName;
                return (
                  <div
                    key={paramName}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {paramName} = {val.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setAnimatingParam((curr) => (curr === paramName ? null : paramName))
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3 w-3" />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3" />
                            <span>Animar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <input
                      type="range"
                      min={-5}
                      max={5}
                      step={0.1}
                      value={val}
                      onChange={(e) =>
                        setParams((prev) => ({ ...prev, [paramName]: parseFloat(e.target.value) }))
                      }
                      aria-label={`Parámetro ${paramName}`}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Integral Shading & Custom Points Grid */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Definite Integral Shading Control */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Área de integral definida
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={integral.enabled}
                onClick={() =>
                  setIntegral((prev) => ({
                    ...prev,
                    enabled: !prev.enabled,
                    expresion:
                      prev.expresion ||
                      functions[selectedFnIndex]?.expresion ||
                      functions[0]?.expresion ||
                      '',
                  }))
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  integral.enabled ? 'bg-indigo-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-150 ${
                    integral.enabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {integral.enabled && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      Límite inferior (a)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={integral.desde}
                      onChange={(e) =>
                        setIntegral((prev) => ({ ...prev, desde: parseFloat(e.target.value) || 0 }))
                      }
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">
                      Límite superior (b)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={integral.hasta}
                      onChange={(e) =>
                        setIntegral((prev) => ({ ...prev, hasta: parseFloat(e.target.value) || 0 }))
                      }
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 tabular-nums"
                    />
                  </div>
                </div>
                {integralVisual && (
                  <div className="rounded bg-indigo-50/80 border border-indigo-200/80 px-2.5 py-1.5 font-mono text-xs text-indigo-950 tabular-nums">
                    ∫[{integralVisual.a}, {integralVisual.b}] f(x) dx ≈{' '}
                    <strong>{formatReadout(integralVisual.areaValue)}</strong>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Custom Points Control */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Puntos notables ({points.length})
              </span>
              {points.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPoints([])}
                  className="text-[11px] font-medium text-slate-500 hover:text-rose-700"
                >
                  Limpiar
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <input
                type="number"
                step="0.5"
                value={newPtX}
                onChange={(e) => setNewPtX(e.target.value)}
                placeholder="x"
                className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900"
              />
              <input
                type="number"
                step="0.5"
                value={newPtY}
                onChange={(e) => setNewPtY(e.target.value)}
                placeholder="y"
                className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900"
              />
              <button
                type="button"
                onClick={handleAddCustomPoint}
                className="inline-flex items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                <Sparkles className="h-3 w-3" />
                <span>Marcar</span>
              </button>
            </div>

            {points.length > 0 && (
              <div className="max-h-24 overflow-y-auto space-y-1 pr-1">
                {points.map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center justify-between gap-2 rounded bg-white border border-slate-200/80 px-2.5 py-1 text-[11px]"
                  >
                    <span className="font-mono text-slate-700 truncate tabular-nums">
                      {pt.etiqueta}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPoints((prev) => prev.filter((p) => p.id !== pt.id))}
                      aria-label={`Eliminar punto ${pt.etiqueta}`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
