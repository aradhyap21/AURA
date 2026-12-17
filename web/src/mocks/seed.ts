import type { Source, SourceRef } from '@/lib/api/types';
import { initialProgress, type TopicProgress } from '@/lib/learning/rules';
import type { QuestionBankItem, TopicRecord, UserState, WrittenBankItem } from './db';
import { SOURCE_DEFS, seedFiles } from './seed/sources';
import type { TopicSpec } from './seed/spec';
import { PROCESS_TOPICS } from './seed/topics-processes';
import { DEADLOCK_MEMORY_TOPICS } from './seed/topics-deadlock-memory';
import { STORAGE_TOPICS } from './seed/topics-storage';

// Seed content is split by topic group under ./seed/ because the data is long.
export const SEED_SUBJECT_ID = 'sub_os';
const SPECS: TopicSpec[] = [...PROCESS_TOPICS, ...DEADLOCK_MEMORY_TOPICS, ...STORAGE_TOPICS];
const UNIT_NAMES = [
  'Introduction, Processes & Threads', 'CPU Scheduling & Synchronization', 'Deadlocks',
  'Memory Management', 'File Systems, I/O & Protection',
];
const MISSING_TITLE = 'Disk scheduling (Unit 5)';

type Content = Pick<UserState, 'topics' | 'units' | 'sources' | 'questions' | 'written' | 'missing'>;

function build(subjectId: string, idOf: (id: string) => string): Content {
  const units = UNIT_NAMES.map((name, i): UserState['units'][number] => ({ id: idOf(`unit_${i + 1}`), name, order: i + 1, subjectId }));
  const sources: Source[] = Object.values(SOURCE_DEFS).map((d) => ({
    id: idOf(d.id), fileName: d.fileName, locator: d.locator, imageUrl: `/mock/slides/${d.svg}.svg`, caption: d.caption,
  }));
  const ref = (key: string | null): SourceRef | null => {
    if (!key) return null;
    const d = SOURCE_DEFS[key];
    if (!d) throw new Error(`Unknown seed source ${key}`);
    return { sourceId: idOf(d.id), label: d.label };
  };
  const topics: TopicRecord[] = [];
  const questions: QuestionBankItem[] = [];
  const written: WrittenBankItem[] = [];
  for (const t of SPECS) {
    const id = idOf(`top_${t.slug}`);
    const refs = [...t.notes.map((n) => n[1]), ...t.defs.map((d) => d[2])];
    const seen = new Map<string, SourceRef>();
    for (const k of refs) { const r = ref(k); if (r) seen.set(r.sourceId, r); }
    const past = t.past ?? [];
    topics.push({
      id, subjectId, title: t.title, priority: t.priority, unitId: units[t.unit - 1].id,
      fileCount: t.fileCount, pastPaperCount: past.length,
      notes: t.notes.map(([html, k]) => ({ html, source: ref(k) })),
      definitions: t.defs.map(([term, text, k]) => ({ term, text, source: ref(k) })),
      howItsAsked: t.howItsAsked ?? null,
      pastPaperQuestions: past.map(([paper, year, text, marks]) => ({ paper, year, text, marks })),
      sources: [...seen.values()],
      remediation: {
        severity: t.remediation.severity, explanation: t.remediation.explanation, misconception: t.remediation.misconception,
        requizLevel: t.remediation.requizLevel,
        steps: t.remediation.steps.map(([title, description], i) => ({ id: `${id}_step_${i + 1}`, title, description })),
      },
    });
    t.mcq.forEach(([level, text, options, correctIndex, explanation, k], i) => {
      questions.push({ id: `${id}_q${String(i + 1).padStart(2, '0')}`, topicId: id, level, text, options, correctIndex, explanation, source: ref(k) });
    });
    t.written.forEach(([level, prompt, hint, modelAnswerKeywords], i) => {
      written.push({ id: `${id}_w${i + 1}`, topicId: id, level, prompt, hint, modelAnswerKeywords });
    });
  }
  return { topics, units, sources, questions, written, missing: [{ subjectId, unitId: units[4].id, title: MISSING_TITLE }] };
}

export function templateTopicsFor(subjectId: string, subjectName: string): Content {
  void subjectName; // the mock does not read file contents, so every subject gets the same topics
  return build(subjectId, (id) => `${subjectId}_${id}`);
}

export function seedUserState(userId: string, now: Date): UserState {
  const content = build(SEED_SUBJECT_ID, (id) => id);
  const createdAt = now.toISOString();
  const progress: Record<string, TopicProgress> = {};
  for (const t of SPECS) progress[`top_${t.slug}`] = { ...initialProgress(), ...t.progress };
  return {
    userId,
    subjects: [{
      id: SEED_SUBJECT_ID, name: 'Operating Systems', examDate: new Date(now.getTime() + 2 * 86400000).toISOString(),
      examType: 'End-semester', createdAt,
    }],
    files: seedFiles(SEED_SUBJECT_ID, createdAt),
    ...content,
    progress, quizzes: [], writtenSessions: [], plans: [],
    ask: { date: createdAt.slice(0, 10), count: 0 },
    rankingVersion: { [SEED_SUBJECT_ID]: 1 },
  };
}
