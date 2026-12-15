export interface OfflineBannerState {
  isOnline: boolean;
  scriptsFromCache: boolean;
  cachedMarkedCount: number;
}

export interface OfflineBannerContent {
  headline: string;
  detail: string;
}

/**
 * Returns true when a Firestore error represents an offline / transient network
 * condition rather than a security-rules permission denial.
 */
export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    if (typeof error === 'string') {
      const lower = error.toLowerCase();
      if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
        return false;
      }
      return (
        lower.includes('client is offline') ||
        lower.includes('unavailable') ||
        lower.includes('deadline-exceeded') ||
        lower.includes('failed to fetch') ||
        lower.includes('timed out')
      );
    }
    return false;
  }

  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '').toLowerCase() : '';
  const message =
    'message' in error ? String((error as { message?: unknown }).message ?? '').toLowerCase() : '';

  if (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    message.includes('missing or insufficient permissions')
  ) {
    return false;
  }

  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    message.includes('client is offline') ||
    message.includes('could not reach cloud firestore backend') ||
    message.includes("backend didn't respond") ||
    message.includes('network error') ||
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('load failed') ||
    message.includes('networkerror') ||
    message.includes('timed out') ||
    message.includes('timeout') ||
    message.includes('transport errored') ||
    message.includes('failed to get document because the client is offline')
  );
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Returns calm, student-friendly offline banner copy ONLY when the browser is
 * offline. Returns null whenever online so the UI stays clean with zero clutter.
 */
export function getOfflineBannerCopy(state: OfflineBannerState): OfflineBannerContent | null {
  if (state.isOnline) {
    return null;
  }

  if (state.cachedMarkedCount > 0) {
    const label =
      state.cachedMarkedCount === 1
        ? '1 cached marked script'
        : `${state.cachedMarkedCount} cached marked scripts`;
    return {
      headline: `Offline mode · Viewing ${label}`,
      detail:
        'Your marked scripts, WAEC rubrics, and saved voice notes remain readable offline. Reconnect to submit new scripts or sync updates.',
    };
  }

  return {
    headline: 'Offline mode · Limited connection',
    detail:
      'Previously opened scripts stay cached on this device. Reconnect to load new marked scripts or submit a Paper 2 sheet.',
  };
}
