import JSZip from 'jszip';
import type { ExportBgMode, MathBlock, MathDocument, OutputContentMode } from '../types/math';
import { sanitizeLatex, type RenderedSvgFormula } from './mathjaxRenderer';

export function filterDocumentByContentMode(
  doc: MathDocument,
  mode: OutputContentMode
): MathDocument {
  if (mode === 'completo') {
    return doc;
  }

  if (mode === 'solo_calculos') {
    const formulaBlocks = doc.bloques
      .filter((b) => sanitizeLatex(b.latex).length > 0)
      .map((b) => ({
        ...b,
        contenido_texto: '',
      }));

    return {
      ...doc,
      bloques: formulaBlocks.length > 0 ? formulaBlocks : doc.bloques,
    };
  }

  // 'solo_resultado'
  const finalBlocks = doc.bloques.filter((b) => b.tipo === 'resultado_final');
  if (finalBlocks.length > 0) {
    return { ...doc, bloques: finalBlocks };
  }

  const lastWithLatex = [...doc.bloques].reverse().find((b) => sanitizeLatex(b.latex).length > 0);
  if (lastWithLatex) {
    return { ...doc, bloques: [lastWithLatex] };
  }

  return {
    ...doc,
    bloques: doc.bloques.length > 0 ? [doc.bloques[doc.bloques.length - 1]] : [],
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function slugifyFilename(title: string, fallback = 'formula-matematica'): string {
  const normalized = (title || fallback)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return normalized || fallback;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
}

/**
 * 6. Pure LaTeX for Overleaf, Markdown, or Notion
 */
export function buildPureLatex(doc: MathDocument): string {
  const lines: string[] = [];
  if (doc.titulo.trim()) {
    lines.push(`% ${doc.titulo.trim()}`);
    lines.push('');
  }

  for (const block of doc.bloques) {
    const text = block.contenido_texto.trim();
    const tex = sanitizeLatex(block.latex);

    if (text) {
      lines.push(`% ${text}`);
    }
    if (tex) {
      lines.push('$$');
      lines.push(tex);
      lines.push('$$');
    }
    if (text || tex) {
      lines.push('');
    }
  }

  return lines.join('\n').trim();
}

/**
 * 1. Self-contained inline HTML snippet (zero external dependencies)
 */
export function buildSelfContainedHtmlSnippet(
  doc: MathDocument,
  svgMap: Record<string, RenderedSvgFormula | null>
): string {
  const blockHtml = doc.bloques
    .map((block, index) => {
      const rendered = svgMap[block.id];
      const textHtml = block.contenido_texto.trim()
        ? `<p style="margin:0 0 ${rendered ? '12px' : '0'} 0;color:#334155;font-size:15px;line-height:1.65;">${escapeHtml(block.contenido_texto.trim())}</p>`
        : '';

      const svgHtml = rendered
        ? `<div style="overflow-x:auto;padding:8px 0;text-align:center;">${rendered.svgMarkup}</div>`
        : '';

      if (block.tipo === 'resultado_final') {
        return `<div style="margin-top:20px;padding:18px 20px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;">
  <div style="font-size:12px;font-weight:700;letter-spacing:0.04em;color:#047857;margin-bottom:8px;">Resultado final</div>
  ${textHtml}
  ${svgHtml}
</div>`;
      }

      if (block.tipo === 'paso_calculo') {
        return `<div style="margin-top:16px;padding:14px 16px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
  <div style="font-size:12px;font-weight:600;color:#4338ca;margin-bottom:6px;">Paso ${index + 1}</div>
  ${textHtml}
  ${svgHtml}
</div>`;
      }

      if (block.tipo === 'formula_bloque') {
        return `<div style="margin-top:14px;padding:12px 16px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
  ${textHtml}
  ${svgHtml}
</div>`;
      }

      return `<div style="margin-top:12px;">
  ${textHtml}
  ${svgHtml}
</div>`;
    })
    .join('\n');

  return `<div style="font-family:'Segoe UI',system-ui,-apple-system,sans-serif;max-width:780px;margin:0 auto;padding:28px;background-color:#ffffff;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;line-height:1.6;">
  <h2 style="margin:0 0 16px 0;font-size:22px;font-weight:700;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:12px;">${escapeHtml(doc.titulo)}</h2>
  ${blockHtml}
</div>`;
}

/**
 * 2. Complete standalone offline HTML5 document
 */
export function buildStandaloneHtmlFile(
  doc: MathDocument,
  svgMap: Record<string, RenderedSvgFormula | null>
): string {
  const snippet = buildSelfContainedHtmlSnippet(doc, svgMap);
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.titulo)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 20px;
      background-color: #f8fafc;
      color: #0f172a;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    }
    @media print {
      body { background-color: #ffffff; padding: 0; }
    }
  </style>
</head>
<body>
  ${snippet}
</body>
</html>`;
}

/**
 * 3. Composite vector SVG of all rendered formulas with transparent background and fitted viewBox
 */
export function buildCompositeSvg(
  doc: MathDocument,
  svgMap: Record<string, RenderedSvgFormula | null>
): string {
  const formulaItems = doc.bloques
    .map((block) => ({ block, rendered: svgMap[block.id] }))
    .filter(
      (entry): entry is { block: MathBlock; rendered: RenderedSvgFormula } =>
        Boolean(entry.rendered)
    );

  if (formulaItems.length === 0) {
    throw new Error('No hay fórmulas LaTeX renderizadas para exportar como SVG.');
  }

  const paddingX = 28;
  const paddingY = 24;
  const gapY = 28;
  const scale = 1.25;

  const maxFormulaWidth = Math.max(
    ...formulaItems.map((item) => item.rendered.widthPx * scale)
  );
  const totalWidth = Math.ceil(maxFormulaWidth + paddingX * 2);

  let currentY = paddingY;
  const nestedSvgs: string[] = [];

  for (const { rendered } of formulaItems) {
    const w = rendered.widthPx * scale;
    const h = rendered.heightPx * scale;
    const x = Math.round(((totalWidth - w) / 2) * 100) / 100;
    const y = Math.round(currentY * 100) / 100;

    // Extract inner contents of the MathJax SVG to nest as a clean <svg x y width height viewBox>
    const innerMatch = rendered.svgMarkup.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    const innerContent = innerMatch ? innerMatch[1] : '';

    nestedSvgs.push(
      `  <svg x="${x}" y="${y}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="${rendered.viewBox}">${innerContent}</svg>`
    );

    currentY += h + gapY;
  }

  const totalHeight = Math.ceil(currentY - gapY + paddingY);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}">
  <title>${escapeXml(doc.titulo)}</title>
