export type AppRole = 'student' | 'examiner' | 'admin';

export type StudentTab = 'home' | 'submit' | 'scripts';

export type ExaminerTab = 'queue' | 'earnings' | 'profile';

export type AdminTab = 'overview' | 'examiners' | 'payouts';

export type ExamType = 'WASSCE / NovDec' | 'BECE';

export type SubjectType = 'English Language Paper 2' | 'Core Maths Paper 2';

export type ScriptStatus = 'in_review' | 'marked';

export type MarkingMode = 'ai_only' | 'human_verified';

export type PaymentMethod = 'MTN MoMo' | 'Telecel Cash' | 'Card (Paystack)';

export type MomoProvider = 'mtn' | 'telecel';

export type MomoPackId = 'ai_practice' | 'single' | 'exam_pack' | 'distinction_pass';

export interface MomoPack {
  id: MomoPackId;
  name: string;
  aiCredits: number;
  humanCredits: number;
  scriptsCount: number;
  priceGhs: number;
  subtitle: string;
  badge?: 'Most Popular';
  recommended?: boolean;
  validityLabel?: string;
}

export type ReferralStatus = 'invited' | 'signed_up' | 'pack_bought';

export interface ReferralRecord {
  id: string;
  referrerUid: string;
  referrerCode: string;
  friendLabel: string;
  friendUid?: string;
  status: ReferralStatus;
  packId?: 'exam_pack';
  rewardHumanCredits: 0 | 1;
  createdAtLabel: string;
}

export interface CoemaScores {
  content: number; // max 10
  organisation: number; // max 10
  expression: number; // max 20
  mechanicalAccuracy: number; // max 10
}

export interface MathsStep {
  id: string;
  stepLabel: string;
  workingSummary: string;
  code: 'M1' | 'A1' | 'B1';
  awarded: number; // 0 or maxMarks
  maxMarks: number;
  note: string;
}

export interface ScriptAnnotation {
  id: string;
  lineIndex: number; // 0-based line in handwritten script
  highlightText: string; // phrase or token highlighted in red or green pen
  marginTag: string; // e.g., "MA -½", "✓ M1", "✗ A0", "C✓"
  type: 'error' | 'credit';
  comment: string;
  imageX?: number; // percentage 0-100 for uploaded script image highlight
  imageY?: number; // percentage 0-100 for uploaded script image highlight
  pageIndex?: number; // 0-based page index for multi-page uploaded scripts
}

export interface ErrorNote {
  id: string;
  category: string;
  issue: string;
  howToGainMarks: string;
  marksImpact: string; // e.g., "+3 marks", "+2 marks"
}

export interface ScriptSheetContent {
  headerRight?: string;
  title?: string;
  lines: string[];
}

export interface VoiceNoteData {
  durationSec: number;
  examinerCode: string;
  summaryTranscript: string;
  audioDataUrl?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AppRole;
  examinerStatus: 'none' | 'pending_kyc' | 'verified' | 'paused';
  examinerCode?: string;
  subjectSpecialty?: SubjectType;
  ntcLicenseNumber?: string;
  region?: string;
  momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
  momoNumber?: string;
  credits: number;
  aiCredits: number;
  humanCredits: number;
  freeEnglishDiagnosticUsed?: boolean;
  freeMathsDiagnosticUsed?: boolean;
  hasPurchasedAiPack?: boolean;
  referralCode?: string;
  referredByCode?: string;
  notifyOnScriptMarked?: boolean;
  educationLevel?: 'JHS (BECE)' | 'SHS (WASSCE)' | 'Remedial / NovDec (WASSCE Private)';
  selectedSubject?: string;
}

export type AuthorizedExaminerStatus = 'pending_login' | 'active' | 'revoked';

export interface AuthorizedExaminerRecord {
  id: string;
  emailKey: string;
  email: string;
  fullName: string;
  subjectSpecialty: SubjectType;
  ntcLicenseNumber?: string;
  momoNetwork?: 'MTN MoMo' | 'Telecel Cash';
  momoNumber?: string;
  examinerCode: string;
  status: AuthorizedExaminerStatus;
  userUid?: string;
  addedByEmail: string;
  createdAtLabel: string;
  activatedAtLabel?: string;
  revokedAtLabel?: string;
}

