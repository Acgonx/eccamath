import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Code2,
  Eye,
  FlaskConical,
  LineChart,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
} from 'lucide-react';
import type {
  AttachmentAnalysisMode,
  CasVerificationReport,
  ChemistryPayload,
  DetailLevel,
  ExportBgMode,
  GraphConfigPayload,
  MathBlock,
  MathBlockType,
  MathDocument,
  MathVerificationPayload,
  OutputContentMode,
  PreparedDocumentAttachment,
  ToastMessage,
} from './types/math';
import { EXAMPLE_PROMPTS, INITIAL_DEMO_DOCUMENT } from './data/examples';
import { buildVerificationReport, evaluateWithCas } from './utils/casVerifier';
import { renderLatexToSvg, type RenderedSvgFormula } from './utils/mathjaxRenderer';
import { filterDocumentByContentMode } from './utils/exporters';
import { formatFormulaUnicode } from './utils/chemistryEngine';
import { VerificationBanner } from './components/VerificationBanner';
import { ExportToolbar } from './components/ExportToolbar';
import { MathPreviewPanel } from './components/MathPreviewPanel';
import { LatexEditorPanel } from './components/LatexEditorPanel';
import { GraphingStudio } from './components/GraphingStudio';
import { ChemistryStudio } from './components/ChemistryStudio';
import { ResultCorrectionBar } from './components/ResultCorrectionBar';
import { DocumentCapturePanel } from './components/DocumentCapturePanel';
import { PromptLatexPreview } from './components/PromptLatexPreview';
import { ToastContainer } from './components/ToastContainer';

const LATEX_QUICK_INSERTS = [
  { label: '\\frac{a}{b}', snippet: '$\\frac{a}{b}$' },
  { label: '\\int_{a}^{b}', snippet: '$\\int_{0}^{1} x^2\\,dx$' },
  { label: '\\sqrt{x}', snippet: '$\\sqrt{x}$' },
  { label: '\\lim', snippet: '$\\lim_{x \\to 0} \\frac{\\sin x}{x}$' },
  { label: '\\sum', snippet: '$\\sum_{i=1}^{n} i^2$' },
  { label: 'f(x)=', snippet: '$f(x) = $' },
];

interface ApiMathResponse {
  titulo: string;
  bloques: Array<{
    tipo: MathBlockType;
    contenido_texto: string;
    latex: string;
  }>;
  verificacion: MathVerificationPayload;
  grafica?: GraphConfigPayload | null;
  quimica?: ChemistryPayload | null;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface DocSnapshot {
  doc: MathDocument;
  report: CasVerificationReport;
}

const MAX_CAS_RETRIES = 2;
const MAX_HISTORY_SNAPSHOTS = 5;

function attachBlockIds(apiDoc: ApiMathResponse): MathDocument {
  const stamp = Date.now();
  return {
    titulo: apiDoc.titulo || 'Resultado matemático',
    bloques: (apiDoc.bloques || []).map((b, i) => ({
      id: `blk-${stamp}-${i}`,
      tipo: b.tipo || 'texto',
      contenido_texto: b.contenido_texto || '',
      latex: b.latex || '',
    })),
    verificacion: apiDoc.verificacion || {
      es_verificable: false,
      expresion_nerdamer: '',
      resultado_gemini_nerdamer: '',
    },
    grafica: apiDoc.grafica ?? null,
    quimica: apiDoc.quimica ?? null,
  };
}

export default function App() {
  const [prompt, setPrompt] = useState(EXAMPLE_PROMPTS[0].prompt);
  const [includeSteps, setIncludeSteps] = useState(true);
  const [includeGraph, setIncludeGraph] = useState(true);
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('didactico');
  const [bgMode, setBgMode] = useState<ExportBgMode>('white');
  const [contentMode, setContentMode] = useState<OutputContentMode>('completo');
  const [activeTab, setActiveTab] = useState<'preview' | 'editor' | 'graph' | 'chemistry'>('preview');
  const [attachment, setAttachment] = useState<PreparedDocumentAttachment | null>(null);
  const [pastedFile, setPastedFile] = useState<{ file: File; token: number } | null>(null);
  const [analysisMode, setAnalysisMode] = useState<AttachmentAnalysisMode>('transcribir_y_resolver');

  const [doc, setDoc] = useState<MathDocument>(INITIAL_DEMO_DOCUMENT);
  const [docHistory, setDocHistory] = useState<DocSnapshot[]>([]);
  const effectiveDoc = useMemo(
    () => filterDocumentByContentMode(doc, contentMode),
    [doc, contentMode]
  );
  const [verificationReport, setVerificationReport] = useState<CasVerificationReport>(() => {
    const check = evaluateWithCas(INITIAL_DEMO_DOCUMENT.verificacion);
    return buildVerificationReport(check, 0);
  });

  const [svgMap, setSvgMap] = useState<Record<string, RenderedSvgFormula | null>>({});
  const [isRenderingMath, setIsRenderingMath] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 3800);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Render all block LaTeX formulas into pure vector SVG whenever blocks change
  useEffect(() => {
    let cancelled = false;

    async function renderAll() {
      setIsRenderingMath(true);
      const nextMap: Record<string, RenderedSvgFormula | null> = {};

      for (const block of doc.bloques) {
        if (!block.latex.trim()) {
          nextMap[block.id] = null;
          continue;
        }
        try {
          nextMap[block.id] = await renderLatexToSvg(block.latex, true, '#0f172a');
        } catch {
          nextMap[block.id] = null;
        }
      }

      if (!cancelled) {
        setSvgMap(nextMap);
        setIsRenderingMath(false);
      }
    }

    renderAll();

    return () => {
      cancelled = true;
    };
  }, [doc.bloques]);

