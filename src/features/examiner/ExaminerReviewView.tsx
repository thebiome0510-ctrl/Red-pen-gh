import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Mic,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  AiDraftMarksResponse,
  CoemaScores,
  ErrorNote,
  ExaminerQueueItem,
  MathsStep,
  ScriptAnnotation,
} from '../../types/redpen';
import {
  COEMA_MAX,
  MAX_VOICE_NOTE_SECONDS,
  calculateCoemaTotal,
  calculateMathsTotal,
  calculateWaecGrade,
  clampScore,
  formatTimer,
} from '../../utils/markingLogic';
import { ScriptPaperViewer } from '../../components/ui/ScriptPaperViewer';

interface ExaminerReviewViewProps {
  item: ExaminerQueueItem;
  onBack: () => void;
  onRunAiDraft?: (item: ExaminerQueueItem) => Promise<AiDraftMarksResponse>;
  onApproveAndReturn: (payload: {
    item: ExaminerQueueItem;
    annotations: ScriptAnnotation[];
    coema?: CoemaScores;
    mathsSteps?: MathsStep[];
    errorNotes: ErrorNote[];
    voiceDurationSec: number;
    voiceAudioDataUrl?: string;
    examinerSummary: string;
    humanTranscription?: string[];
    aiBaseline?: {
      generated: boolean;
      transcription: string[];
      coema?: CoemaScores;
      mathsSteps?: MathsStep[];
      annotations: ScriptAnnotation[];
      errorNotes: ErrorNote[];
      examinerSummary: string;
    };
  }) => Promise<void>;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function ExaminerReviewView({
  item,
  onBack,
  onRunAiDraft,
  onApproveAndReturn,
}: ExaminerReviewViewProps) {
  const isEnglish = item.shortSubject === 'English Essay' || Boolean(item.draftCoema);

  const [coema, setCoema] = useState<CoemaScores>(
    item.draftCoema ?? {
      content: 7,
      organisation: 7,
      expression: 14,
      mechanicalAccuracy: 6,
    }
  );
  const [mathsSteps, setMathsSteps] = useState<MathsStep[]>(item.draftMathsSteps ?? []);
  const [annotations, setAnnotations] = useState<ScriptAnnotation[]>(item.annotations);
  const [errorNotes, setErrorNotes] = useState<ErrorNote[]>(item.draftErrorNotes);
  const [examinerSummary, setExaminerSummary] = useState<string>(item.draftExaminerSummary);
  const [hasAiDraft, setHasAiDraft] = useState<boolean>(Boolean(item.aiDraftGenerated));
  const [isRunningAiDraft, setIsRunningAiDraft] = useState<boolean>(false);
  const [aiDraftError, setAiDraftError] = useState<string | null>(null);

  const [aiBaseline, setAiBaseline] = useState(() => ({
    generated: Boolean(item.aiDraftGenerated),
    transcription: [...(item.sheetContent?.lines ?? [])],
    coema: item.draftCoema ? { ...item.draftCoema } : undefined,
    mathsSteps: item.draftMathsSteps ? item.draftMathsSteps.map((s) => ({ ...s })) : undefined,
    annotations: item.annotations.map((a) => ({ ...a })),
    errorNotes: item.draftErrorNotes.map((n) => ({ ...n })),
    examinerSummary: item.draftExaminerSummary,
  }));
  const [transcriptionText, setTranscriptionText] = useState<string>(() =>
    (item.sheetContent?.lines ?? []).join('\n')
  );
  const [openTranscription, setOpenTranscription] = useState(false);

  // Collapsible section toggles for clean mobile progressive disclosure
  const [openQuestion, setOpenQuestion] = useState(false);
  const [openScript, setOpenScript] = useState(true);
  const [openRubric, setOpenRubric] = useState(true);
  const [openErrors, setOpenErrors] = useState(false);
  const [openVoice, setOpenVoice] = useState(true);

  // Real 90s Microphone Voice Note Recorder state
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'recorded'>('idle');
  const [recordedSeconds, setRecordedSeconds] = useState(0);
  const [recordedAudioDataUrl, setRecordedAudioDataUrl] = useState<string | undefined>(undefined);
  const [micError, setMicError] = useState<string | null>(null);

  const [isApproving, setIsApproving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const cleanupStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      cleanupStream();
    };
  }, []);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    cleanupStream();
  };

  useEffect(() => {
    if (recordingState !== 'recording') return;
    const timer = window.setInterval(() => {
      setRecordedSeconds((prev) => {
        if (prev + 1 >= MAX_VOICE_NOTE_SECONDS) {
          stopRecording();
          return MAX_VOICE_NOTE_SECONDS;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recordingState]);

  const coemaTotal = calculateCoemaTotal(coema);
  const mathsTotals = calculateMathsTotal(mathsSteps);
  const totalEarned = isEnglish ? coemaTotal : mathsTotals.earned;
  const totalPossible = isEnglish ? COEMA_MAX.total : mathsTotals.possible;
  const gradeInfo = calculateWaecGrade(totalEarned, totalPossible);

  const handleCoemaFieldChange = (field: keyof CoemaScores, rawValue: string) => {
    const parsed = parseInt(rawValue, 10);
    const maxMap: Record<keyof CoemaScores, number> = {
      content: COEMA_MAX.content,
      organisation: COEMA_MAX.organisation,
      expression: COEMA_MAX.expression,
      mechanicalAccuracy: COEMA_MAX.mechanicalAccuracy,
    };
    setCoema((prev) => ({
      ...prev,
      [field]: Number.isNaN(parsed) ? 0 : clampScore(parsed, maxMap[field]),
    }));
  };

  const handleMathsStepScoreChange = (stepId: string, awarded: number) => {
    setMathsSteps((prev) =>
      prev.map((step) =>
        step.id === stepId
          ? { ...step, awarded: clampScore(awarded, step.maxMarks) }
          : step
      )
    );
  };

  const handleMathsStepNoteChange = (stepId: string, note: string) => {
    setMathsSteps((prev) =>
      prev.map((step) => (step.id === stepId ? { ...step, note } : step))
    );
  };

  const handleErrorNoteChange = (
    noteId: string,
    field: keyof ErrorNote,
    value: string
  ) => {
    setErrorNotes((prev) =>
      prev.map((note) => (note.id === noteId ? { ...note, [field]: value } : note))
    );
  };

  const handleAddErrorNote = () => {
    const newNote: ErrorNote = {
      id: `note-${Date.now()}`,
      category: isEnglish ? 'Expression & Register' : 'Method Step',
      issue: '',
      howToGainMarks: '',
      marksImpact: '+1 mark',
    };
    setErrorNotes((prev) => [...prev, newNote]);
  };

  const handleDeleteErrorNote = (noteId: string) => {
    setErrorNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const handleToggleRecording = async () => {
    setMicError(null);

    if (recordingState === 'recording') {
      stopRecording();
      return;
    }

    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError(
        'Audio recording is not supported in this browser. You can still return the script with your written summary.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = pickSupportedAudioMime();
      const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 24000,
      });

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        cleanupStream();
        const blob = new Blob(audioChunksRef.current, {
          type: mimeType || 'audio/webm',
        });
        if (blob.size === 0) {
          setRecordingState('idle');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            if (reader.result.length > 440_000) {
              setMicError(
                'Recording exceeded storage size limit. Please keep your voice note concise (under 90s).'
              );
              setRecordedAudioDataUrl(undefined);
              setRecordingState('idle');
            } else {
              setRecordedAudioDataUrl(reader.result);
              setRecordingState('recorded');
            }
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      setRecordedAudioDataUrl(undefined);
      setRecordedSeconds(0);
      setRecordingState('recording');
      recorder.start(250);
    } catch (err) {
      cleanupStream();
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow microphone permission in your browser bar to record your 90-second voice note.'
          : 'Unable to access microphone. Check that a microphone is connected and try again.';
      setMicError(msg);
      setRecordingState('idle');
    }
  };

  const handleResetRecording = () => {
    stopRecording();
    setRecordingState('idle');
    setRecordedSeconds(0);
    setRecordedAudioDataUrl(undefined);
    setMicError(null);
  };

  const handleRunAiDraft = async () => {
    if (!onRunAiDraft || isRunningAiDraft || isApproving) return;
    setAiDraftError(null);
    setIsRunningAiDraft(true);
    try {
      const draft = await onRunAiDraft(item);
      if (isEnglish && draft.coema) {
        setCoema(draft.coema);
      }
      if (!isEnglish && draft.mathsSteps && draft.mathsSteps.length > 0) {
        setMathsSteps(draft.mathsSteps);
      }
      setAnnotations(draft.annotations ?? []);
      if (draft.errorNotes && draft.errorNotes.length > 0) {
        setErrorNotes(draft.errorNotes);
      }
      if (draft.examinerSummary) {
        setExaminerSummary(draft.examinerSummary);
      }
      setHasAiDraft(true);
      setAiBaseline({
        generated: true,
        transcription: [...(item.sheetContent?.lines ?? [])],
        coema: isEnglish && draft.coema ? { ...draft.coema } : undefined,
        mathsSteps:
          !isEnglish && draft.mathsSteps ? draft.mathsSteps.map((s) => ({ ...s })) : undefined,
        annotations: (draft.annotations ?? []).map((a) => ({ ...a })),
        errorNotes:
          draft.errorNotes && draft.errorNotes.length > 0
            ? draft.errorNotes.map((n) => ({ ...n }))
            : item.draftErrorNotes.map((n) => ({ ...n })),
        examinerSummary: draft.examinerSummary || item.draftExaminerSummary,
      });
    } catch (err) {
      setAiDraftError(
        err instanceof Error
          ? err.message
          : 'Unable to run AI pre-marking right now. Please try again.'
      );
    } finally {
      setIsRunningAiDraft(false);
    }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recordingState === 'recording') {
      stopRecording();
    }

    const cleanNotes = errorNotes.filter(
      (n) => n.issue.trim().length > 0 || n.howToGainMarks.trim().length > 0
    );
    const finalVoiceDuration = Math.max(1, recordedSeconds || 15);
    const parsedTranscription = transcriptionText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    setSubmitError(null);
    setIsApproving(true);
    try {
      await onApproveAndReturn({
        item: { ...item, aiDraftGenerated: hasAiDraft },
        annotations,
        coema: isEnglish ? coema : undefined,
        mathsSteps: !isEnglish ? mathsSteps : undefined,
        errorNotes: cleanNotes.length > 0 ? cleanNotes : item.draftErrorNotes,
        voiceDurationSec: finalVoiceDuration,
        voiceAudioDataUrl: recordedAudioDataUrl,
        examinerSummary: examinerSummary.trim() || item.draftExaminerSummary,
        humanTranscription: parsedTranscription,
        aiBaseline,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save examiner approval. Please retry.'
      );
    } finally {
      setIsApproving(false);
    }
  };

  const step1Done = true;
  const step2Done = recordingState === 'recorded';

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Back Button */}
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-2 -ml-2 rounded-lg text-sm font-semibold text-[#475569] hover:text-[#0F172A] hover:bg-slate-200/60 inline-flex items-center gap-1.5 active:scale-[0.97] transition-transform duration-100"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Queue</span>
      </button>

      {/* Top 3-Step Inline Progress Pills */}
      <div
        aria-label="Examiner marking steps"
        className="grid grid-cols-3 gap-2"
      >
        <div className="rounded-xl px-2.5 py-2 border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] text-xs font-semibold flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">1. Verify AI Marks</span>
        </div>
        <div
          className={`rounded-xl px-2.5 py-2 border text-xs font-semibold flex items-center gap-1.5 ${
            step2Done
              ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
              : 'border-slate-300 bg-white text-[#0F172A]'
          }`}
        >
          {step2Done ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Mic className="w-3.5 h-3.5 text-[#15803D] shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">2. Record 90s Voice Note</span>
        </div>
        <div
          className={`rounded-xl px-2.5 py-2 border text-xs font-semibold flex items-center gap-1.5 ${
            step1Done && step2Done
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              : 'border-slate-200 bg-slate-50 text-[#475569]'
          }`}
        >
          <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">3. Approve (+GHS 6)</span>
        </div>
      </div>

      {/* Compact Script Summary Card */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-6">
          <div className="flex items-start justify-between gap-3 flex-1 min-w-0">
            <div className="min-w-0">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900">
                {item.shortSubject} · {item.code}
              </h1>
              <p className="text-sm md:text-base text-slate-600 mt-0.5">
                {item.exam} · {item.timeLeft}
              </p>
            </div>
            <div className="text-right shrink-0 md:hidden">
              <span
                data-testid="examiner-live-total"
                className="block font-mono text-xl font-extrabold text-[#DC2626] tabular-nums"
              >
                {totalEarned}/{totalPossible}
              </span>
              <span className="block font-mono text-xs font-bold text-slate-600">
                Grade {gradeInfo.grade}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden md:block text-right shrink-0">
              <span className="block font-mono text-2xl font-extrabold text-[#DC2626] tabular-nums">
                {totalEarned}/{totalPossible}
              </span>
              <span className="block font-mono text-xs font-bold text-slate-600">
                Grade {gradeInfo.grade}
              </span>
            </div>

            {onRunAiDraft && (
              <button
                type="button"
                disabled={isRunningAiDraft || isApproving}
                onClick={() => void handleRunAiDraft()}
                className="w-full md:w-auto md:px-4 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {isRunningAiDraft ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#DC2626]" aria-hidden="true" />
                    <span>Running AI Pre-Mark...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
                    <span>{hasAiDraft ? 'Re-run AI Pre-Mark' : 'Run AI Pre-Mark'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {aiDraftError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm font-semibold text-[#DC2626] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{aiDraftError}</span>
          </div>
        )}
      </section>

      <form
        onSubmit={handleApproveSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 2xl:gap-8 items-start"
      >
        {/* Left Zone (Sticky on Laptop/TV): Exam Question + Student Script */}
        <div className="lg:col-span-7 lg:sticky lg:top-20 2xl:top-24 space-y-4">
          {/* Accordion: Exam Question */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenQuestion((prev) => !prev)}
              aria-expanded={openQuestion}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
            >
              <span className="text-base md:text-lg font-bold text-slate-900">Exam Question</span>
              <ChevronDown
                className={`w-5 h-5 text-slate-500 shrink-0 transition-transform lg:hidden ${
                  openQuestion ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            <div className={`${openQuestion ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100`}>
              <p className="pt-3 text-sm md:text-base text-slate-900 leading-relaxed">{item.question}</p>
            </div>
          </section>

          {/* Accordion: Student Script */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenScript((prev) => !prev)}
              aria-expanded={openScript}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
            >
              <span className="text-base md:text-lg font-bold text-slate-900">Student Script</span>
              <ChevronDown
                className={`w-5 h-5 text-slate-500 shrink-0 transition-transform lg:hidden ${
                  openScript ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
            <div className={`${openScript ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100 space-y-3`}>
              <div className="pt-4">
                <ScriptPaperViewer
                  scriptCode={item.code}
                  uploadedImageUrl={item.uploadedImageUrl}
                  uploadedImageUrls={item.uploadedImageUrls}
                  sheetContent={item.sheetContent}
                  annotations={annotations}
                  editable
                  onAnnotationsChange={setAnnotations}
                />
              </div>

              {/* Optional Transcription Correction for QA & Training Logs */}
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOpenTranscription((prev) => !prev)}
                  aria-expanded={openTranscription}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-left text-xs font-semibold text-[#0F172A] active:scale-[0.99] transition-transform duration-100"
                >
                  <span>Fix Script Transcription (Optional)</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#475569] shrink-0 transition-transform ${
                      openTranscription ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {openTranscription && (
                  <div className="mt-2 space-y-1.5">
                    <label
                      htmlFor="examiner-transcription-fix"
                      className="block text-xs font-semibold text-[#475569]"
                    >
                      Correct any misread handwritten words (one line per sentence/step). Saved anonymously for WAEC AI calibration.
                    </label>
                    <textarea
                      id="examiner-transcription-fix"
                      rows={4}
                      value={transcriptionText}
                      onChange={(e) => setTranscriptionText(e.target.value)}
                      placeholder="Optional corrected lines from the candidate's handwritten pages..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-[#0F172A] leading-relaxed focus:outline-none focus:border-[#B91C1C]"
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Right Zone on Laptop/TV: Rubric Scores, Error Notes, 90s Voice Note & Approve CTA */}
        <div className="lg:col-span-5 space-y-4">
          {/* Accordion: WAEC Rubric Scores */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenRubric((prev) => !prev)}
              aria-expanded={openRubric}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
            >
              <div>
                <span className="block text-base md:text-lg font-bold text-slate-900">
                  WAEC Rubric Scores
                </span>
                <span className="block text-sm text-slate-600 font-mono">
                  {totalEarned}/{totalPossible} · {gradeInfo.grade}
                </span>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-slate-500 shrink-0 transition-transform lg:hidden ${
                  openRubric ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <div className={`${openRubric ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100 space-y-4`}>
              <div className="pt-4">
                {isEnglish ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        { key: 'content', label: 'Content (C)', max: COEMA_MAX.content },
                        {
                          key: 'organisation',
                          label: 'Organisation (O)',
                          max: COEMA_MAX.organisation,
                        },
                        {
                          key: 'expression',
                          label: 'Expression (E)',
                          max: COEMA_MAX.expression,
                        },
                        {
                          key: 'mechanicalAccuracy',
                          label: 'Mechanical Accuracy (MA)',
                          max: COEMA_MAX.mechanicalAccuracy,
                        },
                      ] as const
                    ).map((field) => (
                      <div key={field.key} className="space-y-1.5">
                        <label
                          htmlFor={`coema-${field.key}`}
                          className="block text-sm font-semibold text-slate-900"
                        >
                          {field.label}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            id={`coema-${field.key}`}
                            type="number"
                            min={0}
                            max={field.max}
                            value={coema[field.key]}
                            onChange={(e) =>
                              handleCoemaFieldChange(field.key, e.target.value)
                            }
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 font-mono text-base font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626]"
                          />
                          <span className="font-mono text-sm font-semibold text-slate-600 shrink-0 tabular-nums">
                            / {field.max}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {mathsSteps.map((step) => (
                      <div
                        key={step.id}
                        className="rounded-xl border border-slate-200 p-3.5 space-y-3 bg-slate-50"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900">
                              {step.stepLabel}{' '}
                              <span className="font-mono text-xs text-[#DC2626]">
                                ({step.code})
                              </span>
                            </p>
                            <p className="font-mono text-sm text-slate-600 mt-0.5">
                              {step.workingSummary}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <label htmlFor={`maths-${step.id}`} className="sr-only">
                              Score for {step.stepLabel}
                            </label>
                            <input
                              id={`maths-${step.id}`}
                              type="number"
                              min={0}
                              max={step.maxMarks}
                              value={step.awarded}
                              onChange={(e) =>
                                handleMathsStepScoreChange(
                                  step.id,
                                  parseInt(e.target.value, 10) || 0
                                )
                              }
                              className="w-16 min-h-[44px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white font-mono text-base font-bold text-center text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626]"
                            />
                            <span className="font-mono text-sm text-slate-600 tabular-nums">
                              /{step.maxMarks}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`maths-note-${step.id}`}
                            className="block text-sm font-semibold text-slate-700"
                          >
                            Step Note
                          </label>
                          <input
                            id={`maths-note-${step.id}`}
                            type="text"
                            value={step.note}
                            onChange={(e) =>
                              handleMathsStepNoteChange(step.id, e.target.value)
                            }
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#DC2626]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 pt-3 border-t border-slate-100">
                <label
                  htmlFor="examiner-summary"
                  className="block text-sm font-semibold text-slate-900"
                >
                  Summary for Student
                </label>
                <textarea
                  id="examiner-summary"
                  rows={3}
                  value={examinerSummary}
                  onChange={(e) => setExaminerSummary(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 leading-relaxed focus:outline-none focus:border-[#DC2626]"
                />
              </div>
            </div>
          </section>

          {/* Accordion: Error Notes & Tips */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenErrors((prev) => !prev)}
              aria-expanded={openErrors}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <div>
                <span className="block text-base md:text-lg font-bold text-slate-900">
                  Error Notes &amp; Tips
                </span>
                <span className="block text-sm text-slate-600">
                  {errorNotes.length} {errorNotes.length === 1 ? 'note' : 'notes'}
                </span>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-slate-500 shrink-0 transition-transform ${
                  openErrors ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {openErrors && (
              <div className="p-4 md:px-5 pt-0 border-t border-slate-100 space-y-4">
                <div className="pt-4 space-y-3">
                  {errorNotes.map((note, idx) => (
                    <div
                      key={note.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          Note {idx + 1}
                        </span>
                        {errorNotes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteErrorNote(note.id)}
                            aria-label={`Remove error note ${idx + 1}`}
                            className="min-w-[44px] min-h-[44px] -mr-2 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label
                            htmlFor={`error-cat-${note.id}`}
                            className="block text-sm font-semibold text-slate-900"
                          >
                            Category
                          </label>
                          <input
                            id={`error-cat-${note.id}`}
                            type="text"
                            value={note.category}
                            onChange={(e) =>
                              handleErrorNoteChange(note.id, 'category', e.target.value)
                            }
                            placeholder="e.g. Concord / Method Step"
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#DC2626]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`error-impact-${note.id}`}
                            className="block text-sm font-semibold text-slate-900"
                          >
                            Marks Impact
                          </label>
                          <input
                            id={`error-impact-${note.id}`}
                            type="text"
                            value={note.marksImpact}
                            onChange={(e) =>
                              handleErrorNoteChange(note.id, 'marksImpact', e.target.value)
                            }
                            placeholder="+1 mark"
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold text-[#DC2626] focus:outline-none focus:border-[#DC2626]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`error-issue-${note.id}`}
                          className="block text-sm font-semibold text-slate-900"
                        >
                          Mistake Spotted
                        </label>
                        <textarea
                          id={`error-issue-${note.id}`}
                          rows={2}
                          value={note.issue}
                          onChange={(e) =>
                            handleErrorNoteChange(note.id, 'issue', e.target.value)
                          }
                          placeholder="What mistake did the candidate make?"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 leading-relaxed focus:outline-none focus:border-[#DC2626]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`error-advice-${note.id}`}
                          className="block text-sm font-semibold text-slate-900"
                        >
                          How to Gain Marks
                        </label>
                        <textarea
                          id={`error-advice-${note.id}`}
                          rows={2}
                          value={note.howToGainMarks}
                          onChange={(e) =>
                            handleErrorNoteChange(note.id, 'howToGainMarks', e.target.value)
                          }
                          placeholder="Clear WAEC tip for next time..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 leading-relaxed focus:outline-none focus:border-[#DC2626]"
                        />
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={handleAddErrorNote}
                    className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Plus className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
                    <span>Add Error Note</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Accordion: 90s Voice Note Recorder */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenVoice((prev) => !prev)}
              aria-expanded={openVoice}
              className="w-full min-h-[52px] px-4 md:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 lg:hover:bg-white lg:cursor-default transition-colors"
            >
              <div>
                <span className="block text-base md:text-lg font-bold text-slate-900">
                  90s Voice Note
                </span>
                <span
                  data-testid="recording-timer"
                  className={`block font-mono text-sm font-semibold tabular-nums ${
                    recordingState === 'recording' ? 'text-[#DC2626]' : 'text-slate-600'
                  }`}
                >
                  {formatTimer(recordedSeconds)} / 01:30
                </span>
              </div>
              <ChevronDown
                className={`w-5 h-5 text-slate-500 shrink-0 transition-transform lg:hidden ${
                  openVoice ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <div className={`${openVoice ? 'block' : 'hidden lg:block'} p-4 md:px-5 pt-0 border-t border-slate-100 space-y-3`}>
              <div className="pt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleToggleRecording()}
                  className={`w-full min-h-[48px] px-4 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100 ${
                    recordingState === 'recording'
                      ? 'border-2 border-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#15803D] hover:bg-[#166534] text-white'
                  }`}
                >
                  {recordingState === 'recording' ? (
                    <>
                      <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                      <span>Stop Recording ({formatTimer(recordedSeconds)})</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {recordingState === 'recorded'
                          ? 'Re-record 90s Voice Note'
                          : 'Record 90s Voice Note'}
                      </span>
                    </>
                  )}
                </button>

                {recordingState === 'recorded' && (
                  <button
                    type="button"
                    onClick={handleResetRecording}
                    aria-label="Clear recorded voice note"
                    className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 text-[#0F172A] hover:bg-slate-50 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Clear Recording</span>
                  </button>
                )}
              </div>

              {micError && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-3 text-sm font-medium text-[#78350F] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[#78350F] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{micError}</span>
                </div>
              )}

              {recordingState === 'recording' && (
                <p className="text-sm font-semibold text-[#B91C1C]">
                  Recording live microphone audio... Speak clearly on top 2 errors.
                </p>
              )}

              {recordingState === 'recorded' && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[#065F46] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Voice Note Ready ({formatTimer(Math.max(1, recordedSeconds))})
                    </span>
                  </p>
                  {recordedAudioDataUrl && (
                    <audio controls src={recordedAudioDataUrl} className="w-full h-11" />
                  )}
                </div>
              )}
            </div>
          </section>

          {submitError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 text-sm font-semibold text-[#B91C1C]"
            >
              {submitError}
            </div>
          )}

          {/* One Primary Full-Width Crimson CTA */}
          <button
            type="submit"
            disabled={isApproving}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-red-400 text-white text-base font-semibold active:scale-[0.97] transition-transform duration-100 flex items-center justify-center gap-2"
          >
            {isApproving ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Saving &amp; Returning...</span>
              </>
            ) : (
              <>
                <Send className="w-5 h-5" aria-hidden="true" />
                <span>Approve &amp; Return to Student (+GHS 6)</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
