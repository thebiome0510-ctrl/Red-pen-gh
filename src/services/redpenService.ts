import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ADMIN_EMAIL, auth, db } from '../firebase';
import {
  FREE_AI_DIAGNOSTIC_CREDITS,
  isAdminEmail,
} from '../config/businessInfo';
export { isAdminEmail };
import type {
  AdminExaminerRecord,
  AdminPayoutBatch,
  AiDraftMarksResponse,
  AuthorizedExaminerRecord,
  AuthorizedExaminerStatus,
  CoemaScores,
  ErrorNote,
  ExamType,
  ExaminerQueueItem,
  MarkingMode,
  MathsStep,
  ReferralRecord,
  ReferralStatus,
  ScriptAnnotation,
  ScriptSheetContent,
  StudentScript,
  SubjectType,
  SupportMessage,
  SupportTopic,
  TrainingLogRecord,
  UserProfile,
  WeakArea,
} from '../types/redpen';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';
import {
  MAX_MULTI_PAGE_ITEM_CHARS,
  MAX_SCRIPT_PAGES,
  MAX_SINGLE_PAGE_CHARS,
  MAX_TOTAL_IMAGES_CHARS,
  normalizeScriptImageUrls,
} from '../utils/compressionBudget';
import {
  emailToAuthExaminerId,
  generateExaminerCode,
  normalizeExaminerEmail,
  resolveEffectiveRole,
} from '../utils/examinerOnboarding';
import { isBrowserOnline, isFirestoreOfflineError } from '../utils/offlineState';
import { generateReferralCode, normalizeReferralCodeInput } from '../utils/referrals';
import {
  isValidEducationLevel,
  isValidSubjectForLevel,
} from '../utils/quickQuizConfig';
import type { EducationLevel } from '../utils/quickQuizConfig';
import { deriveWeakAreasFromScripts } from '../utils/markingLogic';
export { deriveWeakAreasFromScripts };

function toDate(ts: unknown): Date | null {
  if (ts instanceof Timestamp) return ts.toDate();
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: unknown }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate();
  }
  return null;
}

export function formatRelativeLabel(ts: unknown, prefix = ''): string {
  const date = toDate(ts);
  if (!date) return prefix ? `${prefix} just now` : 'Just now';
  const diffMin = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (diffMin < 1) return prefix ? `${prefix} just now` : 'Just now';
  if (diffMin < 60) return prefix ? `${prefix} ${diffMin}m ago` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return prefix ? `${prefix} ${diffHr}h ago` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return prefix ? `${prefix} ${diffDays}d ago` : `${diffDays}d ago`;
}

export function formatSlaLeft(createdAt: unknown, status: 'in_review' | 'marked'): string {
  if (status === 'marked') return 'Completed';
  const date = toDate(createdAt);
  if (!date) return '24h left';
  const elapsedHours = (Date.now() - date.getTime()) / (1000 * 60 * 60);
  const remaining = Math.max(1, Math.ceil(24 - elapsedHours));
  return `${remaining}h left`;
}

function mapUserProfileFromData(
  uid: string,
  emailFallback: string,
  displayNameFallback: string,
  data: Record<string, unknown> | null | undefined,
  roleOverride?: UserProfile['role'],
  examinerStatusOverride?: UserProfile['examinerStatus'],
  extra?: Partial<UserProfile>
): UserProfile {
  const displayName = String(data?.displayName ?? displayNameFallback);
  const aiCredits =
    typeof data?.aiCredits === 'number' ? data.aiCredits : FREE_AI_DIAGNOSTIC_CREDITS;
  const humanCredits = typeof data?.humanCredits === 'number' ? data.humanCredits : 0;
  const referralCode =
    typeof data?.referralCode === 'string' && data.referralCode.trim().length > 0
      ? data.referralCode.trim()
      : generateReferralCode(displayName, uid);

  return {
    uid,
    email: String(data?.email ?? emailFallback),
    displayName,
    role: roleOverride ?? ((data?.role as UserProfile['role']) ?? 'student'),
    examinerStatus:
      examinerStatusOverride ?? ((data?.examinerStatus as UserProfile['examinerStatus']) ?? 'none'),
    examinerCode:
      extra?.examinerCode ??
      (typeof data?.examinerCode === 'string' ? data.examinerCode : undefined),
    subjectSpecialty:
      extra?.subjectSpecialty ?? (data?.subjectSpecialty as SubjectType | undefined),
    ntcLicenseNumber:
      extra?.ntcLicenseNumber ??
      (typeof data?.ntcLicenseNumber === 'string' ? data.ntcLicenseNumber : undefined),
    region:
      extra?.region ?? (typeof data?.region === 'string' ? data.region : undefined),
    momoNetwork:
      extra?.momoNetwork ?? (data?.momoNetwork as 'MTN MoMo' | 'Telecel Cash' | undefined),
    momoNumber:
      extra?.momoNumber ??
      (typeof data?.momoNumber === 'string' && data.momoNumber.trim().length > 0
        ? data.momoNumber.trim()
        : undefined),
    aiCredits,
    humanCredits,
    credits: aiCredits + humanCredits,
    freeEnglishDiagnosticUsed: Boolean(data?.freeEnglishDiagnosticUsed),
    freeMathsDiagnosticUsed: Boolean(data?.freeMathsDiagnosticUsed),
    hasPurchasedAiPack: Boolean(data?.hasPurchasedAiPack),
    referralCode,
    referredByCode:
      typeof data?.referredByCode === 'string' && data.referredByCode.trim().length > 0
        ? data.referredByCode.trim()
        : undefined,
    notifyOnScriptMarked: Boolean(data?.notifyOnScriptMarked),
    educationLevel: isValidEducationLevel(data?.educationLevel)
      ? data.educationLevel
      : undefined,
    selectedSubject:
      isValidEducationLevel(data?.educationLevel) &&
      isValidSubjectForLevel(data.educationLevel, data?.selectedSubject)
        ? data.selectedSubject
        : undefined,
  };
}

/**
 * Ensures the authenticated Google user has a persisted /users/{uid} profile in Firestore.
 * - Bootstrapped admin (emmanueloffei0510@gmail.com) gets 'admin' role.
 * - Any email pre-added by Admin in /authorizedExaminers/{emailKey} (not revoked) is
 *   automatically assigned 'examiner' role and activated atomically on login.
 * - All other public signups strictly default to 'student' (and revoked examiners are downgraded).
 * - New and migrated profiles receive the lifetime cap of 2 free AI-only checks (1 English COEMA + 1 Core Maths M1/A1) and 0 Human Examiner credits.
 */
export function buildFallbackUserProfile(
  user: User,
  pendingReferredByCode?: string | null
): UserProfile {
  const adminAccount = isAdminEmail(user.email);
  const emailLower = normalizeExaminerEmail(user.email || '').slice(0, 150);
  const defaultDisplayName = (
    (user.displayName || '').trim() ||
    emailLower.split('@')[0] ||
    'RedPen Candidate'
  ).slice(0, 100);
  const ownReferralCode = generateReferralCode(defaultDisplayName, user.uid);
  const cleanedReferredBy = normalizeReferralCodeInput(pendingReferredByCode);
  const effectiveReferredBy =
    cleanedReferredBy && cleanedReferredBy !== ownReferralCode ? cleanedReferredBy : undefined;

  return {
    uid: user.uid,
    email: emailLower,
    displayName: defaultDisplayName,
    role: adminAccount ? 'admin' : 'student',
    examinerStatus: adminAccount ? 'verified' : 'none',
    ...(adminAccount
      ? {
          examinerCode: 'EX-GH-001',
          subjectSpecialty: 'English Language Paper 2' as SubjectType,
          region: 'Greater Accra',
          momoNetwork: 'MTN MoMo' as const,
        }
      : {}),
    aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
    humanCredits: 0,
    credits: FREE_AI_DIAGNOSTIC_CREDITS,
    freeEnglishDiagnosticUsed: false,
    freeMathsDiagnosticUsed: false,
    hasPurchasedAiPack: false,
    referralCode: ownReferralCode,
    referredByCode: effectiveReferredBy,
    notifyOnScriptMarked: false,
  };
}

