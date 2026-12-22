import { useState } from 'react';
import { Check, Copy, Download, FileImage, Loader2 } from 'lucide-react';
import type { ExportBgMode, MathBlock, MathDocument, OutputContentMode } from '../types/math';
import { sanitizeLatex, type RenderedSvgFormula } from '../utils/mathjaxRenderer';
import {
  buildSingleBlockSvg,
  copyTextToClipboard,
  downloadBlob,
  renderSingleBlockToPngBlob,
  slugifyFilename,
} from '../utils/exporters';

interface MathPreviewPanelProps {
  doc: MathDocument;
  svgMap: Record<string, RenderedSvgFormula | null>;
  bgMode: ExportBgMode;
  contentMode: OutputContentMode;
  isGenerating: boolean;
  loadingPhase: string;
  isRenderingMath: boolean;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

export function MathPreviewPanel({
  doc,
  svgMap,
  bgMode,
  contentMode,
  isGenerating,
  loadingPhase,
  isRenderingMath,
  onNotify,
}: MathPreviewPanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);

  if (isGenerating) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[420px] rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <Loader2 className="h-8 w-8 text-indigo-600 animate-spin mb-4" aria-hidden="true" />
        <p className="text-base font-semibold text-slate-900">
          Analizando lenguaje natural y verificando rigor matemático...
        </p>
        <p className="mt-1.5 text-sm text-slate-500 max-w-md">
          {loadingPhase ||
            'Generando estructura LaTeX y comprobando resultados exactos con Nerdamer CAS.'}
        </p>
      </div>
    );
  }

  const baseName = slugifyFilename(doc.titulo);
  const isCalcOnly = contentMode === 'solo_calculos';

  const markDone = (key: string) => {
    setDoneKey(key);
    setTimeout(() => {
      setDoneKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const handleDownloadStepPng = async (
    block: MathBlock,
    stepLabel: string | null,
    fileSlug: string
  ) => {
    const key = `${block.id}-png`;
    if (busyKey) return;
    setBusyKey(key);
    try {
      const rendered = svgMap[block.id] ?? null;
      const blob = await renderSingleBlockToPngBlob(
        block,
        isCalcOnly ? null : stepLabel,
        rendered,
        bgMode
      );
      downloadBlob(blob, `${baseName}-${fileSlug}-300dpi.png`);
      markDone(key);
      onNotify(
        'success',
        `${stepLabel || 'Bloque'} descargado en PNG`,
        `Guardado en alta resolución 300 DPI (${baseName}-${fileSlug}-300dpi.png).`
      );
    } catch (err) {
      onNotify('error', 'Error al descargar paso', err instanceof Error ? err.message : '');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDownloadStepSvg = (
    block: MathBlock,
    stepLabel: string | null,
    fileSlug: string
  ) => {
    const rendered = svgMap[block.id];
    if (!rendered) return;
    const key = `${block.id}-svg`;
    try {
      const svg = buildSingleBlockSvg(rendered, stepLabel || doc.titulo);
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      downloadBlob(blob, `${baseName}-${fileSlug}.svg`);
      markDone(key);
      onNotify(
        'success',
        `${stepLabel || 'Fórmula'} descargada en SVG`,
        `Vector puro transparente (${baseName}-${fileSlug}.svg).`
      );
    } catch (err) {
      onNotify('error', 'Error al descargar SVG', err instanceof Error ? err.message : '');
    }
  };

  const handleCopyStepLatex = async (block: MathBlock, stepLabel: string | null) => {
    const tex = sanitizeLatex(block.latex);
    if (!tex) return;
    const key = `${block.id}-tex`;
    try {
      await copyTextToClipboard(`$$\n${tex}\n$$`);
      markDone(key);
      onNotify('success', `LaTeX copiado (${stepLabel || 'Fórmula'})`);
    } catch {
      onNotify('error', 'No se pudo copiar el código LaTeX.');
    }
  };

  const renderStepActions = (
    block: MathBlock,
    stepLabel: string | null,
    fileSlug: string,
    hasFormula: boolean
  ) => {
    const pngKey = `${block.id}-png`;
    const svgKey = `${block.id}-svg`;
    const texKey = `${block.id}-tex`;

    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={Boolean(busyKey)}
          onClick={() => handleDownloadStepPng(block, stepLabel, fileSlug)}
          className="inline-flex items-center gap-1 rounded border border-slate-200/90 bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap"
          title="Descargar este paso en PNG 300 DPI"
        >
          {busyKey === pngKey ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : doneKey === pngKey ? (
            <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
          ) : (
            <FileImage className="h-3 w-3" aria-hidden="true" />
          )}
          <span>PNG</span>
        </button>

        {hasFormula && (
          <>
            <button
              type="button"
              onClick={() => handleDownloadStepSvg(block, stepLabel, fileSlug)}
              className="inline-flex items-center gap-1 rounded border border-slate-200/90 bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap"
              title="Descargar esta fórmula en SVG vectorial"
            >
              {doneKey === svgKey ? (
                <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
              ) : (
                <Download className="h-3 w-3" aria-hidden="true" />
              )}
              <span>SVG</span>
            </button>

            <button
              type="button"
              onClick={() => handleCopyStepLatex(block, stepLabel)}
              className="inline-flex items-center gap-1 rounded border border-slate-200/90 bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-white hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap"
              title="Copiar código LaTeX de este paso"
            >
              {doneKey === texKey ? (
                <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              <span>TeX</span>
            </button>
          </>
        )}
      </div>
    );
  };

  let stepCounter = 0;

  return (
    <div
      className={`rounded-xl border border-slate-200 p-6 sm:p-8 transition-colors ${
        bgMode === 'transparent' ? 'transparent-checkerboard' : 'bg-white'
      }`}
    >
      <article className="max-w-3xl mx-auto">
        <header className="pb-4 border-b border-slate-200/90 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {doc.titulo || 'Documento matemático'}
            </h2>
            {isRenderingMath && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                <span>Actualizando fórmulas vectoriales SVG...</span>
              </p>
            )}
          </div>
          <span className="text-xs text-slate-500">
            {contentMode === 'solo_calculos'
              ? 'Modo: Solo cálculos'
              : contentMode === 'solo_resultado'
                ? 'Modo: Solo resultado final'
                : 'Modo: Explicaciones y cálculos'}
          </span>
        </header>

        <div className="mt-6 space-y-5">
          {doc.bloques.map((block, idx) => {
            const rendered = svgMap[block.id];
            const text = block.contenido_texto.trim();
            const hasFormula = Boolean(rendered);

            if (block.tipo === 'paso_calculo') {
              stepCounter++;
              const label = `Paso ${stepCounter}`;
              const slug = `paso-${stepCounter}`;
              return (
                <div
                  key={block.id}
                  className="rounded-lg border border-slate-200/90 bg-slate-50/90 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-semibold text-indigo-700 tabular-nums">
                      {isCalcOnly ? `Cálculo ${stepCounter}` : label}
                    </span>
                    {renderStepActions(block, isCalcOnly ? `Cálculo ${stepCounter}` : label, slug, hasFormula)}
                  </div>
                  {text && (
                    <p className="text-[15px] leading-relaxed text-slate-700">
                      {text}
                    </p>
                  )}
                  {rendered && (
                    <div
                      className="math-svg-container mt-3 overflow-x-auto py-1.5 text-center"
                      dangerouslySetInnerHTML={{ __html: rendered.svgMarkup }}
                    />
                  )}
                </div>
              );
            }

            if (block.tipo === 'resultado_final') {
              const label = 'Resultado final';
              return (
                <div
                  key={block.id}
                  className="rounded-lg border border-emerald-200 bg-emerald-50/85 p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span className="text-xs font-bold text-emerald-800">
                      {label}
                    </span>
                    {renderStepActions(block, label, 'resultado-final', hasFormula)}
                  </div>
                  {text && (
                    <p className="text-[15px] leading-relaxed text-slate-800">
                      {text}
                    </p>
                  )}
                  {rendered && (
                    <div
                      className="math-svg-container mt-3 overflow-x-auto py-1.5 text-center"
                      dangerouslySetInnerHTML={{ __html: rendered.svgMarkup }}
                    />
                  )}
                </div>
              );
            }

            if (block.tipo === 'formula_bloque') {
              const label = `Fórmula ${idx + 1}`;
              return (
                <div
                  key={block.id}
                  className="rounded-lg border border-slate-200/90 bg-white/95 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                      {label}
                    </span>
                    {renderStepActions(block, label, `formula-${idx + 1}`, hasFormula)}
                  </div>
                  {text && (
                    <p className="text-[15px] leading-relaxed text-slate-700 mb-3">
                      {text}
                    </p>
                  )}
                  {rendered && (
                    <div
                      className="math-svg-container overflow-x-auto py-1.5 text-center"
                      dangerouslySetInnerHTML={{ __html: rendered.svgMarkup }}
                    />
                  )}
                </div>
              );
            }

            // 'texto' block (introductory explanation / planteamiento)
            const introLabel = idx === 0 ? 'Planteamiento' : `Bloque ${idx + 1}`;
            return (
              <div
                key={block.id}
                className="rounded-lg border border-slate-200/70 bg-white/70 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    {introLabel}
                  </span>
                  {renderStepActions(block, introLabel, `bloque-${idx + 1}`, hasFormula)}
                </div>
                {text && (
                  <p className="text-[15px] leading-relaxed text-slate-700">
                    {text}
                  </p>
                )}
                {rendered && (
                  <div
                    className="math-svg-container overflow-x-auto py-1.5 text-center"
                    dangerouslySetInnerHTML={{ __html: rendered.svgMarkup }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </article>
    </div>
  );
}
