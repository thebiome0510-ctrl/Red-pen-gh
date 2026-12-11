import type { StudentScript } from '../types/redpen';
import {
  COEMA_MAX,
  calculateCoemaTotal,
  calculateMathsTotal,
  calculateWaecGrade,
} from './markingLogic';

/**
 * Generates a deterministic, memorable RedPen GH referral code such as REDPEN-KOFI24.
 */
export function generateReferralCode(displayName: string, uid: string): string {
  const firstToken = (displayName || '')
    .trim()
    .split(/\s+/)[0]
    ?.replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);

  const prefix = firstToken && firstToken.length >= 2 ? firstToken : 'CAND';

  let hash = 0;
  const seed = `${uid}:${displayName}`;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 90;
  }
  const suffix = String(10 + Math.abs(hash)).padStart(2, '0');
  return `REDPEN-${prefix}${suffix}`;
}

export function normalizeReferralCodeInput(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned || cleaned.length < 4 || cleaned.length > 32) return undefined;
  return cleaned;
}

export function buildReferralLink(origin: string, referralCode: string): string {
  const safeOrigin = (origin || 'https://redpengh.com').replace(/\/+$/, '');
  return `${safeOrigin}/?ref=${encodeURIComponent(referralCode)}`;
}

export function buildReferralWhatsAppMessage(referralCode: string, referralLink: string): string {
  return (
    `Chale, I'm preparing for WAEC Paper 2 on RedPen GH — it marks your English essays & Core Maths workings with real COEMA / M1-A1 rubrics.\n\n` +
    `Use my link to sign in and get 2 free AI checks (1 English + 1 Core Maths):\n` +
    `${referralLink}\n\n` +
    `Referral code: ${referralCode}`
  );
}

export function buildReferralWhatsAppUrl(referralCode: string, referralLink: string): string {
  const text = buildReferralWhatsAppMessage(referralCode, referralLink);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export interface ScoreCardData {
  subjectLine: string;
  scoreLabel: string;
  gradeBandLabel: string;
  highlightMetricLabel: string;
  headline: string;
  isAiOnly: boolean;
}

export function buildScoreCardData(script: StudentScript): ScoreCardData {
  const isAiOnly = script.markingMode === 'ai_only' && !script.voiceNote;
  const isEnglish = Boolean(script.coema);
  const coemaTotal = script.coema ? calculateCoemaTotal(script.coema) : 0;
  const mathsTotals = script.mathsSteps
    ? calculateMathsTotal(script.mathsSteps)
    : { earned: 0, possible: 0 };

  const earned = isEnglish ? coemaTotal : mathsTotals.earned;
  const possible = isEnglish ? COEMA_MAX.total : mathsTotals.possible;
  const grade = calculateWaecGrade(earned, possible);

  const subjectLine =
    script.subject === 'English Language Paper 2'
      ? 'English Paper 2'
      : 'Core Maths Paper 2';

  const scoreLabel = possible > 0 ? `${earned}/${possible}` : 'Pending';
  const gradeBandLabel =
    possible > 0
      ? isAiOnly
        ? `Projected ${grade.grade}`
        : `WAEC ${grade.grade}`
      : 'Reviewing';

  let highlightMetricLabel = isAiOnly ? 'Instant AI Diagnostic' : '90s Examiner Voice Note';
  if (script.coema) {
    highlightMetricLabel = `Mechanical Accuracy: ${script.coema.mechanicalAccuracy}/${COEMA_MAX.mechanicalAccuracy}`;
  } else if (script.mathsSteps && script.mathsSteps.length > 0) {
    const accuracyEarned = script.mathsSteps
      .filter((s) => s.code === 'A1')
      .reduce((sum, s) => sum + s.awarded, 0);
    const accuracyMax = script.mathsSteps
      .filter((s) => s.code === 'A1')
      .reduce((sum, s) => sum + s.maxMarks, 0);
    if (accuracyMax > 0) {
      highlightMetricLabel = `Accuracy (A1): ${accuracyEarned}/${accuracyMax}`;
    } else {
      const methodEarned = script.mathsSteps.reduce((sum, s) => sum + s.awarded, 0);
      highlightMetricLabel = `Method & Step Marks: ${methodEarned}/${mathsTotals.possible}`;
    }
  }

  const headline = `${subjectLine}: ${scoreLabel} — ${gradeBandLabel} | ${highlightMetricLabel}`;

  return {
    subjectLine,
    scoreLabel,
    gradeBandLabel,
    highlightMetricLabel,
    headline,
    isAiOnly,
  };
}

export function buildScoreCardWhatsAppMessage(
  script: StudentScript,
  referralLink: string
): string {
  const card = buildScoreCardData(script);
  return (
    `My RedPen GH ${script.exam} Score Card:\n` +
    `${card.headline}\n\n` +
    `Try 2 free WAEC Paper 2 AI checks (1 English COEMA + 1 Core Maths M1/A1) with my link:\n` +
    `${referralLink}`
  );
}

export function buildScoreCardWhatsAppUrl(
  script: StudentScript,
  referralLink: string
): string {
  return `https://wa.me/?text=${encodeURIComponent(
    buildScoreCardWhatsAppMessage(script, referralLink)
  )}`;
}
