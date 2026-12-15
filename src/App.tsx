import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { FREE_AI_DIAGNOSTIC_CREDITS, isAdminEmail } from './config/businessInfo';
import { auth, googleProvider } from './firebaseAuth';
import { AuthGateView } from './features/auth/AuthGateView';
import { SiteFooter } from './components/ui/SiteFooter';
import type { AppRole, UserProfile } from './types/redpen';
import {
  classifyAuthSignInError,
  isInAppBrowser,
  isInsideIframe,
} from './utils/authErrors';
import {
  clearCachedUserProfile,
  hasPersistedStorageAuthSession,
  loadCachedUserProfile,
  markAuthSessionFlag,
  saveCachedUserProfile,
} from './utils/authPersistence';
import { isBrowserOnline, isFirestoreOfflineError } from './utils/offlineState';
import { parsePublicRoute, parseTermsSection } from './utils/publicRoutes';
import { retryDynamicImport } from './utils/retryImport';

const PublicHeader = lazy(() =>
  retryDynamicImport(() => import('./components/ui/PublicHeader')).then((m) => ({
    default: m.PublicHeader,
  }))
);
const AboutPage = lazy(() =>
  retryDynamicImport(() => import('./components/public/AboutPage')).then((m) => ({
    default: m.AboutPage,
  }))
);
const FaqFeedbackPage = lazy(() =>
  retryDynamicImport(() => import('./components/public/FaqFeedbackPage')).then((m) => ({
    default: m.FaqFeedbackPage,
  }))
);
const TermsPoliciesPage = lazy(() =>
  retryDynamicImport(() => import('./components/public/TermsPoliciesPage')).then((m) => ({
    default: m.TermsPoliciesPage,
  }))
);
const AuthenticatedShell = lazy(() =>
  retryDynamicImport(() => import('./features/auth/AuthenticatedShell')).then((m) => ({
    default: m.AuthenticatedShell,
  }))
);
const QuickQuizView = lazy(() =>
  retryDynamicImport(() => import('./features/quiz/QuickQuizView')).then((m) => ({
    default: m.QuickQuizView,
  }))
);

const VIEW_FALLBACK = (
  <div className="min-h-[40vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569]">
    Loading view...
  </div>
);

function buildEmergencyOfflineProfile(user: User): UserProfile {
  const adminAccount = isAdminEmail(user.email);
  const emailLower = (user.email || '').trim().toLowerCase().slice(0, 150);
  const displayName = (
    (user.displayName || '').trim() ||
    emailLower.split('@')[0] ||
    'RedPen Candidate'
  ).slice(0, 100);
  return {
    uid: user.uid,
    email: emailLower,
    displayName,
    role: adminAccount ? 'admin' : 'student',
    examinerStatus: adminAccount ? 'verified' : 'none',
    aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
    humanCredits: 0,
    credits: FREE_AI_DIAGNOSTIC_CREDITS,
    freeEnglishDiagnosticUsed: false,
    freeMathsDiagnosticUsed: false,
    hasPurchasedAiPack: false,
    notifyOnScriptMarked: false,
  };
}

function isHardAuthPermissionRejection(err: unknown, user: User): boolean {
  const raw = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  if (!user.emailVerified && (raw.includes('permission') || raw.includes('verify your email'))) {
    return true;
  }
  return raw.includes('permission-denied') || raw.includes('missing or insufficient permissions');
}

