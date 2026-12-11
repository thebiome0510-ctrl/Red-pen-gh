import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPackPurchase,
  calculateCoemaTotal,
  calculateExaminerEarnings,
  calculateMathsTotal,
  calculateWaecGrade,
  formatTimer,
  nextScriptCode,
  parseSlaHours,
  sortQueueBySla,
  validateMomoPhone,
  validateScriptSubmission,
} from './markingLogic';
import type { ExaminerQueueItem, MathsStep } from '../types/redpen';

test('calculateCoemaTotal sums scores and clamps out-of-range values to WAEC limits', () => {
  assert.equal(
    calculateCoemaTotal({ content: 8, organisation: 7, expression: 14, mechanicalAccuracy: 5 }),
    34
  );
  assert.equal(
    calculateCoemaTotal({ content: 15, organisation: -3, expression: 25, mechanicalAccuracy: 12 }),
    40
  );
});

test('calculateMathsTotal sums M1/A1 awarded marks and possible marks accurately', () => {
  const steps: MathsStep[] = [
    {
      id: 's1',
      stepLabel: 'Step 1',
      workingSummary: 'Expand brackets',
      code: 'M1',
      awarded: 1,
      maxMarks: 1,
      note: 'Correct',
    },
    {
      id: 's2',
      stepLabel: 'Step 2',
      workingSummary: 'Factorise quadratic',
      code: 'M1',
      awarded: 2,
      maxMarks: 2,
      note: 'Correct method',
    },
    {
      id: 's3',
      stepLabel: 'Step 3',
      workingSummary: 'Final roots',
      code: 'A1',
      awarded: 0,
      maxMarks: 1,
      note: 'Sign error',
    },
  ];
  assert.deepEqual(calculateMathsTotal(steps), { earned: 3, possible: 4 });
});

test('calculateWaecGrade maps percentages to WAEC grades accurately', () => {
  assert.equal(calculateWaecGrade(38, 50).grade, 'A1');
  assert.equal(calculateWaecGrade(34, 50).grade, 'B3');
  assert.equal(calculateWaecGrade(9, 12).grade, 'A1');
  assert.equal(calculateWaecGrade(25, 50).grade, 'C6');
  assert.equal(calculateWaecGrade(15, 50).grade, 'F9');
});

test('formatTimer formats seconds as MM:SS and caps at 90 seconds', () => {
  assert.equal(formatTimer(0), '00:00');
  assert.equal(formatTimer(64), '01:04');
  assert.equal(formatTimer(90), '01:30');
  assert.equal(formatTimer(140), '01:30');
});

test('calculateExaminerEarnings formats Ghana Cedis earnings string cleanly', () => {
  assert.deepEqual(calculateExaminerEarnings(12, 6), {
    totalGhs: 72,
    label: 'GHS 72 — 12 scripts @ GHS 6',
  });
  assert.deepEqual(calculateExaminerEarnings(13, 6), {
    totalGhs: 78,
    label: 'GHS 78 — 13 scripts @ GHS 6',
  });
});

test('validateMomoPhone validates Ghanaian MTN MoMo and Telecel Cash numbers', () => {
  assert.equal(validateMomoPhone('024 555 0192', 'mtn').valid, true);
  assert.equal(validateMomoPhone('0551234567', 'mtn').valid, true);
  assert.equal(validateMomoPhone('020 444 9812', 'mtn').valid, false);
  assert.equal(validateMomoPhone('020 444 9812', 'telecel').valid, true);
  assert.equal(validateMomoPhone('0509988776', 'telecel').valid, true);
  assert.equal(validateMomoPhone('024 123', 'mtn').valid, false);
});

test('validateScriptSubmission enforces dual credits, subject free caps, question length, and script image', () => {
  assert.equal(
    validateScriptSubmission({
      question: 'Write a letter to your DCE.',
      hasImage: true,
      markingMode: 'human_verified',
      aiCredits: 2,
      humanCredits: 0,
    }).valid,
    false
  );
  assert.equal(
    validateScriptSubmission({
      question: 'Write a letter to your DCE.',
      hasImage: true,
      markingMode: 'ai_only',
      aiCredits: 2,
      humanCredits: 0,
      subject: 'English Language Paper 2',
      freeEnglishDiagnosticUsed: true,
    }).valid,
    false
  );
  assert.equal(
    validateScriptSubmission({
      question: 'Write a letter to your DCE.',
      hasImage: true,
      markingMode: 'ai_only',
      aiCredits: 15,
      humanCredits: 0,
      subject: 'English Language Paper 2',
      freeEnglishDiagnosticUsed: true,
      hasPurchasedAiPack: true,
    }).valid,
    true
  );
  assert.equal(
    validateScriptSubmission({ question: 'Too short', hasImage: true, aiCredits: 2, markingMode: 'ai_only' }).valid,
    false
  );
  assert.equal(
    validateScriptSubmission({
      question: 'Write a formal letter on sanitation.',
      hasImage: false,
      humanCredits: 3,
      markingMode: 'human_verified',
    }).valid,
    false
  );
  assert.equal(
    validateScriptSubmission({
      question: 'Write a formal letter on sanitation.',
      hasImage: true,
      humanCredits: 3,
      markingMode: 'human_verified',
    }).valid,
    true
  );
});

test('applyPackPurchase adds purchased credits and nextScriptCode increments cleanly', () => {
  assert.equal(applyPackPurchase(3, 8), 11);
  assert.equal(applyPackPurchase(3, 1), 4);
  assert.equal(nextScriptCode(['SCRIPT-391', 'SCRIPT-402', 'SCRIPT-409']), 'SCRIPT-410');
});

test('parseSlaHours and sortQueueBySla order queue items by tightest SLA deadline first', () => {
  assert.equal(parseSlaHours('14h left'), 14);
  assert.equal(parseSlaHours('Completed'), 24);

  const items: ExaminerQueueItem[] = [
    {
      id: 'q-21',
      code: 'SCRIPT-409',
      exam: 'WASSCE / NovDec',
      subject: 'English Language Paper 2',
      shortSubject: 'English Essay',
      timeLeft: '21h left',
      question: 'Q',
      annotations: [],
      draftErrorNotes: [],
      draftExaminerSummary: '',
    },
    {
      id: 'q-14',
      code: 'SCRIPT-405',
      exam: 'BECE',
      subject: 'Core Maths Paper 2',
      shortSubject: 'Core Maths Theory',
      timeLeft: '14h left',
      question: 'Q',
      annotations: [],
      draftErrorNotes: [],
      draftExaminerSummary: '',
    },
    {
      id: 'q-18',
      code: 'SCRIPT-402',
      exam: 'WASSCE / NovDec',
      subject: 'English Language Paper 2',
      shortSubject: 'English Essay',
      timeLeft: '18h left',
      question: 'Q',
      annotations: [],
      draftErrorNotes: [],
      draftExaminerSummary: '',
    },
  ];

  const sorted = sortQueueBySla(items);
  assert.deepEqual(
    sorted.map((item) => item.code),
    ['SCRIPT-405', 'SCRIPT-402', 'SCRIPT-409']
  );
});
