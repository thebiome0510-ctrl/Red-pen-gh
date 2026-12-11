import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Send, X } from 'lucide-react';
import type { SupportMessage, SupportTopic } from '../../types/redpen';

export const SUPPORT_EMAIL = 'thebiome0510@gmail.com';

const SUPPORT_TOPICS: SupportTopic[] = [
  'Payment / MoMo',
  'Script Marking',
  'Examiner Inquiry',
  'Technical Issue',
  'Other',
];

interface SupportModalProps {
  isOpen: boolean;
  defaultName?: string;
  defaultEmail?: string;
  onClose: () => void;
  onSendMessage: (payload: {
    senderName: string;
    senderEmail: string;
    topic: SupportTopic;
    scriptCode?: string;
    message: string;
  }) => Promise<SupportMessage>;
}

export function SupportModal({
  isOpen,
  defaultName = '',
  defaultEmail = '',
  onClose,
  onSendMessage,
}: SupportModalProps) {
  const [topic, setTopic] = useState<SupportTopic>('Script Marking');
  const [senderName, setSenderName] = useState(defaultName);
  const [senderEmail, setSenderEmail] = useState(defaultEmail);
  const [scriptCode, setScriptCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sentTicket, setSentTicket] = useState<SupportMessage | null>(null);

  useEffect(() => {
    if (isOpen) {
      if (!senderName && defaultName) setSenderName(defaultName);
      if (!senderEmail && defaultEmail) setSenderEmail(defaultEmail);
    }
  }, [isOpen, defaultName, defaultEmail, senderName, senderEmail]);

  if (!isOpen) return null;

  const resetForm = () => {
    setSenderName(defaultName);
    setSenderEmail(defaultEmail);
    setScriptCode('');
    setMessage('');
    setError(null);
    setSentTicket(null);
  };

  const handleClose = () => {
    setError(null);
    setSentTicket(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim();
    const cleanMessage = message.trim();

    if (!cleanName) {
      setError('Please enter your name so we know who to reply to.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address for our reply.');
      return;
    }
    if (cleanMessage.length < 8) {
      setError('Please enter a brief message (at least 8 characters).');
      return;
    }

    setError(null);
    setIsSending(true);
    try {
      const created = await onSendMessage({
        senderName: cleanName,
        senderEmail: cleanEmail,
        topic,
        scriptCode: scriptCode.trim() || undefined,
        message: cleanMessage,
      });
      setSentTicket(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to send support message. Please retry.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const mailtoHref = sentTicket
    ? `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
        `[RedPen GH ${sentTicket.ticketCode}] ${sentTicket.topic}`
      )}&body=${encodeURIComponent(
        `From: ${sentTicket.senderName} (${sentTicket.senderEmail})${
          sentTicket.scriptCode ? `\nScript: ${sentTicket.scriptCode}` : ''
        }\n\n${sentTicket.message}`
      )}`
    : `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('RedPen GH Support')}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#091326]/65 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#0F1D3A] text-white px-5 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="support-modal-title"
              className="text-lg font-bold tracking-tight flex items-center gap-2"
            >
              <Mail className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
              <span>Contact RedPen GH Support</span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 truncate">
              Send a message directly to{' '}
              <span className="font-mono text-white">{SUPPORT_EMAIL}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close support modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {sentTicket ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 flex items-start gap-3">
              <CheckCircle2
                className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-extrabold text-emerald-950">
                    Message Saved &amp; Logged
                  </h3>
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-emerald-200 text-emerald-800">
                    {sentTicket.ticketCode}
                  </span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Your support ticket has been saved for{' '}
                  <span className="font-mono font-semibold">{SUPPORT_EMAIL}</span>. Replies will be sent to{' '}
                  <span className="font-mono font-semibold">{sentTicket.senderEmail}</span>.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-slate-500">
                <span className="font-bold text-[#0F1D3A]">{sentTicket.topic}</span>
                {sentTicket.scriptCode && (
                  <span className="font-mono font-bold text-[#DC2626]">
                    {sentTicket.scriptCode}
                  </span>
                )}
              </div>
              <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                {sentTicket.message}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-[#162B54] text-white text-sm font-bold transition-colors"
              >
                Done
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F1D3A] text-sm font-bold transition-colors"
              >
                Send Another Message
              </button>
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              Need to attach screenshots?{' '}
              <a href={mailtoHref} className="font-semibold text-[#DC2626] hover:underline">
                Open pre-filled copy in your email app
              </a>
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
            <fieldset className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wide text-slate-500">
                What do you need help with?
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORT_TOPICS.map((item) => {
                  const isSelected = topic === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTopic(item)}
                      aria-pressed={isSelected}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-left ${
                        item === 'Other' ? 'col-span-2' : ''
                      } ${
                        isSelected
                          ? 'border-[#DC2626] bg-red-50/70 text-[#DC2626]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="support-name" className="block text-xs font-bold text-[#0F1D3A]">
                  Your Name
                </label>
                <input
                  id="support-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => {
                    setSenderName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. Ama Serwaa"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-[#0F1D3A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="support-email" className="block text-xs font-bold text-[#0F1D3A]">
                  Your Email
                </label>
                <input
                  id="support-email"
                  type="email"
                  value={senderEmail}
                  onChange={(e) => {
                    setSenderEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-[#0F1D3A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="support-script-code" className="block text-xs font-bold text-[#0F1D3A]">
                Script Code <span className="font-normal text-[#475569]">(optional)</span>
              </label>
              <input
                id="support-script-code"
                type="text"
                value={scriptCode}
                onChange={(e) => setScriptCode(e.target.value)}
                placeholder="e.g. SCRIPT-402"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs text-[#0F1D3A] placeholder:font-sans placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="support-message" className="block text-xs font-bold text-[#0F1D3A]">
                Message
              </label>
              <textarea
                id="support-message"
                rows={4}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Describe your question, script marking issue, or feedback..."
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm text-[#0F1D3A] placeholder:text-[#475569] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#DC2626]/20 focus:border-[#DC2626]"
              />
            </div>

            {error && (
              <p role="alert" className="text-xs font-semibold text-[#DC2626]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSending}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:bg-red-400 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-xs"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{isSending ? 'Saving Message...' : 'Send Message'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
