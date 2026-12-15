import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  Flame,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  PenTool,
  Phone,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { UserProfile } from '../../types/redpen';
import { compressScriptImageToPage } from '../../utils/compression';
import { logQuickQuizEvent } from '../../utils/quickQuizAnalytics';
import {
  EDUCATION_LEVEL_OPTIONS,
  QUICK_QUIZ_DURATION_SECONDS,
  QUICK_QUIZ_URGENT_THRESHOLD_SECONDS,
  formatCountdown,
  getExamTierForLevel,
  getShortLevelLabel,
  getSubjectsForLevel,
  isValidEducationLevel,
  isValidSubjectForLevel,
  loadLocalQuickQuizPrefs,
  loadSavedLeadPhone,
  saveLeadPhone,
  saveLocalQuickQuizPrefs,
  validateGhanaLeadPhone,
} from '../../utils/quickQuizConfig';
import type {
  EducationLevel,
  QuickQuizMarkResult,
  QuickQuizPreferences,
  QuickQuizQuestion,
} from '../../utils/quickQuizConfig';
import {
  generateQuickQuizQuestion,
  markQuickQuizSubmission,
} from '../../services/quickQuizService';
import { retryDynamicImport } from '../../utils/retryImport';

interface QuickQuizViewProps {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  onUpdateUserStudyPrefs: (prefs: QuickQuizPreferences) => void;
  onSignIn: () => void;
  onNavigate: (path: string) => void;
}

function resolveInitialPrefs(userProfile: UserProfile | null): QuickQuizPreferences | null {
  if (
    userProfile &&
    isValidEducationLevel(userProfile.educationLevel) &&
    isValidSubjectForLevel(userProfile.educationLevel, userProfile.selectedSubject)
  ) {
    return {
      educationLevel: userProfile.educationLevel,
      selectedSubject: userProfile.selectedSubject,
    };
  }
  return loadLocalQuickQuizPrefs();
}

