// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api/client';
import { loadState, saveState } from '@/mocks/db';
import { markWritten } from '@/mocks/quiz';
import { BASE, clock, setupMockApi } from './_server';
import { setNow } from '@/mocks/handlers/context';

setupMockApi();
const PAGING = 'top_paging';
const words = (n: number, extra = '') => `${extra} ${Array.from({ length: n }, (_, i) => `word${i}`).join(' ')}`.trim();

function setProgress(topicId: string, patch: Record<string, unknown>) {
  const s = loadState('u1');
  s.progress[topicId] = { ...s.progress[topicId], ...patch } as never;
  saveState(s);
}

describe('written', () => {
  it('is locked below level 5', async () => {
    setProgress(PAGING, { level: 2 });
    const e = await api.startWritten(PAGING).catch((x) => x);
    expect(e.status).toBe(409);
    expect(e.code).toBe('invalid');
  });
  it('passes with all keywords and levels up; double-submit changes nothing', async () => {
    setProgress(PAGING, { level: 5, answered: 10 });
    const w = await api.startWritten(PAGING);
    expect(w.level).toBe(5);
    const item = loadState('u1').written.find((x) => x.topicId === PAGING && x.level === 5)!;
    const text = words(70, item.modelAnswerKeywords.join(' '));
    const r = await api.submitWritten(w.id, text);
    expect(r.passed).toBe(true);
    expect(r.progress.level).toBe(6);
    expect(await api.submitWritten(w.id, 'x')).toEqual(r);
    expect(loadState('u1').progress[PAGING].answered).toBe(11);
  });
  it('reports the result without changing progress when the topic moved to another level', async () => {
    setProgress(PAGING, { level: 5, answered: 10 });
    const w = await api.startWritten(PAGING);
    setProgress(PAGING, { level: 6 });
    const item = loadState('u1').written.find((x) => x.topicId === PAGING && x.level === 5)!;
    const r = await api.submitWritten(w.id, words(70, item.modelAnswerKeywords.join(' ')));
    expect(r.passed).toBe(true);
    expect(r.progress.level).toBe(6);
    expect(r.progress.answered).toBe(10);
    expect(loadState('u1').progress[PAGING].answered).toBe(10);
  });
  it('scores a too-short answer 0', async () => {
    setProgress(PAGING, { level: 5 });
    const w = await api.startWritten(PAGING);
    const r = await api.submitWritten(w.id, words(10));
    expect(r.score).toBe(0);
    expect(r.feedback).toBe('Write a few more lines. Aim for 4–6 in exam style.');
    expect(r.progress.level).toBe(5);
  });
  it('markWritten lists missed keywords and caps at 1', () => {
    expect(markWritten(words(20, 'alpha'), ['alpha', 'beta']).feedback).toContain('beta');
    expect(markWritten(words(70, 'alpha beta'), ['alpha', 'beta']).score).toBe(1);
  });
});

describe('remediation', () => {
  it('uses the latest misconception question text and the current level', async () => {
    const quiz = await api.startQuiz(PAGING, 'quiz');
    const q = loadState('u1').questions.find((x) => x.id === quiz.current!.id)!;
    await api.answer(quiz.id, { questionId: q.id, optionIndex: (q.correctIndex + 1) % 4, confidence: 5 });
    const r = await api.remediation(PAGING);
    expect(r.misconception).toBe(q.text);
    expect(r.requizLevel).toBe(1);
    expect(r.steps.length).toBeGreaterThan(0);
  });
});

