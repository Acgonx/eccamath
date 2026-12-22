import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  CompressionPreset,
  OptimizedAttachmentPart,
  PreparedDocumentAttachment,
} from '../types/math';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface CompressionPresetConfig {
  id: CompressionPreset;
  label: string;
  maxEdge: number;
  jpegQuality: number;
  shortHint: string;
}

export const COMPRESSION_PRESETS: Record<CompressionPreset, CompressionPresetConfig> = {
  ahorro: {
    id: 'ahorro',
    label: 'Ahorro máximo',
    maxEdge: 1024,
    jpegQuality: 0.72,
    shortHint: 'Máx. 1024 px · Mínimo consumo de tokens',
  },
  equilibrado: {
    id: 'equilibrado',
    label: 'Equilibrado',
    maxEdge: 1400,
    jpegQuality: 0.8,
    shortHint: 'Máx. 1400 px · Recomendado para fórmulas',
  },
  nitido: {
    id: 'nitido',
    label: 'Alta nitidez',
    maxEdge: 1850,
    jpegQuality: 0.86,
    shortHint: 'Máx. 1850 px · Ideal para subíndices pequeños',
  },
};

export const MAX_PDF_PAGES_PER_ANALYSIS = 5;
const MAX_TEXT_CHARS = 24000;
const MAX_RAW_PDF_FALLBACK_BYTES = 8 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function computeSavingsPercent(originalBytes: number, optimizedBytes: number): number {
  if (originalBytes <= 0 || optimizedBytes >= originalBytes) return 0;
  return Math.round(((originalBytes - optimizedBytes) / originalBytes) * 100);
}

/**
 * Parses a human page range like "1", "1-3", "1, 3, 5" into sorted 1-based page numbers,
 * capped to maxPages so a large PDF never burns excessive API tokens.
 */
export function parsePageSelection(
  rangeInput: string | undefined,
  totalPages: number,
  maxPages = MAX_PDF_PAGES_PER_ANALYSIS
): number[] {
  const safeTotal = Math.max(1, Math.trunc(totalPages));
  const raw = (rangeInput || '').trim();

  if (!raw) {
    const count = Math.min(safeTotal, maxPages);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  }

  const picked = new Set<number>();
  const segments = raw.split(/[,;\s]+/).filter(Boolean);

  for (const seg of segments) {
    const dashMatch = /^(\d+)\s*-\s*(\d+)$/.exec(seg);
    if (dashMatch) {
      let start = Math.max(1, Math.min(safeTotal, Number(dashMatch[1])));
      let end = Math.max(1, Math.min(safeTotal, Number(dashMatch[2])));
      if (start > end) [start, end] = [end, start];
      for (let p = start; p <= end; p++) {
        picked.add(p);
        if (picked.size >= maxPages) break;
      }
    } else if (/^\d+$/.test(seg)) {
      const p = Math.max(1, Math.min(safeTotal, Number(seg)));
      picked.add(p);
    }
    if (picked.size >= maxPages) break;
  }

  if (picked.size === 0) {
    return [1];
  }

  return Array.from(picked)
    .sort((a, b) => a - b)
    .slice(0, maxPages);
}

function applyHighContrastGrayscale(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const contrast = 1.24;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const boosted = Math.max(0, Math.min(255, (lum - 128) * contrast + 128));
    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
  }

  ctx.putImageData(imageData, 0, 0);
}

