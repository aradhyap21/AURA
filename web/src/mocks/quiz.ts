import type { AnswerRecord, AnswerResult, ApiErrorCode, QuizQuestion, QuizSession } from '@/lib/api/types';
import {
  applyMcqAnswer, initialProgress, isMisconception, placementLevel, topicStatus, type BloomLevel, type Confidence, type TopicProgress,
} from '@/lib/learning/rules';
import type { QuestionBankItem, UserState } from './db';

/** Thrown by pure quiz functions; handlers turn it into an API error response. */
export class MockApiError extends Error {
  constructor(public status: number, public code: ApiErrorCode, message: string) { super(message); }
}

/** Server-side record: the public session plus bookkeeping that is never sent to the client. */
export type StoredSession = QuizSession & {
  questionIds: string[];
  startLevel?: BloomLevel;
  results?: AnswerResult[]; // one per answer, by answer index
};

const TOTAL = { quiz: 10, placement: 4 } as const;

const progressOf = (s: UserState, topicId: string): TopicProgress => ({ ...(s.progress[topicId] ?? initialProgress()) });

function toQuestion(q: QuestionBankItem): QuizQuestion {
  return { id: q.id, level: q.level, text: q.text, options: q.options };
}

/** The client-visible shape of a stored session. */
export function viewSession(q: StoredSession): QuizSession {
  const { questionIds: _q, startLevel: _s, results: _r, ...pub } = q;
  void _q; void _s; void _r;
  return pub;
}

/** Question at `level` that is not in `exclude`; cycles through the level's questions once exhausted. */
export function pickQuestion(s: UserState, topicId: string, level: 1 | 2 | 3 | 4, exclude: string[]): QuestionBankItem {
  const bank = s.questions.filter((q) => q.topicId === topicId);
  let pool = bank.filter((q) => q.level === level);
  for (let l = level - 1; pool.length === 0 && l >= 1; l--) pool = bank.filter((q) => q.level === l);
  if (pool.length === 0) pool = bank;
  if (pool.length === 0) throw new MockApiError(404, 'not_found', 'This topic has no questions yet.');
  const fresh = pool.find((q) => !exclude.includes(q.id));
  if (fresh) return fresh;
  return pool[exclude.filter((id) => pool.some((q) => q.id === id)).length % pool.length];
}

const cap4 = (l: number) => Math.min(l, 4) as 1 | 2 | 3 | 4;

export function startSession(s: UserState, topicId: string, mode: 'quiz' | 'placement'): QuizSession & { questionIds: string[] } {
  const active = s.quizzes.find((q) => q.topicId === topicId && !q.finished);
  if (active) return active;
  const progress = progressOf(s, topicId);
  const first = pickQuestion(s, topicId, mode === 'placement' ? 1 : cap4(progress.level), []);
  const session: StoredSession = {
    id: `quiz_${s.quizzes.length + 1}_${Math.random().toString(36).slice(2, 8)}`,
    topicId, mode, total: TOTAL[mode], index: 0, current: toQuestion(first), answers: [], progress,
    finished: false, summary: null, questionIds: [first.id], startLevel: progress.level, results: [],
  };
  s.quizzes.push(session);
  return session;
}

export function activeSession(s: UserState, topicId: string): StoredSession | null {
  return s.quizzes.find((q) => q.topicId === topicId && !q.finished) ?? null;
}

