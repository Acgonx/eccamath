import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Compass,
  PenLine,
  ShieldCheck,
} from 'lucide-react';
import type { CasVerificationReport } from '../types/math';

interface VerificationBannerProps {
  report: CasVerificationReport;
}

export function VerificationBanner({ report }: VerificationBannerProps) {
  const [expanded, setExpanded] = useState(false);

  const tone =
    report.state === 'verified'
      ? {
          container: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
          iconWrap: 'text-emerald-700',
          label: 'text-emerald-900',
          sub: 'text-emerald-800/80',
          button: 'text-emerald-800 hover:bg-emerald-100/80',
          Icon: ShieldCheck,
        }
      : report.state === 'mismatch'
        ? {
            container: 'bg-rose-50/80 border-rose-200 text-rose-950',
            iconWrap: 'text-rose-700',
            label: 'text-rose-900',
            sub: 'text-rose-800/80',
            button: 'text-rose-800 hover:bg-rose-100/80',
            Icon: AlertTriangle,
          }
        : report.state === 'manual_edited'
          ? {
              container: 'bg-slate-100/80 border-slate-200 text-slate-900',
              iconWrap: 'text-slate-600',
              label: 'text-slate-900',
              sub: 'text-slate-600',
              button: 'text-slate-700 hover:bg-slate-200/70',
              Icon: PenLine,
            }
          : {
              container: 'bg-amber-50/75 border-amber-200 text-amber-950',
              iconWrap: 'text-amber-700',
              label: 'text-amber-900',
              sub: 'text-amber-800/80',
              button: 'text-amber-800 hover:bg-amber-100/80',
              Icon: Compass,
            };

  const StatusIcon = tone.Icon;
  const hasTechnicalDetail = Boolean(report.expressionUsed || report.casResult || report.detail);

  return (
    <section
      id="verificador-cas"
      aria-label="Estado de verificación matemática"
      className={`rounded-lg border px-4 py-3 transition-colors ${tone.container}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <StatusIcon className={`h-4 w-4 mt-0.5 shrink-0 ${tone.iconWrap}`} aria-hidden="true" />
          <div className="min-w-0">
            <p className={`text-sm font-semibold leading-snug ${tone.label}`}>
              {report.label}
            </p>
            {!expanded && (
              <p className={`text-xs mt-0.5 leading-relaxed ${tone.sub} truncate max-w-xl`}>
                {report.detail}
              </p>
            )}
          </div>
        </div>

        {hasTechnicalDetail && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${tone.button}`}
          >
            <span>{expanded ? 'Ocultar traza CAS' : 'Ver traza CAS'}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-black/10 space-y-2 text-xs">
          <p className={tone.sub}>{report.detail}</p>
          {report.expressionUsed && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div className="rounded bg-white/80 border border-black/10 px-2.5 py-1.5">
                <span className="block text-[11px] font-medium text-slate-500">
                  Expresión Nerdamer
                </span>
                <code className="block font-mono text-xs text-slate-900 break-all mt-0.5">
                  {report.expressionUsed}
                </code>
              </div>
              {report.casResult && (
                <div className="rounded bg-white/80 border border-black/10 px-2.5 py-1.5">
                  <span className="block text-[11px] font-medium text-slate-500">
                    Resultado exacto CAS
                  </span>
                  <code className="block font-mono text-xs text-slate-900 break-all mt-0.5 tabular-nums">
                    {report.casResult}
                  </code>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
