# RedPen GH (Early Access)

WAEC Paper 2 hybrid marking platform for Ghanaian **BECE**, **WASSCE**, and **NovDec** candidates, pairing server-side Gemini AI pre-marking with verified WAEC examiners for **COEMA** (English Language Paper 2) and **M1/A1/B1** (Core Mathematics Paper 2) feedback within a 24-hour SLA. Currently running in **Early Access Mode**, where signed-in students can submit scripts for marking for free.

---

## Key Features

- **Student Workspace (Early Access)**: Sign in with Google and submit handwritten paper photos (up to 4 compressed pages) for free during Early Access, receive initial AI draft marks, inspect red-pen/green-pen margin annotations, listen to 90-second examiner voice notes, and track weak WAEC rubric areas.
- **Verified Examiner Queue & Marking Desk**: Blind marking queue sorted by tightest 24-hour SLA, interactive red/green margin annotations, COEMA or M1/A1/B1 score editors, optional transcription correction, 90-second microphone voice-note recording, and GHS 6.00 net per-script earnings tracking.
- **Admin Console (Ops, QA & Payouts)**: 24h SLA monitoring, allowlist-based examiner onboarding & instant revocation, MoMo payout batch management, support inbox, and anonymized **Training Logs** inspection + `.jsonl` dataset export.
- **Examiner Correction Logger**: Every script approved in Examiner View logs an anonymized `ai_draft` vs. `human_final` correction pair (`score_delta`, `was_edited`, sanitized transcription/notes, and non-PII `script_image_ref`) to Firestore (`/trainingLogs`).
- **Offline Persistence**: IndexedDB-backed Cloud Firestore persistence lets students read previously marked scripts and feedback even when offline.
- **Public Compliance Pages**: Unauthenticated `/about`, `/faq`, and `/terms` routes.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), `lucide-react`
- **Backend Server**: Express (`server.ts`) running Vite middleware in development and serving static assets from `dist/` in production on port `3000`
- **AI Engine**: `@google/genai` (`gemini-4-hydrogen` via `POST /api/ai/draft-marks` with structured JSON schemas and low thinking latency)
- **Database & Auth**: Firebase Authentication (Google Sign-In) & Cloud Firestore (`firebase-applet-config.json`, `firestore.rules`, `firebase-blueprint.json`)

---

## Project Structure

```text
.
├── server.ts                      # Express API server, RBAC checks, Gemini AI proxy, Vite/static host
├── firebase-blueprint.json        # Firestore entity & collection schemas
├── firestore.rules                # Hardened Zero-Trust Firestore security rules
├── security_spec.md               # Security invariants & adversarial test matrix
├── firebase-applet-config.json    # Firebase project & Firestore database config
├── eslint.config.mjs              # ESLint config (@firebase/eslint-plugin-security-rules)
├── vite.config.ts                 # Vite + Tailwind CSS + asset copy config
└── src/
    ├── App.tsx                    # Root app state, Firebase Auth router, role gates, public routes
    ├── firebase.ts                # Firebase Auth + Firestore initialization (IndexedDB persistence)
    ├── types/redpen.ts            # Core TypeScript domain models
    ├── config/businessInfo.ts     # Merchant info, pricing packs, and compliance constants
    ├── services/redpenService.ts  # Firestore transactions, real-time listeners, API helpers
    ├── components/                # Role views (Student, Examiner, Admin), modals, public pages
    └── utils/                     # Marking math, compression, notifications, training logs, unit tests
```

---

## Local Setup

### 1. Prerequisites

- **Node.js** 20+ (tested on Node 22)
- **npm** (or `bun`)

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` or create a `.env` file in the project root:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

- `GEMINI_API_KEY` is required on the server for `POST /api/ai/draft-marks`. Never expose it in `VITE_*` client variables.
- Firebase web configuration lives in `firebase-applet-config.json`.

### 4. Start Development Server

```bash
npm run dev
```

Starts `server.ts` on `http://localhost:3000` with Express API routes and Vite middleware mounted. Signed-out visitors see the Google Sign-In screen (`AuthGateView`) alongside public `/about`, `/faq`, and `/terms` pages.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Runs `tsx server.ts` in development mode on port `3000`. |
| `npm run build` | Builds the React + Tailwind frontend into `dist/` via `vite build`. |
| `npm run start` | Runs `node server.ts` in production mode, serving API routes and `dist/`. |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`). |
| `npm run clean` | Removes `dist/` and `server.js`. |
| `npx tsx --test src/utils/*.test.ts` | Executes all pure unit tests (marking logic, RBAC, compression, notifications, public routes, training logs). |
| `npx eslint firestore.rules` | Validates Firestore security rules against `@firebase/eslint-plugin-security-rules`. |

---

## Backend API Routes (`server.ts`)

| Endpoint | Auth | Purpose |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Returns server health plus AI and Firebase configuration booleans. |
| `POST /api/feedback` | Public (IP rate-limited) | Validates and logs public FAQ/support feedback submissions. |
| `GET /api/auth/role-status` | Firebase Bearer Token | Resolves server-verified `admin`, `examiner`, or `student` role from `/authorizedExaminers`. |
| `POST /api/admin/examiners` | Admin Bearer Token | Pre-authorizes an examiner email (`pending_login`) in `/authorizedExaminers`. |
| `POST /api/admin/examiners/revoke` | Admin Bearer Token | Immediately revokes examiner access and downgrades the linked user profile to `student`. |
| `POST /api/ai/draft-marks` | Firebase Bearer Token | Calls `gemini-4-hydrogen` with WAEC COEMA or M1/A1/B1 schemas and returns structured draft marks, annotations, and error notes. |

---

## Security & Related Documentation

- **`security_spec.md`**: Defines all Zero-Trust Firestore invariants (email verification gates, allowlist-only examiner onboarding, atomic credit deduction, atomic GHS 6 earnings updates, and append-only training logs) alongside adversarial test payloads.
- **`firebase-blueprint.json`**: Canonical schema for `/admins`, `/authorizedExaminers`, `/users`, `/verifiedExaminers`, `/scripts`, `/payoutBatches`, `/supportTickets`, `/paymentReceipts`, and `/trainingLogs`.
- **In-App Help**: Accessible via `/about`, `/faq`, and `/terms` without signing in.

---

## Deployment

1. Verify types, build, unit tests, and Firestore security rules:
   ```bash
   npm run lint
   npm run build
   npx tsx --test src/utils/*.test.ts
   npx eslint firestore.rules
   ```
2. Deploy updated `firestore.rules` to your Firebase project when rule changes are made.
3. Ensure `GEMINI_API_KEY` and `APP_URL` are configured in your hosting runtime (e.g., Cloud Run), and start the server with:
   ```bash
   npm run start
   ```
