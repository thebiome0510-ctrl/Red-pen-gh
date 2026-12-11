import type {
  CoemaScores,
  ErrorNote,
  ExamType,
  ExaminerQueueItem,
  MathsStep,
  ScriptAnnotation,
  SubjectType,
  TrainingLogRecord,
  TrainingLogSnapshot,
} from '../types/redpen';
import { normalizeScriptImageUrls } from './compressionBudget';
import { COEMA_MAX, calculateCoemaTotal, calculateMathsTotal, sanitizeCoemaScores } from './markingLogic';

/**
 * Removes obvious PII (emails, Ghanaian phone numbers, student/candidate name labels)
 * so training datasets remain strictly anonymized.
 */
export function sanitizeTrainingText(input: string): string {
  return String(input ?? '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]')
    .replace(/(?:\+?233[\s-]?\d{2}|\b0[235]\d)[\s-]?\d{3}[\s-]?\d{4}\b/g, '[PHONE]')
    .replace(
      /^(\s*(?:student\s*name|candidate\s*name|full\s*name|name|index\s*(?:no|number)?)\s*[:\-]\s*).+$/gim,
      '$1[REDACTED]'
    )
    .trim();
}

export function sanitizeTranscriptionLines(lines: string[] | undefined): string[] {
  if (!Array.isArray(lines)) return [];
  return lines
    .map((line) => sanitizeTrainingText(line).slice(0, 400))
    .filter((line) => line.length > 0)
    .slice(0, 60);
}

/**
 * Generates a strictly anonymized non-PII, non-base64 reference pointer for the script image(s).
 */
export function buildScriptImageRef(params: {
  code: string;
  uploadedImageUrl?: string;
  uploadedImageUrls?: string[];
}): string {
  const safeCode =
    params.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24) || 'SCRIPT';
  const pages = normalizeScriptImageUrls(params.uploadedImageUrls, params.uploadedImageUrl);
  if (pages.length > 0) {
    return `script://${safeCode}/pages/${pages.length}`;
  }
  return `script://${safeCode}/text-sheet`;
}

export function computeSnapshotTotals(params: {
  subject: SubjectType;
  coema?: CoemaScores;
  mathsSteps?: MathsStep[];
}): { totalScore: number; maxScore: number; coema?: CoemaScores; mathsSteps?: MathsStep[] } {
  const isEnglish = params.subject === 'English Language Paper 2' || Boolean(params.coema);
  if (isEnglish) {
    const safeCoema = sanitizeCoemaScores(
      params.coema ?? {
        content: 0,
        organisation: 0,
        expression: 0,
        mechanicalAccuracy: 0,
      }
    );
    return {
      totalScore: calculateCoemaTotal(safeCoema),
      maxScore: COEMA_MAX.total,
      coema: safeCoema,
    };
  }
  const safeSteps = (params.mathsSteps ?? []).slice(0, 20).map((s) => ({
    ...s,
    stepLabel: sanitizeTrainingText(s.stepLabel).slice(0, 120),
    workingSummary: sanitizeTrainingText(s.workingSummary).slice(0, 300),
    note: sanitizeTrainingText(s.note).slice(0, 300),
  }));
  const totals = calculateMathsTotal(safeSteps);
  return {
    totalScore: totals.earned,
    maxScore: totals.possible,
    mathsSteps: safeSteps,
  };
}

function sanitizeAnnotations(annotations: ScriptAnnotation[]): ScriptAnnotation[] {
  return annotations.slice(0, 40).map((ann) => ({
    id: String(ann.id ?? '').slice(0, 64),
    lineIndex: Math.max(0, Math.round(Number(ann.lineIndex ?? 0))),
    highlightText: sanitizeTrainingText(ann.highlightText).slice(0, 240),
    marginTag: sanitizeTrainingText(ann.marginTag).slice(0, 60),
    type: ann.type === 'credit' ? 'credit' : 'error',
    comment: sanitizeTrainingText(ann.comment).slice(0, 400),
    ...(typeof ann.imageX === 'number' ? { imageX: Math.round(ann.imageX * 10) / 10 } : {}),
    ...(typeof ann.imageY === 'number' ? { imageY: Math.round(ann.imageY * 10) / 10 } : {}),
    ...(typeof ann.pageIndex === 'number' ? { pageIndex: Math.max(0, Math.round(ann.pageIndex)) } : {}),
  }));
}

