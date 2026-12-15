import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

import { MOMO_PACKS } from './src/config/pricingPacks.ts';
import {
  emailToAuthExaminerId,
  generateExaminerCode,
  validateAddExaminerInput,
  validateExaminerMomoInput,
} from './src/utils/examinerOnboarding.ts';
import { validatePublicFeedbackInput } from './src/utils/feedbackValidation.ts';
import {
  getExamTierForLevel,
  isValidEducationLevel,
  isValidSubjectForLevel,
  QUICK_QUIZ_EVENT_NAMES,
  validateGhanaLeadPhone,
} from './src/utils/quickQuizConfig.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_EMAIL = 'emmanueloffei0510@gmail.com';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (parsed && typeof parsed.apiKey === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();

function isAdminEmailAddress(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

function getFirestoreDbPath(): string | null {
  if (!firebaseConfig?.projectId) return null;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  return `projects/${firebaseConfig.projectId}/databases/${encodeURIComponent(dbId)}/documents`;
}

type FirestoreFieldValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
};

function decodeFirestoreFields(
  fields?: Record<string, FirestoreFieldValue>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [key, val] of Object.entries(fields)) {
    if (val.stringValue !== undefined) out[key] = val.stringValue;
    else if (val.integerValue !== undefined) out[key] = Number(val.integerValue);
    else if (val.doubleValue !== undefined) out[key] = val.doubleValue;
    else if (val.booleanValue !== undefined) out[key] = val.booleanValue;
    else if (val.timestampValue !== undefined) out[key] = val.timestampValue;
  }
  return out;
}

async function firestoreGetDocument(
  idToken: string,
  relativeDocPath: string
): Promise<{ exists: boolean; data: Record<string, unknown> | null }> {
  const dbPath = getFirestoreDbPath();
  if (!dbPath) {
    throw new Error('Firebase project configuration is missing on the server.');
  }
  const url = `https://firestore.googleapis.com/v1/${dbPath}/${relativeDocPath}`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (resp.status === 404) {
    return { exists: false, data: null };
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore read failed (${resp.status}): ${errText.slice(0, 200)}`);
  }
  const json = (await resp.json()) as { fields?: Record<string, FirestoreFieldValue> };
  return { exists: true, data: decodeFirestoreFields(json.fields) };
}

async function firestoreCommitWrites(idToken: string, writes: unknown[]): Promise<void> {
  const dbPath = getFirestoreDbPath();
  if (!dbPath) {
    throw new Error('Firebase project configuration is missing on the server.');
  }
  const url = `https://firestore.googleapis.com/v1/${dbPath}:commit`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore write failed (${resp.status}): ${errText.slice(0, 240)}`);
  }
}

function getBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  return typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
}

// Sliding window rate limiter for AI draft marking & public feedback
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const FEEDBACK_RATE_MAX_REQUESTS = 8;
const rateBuckets = new Map<string, number[]>();

interface LoggedPublicFeedback {
  referenceCode: string;
  name: string;
  email: string;
  topic: string;
  rating: number;
  message: string;
  receivedAt: string;
}
const MAX_FEEDBACK_LOG_ENTRIES = 200;
const publicFeedbackLog: LoggedPublicFeedback[] = [];

function checkRateLimit(bucketKey: string, maxRequests = RATE_MAX_REQUESTS): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(bucketKey) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);
  return true;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]
      : Array.isArray(forwarded)
        ? forwarded[0]
        : req.ip;
  return typeof raw === 'string' && raw.trim().length > 0
    ? raw.trim().slice(0, 64)
    : 'unknown';
}

interface VerifiedTokenUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedTokenUser | null> {
  if (!firebaseConfig?.apiKey || !idToken || idToken.length > 4096) {
    return null;
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email) return null;
    return {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

async function requireVerifiedUser(
  req: Request,
  res: Response
): Promise<{ token: string; user: VerifiedTokenUser } | null> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return null;
  }
  const verifiedUser = await verifyFirebaseIdToken(token);
  if (!verifiedUser || !verifiedUser.emailVerified) {
    res.status(401).json({ error: 'Invalid or unverified Google session. Please sign in again.' });
    return null;
  }
  return { token, user: verifiedUser };
}

async function requireAdminUser(
  req: Request,
  res: Response
): Promise<{ token: string; user: VerifiedTokenUser } | null> {
  const authResult = await requireVerifiedUser(req, res);
  if (!authResult) return null;
  if (!isAdminEmailAddress(authResult.user.email)) {
    res.status(403).json({
      error: 'Forbidden: Only the authorised Admin account can manage examiner access.',
    });
    return null;
  }
  return authResult;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function cleanStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen) || fallback;
}

const IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const PAYSTACK_REF_REGEX = /^[a-zA-Z0-9_-]{6,128}$/;
const CONSUME_KEY_REGEX = /^[a-zA-Z0-9:_-]{4,128}$/;

interface PaystackWalletReceipt {
  reference: string;
  packId: 'ai_practice' | 'single' | 'exam_pack' | 'distinction_pass';
  packName: string;
  amountGhs: number;
  aiCredits: number;
  humanCredits: number;
  paidAt: string;
  channel: string;
}

interface PaystackConsumedEntry {
  key: string;
  creditType: 'ai_only' | 'human_verified';
}

interface RedpenPaystackWalletLedger {
  uid: string;
  creditedRefs: string[];
  consumedKeys: PaystackConsumedEntry[];
  totalPurchasedAi: number;
  totalPurchasedHuman: number;
  spentPaidAi: number;
  spentPaidHuman: number;
  hasPurchasedAiPack: boolean;
  recentReceipts: PaystackWalletReceipt[];
}

const walletLocks = new Map<string, Promise<void>>();

async function withWalletLock<T>(uid: string, task: () => Promise<T>): Promise<T> {
  const prev = walletLocks.get(uid) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  walletLocks.set(uid, prev.then(() => next));
  await prev;
  try {
    return await task();
  } finally {
    release();
    if (walletLocks.get(uid) === next) {
      walletLocks.delete(uid);
    }
  }
}

function getPaystackSecretKey(): string | null {
  const raw = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!raw || raw === 'MY_PAYSTACK_SECRET_KEY') {
    return null;
  }
  return raw;
}

function createEmptyWalletLedger(uid: string): RedpenPaystackWalletLedger {
  return {
    uid,
    creditedRefs: [],
    consumedKeys: [],
    totalPurchasedAi: 0,
    totalPurchasedHuman: 0,
    spentPaidAi: 0,
    spentPaidHuman: 0,
    hasPurchasedAiPack: false,
    recentReceipts: [],
  };
}

function parseWalletLedger(raw: unknown, uid: string): RedpenPaystackWalletLedger {
  if (!raw || typeof raw !== 'object') {
    return createEmptyWalletLedger(uid);
  }
  const obj = raw as Record<string, unknown>;
  if (obj.uid !== uid) {
    return createEmptyWalletLedger(uid);
  }

  const creditedRefs = Array.isArray(obj.creditedRefs)
    ? obj.creditedRefs.filter((r): r is string => typeof r === 'string').slice(-100)
    : [];

  const consumedKeys: PaystackConsumedEntry[] = Array.isArray(obj.consumedKeys)
    ? obj.consumedKeys
        .filter(
          (entry): entry is PaystackConsumedEntry =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof (entry as Record<string, unknown>).key === 'string' &&
            ((entry as Record<string, unknown>).creditType === 'ai_only' ||
              (entry as Record<string, unknown>).creditType === 'human_verified')
        )
        .slice(-100)
    : [];

  const recentReceipts: PaystackWalletReceipt[] = Array.isArray(obj.recentReceipts)
    ? obj.recentReceipts
        .filter(
          (item): item is PaystackWalletReceipt =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as Record<string, unknown>).reference === 'string' &&
            typeof (item as Record<string, unknown>).packId === 'string'
        )
        .slice(0, 20)
    : [];

  return {
    uid,
    creditedRefs,
    consumedKeys,
    totalPurchasedAi: clampInt(obj.totalPurchasedAi, 0, 100000, 0),
    totalPurchasedHuman: clampInt(obj.totalPurchasedHuman, 0, 100000, 0),
    spentPaidAi: clampInt(obj.spentPaidAi, 0, 100000, 0),
    spentPaidHuman: clampInt(obj.spentPaidHuman, 0, 100000, 0),
    hasPurchasedAiPack: Boolean(obj.hasPurchasedAiPack),
    recentReceipts,
  };
}

function toPublicWallet(configured: boolean, ledger: RedpenPaystackWalletLedger) {
  return {
    configured,
    paidAiCredits: Math.max(0, ledger.totalPurchasedAi - ledger.spentPaidAi),
    paidHumanCredits: Math.max(0, ledger.totalPurchasedHuman - ledger.spentPaidHuman),
    hasPurchasedAiPack: ledger.hasPurchasedAiPack,
    recentReceipts: ledger.recentReceipts,
  };
}

