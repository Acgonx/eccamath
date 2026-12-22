import { useEffect, useMemo, useState } from 'react';
import { Atom, Box, FlaskConical, Layers } from 'lucide-react';
import type { ChemistryPayload, ExportBgMode, ToastMessage } from '../types/math';
import {
  formatFormulaUnicode,
  PRESET_MOLECULES,
  sanitizeAndRelaxMolecule,
} from '../utils/chemistryEngine';
import { MoleculeViewer2D } from './MoleculeViewer2D';
import { MoleculeViewer3D } from './MoleculeViewer3D';

interface ChemistryStudioProps {
  chemistryPayload?: ChemistryPayload | null;
  bgMode: ExportBgMode;
  onNotify: (type: ToastMessage['type'], title: string, description?: string) => void;
}

export function ChemistryStudio({ chemistryPayload, bgMode, onNotify }: ChemistryStudioProps) {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [activePayload, setActivePayload] = useState<ChemistryPayload>(() =>
    chemistryPayload?.disponible && chemistryPayload.atomos?.length
      ? chemistryPayload
      : PRESET_MOLECULES[0]
  );

  // Sync automatically whenever Gemini returns a new chemical molecule
  useEffect(() => {
    if (chemistryPayload?.disponible && chemistryPayload.atomos?.length > 0) {
      setActivePayload(chemistryPayload);
    }
  }, [chemistryPayload]);

  const normalized = useMemo(() => sanitizeAndRelaxMolecule(activePayload), [activePayload]);
  const mol = normalized.molecule;

  const isFromPrompt = Boolean(
    chemistryPayload?.disponible &&
      chemistryPayload.formula_molecular === activePayload.formula_molecular &&
      chemistryPayload.nombre === activePayload.nombre
  );

  return (
    <div id="quimica" className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {/* Header Bar */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 truncate">
              {mol.nombre}{' '}
              {mol.formula_molecular && (
                <span className="font-mono font-semibold text-indigo-700">
                  ({formatFormulaUnicode(mol.formula_molecular)})
                </span>
              )}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isFromPrompt
              ? 'Estructura generada desde tu consulta con geometría validada'
              : 'Molécula de referencia · Escribe cualquier compuesto en el enunciado para formularlo'}
          </p>
        </div>

        {/* 2D / 3D Switch */}
        <div
          role="tablist"
          aria-label="Modo de visualización molecular"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === '2d'}
            onClick={() => setViewMode('2d')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === '2d'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vista 2D (Enlaces)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === '3d'}
            onClick={() => setViewMode('3d')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewMode === '3d'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vista 3D (Interactiva)</span>
          </button>
        </div>
      </div>

      {/* Main Visualization Area */}
      <div className="p-5 space-y-5">
        {viewMode === '2d' ? (
          <MoleculeViewer2D molecule={mol} bgMode={bgMode} onNotify={onNotify} />
        ) : (
          <MoleculeViewer3D molecule={mol} bgMode={bgMode} onNotify={onNotify} />
        )}

        {/* Deterministic Chemical Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100 text-xs">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">
              Nomenclatura IUPAC
            </span>
            <span className="block text-slate-900 font-medium mt-0.5">
              {mol.nomenclatura_iupac || '—'}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">
              Nomenclatura tradicional
            </span>
            <span className="block text-slate-900 font-medium mt-0.5">
              {mol.nomenclatura_tradicional || '—'}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">
              Geometría y enlace
            </span>
            <span className="block text-slate-900 font-medium mt-0.5">
              {mol.geometria_molecular || '—'}
              {mol.tipo_enlace ? ` · ${mol.tipo_enlace}` : ''}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5">
            <span className="block text-[11px] font-semibold text-slate-500">
              Composición y masa molar (calculada)
            </span>
            <span className="block text-slate-900 font-medium mt-0.5 tabular-nums">
              {mol.atomos.length} átomos · {mol.enlaces.length} enlaces
              {normalized.molarMass !== null ? ` · ${normalized.molarMass.toFixed(2)} g/mol` : ''}
            </span>
          </div>
        </div>

        {/* Built-in Verified Reference Molecules Library */}
        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Atom className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Biblioteca de referencia (2D / 3D)</span>
            </span>
            {(normalized.was2dRelaxed || normalized.was3dRelaxed) && (
              <span className="text-[11px] text-slate-500">
                Geometría optimizada automáticamente
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_MOLECULES.map((preset) => {
              const active =
                mol.formula_molecular === preset.formula_molecular && mol.nombre === preset.nombre;
              return (
                <button
                  key={`${preset.formula_molecular}-${preset.nombre}`}
                  type="button"
                  onClick={() => setActivePayload(preset)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {preset.nombre} ({formatFormulaUnicode(preset.formula_molecular)})
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