export interface EnsureUserProfileResult {
  profile: UserProfile;
  synced: boolean;
}

export async function ensureUserProfileWithStatus(
  user: User,
  pendingReferredByCode?: string | null
): Promise<EnsureUserProfileResult> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const adminAccount = isAdminEmail(user.email);
  const emailLower = normalizeExaminerEmail(user.email || '').slice(0, 150);
  const defaultDisplayName = (
    (user.displayName || '').trim() ||
    emailLower.split('@')[0] ||
    'RedPen Candidate'
  ).slice(0, 100);
  const ownReferralCode = generateReferralCode(defaultDisplayName, user.uid);
  const cleanedReferredBy = normalizeReferralCodeInput(pendingReferredByCode);
  const effectiveReferredBy =
    cleanedReferredBy && cleanedReferredBy !== ownReferralCode ? cleanedReferredBy : undefined;
  const emailKey = !adminAccount && emailLower ? emailToAuthExaminerId(emailLower) : '';

  try {
    const authRef = emailKey ? doc(db, 'authorizedExaminers', emailKey) : null;
    const [snap, preloadedAuthSnap] = await Promise.all([
      getDoc(userRef),
      authRef
        ? getDoc(authRef).catch(async (authErr) => {
            if (isFirestoreOfflineError(authErr) || !isBrowserOnline()) {
              try {
                return await getDocFromCache(authRef);
              } catch {
                return null;
              }
            }
            return null;
          })
        : Promise.resolve(null),
    ]);

    // One-time migration for legacy profiles missing Dual-Credit fields
    if (snap.exists()) {
      const rawData = snap.data() as Record<string, unknown>;
      if (typeof rawData.aiCredits !== 'number') {
        const refCode =
          typeof rawData.referralCode === 'string' && rawData.referralCode.trim().length > 0
            ? rawData.referralCode.trim()
            : generateReferralCode(String(rawData.displayName ?? defaultDisplayName), user.uid);
        await updateDoc(userRef, {
          aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
          humanCredits: 0,
          credits: FREE_AI_DIAGNOSTIC_CREDITS,
          freeEnglishDiagnosticUsed: false,
          freeMathsDiagnosticUsed: false,
          hasPurchasedAiPack: false,
          referralCode: refCode,
          updatedAt: serverTimestamp(),
        });
      } else if (typeof rawData.referralCode !== 'string' || !rawData.referralCode.trim()) {
        await updateDoc(userRef, {
          referralCode: generateReferralCode(String(rawData.displayName ?? defaultDisplayName), user.uid),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // 1. Admin account bootstrap
    if (adminAccount) {
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email: emailLower,
          displayName: defaultDisplayName,
          role: 'admin',
          examinerStatus: 'verified',
          examinerCode: 'EX-GH-001',
          subjectSpecialty: 'English Language Paper 2',
          region: 'Greater Accra',
          momoNetwork: 'MTN MoMo',
          aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
          humanCredits: 0,
          credits: FREE_AI_DIAGNOSTIC_CREDITS,
          freeEnglishDiagnosticUsed: false,
          freeMathsDiagnosticUsed: false,
          hasPurchasedAiPack: false,
          referralCode: ownReferralCode,
          ...(effectiveReferredBy ? { referredByCode: effectiveReferredBy } : {}),
          notifyOnScriptMarked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const exRef = doc(db, 'verifiedExaminers', user.uid);
      const exSnap = await getDoc(exRef);
      if (!exSnap.exists()) {
        await setDoc(exRef, {
          uid: user.uid,
          email: emailLower,
          examinerCode: 'EX-GH-001',
          name: defaultDisplayName,
          subjectSpecialty: 'English Language Paper 2',
          region: 'Greater Accra',
          momoNetwork: 'MTN MoMo',
          status: 'verified',
          scriptsMarkedToday: 0,
          scriptsMarkedTotal: 0,
          avgTurnaroundHours: 6.5,
          qaAccuracyPct: 99,
          pendingPayoutGhs: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      return {
        profile: mapUserProfileFromData(
          user.uid,
          emailLower,
          defaultDisplayName,
          data,
          'admin',
          'verified',
          {
            examinerCode:
              typeof data?.examinerCode === 'string' ? data.examinerCode : 'EX-GH-001',
            subjectSpecialty:
              (data?.subjectSpecialty as SubjectType) ?? 'English Language Paper 2',
            region: typeof data?.region === 'string' ? data.region : 'Greater Accra',
            momoNetwork: (data?.momoNetwork as 'MTN MoMo' | 'Telecel Cash') ?? 'MTN MoMo',
          }
        ),
        synced: true,
      };
    }

    // 2. Non-admin: check Admin-managed /authorizedExaminers/{emailKey} allowlist (already fetched in parallel)
    let authData: Record<string, unknown> | null = null;
    if (preloadedAuthSnap && preloadedAuthSnap.exists()) {
      const raw = preloadedAuthSnap.data() as Record<string, unknown>;
      if (String(raw.email ?? '').toLowerCase() === emailLower) {
        authData = raw;
      }
    }

    const authorizedStatus: AuthorizedExaminerStatus | null =
      authData &&
      (authData.status === 'pending_login' ||
        authData.status === 'active' ||
        authData.status === 'revoked')
        ? authData.status
        : null;

    const effective = resolveEffectiveRole({
      isAdmin: false,
      authorizedStatus,
    });

    // 3A. Pre-authorized examiner -> auto-assign 'examiner' role and activate roster atomically
    if (effective.role === 'examiner' && authData && emailKey) {
      const authRef = doc(db, 'authorizedExaminers', emailKey);
      const exRef = doc(db, 'verifiedExaminers', user.uid);
      const exSnap = await getDoc(exRef);

      const authFullName =
        typeof authData.fullName === 'string' && authData.fullName.trim().length >= 2
          ? authData.fullName.trim().slice(0, 100)
          : defaultDisplayName;
      const authSubject: SubjectType =
        authData.subjectSpecialty === 'Core Maths Paper 2'
          ? 'Core Maths Paper 2'
          : 'English Language Paper 2';
      const authCode =
        typeof authData.examinerCode === 'string' && authData.examinerCode.trim().length > 0
          ? authData.examinerCode.trim().slice(0, 32)
          : generateExaminerCode(emailLower);
      const authLicense =
        typeof authData.ntcLicenseNumber === 'string' && authData.ntcLicenseNumber.trim().length > 0
          ? authData.ntcLicenseNumber.trim().slice(0, 40)
          : undefined;
      const authMomoNetwork: 'MTN MoMo' | 'Telecel Cash' =
        authData.momoNetwork === 'Telecel Cash' ? 'Telecel Cash' : 'MTN MoMo';
      const authMomoNumber =
        typeof authData.momoNumber === 'string' && authData.momoNumber.trim().length > 0
          ? authData.momoNumber.trim().slice(0, 24)
          : undefined;

      const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      const needsAuthActivation = authData.status === 'pending_login';
      const needsExaminerCreate = !exSnap.exists();
      const needsExaminerReactivate = exSnap.exists() && exSnap.data().status === 'paused';
      const needsUserCreate = !snap.exists();
      const needsUserPromote =
        snap.exists() &&
        (existingData?.role !== 'examiner' || existingData?.examinerStatus !== 'verified');

      if (
        needsAuthActivation ||
        needsExaminerCreate ||
        needsExaminerReactivate ||
        needsUserCreate ||
        needsUserPromote
      ) {
        const batch = writeBatch(db);

        if (needsAuthActivation) {
          batch.update(authRef, {
            status: 'active',
            userUid: user.uid,
            activatedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (needsExaminerCreate) {
          const exDoc: Record<string, unknown> = {
            uid: user.uid,
            email: emailLower,
            examinerCode: authCode,
            name: authFullName,
            subjectSpecialty: authSubject,
            region: 'Greater Accra',
            momoNetwork: authMomoNetwork,
            status: 'verified',
            scriptsMarkedToday: 0,
            scriptsMarkedTotal: 0,
            avgTurnaroundHours: 0,
            qaAccuracyPct: 100,
            pendingPayoutGhs: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (authLicense) exDoc.ntcLicenseNumber = authLicense;
          if (authMomoNumber) exDoc.momoNumber = authMomoNumber;
          batch.set(exRef, exDoc);
        } else if (needsExaminerReactivate) {
          const exUpdate: Record<string, unknown> = {
            status: 'verified',
            subjectSpecialty: authSubject,
            momoNetwork: authMomoNetwork,
            updatedAt: serverTimestamp(),
          };
          if (authLicense) exUpdate.ntcLicenseNumber = authLicense;
          if (authMomoNumber) exUpdate.momoNumber = authMomoNumber;
          batch.update(exRef, exUpdate);
        }

        if (needsUserCreate) {
          const userDoc: Record<string, unknown> = {
            uid: user.uid,
            email: emailLower,
            displayName: authFullName,
            role: 'examiner',
            examinerStatus: 'verified',
            examinerCode: authCode,
            subjectSpecialty: authSubject,
            momoNetwork: authMomoNetwork,
            aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
            humanCredits: 0,
            credits: FREE_AI_DIAGNOSTIC_CREDITS,
            freeEnglishDiagnosticUsed: false,
            freeMathsDiagnosticUsed: false,
            hasPurchasedAiPack: false,
            referralCode: generateReferralCode(authFullName, user.uid),
            notifyOnScriptMarked: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (authLicense) userDoc.ntcLicenseNumber = authLicense;
          if (authMomoNumber) userDoc.momoNumber = authMomoNumber;
          batch.set(userRef, userDoc);
        } else if (needsUserPromote) {
          const userUpdate: Record<string, unknown> = {
            role: 'examiner',
            examinerStatus: 'verified',
            examinerCode: authCode,
            subjectSpecialty: authSubject,
            momoNetwork: authMomoNetwork,
            updatedAt: serverTimestamp(),
          };
          if (authLicense) userUpdate.ntcLicenseNumber = authLicense;
          if (authMomoNumber) userUpdate.momoNumber = authMomoNumber;
          batch.update(userRef, userUpdate);
        }

        await batch.commit();
      }

      return {
        profile: mapUserProfileFromData(
          user.uid,
          emailLower,
          authFullName,
          existingData,
          'examiner',
          'verified',
          {
            examinerCode: authCode,
            subjectSpecialty: authSubject,
            ntcLicenseNumber: authLicense,
            region: typeof existingData?.region === 'string' ? existingData.region : 'Greater Accra',
            momoNetwork: authMomoNetwork,
            momoNumber: authMomoNumber,
          }
        ),
        synced: true,
      };
    }

    // 3B. Public signup or revoked examiner -> strictly 'student' role
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (data.role === 'examiner' || data.examinerStatus === 'verified') {
        await updateDoc(userRef, {
          role: 'student',
          examinerStatus: 'none',
          updatedAt: serverTimestamp(),
        });
      }
      return {
        profile: mapUserProfileFromData(
          user.uid,
          emailLower,
          defaultDisplayName,
          data,
          'student',
          'none'
        ),
        synced: true,
      };
    }

    await setDoc(userRef, {
      uid: user.uid,
      email: emailLower,
      displayName: defaultDisplayName,
      role: 'student',
      examinerStatus: 'none',
      aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
      humanCredits: 0,
      credits: FREE_AI_DIAGNOSTIC_CREDITS,
      freeEnglishDiagnosticUsed: false,
      freeMathsDiagnosticUsed: false,
      hasPurchasedAiPack: false,
      referralCode: ownReferralCode,
      ...(effectiveReferredBy ? { referredByCode: effectiveReferredBy } : {}),
      notifyOnScriptMarked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      profile: {
        uid: user.uid,
        email: emailLower,
        displayName: defaultDisplayName,
        role: 'student',
        examinerStatus: 'none',
        aiCredits: FREE_AI_DIAGNOSTIC_CREDITS,
        humanCredits: 0,
        credits: FREE_AI_DIAGNOSTIC_CREDITS,
        freeEnglishDiagnosticUsed: false,
        freeMathsDiagnosticUsed: false,
        hasPurchasedAiPack: false,
        referralCode: ownReferralCode,
        referredByCode: effectiveReferredBy,
        notifyOnScriptMarked: false,
      },
      synced: true,
    };
  } catch (err) {
    if (!user.emailVerified) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        throw new Error(
          'Your Google account email is not verified yet. Please verify your email in Google settings and try again.'
        );
      }
    }
    if (isFirestoreOfflineError(err) || !isBrowserOnline()) {
      try {
        const cachedSnap = await getDocFromCache(userRef);
        if (cachedSnap.exists()) {
          const data = cachedSnap.data() as Record<string, unknown>;
          return {
            profile: mapUserProfileFromData(
              user.uid,
              emailLower,
              defaultDisplayName,
              data,
              adminAccount ? 'admin' : undefined
            ),
            synced: false,
          };
        }
      } catch {
        // Profile not yet cached locally; fall back to local profile below
      }
      if (emailKey) {
        try {
          const cachedAuth = await getDocFromCache(doc(db, 'authorizedExaminers', emailKey));
          if (cachedAuth.exists()) {
            const rawAuth = cachedAuth.data() as Record<string, unknown>;
            if (
              String(rawAuth.email ?? '').toLowerCase() === emailLower &&
              rawAuth.status !== 'revoked'
            ) {
              return {
                profile: mapUserProfileFromData(
                  user.uid,
                  emailLower,
                  typeof rawAuth.fullName === 'string' ? rawAuth.fullName : defaultDisplayName,
                  null,
                  'examiner',
                  'verified',
                  {
                    examinerCode:
                      typeof rawAuth.examinerCode === 'string'
                        ? rawAuth.examinerCode
                        : generateExaminerCode(emailLower),
                    subjectSpecialty:
                      rawAuth.subjectSpecialty === 'Core Maths Paper 2'
                        ? 'Core Maths Paper 2'
                        : 'English Language Paper 2',
                  }
                ),
                synced: false,
              };
            }
          }
        } catch {
          // Ignore cache miss
        }
      }
      return {
        profile: buildFallbackUserProfile(user, pendingReferredByCode),
        synced: false,
      };
    }
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function ensureUserProfile(
  user: User,
  pendingReferredByCode?: string | null
): Promise<UserProfile> {
  const result = await ensureUserProfileWithStatus(user, pendingReferredByCode);
  return result.profile;
}

async function ensureActiveUserDocExists(uid: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) return;

  const userRef = doc(db, 'users', uid);
  const preSnap = await getDoc(userRef);
  if (preSnap.exists()) return;

  let pendingRef: string | null = null;
  if (typeof window !== 'undefined') {
    try {
      pendingRef = window.localStorage.getItem('redpen_pending_ref_code');
    } catch {
      pendingRef = null;
    }
  }

  const res = await ensureUserProfileWithStatus(currentUser, pendingRef);
  if (!res.synced) {
    throw new Error(
      'Still connecting to save your new account profile. Please check your connection and try again.'
    );
  }
}

export function subscribeUserProfile(
  uid: string,
  email: string | null | undefined,
  onData: (profile: UserProfile) => void
): () => void {
  const path = `users/${uid}`;
  const adminAccount = isAdminEmail(email);
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      onData(
        mapUserProfileFromData(
          uid,
          String(email ?? ''),
          'RedPen User',
          data,
          adminAccount ? 'admin' : undefined
        )
      );
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeAuthorizedExaminers(
  isAdmin: boolean,
  onData: (examiners: AuthorizedExaminerRecord[]) => void
): () => void {
  if (!isAdmin) {
    onData([]);
    return () => {};
  }

  return onSnapshot(
    query(collection(db, 'authorizedExaminers')),
    (snapshot) => {
      const mapped = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const dt = toDate(raw.createdAt);
        const status: AuthorizedExaminerStatus =
          raw.status === 'active' || raw.status === 'revoked' ? raw.status : 'pending_login';
        return {
          id: d.id,
          emailKey: String(raw.emailKey ?? d.id),
          email: String(raw.email ?? ''),
          fullName: String(raw.fullName ?? 'WAEC Examiner'),
          subjectSpecialty: (raw.subjectSpecialty === 'Core Maths Paper 2'
            ? 'Core Maths Paper 2'
            : 'English Language Paper 2') as SubjectType,
          ntcLicenseNumber:
            typeof raw.ntcLicenseNumber === 'string' && raw.ntcLicenseNumber.trim().length > 0
              ? raw.ntcLicenseNumber.trim()
              : undefined,
          momoNetwork:
            raw.momoNetwork === 'Telecel Cash' ? ('Telecel Cash' as const) : ('MTN MoMo' as const),
          momoNumber:
            typeof raw.momoNumber === 'string' && raw.momoNumber.trim().length > 0
              ? raw.momoNumber.trim()
              : undefined,
          examinerCode: String(raw.examinerCode ?? 'EX-GH-NEW'),
          status,
          userUid: typeof raw.userUid === 'string' ? raw.userUid : undefined,
          addedByEmail: String(raw.addedByEmail ?? ADMIN_EMAIL),
          createdAtLabel: formatRelativeLabel(raw.createdAt, 'Added'),
          activatedAtLabel: raw.activatedAt
            ? formatRelativeLabel(raw.activatedAt, 'Active since')
            : undefined,
          revokedAtLabel: raw.revokedAt
            ? formatRelativeLabel(raw.revokedAt, 'Revoked')
            : undefined,
          _createdMs: dt ? dt.getTime() : Date.now(),
        };
      });

      onData(sortByCreatedDesc(mapped).map(({ _createdMs: _unused, ...rest }) => rest));
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'authorizedExaminers');
    }
  );
}

/**
 * Watches the signed-in non-admin user's own /authorizedExaminers/{emailKey} doc
 * so Admin revocation takes effect immediately in the open session.
 */
export function subscribeOwnExaminerAuthorization(
  email: string | null | undefined,
  onStatusChange: (status: AuthorizedExaminerStatus | null) => void
): () => void {
  const emailLower = normalizeExaminerEmail(email || '');
  if (!emailLower || isAdminEmail(emailLower)) {
    return () => {};
  }
  const emailKey = emailToAuthExaminerId(emailLower);
  if (!emailKey) return () => {};

  return onSnapshot(
    doc(db, 'authorizedExaminers', emailKey),
    (snap) => {
      if (!snap.exists()) {
        onStatusChange(null);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      if (String(data.email ?? '').toLowerCase() !== emailLower) {
        onStatusChange(null);
        return;
      }
      const status: AuthorizedExaminerStatus =
        data.status === 'active' || data.status === 'revoked' ? data.status : 'pending_login';
      onStatusChange(status);
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      console.warn('Examiner authorization listener error:', error.message);
    }
  );
}

export async function adminAddAuthorizedExaminer(
  user: User,
  payload: {
    email: string;
    fullName: string;
    subjectSpecialty: SubjectType;
    ntcLicenseNumber?: string;
    momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
    momoNumber?: string;
  }
): Promise<AuthorizedExaminerRecord> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/admin/examiners', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as {
    ok?: boolean;
    error?: string;
    examiner?: {
      id: string;
      emailKey: string;
      email: string;
      fullName: string;
      subjectSpecialty: SubjectType;
      ntcLicenseNumber?: string;
      momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
      momoNumber?: string;
      examinerCode: string;
      status: AuthorizedExaminerStatus;
      addedByEmail: string;
    };
  };

  if (!response.ok || !data.examiner) {
    throw new Error(data.error || `Failed to authorise examiner (HTTP ${response.status}).`);
  }

  return {
    ...data.examiner,
    createdAtLabel: 'Added just now',
  };
}

export async function adminUpdateExaminerMomo(
  user: User,
  payload: {
    emailKey: string;
    momoNetwork: 'MTN MoMo' | 'Telecel Cash';
    momoNumber: string;
  }
): Promise<{ emailKey: string; momoNetwork: 'MTN MoMo' | 'Telecel Cash'; momoNumber: string }> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/admin/examiners/momo', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as {
    ok?: boolean;
    error?: string;
    emailKey?: string;
    momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
    momoNumber?: string;
  };

  if (!response.ok || !data.ok || !data.momoNumber) {
    throw new Error(data.error || `Failed to update MoMo number (HTTP ${response.status}).`);
  }

  return {
    emailKey: data.emailKey ?? payload.emailKey,
    momoNetwork: data.momoNetwork ?? payload.momoNetwork,
    momoNumber: data.momoNumber,
  };
}

export async function adminRevokeAuthorizedExaminer(
  user: User,
  emailKey: string
): Promise<{ emailKey: string; downgradedUid: string | null }> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/admin/examiners/revoke', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ emailKey }),
  });

  const data = (await response.json()) as {
    ok?: boolean;
    error?: string;
    emailKey?: string;
    downgradedUid?: string | null;
  };

  if (!response.ok || !data.ok) {
    throw new Error(data.error || `Failed to revoke examiner access (HTTP ${response.status}).`);
  }

  return {
    emailKey: data.emailKey ?? emailKey,
    downgradedUid: data.downgradedUid ?? null,
  };
}

function mapDocToStudentScript(id: string, data: Record<string, unknown>): StudentScript {
  const status: 'in_review' | 'marked' = data.status === 'marked' ? 'marked' : 'in_review';
  const markingMode: MarkingMode =
    data.markingMode === 'ai_only' ? 'ai_only' : 'human_verified';
  const normalizedImages = normalizeScriptImageUrls(
    Array.isArray(data.uploadedImageUrls) ? (data.uploadedImageUrls as string[]) : undefined,
    typeof data.uploadedImageUrl === 'string' ? data.uploadedImageUrl : undefined
  );
  return {
    id,
    code: String(data.code ?? id.toUpperCase()),
    studentUid: typeof data.studentUid === 'string' ? data.studentUid : undefined,
    exam: (data.exam as ExamType) ?? 'WASSCE / NovDec',
    subject: (data.subject as SubjectType) ?? 'English Language Paper 2',
    shortSubject:
      data.shortSubject === 'Core Maths Theory' ? 'Core Maths Theory' : 'English Essay',
    markingMode,
    question: String(data.question ?? ''),
    submittedLabel:
      status === 'marked'
        ? formatRelativeLabel(data.markedAt ?? data.updatedAt, 'Marked')
        : formatRelativeLabel(data.createdAt, 'Submitted'),
    turnaroundLeft:
      markingMode === 'ai_only' ? 'Instant AI check' : formatSlaLeft(data.createdAt, status),
    status,
    assignedExaminerUid:
      typeof data.assignedExaminerUid === 'string' ? data.assignedExaminerUid : undefined,
    assignedExaminerCode:
      typeof data.assignedExaminerCode === 'string' ? data.assignedExaminerCode : undefined,
    uploadedImageUrl: normalizedImages[0],
    uploadedImageUrls: normalizedImages.length > 0 ? normalizedImages : undefined,
    sheetContent: data.sheetContent as ScriptSheetContent | undefined,
    annotations: Array.isArray(data.annotations) ? (data.annotations as ScriptAnnotation[]) : [],
    coema: data.coema as CoemaScores | undefined,
    mathsSteps: Array.isArray(data.mathsSteps) ? (data.mathsSteps as MathsStep[]) : undefined,
    errorNotes: Array.isArray(data.errorNotes) ? (data.errorNotes as ErrorNote[]) : [],
    voiceNote: data.voiceNote as StudentScript['voiceNote'],
    examinerRemarks:
      typeof data.examinerRemarks === 'string' ? data.examinerRemarks : undefined,
    aiDraftGenerated: Boolean(data.aiDraftGenerated),
  };
}

function mapDocToQueueItem(id: string, data: Record<string, unknown>): ExaminerQueueItem {
  const shortSubject: 'English Essay' | 'Core Maths Theory' =
    data.shortSubject === 'Core Maths Theory' ? 'Core Maths Theory' : 'English Essay';
  const normalizedImages = normalizeScriptImageUrls(
    Array.isArray(data.uploadedImageUrls) ? (data.uploadedImageUrls as string[]) : undefined,
    typeof data.uploadedImageUrl === 'string' ? data.uploadedImageUrl : undefined
  );
  return {
    id,
    code: String(data.code ?? id.toUpperCase()),
    studentUid: typeof data.studentUid === 'string' ? data.studentUid : undefined,
    exam: (data.exam as ExamType) ?? 'WASSCE / NovDec',
    subject: (data.subject as SubjectType) ?? 'English Language Paper 2',
    shortSubject,
    markingMode: data.markingMode === 'ai_only' ? 'ai_only' : 'human_verified',
    timeLeft: formatSlaLeft(data.createdAt, 'in_review'),
    question: String(data.question ?? ''),
    assignedExaminerUid:
      typeof data.assignedExaminerUid === 'string' ? data.assignedExaminerUid : undefined,
    assignedExaminerCode:
      typeof data.assignedExaminerCode === 'string' ? data.assignedExaminerCode : undefined,
    uploadedImageUrl: normalizedImages[0],
    uploadedImageUrls: normalizedImages.length > 0 ? normalizedImages : undefined,
    sheetContent: data.sheetContent as ScriptSheetContent | undefined,
    annotations: Array.isArray(data.annotations) ? (data.annotations as ScriptAnnotation[]) : [],
    draftCoema:
      (data.coema as CoemaScores | undefined) ??
      (shortSubject === 'English Essay'
        ? { content: 6, organisation: 6, expression: 12, mechanicalAccuracy: 6 }
        : undefined),
    draftMathsSteps:
      Array.isArray(data.mathsSteps) && data.mathsSteps.length > 0
        ? (data.mathsSteps as MathsStep[])
        : shortSubject === 'Core Maths Theory'
          ? [
              {
                id: `${id}-s1`,
                stepLabel: 'Step 1 · Method Setup',
                workingSummary: 'Review candidate initial equations',
                code: 'M1',
                awarded: 1,
                maxMarks: 2,
                note: 'Adjust marks against WAEC marking scheme.',
              },
              {
                id: `${id}-s2`,
                stepLabel: 'Step 2 · Final Accuracy',
                workingSummary: 'Verify final numerical result and units',
                code: 'A1',
                awarded: 1,
                maxMarks: 2,
                note: 'Confirm accuracy mark.',
              },
            ]
          : undefined,
    draftErrorNotes:
      Array.isArray(data.errorNotes) && data.errorNotes.length > 0
        ? (data.errorNotes as ErrorNote[])
        : [
            {
              id: `note-${id}-1`,
              category: shortSubject === 'English Essay' ? 'Mechanical Accuracy' : 'Method Step',
              issue: 'Review candidate script and log top improvement area.',
              howToGainMarks: 'Provide a clear WAEC rubric tip to gain extra marks.',
              marksImpact: '+2 marks',
            },
          ],
    draftExaminerSummary:
      typeof data.examinerRemarks === 'string' && data.examinerRemarks.trim().length > 0
        ? data.examinerRemarks
        : 'Review red-pen marks and record a 90-second voice explanation before returning.',
    aiDraftGenerated: Boolean(data.aiDraftGenerated),
  };
}

function sortByCreatedDesc<T extends { _createdMs: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => b._createdMs - a._createdMs);
}

export interface ScriptsSnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribeStudentScripts(
  studentUid: string,
  onData: (scripts: StudentScript[], meta: ScriptsSnapshotMeta) => void
): () => void {
  const q = query(collection(db, 'scripts'), where('studentUid', '==', studentUid));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const mapped = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const dt = toDate(raw.createdAt);
        return {
          ...mapDocToStudentScript(d.id, raw),
          _createdMs: dt ? dt.getTime() : Date.now(),
        };
      });
      onData(
        sortByCreatedDesc(mapped).map(({ _createdMs: _unused, ...rest }) => rest),
        {
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
        }
      );
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'scripts');
    }
  );
}

