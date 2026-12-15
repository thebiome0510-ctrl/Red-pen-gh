export type PublicRoute = 'about' | 'faq' | 'terms' | 'quick-quiz' | null;
export type TermsSectionId = 'terms' | 'refund' | 'privacy';

export function normalizePathname(pathname: string): string {
  const cleaned = (pathname || '/').split('?')[0].split('#')[0].trim().toLowerCase();
  if (cleaned.length > 1 && cleaned.endsWith('/')) {
    return cleaned.slice(0, -1);
  }
  return cleaned || '/';
}

export function parsePublicRoute(pathname: string): PublicRoute {
  const normalized = normalizePathname(pathname);
  if (normalized === '/quick-quiz' || normalized === '/quiz') return 'quick-quiz';
  if (normalized === '/about') return 'about';
  if (normalized === '/faq' || normalized === '/faqs') return 'faq';
  if (
    normalized === '/terms' ||
    normalized === '/privacy' ||
    normalized === '/refund' ||
    normalized === '/refund-policy'
  ) {
    return 'terms';
  }
  return null;
}

export function parseTermsSection(pathname: string, hash: string): TermsSectionId {
  const cleanHash = (hash || '').replace(/^#/, '').trim().toLowerCase();
  if (cleanHash === 'refund' || cleanHash === 'refund-policy') return 'refund';
  if (cleanHash === 'privacy' || cleanHash === 'privacy-policy') return 'privacy';
  if (cleanHash === 'terms' || cleanHash === 'terms-of-service') return 'terms';

  const normalized = normalizePathname(pathname);
  if (normalized === '/refund' || normalized === '/refund-policy') return 'refund';
  if (normalized === '/privacy') return 'privacy';
  return 'terms';
}
