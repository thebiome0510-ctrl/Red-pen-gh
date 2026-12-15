import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  ChevronDown,
  Clock,
  FileCheck2,
  Flame,
  Loader2,
  Sparkles,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import type { ReferralRecord, StudentScript, WeakArea } from '../../types/redpen';
import { HelpTip } from '../../components/ui/HelpTip';
import { ReferAndEarnCard } from './ReferAndEarnModal';
import { KeyNotesTipsWidget } from '../../components/ui/widgets/KeyNotesTipsWidget';
import { ScoreBreakdownWidget } from '../../components/ui/widgets/ScoreBreakdownWidget';

interface StudentHomeViewProps {
  aiCredits: number;
  humanCredits: number;
  freeEnglishDiagnosticUsed: boolean;
  freeMathsDiagnosticUsed: boolean;
  hasPurchasedAiPack: boolean;
  referralCode: string;
  referrals: ReferralRecord[];
  weakAreas: WeakArea[];
  scripts: StudentScript[];
  notifyOnScriptMarked: boolean;
  isSavingNotificationPref: boolean;
  onToggleMarkedNotifications: (nextEnabled: boolean) => Promise<void>;
  onOpenSettings: () => void;
  onGoToSubmit: () => void;
  onGoToScripts: () => void;
  onOpenQuickQuiz: () => void;
  onOpenScript: (script: StudentScript) => void;
  onOpenPackCheckout: () => void;
  onOpenReferModal: () => void;
  onRecordInvite: (friendLabel: string) => Promise<void>;
}

