import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { MathBlock, MathBlockType, MathDocument } from '../types/math';
import type { RenderedSvgFormula } from '../utils/mathjaxRenderer';

interface LatexEditorPanelProps {
  doc: MathDocument;
  svgMap: Record<string, RenderedSvgFormula | null>;
  onChangeTitle: (titulo: string) => void;
  onUpdateBlock: (id: string, patch: Partial<MathBlock>) => void;
  onAddBlock: (tipo: MathBlockType) => void;
  onRemoveBlock: (id: string) => void;
  onMoveBlock: (id: string, direction: 'up' | 'down') => void;
}

const BLOCK_TYPE_OPTIONS: { value: MathBlockType; label: string }[] = [
  { value: 'texto', label: 'Texto introductorio' },
  { value: 'paso_calculo', label: 'Paso de cálculo' },
  { value: 'formula_bloque', label: 'Fórmula en bloque' },
  { value: 'resultado_final', label: 'Resultado final' },
];

export function LatexEditorPanel({
  doc,
  svgMap,
  onChangeTitle,
  onUpdateBlock,
  onAddBlock,
  onRemoveBlock,
  onMoveBlock,
}: LatexEditorPanelProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-6">
      <div>
        <label
          htmlFor="doc-title-input"
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Título del documento
        </label>
        <input
          id="doc-title-input"
          type="text"
          value={doc.titulo}
          onChange={(e) => onChangeTitle(e.target.value)}
          className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-sm font-semibold text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          placeholder="Título del problema o fórmula..."
        />
      </div>

      <div className="space-y-4">
        {doc.bloques.map((block, index) => {
          const rendered = svgMap[block.id];

          return (
            <div
              key={block.id}
              className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                    #{index + 1}
                  </span>
                  <select
                    aria-label={`Tipo de bloque ${index + 1}`}
                    value={block.tipo}
                    onChange={(e) =>
                      onUpdateBlock(block.id, {
                        tipo: e.target.value as MathBlockType,
                      })
                    }
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {BLOCK_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMoveBlock(block.id, 'up')}
                    aria-label="Subir bloque"
                    className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-35 transition-colors"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === doc.bloques.length - 1}
                    onClick={() => onMoveBlock(block.id, 'down')}
                    aria-label="Bajar bloque"
                    className="rounded p-1.5 text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-35 transition-colors"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={doc.bloques.length <= 1}
                    onClick={() => onRemoveBlock(block.id)}
                    aria-label="Eliminar bloque"
                    className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-35 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Explicación en español
                </label>
                <textarea
                  rows={2}
                  value={block.contenido_texto}
                  onChange={(e) =>
                    onUpdateBlock(block.id, { contenido_texto: e.target.value })
                  }
                  placeholder="Texto explicativo opcional..."
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 leading-relaxed focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-y"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Código LaTeX puro (sin delimitadores $$)
                </label>
                <textarea
                  rows={2}
                  value={block.latex}
                  onChange={(e) =>
                    onUpdateBlock(block.id, { latex: e.target.value })
                  }
                  spellCheck={false}
                  placeholder="Ej.: \int_{0}^{4} (x^2 + 3x)\,\mathrm{d}x"
                  className="w-full rounded-md border border-slate-200 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 leading-relaxed focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 resize-y"
                />
              </div>

              {rendered && (
                <div className="rounded-md border border-slate-200/80 bg-white px-4 py-3">
                  <span className="block text-[11px] font-medium text-slate-400 mb-1.5">
                    Vista previa SVG en tiempo real
                  </span>
                  <div
                    className="math-svg-container overflow-x-auto text-center py-0.5"
                    dangerouslySetInnerHTML={{ __html: rendered.svgMarkup }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
        <button
          type="button"
          onClick={() => onAddBlock('paso_calculo')}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Añadir paso de cálculo</span>
        </button>
        <button
          type="button"
          onClick={() => onAddBlock('formula_bloque')}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Añadir fórmula</span>
        </button>
      </div>
    </div>
  );
}
