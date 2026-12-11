import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileText,
  Loader2,
  Mail,
  PauseCircle,
  Phone,
  PlayCircle,
  RefreshCw,
  ShieldBan,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminExaminerRecord,
  AdminPayoutBatch,
  AdminTab,
  AuthorizedExaminerRecord,
  ExaminerQueueItem,
  SubjectType,
  SupportMessage,
  TrainingLogRecord,
} from '../../types/redpen';
import { parseSlaHours } from '../../utils/markingLogic';
import {
  formatAuthorizedExaminerStatus,
  formatGhanaPhone,
  formatShortSubjectLabel,
  validateAddExaminerInput,
  validateExaminerMomoInput,
} from '../../utils/examinerOnboarding';
import {
  computeTrainingLogStats,
  formatSignedDelta,
  formatTrainingLogsJsonl,
} from '../../utils/trainingLogs';
import { HelpTip } from '../../components/ui/HelpTip';

interface AdminDashboardViewProps {
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  pendingScripts: ExaminerQueueItem[];
  markedScriptsTotal: number;
  examiners: AdminExaminerRecord[];
  authorizedExaminers: AuthorizedExaminerRecord[];
  payouts: AdminPayoutBatch[];
  supportMessages: SupportMessage[];
  trainingLogs?: TrainingLogRecord[];
  onAddAuthorizedExaminer: (payload: {
    email: string;
    fullName: string;
    subjectSpecialty: SubjectType;
    ntcLicenseNumber?: string;
    momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
    momoNumber?: string;
  }) => Promise<void>;
  onUpdateExaminerMomo: (payload: {
    emailKey: string;
    momoNetwork: 'MTN MoMo' | 'Telecel Cash';
    momoNumber: string;
  }) => Promise<void>;
  onRevokeAuthorizedExaminer: (emailKey: string) => Promise<void>;
  onTogglePauseExaminer: (examinerId: string) => Promise<void>;
  onDisbursePayout: (payoutId: string) => Promise<void>;
  onDisburseAllPending: () => Promise<void>;
  onCreatePayoutBatchForExaminer: (examiner: AdminExaminerRecord) => Promise<void>;
  onReassignScript: (scriptId: string, scriptCode: string) => Promise<void>;
  onInspectScriptInExaminer: (scriptId: string) => void;
}

