export type MathBlockType =
  | 'texto'
  | 'paso_calculo'
  | 'formula_bloque'
  | 'resultado_final';

export interface MathBlock {
  id: string;
  tipo: MathBlockType;
  contenido_texto: string;
  latex: string;
}

export interface MathVerificationPayload {
  es_verificable: boolean;
  expresion_nerdamer: string;
  resultado_gemini_nerdamer: string;
}

export interface GraphFunctionItem {
  id: string;
  expresion: string;
  etiqueta: string;
  color: string;
  visible: boolean;
  showDerivative?: boolean;
}

export interface GraphPointItem {
  id: string;
  x: number;
  y: number;
  etiqueta: string;
  color?: string;
}

export interface GraphIntegralArea {
  enabled: boolean;
  functionId?: string;
  expresion: string;
  desde: number;
  hasta: number;
}

export interface GraphViewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface GraphConfigPayload {
  disponible: boolean;
  titulo: string;
  dominio: GraphViewport;
  funciones: Array<{
    expresion: string;
    etiqueta: string;
  }>;
  area_integral?: {
    expresion: string;
    desde: number;
    hasta: number;
  } | null;
  puntos?: Array<{
    x: number;
    y: number;
    etiqueta: string;
  }>;
}

export type ChemicalBondType = 'covalente' | 'ionico' | 'coordinado' | 'aromatico';

export interface ChemicalAtom {
  id: number;
  elemento: string;
  carga_formal?: number;
  pares_libres?: number;
  x2d: number;
  y2d: number;
  x3d: number;
  y3d: number;
  z3d: number;
}

export interface ChemicalBond {
  origen: number;
  destino: number;
  orden: 1 | 2 | 3;
  tipo?: ChemicalBondType;
}

export interface ChemistryPayload {
  disponible: boolean;
  nombre: string;
  formula_molecular: string;
  nomenclatura_iupac: string;
  nomenclatura_tradicional: string;
  geometria_molecular: string;
  tipo_enlace: string;
  atomos: ChemicalAtom[];
  enlaces: ChemicalBond[];
}

export interface MathDocument {
  titulo: string;
  bloques: MathBlock[];
  verificacion: MathVerificationPayload;
  grafica?: GraphConfigPayload | null;
  quimica?: ChemistryPayload | null;
}

export type CasVerificationState =
  | 'verified'
  | 'symbolic'
  | 'mismatch'
  | 'manual_edited';

export interface CasVerificationReport {
  state: CasVerificationState;
  label: string;
  detail: string;
  casResult: string | null;
  geminiResult: string | null;
  expressionUsed: string | null;
  retriesPerformed: number;
}

export type DetailLevel = 'esquematico' | 'didactico';
export type ExportBgMode = 'transparent' | 'white';
export type OutputContentMode = 'completo' | 'solo_calculos' | 'solo_resultado';
export type CompressionPreset = 'ahorro' | 'equilibrado' | 'nitido';
export type AttachmentAnalysisMode = 'transcribir_y_resolver' | 'solo_transcribir';

export type OptimizedAttachmentPart =
  | {
      kind: 'image';
      mimeType: 'image/jpeg';
      base64: string;
      width: number;
      height: number;
      bytes: number;
      label: string;
      previewDataUrl: string;
    }
  | {
      kind: 'document';
      mimeType: 'application/pdf';
      base64: string;
      bytes: number;
      label: string;
    }
  | {
      kind: 'text';
      text: string;
      bytes: number;
      label: string;
    };

export interface PreparedDocumentAttachment {
  id: string;
  fileName: string;
  sourceType: 'image' | 'pdf' | 'docx' | 'text' | 'camera';
  originalBytes: number;
  optimizedBytes: number;
  originalDimensions?: { width: number; height: number };
  optimizedDimensions?: { width: number; height: number };
  totalPages?: number;
  selectedPages?: number[];
  selectedPageRange?: string;
  grayscaleApplied: boolean;
  preset: CompressionPreset;
  parts: OptimizedAttachmentPart[];
  previewDataUrl?: string;
  textExcerpt?: string;
}

export interface ExamplePrompt {
  id: string;
  category: string;
  shortTitle: string;
  prompt: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'error';
  title: string;
  description?: string;
}

declare global {
  interface Window {
    MathJax?: {
      tex2svg?: (tex: string, options?: { display?: boolean }) => HTMLElement;
      tex2svgPromise?: (tex: string, options?: { display?: boolean }) => Promise<HTMLElement>;
      startup?: {
        promise?: Promise<void>;
      };
    };
  }
}
