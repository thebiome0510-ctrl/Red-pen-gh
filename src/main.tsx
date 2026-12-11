import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { hasPersistedStorageAuthSession } from './utils/authPersistence.ts';
import { parsePublicRoute } from './utils/publicRoutes.ts';
import './index.css';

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