  const callGenerateApi = async (payload: Record<string, unknown>): Promise<ApiMathResponse> => {
    const response = await fetch('/api/math/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        data?.error || `Error del servidor (${response.status}). Inténtalo de nuevo.`
      );
    }
    return data as ApiMathResponse;
  };

  const handleGenerateAndVerify = async (overridePrompt?: string) => {
    const query = (overridePrompt ?? prompt).trim();
    const activeAttachment = attachment;
    if (!query && !activeAttachment) {
      setErrorBanner('Escribe o dicta un enunciado, o sube una foto/PDF antes de generar.');
      promptRef.current?.focus();
      return;
    }

    const serializedAttachments = activeAttachment
      ? activeAttachment.parts.map((part) => {
          if (part.kind === 'image') {
            return {
              kind: 'image' as const,
              mimeType: part.mimeType,
              base64: part.base64,
              label: part.label,
            };
          }
          if (part.kind === 'document') {
            return {
              kind: 'document' as const,
              mimeType: part.mimeType,
              base64: part.base64,
              label: part.label,
            };
          }
          return {
            kind: 'text' as const,
            text: part.text,
            label: part.label,
          };
        })
      : undefined;

    setErrorBanner(null);
    setIsGenerating(true);
    setLoadingPhase(
      activeAttachment
        ? analysisMode === 'solo_transcribir'
          ? 'Analizando documento comprimido y transcribiendo fórmulas a LaTeX...'
          : 'Analizando documento comprimido, transcribiendo fórmulas y resolviendo...'
        : 'Traduciendo lenguaje natural a estructura LaTeX...'
    );

    try {
      let currentResponse = await callGenerateApi({
        prompt: query,
        includeSteps,
        includeGraph,
        detailLevel,
        analysisMode: activeAttachment ? analysisMode : undefined,
        attachments: serializedAttachments,
      });

      setLoadingPhase('Verificando rigor matemático con el motor simbólico CAS (Nerdamer)...');
      let casCheck = evaluateWithCas(currentResponse.verificacion);
      let retries = 0;

      // Silent automatic self-correction loop (max 2 retries) BEFORE displaying anything to the user
      while (casCheck.outcome === 'mismatch' && retries < MAX_CAS_RETRIES) {
        retries++;
        setLoadingPhase(
          `Discrepancia detectada por CAS. Aplicando autocorrección simbólica (${retries}/${MAX_CAS_RETRIES})...`
        );

        currentResponse = await callGenerateApi({
          prompt: query,
          includeSteps,
          includeGraph,
          detailLevel,
          correctionContext: {
            previousResult: currentResponse,
            casExpected: casCheck.casResult ?? '',
            geminiClaimed: casCheck.geminiResult ?? '',
            expressionUsed: casCheck.expressionUsed ?? '',
            attempt: retries,
          },
        });

        casCheck = evaluateWithCas(currentResponse.verificacion);
      }

      const nextDoc = attachBlockIds(currentResponse);
      const nextReport = buildVerificationReport(casCheck, retries);

      setDocHistory([]);
      setDoc(nextDoc);
      setVerificationReport(nextReport);
      setActiveTab('preview');

      if (nextReport.state === 'verified') {
        addToast(
          'success',
          'Verificado matemáticamente (CAS)',
          retries > 0
            ? `Autocorregido y confirmado tras ${retries} ${retries === 1 ? 'reintento' : 'reintentos'}.`
            : 'Resultado algebraico confirmado por Nerdamer.'
        );
      } else if (nextReport.state === 'symbolic') {
        addToast(
          'info',
          nextDoc.quimica?.disponible
            ? 'Formulación química y enlaces listos'
            : 'Expresión simbólica generada',
          nextDoc.quimica?.disponible
            ? 'Puedes ver la molécula en 2D y 3D en la pestaña Química.'
            : 'Fórmula renderizada en SVG vectorial lista para editar o exportar.'
        );
      } else {
        addToast(
          'error',
          'Revisión manual recomendada',
          'El motor CAS mantuvo una discrepancia tras 2 reintentos.'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la generación.';
      setErrorBanner(msg);
      addToast('error', 'No se pudo procesar la consulta', msg);
    } finally {
      setIsGenerating(false);
      setLoadingPhase('');
    }
  };

  const handleUserCorrection = async (feedback: string) => {
    const trimmed = feedback.trim();
    if (!trimmed) return;

    setErrorBanner(null);
    setIsGenerating(true);
    setLoadingPhase('Aplicando tu corrección en lenguaje natural...');

    // Strip client-only block IDs when sending back to Gemini
    const previousPayload = {
      titulo: doc.titulo,
      bloques: doc.bloques.map(({ tipo, contenido_texto, latex }) => ({
        tipo,
        contenido_texto,
        latex,
      })),
      verificacion: doc.verificacion,
      grafica: doc.grafica ?? null,
      quimica: doc.quimica ?? null,
    };

    try {
      let currentResponse = await callGenerateApi({
        prompt: prompt.trim() || doc.titulo,
        includeSteps,
        includeGraph,
        detailLevel,
        userFeedbackContext: {
          previousResult: previousPayload,
          feedback: trimmed,
        },
      });

      setLoadingPhase('Reverificando el resultado corregido con Nerdamer CAS...');
      let casCheck = evaluateWithCas(currentResponse.verificacion);
      let retries = 0;

      while (casCheck.outcome === 'mismatch' && retries < MAX_CAS_RETRIES) {
        retries++;
        setLoadingPhase(
          `Discrepancia detectada tras la corrección. Autocorrección CAS (${retries}/${MAX_CAS_RETRIES})...`
        );
        currentResponse = await callGenerateApi({
          prompt: prompt.trim() || doc.titulo,
          includeSteps,
          includeGraph,
          detailLevel,
          correctionContext: {
            previousResult: currentResponse,
            casExpected: casCheck.casResult ?? '',
            geminiClaimed: casCheck.geminiResult ?? '',
            expressionUsed: casCheck.expressionUsed ?? '',
            attempt: retries,
          },
        });
        casCheck = evaluateWithCas(currentResponse.verificacion);
      }

      const nextDoc = attachBlockIds(currentResponse);
      const nextReport = buildVerificationReport(casCheck, retries);

      setDocHistory((prev) => [
        ...prev.slice(-(MAX_HISTORY_SNAPSHOTS - 1)),
        { doc, report: verificationReport },
      ]);
      setDoc(nextDoc);
      setVerificationReport(nextReport);

      addToast(
        nextReport.state === 'mismatch' ? 'error' : 'success',
        'Resultado actualizado según tus indicaciones',
        nextReport.state === 'verified'
          ? 'Cambios aplicados y verificados por Nerdamer CAS.'
          : 'Puedes deshacer el cambio si prefieres la versión anterior.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo aplicar la corrección.';
      setErrorBanner(msg);
      addToast('error', 'Error al aplicar la corrección', msg);
    } finally {
      setIsGenerating(false);
      setLoadingPhase('');
    }
  };

  const handleUndoRevision = () => {
    setDocHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setDoc(last.doc);
      setVerificationReport(last.report);
      addToast('info', 'Versión anterior restaurada', 'Se ha deshecho la última corrección.');
      return prev.slice(0, -1);
    });
  };

  const handleToggleDictation = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      addToast(
        'info',
        'Dictado por voz no compatible',
        'Tu navegador no admite Web Speech API. Puedes escribir directamente el enunciado.'
      );
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'es-ES';
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      const chunks: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        chunks.push(event.results[i][0].transcript);
      }
      const spoken = chunks.join(' ').trim();
      if (spoken) {
        setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      addToast('error', 'Error en el micrófono', 'Verifica los permisos de audio del navegador.');
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSelectExample = (examplePrompt: string) => {
    setPrompt(examplePrompt);
    setErrorBanner(null);
    promptRef.current?.focus();
  };

  const handleChangeAttachment = useCallback(
    (next: PreparedDocumentAttachment | null) => {
      setAttachment(next);
      if (next) {
        setPrompt((prev) =>
          prev.trim() === EXAMPLE_PROMPTS[0].prompt.trim() ? '' : prev
        );
      }
    },
    []
  );

  const handleNewCalculation = () => {
    setPrompt('');
    setAttachment(null);
    setErrorBanner(null);
    promptRef.current?.focus();
  };

  const handlePasteInPrompt = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const blob = items[i].getAsFile();
        if (!blob) continue;
        e.preventDefault();
        const file = new File([blob], blob.name || 'captura_portapapeles.png', {
          type: blob.type || 'image/png',
        });
        setPastedFile({ file, token: Date.now() });
        return;
      }
    }
  };

  const handleInsertLatexSnippet = (snippet: string) => {
    const el = promptRef.current;
    if (!el) {
      setPrompt((prev) => (prev ? `${prev} ${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? prompt.length;
    const end = el.selectionEnd ?? prompt.length;
    const before = prompt.slice(0, start);
    const after = prompt.slice(end);
    const spacer = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : '';
    const nextValue = `${before}${spacer}${snippet}${after}`;
    setPrompt(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + spacer.length + snippet.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const markManuallyEdited = () => {
    setVerificationReport((prev) => ({
      ...prev,
      state: 'manual_edited',
      label: 'Editado manualmente en el editor LaTeX',
      detail: 'Has ajustado el contenido manualmente; la vista previa SVG y las exportaciones reflejan tus cambios al instante.',
    }));
  };

  const handleChangeTitle = (titulo: string) => {
    setDoc((prev) => ({ ...prev, titulo }));
    markManuallyEdited();
  };

  const handleUpdateBlock = (id: string, patch: Partial<MathBlock>) => {
    setDoc((prev) => ({
      ...prev,
      bloques: prev.bloques.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
    markManuallyEdited();
  };

  const handleAddBlock = (tipo: MathBlockType) => {
    const newBlock: MathBlock = {
      id: `manual-${Date.now()}`,
      tipo,
      contenido_texto: '',
      latex: '',
    };
    setDoc((prev) => ({ ...prev, bloques: [...prev.bloques, newBlock] }));
    markManuallyEdited();
  };

  const handleRemoveBlock = (id: string) => {
    setDoc((prev) => ({
      ...prev,
      bloques: prev.bloques.filter((b) => b.id !== id),
    }));
    markManuallyEdited();
  };

  const handleMoveBlock = (id: string, direction: 'up' | 'down') => {
    setDoc((prev) => {
      const idx = prev.bloques.findIndex((b) => b.id === id);
      if (idx === -1) return prev;
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.bloques.length) return prev;
      const copy = [...prev.bloques];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...prev, bloques: copy };
    });
    markManuallyEdited();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar: strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#espacio-trabajo"
            className="inline-flex items-center gap-3 whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/image_6ee4091d.png"
              alt="Logo ecca.edu"
              className="h-6 w-auto object-contain"
            />
            <span className="h-5 w-px bg-slate-200" aria-hidden="true" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              eccaMath
            </span>
          </a>

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#espacio-trabajo"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Espacio de trabajo
            </a>
            <a
              href="#graficas"
              onClick={() => setActiveTab('graph')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Gráficas
            </a>
            <a
              href="#quimica"
              onClick={() => setActiveTab('chemistry')}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Química
            </a>
            <a
              href="#exportacion"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Exportación
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleNewCalculation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nuevo cálculo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-column workspace */}
      <main
        id="espacio-trabajo"
        className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8"
      >
        <div className="mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Traductor matemático, verificador CAS y formulación química
          </h1>
          <p className="mt-1.5 text-sm sm:text-[15px] text-slate-600 max-w-3xl leading-relaxed">
            Convierte enunciados en lenguaje natural o LaTeX a fórmulas verificadas, gráficas tipo GeoGebra y estructuras moleculares interactivas en 2D y 3D.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Input & Controls */}
          <section
            aria-label="Entrada en lenguaje natural y opciones"
            className="lg:col-span-5 space-y-5"
          >
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="natural-math-input"
                    className="text-sm font-semibold text-slate-900"
                  >
                    Enunciado (lenguaje natural o LaTeX)
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleDictation}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                      isListening
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                    title="Dictar enunciado con el micrófono"
                  >
                    {isListening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Detener dictado</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Dictar</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Quick LaTeX Snippet Insertion Bar */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 mr-0.5">Insertar LaTeX:</span>
                  {LATEX_QUICK_INSERTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleInsertLatexSnippet(item.snippet)}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-800 transition-colors whitespace-nowrap"
                      title={`Insertar ${item.snippet}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <textarea
                  ref={promptRef}
                  id="natural-math-input"
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onPaste={handlePasteInPrompt}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      handleGenerateAndVerify();
                    }
                  }}
                  placeholder={
                    attachment
                      ? 'Opcional: añade instrucciones extra sobre la foto o documento (ej. "resuelve solo el ejercicio 2")...'
                      : 'Escribe en lenguaje natural, pega código LaTeX o pega una captura de pantalla (Ctrl+V)...'
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 leading-relaxed focus:bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 resize-y"
                />
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Acepta $...$, $$...$$, capturas (Ctrl+V) · Ctrl + Enter</span>
                  <span className="tabular-nums">{prompt.length} / 4000</span>
                </div>

                <PromptLatexPreview prompt={prompt} />
              </div>

              {/* Document, PDF & Live Camera Capture + Token-Saving Optimizer */}
              <DocumentCapturePanel
                attachment={attachment}
                analysisMode={analysisMode}
                disabled={isGenerating}
                isGenerating={isGenerating}
                pastedFile={pastedFile}
                onChangeAttachment={handleChangeAttachment}
                onChangeAnalysisMode={setAnalysisMode}
                onAnalyzeAttachment={() => handleGenerateAndVerify()}
                onNotify={addToast}
              />

              {/* Quick Predefined Examples */}
              <div id="ejemplos" className="pt-4 border-t border-slate-100">
                <span className="block text-xs font-semibold text-slate-700 mb-2.5">
                  Ejemplos rápidos
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {EXAMPLE_PROMPTS.map((ex) => {
                    const isSelected = prompt.trim() === ex.prompt.trim();
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => handleSelectExample(ex.prompt)}
                        className={`text-left rounded-lg border px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                          isSelected
                            ? 'border-indigo-300 bg-indigo-50/70 text-indigo-950'
                            : 'border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <span className="block text-xs font-semibold truncate">
                          {ex.category}
                        </span>
                        <span className="block text-[11px] text-slate-500 truncate mt-0.5">
                          {ex.shortTitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Output Configuration Controls */}
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">
                      Pasos intermedios
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Mostrar desarrollo algebraico detallado
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeSteps}
                    onClick={() => setIncludeSteps((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
                      includeSteps ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
                        includeSteps ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">
                      Gráfica interactiva (tipo GeoGebra)
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Representar curvas, áreas y puntos notables
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={includeGraph}
                    onClick={() => setIncludeGraph((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 ${
                      includeGraph ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-150 ${
                        includeGraph ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <span className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Nivel de detalle
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setDetailLevel('esquematico')}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          detailLevel === 'esquematico'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Esquemático
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailLevel('didactico')}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          detailLevel === 'didactico'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Didáctico
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-800 mb-1.5">
                      Fondo de exportación PNG
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setBgMode('transparent')}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          bgMode === 'transparent'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Transparente
                      </button>
                      <button
                        type="button"
                        onClick={() => setBgMode('white')}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          bgMode === 'white'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Blanco sólido
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {errorBanner && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-900"
                >
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">{errorBanner}</p>
                </div>
              )}

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => handleGenerateAndVerify()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 active:bg-indigo-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>
                      {attachment ? 'Analizando y verificando...' : 'Verificando rigor matemático...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>
                      {attachment
                        ? analysisMode === 'solo_transcribir'
                          ? 'Convertir archivo a LaTeX'
                          : 'Analizar, convertir y resolver'
                        : 'Generar y Verificar'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* RIGHT COLUMN: Verification, Export Toolbar & Preview/Editor Tabs */}
          <section
            aria-label="Vista previa, verificación y editor LaTeX"
            className="lg:col-span-7 space-y-4"
          >
            <VerificationBanner report={verificationReport} />

            <ExportToolbar
              doc={effectiveDoc}
              svgMap={svgMap}
              bgMode={bgMode}
              contentMode={contentMode}
              onChangeContentMode={setContentMode}
              disabled={isGenerating || isRenderingMath}
              onNotify={addToast}
            />

            {/* Mode Switch Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Vistas del resultado matemático"
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/75"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'preview'}
                  onClick={() => setActiveTab('preview')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    activeTab === 'preview'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Vista Previa</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'editor'}
                  onClick={() => setActiveTab('editor')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    activeTab === 'editor'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Editor LaTeX</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'graph'}
                  onClick={() => setActiveTab('graph')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    activeTab === 'graph'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LineChart className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gráfica</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'chemistry'}
                  onClick={() => setActiveTab('chemistry')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    activeTab === 'chemistry'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Química 2D / 3D</span>
                </button>
              </div>

              <span className="hidden sm:inline text-xs text-slate-500 tabular-nums">
                {effectiveDoc.bloques.length}{' '}
                {effectiveDoc.bloques.length === 1 ? 'bloque' : 'bloques'} · SVG vectorial puro
              </span>
            </div>

            {activeTab === 'preview' ? (
              <div className="space-y-3">
                <MathPreviewPanel
                  doc={effectiveDoc}
                  svgMap={svgMap}
                  bgMode={bgMode}
                  contentMode={contentMode}
                  isGenerating={isGenerating}
                  loadingPhase={loadingPhase}
                  isRenderingMath={isRenderingMath}
                  onNotify={addToast}
                />
                {!isGenerating && doc.quimica?.disponible && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-emerald-950">
                        Estructura molecular lista: {doc.quimica.nombre}{' '}
                        {doc.quimica.formula_molecular
                          ? `(${formatFormulaUnicode(doc.quimica.formula_molecular)})`
                          : ''}
                      </p>
                      <p className="text-[11px] text-emerald-800/80 mt-0.5">
                        Visualiza enlaces covalentes, pares libres de Lewis en 2D y geometría molecular interactiva en 3D.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('chemistry')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Ver en 2D / 3D</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
                {!isGenerating && doc.grafica?.disponible && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200/80 bg-indigo-50/60 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-indigo-950">
                        Gráfica cartesiana lista: {doc.grafica.titulo || doc.titulo}
                      </p>
                      <p className="text-[11px] text-indigo-800/80 mt-0.5">
                        Explora curvas, tangentes en vivo, área sombreada y parámetros deslizables.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('graph')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Abrir gráfica</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ) : activeTab === 'editor' ? (
              <LatexEditorPanel
                doc={doc}
                svgMap={svgMap}
                onChangeTitle={handleChangeTitle}
                onUpdateBlock={handleUpdateBlock}
                onAddBlock={handleAddBlock}
                onRemoveBlock={handleRemoveBlock}
                onMoveBlock={handleMoveBlock}
              />
            ) : activeTab === 'graph' ? (
              <GraphingStudio
                graphConfig={doc.grafica}
                docTitle={doc.titulo}
                bgMode={bgMode}
                onNotify={addToast}
              />
            ) : (
              <ChemistryStudio
                chemistryPayload={doc.quimica}
                bgMode={bgMode}
                onNotify={addToast}
              />
            )}

            <ResultCorrectionBar
              isBusy={isGenerating}
              canUndo={docHistory.length > 0}
              historyCount={docHistory.length}
              hasChemistry={Boolean(doc.quimica?.disponible) || activeTab === 'chemistry'}
              onSubmitFeedback={handleUserCorrection}
              onUndo={handleUndoRevision}
            />
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="inline-flex items-center gap-2.5">
            <img
              src="/assets/aistudio/image_6ee4091d.png"
              alt="ecca.edu"
              className="h-4 w-auto object-contain opacity-90"
            />
            <span>eccaMath · Verificación simbólica Nerdamer CAS, graficador y química molecular 2D/3D</span>
          </div>
          <span>MathJax v3 SVG · Three.js 3D · 300 DPI PNG · OOXML .docx</span>
        </div>
      </footer>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