${nestedSvgs.join('\n')}
</svg>`;
}

/**
 * Helper: Load a standalone SVG markup string into an HTMLImageElement via Data URL (never taints Canvas!)
 */
function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const encoded = encodeURIComponent(svgMarkup)
      .replace(/'/g, '%27')
      .replace(/"/g, '%22');
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo rasterizar el SVG vectorial de la fórmula.'));
    img.src = `data:image/svg+xml;charset=utf-8,${encoded}`;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * 4. High-Resolution 300 DPI (3x scaled) PNG Renderer respecting Transparent or Solid White background
 */
export async function renderDocumentToPngBlob(
  doc: MathDocument,
  svgMap: Record<string, RenderedSvgFormula | null>,
  bgMode: ExportBgMode
): Promise<Blob> {
  const SCALE = 3; // 3x scale (~300 DPI for print & docs)
  const CANVAS_WIDTH = 820;
  const PAD_X = 40;
  const PAD_Y = 36;
  const CONTENT_W = CANVAS_WIDTH - PAD_X * 2;
  const FONT_SANS = '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const FONT_DISPLAY = '"Plus Jakarta Sans", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // Preload all formula SVGs as Data URL images
  const loadedImages: Record<string, { img: HTMLImageElement; drawW: number; drawH: number }> = {};
  for (const block of doc.bloques) {
    const rendered = svgMap[block.id];
    if (!rendered) continue;
    const img = await loadSvgImage(rendered.svgMarkup);
    const maxW = CONTENT_W - 44;
    const baseScale = 1.15;
    let drawW = rendered.widthPx * baseScale;
    let drawH = rendered.heightPx * baseScale;
    if (drawW > maxW) {
      const ratio = maxW / drawW;
      drawW = maxW;
      drawH = drawH * ratio;
    }
    loadedImages[block.id] = { img, drawW, drawH };
  }

  // Measurement pass
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D no disponible en este navegador.');

  interface LayoutItem {
    block: MathBlock;
    stepLabel: string | null;
    textLines: string[];
    formula: { img: HTMLImageElement; drawW: number; drawH: number } | null;
    y: number;
    height: number;
    boxPadY: number;
    boxPadX: number;
  }

  mctx.font = `700 22px ${FONT_DISPLAY}`;
  const titleLines = wrapCanvasText(mctx, doc.titulo || 'Documento matemático', CONTENT_W);
  const titleLineHeight = 30;
  let cursorY = PAD_Y + titleLines.length * titleLineHeight + 22;

  const layoutItems: LayoutItem[] = [];
  let stepCounter = 0;

  for (const block of doc.bloques) {
    const isBoxed = block.tipo === 'paso_calculo' || block.tipo === 'resultado_final' || block.tipo === 'formula_bloque';
    const boxPadX = isBoxed ? 20 : 0;
    const boxPadY = isBoxed ? 16 : 4;
    const innerW = CONTENT_W - boxPadX * 2;

    let stepLabel: string | null = null;
    if (block.tipo === 'paso_calculo') {
      stepCounter++;
      stepLabel = `Paso ${stepCounter}`;
    } else if (block.tipo === 'resultado_final') {
      stepLabel = 'Resultado final';
    }

    mctx.font = `400 15px ${FONT_SANS}`;
    const textLines = block.contenido_texto.trim()
      ? wrapCanvasText(mctx, block.contenido_texto.trim(), innerW)
      : [];

    const formula = loadedImages[block.id] || null;

    let itemHeight = boxPadY * 2;
    if (stepLabel) itemHeight += 22;
    if (textLines.length > 0) itemHeight += textLines.length * 23 + (formula ? 14 : 0);
    if (formula) itemHeight += formula.drawH + 8;

    layoutItems.push({
      block,
      stepLabel,
      textLines,
      formula,
      y: cursorY,
      height: itemHeight,
      boxPadY,
      boxPadX,
    });

    cursorY += itemHeight + 14;
  }

  const totalHeight = Math.max(160, Math.ceil(cursorY + PAD_Y - 14));

  // Render pass at 3x scale
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH * SCALE;
  canvas.height = totalHeight * SCALE;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar el contexto gráfico de alta resolución.');

  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'top';

  if (bgMode === 'white') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight);
  } else {
    ctx.clearRect(0, 0, CANVAS_WIDTH, totalHeight);
  }

  // Draw Title
  ctx.font = `700 22px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#0f172a';
  let ty = PAD_Y;
  for (const line of titleLines) {
    ctx.fillText(line, PAD_X, ty);
    ty += titleLineHeight;
  }

  // Subtle divider under title
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_X, ty + 8);
  ctx.lineTo(PAD_X + CONTENT_W, ty + 8);
  ctx.stroke();

  // Draw Blocks
  for (const item of layoutItems) {
    const { block, stepLabel, textLines, formula, y, height, boxPadX, boxPadY } = item;

    if (block.tipo === 'resultado_final') {
      drawRoundedRect(ctx, PAD_X, y, CONTENT_W, height, 10);
      ctx.fillStyle = bgMode === 'transparent' ? 'rgba(236, 253, 245, 0.92)' : '#ecfdf5';
      ctx.fill();
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (block.tipo === 'paso_calculo') {
      drawRoundedRect(ctx, PAD_X, y, CONTENT_W, height, 8);
      ctx.fillStyle = bgMode === 'transparent' ? 'rgba(248, 250, 252, 0.88)' : '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (block.tipo === 'formula_bloque') {
      drawRoundedRect(ctx, PAD_X, y, CONTENT_W, height, 8);
      if (bgMode === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    let cy = y + boxPadY;
    const textX = PAD_X + boxPadX;

    if (stepLabel) {
      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillStyle = block.tipo === 'resultado_final' ? '#047857' : '#4338ca';
      ctx.fillText(stepLabel, textX, cy);
      cy += 22;
    }

    if (textLines.length > 0) {
      ctx.font = `400 15px ${FONT_SANS}`;
      ctx.fillStyle = '#334155';
      for (const line of textLines) {
        ctx.fillText(line, textX, cy);
        cy += 23;
      }
      if (formula) cy += 12;
    }

    if (formula) {
      const fx = PAD_X + (CONTENT_W - formula.drawW) / 2;
      ctx.drawImage(formula.img, fx, cy, formula.drawW, formula.drawH);
    }
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo codificar la imagen PNG de alta resolución.'));
    }, 'image/png');
  });
}