export function QuickQuizView({
  firebaseUser,
  userProfile,
  onUpdateUserStudyPrefs,
  onSignIn,
  onNavigate,
}: QuickQuizViewProps) {
  const initialPrefs = useMemo(() => resolveInitialPrefs(userProfile), [userProfile]);

  // Saved active study preferences (null => show 2-step setup gate first)
  const [activePrefs, setActivePrefs] = useState<QuickQuizPreferences | null>(() =>
    resolveInitialPrefs(userProfile)
  );
  // Setup card / switcher draft state
  const [draftLevel, setDraftLevel] = useState<EducationLevel | null>(
    () => initialPrefs?.educationLevel ?? null
  );
  const [draftSubject, setDraftSubject] = useState<string | null>(
    () => initialPrefs?.selectedSubject ?? null
  );
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  // Live generated question state
  const [question, setQuestion] = useState<QuickQuizQuestion | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const recentTopicsRef = useRef<string[]>([]);
  const activeFetchAbortRef = useRef<AbortController | null>(null);

  // 5:00 circular countdown timer (starts ONLY after question loads)
  const [secondsLeft, setSecondsLeft] = useState<number>(QUICK_QUIZ_DURATION_SECONDS);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Hint modal
  const [isHintOpen, setIsHintOpen] = useState(false);

  // Snapped photo & compression state
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Anonymous lead phone capture & marking state
  const [leadPhoneInput, setLeadPhoneInput] = useState<string>(() => loadSavedLeadPhone());
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isMarking, setIsMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  const [markResult, setMarkResult] = useState<QuickQuizMarkResult | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);

  // Examiner voice feedback playback via Web Speech API
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

  // Sync Firebase profile preferences if profile arrives after initial render
  useEffect(() => {
    if (
      !activePrefs &&
      userProfile &&
      isValidEducationLevel(userProfile.educationLevel) &&
      isValidSubjectForLevel(userProfile.educationLevel, userProfile.selectedSubject)
    ) {
      const synced: QuickQuizPreferences = {
        educationLevel: userProfile.educationLevel,
        selectedSubject: userProfile.selectedSubject,
      };
      setActivePrefs(synced);
      setDraftLevel(synced.educationLevel);
      setDraftSubject(synced.selectedSubject);
      saveLocalQuickQuizPrefs(synced);
    }
  }, [activePrefs, userProfile]);

  const stopVoicePlayback = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancellation errors on older Android WebViews
      }
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      activeFetchAbortRef.current?.abort();
      stopVoicePlayback();
    };
  }, [stopVoicePlayback]);

  // Countdown tick — strictly paused until question loads, and paused when photo snapped/marked
  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [timerRunning, secondsLeft]);

  const persistPrefsEverywhere = useCallback(
    (nextPrefs: QuickQuizPreferences) => {
      saveLocalQuickQuizPrefs(nextPrefs);
      onUpdateUserStudyPrefs(nextPrefs);
      if (firebaseUser) {
        void retryDynamicImport(() => import('../../services/redpenService'))
          .then(({ updateUserStudyPreferences }) =>
            updateUserStudyPreferences(
              firebaseUser.uid,
              nextPrefs.educationLevel,
              nextPrefs.selectedSubject
            )
          )
          .catch(() => {
            // Local storage already persisted; Firebase sync will retry next update
          });
      }
    },
    [firebaseUser, onUpdateUserStudyPrefs]
  );

  const fetchFreshQuestion = useCallback(
    async (prefs: QuickQuizPreferences, options?: { resetTopics?: boolean }) => {
      activeFetchAbortRef.current?.abort();
      const controller = new AbortController();
      activeFetchAbortRef.current = controller;

      stopVoicePlayback();
      setIsGenerating(true);
      setGenerateError(null);
      setQuestion(null);
      setIsHintOpen(false);
      setCapturedPhotoUrl(null);
      setPhotoError(null);
      setMarkError(null);
      setMarkResult(null);
      setActiveAnnotationId(null);
      setTimerRunning(false);
      setSecondsLeft(QUICK_QUIZ_DURATION_SECONDS);

      if (options?.resetTopics) {
        recentTopicsRef.current = [];
      }

      try {
        const nextQuestion = await generateQuickQuizQuestion({
          educationLevel: prefs.educationLevel,
          selectedSubject: prefs.selectedSubject,
          avoidTopics: recentTopicsRef.current,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        recentTopicsRef.current = [...recentTopicsRef.current.slice(-5), nextQuestion.topic];
        setQuestion(nextQuestion);
        setSecondsLeft(QUICK_QUIZ_DURATION_SECONDS);
        setTimerRunning(true);

        logQuickQuizEvent('quick_quiz_generated', {
          educationLevel: prefs.educationLevel,
          selectedSubject: prefs.selectedSubject,
          topic: nextQuestion.topic,
          marks: nextQuestion.marks,
          isAuthenticated: Boolean(firebaseUser),
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setGenerateError(
          err instanceof Error
            ? err.message
            : 'Could not generate a fresh question. Check your internet and tap retry.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsGenerating(false);
        }
      }
    },
    [firebaseUser, stopVoicePlayback]
  );

  // Trigger initial live AI question generation once activePrefs is ready
  const hasAutoFetchedRef = useRef(false);
  useEffect(() => {
    if (!activePrefs || hasAutoFetchedRef.current) return;
    hasAutoFetchedRef.current = true;
    void fetchFreshQuestion(activePrefs, { resetTopics: true });
  }, [activePrefs, fetchFreshQuestion]);

  const handleSelectDraftLevel = (level: EducationLevel) => {
    setDraftLevel(level);
    const available = getSubjectsForLevel(level);
    if (draftSubject && !available.includes(draftSubject)) {
      // Map Mathematics <-> Core Maths conveniently if switching JHS <-> SHS
      if (draftSubject === 'Mathematics' && available.includes('Core Maths')) {
        setDraftSubject('Core Maths');
      } else if (draftSubject === 'Core Maths' && available.includes('Mathematics')) {
        setDraftSubject('Mathematics');
      } else {
        setDraftSubject(null);
      }
    }
  };

  const handleCompleteSetup = () => {
    if (!draftLevel || !draftSubject || !isValidSubjectForLevel(draftLevel, draftSubject)) {
      return;
    }
    const nextPrefs: QuickQuizPreferences = {
      educationLevel: draftLevel,
      selectedSubject: draftSubject,
    };
    const isChangingExisting = Boolean(activePrefs);
    const previousSubject = activePrefs?.selectedSubject;

    setActivePrefs(nextPrefs);
    setIsSwitcherOpen(false);
    persistPrefsEverywhere(nextPrefs);

    if (isChangingExisting) {
      logQuickQuizEvent('quick_quiz_subject_changed', {
        educationLevel: nextPrefs.educationLevel,
        selectedSubject: nextPrefs.selectedSubject,
        previousSubject,
        isAuthenticated: Boolean(firebaseUser),
      });
    } else {
      logQuickQuizEvent('quick_quiz_setup_completed', {
        educationLevel: nextPrefs.educationLevel,
        selectedSubject: nextPrefs.selectedSubject,
        isAuthenticated: Boolean(firebaseUser),
      });
    }

    hasAutoFetchedRef.current = true;
    void fetchFreshQuestion(nextPrefs, { resetTopics: true });
  };

  const handleOpenSwitcher = () => {
    setDraftLevel(activePrefs?.educationLevel ?? null);
    setDraftSubject(activePrefs?.selectedSubject ?? null);
    setIsSwitcherOpen(true);
  };

  const handleTryAnotherTopic = () => {
    if (!activePrefs || isGenerating) return;
    void fetchFreshQuestion(activePrefs, { resetTopics: false });
  };

  const handleOpenHint = () => {
    if (!question || !activePrefs) return;
    setIsHintOpen(true);
    logQuickQuizEvent('quick_quiz_hint_viewed', {
      educationLevel: activePrefs.educationLevel,
      selectedSubject: activePrefs.selectedSubject,
      topic: question.topic,
      marks: question.marks,
      isAuthenticated: Boolean(firebaseUser),
    });
  };

  const handlePhotoSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    // Immediately pause the countdown timer when a photo is snapped
    setTimerRunning(false);
    setPhotoError(null);
    setMarkError(null);
    setPhoneError(null);
    setIsCompressingPhoto(true);

    try {
      const compressed = await compressScriptImageToPage(file);
      setCapturedPhotoUrl(compressed.dataUrl);
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'Could not read that photo. Please try taking another clear picture.'
      );
      if (secondsLeft > 0 && question) {
        setTimerRunning(true);
      }
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleRetakePhoto = () => {
    stopVoicePlayback();
    setCapturedPhotoUrl(null);
    setMarkResult(null);
    setMarkError(null);
    setPhoneError(null);
    setActiveAnnotationId(null);
    if (secondsLeft > 0 && question) {
      setTimerRunning(true);
    }
  };

  const handleSubmitForMarking = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (!activePrefs || !question || !capturedPhotoUrl || isMarking) return;

    let normalizedPhone: string | undefined;
    if (!firebaseUser) {
      const phoneCheck = validateGhanaLeadPhone(leadPhoneInput);
      if (!phoneCheck.valid) {
        setPhoneError(phoneCheck.error);
        return;
      }
      normalizedPhone = phoneCheck.normalized;
      saveLeadPhone(phoneCheck.formatted);
      setLeadPhoneInput(phoneCheck.formatted);
      setPhoneError(null);
    }

    setIsMarking(true);
    setMarkError(null);
    setTimerRunning(false);

    const elapsedSeconds = Math.max(0, QUICK_QUIZ_DURATION_SECONDS - secondsLeft);
    logQuickQuizEvent('quick_quiz_submitted', {
      educationLevel: activePrefs.educationLevel,
      selectedSubject: activePrefs.selectedSubject,
      topic: question.topic,
      marks: question.marks,
      elapsedSeconds,
      isAuthenticated: Boolean(firebaseUser),
      hasLeadPhone: Boolean(normalizedPhone),
    });

    try {
      const result = await markQuickQuizSubmission({
        educationLevel: activePrefs.educationLevel,
        selectedSubject: activePrefs.selectedSubject,
        question,
        imageDataUrl: capturedPhotoUrl,
        leadPhone: normalizedPhone,
        elapsedSeconds,
      });
      setMarkResult(result);
      if (result.annotations.length > 0) {
        setActiveAnnotationId(result.annotations[0].id);
      }
    } catch (err) {
      setMarkError(
        err instanceof Error
          ? err.message
          : 'Could not mark your work right now. Please check your data connection and retry.'
      );
    } finally {
      setIsMarking(false);
    }
  };

  const handleToggleVoiceNote = () => {
    if (!markResult?.voiceFeedbackScript || !speechSupported) return;
    if (isSpeaking) {
      stopVoicePlayback();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(markResult.voiceFeedbackScript);
      utterance.lang = 'en-GB';
      utterance.rate = 0.96;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  };

  // Circular SVG timer geometry
  const timerRadius = 21;
  const timerCircumference = 2 * Math.PI * timerRadius;
  const timerRatio = Math.max(0, Math.min(1, secondsLeft / QUICK_QUIZ_DURATION_SECONDS));
  const timerDashOffset = timerCircumference * (1 - timerRatio);
  const isTimerUrgent =
    timerRunning &&
    secondsLeft > 0 &&
    secondsLeft < QUICK_QUIZ_URGENT_THRESHOLD_SECONDS;
  const isTimeUp = Boolean(question) && secondsLeft === 0;

  const examTier = activePrefs ? getExamTierForLevel(activePrefs.educationLevel) : 'WASSCE';
  const draftSubjects = draftLevel ? getSubjectsForLevel(draftLevel) : [];
  const canStartSprint = Boolean(
    draftLevel && draftSubject && isValidSubjectForLevel(draftLevel, draftSubject)
  );
  const selectedAnnotation =
    markResult?.annotations.find((item) => item.id === activeAnnotationId) ?? null;

  const renderLevelAndSubjectSelector = (isModal: boolean) => (
    <div className="space-y-5">
      {/* Step A: Education Level */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#1A237E]">
            Step 1 · Select Your Level
          </span>
          {draftLevel && (
            <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Selected
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2.5">
          {EDUCATION_LEVEL_OPTIONS.map((option) => {
            const selected = draftLevel === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleSelectDraftLevel(option.value)}
                aria-pressed={selected}
                className={`w-full text-left px-4 py-3.5 rounded-xl border-2 transition-colors min-h-[60px] flex items-center justify-between gap-3 ${
                  selected
                    ? 'border-[#D32F2F] bg-[#FFF5F5] shadow-xs'
                    : 'border-slate-200 bg-white hover:border-[#1A237E]/40 hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold text-[#1A237E] leading-tight">
                    {option.title}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-snug">{option.subtitle}</p>
                </div>
                <span
                  aria-hidden="true"
                  className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${
                    selected ? 'border-[#D32F2F] bg-[#D32F2F]' : 'border-slate-300 bg-white'
                  }`}
                >
                  {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step B: Dynamic 2-column Subject Selector */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[#1A237E]">
            Step 2 · Pick a Paper 2 Subject
          </span>
          {draftLevel && (
            <span className="text-xs font-semibold text-slate-500">
              {draftSubjects.length} subjects
            </span>
          )}
        </div>

        {!draftLevel ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-[#F5F5F7] px-4 py-5 text-center text-xs sm:text-sm text-slate-500">
            Tap your level above to see your official WAEC / NaCCA subjects.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {draftSubjects.map((subj) => {
              const selected = draftSubject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setDraftSubject(subj)}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-3 py-2.5 rounded-full border text-xs sm:text-sm font-semibold text-center leading-tight transition-colors ${
                    selected
                      ? 'border-[#1A237E] bg-[#1A237E] text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-[#1A237E]/50 hover:bg-slate-50'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Primary Action */}
      <button
        type="button"
        disabled={!canStartSprint}
        onClick={handleCompleteSetup}
        className="w-full min-h-[52px] px-5 py-3.5 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm sm:text-base font-extrabold tracking-wide shadow-sm active:scale-[0.99] transition-transform flex items-center justify-center gap-2"
      >
        <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{isModal ? 'Switch Subject & Start 5-Min Sprint' : 'Start 5-Min Sprint'}</span>
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh w-full bg-[#F5F5F7] text-slate-900 flex flex-col">
      {/* 1. Persistent Header & Live Circular Countdown Timer */}
      <header className="sticky top-0 z-30 w-full bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="w-full max-w-lg mx-auto px-3.5 sm:px-5 h-16 flex items-center justify-between gap-2">
          {/* Left: Back + Brand + QUICK QUIZ badge */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              aria-label="Back to RedPen GH home"
              className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#1A237E] flex items-center justify-center shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <div
                aria-hidden="true"
                className="w-8 h-8 rounded-lg bg-[#FFF0F0] border border-[#FFCDD2] flex items-center justify-center shrink-0"
              >
                <PenTool className="w-4 h-4 text-[#D32F2F]" />
              </div>
              <div className="min-w-0 leading-none">
                <div className="text-sm sm:text-base font-extrabold tracking-tight text-[#1A237E] whitespace-nowrap">
                  RedPen <span className="text-[#D32F2F]">GH</span>
                </div>
                <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-[#D32F2F] text-white text-[9px] font-extrabold tracking-wider uppercase">
                  QUICK QUIZ
                </span>
              </div>
            </div>
          </div>

          {/* Right: Compact Level • Subject Switcher + Circular 5:00 SVG Timer */}
          <div className="flex items-center gap-2 shrink-0">
            {activePrefs && (
              <button
                type="button"
                onClick={handleOpenSwitcher}
                className="max-w-[148px] sm:max-w-[180px] min-h-[36px] px-2.5 py-1.5 rounded-full border border-slate-200 bg-[#F5F5F7] hover:bg-slate-200/70 text-[#1A237E] text-xs font-bold inline-flex items-center gap-1 transition-colors"
                title="Change education level or subject"
              >
                <span className="truncate">
                  {getShortLevelLabel(activePrefs.educationLevel)} • {activePrefs.selectedSubject}
                </span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-500" aria-hidden="true" />
              </button>
            )}

            {/* Circular 5:00 SVG Countdown Timer */}
            <div
              role="timer"
              aria-live="off"
              aria-label={`Time remaining ${formatCountdown(secondsLeft)}`}
              className={`relative w-12 h-12 shrink-0 flex items-center justify-center rounded-full ${
                isTimerUrgent ? 'animate-pulse' : ''
              }`}
            >
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r={timerRadius}
                  fill="#FFFFFF"
                  stroke="#E2E8F0"
                  strokeWidth="3.5"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={timerRadius}
                  fill="none"
                  stroke={isTimerUrgent || isTimeUp ? '#D32F2F' : '#D32F2F'}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={timerCircumference}
                  strokeDashoffset={timerDashOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <span
                className={`absolute text-[11px] font-extrabold font-mono tabular-nums ${
                  isTimerUrgent || isTimeUp ? 'text-[#D32F2F]' : 'text-[#1A237E]'
                }`}
              >
                {formatCountdown(secondsLeft)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Sprint Container */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3.5 sm:px-5 py-4 sm:py-6 flex flex-col gap-3.5">
        {!activePrefs ? (
          /* EDUCATION-LEVEL GATE & DYNAMIC SUBJECT SELECTOR */
          <section className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#D32F2F]">
                <Flame className="w-4 h-4" aria-hidden="true" />
                <span>5-Minute Paper 2 Lead Sprint</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1A237E] leading-snug">
                Choose your exam level &amp; subject
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                We will generate an authentic WAEC / NaCCA Paper 2 theory question live for your exact syllabus.
              </p>
            </div>

            {renderLevelAndSubjectSelector(false)}
          </section>
        ) : (
          <>
            {/* 2. Context Tag */}
            <div className="bg-white rounded-xl border border-slate-200/90 px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0"
                >
                  <Flame className="w-4 h-4 text-[#D32F2F]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold tracking-wider uppercase text-[#1A237E] truncate">
                    DAILY {examTier} SPRINT{question?.topic ? ` · ${question.topic}` : ''}
                  </p>
                  <p className="text-xs font-medium text-slate-600 truncate">
                    {activePrefs.educationLevel} • {activePrefs.selectedSubject} •{' '}
                    {question ? `${question.marks} Marks` : 'Paper 2'}
                  </p>
                </div>
              </div>

              {isTimeUp && !capturedPhotoUrl && (
                <span className="px-2 py-0.5 rounded bg-[#FFF0F0] text-[#D32F2F] text-[10px] font-extrabold uppercase shrink-0">
                  Time Up
                </span>
              )}
            </div>

            {/* 3. WAEC Paper 2 Question Card */}
            <section
              aria-label="Paper 2 sprint question"
              className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-3"
            >
              {isGenerating ? (
                <div className="space-y-3 py-2" aria-busy="true" aria-live="polite">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1A237E]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#D32F2F]" aria-hidden="true" />
                    <span>
                      Generating live {examTier} {activePrefs.selectedSubject} question...
                    </span>
                  </div>
                  <div className="space-y-2.5 animate-pulse">
                    <div className="h-4 bg-slate-200 rounded w-11/12" />
                    <div className="h-4 bg-slate-200 rounded w-9/12" />
                    <div className="h-4 bg-slate-100 rounded w-10/12" />
                    <div className="h-4 bg-slate-100 rounded w-2/5 mt-2" />
                  </div>
                </div>
              ) : generateError ? (
                <div className="py-3 space-y-3">
                  <div className="flex items-start gap-2.5 text-sm text-[#B71C1C]">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="leading-snug">{generateError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleTryAnotherTopic}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1A237E] hover:bg-[#141B63] text-white text-sm font-bold inline-flex items-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Generate Question Again</span>
                  </button>
                </div>
              ) : question ? (
                <div className="space-y-3">
                  <div className="text-[15px] sm:text-base text-slate-900 leading-relaxed whitespace-pre-line font-medium">
                    <span className="font-extrabold text-[#1A237E] mr-1.5">Q1.</span>
                    {question.question}
                  </div>
                  <div className="pt-1 flex items-center justify-between border-t border-slate-100">
                    <span className="text-sm font-extrabold text-[#1A237E]">
                      [{question.marks} Marks]
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Show all workings clearly
                    </span>
                  </div>
                </div>
              ) : null}
            </section>

            {/* 4. Conditional Flow: Active Prompt vs Snapped Preview vs Graded Result */}
            {!capturedPhotoUrl ? (
              <>
                {/* Instruction Banner (Guide Rail #4) */}
                <div className="rounded-xl border border-amber-200 bg-[#FFF8E1] px-3.5 py-3 flex items-start gap-2.5">
                  <PenTool
                    className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-xs sm:text-sm font-semibold text-amber-950 leading-snug">
                    Grab paper and pen! Show all your workings before the 5-minute timer runs out.
                  </p>
                </div>

                {photoError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-[#B71C1C] font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{photoError}</span>
                  </div>
                )}

                {/* Native Camera Inputs (hidden, triggered by Crimson CTA & gallery option) */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoSelected}
                  className="hidden"
                  aria-label="Snap handwritten work with camera"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelected}
                  className="hidden"
                  aria-label="Upload handwritten work photo from gallery"
                />

                {/* 5. Native Camera Trigger CTA + Engagement Links Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
                  <button
                    type="button"
                    disabled={!question || isGenerating || isCompressingPhoto}
                    onClick={() => cameraInputRef.current?.click()}
                    className="w-full min-h-[54px] px-4 py-3.5 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm sm:text-base font-extrabold tracking-wide shadow-sm active:scale-[0.98] transition-transform flex items-center justify-center gap-2.5"
                  >
                    {isCompressingPhoto ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                        <span>PREPARING PHOTO...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span>SNAP WORK TO MARK (FREE)</span>
                      </>
                    )}
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      disabled={!question || isGenerating || isCompressingPhoto}
                      onClick={() => galleryInputRef.current?.click()}
                      className="text-xs font-semibold text-slate-500 hover:text-[#1A237E] disabled:opacity-50 inline-flex items-center gap-1 py-1"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Or choose photo from gallery</span>
                    </button>
                  </div>

                  {/* 6. Engagement Links */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-3 text-xs sm:text-sm font-semibold">
                    <button
                      type="button"
                      disabled={!question || isGenerating}
                      onClick={handleOpenHint}
                      className="min-h-[40px] px-2 text-slate-700 hover:text-[#1A237E] disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Lightbulb className="w-4 h-4 text-amber-500" aria-hidden="true" />
                      <span>Need a Hint?</span>
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      •
                    </span>
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={handleTryAnotherTopic}
                      className="min-h-[40px] px-2 text-slate-700 hover:text-[#D32F2F] disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[#1A237E] ${isGenerating ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Try Another Topic</span>
                    </button>
                  </div>
                </div>
              </>
            ) : !markResult ? (
              /* PHOTO PREVIEW + ANONYMOUS PHONE LEAD GATE */
              <form
                onSubmit={handleSubmitForMarking}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-[#1A237E]">
                      Work Captured — Timer Paused
                    </h2>
                    <p className="text-xs text-slate-500">
                      Check that your handwriting is clear before marking.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isMarking}
                    onClick={handleRetakePhoto}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retake</span>
                  </button>
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900/5 max-h-72 flex items-center justify-center">
                  <img
                    src={capturedPhotoUrl}
                    alt="Preview of snapped handwritten answer"
                    className="w-full max-h-72 object-contain"
                  />
                </div>

                {!firebaseUser && (
                  <div className="rounded-xl bg-[#F5F5F7] border border-slate-200 p-3.5 space-y-2.5">
                    <label
                      htmlFor="quick-quiz-phone"
                      className="block text-xs sm:text-sm font-bold text-[#1A237E]"
                    >
                      Enter your Ghana phone number to view your score &amp; hear the voice note
                    </label>
                    <div className="relative">
                      <Phone
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        id="quick-quiz-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="e.g. 024 123 4567"
                        value={leadPhoneInput}
                        onChange={(e) => {
                          setLeadPhoneInput(e.target.value);
                          if (phoneError) setPhoneError(null);
                        }}
                        className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D32F2F]/30 focus:border-[#D32F2F]"
                      />
                    </div>
                    {phoneError ? (
                      <p role="alert" className="text-xs font-semibold text-[#D32F2F]">
                        {phoneError}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        We use your number only to unlock your free score &amp; share your 2 free WAEC script credits.
                      </p>
                    )}
                  </div>
                )}

                {markError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-[#B71C1C] font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{markError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isMarking}
                  className="w-full min-h-[52px] px-4 py-3.5 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] disabled:bg-slate-300 text-white text-sm sm:text-base font-extrabold tracking-wide shadow-sm flex items-center justify-center gap-2"
                >
                  {isMarking ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                      <span>MARKING YOUR WORK...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>
                        {firebaseUser
                          ? 'MARK MY WORK (FREE)'
                          : 'VIEW SCORE & VOICE NOTE (FREE)'}
                      </span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              /* GRADED RESULT + RED-PEN ANNOTATIONS + VOICE NOTE PLAYER */
              <section className="space-y-3.5" aria-label="Quick Quiz marking result">
                {/* Score Summary Card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Instant AI WAEC Pre-Mark
                      </p>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-3xl font-extrabold font-mono tabular-nums text-[#D32F2F]">
                          {markResult.scoreAwarded}/{markResult.maxMarks}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#1A237E] text-white text-xs font-extrabold">
                          {markResult.projectedGrade}
                        </span>
                      </div>
                    </div>
                    <div className="text-right text-xs text-slate-500 font-semibold">
                      <div>Sprint Time</div>
                      <div className="font-mono tabular-nums text-sm font-bold text-[#1A237E]">
                        {formatCountdown(QUICK_QUIZ_DURATION_SECONDS - secondsLeft)}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">{markResult.summary}</p>
                </div>

                {/* Voice Feedback Note Card */}
                <div className="bg-[#1A237E] text-white rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                        <Volume2 className="w-4 h-4 text-white" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold leading-tight">
                          Examiner Voice Note
                        </p>
                        <p className="text-xs text-indigo-200">
                          {speechSupported
                            ? 'Tap play to listen to your feedback'
                            : 'Read your examiner audio summary below'}
                        </p>
                      </div>
                    </div>

                    {speechSupported && (
                      <button
                        type="button"
                        onClick={handleToggleVoiceNote}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
                      >
                        {isSpeaking ? (
                          <>
                            <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            <span>Play Note</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-indigo-50/95 leading-relaxed bg-white/10 rounded-xl p-3">
                    &ldquo;{markResult.voiceFeedbackScript}&rdquo;
                  </p>
                </div>

                {/* Annotated Script Photo */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1A237E]">
                      Red-Pen Margin Annotations
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Tap any tag on your work
                    </span>
                  </div>

                  <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={capturedPhotoUrl}
                      alt="Marked handwritten work with red-pen annotations"
                      className="w-full max-h-80 object-contain block"
                    />
                    {markResult.annotations.map((ann) => {
                      const isSelected = ann.id === activeAnnotationId;
                      const pinColor =
                        ann.type === 'correct'
                          ? 'bg-emerald-600 border-emerald-200'
                          : ann.type === 'warning'
                            ? 'bg-amber-600 border-amber-200'
                            : 'bg-[#D32F2F] border-red-200';
                      return (
                        <button
                          key={ann.id}
                          type="button"
                          onClick={() => setActiveAnnotationId(ann.id)}
                          style={{ left: `${ann.imageX}%`, top: `${ann.imageY}%` }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md border text-[10px] font-extrabold text-white shadow-md whitespace-nowrap transition-transform ${pinColor} ${
                            isSelected ? 'scale-110 ring-2 ring-white z-20' : 'z-10 opacity-95'
                          }`}
                        >
                          {ann.marginTag}
                        </button>
                      );
                    })}
                  </div>

                  {selectedAnnotation && (
                    <div className="rounded-xl bg-[#F5F5F7] border border-slate-200 p-3 text-xs sm:text-sm text-slate-800">
                      <span
                        className={`font-extrabold mr-1.5 ${
                          selectedAnnotation.type === 'correct'
                            ? 'text-emerald-700'
                            : selectedAnnotation.type === 'warning'
                              ? 'text-amber-700'
                              : 'text-[#D32F2F]'
                        }`}
                      >
                        [{selectedAnnotation.marginTag}]
                      </span>
                      <span>{selectedAnnotation.comment}</span>
                    </div>
                  )}
                </div>

                {/* Rubric Breakdown */}
                {markResult.rubricBreakdown.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#1A237E]">
                      WAEC Rubric Breakdown
                    </h3>
                    <div className="divide-y divide-slate-100">
                      {markResult.rubricBreakdown.map((row, idx) => (
                        <div key={`${row.code}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[#1A237E] font-mono text-xs font-bold shrink-0">
                                {row.code}
                              </span>
                              <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                {row.criterion}
                              </span>
                            </div>
                            <span
                              className={`font-mono text-xs sm:text-sm font-extrabold tabular-nums shrink-0 ${
                                row.awarded === row.maxMarks
                                  ? 'text-emerald-700'
                                  : row.awarded === 0
                                    ? 'text-[#D32F2F]'
                                    : 'text-amber-700'
                              }`}
                            >
                              {row.awarded}/{row.maxMarks}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-snug">{row.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Key Improvement Notes */}
                {markResult.errorNotes.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#D32F2F]">
                      How to Gain Full Marks
                    </h3>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                      {markResult.errorNotes.map((note, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-[#D32F2F] font-bold">•</span>
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Lead Conversion & Next Sprint Actions */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-2.5">
                  {!firebaseUser ? (
                    <button
                      type="button"
                      onClick={() => {
                        stopVoicePlayback();
                        onSignIn();
                      }}
                      className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2"
                    >
                      <span>Continue with Google — Claim 2 Free Full Scripts</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        stopVoicePlayback();
                        onNavigate('/');
                      }}
                      className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#1A237E] hover:bg-[#141B63] text-white text-sm font-extrabold flex items-center justify-center gap-2"
                    >
                      <span>Open Full Paper 2 Dashboard</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleTryAnotherTopic}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-[#F5F5F7] hover:bg-slate-200/70 text-[#1A237E] text-sm font-bold inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Try Another {activePrefs.selectedSubject} Topic</span>
                  </button>
                </div>
              </section>
            )}
          </>
        )}

        {/* 7. Trust Footer (Guide Rail #7) */}
        <footer className="mt-auto pt-1 pb-4">
          <div className="rounded-xl bg-white border border-slate-200/90 px-3.5 py-3 flex items-center gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <Zap className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600 leading-snug">
              Instant AI Pre-Marking + WAEC Examiner Voice Note •{' '}
              <span className="text-[#1A237E] font-bold">First 2 submissions are 100% FREE</span>
            </p>
          </div>
        </footer>
      </main>

      {/* Hint Modal */}
      {isHintOpen && question && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-quiz-hint-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <Lightbulb className="w-4 h-4 text-amber-600" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="quick-quiz-hint-title"
                    className="text-base font-extrabold text-[#1A237E]"
                  >
                    WAEC Examiner Hint
                  </h2>
                  <p className="text-xs text-slate-500">{question.topic}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHintOpen(false)}
                aria-label="Close hint modal"
                className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-[#FFF8E1] border border-amber-200 p-3.5 text-sm text-amber-950 leading-relaxed font-medium">
              {question.hint}
            </div>

            <button
              type="button"
              onClick={() => setIsHintOpen(false)}
              className="w-full min-h-[46px] rounded-xl bg-[#1A237E] hover:bg-[#141B63] text-white text-sm font-bold"
            >
              Got It — Back to Sprint
            </button>
          </div>
        </div>
      )}

      {/* Level & Subject Switcher Modal */}
      {isSwitcherOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-quiz-switcher-title"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="quick-quiz-switcher-title"
                className="text-base sm:text-lg font-extrabold text-[#1A237E]"
              >
                Switch Level or Subject
              </h2>
              <button
                type="button"
                onClick={() => setIsSwitcherOpen(false)}
                aria-label="Close subject switcher"
                className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {renderLevelAndSubjectSelector(true)}
          </div>
        </div>
      )}
    </div>
  );
}
