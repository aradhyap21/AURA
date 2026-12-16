import type {
  Plan, Remediation, Source, SourceRef, Subject, SubjectFile, TopicDetail, Unit, QuizSession,
} from '@/lib/api/types';
import type { TopicProgress } from '@/lib/learning/rules';
import { seedUserState } from './seed';

export interface QuestionBankItem {
  id: string; topicId: string; level: 1 | 2 | 3 | 4; text: string; options: [string, string, string, string];
  correctIndex: number; explanation: string; source: SourceRef | null;
}
export interface WrittenBankItem {
  id: string; topicId: string; level: 5 | 6; prompt: string; hint: string; modelAnswerKeywords: string[];
}
export interface TopicRecord extends Omit<TopicDetail, 'progress' | 'status'> {
  remediation: Omit<Remediation, 'topicId'>;
}
export interface UserState {
  userId: string;
  subjects: Omit<Subject, 'counts' | 'files' | 'nextAction'>[];
  files: SubjectFile[];
  topics: TopicRecord[];
  units: (Unit & { subjectId: string })[];
  missing: { subjectId: string; unitId: string; title: string }[];
  sources: Source[];
  questions: QuestionBankItem[];
  written: WrittenBankItem[];
  progress: Record<string, TopicProgress>;
  quizzes: (QuizSession & { questionIds: string[] })[];
  writtenSessions: { id: string; topicId: string; itemId: string }[];
  plans: Plan[];
  ask: { date: string; count: number };
  rankingVersion: Record<string, number>;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const VERSION = 1;
const memory = new Map<string, string>();
const memoryStore: Store = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => { memory.set(k, v); },
  removeItem: (k) => { memory.delete(k); },
};
let override: Store | null = null;

export function setStorage(storage: Store): void { override = storage; }

function store(): Store {
  if (override) return override;
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* storage blocked: fall back to memory */ }
  return memoryStore;
}

const keyFor = (userId: string) => `aura-mock:${userId}`;

export function loadState(userId: string): UserState {
  const s = store();
  const raw = s.getItem(keyFor(userId));
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { version?: number; state?: UserState };
      if (parsed.version === VERSION && parsed.state) return parsed.state;
    } catch { /* corrupt: re-seed */ }
  }
  const fresh = seedUserState(userId, new Date());
  saveState(fresh);
  return fresh;
}

export function saveState(state: UserState): void {
  store().setItem(keyFor(state.userId), JSON.stringify({ version: VERSION, state }));
}

export function resetState(userId: string): void {
  store().removeItem(keyFor(userId));
}
