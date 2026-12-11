import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Loader2,
  Mail,
  Send,
  Star,
} from 'lucide-react';
import { BUSINESS_INFO } from '../../config/businessInfo';
import { submitPublicFeedback } from '../../services/feedbackService';
import {
  FEEDBACK_TOPICS,
  validatePublicFeedbackInput,
  type FeedbackTopic,
} from '../../utils/feedbackValidation';

interface FaqFeedbackPageProps {
  defaultName?: string;
  defaultEmail?: string;
  onNavigate: (path: string) => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'free-ai-checks',
    question: 'What free checks do new students receive?',
    answer:
      'Every new student account starts with a hard lifetime cap of 2 free AI-only diagnostic checks: 1 English Language (COEMA /50) and 1 Core Mathematics (M1/A1) script. Free diagnostic checks do not reset daily. To unlock verified Ghanaian WAEC examiner reviews and 90-second voice notes, upgrade anytime from GHS 20 or earn a free Human-Verified script through Refer & Earn.',
  },
  {
    id: 'how-marking-works',
    question: 'How does 24-hour WAEC Paper 2 marking work?',
    answer:
      'Choose your exam (BECE, WASSCE, or NovDec) and subject (English Language Paper 2 or Core Mathematics Paper 2), paste the question, and upload clear phone photos of your handwritten answer pages. Our engine strips personal identifiers and generates initial WAEC rubric draft marks. For AI-Only checks, feedback appears immediately; for Human-Verified marking, a verified Ghanaian WAEC examiner reviews every annotation, finalises your COEMA (/50) or M1/A1/B1 scores, and records a 90-second voice note returned within 24 hours.',
  },
  {
    id: 'payment-methods',
    question: 'What packs and payment methods are accepted?',
    answer:
      'We accept MTN Mobile Money (MTN MoMo), Telecel Cash, and Visa or Mastercard debit and credit cards, all processed securely in Ghana Cedis (GHS) via Paystack with zero recurring subscriptions. Available upfront packs are: AI-Only Practice Pack (GHS 45 for 15 AI drills), Single Human Audit (GHS 20 for 1 Human-Verified script + 90s voice note), Core Exam Pack — Most Popular (GHS 135 for 8 Human-Verified scripts + 90s voice notes), and Distinction Pass (GHS 260 for 16 Human-Verified scripts + 10 AI drills). RedPen GH never sees or stores your card number or Mobile Money PIN.',
  },
  {
    id: 'refer-and-earn',
    question: 'How does Refer & Earn Free Marking work?',
    answer:
      'Share your unique referral link from the Student Home screen. You unlock 1 Free Human-Verified Script (worth GHS 20) only when a referred friend signs up and purchases a Core Exam Pack (GHS 135). Credits are never awarded for sign-ups alone.',
  },
  {
    id: 'validity-turnaround',
    question: 'How long are script credit packs valid, and what is the turnaround guarantee?',
    answer:
      'Every purchased script credit pack remains valid for 120 days from the date of purchase, giving you plenty of time to spread out BECE, WASSCE, or NovDec practice across the term. Once you submit a Human-Verified script, our verified examiners mark and return it with a 90-second voice note within 24 hours.',
  },
  {
    id: 'student-safety',
    question: 'How does RedPen GH protect student safety and privacy?',
    answer:
      'Before any script reaches an examiner, student names, email addresses, and phone numbers are stripped and replaced with an anonymous script ID (such as SCRIPT-402). There is strictly zero 1-on-1 chat or direct messaging between students and examiners. We comply with Ghana’s Data Protection Act, 2012 (Act 843), and students under 18 require parental or guardian consent.',
  },
  {
    id: 'refunds-and-issues',
    question: 'How do I request a refund or report a marking issue?',
    answer:
      `Unused script credit packs are eligible for a full refund within 7 days of purchase, processed back to your original payment method within 3–10 working days. Credits already redeemed to submit a script for immediate marking (with your pre-payment Act 772 consent) are non-refundable, but if you spot a marking error or missed page, you can request a free senior examiner re-review using the support form below or by emailing ${BUSINESS_INFO.supportEmail}.`,
  },
  {
    id: 'supported-subjects',
    question: 'Which WAEC exams and subjects are supported?',
    answer:
      'RedPen GH focuses exclusively on Paper 2 written scripts for BECE, WASSCE, and NovDec candidates in English Language (marked with the official COEMA /50 rubric: Content, Organisation, Expression, Mechanical Accuracy) and Core Mathematics (marked step-by-step with M1, A1, and B1 codes).',
  },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Needs improvement',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