export function subscribeExaminerScripts(
  uid: string,
  isAdmin: boolean,
  onData: (queue: ExaminerQueueItem[], markedCount: number) => void
): () => void {
  const q = isAdmin
    ? query(collection(db, 'scripts'))
    : query(collection(db, 'scripts'), where('assignedExaminerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const pending: Array<ExaminerQueueItem & { _createdMs: number }> = [];
      let markedCount = 0;
      snapshot.docs.forEach((d) => {
        const raw = d.data() as Record<string, unknown>;
        if (raw.markingMode === 'ai_only') {
          return;
        }
        if (raw.status === 'marked') {
          markedCount += 1;
        } else {
          const dt = toDate(raw.createdAt);
          pending.push({
            ...mapDocToQueueItem(d.id, raw),
            _createdMs: dt ? dt.getTime() : Date.now(),
          });
        }
      });
      onData(
        sortByCreatedDesc(pending).map(({ _createdMs: _unused, ...rest }) => rest),
        markedCount
      );
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'scripts');
    }
  );
}

export function subscribeExaminers(
  uid: string,
  isAdmin: boolean,
  onData: (examiners: AdminExaminerRecord[]) => void
): () => void {
  const q = isAdmin
    ? query(collection(db, 'verifiedExaminers'))
    : query(collection(db, 'verifiedExaminers'), where('uid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const rows: AdminExaminerRecord[] = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          email: typeof raw.email === 'string' ? raw.email : undefined,
          examinerCode: String(raw.examinerCode ?? 'EX-GH-NEW'),
          name: String(raw.name ?? 'WAEC Examiner'),
          subjectSpecialty:
            raw.subjectSpecialty === 'Core Maths Paper 2'
              ? 'Core Maths Paper 2'
              : 'English Language Paper 2',
          ntcLicenseNumber:
            typeof raw.ntcLicenseNumber === 'string' ? raw.ntcLicenseNumber : undefined,
          region: String(raw.region ?? 'Greater Accra'),
          scriptsMarkedToday: Number(raw.scriptsMarkedToday ?? 0),
          scriptsMarkedTotal: Number(raw.scriptsMarkedTotal ?? 0),
          avgTurnaroundHours: Number(raw.avgTurnaroundHours ?? 0),
          qaAccuracyPct: Number(raw.qaAccuracyPct ?? 98),
          status:
            raw.status === 'verified' || raw.status === 'paused' ? raw.status : 'pending_kyc',
          pendingPayoutGhs: Number(raw.pendingPayoutGhs ?? 0),
          momoNetwork: raw.momoNetwork === 'Telecel Cash' ? 'Telecel Cash' : 'MTN MoMo',
          momoNumber:
            typeof raw.momoNumber === 'string' && raw.momoNumber.trim().length > 0
              ? raw.momoNumber.trim()
              : undefined,
        };
      });
      onData(rows);
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'verifiedExaminers');
    }
  );
}

