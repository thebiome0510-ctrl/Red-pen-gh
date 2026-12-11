import type { MomoPack, MomoPackId } from '../types/redpen';

export interface PublicPricingPack {
  id: MomoPackId;
  name: string;
  priceGhs: number;
  aiCredits: number;
  humanCredits: number;
  scriptsCount: number;
  unitSummary: string;
  badge?: 'Most Popular';
  summary: string;
  highlights: string[];
  featured?: boolean;
}

export const PUBLIC_PRICING_PACKS: PublicPricingPack[] = [
  {
    id: 'ai_practice',
    name: 'AI-Only Practice Pack',
    priceGhs: 45,
    aiCredits: 15,
    humanCredits: 0,
    scriptsCount: 15,
    unitSummary: 'GHS 3.00 per AI drill',
    summary:
      '15 AI-only Paper 2 drills in-app, ideal for daily BECE, WASSCE, and NovDec practice on a budget.',
    highlights: [
      '15 AI-only Paper 2 diagnostic drills',
      'Instant COEMA (/50) or M1/A1/B1 rubric breakdown',
      'Mix English Language & Core Mathematics anytime',
      'Valid for 120 days · zero auto-renewals',
    ],
  },
  {
    id: 'single',
    name: 'Single Human Audit',
    priceGhs: 20,
    aiCredits: 0,
    humanCredits: 1,
    scriptsCount: 1,
    unitSummary: 'GHS 20 per verified script',
    summary:
      '1 Human-Verified script + 90-second examiner voice note returned within 24 hours.',
    highlights: [
      '1 Human-Verified Paper 2 script credit',
      'AI pre-marking + verified Ghanaian WAEC examiner review',
      'Playable 90-second personal examiner voice note',
      '24-hour turnaround · Valid for 120 days',
    ],
  },
  {
    id: 'exam_pack',
    name: 'Core Exam Pack',
    priceGhs: 135,
    aiCredits: 0,
    humanCredits: 8,
    scriptsCount: 8,
    unitSummary: 'GHS 16.88 per verified script',
    badge: 'Most Popular',
    featured: true,
    summary:
      '8 Human-Verified scripts + 90-second voice notes (valid for 120 days). Built for steady exam readiness.',
    highlights: [
      '8 Human-Verified Paper 2 script credits',
      'Save GHS 25 compared with single audits',
      'Full red-pen script annotations + 90s voice notes',
      '24-hour turnaround · Valid for 120 days',
    ],
  },
  {
    id: 'distinction_pass',
    name: 'Distinction Pass',
    priceGhs: 260,
    aiCredits: 10,
    humanCredits: 16,
    scriptsCount: 26,
    unitSummary: '16 Human + 10 AI drills',
    summary:
      '16 Human-Verified scripts + 10 AI drills (valid for 120 days) for full-term mastery across both subjects.',
    highlights: [
      '16 Human-Verified scripts + 90s voice notes',
      '10 instant AI-only Paper 2 practice drills included',
      'Full weak-area tracker & WAEC grade forecasts',
      '24-hour turnaround · Valid for 120 days',
    ],
  },
];

export const MOMO_PACKS: MomoPack[] = [
  {
    id: 'ai_practice',
    name: 'AI-Only Practice Pack',
    aiCredits: 15,
    humanCredits: 0,
    scriptsCount: 15,
    priceGhs: 45,
    subtitle: '15 AI-only Paper 2 drills · Instant rubric feedback',
    validityLabel: 'Valid for 120 days',
  },
  {
    id: 'single',
    name: 'Single Human Audit',
    aiCredits: 0,
    humanCredits: 1,
    scriptsCount: 1,
    priceGhs: 20,
    subtitle: '1 Human-Verified script + 90s voice note (24h turnaround)',
    validityLabel: '24h turnaround',
  },
  {
    id: 'exam_pack',
    name: 'Core Exam Pack',
    aiCredits: 0,
    humanCredits: 8,
    scriptsCount: 8,
    priceGhs: 135,
    subtitle: '8 Human-Verified scripts + 90s voice notes · Save GHS 25',
    badge: 'Most Popular',
    recommended: true,
    validityLabel: 'Valid for 120 days',
  },
  {
    id: 'distinction_pass',
    name: 'Distinction Pass',
    aiCredits: 10,
    humanCredits: 16,
    scriptsCount: 26,
    priceGhs: 260,
    subtitle: '16 Human-Verified scripts + 10 AI drills',
    validityLabel: 'Valid for 120 days',
  },
];
