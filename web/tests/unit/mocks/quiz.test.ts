import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api/client';
import { loadState } from '@/mocks/db';
import { setupMockApi } from './_server';

setupMockApi();
const PAGING = 'top_paging';

async function answer(quizId: string, qId: string, correct: boolean, confidence: 1 | 2 | 3 | 4 | 5) {
  const q = loadState('u1').questions.find((x) => x.id === qId)!;
  const optionIndex = correct ? q.correctIndex : (q.correctIndex + 1) % 4;
  return api.answer(quizId, { questionId: qId, optionIndex, confidence });
}

describe('quiz', () => {
  it('levels up after two confident correct answers', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    expect(quiz.total).toBe(10);
    expect(quiz.progress.level).toBe(1);
    const r1 = await answer(quiz.id, quiz.current!.id, true, 4);
    expect(r1.levelChanged).toBeNull();
    const r2 = await answer(quiz.id, r1.session.current!.id, true, 4);
    expect(r2.levelChanged).toBe('up');
    expect(r2.progress.level).toBe(2);
    expect(r2.session.current!.level).toBe(2);
  });

  it('double-submit is idempotent', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    const q = quiz.current!.id;
    const a = await answer(quiz.id, q, true, 4);
    const b = await answer(quiz.id, q, true, 4);
    expect(b).toEqual(a);
    const s = await api.getQuiz(quiz.id);
    expect(s.answers).toHaveLength(1);
    expect(s.progress.streakCorrect).toBe(1);
    expect(s.progress.answered).toBe(1);
  });

  it('flags a confident wrong answer as a misconception', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    const r = await answer(quiz.id, quiz.current!.id, false, 5);
    expect(r.record.misconception).toBe(true);
    expect(r.progress.unresolvedMisconception).toBe(true);
  });

  it('rejects an answer for a question that is not current', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    const e = await api.answer(quiz.id, { questionId: 'nope', optionIndex: 0, confidence: 3 }).catch((x) => x);
    expect(e.status).toBe(400);
    expect(e.code).toBe('invalid');
  });

  it('resumes the one active quiz per topic, even after a reload', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    const again = await api.startQuiz(PAGING, 'quiz');
    expect(again.id).toBe(quiz.id);
    const r = await answer(quiz.id, quiz.current!.id, true, 3);
    const active = await api.activeQuiz(PAGING);
    expect(active?.id).toBe(quiz.id);
    expect(active?.current?.id).toBe(r.session.current!.id);
    expect(loadState('u1').quizzes.find((q) => q.id === quiz.id)!.finished).toBe(false); // fresh loadState = reload
    expect(await api.activeQuiz('top_cpu_scheduling')).toBeNull();
  });

  it('never leaks the answer key', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    expect(JSON.stringify(quiz)).not.toMatch(/correctIndex|questionIds/);
  });

  it('finishes a placement test at level 3 with a misconception', async () => {
    const quiz = await api.startQuiz(PAGING, 'placement');
    expect(quiz.total).toBe(4);
    let s = quiz;
    const plan: [boolean, 1 | 2 | 3 | 4 | 5][] = [[true, 4], [true, 3], [false, 4], [true, 5]];
    let last;
    for (let i = 0; i < 4; i++) {
      expect(s.current!.level).toBe(i + 1);
      last = await answer(quiz.id, s.current!.id, plan[i][0], plan[i][1]);
      s = last.session;
    }
    expect(s.finished).toBe(true);
    expect(s.progress.level).toBe(3);
    expect(s.progress.unresolvedMisconception).toBe(true);
    expect(s.progress.answered).toBe(4);
    expect(s.summary).toMatchObject({ startLevel: 1, endLevel: 3, misconceptions: 1, writtenAvailable: false });
    expect(await api.activeQuiz(PAGING)).toBeNull();
  });
});