export function AdminDashboardView({
  activeTab,
  pendingScripts,
  markedScriptsTotal,
  examiners,
  authorizedExaminers,
  payouts,
  supportMessages,
  trainingLogs = [],
  onAddAuthorizedExaminer,
  onUpdateExaminerMomo,
  onRevokeAuthorizedExaminer,
  onTogglePauseExaminer,
  onDisbursePayout,
  onDisburseAllPending,
  onCreatePayoutBatchForExaminer,
  onReassignScript,
  onInspectScriptInExaminer,
}: AdminDashboardViewProps) {
  const [emailInput, setEmailInput] = useState('');
  const [fullNameInput, setFullNameInput] = useState('');
  const [subjectInput, setSubjectInput] = useState<SubjectType>('English Language Paper 2');
  const [ntcInput, setNtcInput] = useState('');
  const [momoNetworkInput, setMomoNetworkInput] = useState<'MTN MoMo' | 'Telecel Cash'>('MTN MoMo');
  const [momoNumberInput, setMomoNumberInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isAddingExaminer, setIsAddingExaminer] = useState(false);
  const [revokingKey, setRevokingKey] = useState<string | null>(null);

  const [editingMomoKey, setEditingMomoKey] = useState<string | null>(null);
  const [editMomoNetwork, setEditMomoNetwork] = useState<'MTN MoMo' | 'Telecel Cash'>('MTN MoMo');
  const [editMomoNumber, setEditMomoNumber] = useState('');
  const [editMomoError, setEditMomoError] = useState<string | null>(null);
  const [isSavingMomo, setIsSavingMomo] = useState(false);

  const [trainingLogsSheetOpen, setTrainingLogsSheetOpen] = useState(false);
  const [selectedTrainingLogId, setSelectedTrainingLogId] = useState<string | null>(null);

  useEffect(() => {
    if (!trainingLogsSheetOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTrainingLogsSheetOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [trainingLogsSheetOpen]);

  const trainingStats = computeTrainingLogStats(trainingLogs);
  const activeTrainingLog =
    trainingLogs.find((l) => l.id === selectedTrainingLogId) ?? trainingLogs[0] ?? null;

  const handleExportTrainingJsonl = () => {
    if (trainingLogs.length === 0) return;
    const jsonl = formatTrainingLogsJsonl(trainingLogs);
    const blob = new Blob([jsonl], { type: 'application/x-ndjson;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const dateSlug = new Date().toISOString().slice(0, 10);
    anchor.href = url;
    anchor.download = `redpen-training-logs-${dateSlug}.jsonl`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const activeAuthorizedCount = authorizedExaminers.filter((e) => e.status === 'active').length;
  const pendingLoginCount = authorizedExaminers.filter((e) => e.status === 'pending_login').length;
  const pendingPayoutBatches = payouts.filter((p) => p.status === 'pending');
  const pendingPayoutTotalGhs = pendingPayoutBatches.reduce((sum, p) => sum + p.amountGhs, 0);
  const disbursedTotalGhs = payouts
    .filter((p) => p.status === 'disbursed')
    .reduce((sum, p) => sum + p.amountGhs, 0);
  const totalScriptsCount = pendingScripts.length + markedScriptsTotal;
  const completionPct =
    totalScriptsCount > 0 ? Math.round((markedScriptsTotal / totalScriptsCount) * 100) : 100;

  const urgentScripts = pendingScripts.filter((s) => parseSlaHours(s.timeLeft) < 15);
  const leadUrgentScript = urgentScripts[0] ?? pendingScripts[0];

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateAddExaminerInput({
      email: emailInput,
      fullName: fullNameInput,
      subjectSpecialty: subjectInput,
      ntcLicenseNumber: ntcInput,
      momoNetwork: momoNetworkInput,
      momoNumber: momoNumberInput,
    });

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    setIsAddingExaminer(true);
    try {
      await onAddAuthorizedExaminer({
        email: validation.value.email,
        fullName: validation.value.fullName,
        subjectSpecialty: validation.value.subjectSpecialty,
        ntcLicenseNumber: validation.value.ntcLicenseNumber,
        momoNetwork: validation.value.momoNetwork,
        momoNumber: validation.value.momoNumber,
      });
      setEmailInput('');
      setFullNameInput('');
      setNtcInput('');
      setMomoNetworkInput('MTN MoMo');
      setMomoNumberInput('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to add authorised examiner right now.'
      );
    } finally {
      setIsAddingExaminer(false);
    }
  };

  const handleOpenEditMomo = (entry: AuthorizedExaminerRecord) => {
    setEditingMomoKey(entry.emailKey);
    setEditMomoNetwork(entry.momoNetwork ?? 'MTN MoMo');
    setEditMomoNumber(entry.momoNumber ?? '');
    setEditMomoError(null);
  };

  const handleSaveEditMomo = async (emailKey: string) => {
    setEditMomoError(null);
    if (!editMomoNumber.trim()) {
      setEditMomoError('Enter a 10-digit Ghana MoMo number for this teacher.');
      return;
    }
    const check = validateExaminerMomoInput(editMomoNetwork, editMomoNumber);
    if (!check.valid || !check.number) {
      setEditMomoError(check.valid ? 'Enter a valid 10-digit MoMo phone number.' : check.error);
      return;
    }

    setIsSavingMomo(true);
    try {
      await onUpdateExaminerMomo({
        emailKey,
        momoNetwork: check.network,
        momoNumber: check.number,
      });
      setEditingMomoKey(null);
    } catch (err) {
      setEditMomoError(err instanceof Error ? err.message : 'Unable to save MoMo number.');
    } finally {
      setIsSavingMomo(false);
    }
  };

  const handleRevoke = async (emailKey: string) => {
    setFormError(null);
    setRevokingKey(emailKey);
    try {
      await onRevokeAuthorizedExaminer(emailKey);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to revoke examiner access.');
    } finally {
      setRevokingKey(null);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Compact Header Summary */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-3 md:space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl 2xl:text-3xl font-bold tracking-tight text-[#0F172A]">
              Admin Console
            </h1>
            <p className="text-sm md:text-base text-[#475569] mt-0.5">
              24h SLA ops, examiner allowlist, QA calibration &amp; MoMo payouts.
            </p>
          </div>
          <span className="font-mono text-base md:text-lg font-extrabold text-[#0F172A] bg-slate-100 border border-slate-200 px-2.5 md:px-3.5 py-1 rounded-lg tabular-nums shrink-0">
            {completionPct}%
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
            <div className="flex items-center justify-between gap-1 text-sm text-[#475569]">
              <span>Queue</span>
              <Clock className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
            </div>
            <p className="font-mono text-lg font-bold text-[#0F172A] tabular-nums mt-1">
              {pendingScripts.length} open
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
            <div className="flex items-center justify-between gap-1 text-sm text-[#475569]">
              <span>Authorised</span>
              <Users className="w-4 h-4 text-[#0F172A]" aria-hidden="true" />
            </div>
            <p className="font-mono text-lg font-bold text-[#0F172A] tabular-nums mt-1">
              {activeAuthorizedCount} active
            </p>
          </div>
          <div className="hidden md:block rounded-lg bg-slate-50 border border-slate-200/80 p-3">
            <div className="flex items-center justify-between gap-1 text-sm text-[#475569]">
              <span>Pending Login</span>
              <UserPlus className="w-4 h-4 text-amber-700" aria-hidden="true" />
            </div>
            <p className="font-mono text-lg font-bold text-[#0F172A] tabular-nums mt-1">
              {pendingLoginCount} invited
            </p>
          </div>
          <div className="hidden md:block rounded-lg bg-slate-50 border border-slate-200/80 p-3">
            <div className="flex items-center justify-between gap-1 text-sm text-[#475569]">
              <span>Pending Payouts</span>
              <Banknote className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
            </div>
            <p className="font-mono text-lg font-bold text-[#0F172A] tabular-nums mt-1">
              GHS {pendingPayoutTotalGhs}
            </p>
          </div>
        </div>
      </section>

      {/* TAB 1: OVERVIEW, SLA, TRAINING LOGS & LIVE QUEUE */}
      {activeTab === 'overview' && (
        <div className="space-y-4 lg:space-y-6">
          {/* 24h SLA Health Card */}
          <section
            aria-label="24h SLA Health"
            className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                  <AlertTriangle className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                  <span>24h SLA Health</span>
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    urgentScripts.length > 0
                      ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                      : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                  }`}
                >
                  {urgentScripts.length > 0
                    ? `${urgentScripts.length} urgent <15h`
                    : 'All SLA Healthy'}
                </span>
              </div>
              <p className="text-sm text-[#475569]">
                {leadUrgentScript
                  ? `Priority: ${leadUrgentScript.code} (${leadUrgentScript.shortSubject}) · ${leadUrgentScript.timeLeft}`
                  : 'Zero pending scripts near the 24-hour marking deadline.'}
              </p>
            </div>

            {leadUrgentScript && (
              <button
                type="button"
                onClick={() => onInspectScriptInExaminer(leadUrgentScript.id)}
                className="w-full md:w-auto shrink-0 min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.97] transition-transform duration-100"
              >
                <span>Inspect Queue ({leadUrgentScript.code})</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </section>

          {/* Examiner Correction Logger — Training Logs Dataset Card */}
          <section
            aria-label="Training Logs dataset"
            data-testid="admin-training-logs-card"
            className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                    <Database className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                    <span>Training Logs</span>
                  </span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]">
                    Anonymised · Fine-Tuning Ready
                  </span>
                </div>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Captures every AI-vs-Examiner correction pair when a marked script is approved. Zero candidate names or phone numbers stored.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTrainingLogId(trainingLogs[0]?.id ?? null);
                    setTrainingLogsSheetOpen(true);
                  }}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 whitespace-nowrap"
                >
                  <span>Inspect Diffs</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={trainingStats.totalCount === 0}
                  onClick={handleExportTrainingJsonl}
                  className="min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:bg-slate-200 disabled:text-[#475569] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Export .JSONL</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100">
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                <span className="block text-xs font-semibold text-[#475569]">Logged Scripts</span>
                <p
                  data-testid="training-logs-count"
                  className="font-mono text-lg font-bold text-[#0F172A] tabular-nums mt-0.5"
                >
                  {trainingStats.totalCount}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                <span className="block text-xs font-semibold text-[#475569]">Avg Score Diff</span>
                <p
                  data-testid="training-logs-avg-delta"
                  className="font-mono text-lg font-bold text-[#B91C1C] tabular-nums mt-0.5"
                >
                  {trainingStats.totalCount === 0
                    ? '0.0 pts'
                    : `${formatSignedDelta(trainingStats.avgSignedDelta)} pts`}
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-lg bg-slate-50 border border-slate-200/80 p-3">
                <span className="block text-xs font-semibold text-[#475569]">Human-Edited Pairs</span>
                <p className="font-mono text-lg font-bold text-[#0F172A] tabular-nums mt-0.5">
                  {trainingStats.editedCount} / {trainingStats.totalCount}
                </p>
              </div>
            </div>
          </section>

          {/* Existing Live Queue & Support Inbox */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="text-base md:text-lg font-bold text-[#0F172A]">Live Script Queue</h2>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-50 text-[#B91C1C] border border-red-200 tabular-nums">
                  {pendingScripts.length} open
                </span>
              </div>

              {pendingScripts.length === 0 ? (
                <div className="p-6 text-center space-y-1">
                  <CheckCircle2 className="w-7 h-7 text-[#065F46] mx-auto" aria-hidden="true" />
                  <p className="text-sm font-bold text-[#0F172A]">Queue cleared</p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {pendingScripts.map((script) => (
                    <li
                      key={script.id}
                      className="p-4 md:px-5 space-y-3 md:space-y-0 md:flex md:items-center md:justify-between md:gap-4"
                    >
                      <div className="flex items-center justify-between md:justify-start gap-2.5 min-w-0">
                        <span className="text-base font-bold text-[#0F172A] truncate">
                          {script.shortSubject} · {script.code}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#78350F] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded shrink-0">
                          {script.timeLeft}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 md:flex md:items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onReassignScript(script.id, script.code)}
                          className="min-h-[44px] px-3 md:px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-transform duration-100"
                        >
                          <RefreshCw className="w-4 h-4 text-[#475569]" aria-hidden="true" />
                          <span>Assign</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectScriptInExaminer(script.id)}
                          className="min-h-[44px] px-3 md:px-3.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-transform duration-100"
                        >
                          <FileText className="w-4 h-4" aria-hidden="true" />
                          <span>Inspect</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                  <h2 className="text-base md:text-lg font-bold text-[#0F172A]">Support Inbox</h2>
                </div>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-[#0F172A] tabular-nums">
                  {supportMessages.length}
                </span>
              </div>

              {supportMessages.length === 0 ? (
                <div className="p-4 md:p-5 text-sm text-[#475569]">No support tickets yet.</div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {supportMessages.map((msg) => (
                    <li key={msg.id} className="p-4 md:px-5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F172A]">
                          {msg.ticketCode} · {msg.topic}
                        </span>
                        <span className="text-xs text-[#475569]">{msg.sentAtLabel}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#0F172A]">{msg.senderName}</p>
                      <p className="text-sm text-[#475569] leading-relaxed">{msg.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: ADMIN-ONLY EXAMINER ONBOARDING & AUTHORIZED EXAMINERS */}
      {activeTab === 'examiners' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          {/* Add Examiner Form Card */}
          <section
            aria-labelledby="add-examiner-heading"
            className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 2xl:top-24 bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="add-examiner-heading"
                  className="text-base md:text-lg font-bold text-[#0F172A] flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                  <span>Authorise Examiner</span>
                </h2>
                <HelpTip
                  title="Authorised Allowlist"
                  body="All public sign-ups default to Student. Only emails added here can access Examiner View."
                />
              </div>
              <p className="text-sm text-[#475569] leading-relaxed">
                Only emails authorised below unlock Examiner View. Public sign-ups default to Student.
              </p>
            </div>

            <form onSubmit={(e) => void handleAddSubmit(e)} className="space-y-3" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="examiner-email"
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  Email Address <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="examiner-email"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="examiner@school.edu.gh"
                  autoComplete="email"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="examiner-fullname"
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  Full Name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="examiner-fullname"
                  type="text"
                  required
                  value={fullNameInput}
                  onChange={(e) => setFullNameInput(e.target.value)}
                  placeholder="e.g., Mr. Samuel Boateng"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-sm font-semibold text-[#0F172A]">
                  Subject <span className="text-[#B91C1C]">*</span>
                </span>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Examiner subject">
                  {(['English Language Paper 2', 'Core Maths Paper 2'] as SubjectType[]).map(
                    (subj) => {
                      const active = subjectInput === subj;
                      return (
                        <button
                          key={subj}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSubjectInput(subj)}
                          className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold active:scale-[0.97] transition-transform duration-100 ${
                            active
                              ? 'bg-[#0F172A] border-[#0F172A] text-white'
                              : 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-50'
                          }`}
                        >
                          {formatShortSubjectLabel(subj)}
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="examiner-ntc"
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  NTC Licence Number{' '}
                  <span className="font-normal text-[#475569]">(Optional)</span>
                </label>
                <input
                  id="examiner-ntc"
                  type="text"
                  value={ntcInput}
                  onChange={(e) => setNtcInput(e.target.value)}
                  placeholder="e.g., NTC-GH-40219"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                    <Phone className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                    <span>MoMo Payout Wallet</span>
                  </span>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[#475569]">MoMo Network</span>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Examiner MoMo network">
                    {(['MTN MoMo', 'Telecel Cash'] as const).map((network) => {
                      const active = momoNetworkInput === network;
                      return (
                        <button
                          key={network}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setMomoNetworkInput(network)}
                          className={`min-h-[44px] px-2.5 rounded-xl border text-xs sm:text-sm font-semibold active:scale-[0.97] transition-transform duration-100 ${
                            active
                              ? 'bg-[#0F172A] border-[#0F172A] text-white'
                              : 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-100'
                          }`}
                        >
                          {network}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="examiner-momo-phone"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    Teacher MoMo Phone Number{' '}
                    <span className="font-normal text-[#475569]">(For approved payouts)</span>
                  </label>
                  <input
                    id="examiner-momo-phone"
                    type="tel"
                    inputMode="tel"
                    value={momoNumberInput}
                    onChange={(e) => setMomoNumberInput(e.target.value)}
                    placeholder={momoNetworkInput === 'Telecel Cash' ? 'e.g., 020 555 0192' : 'e.g., 024 555 0192'}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#475569] focus:outline-none focus:border-[#0F172A]"
                  />
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-sm font-medium text-[#B91C1C] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isAddingExaminer}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-slate-400 text-white text-base font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
              >
                {isAddingExaminer ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Authorising...</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>+ Authorise Examiner Email</span>
                  </>
                )}
              </button>
            </form>
          </section>

          <div className="lg:col-span-7 xl:col-span-8 space-y-4 lg:space-y-6">
            {/* Authorised Examiners Table / List */}
            <section
              aria-labelledby="authorized-examiners-heading"
              className="bg-white rounded-xl border border-slate-200 overflow-hidden"
            >
              <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2
                  id="authorized-examiners-heading"
                  className="text-base md:text-lg font-bold text-[#0F172A]"
                >
                  Authorised Examiners
                </h2>
                <span className="font-mono text-xs text-[#475569] tabular-nums shrink-0">
                  {activeAuthorizedCount} active · {pendingLoginCount} pending
                </span>
              </div>

              {authorizedExaminers.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#475569]">
                  No examiners authorised yet. Use the form to add your first WAEC examiner.
                </div>
              ) : (
                <div role="table" aria-label="Authorised Examiners" className="divide-y divide-slate-100">
                  {authorizedExaminers.map((entry) => {
                    const statusLabel = formatAuthorizedExaminerStatus(entry.status);
                    const isRevoked = entry.status === 'revoked';
                    const isRevoking = revokingKey === entry.emailKey;

                    return (
                      <div
                        key={entry.emailKey}
                        role="row"
                        className="p-4 md:px-5 space-y-3 md:space-y-0 md:grid md:grid-cols-12 md:items-center md:gap-4"
                      >
                        <div className="flex items-start justify-between gap-2 md:col-span-5 md:block">
                          <div className="min-w-0" role="cell">
                            <p className="text-base font-bold text-[#0F172A] truncate">
                              {entry.fullName}
                            </p>
                            <p className="text-sm text-[#475569] break-all">
                              {entry.email}
                            </p>
                          </div>
                          <span
                            className={`md:hidden text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                              entry.status === 'active'
                                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                                : entry.status === 'pending_login'
                                  ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#78350F]'
                                  : 'bg-slate-100 border-slate-300 text-[#475569]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div
                          role="cell"
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#475569] md:col-span-3 md:flex-col md:items-start md:gap-0.5"
                        >
                          <span className="font-semibold text-[#0F172A]">
                            {formatShortSubjectLabel(entry.subjectSpecialty)}
                          </span>
                          <span className="font-mono text-xs text-[#475569]">
                            {entry.examinerCode}
                            {entry.ntcLicenseNumber ? ` · ${entry.ntcLicenseNumber}` : ''}
                          </span>
                          <span className="font-mono text-xs text-[#0F172A] inline-flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-[#475569] shrink-0" aria-hidden="true" />
                            {entry.momoNumber
                              ? `${entry.momoNetwork ?? 'MTN MoMo'} · ${formatGhanaPhone(entry.momoNumber)}`
                              : 'MoMo not set'}
                          </span>
                        </div>

                        <div className="hidden md:flex md:col-span-2 md:justify-start" role="cell">
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                              entry.status === 'active'
                                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                                : entry.status === 'pending_login'
                                  ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#78350F]'
                                  : 'bg-slate-100 border-slate-300 text-[#475569]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>

                        <div role="cell" className="md:col-span-2 flex flex-col sm:flex-row md:flex-col gap-2 md:items-end">
                          {isRevoked ? (
                            <p className="text-sm md:text-xs font-medium text-[#475569] md:text-right">
                              Access revoked
                            </p>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  editingMomoKey === entry.emailKey
                                    ? setEditingMomoKey(null)
                                    : handleOpenEditMomo(entry)
                                }
                                className="w-full md:w-auto min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-transform duration-100"
                              >
                                <Phone className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
                                <span>{entry.momoNumber ? 'Edit MoMo' : 'Add MoMo'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isRevoking}
                                onClick={() => void handleRevoke(entry.emailKey)}
                                className="w-full md:w-auto min-h-[44px] px-4 md:px-3 rounded-xl border border-red-200 bg-white hover:bg-red-50 disabled:opacity-60 text-[#B91C1C] text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-transform duration-100"
                              >
                                {isRevoking ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                    <span>Revoking...</span>
                                  </>
                                ) : (
                                  <>
                                    <ShieldBan className="w-4 h-4" aria-hidden="true" />
                                    <span>Revoke</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}
                        </div>

                        {editingMomoKey === entry.emailKey && !isRevoked && (
                          <div className="md:col-span-12 rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0F172A]">
                                Update MoMo Wallet for {entry.fullName}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <div className="sm:col-span-5 grid grid-cols-2 gap-1.5">
                                {(['MTN MoMo', 'Telecel Cash'] as const).map((net) => (
                                  <button
                                    key={net}
                                    type="button"
                                    onClick={() => setEditMomoNetwork(net)}
                                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold ${
                                      editMomoNetwork === net
                                        ? 'bg-[#0F172A] border-[#0F172A] text-white'
                                        : 'bg-white border-slate-300 text-[#0F172A]'
                                    }`}
                                  >
                                    {net}
                                  </button>
                                ))}
                              </div>
                              <input
                                type="tel"
                                inputMode="tel"
                                value={editMomoNumber}
                                onChange={(e) => setEditMomoNumber(e.target.value)}
                                placeholder="024 555 0192"
                                aria-label="Edit teacher MoMo phone number"
                                className="sm:col-span-4 min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-mono text-sm text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                              />
                              <div className="sm:col-span-3 flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={isSavingMomo}
                                  onClick={() => void handleSaveEditMomo(entry.emailKey)}
                                  className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-xs font-bold"
                                >
                                  {isSavingMomo ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMomoKey(null)}
                                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-[#475569] text-xs font-semibold"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                            {editMomoError && (
                              <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
                                {editMomoError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Active Marking Activity & Payout Queue Controls */}
            {examiners.length > 0 && (
              <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h2 className="text-base md:text-lg font-bold text-[#0F172A]">Marking Activity</h2>
                  <span className="font-mono text-xs text-[#475569] tabular-nums">
                    {examiners.filter((e) => e.status === 'verified').length} active
                  </span>
                </div>

                <ul className="divide-y divide-slate-100 md:divide-y-0 md:grid md:grid-cols-2 md:gap-4 md:p-4">
                  {examiners.map((examiner) => {
                    const matchedAuth = examiner.email
                      ? authorizedExaminers.find(
                          (entry) => entry.email.toLowerCase() === examiner.email?.toLowerCase()
                        )
                      : undefined;
                    const resolvedNetwork = examiner.momoNumber
                      ? examiner.momoNetwork
                      : (matchedAuth?.momoNetwork ?? examiner.momoNetwork);
                    const resolvedMomo = examiner.momoNumber || matchedAuth?.momoNumber;

                    return (
                      <li
                        key={examiner.id}
                        className="p-4 md:rounded-xl md:border md:border-slate-200 md:bg-slate-50/50 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-base font-bold text-[#0F172A] truncate">
                              {examiner.name}
                            </p>
                            <p className="text-sm text-[#475569]">
                              {examiner.examinerCode} · {formatShortSubjectLabel(examiner.subjectSpecialty)}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                              examiner.status === 'verified'
                                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                                : 'bg-slate-100 border-slate-300 text-[#475569]'
                            }`}
                          >
                            {examiner.status === 'verified' ? 'Active' : 'Paused'}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <p className="font-mono text-sm text-[#475569] tabular-nums">
                            Today: {examiner.scriptsMarkedToday} · Total: {examiner.scriptsMarkedTotal} ·
                            Accrued: GHS {examiner.pendingPayoutGhs}
                          </p>
                          <p className="font-mono text-xs text-[#0F172A] inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-[#475569] shrink-0" aria-hidden="true" />
                            <span>
                              {resolvedMomo
                                ? `MoMo: ${resolvedNetwork} · ${formatGhanaPhone(resolvedMomo)}`
                                : 'MoMo number not set — add in Authorised Examiners'}
                            </span>
                          </p>
                        </div>

                        <div className="space-y-2">
                          {examiner.pendingPayoutGhs >= 6 && (
                            <button
                              type="button"
                              onClick={() => void onCreatePayoutBatchForExaminer(examiner)}
                              className="w-full min-h-[44px] px-4 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] hover:bg-amber-200/70 text-[#78350F] text-sm font-bold active:scale-[0.97] transition-transform duration-100"
                            >
                              Queue Payout · GHS {examiner.pendingPayoutGhs}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void onTogglePauseExaminer(examiner.id)}
                            className={`w-full min-h-[44px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 ${
                              examiner.status === 'verified'
                                ? 'border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A]'
                                : 'border-[#0F172A] bg-[#0F172A] hover:bg-[#1E293B] text-white'
                            }`}
                          >
                            {examiner.status === 'verified' ? (
                              <>
                                <PauseCircle className="w-4 h-4" aria-hidden="true" />
                                <span>Pause Queue</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-4 h-4" aria-hidden="true" />
                                <span>Resume Queue</span>
                              </>
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EXAMINER PAYOUTS */}
      {activeTab === 'payouts' && (
        <div className="space-y-4 lg:space-y-6">
          {/* Payout Batches */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 md:p-5 border-b border-slate-100 space-y-3 md:space-y-0 md:flex md:items-center md:justify-between md:gap-6">
              <div className="space-y-1">
                <div className="flex items-center justify-between md:justify-start gap-3 flex-wrap">
                  <h2 className="text-base md:text-lg font-bold text-[#0F172A]">Examiner Payouts</h2>
                  <span className="font-mono text-sm font-bold text-[#475569] tabular-nums">
                    Approved: GHS {disbursedTotalGhs}
                  </span>
                </div>
                <p className="text-sm text-[#475569]">
                  Routes approved settlements at GHS 6.00 net per script to each teacher&apos;s saved MoMo number.
                </p>
              </div>
              {pendingPayoutBatches.length > 0 && (
                <button
                  type="button"
                  onClick={() => void onDisburseAllPending()}
                  className="w-full md:w-auto md:px-5 min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 shrink-0 whitespace-nowrap"
                >
                  <Banknote className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Approve All Pending (GHS {pendingPayoutTotalGhs})
                  </span>
                </button>
              )}
            </div>

            {payouts.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#475569]">
                No payout batches queued yet.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 md:divide-y-0 md:grid md:grid-cols-2 xl:grid-cols-3 md:gap-4 md:p-4">
                {payouts.map((batch) => {
                  const hasValidNumber =
                    Boolean(batch.momoNumber) &&
                    batch.momoNumber !== 'MoMo Not Set' &&
                    batch.momoNumber !== 'Registered MoMo';

                  return (
                    <li
                      key={batch.id}
                      className="p-4 md:rounded-xl md:border md:border-slate-200 md:bg-slate-50/50 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-base font-bold text-[#0F172A] truncate">
                              {batch.examinerName}
                            </p>
                            <p className="text-sm text-[#475569] font-mono">
                              {batch.examinerCode} · {batch.scriptsCount} scripts
                            </p>
                          </div>
                          <span className="font-mono text-base font-extrabold text-[#0F172A] tabular-nums shrink-0">
                            GHS {batch.amountGhs}
                          </span>
                        </div>

                        <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                            <Phone className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" aria-hidden="true" />
                            <span>{batch.network}</span>
                          </span>
                          <span className="font-mono font-bold text-[#0F172A]">
                            {hasValidNumber ? formatGhanaPhone(batch.momoNumber) : 'MoMo Not Set'}
                          </span>
                        </div>
                      </div>

                      {batch.status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => void onDisbursePayout(batch.id)}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold active:scale-[0.97] transition-transform duration-100"
                        >
                          Approve &amp; Send to MoMo
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#065F46]">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>Disbursed to MoMo</span>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Training Logs Side-by-Side AI vs. Human Diff Modal */}
      {trainingLogsSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="training-logs-diff-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTrainingLogsSheetOpen(false);
          }}
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-6"
        >
          <div className="w-full max-w-3xl bg-white rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 shadow-2xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-5 max-h-[88dvh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="min-w-0">
                <h2 id="training-logs-diff-title" className="text-lg font-extrabold text-[#0F172A]">
                  Training Logs · AI vs. Examiner Diffs
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  {trainingStats.totalCount} logged · Avg delta{' '}
                  {formatSignedDelta(trainingStats.avgSignedDelta)} pts · Avg |diff|{' '}
                  {trainingStats.avgAbsDelta} pts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrainingLogsSheetOpen(false)}
                aria-label="Close training logs inspector"
                className="min-w-[44px] min-h-[44px] -mt-1 -mr-1 rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {trainingLogs.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center space-y-2">
                <Database className="w-7 h-7 text-[#475569] mx-auto" aria-hidden="true" />
                <p className="text-sm font-bold text-[#0F172A]">No training logs captured yet</p>
                <p className="text-xs text-[#475569] leading-relaxed max-w-md mx-auto">
                  Open a script in Examiner View, adjust any WAEC marks or notes, and click Approve &amp; Return to Student. Every approved script automatically logs an anonymised diff here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Selector strip for recent logs */}
                <div className="flex flex-wrap gap-2">
                  {trainingLogs.slice(0, 12).map((log) => {
                    const isSelected = activeTrainingLog?.id === log.id;
                    return (
                      <button
                        key={log.id}
                        type="button"
                        onClick={() => setSelectedTrainingLogId(log.id)}
                        className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 active:scale-[0.97] transition-transform duration-100 ${
                          isSelected
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-white text-[#0F172A] border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className="font-mono">{log.scriptCode}</span>
                        <span
                          className={`font-mono px-1.5 py-0.5 rounded ${
                            isSelected
                              ? 'bg-white/15 text-white'
                              : log.score_delta === 0
                                ? 'bg-slate-100 text-[#475569]'
                                : 'bg-[#FEF2F2] text-[#B91C1C]'
                          }`}
                        >
                          {formatSignedDelta(log.score_delta)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {activeTrainingLog && (
                  <div className="space-y-3">
                    {/* Metadata strip */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0F172A]">
                          {activeTrainingLog.exam} · {activeTrainingLog.subject}
                        </span>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                              activeTrainingLog.was_edited
                                ? 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]'
                                : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                            }`}
                          >
                            {activeTrainingLog.was_edited ? 'Edited by Examiner' : 'Accepted Unchanged'}
                          </span>
                          <span className="font-mono text-xs font-bold text-[#B91C1C]">
                            Delta {formatSignedDelta(activeTrainingLog.score_delta)}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        {activeTrainingLog.question_text}
                      </p>
                      <p className="font-mono text-[11px] text-[#475569] break-all">
                        Ref: {activeTrainingLog.script_image_ref} · Logged{' '}
                        {new Date(activeTrainingLog.timestamp).toLocaleString()}
                      </p>
                    </div>

                    {/* Side-by-side AI vs Human comparison */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* AI Draft Column */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <Sparkles className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
                            <span>AI Draft (Gemini)</span>
                          </span>
                          <span className="font-mono text-sm font-extrabold text-[#0F172A] tabular-nums">
                            {activeTrainingLog.ai_draft.totalScore}/{activeTrainingLog.ai_draft.maxScore}
                          </span>
                        </div>

                        {activeTrainingLog.ai_draft.coema && (
                          <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-[#0F172A]">
                            <span>C: {activeTrainingLog.ai_draft.coema.content}/10</span>
                            <span>O: {activeTrainingLog.ai_draft.coema.organisation}/10</span>
                            <span>E: {activeTrainingLog.ai_draft.coema.expression}/20</span>
                            <span>MA: {activeTrainingLog.ai_draft.coema.mechanicalAccuracy}/10</span>
                          </div>
                        )}

                        {activeTrainingLog.ai_draft.mathsSteps &&
                          activeTrainingLog.ai_draft.mathsSteps.length > 0 && (
                            <ul className="space-y-1 text-xs text-[#0F172A]">
                              {activeTrainingLog.ai_draft.mathsSteps.map((step) => (
                                <li key={step.id} className="flex items-center justify-between gap-2">
                                  <span className="truncate">{step.stepLabel}</span>
                                  <span className="font-mono font-bold shrink-0">
                                    {step.awarded}/{step.maxMarks}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                        <div className="space-y-1">
                          <span className="block text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                            AI Summary &amp; Notes ({activeTrainingLog.ai_draft.errorNotes.length})
                          </span>
                          <p className="text-xs text-[#475569] leading-relaxed">
                            {activeTrainingLog.ai_draft.examinerSummary || 'No AI summary recorded.'}
                          </p>
                        </div>

                        {activeTrainingLog.ai_draft.transcription.length > 0 && (
                          <div className="space-y-1 pt-1 border-t border-slate-200/80">
                            <span className="block text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                              Initial Lines ({activeTrainingLog.ai_draft.transcription.length})
                            </span>
                            <p className="text-xs text-[#475569] leading-relaxed whitespace-pre-wrap">
                              {activeTrainingLog.ai_draft.transcription.slice(0, 3).join('\n')}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Human Final Column */}
                      <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2]/40 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#FECACA]">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                            <UserCheck className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                            <span>Human Final ({activeTrainingLog.examinerCode})</span>
                          </span>
                          <span className="font-mono text-sm font-extrabold text-[#B91C1C] tabular-nums">
                            {activeTrainingLog.human_final.totalScore}/{activeTrainingLog.human_final.maxScore}
                          </span>
                        </div>

                        {activeTrainingLog.human_final.coema && (
                          <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-[#0F172A]">
                            <span>C: {activeTrainingLog.human_final.coema.content}/10</span>
                            <span>O: {activeTrainingLog.human_final.coema.organisation}/10</span>
                            <span>E: {activeTrainingLog.human_final.coema.expression}/20</span>
                            <span>MA: {activeTrainingLog.human_final.coema.mechanicalAccuracy}/10</span>
                          </div>
                        )}

                        {activeTrainingLog.human_final.mathsSteps &&
                          activeTrainingLog.human_final.mathsSteps.length > 0 && (
                            <ul className="space-y-1 text-xs text-[#0F172A]">
                              {activeTrainingLog.human_final.mathsSteps.map((step) => (
                                <li key={step.id} className="flex items-center justify-between gap-2">
                                  <span className="truncate">{step.stepLabel}</span>
                                  <span className="font-mono font-bold text-[#B91C1C] shrink-0">
                                    {step.awarded}/{step.maxMarks}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                        <div className="space-y-1">
                          <span className="block text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                            Approved Summary &amp; Notes ({activeTrainingLog.human_final.errorNotes.length})
                          </span>
                          <p className="text-xs text-[#0F172A] leading-relaxed">
                            {activeTrainingLog.human_final.examinerSummary}
                          </p>
                        </div>

                        {activeTrainingLog.human_final.transcription.length > 0 && (
                          <div className="space-y-1 pt-1 border-t border-[#FECACA]/70">
                            <span className="block text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                              Approved Lines ({activeTrainingLog.human_final.transcription.length})
                            </span>
                            <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                              {activeTrainingLog.human_final.transcription.slice(0, 3).join('\n')}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              {trainingLogs.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportTrainingJsonl}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Export .JSONL ({trainingLogs.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setTrainingLogsSheetOpen(false)}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold active:scale-[0.97] transition-transform duration-100"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
