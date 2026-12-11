export const FEEDBACK_TOPICS = [
  'Feedback',
  'Marking Question',
  'Payment/Refund Issue',
  'Other',
] as const;

export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];

export interface PublicFeedbackInput {
  name: string;
  email: string;
  topic: string;
  rating: number;
  message: string;
}

export interface ValidatedPublicFeedback {
  name: string;
  email: string;
  topic: FeedbackTopic;
  rating: number;
  message: string;
}

export type FeedbackValidationResult =
  | { valid: true; value: ValidatedPublicFeedback }
  | { valid: false; error: string };

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

export function validatePublicFeedbackInput(input: {
  name?: unknown;
  email?: unknown;
  topic?: unknown;
  rating?: unknown;
  message?: unknown;
}): FeedbackValidationResult {
  const name = stripControlChars(typeof input.name === 'string' ? input.name : '')
    .trim()
    .slice(0, 100);
  if (name.length < 2) {
    return { valid: false, error: 'Please enter your name (at least 2 characters).' };
  }

  const email = stripControlChars(typeof input.email === 'string' ? input.email : '')
    .trim()
    .toLowerCase()
    .slice(0, 120);
  if (!email || !EMAIL_REGEX.test(email)) {
    return { valid: false, error: 'Please enter a valid email address so we can reply.' };
  }

  const rawTopic = typeof input.topic === 'string' ? input.topic.trim() : '';
  const matchedTopic = FEEDBACK_TOPICS.find((t) => t === rawTopic);
  if (!matchedTopic) {
    return { valid: false, error: 'Please select a valid support or feedback topic.' };
  }

  const ratingNum = typeof input.rating === 'number' ? input.rating : Number(input.rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    return { valid: false, error: 'Please choose a star rating from 1 to 5.' };
  }

  const message = stripControlChars(typeof input.message === 'string' ? input.message : '')
    .trim()
    .slice(0, 2000);
  if (message.length < 10) {
    return { valid: false, error: 'Please share a brief message (at least 10 characters).' };
  }

  return {
    valid: true,
    value: {
      name,
      email,
      topic: matchedTopic,
      rating: ratingNum,
      message,
    },
  };
}
