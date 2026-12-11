import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReferralLink,
  buildReferralWhatsAppUrl,
  buildScoreCardData,
  buildScoreCardWhatsAppUrl,
  generateReferralCode,
  normalizeReferralCodeInput,
} from './referrals';
import type { StudentScript } from '../types/redpen';

test('generateReferralCode produces deterministic REDPEN-* codes and normalises referral inputs', () => {
  const code = generateReferralCode('Kofi Mensah', 'uid-abc-123');
  assert.match(code, /^REDPEN-KOFI\d{2}$/);
  assert.equal(code, generateReferralCode('Kofi Mensah', 'uid-abc-123'));

  assert.equal(normalizeReferralCodeInput(' redpen-kofi24 '), 'REDPEN-KOFI24');
  assert.equal(normalizeReferralCodeInput('ab'), undefined);
});

test('buildReferralLink and WhatsApp share URL encode student referral query cleanly', () => {
  const link = buildReferralLink('https://redpengh.com/', 'REDPEN-KOFI24');
  assert.equal(link, 'https://redpengh.com/?ref=REDPEN-KOFI24');
  const waUrl = buildReferralWhatsAppUrl('REDPEN-KOFI24', link);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(waUrl).includes('2 free AI checks'));
  assert.ok(decodeURIComponent(waUrl).includes(link));
});

test('buildScoreCardData formats English Paper 2 projected grade and Mechanical Accuracy highlight', () => {
  const aiEnglishScript: StudentScript = {
    id: 'sc-1',
    code: 'SCRIPT-420',
    exam: 'WASSCE / NovDec',
    subject: 'English Language Paper 2',
    shortSubject: 'English Essay',
    markingMode: 'ai_only',
    question: 'Write an article for publication.',
    submittedLabel: 'Just now',
    turnaroundLeft: 'Completed',
    status: 'marked',
    annotations: [],
    coema: { content: 8, organisation: 7, expression: 14, mechanicalAccuracy: 7 },
    errorNotes: [],
    aiDraftGenerated: true,
  };

  const card = buildScoreCardData(aiEnglishScript);
  assert.equal(card.isAiOnly, true);
  assert.equal(card.headline, 'English Paper 2: 36/50 — Projected B2 | Mechanical Accuracy: 7/10');

  const waUrl = buildScoreCardWhatsAppUrl(
    aiEnglishScript,
    'https://redpengh.com/?ref=REDPEN-KOFI24'
  );
  assert.ok(decodeURIComponent(waUrl).includes('Projected B2'));
  assert.ok(decodeURIComponent(waUrl).includes('REDPEN-KOFI24'));
});

test('buildScoreCardData formats Core Maths Human-Verified score card cleanly', () => {
  const mathsScript: StudentScript = {
    id: 'sc-2',
    code: 'SCRIPT-421',
    exam: 'BECE',
    subject: 'Core Maths Paper 2',
    shortSubject: 'Core Maths Theory',
    markingMode: 'human_verified',
    question: 'Solve the simultaneous equations.',
    submittedLabel: 'Marked 1h ago',
    turnaroundLeft: 'Completed',
    status: 'marked',
    annotations: [],
    mathsSteps: [
      {
        id: 'm1',
        stepLabel: 'Step 1',
        workingSummary: 'Eliminate x',
        code: 'M1',
        awarded: 2,
        maxMarks: 2,
        note: 'Good',
      },
      {
        id: 'a1',
        stepLabel: 'Step 2',
        workingSummary: 'Find y and x',
        code: 'A1',
        awarded: 2,
        maxMarks: 2,
        note: 'Exact',
      },
    ],
    errorNotes: [],
    voiceNote: {
      durationSec: 45,
      examinerCode: 'EX-GH-102',
      summaryTranscript: 'Well structured solution.',
    },
    aiDraftGenerated: true,
  };

  const card = buildScoreCardData(mathsScript);
  assert.equal(card.isAiOnly, false);
  assert.equal(card.headline, 'Core Maths Paper 2: 4/4 — WAEC A1 | Accuracy (A1): 2/2');
});

test('buildScoreCardData handles method-only maths steps and pending scripts safely', () => {
  const methodOnlyMaths: StudentScript = {
    id: 'sc-3',
    code: 'SCRIPT-422',
    exam: 'WASSCE / NovDec',
    subject: 'Core Maths Paper 2',
    shortSubject: 'Core Maths Theory',
    markingMode: 'ai_only',
    question: 'Factorise completely.',
    submittedLabel: 'Just now',
    turnaroundLeft: 'Completed',
    status: 'marked',
    annotations: [],
    mathsSteps: [
      {
        id: 'm1',
        stepLabel: 'Step 1',
        workingSummary: 'Group terms',
        code: 'M1',
        awarded: 2,
        maxMarks: 3,
        note: 'Partial method',
      },
    ],
    errorNotes: [],
  };
  const methodCard = buildScoreCardData(methodOnlyMaths);
  assert.equal(methodCard.highlightMetricLabel, 'Method & Step Marks: 2/3');

  const pendingScript: StudentScript = {
    id: 'sc-4',
    code: 'SCRIPT-423',
    exam: 'BECE',
    subject: 'English Language Paper 2',
    shortSubject: 'English Essay',
    markingMode: 'human_verified',
    question: 'Write a letter to your headteacher.',
    submittedLabel: 'Just now',
    turnaroundLeft: '24h left',
    status: 'in_review',
    annotations: [],
    errorNotes: [],
  };
  const pendingCard = buildScoreCardData(pendingScript);
  assert.equal(pendingCard.scoreLabel, 'Pending');
  assert.equal(pendingCard.gradeBandLabel, 'Reviewing');
});