export function subscribePayoutBatches(
  uid: string,
  isAdmin: boolean,
  onData: (batches: AdminPayoutBatch[]) => void
): () => void {
  const q = isAdmin
    ? query(collection(db, 'payoutBatches'))
    : query(collection(db, 'payoutBatches'), where('examinerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const batches = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const dt = toDate(raw.createdAt);
        return {
          id: d.id,
          examinerCode: String(raw.examinerCode ?? 'EX-GH'),
          examinerName: String(raw.examinerName ?? 'Examiner'),
          scriptsCount: Number(raw.scriptsCount ?? 0),
          amountGhs: Number(raw.amountGhs ?? 0),
          network: (raw.network === 'Telecel Cash' ? 'Telecel Cash' : 'MTN MoMo') as
            | 'MTN MoMo'
            | 'Telecel Cash',
          momoNumber: String(raw.momoNumber ?? ''),
          status: (raw.status === 'disbursed' ? 'disbursed' : 'pending') as
            | 'pending'
            | 'disbursed',
          requestedAt: String(raw.requestedAt ?? formatRelativeLabel(raw.createdAt)),
          _createdMs: dt ? dt.getTime() : Date.now(),
        };
      });
      onData(sortByCreatedDesc(batches).map(({ _createdMs: _unused, ...rest }) => rest));
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'payoutBatches');
    }
  );
}

