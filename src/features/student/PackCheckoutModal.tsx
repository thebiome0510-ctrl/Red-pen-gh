import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { MOMO_PACKS } from '../../config/pricingPacks';
import { openPaystackPopup } from '../../services/paystackService';
import type { MomoPack, MomoPackId, PaymentMethod } from '../../types/redpen';

interface PackCheckoutModalProps {
  isOpen: boolean;
  initialPackId?: MomoPackId;
  paystackConfigured: boolean;
  onClose: () => void;
  onInitializeCheckout: (payload: {
    pack: MomoPack;
    paymentMethod: PaymentMethod;
    act772Consent: boolean;
  }) => Promise<{ access_code: string; reference: string }>;
  onVerifyPayment: (reference: string) => Promise<void>;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'MTN MoMo',
  'Telecel Cash',
  'Card (Paystack)',
];

type CheckoutStage = 'idle' | 'initializing' | 'checkout' | 'verifying';

function PaystackBadgeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="3.2" rx="1.6" fill="#00C3F7" />
      <rect x="3" y="8.2" width="18" height="3.2" rx="1.6" fill="#00C3F7" />
      <rect x="3" y="13.4" width="18" height="3.2" rx="1.6" fill="#00C3F7" />
      <rect x="3" y="18.6" width="10.5" height="3.2" rx="1.6" fill="#00C3F7" />
    </svg>
  );
}

