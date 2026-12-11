import type { FeedbackTopic } from '../utils/feedbackValidation';

export interface PublicFeedbackPayload {
  name: string;
  email: string;
  topic: FeedbackTopic;
  rating: number;
  message: string;
}

export interface SubmitPublicFeedbackResponse {
  referenceCode: string;
  responseSla?: string;
}

export async function submitPublicFeedback(
  payload: PublicFeedbackPayload
): Promise<SubmitPublicFeedbackResponse> {
  const resp = await fetch('/api/feedback', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    referenceCode?: string;
    responseSla?: string;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.referenceCode) {
    throw new Error(
      data.error || 'Could not submit your message right now. Please try again.'
    );
  }

  return {
    referenceCode: data.referenceCode,
    responseSla: data.responseSla,
  };
}