export function subscribeSupportTickets(
  uid: string,
  isAdmin: boolean,
  onData: (tickets: SupportMessage[]) => void
): () => void {
  const q = isAdmin
    ? query(collection(db, 'supportTickets'))
    : query(collection(db, 'supportTickets'), where('userUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const tickets = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const dt = toDate(raw.createdAt);
        return {
          id: d.id,
          ticketCode: String(raw.ticketCode ?? 'SUP-000'),
          senderName: String(raw.senderName ?? 'User'),
          senderEmail: String(raw.senderEmail ?? ''),
          topic: (raw.topic as SupportTopic) ?? 'Other',
          scriptCode: typeof raw.scriptCode === 'string' ? raw.scriptCode : undefined,
          message: String(raw.message ?? ''),
          sentAtLabel: formatRelativeLabel(raw.createdAt),
          _createdMs: dt ? dt.getTime() : Date.now(),
        };
      });
      onData(sortByCreatedDesc(tickets).map(({ _createdMs: _unused, ...rest }) => rest));
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'supportTickets');
    }
  );
}

export function subscribeTrainingLogs(
  isAdmin: boolean,
  onData: (logs: TrainingLogRecord[]) => void
): () => void {
  if (!isAdmin) return () => {};
  const q = query(collection(db, 'trainingLogs'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const dt = toDate(raw.createdAt);
        return {
          id: String(raw.id ?? d.id),
          timestamp: String(raw.timestamp ?? (dt ? dt.toISOString() : new Date().toISOString())),
          scriptId: String(raw.scriptId ?? ''),
          scriptCode: String(raw.scriptCode ?? ''),
          examinerUid: typeof raw.examinerUid === 'string' ? raw.examinerUid : undefined,
          examinerCode: String(raw.examinerCode ?? 'EX-GH'),
          exam: (raw.exam as ExamType) ?? 'WASSCE / NovDec',
          subject: (raw.subject as SubjectType) ?? 'English Language Paper 2',
          question_text: String(raw.question_text ?? ''),
          script_image_ref: String(raw.script_image_ref ?? ''),
          ai_draft: raw.ai_draft as TrainingLogRecord['ai_draft'],
          human_final: raw.human_final as TrainingLogRecord['human_final'],
          score_delta: Number(raw.score_delta ?? 0),
          was_edited: Boolean(raw.was_edited),
          _createdMs: dt ? dt.getTime() : Date.parse(String(raw.timestamp ?? '')) || Date.now(),
        };
      });
      onData(sortByCreatedDesc(items).map(({ _createdMs: _unused, ...rest }) => rest));
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'trainingLogs');
    }
  );
}

