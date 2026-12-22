import { useState } from 'react';
import { Loader2, MessageSquareWarning, Send, Undo2 } from 'lucide-react';

interface ResultCorrectionBarProps {
  isBusy: boolean;
  canUndo: boolean;
  historyCount: number;
  hasChemistry: boolean;
  onSubmitFeedback: (feedback: string) => Promise<void> | void;
  onUndo: () => void;
}

const QUICK_CORRECTIONS_MATH = [
  'Hay un error en el paso intermedio, revísalo',
  'Expresa el resultado como fracción exacta',
  'Añade más detalle didáctico en cada paso',
  'Simplifica el resultado final',
];

const QUICK_CORRECTIONS_CHEM = [
  'Revisa los enlaces y los pares libres de Lewis',
  'Corrige la nomenclatura IUPAC y tradicional',
  'Muestra la geometría molecular 3D con más claridad',
  'Añade los estados de oxidación paso a paso',
];

export function ResultCorrectionBar({
  isBusy,
  canUndo,
  historyCount,
  hasChemistry,
  onSubmitFeedback,
  onUndo,
}: ResultCorrectionBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [feedback, setFeedback] = useState('');

  const quickSuggestions = hasChemistry ? QUICK_CORRECTIONS_CHEM : QUICK_CORRECTIONS_MATH;

  const handleSubmit = async () => {
    const trimmed = feedback.trim();
    if (!trimmed || isBusy) return;
    await onSubmitFeedback(trimmed);
    setFeedback('');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-2 text-left text-xs font-semibold text-slate-800 hover:text-indigo-700 transition-colors"
        >
          <MessageSquareWarning className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
          <span>¿Hay algún error o quieres corregir el resultado?</span>
        </button>

        <div className="flex items-center gap-2">
          {canUndo && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Volver a la versión anterior del resultado"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Deshacer ({historyCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {expanded ? 'Ocultar' : 'Indicar corrección'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 border-t border-slate-200 space-y-3">
          <p className="text-xs text-slate-600 leading-relaxed">
            Explica con lenguaje natural qué está mal o qué deseas modificar (un signo, un paso, la notación, los enlaces químicos o la gráfica). El resultado se corregirá y volverá a verificarse con el motor CAS.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {quickSuggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={isBusy}
                onClick={() => setFeedback(suggestion)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-800 transition-colors disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              rows={2}
              value={feedback}
              disabled={isBusy}
              onChange={(e) => setFeedback(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ej.: Te has equivocado en el signo del segundo paso, debe ser menos 3x, o cambia el enlace simple a doble..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-y"
            />
            <button
              type="button"
              disabled={isBusy || !feedback.trim()}
              onClick={handleSubmit}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 self-end sm:self-stretch"
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Corrigiendo...</span>
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Aplicar corrección</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
