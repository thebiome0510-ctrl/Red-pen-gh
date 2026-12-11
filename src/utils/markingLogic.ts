import type {
  CoemaScores,
  ExaminerQueueItem,
  MathsStep,
  MomoProvider,
  StudentScript,
  WeakArea,
} from '../types/redpen';

export const COEMA_MAX = {
  content: 10,
  organisation: 10,
  expression: 20,
  mechanicalAccuracy: 10,
  total: 50,
} as const;

export const MAX_VOICE_NOTE_SECONDS = 90;
export const EXAMINER_RATE_GHS = 6;

export function clampScore(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

export function sanitizeCoemaScores(scores: CoemaScores): CoemaScores {
  return {
    content: clampScore(scores.content, COEMA_MAX.content),
    organisation: clampScore(scores.organisation, COEMA_MAX.organisation),
    expression: clampScore(scores.expression, COEMA_MAX.expression),
    mechanicalAccuracy: clampScore(scores.mechanicalAccuracy, COEMA_MAX.mechanicalAccuracy),
  };
}

export function calculateCoemaTotal(scores: CoemaScores): number {
  const safe = sanitizeCoemaScores(scores);
  return safe.content + safe.organisation + safe.expression + safe.mechanicalAccuracy;
}

export function calculateMathsTotal(steps: MathsStep[]): { earned: number; possible: number } {
  return steps.reduce(
    (acc, step) => {
      const safeMax = Math.max(1, Math.round(step.maxMarks));
      const safeAwarded = clampScore(step.awarded, safeMax);
      return {
        earned: acc.earned + safeAwarded,
        possible: acc.possible + safeMax,
      };
    },
    { earned: 0, possible: 0 }
  );
}

export function calculateWaecGrade(
  earned: number,
  possible: number
): { grade: string; remark: string; percentage: number } {
  if (possible <= 0) {
    return { grade: 'N/A', remark: 'Unmarked', percentage: 0 };
  }
  const percentage = Math.round((Math.max(0, earned) / possible) * 100);
  if (percentage >= 75) return { grade: 'A1', remark: 'Excellent', percentage };
  if (percentage >= 70) return { grade: 'B2', remark: 'Very Good', percentage };
  if (percentage >= 65) return { grade: 'B3', remark: 'Good', percentage };
  if (percentage >= 60) return { grade: 'C4', remark: 'Credit', percentage };
  if (percentage >= 55) return { grade: 'C5', remark: 'Credit', percentage };
  if (percentage >= 50) return { grade: 'C6', remark: 'Credit', percentage };
  if (percentage >= 45) return { grade: 'D7', remark: 'Pass', percentage };
  if (percentage >= 40) return { grade: 'E8', remark: 'Pass', percentage };
  return { grade: 'F9', remark: 'Needs Work', percentage };
}

export function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.min(MAX_VOICE_NOTE_SECONDS, Math.floor(totalSeconds)));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function calculateExaminerEarnings(
  scriptsMarkedToday: number,
  ratePerScript: number = EXAMINER_RATE_GHS
): { totalGhs: number; label: string } {
  const count = Math.max(0, Math.floor(scriptsMarkedToday));
  const totalGhs = count * ratePerScript;
  const scriptWord = count === 1 ? 'script' : 'scripts';
  return {
    totalGhs,
    label: `GHS ${totalGhs} — ${count} ${scriptWord} @ GHS ${ratePerScript}`,
  };
}

export function validateMomoPhone(
  rawPhone: string,
  provider: MomoProvider
): { valid: boolean; normalized: string; error?: string } {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 0) {
    return { valid: false, normalized: '', error: 'Enter your 10-digit Ghana mobile money number.' };
  }
  if (digits.length !== 10 || !digits.startsWith('0')) {
    return {
      valid: false,
      normalized: digits,
      error: 'Phone number must be 10 digits starting with 0 (e.g., 024 123 4567).',
    };
  }
  const prefix = digits.slice(0, 3);
  const mtnPrefixes = ['024', '025', '053', '054', '055', '059'];
  const telecelPrefixes = ['020', '050'];

  if (provider === 'mtn' && !mtnPrefixes.includes(prefix)) {
    return {
      valid: false,
      normalized: digits,
      error: 'MTN MoMo numbers start with 024, 025, 053, 054, 055, or 059.',
    };
  }
  if (provider === 'telecel' && !telecelPrefixes.includes(prefix)) {
    return {
      valid: false,
      normalized: digits,
      error: 'Telecel Cash numbers start with 020 or 050.',
    };
  }
  return { valid: true, normalized: digits };
}