function sanitizeErrorNotes(notes: ErrorNote[]): ErrorNote[] {
  return notes.slice(0, 20).map((note) => ({
    id: String(note.id ?? '').slice(0, 64),
    category: sanitizeTrainingText(note.category).slice(0, 120),
    issue: sanitizeTrainingText(note.issue).slice(0, 400),
    howToGainMarks: sanitizeTrainingText(note.howToGainMarks).slice(0, 400),
    marksImpact: sanitizeTrainingText(note.marksImpact).slice(0, 40),
  }));
}

export function buildTrainingSnapshot(params: {
  generated: boolean;
  subject: SubjectType;
  transcription?: string[];
  coema?: CoemaScores;
  mathsSteps?: MathsStep[];
  annotations: ScriptAnnotation[];
  errorNotes: ErrorNote[];
  examinerSummary: string;
}): TrainingLogSnapshot {
  const totals = computeSnapshotTotals({
    subject: params.subject,
    coema: params.coema,
    mathsSteps: params.mathsSteps,
  });
  return {
    generated: Boolean(params.generated),
    transcription: sanitizeTranscriptionLines(params.transcription),
    totalScore: totals.totalScore,
    maxScore: totals.maxScore,
    ...(totals.coema ? { coema: totals.coema } : {}),
    ...(totals.mathsSteps ? { mathsSteps: totals.mathsSteps } : {}),
    annotations: sanitizeAnnotations(params.annotations),
    errorNotes: sanitizeErrorNotes(params.errorNotes),
    examinerSummary: sanitizeTrainingText(params.examinerSummary).slice(0, 2000),
  };
}

function snapshotsDiffer(aiDraft: TrainingLogSnapshot, humanFinal: TrainingLogSnapshot): boolean {
  if (aiDraft.totalScore !== humanFinal.totalScore) return true;
  if (aiDraft.examinerSummary !== humanFinal.examinerSummary) return true;
  if (aiDraft.transcription.join('\n') !== humanFinal.transcription.join('\n')) return true;

  if (JSON.stringify(aiDraft.coema ?? null) !== JSON.stringify(humanFinal.coema ?? null)) {
    return true;
  }
  if (
    JSON.stringify(
      (aiDraft.mathsSteps ?? []).map((s) => ({
        awarded: s.awarded,
        note: s.note,
      }))
    ) !==
    JSON.stringify(
      (humanFinal.mathsSteps ?? []).map((s) => ({
        awarded: s.awarded,
        note: s.note,
      }))
    )
  ) {
    return true;
  }
  if (
    JSON.stringify(
      aiDraft.annotations.map((a) => ({
        lineIndex: a.lineIndex,
        highlightText: a.highlightText,
        marginTag: a.marginTag,
        type: a.type,
        comment: a.comment,
      }))
    ) !==
    JSON.stringify(
      humanFinal.annotations.map((a) => ({
        lineIndex: a.lineIndex,
        highlightText: a.highlightText,
        marginTag: a.marginTag,
        type: a.type,
        comment: a.comment,
      }))
    )
  ) {
    return true;
  }
  if (
    JSON.stringify(
      aiDraft.errorNotes.map((n) => ({
        category: n.category,
        issue: n.issue,
        howToGainMarks: n.howToGainMarks,
        marksImpact: n.marksImpact,
      }))
    ) !==
    JSON.stringify(
      humanFinal.errorNotes.map((n) => ({
        category: n.category,
        issue: n.issue,
        howToGainMarks: n.howToGainMarks,
        marksImpact: n.marksImpact,
      }))
    )
  ) {
    return true;
  }
  return false;
}

