import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Banknote,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogOut,
  Mail,
  Settings,
  ShieldCheck,
  UploadCloud,
  UserCircle2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AdminTab, AppRole, ExaminerTab, StudentTab, UserProfile } from '../../types/redpen';

interface TopHeaderProps {
  userProfile: UserProfile;
  role: AppRole;
  studentTab: StudentTab;
  examinerTab: ExaminerTab;
  adminTab: AdminTab;
  inReviewCount: number;
  pendingCount: number;
  pendingPayoutCount: number;
  onRoleChange: (role: AppRole) => void;
  onStudentTabChange: (tab: StudentTab) => void;
  onExaminerTabChange: (tab: ExaminerTab) => void;
  onAdminTabChange: (tab: AdminTab) => void;
  onOpenSupport: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

const ROLE_LABEL: Record<AppRole, string> = {
  student: 'Student',
  examiner: 'Examiner',
  admin: 'Admin',
};

export function TopHeader({
  userProfile,
  role,
  studentTab,
  examinerTab,
  adminTab,
  inReviewCount,
  pendingCount,
  pendingPayoutCount,
  onRoleChange,
  onStudentTabChange,
  onExaminerTabChange,
  onAdminTabChange,
  onOpenSupport,
  onOpenSettings,
  onSignOut,
}: TopHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const canAccessAdmin = userProfile.role === 'admin';
  const canAccessExaminer =
    userProfile.role === 'admin' ||
    (userProfile.role === 'examiner' && userProfile.examinerStatus === 'verified');

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleLogoClick = () => {
    if (role === 'student') onStudentTabChange('home');
    if (role === 'examiner') onExaminerTabChange('queue');
    if (role === 'admin') onAdminTabChange('overview');
  };

  const desktopNavItems: Array<{
    id: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    badge?: number;
    onClick: () => void;
  }> =
    role === 'admin'
      ? [
          {
            id: 'overview',
            label: 'Overview',
            icon: LayoutDashboard,
            active: adminTab === 'overview',
            onClick: () => onAdminTabChange('overview'),
          },
          {
            id: 'examiners',
            label: 'Examiners',
            icon: Users,
            active: adminTab === 'examiners',
            onClick: () => onAdminTabChange('examiners'),
          },
          {
            id: 'payouts',
            label: 'Payouts',
            icon: Banknote,
            active: adminTab === 'payouts',
            badge: pendingPayoutCount,
            onClick: () => onAdminTabChange('payouts'),
          },
        ]
      : role === 'examiner'
        ? [
            {
              id: 'queue',
              label: 'Queue',
              icon: ClipboardList,
              active: examinerTab === 'queue',
              badge: pendingCount,
              onClick: () => onExaminerTabChange('queue'),
            },
            {
              id: 'earnings',
              label: 'Earnings',
              icon: Wallet,
              active: examinerTab === 'earnings',
              onClick: () => onExaminerTabChange('earnings'),
            },
            {
              id: 'profile',
              label: 'Profile',
              icon: UserCircle2,
              active: examinerTab === 'profile',
              onClick: () => onExaminerTabChange('profile'),
            },
          ]
        : [
            {
              id: 'home',
              label: 'Home',
              icon: Home,
              active: studentTab === 'home',
              onClick: () => onStudentTabChange('home'),
            },
            {
              id: 'submit',
              label: 'Submit',
              icon: UploadCloud,
              active: studentTab === 'submit',
              onClick: () => onStudentTabChange('submit'),
            },
            {
              id: 'scripts',
              label: 'Scripts',
              icon: FileCheck2,
              active: studentTab === 'scripts',
              badge: inReviewCount,
              onClick: () => onStudentTabChange('scripts'),
            },
          ];

  return (
    <>
      <header className="sticky top-0 z-30 h-14 max-h-[56px] md:h-16 md:max-h-[64px] 2xl:h-[72px] 2xl:max-h-[72px] w-full bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto h-full px-4 md:px-6 lg:px-8 flex items-center justify-between gap-3">
          {/* Left: App Logo */}
          <button
            type="button"
            onClick={handleLogoClick}
            className="min-h-[44px] flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C] rounded-lg active:scale-[0.97] transition-transform duration-100"
            aria-label="RedPen GH Home"
          >
            <span className="text-lg md:text-xl 2xl:text-2xl font-extrabold tracking-tight text-[#0F172A]">
              RedPen <span className="text-[#B91C1C]">GH</span>
            </span>
          </button>

          {/* Center: Tablet / Laptop / TV Navigation Links */}
          <nav
            aria-label={`${ROLE_LABEL[role]} primary navigation`}
            className="hidden md:flex items-center gap-1 lg:gap-2 h-full"
          >
            {desktopNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  aria-current={item.active ? 'page' : undefined}
                  className={`relative h-full min-h-[44px] px-3.5 lg:px-4 2xl:px-5 inline-flex items-center gap-2 text-sm 2xl:text-base font-semibold whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform duration-100 ${
                    item.active
                      ? 'text-[#B91C1C]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon
                    className="w-4 h-4 2xl:w-5 2xl:h-5 shrink-0"
                    strokeWidth={item.active ? 2.4 : 2}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#B91C1C] text-white font-mono text-xs font-bold inline-flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                  {item.active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-0.5 rounded-t-full bg-[#B91C1C]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Active Role Indicator Pill */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-label={`Open profile and role menu (${ROLE_LABEL[role]})`}
            className="min-h-[44px] px-3 md:px-3.5 py-2 rounded-full border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0F172A] text-sm 2xl:text-base font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
          >
            <UserCircle2 className="w-4 h-4 2xl:w-5 2xl:h-5 text-[#0F172A] shrink-0" aria-hidden="true" />
            <span>{ROLE_LABEL[role]}</span>
            <ChevronDown className="w-4 h-4 text-[#475569] shrink-0" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Profile & Workspace Menu: Bottom Sheet on Mobile, Centered Dialog on Tablet/Desktop/TV */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end md:items-center justify-center md:p-6"
        >
          <div className="w-full max-w-md bg-white rounded-t-2xl md:rounded-2xl border-t md:border border-slate-200 p-4 md:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-6 space-y-4 shadow-xl">
            {/* Sheet Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="min-w-0">
                <h2
                  id="profile-sheet-title"
                  className="text-base md:text-lg font-bold text-slate-900 truncate"
                >
                  {userProfile.displayName}
                </h2>
                <p className="text-sm text-slate-600 truncate mt-0.5">
                  {userProfile.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close profile menu"
                className="min-w-[44px] min-h-[44px] rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Role Switcher (strictly limited to Admin or Admin-authorized active Examiners) */}
            {canAccessExaminer && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-slate-900">Switch Workspace</p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onRoleChange('student');
                      setMenuOpen(false);
                    }}
                    aria-pressed={role === 'student'}
                    className={`w-full min-h-[44px] px-4 rounded-xl border text-sm font-semibold flex items-center justify-between transition-colors ${
                      role === 'student'
                        ? 'bg-[#0F1D3A] border-[#0F1D3A] text-white'
                        : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      <span>Student View</span>
                    </span>
                    {role === 'student' && <span className="text-xs">Active</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onRoleChange('examiner');
                      setMenuOpen(false);
                    }}
                    aria-pressed={role === 'examiner'}
                    className={`w-full min-h-[44px] px-4 rounded-xl border text-sm font-semibold flex items-center justify-between transition-colors ${
                      role === 'examiner'
                        ? 'bg-[#DC2626] border-[#DC2626] text-white'
                        : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Examiner View</span>
                    </span>
                    {role === 'examiner' && <span className="text-xs">Active</span>}
                  </button>

                  {canAccessAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onRoleChange('admin');
                        setMenuOpen(false);
                      }}
                      aria-pressed={role === 'admin'}
                      className={`w-full min-h-[44px] px-4 rounded-xl border text-sm font-semibold flex items-center justify-between transition-colors ${
                        role === 'admin'
                          ? 'bg-[#0F1D3A] border-[#0F1D3A] text-white'
                          : 'bg-white border-slate-200 text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Admin View</span>
                      </span>
                      {role === 'admin' && <span className="text-xs">Active</span>}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Account Actions */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-3 transition-colors"
              >
                <Settings className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                <span>Settings &amp; Notifications</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSupport();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold flex items-center gap-3 transition-colors"
              >
                <Mail className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                <span>Contact Support</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSignOut();
                }}
                className="w-full min-h-[44px] px-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#DC2626] text-sm font-semibold flex items-center gap-3 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