export function StudentHomeView({
  aiCredits,
  humanCredits,
  freeEnglishDiagnosticUsed,
  freeMathsDiagnosticUsed,
  hasPurchasedAiPack,
  referralCode,
  referrals,
  weakAreas,
  scripts,
  notifyOnScriptMarked,
  isSavingNotificationPref,
  onToggleMarkedNotifications,
  onOpenSettings,
  onGoToSubmit,
  onGoToScripts,
  onOpenQuickQuiz,
  onOpenScript,
  onOpenPackCheckout,
  onOpenReferModal,
  onRecordInvite,
}: StudentHomeViewProps) {
  const [showScoreWidget, setShowScoreWidget] = useState(false);
  const [showTipsWidget, setShowTipsWidget] = useState(false);

  const markedCount = scripts.filter((s) => s.status === 'marked').length;
  const inReviewCount = scripts.filter((s) => s.status === 'in_review').length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-5 lg:gap-6 2xl:gap-8 items-start">
      {/* Dual-Credit Wallet & Primary Action Card */}
      <section
        aria-label="Dual credit wallet and primary action"
        className="md:col-span-5 lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 md:p-5 lg:p-6 space-y-4"
      >
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[#0F172A]">
            WAEC Paper 2
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            AI rubric checks &amp; 24h verified examiner reviews.
          </p>
        </div>

        {/* Dual-Credit Balances */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
            <div className="flex items-start justify-between gap-1">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#475569] leading-tight">
                <Sparkles className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" aria-hidden="true" />
                <span>AI Diagnostic Credits</span>
              </span>
              <HelpTip
                title="AI Diagnostic Credits"
                body="Every new account starts with a hard lifetime cap of 2 free AI-only checks (1 English COEMA + 1 Core Maths M1/A1). Free credits never reset daily. Top up with the AI-Only Practice Pack (GHS 45)."
              />
            </div>
            <p
              data-testid="ai-credit-balance-count"
              className="font-mono text-2xl font-extrabold text-[#0F172A] tabular-nums leading-none"
            >
              {aiCredits}
            </p>
            <p className="text-[11px] font-medium text-[#475569] leading-tight">
              {hasPurchasedAiPack
                ? 'Paper 2 AI drills · No daily reset'
                : !freeEnglishDiagnosticUsed && !freeMathsDiagnosticUsed
                  ? '1 English + 1 Maths · No daily reset'
                  : freeEnglishDiagnosticUsed && !freeMathsDiagnosticUsed
                    ? 'English used · 1 Core Maths left'
                    : !freeEnglishDiagnosticUsed && freeMathsDiagnosticUsed
                      ? '1 English left · Maths used'
                      : 'Lifetime free cap used · No daily reset'}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
            <div className="flex items-start justify-between gap-1">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#475569] leading-tight">
                <UserCheck className="w-3.5 h-3.5 text-[#065F46] shrink-0" aria-hidden="true" />
                <span>Human Examiner Credits</span>
              </span>
              <HelpTip
                title="Human Examiner Credits"
                body="Starts at 0 for free accounts. Each credit covers AI pre-marking, verified Ghanaian WAEC examiner red-pen marking, and a 90s voice note within 24 hours."
              />
            </div>
            <p
              data-testid="human-credit-balance-count"
              className="font-mono text-2xl font-extrabold text-[#0F172A] tabular-nums leading-none"
            >
              {humanCredits}
            </p>
            <p className="text-[11px] font-medium text-[#475569] leading-tight">
              {humanCredits === 0 ? 'Starts at 0 · 24h + 90s voice' : '24h review + 90s voice note'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2.5">
            <p className="text-sm text-[#475569]">Marked</p>
            <p className="font-mono text-lg lg:text-xl font-bold text-[#0F172A] tabular-nums mt-0.5">
              {markedCount}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2.5">
            <p className="text-sm text-[#475569]">In Review</p>
            <p className="font-mono text-lg lg:text-xl font-bold text-[#0F172A] tabular-nums mt-0.5">
              {inReviewCount}
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onGoToSubmit}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.97] transition-transform duration-100 text-white text-sm sm:text-base font-semibold flex items-center justify-center gap-2"
          >
            <UploadCloud className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Submit Paper 2 Script</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenQuickQuiz}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#D32F2F]/30 bg-[#FFF5F5] hover:bg-[#FFEBEE] text-[#B71C1C] text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            <Flame className="w-4 h-4 shrink-0 text-[#D32F2F]" aria-hidden="true" />
            <span>5-Min Quick Quiz Sprint</span>
          </button>

          <button
            type="button"
            onClick={onOpenPackCheckout}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="3.2" rx="1.6" fill="#00C3F7" />
              <rect x="3" y="8.2" width="18" height="3.2" rx="1.6" fill="#00C3F7" />
              <rect x="3" y="13.4" width="18" height="3.2" rx="1.6" fill="#00C3F7" />
              <rect x="3" y="18.6" width="10.5" height="3.2" rx="1.6" fill="#00C3F7" />
            </svg>
            <span>Buy a Pack</span>
          </button>
        </div>
      </section>

      {/* Recent Scripts */}
      <section
        aria-label="Recent scripts"
        className="md:col-span-7 lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden"
      >
        <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-base md:text-lg font-bold text-[#0F172A]">Recent Scripts</h2>
          <button
            type="button"
            onClick={onGoToScripts}
            className="min-h-[48px] px-3 -mr-2 rounded-lg text-sm font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-slate-50 inline-flex items-center gap-1 active:scale-[0.97] transition-transform duration-100"
          >
            <span>View all</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {scripts.length === 0 ? (
          <div className="p-4 md:p-6 text-center space-y-1">
            <p className="text-sm font-semibold text-[#0F172A]">No scripts submitted yet</p>
            <p className="text-sm text-[#475569]">
              Tap Submit Paper 2 Script above to use your 2 free AI checks (1 English + 1 Core Maths).
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {scripts.slice(0, 3).map((script) => {
              const isMarked = script.status === 'marked';
              const isAiOnly = script.markingMode === 'ai_only' && !script.voiceNote;
              const hasAiDraft = !isMarked && Boolean(script.aiDraftGenerated);

              return (
                <li
                  key={script.id}
                  className="p-4 md:px-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-base font-bold text-[#0F172A] truncate">
                        {script.shortSubject} · {script.code}
                      </p>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {isMarked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                            <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {isAiOnly
                                ? 'AI Check Complete'
                                : 'Marked · 90s Voice Note'}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#78350F] bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 rounded-lg whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{hasAiDraft ? 'AI Draft Ready' : 'In Review'}</span>
                          </span>
                        )}
                        <span className="text-sm text-[#475569]">
                          {isMarked ? script.submittedLabel : script.turnaroundLeft}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenScript(script)}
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
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Paid-Trigger Refer & Earn Section */}
      <section
        aria-label="Refer and earn free human-verified marking"
        className="md:col-span-12 bg-white rounded-xl border border-slate-200 p-4 md:p-5"
      >
        <ReferAndEarnCard
          referralCode={referralCode}
          referrals={referrals}
          onRecordInvite={onRecordInvite}
          onOpenFullModal={onOpenReferModal}
          compact={true}
        />
      </section>

      {/* Progressive Disclosure on Mobile; Expanded Side-by-Side Widgets on Laptop/TV */}
      <section className="md:col-span-6 bg-white rounded-xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowScoreWidget((prev) => !prev)}
          aria-expanded={showScoreWidget}
          className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
        >
          <div>
            <span className="block text-base md:text-lg font-bold text-[#0F172A]">
              Score Breakdown
            </span>
            <span className="block text-sm text-[#475569]">
              COEMA &amp; Maths rubric progress
            </span>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
              showScoreWidget ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
        <div
          className={`${showScoreWidget ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}
        >
          <div className="pt-4">
            <ScoreBreakdownWidget
              variant="dashboard"
              scripts={scripts}
              onOpenScript={onOpenScript}
              onGoToSubmit={onGoToSubmit}
            />
          </div>
        </div>
      </section>

      <section className="md:col-span-6 bg-white rounded-xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTipsWidget((prev) => !prev)}
          aria-expanded={showTipsWidget}
          className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
        >
          <div>
            <span className="block text-base md:text-lg font-bold text-[#0F172A]">
              Key Notes &amp; Study Tips
            </span>
            <span className="block text-sm text-[#475569]">
              Weak areas &amp; examiner advice
            </span>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-[#475569] shrink-0 transition-transform lg:hidden ${
              showTipsWidget ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
        <div
          className={`${showTipsWidget ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}
        >
          <div className="pt-4">
            <KeyNotesTipsWidget
              variant="dashboard"
              scripts={scripts}
              weakAreas={weakAreas}
              onOpenScript={onOpenScript}
              onGoToSubmit={onGoToSubmit}
            />
          </div>
        </div>
      </section>

      {/* App Push Notification Quick Toggle */}
      <section
        aria-label="App push notifications"
        className="md:col-span-12 bg-white rounded-xl border border-slate-200 p-4 md:px-5 flex items-center justify-between gap-3"
      >
        <div className="flex items-start md:items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              notifyOnScriptMarked
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                : 'bg-slate-50 border-slate-200 text-[#475569]'
            }`}
          >
            {notifyOnScriptMarked ? (
              <Bell className="w-5 h-5" />
            ) : (
              <BellOff className="w-5 h-5" />
            )}
          </span>
          <div className="min-w-0 md:flex md:items-center md:gap-4">
            <div className="min-w-0">
              <label
                htmlFor="dashboard-marked-push-toggle"
                className="block text-sm font-bold text-[#0F172A] cursor-pointer"
              >
                App Push Alerts
              </label>
              <p className="text-sm text-[#475569] mt-0.5 leading-snug">
                Notify on marked scripts, transactions &amp; updates.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[48px] -ml-1 md:ml-0 px-2 text-sm font-semibold text-[#B91C1C] hover:underline inline-flex items-center whitespace-nowrap active:scale-[0.97] transition-transform duration-100"
            >
              Notification Settings
            </button>
          </div>
        </div>

        <button
          id="dashboard-marked-push-toggle"
          type="button"
          role="switch"
          aria-checked={notifyOnScriptMarked}
          aria-label="Enable push notifications for marked scripts, transactions, and updates"
          disabled={isSavingNotificationPref}
          onClick={() => void onToggleMarkedNotifications(!notifyOnScriptMarked)}
          className="min-w-[52px] min-h-[48px] flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] rounded-xl disabled:opacity-60 active:scale-[0.97] transition-transform duration-100"
        >
          <span
            className={`relative inline-flex h-7 w-12 items-center rounded-full border-2 border-transparent transition-colors ${
              notifyOnScriptMarked ? 'bg-[#B91C1C]' : 'bg-slate-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                notifyOnScriptMarked ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            >
              {isSavingNotificationPref && (
                <Loader2 className="w-3 h-3 text-[#B91C1C] animate-spin" />
              )}
            </span>
          </span>
        </button>
      </section>
    </div>
  );
}
