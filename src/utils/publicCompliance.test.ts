import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_INFO,
  FREE_AI_DIAGNOSTIC_CREDITS,
  REFERRAL_REWARD_PACK_ID,
} from '../config/businessInfo.ts';
import {
  MOMO_PACKS,
  PUBLIC_PRICING_PACKS,
} from '../config/pricingPacks.ts';
import { parsePublicRoute, parseTermsSection } from './publicRoutes.ts';
import { validatePublicFeedbackInput } from './feedbackValidation.ts';

test('parsePublicRoute resolves /about, /faq, /terms and aliases without auth', () => {
  assert.equal(parsePublicRoute('/about'), 'about');
  assert.equal(parsePublicRoute('/about/'), 'about');
  assert.equal(parsePublicRoute('/faq'), 'faq');
  assert.equal(parsePublicRoute('/faqs'), 'faq');
  assert.equal(parsePublicRoute('/terms'), 'terms');
  assert.equal(parsePublicRoute('/privacy'), 'terms');
  assert.equal(parsePublicRoute('/refund-policy'), 'terms');
  assert.equal(parsePublicRoute('/'), null);
  assert.equal(parsePublicRoute('/scripts'), null);
});

test('parseTermsSection resolves anchored and path-based sections accurately', () => {
  assert.equal(parseTermsSection('/terms', ''), 'terms');
  assert.equal(parseTermsSection('/terms', '#refund'), 'refund');
  assert.equal(parseTermsSection('/terms', '#privacy'), 'privacy');
  assert.equal(parseTermsSection('/refund-policy', ''), 'refund');
  assert.equal(parseTermsSection('/privacy', ''), 'privacy');
});

test('Hybrid Packaging packs sync across checkout modal and public pricing', () => {
  assert.equal(FREE_AI_DIAGNOSTIC_CREDITS, 2);
  assert.equal(REFERRAL_REWARD_PACK_ID, 'exam_pack');
  assert.equal(BUSINESS_INFO.creditValidityDays, 120);
  assert.equal(MOMO_PACKS.length, 4);
  assert.equal(PUBLIC_PRICING_PACKS.length, 4);

  const expected = [
    { id: 'ai_practice', priceGhs: 45, aiCredits: 15, humanCredits: 0 },
    { id: 'single', priceGhs: 20, aiCredits: 0, humanCredits: 1 },
    { id: 'exam_pack', priceGhs: 135, aiCredits: 0, humanCredits: 8, badge: 'Most Popular' },
    { id: 'distinction_pass', priceGhs: 260, aiCredits: 10, humanCredits: 16 },
  ] as const;

  for (const spec of expected) {
    const momo = MOMO_PACKS.find((p) => p.id === spec.id);
    const pub = PUBLIC_PRICING_PACKS.find((p) => p.id === spec.id);
    assert.ok(momo, `Missing MOMO_PACKS entry for ${spec.id}`);
    assert.ok(pub, `Missing PUBLIC_PRICING_PACKS entry for ${spec.id}`);
    assert.equal(momo.priceGhs, spec.priceGhs);
    assert.equal(pub.priceGhs, spec.priceGhs);
    assert.equal(momo.aiCredits, spec.aiCredits);
    assert.equal(pub.aiCredits, spec.aiCredits);
    assert.equal(momo.humanCredits, spec.humanCredits);
    assert.equal(pub.humanCredits, spec.humanCredits);
    if ('badge' in spec) {
      assert.equal(momo.badge, spec.badge);
      assert.equal(pub.badge, spec.badge);
    }
  }
});

test('validatePublicFeedbackInput accepts valid feedback and normalizes fields', () => {
  const result = validatePublicFeedbackInput({
    name: '  Kofi Mensah ',
    email: 'KOFI@Example.com ',
    topic: 'Payment/Refund Issue',
    rating: 5,
    message: 'The 90-second voice note helped me fix my concord errors quickly.',
  });
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.value.name, 'Kofi Mensah');
    assert.equal(result.value.email, 'kofi@example.com');
    assert.equal(result.value.topic, 'Payment/Refund Issue');
    assert.equal(result.value.rating, 5);
  }
});

test('validatePublicFeedbackInput rejects invalid emails, topics, ratings, and short messages', () => {
  assert.equal(
    validatePublicFeedbackInput({
      name: 'A',
      email: 'a@b.com',
      topic: 'Feedback',
      rating: 4,
      message: 'Good service overall.',
    }).valid,
    false
  );
  assert.equal(
    validatePublicFeedbackInput({
      name: 'Ama Serwaa',
      email: 'not-an-email',
      topic: 'Feedback',
      rating: 4,
      message: 'Good service overall.',
    }).valid,
    false
  );
  assert.equal(
    validatePublicFeedbackInput({
      name: 'Ama Serwaa',
      email: 'ama@example.com',
      topic: 'Invalid Topic',
      rating: 4,
      message: 'Good service overall.',
    }).valid,
    false
  );
  assert.equal(
    validatePublicFeedbackInput({
      name: 'Ama Serwaa',
      email: 'ama@example.com',
      topic: 'Feedback',
      rating: 6,
      message: 'Good service overall.',
    }).valid,
    false
  );
  assert.equal(
    validatePublicFeedbackInput({
      name: 'Ama Serwaa',
      email: 'ama@example.com',
      topic: 'Other',
      rating: 3,
      message: 'Too short',
    }).valid,
    false
  );
});
