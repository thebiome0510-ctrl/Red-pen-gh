import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  HardDrive,
  Loader2,
  Send,
  UserCircle2,
  X,
} from 'lucide-react';
import type { UserProfile } from '../../types/redpen';
import type { BrowserNotificationPermission } from '../../utils/notifications';

interface StudentSettingsModalProps {
  isOpen: boolean;
  userProfile: UserProfile;
  permissionState: BrowserNotificationPermission;
  offlinePersistenceEnabled: boolean;
  isSavingNotificationPref: boolean;
  notificationFeedback: { type: 'info' | 'error'; message: string } | null;
  onToggleMarkedNotifications: (nextEnabled: boolean) => Promise<void>;
  onSendTestNotification: () => void;
  onClose: () => void;
}

export function StudentSettingsModal({
  isOpen,
  userProfile,
  permissionState,
  offlinePersistenceEnabled,
  isSavingNotificationPref,
  notificationFeedback,
  onToggleMarkedNotifications,
  onSendTestNotification,
  onClose,
}: StudentSettingsModalProps) {
  const [testSent, setTestSent] = useState(false);

  useEffect(() => {
    if (!isOpen) setTestSent(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isEnabled = Boolean(userProfile.notifyOnScriptMarked);
  const canSendBrowserTest = isEnabled && permissionState === 'granted';

  const handleTestClick = () => {
    onSendTestNotification();
    setTestSent(true);
    window.setTimeout(() => setTestSent(false), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1D3A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0F1D3A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <UserCircle2 className="w-5 h-5 text-red-400" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="student-settings-title" className="text-base font-extrabold tracking-tight">
                Profile &amp; Settings
              </h2>
              <p className="text-xs text-slate-300 truncate">{userProfile.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile and settings"
            className="min-w-[48px] min-h-[48px] rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Student Profile Summary */}
          <section aria-label="Account summary" className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Account
                </p>
                <p className="text-sm font-extrabold text-[#0F1D3A] truncate mt-0.5">
                  {userProfile.displayName}
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-[#0F1D3A] bg-white border border-slate-200 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
                {userProfile.aiCredits} AI · {userProfile.humanCredits} Human
              </span>
            </div>
            <div className="text-xs text-slate-600 flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
              <span className="truncate">{userProfile.email}</span>
              {userProfile.referralCode ? (
                <span className="font-mono font-bold uppercase text-[#0F1D3A] shrink-0">
                  {userProfile.referralCode}
                </span>
              ) : (
                <span className="font-semibold capitalize text-[#0F1D3A] shrink-0">
                  {userProfile.role}
                </span>
              )}
            </div>
          </section>

          {/* Push Notifications Setting */}
          <section aria-label="Push notifications" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Notifications
              </h3>
              <span className="text-[11px] font-semibold text-slate-500">
                {permissionState === 'granted'
                  ? 'Browser allowed'
                  : permissionState === 'denied'
                    ? 'Browser blocked'
                    : permissionState === 'unsupported'
                      ? 'In-app alerts'
                      : 'Permission prompt on enable'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 bg-white space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                      isEnabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {isEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <label
                      htmlFor="marked-script-push-toggle"
                      className="block text-sm font-bold text-[#0F1D3A] cursor-pointer"
                    >
                      App push notifications
                    </label>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Receive instant alerts for marked scripts, successful transactions, examiner payouts, queue updates, and account activity.
                    </p>
                  </div>
                </div>

                <button
                  id="marked-script-push-toggle"
                  type="button"
                  role="switch"
                  aria-checked={isEnabled}
                  aria-label="Enable push notifications for marked scripts, transactions, payouts, and updates"
                  disabled={isSavingNotificationPref}
                  onClick={() => void onToggleMarkedNotifications(!isEnabled)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] disabled:opacity-60 ${
                    isEnabled ? 'bg-[#DC2626]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                      isEnabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  >
                    {isSavingNotificationPref && (
                      <Loader2 className="w-3 h-3 text-[#DC2626] animate-spin" />
                    )}
                  </span>
                </button>
              </div>

              {notificationFeedback && (
                <div
                  role={notificationFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-lg px-3 py-2 text-xs font-medium flex items-start gap-2 ${
                    notificationFeedback.type === 'error'
                      ? 'bg-red-50 border border-red-200 text-[#DC2626]'
                      : 'bg-slate-50 border border-slate-200 text-slate-700'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{notificationFeedback.message}</span>
                </div>
              )}

              {canSendBrowserTest && (
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Push alerts active on this device</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleTestClick}
                    className="min-h-[48px] px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0F1D3A] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Send className="w-3 h-3 text-[#DC2626]" aria-hidden="true" />
                    <span>{testSent ? 'Test sent' : 'Test alert'}</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Offline Script Cache Info */}
          <section aria-label="Offline script access" className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-3">
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5 text-[#0F1D3A]"
            >
              <HardDrive className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0F1D3A]">
                {offlinePersistenceEnabled
                  ? 'Offline script access enabled'
                  : 'Temporary session cache active'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {offlinePersistenceEnabled
                  ? 'Your marked scripts, WAEC rubrics, and examiner voice feedback are cached on this device for intermittent connections.'
                  : 'Browser storage is restricted in this window, so cached scripts remain available only during the current session.'}
              </p>
            </div>
          </section>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-[#162B54] text-white text-sm font-bold transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