/**
 * Helper: Render a single MathJax SVG formula to a high-res PNG Uint8Array for OOXML .docx embedding
 */
async function renderFormulaSvgToPngBytes(
  rendered: RenderedSvgFormula
): Promise<{ bytes: Uint8Array; widthPx: number; heightPx: number }> {
  const SCALE = 4; // Crisp 4x raster for Word / Google Docs
  const pad = 8;
  const logicalW = Math.ceil(rendered.widthPx * 1.15 + pad * 2);
  const logicalH = Math.ceil(rendered.heightPx * 1.15 + pad * 2);

  const img = await loadSvgImage(rendered.svgMarkup);
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * SCALE;
  canvas.height = logicalH * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible para exportar a Word.');

  ctx.scale(SCALE, SCALE);
  ctx.clearRect(0, 0, logicalW, logicalH);
  ctx.drawImage(img, pad, pad, rendered.widthPx * 1.15, rendered.heightPx * 1.15);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Error al generar PNG de fórmula para Word.'));
    }, 'image/png');
  });

  const buffer = await blob.arrayBuffer();
  return {
    bytes: new Uint8Array(buffer),
    widthPx: logicalW,
    heightPx: logicalH,
  };
}

/**
 * 5. Genuine OOXML .docx Generator (Microsoft Word & Google Docs native compatibility)
 */