describe('plan', () => {
  it('puts the misconception topic first and persists done flags', async () => {
    const p = await api.createPlan('sub_os', 120);
    expect(p.steps[0].title).toMatch(/CPU Scheduling/);
    expect(p.steps[0].label).toBe('fix misconception');
    expect(p.steps.reduce((n, s) => n + s.minutes, 0)).toBeLessThanOrEqual(120);
    const order = p.steps.map((s) => s.id);
    const updated = await api.updatePlan(p.id, { steps: [{ id: order[0], done: true }], order });
    expect(updated.steps[0].done).toBe(true);
    expect((await api.getPlan('sub_os'))!.steps[0].done).toBe(true);
    const bad = await api.updatePlan(p.id, { steps: [], order: order.slice(1) }).catch((x) => x);
    expect(bad.status).toBe(400);
    const p2 = await api.createPlan('sub_os', 60);
    expect(p2.id).not.toBe(p.id);
    expect((await api.getPlan('sub_os'))!.id).toBe(p2.id);
  });
  it('rejects a PATCH with a duplicate id, an unknown id or a non-boolean done', async () => {
    const p = await api.createPlan('sub_os', 120);
    const order = p.steps.map((x) => x.id);
    const dup = await api.updatePlan(p.id, { steps: [], order: [order[0], order[0], ...order.slice(2)] }).catch((x) => x);
    expect(dup.status).toBe(400);
    const unknown = await api.updatePlan(p.id, { steps: [{ id: 'nope', done: true }], order }).catch((x) => x);
    expect(unknown.status).toBe(400);
    const nonBool = await api.updatePlan(p.id, { steps: [{ id: order[0], done: 'yes' as never }], order }).catch((x) => x);
    expect(nonBool.status).toBe(400);
  });
  it('rounds fractional minutes', async () => {
    const p = await api.createPlan('sub_os', 90.5);
    expect(p.minutes).toBe(91);
    expect(p.steps.every((x) => Number.isInteger(x.minutes))).toBe(true);
  });
  it('marks plan steps done when a finished quiz lifts the topic out of weak', async () => {
    const plan = await api.createPlan('sub_os', 480);
    const step = plan.steps.find((x) => x.topicId === PAGING)!;
    setProgress(PAGING, { level: 4, answered: 5, unresolvedMisconception: false, streakCorrect: 0, streakWrong: 0 });
    let quiz = await api.startQuiz(PAGING, 'quiz');
    while (!quiz.finished) {
      const q = loadState('u1').questions.find((x) => x.id === quiz.current!.id)!;
      quiz = (await api.answer(quiz.id, { questionId: q.id, optionIndex: q.correctIndex, confidence: 4 })).session;
    }
    const got = (await api.getPlan('sub_os'))!;
    expect(got.steps.find((x) => x.id === step.id)!.done).toBe(true);
    expect(got.steps.filter((x) => x.topicId !== PAGING).some((x) => x.done)).toBe(false);
  });
  it('returns null when there is no plan', async () => {
    expect(await api.getPlan('sub_os')).toBeNull();
  });
});

describe('ask', () => {
  const ask = (strict = true, question = 'What is a page table?') => {
    let text = '';
    return api.ask(PAGING, { question, strict }, (c) => { text += c; }).then((r) => ({ ...r, text }));
  };
  it('streams a non-empty answer from the notes', async () => {
    const r = await ask();
    expect(r.source).toBe('document');
    expect(r.text.length).toBeGreaterThan(20);
    expect((await api.usage()).askToday).toBe(1);
  });
  it('labels off-topic questions general only when not strict', async () => {
    expect((await ask(false, 'Who won the 1998 world cup?')).source).toBe('general');
    expect((await ask(true, 'Who won the 1998 world cup?')).source).toBe('document');
    expect((await ask(false, 'Explain paging please')).source).toBe('document');
  });
  it('limits to 50 per day and resets the next day', async () => {
    const s = loadState('u1');
    s.ask = { date: BASE.toISOString().slice(0, 10), count: 49 };
    saveState(s);
    await ask();
    const e = await ask().catch((x) => x);
    expect(e.status).toBe(429);
    expect(e.code).toBe('limit_reached');
    setNow(() => new Date(clock + 86400000));
    expect((await ask()).text.length).toBeGreaterThan(0);
    expect((await api.usage()).askToday).toBe(1);
  });
});

describe('account', () => {
  it('deleteAccount resets to the fresh seed', async () => {
    await api.createSubject({ name: 'Extra', examDate: null, examType: null });
    expect(await api.listSubjects()).toHaveLength(2);
    await api.deleteAccount();
    const list = await api.listSubjects();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('sub_os');
  });
});
