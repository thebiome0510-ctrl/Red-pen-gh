import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExaminerQueueItem } from '../types/redpen';
import {
  buildScriptImageRef,
  buildTrainingLogRecord,
  computeTrainingLogStats,
  formatSignedDelta,
  formatTrainingLogsJsonl,
  sanitizeTrainingText,
} from './trainingLogs';

const SAMPLE_ENGLISH_ITEM: ExaminerQueueItem = {
  id: 'script-402',
  code: 'SCRIPT-402',
  studentUid: 'student-secret-uid-123',
  exam: 'WASSCE / NovDec',
  subject: 'English Language Paper 2',
  shortSubject: 'English Essay',
  timeLeft: '18h left',
  question:
    'Write an article for publication discussing digital skills. Contact kofi.mensah@gmail.com or 0241234567.',
  uploadedImageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD',
  sheetContent: {
    lines: [
      'Student Name: Kwame Boateng',
      'Digital marketing enables youth to earn remotely.',
    ],
  },
  annotations: [
    {
      id: 'ann-1',
      lineIndex: 1,
      highlightText: 'marketing enables',
      marginTag: 'MA -½',
      type: 'error',
      comment: 'Concord error.',
    },
  ],
  draftCoema: {
    content: 8,
    organisation: 8,
    expression: 14,
    mechanicalAccuracy: 6,
  },
  draftErrorNotes: [
    {
      id: 'err-1',
      category: 'Concord',
      issue: 'Verb agreement mismatch.',
      howToGainMarks: 'Match plural subject with plural verb.',
      marksImpact: '+1 mark',
    },
  ],
  draftExaminerSummary: 'Solid essay with minor concord slips.',
  aiDraftGenerated: true,
};

test('sanitizeTrainingText strips emails, Ghana phone numbers, and candidate name labels', () => {
  const cleaned = sanitizeTrainingText(
    'Student Name: Ama Serwaa\nEmail: ama@example.com\nCall +233 24 555 8899 or 0541234567 for details.'
  );
  assert.ok(!cleaned.includes('Ama Serwaa'));
  assert.ok(!cleaned.includes('ama@example.com'));
  assert.ok(!cleaned.includes('0541234567'));
  assert.ok(!cleaned.includes('555 8899'));
  assert.ok(cleaned.includes('[REDACTED]'));
  assert.ok(cleaned.includes('[EMAIL]'));
  assert.ok(cleaned.includes('[PHONE]'));
});

test('buildScriptImageRef creates anonymized non-base64 page pointers', () => {
  assert.equal(
    buildScriptImageRef({
      code: 'SCRIPT-405',
      uploadedImageUrls: ['data:image/jpeg;base64,abc', 'data:image/jpeg;base64,def'],
    }),
    'script://SCRIPT-405/pages/2'
  );
  assert.equal(
    buildScriptImageRef({ code: 'SCRIPT-402' }),
    'script://SCRIPT-402/text-sheet'
  );
});

test('buildTrainingLogRecord computes exact score_delta, was_edited, and strips PII', () => {
  const record = buildTrainingLogRecord({
    item: SAMPLE_ENGLISH_ITEM,
    examinerUid: 'ex-uid-1',
    examinerCode: 'EX-GH-118',
    humanFinal: {
      transcription: [
        'Student Name: Kwame Boateng',
        'Digital marketing enable youth to earn remotely.',
      ],
      coema: {
        content: 7,
        organisation: 8,
        expression: 13,
        mechanicalAccuracy: 5,
      },
      annotations: SAMPLE_ENGLISH_ITEM.annotations,
      errorNotes: SAMPLE_ENGLISH_ITEM.draftErrorNotes,
      examinerSummary: 'Adjusted Content and Expression after checking argument depth.',
    },
    now: new Date('2026-12-01T10:00:00.000Z'),
  });

  assert.equal(record.ai_draft.totalScore, 36);
  assert.equal(record.human_final.totalScore, 33);
  assert.equal(record.score_delta, -3);
  assert.equal(record.was_edited, true);
  assert.equal(record.script_image_ref, 'script://SCRIPT-402/pages/1');
  assert.ok(!JSON.stringify(record).includes('kofi.mensah@gmail.com'));
  assert.ok(!JSON.stringify(record).includes('0241234567'));
  assert.ok(!JSON.stringify(record).includes('Kwame Boateng'));
  assert.ok(!JSON.stringify(record).includes('data:image/jpeg'));
  assert.ok(!JSON.stringify(record).includes('student-secret-uid-123'));
});

test('buildTrainingLogRecord marks was_edited false when AI draft is approved unchanged', () => {
  const record = buildTrainingLogRecord({
    item: SAMPLE_ENGLISH_ITEM,
    examinerCode: 'EX-GH-118',
    humanFinal: {
      transcription: SAMPLE_ENGLISH_ITEM.sheetContent?.lines,
      coema: SAMPLE_ENGLISH_ITEM.draftCoema,
      annotations: SAMPLE_ENGLISH_ITEM.annotations,
      errorNotes: SAMPLE_ENGLISH_ITEM.draftErrorNotes,
      examinerSummary: SAMPLE_ENGLISH_ITEM.draftExaminerSummary,
    },
  });

  assert.equal(record.score_delta, 0);
  assert.equal(record.was_edited, false);
});

test('computeTrainingLogStats and formatTrainingLogsJsonl produce accurate aggregates and valid JSONL', () => {
  const edited = buildTrainingLogRecord({
    item: SAMPLE_ENGLISH_ITEM,
    examinerCode: 'EX-GH-118',
    humanFinal: {
      coema: { content: 7, organisation: 8, expression: 13, mechanicalAccuracy: 5 },
      annotations: SAMPLE_ENGLISH_ITEM.annotations,
      errorNotes: SAMPLE_ENGLISH_ITEM.draftErrorNotes,
      examinerSummary: 'Adjusted marks.',
    },
  });
  const unedited = buildTrainingLogRecord({
    item: SAMPLE_ENGLISH_ITEM,
    examinerCode: 'EX-GH-118',
    humanFinal: {
      coema: SAMPLE_ENGLISH_ITEM.draftCoema,
      annotations: SAMPLE_ENGLISH_ITEM.annotations,
      errorNotes: SAMPLE_ENGLISH_ITEM.draftErrorNotes,
      examinerSummary: SAMPLE_ENGLISH_ITEM.draftExaminerSummary,
    },
  });

  const stats = computeTrainingLogStats([edited, unedited]);
  assert.equal(stats.totalCount, 2);
  assert.equal(stats.editedCount, 1);
  assert.equal(stats.avgSignedDelta, -1.5);
  assert.equal(stats.avgAbsDelta, 1.5);
  assert.equal(formatSignedDelta(stats.avgSignedDelta), '-1.5');
  assert.equal(formatSignedDelta(2), '+2');

  const jsonl = formatTrainingLogsJsonl([edited, unedited]);
  const lines = jsonl.split('\n');
  assert.equal(lines.length, 2);
  const firstParsed = JSON.parse(lines[0]) as {
    score_delta: number;
    was_edited: boolean;
    contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  };
  assert.equal(firstParsed.score_delta, -3);
  assert.equal(firstParsed.was_edited, true);
  assert.equal(firstParsed.contents[0].role, 'user');
  assert.equal(firstParsed.contents[1].role, 'model');
  const modelTarget = JSON.parse(firstParsed.contents[1].parts[0].text) as { totalScore: number };
  assert.equal(modelTarget.totalScore, 33);
});
