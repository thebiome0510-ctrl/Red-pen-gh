import { useEffect, useState } from 'react';
import { ArrowLeft, Menu, X } from 'lucide-react';
import type { PublicRoute } from '../../utils/publicRoutes';

interface PublicHeaderProps {
  activeRoute: PublicRoute;
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

const PUBLIC_NAV_LINKS: Array<{ route: Exclude<PublicRoute, null>; href: string; label: string }> = [
  { route: 'quick-quiz', href: '/quick-quiz', label: 'Quick Quiz' },
  { route: 'about', href: '/about', label: 'About' },
  { route: 'faq', href: '/faq', label: 'FAQs' },
  { route: 'terms', href: '/terms', label: 'Terms & Policies' },
];

export function PublicHeader({
  activeRoute,
  isAuthenticated,
  onNavigate,
}: PublicHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(href);
  };

  return (
    <header className="sticky top-0 z-30 h-14 max-h-[56px] md:h-16 md:max-h-[64px] 2xl:h-[72px] 2xl:max-h-[72px] w-full bg-white/95 backdrop-blur-md border-b border-slate-200 shrink-0">
      <div className="w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto h-full px-4 md:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="min-h-[44px] inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626]"
          aria-label="RedPen GH Home"
        >
          <span className="text-lg md:text-xl 2xl:text-2xl font-extrabold tracking-tight text-[#0F1D3A]">
            RedPen <span className="text-[#DC2626]">GH</span>
          </span>
        </a>

        {/* Zone 2: Desktop Public Navigation Links */}
        <nav
          aria-label="Public site navigation"
          className="hidden md:flex items-center gap-6 lg:gap-8 h-full"
        >
          {PUBLIC_NAV_LINKS.map((item) => {
            const isActive = activeRoute === item.route;
            return (
              <a
                key={item.route}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative h-full min-h-[44px] inline-flex items-center text-sm 2xl:text-base font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'text-[#DC2626]'
                    : 'text-slate-600 hover:text-[#0F1D3A]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-t-full bg-[#DC2626]"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="min-h-[40px] md:min-h-[44px] px-3.5 md:px-4 py-2 rounded-xl bg-[#0F1D3A] hover:bg-[#162B54] text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {isAuthenticated && <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />}
            <span>{isAuthenticated ? 'Back to App' : activeRoute ? 'Sign In' : 'Get Started'}</span>
          </a>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="public-mobile-nav"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#0F1D3A] inline-flex items-center justify-center shrink-0 transition-colors"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileMenuOpen && (
        <nav
          id="public-mobile-nav"
          aria-label="Mobile public navigation"
          className="md:hidden bg-white border-b border-slate-200 shadow-lg"
        >
          <div className="max-w-md mx-auto px-4 py-3 flex flex-col gap-1">
            {PUBLIC_NAV_LINKS.map((item) => {
              const isActive = activeRoute === item.route;
              return (
                <a
                  key={item.route}
                  href={item.href}
                  onClick={(e) => handleLinkClick(e, item.href)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center justify-between transition-colors ${
                    isActive
                      ? 'bg-red-50 text-[#DC2626]'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-[#0F1D3A]'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-xs font-bold">Viewing</span>}
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