function formatAuthProfileError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    if (parsed && typeof parsed.error === 'string') {
      return `Signed in, but could not load your profile (${parsed.error}).`;
    }
  } catch {
    // Keep plain message
  }
  return raw || 'Signed in, but could not load your profile.';
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [firestorePersistenceMode, setFirestorePersistenceMode] = useState<'indexeddb' | 'memory'>('memory');
  const [initialRole, setInitialRole] = useState<AppRole>('student');
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(() =>
    hasPersistedStorageAuthSession()
  );
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authStatusHint, setAuthStatusHint] = useState<string | null>(null);
  const [canOfferRedirect, setCanOfferRedirect] = useState<boolean>(false);

  const [locationState, setLocationState] = useState<{ pathname: string; hash: string }>(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    hash: typeof window !== 'undefined' ? window.location.hash : '',
  }));

  const unsubProfileRef = useRef<(() => void) | undefined>(undefined);
  const activeUserUidRef = useRef<string | null>(null);
  const signInSlowTimerRef = useRef<number | null>(null);
  const signInSafetyTimerRef = useRef<number | null>(null);
  const bgRetryTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef<boolean>(true);

  // Capture referral query parameter lazily only if ?ref= is present
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search.includes('ref=')) return;
    const rawRef = new URLSearchParams(window.location.search).get('ref');
    if (!rawRef) return;
    void retryDynamicImport(() => import('./utils/referrals'))
      .then(({ normalizeReferralCodeInput }) => {
        try {
          const normalized = normalizeReferralCodeInput(rawRef);
          if (normalized) {
            window.localStorage.setItem('redpen_pending_ref_code', normalized);
          }
        } catch {
          // Ignore storage access restrictions
        }
      })
      .catch(() => {
        // Non-critical referral param parsing can safely be skipped offline
      });
  }, []);

  useEffect(() => {
    const syncLocation = () => {
      setLocationState({
        pathname: window.location.pathname,
        hash: window.location.hash,
      });
    };
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
    };
  }, []);

  const navigatePublic = useCallback((href: string) => {
    if (typeof window === 'undefined') return;
    const [rawPath, rawHash] = href.split('#');
    const nextPathname = rawPath || '/';
    const nextHash = rawHash ? `#${rawHash}` : '';
    const nextUrl = `${nextPathname}${nextHash}`;
    window.history.pushState({}, '', nextUrl);
    setLocationState({ pathname: nextPathname, hash: nextHash });

    window.requestAnimationFrame(() => {
      if (rawHash) {
        const el = document.getElementById(rawHash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, []);

  const clearSignInTimers = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (signInSlowTimerRef.current !== null) {
      window.clearTimeout(signInSlowTimerRef.current);
      signInSlowTimerRef.current = null;
    }
    if (signInSafetyTimerRef.current !== null) {
      window.clearTimeout(signInSafetyTimerRef.current);
      signInSafetyTimerRef.current = null;
    }
    setAuthStatusHint(null);
  }, []);

  const clearBgRetryTimer = useCallback(() => {
    if (typeof window !== 'undefined' && bgRetryTimerRef.current !== null) {
      window.clearTimeout(bgRetryTimerRef.current);
      bgRetryTimerRef.current = null;
    }
  }, []);

  // Ensure initial session check never spins forever on slow IndexedDB or flaky networks
  useEffect(() => {
    if (!isAuthChecking || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      if (isMountedRef.current && !activeUserUidRef.current) {
        setIsAuthChecking(false);
      }
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [isAuthChecking]);

  // Complete any redirect-based sign-in if the user used the redirect fallback
  useEffect(() => {
    let cancelled = false;
    void getRedirectResult(auth).catch((err) => {
      if (cancelled || !isMountedRef.current) return;
      const classified = classifyAuthSignInError(err, {
        isOnline: isBrowserOnline(),
        inAppBrowser: isInAppBrowser(),
        isInIframe: isInsideIframe(),
      });
      if (classified.code !== 'auth/no-auth-event') {
        setAuthError(classified.message);
        setCanOfferRedirect(classified.canOfferRedirect);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadUserProfile = useCallback(async (user: User) => {
    clearBgRetryTimer();

    let pendingRef: string | null = null;
    try {
      pendingRef = window.localStorage.getItem('redpen_pending_ref_code');
    } catch {
      pendingRef = null;
    }

    const resolveRole = (profile: UserProfile): AppRole => {
      if (profile.role === 'admin' && isAdminEmail(user.email)) {
        return 'admin';
      }
      if (profile.role === 'examiner' && profile.examinerStatus === 'verified') {
        return 'examiner';
      }
      return 'student';
    };

    const cachedProfile = loadCachedUserProfile(user.uid);

    const scheduleBackgroundSync = () => {
      if (typeof window === 'undefined') return;
      clearBgRetryTimer();
      const runRetry = () => {
        if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;
        void loadUserProfile(user);
      };
      const onOnline = () => {
        window.removeEventListener('online', onOnline);
        runRetry();
      };
      window.addEventListener('online', onOnline, { once: true });
      bgRetryTimerRef.current = window.setTimeout(() => {
        window.removeEventListener('online', onOnline);
        runRetry();
      }, 8000);
    };

    try {
      const [firebaseMod, serviceMod] = await Promise.all([
        retryDynamicImport(() => import('./firebase')),
        retryDynamicImport(() => import('./services/redpenService')),
      ]);
      if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;

      setFirestorePersistenceMode(firebaseMod.firestorePersistenceMode);

      const applyProfile = (profile: UserProfile, persistCache = true) => {
        if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;
        setInitialRole(resolveRole(profile));
        setUserProfile(profile);
        if (persistCache) {
          saveCachedUserProfile(profile);
        }

        if (!unsubProfileRef.current) {
          unsubProfileRef.current = serviceMod.subscribeUserProfile(
            user.uid,
            user.email,
            (liveProfile) => {
              if (isMountedRef.current && activeUserUidRef.current === user.uid) {
                setInitialRole(resolveRole(liveProfile));
                setUserProfile(liveProfile);
                saveCachedUserProfile(liveProfile);
              }
            }
          );
        }
      };

      const PROFILE_WAIT_TIMEOUT_MS = 3500;
      let timeoutId: number | null = null;
      const profilePromise = serviceMod.ensureUserProfileWithStatus(user, pendingRef);
      const timeoutPromise = new Promise<'__PROFILE_TIMEOUT__'>((resolve) => {
        timeoutId = window.setTimeout(() => resolve('__PROFILE_TIMEOUT__'), PROFILE_WAIT_TIMEOUT_MS);
      });

      const result = await Promise.race([profilePromise, timeoutPromise]);
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;

      if (result === '__PROFILE_TIMEOUT__') {
        const immediateProfile = cachedProfile ?? serviceMod.buildFallbackUserProfile(user, pendingRef);
        applyProfile(immediateProfile, false);
        void profilePromise
          .then(({ profile, synced }) => {
            applyProfile(profile, synced);
            if (!synced) {
              scheduleBackgroundSync();
            }
          })
          .catch((bgErr) => {
            console.warn('Background profile sync retrying after timeout:', bgErr);
            if (!isHardAuthPermissionRejection(bgErr, user)) {
              scheduleBackgroundSync();
            }
          });
      } else {
        applyProfile(result.profile, result.synced);
        if (!result.synced) {
          scheduleBackgroundSync();
        }
      }
    } catch (err) {
      if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;
      if (isHardAuthPermissionRejection(err, user)) {
        setAuthError(formatAuthProfileError(err));
      } else if (isFirestoreOfflineError(err) || !isBrowserOnline() || err instanceof Error) {
        // Never trap an already-authenticated user on the login screen due to flaky network or chunk fetch drops
        const fallbackProfile = cachedProfile ?? buildEmergencyOfflineProfile(user);
        setInitialRole(resolveRole(fallbackProfile));
        setUserProfile(fallbackProfile);
        scheduleBackgroundSync();
      }
    } finally {
      if (isMountedRef.current && activeUserUidRef.current === user.uid) {
        setIsAuthChecking(false);
      }
    }
  }, [clearBgRetryTimer]);

  useEffect(() => {
    isMountedRef.current = true;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfileRef.current) {
        unsubProfileRef.current();
        unsubProfileRef.current = undefined;
      }

      if (!user) {
        activeUserUidRef.current = null;
        clearBgRetryTimer();
        markAuthSessionFlag(false);
        if (!isMountedRef.current) return;
        setFirebaseUser(null);
        setUserProfile(null);
        setInitialRole('student');
        setIsAuthChecking(false);
        return;
      }

      clearSignInTimers();
      activeUserUidRef.current = user.uid;
      markAuthSessionFlag(true);
      if (!isMountedRef.current) return;
      setFirebaseUser(user);
      setAuthError(null);
      setCanOfferRedirect(false);

      await loadUserProfile(user);
    });

    return () => {
      isMountedRef.current = false;
      activeUserUidRef.current = null;
      clearSignInTimers();
      clearBgRetryTimer();
      unsubAuth();
      if (unsubProfileRef.current) {
        unsubProfileRef.current();
        unsubProfileRef.current = undefined;
      }
    };
  }, [clearBgRetryTimer, clearSignInTimers, loadUserProfile]);

  // Load authenticated extra font weights/Kalam asynchronously once signed in
  useEffect(() => {
    if (!firebaseUser || typeof document === 'undefined') return;
    if (document.getElementById('redpen-auth-fonts')) return;
    const link = document.createElement('link');
    link.id = 'redpen-auth-fonts';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@700&family=Kalam:wght@400;700&display=swap';
    document.head.appendChild(link);
  }, [firebaseUser]);

  const handleSignIn = useCallback(async () => {
    clearSignInTimers();
    setAuthError(null);
    setCanOfferRedirect(false);

    // If Google Auth already succeeded (e.g. profile load previously errored), retry profile loading directly
    if (auth.currentUser && firebaseUser && auth.currentUser.uid === firebaseUser.uid && !userProfile) {
      setIsSigningIn(true);
      try {
        await loadUserProfile(auth.currentUser);
      } finally {
        if (isMountedRef.current) {
          setIsSigningIn(false);
        }
      }
      return;
    }

    if (!isBrowserOnline()) {
      setAuthError(
        'You appear to be offline. Turn on mobile data or Wi-Fi and tap Continue with Google to try again.'
      );
      return;
    }

    setIsSigningIn(true);

    try {
      // Keep signInWithPopup 100% synchronous on click so mobile browsers never block the popup,
      // while preloading app chunks in parallel for low-latency entry after sign-in.
      const popupPromise = signInWithPopup(auth, googleProvider);
      void retryDynamicImport(() => import('./firebase')).catch(() => {});
      void retryDynamicImport(() => import('./services/redpenService')).catch(() => {});
      void retryDynamicImport(() => import('./features/auth/AuthenticatedShell')).catch(() => {});

      if (typeof window !== 'undefined') {
        signInSlowTimerRef.current = window.setTimeout(() => {
          if (!isMountedRef.current || auth.currentUser) return;
          setAuthStatusHint(
            'Slow connection detected — please wait a moment and keep the Google window open.'
          );
        }, 10000);

        signInSafetyTimerRef.current = window.setTimeout(() => {
          if (!isMountedRef.current || auth.currentUser) return;
          setIsSigningIn(false);
          setAuthStatusHint(null);
          setAuthError(
            'Google sign-in timed out. Check your mobile data or Wi-Fi, close any stray sign-in window, and tap Continue with Google again.'
          );
          setCanOfferRedirect(!isInsideIframe() && !isInAppBrowser());
        }, 60000);
      }

      await popupPromise;
      markAuthSessionFlag(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      const classified = classifyAuthSignInError(err, {
        isOnline: isBrowserOnline(),
        inAppBrowser: isInAppBrowser(),
        isInIframe: isInsideIframe(),
      });
      setAuthError(classified.message);
      setCanOfferRedirect(classified.canOfferRedirect);
    } finally {
      clearSignInTimers();
      if (isMountedRef.current) {
        setIsSigningIn(false);
      }
    }
  }, [clearSignInTimers, firebaseUser, loadUserProfile, userProfile]);

  const handleSignInWithRedirect = useCallback(async () => {
    clearSignInTimers();
    setAuthError(null);
    setCanOfferRedirect(false);
    setIsSigningIn(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      if (!isMountedRef.current) return;
      const classified = classifyAuthSignInError(err, {
        isOnline: isBrowserOnline(),
        inAppBrowser: isInAppBrowser(),
        isInIframe: isInsideIframe(),
      });
      setAuthError(classified.message);
      setCanOfferRedirect(false);
      setIsSigningIn(false);
    }
  }, [clearSignInTimers]);

  const handleResetSignIn = useCallback(() => {
    clearSignInTimers();
    setIsSigningIn(false);
    setAuthError(null);
  }, [clearSignInTimers]);

  const handleSignOut = useCallback(async () => {
    clearSignInTimers();
    clearBgRetryTimer();
    activeUserUidRef.current = null;

    if (unsubProfileRef.current) {
      unsubProfileRef.current();
      unsubProfileRef.current = undefined;
    }

    try {
      await signOut(auth);
    } finally {
      markAuthSessionFlag(false);
      clearCachedUserProfile();
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem('redpen_pending_ref_code');
          window.sessionStorage.removeItem('redpen_has_auth_session');
        } catch {
          // Ignore storage access restrictions
        }

        if (window.location.pathname !== '/' || window.location.search || window.location.hash) {
          window.history.replaceState({}, '', '/');
          setLocationState({ pathname: '/', hash: '' });
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }

      setFirebaseUser(null);
      setUserProfile(null);
      setInitialRole('student');
      setAuthError(null);
      setCanOfferRedirect(false);
      setIsSigningIn(false);
      setIsAuthChecking(false);
    }
  }, [clearBgRetryTimer, clearSignInTimers]);

  const handleUpdateUserStudyPrefs = useCallback(
    (prefs: { educationLevel: UserProfile['educationLevel']; selectedSubject: string }) => {
      setUserProfile((prev) => {
        if (!prev) return prev;
        const next: UserProfile = {
          ...prev,
          educationLevel: prefs.educationLevel,
          selectedSubject: prefs.selectedSubject,
        };
        saveCachedUserProfile(next);
        return next;
      });
    },
    []
  );

  const publicRoute = parsePublicRoute(locationState.pathname);

  if (publicRoute === 'quick-quiz') {
    return (
      <Suspense fallback={VIEW_FALLBACK}>
        <QuickQuizView
          firebaseUser={firebaseUser}
          userProfile={userProfile}
          onUpdateUserStudyPrefs={handleUpdateUserStudyPrefs}
          onSignIn={() => {
            navigatePublic('/');
            void handleSignIn();
          }}
          onNavigate={navigatePublic}
        />
      </Suspense>
    );
  }

  if (publicRoute) {
    return (
      <div className="min-h-dvh w-full bg-slate-50 text-[#0F172A] overflow-x-hidden flex flex-col">
        <Suspense fallback={VIEW_FALLBACK}>
          <PublicHeader
            activeRoute={publicRoute}
            isAuthenticated={Boolean(firebaseUser)}
            onNavigate={navigatePublic}
          />
          <main className="flex-1 w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-10">
            {publicRoute === 'about' ? (
              <AboutPage
                isAuthenticated={Boolean(firebaseUser)}
                onNavigate={navigatePublic}
              />
            ) : publicRoute === 'faq' ? (
              <FaqFeedbackPage
                defaultName={userProfile?.displayName}
                defaultEmail={userProfile?.email}
                onNavigate={navigatePublic}
              />
            ) : (
              <TermsPoliciesPage
                initialSection={parseTermsSection(locationState.pathname, locationState.hash)}
                onNavigate={navigatePublic}
              />
            )}
          </main>
        </Suspense>
        <SiteFooter onNavigate={navigatePublic} />
      </div>
    );
  }

  if (isAuthChecking) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-dvh w-full bg-slate-50 text-[#0F172A] flex flex-col items-center justify-center p-6"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div
            aria-hidden="true"
            className="w-8 h-8 rounded-full border-3 border-slate-200 border-t-[#B91C1C] animate-spin"
          />
          <p className="text-sm font-semibold text-[#475569]">Checking your session...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !userProfile) {
    return (
      <AuthGateView
        onSignIn={handleSignIn}
        onSignInWithRedirect={handleSignInWithRedirect}
        onResetSignIn={handleResetSignIn}
        onNavigate={navigatePublic}
        isSigningIn={isSigningIn || Boolean(firebaseUser && !userProfile && !authError)}
        authError={authError}
        authStatusHint={authStatusHint}
        canOfferRedirect={canOfferRedirect}
      />
    );
  }

  return (
    <Suspense fallback={VIEW_FALLBACK}>
      <AuthenticatedShell
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        setUserProfile={setUserProfile}
        firestorePersistenceMode={firestorePersistenceMode}
        initialRole={initialRole}
        onNavigatePublic={navigatePublic}
        onSignOut={handleSignOut}
      />
    </Suspense>
  );
}
