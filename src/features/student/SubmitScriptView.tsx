import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  CreditCard,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import type { ExamType, MarkingMode, MomoPackId, SubjectType } from '../../types/redpen';
import {
  MAX_SCRIPT_PAGES,
  MAX_TOTAL_IMAGES_CHARS,
  compressScriptImageToPage,
  compressScriptPages,
  computeCompressionSavingsPct,
  formatByteSize,
  getCompressionTargetForPageCount,
  reorderPages,
  type CompressedScriptPage,
  type MultiPageCompressionProgress,
} from '../../utils/compression';
import { validateScriptSubmission } from '../../utils/markingLogic';

interface UploadedPageEntry extends CompressedScriptPage {
  sourceFile: File;
}

interface SubmitScriptViewProps {
  aiCredits: number;
  humanCredits: number;
  freeEnglishDiagnosticUsed: boolean;
  freeMathsDiagnosticUsed: boolean;
  hasPurchasedAiPack: boolean;
  onOpenPackCheckout: (initialPackId?: MomoPackId) => void;
  onSubmitScript: (payload: {
    exam: ExamType;
    subject: SubjectType;
    markingMode: MarkingMode;
    question: string;
    uploadedImageUrl?: string;
    uploadedImageUrls?: string[];
    skipAiDraft?: boolean;
    onStageChange?: (stage: 'ai_draft' | 'saving') => void;
  }) => Promise<string | void>;
}

