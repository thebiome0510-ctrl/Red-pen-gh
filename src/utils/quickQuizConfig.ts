export type EducationLevel =
  | 'JHS (BECE)'
  | 'SHS (WASSCE)'
  | 'Remedial / NovDec (WASSCE Private)';

export type QuickQuizExamTier = 'BECE' | 'WASSCE';

export interface EducationLevelOption {
  value: EducationLevel;
  title: string;
  shortLabel: string;
  examTier: QuickQuizExamTier;
  subtitle: string;
}

export const EDUCATION_LEVEL_OPTIONS: readonly EducationLevelOption[] = [
  {
    value: 'JHS (BECE)',
    title: 'JHS (BECE)',
    shortLabel: 'JHS',
    examTier: 'BECE',
    subtitle: 'Junior High School · NaCCA & WAEC BECE Paper 2',
  },
  {
    value: 'SHS (WASSCE)',
    title: 'SHS (WASSCE)',
    shortLabel: 'SHS',
    examTier: 'WASSCE',
    subtitle: 'Senior High School · Core & Elective WASSCE Paper 2',
  },
  {
    value: 'Remedial / NovDec (WASSCE Private)',
    title: 'Remedial / NovDec (WASSCE Private)',
    shortLabel: 'NovDec',
    examTier: 'WASSCE',
    subtitle: 'Private Candidate · Intensive WASSCE Paper 2 Sprint',
  },
] as const;

export const JHS_SUBJECTS = [
  'Mathematics',
  'English Language',
  'Integrated Science',
  'Social Studies',
  'Computing (ICT)',
  'RME',
] as const;

export const SHS_NOVDEC_SUBJECTS = [
  'Core Maths',
  'English Language',
  'Integrated Science',
  'Social Studies',
  'Elective Maths',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
] as const;

export const SUBJECTS_BY_LEVEL: Record<EducationLevel, readonly string[]> = {
  'JHS (BECE)': JHS_SUBJECTS,
  'SHS (WASSCE)': SHS_NOVDEC_SUBJECTS,
  'Remedial / NovDec (WASSCE Private)': SHS_NOVDEC_SUBJECTS,
};

export const QUICK_QUIZ_DURATION_SECONDS = 300;
export const QUICK_QUIZ_URGENT_THRESHOLD_SECONDS = 60;

export const QUICK_QUIZ_EVENT_NAMES = [
  'quick_quiz_setup_completed',
  'quick_quiz_subject_changed',
  'quick_quiz_generated',
  'quick_quiz_hint_viewed',
  'quick_quiz_submitted',
] as const;

export type QuickQuizEventName = (typeof QUICK_QUIZ_EVENT_NAMES)[number];

export interface QuickQuizPreferences {
  educationLevel: EducationLevel;
  selectedSubject: string;
}

export interface QuickQuizQuestion {
  topic: string;
  question: string;
  marks: number;
  hint: string;
}

export interface QuickQuizRubricItem {
  code: string;
  criterion: string;
  awarded: number;
  maxMarks: number;
  note: string;
}

export interface QuickQuizAnnotation {
  id: string;
  marginTag: string;
  type: 'correct' | 'error' | 'warning';
  comment: string;
  imageX: number;
  imageY: number;
}

export interface QuickQuizMarkResult {
  scoreAwarded: number;
  maxMarks: number;
  projectedGrade: string;
  summary: string;
  rubricBreakdown: QuickQuizRubricItem[];
  annotations: QuickQuizAnnotation[];
  errorNotes: string[];
  voiceFeedbackScript: string;
}

const PREFS_STORAGE_KEY = 'redpen_quick_quiz_prefs_v1';
const LEAD_PHONE_STORAGE_KEY = 'redpen_quick_quiz_lead_phone_v1';

export function isValidEducationLevel(value: unknown): value is EducationLevel {
  return (
    value === 'JHS (BECE)' ||
    value === 'SHS (WASSCE)' ||
    value === 'Remedial / NovDec (WASSCE Private)'
  );
}

export function getSubjectsForLevel(level: EducationLevel): readonly string[] {
  return SUBJECTS_BY_LEVEL[level];
}

export function isValidSubjectForLevel(
  level: EducationLevel,
  subject: unknown
): subject is string {
  if (typeof subject !== 'string') return false;
  return SUBJECTS_BY_LEVEL[level].includes(subject);
}

export function getShortLevelLabel(level: EducationLevel): string {
  const found = EDUCATION_LEVEL_OPTIONS.find((item) => item.value === level);
  return found ? found.shortLabel : level;
}

export function getExamTierForLevel(level: EducationLevel): QuickQuizExamTier {
  return level === 'JHS (BECE)' ? 'BECE' : 'WASSCE';
}

export function loadLocalQuickQuizPrefs(): QuickQuizPreferences | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      educationLevel?: unknown;
      selectedSubject?: unknown;
    };
    if (
      isValidEducationLevel(parsed.educationLevel) &&
      isValidSubjectForLevel(parsed.educationLevel, parsed.selectedSubject)
    ) {
      return {
        educationLevel: parsed.educationLevel,
        selectedSubject: parsed.selectedSubject,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocalQuickQuizPrefs(prefs: QuickQuizPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}

export function loadSavedLeadPhone(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LEAD_PHONE_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveLeadPhone(normalizedPhone: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LEAD_PHONE_STORAGE_KEY, normalizedPhone);
  } catch {
    // Ignore storage restrictions
  }
}

export type GhanaPhoneValidationResult =
  | { valid: true; normalized: string; formatted: string }
  | { valid: false; error: string };

const GHANA_MOBILE_PREFIXES = new Set([
  '020',
  '023',
  '024',
  '025',
  '026',
  '027',
  '028',
  '029',
  '050',
  '053',
  '054',
  '055',
  '056',
  '057',
  '059',
]);

export function validateGhanaLeadPhone(rawInput: string): GhanaPhoneValidationResult {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Enter your Ghana mobile or WhatsApp number (e.g., 024 123 4567).',
    };
  }

  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length === 12) {
    digits = `0${digits.slice(3)}`;
  } else if (digits.startsWith('00233') && digits.length === 14) {
    digits = `0${digits.slice(5)}`;
  }

  if (digits.length !== 10 || !digits.startsWith('0')) {
    return {
      valid: false,
      error: 'Phone number must be 10 digits starting with 0 (e.g., 024 123 4567 or +233 24 123 4567).',
    };
  }

  const prefix = digits.slice(0, 3);
  if (!GHANA_MOBILE_PREFIXES.has(prefix)) {
    return {
      valid: false,
      error: 'Enter a valid Ghana MTN, Telecel, or AirtelTigo mobile number.',
    };
  }

  return {
    valid: true,
    normalized: digits,
    formatted: `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
