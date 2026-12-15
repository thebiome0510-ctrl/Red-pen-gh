import { BUSINESS_INFO } from '../../config/businessInfo';
import { SiteFooter } from '../../components/ui/SiteFooter';

function MailIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" />
      <rect x="2" y="4" width="20" height="16" rx="2" />
    </svg>
  );
}

function GoogleLogoIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

interface AuthGateViewProps {
  onSignIn: () => Promise<void>;
  onSignInWithRedirect?: () => Promise<void>;
  onResetSignIn?: () => void;
  onNavigate?: (path: string) => void;
  isSigningIn: boolean;
  authError: string | null;
  authStatusHint?: string | null;
  canOfferRedirect?: boolean;
}

export function AuthGateView({
  onSignIn,
  onSignInWithRedirect,
  onResetSignIn,
  onNavigate,
  isSigningIn,
  authError,
  authStatusHint,
  canOfferRedirect,
}: AuthGateViewProps) {
  return (
    <div className="min-h-dvh w-full bg-slate-50 text-[#0F172A] overflow-x-hidden flex flex-col">
      {/* Minimal Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 max-h-[56px] md:h-16 md:max-h-[64px] 2xl:h-[72px] 2xl:max-h-[72px] w-full bg-white/95 backdrop-blur-md border-b border-slate-200 shrink-0">
        <div className="w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto h-full px-4 md:px-6 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-lg md:text-xl 2xl:text-2xl font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap">
              RedPen <span className="text-[#B91C1C]">GH</span>
            </span>
          </div>
          <a
            href={`mailto:${BUSINESS_INFO.supportEmail}?subject=${encodeURIComponent('RedPen GH Support')}`}
            className="min-h-[48px] px-3 md:px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm 2xl:text-base font-semibold text-[#0F172A] inline-flex items-center gap-1.5 shrink-0"
          >
            <MailIcon className="w-4 h-4 text-[#B91C1C]" />
            <span>Support</span>
          </a>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md md:max-w-2xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1320px] mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-10 lg:py-14 2xl:py-20 flex flex-col justify-start lg:justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 lg:gap-10 2xl:gap-14 lg:items-center">
          {/* Intro Heading */}
          <section className="space-y-2 lg:space-y-4 lg:col-span-7 lg:col-start-1 lg:row-start-1">
            <p className="text-sm lg:text-base font-semibold text-[#B91C1C]">
              WASSCE · NovDec · BECE Paper 2
            </p>
            <h1 className="text-2xl md:text-3xl lg:text-4xl 2xl:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-snug lg:leading-[1.15] text-balance">
              WAEC red-pen grading with COEMA rubrics &amp; 90s voice feedback.
            </h1>
            <p className="text-sm md:text-base 2xl:text-lg text-[#475569] leading-relaxed max-w-2xl">
              Upload your handwritten English essay or Core Maths script for AI draft marks and verified Ghanaian examiner review.
            </p>
          </section>

          {/* Primary Sign-In Card */}
          <section
            aria-label="Sign in to RedPen GH"
            className="bg-white rounded-xl border border-slate-200 p-4 md:p-6 2xl:p-7 space-y-4 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:shadow-xs"
          >
            <div className="space-y-2">
              <h2 className="text-lg 2xl:text-xl font-bold text-[#0F172A]">Sign in to continue</h2>
              <p className="text-sm 2xl:text-base text-[#475569] leading-relaxed">
                Start with a lifetime cap of 2 free AI checks (1 English COEMA + 1 Core Maths M1/A1) — no daily reset.
              </p>
            </div>

            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 hover:border-slate-300 text-[#0F172A] text-base 2xl:text-lg font-semibold shadow-xs active:scale-[0.97] transition-transform duration-100 flex items-center justify-center gap-3"
            >
              <GoogleLogoIcon className="w-5 h-5 shrink-0" />
              <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
            </button>

            <a
              href="/quick-quiz"
              onClick={(e) => {
                if (!onNavigate || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                  return;
                }
                e.preventDefault();
                onNavigate('/quick-quiz');
              }}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] text-white text-sm sm:text-base font-bold shadow-xs active:scale-[0.98] transition-transform duration-100 flex items-center justify-center gap-2"
            >
              <span>Try 5-Min Quick Quiz (Free)</span>
            </a>

            {isSigningIn && authStatusHint && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#78350F] space-y-1.5"
              >
                <p>{authStatusHint}</p>
                {onResetSignIn && (
                  <button
                    type="button"
                    onClick={onResetSignIn}
                    className="font-semibold text-[#B91C1C] hover:underline min-h-[36px] inline-flex items-center"
                  >
                    Popup didn&apos;t open? Reset and try again
                  </button>
                )}
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-sm font-medium text-[#B91C1C] space-y-2.5"
              >
                <p>{authError}</p>
                {canOfferRedirect && onSignInWithRedirect && (
                  <button
                    type="button"
                    onClick={onSignInWithRedirect}
                    disabled={isSigningIn}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold active:scale-[0.97] transition-transform duration-100"
                  >
                    Sign in with Redirect instead
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Key Guarantees Card */}
          <section className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 lg:col-span-7 lg:col-start-1 lg:row-start-2">
            <ul className="space-y-2.5 lg:space-y-3 text-sm md:text-base text-[#475569]">
              <li className="flex items-start gap-2.5">
                <CheckCircleIcon className="w-4 h-4 md:w-5 md:h-5 text-[#065F46] shrink-0 mt-0.5" />
                <span>Scripts are anonymised before examiner grading</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircleIcon className="w-4 h-4 md:w-5 md:h-5 text-[#065F46] shrink-0 mt-0.5" />
                <span>COEMA (/50) &amp; Core Maths M1/A1 rubric scores</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircleIcon className="w-4 h-4 md:w-5 md:h-5 text-[#065F46] shrink-0 mt-0.5" />
                <span>Marked scripts and voice notes stay saved to your account</span>
              </li>
            </ul>
          </section>
        </div>
      </main>
      {onNavigate && <SiteFooter onNavigate={onNavigate} />}
    </div>
  );
}
