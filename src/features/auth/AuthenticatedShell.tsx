import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import {
  BUSINESS_INFO,
  isAdminEmail,
} from '../../config/businessInfo';
import { SiteFooter } from '../../components/ui/SiteFooter';
import type {
  AdminExaminerRecord,
  AdminPayoutBatch,
  AdminTab,
  AiDraftMarksResponse,
  AppRole,
  AuthorizedExaminerRecord,
  AuthorizedExaminerStatus,
  CoemaScores,
  ErrorNote,
  ExamType,
  ExaminerQueueItem,
  ExaminerTab,
  MarkingMode,
  MathsStep,
  MomoPack,
  MomoPackId,
  PaymentMethod,
  PaystackWalletState,
  ReferralRecord,
  ReferralStatus,
  ScriptAnnotation,
  ScriptStatus,
  StudentScript,
  StudentTab,
  SubjectType,
  SupportMessage,
  SupportTopic,
  TrainingLogRecord,
  UserProfile,
} from '../../types/redpen';
import { deriveWeakAreasFromScripts } from '../../utils/markingLogic';
import {
  buildPayoutStatusMap,
  buildQueueIdSet,
  buildReferralStatusMap,
  buildScriptStatusMap,
  buildTicketIdSet,
  detectNewQueueItems,
  detectNewSupportTickets,
  detectNewlyMarkedScripts,
  detectPayoutUpdates,
  detectReferralUpdates,
  dispatchBrowserNotification,
  formatMarkedScriptNotification,
  formatNewQueueScriptNotification,
  formatPayoutNotification,
  formatPaystackSuccessNotification,
  formatReferralNotification,
  formatSupportTicketNotification,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../../utils/notifications';
import type {
  AppPushNotificationPayload,
  BrowserNotificationPermission,
} from '../../utils/notifications';
import { TopHeader } from '../../components/ui/TopHeader';
import { BottomNav } from '../../components/ui/BottomNav';
import { ToastBanner } from '../../components/ui/ToastBanner';
import { ErrorBoundary } from '../../components/ui/ErrorBoundary';
import { retryDynamicImport } from '../../utils/retryImport';
import { getOfflineBannerCopy, isBrowserOnline } from '../../utils/offlineState';
import { buildReferralLink, generateReferralCode } from '../../utils/referrals';

const StudentHomeView = lazy(() =>
  retryDynamicImport(() => import('../student/StudentHomeView')).then((m) => ({
    default: m.StudentHomeView,
  }))
);
const SubmitScriptView = lazy(() =>
  retryDynamicImport(() => import('../student/SubmitScriptView')).then((m) => ({
    default: m.SubmitScriptView,
  }))
);
const MyScriptsView = lazy(() =>
  retryDynamicImport(() => import('../student/MyScriptsView')).then((m) => ({
    default: m.MyScriptsView,
  }))
);
const FeedbackDetailView = lazy(() =>
  retryDynamicImport(() => import('../student/FeedbackDetailView')).then((m) => ({
    default: m.FeedbackDetailView,
  }))
);
const ExaminerQueueView = lazy(() =>
  retryDynamicImport(() => import('../examiner/ExaminerQueueView')).then((m) => ({
    default: m.ExaminerQueueView,
  }))
);
const ExaminerReviewView = lazy(() =>
  retryDynamicImport(() => import('../examiner/ExaminerReviewView')).then((m) => ({
    default: m.ExaminerReviewView,
  }))
);
const ExaminerEarningsView = lazy(() =>
  retryDynamicImport(() => import('../examiner/ExaminerEarningsView')).then((m) => ({
    default: m.ExaminerEarningsView,
  }))
);
const ExaminerProfileView = lazy(() =>
  retryDynamicImport(() => import('../examiner/ExaminerProfileView')).then((m) => ({
    default: m.ExaminerProfileView,
  }))
);
const AdminDashboardView = lazy(() =>
  retryDynamicImport(() => import('../admin/AdminDashboardView')).then((m) => ({
    default: m.AdminDashboardView,
  }))
);
const SupportModal = lazy(() =>
  retryDynamicImport(() => import('../../components/ui/SupportModal')).then((m) => ({
    default: m.SupportModal,
  }))
);
const PackCheckoutModal = lazy(() =>
  retryDynamicImport(() => import('../student/PackCheckoutModal')).then((m) => ({
    default: m.PackCheckoutModal,
  }))
);
const ReferAndEarnModal = lazy(() =>
  retryDynamicImport(() => import('../student/ReferAndEarnModal')).then((m) => ({
    default: m.ReferAndEarnModal,
  }))
);
const StudentSettingsModal = lazy(() =>
  retryDynamicImport(() => import('../student/StudentSettingsModal')).then((m) => ({
    default: m.StudentSettingsModal,
  }))
);

const loadRedpenService = () =>
  retryDynamicImport(() => import('../../services/redpenService'));
const loadPaystackService = () =>
  retryDynamicImport(() => import('../../services/paystackService'));

interface ToastState {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const VIEW_FALLBACK = (
  <div className="min-h-[40vh] flex items-center justify-center p-8 text-sm font-semibold text-[#475569]">
    Loading view...
  </div>
);

interface AuthenticatedShellProps {
  firebaseUser: User;
  userProfile: UserProfile;
  setUserProfile: Dispatch<SetStateAction<UserProfile | null>>;
  firestorePersistenceMode: 'indexeddb' | 'memory';
  initialRole: AppRole;
  onNavigatePublic: (href: string) => void;
  onSignOut: () => Promise<void>;
}

export function AuthenticatedShell({
  firebaseUser,
  userProfile,
  setUserProfile,
  firestorePersistenceMode,
  initialRole,
  onNavigatePublic,
  onSignOut,
}: AuthenticatedShellProps) {
  const [role, setRole] = useState<AppRole>(initialRole);
  const [studentTab, setStudentTab] = useState<StudentTab>('home');
  const [examinerTab, setExaminerTab] = useState<ExaminerTab>('queue');
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [isSupportModalOpen, setIsSupportModalOpen] = useState<boolean>(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);

  const [notificationPermission, setNotificationPermission] =
    useState<BrowserNotificationPermission>(() => getBrowserNotificationPermission());
  const [isSavingNotificationPref, setIsSavingNotificationPref] = useState<boolean>(false);
  const [notificationFeedback, setNotificationFeedback] = useState<{
    type: 'info' | 'error';
    message: string;
  } | null>(null);

  const [studentScripts, setStudentScripts] = useState<StudentScript[]>([]);
  const [scriptsFromCache, setScriptsFromCache] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => isBrowserOnline());
  const [selectedStudentScriptId, setSelectedStudentScriptId] = useState<string | null>(null);

  const [examinerQueue, setExaminerQueue] = useState<ExaminerQueueItem[]>([]);
  const [markedScriptsTotal, setMarkedScriptsTotal] = useState<number>(0);
  const [selectedExaminerItemId, setSelectedExaminerItemId] = useState<string | null>(null);
  const [completedSessionCodes, setCompletedSessionCodes] = useState<string[]>([]);

  const [adminExaminers, setAdminExaminers] = useState<AdminExaminerRecord[]>([]);
  const [authorizedExaminers, setAuthorizedExaminers] = useState<AuthorizedExaminerRecord[]>([]);
  const [ownAuthStatus, setOwnAuthStatus] = useState<AuthorizedExaminerStatus | null>(
    initialRole === 'examiner' ? 'active' : null
  );
  const [adminPayouts, setAdminPayouts] = useState<AdminPayoutBatch[]>([]);
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>([]);
  const [trainingLogs, setTrainingLogs] = useState<TrainingLogRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);

  const [packCheckoutModal, setPackCheckoutModal] = useState<{
    isOpen: boolean;
    initialPackId?: MomoPackId;
  }>({ isOpen: false });
  const [isReferModalOpen, setIsReferModalOpen] = useState<boolean>(false);
  const [isUpgradingScript, setIsUpgradingScript] = useState<boolean>(false);
  const [paidWallet, setPaidWallet] = useState<PaystackWalletState>({
    configured: true,
    paidAiCredits: 0,
    paidHumanCredits: 0,
    hasPurchasedAiPack: false,
    recentReceipts: [],
  });

  const [toast, setToast] = useState<ToastState | null>(() =>
    initialRole === 'examiner'
      ? { message: 'Examiner access active. Routed to your WAEC marking queue.' }
      : null
  );

  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const prevScriptStatusesRef = useRef<Map<string, ScriptStatus> | null>(null);
  const prevPayoutStatusesRef = useRef<Map<string, AdminPayoutBatch['status']> | null>(null);
  const prevQueueIdsRef = useRef<Set<string> | null>(null);
  const prevSupportTicketIdsRef = useRef<Set<string> | null>(null);
  const prevReferralStatusesRef = useRef<Map<string, ReferralStatus> | null>(null);
  const prevAuthStatusRef = useRef<AuthorizedExaminerStatus | null | undefined>(undefined);
  const prevOnlineRef = useRef<boolean>(isBrowserOnline());
  const prevProfileSnapRef = useRef<{
    aiCredits: number;
    humanCredits: number;
    role: AppRole;
    examinerStatus: UserProfile['examinerStatus'];
  }>({
    aiCredits: userProfile.aiCredits ?? 0,
    humanCredits: userProfile.humanCredits ?? 0,
    role: userProfile.role,
    examinerStatus: userProfile.examinerStatus,
  });
  const recentEventTagsRef = useRef<Map<string, number>>(new Map());
  const suppressPayoutQueuedCodeRef = useRef<Map<string, number>>(new Map());
  const suppressCreditAlertUntilRef = useRef<number>(0);
  const userProfileRef = useRef<UserProfile | null>(userProfile);

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  const showToast = useCallback(
    (msg: string, opts?: { actionLabel?: string; onAction?: () => void }) => {
      setToast({
        message: msg,
        actionLabel: opts?.actionLabel,
        onAction: opts?.onAction,
      });
    },
    []
  );

  const markRecentEventKey = useCallback((key: string) => {
    recentEventTagsRef.current.set(key, Date.now());
  }, []);

  const notifyAppEvent = useCallback(
    (params: {
      toastMessage: string;
      push?: AppPushNotificationPayload;
      actionLabel?: string;
      onAction?: () => void;
      dedupeKey?: string;
    }) => {
      if (params.dedupeKey) {
        const now = Date.now();
        const prevTs = recentEventTagsRef.current.get(params.dedupeKey);
        if (prevTs && now - prevTs < 6000) {
          return;
        }
        recentEventTagsRef.current.set(params.dedupeKey, now);
      }

      showToast(params.toastMessage, {
        actionLabel: params.actionLabel,
        onAction: params.onAction,
      });

      if (params.push && userProfileRef.current?.notifyOnScriptMarked) {
        dispatchBrowserNotification(params.push, params.onAction);
      }
    },
    [showToast]
  );

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (!prevOnlineRef.current) {
        prevOnlineRef.current = true;
        notifyAppEvent({
          toastMessage: 'Back online. Syncing your latest RedPen GH scripts and updates.',
          push: {
            title: 'Back Online — RedPen GH',
            body: 'Connection restored. Syncing your latest scripts, credits, and updates.',
            tag: 'redpen-network-online',
          },
          dedupeKey: 'redpen-network-online',
        });
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (prevOnlineRef.current) {
        prevOnlineRef.current = false;
        notifyAppEvent({
          toastMessage: 'You are offline. Cached marked scripts remain available.',
          push: {
            title: 'Offline Mode — RedPen GH',
            body: 'Connection lost. Cached marked scripts stay available offline.',
            tag: 'redpen-network-offline',
          },
          dedupeKey: 'redpen-network-offline',
        });
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notifyAppEvent]);

  // Alert on remote profile updates (credit additions or examiner promotion)
  useEffect(() => {
    const prev = prevProfileSnapRef.current;
    const nextAi = userProfile.aiCredits ?? 0;
    const nextHuman = userProfile.humanCredits ?? 0;
    const nextRole = userProfile.role;
    const nextExStatus = userProfile.examinerStatus;

    if (
      prev.role !== 'examiner' &&
      nextRole === 'examiner' &&
      nextExStatus === 'verified'
    ) {
      notifyAppEvent({
        toastMessage: 'Your verified WAEC Examiner workspace is now active!',
        push: {
          title: 'Examiner Access Activated — RedPen GH',
          body: 'You can now open the WAEC marking queue and review scripts.',
          tag: 'redpen-role-examiner-active',
        },
        actionLabel: 'Open Queue',
        onAction: () => {
          setRole('examiner');
          setExaminerTab('queue');
        },
        dedupeKey: 'redpen-role-examiner-active',
      });
    }

    const aiDiff = nextAi - prev.aiCredits;
    const humanDiff = nextHuman - prev.humanCredits;
    if (
      (aiDiff > 0 || humanDiff > 0) &&
      Date.now() > suppressCreditAlertUntilRef.current
    ) {
      const parts: string[] = [];
      if (aiDiff > 0) parts.push(`+${aiDiff} AI`);
      if (humanDiff > 0) parts.push(`+${humanDiff} Human`);
      const summary = parts.join(' & ');
      notifyAppEvent({
        toastMessage: `Account updated: ${summary} credit${aiDiff + humanDiff === 1 ? '' : 's'} added.`,
        push: {
          title: 'Credits Added — RedPen GH',
          body: `${summary} marking credit${aiDiff + humanDiff === 1 ? '' : 's'} added to your wallet.`,
          tag: `redpen-credits-${nextAi}-${nextHuman}`,
        },
        dedupeKey: `redpen-credits-${nextAi}-${nextHuman}`,
      });
    }

    prevProfileSnapRef.current = {
      aiCredits: nextAi,
      humanCredits: nextHuman,
      role: nextRole,
      examinerStatus: nextExStatus,
    };
  }, [
    userProfile.aiCredits,
    userProfile.humanCredits,
    userProfile.role,
    userProfile.examinerStatus,
    notifyAppEvent,
  ]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 6500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  // Load verified Paystack wallet credits & auto-verify ?reference= redirect callbacks
  useEffect(() => {
    let cancelled = false;

    void loadPaystackService()
      .then(async (paystackMod) => {
      try {
        const wallet = await paystackMod.fetchPaystackWallet(firebaseUser);
        if (!cancelled) {
          setPaidWallet(wallet);
        }
      } catch {
        // Keep default wallet silently if network is temporarily offline
      }

      if (typeof window === 'undefined' || cancelled) return;
      const params = new URLSearchParams(window.location.search);
      const callbackRef = params.get('reference') || params.get('trxref');
      if (!callbackRef) return;

      params.delete('reference');
      params.delete('trxref');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);

      try {
        suppressCreditAlertUntilRef.current = Date.now() + 8000;
        const verified = await paystackMod.verifyPaystackPayment(firebaseUser, callbackRef);
        if (!cancelled) {
          setPaidWallet(verified.wallet);
          notifyAppEvent({
            toastMessage: `${verified.receipt.packName} verified (${verified.receipt.reference})! Credits added to your wallet.`,
            push: formatPaystackSuccessNotification(verified.receipt),
            actionLabel: 'Submit Script',
            onAction: () => {
              setRole('student');
              setStudentTab('submit');
            },
            dedupeKey: `redpen-paystack-${verified.receipt.reference}`,
          });
        }
      } catch (err) {
        if (!cancelled) {
          showToast(
            err instanceof Error
              ? err.message
              : 'Could not verify Paystack callback payment.'
          );
        }
      }
    }).catch(() => {
      // Wallet refresh will retry on next action if network dropped transiently
    });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, notifyAppEvent, showToast]);

  // Strict RBAC Role Gates & Live Subscriptions
  const isAdmin = Boolean(
    userProfile.role === 'admin' && isAdminEmail(firebaseUser.email)
  );
  const isVerifiedExaminer = Boolean(
    isAdmin ||
      (userProfile.role === 'examiner' &&
        userProfile.examinerStatus === 'verified' &&
        ownAuthStatus !== 'revoked')
  );

  useEffect(() => {
    if (role === 'admin' && !isAdmin) {
      setRole('student');
      setStudentTab('home');
    } else if (role === 'examiner' && !isVerifiedExaminer) {
      setRole('student');
      setStudentTab('home');
      setSelectedExaminerItemId(null);
      setExaminerQueue([]);
    }
  }, [role, isAdmin, isVerifiedExaminer]);

  useEffect(() => {
    let cancelled = false;
    const unsubs: Array<() => void> = [];
    prevScriptStatusesRef.current = null;
    prevPayoutStatusesRef.current = null;
    prevQueueIdsRef.current = null;
    prevSupportTicketIdsRef.current = null;
    prevReferralStatusesRef.current = null;
    prevAuthStatusRef.current = undefined;

    void loadRedpenService()
      .then((serviceMod) => {
        if (cancelled) return;

      if (!isAdmin && firebaseUser.email) {
        unsubs.push(
          serviceMod.subscribeOwnExaminerAuthorization(firebaseUser.email, (status) => {
            const prevStatus = prevAuthStatusRef.current;
            prevAuthStatusRef.current = status;
            setOwnAuthStatus(status);

            if (prevStatus !== undefined && prevStatus !== status && status === 'active') {
              notifyAppEvent({
                toastMessage: 'Your WAEC Examiner authorization is now active.',
                push: {
                  title: 'Examiner Access Activated — RedPen GH',
                  body: 'Your WAEC Examiner workspace is ready.',
                  tag: 'redpen-role-examiner-active',
                },
                actionLabel: 'Open Queue',
                onAction: () => {
                  setRole('examiner');
                  setExaminerTab('queue');
                },
                dedupeKey: 'redpen-role-examiner-active',
              });
            }

            if (status === 'revoked') {
              setExaminerQueue([]);
              setSelectedExaminerItemId(null);
              setUserProfile((prev) =>
                prev && prev.role === 'examiner'
                  ? { ...prev, role: 'student', examinerStatus: 'none' }
                  : prev
              );
              setRole((prevRole) => {
                if (prevRole === 'examiner') {
                  notifyAppEvent({
                    toastMessage: 'Your examiner access was revoked by the Admin.',
                    push: {
                      title: 'Examiner Access Updated — RedPen GH',
                      body: 'Your examiner access was revoked by Admin. Switched to Student View.',
                      tag: 'redpen-examiner-revoked',
                    },
                    dedupeKey: 'redpen-examiner-revoked',
                  });
                  return 'student';
                }
                return prevRole;
              });
            }
          })
        );
      }

      unsubs.push(
        serviceMod.subscribeStudentScripts(firebaseUser.uid, (scripts, meta) => {
          const newlyMarked = detectNewlyMarkedScripts(prevScriptStatusesRef.current, scripts);
          prevScriptStatusesRef.current = buildScriptStatusMap(scripts);
          setStudentScripts(scripts);
          setScriptsFromCache(meta.fromCache);

          if (newlyMarked.length > 0) {
            const [latest, ...rest] = newlyMarked;
            if (userProfileRef.current?.notifyOnScriptMarked) {
              rest.forEach((script) => {
                dispatchBrowserNotification(formatMarkedScriptNotification(script), () => {
                  setRole('student');
                  setStudentTab('scripts');
                  setSelectedStudentScriptId(script.id);
                });
              });
            }
            notifyAppEvent({
              toastMessage: `${latest.code} has been marked! Open My Scripts to view your WAEC red-pen feedback.`,
              push: formatMarkedScriptNotification(latest),
              actionLabel: 'Open Script',
              onAction: () => {
                setRole('student');
                setStudentTab('scripts');
                setSelectedStudentScriptId(latest.id);
              },
              dedupeKey: `redpen-marked-${latest.id}`,
            });
          }
        })
      );

      unsubs.push(
        serviceMod.subscribeSupportTickets(firebaseUser.uid, isAdmin, (tickets) => {
          const newTickets = detectNewSupportTickets(prevSupportTicketIdsRef.current, tickets);
          prevSupportTicketIdsRef.current = buildTicketIdSet(tickets);
          setSupportMessages(tickets);

          if (isAdmin && newTickets.length > 0) {
            const latest = newTickets[0];
            const payload = formatSupportTicketNotification(latest);
            notifyAppEvent({
              toastMessage: `New support ticket ${latest.ticketCode} from ${latest.senderName} (${latest.topic}).`,
              push: payload,
              actionLabel: 'Open Admin',
              onAction: () => {
                setRole('admin');
                setAdminTab('overview');
              },
              dedupeKey: payload.tag,
            });
          }
        })
      );

      unsubs.push(
        serviceMod.subscribeUserReferrals(firebaseUser.uid, (items) => {
          const updatedReferrals = detectReferralUpdates(prevReferralStatusesRef.current, items);
          prevReferralStatusesRef.current = buildReferralStatusMap(items);
          setReferrals(items);

          if (updatedReferrals.length > 0) {
            const latest = updatedReferrals[0];
            const payload = formatReferralNotification(latest);
            notifyAppEvent({
              toastMessage:
                latest.status === 'pack_bought'
                  ? `${latest.friendLabel} bought an Exam Pack! +1 Free Human Credit earned.`
                  : `${latest.friendLabel} signed up with your referral link.`,
              push: payload,
              dedupeKey: payload.tag,
            });
          }
        })
      );

      if (isAdmin) {
        unsubs.push(
          serviceMod.subscribeAuthorizedExaminers(true, (entries) => {
            setAuthorizedExaminers(entries);
          })
        );
        unsubs.push(
          serviceMod.subscribeTrainingLogs(true, (logs) => {
            setTrainingLogs(logs);
          })
        );
      } else {
        setAuthorizedExaminers([]);
        setTrainingLogs([]);
      }

      if (isVerifiedExaminer) {
        unsubs.push(
          serviceMod.subscribeExaminerScripts(firebaseUser.uid, isAdmin, (queue, markedCount) => {
            const newQueueItems = detectNewQueueItems(prevQueueIdsRef.current, queue);
            prevQueueIdsRef.current = buildQueueIdSet(queue);
            setExaminerQueue(queue);
            setMarkedScriptsTotal(markedCount);

            if (newQueueItems.length > 0) {
              const [latest, ...rest] = newQueueItems;
              if (userProfileRef.current?.notifyOnScriptMarked) {
                rest.forEach((item) => {
                  dispatchBrowserNotification(formatNewQueueScriptNotification(item), () => {
                    setRole('examiner');
                    setExaminerTab('queue');
                    setSelectedExaminerItemId(item.id);
                  });
                });
              }
              notifyAppEvent({
                toastMessage: `New script ${latest.code} (${latest.shortSubject}) ready in your marking queue.`,
                push: formatNewQueueScriptNotification(latest),
                actionLabel: 'Review Script',
                onAction: () => {
                  setRole('examiner');
                  setExaminerTab('queue');
                  setSelectedExaminerItemId(latest.id);
                },
                dedupeKey: `redpen-queue-${latest.id}`,
              });
            }
          })
        );
        unsubs.push(
          serviceMod.subscribeExaminers(firebaseUser.uid, isAdmin, (roster) => {
            setAdminExaminers(roster);
          })
        );
        unsubs.push(
          serviceMod.subscribePayoutBatches(firebaseUser.uid, isAdmin, (batches) => {
            const payoutEvents = detectPayoutUpdates(prevPayoutStatusesRef.current, batches);
            prevPayoutStatusesRef.current = buildPayoutStatusMap(batches);
            setAdminPayouts(batches);

            if (payoutEvents.length > 0) {
              const [latest, ...rest] = payoutEvents;
              const now = Date.now();
              const suppressedAt = suppressPayoutQueuedCodeRef.current.get(latest.batch.examinerCode);
              if (
                latest.kind === 'queued' &&
                suppressedAt &&
                now - suppressedAt < 6000
              ) {
                suppressPayoutQueuedCodeRef.current.delete(latest.batch.examinerCode);
                return;
              }

              const openPayoutDestination = () => {
                if (isAdmin) {
                  setRole('admin');
                  setAdminTab('payouts');
                } else {
                  setRole('examiner');
                  setExaminerTab('earnings');
                }
              };

              if (userProfileRef.current?.notifyOnScriptMarked) {
                rest.forEach((evt) => {
                  dispatchBrowserNotification(formatPayoutNotification(evt), openPayoutDestination);
                });
              }

              const payload = formatPayoutNotification(latest);
              notifyAppEvent({
                toastMessage:
                  latest.kind === 'sent'
                    ? `Payout sent: GHS ${latest.batch.amountGhs} (${latest.batch.network}) disbursed to ${latest.batch.examinerName}.`
                    : `Payout queued: GHS ${latest.batch.amountGhs} (${latest.batch.network}) for ${latest.batch.examinerName}.`,
                push: payload,
                actionLabel: isAdmin ? 'View Payouts' : 'View Earnings',
                onAction: openPayoutDestination,
                dedupeKey: payload.tag,
              });
            }
          })
        );
      } else {
        setExaminerQueue([]);
        setAdminExaminers([]);
        setAdminPayouts([]);
      }
    });

    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [firebaseUser.uid, firebaseUser.email, isAdmin, isVerifiedExaminer, notifyAppEvent, setUserProfile]);

  // Reset scroll on navigation
  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [role, studentTab, examinerTab, adminTab, selectedStudentScriptId, selectedExaminerItemId]);

  const weakAreas = useMemo(
    () => deriveWeakAreasFromScripts(studentScripts),
    [studentScripts]
  );

  const ownExaminerRecord = useMemo(
    () => adminExaminers.find((e) => e.id === (firebaseUser.uid ?? userProfile.uid)) ?? null,
    [adminExaminers, firebaseUser.uid, userProfile.uid]
  );

  const freeAiCredits = userProfile.aiCredits ?? 0;
  const paidAiCredits = paidWallet.paidAiCredits;
  const aiCredits = freeAiCredits + paidAiCredits;
  const effectiveHasPurchasedAiPack = Boolean(
    userProfile.hasPurchasedAiPack || paidWallet.hasPurchasedAiPack || paidAiCredits > 0
  );
  const firestoreHumanCredits = userProfile.humanCredits ?? 0;
  const paidHumanCredits = paidWallet.paidHumanCredits;
  const humanCredits = firestoreHumanCredits + paidHumanCredits;
  const referralCode =
    userProfile.referralCode ??
    generateReferralCode(userProfile.displayName, userProfile.uid);
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://redpengh.com';
  const studentReferralLink = buildReferralLink(origin, referralCode);

  const selectedStudentScript =
    studentScripts.find((s) => s.id === selectedStudentScriptId) ?? null;

  const selectedExaminerItem =
    examinerQueue.find((q) => q.id === selectedExaminerItemId) ?? null;

  const inReviewCount = studentScripts.filter((s) => s.status === 'in_review').length;
  const cachedMarkedCount = studentScripts.filter((s) => s.status === 'marked').length;
  const offlineBanner = getOfflineBannerCopy({
    isOnline,
    scriptsFromCache,
    cachedMarkedCount,
  });
  const pendingPayoutCount = adminPayouts.filter((p) => p.status === 'pending').length;

  const hasManuallySwitchedRoleRef = useRef<boolean>(false);

  useEffect(() => {
    if (!hasManuallySwitchedRoleRef.current && role !== initialRole) {
      if (
        (initialRole === 'admin' && isAdmin) ||
        (initialRole === 'examiner' && isVerifiedExaminer)
      ) {
        setRole(initialRole);
      }
    }
  }, [initialRole, isAdmin, isVerifiedExaminer, role]);

  const handleRoleChange = (nextRole: AppRole) => {
    if (nextRole === 'admin' && !isAdmin) return;
    if (nextRole === 'examiner' && !isVerifiedExaminer) return;
    hasManuallySwitchedRoleRef.current = true;
    setRole(nextRole);
    setSelectedStudentScriptId(null);
    setSelectedExaminerItemId(null);
  };

  const handleStudentTabChange = (tab: StudentTab) => {
    setStudentTab(tab);
    setSelectedStudentScriptId(null);
  };

  const handleExaminerTabChange = (tab: ExaminerTab) => {
    setExaminerTab(tab);
    setSelectedExaminerItemId(null);
  };

  const openPackCheckout = (initialPackId?: MomoPackId) => {
    setPackCheckoutModal({ isOpen: true, initialPackId });
  };

  const handleRecordInvite = async (friendLabel: string) => {
    const serviceMod = await loadRedpenService();
    const created = await serviceMod.createInvitedReferralInFirestore({
      referrerUid: firebaseUser.uid,
      referrerCode: referralCode,
      friendLabel,
    });
    notifyAppEvent({
      toastMessage: `Recorded invite for ${friendLabel}.`,
      push: {
        title: 'Referral Invite Saved — RedPen GH',
        body: `Invite tracked for ${friendLabel}. Earn 1 Free Human Credit when they buy an Exam Pack.`,
        tag: `redpen-invite-${created.id}`,
      },
      dedupeKey: `redpen-invite-${created.id}`,
    });
  };

  const handleInitializePaystackCheckout = async (payload: {
    pack: MomoPack;
    paymentMethod: PaymentMethod;
    act772Consent: boolean;
  }): Promise<{ access_code: string; reference: string }> => {
    const paystackMod = await loadPaystackService();
    const init = await paystackMod.initializePaystackCheckout(firebaseUser, {
      packId: payload.pack.id,
      paymentMethod: payload.paymentMethod,
      act772Consent: payload.act772Consent,
    });
    return {
      access_code: init.access_code,
      reference: init.reference,
    };
  };

  const handleVerifyPaystackPayment = async (reference: string): Promise<void> => {
    suppressCreditAlertUntilRef.current = Date.now() + 8000;
    const paystackMod = await loadPaystackService();
    const verified = await paystackMod.verifyPaystackPayment(firebaseUser, reference);
    setPaidWallet(verified.wallet);
    notifyAppEvent({
      toastMessage: `${verified.receipt.packName} verified (${verified.receipt.reference})! Credits added to your wallet.`,
      push: formatPaystackSuccessNotification(verified.receipt),
      actionLabel: 'Submit Script',
      onAction: () => {
        setRole('student');
        setStudentTab('submit');
      },
      dedupeKey: `redpen-paystack-${verified.receipt.reference}`,
    });
  };

  const handleSubmitScript = async (payload: {
    exam: ExamType;
    subject: SubjectType;
    markingMode: MarkingMode;
    question: string;
    uploadedImageUrl?: string;
    uploadedImageUrls?: string[];
    skipAiDraft?: boolean;
    onStageChange?: (stage: 'ai_draft' | 'saving') => void;
  }): Promise<string> => {
    const [{ nextScriptCode }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/markingLogic')),
      loadRedpenService(),
    ]);

    const allCodes = [
      ...studentScripts.map((s) => s.code),
      ...examinerQueue.map((q) => q.code),
    ];
    const code = nextScriptCode(allCodes);

    let aiDraft: AiDraftMarksResponse | null = null;
    if (!payload.skipAiDraft || payload.markingMode === 'ai_only') {
      payload.onStageChange?.('ai_draft');
      aiDraft = await serviceMod.requestAiDraftMarks(firebaseUser, {
        exam: payload.exam,
        subject: payload.subject,
        question: payload.question,
        imageDataUrl: payload.uploadedImageUrl,
        imageDataUrls: payload.uploadedImageUrls,
        context: 'student_submit',
      });
    }

    payload.onStageChange?.('saving');

    const canUseFreeFirestoreAi =
      freeAiCredits >= 1 &&
      (Boolean(userProfile.hasPurchasedAiPack) ||
        (payload.subject === 'English Language Paper 2' &&
          !userProfile.freeEnglishDiagnosticUsed) ||
        (payload.subject === 'Core Maths Paper 2' &&
          !userProfile.freeMathsDiagnosticUsed));

    const usePaidServerCredit =
      payload.markingMode === 'ai_only'
        ? !canUseFreeFirestoreAi && paidAiCredits >= 1
        : firestoreHumanCredits < 1 && paidHumanCredits >= 1;

    const scriptId = `${code.toLowerCase().replace(/[^a-z0-9_-]/g, '')}-${Date.now().toString(36)}`;
    const consumeKey = `sub_${scriptId}`;
    let paystackMod: typeof import('../../services/paystackService') | null = null;

    if (usePaidServerCredit) {
      paystackMod = await loadPaystackService();
      const updatedWallet = await paystackMod.consumePaidWalletCredit(firebaseUser, {
        creditType: payload.markingMode,
        consumeKey,
      });
      setPaidWallet(updatedWallet);
    }

    try {
      const createdScriptId = await serviceMod.submitScriptTransaction({
        studentUid: firebaseUser.uid,
        scriptId,
        code,
        exam: payload.exam,
        subject: payload.subject,
        markingMode: payload.markingMode,
        question: payload.question,
        uploadedImageUrl: payload.uploadedImageUrl,
        uploadedImageUrls: payload.uploadedImageUrls,
        aiDraft,
        usePaidServerCredit,
      });

      setStudentTab('scripts');
      setSelectedStudentScriptId(createdScriptId);
      const isAiOnly = payload.markingMode === 'ai_only';
      notifyAppEvent({
        toastMessage: isAiOnly
          ? `${code} marked with instant WAEC AI rubric feedback!`
          : `${code} submitted for verified WAEC examiner review & 90s voice note.`,
        push: {
          title: isAiOnly
            ? `${code} AI Check Ready — RedPen GH`
            : `${code} Submitted — RedPen GH`,
          body: isAiOnly
            ? `${payload.subject} marked with instant WAEC AI rubric feedback.`
            : `${payload.subject} queued for a verified WAEC examiner & 90s voice note (24h SLA).`,
          tag: `redpen-submit-${createdScriptId}`,
        },
        actionLabel: 'View Script',
        onAction: () => {
          setRole('student');
          setStudentTab('scripts');
          setSelectedStudentScriptId(createdScriptId);
        },
        dedupeKey: `redpen-submit-${createdScriptId}`,
      });
      return createdScriptId;
    } catch (err) {
      if (usePaidServerCredit && paystackMod) {
        const refundedWallet = await paystackMod.refundPaidWalletCredit(
          firebaseUser,
          consumeKey
        );
        if (refundedWallet) {
          setPaidWallet(refundedWallet);
        }
      }
      throw err;
    }
  };

  const handleUpgradeScriptToHuman = async (script: StudentScript) => {
    if (humanCredits >= 1) {
      setIsUpgradingScript(true);
      const usePaidServerCredit = firestoreHumanCredits < 1 && paidHumanCredits >= 1;
      const consumeKey = `upg_${script.id}_${Date.now().toString(36)}`;
      let paystackMod: typeof import('../../services/paystackService') | null = null;

      try {
        if (usePaidServerCredit) {
          paystackMod = await loadPaystackService();
          const updatedWallet = await paystackMod.consumePaidWalletCredit(firebaseUser, {
            creditType: 'human_verified',
            consumeKey,
          });
          setPaidWallet(updatedWallet);
        }

        const serviceMod = await loadRedpenService();
        try {
          await serviceMod.upgradeAiScriptToHumanTransaction({
            studentUid: firebaseUser.uid,
            scriptId: script.id,
            usePaidServerCredit,
          });
        } catch (firestoreErr) {
          if (usePaidServerCredit && paystackMod) {
            const refundedWallet = await paystackMod.refundPaidWalletCredit(
              firebaseUser,
              consumeKey
            );
            if (refundedWallet) {
              setPaidWallet(refundedWallet);
            }
          }
          throw firestoreErr;
        }

        notifyAppEvent({
          toastMessage: `${script.code} upgraded to Human-Verified marking! A WAEC examiner will attach your 90s voice note within 24 hours.`,
          push: {
            title: `${script.code} Upgraded — RedPen GH`,
            body: 'Queued for verified WAEC examiner red-pen marking & 90s voice note.',
            tag: `redpen-upgrade-${script.id}`,
          },
          dedupeKey: `redpen-upgrade-${script.id}`,
        });
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : 'Could not upgrade script right now. Please try again.'
        );
      } finally {
        setIsUpgradingScript(false);
      }
      return;
    }

    openPackCheckout('single');
  };

  const handleRunAiDraftForQueueItem = async (
    item: ExaminerQueueItem
  ): Promise<AiDraftMarksResponse> => {
    const [{ normalizeScriptImageUrls }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/compressionBudget')),
      loadRedpenService(),
    ]);

    const imageUrls = normalizeScriptImageUrls(item.uploadedImageUrls, item.uploadedImageUrl);
    const sheetLines = item.sheetContent?.lines;

    if (imageUrls.length === 0 && (!sheetLines || sheetLines.length === 0)) {
      throw new Error('This script has no readable answer lines or uploaded page photos for AI analysis.');
    }

    const draft = await serviceMod.requestAiDraftMarks(firebaseUser, {
      exam: item.exam,
      subject: item.subject,
      question: item.question,
      imageDataUrls: imageUrls.length > 0 ? imageUrls : undefined,
      sheetLines,
      context: 'examiner_review',
    });

    notifyAppEvent({
      toastMessage: `WAEC AI pre-marking refreshed for ${item.code}.`,
      push: {
        title: `AI Pre-Marking Ready — ${item.code}`,
        body: 'WAEC rubric draft refreshed and ready for examiner verification.',
        tag: `redpen-aidraft-${item.id}`,
      },
    });
    return draft;
  };

  const handleApproveExaminerScript = async (payload: {
    item: ExaminerQueueItem;
    annotations: ScriptAnnotation[];
    coema?: CoemaScores;
    mathsSteps?: MathsStep[];
    errorNotes: ErrorNote[];
    voiceDurationSec: number;
    voiceAudioDataUrl?: string;
    examinerSummary: string;
    humanTranscription?: string[];
    aiBaseline?: {
      generated: boolean;
      transcription: string[];
      coema?: CoemaScores;
      mathsSteps?: MathsStep[];
      annotations: ScriptAnnotation[];
      errorNotes: ErrorNote[];
      examinerSummary: string;
    };
  }) => {
    const [{ buildTrainingLogRecord }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/trainingLogs')),
      loadRedpenService(),
    ]);

    const examinerCode =
      ownExaminerRecord?.examinerCode ?? userProfile.examinerCode ?? 'EX-GH-118';

    const trainingLog = buildTrainingLogRecord({
      item: payload.item,
      examinerUid: firebaseUser.uid,
      examinerCode,
      aiBaseline: payload.aiBaseline,
      humanFinal: {
        transcription: payload.humanTranscription,
        coema: payload.coema,
        mathsSteps: payload.mathsSteps,
        annotations: payload.annotations,
        errorNotes: payload.errorNotes,
        examinerSummary: payload.examinerSummary,
      },
    });

    await serviceMod.approveScriptInFirestore({
      examinerUid: firebaseUser.uid,
      examinerCode,
      scriptId: payload.item.id,
      annotations: payload.annotations,
      coema: payload.coema,
      mathsSteps: payload.mathsSteps,
      errorNotes: payload.errorNotes,
      voiceDurationSec: payload.voiceDurationSec,
      voiceAudioDataUrl: payload.voiceAudioDataUrl,
      examinerSummary: payload.examinerSummary,
      trainingLog,
    });

    setCompletedSessionCodes((prev) => [...prev, payload.item.code]);
    setSelectedExaminerItemId(null);
    notifyAppEvent({
      toastMessage: `${payload.item.code} approved & returned to student. +GHS 6 added to today's earnings.`,
      push: {
        title: `${payload.item.code} Approved & Returned`,
        body: 'Feedback sent to student. +GHS 6 added to your pending earnings.',
        tag: `redpen-approved-${payload.item.id}`,
      },
      actionLabel: 'View Earnings',
      onAction: () => {
        setRole('examiner');
        setExaminerTab('earnings');
      },
      dedupeKey: `redpen-approved-${payload.item.id}`,
    });
  };

  const handleAddAuthorizedExaminer = async (payload: {
    email: string;
    fullName: string;
    subjectSpecialty: SubjectType;
    ntcLicenseNumber?: string;
    momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
    momoNumber?: string;
  }) => {
    if (!isAdmin) {
      throw new Error('Forbidden: Only the Admin account can add examiners.');
    }

    const [{ formatGhanaPhone }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/examinerOnboarding')),
      loadRedpenService(),
    ]);

    const created = await serviceMod.adminAddAuthorizedExaminer(firebaseUser, payload);
    const momoNote = created.momoNumber
      ? ` MoMo: ${created.momoNetwork ?? 'MTN MoMo'} (${formatGhanaPhone(created.momoNumber)}).`
      : '';
    notifyAppEvent({
      toastMessage: `${created.fullName} (${created.email}) added to Authorised Examiners as Pending Login.${momoNote}`,
      push: {
        title: `Examiner Added — ${created.fullName}`,
        body: `Authorised (${created.examinerCode}) for ${created.subjectSpecialty}.`,
        tag: `redpen-auth-add-${created.emailKey}`,
      },
    });
  };

  const handleUpdateExaminerMomo = async (payload: {
    emailKey: string;
    momoNetwork: 'MTN MoMo' | 'Telecel Cash';
    momoNumber: string;
  }) => {
    if (!isAdmin) {
      throw new Error('Forbidden: Only the Admin account can update examiner MoMo numbers.');
    }

    const [{ formatGhanaPhone }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/examinerOnboarding')),
      loadRedpenService(),
    ]);

    const updated = await serviceMod.adminUpdateExaminerMomo(firebaseUser, payload);
    const target = authorizedExaminers.find((entry) => entry.emailKey === payload.emailKey);
    const formattedPhone = formatGhanaPhone(updated.momoNumber);
    notifyAppEvent({
      toastMessage: `Saved ${updated.momoNetwork} (${formattedPhone}) for ${
        target?.fullName ?? 'examiner'
      }.`,
      push: {
        title: `MoMo Updated — ${target?.fullName ?? 'Examiner'}`,
        body: `Payout destination set to ${updated.momoNetwork} (${formattedPhone}).`,
        tag: `redpen-momo-${payload.emailKey}`,
      },
    });
  };

  const handleRevokeAuthorizedExaminer = async (emailKey: string) => {
    if (!isAdmin) {
      throw new Error('Forbidden: Only the Admin account can revoke examiner access.');
    }

    const serviceMod = await loadRedpenService();
    const target = authorizedExaminers.find((entry) => entry.emailKey === emailKey);
    await serviceMod.adminRevokeAuthorizedExaminer(firebaseUser, emailKey);
    notifyAppEvent({
      toastMessage: target
        ? `Revoked examiner access for ${target.fullName}. Account downgraded to Student and blocked from the queue.`
        : 'Examiner access revoked and account downgraded to Student.',
      push: {
        title: `Examiner Revoked${target ? ` — ${target.fullName}` : ''}`,
        body: 'Examiner queue access removed and account downgraded to Student.',
        tag: `redpen-revoke-${emailKey}`,
      },
    });
  };

  const handleTogglePauseExaminer = async (examinerId: string) => {
    const target = adminExaminers.find((e) => e.id === examinerId);
    if (!target) return;
    const nextStatus = target.status === 'verified' ? 'paused' : 'verified';
    const serviceMod = await loadRedpenService();
    await serviceMod.adminUpdateExaminerStatus(examinerId, nextStatus);
    const toastMessage =
      nextStatus === 'paused'
        ? `${target.examinerCode} paused from receiving new script assignments.`
        : `${target.examinerCode} restored to active marking rotation.`;
    notifyAppEvent({
      toastMessage,
      push: {
        title: `Examiner Status Updated — ${target.examinerCode}`,
        body: toastMessage,
        tag: `redpen-examiner-status-${examinerId}`,
      },
    });
  };

  const handleCreatePayoutBatchForExaminer = async (examiner: AdminExaminerRecord) => {
    const [{ formatGhanaPhone }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/examinerOnboarding')),
      loadRedpenService(),
    ]);

    const scriptsCount = Math.max(1, Math.floor(examiner.pendingPayoutGhs / 6));
    const matchedAuthorized = examiner.email
      ? authorizedExaminers.find(
          (entry) => entry.email.toLowerCase() === examiner.email?.toLowerCase()
        )
      : undefined;
    const targetNetwork = examiner.momoNumber
      ? examiner.momoNetwork
      : (matchedAuthorized?.momoNetwork ?? examiner.momoNetwork);
    const targetMomoNumber = examiner.momoNumber || matchedAuthorized?.momoNumber;

    suppressPayoutQueuedCodeRef.current.set(examiner.examinerCode, Date.now());
    await serviceMod.createPayoutBatch({
      examinerUid: examiner.id,
      examinerCode: examiner.examinerCode,
      examinerName: examiner.name,
      scriptsCount,
      network: targetNetwork,
      momoNumber: targetMomoNumber || 'MoMo Not Set',
    });
    const amountGhs = scriptsCount * 6;
    notifyAppEvent({
      toastMessage: targetMomoNumber
        ? `Queued GHS ${amountGhs} payout batch for ${examiner.name} -> ${targetNetwork} (${formatGhanaPhone(targetMomoNumber)}).`
        : `Queued GHS ${amountGhs} payout batch for ${examiner.name}. Add their MoMo phone number in Authorised Examiners before payouts.`,
      push: {
        title: `Payout Queued — GHS ${amountGhs}`,
        body: `${examiner.name} (${targetNetwork}${targetMomoNumber ? ` · ${formatGhanaPhone(targetMomoNumber)}` : ''}) queued for disbursement.`,
        tag: `redpen-payout-queued-admin-${examiner.id}`,
      },
    });
  };

  const handleDisbursePayout = async (payoutId: string) => {
    const [{ formatGhanaPhone }, serviceMod] = await Promise.all([
      retryDynamicImport(() => import('../../utils/examinerOnboarding')),
      loadRedpenService(),
    ]);

    const batch = adminPayouts.find((p) => p.id === payoutId);
    markRecentEventKey(`redpen-payout-sent-${payoutId}`);
    await serviceMod.adminDisbursePayouts([payoutId]);
    if (batch) {
      const hasNumber = batch.momoNumber && batch.momoNumber !== 'MoMo Not Set' && batch.momoNumber !== 'Registered MoMo';
      const destination = hasNumber
        ? ` (${batch.network} · ${formatGhanaPhone(batch.momoNumber)})`
        : '';
      notifyAppEvent({
        toastMessage: `Approved GHS ${batch.amountGhs} payout to ${batch.examinerName}${destination}.`,
        push: formatPayoutNotification({ kind: 'sent', batch }),
      });
    }
  };

  const handleDisburseAllPending = async () => {
    const pending = adminPayouts.filter((p) => p.status === 'pending');
    const pendingTotal = pending.reduce((sum, p) => sum + p.amountGhs, 0);
    pending.forEach((p) => markRecentEventKey(`redpen-payout-sent-${p.id}`));
    const serviceMod = await loadRedpenService();
    await serviceMod.adminDisbursePayouts(pending.map((p) => p.id));
    notifyAppEvent({
      toastMessage: `Approved all pending examiner payouts (GHS ${pendingTotal}).`,
      push: {
        title: `All Payouts Sent — GHS ${pendingTotal}`,
        body: `${pending.length} examiner payout batch${pending.length === 1 ? '' : 'es'} disbursed via MoMo.`,
        tag: 'redpen-payout-sent-all',
      },
    });
  };

  const handleReassignScript = async (scriptId: string, scriptCode: string) => {
    const verifiedPool = adminExaminers.filter((e) => e.status === 'verified');
    const chosen = verifiedPool[0];
    if (!chosen) {
      showToast('No verified examiners available to assign yet.');
      return;
    }
    const serviceMod = await loadRedpenService();
    await serviceMod.adminReassignScript(scriptId, chosen.id, chosen.examinerCode);
    notifyAppEvent({
      toastMessage: `${scriptCode} assigned to ${chosen.name} (${chosen.examinerCode}).`,
      push: {
        title: `Script Assigned — ${scriptCode}`,
        body: `Assigned to ${chosen.name} (${chosen.examinerCode}).`,
        tag: `redpen-assign-${scriptId}`,
      },
    });
  };

  const handleInspectScriptInExaminer = (scriptId: string) => {
    setRole('examiner');
    setExaminerTab('queue');
    setSelectedExaminerItemId(scriptId);
  };

  const handleSendSupportMessage = async (payload: {
    senderName: string;
    senderEmail: string;
    topic: SupportTopic;
    scriptCode?: string;
    message: string;
  }): Promise<SupportMessage> => {
    const serviceMod = await loadRedpenService();
    const created = await serviceMod.createSupportTicketInFirestore({
      userUid: firebaseUser.uid,
      ...payload,
    });
    markRecentEventKey(`redpen-support-${created.id}`);
    notifyAppEvent({
      toastMessage: `Support ticket ${created.ticketCode} saved for ${BUSINESS_INFO.supportEmail}.`,
      push: {
        title: `Support Ticket Sent — ${created.ticketCode}`,
        body: `Topic: ${created.topic}. Saved for ${BUSINESS_INFO.supportEmail}.`,
        tag: `redpen-support-sent-${created.id}`,
      },
    });
    return created;
  };

  const handleToggleMarkedNotifications = async (nextEnabled: boolean) => {
    setNotificationFeedback(null);
    setIsSavingNotificationPref(true);
    try {
      const serviceMod = await loadRedpenService();
      if (nextEnabled) {
        const permission = await requestBrowserNotificationPermission();
        setNotificationPermission(permission);

        if (permission === 'denied') {
          setNotificationFeedback({
            type: 'error',
            message:
              'Browser notifications are currently blocked for this site. Allow notifications in your browser settings and try again.',
          });
          showToast('Notifications are blocked in your browser settings.');
          return;
        }

        await serviceMod.updateMarkedNotificationPreference(firebaseUser.uid, true);

        if (permission === 'unsupported') {
          setNotificationFeedback({
            type: 'info',
            message:
              'Preference saved to your profile. This browser does not support desktop push notifications, so in-app alerts will notify you on new activity.',
          });
          showToast('App push alerts enabled for your profile.');
        } else {
          showToast(
            "Push notifications enabled — you'll be alerted for marked scripts, payments, payouts, and updates."
          );
        }
      } else {
        await serviceMod.updateMarkedNotificationPreference(firebaseUser.uid, false);
        showToast('Push notifications turned off.');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not save notification preference. Please try again.';
      setNotificationFeedback({ type: 'error', message: msg });
    } finally {
      setIsSavingNotificationPref(false);
    }
  };

  const handleSendTestNotification = () => {
    const dispatched = dispatchBrowserNotification({
      title: 'RedPen GH — Push Alerts Ready',
      body: "You'll receive instant alerts for marked scripts, successful payments, examiner payouts, queue items, and app updates.",
      tag: 'redpen-test-alert',
    });
    if (!dispatched) {
      setNotificationPermission(getBrowserNotificationPermission());
      setNotificationFeedback({
        type: 'info',
        message: 'Could not display a system notification in this window. Check browser notification permissions.',
      });
    } else {
      showToast('Test push notification sent.');
    }
  };

  const openSettingsModal = () => {
    setNotificationPermission(getBrowserNotificationPermission());
    setNotificationFeedback(null);
    setIsSettingsModalOpen(true);
  };

  return (
    <div className="min-h-dvh w-full bg-slate-50 text-[#0F172A] overflow-x-hidden flex flex-col">
      <TopHeader
        userProfile={userProfile}
        role={role}
        studentTab={studentTab}
        examinerTab={examinerTab}
        adminTab={adminTab}
        inReviewCount={inReviewCount}
        pendingCount={examinerQueue.length}
        pendingPayoutCount={pendingPayoutCount}
        onRoleChange={handleRoleChange}
        onStudentTabChange={handleStudentTabChange}
        onExaminerTabChange={handleExaminerTabChange}
        onAdminTabChange={setAdminTab}
        onOpenSupport={() => setIsSupportModalOpen(true)}
        onOpenSettings={openSettingsModal}
        onSignOut={() => void onSignOut()}
      />

      <div ref={mainScrollRef} className="flex-1 w-full flex flex-col">
        <main className="flex-1 w-full max-w-md md:max-w-3xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto px-4 md:px-6 lg:px-8 pt-4 md:pt-6 lg:pt-8 pb-8 md:pb-12">
          {offlineBanner && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-amber-200 bg-[#FEF3C7] p-4 flex items-start gap-3 text-[#78350F]"
            >
              <WifiOff className="w-4 h-4 text-[#78350F] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-bold">{offlineBanner.headline}</p>
                <p className="text-sm mt-0.5 leading-relaxed">
                  {offlineBanner.detail}
                </p>
              </div>
            </div>
          )}

          <ErrorBoundary
            inline
            resetKey={`${role}:${studentTab}:${examinerTab}:${adminTab}:${selectedStudentScriptId ?? ''}:${selectedExaminerItemId ?? ''}`}
          >
            <Suspense fallback={VIEW_FALLBACK}>
            {role === 'admin' && isAdmin ? (
              <AdminDashboardView
                activeTab={adminTab}
                onTabChange={setAdminTab}
                pendingScripts={examinerQueue}
                markedScriptsTotal={markedScriptsTotal}
                examiners={adminExaminers}
                authorizedExaminers={authorizedExaminers}
                payouts={adminPayouts}
                supportMessages={supportMessages}
                trainingLogs={trainingLogs}
                onAddAuthorizedExaminer={handleAddAuthorizedExaminer}
                onUpdateExaminerMomo={handleUpdateExaminerMomo}
                onRevokeAuthorizedExaminer={handleRevokeAuthorizedExaminer}
                onTogglePauseExaminer={handleTogglePauseExaminer}
                onDisbursePayout={handleDisbursePayout}
                onDisburseAllPending={handleDisburseAllPending}
                onCreatePayoutBatchForExaminer={handleCreatePayoutBatchForExaminer}
                onReassignScript={handleReassignScript}
                onInspectScriptInExaminer={handleInspectScriptInExaminer}
              />
            ) : role === 'examiner' && isVerifiedExaminer ? (
              selectedExaminerItem ? (
                <ExaminerReviewView
                  key={selectedExaminerItem.id}
                  item={selectedExaminerItem}
                  onBack={() => setSelectedExaminerItemId(null)}
                  onRunAiDraft={handleRunAiDraftForQueueItem}
                  onApproveAndReturn={handleApproveExaminerScript}
                />
              ) : examinerTab === 'queue' ? (
                <ExaminerQueueView
                  pendingScripts={examinerQueue}
                  onSelectScript={(item) => setSelectedExaminerItemId(item.id)}
                />
              ) : examinerTab === 'earnings' ? (
                <ExaminerEarningsView
                  scriptsMarkedToday={
                    ownExaminerRecord?.scriptsMarkedToday ?? completedSessionCodes.length
                  }
                  completedCodes={completedSessionCodes}
                  ownExaminerRecord={ownExaminerRecord}
                />
              ) : (
                <ExaminerProfileView
                  userProfile={userProfile}
                  ownExaminerRecord={ownExaminerRecord}
                  isAdmin={isAdmin}
                  onSwitchRole={handleRoleChange}
                  onOpenSettings={openSettingsModal}
                  onOpenSupport={() => setIsSupportModalOpen(true)}
                  onSignOut={() => void onSignOut()}
                />
              )
            ) : selectedStudentScript ? (
              <FeedbackDetailView
                script={selectedStudentScript}
                referralLink={studentReferralLink}
                humanCredits={humanCredits}
                isUpgradingToHuman={isUpgradingScript}
                onUpgradeToHuman={(script) => void handleUpgradeScriptToHuman(script)}
                onOpenPackCheckout={() => openPackCheckout('single')}
                onBack={() => setSelectedStudentScriptId(null)}
              />
            ) : studentTab === 'home' ? (
              <StudentHomeView
                aiCredits={aiCredits}
                humanCredits={humanCredits}
                freeEnglishDiagnosticUsed={Boolean(userProfile.freeEnglishDiagnosticUsed)}
                freeMathsDiagnosticUsed={Boolean(userProfile.freeMathsDiagnosticUsed)}
                hasPurchasedAiPack={effectiveHasPurchasedAiPack}
                referralCode={referralCode}
                referrals={referrals}
                weakAreas={weakAreas}
                scripts={studentScripts}
                notifyOnScriptMarked={Boolean(userProfile.notifyOnScriptMarked)}
                isSavingNotificationPref={isSavingNotificationPref}
                onToggleMarkedNotifications={handleToggleMarkedNotifications}
                onOpenSettings={openSettingsModal}
                onGoToSubmit={() => handleStudentTabChange('submit')}
                onGoToScripts={() => handleStudentTabChange('scripts')}
                onOpenQuickQuiz={() => onNavigatePublic('/quick-quiz')}
                onOpenScript={(script) => {
                  setStudentTab('scripts');
                  setSelectedStudentScriptId(script.id);
                }}
                onOpenPackCheckout={() => openPackCheckout('exam_pack')}
                onOpenReferModal={() => setIsReferModalOpen(true)}
                onRecordInvite={handleRecordInvite}
              />
            ) : studentTab === 'submit' ? (
              <SubmitScriptView
                aiCredits={aiCredits}
                humanCredits={humanCredits}
                freeEnglishDiagnosticUsed={Boolean(userProfile.freeEnglishDiagnosticUsed)}
                freeMathsDiagnosticUsed={Boolean(userProfile.freeMathsDiagnosticUsed)}
                hasPurchasedAiPack={effectiveHasPurchasedAiPack}
                onOpenPackCheckout={openPackCheckout}
                onSubmitScript={handleSubmitScript}
              />
            ) : (
              <MyScriptsView
                scripts={studentScripts}
                onSelectScript={(script) => setSelectedStudentScriptId(script.id)}
                onGoToSubmit={() => handleStudentTabChange('submit')}
              />
            )}
          </Suspense>
          </ErrorBoundary>
        </main>
        <SiteFooter
          onNavigate={onNavigatePublic}
          hasBottomNav={true}
        />
      </div>

      <BottomNav
        role={role}
        studentTab={studentTab}
        onStudentTabChange={handleStudentTabChange}
        examinerTab={examinerTab}
        onExaminerTabChange={handleExaminerTabChange}
        adminTab={adminTab}
        onAdminTabChange={setAdminTab}
        pendingPayoutCount={pendingPayoutCount}
        inReviewCount={inReviewCount}
        pendingCount={examinerQueue.length}
      />

      {isSupportModalOpen && (
        <ErrorBoundary inline resetKey="support-modal" onDismiss={() => setIsSupportModalOpen(false)}>
          <Suspense fallback={null}>
            <SupportModal
              isOpen={isSupportModalOpen}
              defaultName={userProfile.displayName}
              defaultEmail={userProfile.email}
              onClose={() => setIsSupportModalOpen(false)}
              onSendMessage={handleSendSupportMessage}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {packCheckoutModal.isOpen && (
        <ErrorBoundary
          inline
          resetKey="checkout-modal"
          onDismiss={() => setPackCheckoutModal({ isOpen: false })}
        >
          <Suspense fallback={null}>
            <PackCheckoutModal
              isOpen={packCheckoutModal.isOpen}
              initialPackId={packCheckoutModal.initialPackId}
              paystackConfigured={paidWallet.configured}
              onClose={() => setPackCheckoutModal({ isOpen: false })}
              onInitializeCheckout={handleInitializePaystackCheckout}
              onVerifyPayment={handleVerifyPaystackPayment}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {isReferModalOpen && (
        <ErrorBoundary inline resetKey="refer-modal" onDismiss={() => setIsReferModalOpen(false)}>
          <Suspense fallback={null}>
            <ReferAndEarnModal
              isOpen={isReferModalOpen}
              referralCode={referralCode}
              referrals={referrals}
              onRecordInvite={handleRecordInvite}
              onClose={() => setIsReferModalOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {isSettingsModalOpen && (
        <ErrorBoundary inline resetKey="settings-modal" onDismiss={() => setIsSettingsModalOpen(false)}>
          <Suspense fallback={null}>
            <StudentSettingsModal
              isOpen={isSettingsModalOpen}
              userProfile={userProfile}
              permissionState={notificationPermission}
              offlinePersistenceEnabled={firestorePersistenceMode === 'indexeddb'}
              isSavingNotificationPref={isSavingNotificationPref}
              notificationFeedback={notificationFeedback}
              onToggleMarkedNotifications={handleToggleMarkedNotifications}
              onSendTestNotification={handleSendTestNotification}
              onClose={() => setIsSettingsModalOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {toast && (
        <ToastBanner
          message={toast.message}
          actionLabel={toast.actionLabel}
          onAction={toast.onAction}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}