function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function decodeImageSource(
  blob: Blob
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      return {
        width: bmp.width,
        height: bmp.height,
        draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h),
        cleanup: () => bmp.close(),
      };
    } catch {
      // Fall back to HTMLImageElement
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function optimizeImageBlob(
  blob: Blob,
  fileName: string,
  sourceType: 'image' | 'camera',
  preset: CompressionPreset,
  grayscale: boolean
): Promise<PreparedDocumentAttachment> {
  const cfg = COMPRESSION_PRESETS[preset];
  const decoded = await decodeImageSource(blob);

  try {
    const origW = Math.max(1, decoded.width);
    const origH = Math.max(1, decoded.height);
    const longest = Math.max(origW, origH);
    const scale = longest > cfg.maxEdge ? cfg.maxEdge / longest : 1;
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: grayscale });
    if (!ctx) {
      throw new Error('El navegador no pudo crear un lienzo para comprimir la imagen.');
    }

    // White backdrop ensures transparent PNGs stay legible in JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.draw(ctx, targetW, targetH);

    if (grayscale) {
      applyHighContrastGrayscale(ctx, targetW, targetH);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', cfg.jpegQuality);
    const base64 = dataUrl.split(',')[1] || '';
    const optimizedBytes = estimateBase64Bytes(base64);

    const part: OptimizedAttachmentPart = {
      kind: 'image',
      mimeType: 'image/jpeg',
      base64,
      width: targetW,
      height: targetH,
      bytes: optimizedBytes,
      label: fileName,
      previewDataUrl: dataUrl,
    };

    return {
      id: `att-${Date.now()}`,
      fileName,
      sourceType,
      originalBytes: blob.size,
      optimizedBytes,
      originalDimensions: { width: origW, height: origH },
      optimizedDimensions: { width: targetW, height: targetH },
      grayscaleApplied: grayscale,
      preset,
      parts: [part],
      previewDataUrl: dataUrl,
    };
  } finally {
    decoded.cleanup();
  }
}

export async function optimizePdfFile(
  file: File,
  preset: CompressionPreset,
  grayscale: boolean,
  pageRangeInput?: string
): Promise<PreparedDocumentAttachment> {
  const cfg = COMPRESSION_PRESETS[preset];
  const arrayBuffer = await file.arrayBuffer();

  try {
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) });
    const pdf = await loadingTask.promise;

    try {
      const totalPages = pdf.numPages;
      const selectedPages = parsePageSelection(pageRangeInput, totalPages, MAX_PDF_PAGES_PER_ANALYSIS);
      const parts: OptimizedAttachmentPart[] = [];
      let totalOptimizedBytes = 0;
      let firstOrigDims: { width: number; height: number } | undefined;
      let firstOptDims: { width: number; height: number } | undefined;

      for (const pageNum of selectedPages) {
        const page = await pdf.getPage(pageNum);
        const vp1 = page.getViewport({ scale: 1 });
        const longestPt = Math.max(vp1.width, vp1.height, 1);
        const renderScale = Math.min(2.4, Math.max(0.6, cfg.maxEdge / longestPt));
        const viewport = page.getViewport({ scale: renderScale });

        const targetW = Math.max(1, Math.round(viewport.width));
        const targetH = Math.max(1, Math.round(viewport.height));

        if (!firstOrigDims) {
          firstOrigDims = { width: Math.round(vp1.width), height: Math.round(vp1.height) };
          firstOptDims = { width: targetW, height: targetH };
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d', { willReadFrequently: grayscale });
        if (!ctx) continue;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;

        if (grayscale) {
          applyHighContrastGrayscale(ctx, targetW, targetH);
        }

        const dataUrl = canvas.toDataURL('image/jpeg', cfg.jpegQuality);
        const base64 = dataUrl.split(',')[1] || '';
        const bytes = estimateBase64Bytes(base64);
        totalOptimizedBytes += bytes;

        parts.push({
          kind: 'image',
          mimeType: 'image/jpeg',
          base64,
          width: targetW,
          height: targetH,
          bytes,
          label: `${file.name} · Página ${pageNum}`,
          previewDataUrl: dataUrl,
        });
      }

      if (parts.length === 0) {
        throw new Error('No se pudieron renderizar páginas del PDF.');
      }

      const firstPreview = parts[0].kind === 'image' ? parts[0].previewDataUrl : undefined;
      const rangeLabel =
        selectedPages.length === 1
          ? `Pág. ${selectedPages[0]}`
          : `Págs. ${selectedPages.join(', ')}`;

      return {
        id: `att-${Date.now()}`,
        fileName: file.name,
        sourceType: 'pdf',
        originalBytes: file.size,
        optimizedBytes: totalOptimizedBytes,
        originalDimensions: firstOrigDims,
        optimizedDimensions: firstOptDims,
        totalPages,
        selectedPages,
        selectedPageRange: rangeLabel,
        grayscaleApplied: grayscale,
        preset,
        parts,
        previewDataUrl: firstPreview,
      };
    } finally {
      await loadingTask.destroy();
    }
  } catch (err) {
    // Graceful fallback if PDF rendering fails and raw PDF is reasonably small
    if (file.size <= MAX_RAW_PDF_FALLBACK_BYTES) {
      const base64 = arrayBufferToBase64(arrayBuffer);
      return {
        id: `att-${Date.now()}`,
        fileName: file.name,
        sourceType: 'pdf',
        originalBytes: file.size,
        optimizedBytes: file.size,
        grayscaleApplied: false,
        preset,
        parts: [
          {
            kind: 'document',
            mimeType: 'application/pdf',
            base64,
            bytes: file.size,
            label: file.name,
          },
        ],
      };
    }
    throw new Error(
      err instanceof Error
        ? `No se pudo optimizar el PDF: ${err.message}`
        : 'No se pudo procesar el archivo PDF.'
    );
  }
}

