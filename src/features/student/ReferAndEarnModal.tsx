import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  MessageCircle,
  UserPlus,
  X,
} from 'lucide-react';
import type { ReferralRecord, ReferralStatus } from '../../types/redpen';
import {
  buildReferralLink,
  buildReferralWhatsAppUrl,
} from '../../utils/referrals';

interface ReferAndEarnContentProps {
  referralCode: string;
  referrals: ReferralRecord[];
  onRecordInvite?: (friendLabel: string) => Promise<void>;
  onOpenFullModal?: () => void;
  compact?: boolean;
}

const STATUS_BADGE: Record<
  ReferralStatus,
  { label: string; className: string }
> = {
  invited: {
    label: 'Invited',
    className: 'bg-slate-100 text-[#475569] border-slate-200',
  },
  signed_up: {
    label: 'Signed Up',
    className: 'bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]',
  },
  pack_bought: {
    label: 'Pack Bought (+1 Human Credit Unlocked)',
    className: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
};

export function ReferAndEarnCard({
  referralCode,
  referrals,
  onRecordInvite,
  onOpenFullModal,
  compact = false,
}: ReferAndEarnContentProps) {
  const [copied, setCopied] = useState(false);
  const [friendName, setFriendName] = useState('');
  const [isAddingInvite, setIsAddingInvite] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://redpengh.com';
  const referralLink = buildReferralLink(origin, referralCode);
  const whatsappUrl = buildReferralWhatsAppUrl(referralCode, referralLink);

  const unlockedCount = referrals.filter((r) => r.status === 'pack_bought').length;

  const handleCopy = async () => {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(referralLink);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = referralLink;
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
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
    }
  };

  const handleAddInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRecordInvite || !friendName.trim()) return;
    setIsAddingInvite(true);
    try {
      await onRecordInvite(friendName.trim());
      setFriendName('');
    } finally {
      setIsAddingInvite(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B91C1C]">
            <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Earned Access · Paid Trigger</span>
          </div>
          <h3 className="text-base md:text-lg font-bold text-[#0F172A] mt-0.5">
            Refer &amp; Earn Free Marking
          </h3>
          <p className="text-sm text-[#475569] mt-0.5 leading-snug">
            Earn <strong className="text-[#0F172A]">1 Free Human-Verified Script</strong> only when a referred friend buys a <strong className="text-[#0F172A]">Core Exam Pack (GHS 135)</strong>.
          </p>
        </div>
        {compact && onOpenFullModal && (
          <button
            type="button"
            onClick={onOpenFullModal}
            className="min-h-[48px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs sm:text-sm font-semibold text-[#0F172A] shrink-0 active:scale-[0.97] transition-transform duration-100"
          >
            Open Tracker
          </button>
        )}
      </div>

      {/* Referral Code + 1-Tap Copy & WhatsApp Share */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#475569]">
              Your Referral Code
            </span>
            <span
              data-testid="student-referral-code"
              className="font-mono text-base font-extrabold text-[#0F172A] tracking-wide"
            >
              {referralCode}
            </span>
          </div>
          <span className="text-xs font-semibold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1 rounded-lg tabular-nums">
            {unlockedCount} {unlockedCount === 1 ? 'Human Credit Earned' : 'Human Credits Earned'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[#475569]" aria-hidden="true" />
                <span>Copy Link</span>
              </>
            )}
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (onRecordInvite) {
                void onRecordInvite('WhatsApp Share');
              }
            }}
            className="min-h-[48px] px-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Share on WhatsApp</span>
          </a>
        </div>

        <p className="text-xs text-[#475569] leading-relaxed">
          Sign-ups alone do not unlock human credits — friends get 2 free AI checks, and your free Human-Verified credit unlocks once they buy the GHS 135 Core Exam Pack.
        </p>
      </div>

      {/* Record Friend Invite */}
      {!compact && onRecordInvite && (
        <form onSubmit={(e) => void handleAddInvite(e)} className="flex gap-2">
          <input
            type="text"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            maxLength={60}
            placeholder="Log classmate name (e.g. Ama Mensah)"
            aria-label="Classmate name to log invite"
            className="flex-1 min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:border-[#0F172A]"
          />
          <button
            type="submit"
            disabled={isAddingInvite || !friendName.trim()}
            className="min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>Log Invite</span>
          </button>
        </form>
      )}

      {/* 3-State Referral Tracker */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            Referral Tracker
          </p>
          <span className="text-xs text-[#475569]">
            Invited → Signed Up → Pack Bought
          </span>
        </div>

        {referrals.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-[#475569]">
            No referrals tracked yet. Share your link on WhatsApp above to start tracking invites.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
            {(compact ? referrals.slice(0, 3) : referrals).map((item) => {
              const badge = STATUS_BADGE[item.status];
              return (
                <li
                  key={item.id}
                  className="p-3 flex items-center justify-between gap-2.5 flex-wrap"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] truncate">
                      {item.friendLabel}
                    </p>
                    <p className="text-xs text-[#475569]">{item.createdAtLabel}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg border ${badge.className}`}
                  >
                    {item.status === 'pack_bought' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{badge.label}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

interface ReferAndEarnModalProps {
  isOpen: boolean;
  referralCode: string;
  referrals: ReferralRecord[];
  onRecordInvite: (friendLabel: string) => Promise<void>;
  onClose: () => void;
}

export function ReferAndEarnModal({
  isOpen,
  referralCode,
  referrals,
  onRecordInvite,
  onClose,
}: ReferAndEarnModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="refer-earn-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-6"
    >
      <div className="w-full max-w-lg bg-white rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 shadow-2xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-5 max-h-[90dvh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <h2 id="refer-earn-modal-title" className="text-lg font-extrabold text-[#0F172A]">
            Refer &amp; Earn Free Marking
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Refer and Earn modal"
            className="min-w-[48px] min-h-[48px] -mr-1 rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <ReferAndEarnCard
          referralCode={referralCode}
          referrals={referrals}
          onRecordInvite={onRecordInvite}
        />

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold"
        >
          Done
        </button>
      </div>
    </div>
  );
}
