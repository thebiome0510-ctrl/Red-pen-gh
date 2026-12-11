import {
  BadgeCheck,
  GraduationCap,
  LogOut,
  Mail,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { AdminExaminerRecord, AppRole, UserProfile } from '../../types/redpen';
import { formatGhanaPhone } from '../../utils/examinerOnboarding';

interface ExaminerProfileViewProps {
  userProfile: UserProfile;
  ownExaminerRecord: AdminExaminerRecord | null;
  isAdmin: boolean;
  onSwitchRole: (role: AppRole) => void;
  onOpenSettings: () => void;
  onOpenSupport: () => void;
  onSignOut: () => void;
}

export function ExaminerProfileView({
  userProfile,
  ownExaminerRecord,
  isAdmin,
  onSwitchRole,
  onOpenSettings,
  onOpenSupport,
  onSignOut,
}: ExaminerProfileViewProps) {
  const examinerCode =
    ownExaminerRecord?.examinerCode ?? userProfile.examinerCode ?? 'EX-GH-001';
  const subjectSpecialty =
    ownExaminerRecord?.subjectSpecialty ??
    userProfile.subjectSpecialty ??
    'English Language Paper 2';
  const region = ownExaminerRecord?.region ?? userProfile.region ?? 'Greater Accra';
  const ntcLicenseNumber =
    ownExaminerRecord?.ntcLicenseNumber ?? userProfile.ntcLicenseNumber;
  const momoNetwork =
    ownExaminerRecord?.momoNetwork ?? userProfile.momoNetwork ?? 'MTN MoMo';
  const momoNumber = ownExaminerRecord?.momoNumber ?? userProfile.momoNumber;

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-xl md:text-2xl 2xl:text-3xl font-bold tracking-tight text-slate-900">
          Examiner Profile
        </h1>
        <p className="text-sm md:text-base text-slate-600 mt-1">
          Verified credentials and workspace controls.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-start">
        {/* Examiner Details Card */}
        <section className="md:col-span-7 bg-white rounded-xl border border-slate-200 p-4 md:p-6 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-bold text-slate-900 truncate">
                {userProfile.displayName}
              </h2>
              <p className="text-sm text-slate-600 truncate mt-0.5">
                {userProfile.email}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shrink-0">
              <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verified</span>
            </span>
          </div>

          <dl className="pt-3 border-t border-slate-100 space-y-2.5 text-sm md:text-base">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Examiner Code</dt>
              <dd className="font-mono font-bold text-slate-900">{examinerCode}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Specialty</dt>
              <dd className="font-semibold text-slate-900 text-right">{subjectSpecialty}</dd>
            </div>
            {ntcLicenseNumber && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-600">NTC Licence</dt>
                <dd className="font-mono font-semibold text-slate-900">{ntcLicenseNumber}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Region</dt>
              <dd className="font-semibold text-slate-900">{region}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">MoMo Payout</dt>
              <dd className="font-mono font-semibold text-slate-900 text-right">
                {momoNetwork}
                {momoNumber ? ` · ${formatGhanaPhone(momoNumber)}` : ' · Number pending'}
              </dd>
            </div>
          </dl>
        </section>

        <div className="md:col-span-5 space-y-4">
          {/* Workspace Switching */}
          <section className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Switch Workspace</h2>
            <button
              type="button"
              onClick={() => onSwitchRole('student')}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-3 transition-colors"
            >
              <GraduationCap className="w-4 h-4 text-[#0F1D3A] shrink-0" aria-hidden="true" />
              <span>Switch to Student View</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => onSwitchRole('admin')}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-3 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#0F1D3A] shrink-0" aria-hidden="true" />
                <span>Open Admin View</span>
              </button>
            )}
          </section>

          {/* Account Controls */}
          <section className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Account</h2>
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-3 transition-colors"
            >
              <Settings className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              <span>Settings &amp; Notifications</span>
            </button>

            <button
              type="button"
              onClick={onOpenSupport}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-3 transition-colors"
            >
              <Mail className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              <span>Contact Support</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[44px] px-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#DC2626] text-sm font-semibold flex items-center gap-3 transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
