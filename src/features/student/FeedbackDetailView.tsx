import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Copy,
  FileCheck2,
  Loader2,
  Lock,
  MessageCircle,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import type { StudentScript } from '../../types/redpen';
import {
  COEMA_MAX,
  calculateCoemaTotal,
  calculateMathsTotal,
  calculateWaecGrade,
} from '../../utils/markingLogic';
import {
  buildScoreCardData,
  buildScoreCardWhatsAppMessage,
  buildScoreCardWhatsAppUrl,
} from '../../utils/referrals';
import { HelpTip } from '../../components/ui/HelpTip';
import { ScriptPaperViewer } from '../../components/ui/ScriptPaperViewer';
import { VoiceNotePlayer } from '../../components/ui/VoiceNotePlayer';
import { KeyNotesTipsWidget } from '../../components/ui/widgets/KeyNotesTipsWidget';
import { ScoreBreakdownWidget } from '../../components/ui/widgets/ScoreBreakdownWidget';

interface FeedbackDetailViewProps {
  script: StudentScript;
  referralLink: string;
  humanCredits: number;
  isUpgradingToHuman?: boolean;
  onUpgradeToHuman: (script: StudentScript) => void;
  onOpenPackCheckout: () => void;
  onBack: () => void;
}

export function FeedbackDetailView({
  script,
  referralLink,
  humanCredits,
  isUpgradingToHuman = false,
  onUpgradeToHuman,
  onOpenPackCheckout,
  onBack,
}: FeedbackDetailViewProps) {
  const isMarked = script.status === 'marked';
  const isAiOnlyResult = script.markingMode === 'ai_only' && !script.voiceNote;
  const hasAiDraft =
    !isMarked &&
    Boolean(script.aiDraftGenerated) &&
    (Boolean(script.coema) ||
      Boolean(script.mathsSteps && script.mathsSteps.length > 0) ||
      script.annotations.length > 0 ||
      script.errorNotes.length > 0);
  const showFeedbackLayout = isMarked || hasAiDraft;
  const isEnglish = Boolean(script.coema);

  const [openScript, setOpenScript] = useState(true);
  const [openVoice, setOpenVoice] = useState(Boolean(script.voiceNote) || isAiOnlyResult);
  const [openBreakdown, setOpenBreakdown] = useState(isMarked);
  const [openErrors, setOpenErrors] = useState(script.errorNotes.length > 0);
  const [openQuestion, setOpenQuestion] = useState(false);

  const [scoreCardOpen, setScoreCardOpen] = useState(false);
  const [copiedCardText, setCopiedCardText] = useState(false);

  useEffect(() => {
    if (!scoreCardOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScoreCardOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [scoreCardOpen]);

  const coemaTotal = script.coema ? calculateCoemaTotal(script.coema) : 0;
  const mathsTotals = script.mathsSteps
    ? calculateMathsTotal(script.mathsSteps)
    : { earned: 0, possible: 0 };

  const totalEarned = isEnglish ? coemaTotal : mathsTotals.earned;
  const totalPossible = isEnglish ? COEMA_MAX.total : mathsTotals.possible;
  const gradeInfo =
    showFeedbackLayout && totalPossible > 0
      ? calculateWaecGrade(totalEarned, totalPossible)
      : null;

  const scoreCard = buildScoreCardData(script);
  const scoreCardWhatsAppUrl = buildScoreCardWhatsAppUrl(script, referralLink);
  const scoreCardPlainText = buildScoreCardWhatsAppMessage(script, referralLink);

  const handleCopyScoreCard = async () => {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(scoreCardPlainText);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = scoreCardPlainText;
        textarea.setAttribute('readonly', '');
        textarea.className = 'fixed -left-[9999px] opacity-0';
        document.body.appendChild(textarea);
        textarea.select();
        success = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopiedCardText(true);
      window.setTimeout(() => setCopiedCardText(false), 2500);
    } else {
      setCopiedCardText(false);
    }
  };

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Back Action */}
      <button
        type="button"
        onClick={onBack}
        className="min-h-[48px] px-3 -ml-2 rounded-xl text-sm font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-slate-200/60 inline-flex items-center gap-1.5 active:scale-[0.97] transition-transform duration-100"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Scripts</span>
      </button>

      {/* Compact Top Summary Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-3 md:space-y-0 md:flex md:items-center md:justify-between md:gap-6">
        <div className="flex items-start justify-between md:justify-start gap-3 min-w-0">
          <div className="min-w-0">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[#0F172A]">
              {script.shortSubject}
            </h1>
            <p className="text-sm md:text-base text-[#475569] mt-0.5">
              <span className="font-mono font-semibold text-[#0F172A]">{script.code}</span>
              {' · '}
              {script.exam}
            </p>
          </div>
          {isMarked ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg shrink-0 md:mt-1">
              <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isAiOnlyResult ? 'AI-Only Check' : 'Human Verified'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#78350F] bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-1 rounded-lg shrink-0 md:mt-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{hasAiDraft ? 'AI Draft' : 'In Review'}</span>
            </span>
          )}
        </div>

        {showFeedbackLayout && gradeInfo ? (
          <div className="pt-3 border-t border-slate-100 md:pt-0 md:border-t-0 flex items-center justify-between md:justify-end gap-4 md:gap-8 shrink-0">
            <div>
              <span className="block text-sm text-[#475569]">
                {isAiOnlyResult
                  ? 'AI Diagnostic Score'
                  : isMarked
                    ? 'Final Score'
                    : 'AI Draft Score'}
              </span>
              <span className="font-mono text-2xl md:text-3xl font-extrabold text-[#B91C1C] tabular-nums">
                {totalEarned}/{totalPossible}
              </span>
            </div>
            <div className="text-right">
              <span className="block text-sm text-[#475569]">
                {isAiOnlyResult || !isMarked ? 'Projected Grade' : 'WAEC Grade'}
              </span>
              <span className="font-mono text-xl md:text-2xl font-extrabold text-[#0F172A] tabular-nums">
                {gradeInfo.grade}{' '}
                <span className="font-sans text-sm font-medium text-[#475569]">
                  ({gradeInfo.remark})
                </span>
              </span>
            </div>
          </div>
        ) : (
          <p className="pt-3 border-t border-slate-100 md:pt-0 md:border-t-0 text-sm text-[#475569]">
            Assigned to a verified WAEC examiner · {script.turnaroundLeft}
          </p>
        )}
      </section>

      {/* Preliminary AI Draft Note (for queued Human-Verified scripts only) */}
      {hasAiDraft && (
        <section
          aria-label="AI draft status"
          className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-4 flex items-start gap-2.5"
        >
          <Sparkles className="w-4 h-4 text-[#78350F] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-sm text-[#78350F] leading-relaxed font-medium">
            Initial AI draft ready. A verified WAEC examiner will confirm marks and attach your 90s voice note within {script.turnaroundLeft}.
          </p>
        </section>
      )}

      {/* Two-Zone Workstation on Laptop/TV; Stacked Accordions on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 2xl:gap-8 items-start">
        {/* Left Zone (Sticky on Laptop/TV): Script Viewer + Exam Question */}
        <div className={`${showFeedbackLayout ? 'lg:col-span-7' : 'lg:col-span-12'} lg:sticky lg:top-20 2xl:top-24 space-y-4`}>
          {/* Accordion 1: Annotated Script */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenScript((prev) => !prev)}
              aria-expanded={openScript}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
            >
              <span className="text-base md:text-lg font-bold text-[#0F172A]">
                {showFeedbackLayout ? 'Annotated Script' : 'Submitted Script'}
              </span>
              <ChevronDown
                className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
                  openScript ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            <div className={`${openScript ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}>
              <div className="pt-4">
                <ScriptPaperViewer
                  scriptCode={script.code}
                  uploadedImageUrl={script.uploadedImageUrl}
                  uploadedImageUrls={script.uploadedImageUrls}
                  sheetContent={script.sheetContent}
                  annotations={showFeedbackLayout ? script.annotations : []}
                  showToggle={showFeedbackLayout}
                />
              </div>
            </div>
          </section>

          {/* Exam Question */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenQuestion((prev) => !prev)}
              aria-expanded={openQuestion}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
            >
              <span className="text-base md:text-lg font-bold text-[#0F172A]">
                Exam Question
              </span>
              <ChevronDown
                className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
                  openQuestion ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            <div className={`${openQuestion ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}>
              <p className="pt-3 text-sm md:text-base text-[#0F172A] leading-relaxed">
                {script.question}
              </p>
            </div>
          </section>
        </div>

        {/* Right Zone on Laptop/TV: Locked Upgrade Card / Voice Note, Score Breakdown & Red-Pen Errors */}
        {showFeedbackLayout && (
          <div className="lg:col-span-5 space-y-4">
            {/* Accordion 2: Locked Human Upgrade Preview (for AI-Only) OR 90s Voice Note */}
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenVoice((prev) => !prev)}
                aria-expanded={openVoice}
                className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
              >
                <div>
                  <span className="block text-base md:text-lg font-bold text-[#0F172A]">
                    {isAiOnlyResult ? 'Verified Examiner Review' : '90s Voice Note'}
                  </span>
                  <span className="block text-sm text-[#475569]">
                    {script.voiceNote
                      ? 'Examiner audio feedback ready'
                      : isAiOnlyResult
                        ? 'AI-Only Check · Upgrade to unlock 90s voice note'
                        : 'Initial AI summary'}
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
                    openVoice ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <div className={`${openVoice ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}>
                <div className="pt-4 space-y-3">
                  {script.voiceNote ? (
                    <VoiceNotePlayer voiceNote={script.voiceNote} />
                  ) : isAiOnlyResult ? (
                    <>
                      {script.examinerRemarks && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                            AI Rubric Summary
                          </p>
                          <p className="text-sm text-[#0F172A] leading-relaxed">
                            {script.examinerRemarks}
                          </p>
                        </div>
                      )}

                      {/* Locked Human Review Upgrade Card */}
                      <div
                        data-testid="locked-human-upgrade-card"
                        className="rounded-xl bg-[#0F172A] text-white p-4 space-y-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="w-9 h-9 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                            <Lock className="w-4 h-4 text-[#F87171]" aria-hidden="true" />
                          </span>
                          <p className="text-sm font-semibold text-white leading-relaxed">
                            Unlock a verified Ghanaian WAEC examiner&apos;s red-pen review &amp; 90-second voice note — Upgrade from GHS 20.
                          </p>
                        </div>

                        {humanCredits > 0 ? (
                          <button
                            type="button"
                            disabled={isUpgradingToHuman}
                            onClick={() => onUpgradeToHuman(script)}
                            className="w-full min-h-[48px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                          >
                            {isUpgradingToHuman ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                <span>Queueing WAEC Examiner...</span>
                              </>
                            ) : (
                              <span>Upgrade with 1 Human Credit</span>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenPackCheckout}
                            className="w-full min-h-[48px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                          >
                            <span>Upgrade from GHS 20</span>
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl bg-[#0F172A] text-white p-4 space-y-2">
                      <p className="text-sm font-bold text-white">
                        Initial AI Feedback Summary
                      </p>
                      {script.examinerRemarks && (
                        <p className="text-sm text-slate-200 leading-relaxed">
                          {script.examinerRemarks}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Accordion 3: WAEC Score Breakdown */}
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 md:px-5 py-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setOpenBreakdown((prev) => !prev)}
                  aria-expanded={openBreakdown}
                  className="flex-1 min-h-[48px] flex items-center justify-between gap-2 text-left hover:opacity-85 lg:cursor-default"
                >
                  <div>
                    <span className="block text-base md:text-lg font-bold text-[#0F172A]">
                      WAEC Score Breakdown
                    </span>
                    {gradeInfo && (
                      <span className="block text-sm text-[#475569] font-mono">
                        {totalEarned}/{totalPossible} · {gradeInfo.grade}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
                      openBreakdown ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <HelpTip
                  title="COEMA / M1-A1 Score"
                  body="Official WAEC Paper 2 rubric: Content, Organisation, Expression & Mechanical Accuracy for English; Method & Accuracy steps for Core Maths."
                />
              </div>
              <div className={`${openBreakdown ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}>
                <div className="pt-4">
                  <ScoreBreakdownWidget variant="detail" script={script} />
                </div>
              </div>
            </section>

            {/* Accordion 4: Top Mark-Gaining Red-Pen Errors & Tips */}
            <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenErrors((prev) => !prev)}
                aria-expanded={openErrors}
                className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
              >
                <div>
                  <span className="block text-base md:text-lg font-bold text-[#0F172A]">
                    Red-Pen Fixes &amp; Tips
                  </span>
                  <span className="block text-sm text-[#475569]">
                    Top {Math.min(2, script.errorNotes.length)} mark-gaining fixes from rubric
                  </span>
                </div>
                <ChevronDown
                  className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
                    openErrors ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <div className={`${openErrors ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}>
                <div className="pt-4">
                  <KeyNotesTipsWidget variant="detail" script={script} />
                </div>
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Shareable WhatsApp Grade-Forecast Score Card Trigger (shown on every marked result) */}
      {isMarked && (
        <section className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#0F172A]">
              Shareable Grade-Forecast Card
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              Preview your {script.exam} score card and share with friends so they can try 2 free checks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setScoreCardOpen(true)}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 active:scale-[0.97] transition-transform duration-100"
          >
            <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Share My Score Card on WhatsApp</span>
          </button>
        </section>
      )}

      {/* Shareable Score Card Preview Modal */}
      {scoreCardOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="score-card-preview-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setScoreCardOpen(false);
          }}
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-6"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 shadow-2xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 id="score-card-preview-title" className="text-lg font-extrabold text-[#0F172A]">
                Your Grade-Forecast Card
              </h2>
              <button
                type="button"
                onClick={() => setScoreCardOpen(false)}
                aria-label="Close score card preview"
                className="min-w-[48px] min-h-[48px] -mr-1 rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Mobile-Friendly Score Card Graphic */}
            <div
              data-testid="whatsapp-score-card-preview"
              className="rounded-2xl bg-[#0F172A] text-white p-5 space-y-3 border border-slate-800"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold tracking-tight">
                  RedPen <span className="text-[#F87171]">GH</span>
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 text-slate-200">
                  {script.exam}
                </span>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  {scoreCard.subjectLine}
                </p>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="font-mono text-3xl font-extrabold text-white tabular-nums">
                    {scoreCard.scoreLabel}
                  </span>
                  <span className="text-sm font-bold text-[#FDE68A]">
                    {scoreCard.gradeBandLabel}
                  </span>
                </div>
                <p className="text-sm text-slate-200 mt-1">
                  {scoreCard.highlightMetricLabel}
                </p>
              </div>

              <div className="pt-3 border-t border-white/15 space-y-1">
                <p className="text-xs font-semibold text-slate-200">
                  Try 2 free Paper 2 AI checks (1 English + 1 Core Maths):
                </p>
                <p className="font-mono text-xs text-[#F87171] break-all">
                  {referralLink}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyScoreCard()}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {copiedCardText ? (
                  <>
                    <Check className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
                    <span>Copied Text</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#475569]" aria-hidden="true" />
                    <span>Copy Score Card</span>
                  </>
                )}
              </button>

              <a
                href={scoreCardWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Send via WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
