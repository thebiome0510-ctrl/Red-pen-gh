import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BUSINESS_INFO } from '../../config/businessInfo';
import { PUBLIC_PRICING_PACKS } from '../../config/pricingPacks';

interface AboutPageProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

const MARKING_STEPS = [
  {
    number: '01',
    title: 'Upload Handwritten Paper 2 Script',
    description:
      'Pick your exam (BECE, WASSCE, or NovDec) and subject (English Language or Core Mathematics), paste the essay or theory question, and upload clear phone photos of your handwritten answer pages.',
  },
  {
    number: '02',
    title: 'Anonymisation & AI Pre-Marking',
    description:
      'Your personal name and phone number are stripped and replaced with an anonymous script code (for example, SCRIPT-402). Our WAEC rubric engine prepares initial line-by-line draft notes before human review.',
  },
  {
    number: '03',
    title: 'Verified Ghanaian Examiner & 90s Voice Note',
    description:
      'A vetted Ghanaian WAEC examiner checks every red-pen mark against official COEMA (/50) or M1/A1/B1 schemes, records a personal 90-second voice note, and returns your marked script within 24 hours.',
  },
];

export function AboutPage({ isAuthenticated, onNavigate }: AboutPageProps) {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <div className="space-y-8 md:space-y-12">
      {/* Editorial Hero */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 md:p-8 lg:p-10">
        <div className="max-w-3xl space-y-4">
          <p className="text-sm font-semibold text-[#DC2626]">
            About RedPen GH · Ghanaian EdTech
          </p>
          <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0F1D3A] leading-tight text-balance">
            24-hour WAEC Paper 2 hybrid marking built for Ghanaian candidates.
          </h1>
          <p className="text-sm md:text-base text-slate-600 leading-relaxed">
            RedPen GH is an independent Ghanaian educational technology platform helping{' '}
            <strong className="font-semibold text-slate-900">BECE, WASSCE, and NovDec</strong>{' '}
            students master Paper 2 written exams in{' '}
            <strong className="font-semibold text-slate-900">
              English Language and Core Mathematics
            </strong>
            . We combine structured AI pre-marking with verified Ghanaian WAEC examiners and a personal 90-second voice note on every script so candidates see exactly where marks are gained or lost.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm md:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>
                {isAuthenticated ? 'Return to Workspace' : 'Start Marking Scripts'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
            <a
              href="/faq"
              onClick={(e) => handleLinkClick(e, '/faq')}
              className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F1D3A] text-sm md:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Read FAQs &amp; Support</span>
            </a>
          </div>
        </div>
      </section>

      {/* How Hybrid Marking Works */}
      <section aria-labelledby="about-how-it-works" className="space-y-4">
        <div className="space-y-1">
          <h2
            id="about-how-it-works"
            className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
          >
            How Our Hybrid Marking Works
          </h2>
          <p className="text-sm md:text-base text-slate-600">
            Official WAEC rubric structure paired with human accountability and student privacy.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
          {MARKING_STEPS.map((step) => (
            <article
              key={step.number}
              className="bg-white rounded-xl border border-slate-200 p-5 md:p-6 space-y-2.5"
            >
              <p className="font-mono text-sm font-bold text-[#DC2626] tabular-nums">
                {step.number}.
              </p>
              <h3 className="text-base md:text-lg font-bold text-[#0F1D3A] leading-snug">
                {step.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Transparent Pricing (GHS) */}
      <section id="pricing" aria-labelledby="about-pricing-heading" className="space-y-4 scroll-mt-24">
        <div className="space-y-1">
          <h2
            id="about-pricing-heading"
            className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
          >
            Transparent Pricing (GHS)
          </h2>
          <p className="text-sm md:text-base text-slate-600">
            Simple upfront script packs in Ghana Cedis. No hidden subscriptions or auto-renewals.
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-start gap-2.5 text-sm text-[#0F1D3A]">
          <Sparkles className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="font-bold">Start Free + Earned Access:</strong> Every new student starts with a lifetime cap of{' '}
            <strong className="font-semibold">2 free AI-only checks</strong> (1 English COEMA + 1 Core Maths M1/A1, no daily reset). Refer a friend who buys a Core Exam Pack (GHS 135) to unlock{' '}
            <strong className="font-semibold">1 Free Human-Verified Script</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 items-stretch">
          {PUBLIC_PRICING_PACKS.map((pack) => (
            <article
              key={pack.id}
              className={`bg-white rounded-xl border p-5 md:p-6 flex flex-col justify-between gap-5 ${
                pack.featured ? 'border-[#B91C1C] ring-1 ring-[#B91C1C]/15' : 'border-slate-200'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg md:text-xl font-extrabold text-[#0F1D3A]">
                      {pack.name}
                    </h3>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{pack.summary}</p>
                  </div>
                  {pack.badge && (
                    <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] shrink-0 whitespace-nowrap">
                      {pack.badge}
                    </span>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-mono text-3xl md:text-4xl font-extrabold text-[#0F1D3A] tabular-nums">
                    GHS {pack.priceGhs}
                  </span>
                  <span className="text-sm text-slate-600">
                    · {pack.unitSummary}
                  </span>
                </div>

                <ul className="space-y-2.5 text-sm text-slate-700">
                  {pack.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-600">
                <span>Pay via MTN MoMo, Telecel Cash, or Card</span>
                <a
                  href="/terms#refund"
                  onClick={(e) => handleLinkClick(e, '/terms#refund')}
                  className="font-semibold text-[#DC2626] hover:underline whitespace-nowrap"
                >
                  Refund Policy
                </a>
              </div>
            </article>
          ))}
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          All payments are processed securely in Ghana Cedis (GHS) via Paystack. Unused script packs are eligible for a full refund within {BUSINESS_INFO.refundWindowDays} days of purchase ({BUSINESS_INFO.refundProcessingDays} processing time).{' '}
          <a
            href="/terms#refund"
            onClick={(e) => handleLinkClick(e, '/terms#refund')}
            className="font-semibold text-[#DC2626] hover:underline"
          >
            View full Refund &amp; Cancellation Policy
          </a>
          .
        </p>
      </section>

      {/* Contact & Business Details Card */}
      <section
        id="contact"
        aria-labelledby="about-contact-heading"
        className="bg-white rounded-xl border border-slate-200 p-5 md:p-8 space-y-6 scroll-mt-24"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h2
              id="about-contact-heading"
              className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
            >
              Contact &amp; Business Details
            </h2>
            <p className="text-sm text-slate-600">
              {BUSINESS_INFO.legalDescriptor} · Operating in {BUSINESS_INFO.country}
            </p>
          </div>
          <a
            href="/faq#feedback"
            onClick={(e) => handleLinkClick(e, '/faq#feedback')}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-[#162B54] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap self-start md:self-auto transition-colors"
          >
            <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Open Support Form</span>
          </a>
        </div>

        <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="space-y-1">
            <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
              <span>Support Email</span>
            </dt>
            <dd className="text-sm font-semibold text-[#0F1D3A] break-all">
              <a
                href={`mailto:${BUSINESS_INFO.supportEmail}`}
                className="hover:text-[#DC2626] hover:underline"
              >
                {BUSINESS_INFO.supportEmail}
              </a>
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
              <span>Phone / WhatsApp</span>
            </dt>
            <dd className="font-mono text-sm font-semibold text-[#0F1D3A] tabular-nums">
              {BUSINESS_INFO.phoneDisplay}
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
              <span>Ghana Business Location / GPS</span>
            </dt>
            <dd className="text-sm font-semibold text-[#0F1D3A]">
              {BUSINESS_INFO.locationAddress}
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
              <span>Support Hours</span>
            </dt>
            <dd className="text-sm font-semibold text-[#0F1D3A]">
              {BUSINESS_INFO.supportHours}
            </dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-slate-100 flex items-start gap-2.5 text-sm text-slate-600">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            RedPen GH is an independent private educational support service registered in Ghana and is not affiliated with the West African Examinations Council (WAEC).
          </p>
        </div>
      </section>
    </div>
  );
}
