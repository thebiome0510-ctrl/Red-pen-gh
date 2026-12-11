import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_MULTI_PAGE_ITEM_CHARS,
  MAX_SCRIPT_PAGES,
  MAX_TOTAL_IMAGES_CHARS,
  computeCompressionSavingsPct,
  computeScaledDimensions,
  formatByteSize,
  getCompressionTargetForPageCount,
  normalizeScriptImageUrls,
  reorderPages,
} from './compressionBudget.ts';

test('getCompressionTargetForPageCount keeps combined multi-page budget safely under Firestore cap', () => {
  for (let count = 1; count <= MAX_SCRIPT_PAGES; count += 1) {
    const target = getCompressionTargetForPageCount(count);
    assert.ok(target.maxDataUrlChars * count <= MAX_TOTAL_IMAGES_CHARS);
    if (count > 1) {
      assert.ok(target.maxDataUrlChars <= MAX_MULTI_PAGE_ITEM_CHARS);
    }
  }
});

test('computeScaledDimensions preserves aspect ratio and never upscales smaller images', () => {
  assert.deepEqual(computeScaledDimensions(800, 600, 1200), { width: 800, height: 600 });
  assert.deepEqual(computeScaledDimensions(2400, 1800, 1200), { width: 1200, height: 900 });
  assert.deepEqual(computeScaledDimensions(3000, 4000, 900), { width: 900, height: 1200 });
});

test('normalizeScriptImageUrls supports legacy single URL, multi-page arrays, and clamps to max pages', () => {
  assert.deepEqual(normalizeScriptImageUrls(undefined, 'data:image/jpeg;base64,AAA'), [
    'data:image/jpeg;base64,AAA',
  ]);
  assert.deepEqual(
    normalizeScriptImageUrls(
      ['p1', 'p2', 'p2', 'p3', 'p4', 'p5'],
      'legacy-ignored-when-array-present'
    ),
    ['p1', 'p2', 'p3', 'p4']
  );
  assert.deepEqual(normalizeScriptImageUrls([], undefined), []);
});

test('reorderPages moves pages immutably and handles out-of-range indices safely', () => {
  const original = ['page-1', 'page-2', 'page-3'];
  assert.deepEqual(reorderPages(original, 0, 2), ['page-2', 'page-3', 'page-1']);
  assert.deepEqual(reorderPages(original, 2, 1), ['page-1', 'page-3', 'page-2']);
  assert.deepEqual(reorderPages(original, -1, 1), ['page-1', 'page-2', 'page-3']);
  assert.deepEqual(original, ['page-1', 'page-2', 'page-3']);
});

test('formatByteSize and computeCompressionSavingsPct format clean student metrics', () => {
  assert.equal(formatByteSize(512), '512 B');
  assert.equal(formatByteSize(145 * 1024), '145 KB');
  assert.equal(formatByteSize(2.4 * 1024 * 1024), '2.4 MB');
  assert.equal(computeCompressionSavingsPct(1_000_000, 150_000), 85);
  assert.equal(computeCompressionSavingsPct(100_000, 120_000), 0);
});
