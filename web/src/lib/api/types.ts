import type { BloomLevel, Confidence, TopicProgress, TopicStatus } from '@/lib/learning/rules';
import type { Priority } from '@/lib/learning/plan';
import type { LIMITS } from '@/lib/learning/limits';

export type FileRole = 'material' | 'past_paper' | 'syllabus';
export type FileStage = 'queued' | 'extracting' | 'ocr' | 'diagrams' | 'done' | 'failed';

export interface SubjectFile {
  id: string; subjectId: string; name: string; sizeBytes: number; role: FileRole;
  kind: 'pdf' | 'pptx' | 'docx' | 'txt' | 'image'; pages: number; stage: FileStage;
  progress: { done: number; total: number } | null;
  detail: string; error: string | null; createdAt: string;
}

export interface Subject {
  id: string; name: string; examDate: string | null; examType: string | null; createdAt: string;
  counts: { strong: number; weak: number; inProgress: number; notTested: number; topics: number };
  files: { total: number; processing: number; failed: number; pages: number };
  nextAction: string | null; // e.g. "3 weak topics"
}

export interface TopicSummary {
  id: string; subjectId: string; title: string; priority: Priority; unitId: string | null;
  fileCount: number; pastPaperCount: number; progress: TopicProgress; status: TopicStatus;
}
export interface Unit { id: string; name: string; order: number }
export interface TopicsResponse {
  topics: TopicSummary[]; units: Unit[]; missingSyllabusTopics: { unitId: string; title: string }[]; rankingVersion: number;
}

export interface SourceRef { sourceId: string; label: string } // label like "L3 · s14"
export interface NotePoint { html: string; source: SourceRef | null } // html limited to <b>, <i>
export interface Definition { term: string; text: string; source: SourceRef | null }
export interface PastPaperQuestion { paper: string; year: string | null; text: string; marks: number | null }
export interface TopicDetail extends TopicSummary {
  notes: NotePoint[]; definitions: Definition[]; howItsAsked: string | null;
  pastPaperQuestions: PastPaperQuestion[]; sources: SourceRef[];
}
export interface Source { id: string; fileName: string; locator: string; imageUrl: string; caption: string | null }

export interface QuizQuestion { id: string; level: BloomLevel; text: string; options: [string, string, string, string] }
export interface AnswerRecord { questionId: string; optionIndex: number; confidence: Confidence; correct: boolean; misconception: boolean }
export interface QuizSession {
  id: string; topicId: string; mode: 'quiz' | 'placement'; total: number; index: number;
  current: QuizQuestion | null; answers: AnswerRecord[]; progress: TopicProgress; finished: boolean;
  summary: { startLevel: BloomLevel; endLevel: BloomLevel; misconceptions: number; writtenAvailable: boolean } | null;
}
export interface AnswerResult {
  record: AnswerRecord; correctIndex: number; explanation: string; source: SourceRef | null;
  progress: TopicProgress; levelChanged: 'up' | 'down' | null; session: QuizSession;
}

export interface WrittenQuestion { id: string; topicId: string; level: 5 | 6; prompt: string; hint: string; result?: WrittenResult | null }
export interface WrittenResult { score: number; passed: boolean; feedback: string; progress: TopicProgress }

export interface Remediation {
  topicId: string; severity: 'critical' | 'weak' | 'moderate'; explanation: string; misconception: string | null;
  steps: { id: string; title: string; description: string }[]; requizLevel: BloomLevel;
}

export interface PlanStep { id: string; topicId: string; title: string; minutes: number; label: string; done: boolean }
export interface Plan { id: string; subjectId: string; minutes: number; createdAt: string; steps: PlanStep[] }

export interface Usage { subjects: number; askToday: number; limits: typeof LIMITS }

export type ApiErrorCode = 'unauthorized' | 'not_found' | 'limit_reached' | 'invalid' | 'server';
