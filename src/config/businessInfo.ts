import type { MomoPackId } from '../types/redpen';

export const FREE_AI_DIAGNOSTIC_CREDITS = 2;
export const REFERRAL_REWARD_PACK_ID: MomoPackId = 'exam_pack';
export const ADMIN_EMAIL = 'emmanueloffei0510@gmail.com';

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

/**
 * RedPen GH Merchant & Compliance Details
 * Edit the contact details below before submitting for Paystack Ghana verification.
 */
export const BUSINESS_INFO = {
  brandName: 'RedPen GH',
  releaseStage: 'Live · Hybrid Packaging & Examiner MoMo Payouts',
  legalDescriptor: 'RedPen GH Educational Technology Services',
  country: 'Ghana',
  currency: 'GHS',
  supportEmail: 'thebiome0510@gmail.com',
  phoneDisplay: '0594128149',
  whatsappDisplay: '0594128149',
  locationAddress: 'Accra, Ghana',
  supportHours: 'Monday – Saturday, 8:00 AM – 6:00 PM GMT',
  responseSla: 'within 24 hours',
  creditValidityDays: 120,
  turnaroundHours: 24,
  refundWindowDays: 7,
  refundProcessingDays: '3–10 working days',
} as const;