export function submitAnswer(
  s: UserState, quizId: string, b: { questionId: string; optionIndex: number; confidence: Confidence },
): AnswerResult {
  const quiz = s.quizzes.find((q) => q.id === quizId) as StoredSession | undefined;
  if (!quiz) throw new MockApiError(404, 'not_found', 'We could not find that quiz.');
  // A replay is a question answered earlier that is no longer the current one; the current question is always a new answer.
  if (quiz.current?.id !== b.questionId) {
    const idx = quiz.answers.map((a) => a.questionId).lastIndexOf(b.questionId);
    const prior = idx >= 0 ? quiz.results?.[idx] : undefined;
    if (prior) return prior; // idempotent: a repeat submit changes nothing
  }
  if (!Number.isInteger(b.optionIndex) || b.optionIndex < 0 || b.optionIndex > 3
    || !Number.isInteger(b.confidence) || b.confidence < 1 || b.confidence > 5) {
    throw new MockApiError(400, 'invalid', 'Choose an answer and how sure you are.');
  }
  if (quiz.finished || quiz.current?.id !== b.questionId) {
    throw new MockApiError(400, 'invalid', 'That question is not the current one.');
  }
  const question = s.questions.find((x) => x.id === b.questionId)!;
  const correct = b.optionIndex === question.correctIndex;
  const record: AnswerRecord = {
    questionId: b.questionId, optionIndex: b.optionIndex, confidence: b.confidence, correct,
    misconception: isMisconception(correct, b.confidence),
  };
  const before = progressOf(s, quiz.topicId);
  quiz.answers.push(record);

  let after = before;
  let finished: boolean;
  if (quiz.mode === 'quiz') {
    after = applyMcqAnswer(before, { correct, confidence: b.confidence });
    s.progress[quiz.topicId] = after;
    finished = quiz.answers.length >= quiz.total || after.level >= 5;
  } else {
    finished = quiz.answers.length >= quiz.total;
    if (finished) {
      const results = quiz.answers.map((a, i) => ({ level: (i + 1) as 1 | 2 | 3 | 4, correct: a.correct, confidence: a.confidence }));
      after = {
        ...initialProgress(), level: placementLevel(results), answered: quiz.total,
        unresolvedMisconception: quiz.answers.some((a) => a.misconception),
      };
      s.progress[quiz.topicId] = after;
    }
  }

  quiz.progress = after;
  quiz.index = quiz.answers.length;
  if (finished) {
    quiz.finished = true;
    quiz.current = null;
    quiz.summary = {
      startLevel: quiz.startLevel ?? before.level, endLevel: after.level,
      misconceptions: quiz.answers.filter((a) => a.misconception).length,
      writtenAvailable: after.level >= 5 && !after.complete,
    };
    syncPlanSteps(s, quiz.topicId, after);
  } else {
    const level = quiz.mode === 'placement' ? ((quiz.answers.length + 1) as 1 | 2 | 3 | 4) : cap4(after.level);
    const next = pickQuestion(s, quiz.topicId, level, quiz.questionIds);
    quiz.questionIds.push(next.id);
    quiz.current = toQuestion(next);
  }

  const result: AnswerResult = {
    record, correctIndex: question.correctIndex, explanation: question.explanation, source: question.source,
    progress: after,
    levelChanged: after.level > before.level ? 'up' : after.level < before.level ? 'down' : null,
    session: viewSession(quiz),
  };
  (quiz.results ??= [])[quiz.answers.length - 1] = result;
  return result;
}

/** Spec 4.3: the plan updates as quiz results come in. Steps for a topic that is no longer weak or not tested become done. */
export function syncPlanSteps(s: UserState, topicId: string, progress: TopicProgress): void {
  const status = topicStatus(progress);
  if (status === 'weak' || status === 'not_tested') return;
  const subjectId = s.topics.find((t) => t.id === topicId)?.subjectId;
  for (const plan of s.plans) {
    if (plan.subjectId !== subjectId) continue;
    for (const step of plan.steps) if (step.topicId === topicId) step.done = true;
  }
}

export function markWritten(text: string, keywords: string[]): { score: number; feedback: string } {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words < 15) return { score: 0, feedback: 'Write a few more lines. Aim for 4–6 in exam style.' };
  const lower = text.toLowerCase();
  const missed = keywords.filter((k) => !lower.includes(k.toLowerCase()));
  let score = keywords.length ? (keywords.length - missed.length) / keywords.length : 0;
  if (words >= 60) score += 0.1;
  score = Math.round(Math.min(1, score) * 100) / 100;
  const feedback = missed.length === 0
    ? 'Strong answer. You covered every key point.'
    : `You missed: ${missed.join(', ')}. Work them into your answer.`;
  return { score, feedback };
}
