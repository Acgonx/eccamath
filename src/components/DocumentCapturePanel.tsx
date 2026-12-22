import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  FileImage,
  FileText,
  Loader2,
  RefreshCw,
  ScanText,
  Scissors,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AttachmentAnalysisMode,
  CompressionPreset,
  PreparedDocumentAttachment,
  ToastMessage,
} from '../types/math';
import {
  COMPRESSION_PRESETS,
  computeSavingsPercent,
  formatBytes,
  MAX_PDF_PAGES_PER_ANALYSIS,
  optimizeImageBlob,
  optimizeUploadedFile,
} from '../utils/documentOptimizer';

interface DocumentCapturePanelProps {
  attachment: PreparedDocumentAttachment | null;
  analysisMode: AttachmentAnalysisMode;
  disabled?: boolean;
  isGenerating?: boolean;
  pastedFile?: { file: File; token: number } | null;
  onChangeAttachment: (next: PreparedDocumentAttachment | null) => void;
  onChangeAnalysisMode: (mode: AttachmentAnalysisMode) => void;
  onAnalyzeAttachment: () => void;
  onNotify: (type: ToastMessage['type'], title: string, description?: string) => void;
}

const ACCEPTED_FILE_EXTENSIONS =
  '.pdf,.png,.jpg,.jpeg,.webp,.bmp,.docx,.txt,.md,.tex,.latex';

