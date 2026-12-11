import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AUTH_SESSION_FLAG_KEY,
  hasPersistedFirebaseAuthSession,
  hasPersistedStorageAuthSession,
  markAuthSessionFlag,
} from './authPersistence';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

test('hasPersistedStorageAuthSession returns false in non-browser environment', () => {
  assert.equal(hasPersistedStorageAuthSession(), false);
});

test('markAuthSessionFlag toggles persisted storage detection cleanly', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const localStorage = createMemoryStorage();
  const sessionStorage = createMemoryStorage();

  (globalThis as { window?: unknown }).window = {
    localStorage,
    sessionStorage,
  };

  try {
    assert.equal(hasPersistedStorageAuthSession(), false);
    assert.equal(await hasPersistedFirebaseAuthSession(), false);

    markAuthSessionFlag(true);
    assert.equal(localStorage.getItem(AUTH_SESSION_FLAG_KEY), '1');
    assert.equal(hasPersistedStorageAuthSession(), true);
    assert.equal(await hasPersistedFirebaseAuthSession(), true);

    markAuthSessionFlag(false);
    assert.equal(localStorage.getItem(AUTH_SESSION_FLAG_KEY), null);
    assert.equal(hasPersistedStorageAuthSession(), false);

    sessionStorage.setItem('firebase:authUser:demo-api-key:[DEFAULT]', '{"uid":"u1"}');
    assert.equal(hasPersistedStorageAuthSession(), true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
