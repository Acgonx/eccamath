import { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import type { ChemicalAtom, ChemicalBond, ChemistryPayload, ExportBgMode, ToastMessage } from '../types/math';
import {
  formatFormalCharge,
  formatFormulaUnicode,
  getElementMeta,
} from '../utils/chemistryEngine';

interface MoleculeViewer2DProps {
  molecule: ChemistryPayload;
  bgMode: ExportBgMode;
  onNotify: (type: ToastMessage['type'], title: string, description?: string) => void;
}

const SVG_WIDTH = 680;
const SVG_HEIGHT = 400;
const PADDING = 72;

function computeLonePairDirections(
  atom: ChemicalAtom,
  allAtoms: Map<number, ChemicalAtom>,
  bonds: ChemicalBond[],
  count: number
): number[] {
  if (count <= 0) return [];
  const connectedAngles: number[] = [];
  for (const b of bonds) {
    if (b.origen === atom.id || b.destino === atom.id) {
      const otherId = b.origen === atom.id ? b.destino : b.origen;
      const other = allAtoms.get(otherId);
      if (!other) continue;
      connectedAngles.push(Math.atan2(other.y2d - atom.y2d, other.x2d - atom.x2d));
    }
  }

  // Average vector of connected bonds -> place lone pairs on opposite hemisphere
  let baseAngle = -Math.PI / 2;
  if (connectedAngles.length > 0) {
    let sx = 0;
    let sy = 0;
    for (const a of connectedAngles) {
      sx += Math.cos(a);
      sy += Math.sin(a);
    }
    if (Math.hypot(sx, sy) > 0.05) {
      baseAngle = Math.atan2(-sy, -sx);
    } else {
      // Opposite bonds (e.g. linear) -> perpendicular
      baseAngle = connectedAngles[0] + Math.PI / 2;
    }
  }

  if (count === 1) return [baseAngle];
  if (count === 2) return [baseAngle - 0.62, baseAngle + 0.62];
  if (count === 3) return [baseAngle - 1.15, baseAngle, baseAngle + 1.15];
  return [baseAngle - 1.35, baseAngle - 0.45, baseAngle + 0.45, baseAngle + 1.35];
}

export function MoleculeViewer2D({ molecule, bgMode, onNotify }: MoleculeViewer2DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [showLonePairs, setShowLonePairs] = useState(true);
  const [showCpkSpheres, setShowCpkSpheres] = useState(true);
  const [hoveredAtomId, setHoveredAtomId] = useState<number | null>(null);

  const layout = useMemo(() => {
    const atoms = molecule.atomos;
    if (!atoms.length) {
      return {
        points: new Map<number, { sx: number; sy: number; atom: ChemicalAtom }>(),
        scale: 1,
      };
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const a of atoms) {
      if (a.x2d < minX) minX = a.x2d;
      if (a.x2d > maxX) maxX = a.x2d;
      if (a.y2d < minY) minY = a.y2d;
      if (a.y2d > maxY) maxY = a.y2d;
    }

    const spanX = Math.max(maxX - minX, 1.5);
    const spanY = Math.max(maxY - minY, 1.5);
    const availW = SVG_WIDTH - PADDING * 2;
    const availH = SVG_HEIGHT - PADDING * 2;
    const scale = Math.min(availW / spanX, availH / spanY, 92);

    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const points = new Map<number, { sx: number; sy: number; atom: ChemicalAtom }>();
    for (const atom of atoms) {
      points.set(atom.id, {
        sx: SVG_WIDTH / 2 + (atom.x2d - midX) * scale,
        sy: SVG_HEIGHT / 2 + (atom.y2d - midY) * scale,
        atom,
      });
    }

    return { points, scale };
  }, [molecule.atomos]);

  const atomById = useMemo(
    () => new Map(molecule.atomos.map((a) => [a.id, a])),
    [molecule.atomos]
  );

  const hoveredAtom = hoveredAtomId !== null ? atomById.get(hoveredAtomId) ?? null : null;
  const hoveredMeta = hoveredAtom ? getElementMeta(hoveredAtom.elemento) : null;

  const serializeCleanSvg = (includeBackground: boolean): string | null => {
    const el = svgRef.current;
    if (!el) return null;
    const clone = el.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(SVG_WIDTH));
    clone.setAttribute('height', String(SVG_HEIGHT));
    if (!includeBackground) {
      const bgRect = clone.querySelector('[data-export-bg="true"]');
      if (bgRect) bgRect.setAttribute('fill', 'none');
    }
    return new XMLSerializer().serializeToString(clone);
  };

  const handleDownloadSvg = () => {
    const markup = serializeCleanSvg(bgMode === 'white');
    if (!markup) return;
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(molecule.formula_molecular || 'molecula').replace(/[^a-zA-Z0-9]/g, '_')}_2D.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('success', 'Diagrama 2D SVG descargado', 'Gráfico vectorial puro listo para editar.');
  };

  const handleDownloadPng = () => {
    const markup = serializeCleanSvg(bgMode === 'white');
    if (!markup) return;
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const scale = 3; // 300 DPI equivalent
      const canvas = document.createElement('canvas');
      canvas.width = SVG_WIDTH * scale;
      canvas.height = SVG_HEIGHT * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      if (bgMode === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, SVG_WIDTH, SVG_HEIGHT);
      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${(molecule.formula_molecular || 'molecula').replace(/[^a-zA-Z0-9]/g, '_')}_2D_300dpi.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(pngUrl);
        onNotify('success', 'Imagen 2D PNG descargada', 'Resolución 300 DPI exportada.');
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      onNotify('error', 'No se pudo exportar el PNG 2D', 'Intenta descargar el formato SVG.');
    };
    img.src = url;
  };

  const atomRadius = showCpkSpheres ? 19 : 16;

  return (
    <div className="space-y-3">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showLonePairs}
              onChange={(e) => setShowLonePairs(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Pares libres (Lewis)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showCpkSpheres}
              onChange={(e) => setShowCpkSpheres(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Nodos CPK</span>
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>2D SVG</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>2D PNG</span>
          </button>
        </div>
      </div>

      {/* Pure Vector 2D SVG Canvas */}
      <div className="relative rounded-xl border border-slate-200 bg-white overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Estructura molecular 2D de ${molecule.nombre} (${molecule.formula_molecular})`}
        >
          <defs>
            <marker
              id="coord-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#4f46e5" />
            </marker>
          </defs>

          <rect
            data-export-bg="true"
            x="0"
            y="0"
            width={SVG_WIDTH}
            height={SVG_HEIGHT}
            fill="#ffffff"
          />

          {/* Subtle scientific drafting grid */}
          <g stroke="#f1f5f9" strokeWidth="1">
            {Array.from({ length: 16 }, (_, i) => (
              <line key={`v-${i}`} x1={(i + 1) * 40} y1="0" x2={(i + 1) * 40} y2={SVG_HEIGHT} />
            ))}
            {Array.from({ length: 9 }, (_, i) => (
              <line key={`h-${i}`} x1="0" y1={(i + 1) * 40} x2={SVG_WIDTH} y2={(i + 1) * 40} />
            ))}
          </g>

          {/* Bonds Layer */}
          <g strokeLinecap="round">
            {molecule.enlaces.map((bond, idx) => {
              const p1 = layout.points.get(bond.origen);
              const p2 = layout.points.get(bond.destino);
              if (!p1 || !p2) return null;

              const dx = p2.sx - p1.sx;
              const dy = p2.sy - p1.sy;
              const len = Math.hypot(dx, dy);
              if (len < 1) return null;

              const ux = dx / len;
              const uy = dy / len;
              // Perpendicular unit vector
              const px = -uy;
              const py = ux;

              const trim = Math.min(atomRadius + 3, len * 0.35);
              const x1 = p1.sx + ux * trim;
              const y1 = p1.sy + uy * trim;
              const x2 = p2.sx - ux * trim;
              const y2 = p2.sy - uy * trim;

              const bondType = bond.tipo ?? 'covalente';

              if (bondType === 'ionico') {
                return (
                  <line
                    key={`bond-${idx}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#6366f1"
                    strokeWidth="2.4"
                    strokeDasharray="5 5"
                  />
                );
              }

              if (bondType === 'coordinado') {
                return (
                  <line
                    key={`bond-${idx}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#4f46e5"
                    strokeWidth="2.4"
                    markerEnd="url(#coord-arrow)"
                  />
                );
              }

              if (bondType === 'aromatico') {
                const offset = 4.2;
                return (
                  <g key={`bond-${idx}`}>
                    <line
                      x1={x1 + px * offset}
                      y1={y1 + py * offset}
                      x2={x2 + px * offset}
                      y2={y2 + py * offset}
                      stroke="#1e293b"
                      strokeWidth="2.3"
                    />
                    <line
                      x1={x1 - px * offset}
                      y1={y1 - py * offset}
                      x2={x2 - px * offset}
                      y2={y2 - py * offset}
                      stroke="#475569"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                    />
                  </g>
                );
              }

              if (bond.orden === 2) {
                const offset = 4.2;
                return (
                  <g key={`bond-${idx}`}>
                    <line
                      x1={x1 + px * offset}
                      y1={y1 + py * offset}
                      x2={x2 + px * offset}
                      y2={y2 + py * offset}
                      stroke="#1e293b"
                      strokeWidth="2.4"
                    />
                    <line
                      x1={x1 - px * offset}
                      y1={y1 - py * offset}
                      x2={x2 - px * offset}
                      y2={y2 - py * offset}
                      stroke="#1e293b"
                      strokeWidth="2.4"
                    />
                  </g>
                );
              }

              if (bond.orden === 3) {
                const offset = 6.2;
                return (
                  <g key={`bond-${idx}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="#1e293b"
                      strokeWidth="2.2"
                    />
                    <line
                      x1={x1 + px * offset}
                      y1={y1 + py * offset}
                      x2={x2 + px * offset}
                      y2={y2 + py * offset}
                      stroke="#1e293b"
                      strokeWidth="2.2"
                    />
                    <line
                      x1={x1 - px * offset}
                      y1={y1 - py * offset}
                      x2={x2 - px * offset}
                      y2={y2 - py * offset}
                      stroke="#1e293b"
                      strokeWidth="2.2"
                    />
                  </g>
                );
              }

              return (
                <line
                  key={`bond-${idx}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#1e293b"
                  strokeWidth="2.6"
                />
              );
            })}
          </g>

          {/* Atoms & Lewis Lone Pairs Layer */}
          <g>
            {molecule.atomos.map((atom) => {
              const pt = layout.points.get(atom.id);
              if (!pt) return null;
              const meta = getElementMeta(atom.elemento);
              const isHovered = hoveredAtomId === atom.id;
              const chargeLabel = formatFormalCharge(atom.carga_formal);
              const lonePairs = showLonePairs ? atom.pares_libres ?? 0 : 0;
              const lpAngles = computeLonePairDirections(atom, atomById, molecule.enlaces, lonePairs);

              return (
                <g
                  key={`atom-${atom.id}`}
                  transform={`translate(${pt.sx}, ${pt.sy})`}
                  onMouseEnter={() => setHoveredAtomId(atom.id)}
                  onMouseLeave={() => setHoveredAtomId(null)}
                  className="cursor-pointer"
                >
                  {/* Lewis lone pairs */}
                  {lpAngles.map((angle, lpIdx) => {
                    const dist = atomRadius + 8.5;
                    const cx = Math.cos(angle) * dist;
                    const cy = Math.sin(angle) * dist;
                    const tx = -Math.sin(angle) * 3.4;
                    const ty = Math.cos(angle) * 3.4;
                    return (
                      <g key={`lp-${lpIdx}`}>
                        <circle cx={cx + tx} cy={cy + ty} r="2.3" fill="#4f46e5" />
                        <circle cx={cx - tx} cy={cy - ty} r="2.3" fill="#4f46e5" />
                      </g>
                    );
                  })}

                  {/* Atom backdrop circle */}
                  {showCpkSpheres ? (
                    <circle
                      r={isHovered ? atomRadius + 2 : atomRadius}
                      fill={meta.cpkColor}
                      stroke={isHovered ? '#4f46e5' : meta.strokeColor}
                      strokeWidth={isHovered ? 2.6 : 1.7}
                    />
                  ) : (
                    <circle
                      r={atomRadius}
                      fill="#ffffff"
                      stroke={isHovered ? '#4f46e5' : 'none'}
                      strokeWidth={isHovered ? 1.8 : 0}
                    />
                  )}

                  {/* Chemical symbol */}
                  <text
                    x="0"
                    y="0.5"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={meta.symbol.length > 1 ? '13.5' : '15.5'}
                    fontWeight="700"
                    fontFamily="Inter, system-ui, sans-serif"
                    fill={showCpkSpheres ? meta.textColor : meta.strokeColor}
                  >
                    {meta.symbol}
                  </text>

                  {/* Formal charge superscript */}
                  {chargeLabel && (
                    <g transform={`translate(${atomRadius - 1}, ${-atomRadius + 2})`}>
                      <circle r="8.5" fill="#fef3c7" stroke="#d97706" strokeWidth="1.2" />
                      <text
                        x="0"
                        y="0.5"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="10"
                        fontWeight="700"
                        fontFamily="Inter, system-ui, sans-serif"
                        fill="#92400e"
                      >
                        {chargeLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* Subtle bottom-left formula caption inside SVG for clean export */}
          <text
            x="16"
            y={SVG_HEIGHT - 14}
            fontSize="12"
            fontWeight="600"
            fontFamily="Inter, system-ui, sans-serif"
            fill="#64748b"
          >
            {molecule.nombre} ({formatFormulaUnicode(molecule.formula_molecular)})
          </text>
        </svg>

        {/* Non-obstructive bottom-right hover inspector */}
        {hoveredAtom && hoveredMeta && (
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs text-slate-700 shadow-sm">
            <span className="font-semibold text-slate-900">
              {hoveredMeta.name} ({hoveredMeta.symbol})
            </span>
            {hoveredMeta.atomicNumber > 0 && (
              <span className="text-slate-500">
                {' '}
                · Z = {hoveredMeta.atomicNumber} · {hoveredMeta.atomicMass} u
              </span>
            )}
            {(hoveredAtom.pares_libres ?? 0) > 0 && (
              <span className="text-indigo-700">
                {' '}
                · {hoveredAtom.pares_libres}{' '}
                {hoveredAtom.pares_libres === 1 ? 'par libre' : 'pares libres'}
              </span>
            )}
            {(hoveredAtom.carga_formal ?? 0) !== 0 && (
              <span className="text-amber-700">
                {' '}
                · carga {formatFormalCharge(hoveredAtom.carga_formal)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Compact bond legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 px-1">
        <span>— Simple (σ)</span>
        <span>= Doble (σ+π)</span>
        <span>≡ Triple (σ+2π)</span>
        <span>┅ Iónico / Aromático</span>
        <span>→ Coordinado</span>
        <span className="text-indigo-600">•• Pares libres</span>
      </div>
    </div>
  );
}
