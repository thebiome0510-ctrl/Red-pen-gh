import type { AppRole, AuthorizedExaminerStatus, SubjectType } from '../types/redpen';

const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export function normalizeExaminerEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Deterministic Firestore document key for /authorizedExaminers/{emailKey}.
 * Must match the Firestore Rules CEL expression:
 *   request.auth.token.email.lower().replace('[^a-z0-9]', '_')
 */
export function emailToAuthExaminerId(email: string): string {
  return normalizeExaminerEmail(email).replace(/[^a-z0-9]/g, '_').slice(0, 128);
}

export type ExaminerMomoNetwork = 'MTN MoMo' | 'Telecel Cash';

const MTN_MOMO_PREFIXES = ['024', '025', '053', '054', '055', '059'];
const TELECEL_CASH_PREFIXES = ['020', '050'];

export type ExaminerMomoValidationResult =
  | { valid: true; network: ExaminerMomoNetwork; number?: string }
  | { valid: false; error: string };

export function validateExaminerMomoInput(
  rawNetwork?: string,
  rawNumber?: string
): ExaminerMomoValidationResult {
  const networkTrimmed = (rawNetwork ?? '').trim();
  const network: ExaminerMomoNetwork | null =
    !networkTrimmed || networkTrimmed === 'MTN MoMo'
      ? 'MTN MoMo'
      : networkTrimmed === 'Telecel Cash'
        ? 'Telecel Cash'
        : null;

  if (!network) {
    return { valid: false, error: 'Select MTN MoMo or Telecel Cash as the payout network.' };
  }

  const trimmedNumber = (rawNumber ?? '').trim();
  if (!trimmedNumber) {
    return { valid: true, network };
  }

  const digits = trimmedNumber.replace(/\D/g, '');
  if (digits.length !== 10 || !digits.startsWith('0')) {
    return {
      valid: false,
      error: 'Examiner MoMo number must be 10 digits starting with 0 (e.g., 024 555 0192).',
    };
  }

  const prefix = digits.slice(0, 3);
  if (network === 'MTN MoMo' && !MTN_MOMO_PREFIXES.includes(prefix)) {
    return {
      valid: false,
      error: 'MTN MoMo numbers start with 024, 025, 053, 054, 055, or 059.',
    };
  }
  if (network === 'Telecel Cash' && !TELECEL_CASH_PREFIXES.includes(prefix)) {
    return {
      valid: false,
      error: 'Telecel Cash numbers start with 020 or 050.',
    };
  }

  return { valid: true, network, number: digits };
}

export function formatGhanaPhone(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return raw;
}

export interface ValidatedExaminerInput {
  email: string;
  emailKey: string;
  fullName: string;
  subjectSpecialty: SubjectType;
  ntcLicenseNumber?: string;
  momoNetwork: ExaminerMomoNetwork;
  momoNumber?: string;
}

export type ExaminerInputValidationResult =
  | { valid: true; value: ValidatedExaminerInput }
  | { valid: false; error: string };

export function validateAddExaminerInput(input: {
  email: string;
  fullName: string;
  subjectSpecialty: string;
  ntcLicenseNumber?: string;
  momoNetwork?: string;
  momoNumber?: string;
}): ExaminerInputValidationResult {
  const email = normalizeExaminerEmail(input.email ?? '');
  if (!email) {
    return { valid: false, error: 'Examiner email address is required.' };
  }
  if (email.length < 5 || email.length > 120 || !EMAIL_REGEX.test(email)) {
    return { valid: false, error: 'Enter a valid email address (max 120 characters).' };
  }

  const fullName = (input.fullName ?? '').trim().slice(0, 100);
  if (fullName.length < 2) {
    return { valid: false, error: 'Enter the examiner full name (at least 2 characters).' };
  }

  const subjectSpecialty: SubjectType | null =
    input.subjectSpecialty === 'English Language Paper 2'
      ? 'English Language Paper 2'
      : input.subjectSpecialty === 'Core Maths Paper 2'
        ? 'Core Maths Paper 2'
        : null;
  if (!subjectSpecialty) {
    return { valid: false, error: 'Select a valid WAEC subject (English or Core Maths).' };
  }

  const trimmedLicense = (input.ntcLicenseNumber ?? '').trim();
  if (trimmedLicense.length > 40) {
    return { valid: false, error: 'NTC licence number must be 40 characters or fewer.' };
  }

  const momoCheck = validateExaminerMomoInput(input.momoNetwork, input.momoNumber);
  if (!momoCheck.valid) {
    return { valid: false, error: momoCheck.error };
  }

  const emailKey = emailToAuthExaminerId(email);
  if (!emailKey || !/^[a-zA-Z0-9_-]+$/.test(emailKey)) {
    return { valid: false, error: 'Email address could not be normalised for authorisation.' };
  }

  return {
    valid: true,
    value: {
      email,
      emailKey,
      fullName,
      subjectSpecialty,
      ...(trimmedLicense ? { ntcLicenseNumber: trimmedLicense } : {}),
      momoNetwork: momoCheck.network,
      ...(momoCheck.number ? { momoNumber: momoCheck.number } : {}),
    },
  };
}

export function generateExaminerCode(email: string): string {
  const normalized = normalizeExaminerEmail(email);
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % 900;
  }
  const num = 100 + Math.abs(hash);
  return `EX-GH-${num}`;
}

export function formatAuthorizedExaminerStatus(
  status: AuthorizedExaminerStatus
): 'Pending Login' | 'Active' | 'Revoked' {
  if (status === 'active') return 'Active';
  if (status === 'revoked') return 'Revoked';
  return 'Pending Login';
}

export function formatShortSubjectLabel(subject: SubjectType): 'English' | 'Core Maths' {
  return subject === 'Core Maths Paper 2' ? 'Core Maths' : 'English';
}

/**
 * Pure RBAC resolver used by both client bootstrap and revocation checks.
 * Public signups strictly default to 'student'.
 * A non-admin user ONLY receives 'examiner' if their email is on the Admin-managed allowlist
 * with a non-revoked status ('pending_login' or 'active').
 */
export function resolveEffectiveRole(params: {
  isAdmin: boolean;
  authorizedStatus: AuthorizedExaminerStatus | null;
}): { role: AppRole; examinerStatus: 'none' | 'verified' } {
  if (params.isAdmin) {
    return { role: 'admin', examinerStatus: 'verified' };
  }
  if (params.authorizedStatus === 'pending_login' || params.authorizedStatus === 'active') {
    return { role: 'examiner', examinerStatus: 'verified' };
  }
  return { role: 'student', examinerStatus: 'none' };
}
