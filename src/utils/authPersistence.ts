export const AUTH_SESSION_FLAG_KEY = 'redpen_has_auth_session';

function hasAuthKeyInStorage(storage: Storage | undefined): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(AUTH_SESSION_FLAG_KEY) === '1') {
      return true;
    }
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith('firebase:authUser:')) {
        const val = storage.getItem(key);
        if (val && val !== 'null' && val !== 'undefined') {
          return true;
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function markAuthSessionFlag(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(AUTH_SESSION_FLAG_KEY, '1');
    } else {
      window.localStorage.removeItem(AUTH_SESSION_FLAG_KEY);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

/**
 * Synchronously checks localStorage/sessionStorage for a persisted Firebase Auth session
 * or our lightweight session marker, without loading the Firebase SDK.
 */
export function hasPersistedStorageAuthSession(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    hasAuthKeyInStorage(window.localStorage) ||
    hasAuthKeyInStorage(window.sessionStorage)
  );
}

/**
 * Checks both Web Storage and Firebase's IndexedDB persistence store (`firebaseLocalStorageDb`)
 * without importing `firebase/auth` on the initial public landing page.
 */
export async function hasPersistedFirebaseAuthSession(): Promise<boolean> {
  if (hasPersistedStorageAuthSession()) {
    return true;
  }
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return false;
  }

  try {
    const idb = window.indexedDB;
    if (typeof idb.databases === 'function') {
      const dbs = await idb.databases();
      const hasFirebaseDb = dbs.some((entry) => entry.name === 'firebaseLocalStorageDb');
      if (!hasFirebaseDb) {
        return false;
      }
    }

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (result: boolean) => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };

      try {
        const request = idb.open('firebaseLocalStorageDb');
        request.onupgradeneeded = (event) => {
          // Do not create an empty database if none existed yet
          const tx = (event.target as IDBOpenDBRequest | null)?.transaction;
          try {
            tx?.abort();
          } catch {
            // Ignore abort error
          }
          finish(false);
        };
        request.onerror = () => finish(false);
        request.onsuccess = () => {
          const db = request.result;
          try {
            if (!db.objectStoreNames.contains('firebaseLocalStorage')) {
              db.close();
              finish(false);
              return;
            }
            const tx = db.transaction('firebaseLocalStorage', 'readonly');
            const store = tx.objectStore('firebaseLocalStorage');
            const countReq = store.count();
            countReq.onsuccess = () => {
              const count = typeof countReq.result === 'number' ? countReq.result : 0;
              db.close();
              finish(count > 0);
            };
            countReq.onerror = () => {
              db.close();
              finish(false);
            };
          } catch {
            try {
              db.close();
            } catch {
              // Ignore close error
            }
            finish(false);
          }
        };
      } catch {
        finish(false);
      }
    });
  } catch {
    return false;
  }
}
