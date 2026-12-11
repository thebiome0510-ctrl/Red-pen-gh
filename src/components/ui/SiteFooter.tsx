import { BUSINESS_INFO } from '../../config/businessInfo';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
  hasBottomNav?: boolean;
}

export function SiteFooter({
  onNavigate,
  hasBottomNav = false,
}: SiteFooterProps) {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <footer
      aria-label="RedPen GH website footer"
      className={`w-full bg-white border-t border-slate-200 mt-auto ${
        hasBottomNav ? 'pb-24 md:pb-10' : 'pb-10'
      }`}
    >
      <div className="w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 pt-8 md:pt-10 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand & Non-Affiliation Disclosure */}
          <div className="md:col-span-5 space-y-2.5">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#0F1D3A]"
            >
              <span>
                RedPen <span className="text-[#DC2626]">GH</span>
              </span>
            </a>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">
              Ghanaian EdTech platform providing 24-hour WAEC Paper 2 hybrid marking (AI pre-marking, verified Ghanaian examiners, and 90-second voice notes) for BECE, WASSCE, and NovDec candidates.
            </p>
            <p className="text-xs text-slate-500 leading-relaxed max-w-md">
              Independent educational support service — not affiliated with or endorsed by WAEC.
            </p>
          </div>

          {/* Platform Links */}
          <div className="md:col-span-2 space-y-2.5">
            <h2 className="text-sm font-bold text-[#0F1D3A]">Platform</h2>
            <ul className="space-y-1">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLinkClick(e, '/about')}
                  className="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]"
                >
                  About RedPen GH
                </a>
              </li>
              <li>
                <a
                  href="/about#pricing"
                  onClick={(e) => handleLinkClick(e, '/about#pricing')}
                  className="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]"
                >
                  Pricing (GHS)
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={(e) => handleLinkClick(e, '/faq')}
                  className="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]"
                >
                  FAQs &amp; Feedback
                </a>
              </li>
            </ul>
          </div>

          {/* Legal & Compliance Links */}
          <div className="md:col-span-2 space-y-2.5">
            <h2 className="text-sm font-bold text-[#0F1D3A]">Legal &amp; Policies</h2>
            <ul className="space-y-1">
              <li>
                <a
                  href="/terms"
                  onClick={(e) => handleLinkClick(e, '/terms')}
                  className="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]"
                >
                  Terms of Service
                </a>
              </li>
              <li>
                <a
                  href="/terms#refund"
                  onClick={(e) => handleLinkClick(e, '/terms#refund')}
                  className="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]"
                >
                  Refund Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms#privacy"
                  onClick={(e) => handleLinkClick(e, '/terms#privacy')}
                  className="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]"
                >
                  Privacy Policy
                </a>
              </li>
            </ul>
          </div>

          {/* Merchant Contact Details */}
          <div className="md:col-span-3 space-y-2.5">
            <h2 className="text-sm font-bold text-[#0F1D3A]">Contact (Ghana)</h2>
            <ul className="space-y-1.5 text-sm text-slate-600">
              <li>
                <a
                  href={`mailto:${BUSINESS_INFO.supportEmail}`}
                  className="hover:text-[#DC2626] break-all"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>
              </li>
              <li className="font-mono text-xs sm:text-sm tabular-nums text-slate-700">
                {BUSINESS_INFO.phoneDisplay}
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Payment Compliance Line */}
        <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <p suppressHydrationWarning>
            {`© ${new Date().getFullYear()} ${BUSINESS_INFO.brandName}. All rights reserved.`}
          </p>
          <p>
            Payments processed in GHS via Paystack (MTN MoMo · Telecel Cash · Cards)
          </p>
        </div>
      </div>
    </footer>
  );
}
