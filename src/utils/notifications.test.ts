import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  AdminPayoutBatch,
  ExaminerQueueItem,
  PaystackReceipt,
  ReferralRecord,
  StudentScript,
  SupportMessage,
} from '../types/redpen';
import {
  buildPayoutStatusMap,
  buildQueueIdSet,
  buildReferralStatusMap,
  buildScriptStatusMap,
  buildTicketIdSet,
  detectNewQueueItems,
  detectNewSupportTickets,
  detectNewlyMarkedScripts,
  detectPayoutUpdates,
  detectReferralUpdates,
  formatMarkedScriptNotification,
  formatNewQueueScriptNotification,
  formatPayoutNotification,
  formatPaystackSuccessNotification,
  formatReferralNotification,
  formatSupportTicketNotification,
} from './notifications';

function makeScript(overrides: Partial<StudentScript> = {}): StudentScript {
  return {
    id: 'script-401',
    code: 'SCRIPT-401',
    exam: 'WASSCE / NovDec',
    subject: 'English Language Paper 2',
    shortSubject: 'English Essay',
    question: 'Write an article on youth ICT skills in Ghana.',
    submittedLabel: 'Submitted 2h ago',
    turnaroundLeft: '22h left',
    status: 'in_review',
    annotations: [],
    errorNotes: [],
    ...overrides,
  };
}

function makePayout(overrides: Partial<AdminPayoutBatch> = {}): AdminPayoutBatch {
  return {
    id: 'pay-101',
    examinerCode: 'EX-GH-118',
    examinerName: 'Kwame Mensah',
    scriptsCount: 5,
    amountGhs: 30,
    network: 'MTN MoMo',
    momoNumber: '0244123456',
    status: 'pending',
    requestedAt: 'Just now',
    ...overrides,
  };
}

test('detectNewlyMarkedScripts ignores initial load and unchanged statuses', () => {
  const alreadyMarked = makeScript({ id: 's-1', status: 'marked' });
  const pending = makeScript({ id: 's-2', status: 'in_review' });

  // Initial snapshot (previousStatuses === null) must not fire notifications
  assert.deepEqual(detectNewlyMarkedScripts(null, [alreadyMarked, pending]), []);

  // Unchanged statuses on subsequent snapshot must not fire notifications
  const prevMap = buildScriptStatusMap([alreadyMarked, pending]);
  assert.deepEqual(detectNewlyMarkedScripts(prevMap, [alreadyMarked, pending]), []);
});

test('detectNewlyMarkedScripts detects in_review -> marked transitions', () => {
  const s1 = makeScript({ id: 's-1', code: 'SCRIPT-401', status: 'in_review' });
  const s2 = makeScript({ id: 's-2', code: 'SCRIPT-402', status: 'in_review' });
  const s3 = makeScript({ id: 's-3', code: 'SCRIPT-403', status: 'marked' });

  const prevMap = buildScriptStatusMap([s1, s2, s3]);

  const nextScripts: StudentScript[] = [
    { ...s1, status: 'marked' },
    s2,
    s3,
  ];

  const newlyMarked = detectNewlyMarkedScripts(prevMap, nextScripts);
  assert.equal(newlyMarked.length, 1);
  assert.equal(newlyMarked[0].id, 's-1');
  assert.equal(newlyMarked[0].code, 'SCRIPT-401');
});

test('formatMarkedScriptNotification includes COEMA and Maths WAEC score summaries', () => {
  const englishScript = makeScript({
    id: 'eng-1',
    code: 'SCRIPT-410',
    status: 'marked',
    coema: { content: 8, organisation: 7, expression: 15, mechanicalAccuracy: 7 },
  });
  const engPayload = formatMarkedScriptNotification(englishScript);
  assert.equal(engPayload.title, 'SCRIPT-410 Marked — RedPen GH');
  assert.match(engPayload.body, /English Essay \(37\/50 · B2\)/);
  assert.equal(engPayload.tag, 'redpen-marked-eng-1');

  const mathsScript = makeScript({
    id: 'math-1',
    code: 'SCRIPT-411',
    subject: 'Core Maths Paper 2',
    shortSubject: 'Core Maths Theory',
    status: 'marked',
    mathsSteps: [
      {
        id: 'st-1',
        stepLabel: 'Step 1',
        workingSummary: '2x + 3y = 13',
        code: 'M1',
        awarded: 2,
        maxMarks: 2,
        note: 'Correct setup',
      },
      {
        id: 'st-2',
        stepLabel: 'Step 2',
        workingSummary: 'x = 2, y = 3',
        code: 'A1',
        awarded: 1,
        maxMarks: 2,
        note: 'Partial accuracy',
      },
    ],
  });
  const mathsPayload = formatMarkedScriptNotification(mathsScript);
  assert.equal(mathsPayload.title, 'SCRIPT-411 Marked — RedPen GH');
  assert.match(mathsPayload.body, /Core Maths Theory \(3\/4 · A1\)/);
});