export type { AiDraftMarksResponse };

export async function requestAiDraftMarks(
  user: User,
  payload: {
    exam: ExamType;
    subject: SubjectType;
    question: string;
    imageDataUrl?: string;
    imageDataUrls?: string[];
    sheetLines?: string[];
    context?: 'student_submit' | 'examiner_review';
  }
): Promise<AiDraftMarksResponse> {
  const idToken = await user.getIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };

  const response = await fetch('/api/ai/draft-marks', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = (await response.json()) as AiDraftMarksResponse & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `AI draft marking failed (HTTP ${response.status}).`);
  }
  return data;
}

/**
 * Atomically deducts 1 AI Diagnostic Credit or 1 Human Examiner Credit from /users/{uid}
 * and creates the anonymised script in /scripts/{scriptId}.
 */
export async function submitScriptTransaction(params: {
  studentUid: string;
  scriptId?: string;
  code: string;
  exam: ExamType;
  subject: SubjectType;
  markingMode?: MarkingMode;
  question: string;
  uploadedImageUrl?: string;
  uploadedImageUrls?: string[];
  sheetContent?: ScriptSheetContent;
  aiDraft: AiDraftMarksResponse | null;
  usePaidServerCredit?: boolean;
}): Promise<string> {
  const scriptId =
    params.scriptId ??
    `${params.code.toLowerCase().replace(/[^a-z0-9_-]/g, '')}-${Date.now().toString(36)}`;
  const scriptRef = doc(db, 'scripts', scriptId);
  const userRef = doc(db, 'users', params.studentUid);
  const shortSubject: 'English Essay' | 'Core Maths Theory' =
    params.subject === 'English Language Paper 2' ? 'English Essay' : 'Core Maths Theory';
  const markingMode: MarkingMode = params.markingMode ?? 'human_verified';

  try {
    await ensureActiveUserDocExists(params.studentUid);
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please refresh and try again.');
      }

      const userData = userSnap.data() as Record<string, unknown>;
      const aiCredits =
        typeof userData.aiCredits === 'number' ? userData.aiCredits : FREE_AI_DIAGNOSTIC_CREDITS;
      const humanCredits = typeof userData.humanCredits === 'number' ? userData.humanCredits : 0;
      const freeEngUsed = Boolean(userData.freeEnglishDiagnosticUsed);
      const freeMathsUsed = Boolean(userData.freeMathsDiagnosticUsed);
      const hasAiPack = Boolean(userData.hasPurchasedAiPack);

      if (!params.usePaidServerCredit) {
        if (markingMode === 'ai_only') {
          if (aiCredits < 1) {
            throw new Error(
              'You have 0 AI Diagnostic credits left. Top up with the AI-Only Practice Pack (GHS 45) to continue.'
            );
          }
          if (!hasAiPack) {
            if (params.subject === 'English Language Paper 2' && freeEngUsed) {
              throw new Error(
                'Your 1 free English COEMA check has been used. Use your remaining free AI check for Core Maths M1/A1 or buy the AI-Only Practice Pack (GHS 45).'
              );
            }
            if (params.subject === 'Core Maths Paper 2' && freeMathsUsed) {
              throw new Error(
                'Your 1 free Core Maths M1/A1 check has been used. Use your remaining free AI check for English COEMA or buy the AI-Only Practice Pack (GHS 45).'
              );
            }
          }
        } else if (humanCredits < 1) {
          throw new Error(
            'You have 0 Human Examiner credits remaining. Purchase a Human-Verified pack from GHS 20.'
          );
        }
      }

      const cleanQuestion = params.question.trim().slice(0, 1500);
      const cleanAnnotations = (params.aiDraft?.annotations ?? []).slice(0, 40);
      const cleanErrorNotes = (params.aiDraft?.errorNotes ?? []).slice(0, 20);

      const scriptDoc: Record<string, unknown> = {
        id: scriptId,
        code: params.code.slice(0, 24),
        studentUid: params.studentUid,
        exam: params.exam,
        subject: params.subject,
        shortSubject,
        markingMode,
        question: cleanQuestion,
        status: markingMode === 'ai_only' ? 'marked' : 'in_review',
        annotations: cleanAnnotations,
        errorNotes: cleanErrorNotes,
        aiDraftGenerated: Boolean(params.aiDraft) || markingMode === 'ai_only',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (markingMode === 'ai_only') {
        scriptDoc.markedAt = serverTimestamp();
      }

      const normalizedImages = normalizeScriptImageUrls(
        params.uploadedImageUrls,
        params.uploadedImageUrl
      ).slice(0, MAX_SCRIPT_PAGES);

      // Avoid duplicating page 1 in Firestore: store uploadedImageUrl for 1 page,
      // and uploadedImageUrls[] for 2..4 pages to stay comfortably under 1 MiB.
      if (normalizedImages.length === 1) {
        if (normalizedImages[0].length > MAX_SINGLE_PAGE_CHARS) {
          throw new Error(
            'Compressed script image exceeds the single-page storage limit. Please crop closer to your writing and retry.'
          );
        }
        scriptDoc.uploadedImageUrl = normalizedImages[0];
      } else if (normalizedImages.length > 1) {
        const totalChars = normalizedImages.reduce((sum, url) => sum + url.length, 0);
        const oversizedPage = normalizedImages.find((url) => url.length > MAX_MULTI_PAGE_ITEM_CHARS);
        if (oversizedPage || totalChars > MAX_TOTAL_IMAGES_CHARS + 40_000) {
          throw new Error(
            'Combined script pages exceed the Firestore document size limit. Please remove a page or upload clearer cropped photos.'
          );
        }
        scriptDoc.uploadedImageUrls = normalizedImages;
      }
      if (params.sheetContent) {
        const cleanSheet: Record<string, unknown> = {
          lines: params.sheetContent.lines
            .slice(0, 60)
            .map((line) => line.slice(0, 400)),
        };
        if (params.sheetContent.headerRight) {
          cleanSheet.headerRight = params.sheetContent.headerRight.slice(0, 120);
        }
        if (params.sheetContent.title) {
          cleanSheet.title = params.sheetContent.title.slice(0, 160);
        }
        scriptDoc.sheetContent = cleanSheet;
      }
      if (params.aiDraft?.coema) {
        scriptDoc.coema = {
          content: Math.max(0, Math.min(10, Math.round(params.aiDraft.coema.content))),
          organisation: Math.max(0, Math.min(10, Math.round(params.aiDraft.coema.organisation))),
          expression: Math.max(0, Math.min(20, Math.round(params.aiDraft.coema.expression))),
          mechanicalAccuracy: Math.max(
            0,
            Math.min(10, Math.round(params.aiDraft.coema.mechanicalAccuracy))
          ),
        };
      }
      if (params.aiDraft?.mathsSteps && params.aiDraft.mathsSteps.length > 0) {
        scriptDoc.mathsSteps = params.aiDraft.mathsSteps.slice(0, 20);
      }
      if (params.aiDraft?.examinerSummary) {
        scriptDoc.examinerRemarks = params.aiDraft.examinerSummary.slice(0, 2000);
      }

      if (!params.usePaidServerCredit) {
        if (markingMode === 'ai_only') {
          const nextAi = aiCredits - 1;
          tx.update(userRef, {
            aiCredits: nextAi,
            credits: nextAi + humanCredits,
            freeEnglishDiagnosticUsed:
              params.subject === 'English Language Paper 2' ? true : freeEngUsed,
            freeMathsDiagnosticUsed:
              params.subject === 'Core Maths Paper 2' ? true : freeMathsUsed,
            updatedAt: serverTimestamp(),
          });
        } else {
          const nextHuman = humanCredits - 1;
          tx.update(userRef, {
            humanCredits: nextHuman,
            credits: aiCredits + nextHuman,
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.set(scriptRef, scriptDoc);
    });
    return scriptId;
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('credits') ||
        err.message.includes('free English') ||
        err.message.includes('free Core Maths') ||
        err.message.includes('save your new account profile'))
    ) {
      throw err;
    }
    if (isFirestoreOfflineError(err) || !isBrowserOnline()) {
      throw new Error(
        'You are currently offline. Reconnect to submit a new script — your cached marked scripts remain available to review.'
      );
    }
    handleFirestoreError(err, OperationType.WRITE, `scripts/${scriptId}`);
  }
}

