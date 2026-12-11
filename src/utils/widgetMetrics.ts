import type {
  ErrorNote,
  StudentScript,
  SubjectType,
  WeakArea,
} from '../types/redpen';
import {
  COEMA_MAX,
  calculateCoemaTotal,
  calculateMathsTotal,
  calculateWaecGrade,
} from './markingLogic';

export type BreakdownRowStatus = 'strong' | 'solid' | 'focus';

export interface ScoreBreakdownRow {
  id: string;
  shortCode: string;
  label: string;
  sublabel?: string;
  note?: string;
  earned: number;
  max: number;
  percentage: number;
  status: BreakdownRowStatus;
}

export interface ScoreBreakdownSummary {
  scriptId: string;
  scriptCode: string;
  subject: SubjectType;
  shortSubject: StudentScript['shortSubject'];
  mode: 'coema' | 'maths';
  isDraft: boolean;
  totalEarned: number;
  totalPossible: number;
  percentage: number;
  grade: string;
  remark: string;
  rows: ScoreBreakdownRow[];
  weakestRow: ScoreBreakdownRow | null;
}

export type KeyNotesSubjectFilter = 'all' | 'english' | 'maths';

export interface ScriptKeyNoteItem extends ErrorNote {
  scriptId: string;
  scriptCode: string;
  subject: SubjectType;
  shortSubject: StudentScript['shortSubject'];
  isDraft: boolean;
  impactMarks: number;
}

export interface KeyNotesTipsCollection {
  notes: ScriptKeyNoteItem[];
  filteredNotes: ScriptKeyNoteItem[];
  tips: WeakArea[];
  filteredTips: WeakArea[];
  recoverableMarksTotal: number;
  counts: {
    all: number;
    english: number;
    maths: number;
  };
  tipCounts: {
    all: number;
    english: number;
    maths: number;
  };
}

function classifyPercentage(percentage: number): BreakdownRowStatus {
  if (percentage >= 75) return 'strong';
  if (percentage > 55) return 'solid';
  return 'focus';
}

export function hasScriptScoreData(script: StudentScript): boolean {
  const hasScores =
    Boolean(script.coema) || Boolean(script.mathsSteps && script.mathsSteps.length > 0);
  if (!hasScores) return false;
  return script.status === 'marked' || Boolean(script.aiDraftGenerated);
}

export function getScoredScripts(scripts: StudentScript[]): StudentScript[] {
  const scored = scripts.filter(hasScriptScoreData);
  const marked = scored.filter((s) => s.status === 'marked');
  const drafts = scored.filter((s) => s.status !== 'marked');
  return [...marked, ...drafts];
}

export function pickLatestScoredScript(
  scripts: StudentScript[],
  preferredScriptId?: string | null
): StudentScript | null {
  const scored = getScoredScripts(scripts);
  if (scored.length === 0) return null;
  if (preferredScriptId) {
    const match = scored.find((s) => s.id === preferredScriptId);
    if (match) return match;
  }
  return scored[0];
}

