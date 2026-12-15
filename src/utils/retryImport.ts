const CHUNK_RELOAD_STORAGE_KEY = 'redpen_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 20_000;

/**
 * Returns true when an error was caused by a failed ES module / Vite chunk
 * download (intermittent 2G/3G packet drop or stale chunk hash after deploy).
 */
export function isModuleLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : '';
  const name = err instanceof Error ? err.name : '';
  const combined = `${name} ${msg}`.toLowerCase();

  return (
    combined.includes('failed to fetch dynamically imported module') ||
    combined.includes('failed to download module') ||
    combined.includes('importing a module script failed') ||
    combined.includes('error loading dynamically imported module') ||
    combined.includes('unable to preload css') ||
    combined.includes('chunkloaderror') ||
    combined.includes('loading chunk') ||
    combined.includes('loading css chunk')
  );
}

/**
 * Clears the stale-chunk reload cooldown marker so a manual reload button
 * always starts fresh.
 */
export function clearModuleReloadGuard(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
  } catch {
    // Ignore storage access restrictions
  }
}

/**
 * Revalidates the current HTML entry point against the server cache before
 * reloading so mobile browsers do not reload a stale cached index.html.
 */
export function forceFreshReload(): void {
  if (typeof window === 'undefined') return;
  const targetPath = window.location.pathname || '/';
  const revalidate =
    typeof fetch === 'function'
      ? Promise.race([
          fetch(targetPath, { cache: 'reload', credentials: 'same-origin' }).catch(() => undefined),
          new Promise<void>((resolve) => {
            setTimeout(resolve, 1500);
          }),
        ])
      : Promise.resolve();

  void revalidate.finally(() => {
    window.location.reload();
  });
}

/**
 * Performs at most one automatic page reload within 20s when a dynamic chunk
 * import fails due to stale deployment hashes while the browser is online.
 */
export function tryRecoverStaleModuleOnce(err: unknown): boolean {
  if (typeof window === 'undefined') return false;
  if (!isModuleLoadError(err)) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  try {
    const lastReloadRaw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastReloadAt = lastReloadRaw ? Number(lastReloadRaw) : 0;
    const now = Date.now();
    if (Number.isFinite(lastReloadAt) && lastReloadAt > 0 && now - lastReloadAt < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    forceFreshReload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Retries dynamic ES module chunk imports so intermittent 2G/3G packet drops
 * do not leave users stranded, and auto-recovers once if a deploy updated chunk hashes.
 */
export async function retryDynamicImport<T>(
  loader: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 450
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await loader();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts) {
        break;
      }
      const delayMs = baseDelayMs * attempt;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, delayMs);
      });
    }
  }

  if (tryRecoverStaleModuleOnce(lastError)) {
    // Give the browser a moment to tear down for reload without flashing ErrorBoundary
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 4000);
    });
  }

  throw lastError;
}
