import { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileArchive,
  FileCode,
  FileImage,
  FileText,
  Image as ImageIcon,
  Loader2,
  Terminal,
} from 'lucide-react';
import type { ExportBgMode, MathDocument, OutputContentMode } from '../types/math';
import type { RenderedSvgFormula } from '../utils/mathjaxRenderer';
import {
  buildCompositeSvg,
  buildDocxBlob,
  buildPureLatex,
  buildSelfContainedHtmlSnippet,
  buildStandaloneHtmlFile,
  buildStepsZipBlob,
  copyTextToClipboard,
  downloadBlob,
  renderDocumentToPngBlob,
  slugifyFilename,
} from '../utils/exporters';

interface ExportToolbarProps {
  doc: MathDocument;
  svgMap: Record<string, RenderedSvgFormula | null>;
  bgMode: ExportBgMode;
  contentMode: OutputContentMode;
  onChangeContentMode: (mode: OutputContentMode) => void;
  disabled: boolean;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

type ExportActionId =
  | 'copy-html'
  | 'dl-html'
  | 'dl-svg'
  | 'copy-svg'
  | 'dl-png'
  | 'copy-png'
  | 'dl-docx'
  | 'copy-latex'
  | 'dl-zip';

export function ExportToolbar({
  doc,
  svgMap,
  bgMode,
  contentMode,
  onChangeContentMode,
  disabled,
  onNotify,
}: ExportToolbarProps) {
  const [busyAction, setBusyAction] = useState<ExportActionId | null>(null);
  const [recentDone, setRecentDone] = useState<ExportActionId | null>(null);

  const baseName = slugifyFilename(doc.titulo);

  const markDone = (action: ExportActionId) => {
    setRecentDone(action);
    setTimeout(() => {
      setRecentDone((current) => (current === action ? null : current));
    }, 1800);
  };

  const runAction = async (action: ExportActionId, handler: () => Promise<void>) => {
    if (disabled || busyAction) return;
    setBusyAction(action);
    try {
      await handler();
      markDone(action);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error inesperado al exportar.';
      onNotify('error', 'Error en la exportación', msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyHtmlSnippet = () =>
    runAction('copy-html', async () => {
      const snippet = buildSelfContainedHtmlSnippet(doc, svgMap);
      await copyTextToClipboard(snippet);
      onNotify(
        'success',
        'HTML autocontenido copiado',
        'Incluye estilos inline y SVGs vectoriales listos para incrustar sin dependencias.'
      );
    });

  const handleDownloadHtml = () =>
    runAction('dl-html', async () => {
      const html = buildStandaloneHtmlFile(doc, svgMap);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      downloadBlob(blob, `${baseName}.html`);
      onNotify(
        'success',
        'Archivo .html descargado',
        `Guardado como ${baseName}.html listo para abrir offline o imprimir.`
      );
    });

  const handleDownloadSvg = () =>
    runAction('dl-svg', async () => {
      const svg = buildCompositeSvg(doc, svgMap);
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      downloadBlob(blob, `${baseName}.svg`);
      onNotify(
        'success',
        'SVG vectorial descargado',
        `Bloque de fórmulas exportado con fondo transparente (${baseName}.svg).`
      );
    });

  const handleCopySvg = () =>
    runAction('copy-svg', async () => {
      const svg = buildCompositeSvg(doc, svgMap);
      await copyTextToClipboard(svg);
      onNotify(
        'success',
        'Código SVG copiado',
        'Vector con viewBox ajustado y fondo transparente copiado al portapapeles.'
      );
    });

  const handleDownloadPng = () =>
    runAction('dl-png', async () => {
      const blob = await renderDocumentToPngBlob(doc, svgMap, bgMode);
      downloadBlob(blob, `${baseName}-300dpi.png`);
      onNotify(
        'success',
        'PNG 300 DPI descargado',
        bgMode === 'transparent'
          ? 'Imagen 3x exportada con fondo transparente.'
          : 'Imagen 3x exportada con fondo blanco sólido.'
      );
    });

  const handleCopyPng = () =>
    runAction('copy-png', async () => {
      const blob = await renderDocumentToPngBlob(doc, svgMap, bgMode);
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        downloadBlob(blob, `${baseName}-300dpi.png`);
        onNotify(
          'info',
          'Portapapeles de imagen restringido',
          'Tu navegador no permite copiar PNG directo aquí; se ha descargado el archivo 300 DPI.'
        );
        return;
      }
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        onNotify(
          'success',
          'PNG 300 DPI copiado al portapapeles',
          'Pégalo directamente con Ctrl+V / Cmd+V en Google Docs, Word o presentaciones.'
        );
      } catch {
        downloadBlob(blob, `${baseName}-300dpi.png`);
        onNotify(
          'info',
          'Descarga alternativa completada',
          'El entorno bloqueó el copiado binario al portapapeles; se descargó el PNG 300 DPI.'
        );
      }
    });

  const handleDownloadDocx = () =>
    runAction('dl-docx', async () => {
      const blob = await buildDocxBlob(doc, svgMap);
      downloadBlob(blob, `${baseName}.docx`);
      onNotify(
        'success',
        'Documento Word (.docx) descargado',
        'Compatible con Microsoft Word y Google Docs con fórmulas incrustadas en alta resolución.'
      );
    });

  const handleCopyLatex = () =>
    runAction('copy-latex', async () => {
      const tex = buildPureLatex(doc);
      await copyTextToClipboard(tex);
      onNotify(
        'success',
        'Código LaTeX puro copiado',
        'Formateado con delimitadores $$ ... $$ para Overleaf, Markdown o Notion.'
      );
    });

  const handleDownloadStepsZip = () =>
    runAction('dl-zip', async () => {
      const blob = await buildStepsZipBlob(doc, svgMap, bgMode, contentMode !== 'solo_calculos');
      downloadBlob(blob, `${baseName}-pasos-1-a-1.zip`);
      onNotify(
        'success',
        'Paquete ZIP de pasos descargado',
        `Incluye ${doc.bloques.length} archivos individuales en PNG 300 DPI y SVG vectorial.`
      );
    });

  const renderIcon = (action: ExportActionId, DefaultIcon: typeof Copy) => {
    if (busyAction === action) {
      return <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />;
    }
    if (recentDone === action) {
      return <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />;
    }
    return <DefaultIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  };

  const btnBase =
    'inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600';

  return (
    <section
      id="exportacion"
      aria-label="Barra de herramientas de exportación"
      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-800">
            Contenido a mostrar y exportar
          </span>
          <div
            role="group"
            aria-label="Filtro de contenido de salida"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 border border-slate-200/70"
          >
            <button
              type="button"
              onClick={() => onChangeContentMode('completo')}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                contentMode === 'completo'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mostrar y exportar explicaciones paso a paso y cálculos"
            >
              Pasos y cálculos
            </button>
            <button
              type="button"
              onClick={() => onChangeContentMode('solo_calculos')}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                contentMode === 'solo_calculos'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mostrar y exportar únicamente las expresiones matemáticas sin explicaciones en texto"
            >
              Solo cálculos
            </button>
            <button
              type="button"
              onClick={() => onChangeContentMode('solo_resultado')}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                contentMode === 'solo_resultado'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Mostrar y exportar únicamente el resultado final"
            >
              Solo resultado
            </button>
          </div>
        </div>

        <span className="text-xs text-slate-500">
          PNG 300 DPI · {bgMode === 'transparent' ? 'Transparente' : 'Blanco sólido'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
        <button
          type="button"
          disabled={disabled || Boolean(busyAction)}
          onClick={handleCopyHtmlSnippet}
          className={btnBase}
          title="Copiar fragmento <div> con estilos inline y SVGs ya renderizados"
        >
          {renderIcon('copy-html', Code2)}
          <span>Copiar HTML</span>
        </button>

        <button
          type="button"
          disabled={disabled || Boolean(busyAction)}
          onClick={handleDownloadHtml}
          className={btnBase}
          title="Descargar documento HTML5 completo listo para abrir offline o imprimir"
        >
          {renderIcon('dl-html', FileCode)}
          <span>Descargar .html</span>
        </button>

        <div className="inline-flex items-center rounded-md border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            disabled={disabled || Boolean(busyAction)}
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
            title="Descargar fórmulas en archivo .svg vectorial transparente"
          >
            {renderIcon('dl-svg', Download)}
            <span>SVG</span>
          </button>
          <button
            type="button"
            disabled={disabled || Boolean(busyAction)}
            onClick={handleCopySvg}
            className="inline-flex items-center gap-1 border-l border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
            title="Copiar código SVG vectorial al portapapeles"
            aria-label="Copiar SVG al portapapeles"
          >
            {renderIcon('copy-svg', Copy)}
          </button>
        </div>

        <div className="inline-flex items-center rounded-md border border-slate-200 bg-white overflow-hidden">
          <button
            type="button"
            disabled={disabled || Boolean(busyAction)}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
            title="Descargar imagen PNG 300 DPI (escala 3x)"
          >
            {renderIcon('dl-png', FileImage)}
            <span>PNG 300 DPI</span>
          </button>
          <button
            type="button"
            disabled={disabled || Boolean(busyAction)}
            onClick={handleCopyPng}
            className="inline-flex items-center gap-1 border-l border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
            title="Copiar PNG 300 DPI al portapapeles para pegar en Word o Google Docs"
          >
            {renderIcon('copy-png', ImageIcon)}
            <span>Copiar</span>
          </button>
        </div>

        <button
          type="button"
          disabled={disabled || Boolean(busyAction)}
          onClick={handleDownloadStepsZip}
          className={btnBase}
          title="Descargar cada paso separado en archivos individuales PNG 300 DPI y SVG dentro de un .zip"
        >
          {renderIcon('dl-zip', FileArchive)}
          <span>Pasos 1 a 1 (.zip)</span>
        </button>

        <button
          type="button"
          disabled={disabled || Boolean(busyAction)}
          onClick={handleDownloadDocx}
          className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100/80 hover:border-indigo-300 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          title="Exportar documento .docx compatible con Microsoft Word y Google Docs"
        >
          {renderIcon('dl-docx', FileText)}
          <span>Word (.docx)</span>
        </button>

        <button
          type="button"
          disabled={disabled || Boolean(busyAction)}
          onClick={handleCopyLatex}
          className={btnBase}
          title="Copiar todo el código LaTeX formateado con $$ ... $$"
        >
          {renderIcon('copy-latex', Terminal)}
          <span>Copiar LaTeX</span>
        </button>
      </div>
    </section>
  );
}
