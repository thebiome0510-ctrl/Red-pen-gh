import type {
  AdminPayoutBatch,
  ExaminerQueueItem,
  PaystackReceipt,
  ReferralRecord,
  ReferralStatus,
  ScriptStatus,
  StudentScript,
  SupportMessage,
} from '../types/redpen';
import { formatGhanaPhone } from './examinerOnboarding';
import {
  calculateCoemaTotal,
  calculateMathsTotal,
  calculateWaecGrade,
} from './markingLogic';

export type BrowserNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export interface AppPushNotificationPayload {
  title: string;
  body: string;
  tag: string;
}

export type MarkedScriptNotificationPayload = AppPushNotificationPayload;

export interface PayoutNotificationEvent {
  kind: 'queued' | 'sent';
  batch: AdminPayoutBatch;
}

/**
 * Builds a snapshot map of script ID -> status so subsequent Firestore updates
 * can detect transitions into 'marked' without firing on initial load.
 */
export function buildScriptStatusMap(scripts: StudentScript[]): Map<string, ScriptStatus> {
  const map = new Map<string, ScriptStatus>();
  for (const script of scripts) {
    map.set(script.id, script.status);
  }
  return map;
}

/**
 * Returns scripts whose status just transitioned from 'in_review' to 'marked'.
 * Does not fire when previousStatuses is null (initial subscription load) or
 * when a script was already marked.
 */
export function detectNewlyMarkedScripts(
  previousStatuses: Map<string, ScriptStatus> | null,
  currentScripts: StudentScript[]
): StudentScript[] {
  if (!previousStatuses) return [];
  const newlyMarked: StudentScript[] = [];
  for (const script of currentScripts) {
    const prev = previousStatuses.get(script.id);
    if (prev === 'in_review' && script.status === 'marked') {
      newlyMarked.push(script);
    }
  }
  return newlyMarked;
}

/**
 * Formats a concise push notification title & body for a newly marked script.
 */
export function formatMarkedScriptNotification(
  script: StudentScript
): AppPushNotificationPayload {
  let scoreText = '';
  if (script.coema) {
    const total = calculateCoemaTotal(script.coema);
    const { grade } = calculateWaecGrade(total, 50);
    scoreText = ` (${total}/50 · ${grade})`;
  } else if (script.mathsSteps && script.mathsSteps.length > 0) {
    const { earned, possible } = calculateMathsTotal(script.mathsSteps);
    const { grade } = calculateWaecGrade(earned, possible);
    scoreText = ` (${earned}/${possible} · ${grade})`;
  }

  return {
    title: `${script.code} Marked — RedPen GH`,
    body: `Your ${script.shortSubject}${scoreText} is ready with WAEC red-pen markup & examiner feedback.`,
    tag: `redpen-marked-${script.id}`,
  };
}

/**
 * Builds a snapshot map of payout batch ID -> status to detect newly queued
 * batches and pending -> disbursed transitions.
 */
export function buildPayoutStatusMap(
  batches: AdminPayoutBatch[]
): Map<string, AdminPayoutBatch['status']> {
  const map = new Map<string, AdminPayoutBatch['status']>();
  for (const batch of batches) {
    map.set(batch.id, batch.status);
  }
  return map;
}

/**
 * Detects newly created payout batches and payouts whose status transitioned
 * from 'pending' to 'disbursed'. Ignores initial snapshot load.
 */
export function detectPayoutUpdates(
  previousStatuses: Map<string, AdminPayoutBatch['status']> | null,
  currentBatches: AdminPayoutBatch[]
): PayoutNotificationEvent[] {
  if (!previousStatuses) return [];
  const events: PayoutNotificationEvent[] = [];
  for (const batch of currentBatches) {
    const prev = previousStatuses.get(batch.id);
    if (prev === undefined) {
      events.push({
        kind: batch.status === 'disbursed' ? 'sent' : 'queued',
        batch,
      });
    } else if (prev === 'pending' && batch.status === 'disbursed') {
      events.push({
        kind: 'sent',
        batch,
      });
    }
  }
  return events;
}

export function formatPayoutNotification(
  event: PayoutNotificationEvent
): AppPushNotificationPayload {
  const { batch, kind } = event;
  const hasRealMomo =
    Boolean(batch.momoNumber) &&
    batch.momoNumber !== 'MoMo Not Set' &&
    batch.momoNumber !== 'Registered MoMo';
  const momoSuffix = hasRealMomo ? ` · ${formatGhanaPhone(batch.momoNumber)}` : '';

  if (kind === 'sent') {
    return {
      title: `Payout Sent — GHS ${batch.amountGhs}`,
      body: `GHS ${batch.amountGhs} (${batch.network}${momoSuffix}) has been disbursed to ${batch.examinerName}.`,
      tag: `redpen-payout-sent-${batch.id}`,
    };
  }

  return {
    title: `Payout Queued — GHS ${batch.amountGhs}`,
    body: `GHS ${batch.amountGhs} (${batch.scriptsCount} script${batch.scriptsCount === 1 ? '' : 's'} · ${batch.network}${momoSuffix}) queued for ${batch.examinerName}.`,
    tag: `redpen-payout-queued-${batch.id}`,
  };
}