export function buildTrainingLogRecord(params: {
  item: ExaminerQueueItem;
  examinerUid?: string;
  examinerCode: string;
  aiBaseline?: {
    generated: boolean;
    transcription?: string[];
    coema?: CoemaScores;
    mathsSteps?: MathsStep[];
    annotations: ScriptAnnotation[];
    errorNotes: ErrorNote[];
    examinerSummary: string;
  };
  humanFinal: {
    transcription?: string[];
    coema?: CoemaScores;
    mathsSteps?: MathsStep[];
    annotations: ScriptAnnotation[];
    errorNotes: ErrorNote[];
    examinerSummary: string;
  };
  now?: Date;
}): TrainingLogRecord {
  const now = params.now ?? new Date();
  const safeCode = params.item.code.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || 'script';
  const id = `tlog-${safeCode}-${now.getTime().toString(36)}`;

  const fallbackTranscription = params.item.sheetContent?.lines ?? [];
  const ai_draft = buildTrainingSnapshot({
    generated: params.aiBaseline?.generated ?? Boolean(params.item.aiDraftGenerated),
    subject: params.item.subject,
    transcription: params.aiBaseline?.transcription ?? fallbackTranscription,
    coema: params.aiBaseline?.coema ?? params.item.draftCoema,
    mathsSteps: params.aiBaseline?.mathsSteps ?? params.item.draftMathsSteps,
    annotations: params.aiBaseline?.annotations ?? params.item.annotations,
    errorNotes: params.aiBaseline?.errorNotes ?? params.item.draftErrorNotes,
    examinerSummary: params.aiBaseline?.examinerSummary ?? params.item.draftExaminerSummary,
  });

  const human_final = buildTrainingSnapshot({
    generated: true,
    subject: params.item.subject,
    transcription: params.humanFinal.transcription ?? fallbackTranscription,
    coema: params.humanFinal.coema,
    mathsSteps: params.humanFinal.mathsSteps,
    annotations: params.humanFinal.annotations,
    errorNotes: params.humanFinal.errorNotes,
    examinerSummary: params.humanFinal.examinerSummary,
  });

  const score_delta = human_final.totalScore - ai_draft.totalScore;
  const was_edited = snapshotsDiffer(ai_draft, human_final);

  return {
    id,
    timestamp: now.toISOString(),
    scriptId: params.item.id,
    scriptCode: params.item.code.slice(0, 24),
    ...(params.examinerUid ? { examinerUid: params.examinerUid } : {}),
    examinerCode: params.examinerCode.slice(0, 32),
    exam: params.item.exam,
    subject: params.item.subject,
    question_text: sanitizeTrainingText(params.item.question).slice(0, 1500),
    script_image_ref: buildScriptImageRef({
      code: params.item.code,
      uploadedImageUrl: params.item.uploadedImageUrl,
      uploadedImageUrls: params.item.uploadedImageUrls,
    }),
    ai_draft,
    human_final,
    score_delta,
    was_edited,
  };
}

export interface TrainingLogStats {
  totalCount: number;
  editedCount: number;
  avgSignedDelta: number;
  avgAbsDelta: number;
}

export function computeTrainingLogStats(logs: TrainingLogRecord[]): TrainingLogStats {
  if (logs.length === 0) {
    return {
      totalCount: 0,
      editedCount: 0,
      avgSignedDelta: 0,
      avgAbsDelta: 0,
    };
  }
  let editedCount = 0;
  let signedSum = 0;
  let absSum = 0;
  for (const log of logs) {
    if (log.was_edited) editedCount += 1;
    signedSum += log.score_delta;
    absSum += Math.abs(log.score_delta);
  }
  return {
    totalCount: logs.length,
    editedCount,
    avgSignedDelta: Math.round((signedSum / logs.length) * 10) / 10,
    avgAbsDelta: Math.round((absSum / logs.length) * 10) / 10,
  };
}

export function formatSignedDelta(delta: number): string {
  const rounded = Math.round(delta * 10) / 10;
  if (rounded > 0) return `+${rounded}`;
  return `${rounded}`;
}

/**
 * Formats anonymized correction pairs as clean JSON Lines (.jsonl) compatible with
 * Vertex AI Gemini supervised fine-tuning (`contents` turns) and few-shot/DPO pipelines.
 */
export function formatTrainingLogsJsonl(logs: TrainingLogRecord[]): string {
  return logs
    .map((log) => {
      const userPromptParts = [
        `Exam: ${log.exam}`,
        `Subject: ${log.subject}`,
        `Question: ${log.question_text}`,
        `Script Ref: ${log.script_image_ref}`,
        log.human_final.transcription.length > 0
          ? `Student Script Transcription:\n${log.human_final.transcription.join('\n')}`
          : 'Student Script Transcription: [Handwritten pages attached via script_image_ref]',
      ];

      const modelTarget = {
        ...(log.human_final.coema ? { coema: log.human_final.coema } : {}),
        ...(log.human_final.mathsSteps ? { mathsSteps: log.human_final.mathsSteps } : {}),
        totalScore: log.human_final.totalScore,
        maxScore: log.human_final.maxScore,
        annotations: log.human_final.annotations,
        errorNotes: log.human_final.errorNotes,
        examinerSummary: log.human_final.examinerSummary,
      };

      const record = {
        id: log.id,
        timestamp: log.timestamp,
        exam: log.exam as ExamType,
        subject: log.subject as SubjectType,
        question_text: log.question_text,
        script_image_ref: log.script_image_ref,
        ai_draft: log.ai_draft,
        human_final: log.human_final,
        score_delta: log.score_delta,
        was_edited: log.was_edited,
        contents: [
          {
            role: 'user',
            parts: [{ text: userPromptParts.join('\n\n') }],
          },
          {
            role: 'model',
            parts: [{ text: JSON.stringify(modelTarget) }],
          },
        ],
      };
      return JSON.stringify(record);
    })
    .join('\n');
}