export function PackCheckoutModal({
  isOpen,
  initialPackId,
  paystackConfigured,
  onClose,
  onInitializeCheckout,
  onVerifyPayment,
}: PackCheckoutModalProps) {
  const defaultPack =
    MOMO_PACKS.find((p) => p.id === (initialPackId ?? 'exam_pack')) ?? MOMO_PACKS[0];

  const [selectedPackId, setSelectedPackId] = useState<MomoPackId>(defaultPack.id);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MTN MoMo');
  const [act772Consent, setAct772Consent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<CheckoutStage>('idle');
  const [pendingReference, setPendingReference] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedPackId(initialPackId ?? 'exam_pack');
    setError(null);
    setStage('idle');
  }, [isOpen, initialPackId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stage === 'idle') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, stage, onClose]);

  if (!isOpen) return null;

  const selectedPack = MOMO_PACKS.find((p) => p.id === selectedPackId) ?? MOMO_PACKS[0];
  const isMomo = paymentMethod === 'MTN MoMo' || paymentMethod === 'Telecel Cash';
  const isBusy = stage !== 'idle';

  const runVerification = async (reference: string) => {
    setStage('verifying');
    setError(null);
    try {
      await onVerifyPayment(reference);
      if (!mountedRef.current) return;
      setAct772Consent(false);
      setPendingReference(null);
      setStage('idle');
      onClose();
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to verify your Paystack payment yet. Tap Retry Verification below.'
      );
      setStage('idle');
    }
  };

  const handleConfirm = async () => {
    if (!paystackConfigured) {
      setError('Paystack live checkout is not configured yet on the server.');
      return;
    }

    if (!act772Consent) {
      setError('Please tick the Act 772 immediate-service consent box to continue.');
      return;
    }

    setError(null);
    setStage('initializing');

    try {
      const initResult = await onInitializeCheckout({
        pack: selectedPack,
        paymentMethod,
        act772Consent: true,
      });

      if (!mountedRef.current) return;
      setPendingReference(initResult.reference);
      setStage('checkout');

      const popupOutcome = await openPaystackPopup(
        initResult.access_code,
        initResult.reference
      );

      if (!mountedRef.current) return;

      if (popupOutcome.status === 'cancelled') {
        setStage('idle');
        setError(
          'Paystack checkout was cancelled. If you already authorised a MoMo prompt, tap Verify Payment below.'
        );
        return;
      }

      await runVerification(popupOutcome.reference);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete Paystack checkout right now. Please try again.'
      );
      setStage('idle');
    }
  };

  const busyLabel =
    stage === 'initializing'
      ? 'Preparing Paystack...'
      : stage === 'checkout'
        ? 'Complete in Paystack...'
        : 'Verifying Payment...';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pack-checkout-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-6"
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 shadow-2xl p-4 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:pb-5 max-h-[92dvh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <PaystackBadgeIcon className="w-4 h-4 shrink-0" />
              <h2
                id="pack-checkout-modal-title"
                className="text-lg font-extrabold text-[#0F172A]"
              >
                Buy a Pack via Paystack
              </h2>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              One-time GHS packs · MTN MoMo, Telecel Cash &amp; Card · credits added immediately.
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Close pack checkout modal"
            className="min-w-[48px] min-h-[48px] -mt-1 -mr-1 rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center shrink-0 active:scale-[0.97] transition-transform duration-100"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* 4 Hybrid Packs */}
        <div className="space-y-2.5" role="radiogroup" aria-label="Select upfront pack">
          {MOMO_PACKS.map((pack) => {
            const active = selectedPack.id === pack.id;
            const isPopular = pack.badge === 'Most Popular';
            return (
              <button
                key={pack.id}
                type="button"
                disabled={isBusy}
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setSelectedPackId(pack.id);
                  if (error) setError(null);
                }}
                className={`w-full min-h-[72px] p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 active:scale-[0.97] transition-transform duration-100 disabled:opacity-60 ${
                  active
                    ? 'border-[#0F172A] bg-slate-50 ring-1 ring-[#0F172A]'
                    : isPopular
                      ? 'border-[#B91C1C]/40 bg-red-50/30 hover:bg-red-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#0F172A]">
                      {pack.name}
                    </span>
                    {isPopular && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#B91C1C] text-white">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        <span>Most Popular</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#475569] mt-0.5 leading-snug">
                    {pack.subtitle}
                  </p>
                </div>
                <span className="font-mono text-base font-extrabold text-[#0F172A] shrink-0 tabular-nums">
                  GHS {pack.priceGhs}
                </span>
              </button>
            );
          })}
        </div>

        {/* Payment Method Selector */}
        <div className="space-y-1.5">
          <span className="block text-sm font-bold text-[#0F172A]">
            Pay via Paystack Ghana
          </span>
          <div className="grid grid-cols-3 gap-2">
            {PAYMENT_METHODS.map((method) => {
              const active = paymentMethod === method;
              const Icon = method === 'Card (Paystack)' ? CreditCard : Smartphone;
              const shortLabel =
                method === 'Card (Paystack)'
                  ? 'Card'
                  : method === 'Telecel Cash'
                    ? 'Telecel'
                    : 'MTN MoMo';
              return (
                <button
                  key={method}
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setPaymentMethod(method);
                    if (error) setError(null);
                  }}
                  aria-pressed={active}
                  className={`min-h-[48px] px-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform duration-100 disabled:opacity-60 ${
                    active
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-white border-slate-300 text-[#0F172A] hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Paystack Method Notice */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-[#475569] leading-relaxed">
          {isMomo
            ? `Enter your ${paymentMethod} number directly inside the Paystack Ghana checkout window to authorise payment.`
            : 'Pay securely with Visa or Mastercard via Paystack Ghana in GHS. No card details are stored on RedPen GH.'}
        </div>

        {/* Ghana Electronic Transactions Act 772 Pre-Payment Consent */}
        <label className="min-h-[48px] flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3 cursor-pointer">
          <input
            type="checkbox"
            disabled={isBusy}
            checked={act772Consent}
            onChange={(e) => {
              setAct772Consent(e.target.checked);
              if (error) setError(null);
            }}
            className="mt-0.5 w-5 h-5 rounded border-slate-300 text-[#B91C1C] focus:ring-[#B91C1C] shrink-0"
          />
          <span className="text-xs text-[#475569] leading-relaxed">
            I authorise immediate delivery of these prepaid credits and understand unused credits remain valid for 120 days, whilst marking fees are non-refundable once marking begins (Ghana Electronic Transactions Act 772).
          </span>
        </label>

        {error && (
          <p role="alert" className="text-xs font-semibold text-[#B91C1C] leading-relaxed">
            {error}
          </p>
        )}

        <div className="space-y-2">
          <button
            type="button"
            disabled={isBusy || !paystackConfigured}
            onClick={() => void handleConfirm()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-red-400 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>{busyLabel}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Pay GHS {selectedPack.priceGhs} via Paystack
                </span>
              </>
            )}
          </button>

          {pendingReference && !isBusy && (
            <button
              type="button"
              onClick={() => void runVerification(pendingReference)}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
            >
              <RefreshCw className="w-4 h-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
              <span>Verify Pending Payment ({pendingReference.slice(-8)})</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