export function validateScriptSubmission(input: {
  question: string;
  hasImage: boolean;
  markingMode?: 'ai_only' | 'human_verified';
  aiCredits?: number;
  humanCredits?: number;
  subject?: 'English Language Paper 2' | 'Core Maths Paper 2';
  freeEnglishDiagnosticUsed?: boolean;
  freeMathsDiagnosticUsed?: boolean;
  hasPurchasedAiPack?: boolean;
  credits?: number;
}): { valid: boolean; error?: string } {
  const mode = input.markingMode ?? 'human_verified';
  const aiBal = input.aiCredits ?? input.credits ?? 0;
  const humanBal = input.humanCredits ?? input.credits ?? 0;

  if (mode === 'ai_only') {
    if (aiBal <= 0) {
      return {
        valid: false,
        error:
          'You have used your free AI diagnostic checks (no daily reset). Top up with the AI-Only Practice Pack (GHS 45) to continue.',
      };
    }
    if (!input.hasPurchasedAiPack) {
      if (
        input.subject === 'English Language Paper 2' &&
        input.freeEnglishDiagnosticUsed
      ) {
        return {
          valid: false,
          error:
            'Your 1 free English COEMA check has been used. Use your remaining free AI check for Core Maths M1/A1 or buy the AI-Only Practice Pack (GHS 45).',
        };
      }
      if (
        input.subject === 'Core Maths Paper 2' &&
        input.freeMathsDiagnosticUsed
      ) {
        return {
          valid: false,
          error:
            'Your 1 free Core Maths M1/A1 check has been used. Use your remaining free AI check for English COEMA or buy the AI-Only Practice Pack (GHS 45).',
        };
      }
    }
  } else if (humanBal <= 0) {
    return {
      valid: false,
      error:
        'You have 0 Human Examiner credits left. Purchase a Human-Verified pack (from GHS 20) or switch to AI-Only Check.',
    };
  }

  if (input.question.trim().length < 12) {
    return {
      valid: false,
      error: 'Please type or paste the WAEC question (at least 12 characters).',
    };
  }
  if (!input.hasImage) {
    return {
      valid: false,
      error: 'Please upload a clear photo of your handwritten script.',
    };
  }
  return { valid: true };
}

export function applyPackPurchase(currentCredits: number, packCredits: number): number {
  return Math.max(0, Math.floor(currentCredits)) + Math.max(0, Math.floor(packCredits));
}

export function nextScriptCode(existingCodes: string[]): string {
  const maxNum = existingCodes.reduce((highest, code) => {
    const match = code.match(/SCRIPT-(\d+)/i);
    if (!match) return highest;
    const parsed = parseInt(match[1], 10);
    return Number.isFinite(parsed) && parsed > highest ? parsed : highest;
  }, 409);
  return `SCRIPT-${maxNum + 1}`;
}

export function parseSlaHours(timeLeft: string): number {
  const match = timeLeft.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 24;
}

export function sortQueueBySla(items: ExaminerQueueItem[]): ExaminerQueueItem[] {
  return [...items].sort((a, b) => parseSlaHours(a.timeLeft) - parseSlaHours(b.timeLeft));
}

export function deriveWeakAreasFromScripts(scripts: StudentScript[]): WeakArea[] {
  const marked = scripts.filter((s) => s.status === 'marked');
  const derived: WeakArea[] = [];

  for (const script of marked) {
    if (script.coema && script.coema.mechanicalAccuracy < 8) {
      derived.push({
        id: `wa-ma-${script.id}`,
        subject: 'English Language',
        topic: 'Mechanical Accuracy (Concord & Punctuation)',
        recentScore: `${script.coema.mechanicalAccuracy} / 10`,
        actionTip:
          script.errorNotes[0]?.howToGainMarks ||
          'Reserve the final 5 minutes to proofread tense, concord, and ringed spelling slips.',
        priority: script.coema.mechanicalAccuracy <= 6 ? 'High' : 'Moderate',
      });
    }
    if (script.coema && script.coema.organisation < 8) {
      derived.push({
        id: `wa-org-${script.id}`,
        subject: 'English Language',
        topic: 'Essay Organisation & Paragraph Cohesion',
        recentScore: `${script.coema.organisation} / 10`,
        actionTip:
          'Check formal layout features (addresses, salutation, heading) and open each paragraph with a clear topic sentence.',
        priority: script.coema.organisation <= 6 ? 'High' : 'Moderate',
      });
    }
    if (script.mathsSteps && script.mathsSteps.length > 0) {
      const missed = script.mathsSteps.find((st) => st.awarded < st.maxMarks);
      if (missed) {
        derived.push({
          id: `wa-math-${script.id}`,
          subject: 'Core Maths',
          topic: missed.stepLabel,
          recentScore: `${missed.awarded} / ${missed.maxMarks}`,
          actionTip:
            missed.note ||
            'Show every intermediate substitution and check signs before stating the final answer.',
          priority: missed.awarded === 0 ? 'High' : 'Moderate',
        });
      }
    }
    if (derived.length >= 3) break;
  }

  if (derived.length > 0) return derived.slice(0, 3);

  return [
    {
      id: 'wa-starter-1',
      subject: 'English Language',
      topic: 'Mechanical Accuracy (MA · /10)',
      recentScore: '0 / 10',
      actionTip:
        'Submit your first English Paper 2 essay so your examiner can ring concord, tense, and punctuation patterns.',
      priority: 'High',
    },
    {
      id: 'wa-starter-2',
      subject: 'Core Maths',
      topic: 'Method (M1) & Accuracy (A1) Steps',
      recentScore: '0 / 10',
      actionTip:
        'Snap a clear photo of your handwritten Core Maths working to see exactly where M1 and A1 marks are won.',
      priority: 'Moderate',
    },
  ];
}
