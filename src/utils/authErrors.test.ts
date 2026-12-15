import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyAuthSignInError, isInAppBrowser } from './authErrors';
import { isModuleLoadError, retryDynamicImport } from './retryImport';

test('isInAppBrowser identifies mobile social WebViews accurately', () => {
  assert.equal(isInAppBrowser('Mozilla/5.0 (Linux; Android 13) WhatsApp/2.24.1'), true);
  assert.equal(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Instagram 310.0'), true);
  assert.equal(isInAppBrowser('Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36'), true);
  assert.equal(
    isInAppBrowser(
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36'
    ),
    false
  );
});

test('classifyAuthSignInError surfaces network, popup-blocked, and in-app browser recovery actions', () => {
  const networkErr = classifyAuthSignInError(
    { code: 'auth/network-request-failed', message: 'Firebase: Error (auth/network-request-failed).' },
    { isOnline: true, inAppBrowser: false, isInIframe: false }
  );
  assert.equal(networkErr.code, 'auth/network-request-failed');
  assert.match(networkErr.message, /connection dropped/i);
  assert.equal(networkErr.canOfferRedirect, false);

  const popupStandalone = classifyAuthSignInError(
    { code: 'auth/popup-blocked', message: 'Firebase: Error (auth/popup-blocked).' },
    { isOnline: true, inAppBrowser: false, isInIframe: false }
  );
  assert.equal(popupStandalone.canOfferRedirect, true);
  assert.match(popupStandalone.message, /Sign in with Redirect/i);

  const popupInApp = classifyAuthSignInError(
    { code: 'auth/popup-blocked', message: 'Firebase: Error (auth/popup-blocked).' },
    { isOnline: true, inAppBrowser: true, isInIframe: false }
  );
  assert.equal(popupInApp.canOfferRedirect, false);
  assert.match(popupInApp.message, /Open in Chrome/i);

  const timeoutErr = classifyAuthSignInError(
    { code: 'auth/timeout', message: 'timed out' },
    { isOnline: true, inAppBrowser: false, isInIframe: false }
  );
  assert.equal(timeoutErr.canOfferRedirect, true);
});

test('retryDynamicImport recovers from transient fetch drops and stops after maxAttempts', async () => {
  let attempts = 0;
  const loaded = await retryDynamicImport(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error('Failed to fetch dynamically imported module');
      }
      return { ok: true };
    },
    3,
    1
  );
  assert.deepEqual(loaded, { ok: true });
  assert.equal(attempts, 3);

  await assert.rejects(
    retryDynamicImport(
      async () => {
        throw new Error('Persistent offline failure');
      },
      2,
      1
    ),
    /Persistent offline failure/
  );
});

test('isModuleLoadError recognizes module/chunk download failures across browsers', () => {
  assert.equal(
    isModuleLoadError(new Error('Failed to fetch dynamically imported module: https://app/assets/x.js')),
    true
  );
  assert.equal(isModuleLoadError(new Error('Failed to download module')), true);
  assert.equal(isModuleLoadError(new Error('Importing a module script failed.')), true);
  assert.equal(isModuleLoadError(new Error('error loading dynamically imported module')), true);
  assert.equal(isModuleLoadError(new Error('Unable to preload CSS for /assets/x.css')), true);
  assert.equal(isModuleLoadError(new Error('Missing or insufficient permissions')), false);
});