export function DocumentCapturePanel({
  attachment,
  analysisMode,
  disabled = false,
  isGenerating = false,
  pastedFile = null,
  onChangeAttachment,
  onChangeAnalysisMode,
  onAnalyzeAttachment,
  onNotify,
}: DocumentCapturePanelProps) {
  const [preset, setPreset] = useState<CompressionPreset>('equilibrado');
  const [grayscale, setGrayscale] = useState(false);
  const [pageRangeInput, setPageRangeInput] = useState('');
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [optimizeError, setOptimizeError] = useState<string | null>(null);

  // Keep raw source so changing compression/grayscale/PDF pages re-optimizes instantly
  const rawSourceRef = useRef<{
    file?: File;
    blob?: Blob;
    fileName: string;
    sourceType: 'file' | 'camera';
  } | null>(null);

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Start/restart WebRTC camera when modal opens or facing mode toggles
  useEffect(() => {
    if (!cameraOpen) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    async function startCamera() {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraError(
          'Tu navegador no permite abrir la cámara en directo aquí. Usa el botón alternativo para elegir o capturar una foto.'
        );
        return;
      }

      stopCameraStream();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: cameraFacing },
            width: { ideal: 1600 },
            height: { ideal: 1200 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'No se pudo acceder a la cámara (permiso denegado o sin cámara disponible). Puedes usar la captura nativa o subir una imagen.'
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraOpen, cameraFacing, stopCameraStream]);

  // Clear raw source if parent cleared attachment (e.g. "Nuevo cálculo")
  useEffect(() => {
    if (!attachment) {
      rawSourceRef.current = null;
      setPageRangeInput('');
    }
  }, [attachment]);

  const runOptimization = useCallback(
    async (
      source: { file?: File; blob?: Blob; fileName: string; sourceType: 'file' | 'camera' },
      nextPreset: CompressionPreset,
      nextGrayscale: boolean,
      nextPageRange: string,
      silentToast = false
    ) => {
      setIsOptimizing(true);
      setOptimizeError(null);
      try {
        let prepared: PreparedDocumentAttachment;
        if (source.sourceType === 'camera' && source.blob) {
          prepared = await optimizeImageBlob(
            source.blob,
            source.fileName,
            'camera',
            nextPreset,
            nextGrayscale
          );
        } else if (source.file) {
          prepared = await optimizeUploadedFile(source.file, {
            preset: nextPreset,
            grayscale: nextGrayscale,
            pageRangeInput: nextPageRange,
          });
        } else {
          return;
        }

        onChangeAttachment(prepared);

        if (!silentToast) {
          const pct = computeSavingsPercent(prepared.originalBytes, prepared.optimizedBytes);
          onNotify(
            'success',
            'Archivo optimizado para ahorrar tokens',
            pct > 0
              ? `${formatBytes(prepared.originalBytes)} → ${formatBytes(prepared.optimizedBytes)} (−${pct} % de peso).`
              : `Listo para analizar (${formatBytes(prepared.optimizedBytes)}).`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo procesar el archivo.';
        setOptimizeError(msg);
        onNotify('error', 'Error al preparar el archivo', msg);
      } finally {
        setIsOptimizing(false);
      }
    },
    [onChangeAttachment, onNotify]
  );

  const handleSelectedFile = useCallback(
    async (file: File | null | undefined, fromCameraInput = false) => {
      if (!file) return;
      const source = fromCameraInput
        ? { blob: file as Blob, fileName: file.name || 'captura_camara.jpg', sourceType: 'camera' as const }
        : { file, fileName: file.name, sourceType: 'file' as const };
      rawSourceRef.current = source;
      setPageRangeInput('');
      await runOptimization(source, preset, grayscale, '');
    },
    [grayscale, preset, runOptimization]
  );

  // Process clipboard-pasted images via the same optimization pipeline
  const lastPastedTokenRef = useRef<number>(0);
  useEffect(() => {
    if (pastedFile && pastedFile.token !== lastPastedTokenRef.current) {
      lastPastedTokenRef.current = pastedFile.token;
      handleSelectedFile(pastedFile.file, false);
    }
  }, [pastedFile, handleSelectedFile]);

  const handlePresetChange = async (nextPreset: CompressionPreset) => {
    setPreset(nextPreset);
    if (rawSourceRef.current) {
      await runOptimization(rawSourceRef.current, nextPreset, grayscale, pageRangeInput, true);
    }
  };

  const handleGrayscaleChange = async (nextGrayscale: boolean) => {
    setGrayscale(nextGrayscale);
    if (rawSourceRef.current) {
      await runOptimization(rawSourceRef.current, preset, nextGrayscale, pageRangeInput, true);
    }
  };

  const handleApplyPdfPages = async () => {
    if (!rawSourceRef.current) return;
    await runOptimization(rawSourceRef.current, preset, grayscale, pageRangeInput, false);
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      onNotify('error', 'Cámara aún iniciando', 'Espera un instante a que aparezca la imagen.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) return;

    setCameraOpen(false);
    const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
    const source = {
      blob,
      fileName: `foto_formulas_${stamp}.jpg`,
      sourceType: 'camera' as const,
    };
    rawSourceRef.current = source;
    await runOptimization(source, preset, grayscale, '');
  };

  const handleRemoveAttachment = () => {
    rawSourceRef.current = null;
    setPageRangeInput('');
    setOptimizeError(null);
    onChangeAttachment(null);
  };

  const savingsPct = attachment
    ? computeSavingsPercent(attachment.originalBytes, attachment.optimizedBytes)
    : 0;

  return (
    <div className="pt-4 border-t border-slate-100 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">
          Escanear documento, PDF o foto
        </span>
        <span className="text-[11px] text-slate-500">
          Compresión automática para ahorrar tokens
        </span>
      </div>

      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_EXTENSIONS}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          handleSelectedFile(f, false);
          e.target.value = '';
        }}
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          handleSelectedFile(f, true);
          e.target.value = '';
        }}
      />

      {/* Upload / Dropzone + Camera trigger */}
      {!attachment ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (disabled) return;
            const dropped = e.dataTransfer.files?.[0];
            handleSelectedFile(dropped, false);
          }}
          className={`rounded-lg border border-dashed p-3.5 transition-colors ${
            isDragOver
              ? 'border-indigo-400 bg-indigo-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={disabled || isOptimizing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isOptimizing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                )}
                <span>Subir PDF / doc / imagen</span>
              </button>

              <button
                type="button"
                disabled={disabled || isOptimizing}
                onClick={() => setCameraOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Camera className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                <span>Sacar foto</span>
              </button>
            </div>

            <span className="text-[11px] text-slate-500">
              PDF, JPG, PNG, DOCX, TXT · o pega con Ctrl+V
            </span>
          </div>
        </div>
      ) : (
        /* Optimized Attachment Card */
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-3">
          <div className="flex items-start gap-3">
            {attachment.previewDataUrl ? (
              <img
                src={attachment.previewDataUrl}
                alt={`Vista previa optimizada de ${attachment.fileName}`}
                className="h-16 w-16 rounded-md border border-slate-200 bg-white object-cover shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-md border border-slate-200 bg-white flex items-center justify-center shrink-0">
                {attachment.sourceType === 'image' || attachment.sourceType === 'camera' ? (
                  <FileImage className="h-6 w-6 text-indigo-600" aria-hidden="true" />
                ) : (
                  <FileText className="h-6 w-6 text-indigo-600" aria-hidden="true" />
                )}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900 truncate" title={attachment.fileName}>
                  {attachment.fileName}
                </p>
                <button
                  type="button"
                  disabled={disabled || isOptimizing}
                  onClick={handleRemoveAttachment}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
                  title="Quitar archivo adjunto"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Quitar</span>
                </button>
              </div>

              {/* Exact Weight & Resolution Savings Readout */}
              <div className="mt-1 space-y-0.5 text-[11px] text-slate-600 tabular-nums">
                <p>
                  Peso:{' '}
                  <span className="text-slate-500">{formatBytes(attachment.originalBytes)}</span>
                  {' → '}
                  <span className="font-semibold text-emerald-700">
                    {formatBytes(attachment.optimizedBytes)}
                  </span>
                  {savingsPct > 0 && (
                    <span className="font-semibold text-emerald-700"> (−{savingsPct} %)</span>
                  )}
                </p>

                {attachment.originalDimensions && attachment.optimizedDimensions && (
                  <p>
                    Resolución:{' '}
                    {attachment.originalDimensions.width}×{attachment.originalDimensions.height} →{' '}
                    <span className="font-medium text-slate-800">
                      {attachment.optimizedDimensions.width}×{attachment.optimizedDimensions.height} px
                    </span>
                    {attachment.grayscaleApplied ? ' · B/N contraste' : ''}
                  </p>
                )}

                {attachment.totalPages && attachment.totalPages > 1 && (
                  <p>
                    PDF: <span className="font-medium text-slate-800">{attachment.selectedPageRange}</span>{' '}
                    de {attachment.totalPages} páginas
                  </p>
                )}
              </div>
            </div>
          </div>

          {attachment.textExcerpt && (
            <p className="rounded border border-slate-200/80 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-600 line-clamp-2">
              {attachment.textExcerpt}
            </p>
          )}

          {/* Analysis Mode Switch: Transcribe + Solve vs Transcribe Only */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-700">
              Acción sobre el archivo
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-white border border-slate-200">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChangeAnalysisMode('transcribir_y_resolver')}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  analysisMode === 'transcribir_y_resolver'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Transcribir y resolver
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChangeAnalysisMode('solo_transcribir')}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  analysisMode === 'solo_transcribir'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Solo convertir a LaTeX
              </button>
            </div>
          </div>

          {/* Image / PDF Compression Controls */}
          {(attachment.sourceType === 'image' ||
            attachment.sourceType === 'camera' ||
            attachment.sourceType === 'pdf') && (
            <div className="space-y-2 pt-2 border-t border-indigo-200/70">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700">
                  Reducción de resolución (tokens)
                </span>
                {isOptimizing && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-indigo-700">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Optimizando...
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-white border border-slate-200">
                {(Object.keys(COMPRESSION_PRESETS) as CompressionPreset[]).map((key) => {
                  const cfg = COMPRESSION_PRESETS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled || isOptimizing}
                      onClick={() => handlePresetChange(key)}
                      title={cfg.shortHint}
                      className={`rounded px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        preset === key
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={grayscale}
                  disabled={disabled || isOptimizing}
                  onChange={(e) => handleGrayscaleChange(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Blanco y negro de alto contraste (ideal para cuadernos y pizarras)</span>
              </label>

              {/* Multi-page PDF selector */}
              {attachment.sourceType === 'pdf' && (attachment.totalPages ?? 1) > 1 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <label
                    htmlFor="pdf-page-range"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700"
                  >
                    <Scissors className="h-3 w-3 text-slate-500" aria-hidden="true" />
                    <span>Páginas (máx. {MAX_PDF_PAGES_PER_ANALYSIS}):</span>
                  </label>
                  <input
                    id="pdf-page-range"
                    type="text"
                    value={pageRangeInput}
                    disabled={disabled || isOptimizing}
                    onChange={(e) => setPageRangeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyPdfPages();
                      }
                    }}
                    placeholder={`1-${Math.min(attachment.totalPages ?? 1, MAX_PDF_PAGES_PER_ANALYSIS)}`}
                    className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={disabled || isOptimizing}
                    onClick={handleApplyPdfPages}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Aplicar
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Direct Primary Action Button right inside the attachment card */}
          <button
            type="button"
            disabled={disabled || isOptimizing || isGenerating}
            onClick={onAnalyzeAttachment}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 active:bg-indigo-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Leyendo y analizando archivo...</span>
              </>
            ) : (
              <>
                <ScanText className="h-4 w-4" aria-hidden="true" />
                <span>
                  {analysisMode === 'solo_transcribir'
                    ? 'Leer archivo y convertir a LaTeX'
                    : 'Leer archivo, convertir a LaTeX y resolver'}
                </span>
              </>
            )}
          </button>
        </div>
      )}

      {optimizeError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
        >
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">{optimizeError}</p>
        </div>
      )}

      {/* Live Camera Capture Modal */}
      {cameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Capturar foto de fórmulas matemáticas"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Fotografiar fórmula o ejercicio
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Cerrar cámara"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {cameraError ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-3">
                  <p className="leading-relaxed">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCameraOpen(false);
                      nativeCameraInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Abrir selector de foto del dispositivo</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative rounded-lg overflow-hidden bg-slate-900 aspect-[4/3]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                    {/* Subtle alignment guide */}
                    <div className="pointer-events-none absolute inset-5 rounded-lg border border-white/50 border-dashed" />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Encuadra las fórmulas con buena luz. Al capturar, la imagen se reducirá automáticamente a{' '}
                    <span className="font-semibold text-slate-700">
                      máx. {COMPRESSION_PRESETS[preset].maxEdge} px
                    </span>{' '}
                    antes de enviarla a la API.
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCameraFacing((prev) => (prev === 'environment' ? 'user' : 'environment'))
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cambiar cámara</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCameraOpen(false);
                          nativeCameraInputRef.current?.click();
                        }}
                        className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        Usar archivo
                      </button>
                      <button
                        type="button"
                        onClick={handleCaptureFrame}
                        className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Capturar y comprimir</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