test('detectPayoutUpdates ignores initial load and fires on queued batches and pending -> disbursed', () => {
  const p1 = makePayout({ id: 'pay-1', status: 'pending' });
  const p2 = makePayout({ id: 'pay-2', status: 'disbursed' });

  assert.deepEqual(detectPayoutUpdates(null, [p1, p2]), []);

  const prevMap = buildPayoutStatusMap([p1, p2]);
  assert.deepEqual(detectPayoutUpdates(prevMap, [p1, p2]), []);

  const p3 = makePayout({ id: 'pay-3', amountGhs: 48, scriptsCount: 8, status: 'pending' });
  const events = detectPayoutUpdates(prevMap, [{ ...p1, status: 'disbursed' }, p2, p3]);
  assert.equal(events.length, 2);
  assert.equal(events[0].kind, 'sent');
  assert.equal(events[0].batch.id, 'pay-1');
  assert.equal(events[1].kind, 'queued');
  assert.equal(events[1].batch.id, 'pay-3');

  const sentPayload = formatPayoutNotification(events[0]);
  assert.equal(sentPayload.title, 'Payout Sent — GHS 30');
  assert.match(sentPayload.body, /MTN MoMo/);
  assert.match(sentPayload.body, /Kwame Mensah/);

  const queuedPayload = formatPayoutNotification(events[1]);
  assert.equal(queuedPayload.title, 'Payout Queued — GHS 48');
  assert.match(queuedPayload.body, /8 scripts/);
});

test('detectNewQueueItems, detectNewSupportTickets, and detectReferralUpdates detect incremental arrivals', () => {
  const q1: ExaminerQueueItem = {
    id: 'q-1',
    code: 'SCRIPT-501',
    exam: 'WASSCE / NovDec',
    subject: 'English Language Paper 2',
    shortSubject: 'English Essay',
    timeLeft: '23h left',
    question: 'Discuss...',
    annotations: [],
    draftErrorNotes: [],
    draftExaminerSummary: '',
  };
  const q2: ExaminerQueueItem = { ...q1, id: 'q-2', code: 'SCRIPT-502' };

  assert.deepEqual(detectNewQueueItems(null, [q1]), []);
  const prevQ = buildQueueIdSet([q1]);
  const addedQueue = detectNewQueueItems(prevQ, [q1, q2]);
  assert.equal(addedQueue.length, 1);
  assert.equal(formatNewQueueScriptNotification(addedQueue[0]).title, 'New Script Ready — SCRIPT-502');

  const t1: SupportMessage = {
    id: 'sup-1',
    ticketCode: 'SUP-401',
    senderName: 'Ama Serwaa',
    senderEmail: 'ama@example.com',
    topic: 'Payment / MoMo',
    message: 'Checking receipt',
    sentAtLabel: 'Just now',
  };
  const t2: SupportMessage = { ...t1, id: 'sup-2', ticketCode: 'SUP-402', scriptCode: 'SCRIPT-502' };
  assert.deepEqual(detectNewSupportTickets(null, [t1]), []);
  const prevT = buildTicketIdSet([t1]);
  const addedTickets = detectNewSupportTickets(prevT, [t1, t2]);
  assert.equal(addedTickets.length, 1);
  assert.equal(formatSupportTicketNotification(addedTickets[0]).title, 'New Support Ticket — SUP-402');

  const r1: ReferralRecord = {
    id: 'ref-1',
    referrerUid: 'u-1',
    referrerCode: 'AMA-123',
    friendLabel: 'Kofi',
    status: 'invited',
    rewardHumanCredits: 0,
    createdAtLabel: '1h ago',
  };
  assert.deepEqual(detectReferralUpdates(null, [r1]), []);
  const prevR = buildReferralStatusMap([r1]);
  const upgraded = detectReferralUpdates(prevR, [{ ...r1, status: 'pack_bought', rewardHumanCredits: 1 }]);
  assert.equal(upgraded.length, 1);
  assert.equal(formatReferralNotification(upgraded[0]).title, 'Free Human Credit Earned — RedPen GH');
});

test('formatPaystackSuccessNotification summarizes receipt and credits', () => {
  const receipt: PaystackReceipt = {
    reference: 'RP_TEST_999',
    packId: 'exam_pack',
    packName: 'Exam Pack (4 Human-Verified)',
    amountGhs: 65,
    aiCredits: 0,
    humanCredits: 4,
    paidAt: '2026-12-11T00:00:00Z',
    channel: 'mobile_money',
  };
  const payload = formatPaystackSuccessNotification(receipt);
  assert.equal(payload.title, 'Payment Successful — Exam Pack (4 Human-Verified)');
  assert.match(payload.body, /RP_TEST_999 confirmed \(GHS 65\)/);
  assert.match(payload.body, /\+4 Human credits added/);
});