/**
 * Upgrades an existing AI-Only script to Human-Verified WAEC examiner marking using 1 Human Examiner Credit.
 */
export async function upgradeAiScriptToHumanTransaction(params: {
  studentUid: string;
  scriptId: string;
  usePaidServerCredit?: boolean;
}): Promise<void> {
  const userRef = doc(db, 'users', params.studentUid);
  const scriptRef = doc(db, 'scripts', params.scriptId);

  try {
    await ensureActiveUserDocExists(params.studentUid);
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      const scriptSnap = await tx.get(scriptRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found. Please refresh and try again.');
      }
      if (!scriptSnap.exists()) {
        throw new Error('Script not found.');
      }

      const userData = userSnap.data() as Record<string, unknown>;
      const aiCredits = typeof userData.aiCredits === 'number' ? userData.aiCredits : 0;
      const humanCredits = typeof userData.humanCredits === 'number' ? userData.humanCredits : 0;
      if (!params.usePaidServerCredit && humanCredits < 1) {
        throw new Error('You have 0 Human Examiner credits. Upgrade from GHS 20 to request a verified WAEC examiner review.');
      }

      const scriptData = scriptSnap.data() as Record<string, unknown>;
      if (scriptData.markingMode !== 'ai_only' || scriptData.status !== 'marked') {
        throw new Error('This script is already queued or verified by a human examiner.');
      }

      if (!params.usePaidServerCredit) {
        const nextHuman = humanCredits - 1;
        tx.update(userRef, {
          humanCredits: nextHuman,
          credits: aiCredits + nextHuman,
          updatedAt: serverTimestamp(),
        });
      }
      tx.update(scriptRef, {
        markingMode: 'human_verified',
        status: 'in_review',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Human Examiner credits') ||
        err.message.includes('already queued') ||
        err.message.includes('save your new account profile'))
    ) {
      throw err;
    }
    if (isFirestoreOfflineError(err) || !isBrowserOnline()) {
      throw new Error(
        'You are currently offline. Reconnect to upgrade this script for Human-Verified WAEC marking.'
      );
    }
    handleFirestoreError(err, OperationType.UPDATE, `scripts/${params.scriptId}`);
  }
}

/**
 * Approves a reviewed script in Firestore and increments the examiner's verified earnings (+GHS 6).
 */
