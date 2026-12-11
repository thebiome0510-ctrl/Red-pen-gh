declare module '@paystack/inline-js' {
  export interface PaystackTransactionResponse {
    id?: number;
    reference: string;
    message?: string;
    status?: string;
    trans?: string;
    trxref?: string;
  }

  export interface PaystackResumeCallbacks {
    onLoad?: (data: { id?: number; customer?: unknown; accessCode?: string }) => void;
    onSuccess?: (transaction: PaystackTransactionResponse) => void;
    onCancel?: () => void;
    onError?: (error: { message?: string }) => void;
  }

  export default class PaystackPop {
    resumeTransaction(accessCode: string, callbacks?: PaystackResumeCallbacks): unknown;
  }
}
