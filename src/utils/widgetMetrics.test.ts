import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScoreBreakdownSummary,
  collectKeyNotesAndTips,
  getScoredScripts,
  hasScriptScoreData,
  parseMarksImpact,
  pickLatestScoredScript,
} from './widgetMetrics';
import type { StudentScript, WeakArea } from '../types/redpen';

const englishMarkedScript: StudentScript = {
  id: 'script-398',
  code: 'SCRIPT-398',
  exam: 'WASSCE / NovDec',
  subject: 'English Language Paper 2',
  shortSubject: 'English Essay',
  question: 'Write a letter to your DCE.',
  submittedLabel: 'Marked Yesterday',
  turnaroundLeft: 'Completed',
  status: 'marked',
  annotations: [],
  coema: {
    content: 8,
    organisation: 7,
    expression: 14,
    mechanicalAccuracy: 5,
  },
  errorNotes: [
    {
      id: 'err-1',
      category: 'Mechanical Accuracy',
      issue: 'Subject-verb concord slip.',
      howToGainMarks: 'Match plural nouns with plural verbs.',
      marksImpact: '+3 marks',
    },
    {
      id: 'err-2',
      category: 'Organisation',
      issue: 'Missing recipient address.',
      howToGainMarks: 'Include both official addresses before salutation.',
      marksImpact: '+2 marks',
    },
  ],
};

const mathsDraftScript: StudentScript = {
  id: 'script-410',
  code: 'SCRIPT-410',
  exam: 'WASSCE / NovDec',
  subject: 'Core Maths Paper 2',
  shortSubject: 'Core Maths Theory',
  question: 'Solve 2x + 3y = 13 and x - y = -1.',
  submittedLabel: 'Just now',
  turnaroundLeft: '24h left',
  status: 'in_review',
  aiDraftGenerated: true,
  annotations: [],
  mathsSteps: [
    {
      id: 'm1',
      stepLabel: 'Step 1: Substitution setup',
      workingSummary: 'x = y - 1',
      code: 'M1',
      awarded: 2,
      maxMarks: 2,
      note: 'Correct isolation of x.',
    },
    {
      id: 'm2',
      stepLabel: 'Step 2: Solve for y',
      workingSummary: '5y = 15 => y = 3',
      code: 'A1',
      awarded: 0,
      maxMarks: 2,
      note: 'Sign slip when expanding 2(y - 1).',
    },
  ],
  errorNotes: [
    {
      id: 'err-m1',
      category: 'Algebraic Expansion',
      issue: 'Dropped negative sign in 2(y - 1).',
      howToGainMarks: 'Multiply every term inside the bracket carefully.',
      marksImpact: '+2 marks',
    },
  ],
};

const ungradedInReviewScript: StudentScript = {
  id: 'script-402',
  code: 'SCRIPT-402',
  exam: 'WASSCE / NovDec',
  subject: 'English Language Paper 2',
  shortSubject: 'English Essay',
  question: 'Write an article on youth employment.',
  submittedLabel: '6h ago',
  turnaroundLeft: '18h left',
  status: 'in_review',
  aiDraftGenerated: false,
  annotations: [],
  errorNotes: [],
};

const sampleWeakAreas: WeakArea[] = [
  {
    id: 'wa-1',
    subject: 'English Language',
    topic: 'English Mechanical Accuracy',
    recentScore: '5 / 10 avg',
    actionTip: 'Proofread concord carefully.',
    priority: 'High',
  },
  {
    id: 'wa-2',
    subject: 'Core Maths',
    topic: 'Quadratic Equations',
    recentScore: '9 / 12 avg',
    actionTip: 'Check sign changes when transposing.',
    priority: 'High',
  },
];

test('hasScriptScoreData and getScoredScripts prioritize marked scripts over AI drafts and exclude plain in_review', () => {
  assert.equal(hasScriptScoreData(ungradedInReviewScript), false);
  assert.equal(hasScriptScoreData(mathsDraftScript), true);
  assert.equal(hasScriptScoreData(englishMarkedScript), true);

  const scored = getScoredScripts([
    ungradedInReviewScript,
    mathsDraftScript,
    englishMarkedScript,
  ]);
  assert.deepEqual(
    scored.map((s) => s.id),
    ['script-398', 'script-410']
  );

  assert.equal(
    pickLatestScoredScript([ungradedInReviewScript, mathsDraftScript])?.id,
    'script-410'
  );
  assert.equal(
    pickLatestScoredScript([englishMarkedScript, mathsDraftScript], 'script-410')?.id,
    'script-410'
  );
  assert.equal(pickLatestScoredScript([ungradedInReviewScript]), null);
});

test('buildScoreBreakdownSummary computes COEMA rows, percentages, grade, and weakest row', () => {
  const summary = buildScoreBreakdownSummary(englishMarkedScript);
  assert.ok(summary);
  assert.equal(summary.mode, 'coema');
  assert.equal(summary.isDraft, false);
  assert.equal(summary.totalEarned, 34);
  assert.equal(summary.totalPossible, 50);
  assert.equal(summary.grade, 'B3');
  assert.equal(summary.rows.length, 4);
  assert.equal(summary.weakestRow?.shortCode, 'MA');
  assert.equal(summary.weakestRow?.status, 'focus');
  assert.equal(summary.rows[0]?.status, 'strong'); // 8/10 = 80%
});

test('buildScoreBreakdownSummary computes Core Maths M1/A1 breakdown and draft flag', () => {
  const summary = buildScoreBreakdownSummary(mathsDraftScript);
  assert.ok(summary);
  assert.equal(summary.mode, 'maths');
  assert.equal(summary.isDraft, true);
  assert.equal(summary.totalEarned, 2);
  assert.equal(summary.totalPossible, 4);
  assert.equal(summary.grade, 'C6');
  assert.equal(summary.weakestRow?.id, 'm2');
  assert.equal(summary.rows[0]?.status, 'strong');
  assert.equal(summary.rows[1]?.status, 'focus');
});

test('collectKeyNotesAndTips aggregates error notes, recoverable marks, and filters cleanly by subject', () => {
  assert.equal(parseMarksImpact('+3 marks'), 3);
  assert.equal(parseMarksImpact('Up to +1.5 marks'), 1.5);
  assert.equal(parseMarksImpact('N/A'), 0);

  const all = collectKeyNotesAndTips(
    [ungradedInReviewScript, mathsDraftScript, englishMarkedScript],
    sampleWeakAreas,
    'all'
  );
  assert.deepEqual(all.counts, { all: 3, english: 2, maths: 1 });
  assert.deepEqual(all.tipCounts, { all: 2, english: 1, maths: 1 });
  assert.equal(all.recoverableMarksTotal, 7);
  assert.equal(all.filteredNotes[0]?.scriptCode, 'SCRIPT-398');

  const mathsOnly = collectKeyNotesAndTips(
    [ungradedInReviewScript, mathsDraftScript, englishMarkedScript],
    sampleWeakAreas,
    'maths'
  );
  assert.equal(mathsOnly.filteredNotes.length, 1);
  assert.equal(mathsOnly.filteredNotes[0]?.scriptCode, 'SCRIPT-410');
  assert.equal(mathsOnly.filteredNotes[0]?.isDraft, true);
  assert.equal(mathsOnly.recoverableMarksTotal, 2);
  assert.equal(mathsOnly.filteredTips.length, 1);
  assert.equal(mathsOnly.filteredTips[0]?.subject, 'Core Maths');
});