export async function approveScriptInFirestore(params: {
  examinerUid: string;
  examinerCode: string;
  scriptId: string;
  annotations: ScriptAnnotation[];
  coema?: CoemaScores;
  mathsSteps?: MathsStep[];
  errorNotes: ErrorNote[];
  voiceDurationSec: number;
  voiceAudioDataUrl?: string;
  examinerSummary: string;
  trainingLog?: TrainingLogRecord;
}): Promise<void> {
  const scriptRef = doc(db, 'scripts', params.scriptId);
  const examinerRef = doc(db, 'verifiedExaminers', params.examinerUid);

  try {
    await runTransaction(db, async (tx) => {
      const scriptSnap = await tx.get(scriptRef);
      if (!scriptSnap.exists()) {
        throw new Error('Script no longer exists.');
      }
      const exSnap = await tx.get(examinerRef);

      const voiceNote: Record<string, unknown> = {
        durationSec: Math.max(1, Math.min(95, Math.round(params.voiceDurationSec))),
        examinerCode: `${params.examinerCode} · Verified WAEC Examiner`.slice(0, 80),
        summaryTranscript: params.examinerSummary.slice(0, 2000),
      };
      if (params.voiceAudioDataUrl && params.voiceAudioDataUrl.length <= 450_000) {
        voiceNote.audioDataUrl = params.voiceAudioDataUrl;
      }

      const updatePayload: Record<string, unknown> = {
        status: 'marked',
        assignedExaminerUid: params.examinerUid,
        assignedExaminerCode: params.examinerCode.slice(0, 40),
        annotations: params.annotations.slice(0, 40),
        errorNotes: params.errorNotes.slice(0, 20),
        voiceNote,
        examinerRemarks: params.examinerSummary.slice(0, 2000),
        markedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.coema) {
        updatePayload.coema = params.coema;
      }
      if (params.mathsSteps && params.mathsSteps.length > 0) {
        updatePayload.mathsSteps = params.mathsSteps.slice(0, 20);
      }

      tx.update(scriptRef, updatePayload);

      if (exSnap.exists() && exSnap.data().status === 'verified') {
        const curToday = Number(exSnap.data().scriptsMarkedToday ?? 0);
        const curTotal = Number(exSnap.data().scriptsMarkedTotal ?? 0);
        const curPayout = Number(exSnap.data().pendingPayoutGhs ?? 0);
        tx.update(examinerRef, {
          scriptsMarkedToday: curToday + 1,
          scriptsMarkedTotal: curTotal + 1,
          pendingPayoutGhs: curPayout + 6,
          lastApprovedScriptId: params.scriptId,
          updatedAt: serverTimestamp(),
        });
      }

      if (params.trainingLog) {
        const logRef = doc(db, 'trainingLogs', params.trainingLog.id);
        tx.set(logRef, {
          id: params.trainingLog.id,
          timestamp: params.trainingLog.timestamp.slice(0, 40),
          scriptId: params.scriptId,
          scriptCode: params.trainingLog.scriptCode.slice(0, 24),
          examinerUid: params.examinerUid,
          examinerCode: params.trainingLog.examinerCode.slice(0, 32),
          exam: params.trainingLog.exam,
          subject: params.trainingLog.subject,
          question_text: params.trainingLog.question_text.slice(0, 1500),
          script_image_ref: params.trainingLog.script_image_ref.slice(0, 120),
          ai_draft: params.trainingLog.ai_draft,
          human_final: params.trainingLog.human_final,
          score_delta: params.trainingLog.score_delta,
          was_edited: params.trainingLog.was_edited,
          createdAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (isFirestoreOfflineError(err) || !isBrowserOnline()) {
      throw new Error(
        'You are currently offline. Reconnect to approve and return this script to the student.'
      );
    }
    handleFirestoreError(err, OperationType.UPDATE, `scripts/${params.scriptId}`);
  }
}

export async function adminUpdateExaminerStatus(
  examinerUid: string,
  nextStatus: 'verified' | 'paused'
): Promise<void> {
  const examinerRef = doc(db, 'verifiedExaminers', examinerUid);
  const userRef = doc(db, 'users', examinerUid);

  try {
    const batch = writeBatch(db);
    batch.update(examinerRef, {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const currentRole = userSnap.data().role;
      batch.update(userRef, {
        examinerStatus: nextStatus,
        role: currentRole === 'admin' ? 'admin' : nextStatus === 'verified' ? 'examiner' : 'student',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `verifiedExaminers/${examinerUid}`);
  }
}

export async function adminReassignScript(
  scriptId: string,
  examinerUid: string,
  examinerCode: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'scripts', scriptId), {
      assignedExaminerUid: examinerUid,
      assignedExaminerCode: examinerCode.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `scripts/${scriptId}`);
  }
}

export async function createPayoutBatch(params: {
  examinerUid: string;
  examinerCode: string;
  examinerName: string;
  scriptsCount: number;
  network: 'MTN MoMo' | 'Telecel Cash';
  momoNumber: string;
}): Promise<void> {
  const batchId = `pay-${Date.now().toString(36)}`;
  try {
    await setDoc(doc(db, 'payoutBatches', batchId), {
      id: batchId,
      examinerUid: params.examinerUid,
      examinerCode: params.examinerCode.slice(0, 32),
      examinerName: params.examinerName.slice(0, 100),
      scriptsCount: params.scriptsCount,
      amountGhs: params.scriptsCount * 6,
      network: params.network,
      momoNumber: params.momoNumber.slice(0, 24),
      status: 'pending',
      requestedAt: 'Requested just now',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `payoutBatches/${batchId}`);
  }
}

export async function adminDisbursePayouts(batchIds: string[]): Promise<void> {
  if (batchIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    batchIds.forEach((id) => {
      batch.update(doc(db, 'payoutBatches', id), {
        status: 'disbursed',
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'payoutBatches');
  }
}

export async function createSupportTicketInFirestore(params: {
  userUid: string;
  senderName: string;
  senderEmail: string;
  topic: SupportTopic;
  scriptCode?: string;
  message: string;
}): Promise<SupportMessage> {
  const ticketCode = `SUP-${Math.floor(400 + Math.random() * 599)}`;
  const id = `sup-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 899)}`;
  const docPayload: Record<string, unknown> = {
    id,
    ticketCode,
    userUid: params.userUid,
    senderName: params.senderName.slice(0, 100),
    senderEmail: params.senderEmail.slice(0, 150),
    topic: params.topic,
    message: params.message.slice(0, 2000),
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.scriptCode && params.scriptCode.trim().length > 0) {
    docPayload.scriptCode = params.scriptCode.trim().slice(0, 32);
  }

  try {
    await setDoc(doc(db, 'supportTickets', id), docPayload);
    return {
      id,
      ticketCode,
      senderName: params.senderName,
      senderEmail: params.senderEmail,
      topic: params.topic,
      scriptCode: params.scriptCode?.trim() || undefined,
      message: params.message,
      sentAtLabel: 'Just now',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export function subscribeUserReferrals(
  uid: string,
  onData: (referrals: ReferralRecord[]) => void
): () => void {
  const q = query(collection(db, 'referrals'), where('referrerUid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const dt = toDate(raw.createdAt);
        const status: ReferralStatus =
          raw.status === 'pack_bought' || raw.status === 'signed_up'
            ? raw.status
            : 'invited';
        return {
          id: String(raw.id ?? d.id),
          referrerUid: String(raw.referrerUid ?? uid),
          referrerCode: String(raw.referrerCode ?? ''),
          friendLabel: String(raw.friendLabel ?? 'Classmate'),
          friendUid: typeof raw.friendUid === 'string' ? raw.friendUid : undefined,
          status,
          packId: raw.packId === 'exam_pack' ? ('exam_pack' as const) : undefined,
          rewardHumanCredits: (raw.rewardHumanCredits === 1 ? 1 : 0) as 0 | 1,
          createdAtLabel: formatRelativeLabel(raw.createdAt),
          _createdMs: dt ? dt.getTime() : Date.now(),
        };
      });
      onData(sortByCreatedDesc(items).map(({ _createdMs: _unused, ...rest }) => rest));
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.LIST, 'referrals');
    }
  );
}

export async function createInvitedReferralInFirestore(params: {
  referrerUid: string;
  referrerCode: string;
  friendLabel: string;
}): Promise<ReferralRecord> {
  const id = `ref-${Date.now().toString(36)}-${Math.floor(100 + Math.random() * 899)}`;
  const cleanLabel = params.friendLabel.trim().slice(0, 80) || 'Invited Friend';
  const cleanCode = params.referrerCode.trim().slice(0, 40);

  try {
    await setDoc(doc(db, 'referrals', id), {
      id,
      referrerUid: params.referrerUid,
      referrerCode: cleanCode,
      friendLabel: cleanLabel,
      status: 'invited',
      rewardHumanCredits: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      referrerUid: params.referrerUid,
      referrerCode: cleanCode,
      friendLabel: cleanLabel,
      status: 'invited',
      rewardHumanCredits: 0,
      createdAtLabel: 'Just now',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `referrals/${id}`);
  }
}

export async function updateMarkedNotificationPreference(
  uid: string,
  enabled: boolean
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, {
      notifyOnScriptMarked: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (code === 'not-found' || msg.includes('no document to update')) {
      try {
        await ensureActiveUserDocExists(uid);
        await updateDoc(userRef, {
          notifyOnScriptMarked: Boolean(enabled),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (retryErr) {
        if (isFirestoreOfflineError(retryErr) || !isBrowserOnline()) {
          throw new Error(
            'You are currently offline. Reconnect to save your notification preference.'
          );
        }
        if (retryErr instanceof Error && retryErr.message.includes('save your new account profile')) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, OperationType.UPDATE, `users/${uid}`);
      }
    }
    if (isFirestoreOfflineError(err) || !isBrowserOnline()) {
      throw new Error(
        'You are currently offline. Reconnect to save your notification preference.'
      );
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserStudyPreferences(
  uid: string,
  educationLevel: EducationLevel,
  selectedSubject: string
): Promise<void> {
  if (!isValidEducationLevel(educationLevel) || !isValidSubjectForLevel(educationLevel, selectedSubject)) {
    throw new Error('Select a valid education level and subject.');
  }
  const userRef = doc(db, 'users', uid);
  const payload = {
    educationLevel,
    selectedSubject,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(userRef, payload);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (code === 'not-found' || msg.includes('no document to update')) {
      try {
        await ensureActiveUserDocExists(uid);
        await updateDoc(userRef, payload);
        return;
      } catch (retryErr) {
        if (isFirestoreOfflineError(retryErr) || !isBrowserOnline()) {
          return;
        }
        handleFirestoreError(retryErr, OperationType.UPDATE, `users/${uid}`);
      }
    }
    if (isFirestoreOfflineError(err) || !isBrowserOnline()) {
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

