import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import type { StudentScript } from '../../../types/redpen';
import {
  buildScoreBreakdownSummary,
  getScoredScripts,
  pickLatestScoredScript,
  type BreakdownRowStatus,
} from '../../../utils/widgetMetrics';

interface ScoreBreakdownWidgetBaseProps {
  variant?: 'dashboard' | 'detail';
  script?: StudentScript;
  scripts?: StudentScript[];
  onOpenScript?: (script: StudentScript) => void;
  onGoToSubmit?: () => void;
}

const STATUS_META: Record<
  BreakdownRowStatus,
  { barClass: string; textClass: string; label: string }
> = {
  strong: {
    barClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    label: 'Strong',
  },
  solid: {
    barClass: 'bg-[#0F1D3A]',
    textClass: 'text-slate-600',
    label: 'Solid',
  },
  focus: {
    barClass: 'bg-[#DC2626]',
    textClass: 'text-[#DC2626]',
    label: 'Focus area',
  },
};

export function ScoreBreakdownWidget({
  variant = 'dashboard',
  script,
  scripts = [],
  onOpenScript,
  onGoToSubmit,
}: ScoreBreakdownWidgetBaseProps) {
  const scoredScripts = useMemo(() => {
    if (variant === 'detail' && script) return [script];
    return getScoredScripts(scripts);
  }, [variant, script, scripts]);

  const [selectedScriptId, setSelectedScriptId] = useState<string | null>(null);

  const activeScript = useMemo(() => {
    if (variant === 'detail') return script ?? null;
    return pickLatestScoredScript(scoredScripts, selectedScriptId);
  }, [variant, script, scoredScripts, selectedScriptId]);

  const summary = useMemo(() => {
    if (!activeScript) return null;
    return buildScoreBreakdownSummary(activeScript);
  }, [activeScript]);

  if (!summary || !activeScript) {
    return (
      <section
        aria-label="Score Breakdown Widget"
        data-testid="score-breakdown-widget"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200/70 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#0F1D3A]">
              Score Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              COEMA essay rubric &amp; Core Maths M1/A1 marks
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-[#0F1D3A]" aria-hidden="true" />
          </span>
        </div>

        <div className="p-6 text-center space-y-3">
          <p className="text-sm font-bold text-[#0F1D3A]">
            No rubric score breakdown available yet
          </p>
          <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
            Submit a handwritten Paper 2 script to get an instant AI rubric score breakdown while your verified WAEC examiner completes marking.
          </p>
          {onGoToSubmit && (
            <button
              type="button"
              onClick={onGoToSubmit}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Submit Script for Breakdown</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  const isDetail = variant === 'detail';
  const rubricSubtitle =
    summary.mode === 'coema'
      ? 'Official COEMA Marking Rubric'
      : 'Method (M1) & Accuracy (A1) Step Rubric';

  return (
    <section
      aria-label={isDetail ? 'WAEC Score Breakdown' : 'Score Breakdown Widget'}
      data-testid="score-breakdown-widget"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
    >
      {/* Header */}
      <div
        className={`px-5 py-4 flex items-start sm:items-center justify-between gap-3 ${
          isDetail
            ? 'bg-[#0F1D3A] text-white'
            : 'bg-slate-50/75 border-b border-slate-200/70'
        }`}
      >
        <div className="min-w-0">
          <h2
            className={`text-base font-extrabold tracking-tight ${
              isDetail ? 'text-white' : 'text-[#0F1D3A]'
            }`}
          >
            {isDetail
              ? summary.isDraft
                ? 'Initial AI Draft Score Breakdown'
                : 'WAEC Score Breakdown'
              : 'Score Breakdown'}
          </h2>
          <p
            className={`text-xs mt-0.5 leading-relaxed ${
              isDetail ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            {isDetail ? (
              rubricSubtitle
            ) : (
              <>
                <span className="font-semibold text-slate-600">
                  {summary.isDraft ? 'Initial AI Draft' : 'Verified Mark'}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono font-semibold text-[#0F1D3A] whitespace-nowrap">
                  {activeScript.code}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="whitespace-nowrap">{activeScript.exam}</span>
                <span className="hidden sm:inline">
                  <span aria-hidden="true"> · </span>
                  {rubricSubtitle}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="text-right shrink-0">
          <div
            className={`font-mono text-lg sm:text-xl font-extrabold tabular-nums leading-none ${
              isDetail ? 'text-red-300' : 'text-[#DC2626]'
            }`}
          >
            {summary.totalEarned}/{summary.totalPossible}
          </div>
          <div
            className={`font-mono text-[11px] font-bold mt-1 tabular-nums ${
              isDetail ? 'text-slate-200' : 'text-[#0F1D3A]'
            }`}
          >
            {summary.grade} · {summary.percentage}%
          </div>
        </div>
      </div>

      {/* Interactive Script Selector on Dashboard when > 1 scored script exists */}
      {!isDetail && scoredScripts.length > 1 && (
        <div
          role="tablist"
          aria-label="Select scored script for score breakdown"
          className="px-5 py-2.5 bg-slate-50/40 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto"
        >
          {scoredScripts.map((item) => {
            const isActive = item.id === activeScript.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedScriptId(item.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#0F1D3A] text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:text-[#0F1D3A]'
                }`}
              >
                <span className="font-mono">{item.code}</span>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span>{item.shortSubject === 'English Essay' ? 'English' : 'Core Maths'}</span>
                {item.status !== 'marked' && (
                  <Sparkles className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Overall Score & WAEC Grade Track */}
      <div
        className={`px-5 py-3.5 border-b border-slate-100 bg-white flex flex-col gap-3 ${
          isDetail ? '' : 'sm:flex-row sm:items-center sm:justify-between'
        }`}
      >
        <div className="flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-600">
              {summary.isDraft ? 'Estimated WAEC Standing' : 'WAEC Paper Standing'}:{' '}
              <strong className="font-extrabold text-[#0F1D3A]">
                {summary.grade} ({summary.remark})
              </strong>
            </span>
            <span className="font-mono font-bold text-[#0F1D3A] tabular-nums shrink-0">
              {summary.percentage}%
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-2 w-full rounded-full bg-slate-100 overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-[#0F1D3A] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, summary.percentage))}%` }}
            />
          </div>
        </div>

        {summary.weakestRow && summary.weakestRow.earned < summary.weakestRow.max && (
          <div
            className={`text-xs shrink-0 ${
              isDetail
                ? 'flex items-center justify-between gap-2 pt-1 border-t border-slate-100'
                : 'sm:pl-4 sm:border-l sm:border-slate-200'
            }`}
          >
            <span className={`text-slate-500 ${isDetail ? '' : 'block'}`}>Lowest criterion</span>
            <span className="font-bold text-[#DC2626] tabular-nums">
              {summary.weakestRow.label} ({summary.weakestRow.earned}/{summary.weakestRow.max})
            </span>
          </div>
        )}
      </div>

      {/* Criterion / Step Breakdown Rows */}
      {summary.mode === 'coema' ? (
        <div className="divide-y divide-slate-100">
          {summary.rows.map((row) => {
            const meta = STATUS_META[row.status];
            return (
              <div key={row.id} className="px-5 py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200/80 font-mono text-[11px] font-extrabold text-[#0F1D3A] flex items-center justify-center shrink-0">
                      {row.shortCode}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F1D3A] leading-snug">
                        {row.label}
                      </p>
                      {row.sublabel && (
                        <p className="text-[11px] text-slate-500 leading-snug">
                          {row.sublabel}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-extrabold tabular-nums text-[#0F1D3A]">
                      <span className={row.status === 'focus' ? 'text-[#DC2626]' : ''}>
                        {row.earned}
                      </span>
                      <span className="text-[#475569] font-semibold">/{row.max}</span>
                    </div>
                    <div className={`text-[11px] font-bold ${meta.textClass}`}>
                      {meta.label} · {row.percentage}%
                    </div>
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                    style={{ width: `${Math.min(100, Math.max(0, row.percentage))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {summary.rows.map((row) => {
            const isFull = row.earned === row.max;
            return (
              <div key={row.id} className="px-5 py-3.5 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F1D3A]">{row.label}</p>
                    {row.sublabel && (
                      <p className="font-mono text-xs text-slate-600 mt-0.5 break-words">
                        {row.sublabel}
                      </p>
                    )}
                  </div>
                  <span
                    className={`font-mono text-xs font-bold px-2.5 py-1 rounded-md shrink-0 tabular-nums inline-flex items-center gap-1 ${
                      isFull
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-red-50 text-[#DC2626]'
                    }`}
                  >
                    {isFull ? (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {row.shortCode} · {row.earned}/{row.max}
                    </span>
                  </span>
                </div>
                {row.note && (
                  <p className="text-xs text-slate-600 leading-relaxed">{row.note}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Footer Total / CTA */}
      <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200/70 flex items-center justify-between gap-3 flex-wrap">
        <div className="text-xs font-bold text-[#0F1D3A]">
          {summary.mode === 'coema'
            ? summary.isDraft
              ? 'AI Draft Essay Total'
              : 'Total Paper 2 Essay'
            : summary.isDraft
              ? 'AI Draft Theory Total'
              : 'Total Theory Marks'}
          <span className="font-mono text-[#DC2626] ml-2 tabular-nums">
            {summary.totalEarned}/{summary.totalPossible}
          </span>
        </div>

        {!isDetail && onOpenScript && (
          <button
            type="button"
            onClick={() => onOpenScript(activeScript)}
            className="text-xs font-bold text-[#DC2626] hover:text-white hover:bg-[#DC2626] border border-red-200 bg-red-50/70 min-h-[36px] px-3 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Open full red-pen markup</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
