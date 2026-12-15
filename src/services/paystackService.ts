import type { User } from 'firebase/auth';
import type {
  MomoPackId,
  PaymentMethod,
  PaystackReceipt,
  PaystackWalletState,
} from '../types/redpen';
import { retryDynamicImport } from '../utils/retryImport';

async function getAuthHeaders(user: User): Promise<Record<string, string>> {
  const idToken = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

export async function fetchPaystackWallet(user: User): Promise<PaystackWalletState> {
  const headers = await getAuthHeaders(user);
  const resp = await fetch('/api/paystack/wallet', {
    method: 'GET',
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<PaystackWalletState> & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || `Could not load wallet balance (HTTP ${resp.status}).`);
  }
  return {
    configured: Boolean(data.configured),
    paidAiCredits: typeof data.paidAiCredits === 'number' ? data.paidAiCredits : 0,
    paidHumanCredits: typeof data.paidHumanCredits === 'number' ? data.paidHumanCredits : 0,
    hasPurchasedAiPack: Boolean(data.hasPurchasedAiPack),
    recentReceipts: Array.isArray(data.recentReceipts) ? data.recentReceipts : [],
  };
}

export interface InitializePaystackResponse {
  reference: string;
  access_code: string;
  authorization_url: string;
  packId: MomoPackId;
  packName: string;
  amountGhs: number;
}

export async function initializePaystackCheckout(
  user: User,
  payload: {
    packId: MomoPackId;
    paymentMethod: PaymentMethod;
    act772Consent: boolean;
  }
): Promise<InitializePaystackResponse> {
  const headers = await getAuthHeaders(user);
  const resp = await fetch('/api/paystack/initialize', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<InitializePaystackResponse> & {
    error?: string;
  };
  if (!resp.ok || !data.access_code || !data.reference) {
    throw new Error(data.error || 'Could not start Paystack checkout. Please try again.');
  }
  return {
    reference: data.reference,
    access_code: data.access_code,
    authorization_url: data.authorization_url ?? '',
    packId: data.packId ?? payload.packId,
    packName: data.packName ?? '',
    amountGhs: typeof data.amountGhs === 'number' ? data.amountGhs : 0,
  };
}

export interface VerifyPaystackResponse {
  ok: true;
  alreadyCredited: boolean;
  receipt: PaystackReceipt;
  wallet: PaystackWalletState;
}

export async function verifyPaystackPayment(
  user: User,
  reference: string
): Promise<VerifyPaystackResponse> {
  const headers = await getAuthHeaders(user);
  const resp = await fetch('/api/paystack/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify({ reference }),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<VerifyPaystackResponse> & {
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.wallet || !data.receipt) {
    throw new Error(
      data.error || 'Could not verify this Paystack transaction yet. Please try again.'
    );
  }
  return {
    ok: true,
    alreadyCredited: Boolean(data.alreadyCredited),
    receipt: data.receipt,
    wallet: data.wallet,
  };
}

export async function consumePaidWalletCredit(
  user: User,
  payload: {
    creditType: 'ai_only' | 'human_verified';
    consumeKey: string;
  }
): Promise<PaystackWalletState> {
  const headers = await getAuthHeaders(user);
  const resp = await fetch('/api/paystack/wallet/consume', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    wallet?: PaystackWalletState;
    error?: string;
  };
  if (!resp.ok || !data.ok || !data.wallet) {
    throw new Error(data.error || 'Could not apply paid credit right now. Please try again.');
  }
  return data.wallet;
}

export async function refundPaidWalletCredit(
  user: User,
  consumeKey: string
): Promise<PaystackWalletState | null> {
  try {
    const headers = await getAuthHeaders(user);
    const resp = await fetch('/api/paystack/wallet/refund-consume', {
      method: 'POST',
      headers,
      body: JSON.stringify({ consumeKey }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      wallet?: PaystackWalletState;
    };
    return data.ok && data.wallet ? data.wallet : null;
  } catch {
    return null;
  }
}

export type PaystackPopupOutcome =
  | { status: 'success'; reference: string }
  | { status: 'cancelled' };

export async function openPaystackPopup(
  accessCode: string,
  fallbackReference: string
): Promise<PaystackPopupOutcome> {
  const { default: PaystackPop } = await retryDynamicImport(
    () => import('@paystack/inline-js')
  );

  return new Promise<PaystackPopupOutcome>((resolve, reject) => {
    let settled = false;
    const popup = new PaystackPop();
    popup.resumeTransaction(accessCode, {
      onSuccess: (transaction) => {
        if (settled) return;
        settled = true;
        resolve({
          status: 'success',
          reference: transaction?.reference || fallbackReference,
        });
      },
      onCancel: () => {
        if (settled) return;
        settled = true;
        resolve({ status: 'cancelled' });
      },
      onError: (popupErr) => {
        if (settled) return;
        settled = true;
        reject(
          new Error(popupErr?.message || 'Paystack checkout encountered an error. Please retry.')
        );
      },
    });
  });
}

