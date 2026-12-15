import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JHS_SUBJECTS,
  SHS_NOVDEC_SUBJECTS,
  QUICK_QUIZ_EVENT_NAMES,
  formatCountdown,
  getExamTierForLevel,
  getShortLevelLabel,
  getSubjectsForLevel,
  isValidEducationLevel,
  isValidSubjectForLevel,
  validateGhanaLeadPhone,
} from './quickQuizConfig.ts';
import { parsePublicRoute } from './publicRoutes.ts';

test('Education levels map to exact Ghana WAEC/BECE subject lists', () => {
  assert.equal(isValidEducationLevel('JHS (BECE)'), true);
  assert.equal(isValidEducationLevel('SHS (WASSCE)'), true);
  assert.equal(isValidEducationLevel('Remedial / NovDec (WASSCE Private)'), true);
  assert.equal(isValidEducationLevel('University'), false);

  assert.deepEqual(getSubjectsForLevel('JHS (BECE)'), [
    'Mathematics',
    'English Language',
    'Integrated Science',
    'Social Studies',
    'Computing (ICT)',
    'RME',
  ]);
  assert.equal(JHS_SUBJECTS.length, 6);

  assert.deepEqual(getSubjectsForLevel('SHS (WASSCE)'), [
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
  ]);
  assert.deepEqual(
    getSubjectsForLevel('Remedial / NovDec (WASSCE Private)'),
    SHS_NOVDEC_SUBJECTS
  );
  assert.equal(SHS_NOVDEC_SUBJECTS.length, 10);

  assert.equal(isValidSubjectForLevel('JHS (BECE)', 'Computing (ICT)'), true);
  assert.equal(isValidSubjectForLevel('JHS (BECE)', 'Physics'), false);
  assert.equal(isValidSubjectForLevel('SHS (WASSCE)', 'Elective Maths'), true);
  assert.equal(isValidSubjectForLevel('SHS (WASSCE)', 'RME'), false);
});

test('Exam tiers and short switcher labels match education levels', () => {
  assert.equal(getExamTierForLevel('JHS (BECE)'), 'BECE');
  assert.equal(getExamTierForLevel('SHS (WASSCE)'), 'WASSCE');
  assert.equal(getExamTierForLevel('Remedial / NovDec (WASSCE Private)'), 'WASSCE');

  assert.equal(getShortLevelLabel('JHS (BECE)'), 'JHS');
  assert.equal(getShortLevelLabel('SHS (WASSCE)'), 'SHS');
  assert.equal(getShortLevelLabel('Remedial / NovDec (WASSCE Private)'), 'NovDec');
});

test('validateGhanaLeadPhone accepts valid Ghanaian numbers and rejects invalid ones', () => {
  const mtn = validateGhanaLeadPhone('024 123 4567');
  assert.equal(mtn.valid, true);
  if (mtn.valid) {
    assert.equal(mtn.normalized, '0241234567');
    assert.equal(mtn.formatted, '024 123 4567');
  }

  const intl = validateGhanaLeadPhone('+233 55 987 6543');
  assert.equal(intl.valid, true);
  if (intl.valid) {
    assert.equal(intl.normalized, '0559876543');
    assert.equal(intl.formatted, '055 987 6543');
  }

  const telecel = validateGhanaLeadPhone('0201112222');
  assert.equal(telecel.valid, true);

  assert.equal(validateGhanaLeadPhone('').valid, false);
  assert.equal(validateGhanaLeadPhone('02412').valid, false);
  assert.equal(validateGhanaLeadPhone('0991234567').valid, false);
});

test('formatCountdown formats MM:SS cleanly and clamps below zero', () => {
  assert.equal(formatCountdown(300), '05:00');
  assert.equal(formatCountdown(299), '04:59');
  assert.equal(formatCountdown(59), '00:59');
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(-12), '00:00');
});

test('parsePublicRoute resolves /quick-quiz and /quiz aliases', () => {
  assert.equal(parsePublicRoute('/quick-quiz'), 'quick-quiz');
  assert.equal(parsePublicRoute('/quick-quiz/'), 'quick-quiz');
  assert.equal(parsePublicRoute('/quiz'), 'quick-quiz');
  assert.equal(parsePublicRoute('/'), null);
});

test('Quick Quiz analytics event enum contains all 5 required funnel events', () => {
  assert.deepEqual([...QUICK_QUIZ_EVENT_NAMES], [
    'quick_quiz_setup_completed',
    'quick_quiz_subject_changed',
    'quick_quiz_generated',
    'quick_quiz_hint_viewed',
    'quick_quiz_submitted',
  ]);
});