export function SubmitScriptView({
  aiCredits,
  humanCredits,
  freeEnglishDiagnosticUsed,
  freeMathsDiagnosticUsed,
  hasPurchasedAiPack,
  onOpenPackCheckout,
  onSubmitScript,
}: SubmitScriptViewProps) {
  const [exam, setExam] = useState<ExamType>('WASSCE / NovDec');
  const [subject, setSubject] = useState<SubjectType>('English Language Paper 2');
  const [markingMode, setMarkingMode] = useState<MarkingMode>(
    humanCredits > 0 ? 'human_verified' : 'ai_only'
  );
  const [question, setQuestion] = useState('');
  const [uploadedPages, setUploadedPages] = useState<UploadedPageEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] =
    useState<MultiPageCompressionProgress | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiErrorOccurred, setAiErrorOccurred] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedPagesRef = useRef<UploadedPageEntry[]>([]);
  uploadedPagesRef.current = uploadedPages;

  const hasImage = uploadedPages.length > 0;
  const remainingSlots = Math.max(0, MAX_SCRIPT_PAGES - uploadedPages.length);
  const totalCompressedBytes = uploadedPages.reduce((sum, p) => sum + p.compressedBytes, 0);
  const totalOriginalBytes = uploadedPages.reduce((sum, p) => sum + p.originalBytes, 0);
  const totalSavingsPct = computeCompressionSavingsPct(totalOriginalBytes, totalCompressedBytes);

  const subjectFreeUsed =
    !hasPurchasedAiPack &&
    ((subject === 'English Language Paper 2' && freeEnglishDiagnosticUsed) ||
      (subject === 'Core Maths Paper 2' && freeMathsDiagnosticUsed));
  const needsAiTopUp = markingMode === 'ai_only' && (aiCredits <= 0 || subjectFreeUsed);
  const needsHumanTopUp = markingMode === 'human_verified' && humanCredits <= 0;

  const handleFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList || fileList.length === 0) return;

    const incoming = Array.from(fileList);
    const validImages = incoming.filter((f) => f.type.startsWith('image/'));
    if (validImages.length === 0) {
      setError('Please upload JPG, PNG, or WebP photos of your answer sheets.');
      return;
    }

    const currentPages = uploadedPagesRef.current;
    const available = MAX_SCRIPT_PAGES - currentPages.length;
    if (available <= 0) {
      setError(
        `You can attach up to ${MAX_SCRIPT_PAGES} pages per script. Remove a page to add another.`
      );
      return;
    }

    const acceptedFiles = validImages.slice(0, available);
    const skippedCount = validImages.length - acceptedFiles.length;
    const nextTotalCount = currentPages.length + acceptedFiles.length;
    const target = getCompressionTargetForPageCount(nextTotalCount);

    setError(
      skippedCount > 0
        ? `Only the first ${acceptedFiles.length} ${acceptedFiles.length === 1 ? 'page was' : 'pages were'} added (maximum ${MAX_SCRIPT_PAGES} pages per script).`
        : null
    );
    setAiErrorOccurred(false);
    setIsCompressing(true);

    try {
      const rebalancedExisting: UploadedPageEntry[] = [];
      for (let i = 0; i < currentPages.length; i += 1) {
        const page = currentPages[i];
        if (page.dataUrl.length > target.maxDataUrlChars) {
          setCompressionProgress({
            completed: i,
            total: nextTotalCount,
            currentFileName: `Optimising ${page.fileName}`,
          });
          const refreshed = await compressScriptImageToPage(page.sourceFile, target);
          rebalancedExisting.push({ ...refreshed, sourceFile: page.sourceFile });
        } else {
          rebalancedExisting.push(page);
        }
      }

      const newlyCompressed = await compressScriptPages(
        acceptedFiles,
        nextTotalCount,
        (progress) => {
          setCompressionProgress({
            completed: currentPages.length + progress.completed,
            total: nextTotalCount,
            currentFileName: progress.currentFileName,
          });
        }
      );

      const newEntries: UploadedPageEntry[] = newlyCompressed.map((page, idx) => ({
        ...page,
        sourceFile: acceptedFiles[idx],
      }));

      setUploadedPages([...rebalancedExisting, ...newEntries]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to optimise one or more photos. Please try another image.'
      );
    } finally {
      setIsCompressing(false);
      setCompressionProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleRemovePage = (pageId: string) => {
    setUploadedPages((prev) => prev.filter((p) => p.id !== pageId));
    setAiErrorOccurred(false);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleMovePage = (fromIndex: number, toIndex: number) => {
    setUploadedPages((prev) => reorderPages(prev, fromIndex, toIndex));
  };

  const handleClearAllImages = () => {
    setUploadedPages([]);
    setAiErrorOccurred(false);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const runSubmission = async (skipAiDraft = false) => {
    const validation = validateScriptSubmission({
      question,
      hasImage,
      markingMode,
      aiCredits,
      humanCredits,
      subject,
      freeEnglishDiagnosticUsed,
      freeMathsDiagnosticUsed,
      hasPurchasedAiPack,
    });
    if (!validation.valid) {
      setError(validation.error ?? 'Please complete all fields before submitting.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      let finalPages = uploadedPages;
      if (finalPages.length > 0) {
        const target = getCompressionTargetForPageCount(finalPages.length);
        const totalChars = finalPages.reduce((sum, p) => sum + p.dataUrl.length, 0);
        const needsFinalPass =
          totalChars > MAX_TOTAL_IMAGES_CHARS ||
          finalPages.some((p) => p.dataUrl.length > target.maxDataUrlChars);

        if (needsFinalPass) {
          setSubmitStatus(
            `Optimising ${finalPages.length} script ${finalPages.length === 1 ? 'page' : 'pages'} in background worker...`
          );
          const sourceFiles = finalPages.map((p) => p.sourceFile);
          const recompressed = await compressScriptPages(sourceFiles, sourceFiles.length);
          finalPages = recompressed.map((page, idx) => ({
            ...page,
            sourceFile: sourceFiles[idx],
          }));
          setUploadedPages(finalPages);
        }
      }

      setSubmitStatus(
        markingMode === 'ai_only'
          ? 'Step 1 of 2 · Running instant WAEC AI rubric diagnostic...'
          : skipAiDraft
            ? 'Saving script to Firestore examiner queue...'
            : 'Step 1 of 2 · Generating initial AI WAEC scores & red-pen feedback...'
      );

      const pageUrls = finalPages.map((p) => p.dataUrl);

      await onSubmitScript({
        exam,
        subject,
        markingMode,
        question: question.trim().slice(0, 1500),
        uploadedImageUrl: pageUrls[0],
        uploadedImageUrls: pageUrls.length > 0 ? pageUrls : undefined,
        skipAiDraft: markingMode === 'ai_only' ? false : skipAiDraft,
        onStageChange: (stage) => {
          if (stage === 'ai_draft') {
            setSubmitStatus(
              markingMode === 'ai_only'
                ? 'Step 1 of 2 · Running instant WAEC AI rubric diagnostic...'
                : 'Step 1 of 2 · Generating initial AI WAEC scores & red-pen feedback...'
            );
          } else {
            setSubmitStatus(
              markingMode === 'ai_only'
                ? 'Step 2 of 2 · Saving AI rubric report to your account...'
                : 'Step 2 of 2 · Saving script & queueing verified WAEC examiner...'
            );
          }
        },
      });

      setAiErrorOccurred(false);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to submit script. Please check your connection and try again.';
      setError(msg);
      if (!skipAiDraft && markingMode === 'human_verified') {
        setAiErrorOccurred(true);
      }
    } finally {
      setIsSubmitting(false);
      setSubmitStatus(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSubmission(false);
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl md:text-2xl 2xl:text-3xl font-bold tracking-tight text-[#0F172A]">
            Submit Paper 2 Script
          </h1>
          <p className="text-sm md:text-base text-[#475569] mt-1">
            Choose AI-Only Check or Human-Verified marking with up to {MAX_SCRIPT_PAGES} handwritten pages.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs sm:text-sm font-bold text-[#0F172A] bg-white border border-slate-200 px-3 py-1.5 rounded-lg tabular-nums">
            {aiCredits} AI · {humanCredits} Human
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 2xl:gap-8 items-start">
        {/* Step 1: Marking Tier, Exam, Subject & Question */}
        <section className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 md:p-6 space-y-4 md:space-y-5">
          {/* Marking Tier Choice */}
          <fieldset className="space-y-2" disabled={isSubmitting}>
            <legend className="text-sm font-bold text-[#0F172A]">
              1. Marking Tier
            </legend>
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMarkingMode('ai_only');
                  setError(null);
                }}
                aria-pressed={markingMode === 'ai_only'}
                className={`w-full min-h-[64px] p-3.5 rounded-xl border text-left transition-colors ${
                  markingMode === 'ai_only'
                    ? 'border-[#0F172A] bg-slate-50 ring-1 ring-[#0F172A]'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                    <Sparkles className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
                    <span>AI-Only Check (Uses 1 AI Credit)</span>
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F172A] bg-white border border-slate-200 px-2 py-0.5 rounded">
                    {aiCredits} AI left
                  </span>
                </div>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  Instant WAEC rubric feedback (COEMA or M1/A1) with no human voice note.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMarkingMode('human_verified');
                  setError(null);
                }}
                aria-pressed={markingMode === 'human_verified'}
                className={`w-full min-h-[64px] p-3.5 rounded-xl border text-left transition-colors ${
                  markingMode === 'human_verified'
                    ? 'border-[#B91C1C] bg-red-50/50 ring-1 ring-[#B91C1C]'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                    <UserCheck className="w-4 h-4 text-[#065F46]" aria-hidden="true" />
                    <span>Human-Verified Marking (Uses 1 Human Credit)</span>
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0F172A] bg-white border border-slate-200 px-2 py-0.5 rounded">
                    {humanCredits} Human
                  </span>
                </div>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  AI pre-mark + verified WAEC examiner review + 90-second voice note within 24 hours.
                </p>
              </button>
            </div>
          </fieldset>

          {(needsAiTopUp || needsHumanTopUp) && (
            <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-[#78350F] leading-snug">
                {needsAiTopUp
                  ? subjectFreeUsed && aiCredits > 0
                    ? `You have already used your 1 free ${
                        subject === 'English Language Paper 2' ? 'English COEMA' : 'Core Maths M1/A1'
                      } check. Switch subjects or buy the AI-Only Practice Pack (GHS 45).`
                    : 'You have 0 AI Diagnostic credits remaining (no daily reset). Top up with the AI-Only Practice Pack (GHS 45).'
                  : 'You have 0 Human Examiner credits remaining. Buy a Single Human Audit (GHS 20) or Core Exam Pack (GHS 135).'}
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenPackCheckout(needsAiTopUp ? 'ai_practice' : 'exam_pack')
                }
                className="min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <CreditCard className="w-4 h-4" aria-hidden="true" />
                <span>Buy Pack</span>
              </button>
            </div>
          )}

          <fieldset className="space-y-2" disabled={isSubmitting}>
            <legend className="text-sm font-bold text-[#0F172A]">
              2. Exam
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              {(['WASSCE / NovDec', 'BECE'] as ExamType[]).map((option) => {
                const isSelected = exam === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setExam(option)}
                    aria-pressed={isSelected}
                    className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-sm font-bold whitespace-nowrap active:scale-[0.97] transition-transform duration-100 ${
                      isSelected
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2" disabled={isSubmitting}>
            <legend className="text-sm font-bold text-[#0F172A]">
              3. Subject
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                ['English Language Paper 2', 'Core Maths Paper 2'] as SubjectType[]
              ).map((option) => {
                const isSelected = subject === option;
                const optionFreeUsed =
                  !hasPurchasedAiPack &&
                  ((option === 'English Language Paper 2' && freeEnglishDiagnosticUsed) ||
                    (option === 'Core Maths Paper 2' && freeMathsDiagnosticUsed));
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setSubject(option)}
                    aria-pressed={isSelected}
                    className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left active:scale-[0.97] transition-transform duration-100 ${
                      isSelected
                        ? 'border-[#B91C1C] bg-red-50/60 text-[#0F172A]'
                        : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-sm font-bold">{option}</span>
                    <span className="block text-sm text-[#475569] mt-0.5">
                      {option === 'English Language Paper 2'
                        ? 'COEMA rubric (/50)'
                        : 'Method M1 / Accuracy A1'}
                    </span>
                    {markingMode === 'ai_only' && !hasPurchasedAiPack && (
                      <span
                        className={`inline-block mt-1.5 text-[11px] font-bold px-2 py-0.5 rounded border ${
                          optionFreeUsed
                            ? 'bg-amber-50 text-[#78350F] border-amber-200'
                            : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                        }`}
                      >
                        {optionFreeUsed ? 'Free check used' : '1 free check left'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="waec-question" className="block text-sm font-bold text-[#0F172A]">
              4. Exam Question
            </label>
            <textarea
              id="waec-question"
              rows={4}
              maxLength={1500}
              disabled={isSubmitting}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                subject === 'English Language Paper 2'
                  ? 'Type or paste your essay question...'
                  : 'Type or paste your Core Maths question...'
              }
              className="w-full lg:min-h-[152px] rounded-xl border border-slate-300 p-3.5 text-base text-[#0F172A] placeholder:text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/25 focus:border-[#B91C1C] leading-relaxed disabled:bg-slate-50"
            />
          </div>
        </section>

        {/* Step 2: Script Pages Upload */}
        <section className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 md:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F172A]">
              5. Script Pages
            </h2>
            <span className="font-mono text-xs font-bold text-[#475569] bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
              {uploadedPages.length}/{MAX_SCRIPT_PAGES}
            </span>
          </div>

          <input
            ref={fileInputRef}
            id="script-photo-upload"
            type="file"
            accept="image/*"
            multiple
            disabled={isSubmitting || isCompressing}
            onChange={(e) => void handleFiles(e.target.files)}
            className="sr-only"
          />
          <input
            ref={cameraInputRef}
            id="script-camera-capture"
            type="file"
            accept="image/*"
            capture="environment"
            disabled={isSubmitting || isCompressing}
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="sr-only"
          />

          {isCompressing && (
            <div
              role="status"
              data-testid="compression-progress"
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm font-semibold text-[#0F172A] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 text-[#B91C1C] animate-spin shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {compressionProgress
                      ? `Optimising page ${Math.min(compressionProgress.completed + 1, compressionProgress.total)} of ${compressionProgress.total}...`
                      : 'Optimising script pages...'}
                  </span>
                </div>
                {compressionProgress && compressionProgress.total > 0 && (
                  <span className="font-mono text-xs text-[#475569] shrink-0 tabular-nums">
                    {compressionProgress.completed}/{compressionProgress.total}
                  </span>
                )}
              </div>
              {compressionProgress && compressionProgress.total > 0 && (
                <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#B91C1C] transition-all duration-200"
                    style={{
                      width: `${Math.max(
                        12,
                        Math.round((compressionProgress.completed / compressionProgress.total) * 100)
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {!hasImage ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-5 text-center space-y-3 transition-colors ${
                isDragging
                  ? 'border-[#B91C1C] bg-red-50/50'
                  : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-[#0F172A] text-white mx-auto flex items-center justify-center">
                {isCompressing ? (
                  <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="w-6 h-6" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-base font-bold text-[#0F172A]">
                  {isCompressing
                    ? 'Optimising pages in background...'
                    : 'Upload up to 4 answer pages'}
                </p>
                <p className="text-sm text-[#475569]">
                  Keep pages flat in good daylight.
                </p>
              </div>
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={isCompressing || isSubmitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  <span>Select Multiple Pages</span>
                </button>
                <button
                  type="button"
                  disabled={isCompressing || isSubmitting}
                  onClick={() => cameraInputRef.current?.click()}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0F172A] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 disabled:opacity-60"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Snap Photo</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (remainingSlots > 0) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border overflow-hidden bg-slate-50 transition-colors ${
                isDragging ? 'border-[#B91C1C] ring-2 ring-red-200' : 'border-slate-200'
              }`}
            >
              <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#065F46] min-w-0">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span data-testid="uploaded-pages-summary" className="truncate">
                    {uploadedPages.length} {uploadedPages.length === 1 ? 'page' : 'pages'} ·{' '}
                    <span className="font-mono text-[#0F172A]">
                      {formatByteSize(totalCompressedBytes)}
                    </span>
                    {totalSavingsPct > 0 ? ` (-${totalSavingsPct}%)` : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {remainingSlots > 0 && (
                    <button
                      type="button"
                      disabled={isSubmitting || isCompressing}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[48px] px-3.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isSubmitting || isCompressing}
                    onClick={handleClearAllImages}
                    aria-label="Remove all uploaded script pages"
                    className="min-h-[48px] px-3.5 rounded-lg text-sm font-semibold text-[#475569] hover:text-[#B91C1C] hover:bg-red-50 inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {uploadedPages.map((page, idx) => (
                  <article
                    key={page.id}
                    data-testid={`uploaded-page-card-${idx + 1}`}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="relative bg-slate-100 h-40 flex items-center justify-center overflow-hidden">
                      <img
                        src={page.dataUrl}
                        alt={`Uploaded script page ${idx + 1}: ${page.fileName}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#0F172A]/90 text-white font-mono text-xs font-bold">
                        Page {idx + 1}
                      </span>
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-white/95 border border-slate-200 font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {formatByteSize(page.compressedBytes)}
                      </span>
                    </div>

                    <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-slate-100">
                      <p className="text-sm font-medium text-[#475569] truncate" title={page.fileName}>
                        {page.fileName}
                      </p>

                      <div className="flex items-center gap-1 shrink-0">
                        {uploadedPages.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0 || isSubmitting || isCompressing}
                              onClick={() => handleMovePage(idx, idx - 1)}
                              aria-label={`Move page ${idx + 1} earlier`}
                              className="min-w-[48px] min-h-[48px] rounded-lg border border-slate-200 text-[#475569] hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center transition-colors"
                            >
                              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                idx === uploadedPages.length - 1 || isSubmitting || isCompressing
                              }
                              onClick={() => handleMovePage(idx, idx + 1)}
                              aria-label={`Move page ${idx + 1} later`}
                              className="min-w-[48px] min-h-[48px] rounded-lg border border-slate-200 text-[#475569] hover:bg-slate-100 disabled:opacity-35 flex items-center justify-center transition-colors"
                            >
                              <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={isSubmitting || isCompressing}
                          onClick={() => handleRemovePage(page.id)}
                          aria-label={`Remove page ${idx + 1}`}
                          className="min-w-[48px] min-h-[48px] rounded-lg text-[#475569] hover:text-[#B91C1C] hover:bg-red-50 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}

                {remainingSlots > 0 && (
                  <button
                    type="button"
                    disabled={isSubmitting || isCompressing}
                    onClick={() => fileInputRef.current?.click()}
                    className="sm:col-span-2 w-full min-h-[52px] rounded-xl border-2 border-dashed border-slate-300 hover:border-[#0F172A] bg-white p-3 flex items-center justify-center gap-2 text-sm font-bold text-[#0F172A] transition-colors disabled:opacity-50"
                  >
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                    <span>Add Page {uploadedPages.length + 1} ({remainingSlots} left)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {submitStatus && (
            <div
              role="status"
              className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-sm font-semibold text-[#0F172A]"
            >
              <div className="flex items-center gap-2.5">
                <Loader2 className="w-4 h-4 text-[#B91C1C] animate-spin shrink-0" aria-hidden="true" />
                <span>{submitStatus}</span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 p-3.5 space-y-3 text-sm font-semibold text-[#B91C1C]"
            >
              <p>{error}</p>
              {aiErrorOccurred && !isSubmitting && markingMode === 'human_verified' && (
                <button
                  type="button"
                  onClick={() => void runSubmission(true)}
                  className="w-full min-h-[48px] px-3 py-2 rounded-lg bg-white border border-red-300 text-[#0F172A] hover:bg-red-50 text-sm font-bold transition-colors"
                >
                  Submit without AI draft (Manual Marking)
                </button>
              )}
            </div>
          )}

          {/* Primary Full-Width Crimson CTA */}
          <button
            type="submit"
            disabled={isSubmitting || isCompressing}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-red-400 text-white text-base font-semibold active:scale-[0.97] transition-transform duration-100 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Submitting Script...</span>
              </>
            ) : (
              <>
                <UploadCloud className="w-5 h-5" aria-hidden="true" />
                <span>
                  {markingMode === 'ai_only'
                    ? 'Run Instant AI Check (1 AI Credit)'
                    : uploadedPages.length > 1
                      ? `Submit ${uploadedPages.length} Pages for 24h Marking`
                      : 'Submit for 24h Human Marking'}
                </span>
              </>
            )}
          </button>

          <p className="text-sm text-[#475569] text-center flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
            <span>
              {markingMode === 'ai_only'
                ? 'Uses 1 AI Diagnostic Credit · Instant WAEC rubric feedback'
                : 'Uses 1 Human Examiner Credit · Verified WAEC examiner + 90s voice note'}
            </span>
          </p>
        </section>
      </form>
    </div>
  );
}
