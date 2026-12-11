import { useState } from 'react';
import { ArrowRight, Clock, FileCheck2, UploadCloud } from 'lucide-react';
import type { StudentScript } from '../../types/redpen';

interface MyScriptsViewProps {
  scripts: StudentScript[];
  onSelectScript: (script: StudentScript) => void;
  onGoToSubmit: () => void;
}

type ScriptFilter = 'all' | 'marked' | 'in_review';

export function MyScriptsView({
  scripts,
  onSelectScript,
  onGoToSubmit,
}: MyScriptsViewProps) {
  const [filter, setFilter] = useState<ScriptFilter>('all');

  const filteredScripts = scripts.filter((s) =>
    filter === 'all' ? true : s.status === filter
  );

  const markedCount = scripts.filter((s) => s.status === 'marked').length;
  const inReviewCount = scripts.filter((s) => s.status === 'in_review').length;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header + Filter Tabs */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl 2xl:text-3xl font-bold tracking-tight text-[#0F172A]">
            My Scripts
          </h1>
          <p className="text-sm md:text-base text-[#475569] mt-1">
            Open any script to inspect full scores, red-pen notes, and 90s voice feedback.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter scripts by status"
          className="grid grid-cols-3 gap-2 p-1 bg-slate-200/80 rounded-xl md:min-w-[340px] shrink-0"
        >
          {(
            [
              { id: 'all', label: `All (${scripts.length})` },
              { id: 'marked', label: `Marked (${markedCount})` },
              { id: 'in_review', label: `Review (${inReviewCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              aria-pressed={filter === tab.id}
              className={`min-h-[44px] px-2 md:px-3 py-2 text-sm font-semibold rounded-lg whitespace-nowrap active:scale-[0.97] transition-transform duration-100 ${
                filter === tab.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scripts List */}
      {filteredScripts.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 md:p-10 text-center space-y-4 max-w-lg mx-auto">
          <p className="text-base font-bold text-[#0F172A]">
            No scripts in this category yet.
          </p>
          <button
            type="button"
            onClick={onGoToSubmit}
            className="w-full md:w-auto md:px-6 min-h-[48px] px-4 py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-base font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            <UploadCloud className="w-5 h-5" aria-hidden="true" />
            <span>Submit Paper 2 Script</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4 2xl:gap-5">
          {filteredScripts.map((script) => {
            const isMarked = script.status === 'marked';
            const isAiOnly = script.markingMode === 'ai_only' && !script.voiceNote;
            const hasAiDraft = !isMarked && Boolean(script.aiDraftGenerated);
            const statusLabel = isMarked
              ? isAiOnly
                ? 'AI Check Complete'
                : 'Human Verified'
              : hasAiDraft
                ? 'AI Draft Ready'
                : 'In Review';
            const dateOrTime = isMarked ? script.submittedLabel : script.turnaroundLeft;

            return (
              <article
                key={script.id}
                className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 flex flex-col justify-between gap-3"
              >
                <div className="min-w-0 space-y-1.5">
                  <h2 className="text-base font-bold text-[#0F172A] truncate">
                    {script.shortSubject} · {script.code}
                  </h2>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {isMarked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                        <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{statusLabel}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#78350F] bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{statusLabel}</span>
                      </span>
                    )}
                    <span className="text-sm text-[#475569]">{dateOrTime}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectScript(script)}
                  aria-label={`Open ${script.shortSubject} ${script.code}, ${statusLabel}, ${dateOrTime}`}
                  className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 ${
                    isMarked
                      ? 'bg-[#0F172A] hover:bg-[#1E293B] text-white'
                      : 'border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A]'
                  }`}
                >
                  <span>
                    {isMarked
                      ? isAiOnly
                        ? 'View AI Feedback & Score Card'
                        : 'View Red-Pen Marks & Voice Note'
                      : 'View Submission Status'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
