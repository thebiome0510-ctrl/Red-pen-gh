import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  TrendingUp,
  UploadCloud,
} from 'lucide-react';
import type { StudentScript, WeakArea } from '../../../types/redpen';
import {
  collectKeyNotesAndTips,
  parseMarksImpact,
  type KeyNotesSubjectFilter,
} from '../../../utils/widgetMetrics';

interface KeyNotesTipsWidgetProps {
  variant?: 'dashboard' | 'detail';
  script?: StudentScript;
  scripts?: StudentScript[];
  weakAreas?: WeakArea[];
  onOpenScript?: (script: StudentScript) => void;
  onGoToSubmit?: () => void;
}

export function KeyNotesTipsWidget({
  variant = 'dashboard',
  script,
  scripts = [],
  weakAreas = [],
  onOpenScript,
  onGoToSubmit,
}: KeyNotesTipsWidgetProps) {
  const isDetail = variant === 'detail';
  const [subjectFilter, setSubjectFilter] = useState<KeyNotesSubjectFilter>('all');
  const [showAllNotes, setShowAllNotes] = useState(false);

  const collection = useMemo(() => {
    if (isDetail && script) {
      return collectKeyNotesAndTips([script], [], 'all');
    }
    return collectKeyNotesAndTips(scripts, weakAreas, subjectFilter);
  }, [isDetail, script, scripts, weakAreas, subjectFilter]);

  const scriptLookup = useMemo(() => {
    const map = new Map<string, StudentScript>();
    for (const item of scripts) {
      map.set(item.id, item);
    }
    return map;
  }, [scripts]);

  if (isDetail && script) {
    const isMarked = script.status === 'marked';
    const notes = script.errorNotes;
    const totalRecoverable = notes.reduce(
      (sum, note) => sum + parseMarksImpact(note.marksImpact),
      0
    );

    return (
      <section
        aria-label="Key Notes and Tips"
        data-testid="keynotes-tips-widget"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-50/75 border-b border-slate-200/70 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-[#0F1D3A]">
              {isMarked ? 'Key Notes & Tips' : 'Initial Key Notes & Tips'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {totalRecoverable > 0
                ? `+${totalRecoverable} marks recoverable by fixing these points`
                : 'Examiner mistakes and how to gain Paper 2 marks'}
            </p>
          </div>
          <span className="w-9 h-9 rounded-xl bg-red-50 border border-red-200/80 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
          </span>
        </div>

        {notes.length === 0 ? (
          <div className="p-5 space-y-2.5">
            <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 p-3.5 flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs text-slate-800 leading-relaxed">
                <strong className="font-bold text-emerald-800">Paper 2 Tip:</strong>{' '}
                {script.subject === 'English Language Paper 2'
                  ? 'Reserve 5 minutes at the end to verify concord, spelling, and formal letter layout features for easy Mechanical Accuracy and Organisation marks.'
                  : 'Show every intermediate substitution and factorisation step clearly to secure full Method (M1) marks even when arithmetic slips occur.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notes.map((note, idx) => (
              <article key={note.id} className="px-5 py-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-6 h-6 rounded-lg bg-red-50 border border-red-200/80 text-[#DC2626] font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums"
                    >
                      {idx + 1}
                    </span>
                    <h3 className="text-sm font-extrabold text-[#0F1D3A] leading-snug">
                      {note.category}
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-extrabold text-[#DC2626] shrink-0 tabular-nums">
                    {note.marksImpact}
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong className="font-bold text-[#0F1D3A]">Key note:</strong>{' '}
                  {note.issue}
                </p>

                <div className="rounded-xl bg-emerald-50/55 border border-emerald-200/70 px-3.5 py-2.5 flex items-start gap-2">
                  <Lightbulb
                    className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-slate-800 leading-relaxed">
                    <strong className="font-bold text-emerald-800">How to gain marks:</strong>{' '}
                    {note.howToGainMarks}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  const displayedNotes = showAllNotes
    ? collection.filteredNotes
    : collection.filteredNotes.slice(0, 2);
  const hasMoreNotes = collection.filteredNotes.length > 2;

  const filterOptions: Array<{
    key: KeyNotesSubjectFilter;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: 'All', count: collection.counts.all },
    { key: 'english', label: 'English', count: collection.counts.english },
    { key: 'maths', label: 'Core Maths', count: collection.counts.maths },
  ];

  return (
    <section
      aria-label="Key Notes and Tips Widget"
      data-testid="keynotes-tips-widget"
      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-4 bg-slate-50/75 border-b border-slate-200/70 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-extrabold tracking-tight text-[#0F1D3A]">
              Key Notes &amp; Tips
            </h2>
            {collection.recoverableMarksTotal > 0 && (
              <span className="font-mono text-xs font-extrabold text-[#DC2626] tabular-nums">
                +{collection.recoverableMarksTotal} marks recoverable
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Examiner key notes paired with targeted Paper 2 mark-gain tips
          </p>
        </div>

        {/* Interactive Subject Filter */}
        <div
          role="group"
          aria-label="Filter key notes and tips by subject"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 self-start xl:self-auto max-w-full"
        >
          {filterOptions.map((option) => {
            const active = subjectFilter === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSubjectFilter(option.key);
                  setShowAllNotes(false);
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                  active
                    ? 'bg-white text-[#0F1D3A] shadow-2xs'
                    : 'text-slate-700 hover:text-[#0F1D3A]'
                }`}
              >
                <span>{option.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-[#0F1D3A]' : 'text-slate-600'
                  }`}
                >
                  ({option.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Examiner Key Notes List */}
      {displayedNotes.length === 0 ? (
        <div className="p-5 text-center space-y-3 border-b border-slate-100">
          <p className="text-sm font-bold text-[#0F1D3A]">
            No script key notes in this filter yet
          </p>
          <p className="text-sm text-slate-600 max-w-sm mx-auto leading-relaxed">
            Upload a Paper 2 script to unlock line-by-line key notes and mark-gain tips from AI pre-marking and verified WAEC examiners.
          </p>
          {onGoToSubmit && (
            <button
              type="button"
              onClick={onGoToSubmit}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold transition-colors"
            >
              <UploadCloud className="w-4 h-4" aria-hidden="true" />
              <span>Submit Script</span>
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {displayedNotes.map((note, idx) => {
            const targetScript = scriptLookup.get(note.scriptId);
            return (
              <article key={`${note.scriptId}-${note.id}`} className="px-4 sm:px-5 py-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1 basis-[180px]">
                    <span
                      aria-hidden="true"
                      className="w-6 h-6 rounded-lg bg-red-50 border border-red-200/80 text-[#DC2626] font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums mt-0.5"
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-extrabold text-[#0F1D3A] leading-snug break-words [overflow-wrap:anywhere]">
                        {note.category}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{note.shortSubject}</span>
                        <span aria-hidden="true">·</span>
                        {targetScript && onOpenScript ? (
                          <button
                            type="button"
                            onClick={() => onOpenScript(targetScript)}
                            className="font-mono font-bold text-[#0F1D3A] hover:text-[#DC2626] underline decoration-slate-300 underline-offset-2 transition-colors"
                          >
                            {note.scriptCode}
                          </button>
                        ) : (
                          <span className="font-mono font-bold text-[#0F1D3A]">
                            {note.scriptCode}
                          </span>
                        )}
                        {note.isDraft && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-800 font-semibold">AI Draft</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <span className="inline-block max-w-full font-mono text-xs font-extrabold text-[#DC2626] bg-red-50/90 border border-red-200/80 px-2 py-0.5 rounded-md shrink-0 tabular-nums leading-tight break-words">
                    {note.marksImpact}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">
                  <strong className="font-bold text-[#0F1D3A]">Key note:</strong>{' '}
                  {note.issue}
                </p>

                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2.5 flex items-start gap-2">
                  <Lightbulb
                    className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-sm text-slate-800 leading-relaxed">
                    <strong className="font-bold text-emerald-900">Tip:</strong>{' '}
                    {note.howToGainMarks}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {hasMoreNotes && (
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/60 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowAllNotes((prev) => !prev)}
            className="text-sm font-bold text-[#0F1D3A] hover:text-[#DC2626] inline-flex items-center gap-1.5 min-h-[40px] transition-colors"
          >
            {showAllNotes ? (
              <>
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
                <span>Show fewer key notes</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
                <span>Show all {collection.filteredNotes.length} key notes</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Priority WAEC Focus Tips */}
      {collection.filteredTips.length > 0 && (
        <div className="border-t border-slate-200/80 bg-slate-50/50">
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200/60 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Priority WAEC Focus Tips
            </span>
            <span className="text-xs font-medium text-slate-600">
              Based on recent rubrics
            </span>
          </div>
          <div className="divide-y divide-slate-200/60">
            {collection.filteredTips.slice(0, 2).map((area) => {
              const match = area.recentScore.match(/(\d+)\s*\/\s*(\d+)/);
              const pct = match
                ? Math.min(100, Math.round((Number(match[1]) / Number(match[2])) * 100))
                : 60;
              const isHigh = area.priority === 'High';

              return (
                <div key={area.id} className="px-4 sm:px-5 py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-600">
                        {area.subject}
                        <span aria-hidden="true"> · </span>
                        <span className={isHigh ? 'text-[#DC2626] font-bold' : 'text-amber-800 font-bold'}>
                          {area.priority} focus
                        </span>
                      </p>
                      <h3 className="text-sm font-extrabold text-[#0F1D3A] mt-0.5">
                        {area.topic}
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-extrabold text-[#0F1D3A] tabular-nums shrink-0">
                      {area.recentScore}
                    </span>
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-2 w-full rounded-full bg-slate-200 overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full ${
                        isHigh ? 'bg-[#DC2626]' : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">
                    {area.actionTip}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer CTA */}
      {onGoToSubmit && (
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 border-t border-slate-200/70 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm font-medium text-slate-700">
            Apply these tips on a timed Paper 2 practice script next.
          </p>
          <button
            type="button"
            onClick={onGoToSubmit}
            className="text-sm font-bold text-[#DC2626] hover:text-white hover:bg-[#DC2626] border border-red-200 bg-red-50/80 min-h-[40px] px-3.5 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Upload practice script</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
