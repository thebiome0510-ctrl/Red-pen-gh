import { useEffect, useState } from 'react';
import { FileText, RotateCcw, ShieldCheck } from 'lucide-react';
import { BUSINESS_INFO } from '../../config/businessInfo';
import type { TermsSectionId } from '../../utils/publicRoutes';

interface TermsPoliciesPageProps {
  initialSection: TermsSectionId;
  onNavigate: (path: string) => void;
}

const SECTION_TABS: Array<{
  id: TermsSectionId;
  label: string;
  href: string;
  icon: typeof FileText;
}> = [
  { id: 'terms', label: 'Terms of Service', href: '/terms#terms', icon: FileText },
  { id: 'refund', label: 'Refund & Cancellation', href: '/terms#refund', icon: RotateCcw },
  { id: 'privacy', label: 'Privacy Policy', href: '/terms#privacy', icon: ShieldCheck },
];

export function TermsPoliciesPage({
  initialSection,
  onNavigate,
}: TermsPoliciesPageProps) {
  const [activeSection, setActiveSection] = useState<TermsSectionId>(initialSection);

  useEffect(() => {
    setActiveSection(initialSection);
    const el = document.getElementById(initialSection);
    if (el && initialSection !== 'terms') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialSection]);

  const handleSelectSection = (sectionId: TermsSectionId) => {
    setActiveSection(sectionId);
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', `/terms#${sectionId}`);
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Page Header */}
      <section className="space-y-2 max-w-3xl">
        <p className="text-sm font-semibold text-[#DC2626]">
          Legal &amp; Merchant Compliance · Ghana
        </p>
        <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0F1D3A] leading-tight text-balance">
          Terms of Service, Refund &amp; Privacy Policies
        </h1>
        <p className="text-sm md:text-base text-slate-600 leading-relaxed">
          Last updated: November 2026 · Applicable to all students, parents/guardians, and examiners using {BUSINESS_INFO.brandName} in Ghana.
        </p>
      </section>

      {/* Interactive Section Tabs */}
      <nav
        aria-label="Policy sections"
        className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-slate-200/70 w-full md:w-fit"
      >
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectSection(tab.id)}
              aria-current={isActive ? 'true' : undefined}
              className={`flex-1 md:flex-initial min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-white text-[#0F1D3A] shadow-2xs'
                  : 'text-slate-700 hover:text-[#0F1D3A]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#DC2626]' : 'text-slate-500'}`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 1. Terms of Service */}
      <section
        id="terms"
        aria-labelledby="terms-of-service-heading"
        className="bg-white rounded-xl border border-slate-200 p-5 md:p-8 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-slate-100 pb-4 space-y-1">
          <h2
            id="terms-of-service-heading"
            className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
          >
            1. Terms of Service
          </h2>
          <p className="text-sm text-slate-600">
            Scope of service, independent status, upfront script credits, and acceptable use.
          </p>
        </div>

        <div className="space-y-4 text-sm md:text-base text-slate-700 leading-relaxed max-w-4xl">
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Independent Educational Support Platform (Non-Affiliation with WAEC)
            </h3>
            <p>
              {BUSINESS_INFO.brandName} ({BUSINESS_INFO.legalDescriptor}) is an independent Ghanaian educational technology platform providing practice Paper 2 script marking, rubric breakdowns, and examiner voice feedback for BECE, WASSCE, and NovDec candidates.{' '}
              <strong className="font-semibold text-slate-900">
                RedPen GH is not affiliated with, endorsed by, sponsored by, or officially connected to the West African Examinations Council (WAEC).
              </strong>{' '}
              All scores, COEMA ratings, and M1/A1/B1 breakdowns are diagnostic learning aids designed to help candidates prepare and do not constitute official examination grades.
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Upfront Script Credits &amp; Service Delivery
            </h3>
            <p>
              Every new student account receives a hard lifetime cap of{' '}
              <strong className="font-semibold text-slate-900">
                2 free AI-only diagnostic checks
              </strong>{' '}
              (1 English Language COEMA and 1 Core Mathematics M1/A1), with no daily reset. Additional credits are sold as upfront prepaid packs in Ghana Cedis (GHS) with zero recurring subscriptions: AI-Only Practice Pack (GHS 45 for 15 AI drills), Single Human Audit (GHS 20 for 1 Human-Verified script + 90s voice note), Core Exam Pack (GHS 135 for 8 Human-Verified scripts + 90s voice notes), and Distinction Pass (GHS 260 for 16 Human-Verified scripts + 10 AI drills). Under the Paid-Trigger Refer &amp; Earn programme, a student earns 1 Free Human-Verified script only when a referred friend purchases a Core Exam Pack (GHS 135). Purchased packs remain valid for{' '}
              <strong className="font-semibold text-slate-900">
                {BUSINESS_INFO.creditValidityDays} days
              </strong>{' '}
              from purchase. Human-Verified scripts and 90-second voice notes are targeted for delivery within{' '}
              <strong className="font-semibold text-slate-900">
                {BUSINESS_INFO.turnaroundHours} hours
              </strong>
              .
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">Acceptable Use</h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Users may only upload original handwritten practice essays or Core Mathematics working for educational review.
              </li>
              <li>
                Uploading live examination papers, leaked questions, abusive material, or attempting examination malpractice is strictly prohibited and results in immediate account suspension.
              </li>
              <li>
                Examiner accounts are strictly invite-only and provisioned by RedPen GH Administration. Users must not attempt to bypass access controls, impersonate examiners, or scrape platform data.
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 2. Refund & Cancellation Policy */}
      <section
        id="refund"
        aria-labelledby="refund-policy-heading"
        className="bg-white rounded-xl border border-slate-200 p-5 md:p-8 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-slate-100 pb-4 space-y-1">
          <h2
            id="refund-policy-heading"
            className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
          >
            2. Refund &amp; Cancellation Policy
          </h2>
          <p className="text-sm text-slate-600">
            Compliant with Paystack Ghana merchant standards and Ghana’s Electronic Transactions Act, 2008 (Act 772).
          </p>
        </div>

        <div className="space-y-4 text-sm md:text-base text-slate-700 leading-relaxed max-w-4xl">
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Unused Script Credit Packs — Full Refund Within 7 Days
            </h3>
            <p>
              Unused script credit packs are eligible for a{' '}
              <strong className="font-semibold text-slate-900">
                full 100% refund within {BUSINESS_INFO.refundWindowDays} days of purchase
              </strong>
              . Approved refunds are reversed back to your original payment method (MTN MoMo, Telecel Cash, or Visa/Mastercard via Paystack) within{' '}
              <strong className="font-semibold text-slate-900">
                {BUSINESS_INFO.refundProcessingDays}
              </strong>
              .
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Used Credits &amp; Immediate Service Delivery (Act 772 Consent)
            </h3>
            <p>
              In accordance with the Ghana Electronic Transactions Act, 2008 (Act 772), students provide explicit pre-payment checkout consent requesting immediate digital service availability.{' '}
              <strong className="font-semibold text-slate-900">
                Credits already redeemed to submit a script for AI pre-marking and examiner grading are non-refundable.
              </strong>{' '}
              If a pack has been partially used within 7 days of purchase, only the unused credits remain eligible for pro-rated review upon contacting support.
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Free Re-Review Guarantee for Marking Errors
            </h3>
            <p>
              If a student believes a marking error, missed uploaded page, or rubric scoring mistake occurred on a returned script, they can request a{' '}
              <strong className="font-semibold text-slate-900">
                free re-review by a senior examiner
              </strong>{' '}
              at no additional credit cost within 7 days of receiving the marked script.
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">How to Request a Refund or Re-Review</h3>
            <p>
              Email{' '}
              <a
                href={`mailto:${BUSINESS_INFO.supportEmail}?subject=${encodeURIComponent(
                  'RedPen GH Refund or Re-Review Request'
                )}`}
                className="font-semibold text-[#DC2626] hover:underline"
              >
                {BUSINESS_INFO.supportEmail}
              </a>{' '}
              or submit the{' '}
              <a
                href="/faq#feedback"
                onClick={(e) => handleLinkClick(e, '/faq#feedback')}
                className="font-semibold text-[#DC2626] hover:underline"
              >
                Customer Feedback &amp; Support form
              </a>{' '}
              with your account email, Paystack transaction reference (or script code), and reason. Our team responds {BUSINESS_INFO.responseSla}.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Privacy Policy */}
      <section
        id="privacy"
        aria-labelledby="privacy-policy-heading"
        className="bg-white rounded-xl border border-slate-200 p-5 md:p-8 space-y-5 scroll-mt-24"
      >
        <div className="border-b border-slate-100 pb-4 space-y-1">
          <h2
            id="privacy-policy-heading"
            className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
          >
            3. Privacy Policy
          </h2>
          <p className="text-sm text-slate-600">
            Compliant with the Ghana Data Protection Act, 2012 (Act 843).
          </p>
        </div>

        <div className="space-y-4 text-sm md:text-base text-slate-700 leading-relaxed max-w-4xl">
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Script Anonymisation Before Examiner Review
            </h3>
            <p>
              To protect student identity and ensure unbiased WAEC grading,{' '}
              <strong className="font-semibold text-slate-900">
                student names, email addresses, and phone numbers are stripped before scripts enter the Examiner Queue
              </strong>
              . Examiners only view an anonymised script identifier (for example,{' '}
              <span className="font-mono font-semibold text-[#0F1D3A]">SCRIPT-402</span>), the exam level, subject, question prompt, and the uploaded answer sheet.
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Zero Direct Student–Examiner Messaging
            </h3>
            <p>
              RedPen GH strictly enforces{' '}
              <strong className="font-semibold text-slate-900">
                zero 1-on-1 chat or direct messaging
              </strong>{' '}
              between students and examiners. All examiner feedback is delivered solely through structured red-pen script annotations, WAEC rubric score tables, and the moderated 90-second voice note attached to the marked script.
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Protection of Minors (Under 18 Years)
            </h3>
            <p>
              Because many BECE and WASSCE candidates are minors,{' '}
              <strong className="font-semibold text-slate-900">
                students under 18 years of age require verifiable parental or legal guardian consent
              </strong>{' '}
              before creating an account, uploading scripts, or completing any Paystack purchase. Parents or guardians may contact{' '}
              <a
                href={`mailto:${BUSINESS_INFO.supportEmail}`}
                className="font-semibold text-[#DC2626] hover:underline"
              >
                {BUSINESS_INFO.supportEmail}
              </a>{' '}
              at any time to review, export, or request deletion of their child’s account data.
            </p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-[#0F1D3A]">
              Data Handling, Payments &amp; Act 843 Rights
            </h3>
            <p>
              We collect only the information necessary to run your RedPen GH account (Google account name and email, uploaded script pages, marking results, and support messages). Payment card details and Mobile Money credentials are handled exclusively by Paystack under PCI-DSS security standards and are never stored on RedPen GH servers. Under Ghana’s Data Protection Act, 2012 (Act 843), you have the right to request access, correction, or deletion of your personal data by emailing{' '}
              <a
                href={`mailto:${BUSINESS_INFO.supportEmail}`}
                className="font-semibold text-[#DC2626] hover:underline"
              >
                {BUSINESS_INFO.supportEmail}
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