interface SubmittedConfirmation {
  referenceCode: string;
  name: string;
  email: string;
  topic: FeedbackTopic;
  rating: number;
  responseSla: string;
}

export function FaqFeedbackPage({
  defaultName = '',
  defaultEmail = '',
  onNavigate,
}: FaqFeedbackPageProps) {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  const [name, setName] = useState<string>(defaultName);
  const [email, setEmail] = useState<string>(defaultEmail);
  const [topic, setTopic] = useState<FeedbackTopic>('Feedback');
  const [rating, setRating] = useState<number>(5);
  const [message, setMessage] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [confirmation, setConfirmation] = useState<SubmittedConfirmation | null>(null);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validatePublicFeedbackInput({
      name,
      email,
      topic,
      rating,
      message,
    });

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    try {
      const data = await submitPublicFeedback(validation.value);

      setConfirmation({
        referenceCode: data.referenceCode,
        name: validation.value.name,
        email: validation.value.email,
        topic: validation.value.topic,
        rating: validation.value.rating,
        responseSla: data.responseSla || BUSINESS_INFO.responseSla,
      });
      setMessage('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to submit feedback right now. Please retry.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 md:space-y-12">
      {/* Page Header */}
      <section className="space-y-2 max-w-3xl">
        <p className="text-sm font-semibold text-[#DC2626]">
          Help Centre · FAQs &amp; Support
        </p>
        <h1 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0F1D3A] leading-tight text-balance">
          Frequently Asked Questions &amp; Customer Feedback
        </h1>
        <p className="text-sm md:text-base text-slate-600 leading-relaxed">
          Clear answers on 24-hour Paper 2 marking, GHS Paystack payments, credit validity, student privacy, and refunds. Need personal help? Send us a message directly below.
        </p>
      </section>

      {/* Interactive FAQ Accordion */}
      <section aria-labelledby="faq-list-heading" className="space-y-4">
        <h2
          id="faq-list-heading"
          className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
        >
          Common Questions
        </h2>

        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openFaqId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const buttonId = `faq-button-${item.id}`;
            return (
              <div key={item.id}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaqId((prev) => (prev === item.id ? '' : item.id))}
                    className="w-full min-h-[56px] px-4 md:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <span className="text-sm md:text-base font-bold text-[#0F1D3A] leading-snug">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180 text-[#DC2626]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="px-4 md:px-6 pb-5 pt-1 text-sm md:text-base text-slate-600 leading-relaxed"
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-sm text-slate-600">
          Looking for full legal terms, Ghana Act 772 refund terms, or Ghana Act 843 privacy commitments?{' '}
          <a
            href="/terms"
            onClick={(e) => handleLinkClick(e, '/terms')}
            className="font-semibold text-[#DC2626] hover:underline"
          >
            Read Terms, Refund &amp; Privacy Policies
          </a>
          .
        </p>
      </section>

      {/* Customer Feedback & Support Form */}
      <section
        id="feedback"
        aria-labelledby="feedback-form-heading"
        className="bg-white rounded-xl border border-slate-200 p-5 md:p-8 space-y-6 scroll-mt-24"
      >
        <div className="space-y-1.5 border-b border-slate-100 pb-4">
          <h2
            id="feedback-form-heading"
            className="text-xl md:text-2xl font-extrabold tracking-tight text-[#0F1D3A]"
          >
            Customer Feedback &amp; Support
          </h2>
          <p className="text-sm md:text-base text-slate-600">
            Share feedback, ask a marking question, or submit a payment/refund inquiry. No sign-in required — our Ghana support team responds {BUSINESS_INFO.responseSla}.
          </p>
        </div>

        {confirmation ? (
          <div
            role="status"
            data-testid="feedback-confirmation"
            className="space-y-5"
          >
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 md:p-5 flex items-start gap-3">
              <CheckCircle2
                className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-base font-extrabold text-emerald-950">
                  Thank you, {confirmation.name} — message received
                </h3>
                <p className="text-sm text-emerald-900 leading-relaxed">
                  Reference{' '}
                  <span className="font-mono font-bold text-emerald-950">
                    {confirmation.referenceCode}
                  </span>{' '}
                  has been logged under <strong>{confirmation.topic}</strong> ({confirmation.rating}/5 rating). Our support team will reply to{' '}
                  <span className="font-semibold">{confirmation.email}</span>{' '}
                  <strong>{confirmation.responseSla}</strong>.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmation(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-[#162B54] text-white text-sm font-bold transition-colors"
              >
                Send Another Message
              </button>
              <a
                href={`mailto:${BUSINESS_INFO.supportEmail}?subject=${encodeURIComponent(
                  `[RedPen GH ${confirmation.referenceCode}] ${confirmation.topic}`
                )}`}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F1D3A] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Mail className="w-4 h-4 text-[#DC2626] shrink-0" aria-hidden="true" />
                <span>Email {BUSINESS_INFO.supportEmail}</span>
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="public-feedback-name"
                  className="block text-sm font-bold text-[#0F1D3A]"
                >
                  Name
                </label>
                <input
                  id="public-feedback-name"
                  name="name"
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Kwame Boateng"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm md:text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="public-feedback-email"
                  className="block text-sm font-bold text-[#0F1D3A]"
                >
                  Email
                </label>
                <input
                  id="public-feedback-email"
                  name="email"
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm md:text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="public-feedback-topic"
                  className="block text-sm font-bold text-[#0F1D3A]"
                >
                  Topic
                </label>
                <select
                  id="public-feedback-topic"
                  name="topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as FeedbackTopic)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm md:text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                >
                  {FEEDBACK_TOPICS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="space-y-1.5">
                <legend className="block text-sm font-bold text-[#0F1D3A]">
                  Star Rating (1–5)
                </legend>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[1, 2, 3, 4, 5].map((starValue) => {
                    const filled = starValue <= rating;
                    return (
                      <button
                        key={starValue}
                        type="button"
                        onClick={() => setRating(starValue)}
                        aria-label={`Rate ${starValue} out of 5 stars (${RATING_LABELS[starValue]})`}
                        aria-pressed={rating === starValue}
                        className={`min-w-[44px] min-h-[44px] rounded-xl border inline-flex items-center justify-center transition-colors ${
                          filled
                            ? 'border-amber-300 bg-amber-50 text-amber-500'
                            : 'border-slate-200 bg-white text-[#475569] hover:border-slate-300'
                        }`}
                      >
                        <Star
                          className="w-5 h-5"
                          fill={filled ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                  <span className="text-sm font-semibold text-slate-700 ml-1.5 tabular-nums">
                    {rating}/5 · {RATING_LABELS[rating]}
                  </span>
                </div>
              </fieldset>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="public-feedback-message"
                className="block text-sm font-bold text-[#0F1D3A]"
              >
                Message
              </label>
              <textarea
                id="public-feedback-message"
                name="message"
                rows={4}
                required
                maxLength={2000}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Share your feedback, include a script code (e.g. SCRIPT-402), or describe a payment/refund request..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm md:text-base text-slate-900 placeholder:text-slate-500 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-[#DC2626]"
              >
                {formError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs sm:text-sm text-slate-600">
                Direct email:{' '}
                <a
                  href={`mailto:${BUSINESS_INFO.supportEmail}`}
                  className="font-semibold text-[#0F1D3A] hover:text-[#DC2626] hover:underline"
                >
                  {BUSINESS_INFO.supportEmail}
                </a>{' '}
                · Typical reply {BUSINESS_INFO.responseSla}.
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-red-400 text-white text-sm md:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Submit Feedback</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