export async function buildDocxBlob(
  doc: MathDocument,
  svgMap: Record<string, RenderedSvgFormula | null>
): Promise<Blob> {
  const zip = new JSZip();

  interface EmbeddedImageRef {
    rId: string;
    filename: string;
    bytes: Uint8Array;
    cx: number; // width in EMUs
    cy: number; // height in EMUs
    docPrId: number;
  }

  const embeddedImages: EmbeddedImageRef[] = [];
  const blockImageMap: Record<string, EmbeddedImageRef> = {};

  // Max width inside standard A4/Letter Word margins (~6 inches = 5,486,400 EMUs)
  const MAX_EMU_WIDTH = 5486400;
  const PX_TO_EMU = 9525; // 1px at 96 DPI = 9525 EMUs

  let imgCounter = 0;
  for (const block of doc.bloques) {
    const rendered = svgMap[block.id];
    if (!rendered) continue;
    imgCounter++;
    const { bytes, widthPx, heightPx } = await renderFormulaSvgToPngBytes(rendered);
    let cx = Math.round(widthPx * PX_TO_EMU);
    let cy = Math.round(heightPx * PX_TO_EMU);
    if (cx > MAX_EMU_WIDTH) {
      const ratio = MAX_EMU_WIDTH / cx;
      cx = MAX_EMU_WIDTH;
      cy = Math.round(cy * ratio);
    }

    const ref: EmbeddedImageRef = {
      rId: `rId${imgCounter + 1}`,
      filename: `formula_${imgCounter}.png`,
      bytes,
      cx,
      cy,
      docPrId: imgCounter,
    };
    embeddedImages.push(ref);
    blockImageMap[block.id] = ref;
  }

  function makeImageParagraphXml(ref: EmbeddedImageRef): string {
    return `<w:p>
  <w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="160"/></w:pPr>
  <w:r>
    <w:drawing>
      <wp:inline distT="0" distB="0" distL="0" distR="0"
        xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
        <wp:extent cx="${ref.cx}" cy="${ref.cy}"/>
        <wp:docPr id="${ref.docPrId}" name="Formula ${ref.docPrId}"/>
        <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
            <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
              <pic:nvPicPr>
                <pic:cNvPr id="${ref.docPrId}" name="${ref.filename}"/>
                <pic:cNvPicPr/>
              </pic:nvPicPr>
              <pic:blipFill>
                <a:blip r:embed="${ref.rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/>
                <a:stretch><a:fillRect/></a:stretch>
              </pic:blipFill>
              <pic:spPr>
                <a:xfrm><a:off x="0" y="0"/><a:ext cx="${ref.cx}" cy="${ref.cy}"/></a:xfrm>
                <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
              </pic:spPr>
            </pic:pic>
          </a:graphicData>
        </a:graphic>
      </wp:inline>
    </w:drawing>
  </w:r>
</w:p>`;
  }

  const bodyParts: string[] = [];

  // Title paragraph
  bodyParts.push(`<w:p>
  <w:pPr><w:pStyle w:val="Heading1"/><w:spacing w:after="200"/></w:pPr>
  <w:r><w:t xml:space="preserve">${escapeXml(doc.titulo)}</w:t></w:r>
</w:p>`);

  let stepNum = 0;
  for (const block of doc.bloques) {
    const imgRef = blockImageMap[block.id];
    const text = block.contenido_texto.trim();

    if (block.tipo === 'resultado_final') {
      const innerCellParts: string[] = [
        `<w:p>
  <w:pPr><w:spacing w:before="40" w:after="80"/></w:pPr>
  <w:r><w:rPr><w:b/><w:color w:val="047857"/><w:sz w:val="20"/></w:rPr><w:t>Resultado final</w:t></w:r>
</w:p>`,
      ];
      if (text) {
        innerCellParts.push(`<w:p>
  <w:pPr><w:spacing w:after="100"/></w:pPr>
  <w:r><w:rPr><w:color w:val="0F172A"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
</w:p>`);
      }
      if (imgRef) {
        innerCellParts.push(makeImageParagraphXml(imgRef));
      }

      bodyParts.push(`<w:tbl>
  <w:tblPr>
    <w:tblW w:w="9000" w:type="dxa"/>
    <w:tblBorders>
      <w:top w:val="single" w:sz="6" w:space="0" w:color="A7F3D0"/>
      <w:left w:val="single" w:sz="6" w:space="0" w:color="A7F3D0"/>
      <w:bottom w:val="single" w:sz="6" w:space="0" w:color="A7F3D0"/>
      <w:right w:val="single" w:sz="6" w:space="0" w:color="A7F3D0"/>
    </w:tblBorders>
    <w:tblCellMar>
      <w:top w:w="140" w:type="dxa"/>
      <w:left w:w="200" w:type="dxa"/>
      <w:bottom w:w="140" w:type="dxa"/>
      <w:right w:w="200" w:type="dxa"/>
    </w:tblCellMar>
  </w:tblPr>
  <w:tr>
    <w:tc>
      <w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="ECFDF5"/></w:tcPr>
      ${innerCellParts.join('\n')}
    </w:tc>
  </w:tr>
</w:tbl>`);
      continue;
    }

    if (block.tipo === 'paso_calculo') {
      stepNum++;
      bodyParts.push(`<w:p>
  <w:pPr><w:spacing w:before="160" w:after="60"/></w:pPr>
  <w:r><w:rPr><w:b/><w:color w:val="4338CA"/><w:sz w:val="20"/></w:rPr><w:t>Paso ${stepNum}</w:t></w:r>
</w:p>`);
    }

    if (text) {
      bodyParts.push(`<w:p>
  <w:pPr><w:spacing w:before="40" w:after="100"/></w:pPr>
  <w:r><w:rPr><w:color w:val="334155"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>
</w:p>`);
    }

    if (imgRef) {
      bodyParts.push(makeImageParagraphXml(imgRef));
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${bodyParts.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr>
      <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
      <w:sz w:val="22"/>
      <w:color w:val="1E293B"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:rPr>
      <w:b/>
      <w:sz w:val="32"/>
      <w:color w:val="0F172A"/>
    </w:rPr>
  </w:style>
</w:styles>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${embeddedImages
    .map(
      (img) =>
        `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${img.filename}"/>`
    )
    .join('\n  ')}
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/_rels/document.xml.rels', docRelsXml);

  for (const img of embeddedImages) {
    zip.file(`word/media/${img.filename}`, img.bytes);
  }

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

/**
 * Individual Step Export: Standalone vector SVG for a single formula block
 */
export function buildSingleBlockSvg(
  rendered: RenderedSvgFormula,
  title = 'Paso matemático'
): string {
  const paddingX = 20;
  const paddingY = 16;
  const scale = 1.25;
  const w = rendered.widthPx * scale;
  const h = rendered.heightPx * scale;
  const totalWidth = Math.ceil(w + paddingX * 2);
  const totalHeight = Math.ceil(h + paddingY * 2);

  const innerMatch = rendered.svgMarkup.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
  const innerContent = innerMatch ? innerMatch[1] : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}">
  <title>${escapeXml(title)}</title>
  <svg x="${paddingX}" y="${paddingY}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="${rendered.viewBox}">${innerContent}</svg>
</svg>`;
}

/**
 * Individual Step Export: High-resolution 300 DPI (3x) PNG for a single step/block
 */
export async function renderSingleBlockToPngBlob(
  block: MathBlock,
  stepLabel: string | null,
  rendered: RenderedSvgFormula | null,
  bgMode: ExportBgMode
): Promise<Blob> {
  const SCALE = 3;
  const FONT_SANS =
    '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const text = block.contenido_texto.trim();
  const hasOnlyFormula = !text && !stepLabel && Boolean(rendered);

  // Tightly fitted high-res formula PNG when in "Solo cálculos" mode (no prose)
  if (hasOnlyFormula && rendered) {
    const padX = 28;
    const padY = 22;
    const baseScale = 1.25;
    const drawW = rendered.widthPx * baseScale;
    const drawH = rendered.heightPx * baseScale;
    const logicalW = Math.max(120, Math.ceil(drawW + padX * 2));
    const logicalH = Math.max(64, Math.ceil(drawH + padY * 2));

    const img = await loadSvgImage(rendered.svgMarkup);
    const canvas = document.createElement('canvas');
    canvas.width = logicalW * SCALE;
    canvas.height = logicalH * SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D no disponible.');

    ctx.scale(SCALE, SCALE);
    if (bgMode === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, logicalW, logicalH);
    } else {
      ctx.clearRect(0, 0, logicalW, logicalH);
    }
    ctx.drawImage(img, (logicalW - drawW) / 2, (logicalH - drawH) / 2, drawW, drawH);

    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Error al codificar PNG.'))), 'image/png');
    });
  }

  // Card layout for block with label / Spanish explanation + formula
  const CANVAS_WIDTH = 780;
  const PAD = 24;
  const INNER_W = CANVAS_WIDTH - PAD * 2;
  const BOX_PAD_X = 20;
  const BOX_PAD_Y = 16;
  const TEXT_W = INNER_W - BOX_PAD_X * 2;

  let loadedFormula: { img: HTMLImageElement; drawW: number; drawH: number } | null = null;
  if (rendered) {
    const img = await loadSvgImage(rendered.svgMarkup);
    const maxW = TEXT_W;
    const baseScale = 1.18;
    let drawW = rendered.widthPx * baseScale;
    let drawH = rendered.heightPx * baseScale;
    if (drawW > maxW) {
      const ratio = maxW / drawW;
      drawW = maxW;
      drawH = drawH * ratio;
    }
    loadedFormula = { img, drawW, drawH };
  }

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D no disponible.');
  mctx.font = `400 15px ${FONT_SANS}`;
  const textLines = text ? wrapCanvasText(mctx, text, TEXT_W) : [];

  let boxHeight = BOX_PAD_Y * 2;
  if (stepLabel) boxHeight += 22;
  if (textLines.length > 0) boxHeight += textLines.length * 23 + (loadedFormula ? 14 : 0);
  if (loadedFormula) boxHeight += loadedFormula.drawH + 6;

  const totalHeight = Math.max(96, Math.ceil(boxHeight + PAD * 2));

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH * SCALE;
  canvas.height = totalHeight * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible.');

  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'top';

  if (bgMode === 'white') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight);
  } else {
    ctx.clearRect(0, 0, CANVAS_WIDTH, totalHeight);
  }

  // Subtle container box matching preview style
  drawRoundedRect(ctx, PAD, PAD, INNER_W, boxHeight, 10);
  if (block.tipo === 'resultado_final') {
    ctx.fillStyle = bgMode === 'transparent' ? 'rgba(236, 253, 245, 0.94)' : '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else if (block.tipo === 'paso_calculo') {
    ctx.fillStyle = bgMode === 'transparent' ? 'rgba(248, 250, 252, 0.92)' : '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();
  } else {
    if (bgMode === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  let cy = PAD + BOX_PAD_Y;
  const textX = PAD + BOX_PAD_X;

  if (stepLabel) {
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillStyle = block.tipo === 'resultado_final' ? '#047857' : '#4338ca';
    ctx.fillText(stepLabel, textX, cy);
    cy += 22;
  }

  if (textLines.length > 0) {
    ctx.font = `400 15px ${FONT_SANS}`;
    ctx.fillStyle = '#334155';
    for (const line of textLines) {
      ctx.fillText(line, textX, cy);
      cy += 23;
    }
    if (loadedFormula) cy += 12;
  }

  if (loadedFormula) {
    const fx = PAD + (INNER_W - loadedFormula.drawW) / 2;
    ctx.drawImage(loadedFormula.img, fx, cy, loadedFormula.drawW, loadedFormula.drawH);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Error al codificar PNG del paso.'))), 'image/png');
  });
}

/**
 * Batch Individual Export: Generates a .zip archive with every step exported separately (PNG 300 DPI + SVG)
 */
export async function buildStepsZipBlob(
  doc: MathDocument,
  svgMap: Record<string, RenderedSvgFormula | null>,
  bgMode: ExportBgMode,
  showStepLabels: boolean
): Promise<Blob> {
  const zip = new JSZip();
  let stepCounter = 0;

  for (let i = 0; i < doc.bloques.length; i++) {
    const block = doc.bloques[i];
    const rendered = svgMap[block.id] ?? null;
    const prefix = String(i + 1).padStart(2, '0');

    let stepLabel: string | null = null;
    let slugPart = 'bloque';
    if (block.tipo === 'paso_calculo') {
      stepCounter++;
      stepLabel = showStepLabels ? `Paso ${stepCounter}` : null;
      slugPart = `paso-${stepCounter}`;
    } else if (block.tipo === 'resultado_final') {
      stepLabel = showStepLabels ? 'Resultado final' : null;
      slugPart = 'resultado-final';
    } else if (block.tipo === 'formula_bloque') {
      slugPart = 'formula';
    } else {
      slugPart = 'introduccion';
    }

    const pngBlob = await renderSingleBlockToPngBlob(block, stepLabel, rendered, bgMode);
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    zip.file(`${prefix}-${slugPart}-300dpi.png`, pngBytes);

    if (rendered) {
      const svgMarkup = buildSingleBlockSvg(rendered, stepLabel || doc.titulo);
      zip.file(`${prefix}-${slugPart}.svg`, svgMarkup);
    }
  }

  return zip.generateAsync({ type: 'blob' });
}

