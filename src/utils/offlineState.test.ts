import test from 'node:test';
import assert from 'node:assert/strict';
import { getOfflineBannerCopy, isFirestoreOfflineError } from './offlineState';

test('isFirestoreOfflineError distinguishes offline errors from permission denials', () => {
  assert.equal(isFirestoreOfflineError({ code: 'unavailable', message: 'Backend unreachable' }), true);
  assert.equal(isFirestoreOfflineError({ code: 'deadline-exceeded', message: 'Request timed out' }), true);
  assert.equal(isFirestoreOfflineError({ code: 'aborted', message: 'Transaction aborted' }), true);
  assert.equal(isFirestoreOfflineError(new Error('Failed to fetch')), true);
  assert.equal(
    isFirestoreOfflineError(new Error('Failed to get document because the client is offline.')),
    true
  );
  assert.equal(
    isFirestoreOfflineError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }),
    false
  );
  assert.equal(
    isFirestoreOfflineError({ code: 'unauthenticated', message: 'User not authenticated' }),
    false
  );
  assert.equal(
    isFirestoreOfflineError(new Error('Missing or insufficient permissions.')),
    false
  );
});

test('getOfflineBannerCopy stays hidden when online and surfaces cached count when offline', () => {
  assert.equal(
    getOfflineBannerCopy({ isOnline: true, scriptsFromCache: false, cachedMarkedCount: 3 }),
    null
  );
  assert.equal(
    getOfflineBannerCopy({ isOnline: true, scriptsFromCache: true, cachedMarkedCount: 2 }),
    null
  );

  const withCached = getOfflineBannerCopy({
    isOnline: false,
    scriptsFromCache: true,
    cachedMarkedCount: 2,
  });
  assert.ok(withCached);
  assert.equal(withCached.headline, 'Offline mode · Viewing 2 cached marked scripts');

  const singleCached = getOfflineBannerCopy({
    isOnline: false,
    scriptsFromCache: true,
    cachedMarkedCount: 1,
  });
  assert.ok(singleCached);
  assert.equal(singleCached.headline, 'Offline mode · Viewing 1 cached marked script');

  const noneCached = getOfflineBannerCopy({
    isOnline: false,
    scriptsFromCache: true,
    cachedMarkedCount: 0,
  });
  assert.ok(noneCached);
  assert.equal(noneCached.headline, 'Offline mode · Limited connection');
});