export interface StudentScript {
  id: string;
  code: string; // e.g., SCRIPT-402
  studentUid?: string;
  exam: ExamType;
  subject: SubjectType;
  shortSubject: 'English Essay' | 'Core Maths Theory';
  markingMode?: MarkingMode;
  question: string;
  submittedLabel: string;
  turnaroundLeft: string; // e.g., "18h left"
  status: ScriptStatus;
  assignedExaminerUid?: string;
  assignedExaminerCode?: string;
  uploadedImageUrl?: string;
  uploadedImageUrls?: string[];
  sheetContent?: ScriptSheetContent;
  annotations: ScriptAnnotation[];
  coema?: CoemaScores;
  mathsSteps?: MathsStep[];
  errorNotes: ErrorNote[];
  voiceNote?: VoiceNoteData;
  examinerRemarks?: string;
  aiDraftGenerated?: boolean;
}

export interface ExaminerQueueItem {
  id: string;
  code: string; // e.g., SCRIPT-402 (anonymised, no student names)
  studentUid?: string;
  exam: ExamType;
  subject: SubjectType;
  shortSubject: 'English Essay' | 'Core Maths Theory';
  markingMode?: MarkingMode;
  timeLeft: string;
  question: string;
  assignedExaminerUid?: string;
  assignedExaminerCode?: string;
  uploadedImageUrl?: string;
  uploadedImageUrls?: string[];
  sheetContent?: ScriptSheetContent;
  annotations: ScriptAnnotation[];
  draftCoema?: CoemaScores;
  draftMathsSteps?: MathsStep[];
  draftErrorNotes: ErrorNote[];
  draftExaminerSummary: string;
  aiDraftGenerated?: boolean;
}

export interface AiDraftMarksResponse {
  coema?: CoemaScores;
  mathsSteps?: MathsStep[];
  annotations: ScriptAnnotation[];
  errorNotes: ErrorNote[];
  examinerSummary: string;
}

export interface WeakArea {
  id: string;
  subject: 'English Language' | 'Core Maths';
  topic: string;
  recentScore: string;
  actionTip: string;
  priority: 'High' | 'Moderate';
}

export interface AdminExaminerRecord {
  id: string;
  email?: string;
  examinerCode: string;
  name: string;
  subjectSpecialty: SubjectType;
  ntcLicenseNumber?: string;
  region: string;
  scriptsMarkedToday: number;
  scriptsMarkedTotal: number;
  avgTurnaroundHours: number;
  qaAccuracyPct: number;
  status: 'verified' | 'pending_kyc' | 'paused';
  pendingPayoutGhs: number;
  momoNetwork: 'MTN MoMo' | 'Telecel Cash';
  momoNumber?: string;
}

export interface AdminPayoutBatch {
  id: string;
  examinerCode: string;
  examinerName: string;
  scriptsCount: number;
  amountGhs: number;
  network: 'MTN MoMo' | 'Telecel Cash';
  momoNumber: string;
  status: 'pending' | 'disbursed';
  requestedAt: string;
}

export interface AdminTransaction {
  id: string;
  reference: string;
  studentMask: string;
  packName: string;
  amountGhs: number;
  network: 'MTN MoMo' | 'Telecel Cash';
  timeAgo: string;
  status: 'confirmed' | 'pending';
}

export type SupportTopic =
  | 'Payment / MoMo'
  | 'Script Marking'
  | 'Examiner Inquiry'
  | 'Technical Issue'
  | 'Other';

export interface SupportMessage {
  id: string;
  ticketCode: string;
  senderName: string;
  senderEmail: string;
  topic: SupportTopic;
  scriptCode?: string;
  message: string;
  sentAtLabel: string;
}

export interface TrainingLogSnapshot {
  generated: boolean;
  transcription: string[];
  totalScore: number;
  maxScore: number;
  coema?: CoemaScores;
  mathsSteps?: MathsStep[];
  annotations: ScriptAnnotation[];
  errorNotes: ErrorNote[];
  examinerSummary: string;
}

export interface TrainingLogRecord {
  id: string;
  timestamp: string;
  scriptId: string;
  scriptCode: string;
  examinerUid?: string;
  examinerCode: string;
  exam: ExamType;
  subject: SubjectType;
  question_text: string;
  script_image_ref: string;
  ai_draft: TrainingLogSnapshot;
  human_final: TrainingLogSnapshot;
  score_delta: number;
  was_edited: boolean;
}

export interface PaystackReceipt {
  reference: string;
  packId: MomoPackId;
  packName: string;
  amountGhs: number;
  aiCredits: number;
  humanCredits: number;
  paidAt: string;
  channel: string;
}

export interface PaystackWalletState {
  configured: boolean;
  paidAiCredits: number;
  paidHumanCredits: number;
  hasPurchasedAiPack: boolean;
  recentReceipts: PaystackReceipt[];
}