async function paystackRequest<T>(
  secretKey: string,
  method: 'GET' | 'POST' | 'PUT',
  endpoint: string,
  body?: unknown
): Promise<{ status: number; ok: boolean; data: T | null; message?: string }> {
  const resp = await fetch(`https://api.paystack.co${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const parsed = (await resp.json().catch(() => null)) as {
    status?: boolean;
    message?: string;
    data?: T;
  } | null;

  return {
    status: resp.status,
    ok: resp.ok && Boolean(parsed?.status),
    data: parsed?.data ?? null,
    message: parsed?.message,
  };
}

interface PaystackCustomerApiRecord {
  customer_code: string;
  email: string;
  metadata?: Record<string, unknown> | null;
}

async function loadPaystackCustomer(
  secretKey: string,
  email: string,
  createIfMissing: boolean
): Promise<PaystackCustomerApiRecord | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const lookup = await paystackRequest<PaystackCustomerApiRecord>(
    secretKey,
    'GET',
    `/customer/${encodeURIComponent(normalizedEmail)}`
  );

  if (lookup.ok && lookup.data?.customer_code) {
    return lookup.data;
  }

  if (lookup.status !== 404 || !createIfMissing) {
    if (lookup.status === 404) return null;
    throw new Error(lookup.message || `Paystack customer lookup failed (${lookup.status}).`);
  }

  const created = await paystackRequest<PaystackCustomerApiRecord>(
    secretKey,
    'POST',
    '/customer',
    { email: normalizedEmail }
  );
  if (!created.ok || !created.data?.customer_code) {
    throw new Error(created.message || 'Could not initialise Paystack customer profile.');
  }
  return created.data;
}

async function savePaystackCustomerWallet(
  secretKey: string,
  customer: PaystackCustomerApiRecord,
  ledger: RedpenPaystackWalletLedger
): Promise<void> {
  const existingMetadata =
    customer.metadata && typeof customer.metadata === 'object' ? customer.metadata : {};
  const updated = await paystackRequest<PaystackCustomerApiRecord>(
    secretKey,
    'PUT',
    `/customer/${encodeURIComponent(customer.customer_code)}`,
    {
      metadata: {
        ...existingMetadata,
        redpenWallet: ledger,
      },
    }
  );
  if (!updated.ok) {
    throw new Error(updated.message || 'Could not persist Paystack credit balance.');
  }
}

function resolveSafeCallbackUrl(req: Request): string | undefined {
  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const appUrl = typeof process.env.APP_URL === 'string' ? process.env.APP_URL.trim() : '';
  const candidate = originHeader || appUrl;
  if (!candidate || candidate === 'MY_APP_URL') return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}/`;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

async function startServer() {
  const app = express();

  const distPath = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(path.join(distPath, 'index.html')));

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');

    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    if (isProd) {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-hashes' 'sha256-MhtPZXr7+LpJUY5qtMutB+qWfQtMaPccfe7QXtCcEYc=' 'sha256-UOeuxsy6AvwD5OhRrYCuUfGHfON7scsXHbOhwFZk6Fg=' 'sha256-7y7udMv85DkvdSOiEVfGmav05gZM2IaIXEElfku9AqI=' https://apis.google.com https://www.gstatic.com https://js.paystack.co https://www.clarity.ms https://scripts.clarity.ms",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com data:",
          "img-src 'self' data: blob: https://*.googleusercontent.com https://lh3.googleusercontent.com https://*.paystack.com https://*.paystack.co https://*.clarity.ms https://c.bing.com",
          "media-src 'self' blob: data:",
          "connect-src 'self' https://*.googleapis.com https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseapp.com https://*.firebaseio.com wss://*.firebaseio.com https://www.googleapis.com https://accounts.google.com https://api.paystack.co https://standard.paystack.co https://checkout.paystack.com https://*.paystack.com https://*.paystack.co https://*.clarity.ms https://c.bing.com",
          "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://*.google.com https://checkout.paystack.com https://standard.paystack.co https://*.paystack.com https://*.paystack.co",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://ai.studio https://*.ai.studio https://*.usercontent.goog",
        ].join('; ')
      );
    }
    next();
  });

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      firebaseConfigured: Boolean(firebaseConfig?.projectId),
      paystackConfigured: Boolean(getPaystackSecretKey()),
    });
  });

  // Public customer feedback & support endpoint (no login required, rate-limited & strictly validated)
  app.post('/api/feedback', (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    if (!checkRateLimit(`feedback:${clientIp}`, FEEDBACK_RATE_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Too many messages submitted recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const validated = validatePublicFeedbackInput({
      name: body.name,
      email: body.email,
      topic: body.topic,
      rating: body.rating,
      message: body.message,
    });

    if (!validated.valid) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const referenceCode = `FDB-${Date.now().toString(36).slice(-4).toUpperCase()}${Math.floor(
      10 + Math.random() * 89
    )}`;
    const receivedAt = new Date().toISOString();

    const entry: LoggedPublicFeedback = {
      referenceCode,
      ...validated.value,
      receivedAt,
    };

    publicFeedbackLog.unshift(entry);
    if (publicFeedbackLog.length > MAX_FEEDBACK_LOG_ENTRIES) {
      publicFeedbackLog.length = MAX_FEEDBACK_LOG_ENTRIES;
    }

    console.info(
      '[RedPen GH Public Feedback]',
      JSON.stringify({
        referenceCode: entry.referenceCode,
        topic: entry.topic,
        rating: entry.rating,
        receivedAt: entry.receivedAt,
        messageLength: entry.message.length,
      })
    );

    res.status(201).json({
      ok: true,
      referenceCode,
      receivedAt,
      responseSla: 'within 24 hours',
    });
  });

  // Server-side RBAC role resolution for signed-in users
  app.get('/api/auth/role-status', async (req: Request, res: Response) => {
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const emailLower = authResult.user.email.trim().toLowerCase();
    if (isAdminEmailAddress(emailLower)) {
      res.json({
        role: 'admin',
        isAdmin: true,
        isAuthorizedExaminer: true,
        revoked: false,
      });
      return;
    }

    try {
      const emailKey = emailToAuthExaminerId(emailLower);
      const docSnap = await firestoreGetDocument(authResult.token, `authorizedExaminers/${emailKey}`);
      const record = docSnap.data;

      if (
        docSnap.exists &&
        record &&
        record.email === emailLower &&
        (record.status === 'pending_login' || record.status === 'active')
      ) {
        res.json({
          role: 'examiner',
          isAdmin: false,
          isAuthorizedExaminer: true,
          revoked: false,
          authorizedExaminer: {
            emailKey,
            email: String(record.email),
            fullName: String(record.fullName ?? ''),
            subjectSpecialty: String(record.subjectSpecialty ?? 'English Language Paper 2'),
            ntcLicenseNumber:
              typeof record.ntcLicenseNumber === 'string' ? record.ntcLicenseNumber : undefined,
            momoNetwork:
              record.momoNetwork === 'Telecel Cash' ? 'Telecel Cash' : 'MTN MoMo',
            momoNumber:
              typeof record.momoNumber === 'string' ? record.momoNumber : undefined,
            examinerCode: String(record.examinerCode ?? generateExaminerCode(emailLower)),
            status: String(record.status),
          },
        });
        return;
      }

      res.json({
        role: 'student',
        isAdmin: false,
        isAuthorizedExaminer: false,
        revoked: Boolean(docSnap.exists && record?.status === 'revoked'),
      });
    } catch (err) {
      console.error('Role status lookup failed:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Unable to verify role permissions right now.' });
    }
  });

  // Admin-only: Pre-authorize an examiner email
  app.post('/api/admin/examiners', async (req: Request, res: Response) => {
    const adminAuth = await requireAdminUser(req, res);
    if (!adminAuth) return;

    const body = req.body as {
      email?: unknown;
      fullName?: unknown;
      subjectSpecialty?: unknown;
      ntcLicenseNumber?: unknown;
      momoNetwork?: unknown;
      momoNumber?: unknown;
    };

    const validated = validateAddExaminerInput({
      email: typeof body.email === 'string' ? body.email : '',
      fullName: typeof body.fullName === 'string' ? body.fullName : '',
      subjectSpecialty: typeof body.subjectSpecialty === 'string' ? body.subjectSpecialty : '',
      ntcLicenseNumber:
        typeof body.ntcLicenseNumber === 'string' ? body.ntcLicenseNumber : undefined,
      momoNetwork: typeof body.momoNetwork === 'string' ? body.momoNetwork : undefined,
      momoNumber: typeof body.momoNumber === 'string' ? body.momoNumber : undefined,
    });

    if (!validated.valid) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const {
      email,
      emailKey,
      fullName,
      subjectSpecialty,
      ntcLicenseNumber,
      momoNetwork,
      momoNumber,
    } = validated.value;
    if (isAdminEmailAddress(email)) {
      res.status(400).json({
        error: 'The Admin email already has full examiner access and does not need onboarding.',
      });
      return;
    }

    const dbPath = getFirestoreDbPath();
    if (!dbPath) {
      res.status(503).json({ error: 'Firestore is not configured on this server.' });
      return;
    }

    try {
      const existingDoc = await firestoreGetDocument(
        adminAuth.token,
        `authorizedExaminers/${emailKey}`
      );
      if (existingDoc.exists && existingDoc.data) {
        const currentStatus = String(existingDoc.data.status ?? '');
        if (currentStatus === 'active') {
          res.status(409).json({
            error: 'This examiner is already Active on the Authorised Examiners list.',
          });
          return;
        }
        if (currentStatus === 'pending_login') {
          res.status(409).json({
            error: 'This email is already Pending Login on the Authorised Examiners list.',
          });
          return;
        }
      }

      const examinerCode =
        existingDoc.exists && typeof existingDoc.data?.examinerCode === 'string'
          ? existingDoc.data.examinerCode
          : generateExaminerCode(email);

      const docName = `${dbPath}/authorizedExaminers/${emailKey}`;

      if (existingDoc.exists) {
        // Re-authorize a previously revoked examiner as pending_login
        const fields: Record<string, FirestoreFieldValue> = {
          fullName: { stringValue: fullName },
          subjectSpecialty: { stringValue: subjectSpecialty },
          momoNetwork: { stringValue: momoNetwork },
          status: { stringValue: 'pending_login' },
        };
        const fieldPaths = ['fullName', 'subjectSpecialty', 'momoNetwork', 'status'];
        if (ntcLicenseNumber) {
          fields.ntcLicenseNumber = { stringValue: ntcLicenseNumber };
          fieldPaths.push('ntcLicenseNumber');
        }
        if (momoNumber) {
          fields.momoNumber = { stringValue: momoNumber };
          fieldPaths.push('momoNumber');
        }

        await firestoreCommitWrites(adminAuth.token, [
          {
            update: { name: docName, fields },
            updateMask: { fieldPaths },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          },
        ]);
      } else {
        const fields: Record<string, FirestoreFieldValue> = {
          emailKey: { stringValue: emailKey },
          email: { stringValue: email },
          fullName: { stringValue: fullName },
          subjectSpecialty: { stringValue: subjectSpecialty },
          momoNetwork: { stringValue: momoNetwork },
          examinerCode: { stringValue: examinerCode },
          status: { stringValue: 'pending_login' },
          addedByUid: { stringValue: adminAuth.user.uid },
          addedByEmail: { stringValue: adminAuth.user.email.trim().toLowerCase() },
        };
        if (ntcLicenseNumber) {
          fields.ntcLicenseNumber = { stringValue: ntcLicenseNumber };
        }
        if (momoNumber) {
          fields.momoNumber = { stringValue: momoNumber };
        }

        await firestoreCommitWrites(adminAuth.token, [
          {
            update: { name: docName, fields },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ]);
      }

      res.status(201).json({
        ok: true,
        examiner: {
          id: emailKey,
          emailKey,
          email,
          fullName,
          subjectSpecialty,
          ntcLicenseNumber,
          momoNetwork,
          momoNumber,
          examinerCode,
          status: 'pending_login',
          addedByEmail: adminAuth.user.email.trim().toLowerCase(),
        },
      });
    } catch (err) {
      console.error('Admin add examiner failed:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Could not save authorised examiner right now. Please retry.' });
    }
  });

  // Admin-only: Add or update an examiner's MoMo payout phone number & network
  app.post('/api/admin/examiners/momo', async (req: Request, res: Response) => {
    const adminAuth = await requireAdminUser(req, res);
    if (!adminAuth) return;

    const body = req.body as {
      emailKey?: unknown;
      momoNetwork?: unknown;
      momoNumber?: unknown;
    };

    const rawKey = typeof body.emailKey === 'string' ? body.emailKey.trim() : '';
    if (!rawKey || !/^[a-zA-Z0-9_-]{1,128}$/.test(rawKey)) {
      res.status(400).json({ error: 'A valid authorised examiner identifier is required.' });
      return;
    }

    const rawMomoNumber = typeof body.momoNumber === 'string' ? body.momoNumber.trim() : '';
    if (!rawMomoNumber) {
      res.status(400).json({ error: 'Enter a 10-digit Ghana MoMo phone number for this teacher.' });
      return;
    }

    const momoCheck = validateExaminerMomoInput(
      typeof body.momoNetwork === 'string' ? body.momoNetwork : undefined,
      rawMomoNumber
    );
    if (!momoCheck.valid || !momoCheck.number) {
      res.status(400).json({
        error: momoCheck.valid
          ? 'Enter a valid 10-digit Ghana MoMo phone number.'
          : momoCheck.error,
      });
      return;
    }

    const dbPath = getFirestoreDbPath();
    if (!dbPath) {
      res.status(503).json({ error: 'Firestore is not configured on this server.' });
      return;
    }

    try {
      const authDoc = await firestoreGetDocument(
        adminAuth.token,
        `authorizedExaminers/${rawKey}`
      );
      if (!authDoc.exists || !authDoc.data) {
        res.status(404).json({ error: 'Authorised examiner record not found.' });
        return;
      }

      const writes: unknown[] = [
        {
          update: {
            name: `${dbPath}/authorizedExaminers/${rawKey}`,
            fields: {
              momoNetwork: { stringValue: momoCheck.network },
              momoNumber: { stringValue: momoCheck.number },
            },
          },
          updateMask: { fieldPaths: ['momoNetwork', 'momoNumber'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ];

      const linkedUid =
        typeof authDoc.data.userUid === 'string' && authDoc.data.userUid.length > 0
          ? authDoc.data.userUid
          : null;

      if (linkedUid) {
        const [userDoc, verifiedExDoc] = await Promise.all([
          firestoreGetDocument(adminAuth.token, `users/${linkedUid}`),
          firestoreGetDocument(adminAuth.token, `verifiedExaminers/${linkedUid}`),
        ]);

        if (userDoc.exists) {
          writes.push({
            update: {
              name: `${dbPath}/users/${linkedUid}`,
              fields: {
                momoNetwork: { stringValue: momoCheck.network },
                momoNumber: { stringValue: momoCheck.number },
              },
            },
            updateMask: { fieldPaths: ['momoNetwork', 'momoNumber'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        if (verifiedExDoc.exists) {
          writes.push({
            update: {
              name: `${dbPath}/verifiedExaminers/${linkedUid}`,
              fields: {
                momoNetwork: { stringValue: momoCheck.network },
                momoNumber: { stringValue: momoCheck.number },
              },
            },
            updateMask: { fieldPaths: ['momoNetwork', 'momoNumber'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }
      }

      await firestoreCommitWrites(adminAuth.token, writes);

      res.json({
        ok: true,
        emailKey: rawKey,
        momoNetwork: momoCheck.network,
        momoNumber: momoCheck.number,
      });
    } catch (err) {
      console.error('Admin update examiner MoMo failed:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Could not save teacher MoMo number right now. Please retry.' });
    }
  });

  // Admin-only: Immediately revoke examiner access and downgrade active user account
  app.post('/api/admin/examiners/revoke', async (req: Request, res: Response) => {
    const adminAuth = await requireAdminUser(req, res);
    if (!adminAuth) return;

    const body = req.body as { emailKey?: unknown; email?: unknown };
    const rawKey =
      typeof body.emailKey === 'string' && body.emailKey.trim().length > 0
        ? body.emailKey.trim()
        : typeof body.email === 'string' && body.email.trim().length > 0
          ? emailToAuthExaminerId(body.email)
          : '';

    if (!rawKey || !/^[a-zA-Z0-9_-]{1,128}$/.test(rawKey)) {
      res.status(400).json({ error: 'A valid authorised examiner identifier is required.' });
      return;
    }

    const dbPath = getFirestoreDbPath();
    if (!dbPath) {
      res.status(503).json({ error: 'Firestore is not configured on this server.' });
      return;
    }

    try {
      const authDoc = await firestoreGetDocument(
        adminAuth.token,
        `authorizedExaminers/${rawKey}`
      );
      if (!authDoc.exists || !authDoc.data) {
        res.status(404).json({ error: 'Authorised examiner record not found.' });
        return;
      }

      const linkedUid =
        typeof authDoc.data.userUid === 'string' && authDoc.data.userUid.length > 0
          ? authDoc.data.userUid
          : null;

      const writes: unknown[] = [
        {
          update: {
            name: `${dbPath}/authorizedExaminers/${rawKey}`,
            fields: {
              status: { stringValue: 'revoked' },
            },
          },
          updateMask: { fieldPaths: ['status'] },
          updateTransforms: [
            { fieldPath: 'revokedAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ];

      let downgradedUid: string | null = null;
      if (linkedUid) {
        const [userDoc, verifiedExDoc] = await Promise.all([
          firestoreGetDocument(adminAuth.token, `users/${linkedUid}`),
          firestoreGetDocument(adminAuth.token, `verifiedExaminers/${linkedUid}`),
        ]);

        if (userDoc.exists && userDoc.data && userDoc.data.role !== 'admin') {
          downgradedUid = linkedUid;
          writes.push({
            update: {
              name: `${dbPath}/users/${linkedUid}`,
              fields: {
                role: { stringValue: 'student' },
                examinerStatus: { stringValue: 'none' },
              },
            },
            updateMask: { fieldPaths: ['role', 'examinerStatus'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        if (verifiedExDoc.exists) {
          writes.push({
            update: {
              name: `${dbPath}/verifiedExaminers/${linkedUid}`,
              fields: {
                status: { stringValue: 'paused' },
              },
            },
            updateMask: { fieldPaths: ['status'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }
      }

      await firestoreCommitWrites(adminAuth.token, writes);

      res.json({
        ok: true,
        emailKey: rawKey,
        downgradedUid,
      });
    } catch (err) {
      console.error('Admin revoke examiner failed:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Could not revoke examiner access right now. Please retry.' });
    }
  });

  app.post('/api/ai/draft-marks', async (req: Request, res: Response) => {
    // 1. Authenticate caller strictly via verified Firebase Auth ID Token
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const verifiedCaller = authResult.user;
    const token = authResult.token;
    const rateBucketKey = `uid:${verifiedCaller.uid}`;

    if (!checkRateLimit(rateBucketKey, RATE_MAX_REQUESTS)) {
      res.status(429).json({
        error: 'Too many AI draft marking requests in a short period. Please wait a few minutes and try again.',
      });
      return;
    }

    // 2. Validate GEMINI_API_KEY availability
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'AI draft marking service is not configured on this server yet.',
      });
      return;
    }

    // 3. Validate request body strictly
    const body = req.body as {
      exam?: unknown;
      subject?: unknown;
      question?: unknown;
      imageDataUrl?: unknown;
      imageDataUrls?: unknown;
      sheetLines?: unknown;
      context?: unknown;
    };

    // Enforce backend examiner RBAC when called from Examiner Review workflow
    if (verifiedCaller && body.context === 'examiner_review') {
      const callerEmail = verifiedCaller.email.trim().toLowerCase();
      if (!isAdminEmailAddress(callerEmail)) {
        try {
          const emailKey = emailToAuthExaminerId(callerEmail);
          const authDoc = await firestoreGetDocument(token, `authorizedExaminers/${emailKey}`);
          const isActiveExaminer =
            authDoc.exists &&
            authDoc.data?.email === callerEmail &&
            authDoc.data?.status !== 'revoked';
          if (!isActiveExaminer) {
            res.status(403).json({
              error: 'Forbidden: Your examiner access is not active or has been revoked.',
            });
            return;
          }
        } catch {
          res.status(403).json({
            error: 'Forbidden: Could not verify active examiner authorisation.',
          });
          return;
        }
      }
    }

    const exam = body.exam === 'BECE' ? 'BECE' : body.exam === 'WASSCE / NovDec' ? 'WASSCE / NovDec' : null;
    const subject =
      body.subject === 'English Language Paper 2'
        ? 'English Language Paper 2'
        : body.subject === 'Core Maths Paper 2'
          ? 'Core Maths Paper 2'
          : null;
    const question = typeof body.question === 'string' ? body.question.trim() : '';

    if (!exam || !subject) {
      res.status(400).json({ error: 'Invalid exam or subject selected.' });
      return;
    }
    if (question.length < 10 || question.length > 1500) {
      res.status(400).json({ error: 'Question must be between 10 and 1500 characters.' });
      return;
    }

    const rawImageUrls: string[] = [];
    if (Array.isArray(body.imageDataUrls)) {
      if (body.imageDataUrls.length > 4) {
        res.status(400).json({ error: 'You can upload up to 4 script pages per submission.' });
        return;
      }
      for (const entry of body.imageDataUrls) {
        if (typeof entry === 'string' && entry.length > 0) {
          rawImageUrls.push(entry);
        }
      }
    } else if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.length > 0) {
      rawImageUrls.push(body.imageDataUrl);
    }

    const parsedImages: Array<{ mimeType: string; data: string }> = [];
    let totalImageChars = 0;
    for (const url of rawImageUrls) {
      totalImageChars += url.length;
      if (url.length > 5_000_000 || totalImageChars > 5_500_000) {
        res.status(400).json({ error: 'Uploaded script photos are too large. Please upload smaller images.' });
        return;
      }
      const match = IMAGE_DATA_URL_REGEX.exec(url);
      if (!match) {
        res.status(400).json({ error: 'Uploaded images must be valid JPEG, PNG, or WebP photos.' });
        return;
      }
      parsedImages.push({
        mimeType: match[1] === 'jpg' ? 'image/jpeg' : `image/${match[1]}`,
        data: match[2],
      });
    }

    let sheetLines: string[] = [];
    if (Array.isArray(body.sheetLines)) {
      sheetLines = body.sheetLines
        .filter((line): line is string => typeof line === 'string' && line.trim().length > 0)
        .slice(0, 60)
        .map((line) => line.trim().slice(0, 400));
    }

    if (parsedImages.length === 0 && sheetLines.length === 0) {
      res.status(400).json({ error: 'Provide either script page photos or answer sheet lines.' });
      return;
    }

    const isEnglish = subject === 'English Language Paper 2';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = isEnglish
        ? `You are a senior Ghanaian WAEC Chief Examiner marking ${exam} English Language Paper 2.
Apply the official WAEC COEMA rubric strictly:
- Content (C): 0 to 10 marks (relevance to question, points developed, audience/format compliance)
- Organisation (O): 0 to 10 marks (format, paragraphing, coherence, transitions)
- Expression (E): 0 to 20 marks (sentence variety, vocabulary, register, tone)
- Mechanical Accuracy (MA): 0 to 10 marks (ringing errors in spelling, punctuation, tense, subject-verb concord — deduct 1/2 mark per error, rounded to integer)
Provide 3 to 6 realistic red-pen ('error') and green-pen ('credit') annotations.
If marking numbered text lines, match 'highlightText' to an EXACT substring of the specified 0-based 'lineIndex'.
If marking uploaded handwritten script page images, set 'pageIndex' (0-based page number), 'imageX' (12..88), and 'imageY' (12..88) percentages where the margin tag should sit and quote the visible phrase in 'highlightText'.
Provide 2 to 4 actionable WAEC errorNotes (with concise 'category' <= 5 words and no trailing colon, and short 'marksImpact' badge like '+2 marks' or '+3 marks' under 12 chars) and a concise 2-3 sentence examinerSummary suitable for a 90-second voice note.`
        : `You are a senior Ghanaian WAEC Chief Examiner marking ${exam} Core Mathematics Paper 2.
Apply the official WAEC M1 / A1 / B1 marking scheme strictly:
- Break the candidate's working into 3 to 6 logical steps ('mathsSteps'), each with code 'M1' (method), 'A1' (accuracy), or 'B1' (independent mark), awarded integer (0..maxMarks), maxMarks (1..4), workingSummary, and examiner note.
- Provide 3 to 6 realistic red-pen ('error') and green-pen ('credit') annotations using WAEC margin tags like '✓ M1', '✗ A0', 'B1', 'Sign err'.
- If marking numbered text lines, match 'highlightText' to an EXACT substring of the specified 0-based 'lineIndex'.
- If marking uploaded handwritten script page images, set 'pageIndex' (0-based page number), 'imageX' (12..88), and 'imageY' (12..88) percentages where the margin tag should sit.
- Provide 2 to 4 actionable WAEC errorNotes (with concise 'category' <= 5 words and no trailing colon, and short 'marksImpact' badge like '+2 marks' or '+1 mark' under 12 chars) and a concise 2-3 sentence examinerSummary suitable for a 90-second voice note.`;

      const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        {
          text: `Exam: ${exam}\nSubject: ${subject}\nWAEC Question Prompt:\n${question}\n\n${
            sheetLines.length > 0
              ? `Candidate Answer Sheet (0-based line indices):\n${sheetLines
                  .map((line, idx) => `[${idx}] ${line}`)
                  .join('\n')}`
              : parsedImages.length > 1
                ? `Candidate Answer Sheet is attached as ${parsedImages.length} sequential handwritten page images (Page 1 = pageIndex 0 through Page ${parsedImages.length} = pageIndex ${parsedImages.length - 1}). Read every page carefully and mark strictly against the WAEC marking scheme.`
                : 'Candidate Answer Sheet is attached as an image (pageIndex 0). Read the handwriting carefully and mark strictly against the WAEC marking scheme.'
          }`,
        },
      ];

      parsedImages.forEach((img, idx) => {
        if (parsedImages.length > 1) {
          userParts.push({ text: `--- Page ${idx + 1} of ${parsedImages.length} (pageIndex: ${idx}) ---` });
        }
        userParts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.data,
          },
        });
      });

      const responseSchema = isEnglish
        ? {
            type: Type.OBJECT,
            properties: {
              coema: {
                type: Type.OBJECT,
                properties: {
                  content: { type: Type.INTEGER },
                  organisation: { type: Type.INTEGER },
                  expression: { type: Type.INTEGER },
                  mechanicalAccuracy: { type: Type.INTEGER },
                },
                required: ['content', 'organisation', 'expression', 'mechanicalAccuracy'],
              },
              annotations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lineIndex: { type: Type.INTEGER },
                    highlightText: { type: Type.STRING },
                    marginTag: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ['error', 'credit'] },
                    comment: { type: Type.STRING },
                    imageX: { type: Type.INTEGER },
                    imageY: { type: Type.INTEGER },
                    pageIndex: { type: Type.INTEGER },
                  },
                  required: ['lineIndex', 'highlightText', 'marginTag', 'type', 'comment'],
                },
              },
              errorNotes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    issue: { type: Type.STRING },
                    howToGainMarks: { type: Type.STRING },
                    marksImpact: { type: Type.STRING },
                  },
                  required: ['category', 'issue', 'howToGainMarks', 'marksImpact'],
                },
              },
              examinerSummary: { type: Type.STRING },
            },
            required: ['coema', 'annotations', 'errorNotes', 'examinerSummary'],
          }
        : {
            type: Type.OBJECT,
            properties: {
              mathsSteps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepLabel: { type: Type.STRING },
                    workingSummary: { type: Type.STRING },
                    code: { type: Type.STRING, enum: ['M1', 'A1', 'B1'] },
                    awarded: { type: Type.INTEGER },
                    maxMarks: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['stepLabel', 'workingSummary', 'code', 'awarded', 'maxMarks', 'note'],
                },
              },
              annotations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lineIndex: { type: Type.INTEGER },
                    highlightText: { type: Type.STRING },
                    marginTag: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ['error', 'credit'] },
                    comment: { type: Type.STRING },
                    imageX: { type: Type.INTEGER },
                    imageY: { type: Type.INTEGER },
                    pageIndex: { type: Type.INTEGER },
                  },
                  required: ['lineIndex', 'highlightText', 'marginTag', 'type', 'comment'],
                },
              },
              errorNotes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    issue: { type: Type.STRING },
                    howToGainMarks: { type: Type.STRING },
                    marksImpact: { type: Type.STRING },
                  },
                  required: ['category', 'issue', 'howToGainMarks', 'marksImpact'],
                },
              },
              examinerSummary: { type: Type.STRING },
            },
            required: ['mathsSteps', 'annotations', 'errorNotes', 'examinerSummary'],
          };

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: userParts }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = aiResponse.text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'AI draft marking returned an empty response. Please retry.',
        });
        return;
      }

      const cleanedJson = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const parsed = JSON.parse(cleanedJson) as {
        coema?: Record<string, unknown>;
        mathsSteps?: Array<Record<string, unknown>>;
        annotations?: Array<Record<string, unknown>>;
        errorNotes?: Array<Record<string, unknown>>;
        examinerSummary?: unknown;
      };

      const maxLineIndex = Math.max(0, sheetLines.length - 1);
      const maxPageIndex = Math.max(0, parsedImages.length - 1);
      const annotations = (Array.isArray(parsed.annotations) ? parsed.annotations : [])
        .slice(0, 10)
        .map((ann, idx) => {
          const highlightText = cleanStr(ann.highlightText, 120, 'Working step');
          let lineIndex = clampInt(ann.lineIndex, 0, maxLineIndex, 0);
          if (sheetLines.length > 0 && highlightText) {
            const needle = highlightText.toLowerCase();
            if (!sheetLines[lineIndex]?.toLowerCase().includes(needle)) {
              const matchedIdx = sheetLines.findIndex((line) =>
                line.toLowerCase().includes(needle)
              );
              if (matchedIdx !== -1) {
                lineIndex = matchedIdx;
              }
            }
          }
          const base: Record<string, unknown> = {
            id: `ai-ann-${Date.now()}-${idx}`,
            lineIndex,
            highlightText,
            marginTag: cleanStr(ann.marginTag, 24, ann.type === 'credit' ? 'C✓' : 'MA -½'),
            type: ann.type === 'credit' ? 'credit' : 'error',
            comment: cleanStr(ann.comment, 300, 'Reviewed against WAEC marking scheme.'),
          };
          if (parsedImages.length > 0) {
            base.imageX = clampInt(ann.imageX, 10, 90, 22 + ((idx * 17) % 60));
            base.imageY = clampInt(ann.imageY, 10, 90, 18 + ((idx * 19) % 64));
            base.pageIndex = clampInt(ann.pageIndex, 0, maxPageIndex, idx % parsedImages.length);
          }
          return base;
        });

      const errorNotes = (Array.isArray(parsed.errorNotes) ? parsed.errorNotes : [])
        .slice(0, 6)
        .map((note, idx) => ({
          id: `ai-note-${Date.now()}-${idx}`,
          category: cleanStr(note.category, 64, isEnglish ? 'Mechanical Accuracy' : 'Method Step').replace(/:\s*$/, ''),
          issue: cleanStr(note.issue, 300, 'Review step alignment with the WAEC rubric.'),
          howToGainMarks: cleanStr(note.howToGainMarks, 350, 'Show clear intermediate steps and proofread carefully.'),
          marksImpact: cleanStr(note.marksImpact, 16, '+2 marks'),
        }));

      const coema = isEnglish
        ? {
            content: clampInt(parsed.coema?.content, 0, 10, 6),
            organisation: clampInt(parsed.coema?.organisation, 0, 10, 6),
            expression: clampInt(parsed.coema?.expression, 0, 20, 12),
            mechanicalAccuracy: clampInt(parsed.coema?.mechanicalAccuracy, 0, 10, 6),
          }
        : undefined;

      const mathsSteps = !isEnglish
        ? (Array.isArray(parsed.mathsSteps) ? parsed.mathsSteps : [])
            .slice(0, 8)
            .map((step, idx) => {
              const maxMarks = clampInt(step.maxMarks, 1, 5, 2);
              const code =
                step.code === 'M1' || step.code === 'A1' || step.code === 'B1' ? step.code : 'M1';
              return {
                id: `ai-step-${Date.now()}-${idx}`,
                stepLabel: cleanStr(step.stepLabel, 80, `Step ${idx + 1}`),
                workingSummary: cleanStr(step.workingSummary, 160, 'Candidate working step'),
                code,
                awarded: clampInt(step.awarded, 0, maxMarks, 1),
                maxMarks,
                note: cleanStr(step.note, 260, 'Examiner check recommended.'),
              };
            })
        : undefined;

      const examinerSummary = cleanStr(
        parsed.examinerSummary,
        1000,
        'AI draft review completed. Verify red-pen marks and record your 90-second voice summary before returning to the candidate.'
      );

      res.json({
        coema,
        mathsSteps,
        annotations,
        errorNotes,
        examinerSummary,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown AI service error';
      console.error('AI draft-marks error:', message);
      res.status(502).json({
        error: 'Unable to generate AI draft marks right now. Please retry or submit for manual examiner review.',
      });
    }
  });

  // Quick Quiz Lead Magnet: Live AI WAEC/NaCCA Paper 2 Question Generation
  app.post('/api/quick-quiz/generate', async (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const verifiedCaller = token ? await verifyFirebaseIdToken(token) : null;
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const rateBucketKey = verifiedCaller ? `qq-gen-uid:${verifiedCaller.uid}` : `qq-gen-ip:${clientIp}`;

    if (!checkRateLimit(rateBucketKey, 30)) {
      res.status(429).json({
        error: 'Too many Quick Quiz questions generated in a short time. Please wait a minute and try again.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'AI question generator is not configured on this server yet.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      educationLevel?: unknown;
      selectedSubject?: unknown;
      avoidTopics?: unknown;
    };

    if (!isValidEducationLevel(body.educationLevel)) {
      res.status(400).json({ error: 'Select a valid education level (JHS, SHS, or NovDec).' });
      return;
    }

    if (!isValidSubjectForLevel(body.educationLevel, body.selectedSubject)) {
      res.status(400).json({
        error: `Selected subject is not valid for ${body.educationLevel}.`,
      });
      return;
    }

    const educationLevel = body.educationLevel;
    const selectedSubject = body.selectedSubject;
    const examTier = getExamTierForLevel(educationLevel);
    const avoidTopics = Array.isArray(body.avoidTopics)
      ? body.avoidTopics
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(-6)
          .map((item) => item.trim().slice(0, 80))
      : [];

    const syllabusStandard =
      educationLevel === 'JHS (BECE)'
        ? 'Ghanaian NaCCA Common Core Programme & WAEC BECE Paper 2 theory standard for JHS 1-3 candidates'
        : educationLevel === 'Remedial / NovDec (WASSCE Private)'
          ? 'WAEC WASSCE Private (NovDec) Ghana Paper 2 theory standard for private/remedial candidates'
          : 'Ghanaian NaCCA SHS & WAEC WASSCE (May/June) Paper 2 theory standard for SHS candidates';

    const systemInstruction = [
      'You are a Chief WAEC / NaCCA Paper 2 Examiner in Ghana creating one authentic, high-impact 5-minute sprint theory question.',
      `Strictly align the question to: ${syllabusStandard}.`,
      `Education Level: ${educationLevel}. Subject: ${selectedSubject}. Exam Tier: ${examTier}.`,
      'Rules:',
      '1. Generate ONE realistic Paper 2 theory question that a student can solve on paper in 5 minutes (typically 5 to 12 marks; e.g., 6, 8, or 10 marks).',
      '2. Do NOT generate multiple-choice (A/B/C/D) questions. It MUST require written workings, structured explanation, diagram/formula steps, or a short focused English Paper 2 paragraph/summary/comprehension task.',
      '3. Format math/science formulas using clean Unicode characters (x², x³, √, ÷, ×, ≤, ≥, °, π, H₂O, CO₂) — NEVER use raw LaTeX backslashes or dollar signs ($...$).',
      '4. Use clear line breaks between sub-parts like (a) and (b) so it reads cleanly on a small Android phone screen.',
      '5. Provide a concise, practical WAEC examiner hint that guides the student on the right method or marking point WITHOUT revealing the final answer.',
      '6. Return strictly valid JSON matching the requested schema.',
    ].join('\n');

    const userPrompt = [
      `Create a fresh ${examTier} Paper 2 sprint question for ${educationLevel} — ${selectedSubject}.`,
      avoidTopics.length > 0
        ? `Pick a DIFFERENT syllabus topic than these recent topics: ${avoidTopics.join(', ')}.`
        : 'Pick a high-frequency WAEC examination topic that students commonly lose marks on.',
      `Random seed for variety: ${crypto.randomBytes(4).toString('hex')}.`,
    ].join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              topic: { type: Type.STRING },
              question: { type: Type.STRING },
              marks: { type: Type.INTEGER },
              hint: { type: Type.STRING },
            },
            required: ['topic', 'question', 'marks', 'hint'],
          },
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = aiResponse.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI returned an empty question. Please tap Try Another Topic.' });
        return;
      }

      const cleanedJson = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const parsed = JSON.parse(cleanedJson) as {
        topic?: unknown;
        question?: unknown;
        marks?: unknown;
        hint?: unknown;
      };

      const topic = cleanStr(parsed.topic, 100);
      const question = cleanStr(parsed.question, 1400);
      const hint = cleanStr(parsed.hint, 450);
      const marks = clampInt(parsed.marks, 4, 20, 8);

      if (!topic || question.length < 15 || !hint) {
        res.status(502).json({
          error: 'Generated question was incomplete. Tap Try Another Topic to generate another.',
        });
        return;
      }

      res.json({
        topic,
        question,
        marks,
        hint,
      });
    } catch (err) {
      console.error('Quick Quiz generate error:', err instanceof Error ? err.message : err);
      res.status(502).json({
        error: 'Could not reach the AI question generator right now. Check your connection and retry.',
      });
    }
  });

  // Quick Quiz Lead Magnet: Instant AI Paper 2 Marking + Examiner Voice Note Script
  app.post('/api/quick-quiz/mark', async (req: Request, res: Response) => {
    const token = getBearerToken(req);
    const verifiedCaller = token ? await verifyFirebaseIdToken(token) : null;
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      educationLevel?: unknown;
      selectedSubject?: unknown;
      topic?: unknown;
      question?: unknown;
      marks?: unknown;
      imageDataUrl?: unknown;
      leadPhone?: unknown;
      elapsedSeconds?: unknown;
    };

    // Anonymous visitors must provide a valid Ghana mobile/WhatsApp number to unlock free marking
    let normalizedLeadPhone: string | null = null;
    if (!verifiedCaller) {
      const phoneCheck = validateGhanaLeadPhone(typeof body.leadPhone === 'string' ? body.leadPhone : '');
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
      normalizedLeadPhone = phoneCheck.normalized;
    } else if (typeof body.leadPhone === 'string' && body.leadPhone.trim().length > 0) {
      const phoneCheck = validateGhanaLeadPhone(body.leadPhone);
      if (phoneCheck.valid) {
        normalizedLeadPhone = phoneCheck.normalized;
      }
    }

    const rateBucketKey = verifiedCaller
      ? `qq-mark-uid:${verifiedCaller.uid}`
      : `qq-mark-ip:${clientIp}`;
    if (!checkRateLimit(rateBucketKey, 12)) {
      res.status(429).json({
        error: 'Too many Quick Quiz marking attempts right now. Sign in or wait a few minutes to continue.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'AI marking service is not configured on this server yet.',
      });
      return;
    }

    if (!isValidEducationLevel(body.educationLevel)) {
      res.status(400).json({ error: 'Invalid education level.' });
      return;
    }
    if (!isValidSubjectForLevel(body.educationLevel, body.selectedSubject)) {
      res.status(400).json({ error: 'Invalid subject for the selected education level.' });
      return;
    }

    const educationLevel = body.educationLevel;
    const selectedSubject = body.selectedSubject;
    const examTier = getExamTierForLevel(educationLevel);
    const topic = cleanStr(body.topic, 120, selectedSubject);
    const question = cleanStr(body.question, 1500);
    const maxMarks = clampInt(body.marks, 4, 20, 8);
    const elapsedSeconds = clampInt(body.elapsedSeconds, 0, 3600, 0);

    if (question.length < 10) {
      res.status(400).json({ error: 'Question context is missing.' });
      return;
    }

    if (typeof body.imageDataUrl !== 'string' || body.imageDataUrl.length === 0) {
      res.status(400).json({ error: 'Snap or upload a clear photo of your handwritten work first.' });
      return;
    }
    if (body.imageDataUrl.length > 5_000_000) {
      res.status(400).json({ error: 'Photo is too large. Please retake with standard resolution.' });
      return;
    }

    const imgMatch = IMAGE_DATA_URL_REGEX.exec(body.imageDataUrl);
    if (!imgMatch) {
      res.status(400).json({ error: 'Uploaded work must be a valid JPEG, PNG, or WebP photo.' });
      return;
    }

    const mimeType = imgMatch[1] === 'jpg' ? 'image/jpeg' : `image/${imgMatch[1]}`;
    const base64Data = imgMatch[2];

    const systemInstruction = [
      'You are an experienced Ghanaian WAEC / NaCCA Paper 2 Examiner grading a student\'s handwritten 5-minute sprint photo.',
      `Exam Tier: ${examTier} (${educationLevel}). Subject: ${selectedSubject}. Topic: ${topic}. Maximum Marks: ${maxMarks}.`,
      'Grading Discipline:',
      '1. Inspect the actual handwritten photo honestly and carefully. If the handwriting is blank, unreadable, or completely unrelated to the question, award 0 and clearly explain why in the summary and voiceFeedbackScript.',
      '2. Award marks strictly out of the question maximum using authentic WAEC rubric codes:',
      '   - Maths/Physics/Chemistry calculations: M1 (Method), A1 (Accuracy), B1 (Independent mark).',
      '   - English Language: C (Content), O (Organisation), E (Expression), MA (Mechanical Accuracy).',
      '   - Science/Social Studies/RME/ICT/Economics/Government/Biology theory: K (Knowledge/Definition), A (Application/Explanation), E (Example/Diagram).',
      '3. Ensure the sum of rubricBreakdown awarded values equals scoreAwarded, and sum of rubricBreakdown maxMarks equals maxMarks.',
      `4. projectedGrade: ${examTier === 'BECE' ? 'BECE grade 1 to 9 (e.g., "Grade 1 (Highest)" through "Grade 9")' : 'WASSCE grade A1, B2, B3, C4, C5, C6, D7, E8, or F9'}.`,
      '5. annotations: Provide 2 to 5 red/green margin annotations positioned at realistic imageX (12-88) and imageY (12-88) percentages on the uploaded photo.',
      '6. voiceFeedbackScript: Write a warm, encouraging 55-90 word spoken examiner voice note in clear Ghanaian English addressing the student directly ("Well done for attempting...", praising one specific strength, correcting the exact mistake, and telling them how to score full marks on WAEC day).',
      '7. Return strictly valid JSON matching the schema.',
    ].join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const aiResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Question (${maxMarks} Marks):\n${question}\n\nPlease mark the student's handwritten attempt in the attached photo.`,
              },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scoreAwarded: { type: Type.INTEGER },
              projectedGrade: { type: Type.STRING },
              summary: { type: Type.STRING },
              rubricBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    code: { type: Type.STRING },
                    criterion: { type: Type.STRING },
                    awarded: { type: Type.INTEGER },
                    maxMarks: { type: Type.INTEGER },
                    note: { type: Type.STRING },
                  },
                  required: ['code', 'criterion', 'awarded', 'maxMarks', 'note'],
                },
              },
              annotations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    marginTag: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ['correct', 'error', 'warning'] },
                    comment: { type: Type.STRING },
                    imageX: { type: Type.INTEGER },
                    imageY: { type: Type.INTEGER },
                  },
                  required: ['marginTag', 'type', 'comment', 'imageX', 'imageY'],
                },
              },
              errorNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              voiceFeedbackScript: { type: Type.STRING },
            },
            required: [
              'scoreAwarded',
              'projectedGrade',
              'summary',
              'rubricBreakdown',
              'annotations',
              'errorNotes',
              'voiceFeedbackScript',
            ],
          },
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const rawText = aiResponse.text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI marking returned an empty response. Please retry.' });
        return;
      }

      const cleanedJson = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const parsed = JSON.parse(cleanedJson) as {
        scoreAwarded?: unknown;
        projectedGrade?: unknown;
        summary?: unknown;
        rubricBreakdown?: Array<Record<string, unknown>>;
        annotations?: Array<Record<string, unknown>>;
        errorNotes?: unknown[];
        voiceFeedbackScript?: unknown;
      };

      const rubricBreakdown = (Array.isArray(parsed.rubricBreakdown) ? parsed.rubricBreakdown : [])
        .slice(0, 8)
        .map((item, idx) => {
          const itemMax = clampInt(item.maxMarks, 1, maxMarks, 2);
          return {
            code: cleanStr(item.code, 12, `P${idx + 1}`),
            criterion: cleanStr(item.criterion, 100, `Marking Point ${idx + 1}`),
            awarded: clampInt(item.awarded, 0, itemMax, 0),
            maxMarks: itemMax,
            note: cleanStr(item.note, 240, 'Checked against WAEC Paper 2 rubric.'),
          };
        });

      const scoreAwarded = clampInt(parsed.scoreAwarded, 0, maxMarks, 0);
      const annotations = (Array.isArray(parsed.annotations) ? parsed.annotations : [])
        .slice(0, 6)
        .map((ann, idx) => ({
          id: `qq-ann-${Date.now()}-${idx}`,
          marginTag: cleanStr(ann.marginTag, 18, ann.type === 'correct' ? '✓ M1' : '✗ Check'),
          type:
            ann.type === 'correct' || ann.type === 'warning' || ann.type === 'error'
              ? ann.type
              : ('error' as const),
          comment: cleanStr(ann.comment, 260, 'Review this step carefully.'),
          imageX: clampInt(ann.imageX, 12, 88, 22 + ((idx * 17) % 58)),
          imageY: clampInt(ann.imageY, 12, 88, 18 + ((idx * 19) % 62)),
        }));

      const errorNotes = (Array.isArray(parsed.errorNotes) ? parsed.errorNotes : [])
        .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
        .slice(0, 5)
        .map((n) => n.trim().slice(0, 260));

      const summary = cleanStr(
        parsed.summary,
        500,
        'Your handwritten response has been reviewed against WAEC Paper 2 standards.'
      );
      const voiceFeedbackScript = cleanStr(
        parsed.voiceFeedbackScript,
        900,
        `Well done for attempting this ${selectedSubject} question. You scored ${scoreAwarded} out of ${maxMarks}. Review each red-pen note on your paper to lock in full WAEC method marks.`
      );
      const projectedGrade = cleanStr(
        parsed.projectedGrade,
        24,
        examTier === 'BECE' ? 'Grade 3' : 'B3'
      );

      const maskedPhone = normalizedLeadPhone
        ? `${normalizedLeadPhone.slice(0, 3)}***${normalizedLeadPhone.slice(-4)}`
        : null;
      console.info(
        '[RedPen GH Quick Quiz Marked]',
        JSON.stringify({
          educationLevel,
          selectedSubject,
          topic,
          scoreAwarded,
          maxMarks,
          elapsedSeconds,
          authenticated: Boolean(verifiedCaller),
          leadPhoneMasked: maskedPhone,
        })
      );

      res.json({
        scoreAwarded,
        maxMarks,
        projectedGrade,
        summary,
        rubricBreakdown,
        annotations,
        errorNotes,
        voiceFeedbackScript,
      });
    } catch (err) {
      console.error('Quick Quiz mark error:', err instanceof Error ? err.message : err);
      res.status(502).json({
        error: 'Unable to mark your work right now. Please check your connection and try again.',
      });
    }
  });

  // Quick Quiz Funnel Analytics Endpoint
  app.post('/api/quick-quiz/events', (req: Request, res: Response) => {
    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    if (!checkRateLimit(`qq-evt-ip:${clientIp}`, 120)) {
      res.status(429).json({ ok: false });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const eventName = typeof body.eventName === 'string' ? body.eventName : '';
    if (!(QUICK_QUIZ_EVENT_NAMES as readonly string[]).includes(eventName)) {
      res.status(400).json({ error: 'Unknown Quick Quiz event name.' });
      return;
    }

    console.info(
      '[RedPen GH Quick Quiz Event]',
      JSON.stringify({
        eventName,
        educationLevel: cleanStr(body.education_level, 40) || undefined,
        selectedSubject: cleanStr(body.selected_subject, 40) || undefined,
        previousSubject: cleanStr(body.previous_subject, 40) || undefined,
        topic: cleanStr(body.topic, 100) || undefined,
        marks: typeof body.marks === 'number' ? clampInt(body.marks, 0, 100, 0) : undefined,
        isAuthenticated: typeof body.is_authenticated === 'boolean' ? body.is_authenticated : undefined,
        elapsedSeconds:
          typeof body.elapsed_seconds === 'number'
            ? clampInt(body.elapsed_seconds, 0, 3600, 0)
            : undefined,
        hasLeadPhone: typeof body.has_lead_phone === 'boolean' ? body.has_lead_phone : undefined,
        at: new Date().toISOString(),
      })
    );

    res.status(202).json({ ok: true });
  });

  // Live Paystack Ghana Wallet Balance
  app.get('/api/paystack/wallet', async (req: Request, res: Response) => {
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.json(toPublicWallet(false, createEmptyWalletLedger(authResult.user.uid)));
      return;
    }

    try {
      const customer = await loadPaystackCustomer(secretKey, authResult.user.email, false);
      const ledger = parseWalletLedger(
        customer?.metadata?.redpenWallet,
        authResult.user.uid
      );
      res.json(toPublicWallet(true, ledger));
    } catch (err) {
      console.error('Paystack wallet lookup failed:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Unable to load Paystack wallet balance right now.' });
    }
  });

  // Initialize a live Paystack Ghana transaction (GHS MoMo / Card)
  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const { user } = authResult;
    if (!checkRateLimit(`paystack-init:${user.uid}`, 20)) {
      res.status(429).json({
        error: 'Too many checkout attempts in a short time. Please wait a few minutes and retry.',
      });
      return;
    }

    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({
        error: 'Paystack live checkout is not configured on the server yet.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      packId?: unknown;
      paymentMethod?: unknown;
      act772Consent?: unknown;
    };

    const pack = MOMO_PACKS.find((p) => p.id === body.packId);
    if (!pack) {
      res.status(400).json({ error: 'Invalid script pack selected.' });
      return;
    }

    if (body.act772Consent !== true) {
      res.status(400).json({
        error: 'Please confirm Act 772 immediate digital service consent before paying.',
      });
      return;
    }

    const paymentMethod =
      body.paymentMethod === 'MTN MoMo' ||
      body.paymentMethod === 'Telecel Cash' ||
      body.paymentMethod === 'Card (Paystack)'
        ? body.paymentMethod
        : null;
    if (!paymentMethod) {
      res.status(400).json({ error: 'Select MTN MoMo, Telecel Cash, or Card (Paystack).' });
      return;
    }

    const reference = `rp_${user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)}_${Date.now().toString(36)}_${crypto
      .randomBytes(4)
      .toString('hex')}`;
    const callbackUrl = resolveSafeCallbackUrl(req);

    try {
      const initResp = await paystackRequest<{
        authorization_url: string;
        access_code: string;
        reference: string;
      }>(secretKey, 'POST', '/transaction/initialize', {
        email: user.email.trim().toLowerCase(),
        amount: pack.priceGhs * 100,
        currency: 'GHS',
        reference,
        channels: paymentMethod === 'Card (Paystack)' ? ['card'] : ['mobile_money'],
        ...(callbackUrl ? { callback_url: callbackUrl } : {}),
        metadata: {
          uid: user.uid,
          packId: pack.id,
          packName: pack.name,
          paymentMethod,
        },
      });

      if (!initResp.ok || !initResp.data?.access_code) {
        res.status(502).json({
          error: initResp.message || 'Paystack could not start checkout right now. Please retry.',
        });
        return;
      }

      res.json({
        ok: true,
        reference: initResp.data.reference || reference,
        access_code: initResp.data.access_code,
        authorization_url: initResp.data.authorization_url,
        packId: pack.id,
        packName: pack.name,
        amountGhs: pack.priceGhs,
      });
    } catch (err) {
      console.error('Paystack initialize error:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Unable to reach Paystack right now. Please retry.' });
    }
  });

  // Verify completed Paystack transaction server-side & idempotently credit student wallet
  app.post('/api/paystack/verify', async (req: Request, res: Response) => {
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const { user } = authResult;
    if (!checkRateLimit(`paystack-verify:${user.uid}`, 30)) {
      res.status(429).json({
        error: 'Too many verification checks. Please wait a moment and try again.',
      });
      return;
    }

    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({
        error: 'Paystack live verification is not configured on the server yet.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      reference?: unknown;
    };
    const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
    if (!PAYSTACK_REF_REGEX.test(reference)) {
      res.status(400).json({ error: 'A valid Paystack transaction reference is required.' });
      return;
    }

    try {
      const verifyResp = await paystackRequest<{
        status?: string;
        reference?: string;
        amount?: number;
        currency?: string;
        channel?: string;
        paid_at?: string;
        metadata?: Record<string, unknown>;
      }>(secretKey, 'GET', `/transaction/verify/${encodeURIComponent(reference)}`);

      if (!verifyResp.ok || !verifyResp.data) {
        res.status(502).json({
          error: verifyResp.message || 'Unable to verify transaction with Paystack.',
        });
        return;
      }

      const tx = verifyResp.data;
      if (tx.status !== 'success') {
        res.status(400).json({
          error: `Payment status is "${tx.status ?? 'pending'}". Credits are added once Paystack confirms payment.`,
        });
        return;
      }

      if (tx.currency !== 'GHS') {
        res.status(400).json({ error: 'Invalid transaction currency. Expected GHS.' });
        return;
      }

      const metaUid = typeof tx.metadata?.uid === 'string' ? tx.metadata.uid : '';
      if (metaUid !== user.uid) {
        res.status(403).json({ error: 'Forbidden: Transaction does not belong to this account.' });
        return;
      }

      const pack = MOMO_PACKS.find((p) => p.id === tx.metadata?.packId);
      if (!pack) {
        res.status(400).json({ error: 'Verified payment is missing a valid RedPen GH pack ID.' });
        return;
      }

      const expectedPesewas = pack.priceGhs * 100;
      if (Number(tx.amount) < expectedPesewas) {
        res.status(400).json({ error: 'Paid amount does not match the selected pack price.' });
        return;
      }

      const result = await withWalletLock(user.uid, async () => {
        const customer = await loadPaystackCustomer(secretKey, user.email, true);
        if (!customer) {
          throw new Error('Could not load Paystack customer record.');
        }
        const ledger = parseWalletLedger(customer.metadata?.redpenWallet, user.uid);

        if (ledger.creditedRefs.includes(reference)) {
          const existingReceipt =
            ledger.recentReceipts.find((r) => r.reference === reference) ?? {
              reference,
              packId: pack.id,
              packName: pack.name,
              amountGhs: pack.priceGhs,
              aiCredits: pack.aiCredits,
              humanCredits: pack.humanCredits,
              paidAt: tx.paid_at || new Date().toISOString(),
              channel: cleanStr(tx.channel, 32, 'paystack'),
            };
          return {
            alreadyCredited: true,
            receipt: existingReceipt,
            wallet: toPublicWallet(true, ledger),
          };
        }

        const receipt: PaystackWalletReceipt = {
          reference,
          packId: pack.id,
          packName: pack.name,
          amountGhs: pack.priceGhs,
          aiCredits: pack.aiCredits,
          humanCredits: pack.humanCredits,
          paidAt: tx.paid_at || new Date().toISOString(),
          channel: cleanStr(tx.channel, 32, 'paystack'),
        };

        const updatedLedger: RedpenPaystackWalletLedger = {
          uid: user.uid,
          creditedRefs: [...ledger.creditedRefs, reference].slice(-100),
          consumedKeys: ledger.consumedKeys,
          totalPurchasedAi: ledger.totalPurchasedAi + pack.aiCredits,
          totalPurchasedHuman: ledger.totalPurchasedHuman + pack.humanCredits,
          spentPaidAi: ledger.spentPaidAi,
          spentPaidHuman: ledger.spentPaidHuman,
          hasPurchasedAiPack: ledger.hasPurchasedAiPack || pack.aiCredits > 0,
          recentReceipts: [receipt, ...ledger.recentReceipts].slice(0, 20),
        };

        await savePaystackCustomerWallet(secretKey, customer, updatedLedger);

        return {
          alreadyCredited: false,
          receipt,
          wallet: toPublicWallet(true, updatedLedger),
        };
      });

      res.json({
        ok: true,
        ...result,
      });
    } catch (err) {
      console.error('Paystack verify error:', err instanceof Error ? err.message : err);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to verify Paystack payment right now.',
      });
    }
  });

  // Consume 1 paid server-tracked credit when submitting or upgrading a script
  app.post('/api/paystack/wallet/consume', async (req: Request, res: Response) => {
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const { user } = authResult;
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({ error: 'Paystack credit ledger is not configured on the server.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      creditType?: unknown;
      consumeKey?: unknown;
    };
    const creditType: 'ai_only' | 'human_verified' | null =
      body.creditType === 'ai_only'
        ? 'ai_only'
        : body.creditType === 'human_verified'
          ? 'human_verified'
          : null;
    const consumeKey = typeof body.consumeKey === 'string' ? body.consumeKey.trim() : '';

    if (!creditType || !CONSUME_KEY_REGEX.test(consumeKey)) {
      res.status(400).json({ error: 'Valid creditType and consumeKey are required.' });
      return;
    }

    try {
      const outcome = await withWalletLock(user.uid, async () => {
        const customer = await loadPaystackCustomer(secretKey, user.email, false);
        if (!customer) {
          return { ok: false as const, error: 'You have 0 paid credits available.' };
        }
        const ledger = parseWalletLedger(customer.metadata?.redpenWallet, user.uid);

        const existing = ledger.consumedKeys.find((entry) => entry.key === consumeKey);
        if (existing) {
          if (existing.creditType !== creditType) {
            return { ok: false as const, error: 'Credit consumption key conflict.' };
          }
          return { ok: true as const, wallet: toPublicWallet(true, ledger) };
        }

        const availableAi = Math.max(0, ledger.totalPurchasedAi - ledger.spentPaidAi);
        const availableHuman = Math.max(0, ledger.totalPurchasedHuman - ledger.spentPaidHuman);

        if (creditType === 'ai_only' && availableAi < 1) {
          return {
            ok: false as const,
            error: 'You have 0 paid AI Diagnostic credits left. Buy the AI-Only Practice Pack (GHS 45).',
          };
        }
        if (creditType === 'human_verified' && availableHuman < 1) {
          return {
            ok: false as const,
            error: 'You have 0 Human Examiner credits remaining. Purchase a pack from GHS 20.',
          };
        }

        const updatedLedger: RedpenPaystackWalletLedger = {
          ...ledger,
          consumedKeys: [...ledger.consumedKeys, { key: consumeKey, creditType }].slice(-100),
          spentPaidAi: ledger.spentPaidAi + (creditType === 'ai_only' ? 1 : 0),
          spentPaidHuman: ledger.spentPaidHuman + (creditType === 'human_verified' ? 1 : 0),
        };

        await savePaystackCustomerWallet(secretKey, customer, updatedLedger);
        return { ok: true as const, wallet: toPublicWallet(true, updatedLedger) };
      });

      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }

      res.json(outcome);
    } catch (err) {
      console.error('Paystack consume error:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Unable to apply paid credit right now. Please retry.' });
    }
  });

  // Refund a just-consumed paid credit if Firestore script creation fails immediately afterward
  app.post('/api/paystack/wallet/refund-consume', async (req: Request, res: Response) => {
    const authResult = await requireVerifiedUser(req, res);
    if (!authResult) return;

    const { user } = authResult;
    const secretKey = getPaystackSecretKey();
    if (!secretKey) {
      res.status(503).json({ error: 'Paystack credit ledger is not configured on the server.' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      consumeKey?: unknown;
    };
    const consumeKey = typeof body.consumeKey === 'string' ? body.consumeKey.trim() : '';
    if (!CONSUME_KEY_REGEX.test(consumeKey)) {
      res.status(400).json({ error: 'Valid consumeKey is required.' });
      return;
    }

    try {
      const outcome = await withWalletLock(user.uid, async () => {
        const customer = await loadPaystackCustomer(secretKey, user.email, false);
        if (!customer) {
          return {
            ok: true,
            refunded: false,
            wallet: toPublicWallet(true, createEmptyWalletLedger(user.uid)),
          };
        }
        const ledger = parseWalletLedger(customer.metadata?.redpenWallet, user.uid);
        const match = ledger.consumedKeys.find((entry) => entry.key === consumeKey);
        if (!match) {
          return {
            ok: true,
            refunded: false,
            wallet: toPublicWallet(true, ledger),
          };
        }

        const updatedLedger: RedpenPaystackWalletLedger = {
          ...ledger,
          consumedKeys: ledger.consumedKeys.filter((entry) => entry.key !== consumeKey),
          spentPaidAi:
            match.creditType === 'ai_only'
              ? Math.max(0, ledger.spentPaidAi - 1)
              : ledger.spentPaidAi,
          spentPaidHuman:
            match.creditType === 'human_verified'
              ? Math.max(0, ledger.spentPaidHuman - 1)
              : ledger.spentPaidHuman,
        };

        await savePaystackCustomerWallet(secretKey, customer, updatedLedger);
        return {
          ok: true,
          refunded: true,
          wallet: toPublicWallet(true, updatedLedger),
        };
      });

      res.json(outcome);
    } catch (err) {
      console.error('Paystack refund-consume error:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Unable to restore paid credit right now.' });
    }
  });

  // Mount Vite middleware in dev or serve built assets in production
  const publicWellKnownPath = path.resolve(__dirname, 'public', '.well-known');

  if (!isProd) {
    app.use('/.well-known', express.static(publicWellKnownPath));
    app.use('/.well-known', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'Well-known resource not found.' });
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
        fallthrough: true,
      })
    );
    app.use(
      express.static(distPath, {
        dotfiles: 'allow',
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        },
      })
    );
    app.use('/.well-known', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'Well-known resource not found.' });
    });
    app.use('/assets', (_req: Request, res: Response) => {
      res.status(404).type('text/plain').send('Asset not found.');
    });
    app.get(['/robots.txt', '/llms.txt'], (_req: Request, res: Response) => {
      res.status(404).type('text/plain').send('Not found.');
    });
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RedPen GH server listening on http://0.0.0.0:${PORT} (mode: ${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
