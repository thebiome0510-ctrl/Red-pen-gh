import type { ScriptAnnotation } from '../types/redpen';

export type PenColor = 'red' | 'green';

export interface LineSegment {
  text: string;
  annotation?: ScriptAnnotation;
}

export interface WordToken {
  text: string;
  isSpace: boolean;
  wordIndex: number; // -1 for whitespace
  charStart: number;
  charEnd: number;
}

export function tokenizeLineWords(line: string): WordToken[] {
  const parts = line.split(/(\s+)/);
  const tokens: WordToken[] = [];
  let charCursor = 0;
  let wordCounter = 0;

  for (const part of parts) {
    if (!part) continue;
    const isSpace = /^\s+$/.test(part);
    const charStart = charCursor;
    const charEnd = charCursor + part.length;
    tokens.push({
      text: part,
      isSpace,
      wordIndex: isSpace ? -1 : wordCounter++,
      charStart,
      charEnd,
    });
    charCursor = charEnd;
  }

  return tokens;
}

export function extractPhraseFromWordRange(
  line: string,
  startWordIndex: number,
  endWordIndex: number
): string {
  const tokens = tokenizeLineWords(line).filter((t) => !t.isSpace);
  if (tokens.length === 0) return '';

  const lo = Math.max(0, Math.min(startWordIndex, endWordIndex));
  const hi = Math.min(tokens.length - 1, Math.max(startWordIndex, endWordIndex));

  const first = tokens[lo];
  const last = tokens[hi];
  if (!first || !last) return '';

  return line.slice(first.charStart, last.charEnd).trim();
}

export function findAnnotationAtCharRange(
  line: string,
  lineAnnotations: ScriptAnnotation[],
  charStart: number,
  charEnd: number
): ScriptAnnotation | undefined {
  const lowerLine = line.toLowerCase();
  for (const ann of lineAnnotations) {
    const needle = ann.highlightText.trim().toLowerCase();
    if (!needle) continue;
    const start = lowerLine.indexOf(needle);
    if (start === -1) continue;
    const end = start + needle.length;
    if (charStart < end && charEnd > start) {
      return ann;
    }
  }
  return undefined;
}

export const RED_TAG_PRESETS = [
  'Spelling (MA -½)',
  'Concord Error',
  'Wrong Tense',
  'Missing Punctuation',
  'Sign Error (A0)',
] as const;

export const GREEN_TAG_PRESETS = [
  'Strong Point (C✓)',
  'Good Expression',
  'Clear Method (M1)',
  'Accurate Step (A1)',
  'Well Structured',
] as const;

export function createManualAnnotation(params: {
  id: string;
  lineIndex: number;
  highlightText: string;
  penColor: PenColor;
  imageX?: number;
  imageY?: number;
  pageIndex?: number;
}): ScriptAnnotation {
  const isRed = params.penColor === 'red';
  return {
    id: params.id,
    lineIndex: params.lineIndex,
    highlightText: params.highlightText.trim(),
    marginTag: isRed ? 'Error' : 'Good',
    type: isRed ? 'error' : 'credit',
    comment: isRed
      ? `Examiner highlighted "${params.highlightText.trim()}" for correction.`
      : `Examiner highlighted "${params.highlightText.trim()}" for credit.`,
    imageX: params.imageX,
    imageY: params.imageY,
    ...(params.pageIndex !== undefined ? { pageIndex: params.pageIndex } : {}),
  };
}

export function updateAnnotationTag(
  annotations: ScriptAnnotation[],
  annId: string,
  nextTag: string
): ScriptAnnotation[] {
  return annotations.map((ann) =>
    ann.id === annId ? { ...ann, marginTag: nextTag } : ann
  );
}

export function upsertLineHighlight(
  annotations: ScriptAnnotation[],
  newAnnotation: ScriptAnnotation,
  lineText?: string
): ScriptAnnotation[] {
  const normalizedTarget = newAnnotation.highlightText.trim().toLowerCase();
  const existingIdx = annotations.findIndex(
    (ann) =>
      ann.lineIndex === newAnnotation.lineIndex &&
      ann.highlightText.trim().toLowerCase() === normalizedTarget
  );

  if (existingIdx !== -1) {
    const existing = annotations[existingIdx];
    // Tapping the same word/phrase with the same pen color removes the highlight; switching pen color updates it
    if (existing.type === newAnnotation.type) {
      return annotations.filter((_, idx) => idx !== existingIdx);
    }
    return annotations.map((ann, idx) =>
      idx === existingIdx ? newAnnotation : ann
    );
  }

  // When dragging a multi-word highlight that overlaps existing marks on the same line, replace overlapped marks cleanly
  if (lineText) {
    const lowerLine = lineText.toLowerCase();
    const newStart = lowerLine.indexOf(normalizedTarget);
    if (newStart !== -1) {
      const newEnd = newStart + normalizedTarget.length;
      const nonOverlapping = annotations.filter((ann) => {
        if (ann.lineIndex !== newAnnotation.lineIndex) return true;
        const needle = ann.highlightText.trim().toLowerCase();
        const annStart = lowerLine.indexOf(needle);
        if (annStart === -1) return true;
        const annEnd = annStart + needle.length;
        const overlaps = newStart < annEnd && newEnd > annStart;
        return !overlaps;
      });
      return [...nonOverlapping, newAnnotation];
    }
  }

  return [...annotations, newAnnotation];
}

export function splitLineWithAnnotations(
  line: string,
  lineAnnotations: ScriptAnnotation[]
): LineSegment[] {
  if (lineAnnotations.length === 0) {
    return [{ text: line }];
  }

  const lowerLine = line.toLowerCase();
  const ranges: Array<{ start: number; end: number; annotation: ScriptAnnotation }> = [];

  for (const ann of lineAnnotations) {
    const needle = ann.highlightText.trim().toLowerCase();
    if (!needle) continue;
    const start = lowerLine.indexOf(needle);
    if (start === -1) continue;
    const end = start + needle.length;

    const overlaps = ranges.some((r) => start < r.end && end > r.start);
    if (!overlaps) {
      ranges.push({ start, end, annotation: ann });
    }
  }

  if (ranges.length === 0) {
    return [{ text: line, annotation: lineAnnotations[0] }];
  }

  ranges.sort((a, b) => a.start - b.start);

  const segments: LineSegment[] = [];
  let cursor = 0;

  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({ text: line.slice(cursor, range.start) });
    }
    segments.push({
      text: line.slice(range.start, range.end),
      annotation: range.annotation,
    });
    cursor = range.end;
  }

  if (cursor < line.length) {
    segments.push({ text: line.slice(cursor) });
  }

  return segments;
}
