import type { EducationLevel, QuickQuizEventName } from './quickQuizConfig';

export interface QuickQuizEventPayload {
  educationLevel?: EducationLevel;
  selectedSubject?: string;
  previousSubject?: string;
  topic?: string;
  marks?: number;
  isAuthenticated?: boolean;
  elapsedSeconds?: number;
  hasLeadPhone?: boolean;
}

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

let cachedAnalyticsMod: Promise<{
  analytics: unknown;
  logEvent: (analyticsInstance: unknown, eventName: string, params?: Record<string, unknown>) => void;
} | null> | null = null;

async function getOptionalFirebaseAnalytics() {
  if (typeof window === 'undefined') return null;
  if (!cachedAnalyticsMod) {
    cachedAnalyticsMod = (async () => {
      try {
        const [{ firebaseApp }, analyticsMod] = await Promise.all([
          import('../firebaseAuth'),
          import('firebase/analytics'),
        ]);
        const measurementId = (firebaseApp.options as { measurementId?: string }).measurementId;
        if (!measurementId) return null;
        const supported = await analyticsMod.isSupported();
        if (!supported) return null;
        return {
          analytics: analyticsMod.getAnalytics(firebaseApp),
          logEvent: analyticsMod.logEvent as unknown as (
            analyticsInstance: unknown,
            eventName: string,
            params?: Record<string, unknown>
          ) => void,
        };
      } catch {
        return null;
      }
    })();
  }
  return cachedAnalyticsMod;
}

/**
 * Logs Quick Quiz funnel events across:
 * 1. Firebase Analytics (when measurementId is configured & supported)
 * 2. Microsoft Clarity / gtag (when loaded in browser)
 * 3. Server-side /api/quick-quiz/events endpoint (non-blocking keepalive)
 */
export function logQuickQuizEvent(
  eventName: QuickQuizEventName,
  payload: QuickQuizEventPayload = {}
): void {
  if (typeof window === 'undefined') return;

  const cleanPayload: Record<string, string | number | boolean> = {};
  if (payload.educationLevel) cleanPayload.education_level = payload.educationLevel;
  if (payload.selectedSubject) cleanPayload.selected_subject = payload.selectedSubject;
  if (payload.previousSubject) cleanPayload.previous_subject = payload.previousSubject;
  if (payload.topic) cleanPayload.topic = payload.topic.slice(0, 120);
  if (typeof payload.marks === 'number' && Number.isFinite(payload.marks)) {
    cleanPayload.marks = Math.round(payload.marks);
  }
  if (typeof payload.isAuthenticated === 'boolean') {
    cleanPayload.is_authenticated = payload.isAuthenticated;
  }
  if (typeof payload.elapsedSeconds === 'number' && Number.isFinite(payload.elapsedSeconds)) {
    cleanPayload.elapsed_seconds = Math.max(0, Math.round(payload.elapsedSeconds));
  }
  if (typeof payload.hasLeadPhone === 'boolean') {
    cleanPayload.has_lead_phone = payload.hasLeadPhone;
  }

  try {
    if (typeof window.clarity === 'function') {
      window.clarity('event', eventName);
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, cleanPayload);
    }
  } catch {
    // Never let analytics interfere with quiz UX
  }

  void getOptionalFirebaseAnalytics().then((ready) => {
    if (!ready) return;
    try {
      ready.logEvent(ready.analytics, eventName, cleanPayload);
    } catch {
      // Ignore analytics errors
    }
  });

  try {
    void fetch('/api/quick-quiz/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        eventName,
        ...cleanPayload,
      }),
    }).catch(() => {
      // Non-blocking telemetry
    });
  } catch {
    // Ignore fetch errors offline
  }
}
