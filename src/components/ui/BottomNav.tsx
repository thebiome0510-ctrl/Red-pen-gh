import {
  Banknote,
  ClipboardList,
  FileCheck2,
  Home,
  LayoutDashboard,
  UploadCloud,
  UserCircle2,
  Users,
  Wallet,
} from 'lucide-react';
import type { AdminTab, AppRole, ExaminerTab, StudentTab } from '../../types/redpen';

interface BottomNavProps {
  role: AppRole;
  studentTab: StudentTab;
  onStudentTabChange: (tab: StudentTab) => void;
  examinerTab: ExaminerTab;
  onExaminerTabChange: (tab: ExaminerTab) => void;
  adminTab: AdminTab;
  onAdminTabChange: (tab: AdminTab) => void;
  pendingPayoutCount: number;
  inReviewCount: number;
  pendingCount: number;
}

export function BottomNav({
  role,
  studentTab,
  onStudentTabChange,
  examinerTab,
  onExaminerTabChange,
  adminTab,
  onAdminTabChange,
  pendingPayoutCount,
  inReviewCount,
  pendingCount,
}: BottomNavProps) {
  if (role === 'admin') {
    const adminItems: Array<{
      id: AdminTab;
      label: string;
      icon: typeof LayoutDashboard;
      badge?: number;
    }> = [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'examiners', label: 'Examiners', icon: Users },
      {
        id: 'payouts',
        label: 'Payouts',
        icon: Banknote,
        badge: pendingPayoutCount,
      },
    ];

    return (
      <nav
        aria-label="Admin bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="w-full max-w-md mx-auto grid grid-cols-3 h-16 px-2 gap-2">
          {adminItems.map((item) => {
            const Icon = item.icon;
            const active = adminTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onAdminTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-1 active:scale-[0.97] transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B91C1C] ${
                  active ? 'text-[#B91C1C]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#B91C1C]"
                  />
                )}
                <span className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-xs font-semibold leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  if (role === 'examiner') {
    const examinerItems: Array<{
      id: ExaminerTab;
      label: string;
      icon: typeof ClipboardList;
      badge?: number;
    }> = [
      { id: 'queue', label: 'Queue', icon: ClipboardList, badge: pendingCount },
      { id: 'earnings', label: 'Earnings', icon: Wallet },
      { id: 'profile', label: 'Profile', icon: UserCircle2 },
    ];

    return (
      <nav
        aria-label="Examiner bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="w-full max-w-md mx-auto grid grid-cols-3 h-16 px-2 gap-2">
          {examinerItems.map((item) => {
            const Icon = item.icon;
            const active = examinerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onExaminerTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-1 active:scale-[0.97] transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B91C1C] ${
                  active ? 'text-[#B91C1C]' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#B91C1C]"
                  />
                )}
                <span className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span className="text-xs font-semibold leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  const studentItems: Array<{
    id: StudentTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'submit', label: 'Submit', icon: UploadCloud },
    { id: 'scripts', label: 'My Scripts', icon: FileCheck2, badge: inReviewCount },
  ];

  return (
    <nav
      aria-label="Student bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="w-full max-w-md mx-auto grid grid-cols-3 h-16 px-2 gap-2">
        {studentItems.map((item) => {
          const Icon = item.icon;
          const active = studentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onStudentTabChange(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-1 active:scale-[0.97] transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#B91C1C] ${
                active ? 'text-[#B91C1C]' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#B91C1C]"
                />
              )}
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="text-xs font-semibold leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
