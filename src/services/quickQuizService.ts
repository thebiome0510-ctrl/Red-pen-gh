import { auth } from '../firebaseAuth';
import type {
  EducationLevel,
  QuickQuizMarkResult,
  QuickQuizQuestion,
} from '../utils/quickQuizConfig';

async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const currentUser = auth.currentUser;
    if (currentUser) {
      const token = await currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Proceed without auth header if token refresh fails on flaky mobile data
  }
  return headers;
}

export async function generateQuickQuizQuestion(params: {
  educationLevel: EducationLevel;
  selectedSubject: string;
  avoidTopics?: string[];
  signal?: AbortSignal;
}): Promise<QuickQuizQuestion> {
  const headers = await getOptionalAuthHeaders();
  const response = await fetch('/api/quick-quiz/generate', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      educationLevel: params.educationLevel,
      selectedSubject: params.selectedSubject,
      avoidTopics: (params.avoidTopics ?? []).slice(-6),
    }),
  });

  const body = (await response.json().catch(() => ({}))) as Partial<QuickQuizQuestion> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      body.error || 'Could not generate a fresh WAEC/BECE question right now. Please try again.'
    );
  }

  if (
    typeof body.topic !== 'string' ||
    typeof body.question !== 'string' ||
    typeof body.marks !== 'number' ||
    typeof body.hint !== 'string'
  ) {
    throw new Error('Received an unexpected question format. Tap Try Another Topic to reload.');
  }

  return {
    topic: body.topic.trim(),
    question: body.question.trim(),
    marks: Math.max(2, Math.min(50, Math.round(body.marks))),
    hint: body.hint.trim(),
  };
}

export async function markQuickQuizSubmission(params: {
  educationLevel: EducationLevel;
  selectedSubject: string;
  question: QuickQuizQuestion;
  imageDataUrl: string;
  leadPhone?: string;
  elapsedSeconds: number;
}): Promise<QuickQuizMarkResult> {
  const headers = await getOptionalAuthHeaders();
  const response = await fetch('/api/quick-quiz/mark', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      educationLevel: params.educationLevel,
      selectedSubject: params.selectedSubject,
      topic: params.question.topic,
      question: params.question.question,
      marks: params.question.marks,
      imageDataUrl: params.imageDataUrl,
      ...(params.leadPhone ? { leadPhone: params.leadPhone } : {}),
      elapsedSeconds: Math.max(0, Math.round(params.elapsedSeconds)),
    }),
  });

  const body = (await response.json().catch(() => ({}))) as Partial<QuickQuizMarkResult> & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      body.error || 'Could not mark your photo right now. Check your network and try again.'
    );
  }

  if (typeof body.scoreAwarded !== 'number' || typeof body.maxMarks !== 'number') {
    throw new Error('Marking response was incomplete. Please tap Mark My Work again.');
  }

  return {
    scoreAwarded: body.scoreAwarded,
    maxMarks: body.maxMarks,
    projectedGrade: typeof body.projectedGrade === 'string' ? body.projectedGrade : 'B3',
    summary: typeof body.summary === 'string' ? body.summary : '',
    rubricBreakdown: Array.isArray(body.rubricBreakdown) ? body.rubricBreakdown : [],
    annotations: Array.isArray(body.annotations) ? body.annotations : [],
    errorNotes: Array.isArray(body.errorNotes) ? body.errorNotes : [],
    voiceFeedbackScript:
      typeof body.voiceFeedbackScript === 'string' ? body.voiceFeedbackScript : '',
  };
}