export function buildScoreBreakdownSummary(
  script: StudentScript
): ScoreBreakdownSummary | null {
  if (!hasScriptScoreData(script)) return null;

  const isDraft = script.status !== 'marked';

  if (script.coema) {
    const totalEarned = calculateCoemaTotal(script.coema);
    const totalPossible = COEMA_MAX.total;
    const gradeInfo = calculateWaecGrade(totalEarned, totalPossible);

    const rawRows: Array<{
      id: string;
      shortCode: string;
      label: string;
      sublabel: string;
      earned: number;
      max: number;
    }> = [
      {
        id: 'coema-c',
        shortCode: 'C',
        label: 'Content',
        sublabel: 'Relevance & depth of ideas',
        earned: Math.min(COEMA_MAX.content, Math.max(0, Math.round(script.coema.content))),
        max: COEMA_MAX.content,
      },
      {
        id: 'coema-o',
        shortCode: 'O',
        label: 'Organisation',
        sublabel: 'Format, layout & paragraph flow',
        earned: Math.min(
          COEMA_MAX.organisation,
          Math.max(0, Math.round(script.coema.organisation))
        ),
        max: COEMA_MAX.organisation,
      },
      {
        id: 'coema-e',
        shortCode: 'E',
        label: 'Expression',
        sublabel: 'Tone, vocabulary & sentence variety',
        earned: Math.min(COEMA_MAX.expression, Math.max(0, Math.round(script.coema.expression))),
        max: COEMA_MAX.expression,
      },
      {
        id: 'coema-ma',
        shortCode: 'MA',
        label: 'Mechanical Accuracy',
        sublabel: 'Concord, spelling & punctuation',
        earned: Math.min(
          COEMA_MAX.mechanicalAccuracy,
          Math.max(0, Math.round(script.coema.mechanicalAccuracy))
        ),
        max: COEMA_MAX.mechanicalAccuracy,
      },
    ];

    const rows: ScoreBreakdownRow[] = rawRows.map((row) => {
      const pct = row.max > 0 ? Math.round((row.earned / row.max) * 100) : 0;
      return {
        ...row,
        percentage: pct,
        status: classifyPercentage(pct),
      };
    });

    const weakestRow =
      rows.length > 0
        ? rows.reduce((lowest, current) =>
            current.percentage < lowest.percentage ? current : lowest
          )
        : null;

    return {
      scriptId: script.id,
      scriptCode: script.code,
      subject: script.subject,
      shortSubject: script.shortSubject,
      mode: 'coema',
      isDraft,
      totalEarned,
      totalPossible,
      percentage: gradeInfo.percentage,
      grade: gradeInfo.grade,
      remark: gradeInfo.remark,
      rows,
      weakestRow,
    };
  }

  if (script.mathsSteps && script.mathsSteps.length > 0) {
    const { earned, possible } = calculateMathsTotal(script.mathsSteps);
    const gradeInfo = calculateWaecGrade(earned, possible);

    const rows: ScoreBreakdownRow[] = script.mathsSteps.map((step) => {
      const safeMax = Math.max(1, Math.round(step.maxMarks));
      const safeEarned = Math.min(safeMax, Math.max(0, Math.round(step.awarded)));
      const pct = Math.round((safeEarned / safeMax) * 100);
      return {
        id: step.id,
        shortCode: step.code,
        label: step.stepLabel,
        sublabel: step.workingSummary,
        note: step.note,
        earned: safeEarned,
        max: safeMax,
        percentage: pct,
        status: classifyPercentage(pct),
      };
    });

    const weakestRow =
      rows.find((row) => row.earned < row.max) ??
      (rows.length > 0
        ? rows.reduce((lowest, current) =>
            current.percentage < lowest.percentage ? current : lowest
          )
        : null);

    return {
      scriptId: script.id,
      scriptCode: script.code,
      subject: script.subject,
      shortSubject: script.shortSubject,
      mode: 'maths',
      isDraft,
      totalEarned: earned,
      totalPossible: possible,
      percentage: gradeInfo.percentage,
      grade: gradeInfo.grade,
      remark: gradeInfo.remark,
      rows,
      weakestRow,
    };
  }

  return null;
}

export function parseMarksImpact(marksImpact: string): number {
  const match = marksImpact.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function matchesSubjectFilter(
  subject: SubjectType | WeakArea['subject'],
  filter: KeyNotesSubjectFilter
): boolean {
  if (filter === 'all') return true;
  const normalized = subject.toLowerCase();
  if (filter === 'english') return normalized.includes('english');
  return normalized.includes('math');
}

export function collectKeyNotesAndTips(
  scripts: StudentScript[],
  weakAreas: WeakArea[],
  filter: KeyNotesSubjectFilter = 'all'
): KeyNotesTipsCollection {
  const scoredOrDrafted = [
    ...scripts.filter((s) => s.status === 'marked'),
    ...scripts.filter((s) => s.status !== 'marked' && Boolean(s.aiDraftGenerated)),
  ];

  const notes: ScriptKeyNoteItem[] = [];
  for (const script of scoredOrDrafted) {
    for (const note of script.errorNotes) {
      notes.push({
        ...note,
        scriptId: script.id,
        scriptCode: script.code,
        subject: script.subject,
        shortSubject: script.shortSubject,
        isDraft: script.status !== 'marked',
        impactMarks: parseMarksImpact(note.marksImpact),
      });
    }
  }

  const filteredNotes = notes.filter((note) => matchesSubjectFilter(note.subject, filter));
  const filteredTips = weakAreas.filter((area) => matchesSubjectFilter(area.subject, filter));

  const recoverableMarksTotal = filteredNotes.reduce(
    (sum, note) => sum + note.impactMarks,
    0
  );

  return {
    notes,
    filteredNotes,
    tips: weakAreas,
    filteredTips,
    recoverableMarksTotal,
    counts: {
      all: notes.length,
      english: notes.filter((n) => matchesSubjectFilter(n.subject, 'english')).length,
      maths: notes.filter((n) => matchesSubjectFilter(n.subject, 'maths')).length,
    },
    tipCounts: {
      all: weakAreas.length,
      english: weakAreas.filter((t) => matchesSubjectFilter(t.subject, 'english')).length,
      maths: weakAreas.filter((t) => matchesSubjectFilter(t.subject, 'maths')).length,
    },
  };
}
