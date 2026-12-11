import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Highlighter,
  Pencil,
  PenTool,
  Trash2,
  X,
} from 'lucide-react';
import type { ScriptAnnotation, ScriptSheetContent } from '../../types/redpen';
import {
  GREEN_TAG_PRESETS,
  type PenColor,
  RED_TAG_PRESETS,
  createManualAnnotation,
  extractPhraseFromWordRange,
  findAnnotationAtCharRange,
  splitLineWithAnnotations,
  tokenizeLineWords,
  updateAnnotationTag,
  upsertLineHighlight,
} from '../../utils/annotationHelpers';
import { normalizeScriptImageUrls } from '../../utils/compressionBudget';

interface ScriptPaperViewerProps {
  scriptCode: string;
  uploadedImageUrl?: string;
  uploadedImageUrls?: string[];
  sheetContent?: ScriptSheetContent;
  annotations: ScriptAnnotation[];
  showToggle?: boolean;
  editable?: boolean;
  onAnnotationsChange?: (next: ScriptAnnotation[]) => void;
}

interface DragSelectionState {
  lineIndex: number;
  startWordIndex: number;
  endWordIndex: number;
}

export function ScriptPaperViewer({
  scriptCode,
  uploadedImageUrl,
  uploadedImageUrls,
  sheetContent,
  annotations,
  showToggle = true,
  editable = false,
  onAnnotationsChange,
}: ScriptPaperViewerProps) {
  const imagePages = useMemo(
    () => normalizeScriptImageUrls(uploadedImageUrls, uploadedImageUrl),
    [uploadedImageUrls, uploadedImageUrl]
  );
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [showMarks, setShowMarks] = useState(true);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(
    annotations[0]?.id ?? null
  );
  const [isHighlightToolOpen, setIsHighlightToolOpen] = useState(false);
  const [activePen, setActivePen] = useState<PenColor>('red');
  const [dragSelection, setDragSelection] = useState<DragSelectionState | null>(null);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);

  useEffect(() => {
    setActivePageIndex(0);
  }, [scriptCode, imagePages.length]);

  const safePageIndex =
    imagePages.length > 0 ? Math.min(activePageIndex, imagePages.length - 1) : 0;
  const currentImageUrl = imagePages[safePageIndex];

  const dragRef = useRef<DragSelectionState | null>(null);
  const annotationsRef = useRef(annotations);
  annotationsRef.current = annotations;

  const activeAnnotation =
    annotations.find((a) => a.id === selectedAnnId) ?? annotations[0] ?? null;

  const handleToggleHighlightTool = () => {
    setIsHighlightToolOpen((prev) => {
      const next = !prev;
      if (next) {
        setShowMarks(true);
      } else {
        dragRef.current = null;
        setDragSelection(null);
      }
      return next;
    });
  };

  const commitPhraseHighlight = useCallback(
    (lineIndex: number, phrase: string, fullLine?: string) => {
      if (!editable || !onAnnotationsChange) return;
      const cleanText = phrase.trim();
      if (!cleanText) return;

      const newAnn = createManualAnnotation({
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        lineIndex,
        highlightText: cleanText,
        penColor: activePen,
      });
      const updated = upsertLineHighlight(annotationsRef.current, newAnn, fullLine);
      onAnnotationsChange(updated);

      const matched = updated.find(
        (a) =>
          a.lineIndex === lineIndex &&
          a.highlightText.trim().toLowerCase() === cleanText.toLowerCase()
      );
      setSelectedAnnId(matched?.id ?? updated[0]?.id ?? null);
    },
    [activePen, editable, onAnnotationsChange]
  );

  const finishDragSelection = useCallback(() => {
    const currentDrag = dragRef.current;
    if (!currentDrag || !sheetContent) return;

    dragRef.current = null;
    setDragSelection(null);

    const line = sheetContent.lines[currentDrag.lineIndex];
    if (!line) return;

    const phrase = extractPhraseFromWordRange(
      line,
      currentDrag.startWordIndex,
      currentDrag.endWordIndex
    );
    if (!phrase) return;

    // If user tapped a single word inside an existing multi-word highlight, toggle/recolor that full highlight
    if (currentDrag.startWordIndex === currentDrag.endWordIndex) {
      const words = tokenizeLineWords(line).filter((t) => !t.isSpace);
      const tappedWord = words[currentDrag.startWordIndex];
      if (tappedWord) {
        const existingHit = findAnnotationAtCharRange(
          line,
          annotationsRef.current.filter((a) => a.lineIndex === currentDrag.lineIndex),
          tappedWord.charStart,
          tappedWord.charEnd
        );
        if (existingHit) {
          commitPhraseHighlight(currentDrag.lineIndex, existingHit.highlightText, line);
          return;
        }
      }
    }

    commitPhraseHighlight(currentDrag.lineIndex, phrase, line);
  }, [commitPhraseHighlight, sheetContent]);

  useEffect(() => {
    if (!dragSelection) return;
    const handlePointerUp = () => finishDragSelection();
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragSelection, finishDragSelection]);

  const handleWordPointerDown = (
    e: React.PointerEvent<HTMLSpanElement>,
    lineIndex: number,
    wordIndex: number
  ) => {
    if (!editable || !isHighlightToolOpen || wordIndex < 0) return;
    e.preventDefault();
    const nextDrag: DragSelectionState = {
      lineIndex,
      startWordIndex: wordIndex,
      endWordIndex: wordIndex,
    };
    dragRef.current = nextDrag;
    setDragSelection(nextDrag);
  };

  const handlePaperPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const currentDrag = dragRef.current;
    if (!currentDrag || !editable || !isHighlightToolOpen) return;

    const target = document.elementFromPoint(e.clientX, e.clientY);
    const wordEl = target?.closest<HTMLElement>('[data-highlight-word]');
    if (!wordEl) return;

    const lineIdx = Number(wordEl.dataset.highlightLine);
    const wordIdx = Number(wordEl.dataset.highlightWord);
    if (
      !Number.isNaN(lineIdx) &&
      !Number.isNaN(wordIdx) &&
      lineIdx === currentDrag.lineIndex &&
      wordIdx >= 0 &&
      wordIdx !== currentDrag.endWordIndex
    ) {
      const updatedDrag: DragSelectionState = {
        ...currentDrag,
        endWordIndex: wordIdx,
      };
      dragRef.current = updatedDrag;
      setDragSelection(updatedDrag);
    }
  };

  const handleImageHighlightClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editable || !onAnnotationsChange || !isHighlightToolOpen) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const count = annotations.length + 1;
    const newAnn = createManualAnnotation({
      id: `img-mark-${Date.now()}`,
      lineIndex: count - 1,
      highlightText:
        imagePages.length > 1
          ? `Page ${safePageIndex + 1} · Mark #${count}`
          : `Mark #${count}`,
      penColor: activePen,
      imageX: Math.max(8, Math.min(92, x)),
      imageY: Math.max(8, Math.min(92, y)),
      pageIndex: safePageIndex,
    });
    onAnnotationsChange([...annotations, newAnn]);
    setSelectedAnnId(newAnn.id);
  };

  const handleRemoveAnnotation = (annId: string) => {
    if (!editable || !onAnnotationsChange) return;
    const updated = annotations.filter((a) => a.id !== annId);
    onAnnotationsChange(updated);
    setSelectedAnnId(updated[0]?.id ?? null);
  };

  const handleUpdateComment = (annId: string, nextComment: string) => {
    if (!editable || !onAnnotationsChange) return;
    onAnnotationsChange(
      annotations.map((a) => (a.id === annId ? { ...a, comment: nextComment } : a))
    );
  };

  const handleUpdateMarginTag = (annId: string, nextTag: string) => {
    if (!editable || !onAnnotationsChange) return;
    onAnnotationsChange(updateAnnotationTag(annotations, annId, nextTag));
  };

  const renderInteractiveDragLine = (line: string, lineIndex: number) => {
    const lineAnnotations = showMarks
      ? annotations.filter((a) => a.lineIndex === lineIndex)
      : [];
    const tokens = tokenizeLineWords(line);

    const activeDragLo =
      dragSelection && dragSelection.lineIndex === lineIndex
        ? Math.min(dragSelection.startWordIndex, dragSelection.endWordIndex)
        : -1;
    const activeDragHi =
      dragSelection && dragSelection.lineIndex === lineIndex
        ? Math.max(dragSelection.startWordIndex, dragSelection.endWordIndex)
        : -1;

    return tokens.map((token, idx) => {
      const tokenKey = `${scriptCode}-l${lineIndex}-t${idx}`;

      if (token.isSpace) {
        // Highlight space between dragged words so multi-word drag looks like a continuous pen stroke
        const prevWord = tokens[idx - 1];
        const nextWord = tokens[idx + 1];
        const insideDrag =
          activeDragLo !== -1 &&
          prevWord &&
          nextWord &&
          prevWord.wordIndex >= activeDragLo &&
          nextWord.wordIndex <= activeDragHi;

        const spaceAnn =
          !insideDrag &&
          findAnnotationAtCharRange(line, lineAnnotations, token.charStart, token.charEnd);

        return (
          <span
            key={tokenKey}
            className={
              insideDrag
                ? activePen === 'red'
                  ? 'bg-red-200/90'
                  : 'bg-emerald-200/90'
                : spaceAnn
                  ? spaceAnn.type === 'error'
                    ? 'bg-red-100/75 underline decoration-[#DC2626] decoration-wavy decoration-2 underline-offset-4'
                    : 'bg-emerald-100/80 underline decoration-emerald-600 decoration-2 underline-offset-4'
                  : undefined
            }
          >
            {token.text}
          </span>
        );
      }

      const isInLiveDrag =
        activeDragLo !== -1 &&
        token.wordIndex >= activeDragLo &&
        token.wordIndex <= activeDragHi;

      const existingAnn = findAnnotationAtCharRange(
        line,
        lineAnnotations,
        token.charStart,
        token.charEnd
      );
      const isSelected = existingAnn && activeAnnotation?.id === existingAnn.id;

      let highlightClass =
        activePen === 'red'
          ? 'hover:bg-red-100/80 hover:text-[#991B1B]'
          : 'hover:bg-emerald-100/80 hover:text-emerald-950';

      if (isInLiveDrag) {
        highlightClass =
          activePen === 'red'
            ? 'bg-red-200 text-[#991B1B] underline decoration-[#DC2626] decoration-wavy decoration-2 underline-offset-4'
            : 'bg-emerald-200 text-emerald-950 underline decoration-emerald-600 decoration-2 underline-offset-4';
      } else if (existingAnn) {
        highlightClass =
          existingAnn.type === 'error'
            ? `underline decoration-[#DC2626] decoration-wavy decoration-2 underline-offset-4 ${
                isSelected
                  ? 'bg-red-200/90 text-[#991B1B]'
                  : 'bg-red-100/75 text-[#991B1B]'
              }`
            : `underline decoration-emerald-600 decoration-2 underline-offset-4 ${
                isSelected
                  ? 'bg-emerald-200/90 text-emerald-950'
                  : 'bg-emerald-100/80 text-emerald-950'
              }`;
      }

      return (
        <span
          key={tokenKey}
          role="button"
          tabIndex={0}
          data-highlight-line={lineIndex}
          data-highlight-word={token.wordIndex}
          aria-label={`Highlight "${token.text}" with ${activePen} pen`}
          onPointerDown={(e) => handleWordPointerDown(e, lineIndex, token.wordIndex)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              commitPhraseHighlight(lineIndex, token.text, line);
            }
          }}
          className={`inline rounded-xs px-0.5 py-0.5 cursor-text transition-colors ${highlightClass}`}
        >
          {token.text}
        </span>
      );
    });
  };

  const renderReadOnlyAnnotatedLine = (line: string, lineIndex: number) => {
    const lineAnnotations = showMarks
      ? annotations.filter((a) => a.lineIndex === lineIndex)
      : [];

    const segments = splitLineWithAnnotations(line, lineAnnotations);

    return segments.map((seg, segIdx) => {
      const segKey = `${scriptCode}-l${lineIndex}-s${segIdx}`;
      if (!seg.annotation) {
        return <span key={segKey}>{seg.text}</span>;
      }

      const ann = seg.annotation;
      const isSelected = activeAnnotation?.id === ann.id;
      return (
        <button
          key={segKey}
          type="button"
          onClick={() => setSelectedAnnId(ann.id)}
          className={`inline text-left rounded px-1 py-0.5 transition-all ${
            ann.type === 'error'
              ? `underline decoration-[#DC2626] decoration-wavy decoration-2 underline-offset-4 ${
                  isSelected
                    ? 'bg-red-200/90 text-[#991B1B] ring-1 ring-[#DC2626]'
                    : 'bg-red-100/75 text-[#991B1B] hover:bg-red-200/80'
                }`
              : `underline decoration-emerald-600 decoration-2 underline-offset-4 ${
                  isSelected
                    ? 'bg-emerald-200/90 text-emerald-950 ring-1 ring-emerald-600'
                    : 'bg-emerald-100/80 text-emerald-950 hover:bg-emerald-200/75'
                }`
          }`}
        >
          {seg.text}
        </button>
      );
    });
  };

  return (
    <section
      aria-label={`Annotated script sheet ${scriptCode}`}
      className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
    >
      {/* Card Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-2.5">
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Highlighter className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
            <span className="font-mono font-semibold text-[#0F1D3A]">{scriptCode}</span>
            <span aria-hidden="true">·</span>
            <span data-testid="annotation-count">
              {annotations.length > 0
                ? `${annotations.length} ${annotations.length === 1 ? 'mark' : 'marks'}`
                : 'Submitted answer sheet'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {editable && (
              <button
                type="button"
                onClick={handleToggleHighlightTool}
                aria-expanded={isHighlightToolOpen}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  isHighlightToolOpen
                    ? activePen === 'red'
                      ? 'bg-[#DC2626] border-[#DC2626] text-white'
                      : 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-slate-300 bg-white hover:bg-slate-100 text-[#0F1D3A]'
                }`}
              >
                <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isHighlightToolOpen ? 'Highlighting On' : 'Highlight'}</span>
              </button>
            )}

            {showToggle && annotations.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMarks((prev) => !prev)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0F1D3A] flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {showMarks ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    <span>Hide Marks</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
                    <span>Show Marks</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Manual Pen Selector Tool Div (Opened by tapping Highlight) */}
        {editable && isHighlightToolOpen && (
          <div
            data-testid="highlight-pen-tool"
            className="pt-2.5 border-t border-slate-200 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                role="group"
                aria-label="Choose highlighter pen colour"
                className="flex items-center gap-2 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setActivePen('red')}
                  aria-pressed={activePen === 'red'}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg border-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    activePen === 'red'
                      ? 'border-[#DC2626] bg-red-50 text-[#DC2626]'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-red-300'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shrink-0"
                  />
                  <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Red Pen</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePen('green')}
                  aria-pressed={activePen === 'green'}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg border-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    activePen === 'green'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full bg-emerald-600 shrink-0"
                  />
                  <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Green Pen</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  dragRef.current = null;
                  setDragSelection(null);
                  setIsHighlightToolOpen(false);
                }}
                aria-label="Close highlight tool"
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-200/80 hover:bg-slate-200 text-xs font-bold text-[#0F1D3A] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Done</span>
              </button>
            </div>

            <p className="text-[11px] font-medium text-slate-600">
              {currentImageUrl
                ? `Tap anywhere on ${imagePages.length > 1 ? `Page ${safePageIndex + 1}` : 'the photo'} to mark with ${activePen === 'red' ? 'Red' : 'Green'} Pen.`
                : `Tap a word or drag across multiple words to highlight with ${activePen === 'red' ? 'Red' : 'Green'} Pen.`}
            </p>
          </div>
        )}
      </div>

      {/* Script Surface */}
      <div className="p-3 sm:p-4 bg-slate-100/80">
        {currentImageUrl ? (
          <div className="relative rounded-xl overflow-hidden border border-slate-300 bg-white">
            {/* Multi-Page Switcher Bar */}
            {imagePages.length > 1 && (
              <div
                data-testid="script-page-switcher"
                className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap"
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  {imagePages.map((_, idx) => {
                    const pageMarksCount = annotations.filter(
                      (a) => (a.pageIndex ?? 0) === idx
                    ).length;
                    const isActive = idx === safePageIndex;
                    return (
                      <button
                        key={`${scriptCode}-page-tab-${idx}`}
                        type="button"
                        onClick={() => setActivePageIndex(idx)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors inline-flex items-center gap-1.5 ${
                          isActive
                            ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span>Page {idx + 1}</span>
                        {showMarks && pageMarksCount > 0 && (
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-red-50 text-[#DC2626]'
                            }`}
                          >
                            {pageMarksCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={safePageIndex === 0}
                    onClick={() => setActivePageIndex((prev) => Math.max(0, prev - 1))}
                    aria-label="Previous script page"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[#0F1D3A] disabled:opacity-40 flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="font-mono text-[11px] font-bold text-slate-600 px-1.5 tabular-nums">
                    {safePageIndex + 1}/{imagePages.length}
                  </span>
                  <button
                    type="button"
                    disabled={safePageIndex >= imagePages.length - 1}
                    onClick={() =>
                      setActivePageIndex((prev) => Math.min(imagePages.length - 1, prev + 1))
                    }
                    aria-label="Next script page"
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[#0F1D3A] disabled:opacity-40 flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            <div
              onClick={handleImageHighlightClick}
              className={`relative ${
                editable && isHighlightToolOpen ? 'cursor-crosshair' : ''
              }`}
            >
              <img
                src={currentImageUrl}
                alt={`Uploaded handwritten script for ${scriptCode} (Page ${safePageIndex + 1} of ${imagePages.length})`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[420px] object-contain bg-slate-50 select-none"
              />
              {showMarks &&
                annotations
                  .filter(
                    (a) =>
                      a.imageX !== undefined &&
                      a.imageY !== undefined &&
                      (a.pageIndex ?? 0) === safePageIndex
                  )
                  .map((ann) => (
                    <button
                      key={ann.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedAnnId(ann.id);
                      }}
                      style={{
                        left: `${ann.imageX}%`,
                        top: `${ann.imageY}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold shadow-sm border ${
                        ann.type === 'error'
                          ? 'bg-[#DC2626]/90 text-white border-red-800'
                          : 'bg-emerald-600/90 text-white border-emerald-800'
                      }`}
                    >
                      {ann.marginTag}
                    </button>
                  ))}
            </div>
            {showMarks && annotations.length > 0 && (
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap gap-2">
                {annotations.map((ann) => {
                  const targetPage = ann.pageIndex ?? 0;
                  return (
                    <button
                      key={ann.id}
                      type="button"
                      onClick={() => {
                        setSelectedAnnId(ann.id);
                        if (targetPage >= 0 && targetPage < imagePages.length) {
                          setActivePageIndex(targetPage);
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                        ann.type === 'error'
                          ? activeAnnotation?.id === ann.id
                            ? 'bg-[#DC2626] text-white border-[#DC2626]'
                            : 'bg-white text-[#DC2626] border-red-200 hover:bg-red-50'
                          : activeAnnotation?.id === ann.id
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      {imagePages.length > 1 ? `P${targetPage + 1} · ` : ''}
                      {ann.marginTag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : sheetContent ? (
          <div
            onPointerMove={handlePaperPointerMove}
            className={`foolscap-paper relative rounded-xl border shadow-xs overflow-hidden transition-colors ${
              editable && isHighlightToolOpen
                ? activePen === 'red'
                  ? 'border-[#DC2626] ring-2 ring-red-200 select-none touch-none'
                  : 'border-emerald-600 ring-2 ring-emerald-200 select-none touch-none'
                : 'border-slate-300'
            }`}
          >
            {/* Authentic Red Margin Line */}
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 left-9 sm:left-12 w-px bg-red-300/80 pointer-events-none"
            />
            <div className="pl-12 sm:pl-16 pr-4 sm:pr-6 py-4 sm:py-5">
              {sheetContent.headerRight && (
                <div className="text-right font-mono text-[11px] leading-snug text-slate-500 whitespace-pre-line mb-3">
                  {sheetContent.headerRight}
                </div>
              )}
              {sheetContent.title && (
                <p
                  style={{ fontFamily: 'var(--font-hand)' }}
                  className="text-base sm:text-lg font-bold text-[#1D3A8A] underline decoration-[#1D3A8A]/50 underline-offset-4 mb-3 leading-snug"
                >
                  {sheetContent.title}
                </p>
              )}

              <div className="space-y-3">
                {sheetContent.lines.map((line, index) => {
                  const lineAnns = showMarks
                    ? annotations.filter((a) => a.lineIndex === index)
                    : [];
                  return (
                    <div
                      key={`${scriptCode}-line-${index}`}
                      className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-3"
                    >
                      <p
                        style={{ fontFamily: 'var(--font-hand)' }}
                        className="text-[16px] sm:text-[17px] leading-[1.7] text-[#1E3A8A] flex-1"
                      >
                        {editable && isHighlightToolOpen
                          ? renderInteractiveDragLine(line, index)
                          : renderReadOnlyAnnotatedLine(line, index)}
                      </p>
                      {lineAnns.length > 0 && (
                        <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-1 shrink-0">
                          {lineAnns.map((lineAnn) => {
                            const isInlineEditing = editable && editingTagId === lineAnn.id;
                            if (isInlineEditing) {
                              return (
                                <input
                                  key={lineAnn.id}
                                  type="text"
                                  autoFocus
                                  aria-label={`Edit label for "${lineAnn.highlightText}"`}
                                  value={lineAnn.marginTag}
                                  onChange={(e) =>
                                    handleUpdateMarginTag(lineAnn.id, e.target.value)
                                  }
                                  onBlur={() => {
                                    if (!lineAnn.marginTag.trim()) {
                                      handleUpdateMarginTag(
                                        lineAnn.id,
                                        lineAnn.type === 'error' ? 'Error' : 'Good'
                                      );
                                    }
                                    setEditingTagId(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === 'Escape') {
                                      e.preventDefault();
                                      setEditingTagId(null);
                                    }
                                  }}
                                  className={`w-36 font-mono text-[11px] font-bold px-2 py-0.5 rounded border-2 bg-white focus:outline-none ${
                                    lineAnn.type === 'error'
                                      ? 'border-[#DC2626] text-[#DC2626]'
                                      : 'border-emerald-600 text-emerald-800'
                                  }`}
                                />
                              );
                            }

                            return (
                              <button
                                key={lineAnn.id}
                                type="button"
                                onClick={() => {
                                  setSelectedAnnId(lineAnn.id);
                                  if (editable) {
                                    setEditingTagId(lineAnn.id);
                                  }
                                }}
                                title={
                                  editable
                                    ? 'Click to rename this margin label'
                                    : undefined
                                }
                                className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                                  lineAnn.type === 'error'
                                    ? activeAnnotation?.id === lineAnn.id
                                      ? 'bg-[#DC2626] text-white border-[#DC2626]'
                                      : 'bg-red-50 text-[#DC2626] border-red-200 hover:bg-red-100'
                                    : activeAnnotation?.id === lineAnn.id
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                }`}
                              >
                                <span>{lineAnn.marginTag || (lineAnn.type === 'error' ? 'Error' : 'Good')}</span>
                                {editable && (
                                  <Pencil className="w-2.5 h-2.5 opacity-80 shrink-0" aria-hidden="true" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Selected Highlight Callout */}
      {showMarks && activeAnnotation && (
        <div
          className={`px-4 py-3.5 border-t ${
            activeAnnotation.type === 'error'
              ? 'bg-red-50/60 border-red-100'
              : 'bg-emerald-50/60 border-emerald-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
            <span
              className={`text-xs font-bold font-mono ${
                activeAnnotation.type === 'error'
                  ? 'text-[#DC2626]'
                  : 'text-emerald-800'
              }`}
            >
              {activeAnnotation.type === 'error' ? 'Red-Pen Note' : 'Green-Pen Note'} ·{' '}
              {activeAnnotation.marginTag}
            </span>

            {editable ? (
              <button
                type="button"
                onClick={() => handleRemoveAnnotation(activeAnnotation.id)}
                className="min-h-[32px] px-2 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:text-[#DC2626] hover:bg-white inline-flex items-center gap-1 transition-colors"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>Remove Mark</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-500">
                Tap any highlight on the sheet to inspect
              </span>
            )}
          </div>

          {editable ? (
            <div className="space-y-2.5">
              {/* Editable Margin Label (replaces default "Error" or "Good") */}
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-highlight-tag"
                  className="block text-[11px] font-bold text-slate-600"
                >
                  Margin Label (shown beside highlighted text)
                </label>
                <input
                  id="edit-highlight-tag"
                  type="text"
                  aria-label="Edit highlight label"
                  value={activeAnnotation.marginTag}
                  onChange={(e) =>
                    handleUpdateMarginTag(activeAnnotation.id, e.target.value)
                  }
                  placeholder={
                    activeAnnotation.type === 'error'
                      ? 'e.g. Concord Error (MA -½)'
                      : 'e.g. Strong Point (C✓)'
                  }
                  className={`w-full min-h-[38px] px-3 py-1.5 rounded-lg border bg-white font-mono text-xs font-bold focus:outline-none ${
                    activeAnnotation.type === 'error'
                      ? 'border-red-200 text-[#DC2626] focus:border-[#DC2626]'
                      : 'border-emerald-200 text-emerald-800 focus:border-emerald-600'
                  }`}
                />

                {/* Quick Clearer Meaning Presets */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(activeAnnotation.type === 'error'
                    ? RED_TAG_PRESETS
                    : GREEN_TAG_PRESETS
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        handleUpdateMarginTag(activeAnnotation.id, preset)
                      }
                      className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap ${
                        activeAnnotation.marginTag === preset
                          ? activeAnnotation.type === 'error'
                            ? 'bg-[#DC2626] border-[#DC2626] text-white'
                            : 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Detailed Student Explanation */}
              <div className="space-y-1">
                <label
                  htmlFor="edit-highlight-comment"
                  className="block text-[11px] font-bold text-slate-600"
                >
                  Explanation for Student
                </label>
                <input
                  id="edit-highlight-comment"
                  type="text"
                  aria-label="Edit highlight comment"
                  value={activeAnnotation.comment}
                  onChange={(e) =>
                    handleUpdateComment(activeAnnotation.id, e.target.value)
                  }
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-[#0F172A] focus:outline-none focus:border-[#0F1D3A]"
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#0F172A] leading-relaxed">
              {activeAnnotation.comment}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
