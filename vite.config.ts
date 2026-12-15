import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

import {BUSINESS_INFO} from './src/config/businessInfo';

function buildLandingPrerenderHtml(): string {
  const supportSubject = encodeURIComponent('RedPen GH Support');
  const year = new Date().getFullYear();
  return [
    '<div class="min-h-dvh w-full bg-slate-50 text-[#0F172A] overflow-x-hidden flex flex-col">',
    '<header class="sticky top-0 z-30 h-14 max-h-[56px] md:h-16 md:max-h-[64px] 2xl:h-[72px] 2xl:max-h-[72px] w-full bg-white/95 backdrop-blur-md border-b border-slate-200 shrink-0">',
    '<div class="w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto h-full px-4 md:px-6 lg:px-8 flex items-center justify-between gap-2">',
    '<div class="flex items-center gap-2 min-w-0"><span class="text-lg md:text-xl 2xl:text-2xl font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap">RedPen <span class="text-[#B91C1C]">GH</span></span></div>',
    `<a href="mailto:${BUSINESS_INFO.supportEmail}?subject=${supportSubject}" class="min-h-[48px] px-3 md:px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm 2xl:text-base font-semibold text-[#0F172A] inline-flex items-center gap-1.5 shrink-0">`,
    '<svg class="w-4 h-4 text-[#B91C1C]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path><rect x="2" y="4" width="20" height="16" rx="2"></rect></svg>',
    '<span>Support</span></a></div></header>',
    '<main class="flex-1 w-full max-w-md md:max-w-2xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-[1320px] mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-10 lg:py-14 2xl:py-20 flex flex-col justify-start lg:justify-center">',
    '<div class="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 lg:gap-10 2xl:gap-14 lg:items-center">',
    '<section class="space-y-2 lg:space-y-4 lg:col-span-7 lg:col-start-1 lg:row-start-1">',
    '<p class="text-sm lg:text-base font-semibold text-[#B91C1C]">WASSCE · NovDec · BECE Paper 2</p>',
    '<h1 class="text-2xl md:text-3xl lg:text-4xl 2xl:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-snug lg:leading-[1.15] text-balance">WAEC red-pen grading with COEMA rubrics &amp; 90s voice feedback.</h1>',
    '<p class="text-sm md:text-base 2xl:text-lg text-[#475569] leading-relaxed max-w-2xl">Upload your handwritten English essay or Core Maths script for AI draft marks and verified Ghanaian examiner review.</p>',
    '</section>',
    '<section aria-label="Sign in to RedPen GH" class="bg-white rounded-xl border border-slate-200 p-4 md:p-6 2xl:p-7 space-y-4 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:shadow-xs">',
    '<div class="space-y-2"><h2 class="text-lg 2xl:text-xl font-bold text-[#0F172A]">Sign in to continue</h2><p class="text-sm 2xl:text-base text-[#475569] leading-relaxed">Start with a lifetime cap of 2 free AI checks (1 English COEMA + 1 Core Maths M1/A1) — no daily reset.</p></div>',
    '<button type="button" class="w-full min-h-[48px] px-4 py-3 rounded-xl bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:text-slate-400 border border-slate-200 hover:border-slate-300 text-[#0F172A] text-base 2xl:text-lg font-semibold shadow-xs active:scale-[0.97] transition-transform duration-100 flex items-center justify-center gap-3">',
    '<svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"></path><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"></path><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"></path><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"></path></svg>',
    '<span>Continue with Google</span></button>',
    '<a href="/quick-quiz" class="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] text-white text-sm sm:text-base font-bold shadow-xs active:scale-[0.98] transition-transform duration-100 flex items-center justify-center gap-2"><span>Try 5-Min Quick Quiz (Free)</span></a></section>',
    '<section class="bg-white rounded-xl border border-slate-200 p-4 md:p-5 lg:col-span-7 lg:col-start-1 lg:row-start-2">',
    '<ul class="space-y-2.5 lg:space-y-3 text-sm md:text-base text-[#475569]">',
    '<li class="flex items-start gap-2.5"><svg class="w-4 h-4 md:w-5 md:h-5 text-[#065F46] shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m9 12 2 2 4-4"></path></svg><span>Scripts are anonymised before examiner grading</span></li>',
    '<li class="flex items-start gap-2.5"><svg class="w-4 h-4 md:w-5 md:h-5 text-[#065F46] shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m9 12 2 2 4-4"></path></svg><span>COEMA (/50) &amp; Core Maths M1/A1 rubric scores</span></li>',
    '<li class="flex items-start gap-2.5"><svg class="w-4 h-4 md:w-5 md:h-5 text-[#065F46] shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m9 12 2 2 4-4"></path></svg><span>Marked scripts and voice notes stay saved to your account</span></li>',
    '</ul></section></div></main>',
    '<footer aria-label="RedPen GH website footer" class="w-full bg-white border-t border-slate-200 mt-auto pb-10">',
    '<div class="w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 pt-8 md:pt-10 space-y-8">',
    '<div class="grid grid-cols-1 md:grid-cols-12 gap-8">',
    '<div class="md:col-span-5 space-y-2.5"><a href="/" class="inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-[#0F1D3A]"><span>RedPen <span class="text-[#DC2626]">GH</span></span></a><p class="text-sm text-slate-600 leading-relaxed max-w-md">Ghanaian EdTech platform providing 24-hour WAEC Paper 2 hybrid marking (AI pre-marking, verified Ghanaian examiners, and 90-second voice notes) for BECE, WASSCE, and NovDec candidates.</p><p class="text-xs text-slate-500 leading-relaxed max-w-md">Independent educational support service — not affiliated with or endorsed by WAEC.</p></div>',
    '<div class="md:col-span-2 space-y-2.5"><h2 class="text-sm font-bold text-[#0F1D3A]">Platform</h2><ul class="space-y-1"><li><a href="/about" class="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]">About RedPen GH</a></li><li><a href="/about#pricing" class="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]">Pricing (GHS)</a></li><li><a href="/faq" class="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]">FAQs &amp; Feedback</a></li></ul></div>',
    '<div class="md:col-span-2 space-y-2.5"><h2 class="text-sm font-bold text-[#0F1D3A]">Legal &amp; Policies</h2><ul class="space-y-1"><li><a href="/terms" class="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]">Terms of Service</a></li><li><a href="/terms#refund" class="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]">Refund Policy</a></li><li><a href="/terms#privacy" class="inline-flex items-center min-h-[36px] text-sm text-slate-600 hover:text-[#DC2626]">Privacy Policy</a></li></ul></div>',
    `<div class="md:col-span-3 space-y-2.5"><h2 class="text-sm font-bold text-[#0F1D3A]">Contact (Ghana)</h2><ul class="space-y-1.5 text-sm text-slate-600"><li><a href="mailto:${BUSINESS_INFO.supportEmail}" class="hover:text-[#DC2626] break-all">${BUSINESS_INFO.supportEmail}</a></li><li class="font-mono text-xs sm:text-sm tabular-nums text-slate-700">${BUSINESS_INFO.phoneDisplay}</li></ul></div>`,
    '</div>',
    `<div class="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500"><p>© ${year} ${BUSINESS_INFO.brandName}. All rights reserved.</p><p>Payments processed in GHS via Paystack (MTN MoMo · Telecel Cash · Cards)</p></div>`,
    '</div></footer></div>',
  ].join('');
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'non-blocking-css-and-lcp-shell',
        apply: 'build',
        enforce: 'post',
        transformIndexHtml(html: string): string {
          const withNonBlockingCss = html.replace(
            /<link\s+rel="stylesheet"\s+([^>]*href="\/assets\/[^"]+\.css"[^>]*)>/g,
            (_match, attrs: string) =>
              `<link rel="stylesheet" ${attrs} media="print" onload="this.media='all'"><noscript><link rel="stylesheet" ${attrs}></noscript>`
          );
          return withNonBlockingCss.replace(
            '<div id="root"></div>',
            `<div id="root">${buildLandingPrerenderHtml()}</div>`
          );
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      target: ['es2020', 'chrome87', 'edge88', 'firefox78', 'safari14'],
      cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14'],
      rolldownOptions: {
        output: {
          codeSplitting: {
            includeDependenciesRecursively: false,
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-firebase-firestore',
                test: /node_modules[\\/](@firebase[\\/]firestore|firebase[\\/]firestore)[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-firebase-auth',
                test: /node_modules[\\/](@firebase[\\/]auth|firebase[\\/]auth)[\\/]/,
                priority: 18,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/]@?firebase[\\/]/,
                priority: 12,
              },
              {
                name: 'vendor-ai',
                test: /node_modules[\\/]@google[\\/]genai[\\/]/,
                priority: 10,
              },
              {
                name: 'vendor-paystack',
                test: /node_modules[\\/]@paystack[\\/]/,
                priority: 10,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 5,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](motion|framer-motion)[\\/]/,
                priority: 5,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
