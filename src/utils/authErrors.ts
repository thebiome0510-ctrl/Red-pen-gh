export interface AuthErrorClassification {
  code: string;
  message: string;
  canOfferRedirect: boolean;
}

const IN_APP_BROWSER_PATTERN =
  /FBAN|FBAV|Instagram|WhatsApp|BytedanceWebview|musical_ly|TikTok|Line\/|MicroMessenger|Snapchat|; wv\)/i;

export function isInAppBrowser(userAgent?: string): boolean {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return IN_APP_BROWSER_PATTERN.test(ua);
}

export function isInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function extractFirebaseAuthCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const raw = String((err as { code?: unknown }).code ?? '').trim();
    if (raw) return raw;
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  if (match) return match[1].toLowerCase();
  if (msg.toLowerCase().includes('network')) return 'auth/network-request-failed';
  if (msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('timed out')) {
    return 'auth/timeout';
  }
  return 'auth/unknown';
}

export function classifyAuthSignInError(
  err: unknown,
  ctx: {
    isOnline: boolean;
    inAppBrowser: boolean;
    isInIframe: boolean;
  }
): AuthErrorClassification {
  const code = extractFirebaseAuthCode(err);

  if (!ctx.isOnline || code === 'auth/network-request-failed') {
    return {
      code: !ctx.isOnline ? 'auth/offline' : code,
      message: !ctx.isOnline
        ? 'You appear to be offline. Turn on mobile data or Wi-Fi and tap Continue with Google to try again.'
        : 'Your internet connection dropped while signing in with Google. Check your mobile data or Wi-Fi and tap Continue with Google to retry.',
      canOfferRedirect: false,
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    if (ctx.inAppBrowser) {
      return {
        code,
        message:
          "This in-app browser blocks Google Sign-In. Tap the menu (⋮ or Share) and choose 'Open in Chrome' or 'Open in Safari'.",
        canOfferRedirect: false,
      };
    }
    if (!ctx.isInIframe) {
      return {
        code,
        message:
          'Your browser blocked the Google sign-in popup. Allow popups for this site or tap Sign in with Redirect below.',
        canOfferRedirect: true,
      };
    }
    return {
      code,
      message:
        'Your browser blocked the Google sign-in popup. Please allow popups for this site and tap Continue with Google again.',
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/popup-closed-by-user') {
    return {
      code,
      message:
        'Sign-in window was closed before completing. Tap Continue with Google to try again.',
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/cancelled-popup-request') {
    return {
      code,
      message:
        'A previous sign-in attempt was replaced. Please wait a moment and tap Continue with Google once.',
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/timeout' || code === 'auth/internal-error') {
    return {
      code,
      message:
        'Google sign-in timed out on a slow connection. Keep a steady signal and tap Continue with Google to try again.',
      canOfferRedirect: !ctx.isInIframe && !ctx.inAppBrowser,
    };
  }

  if (code === 'auth/web-storage-unsupported') {
    return {
      code,
      message:
        'Browser cookies or storage are blocked (common in private mode). Enable site storage or use a regular Chrome/Safari tab.',
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      message:
        'This domain is not yet authorised for Google Sign-In in Firebase Authentication settings.',
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      code,
      message: 'This Google account has been disabled for sign-in. Please contact support.',
      canOfferRedirect: false,
    };
  }

  const raw = err instanceof Error ? err.message : '';
  return {
    code,
    message: raw || 'Unable to sign in with Google. Please check your connection and try again.',
    canOfferRedirect: false,
  };
}