export async function optimizeDocxFile(
  file: File,
  preset: CompressionPreset
): Promise<PreparedDocumentAttachment> {
  const zip = await JSZip.loadAsync(file);
  const docXmlFile = zip.file('word/document.xml');
  if (!docXmlFile) {
    throw new Error('El archivo .docx no contiene un documento válido (word/document.xml).');
  }

  const xmlText = await docXmlFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

  const paragraphs: string[] = [];
  const pNodes = xmlDoc.getElementsByTagNameNS('*', 'p');
  for (let i = 0; i < pNodes.length; i++) {
    const p = pNodes[i];
    const tNodes = p.getElementsByTagNameNS('*', 't');
    let line = '';
    for (let j = 0; j < tNodes.length; j++) {
      line += tNodes[j].textContent || '';
    }
    const clean = line.replace(/\s+/g, ' ').trim();
    if (clean) paragraphs.push(clean);
  }

  const extracted = paragraphs.join('\n').slice(0, MAX_TEXT_CHARS).trim();
  if (!extracted) {
    throw new Error(
      'No se encontró texto ni fórmulas extraíbles en el .docx. Si el documento contiene imágenes escaneadas, expórtalo como PDF o imagen.'
    );
  }

  const bytes = new TextEncoder().encode(extracted).length;
  return {
    id: `att-${Date.now()}`,
    fileName: file.name,
    sourceType: 'docx',
    originalBytes: file.size,
    optimizedBytes: bytes,
    grayscaleApplied: false,
    preset,
    parts: [
      {
        kind: 'text',
        text: extracted,
        bytes,
        label: file.name,
      },
    ],
    textExcerpt: extracted.slice(0, 260),
  };
}

export async function optimizeTextFile(
  file: File,
  preset: CompressionPreset
): Promise<PreparedDocumentAttachment> {
  const raw = await file.text();
  const compact = raw
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT_CHARS);

  if (!compact) {
    throw new Error('El archivo de texto está vacío.');
  }

  const bytes = new TextEncoder().encode(compact).length;
  return {
    id: `att-${Date.now()}`,
    fileName: file.name,
    sourceType: 'text',
    originalBytes: file.size,
    optimizedBytes: bytes,
    grayscaleApplied: false,
    preset,
    parts: [
      {
        kind: 'text',
        text: compact,
        bytes,
        label: file.name,
      },
    ],
    textExcerpt: compact.slice(0, 260),
  };
}

export async function optimizeUploadedFile(
  file: File,
  options: {
    preset: CompressionPreset;
    grayscale: boolean;
    pageRangeInput?: string;
    sourceOverride?: 'image' | 'camera';
  }
): Promise<PreparedDocumentAttachment> {
  const nameLower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|avif)$/.test(nameLower)) {
    return optimizeImageBlob(
      file,
      file.name,
      options.sourceOverride ?? 'image',
      options.preset,
      options.grayscale
    );
  }

  if (mime === 'application/pdf' || nameLower.endsWith('.pdf')) {
    return optimizePdfFile(file, options.preset, options.grayscale, options.pageRangeInput);
  }

  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    nameLower.endsWith('.docx')
  ) {
    return optimizeDocxFile(file, options.preset);
  }

  if (
    mime.startsWith('text/') ||
    /\.(txt|md|tex|latex|csv)$/.test(nameLower)
  ) {
    return optimizeTextFile(file, options.preset);
  }

  throw new Error(
    'Formato no compatible. Sube una foto/imagen (JPG, PNG, WebP), PDF, Word (.docx) o texto/LaTeX (.txt, .tex).'
  );
}
