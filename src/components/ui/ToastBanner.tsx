import { ArrowRight, CheckCircle2, X } from 'lucide-react';

interface ToastBannerProps {
  message: string | null;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

export function ToastBanner({
  message,
  actionLabel,
  onAction,
  onDismiss,
}: ToastBannerProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-3 right-3 max-w-md mx-auto md:left-auto md:right-6 md:mx-0 md:w-full md:max-w-md z-50 bg-[#0F172A] text-white rounded-2xl shadow-xl border border-white/15 px-4 py-3 space-y-2.5 bottom-20 md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-sm font-medium leading-snug flex-1">{message}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-w-[44px] min-h-[44px] -mt-1.5 -mr-2 flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 active:scale-[0.97] transition-transform duration-100 shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={() => {
            onAction();
            onDismiss();
          }}
          className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform duration-100"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
