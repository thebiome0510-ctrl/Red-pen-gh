import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { isAdminEmail } from './config/businessInfo';
import { auth, googleProvider } from './firebaseAuth';
import { AuthGateView } from './features/auth/AuthGateView';
import { SiteFooter } from './components/ui/SiteFooter';
import type { AppRole, UserProfile } from './types/redpen';
import {
  hasPersistedStorageAuthSession,
  markAuthSessionFlag,
} from './utils/authPersistence';
import { parsePublicRoute, parseTermsSection } from './utils/publicRoutes';

const PublicHeader = lazy(() =>
  import('./components/ui/PublicHeader').then((m) => ({ default: m.PublicHeader }))
);
const AboutPage = lazy(() =>
  import('./components/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const FaqFeedbackPage = lazy(() =>
  import('./components/public/FaqFeedbackPage').then((m) => ({ default: m.FaqFeedbackPage }))
);
const TermsPoliciesPage = lazy(() =>
  import('./components/public/TermsPoliciesPage').then((m) => ({ default: m.TermsPoliciesPage }))
);
const AuthenticatedShell = lazy(() =>
  import('./features/auth/AuthenticatedShell').then((m) => ({ default: m.AuthenticatedShell }))
);

const VIEW_FALLBACK = (
  <div className="min-h-[40vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569]">
    Loading view...
  </div>
);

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

  const [locationState, setLocationState] = useState<{ pathname: string; hash: string }>(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    hash: typeof window !== 'undefined' ? window.location.hash : '',
  }));

  const unsubProfileRef = useRef<(() => void) | undefined>(undefined);
  const activeUserUidRef = useRef<string | null>(null);
  const signInSafetyTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef<boolean>(true);

  // Capture referral query parameter lazily only if ?ref= is present
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.search.includes('ref=')) return;
    const rawRef = new URLSearchParams(window.location.search).get('ref');
    if (!rawRef) return;
    void import('./utils/referrals').then(({ normalizeReferralCodeInput }) => {
      try {
        const normalized = normalizeReferralCodeInput(rawRef);
        if (normalized) {
          window.localStorage.setItem('redpen_pending_ref_code', normalized);
        }
      } catch {
        // Ignore storage access restrictions
      }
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

  const clearSignInSafetyTimer = useCallback(() => {
    if (signInSafetyTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(signInSafetyTimerRef.current);
      signInSafetyTimerRef.current = null;
    }
  }, []);

  const loadUserProfile = useCallback(async (user: User) => {
    try {
      // Load Firestore & service layer (often already preloaded while Google popup was open)
      const [firebaseMod, serviceMod] = await Promise.all([
        import('./firebase'),
        import('./services/redpenService'),
      ]);
      if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;

      setFirestorePersistenceMode(firebaseMod.firestorePersistenceMode);

      let pendingRef: string | null = null;
      try {
        pendingRef = window.localStorage.getItem('redpen_pending_ref_code');
      } catch {
        pendingRef = null;
      }

      const applyProfile = (profile: UserProfile) => {
        if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;
        if (profile.role === 'admin' && isAdminEmail(user.email)) {
          setInitialRole('admin');
        } else if (profile.role === 'examiner' && profile.examinerStatus === 'verified') {
          setInitialRole('examiner');
        } else {
          setInitialRole('student');
        }
        setUserProfile(profile);

        if (!unsubProfileRef.current) {
          unsubProfileRef.current = serviceMod.subscribeUserProfile(
            user.uid,
            user.email,
            (liveProfile) => {
              if (isMountedRef.current && activeUserUidRef.current === user.uid) {
                setUserProfile(liveProfile);
              }
            }
          );
        }
      };

      const PROFILE_WAIT_TIMEOUT_MS = 4500;
      let timeoutId: number | null = null;
      const profilePromise = serviceMod.ensureUserProfile(user, pendingRef);
      const timeoutPromise = new Promise<'__PROFILE_TIMEOUT__'>((resolve) => {
        timeoutId = window.setTimeout(() => resolve('__PROFILE_TIMEOUT__'), PROFILE_WAIT_TIMEOUT_MS);
      });

      const result = await Promise.race([profilePromise, timeoutPromise]);
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;

      if (result === '__PROFILE_TIMEOUT__') {
        // Let the signed-in user into the app immediately instead of stalling on a slow Firestore cold-start,
        // while continuing to finish profile creation/sync in the background.
        const fallbackProfile = serviceMod.buildFallbackUserProfile(user, pendingRef);
        applyProfile(fallbackProfile);
        void profilePromise
          .then((resolvedProfile) => {
            applyProfile(resolvedProfile);
          })
          .catch((bgErr) => {
            console.warn('Background profile sync failed after timeout:', bgErr);
          });
      } else {
        applyProfile(result);
      }
    } catch (err) {
      if (!isMountedRef.current || activeUserUidRef.current !== user.uid) return;
      setAuthError(formatAuthProfileError(err));
    } finally {
      if (isMountedRef.current && activeUserUidRef.current === user.uid) {
        setIsAuthChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubProfileRef.current) {
        unsubProfileRef.current();
        unsubProfileRef.current = undefined;
      }

      if (!user) {
        activeUserUidRef.current = null;
        markAuthSessionFlag(false);
        if (!isMountedRef.current) return;
        setFirebaseUser(null);
        setUserProfile(null);
        setInitialRole('student');
        setIsAuthChecking(false);
        return;
      }

      clearSignInSafetyTimer();
      activeUserUidRef.current = user.uid;
      markAuthSessionFlag(true);
      if (!isMountedRef.current) return;
      setFirebaseUser(user);
      setAuthError(null);

      await loadUserProfile(user);
    });

    return () => {
      isMountedRef.current = false;
      activeUserUidRef.current = null;
      clearSignInSafetyTimer();
      unsubAuth();
      if (unsubProfileRef.current) {
        unsubProfileRef.current();
        unsubProfileRef.current = undefined;
      }
    };
  }, [clearSignInSafetyTimer, loadUserProfile]);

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
    clearSignInSafetyTimer();
    setAuthError(null);
    setIsSigningIn(true);

    // If Google Auth already succeeded (e.g. profile load previously errored), retry profile loading
    // directly instead of reopening a popup that wouldn't re-trigger onAuthStateChanged.
    if (auth.currentUser && firebaseUser && auth.currentUser.uid === firebaseUser.uid && !userProfile) {
      try {
        await loadUserProfile(auth.currentUser);
      } finally {
        if (isMountedRef.current) {
          setIsSigningIn(false);
        }
      }
      return;
    }

    try {
      // Keep signInWithPopup 100% synchronous on click so browsers never block the popup,
      // while preloading Firestore & service modules in the background during account selection.
      const popupPromise = signInWithPopup(auth, googleProvider);
      void import('./firebase');
      void import('./services/redpenService');

      if (typeof window !== 'undefined') {
        signInSafetyTimerRef.current = window.setTimeout(() => {
          if (!isMountedRef.current || auth.currentUser) return;
          setIsSigningIn(false);
          setAuthError(
            'Google sign-in is taking longer than expected. If the sign-in window closed or was blocked, tap Continue with Google again.'
          );
        }, 18000);
      }

      await popupPromise;
      markAuthSessionFlag(true);
    } catch (err) {
      if (!isMountedRef.current) return;
      const rawMessage = err instanceof Error ? err.message : '';
      const msg = rawMessage.includes('popup-closed-by-user')
        ? 'Sign-in window was closed before completing.'
        : rawMessage.includes('popup-blocked')
          ? 'Your browser blocked the Google sign-in popup. Please allow popups for this site and tap Continue with Google again.'
          : rawMessage.includes('cancelled-popup-request')
            ? 'Sign-in was interrupted by another sign-in request. Please try again.'
            : rawMessage.includes('unauthorized-domain')
              ? 'This domain is not yet authorised for Google Sign-In in Firebase Authentication settings.'
              : rawMessage || 'Unable to sign in with Google. Please try again.';
      setAuthError(msg);
    } finally {
      clearSignInSafetyTimer();
      if (isMountedRef.current) {
        setIsSigningIn(false);
      }
    }
  }, [clearSignInSafetyTimer, firebaseUser, loadUserProfile, userProfile]);

  const handleSignOut = useCallback(async () => {
    clearSignInSafetyTimer();
    activeUserUidRef.current = null;

    if (unsubProfileRef.current) {
      unsubProfileRef.current();
      unsubProfileRef.current = undefined;
    }

    try {
      await signOut(auth);
    } finally {
      markAuthSessionFlag(false);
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
      setIsSigningIn(false);
      setIsAuthChecking(false);
    }
  }, [clearSignInSafetyTimer]);

  const publicRoute = parsePublicRoute(locationState.pathname);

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
        onNavigate={navigatePublic}
        isSigningIn={isSigningIn || Boolean(firebaseUser && !userProfile && !authError)}
        authError={authError}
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