export function buildQueueIdSet(items: ExaminerQueueItem[]): Set<string> {
  return new Set(items.map((item) => item.id));
}

export function detectNewQueueItems(
  previousIds: Set<string> | null,
  currentItems: ExaminerQueueItem[]
): ExaminerQueueItem[] {
  if (!previousIds) return [];
  return currentItems.filter((item) => !previousIds.has(item.id));
}

export function formatNewQueueScriptNotification(
  item: ExaminerQueueItem
): AppPushNotificationPayload {
  return {
    title: `New Script Ready — ${item.code}`,
    body: `${item.shortSubject} (${item.exam}) entered your marking queue (${item.timeLeft}).`,
    tag: `redpen-queue-${item.id}`,
  };
}

export function buildTicketIdSet(tickets: SupportMessage[]): Set<string> {
  return new Set(tickets.map((t) => t.id));
}

export function detectNewSupportTickets(
  previousIds: Set<string> | null,
  currentTickets: SupportMessage[]
): SupportMessage[] {
  if (!previousIds) return [];
  return currentTickets.filter((t) => !previousIds.has(t.id));
}

export function formatSupportTicketNotification(
  ticket: SupportMessage
): AppPushNotificationPayload {
  return {
    title: `New Support Ticket — ${ticket.ticketCode}`,
    body: `${ticket.topic} from ${ticket.senderName}${ticket.scriptCode ? ` (${ticket.scriptCode})` : ''}.`,
    tag: `redpen-support-${ticket.id}`,
  };
}

export function buildReferralStatusMap(
  referrals: ReferralRecord[]
): Map<string, ReferralStatus> {
  const map = new Map<string, ReferralStatus>();
  for (const r of referrals) {
    map.set(r.id, r.status);
  }
  return map;
}

export function detectReferralUpdates(
  previousStatuses: Map<string, ReferralStatus> | null,
  currentReferrals: ReferralRecord[]
): ReferralRecord[] {
  if (!previousStatuses) return [];
  const updates: ReferralRecord[] = [];
  for (const r of currentReferrals) {
    const prev = previousStatuses.get(r.id);
    if (
      prev !== r.status &&
      (r.status === 'signed_up' || r.status === 'pack_bought')
    ) {
      updates.push(r);
    }
  }
  return updates;
}

export function formatReferralNotification(
  referral: ReferralRecord
): AppPushNotificationPayload {
  if (referral.status === 'pack_bought') {
    return {
      title: 'Free Human Credit Earned — RedPen GH',
      body: `${referral.friendLabel} bought an Exam Pack! +1 Human Examiner Credit added to your account.`,
      tag: `redpen-referral-${referral.id}-pack`,
    };
  }
  return {
    title: 'Referral Joined — RedPen GH',
    body: `${referral.friendLabel} signed up with your referral link.`,
    tag: `redpen-referral-${referral.id}-signup`,
  };
}

export function formatPaystackSuccessNotification(
  receipt: PaystackReceipt
): AppPushNotificationPayload {
  const parts: string[] = [];
  if (receipt.aiCredits > 0) parts.push(`+${receipt.aiCredits} AI`);
  if (receipt.humanCredits > 0) parts.push(`+${receipt.humanCredits} Human`);
  const creditsSummary = parts.length > 0 ? `${parts.join(' & ')} credits added.` : 'Credits added to your wallet.';

  return {
    title: `Payment Successful — ${receipt.packName}`,
    body: `Ref ${receipt.reference} confirmed (GHS ${receipt.amountGhs}). ${creditsSummary}`,
    tag: `redpen-paystack-${receipt.reference}`,
  };
}

export function formatActionNotification(
  payload: AppPushNotificationPayload
): AppPushNotificationPayload {
  return payload;
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}

export function dispatchBrowserNotification(
  payload: AppPushNotificationPayload,
  onClick?: () => void
): boolean {
  if (getBrowserNotificationPermission() !== 'granted') {
    return false;
  }
  try {
    const notification = new Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/favicon.ico',
      badge: '/favicon.ico',
    });
    if (onClick) {
      notification.onclick = () => {
        window.focus();
        onClick();
        notification.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}
