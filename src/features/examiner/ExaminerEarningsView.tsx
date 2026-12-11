import { CalendarClock, CheckCircle2, Phone, Wallet } from 'lucide-react';
import type { AdminExaminerRecord } from '../../types/redpen';
import { formatGhanaPhone } from '../../utils/examinerOnboarding';
import { calculateExaminerEarnings } from '../../utils/markingLogic';
import { HelpTip } from '../../components/ui/HelpTip';

interface ExaminerEarningsViewProps {
  scriptsMarkedToday: number;
  completedCodes: string[];
  ownExaminerRecord: AdminExaminerRecord | null;
}

export function ExaminerEarningsView({
  scriptsMarkedToday,
  completedCodes,
  ownExaminerRecord,
}: ExaminerEarningsViewProps) {

  const earnings = calculateExaminerEarnings(scriptsMarkedToday);
  const totalScriptsMarked =
    ownExaminerRecord?.scriptsMarkedTotal ?? scriptsMarkedToday;
  const accruedPendingGhs =
    ownExaminerRecord?.pendingPayoutGhs ?? earnings.totalGhs;
  const momoNetwork = ownExaminerRecord?.momoNetwork ?? 'MTN MoMo';
  const momoNumber = ownExaminerRecord?.momoNumber;

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-xl md:text-2xl 2xl:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Earnings &amp; MoMo Settlement
        </h1>
        <p className="text-sm md:text-base text-[#475569] mt-1">
          Tracked automatically at GHS 6.00 net per approved Paper 2 script.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 2xl:gap-8 items-start">
        <div className="lg:col-span-5 space-y-4">
          {/* Today's Net Balance Card */}
          <section
            aria-label="Today's examiner earnings"
            className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div data-testid="examiner-earnings">
                <p className="text-sm font-semibold text-[#475569]">Today&apos;s Net Balance</p>
                <p className="mt-1 font-mono text-2xl lg:text-3xl font-extrabold text-[#0F172A] tabular-nums">
                  GHS {earnings.totalGhs.toFixed(2)}
                </p>
                <p className="text-sm text-[#475569] mt-0.5 font-mono tabular-nums">
                  {scriptsMarkedToday} {scriptsMarkedToday === 1 ? 'script' : 'scripts'} @ GHS 6.00 net
                </p>
              </div>
              <span className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 text-[#B91C1C]" aria-hidden="true" />
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <p className="text-xs font-semibold text-[#475569]">Completed Scripts</p>
                <p className="font-mono text-lg lg:text-xl font-bold text-[#0F172A] tabular-nums mt-0.5">
                  {totalScriptsMarked}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5">
                <p className="text-xs font-semibold text-[#475569]">Pending Batch</p>
                <p className="font-mono text-lg lg:text-xl font-bold text-[#B91C1C] tabular-nums mt-0.5">
                  GHS {accruedPendingGhs.toFixed(2)}
                </p>
              </div>
            </div>
          </section>

          {/* Next Friday MoMo Settlement Card */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
                <h2 className="text-sm md:text-base font-bold text-[#0F172A]">
                  MoMo Settlement Wallet
                </h2>
              </div>
              <HelpTip
                title="10% GRA WHT"
                body="Examiners receive GHS 6.00 net per script; RedPen GH tracks 10% final withholding tax (GHS 0.67/script) for monthly GRA filing."
              />
            </div>

            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold text-[#065F46]">
                Every Friday · 16:00 GMT
              </span>
              <span className="font-mono text-xs font-bold text-[#065F46] inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {momoNetwork}
                  {momoNumber ? ` · ${formatGhanaPhone(momoNumber)}` : ' · Number not set'}
                </span>
              </span>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              {momoNumber
                ? 'Approved settlements route directly to this registered Mobile Money number every Friday at 16:00 GMT.'
                : 'Ask the Admin to add your 10-digit Ghana MoMo phone number so approved payouts route to your wallet.'}
            </p>
          </section>
        </div>

        {/* Approved This Session */}
        <section
          aria-label="Scripts approved this session"
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-4 md:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <h2 className="text-base md:text-lg font-bold text-[#0F172A]">Approved This Session</h2>
            <span className="font-mono text-sm font-bold text-[#065F46] tabular-nums">
              +GHS {(completedCodes.length * 6).toFixed(2)}
            </span>
          </div>

          {completedCodes.length === 0 ? (
            <div className="p-4 md:p-6 text-sm text-[#475569]">
              Approve scripts from your Queue tab to log session earnings here.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {completedCodes.map((code) => (
                <li
                  key={code}
                  className="px-4 md:px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#065F46] shrink-0" aria-hidden="true" />
                    <span className="font-mono text-sm font-bold text-[#0F172A]">{code}</span>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#065F46] tabular-nums">
                    +GHS 6.00
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
