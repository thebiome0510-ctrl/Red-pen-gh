import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Sparkles,
} from 'lucide-react';
import type { ExaminerQueueItem } from '../../types/redpen';
import { parseSlaHours, sortQueueBySla } from '../../utils/markingLogic';
import { HelpTip } from '../../components/ui/HelpTip';

interface ExaminerQueueViewProps {
  pendingScripts: ExaminerQueueItem[];
  onSelectScript: (item: ExaminerQueueItem) => void;
}

export function ExaminerQueueView({
  pendingScripts,
  onSelectScript,
}: ExaminerQueueViewProps) {
  const sortedScripts = sortQueueBySla(pendingScripts);
  const topUrgent = sortedScripts[0] ?? null;

  const handleOpenScript = (item: ExaminerQueueItem) => {
    onSelectScript(item);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Top Marking Queue Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl md:text-2xl 2xl:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Marking Queue
              </h1>
              <span className="font-mono text-xs font-bold text-[#0F172A] bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full shrink-0 tabular-nums">
                {sortedScripts.length} open
              </span>
            </div>

            <div className="flex items-center gap-1 flex-wrap text-sm text-[#475569]">
              <span>Blind WAEC grading</span>
              <HelpTip
                title="Blind WAEC grading"
                body="Student names and phone numbers are stripped under Ghana's Data Protection Act 843. Zero 1-on-1 chat."
                label="Explain Blind WAEC grading"
              />
            </div>
          </div>
        </div>

        <p className="text-sm text-[#475569] leading-relaxed">
          Check AI&apos;s draft marks + record a 90s voice note — earn GHS 6 net per script.
        </p>

        {topUrgent && (
          <button
            type="button"
            onClick={() => handleOpenScript(topUrgent)}
            className="w-full md:w-auto md:px-6 min-h-[48px] px-4 py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.97] transition-transform duration-100 text-white text-sm sm:text-base font-semibold flex items-center justify-center gap-2"
          >
            <FileText className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Start Urgent: {topUrgent.code} ({topUrgent.timeLeft})
            </span>
          </button>
        )}
      </section>

      {/* Anonymized Queue List (Sorted Tightest SLA First) */}
      {sortedScripts.length === 0 ? (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 md:p-10 text-center space-y-2 max-w-lg mx-auto">
          <CheckCircle2 className="w-8 h-8 text-[#065F46] mx-auto" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#0F172A]">Queue Cleared</h2>
          <p className="text-sm text-[#475569]">
            All assigned Paper 2 scripts have been marked and returned.
          </p>
        </section>
      ) : (
        <section
          aria-label="Anonymised pending scripts"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4 2xl:gap-5"
        >
          {sortedScripts.map((item) => {
            const hoursLeft = parseSlaHours(item.timeLeft);
            const isUrgent = hoursLeft < 15;
            const statusLabel = item.aiDraftGenerated ? 'AI Draft Ready' : 'Pending Review';

            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-[#0F172A] leading-snug">
                      {item.shortSubject} ·{' '}
                      <span className="font-mono">{item.code}</span>
                    </h2>
                    <span
                      className={`font-mono text-xs font-bold px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 tabular-nums ${
                        isUrgent
                          ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                          : 'bg-slate-100 text-[#0F172A] border-slate-200'
                      }`}
                    >
                      {isUrgent ? `${item.timeLeft} · Urgent` : item.timeLeft}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap ${
                        item.aiDraftGenerated
                          ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                          : 'bg-amber-50 text-[#78350F] border-amber-200'
                      }`}
                    >
                      {item.aiDraftGenerated ? (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{statusLabel}</span>
                    </span>

                    <HelpTip
                      title={item.aiDraftGenerated ? 'AI Draft Ready' : 'Pending Review'}
                      body="Gemini AI pre-marked WAEC COEMA or M1/A1 rules. Verify any misreads in ~4 mins and add a 90-second voice note."
                      label={`Explain ${statusLabel}`}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenScript(item)}
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
                >
                  <span>Mark Script · +GHS 6</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
