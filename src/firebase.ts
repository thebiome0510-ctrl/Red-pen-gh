import {
  CACHE_SIZE_UNLIMITED,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { ADMIN_EMAIL } from './config/businessInfo';
import { auth, firebaseApp, googleProvider } from './firebaseAuth';

export { ADMIN_EMAIL, auth, firebaseApp, googleProvider };

export type FirestorePersistenceMode = 'indexeddb' | 'memory';

function createFirestoreInstance(): {
  db: Firestore;
  persistenceMode: FirestorePersistenceMode;
} {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  try {
    const instance = initializeFirestore(
      firebaseApp,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
          cacheSizeBytes: CACHE_SIZE_UNLIMITED,
        }),
      },
      databaseId
    );
    return { db: instance, persistenceMode: 'indexeddb' };
  } catch {
    // Fallback when IndexedDB is unavailable (e.g. private browsing) or already initialized
    try {
      const instance = initializeFirestore(
        firebaseApp,
        {
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        },
        databaseId
      );
      return { db: instance, persistenceMode: 'memory' };
    } catch {
      return {
        db: getFirestore(firebaseApp, databaseId),
        persistenceMode: 'memory',
      };
    }
  }
}

const firestoreInit = createFirestoreInstance();

export const db = firestoreInit.db;
export const firestorePersistenceMode = firestoreInit.persistenceMode;

// Verify live Firestore connectivity without competing with initial auth profile writes
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline') &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 2500);
} else {
  void testConnection();
}
