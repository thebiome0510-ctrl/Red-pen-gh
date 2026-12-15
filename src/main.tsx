import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { hasPersistedStorageAuthSession } from './utils/authPersistence.ts';
import { parsePublicRoute } from './utils/publicRoutes.ts';
import { tryRecoverStaleModuleOnce } from './utils/retryImport.ts';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    const preloadEvent = event as Event & { payload?: unknown };
    if (tryRecoverStaleModuleOnce(preloadEvent.payload ?? new Error('Failed to fetch dynamically imported module'))) {
      event.preventDefault();
    }
  });
}

const rootEl = document.getElementById('root')!;
const appTree = (
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

const canHydrateLanding =
  Boolean(rootEl.firstElementChild) &&
  !document.documentElement.classList.contains('rp-auth-pending') &&
  !hasPersistedStorageAuthSession() &&
  parsePublicRoute(window.location.pathname) === null;

if (canHydrateLanding) {
  hydrateRoot(rootEl, appTree);
} else {
  rootEl.textContent = '';
  createRoot(rootEl).render(appTree);
}

document.documentElement.classList.remove('rp-auth-pending');
